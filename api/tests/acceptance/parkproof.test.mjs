import test from 'node:test'
import assert from 'node:assert/strict'
import { vehicle } from '../../../scenarios/demo/vehicle.mjs'
import { deliver } from '../../core/messages.mjs'
import { hypotheses, diagnose, audit } from '../../core/diagnosis.mjs'
import { plan, schedule } from '../../core/planner.mjs'
import { simulate, replay } from '../../core/simulator.mjs'

const names = vehicle.names
const fast = [1,3,5,7,9,10]
const optimal = [1,3,5,7,9,11]
const fixture = { mode:'fast', deadline:12, faults:['Cache','Display'], hidden:9 }
const run = changes => simulate(vehicle, {...fixture, ...changes})

test('healthy_shutdown and scenario_round_trip', () => {
  const report = run({mode:'planned', faults:[], hidden:null})
  assert.deepEqual(report.samples.map(s=>s.watts), [6,5,5,4,4,3,3,2,2,1,1,0,0])
  assert.deepEqual(replay(vehicle, JSON.parse(JSON.stringify(report))), report)
  assert.deepEqual(report.survivors, [[]])
})
test('same_id_cycle stops with unfinished work, cycle terminates after suppression', () => {
  const loop = run({mode:'loop'})
  assert.equal(loop.status,'limit')
  assert.equal(loop.messages.length,32)
  assert(loop.pending.some(e=>e.request==='R2'))
  assert(loop.pending.some(e=>e.request==='R1'))
  assert.equal(loop.samples.at(-1).tick,1)
  const fixed = run({mode:'suppressed'})
  assert.equal(fixed.pending.length,0)
  assert.equal(fixed.messages.filter(e=>e.suppressed).length,1)
  assert(fixed.messages.some(e=>e.request==='R2' && e.to==='Telemetry'))
  assert.deepEqual(fixed.ready,[2,3,5,7,9,10])
  assert.deepEqual(run().ready,fast)
})
test('empty_queue_two_watts, missing boundary and truth isolation', () => {
  const r = run()
  assert.equal(r.samples.at(-1).watts,2)
  assert.equal(r.samples[9].watts,null)
  assert.equal(r.commands.length,6)
  assert.deepEqual(r.survivors, [['Cache','Display'], ['Cache','Telemetry']])
  assert.deepEqual(r,run({faults:['Cache','Telemetry']}))
  assert.deepEqual(run({mode:'planned'}).survivors,[fixture.faults])
  assert.deepEqual(diagnose(names,r.commands,[{tick:1,watts:8}]),[])
})
test('all 264 lost sample cases and 22 intact traces', () => {
  for (const faults of hypotheses(names)) for(let hidden=0;hidden<=12;hidden++) {
    const r = run({mode:'planned',faults,hidden:hidden || null})
    assert.deepEqual(r.survivors,[faults])
  }
  assert.equal(audit(names,fast,12).unique,254)
  assert.equal(audit(names,[2,3,5,7,9,10],12).unique,244)
  assert.equal(audit(names,optimal,12).unique,264)
  assert.equal(audit(names,optimal.with(4,10),12).unique,254)
})
test('eleven_tick_conflict, slow_only_needs_thirteen and planned_commands_respect_last_delivery', () => {
  assert.equal(plan(vehicle,11).winner,null)
  assert.deepEqual(plan(vehicle,12).winner.off,optimal)
  assert.equal(plan(vehicle,12,['slow']).winner,null)
  assert.equal(plan(vehicle,13,['slow']).winner.finish,13)
  assert.deepEqual(schedule([5,1,2]),[5,1,3])
  const late = structuredClone(vehicle)
  late.common.find(e=>e[2]==='Display')[3]=10
  assert.equal(plan(late,12).winner,null)
  assert.throws(()=>deliver(vehicle,'unknown'))
  late.common.pop()
  assert.equal(plan(late,13).winner,null)
})

test('reject_bad_schema and incomplete records', () => {
  const r=run()
  for (const edit of [{source:'QNX'}, {schema:2}, {messages:[]}, {commands:[]}, {samples:r.samples.slice(0,-1)}])
    assert.throws(()=>replay(vehicle,{...r,...edit}))
  assert.throws(()=>run({hidden:0}))
  assert.throws(()=>run({faults:['Cache','Cache']}))
  assert.throws(()=>run({mode:'planned',deadline:11}))
})

test('one_tick_repair and extra acquisition each resolve the conflict',async()=>{
  const {repairs}=await import('../../core/planner.mjs')
  const options=repairs(vehicle,11)
  assert.deepEqual(options.map(o=>o.cost),[[1,0,12],[1,0,13],[1,1,11]])
  for(const o of options){
    const record=run({deadline:o.deadline,mode:o.extra?'extra':o.route==='slow'?'slowPlan':'planned'})
    assert.equal(record.route,o.route)
    assert.deepEqual(record.commands.map(c=>c.applied),o.off)
    assert.equal(record.coverage.unique,record.coverage.total)
    assert.deepEqual(replay(vehicle,record),record)
  }
})
test('release_replay verifies every masked demo',async()=>{
  const {modes}=await import('../../core/simulator.mjs')
  for(const mode of Object.keys(modes)){
    const r=run({mode,deadline:mode==='slowPlan'?13:12})
    assert.deepEqual(replay(vehicle,JSON.parse(JSON.stringify(r))),r)
    assert.equal('faults' in r,false)
  }
})
