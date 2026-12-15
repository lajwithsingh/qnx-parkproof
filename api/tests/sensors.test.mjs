import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {defaults,preview,verifiedSensors} from '../core/sensors.mjs'

const packet=JSON.parse(await readFile(new URL('../../runs/sensors.json',import.meta.url)))
test('native sensor snapshot matches a hot pack, occupied seat and open door',()=>{
  const input=[0,1,1,0,0,0,52,36]
  const r=verifiedSensors(packet,input,1)
  assert.equal(r.totalMw,12600)
  assert.deepEqual(r.replies.map(s=>s.reasons),[64,0,0,0,6,0])
  assert.equal(new Set(r.replies.map(s=>s.pid)).size,6)
})
test('sensor validation rejects wrong input, mismatched wake reasons, duplicate processes and bad clocks',()=>{
  for(const change of [
    r=>r.input[1]=0,r=>r.seq++,r=>r.totalMw++,r=>r.os='Linux',r=>r.replies.pop(),
    r=>r.replies[3].pid=r.replies[1].pid,r=>r.replies[0].received='1',
    r=>r.replies[0].mw=0,r=>r.replies[2].reasons=16,r=>r.replies.reverse()
  ]){
    const copy=structuredClone(packet)
    change(copy)
    assert.throws(()=>verifiedSensors(copy,packet.input,packet.seq))
  }
})
test('temperature and tire thresholds and shared wake sources are independent',()=>{
  assert.equal(preview(defaults).totalMw,0)
  assert.equal(preview(defaults.with(6,44).with(7,30)).totalMw,0)
  assert.equal(preview(defaults.with(6,45).with(7,29)).totalMw,3400)
  for(const [door,seat] of [[1,0],[0,1],[1,1]])assert.equal(preview(defaults.with(1,door).with(2,seat)).totalMw,10800)
  assert.equal(preview([1,1,1,1,1,1,70,10]).totalMw,18000)
  for(const bad of [null,[],new Array(8),[...defaults,0],defaults.with(1,'0'),defaults.with(2,-1),
    defaults.with(6,71),defaults.with(7,9),defaults.with(7,31.5)])assert.throws(()=>preview(bad))
})
