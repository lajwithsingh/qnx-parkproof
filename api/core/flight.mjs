import {vehicle} from '../../scenarios/demo/vehicle.mjs'

// Only normalized guest records enter here. Times stay in integer nanoseconds
// until presentation. Sample boundaries are reconstructed, not guest IPC.
export function flight(run) {
  const h=run.guest,events=[]
  const origin=BigInt(h.origin),width=BigInt(h.width)
  function add(type,name,time,tick,label,detail,fields={}){
    const ns=BigInt(time)-origin
    const pid=name==='Runner'?h.runner:h.pids[vehicle.names.indexOf(name)]
    events.push({type,name,pid,ns:Number(ns),tick,label,detail,...fields})
  }
  add('life','Runner',h.launch,0,'Launch','Runner began starting six service processes.')
  vehicle.names.forEach((name,i)=>{
    const [start,ready]=h.startup[i]
    add('life',name,start,0,'Started','The service entered its handler.')
    add('life',name,ready,0,'Ready','Startup handshake complete. The IPC channel is connected.')
  })
  add('life','Runner',origin,0,'Clock origin','All six services are ready. Guest tick 1 begins here.')
  function exchange(e,name,tick,type,title,description,fields={}){
    const duration=Number(BigInt(e.end)-BigInt(e.sent))
    const phases=[['Send',e.sent]]
    if(e.received) phases.push(['Receive',e.received])
    if(e.appliedNs) phases.push(['Apply',e.appliedNs])
    phases.push([type==='timeout'?'Timeout':'Return',e.end])
    add(type,name,e.sent,tick,title,description,{seq:e.seq,duration,
      phases:phases.map(([phase,t])=>[phase,Number(BigInt(t)-origin)]),...fields})
  }
  run.messages.forEach((e,i)=>{
    exchange(e,e.to,e.tick,'work',e.from+' → '+e.to,
      e.request+' · '+e.kind+' · '+(e.suppressed?'Duplicate suppressed':e.repeated?'Repeated':'Delivered')+
      ' · '+e.depth+' pending',{delivery:i,repeat:e.repeated,late:e.tick>e.due})
  })
  for(const c of run.commands){
    exchange(c,c.service,c.applied,'off','Off ACK',
      'Planned tick '+c.planned+' · applied tick '+c.applied+' · software acknowledged',
      {late:c.applied>c.planned})
  }
  const x=run.interruption
  if(x)exchange(x,x.service,x.tick,'timeout','IPC timeout',
    (x.event==='off'?'Off command':'Work request')+' · no reply · '+x.depth+' pending. Receiver timing unavailable.')
  for(const s of run.samples){
    add('meter','Meter',origin+width*BigInt(s.tick),s.tick,s.watts===null?'Gap':s.watts+' W',
      'Simulated shared meter · '+(s.watts===null?'Reading hidden':'±'+(run.electrical?.errorMw??0)+' mW'),
      {gap:s.watts===null})
  }
  if(run.reaped){
    const last=Math.max(run.samples.at(-1).tick,x?.tick??0,run.messages.at(-1)?.tick??0,...run.commands.map(c=>c.applied))
    add('life','Runner',run.end,last,'Run '+run.status,'Dispatch finished · '+run.pending.length+' pending.',{cleanup:true})
    run.reaped.forEach((time,i)=>add('life',vehicle.names[i],time,last,'Exited',
      'Runner cleanup confirmed termination with waitpid. The off command only changes software state.',{cleanup:true}))
  }
  // A sample at a shared boundary precedes work for the following tick.
  return events.sort((a,b)=>a.ns-b.ns||a.tick-b.tick||Number(a.cleanup??false)-Number(b.cleanup??false))
}
