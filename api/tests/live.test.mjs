import test from 'node:test'
import assert from 'node:assert/strict'
import {evidence} from '../../scripts/evidence.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {newRound} from '../core/challenge.mjs'
import {liveReader,normalize} from '../core/guest.mjs'
import {receiveStream} from '../core/stream.mjs'

const {traces,identity}=await evidence()
const planned=normalize(traces.planned,identity)
test('blind challenge covers 15 pairs × 12 hidden readings with no early reveal',()=>{
  const seen=new Set()
  for(let index=0;index<15;index++)for(let gap=0;gap<12;gap++){
    const round=newRound(n=>n===15?index:gap)
    assert.equal(JSON.stringify(round),JSON.stringify({hidden:gap+1}))
    assert.throws(()=>round.submit(vehicle.names.slice(0,2)))
    const r=round.measure(planned)
    assert.equal(r.samples[gap+1].watts,null)
    for(const s of r.samples)assert.equal(round.read(r.commands,s.tick),s.watts)
    assert.equal(r.survivors.length,1)
    assert(!('faults' in r))
    const guess=r.survivors[0].toReversed()
    const result=round.submit(guess)
    assert(result.correct&&result.diagnosed)
    seen.add(result.truth.join(',')+'-'+r.hidden)
    assert.throws(()=>round.submit(guess))
  }
  assert.equal(seen.size,180)
})
test('blind round rejects duplicate or invalid picks and scores one wrong guess once',()=>{
  const round=newRound(()=>0)
  assert.throws(()=>round.measure(normalize(traces.fast,identity)))
  round.measure(planned)
  assert.throws(()=>round.measure(planned))
  for(const guess of [[],['Cache'],['Cache','Cache'],['Unknown','Display']])
    assert.throws(()=>round.submit(guess))
  const result=round.submit(['Display','History'])
  assert(!result.correct)
  assert(result.diagnosed)
  assert.deepEqual(result.truth,['Charge','Cache'])
  assert.throws(()=>round.submit(result.truth))
})

// Transport fixtures stretch saved times for parser tests. scripts/check-live.mjs
// separately checks actual paced execution in QEMU.
function packets(){
  const rows=traces.planned.trim().split('\n').map(line=>JSON.parse(line))
  const h=rows.shift(),tail=rows.pop()
  h.width='1400000000'
  const stretch=s=>String(BigInt(h.origin)+14n*(BigInt(s)-BigInt(h.origin)))
  const out=[{line:JSON.stringify(h)}]
  for(let tick=1;tick<=12;tick++){
    for(const event of rows.filter(e=>e.due===tick)){
      for(const k of ['sent','end','received','applied'])if(event[k])event[k]=stretch(event[k])
      out.push({line:JSON.stringify(event)})
    }
    out.push({tick})
  }
  tail.end=stretch(tail.end)
  tail.reaped=tail.reaped.map(stretch)
  return [...out,{line:JSON.stringify(tail)},{verified:true}]
}
test('live stream validates each delivery before commit and handles fragmented NDJSON',async()=>{
  const encoded=new TextEncoder().encode(packets().map(p=>JSON.stringify(p)).join('\n')+'\n')
  const chunks=new ReadableStream({start(controller){
    for(let i=0;i<encoded.length;i+=47)controller.enqueue(encoded.slice(i,i+47))
    controller.close()
  }})
  const updates=[]
  const result=await receiveStream(chunks,'planned',identity,u=>updates.push(u))
  assert.equal(updates[0].messages.length,0)
  assert.equal(updates[1].messages.length,1)
  assert.equal(updates[1].committed,0)
  assert.equal(updates.at(-1).committed,12)
  assert.equal(result.commands.length,6)
  assert.equal(result.coverage.unique,264)
})
test('cancelled, unverified, reordered or mismatched streams never replace a replay',()=>{
  for(const change of [
    p=>p.pop(),p=>p.splice(-2,1),p=>p.splice(1,1),p=>p.at(-1).verified=false,
    p=>p[1]={tick:1},p=>p[0].line=p[0].line.replace('planned','fast'),
    p=>p[0].line=p[0].line.replace('1400000000','100000000'),
    p=>p.at(-3).tick=4,p=>p[1].line+='\n'
  ]){
    const p=packets(),r=liveReader('planned',identity)
    change(p)
    assert.throws(()=>{p.forEach(row=>r.accept(row));r.finish()})
  }
})
