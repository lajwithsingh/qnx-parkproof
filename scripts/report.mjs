import {mkdir,writeFile} from 'node:fs/promises'
import {evidence} from './evidence.mjs'
import {meter,normalize,replayGuest} from '../api/core/guest.mjs'
import {verdict} from '../api/core/release.mjs'

const {identity,traces}=await evidence()
const dir=new URL('../runs/release/',import.meta.url)
await mkdir(dir,{recursive:true})
const rows=[]
const injected=['Cache','Display']
const groups=[
  ['Release comparison',9,injected,['baseline','loop','suppressed','fast','planned']],
  ['Timing stress',10,injected,['planned','late']],
  ['Watchdog',9,injected,['freeze','lost']],
  ['Healthy control',9,[],['planned']]
]
for(const [experiment,hidden,faults,modes] of groups){
  for(const mode of modes){
    const run=meter(normalize(traces[mode],identity),{faults,hidden})
    const json=JSON.stringify(run,null,2)+'\n'
    const checked=replayGuest(JSON.parse(json),identity)
    const name=(faults.length?mode:'control')+'-gap-'+hidden+'.json'
    await writeFile(new URL(name,dir),json)
    const report=verdict(checked)
    rows.push([experiment,hidden,'['+mode+']('+name+')',report.pending,report.acks,
      report.simulatedWatts===null?'—':report.simulatedWatts+' W',report.candidates?.length??'—',
      report.coverage?.join(' / ')??'—',report.result,report.issues.join(', ')||'All modeled checks passed'])
  }
}
const text=[
  '# ParkProof release evidence','',
  'Each row links to a complete masked replay. Open it in **Runs → Load run**. Validate a file from the project root with `node scripts/verify.mjs runs/release/planned-gap-9.json`. Rebuild this set with `node scripts/report.mjs`.','',
  'The release comparison keeps the same two simulated stuck loads and one missing reading. The timing experiment changes the missing tick for both rows. The healthy control reuses the planned IPC capture with zero simulated faults. Each timeout ends before a final meter verdict.','',
  '| Experiment | Gap | QNX run | Pending | ACKs | Sim. final | Causes | Coverage | Decision | Reasons |',
  '|---|---:|---|---:|---:|---:|---:|---:|---|---|',
  ...rows.map(row=>'| '+row.join(' | ')+' |'),'',
  'Coverage counts uniquely distinguishable cases among 22 fault sets × 12 single losses under the six equal-load model. The guest reports message and command times. Power is computed on the host.','',
  'Runner fingerprint `'+identity.build+'`','',
  'Scenario fingerprint `'+identity.model+'`',''
]
await writeFile(new URL('README.md',dir),text.join('\n'))
console.log('Verified and wrote',rows.length,'masked replays')
