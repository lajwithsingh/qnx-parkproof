import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {evidence} from '../../scripts/evidence.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {simulate} from '../core/simulator.mjs'
import {normalize,meter} from '../core/guest.mjs'
import {profiles} from '../core/electrical.mjs'
import {hypotheses} from '../core/diagnosis.mjs'
import {analyze,sensorAdvice,verifyRepair} from '../core/analysis.mjs'
import {distribution,benchmark} from '../core/benchmark.mjs'

const {identity,traces,performance}=await evidence()
const config={faults:['Cache','Display'],hidden:9}
const guest=(mode,changes={})=>meter(normalize(traces[mode],identity),{...config,...changes})
const host=(mode,changes={})=>simulate(vehicle,{...config,mode,deadline:12,...changes})

test('masked evidence identifies common load, timing ambiguity and minimum schedule change',()=>{
  const before=guest('fast')
  const report=analyze(before)
  assert.deepEqual(report,analyze(guest('fast',{faults:['Cache','Telemetry']})))
  assert.deepEqual(report.findings.map(f=>f.code),['timing','ambiguous','residual'])
  assert.deepEqual(report.findings.at(-1).confirmed,['Cache'])
  assert.deepEqual(report.repair.changes,[{service:'Telemetry',from:10,to:11}])
  assert.equal(report.advice.maxErrorMw,null)
  const result=verifyRepair(before,guest(report.repair.mode))
  assert(result.verified)
  assert.deepEqual(result.after.candidates,[config.faults])
  assert.deepEqual(result.after.coverage,[264,264])
  assert.deepEqual(result.excluded,[{candidate:['Cache','Telemetry'],tick:10,index:1,watts:3,expectedW:2,errorMw:0}])
  assert.equal(result.after.simulatedWatts,2)
  assert.equal(result.after.result,'FAIL')
  assert.equal(analyze(guest('planned')).repair,null)
  assert.deepEqual(analyze(guest('planned',{faults:[]})).findings,[])
  assert(!JSON.stringify(result).includes('"faults"'))
})
test('bounded loop recovery preserves the new request and clears pending work',()=>{
  const before=guest('loop'),{findings,repair,advice}=analyze(before)
  assert.equal(advice,null)
  assert.equal(findings[0].seq,6)
  assert.equal(findings[0].from,'History')
  assert.equal(findings[0].pending,2)
  const paced=structuredClone(before)
  for(const m of paced.messages.slice(6))m.tick++
  assert.equal(analyze(paced).findings[0].lateRepeats,26)
  assert.equal(analyze(paced).repair.mode,'planned')
  paced.messages[0].tick++
  assert.equal(analyze(paced).repair,null)
  const after=guest(repair.mode)
  assert(verifyRepair(before,after).verified)
  after.messages=after.messages.filter(m=>m.to!=='Telemetry')
  assert(!verifyRepair(before,after).verified)
})
test('no repair by removing an induced stall, late event or noise, or changing the experiment',()=>{
  for(const mode of ['lost','freeze','late']){
    const r=analyze(guest(mode))
    assert.equal(r.repair,null)
    assert.equal(r.findings[0].code,mode==='late'?'late':'timeout')
    if(mode==='late')assert.equal(r.advice.maxErrorMw,null)
    else assert.equal(r.candidates,null)
  }
  assert.equal(analyze(guest('fast',{electrical:profiles.noisy})).repair,null)
  const before=guest('fast'),after=guest('planned')
  for(const wrong of [host('planned'),guest('planned',{hidden:null}),guest('planned',{electrical:profiles.mixed}),
    {...after,guest:{...after.guest,width:'1400000000'}}])assert.throws(()=>verifyRepair(before,wrong))
  assert(!verifyRepair(before,guest('planned',{faults:[]})).verified)
  after.commands[0].applied++
  assert(!verifyRepair(before,after).verified)
})
test('all 264 masked QNX comparisons preserve public evidence across both schedules',()=>{
  const base=normalize(traces.fast,identity),planned=normalize(traces.planned,identity)
  for(const faults of hypotheses(vehicle.names))for(let hidden=1;hidden<=12;hidden++){
    const input={hidden,faults}
    const result=verifyRepair(meter(base,input),meter(planned,input))
    assert(result.verified)
    assert.deepEqual(result.after.candidates,[faults])
    assert.equal(result.after.result,faults.length?'FAIL':hidden===12?'INCONCLUSIVE':'PASS')
  }
})
test('sensor bound handles touching intervals, duplicate acquisitions, and custom extremes',()=>{
  for(const [electrical,limit] of [[undefined,499],[profiles.noisy,299],[profiles.mixed,299],
    [{mw:Array(6).fill(1),errorMw:1},0],[{mw:Array(6).fill(100000),errorMw:0},49999]]){
    const advice=sensorAdvice(guest('planned',{electrical}))
    assert.equal(advice.maxErrorMw,limit)
    assert.equal(advice.atLimit,264)
    assert(advice.firstFailure<264)
    if(limit===299)assert.equal(advice.firstFailure,120)
  }
  const before=host('fast',{deadline:11}),after=host('extra',{deadline:11})
  assert.equal(analyze(before).repair.mode,'extra')
  assert.equal(sensorAdvice(after).maxErrorMw,499)
  assert(verifyRepair(before,after).verified)
})
test('benchmark uses nearest ranks and population spread',()=>{
  assert.deepEqual(distribution([3,1]),{count:2,mean:2,stdDev:1,p50:1,p95:3,p99:3,max:3})
  assert.equal(distribution(Array.from({length:100},(_,i)=>100-i)).p95,95)
  assert.throws(()=>distribution([]))
  assert.throws(()=>distribution([-1]))
})
test('saved benchmark reproduces from original sender timestamps',async()=>{
  const saved=JSON.parse(await readFile(new URL('../../runs/benchmark/planned.json',import.meta.url)))
  const report=benchmark(performance.traces,identity,'planned')
  assert.deepEqual(report,saved.report)
  assert.equal(report.allNs.count,report.boots.length*17)
  assert.equal(report.workNs.count,report.boots.length*11)
  assert.equal(report.offNs.count,report.boots.length*6)
  assert.equal(Object.values(report.byServiceNs).reduce((n,r)=>n+r.count,0),report.allNs.count)
  const worst=JSON.parse(saved.traces[report.worst.boot-1].split('\n')[report.worst.seq])
  assert.equal(Number(BigInt(worst.end)-BigInt(worst.sent)),report.allNs.max)
})
test('benchmark rejects replay duplication, mixed scenarios, stale builds and missing data',()=>{
  const raw=traces.planned
  for(const other of [raw,' '+raw,traces.lost,traces.fast,raw.slice(0,-20),raw.replace(identity.build,'old')])
    assert.throws(()=>benchmark([raw,other],identity,'planned'))
  assert.throws(()=>benchmark([raw],identity,'planned'))
  assert.throws(()=>benchmark([traces.loop,traces.loop],identity,'loop'))
})
