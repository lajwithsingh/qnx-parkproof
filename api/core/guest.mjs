import {electricalModel,reading,validReading,offTimes} from './electrical.mjs'
import {vehicle as model} from '../../scenarios/demo/vehicle.mjs'
import {simulate,modes} from './simulator.mjs'
import {audit,diagnose} from './diagnosis.mjs'

export const scenarios={
  baseline:modes.baseline, loop:modes.loop, suppressed:modes.suppressed,
  fast:modes.fast, planned:modes.planned, late:'Delay Display by one tick',
  freeze:'Freeze Cache', lost:'Withhold Display ACK'
}
const names=model.names, senders=[...names,'Charger','Driver']
const expect=(v,reason)=>{if(!v)throw Error('Invalid guest trace · '+reason)}
const pid=n=>Number.isSafeInteger(n)&&n>0
const ns=s=>{
  expect(typeof s==='string'&&/^\d{1,20}$/.test(s),'clock format')
  return BigInt(s)
}
const exact=(o,keys)=>expect(Object.keys(o).sort().join(' ')===keys.split(' ').sort().join(' '),'unexpected fields')

// Rebuild only the expected logical order. All actual times and PIDs come from IPC.
export function normalize(raw,identity){
  return readTrace(raw,identity,false)
}
function readTrace(raw,identity,partial){
  expect(typeof raw==='string' && raw.length<=64000,'size')
  const events=raw.trim().split('\n').map(l=>JSON.parse(l))
  const h=events.shift(), tail=partial?null:events.pop()
  exact(h,'schema os release mode build model origin width runner pids launch startup')
  expect(h.schema===2 && h.os==='QNX' && typeof h.release==='string' && /^8\.0\.\d+$/.test(h.release),'platform')
  expect(typeof h.mode==='string'&&Object.hasOwn(scenarios,h.mode)&&h.model===identity.model&&h.build===identity.build,'scenario or build')
  expect(Array.isArray(h.pids)&&h.pids.length===6&&[...h.pids,h.runner].every(pid)
    &&new Set([...h.pids,h.runner]).size===7,'process roster')
  const width=ns(h.width),origin=ns(h.origin)
  expect((width===100000000n||width===1400000000n) && origin>0n,'tick width')
  let lifecycle=ns(h.launch)
  expect(lifecycle>0n&&origin-lifecycle<10000000000n&&Array.isArray(h.startup)&&h.startup.length===6,'startup')
  for(const pair of h.startup){
    expect(Array.isArray(pair)&&pair.length===2&&ns(pair[0])>=lifecycle&&ns(pair[1])>=ns(pair[0])
      &&ns(pair[1])<=origin,'startup order')
    lifecycle=ns(pair[1])
  }
  const tick=t=>Number((ns(t)-origin)/width)+1
  const timeout=['lost','freeze'].includes(h.mode)
  const mode=Object.hasOwn(modes,h.mode)?h.mode:'planned'
  const expected=simulate(model,{mode,deadline:12,faults:[],hidden:null})
  const order=[...expected.messages,...expected.commands].sort((a,b)=>(a.tick??a.planned)-(b.tick??b.planned))
  const status=timeout?'timeout':expected.status
  const count=timeout?(h.mode==='lost'?15:2):order.length
  expect(events.length<=count,'too many events')
  if(!partial){
    exact(tail,'status count pending end reaped')
    expect(tail.status===status && events.length===tail.count && events.length===count,'truncated run or wrong status')
  }
  const messages=[],commands=[],off=Array(6)
  let prev=origin,depth=model.inputs.length,interruption=null
  for(const [i,event] of events.entries()){
    const e=order[i],work=!!e.to,service=e.to??e.service,index=names.indexOf(service)
    const failed=timeout&&i===count-1
    exact(event,'seq event due pid to sent end depth'+(work?' request kind from':'')+
      (failed?' timeout':work?' received repeat skip':' received applied'))
    expect(event.seq===i+1 && event.pid===h.pids[index] && event.to===index &&
      event.event===(work?'work':'off') && event.due===(e.tick??e.planned),'sequence or recipient')
    const sent=ns(event.sent),end=ns(event.end)
    expect(sent>=prev && tick(event.sent)>=event.due && end>=sent && end-origin<30000000000n,'IPC timing')
    prev=end
    if(work) expect(event.request===Number(e.request.slice(1))-1&&event.kind===model.idempotent.indexOf(e.kind)
      &&event.from===senders.indexOf(e.from),'route')
    if(failed){
      expect(event.timeout===true&&end-sent>=1000000000n&&
        (h.mode==='lost'?(!work&&service==='Display'):(work&&service==='Cache')),'missing timeout')
      interruption={service,event:event.event,tick:event.due,pid:event.pid,depth,seq:event.seq,sent:event.sent,end:event.end}
    } else {
      const received=ns(event.received)
      expect(sent<=received && received<=end,'receive time')
      const timing={pid:event.pid,sent:event.sent,received:event.received,end:event.end,seq:event.seq}
      if(work){
        expect(event.repeat===Number(e.repeated)&&event.skip===Number(e.suppressed),'duplicate decision')
        depth=e.depth
        messages.push({...e,...timing,due:e.tick,tick:tick(event.received)})
      }else{
        expect(received<=ns(event.applied)&&ns(event.applied)<=end,'application time')
        off[index]=tick(event.applied)
        commands.push({...e,...timing,appliedNs:event.applied,applied:off[index]})
      }
    }
    expect(event.depth===depth,'queue depth')
  }
  if(partial)return {guest:h,messages,commands,interruption,depth,next:order[events.length]}
  expect(tail.pending===depth&&ns(tail.end)>=prev&&ns(tail.end)-origin<30000000000n,'trailer')
  expect(status!=='complete'||ns(tail.end)>=origin+12n*width,'early finish')
  lifecycle=ns(tail.end)
  expect(Array.isArray(tail.reaped)&&tail.reaped.length===6,'missing process exits')
  for(const time of tail.reaped){
    expect(ns(time)>=lifecycle&&ns(time)-origin<30000000000n,'cleanup order')
    lifecycle=ns(time)
  }
  const ready=names.map(s=>Math.max(1,...messages.filter(m=>m.to===s).map(m=>m.tick)))
  const coverage=status==='complete'?audit(names,off,12):null
  return {schema:2,source:'Recorded QNX 8.0 / QEMU',mode:h.mode,deadline:12,
    status,route:expected.route,messages,commands,ready,interruption,coverage,
    pending:expected.pending.length?expected.pending:Array(depth).fill(null),guest:h,end:tail.end,reaped:tail.reaped,raw}
}

