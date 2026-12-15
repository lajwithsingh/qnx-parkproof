import {readFile} from 'node:fs/promises'
import {writeFileSync} from 'node:fs'
import {identity} from './pack.mjs'
import {meter,normalize,replayGuest} from '../api/core/guest.mjs'
import {verdict} from '../api/core/release.mjs'
import {replay} from '../api/core/simulator.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

try{
  const [path,loads,mask]=process.argv.slice(2)
  if(!path)throw Error('Usage: node scripts/verify.mjs trace.ndjson [Cache,Display|none] [hidden-tick|none]')
  const text=await readFile(path,'utf8')
  let run
  if(path.endsWith('.ndjson')){
    const record=normalize(text,identity)
    const faults=loads==='none'?[]:(loads??'Cache,Display').split(',')
    const hidden=mask==='none'?null:Number(mask??(record.mode==='late'?10:9))
    run=meter(record,{faults,hidden})
  }else{
    const input=JSON.parse(text)
    run=input.schema===2?replayGuest(input,identity):replay(vehicle,input)
  }
  const report=verdict(run)
  writeFileSync(1,JSON.stringify(report,null,2)+'\n')
  process.exitCode={PASS:0,FAIL:1,INCONCLUSIVE:2}[report.result]
}catch(error){
  writeFileSync(2,JSON.stringify({result:'INCONCLUSIVE',error:error.message})+'\n')
  process.exitCode=2
}
