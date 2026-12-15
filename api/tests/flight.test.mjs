import test from 'node:test'
import assert from 'node:assert/strict'
import {evidence} from '../../scripts/evidence.mjs'
import {normalize,meter} from '../core/guest.mjs'
import {flight} from '../core/flight.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'

const {identity,traces}=await evidence()
test('all eight QNX recordings merge measured service lifetimes, IPC, ACKs and masked meter samples',()=>{
  for(const raw of Object.values(traces)){
    const r=meter(normalize(raw,identity),{hidden:1}),rows=flight(r)
    assert(rows.every((e,i)=>i===0||rows[i-1].ns<=e.ns))
    for(const [i,name] of vehicle.names.entries()){
      const lane=rows.filter(e=>e.name===name)
      assert(lane.every(e=>e.pid===r.guest.pids[i]))
      assert.deepEqual(lane.filter(e=>e.type==='life').map(e=>e.label),['Started','Ready','Exited'])
      assert(lane[0].ns<=lane[1].ns&&lane[1].ns<=0)
      assert(lane.at(-1).cleanup)
    }
    assert.equal(rows.filter(e=>e.seq).length,r.messages.length+r.commands.length+Number(!!r.interruption))
    assert.equal(rows.filter(e=>e.type==='meter').length,r.samples.length)
    for(const e of rows.filter(e=>e.type==='meter')){
      assert.equal(e.ns,e.tick*Number(r.guest.width))
      if(e.tick===1)assert.equal(e.label,'Gap')
    }
    for(const e of rows.filter(e=>e.seq)){
      assert.equal(e.duration,e.phases.at(-1)[1]-e.ns)
      if(e.type==='work')assert.equal(r.messages[e.delivery].seq,e.seq)
      if(e.type==='timeout')assert.deepEqual(e.phases.map(p=>p[0]),['Send','Timeout'])
    }
  }
})
test('flight recorder separates actual delayed application from return and process exit',()=>{
  const r=meter(normalize(traces.late,identity),{})
  const row=flight(r).find(e=>e.type==='off'&&e.name==='Display')
  assert(row.late)
  assert.equal(row.tick,10)
  assert.deepEqual(row.phases.map(p=>p[0]),['Send','Receive','Apply','Return'])
  assert(row.phases[2][1]>=9*Number(r.guest.width))
  const partial=flight({...r,reaped:undefined})
  assert(!partial.some(e=>e.cleanup))
})
test('missing or impossible lifecycle timestamps invalidate a run',()=>{
  for(const change of [
    a=>a[0].startup.pop(),a=>a[0].startup[0][0]='0',
    a=>a[0].startup[1][1]=a[0].launch,a=>a[0].startup[5][1]=a.at(-1).end,
    a=>a.at(-1).reaped.pop(),a=>a.at(-1).reaped[3]=a[0].origin,
    a=>a.at(-1).reaped.reverse()
  ]){
    const rows=traces.planned.trim().split('\n').map(JSON.parse)
    change(rows)
    assert.throws(()=>normalize(rows.map(e=>JSON.stringify(e)).join('\n'),identity))
  }
})
