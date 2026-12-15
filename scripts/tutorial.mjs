// Produce the one-page guide and a reproducible, allowlisted source download.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,writeFile,mkdtemp,copyFile,mkdir,rm,lstat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {cases} from './qemu.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=path=>readFile(join(root,path),'utf8')
const staging=await mkdtemp(join(tmpdir(),'parkproof-source-'))
try{
  const html=join(staging,'ParkProof/ParkProof.html')
  await mkdir(dirname(html))
  execFileSync(process.execPath,['scripts/offline.mjs'],{cwd:root,env:{...process.env,PARKPROOF_BUILD_HTML:html}})
  const app=await readFile(html,'utf8')
  const modules=Object.keys(JSON.parse(app.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports)
    .map(key=>key.replace(/^parkproof\//,''))
  if(modules.some(m=>! /^(web|api\/core|scenarios\/demo)\/[\w-]+\.mjs$/.test(m)))throw Error('Unexpected application module')
  const files=[
    ...modules,'web/index.html','web/style.css',
    ...['COPYING.txt','OFL-1.1.txt','D-DIN.woff2','D-DIN-Bold.woff2'].map(n=>'web/assets/din/'+n),
    ...['live.sh','qemu-env.sh','dev.mjs','qemu.mjs','pack.mjs','offline.mjs','sensors.mjs','evidence.mjs','check-live.mjs','check-recovery.mjs','check-sensors.mjs'].map(n=>'scripts/'+n),
    ...['probe/main.c','runner.c','sensors.c','Makefile','parkproof.build'].map(n=>'guest/'+n),
    ...cases.map(n=>'runs/guest/'+n+'.ndjson'),'runs/recovery.json','runs/benchmark/planned.json',
    ...['ipc.c','lab.build','Makefile','run.mjs','check.mjs','README.md'].map(n=>'tutorial/lab/'+n),
    'tutorial/trace-1000.json','tutorial/trace-250.json','tutorial/START-HERE.md'
  ]
  for(const f of files){
    const src=join(root,f),dst=join(staging,'ParkProof',f==='tutorial/START-HERE.md'?'START-HERE.md':f)
    if(!(await lstat(src)).isFile())throw Error('Unexpected archive input '+f)
    await mkdir(dirname(dst),{recursive:true})
    await copyFile(src,dst)
  }
  const zip=execFileSync('zip',['-qrX','-','ParkProof'],{cwd:staging,maxBuffer:5e6})
  const digest=createHash('sha256').update(zip).digest('hex')
  await writeFile(join(root,'tutorial/ParkProof.zip'),zip)
  const fields={BRAND:app.match(/<svg class="brand".*?<\/svg>/s)[0],
    ICON:app.match(/<link rel="icon"[^>]+>/)[0],DIGEST:digest,SIZE:Math.ceil(zip.length/1024)+' KB'}
  const page=(await read('tutorial/page.html')).replace(/@@([A-Z]+)@@/g,(_,k)=>fields[k])
  await writeFile(join(root,'tutorial/index.html'),page)
  console.log('Packaged',files.length+1,'files',fields.SIZE,digest)
}finally{await rm(staging,{recursive:true,force:true})}
