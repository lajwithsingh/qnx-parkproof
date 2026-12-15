import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {simulate} from './simulator.mjs'
import {profiles,offTimes,prediction} from './electrical.mjs'
import {hypotheses,diagnose,audit} from './diagnosis.mjs'
import {verdict} from './release.mjs'

const {names}=vehicle
const sets=hypotheses(names)
const profileOf=run=>run.electrical??profiles.reference
const ratio=c=>c.unique/c.total

// The worst erasure deletes the strongest separation for a pair. The next
// strongest must exceed twice the absolute error, even at both endpoints.
export function sensorAdvice(run){
  if(run.status!=='complete')return null
  const profile=profileOf(run),off=offTimes(names,run.commands)
  const slots=run.samples.filter(s=>s.tick>0)
  const rows=sets.map(set=>slots.map(s=>prediction(names,off,set,s.tick,profile)))
  let separationMw=Infinity,limitingPair,erasure,remaining
  for(let a=0;a<sets.length;a++)for(let b=a+1;b<sets.length;b++){
    let first=-1,second=-1,one,two
    for(const [i,s] of slots.entries()){
      const diff=Math.abs(rows[a][i]-rows[b][i])
      const slot={tick:s.tick,index:s.index}
      if(diff>first){second=first;two=one;first=diff;one=slot}
      else if(diff>second){second=diff;two=slot}
    }
    if(second<separationMw){
      separationMw=second
      limitingPair=[sets[a],sets[b]]
      erasure=one
      remaining=two
    }
  }
  const maxErrorMw=separationMw?Math.floor((separationMw-1)/2):null
  const extra=slots.find(s=>s.index===2)?.tick??null
  const check=errorMw=>audit(names,off,run.deadline,extra,{...profile,errorMw}).unique
  return {errorMw:profile.errorMw,maxErrorMw,separationMw,limitingPair,erasure,remaining,
    marginMw:maxErrorMw===null?null:maxErrorMw-profile.errorMw,
    total:run.coverage.total,atLimit:maxErrorMw===null?null:check(maxErrorMw),firstFailure:check((maxErrorMw??-1)+1)}
}

function policy(run){
  const loop=run.status==='limit'
  if(!loop&&(!run.coverage?.witness||run.mode==='planned'||run.mode==='extra'))return null
  const mode=run.deadline===11?'extra':'planned'
  // Only timing and load ratings enter the policy search. No private truth.
  const candidate=simulate(vehicle,{mode,deadline:run.deadline,hidden:null,electrical:run.electrical,faults:[]})
  if(!loop&&ratio(candidate.coverage)<=ratio(run.coverage))return null
  return {mode,reason:loop?'loop':'coverage',expected:candidate.coverage,
    changes:candidate.commands.flatMap(c=>{
      const old=run.commands.find(o=>o.service===c.service)?.applied
      return old===c.applied?[]:[{service:c.service,from:old??null,to:c.applied}]
    })}
}

// Input is a validated masked record. Keep IPC failures, observability and
// simulated residual power independent, even if several occur in one run.
export function analyze(run){
  const findings=[],advice=sensorAdvice(run)
  const candidates=diagnose(names,run.commands,run.samples,run.electrical)
  const blocked=run.interruption
  const repeat=run.messages.find(m=>m.repeated&&!m.suppressed)
  if(blocked)findings.push({code:'timeout',...blocked})
  if(run.status==='limit'&&repeat)findings.push({code:'loop',...repeat,dispatches:run.messages.length,pending:run.pending.length})
  // A paced loop keeps redelivering the same tick-2 request. Those late
  // duplicates are evidence of the loop itself. Still reject unrelated delays.
  const lateRepeat=m=>run.status==='limit'&&m.repeated&&!m.suppressed&&m.tick>m.due
  if(repeat&&run.status==='limit')findings[0].lateRepeats=run.messages.filter(lateRepeat).length
  const late=[...run.messages.filter(m=>m.tick>m.due&&!lateRepeat(m)),...run.commands.filter(c=>c.applied>c.planned)]
  for(const e of late)findings.push({code:'late',service:e.to??e.service,seq:e.seq,due:e.due??e.planned,actual:e.tick??e.applied})
  if(run.coverage?.witness)findings.push({code:advice.maxErrorMw===null?'timing':'meter',...run.coverage.witness})
  if(run.status==='complete'){
    if(candidates.length>1)findings.push({code:'ambiguous',count:candidates.length})
    if(candidates.every(set=>set.length)){
      const confirmed=names.filter(name=>candidates.every(set=>set.includes(name)))
      findings.push({code:'residual',confirmed,watts:run.samples.at(-1).watts})
    }
    if(run.samples.at(-1).watts===null)findings.push({code:'missing-final'})
  }
  return {findings,advice,candidates:run.status==='complete'?candidates:null,
    repair:blocked||late.length?null:policy(run)}
}

// Find the first observation that eliminates each former explanation.
// Compare actual samples to the rival's admissible interval, including noise.
function exclusions(before,after){
  if(before.status!=='complete')return []
  const profile=profileOf(after),off=offTimes(names,after.commands)
  return before.survivors.flatMap(candidate=>{
    for(const {tick,index,watts} of after.samples){
      if(watts===null)continue
      const expected=prediction(names,off,candidate,tick,profile)
      if(Math.abs(Math.round(watts*1000)-expected)>profile.errorMw)
        return [{candidate,tick,index,watts,expectedW:expected/1000,errorMw:profile.errorMw}]
    }
    return []
  })
}

export function verifyRepair(before,after){
  const proposal=analyze(before).repair
  if(!proposal||proposal.mode!==after.mode||before.source!==after.source||
    before.hidden!==after.hidden||before.deadline!==after.deadline||
    before.guest?.build!==after.guest?.build||before.guest?.width!==after.guest?.width||
    before.guest?.release!==after.guest?.release||before.guest?.model!==after.guest?.model||
    JSON.stringify(profileOf(before))!==JSON.stringify(profileOf(after)))throw Error('Incompatible policy comparison')
  const checks={
    consistent:before.survivors.some(a=>after.survivors.some(b=>a.length===b.length&&a.every(s=>b.includes(s)))),
    complete:after.status==='complete'&&!after.pending.length&&names.every(s=>after.commands.some(c=>c.service===s&&c.ack)),
    onTime:after.commands.every(c=>c.applied<=c.planned)&&after.messages.every(m=>m.due===undefined||m.tick<=m.due),
    suppression:after.messages.some(m=>m.request==='R1'&&m.repeated&&m.suppressed)&&
      after.messages.every(m=>!m.repeated||m.suppressed),
    delivery:after.messages.some(m=>m.to==='Telemetry'&&m.request==='R2'&&!m.suppressed),
    coverage:after.coverage?.total===proposal.expected.total&&after.coverage.unique>=proposal.expected.unique
  }
  return {verified:Object.values(checks).every(Boolean),checks,excluded:exclusions(before,after),before:verdict(before),after:verdict(after)}
}
