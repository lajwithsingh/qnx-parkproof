import test from 'node:test'
import assert from 'node:assert/strict'
import {profiles,reading,range,electricalModel} from '../core/electrical.mjs'
import {audit,diagnose,hypotheses} from '../core/diagnosis.mjs'
import {simulate,replay,frame} from '../core/simulator.mjs'
import {meter,normalize,replayGuest} from '../core/guest.mjs'
import {verdict} from '../core/release.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {evidence} from '../../scripts/evidence.mjs'

const {traces,identity}=await evidence()
const planned=normalize(traces.planned,identity)
const {names}=vehicle
const base={mode:'planned',deadline:12,hidden:9,faults:['Cache','Display'],electrical:profiles.mixed}

test('unequal loads agree across host, live samples, QNX replay, and masked export',()=>{
  const r=simulate(vehicle,base),native=meter(planned,base)
  assert.deepEqual(native.samples,r.samples)
  assert.equal(native.samples[9].watts,null)
  assert.deepEqual(native.survivors,[base.faults])
  assert.deepEqual(frame(vehicle,r,12).candidates,r.survivors)
  assert.equal(verdict(native).result,'FAIL')
  for(const s of native.samples){
    assert.equal(reading(names,native.commands,base,s.tick),s.watts)
    if(s.watts!==null){
      const expected=18000-native.commands.reduce((n,c)=>n+(c.applied<=s.tick&&!base.faults.includes(c.service)?base.electrical.mw[names.indexOf(c.service)]:0),0)
      assert(Math.abs(s.watts*1000-expected)<=100)
    }
  }
  assert.deepEqual(replay(vehicle,JSON.parse(JSON.stringify(r))),r)
  assert.deepEqual(replayGuest(JSON.parse(JSON.stringify(native)),identity),native)
  assert(!('faults' in native))
  assert.deepEqual(range(.02,profiles.mixed),[0,.12])
})

test('closed error intervals touch at ±500 mW and separate at ±499 mW',()=>{
  const names=['A'],commands=[{service:'A',ack:true,applied:1}]
  for(const errorMw of [499,500]){
    const model={mw:[1000],errorMw}
    assert.equal(audit(names,[1],2,null,model).unique,errorMw===499?4:0)
    assert.deepEqual(diagnose(names,commands,[{tick:1,watts:.5}],model),errorMw===499?[]:[[],['A']])
  }
})
test('independent exhaustive interval comparisons match guaranteed coverage for every single loss',()=>{
  for(const electrical of [profiles.mixed,profiles.noisy,{mw:[1,5,7,9,9,3],errorMw:1}]){
    for(const mode of ['fast','planned','extra']){
      const r=simulate(vehicle,{...base,mode,electrical})
      const sets=hypotheses(names)
      const values=sets.map(set=>r.samples.slice(1).map(s=>r.commands.reduce((sum,c)=>
        sum+(c.applied>s.tick||set.includes(c.service)?electrical.mw[names.indexOf(c.service)]:0),0)))
      let unique=0
      for(let gap=0;gap<values[0].length;gap++)for(const a of values){
        if(values.every(b=>b===a||a.some((v,k)=>k!==gap&&Math.abs(v-b[k])>2*electrical.errorMw)))unique++
      }
      assert.equal(r.coverage.unique,unique)
      if(mode==='planned'&&electrical===profiles.mixed)assert.equal(unique,264)
      if(mode==='planned'&&electrical===profiles.noisy)assert.equal(unique,36)
    }
  }
})
test('every actual injection survives noise and one hidden sample',()=>{
  for(const electrical of [profiles.mixed,profiles.noisy])for(const faults of hypotheses(names))for(let hidden=1;hidden<=12;hidden++){
    const r=meter(planned,{electrical,faults,hidden})
    assert(r.survivors.some(set=>String(set)===String(faults)))
    if(electrical===profiles.mixed)assert.deepEqual(r.survivors,[faults])
  }
})
test('meter noise around zero, masked final sample and insufficient guarantees have distinct decisions',()=>{
  const healthy=meter(planned,{...base,faults:[]})
  assert(healthy.samples.at(-1).watts>0)
  assert.equal(verdict(healthy).result,'PASS')
  assert.equal(verdict(meter(planned,{...base,faults:[],hidden:12})).result,'INCONCLUSIVE')
  assert.equal(verdict(meter(planned,{electrical:profiles.noisy})).result,'FAIL')
  for(const mode of ['freeze','lost','loop']){
    const r=meter(normalize(traces[mode],identity),base)
    assert.equal(verdict(r).finalRangeW,null)
    assert.equal(r.coverage,null)
  }
})
test('invalid profiles, out of bounds measurements and tampered masked samples are rejected',()=>{
  for(const p of [null,{}, {...profiles.mixed,errorMw:-1},{...profiles.mixed,errorMw:10001},
    {...profiles.mixed,mw:[1]},...([0,-1,1.2,Infinity,100001].map(v=>({...profiles.mixed,mw:Array(6).fill(v)})))]){
    assert.throws(()=>electricalModel(p))
    assert.throws(()=>meter(planned,{electrical:p}))
    assert.throws(()=>simulate(vehicle,{...base,electrical:p}))
  }
  for(const [i,value] of [[9,0],[0,18.101],[1,0],[12,11.6001]]){
    const r=meter(planned,base)
    r.samples[i].watts=value
    assert.throws(()=>replayGuest(r,identity))
  }
})
