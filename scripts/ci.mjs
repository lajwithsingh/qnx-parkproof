// Run from the project root, with Node 24. No SDK or secrets on hosted CI.
import {spawnSync} from 'node:child_process'
import {mkdir,mkdtemp,writeFile,readFile,appendFile,readdir,rename,unlink} from 'node:fs/promises'
import {cases,candidateBytes,assess,decision,summary,exitCodes,sha256} from './gate.mjs'

const name=process.argv[2]??'candidate'
if(!cases.includes(name)||process.argv.length>3||process.env.GITHUB_ACTIONS==='true'&&name==='fresh'){
  console.error('Use node scripts/ci.mjs [candidate|residual|late|loop|timeout|missing-final|fresh]. Fresh is local only.')
  process.exit(2)
}
await mkdir('build/ci',{recursive:true})
// Unique outputs mean a previous success cannot supply this run's package.
const dir=await mkdtemp('build/ci/'+name+'-')
if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'directory='+dir+'\n')
const staging=dir+'/test-build.html'
const checks=[]
function check(label,args){
  console.log('\n--- '+label+' ---')
  const proc=spawnSync(process.execPath,args,{stdio:'inherit',timeout:120000,
    env:{...process.env,PARKPROOF_BUILD_HTML:staging}})
  checks.push({name:label,passed:proc.status===0})
}
let bytes,report
try{
  bytes=await candidateBytes(name)
  report=assess(bytes)
}catch{
  report={result:'INCONCLUSIVE',issues:[name==='fresh'?'Fresh QEMU capture failed. Check the private image and QEMU.':'Candidate evidence missing or unreadable']}
}
check('Offline build',['scripts/offline.mjs'])
check('Plan arithmetic',['scripts/verify-plan.mjs'])
const tests=(await readdir('api/tests',{recursive:true})).filter(p=>p.endsWith('.test.mjs')).sort()
if(tests.length)check('Automated tests',['--test','--test-isolation=none',...tests.map(p=>'api/tests/'+p)])
else checks.push({name:'Automated tests',passed:false})

const revision=/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA??'')?process.env.GITHUB_SHA:null
const result=decision(name,report,checks,revision)
if(result.approved){
  const html=await readFile(staging)
  result.packageSha256=sha256(html)
  await writeFile(dir+'/candidate.json',bytes)
  await rename(staging,dir+'/ParkProof.html')
}else{
  await unlink(staging).catch(err=>{if(err.code!=='ENOENT')throw err})
}
const md=summary(result)
await writeFile(dir+'/decision.json',JSON.stringify(result,null,2)+'\n')
await writeFile(dir+'/summary.md',md)
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,md)
console.log('\n'+md+'\nResults in '+dir)
process.exitCode=exitCodes[result.result]
