import test from 'node:test'
import assert from 'node:assert/strict'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {simulate,frame} from '../core/simulator.mjs'
import {verifyRepair} from '../core/analysis.mjs'
import {profiles} from '../core/electrical.mjs'
import {overview,clues,walkthrough,healthyComparison} from '../../web/guide.mjs'

const run=changes=>simulate(vehicle,{mode:'fast',deadline:12,hidden:9,faults:['Cache','Display'],...changes})
const finished=r=>overview(r,frame(vehicle,r,r.deadline),true,false)
test('the opening guide identifies a power discrepancy without disclosing the hidden pair',()=>{
  const r=run()
  assert.match(finished(r)[1],/2 W instead of 0 W/)
  assert.equal(finished(r)[2],'Find the drain')
  assert.equal(walkthrough(r),walkthrough(run({faults:['Cache','Telemetry']})))
  assert.deepEqual(clues(r),{Charge:'Off',Cache:'Still on',AppSync:'Off',Display:'Possibly on',History:'Off',Telemetry:'Possibly on'})
  assert.match(walkthrough(r),/5 W/)
  assert.match(walkthrough(r),/Missing/)
})
test('replay only describes evidence at completed meter steps',()=>{
  const r=run()
  const at=t=>overview(r,frame(vehicle,r,t),false,false).join(' ')
  assert.match(at(1),/dropped by 1 W/)
  assert.doesNotMatch(at(2),/Cache/)
  assert.match(at(3),/Cache replied, but power stayed at 5 W/)
  assert.match(at(9),/missed this reading/)
})
test('the retest identifies either pair from the changed meter, preserving the failed release',()=>{
  for(const name of ['Display','Telemetry']){
    const faults=['Cache',name],before=run({faults}),after=run({mode:'planned',faults})
    const result=verifyRepair(before,after)
    const guide=walkthrough(after,{before,result})
    assert.match(guide,new RegExp('Cache and '+name+' stayed on'))
    assert.match(guide,/Software release blocked/)
    assert.match(healthyComparison(after),/<td>12<\/td><td>2 W<\/td><td>0 W<\/td>/)
    assert.equal(clues(after)[name],'Still on')
    assert.equal(result.after.result,'FAIL')
  }
})
test('other scenarios use their own results and never show the reference explanation',()=>{
  for(const r of [run({hidden:12}),run({mode:'loop'}),run({faults:[]}),run({electrical:profiles.noisy}),run({mode:'planned'})])
    assert.equal(walkthrough(r),'')
  assert.match(finished(run({mode:'loop'}))[0],/waking/)
  assert.match(finished(run({hidden:12}))[0],/missing/)
  assert.match(finished(run({faults:[],mode:'planned'}))[0],/switched off/)
})
