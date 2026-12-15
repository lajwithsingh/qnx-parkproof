import {electricalModel,reading,validReading} from './electrical.mjs'
import {deliver} from './messages.mjs'
import {diagnose,audit} from './diagnosis.mjs'
import {plan} from './planner.mjs'

export const modes = {
  baseline:'Previous release', loop:'Wakeup loop', suppressed:'Suppression only',
  fast:'Immediate shutdown', planned:'Optimized shutdown', slowPlan:'Optimized · slow route', extra:'Extra reading'
}
function prepare(model,{mode,deadline,hidden,electrical}) {
  if(electrical!==undefined)electrical=electricalModel(electrical,model.names.length)
  if (!Object.hasOwn(modes,mode) || ![11,12,13].includes(deadline)
    || !(hidden===null || Number.isInteger(hidden) && hidden>=1 && hidden<=deadline))
    throw Error('Invalid run settings')
  const winner=mode==='slowPlan' ? plan(model,deadline,['slow']).winner : mode==='planned' ? plan(model,deadline).winner : null
  if(['planned','slowPlan'].includes(mode) && !winner) throw Error('No robust plan within deadline')
  const route=winner?.route ?? (['fast','extra'].includes(mode)?'fast':'slow')
  const work=deliver(model,route,{loop:mode!=='baseline',suppress:mode!=='loop'})
  const off=winner?.off ?? work.ready
  const end=work.status==='complete' ? deadline : Math.max(0,work.messages.at(-1).tick-1)
  const commands=work.status==='complete' ? model.names.map((service,i)=>({
    service,planned:off[i],applied:off[i],ack:true
  })).sort((a,b)=>a.applied-b.applied) : []
  if(commands.some(c=>c.applied>end)) throw Error('Work exceeds deadline')
  const extra=mode==='extra' ? 9 : null
  const samples=[]
  for(let tick=0;tick<=end;tick++) {
    samples.push({tick,index:1})
    if(tick===extra) samples.push({tick,index:2})
  }
  return {schema:1,source:'Browser simulation',model:model.id,mode,deadline,hidden,...work,
    commands,samples,...(electrical?{electrical}:{}),coverage:work.status==='complete'?audit(model.names,off,deadline,extra,electrical):null}
}

function finish(model,record) {
  return {...record,survivors:diagnose(model.names,record.commands,record.samples,record.electrical)}
}

export function simulate(model,config) {
  const {faults}=config
  if(!Array.isArray(faults) || faults.length>2 || new Set(faults).size!==faults.length
    || faults.some(f=>!model.names.includes(f))) throw Error('Invalid fault set')
  const record=prepare(model,config)
  for(const sample of record.samples)
    sample.watts=reading(model.names,record.commands,config,sample.tick,sample.index)
  return finish(model,record)
}

// Reconstruct the public record and verify it without needing the private injection.
export function replay(model,input) {
  const expected=prepare(model,input)
  expected.samples.forEach((sample,i)=>{
    const value=input.samples[i].watts
    const missing=sample.tick===input.hidden && sample.index===1
    if(missing ? value!==null : !validReading(value,expected.electrical))
      throw Error('Invalid sample')
    sample.watts=value
  })
  const rebuilt=finish(model,expected)
  if(JSON.stringify(rebuilt)!==JSON.stringify(input) || !rebuilt.survivors.length)
    throw Error('Run does not match the model')
  return rebuilt
}

export function frame(model,run,tick) {
  const messages=run.messages.filter(e=>e.tick<=tick)
  const commands=run.commands.filter(c=>c.applied<=tick)
  const samples=run.samples.filter(s=>s.tick<=tick)
  const pending=messages.at(-1)?.depth ?? model.inputs.length
  return {messages,commands,samples,pending,watts:samples.at(-1)?.watts,
    candidates:diagnose(model.names,commands,samples,run.electrical)}
}
