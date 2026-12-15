import {vehicle} from '../scenarios/demo/vehicle.mjs'
import {offTimes,prediction} from '../api/core/electrical.mjs'
import {icon} from './icons.mjs'

const join=names=>names.join(' and ')
const reading=(run,tick)=>run.samples.find(s=>s.tick===tick)?.watts

// All clues, including the car highlights, come from the masked record.
export function clues(run){
  if(run.status!=='complete')return {}
  return Object.fromEntries(vehicle.names.map(name=>{
    const hits=run.survivors.filter(set=>set.includes(name)).length
    return [name,hits===0?'Off':hits===run.survivors.length?'Still on':'Possibly on']
  }))
}

export function overview(run,frame,done,retested){
  if(!done){
    const off=frame.commands.at(-1)
    const latest=frame.samples.at(-1)
    const previous=frame.samples.at(-2)
    if(run.mode!=='extra'&&off&&off.applied===latest?.tick&&previous?.watts!=null&&frame.watts!=null&&!run.electrical){
      const delta=previous.watts-frame.watts
      if(delta===0&&frame.commands.filter(c=>c.applied===latest.tick).length===1){
        return [off.service+' replied, but power stayed at '+frame.watts+' W',
          'The meter should have dropped by 1 W. This system may still be on.','See progress']
      }
      if(delta>0)return ['Power dropped by '+delta+' W',
        off.service+' replied. The meter went from '+previous.watts+' W to '+frame.watts+' W.','See progress']
    }
    const note=!off?'Follow the messages between the six systems on the car.':
      frame.watts===null?'The meter missed this reading. Watch what happens at the next step.':
      run.electrical?'Each system should reduce the total by its rated power when it turns off.':
      'Each system uses 1 W. When one switches off, the meter should drop by 1 W.'
    return ['Watch the shutdown',note,'See progress']
  }
  if(run.interruption)return [run.interruption.service+' stopped responding','The shutdown test stopped before we could measure the final power.','Inspect the timeout']
  if(run.status==='limit')return ['Two systems keep waking each other up','History keeps sending the same request back to Cache. Shutdown cannot finish.','Break the loop']
  const watts=frame.watts
  if(watts===null)return ['The last meter reading is missing','We need a final reading to check how much power the parked car uses.','Review the evidence']
  const certain=run.survivors.every(set=>set.length)
  if(certain){
    const confirmed=run.survivors.length===1?run.survivors[0]:null
    if(retested&&confirmed)return [join(confirmed)+' stayed on','The retest isolated the drain. The update is blocked until the power fault is fixed.','See retest results']
    if(watts===0)return ['Earlier readings point to a drain','The final reading is zero, but the earlier readings rule out a healthy shutdown.','Check the readings']
    return ['Why is this parked EV still using power?',
      'All six systems received the shutdown command. The meter still reads '+watts+' W instead of 0 W.',
      'Find the drain']
  }
  if(run.survivors.length>1)return ['Did everything switch off?','Several explanations fit the readings. We can’t rule out a system staying on.','Check the readings']
  if(run.commands.some(c=>c.applied>c.planned)||run.messages.some(m=>m.tick>m.due))
    return ['The shutdown ran late','The power readings look healthy, but a missed deadline blocks this update.','Inspect timing']
  if(run.coverage.witness)return ['The systems switched off this time','A missing reading could hide a fault in another test. Check which systems are hard to tell apart.','Review the test']
  return ['All six systems switched off','The meter readings match a healthy shutdown for all six systems.','Review the evidence']
}

// This walkthrough explains the reference experiment only when the actual
// command times, missing sample and competing explanations support it.
function referencePair(r){
  if(r?.mode!=='fast'||r.electrical||r.hidden!==9||r.deadline!==12||r.status!=='complete'||r.survivors.length!==2)return false
  if(r.messages.some(m=>m.tick>m.due))return false
  const off=offTimes(vehicle.names,r.commands)
  return off.join(',')==='1,3,5,7,9,10'&&r.survivors.every(s=>s.includes('Cache')&&s.length===2)&&
    ['Display','Telemetry'].every(name=>r.survivors.some(s=>s.includes(name)))
}

function strip(run,steps,highlight){
  return `<div class="meterSteps">${steps.map(t=>{
    const w=reading(run,t),cmd=run.commands.find(c=>c.applied===t)
    return `<div class="${w===null?'lost':highlight===t?'decisive':''}">
      <small>Step ${t}</small><b>${w===null?'Missing':w+' W'}</b><span>${cmd?cmd.service:'Meter'}</span>
      </div>`
  }).join('')}</div>`
}

export function walkthrough(run,history){
  const first=referencePair(run)
  const retested=referencePair(history?.before)&&run.mode==='planned'&&history.result.verified&&
    run.survivors.length===1&&history.result.excluded[0]?.tick===10
  if(!first&&!retested)return ''
  const draw=reading(run,10)
  const other=retested?run.survivors[0].find(s=>s!=='Cache'):null
  return `<section class="walkthrough">
    <div class="journey"><span>1 · Shutdown</span><i></i><span ${first?'aria-current="step"':''}>2 · Diagnosis</span><i></i><span ${retested?'aria-current="step"':''}>3 · Retest</span></div>
    ${first?`<h3>Cache stayed on. What else did?</h3>
      <p>We expect a 1 W drop per system. Cache replied at step 3, but the meter stayed at <strong>${reading(run,3)} W</strong>.</p>
      <h4>Display or Telemetry?</h4>
      ${strip(run,[8,9,10,11])}
      <p>A 1 W drop means only one switched off. The missing reading hides which one.</p>
      <div class="nextTest">${icon('sync')}<span><strong>Change the timing</strong>Delay Telemetry until step 11. Step 10 will show whether Display turned off.</span></div>`:
      `<h3>Cache and ${other} stayed on</h3>
      <p>We delayed Telemetry by one step. The faults and missing reading stayed the same.</p>
      ${strip(run,[8,9,10,11],10)}
      <p>${other==='Display'?`At step 10 the meter still read <strong>${draw} W</strong>. It dropped only when Telemetry switched off at step 11. Display kept drawing power.`:
        `By step 10 the meter had dropped to <strong>${draw} W</strong>. Display switched off. Telemetry’s command at step 11 made no difference.`}</p>
      <div class="nextTest blocked">${icon('warn')}<span><strong>Software release blocked · ${run.samples.at(-1).watts} W remaining</strong>The timing change found the drain. Fix both systems and verify 0 W before releasing the update.</span></div>`}
    </section>`
}

export function healthyComparison(run){
  const off=offTimes(vehicle.names,run.commands)
  const rows=[8,9,10,11,12].map(t=>{
    const measured=reading(run,t)
    const expected=prediction(vehicle.names,off,[],t)/1000
    return `<tr><td>${t}</td><td>${measured===null?'Missing':measured+' W'}</td><td>${expected} W</td></tr>`
  })
  return `<p>Here’s what the meter would read if each system switched off when commanded. Both columns use the same shutdown times.</p>
    <table><thead><tr><th>Step</th><th>This retest</th><th>Healthy model</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    <p>The extra 2 W would keep draining the parked battery. This comparison leaves the failed test intact.</p>`
}
