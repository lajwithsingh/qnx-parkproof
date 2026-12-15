// Produce one offline document. The embedded archive contains only the lab source.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {inspect} from '../tutorial/lab/check.mjs'
import {labVisuals} from './lab-visuals.mjs'
import {simulate} from '../api/core/simulator.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

const dir=new URL('../tutorial/',import.meta.url)
const read=name=>readFile(new URL(name,dir),'utf8')
const archive=execFileSync('zip',['-X','-q','-','ipc.c','lab.build','Makefile','run.mjs','check.mjs','README.md'],
  {cwd:new URL('lab/',dir)})
const samples=await Promise.all([1000,250].map(async n=>JSON.parse(await read('trace-'+n+'.json'))))
for(const set of samples)inspect(set)
const source=await read('lab/ipc.c')
// Export only the teaching readings and diagnosis. The dashboard, model code
// and guest remain private. These values are independent of the IPC recordings.
function meterCase(faults){
  const run=simulate(vehicle,{mode:'fast',deadline:12,hidden:null,faults})
  const readings=run.samples.map(s=>s.watts)
  if(run.survivors.length!==1||run.survivors[0].join()!==faults.join()||
    run.commands.length!==6||run.commands.some(c=>!c.ack)||
    readings.at(-1)!==faults.length)throw Error('Unexpected shutdown diagnosis')
  return {readings,diagnosis:run.survivors[0],commands:run.commands.map(c=>[c.service,c.applied])}
}
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fields={
  ...await labVisuals(),
  POWER:JSON.stringify({stuck:meterCase(['Cache']),healthy:meterCase([])}),
  SAMPLES:JSON.stringify(samples).replaceAll('<','\\u003c'),
  CHECK:(await read('lab/check.mjs')).replace(/^export /gm,''),
  ARCHIVE:archive.toString('base64'),
  DIGEST:createHash('sha256').update(archive).digest('hex'),
  SOURCE:escape(source),
  CLIENT:escape(source.slice(source.indexOf('    int flags'),source.indexOf('    ConnectDetach'))),
  SERVER:escape(source.slice(source.indexOf('    rcvid_t'),source.indexOf('    return 0;\n}',source.indexOf('    rcvid_t'))))
}
const page=(await read('exercise-template.html')).replace(/@@([A-Z_]+)@@/g,(_,key)=>{
  if(!(key in fields))throw Error('Unknown field '+key)
  return fields[key]
})
await writeFile(new URL('exercise.html',dir),page)
console.log('Built tutorial/exercise.html with validated traces and source ZIP',fields.DIGEST)
