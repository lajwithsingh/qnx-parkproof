import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {assess,candidateBytes,decision,exitCodes,summary} from '../../scripts/gate.mjs'
import {identity} from '../../scripts/pack.mjs'
import {normalize,meter} from '../core/guest.mjs'
import {profiles} from '../core/electrical.mjs'

const raw=await readFile('runs/guest/planned.ndjson','utf8')
const record=normalize(raw,identity)
const encode=data=>Buffer.from(JSON.stringify(data))
const healthy=()=>meter(record,{hidden:9})
const ok=[{name:'Tests',passed:true}]

test('the release benchmark approves a matching healthy guest and records a digest',()=>{
  const report=assess(encode(healthy()))
  const d=decision('candidate',report,ok,null)
  assert.equal(d.approved,true)
  assert.equal(exitCodes[d.result],0)
  assert.match(report.sha256,/^[0-9a-f]{64}$/)
  assert.match(summary(d),/Package approved/)
  assert.deepEqual(report.coverage,[264,264])
})
test('release gate denies real fault fixtures and incomplete evidence',async()=>{
  for(const [name,issue,code] of [
    ['residual','Residual simulated power',1],
    ['late','Late commands · Display',1],
    ['loop','Pending work',1],
    ['timeout','Display IPC timeout',1],
    ['missing-final','Final reading unavailable',2]
  ]){
    const d=decision(name,assess(await candidateBytes(name)),ok,null)
    assert.equal(d.approved,false)
    assert.equal(exitCodes[d.result],code)
    assert(d.issues.includes(issue))
    assert.match(summary(d),/Release blocked/)
    if(name==='residual')assert.deepEqual(d.evidence.coverage,[264,264])
  }
  await assert.rejects(candidateBytes('../unknown'))
})
test('no release on host simulation, corrupt logs, mismatched fingerprint or a substituted profile',async()=>{
  const wrong=healthy()
  wrong.raw=wrong.raw.replace(identity.build,'0'.repeat(64))
  const forged=healthy()
  forged.samples[12].watts=2
  const mixed=meter(record,{hidden:9,electrical:profiles.mixed})
  for(const bytes of [Buffer.from('invalid'),Buffer.alloc(100001),encode(wrong),encode(forged),
    encode(mixed),encode(meter(record,{hidden:10})),await readFile('runs/demo/healthy.json')]){
    assert.equal(assess(bytes).result,'INCONCLUSIVE')
  }
})
test('a healthy replay cannot override a failed build, plan check or test suite',()=>{
  const report=assess(encode(healthy()))
  for(const name of ['Offline build','Plan arithmetic','Automated tests']){
    const d=decision('candidate',report,[...ok,{name,passed:false}],null)
    assert.equal(d.approved,false)
    assert.equal(d.result,'FAIL')
    assert(d.issues.includes(name+' failed'))
  }
})
