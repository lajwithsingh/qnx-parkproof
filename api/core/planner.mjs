import { deliver } from './messages.mjs'
import { audit } from './diagnosis.mjs'

// Equal 1 W loads and one erasure require two readings after every off.
// Sorting by ready time is optimal by the exchange argument in the plan.
export function schedule(ready) {
  let next=1
  const off=[]
  for(const [i,time] of [...ready.entries()].sort((a,b)=>a[1]-b[1])) {
    off[i]=Math.max(time,next)
    next=off[i]+2
  }
  return off
}

export function plan(model,deadline,routes=Object.keys(model.routes)) {
  const options=routes.map(route=>{
    const work=deliver(model,route)
    if(work.status!=='complete') return {route,reason:work.status}
    const off=schedule(work.ready)
    const finish=Math.max(...off)+1
    return {route,off,finish,ready:work.ready}
  })
  const feasible=options.filter(o=>o.finish<=deadline).sort((a,b)=>a.finish-b.finish)
  return {options,winner:feasible[0]??null}
}

export function repairs(model,deadline) {
  const choices=[]
  for(const option of plan(model,deadline).options) {
    if(!option.off) continue
    const {route,off,finish,ready}=option
    const time=Math.max(deadline,finish)
    if(time<=deadline+2) choices.push({route,off,deadline:time,extra:null,cost:[Number(time>deadline),0,finish]})
    // Additional readings are independent acquisitions on immediate schedules.
    if(Math.max(...ready)>deadline) continue
    for(let tick=1;tick<=deadline;tick++) {
      if(!audit(model.names,ready,deadline,tick).witness)
        choices.push({route,off:ready,deadline,extra:tick,cost:[1,1,deadline]})
    }
  }
  return choices.filter(c=>!audit(model.names,c.off,c.deadline,c.extra).witness)
    .sort((a,b)=>a.cost[0]-b.cost[0] || a.cost[1]-b.cost[1] || a.cost[2]-b.cost[2])
}
