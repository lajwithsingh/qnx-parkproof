import {readSensors,stopSensors} from './sensors.mjs'
import {writeFile} from 'node:fs/promises'
import {defaults} from '../api/core/sensors.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
import assert from 'node:assert/strict'

const traces=[]
try{
  let previous=await readSensors(defaults)
  const roster=r=>r.replies.map(w=>w.pid)
  for(const [i,name] of vehicle.names.entries()){
    const packets=[]
    const test=await readSensors(defaults,i,event=>packets.push(event))
    assert.deepEqual(roster(test.before),roster(previous))
    previous=await readSensors(defaults)
    assert.deepEqual(roster(previous),roster(test.after))
    traces.push(packets)
    console.log(name,test.timeout.error,test.timeout.pid,'→',test.restarted.pid,'· verified six replies')
  }
  if(process.argv.includes('--record'))await writeFile('runs/recovery.json',JSON.stringify(traces)+'\n')
}finally{stopSensors()}
