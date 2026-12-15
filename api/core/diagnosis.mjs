import {prediction,offTimes,profiles} from './electrical.mjs'
// The diagnostic API deliberately has no parameter for injected faults.
export function hypotheses(names) {
  const out=[[], ...names.map(name=>[name])]
  for(const [i,name] of names.entries()) for(const other of names.slice(i+1)) out.push([name,other])
  return out
}

export function diagnose(names,commands,samples,profile=profiles.reference) {
  const off=offTimes(names,commands)
  return hypotheses(names).filter(candidate=>samples.every(({tick,watts})=>
    watts===null || Math.abs(prediction(names,off,candidate,tick,profile)-Math.round(watts*1000))<=profile.errorMw))
}

// A hypothesis is guaranteed unique after an erasure iff every rival
// has a disjoint interval somewhere else. Overlap is not transitive.
export function audit(names,off,deadline,extra=null,profile=profiles.reference) {
  const ticks=Array.from({length:deadline},(_,i)=>i+1)
  if(extra!==null) ticks.splice(extra,0,extra)
  const sets=hypotheses(names)
  const rows=sets.map(set=>ticks.map(t=>prediction(names,off,set,t,profile)))
  const conflicts=ticks.map(()=>new Set())
  const first=[]
  for(let a=0;a<rows.length;a++)for(let b=a+1;b<rows.length;b++){
    let only=-1,robust=false
    for(let i=0;i<ticks.length;i++){
      if(Math.abs(rows[a][i]-rows[b][i])<=2*profile.errorMw)continue
      if(only!==-1){robust=true;break}
      only=i
    }
    if(robust)continue
    for(let i=0;i<ticks.length;i++)if(only===-1||only===i){
      conflicts[i].add(a).add(b)
      first[i]??={tick:ticks[i],alternatives:[sets[a],sets[b]]}
    }
  }
  const total=sets.length*ticks.length
  const unique=total-conflicts.reduce((n,c)=>n+c.size,0)
  return {unique,total,gaps:ticks.filter((_,i)=>conflicts[i].size),witness:first.find(Boolean)??null}
}
