import {createHash} from 'node:crypto'
import {readFile,lstat} from 'node:fs/promises'
import {identity} from './pack.mjs'
import {normalize,meter,replayGuest} from '../api/core/guest.mjs'
import {verdict} from '../api/core/release.mjs'
import {boot} from './qemu.mjs'

const sources={
  candidate:'runs/candidate.json',
  residual:'runs/release/planned-gap-9.json',
  late:'runs/release/late-gap-10.json',
  loop:'runs/release/loop-gap-9.json',
  timeout:'runs/release/lost-gap-9.json'
}
export const cases=[...Object.keys(sources),'missing-final','fresh']
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
export const exitCodes={PASS:0,FAIL:1,INCONCLUSIVE:2}

export async function candidateBytes(name){
  // Fresh is a local, explicitly requested run. Never substitute a fixture.
  if(name==='fresh'||name==='missing-final'){
    const raw=name==='fresh'?await boot('planned'):await readFile('runs/guest/planned.ndjson','utf8')
    const record=normalize(raw,identity)
    if(record.mode!=='planned')throw Error('Wrong guest scenario')
    const run=meter(record,{hidden:name==='fresh'?9:12,faults:[]})
    return Buffer.from(JSON.stringify(run,null,2)+'\n')
  }
  if(!Object.hasOwn(sources,name))throw Error('Unknown candidate')
  const path=sources[name]
  const file=await lstat(path)
  if(!file.isFile()||file.size>100000)throw Error('Invalid candidate file')
  return readFile(path)
}

// Replay raw evidence and recompute the decision. Never trust an exported verdict.
// The release benchmark is deliberately narrower than interactive analysis.
export function assess(bytes){
  const digest=sha256(bytes)
  let run
  try{
    if(bytes.length>100000)throw Error()
    const input=JSON.parse(bytes)
    if(input.schema!==2)throw Error()
    run=replayGuest(input,identity)
  }catch{
    return {result:'INCONCLUSIVE',issues:['Invalid, incompatible or incomplete QNX evidence'],sha256:digest}
  }
  const report=verdict(run)
  const {guest,hidden}=run
  if(report.result!=='FAIL'){
    if(report.simulatedWatts===null)report.issues.push('Final reading unavailable')
    if(guest.width!=='100000000')report.issues.push('A 100 ms benchmark capture is required')
    if(run.electrical)report.issues.push('Use the six 1 W reference loads and exact meter')
    if(run.mode!=='planned'||hidden!==9)report.issues.push('Expected planned shutdown with tick 9 hidden')
    if(report.issues.length)report.result='INCONCLUSIVE'
  }
  if(report.result==='PASS' && (report.pending!==0||report.acks!==6||report.simulatedWatts!==0||
    report.coverage?.[0]!==264||report.coverage?.[1]!==264||report.candidates?.length!==1||
    report.candidates[0].length!==0||run.status!=='complete')){
    report.result='FAIL'
    report.issues.push('Reference acceptance criteria not met')
  }
  return {...report,sha256:digest,hidden,guestRelease:guest.release,tickMs:Number(guest.width)/1e6}
}

export function decision(name,report,checks,revision){
  const broken=checks.filter(c=>!c.passed)
  const result=broken.length?'FAIL':report.result
  return {schema:1,scenario:name,revision,result,approved:result==='PASS',
    issues:[...report.issues,...broken.map(c=>c.name+' failed')],checks,evidence:report}
}

export function summary(d){
  const r=d.evidence
  return [
    '## ParkProof release gate · '+d.result,'',
    d.approved?'**Package approved**':'**Release blocked**','',
    'Case `'+d.scenario+'` · '+(d.scenario==='fresh'?'Fresh QEMU execution':'Recorded QNX evidence')+' · Simulated electricity','',
    ...d.issues.map(s=>'- '+s),'',
    '| Check | Result |','|---|---|',
    ...d.checks.map(c=>'| '+c.name+' | '+(c.passed?'PASS':'FAIL')+' |'),
    '| Candidate | '+r.result+' |',
    ...(r.build?[
      '| Guest | QNX '+r.guestRelease+' · '+r.tickMs+' ms ticks |',
      '| Pending | '+r.pending+' |',
      '| Off acknowledgments | '+r.acks+' / 6 |',
      '| Simulated final power | '+(r.simulatedWatts===null?'Unknown':r.simulatedWatts+' W')+' |',
      '| Single-loss coverage | '+(r.coverage?.join(' / ')??'Unknown')+' |'
    ]:[]),'',
    ...(d.revision?['Revision `'+d.revision+'`','']:[]),
    ...(r.build?['Runner `'+r.build+'`','']:[]),
    ...(r.sha256?['Evidence SHA-256 `'+r.sha256+'`','']:[]),
    ...(d.packageSha256?['Dashboard SHA-256 `'+d.packageSha256+'`','']:[])
  ].join('\n')+'\n'
}
