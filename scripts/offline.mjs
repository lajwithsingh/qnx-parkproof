import {readFile,writeFile} from 'node:fs/promises'
import {posix} from 'node:path'
import {evidence} from './evidence.mjs'
const recordings=JSON.stringify(await evidence()).replaceAll('<','\\u003c')
const read=path=>readFile(path,'utf8')
const uri=async (path,type)=>`data:${type};base64,${(await readFile(path)).toString('base64')}`
const imports={}
async function bundle(file){
  const id='parkproof/'+file
  if(imports[id])return id
  let code=await read(file)
  for(const match of code.matchAll(/(?:from\s*|import\()['"](\.\.?\/[^'"]+\.mjs)['"]/g)){
    const path=posix.join(posix.dirname(file),match[1])
    code=code.replace(match[0],match[0].replace(match[1],await bundle(path)))
  }
  imports[id]='data:text/javascript;base64,'+Buffer.from(code).toString('base64')
  return id
}
let style=await read('web/style.css')
for(const font of ['D-DIN','D-DIN-Bold']){
  const file='web/assets/din/'+font+'.woff2'
  style=style.replace('/'+file,await uri(file,'font/woff2'))
}
const entry=await bundle('web/view.mjs')
const notices=await Promise.all(['web/assets/din/COPYING.txt','web/assets/din/OFL-1.1.txt'].map(read))
const document=(await read('web/index.html'))
  .replace('<link rel="stylesheet" href="/web/style.css">',()=>'<style>'+style+'</style>')
  .replace('<script type="module" src="/web/view.mjs"></script>',()=>`<script type="application/json" id="recordings">${recordings}</script>
<script type="importmap">${JSON.stringify({imports})}</script>
<script type="module">import "${entry}"</script>`)
  .replace('</body>',()=>'<script type="text/plain" id="licenses">'+notices.join('\n')+'</script></body>')
const output=process.env.PARKPROOF_BUILD_HTML||'ParkProof.html'
await writeFile(output,document)
console.log('Packaged',Object.keys(imports).length,'modules in',output)

