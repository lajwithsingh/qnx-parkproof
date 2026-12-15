import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {defaults} from '../core/sensors.mjs'
import {recoveryReader} from '../core/recovery.mjs'
import {readRecovery} from '../../web/recovery.mjs'

const traces=JSON.parse(await readFile(new URL('../../runs/recovery.json',import.meta.url)))
test('all six recorded QNX process replacements verify in the offline dashboard',async()=>{
  assert.equal(traces.length,6)
  for(const [i,packets] of traces.entries()){
    const steps=[]
    const result=await readRecovery(defaults,i,null,step=>steps.push(step),packets)
    assert.deepEqual(steps,['before','timeout','restarted'])
    assert.equal(result.service,i)
    assert.equal(result.timeout.error,'ETIMEDOUT')
    assert.equal(result.after.replies[i].pid,result.restarted.pid)
  }
})
test('recovery rejects missing or mismatched evidence and collateral process replacements',()=>{
  for(const change of [
    p=>p.pop(),p=>p.splice(1,1),p=>p[1].service++,p=>p[1].seq++,
    p=>p[1].end=p[1].sent,p=>p[1].error='EIO',p=>p[1].pid++,
    p=>p[2].pid=p[1].pid,p=>p[2].ready='0',p=>p[3].runner++,
    p=>p[3].input[0]=1,p=>p[3].replies[2].pid=900,p=>p[3].replies[0].pid=900,
    p=>p[3].replies[1].mw++,p=>p.push(p[0])
  ]){
    const packets=structuredClone(traces[0])
    change(packets)
    const reader=recoveryReader(defaults,0)
    assert.throws(()=>{packets.forEach(e=>reader.accept(e));reader.finish()})
  }
  for(const id of [-1,null,'1',6,1.5])assert.throws(()=>recoveryReader(defaults,id))
})
