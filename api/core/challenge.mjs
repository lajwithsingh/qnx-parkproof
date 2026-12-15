import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {meter} from './guest.mjs'

const names=vehicle.names
const pairs=names.flatMap((a,i)=>names.slice(i+1).map(b=>[a,b]))
function draw(n){
  const bytes=new Uint32Array(1)
  const limit=2**32-(2**32%n)
  do crypto.getRandomValues(bytes)
  while(bytes[0]>=limit)
  return bytes[0]%n
}

// Keep the selected pair out of normal settings, DOM and run exports.
// The inference engine receives only commands and masked aggregate samples.
export function newRound(random=draw){
  const faults=pairs[random(pairs.length)]
  const hidden=1+random(12)
  let run=null,result=null
  return {
    hidden,
    read(commands,tick){
      if(tick===hidden)return null
      return 6-commands.filter(c=>c.applied<=tick&&!faults.includes(c.service)).length
    },
    measure(record){
      if(run||record.mode!=='planned'||record.status!=='complete')throw Error('Expected one planned shutdown')
      const measured=meter(record,{faults,hidden})
      if(measured.survivors.length!==1)throw Error('Ambiguous measurement')
      run=measured
      return measured
    },
    submit(selection){
      if(!run||result||selection.length!==2||new Set(selection).size!==2||!selection.every(s=>names.includes(s)))
        throw Error('Invalid challenge submission')
      const same=guess=>guess.length===2&&faults.every(s=>guess.includes(s))
      result={truth:[...faults],guess:[...selection],correct:same(selection),
        prediction:[...run.survivors[0]],diagnosed:same(run.survivors[0])}
      return result
    }
  }
}
