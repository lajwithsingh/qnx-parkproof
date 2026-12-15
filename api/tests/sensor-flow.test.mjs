import test from 'node:test'
import assert from 'node:assert/strict'
import {phaseAt,duration} from '../../web/sensor-flow.mjs'

test('a fast reply still lets the request reach the service before returning',()=>{
  assert.deepEqual(phaseAt(0,1),{phase:'send',fraction:0})
  assert.deepEqual(phaseAt(425,1),{phase:'send',fraction:.5})
  assert.deepEqual(phaseAt(850,1),{phase:'reply',fraction:1})
  assert.deepEqual(phaseAt(1455,1),{phase:'reply',fraction:.5})
  assert.deepEqual(phaseAt(1880,1),{phase:'done',fraction:0})
  assert.equal(phaseAt(3400,1).phase,'idle')
})

test('the packet waits for a verified reply regardless of guest latency',()=>{
  for(const t of [850,1600,12000]){
    assert.deepEqual(phaseAt(t,null),{phase:'wait',fraction:1})
    assert.deepEqual(phaseAt(t,t),{phase:'reply',fraction:1})
    assert.equal(phaseAt(t+610,t).phase,'reply')
    assert.equal(phaseAt(t+1100,t).phase,'done')
  }
})

test('reduced motion skips both moving legs and keeps the result readable',()=>{
  assert.equal(phaseAt(0,null,true).phase,'wait')
  assert.equal(phaseAt(200,200,true).phase,'done')
  assert.equal(phaseAt(1400,200,true).phase,'done')
  assert.equal(phaseAt(1700,200,true).phase,'idle')
})

test('shown IPC time uses QNX nanosecond timestamps even above JS integer precision',()=>{
  assert.equal(duration({sent:'18000000000000001',end:'18000000000123701'}),123.7)
})

test('the moving pulse follows the same path out and back, including a delayed response',async t=>{
  const {sensorFlow}=await import('../../web/sensor-flow.mjs')
  const {signal}=await import('../../web/cutaway.mjs')
  let next
  const nodes=new Map()
  const root={dataset:{},querySelector(k){
    if(!nodes.has(k))nodes.set(k,{
      setAttribute(key,value){this[key]=value},
      getTotalLength:()=>100,getPointAtLength:x=>({x,y:0})
    })
    return nodes.get(k)
  }}
  const globals={matchMedia:()=>({matches:false}),document:{getElementById:()=>new EventTarget()},
    requestAnimationFrame:fn=>{next=fn;return 1},cancelAnimationFrame:()=>{next=null}}
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const flow=sensorFlow(root,true)
  flow.send(6,52,'52 °C')
  const start=performance.now()
  assert.equal(nodes.get('.pulse').d,signal(6))
  assert.equal(nodes.get('.track').d,nodes.get('.pulse').d)
  next(start+880)
  assert.equal(root.dataset.phase,'wait')
  flow.accept({sent:'100000',end:'200000',reasons:64,mw:1800})
  next(start+1350)
  assert.equal(root.dataset.phase,'reply')
  assert.match(nodes.get('.envelope').transform,/rotate\(180\)/)
  assert.match(nodes.get('b').textContent,/QNX reply/)
  next(start+4000)
  assert.ok(root.hidden)
})
