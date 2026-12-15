// Nominal, simulated service draw. Values are illustrative, in integer mW.
export const profiles={
  reference:{mw:[1000,1000,1000,1000,1000,1000],errorMw:0},
  mixed:{mw:[1800,800,2400,600,10800,1600],errorMw:100},
  noisy:{mw:[1800,800,2400,600,10800,1600],errorMw:500}
}
export function electricalModel(input,n=6){
  if(!input || !Array.isArray(input.mw)||input.mw.length!==n||
     !Array.from(input.mw).every(v=>Number.isInteger(v)&&v>=1&&v<=100000)||
     !Number.isInteger(input.errorMw)||input.errorMw<0||input.errorMw>10000||
     Object.keys(input).sort().join()!=='errorMw,mw')throw Error('Invalid electrical model')
  return {mw:[...input.mw],errorMw:input.errorMw}
}

export function prediction(names,off,stuck,tick,profile=profiles.reference){
  return names.reduce((sum,name,i)=>sum+
    (off[i]==null||off[i]>tick||stuck.includes(name)?profile.mw[i]:0),0)
}
export const offTimes=(names,commands)=>names.map(s=>commands.find(c=>c.ack&&c.service===s)?.applied)
export const totalMw=profile=>profile.mw.reduce((a,b)=>a+b,0)

// Deterministic excitation keeps a comparison repeatable. The diagnostic
// functions never subtract this pattern or depend on its distribution.
export function reading(names,commands,{faults,hidden,electrical=profiles.reference},tick,index=1){
  if(tick===hidden&&index===1)return null
  const ideal=prediction(names,offTimes(names,commands),faults,tick,electrical)
  let x=Math.imul(2*tick+index,0x9e3779b1)
  x=Math.imul(x^(x>>>16),0x85ebca6b)
  const noise=((x^(x>>>13))>>>0)%(2*electrical.errorMw+1)-electrical.errorMw
  return Math.max(0,ideal+noise)/1000
}

export function validReading(watts,profile=profiles.reference){
  const mw=Math.round(watts*1000)
  return Number.isSafeInteger(mw)&&mw>=0&&mw/1000===watts&&mw<=totalMw(profile)+profile.errorMw
}

export function range(watts,profile=profiles.reference){
  const mw=Math.round(watts*1000)
  return [Math.max(0,mw-profile.errorMw)/1000,Math.min(totalMw(profile),mw+profile.errorMw)/1000]
}
