import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {evidence} from '../../scripts/evidence.mjs'
import {normalize,meter,replayGuest} from '../core/guest.mjs'
import {verdict,energyKWh} from '../core/release.mjs'
import {sequence} from '../../web/playback.mjs'

const {traces,identity}=await evidence()
const record=name=>normalize(traces[name],identity)
const pair=['Cache','Display']
const replay=(name,hidden=9,faults=pair)=>meter(record(name),{hidden,faults})
test('QNX probe records a reply and a bounded missing reply',async()=>{
  for (const name of ['probe','timeout']){
    const data=await readFile('runs/probe/'+name+'.ndjson','utf8')
    const [receive,end]=data.trim().split('\n').map(JSON.parse)
    assert.equal(receive.os,'QNX')
    assert.match(receive.release,/^8\.0\./)
    assert.notEqual(receive.client,receive.server)
    for(const id of ['request','client','server'])assert.equal(receive[id],end[id])
    assert.equal(receive.event,'receive')
    assert.equal(end.event,name==='probe'?'reply':'timeout')
    assert(BigInt(end.sent_ns)<=BigInt(receive.received_ns)&&BigInt(receive.received_ns)<=BigInt(end.end_ns))
    if(name==='timeout')assert(BigInt(end.end_ns)-BigInt(end.sent_ns)>=2000000000n)
  }
})
test('eight native scenarios preserve guest timing and replay their masked exports',()=>{
  assert.equal(Object.keys(traces).length,8)
  for (const name of Object.keys(traces)){
    const run=replay(name)
    assert.equal(new Set([...run.guest.pids,run.guest.runner]).size,7)
    assert.equal(sequence(run).filter(s=>s.message).length,run.messages.length)
    assert(!('faults' in run))
    assert.deepEqual(replayGuest(JSON.parse(JSON.stringify(run)),identity),run)
    if(run.status==='complete')assert.equal(run.samples[9].watts,null)
  }
})
test('R1 loop is bounded, then duplicate suppressed without dropping R2',()=>{
  const loop=record('loop'), fixed=record('suppressed')
  assert.equal(loop.messages.length,32)
  assert.equal(loop.pending.length,2)
  assert.equal(loop.coverage,null)
  assert(fixed.messages.some(e=>e.request==='R1'&&e.suppressed))
  assert(fixed.messages.some(e=>e.request==='R2'&&e.to==='Telemetry'&&!e.suppressed))
  assert.equal(fixed.pending.length,0)
})
test('actual command times determine loss coverage and delayed Display breaks separation',()=>{
  const expected={baseline:244,fast:254,planned:264,late:254}
  for(const [name,n] of Object.entries(expected))assert.equal(record(name).coverage.unique,n)
  assert.deepEqual(replay('planned').survivors,[pair])
  assert.deepEqual(replay('fast'),replay('fast',9,['Cache','Telemetry']))
  const delayed=replay('late',10)
  assert.deepEqual(delayed.survivors,[pair,['Cache','Telemetry']])
  assert.equal(delayed.commands.find(c=>c.service==='Display').applied,10)
  assert.equal(delayed.samples.at(-1).watts,2)
})
test('work timeout and off timeout keep pending work without claiming final power',()=>{
  for(const name of ['freeze','lost']){
    const r=replay(name)
    assert.equal(r.status,'timeout')
    assert.equal(r.interruption.service,name==='freeze'?'Cache':'Display')
    assert.equal(r.commands.length,name==='freeze'?0:4)
    assert(r.pending.length>0)
    assert.equal(verdict(r).simulatedWatts,null)
    assert.equal(verdict(r).result,'FAIL')
  }
})
function edit(change){
  const lines=traces.planned.trim().split('\n').map(JSON.parse)
  change(lines)
  return normalize(lines.map(e=>JSON.stringify(e)).join('\n'),identity)
}
test('boundary timestamps belong to the next tick',()=>{
  const r=edit(lines=>{
    const off=lines.find(e=>e.event==='off'&&e.to===4)
    off.end=off.applied=String(BigInt(lines[0].origin)+900000000n)
  })
  assert.equal(r.commands[4].applied,10)
  assert.equal(r.coverage.unique,254)
})
test('reject truncated, reordered, corrupted or inconsistent evidence',()=>{
  for(const mutate of [
    a=>a.pop(),a=>a.splice(2,1),a=>a[0].model='invalid',a=>a[0].build='invalid',
    a=>a[0].pids[0]=a[0].runner,a=>a[1].pid=1,a=>a[1].received='1',
    a=>a[1].end='3',a=>a[1].to=4,a=>a[2].seq=1,a=>a[2].skip=1,
    a=>a[2].depth=99,a=>a.at(-1).pending=1,a=>a[0].faults=pair
  ])assert.throws(()=>edit(mutate))
  const forged=replay('planned')
  forged.samples[9].watts=3
  assert.throws(()=>replayGuest(forged,identity))
})
test('release decision distinguishes a diagnosable fault from healthy shutdown',()=>{
  assert.equal(verdict(replay('planned')).result,'FAIL')
  assert.equal(verdict(replay('planned',9,[])).result,'PASS')
  assert.equal(verdict(replay('planned',12,[])).result,'INCONCLUSIVE')
  assert.equal(verdict(replay('fast',9,[])).result,'FAIL')
  assert.equal(energyKWh(2,30,1),1.44)
  assert.equal(energyKWh(2,365,100),1752)
  assert.throws(()=>energyKWh(1,NaN,0))
})
test('verification CLI returns distinct pass, fail and inconclusive codes',async()=>{
  for(const [loads,gap,code] of [['none',9,0],['Cache,Display',9,1],['none',12,2]]){
    const res=spawn(process.execPath,['scripts/verify.mjs','runs/guest/planned.ndjson',loads,String(gap)])
    let output=''
    res.stdout.on('data',chunk=>output+=chunk)
    const status=await new Promise((resolve,reject)=>res.once('error',reject).once('close',resolve))
    assert.equal(status,code)
    assert.equal(JSON.parse(output).result,['PASS','FAIL','INCONCLUSIVE'][code])
  }
})

test('saved comparison replays preserve the same evidence and separate the healthy control',async()=>{
  for(const [mode,gap] of [['baseline',9],['loop',9],['suppressed',9],['fast',9],['planned',9],
    ['planned',10],['late',10],['lost',9],['freeze',9],['control',9]]){
    const json=await readFile('runs/release/'+mode+'-gap-'+gap+'.json','utf8')
    const r=replayGuest(JSON.parse(json),identity)
    const control=mode==='control'
    assert.deepEqual(r,replay(control?'planned':mode,gap,control?[]:pair))
    assert.equal(verdict(r).result,control?'PASS':'FAIL')
  }
})
