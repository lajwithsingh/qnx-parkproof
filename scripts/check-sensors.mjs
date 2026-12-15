// Exercises the private QNX image directly. No browser fallback.
import assert from 'node:assert/strict'
import {readSensors,stopSensors} from './sensors.mjs'
import {sensors,defaults} from '../api/core/sensors.mjs'
let previous=0n,roster
async function check(input){
  const result=await readSensors(input)
  const pids=result.replies.map(r=>r.pid)
  roster??=pids
  assert.deepEqual(pids,roster)
  assert(BigInt(result.replies[0].sent)>previous)
  previous=BigInt(result.replies.at(-1).end)
  return result
}
try{
  for(let mask=0;mask<256;mask++){
    const input=sensors.map((s,i)=>{
      const on=(mask>>i)&1
      return s.values?.[on]??on
    })
    const r=await check(input)
    if(mask===255)assert.equal(r.totalMw,18000)
  }
  for(const [i,v,watts] of [[6,44,0],[6,45,1800],[7,29,1600],[7,30,0]]){
    assert.equal((await check(defaults.with(i,v))).totalMw,watts)
  }
  assert.equal((await check(defaults)).totalMw,0)
  console.log('QNX verified 256 switch combinations, four temperature and pressure boundaries and reset. Service PIDs',roster)
}finally{stopSensors()}
