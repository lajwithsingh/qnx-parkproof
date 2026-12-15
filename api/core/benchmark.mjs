import {normalize} from './guest.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'

export const benchmarkModes=['planned','fast','suppressed','baseline']
const elapsed=(a,b)=>Number(BigInt(b)-BigInt(a))

// All samples use the sender's monotonic clock, including time spent waiting
// for the receiving process. Percentiles use observed values (nearest rank).
export function distribution(ns){
  if(!ns.length||!ns.every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid timing sample')
  const sorted=[...ns].sort((a,b)=>a-b)
  const count=ns.length
  const rank=p=>sorted[Math.ceil(count*p/100)-1]
  const mean=ns.reduce((n,v)=>n+v,0)/count
  const stdDev=Math.sqrt(ns.reduce((n,v)=>n+(v-mean)**2,0)/count)
  return {count,mean,stdDev,p50:rank(50),p95:rank(95),p99:rank(99),max:sorted.at(-1)}
}

export function benchmark(traces,identity,mode){
  if(!benchmarkModes.includes(mode)||!Array.isArray(traces)||traces.length<2||traces.length>100)
    throw Error('Choose a supported scenario and 2–100 boots')
  const samples=[],seen=new Set()
  let release
  const boots=traces.map((raw,index)=>{
    const run=normalize(raw,identity)
    const h=run.guest
    release??=h.release
    if(run.status!=='complete'||run.mode!==mode||h.release!==release||h.width!=='100000000')
      throw Error('Expected matching complete QNX captures at 100 ms')
    const fingerprint=JSON.stringify([h.origin,...[...run.messages,...run.commands].map(e=>[e.sent,e.end])])
    if(seen.has(fingerprint))throw Error('Repeated capture')
    seen.add(fingerprint)
    const rows=[...run.messages,...run.commands].map(e=>({
      boot:index+1,seq:e.seq,service:e.to??e.service,kind:e.to?'work':'off',
      ns:elapsed(e.sent,e.end),late:e.to?e.tick>e.due:e.applied>e.planned
    }))
    samples.push(...rows)
    return {boot:index+1,late:rows.filter(r=>r.late).length,peakNs:Math.max(...rows.map(r=>r.ns)),
      startupNs:elapsed(h.launch,h.origin),shutdownNs:elapsed(h.origin,run.end)}
  })
  const stats=rows=>distribution(rows.map(r=>r.ns))
  return {mode,release,build:identity.build,model:identity.model,tickMs:100,boots,
    late:boots.reduce((n,b)=>n+b.late,0),worst:samples.reduce((a,b)=>a.ns>=b.ns?a:b),
    allNs:stats(samples),workNs:stats(samples.filter(r=>r.kind==='work')),offNs:stats(samples.filter(r=>r.kind==='off')),
    byServiceNs:Object.fromEntries(vehicle.names.map(name=>[name,stats(samples.filter(r=>r.service===name))])),
    startupNs:distribution(boots.map(b=>b.startupNs)),shutdownNs:distribution(boots.map(b=>b.shutdownNs))}
}