// Provisional events can animate the stage. Only a full, independently
// validated trace and an explicit server commit can replace the last replay.
export function liveReader(mode,identity){
  let raw='',partial,committed=0,final=null,verified=false
  return {
    accept(packet){
      expect(!verified && Object.keys(packet).length===1,'stream framing')
      if(final){
        expect(packet.verified===true,'unverified stream')
        verified=true
        return
      }
      if(Object.hasOwn(packet,'tick')){
        const next=partial?.next
        expect(partial&&!partial.interruption && packet.tick===committed+1 && packet.tick<=12 &&
          (!next||(next.tick??next.planned)>packet.tick),'unexpected meter boundary')
        committed=packet.tick
      }else{
        const line=packet.line
        expect(typeof line==='string' && !/[\r\n]/.test(line),'stream record')
        raw+=line+'\n'
        const event=JSON.parse(line)
        if(Object.hasOwn(event,'status')){
          final=normalize(raw,identity)
          expect(final.status!=='complete'||committed===12,'missing meter boundary')
          return
        }
        partial=readTrace(raw,identity,true)
        expect(partial.guest.mode===mode&&partial.guest.width==='1400000000','live mode')
        expect(!event.seq||event.due===committed+1,'out-of-order tick')
      }
      return {...partial,committed}
    },
    finish(){
      expect(verified,'interrupted stream')
      return final
    }
  }
}

// Simulated electrical faults stay on the host. Replaying a masked export
// never needs access to the original injection.
export function meter(record,{hidden=null,faults=[],electrical},provided){
  if(electrical!==undefined)electrical=electricalModel(electrical)
  expect(hidden===null||Number.isInteger(hidden)&&hidden>0&&hidden<=12,'mask')
  expect(Array.isArray(faults)&&faults.length<=2&&new Set(faults).size===faults.length
    &&faults.every(s=>names.includes(s)),'loads')
  const last=record.status==='complete'?12:(record.interruption?.tick??record.messages.at(-1).tick)-1
  const samples=Array.from({length:last+1},(_,tick)=>{
    const watts=provided?provided[tick]?.watts:reading(names,record.commands,{hidden,faults,electrical},tick)
    expect(tick===hidden?watts===null:validReading(watts,electrical),'meter')
    return {tick,index:1,watts}
  })
  const survivors=diagnose(names,record.commands,samples,electrical)
  expect(survivors.length,'inconsistent power')
  const coverage=record.status==='complete'&&electrical?
    audit(names,offTimes(names,record.commands),12,null,electrical):record.coverage
  return {...record,coverage,hidden,samples,survivors,...(electrical?{electrical}:{})}
}

export function replayGuest(input,identity){
  const run=meter(normalize(input.raw,identity),{hidden:input.hidden,electrical:input.electrical},input.samples)
  expect(JSON.stringify(run)===JSON.stringify(input),'modified replay')
  return run
}
