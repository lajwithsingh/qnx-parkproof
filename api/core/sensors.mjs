import {profiles} from './electrical.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'

// Index order matches the virtual sensor bus in guest/sensors.c.
export const sensors=[
  {name:'Charge port',service:0,states:['Unplugged','Plugged in']},
  {name:'Driver door',service:4,states:['Closed','Open']},
  {name:'Seat',service:4,states:['Empty','Occupied']},
  {name:'Tailgate',service:3,states:['Closed','Open']},
  {name:'Key fob',service:1,states:['Away','Nearby']},
  {name:'Phone',service:2,states:['Idle','Syncing']},
  {name:'Battery',service:0,values:[24,52],unit:'°C'},
  {name:'Rear tire',service:5,values:[36,24],unit:'psi'}
]
export const defaults=sensors.map(s=>s.values?.[0]??0)
export function checkInput(input){
  if(!Array.isArray(input)||input.length!==8||!sensors.every((s,i)=>Number.isInteger(input[i])&&
    (i===6?input[i]>=0&&input[i]<=70:i===7?input[i]>=10&&input[i]<=50:input[i]===0||input[i]===1)))
    throw Error('Invalid sensor input')
}
export const asserted=(i,value)=>i===6?value>=45:i===7?value<30:!!value
export function preview(input){
  checkInput(input)
  const replies=vehicle.names.map((_,service)=>{
    const reasons=sensors.reduce((mask,s,i)=>s.service===service&&asserted(i,input[i])?mask|(1<<i):mask,0)
    return {service,reasons,mw:reasons?profiles.mixed.mw[service]:0}
  })
  return {input:[...input],replies,totalMw:replies.reduce((sum,r)=>sum+r.mw,0)}
}
export function verifiedSensors(result,input,seq){
  const expected=preview(input)
  const pid=p=>Number.isSafeInteger(p)&&p>0
  const fail=()=>{throw Error('Sensor response mismatch')}
  if(result?.os!=='QNX'||typeof result.release!=='string'||!/^8\.0\.\d+$/.test(result.release)||
     !pid(result.runner)||!pid(result.seq)||result.seq!==seq||
     JSON.stringify(result.input)!==JSON.stringify(input)||result.totalMw!==expected.totalMw||
     !Array.isArray(result.replies)||result.replies.length!==6)fail()
  const seen=new Set([result.runner])
  let last=0n
  for(const [i,r] of result.replies.entries()){
    const e=expected.replies[i]
    if(!pid(r.pid)||seen.has(r.pid)||r.service!==i||r.mw!==e.mw||r.reasons!==e.reasons||
      ![r.sent,r.received,r.end].every(t=>typeof t==='string'&&/^\d{1,20}$/.test(t))||
      BigInt(r.sent)<last||BigInt(r.sent)>BigInt(r.received)||BigInt(r.received)>BigInt(r.end))fail()
    seen.add(r.pid)
    last=BigInt(r.end)
  }
  return result
}
