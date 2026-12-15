import {vehiclePicker} from './vehicles.mjs'
import {cutaway,orbit,componentAt} from './cutaway.mjs'
import {sensorLab} from './sensors.mjs'
import {overview,clues,walkthrough,healthyComparison} from './guide.mjs'
import {analyze,verifyRepair} from '../api/core/analysis.mjs'
import {adviceCard,findingsCard,outcomeCard} from './insights.mjs'
import {benchmarkPanel,bootTrace} from './benchmark.mjs'
import {reading,range,profiles} from '../api/core/electrical.mjs'
import {editPower,powerLabel} from './power.mjs'
import {recorder} from './recorder.mjs'
import {newRound} from '../api/core/challenge.mjs'
import {streamGuest,liveStage} from './live.mjs'
import {normalize,meter,replayGuest,scenarios} from '../api/core/guest.mjs'
import {verdict,energyKWh} from '../api/core/release.mjs'
import {Player} from './playback.mjs'
import {move,showFlow,syncBoards} from './flow.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
import {frame,simulate,modes,replay} from '../api/core/simulator.mjs'
import {plan,repairs} from '../api/core/planner.mjs'
import {icon,serviceIcons} from './icons.mjs'
import {map,plot,logTable} from './visuals.mjs'

const $=id=>document.getElementById(id)
$('cutaway').innerHTML=cutaway()
orbit($('cutaway'))
const names=vehicle.names
const pair=set=>set.join(' + ')||'Healthy'
const label=n=>String(n).padStart(2,'0')
let config={mode:'fast',deadline:12,hidden:9,faults:['Cache','Display']}
let run, tick, reveal=false, loaded=false
let recordings, native=false, currentCapture=null
const captures=new Map()
try {
  recordings=$('recordings')?JSON.parse($('recordings').textContent):await (await fetch('/api/recordings')).json()
  for(const [name,raw] of Object.entries(recordings.traces)){
    const capture=normalize(raw,recordings.identity)
    if(capture.mode!==name)throw Error('Mismatched recording')
    captures.set(name,capture)
  }
  native=captures.size===Object.keys(scenarios).length
} catch {console.warn('Guest recordings unavailable. Browser simulation only.')}
$('engine').options[0].disabled=!native
const guestRun=mode=>meter(captures.get(mode),config)
const modeName=()=>run.electrical&&run.mode==='planned'?'Spaced shutdown':run.guest?scenarios[run.mode]:modes[run.mode]
const player=new Player(render,move,()=>Number($('speed').value))
const flightDeck=recorder($('log'),event=>{
  if(event.delivery!==undefined)player.inspect(event.delivery)
  else seek(Math.min(last(),event.tick))
},eventTable)
function eventTable(){
  $('log').innerHTML=(run.guest?'<button class="link" id="showRecorder">‹ Flight recorder</button>':'')+logTable(run)
  if(run.guest)$('showRecorder').onclick=()=>flightDeck.load(run)
}
const last=()=>player.steps.at(-1).tick
function view(){
  const {committed,delivered,pending}=player.current
  const f=frame(vehicle,run,committed)
  f.messages=run.messages.slice(0,delivered)
  f.pending=pending??vehicle.inputs.length
  return f
}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
function theme(mode) {
  document.documentElement.dataset.theme=mode
  $('theme').innerHTML=icon(mode==='light'?'moon':'sun')
  $('theme').title='Switch to '+(mode==='light'?'dark':'light')+' mode'
  $('theme').setAttribute('aria-label',$('theme').title)
}
try{theme(localStorage.getItem('parkproof-mode')==='light'?'light':'dark')}catch{theme('dark')}
$('theme').onclick=()=>{
  theme(document.documentElement.dataset.theme==='light'?'dark':'light')
  try{localStorage.setItem('parkproof-mode',document.documentElement.dataset.theme)}catch{}
}
function showDialog(title,content) {
  stop()
  $('dialogTitle').textContent=title
  $('dialogBody').innerHTML=content
  $('dialog').showModal()
}
vehiclePicker(showDialog)
$('close').onclick=()=>$('dialog').close()
$('help').onclick=()=>showDialog('How to run the experiment',`
  <p><strong>Sensors</strong> lets you change virtual inputs on the car. Hover to identify a component. Select the door switch to open it, or click the display to read its inputs without changing them. Follow the blue request to Display and the green reply back to the door. The motion is slowed down. The live reply shows the IPC time measured inside QNX and the modeled power for that service. Select the reply time to inspect all six systems. Reset all to clear the inputs.</p>
  <p><strong>Inject fault</strong> lets you freeze one service by clicking its highlighted hardware. ParkProof waits for a QNX IPC timeout, replaces that one process and retests all six. Save trace includes the original and replacement process IDs. The offline file replays recorded tests with default readings.</p>
  <p><strong>Shutdown</strong> opens a separate fault experiment. ParkProof tests whether a software update leaves parts of a parked EV drawing power. In the opening example, six systems reply to shutdown commands. The meter still reads 2 W. Choose <strong>Find the drain</strong> to see why, then <strong>Retest with a longer gap</strong> to separate the two possible causes.</p>
  <p>The reference model uses six 1 W loads. Under Power, choose Edit model for individual ratings and meter uncertainty. Messages opens the QNX flight recorder for native runs. The software can acknowledge an off command while its load stays on. Only the shared meter can tell us which loads ignored their commands.</p>
  <p><strong>Replay</strong> the shutdown or step one tick at a time. Follow the arrows from sender to receiver. Green shows R1, violet shows R2 and orange flags repeats. Use the message arrows or select a route in Messages to pause on an individual delivery. Click a service to inspect its activity. “Replied” means the software accepted the command. The meter tells us whether it switched off.</p>
  <p><strong>Hide tick 9</strong> by selecting its column in the graph. In Diagnosis, retest the shutdown policy with the same faults. Power shows the sensor accuracy required for full coverage. Runs offers a QNX performance benchmark. Tick 10 can now separate the two pairs.</p>
  <p><strong>Try 11 ticks on the reference model.</strong> Each command needs two observations before the next one or the end. Six loads require twelve readings to tolerate any single loss.</p>
  <p>Use Controls to switch between recorded QNX messages and browser simulations. When the local image is available, Go live streams IPC from a new QNX guest with 1.4-second demonstration ticks. The Judge challenge hides the pair and the model prediction until you submit. The meter and stuck loads are simulated. Playback is slowed for inspection. Export saves a complete masked run without the injected answer.</p>
  <h3>Component map</h3>
  <p>Drag to orbit or use the arrow keys. Top shows the floor plan and 3D restores the initial angle. The silver modules between the axles form the battery pack. Click the battery to change its temperature. The orange cables carry high voltage. The blue signal harness illustrates QNX messages between processes. The key, phone and tire inputs enter through virtual receivers. The six contacts on the driver side represent the occupancy sensor. The eight virtual inputs control six software processes. Their hardware associations are illustrative. The key and phone are movable inputs shown near the center console.</p>`)
function stop(){
  player.stop()
  if(run) controls()
}
function controls(){
  const end=player.done
  $('play').innerHTML=player.playing?icon('pause')+'Pause':end?icon('play')+'Replay':icon('play')+(tick?'Resume':'Run')
  $('step').disabled=end
  const progressLabel=`Tick ${label(tick)} / ${label(last())}`
  $('compactTick').textContent='Step '+label(tick)
  $('seek').max=last()
  $('seek').value=tick
  $('seek').setAttribute('aria-valuetext',progressLabel)
  $('compactTick').title=modeName()+' · '+progressLabel
  $('seek').style.setProperty('--progress',(100*tick/last())+'%')
}
function play(){
  flightDeck.follow()
  if(player.done)reveal=false
  player.play()
}
$('play').onclick=()=>player.playing?stop():play()
function seek(t){player.seek(t)}
$('step').onclick=()=>{flightDeck.follow();if(!player.done)player.play(true)}
$('reset').onclick=()=>{flightDeck.follow();reveal=false;seek(0)}
$('seek').oninput=e=>{flightDeck.follow();seek(Number(e.target.value))}
$('previousMessage').onclick=()=>{
  flightDeck.follow()
  const s=player.current
  player.inspect(s.message?s.delivered-Number(s.arrived)-1:s.delivered-1)
}
$('nextMessage').onclick=()=>{
  flightDeck.follow()
  const s=player.current
  player.inspect(s.message?s.delivered+Number(!s.arrived):s.delivered)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!controller)stop()})
function settings(){
  $('engine').value=run.guest?'guest':'browser'
  $('engine').disabled=loaded
  $('guestPanel').hidden=!run.guest
  $('goLive').hidden=$('healOption').hidden=$('liveInfo').hidden=$('boot').hidden=loaded||!canStream||!run.guest
  $('challenge').textContent=challenge?'My challenge':'Judge challenge'
  $('challenge').disabled=!captures.has('planned')
  $('modelTitle').textContent=$('powerModel').textContent=powerLabel(run.electrical)
  $('editModel').hidden=$('powerSettings').hidden=loaded||!!challenge
  $('powerHelp').textContent=challenge?'The missing sample is locked for this round. Each load draws 1 W.':(loaded?'Imported trace. ':'Choose a tick to hide or restore a sample. ')+
    (run.electrical?names.map((s,i)=>s+' '+run.electrical.mw[i]/1000+' W').join(' · '):'Each simulated load draws 1 W.')
  document.querySelectorAll('[data-tab="sensors"],[data-tab="files"],[data-tab="compare"],[data-tab="setup"]').forEach(b=>b.disabled=!!challenge)
  $('load').disabled=$('export').disabled=$('report').disabled=!!challenge
  const fresh=run.guest && run.raw===currentCapture
  $('source').textContent=run.guest?(fresh?'QNX · Fresh replay':'QNX · Recorded'):'Browser simulation'
  document.querySelector('footer').textContent=run.source+' · Simulated power'
  if(run.guest) $('guestInfo').textContent='QNX '+run.guest.release+' · Runner PID '+run.guest.runner+
    ' · Six services · '+Number(run.guest.width)/1e6+' ms ticks. '+(fresh?'Captured this session. ':'')+
    'Load faults and meter gaps are simulated on this trace.'
  $('strategy').innerHTML=Object.entries(run.guest?scenarios:modes).filter(([key])=>key!=='slowPlan'||run.deadline===13).map(([key,title])=>`<option value="${key}">${title}</option>`).join('')
  if(run.electrical)for(const option of $('strategy').options){
    if(option.value==='planned')option.textContent='Spaced shutdown'
    if(option.value==='slowPlan')option.textContent='Spaced · slow route'
  }
  $('strategy').value=run.mode
  $('deadline').value=run.deadline
  $('hidden').innerHTML='<option value="0">None</option>'+Array.from({length:run.deadline},(_,i)=>`<option value="${i+1}">Tick ${label(i+1)}</option>`).join('')
  $('hidden').value=run.hidden||0
  $('injection').innerHTML=icon('chip')+(loaded?'Read-only replay':config.faults.length?config.faults.length+' stuck load'+(config.faults.length===1?'':'s'):'Healthy loads')
  $('edit').textContent=loaded?'New simulation':'Configure'
  for(const id of ['hidden','deadline','strategy','mask']) $(id).disabled=loaded
  $('deadline').disabled=loaded||!!run.guest
  $('mask').textContent=challenge?'Gap locked':loaded?'Imported trace':run.hidden?'Restore tick '+run.hidden:'Hide tick 9'
  $('mask').hidden=run.status!=='complete'
}
let analysis,historyEntry
function start(changes={},record=null,history=null){
  stop()
  if(!record){
    config={...config,...changes}
    if(native){
      config.deadline=12
      if(!captures.has(config.mode)) config.mode='fast'
      if(changes.mode==='late'&&changes.hidden===undefined)config.hidden=10
    }else if(!Object.hasOwn(modes,config.mode)) config.mode='planned'
    if(config.hidden>config.deadline) config.hidden=null
    if(config.mode==='slowPlan' && config.deadline<13) config.mode='suppressed'
    if(config.mode==='planned' && !plan(vehicle,config.deadline).winner) config.mode='fast'
  }
  loaded=!!record
  run=record||(native?guestRun(config.mode):simulate(vehicle,config))
  reveal=false
  historyEntry=history
  analysis=challenge?null:analyze(run)
  $('guide').replaceChildren()
  $('diagnostic').replaceChildren()
  $('advice').replaceChildren()
  player.load(run)
  tick=last()
  settings()
  render()
  tab(['setup','trace','diagnosis'].includes(panel)?panel:'sim')
}
$('engine').onchange=e=>{
  native=e.target.value==='guest'
  start()
}
// Live data is provisional. Keep the last verified player intact until commit.
const canStream=!!recordings?.canBoot && location.hostname==='127.0.0.1'
let controller=null,challenge=null,score=0,attempts=0,liveRecord=null
function lockLive(active){
  $('openLive').textContent='Recorder'
  document.body.classList.toggle('streaming',active)
  $('streamControls').hidden=!active
  $('openLive').disabled=true
  liveRecord=null
  for(const id of ['dock','markers','source','verdict','help','challenge','goLive']) $(id).inert=active
  $('goLive').hidden=active||!canStream||!run.guest||!!challenge||loaded
  $('challenge').hidden=active
}
async function watch(mode,round=null,repair=false){
  if(controller)return
  stop()
  tab('sim')
  controller=new AbortController()
  lockLive(true)
  $('question').textContent=round?'Which two systems stayed on?':repair?'Retesting the shutdown':'Watch the shutdown'
  $('explanation').textContent=round?'Use the shared meter to find the two systems still drawing power.':repair?'We changed the shutdown policy and kept the same simulated power faults.':'Follow the messages as the six systems prepare to switch off.'
  $('streamLabel').textContent=repair?'RETEST':'LIVE'
  $('streamProgress').value=0
  $('source').textContent='QNX · Starting'
  $('liveDraw').textContent='— W'
  $('power').textContent='—'
  $('pending').textContent='—'
  $('acks').textContent='—'
  $('status').textContent='Booting QEMU'
  $('summary').textContent=round?'Blind challenge':'Connecting…'
  $('route').innerHTML='<b>Starting six services</b><span>Waiting for guest events</span>'
  $('counter').textContent='0 IPC'
  $('compactTick').textContent='Tick 0'
  $('transfer').style.display='none'
  $('markers').innerHTML=map({commands:[],messages:[]},null,0)
  syncBoards()
  const measure=round?round.read:(commands,t)=>reading(names,commands,config,t)
  const stage=liveStage(measure)
  let showRecorder=false
  let capture,problem
  try{
    capture=await streamGuest(mode,recordings.identity,controller.signal,update=>{
      $('source').textContent=round?'QNX · Blind live':'QNX · Live'
      $('status').textContent='Streaming'
      stage.update(update)
      liveRecord={...update,electrical:round?undefined:config.electrical,
        samples:Array.from({length:update.committed+1},(_,tick)=>({tick,watts:measure(update.commands,tick)}))}
      $('openLive').disabled=false
      if(panel==='log')flightDeck.update(liveRecord)
    })
  }catch(error){
    if(!controller.signal.aborted)problem=error.message==='busy'?'Another QNX run is active.':'The guest stream ended without a verified capture.'
  }finally{
    showRecorder=panel==='log'
    if(showRecorder)tab('sim')
    stage.close()
    controller=null
    lockLive(false)
  }
  if(capture){
    if(round)return beginRound(round,capture)
    if(repair){
      try{return commitRepair(mode,capture)}catch{return repairFailure()}
    }
    captures.set(mode,capture)
    currentCapture=capture.raw
    start()
    if($('autoHeal').checked&&analysis.repair)return autoRepair()
    if(showRecorder)tab('log')
  }else{
    settings()
    render()
    if(repair)tab('diagnosis')
    if(problem)showDialog('Live run unavailable',`<p>${problem} Your previous run was preserved.</p>`)
  }
}
$('openLive').onclick=()=>tab(panel==='log'?'sim':'log')
$('cancelLive').onclick=()=>controller?.abort()
$('boot').onclick=$('goLive').onclick=()=>watch(run.mode)

function startChallenge(){
  if(challenge)return tab('judge')
  showDialog('Blind judge challenge',`<p>Two of the six 1 W loads will stay on. One random meter reading will be missing. Use the off times and the shared meter to identify both loads before ParkProof reveals its diagnosis.</p>
    <p>Every successful off command should drop the meter by 1 W. Compare the readings on either side of a gap.</p>
    <div class="between">${canStream?'<button class="primary" id="judgeLive">Start live challenge</button>':''}
    <button class="${canStream?'link':'primary'}" id="judgeRecorded">Use QNX recording</button></div>`)
  if(canStream)$('judgeLive').onclick=()=>{
    $('dialog').close()
    watch('planned',newRound())
  }
  $('judgeRecorded').onclick=()=>{
    $('dialog').close()
    beginRound(newRound(),normalize(recordings.traces.planned,recordings.identity))
  }
}
$('challenge').onclick=startChallenge
function beginRound(round,capture){
  let measured
  try{measured=round.measure(capture)}
  catch{
    render()
    settings()
    return showDialog('Inconclusive round','<p>The applied schedule could not separate the pair. This round is unscored. Try a new capture.</p>')
  }
  challenge={round,previous:run,loaded,historyEntry,currentCapture,guess:[],result:null}
  $('gate').replaceChildren()
  $('diagnostic').replaceChildren()
  $('compare').replaceChildren()
  $('dialogBody').replaceChildren()
  if(capture.guest.width==='1400000000')currentCapture=capture.raw
  start({},measured)
  displayRound()
  tab('judge')
}
function exitRound(){
  const previous=challenge
  challenge=null
  $('judge').replaceChildren()
  tab('sim')
  currentCapture=previous.currentCapture
  start({},previous.loaded?previous.previous:null,previous.historyEntry)
}
function displayRound(){
  const {round,result}=challenge
  const cells=run.samples.slice(1).map(s=>`<div class="${s.watts===null?'amber':''}"><small>Tick ${s.tick}</small>${s.watts===null?'—':s.watts+' W'}</div>`).join('')
  const commands=run.commands.map(c=>`<div>${c.service}<b>${c.applied}</b></div>`).join('')
  const stage=result?`<h3 class="${result.correct?'mint':'amber'}">${result.correct?'Correct diagnosis':'Pair missed'}</h3>
    <div class="evidence"><div>Your pick<b>${pair(result.guess)}</b></div><div>Injected<b>${pair(result.truth)}</b></div></div>
    <p>ParkProof identified ${pair(result.prediction)}. ${result.diagnosed?'The diagnosis matches both injected faults.':'The prediction differs from the injection.'}</p>
    <div class="row"><button class="primary" id="again">Next challenge</button><button class="link" id="inspect">View on car</button></div>`:
    `<h3>Which two loads stayed on?</h3>
    <p>Start at 6 W. Each healthy load drops the reading by 1 W when switched off. Tick ${round.hidden} is missing.</p>`
  $('judge').innerHTML=`<div class="between"><small>Session score · ${score} / ${attempts}</small><button class="link" id="leave">Exit challenge</button></div>
    ${stage}<h3>Simulated meter</h3><div class="readings">${cells}</div>
    <h3>Off ticks</h3><div class="commandKey">${commands}</div>
    ${result?'':`<div class="choices">${names.map((s,i)=>`<label><input type="checkbox" value="${s}">${icon(serviceIcons[i])}${s}</label>`).join('')}</div>
    <div class="between"><small id="pickCount">0 of 2 selected</small><button class="primary" id="submitGuess" disabled>Submit diagnosis</button></div>`}`
  $('leave').onclick=exitRound
  if(result){
    $('again').onclick=()=>{exitRound();startChallenge()}
    $('inspect').onclick=()=>{seek(last());reveal=true;render();tab('sim')}
    return
  }
  const boxes=[...$('judge').querySelectorAll('input')]
  for(const box of boxes)box.onchange=()=>{
    challenge.guess=boxes.filter(b=>b.checked).map(b=>b.value)
    const n=challenge.guess.length
    boxes.forEach(b=>b.disabled=n===2&&!b.checked)
    $('pickCount').textContent=n+' of 2 selected'
    $('submitGuess').disabled=n!==2
  }
  $('submitGuess').onclick=()=>{
    challenge.result=round.submit(challenge.guess)
    attempts++
    if(challenge.result.correct)score++
    seek(last())
    reveal=true
    render()
    displayRound()
    $('panels').scrollTop=0
  }
}
$('strategy').onchange=e=>{
  if(e.target.value==='planned' && run.deadline===11){settings();return conflict()}
  start({mode:e.target.value})
  if(innerWidth<760 && !native)tab('sim')
  play()
}
$('deadline').onchange=e=>start({deadline:Number(e.target.value)})
const hide=t=>{if(!loaded && t>0) start({hidden:t===run.hidden?null:t})}
$('hidden').onchange=e=>start({hidden:Number(e.target.value)||null})
$('mask').onclick=()=>hide(run.hidden||9)
$('chart').onclick=e=>hide(Number(e.target.closest('[data-tick]')?.dataset.tick))

$('editModel').onclick=$('powerSettings').onclick=()=>{
  if(!loaded&&!challenge)editPower(config.electrical,showDialog,electrical=>start({electrical}))
}
$('edit').onclick=()=>{
  if(loaded){native=false;return start()}
  showDialog('Configure stuck loads',`<p>Choose up to two loads to ignore shutdown. Clear all selections for a healthy run.</p>
  <div class="choices">${names.map((name,i)=>`<label><input type="checkbox" value="${name}" ${config.faults.includes(name)?'checked':''}>${icon(serviceIcons[i])}${name}</label>`).join('')}</div>
  <div class="between"><button id="clear">Clear all</button><button class="primary" id="apply">Apply faults</button></div>`)
  const boxes=[...document.querySelectorAll('.choices input')]
  const chosen=()=>boxes.filter(b=>b.checked).map(b=>b.value)
  const limit=()=>boxes.forEach(b=>b.disabled=!b.checked && chosen().length>=2)
  boxes.forEach(b=>b.onchange=limit)
  limit()
  $('clear').onclick=()=>{boxes.forEach(b=>b.checked=false);limit()}
  $('apply').onclick=()=>{$('dialog').close();start({faults:chosen()})}
}
$('markers').onclick=e=>{
  const i=e.target.closest('[data-service]')?.dataset.service
  if(i==null) return
  const f=view(), name=names[i],cmd=f.commands.find(c=>c.service===name)
  const inference=player.done&&!challenge&&!reveal&&(panel==='diagnosis'||historyEntry)?clues(run)[name]:null
  const draw=(run.electrical??profiles.reference).mw[i]/1000
  const history=f.messages.filter(m=>m.to===name)
  const ready=run.status==='complete'?run.ready[i]:null
  showDialog(name+' · Tick '+tick,`
    ${run.guest?`<p>QNX PID ${run.guest.pids[i]} · ${cmd?'Planned tick '+cmd.planned+' · Applied tick '+cmd.applied:'No off ACK at this point'}</p>`:''}
    <div class="service-details"><div>Rated draw <b>${draw} W</b></div>
    <div>Last work <b>${ready?'Tick '+ready:'Unfinished'}</b></div>
    <div>Off command <b>${cmd?'Ack · '+cmd.applied:'Pending'}</b></div></div>
    <p>${reveal&&cmd?((challenge?.result?.truth??config.faults).includes(name)?'Load still drawing '+draw+' W.':'Load off.'):inference?({Off:'The meter readings show this system switched off.', 'Still on':'Every explanation that fits the meter includes this system. It kept using power.', 'Possibly on':'Some explanations include this system. The readings cannot tell us for sure.'})[inference]:cmd?'The system received the command. Open Diagnosis to check whether it actually switched off.':'This load has no off acknowledgment yet.'}</p>
    <h3>Service activity</h3>${history.map(m=>`<p>Tick ${m.tick} · ${m.request} from ${m.from} · ${m.kind} ${m.suppressed?'(suppressed)':''}
    ${m.pid?'<br><small>Send / receive / reply in ms from guest start<br>'+[m.sent,m.received,m.end].map(s=>(Number(BigInt(s)-BigInt(run.guest.origin))/1e6).toFixed(3)).join(' / ')+'</small>':''}</p>`).join('')||'<p>No deliveries yet.</p>'}`)
}
function conflict(){
  if(run.electrical)return showDialog('Spaced schedule',`<p>The reference schedule finishes in 12 ticks. Mixed loads may be distinguishable sooner. Compare immediate and extra-reading strategies with the current model, or choose a longer deadline to test spaced commands.</p>`)
  const choices=repairs(vehicle,11)
  showDialog('Why 11 ticks fall short',`<p>With six equal loads, we need two readings per command interval. Eleven samples leave at least one interval vulnerable to a missing reading.</p>
  <p>On the fast route, hide tick 9. A stuck Display and a stuck Telemetry then look identical. Keeping the original commands and waiting longer cannot recover that distinction.</p>
  <h3>Verified repairs</h3><p>Ranked by constraints changed, extra readings per tick, then finish time.</p>
  ${choices.map((c,i)=>`<button class="option" data-choice="${i}">${c.extra?'Sample twice at tick '+c.extra:c.route+' route · finish at tick '+c.deadline}<small>${c.cost.join(' / ')}</small></button>`).join('')}`)
  document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
    const choice=choices[b.dataset.choice]
    $('dialog').close()
    start({deadline:choice.deadline,mode:choice.extra?'extra':choice.route==='slow'?'slowPlan':'planned'})
  })
}
function repairFailure(){
  settings()
  render()
  tab('diagnosis')
  showDialog('Repair unverified','<p>The retest did not produce a compatible, verified improvement. The original run is still selected.</p>')
}
function commitRepair(mode,capture){
  const next={...config,mode}
  const after=capture?meter(capture,next):simulate(vehicle,next)
  const result=verifyRepair(run,after)
  if(!result.verified)return repairFailure()
  const history={before:run,previous:config,oldCapture:captures.get(mode),previousRaw:currentCapture,result,
    source:!capture?'Browser simulation':canStream?'Fresh QNX retest':'Recorded QNX pair'}
  if(capture){
    captures.set(mode,capture)
    currentCapture=canStream?capture.raw:null
  }
  start(next,null,history)
  tab('diagnosis')
}
async function autoRepair(){
  if(!player.done||loaded||challenge||controller||!analysis.repair)return
  const {mode}=analysis.repair
  if(run.guest&&canStream&&run.guest.width==='1400000000')return watch(mode,null,true)
  try{
    if(!run.guest)return commitRepair(mode)
    if(!canStream)return commitRepair(mode,normalize(recordings.traces[mode],recordings.identity))
    const task=new AbortController()
    controller=task
    showDialog('Retesting shutdown','<p>Repeating the test on QNX with a new shutdown schedule. The simulated faults and missing reading stay the same.</p><button class="link" id="cancelRepair">Cancel retest</button>')
    const dialog=$('dialog')
    const cancel=()=>task.abort()
    $('cancelRepair').onclick=()=>dialog.close()
    dialog.addEventListener('close',cancel,{once:true})
    let raw
    try{
      raw=await bootTrace(mode,task.signal)
    }finally{
      controller=null
      dialog.removeEventListener('close',cancel)
    }
    if(!dialog.open||task.signal.aborted)return
    dialog.close()
    commitRepair(mode,normalize(raw,recordings.identity))
  }catch(error){
    if(error.name==='AbortError')return
    if($('dialog').open)$('dialog').close()
    repairFailure()
  }
}
function diagnosis(f){
  const end=player.done,loop=run.status==='limit',n=f.candidates.length
  const title=!end?'Analyzing shutdown':loop?'Wakeup loop':run.interruption?run.interruption.service+' timeout':
    n===1?'Unique diagnosis':n+' possible causes'
  const warning=end&&(run.status!=='complete'||n!==1||!!run.coverage?.witness)
  const rows=(n<=3||end)&&run.status==='complete'?f.candidates.map((set,i)=>`<div class="candidate"><small>${String.fromCharCode(65+i)}</small>${pair(set)}</div>`).join(''):''
  const evidence=end&&run.coverage?`<div class="evidence"><div>Route<b>${run.route}</b></div><div>Loss coverage<b>${run.coverage.unique} / ${run.coverage.total}</b></div></div>`:''
  const source=loaded?'Read-only run.':!run.guest?'Browser simulation.':canStream?'Retest on a fresh QNX boot.':'Compare recorded QNX runs.'
  const report=end?findingsCard(analysis,run,source):'<p>Step forward to narrow the candidates using the shared meter.</p>'
  const guide=end&&!loaded?walkthrough(run,historyEntry):''
  $('guide').innerHTML=guide
  const details=`${end&&historyEntry?outcomeCard(historyEntry):''}
    <h3 class="${warning?'amber':'mint'}">${icon(!end?'scan':warning?'warn':'check')}${title}</h3>
    ${rows}${report}${historyEntry?'':evidence}${reveal?`<p class="amber">Injected · ${pair(config.faults)}</p>`:''}
    ${end&&!loaded&&run.deadline===11&&!run.electrical&&run.mode!=='extra'?'<button id="compareRepairs" class="link">Compare repairs</button>':''}`
  $('diagnostic').innerHTML=guide?'<details id="tech"><summary>Technical details</summary>'+details+'</details>':details
  if($('compareRepairs'))$('compareRepairs').onclick=conflict
  if(end&&historyEntry){
    $('undoRepair').onclick=()=>{
      const {previous,oldCapture,previousRaw}=historyEntry
      if(oldCapture)captures.set(run.mode,oldCapture)
      currentCapture=previousRaw
      start(previous)
    }
    $('exportRepair').onclick=()=>download({source:historyEntry.source,result:historyEntry.result,before:historyEntry.before,after:run},'repair')
  }
  $('reveal').hidden=loaded||run.status!=='complete'||!end
  $('reveal').innerHTML=icon('eye')+(reveal?'Hide test faults':'Reveal test faults')
  if(guide&&reveal)$('guide').insertAdjacentHTML('beforeend','<p class="amber">Simulated faults · '+pair(config.faults)+'</p>')
  const [action,text,symbol]=!end?[()=>seek(last()),'Jump to result','step']:
    loaded?[()=>{native=false;start()},'New simulation','reset']:
    analysis.repair?[autoRepair,'Auto-repair','sync']:
    run.interruption||analysis.findings.some(f=>f.code==='late')?[()=>tab('log'),'Inspect timing','list']:
    run.coverage.witness?[()=>tab('trace'),'Sensor accuracy','pulse']:
    [()=>tab('compare'),'Compare releases','bars']
  const compareHealthy=guide&&historyEntry
  $('solve').innerHTML=guide?(compareHealthy?'Compare with a healthy EV':'Retest with a longer gap')+icon('arrow'):icon(symbol)+text
  $('solve').onclick=compareHealthy?()=>showDialog('Healthy shutdown',healthyComparison(run)):action
  if(guide&&historyEntry)$('guide').append($('undoRepair').parentElement)
  // Keep keyboard navigation in the same order as the visible guide.
  const actions=$('solve').parentElement
  if(guide&&actions.previousElementSibling!==$('guide'))$('guide').after(actions)
  if(!guide&&actions.previousElementSibling!==$('diagnostic'))$('diagnostic').after(actions)
}
$('reveal').onclick=()=>{reveal=!reveal;render()}
function render(){
  tick=player.current.tick
  if(!player.done)reveal=false
  const f=view()
  const status=(run.status!=='complete'&&player.done?'Shutdown interrupted':!player.done?(run.guest?'QNX replay':'Shutdown simulation'):f.watts===null?'Final reading hidden':run.electrical?(f.candidates.every(c=>c.length)?'Residual power detected':f.candidates.length>1?'Meter inconclusive':'Healthy within tolerance'):f.watts?'Residual power detected':'Shutdown complete')
  if(player.done && run.status!=='complete') f.watts=null
  $('liveDraw').textContent=(f.watts??'—')+' W'
  $('status').textContent=player.done&&run.status==='complete'&&f.watts!==null?'Simulated power':status
  $('title').title='Parked · '+status
  $('pending').textContent=f.pending
  $('acks').innerHTML=f.commands.length+'<em> / 6</em>'
  $('power').innerHTML=(f.watts??'—')+'<em> W</em>'
  $('power').className=challenge&&!challenge.result?'':f.watts===null?'':f.commands.length===6?(f.candidates.length===1&&!f.candidates[0].length?'mint':'amber'):''
  drawMarkers(f)
  showFlow(run,player.current,player.done)
  $('chart').innerHTML=plot(run,f,player.current.committed)
  controls()
  const [heading,explanation,action]=!challenge?overview(run,f,player.done,!!historyEntry):
    challenge.result?['Challenge complete','Open your challenge to compare the answers.']:
    ['Which two systems stayed on?','Use the shared meter to find the two systems still drawing power.']
  $('question').textContent=heading
  $('explanation').textContent=explanation
  if(challenge){
    $('summary').textContent=challenge.result?(challenge.result.correct?'Correct diagnosis':'Review diagnosis'):'Make your diagnosis'
  }else{diagnosis(f);$('summary').textContent=action}
  if(panel==='trace')energy()
  if(panel==='log'&&run.guest)flightDeck.sync(player.current)
}
function drawMarkers(f){
  const evidence=player.done&&!challenge&&(panel==='diagnosis'||historyEntry)?clues(run):{}
  $('markers').innerHTML=map(f,reveal?(challenge?.result?.truth??config.faults):null,tick,evidence)
}
function comparison(){
  if(loaded) return '<article class="table"><h2>Masked replay</h2><p>The injected faults are private. Start a new simulation to compare policies on the same faults.</p><button id="newRun">New simulation</button></article>'
  if(run.guest){
    const rows=[...captures.keys()].map(mode=>{
      const r=guestRun(mode), report=verdict(r)
      return `<tr><td><button class="link" data-mode="${mode}">${run.electrical&&mode==='planned'?'Spaced shutdown':scenarios[mode]} ${icon('arrow')}</button></td>
        <td>${r.pending.length}</td><td>${report.simulatedWatts===null?'—':report.simulatedWatts+' W'}</td>
        <td>${report.coverage?.join(' / ')??r.status}</td>
        <td class="${report.result==='PASS'?'mint':'amber'}">${report.result}</td></tr>`
    })
    return `<article class="table"><h2>QNX · Recorded scenarios</h2>
      <p>${powerLabel(run.electrical)} · ${config.hidden?'Tick '+config.hidden+' hidden':'No gap'}. Coverage tests all single losses against actual command ticks.</p>
      <table><thead><tr><th>Scenario</th><th>Pending</th><th>Final</th><th>Coverage</th><th>Release</th></tr></thead><tbody>${rows.join('')}</tbody></table>
      <p>Coverage counts diagnoses guaranteed across the full meter error range. Confirmed residual draw blocks release.</p></article>`
  }
  const rows=Object.keys(modes).filter(m=>m==='slowPlan'?config.deadline===13:m!=='planned'||config.deadline>=12).map(mode=>{
    const r=simulate(vehicle,{...config,mode})
    const w=r.samples.at(-1).watts
    return `<tr><td><button class="link" data-mode="${mode}">${run.electrical&&mode==='planned'?'Spaced shutdown':run.electrical&&mode==='slowPlan'?'Spaced · slow route':modes[mode]} ${icon('arrow')}</button></td>
      <td>${r.route}</td><td>${r.pending.length}</td><td>${r.coverage?r.commands.map(c=>c.applied).join(' · '):'Halted'}</td>
      <td>${r.coverage&&w!==null?w+' W':'—'}</td><td>${r.coverage?r.survivors.length:'—'}</td>
      <td class="${r.coverage&&!r.coverage.witness?'mint':'amber'}">${r.coverage?r.coverage.unique+' / '+r.coverage.total:'Incomplete'}</td></tr>`
  })
  return `<article class="table"><h2>${icon('bars')}Same inputs · ${config.deadline} ticks · ${config.hidden?'Tick '+config.hidden+' hidden':'All samples available'}</h2>
    <p>Open a strategy to replay it. Coverage counts unique diagnoses across 22 fault sets and every single missing reading.</p>
    <table><thead><tr><th>Strategy</th><th>Route</th><th>Pending</th><th>Off ticks</th><th>Final</th><th>Causes</th><th>Coverage</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    ${run.electrical?'<p>'+powerLabel(run.electrical)+'. Each fixed schedule is checked against all permitted errors.</p>':`<p>Fast releases Charge at tick 1. Slow requires a receipt at tick 2. Each of six equal loads needs two readings. The earliest robust finish is tick 12 on fast and tick 13 on slow.</p>`}
    <p>The extra-reading strategy takes a second independent sample at tick 9. Only the first can be hidden in this view. Coverage tests every individual loss.</p></article>`
}
let panel='sim'
const canSense=!!recordings?.canSense&&location.hostname==='127.0.0.1'
const nativeSensorTest=canSense&&canStream&&captures.has('planned')
const sensorView=sensorLab(canSense,showDialog,download,faults=>{
  native=nativeSensorTest
  tab('sim')
  start({mode:'planned',hidden:9,faults,electrical:profiles.mixed,deadline:12})
  if(native)watch('planned')
  else play()
},nativeSensorTest,recordings?.recovery)
$('cutaway').onclick=e=>{
  if(controller)return
  const hit=componentAt(e)?.dataset
  const part=hit?.part,module=hit?.module
  if(document.body.classList.contains('faultLab')){
    if(module!==undefined)$('faultTargets').children[module].click()
    return
  }
  if(panel==='sensors'){
    if(part!==undefined)$('targets').children[part].querySelector('button').click()
    if(module!==undefined)$('cutaway').dispatchEvent(new CustomEvent('probe',{detail:Number(module)}))
  }else if(module!==undefined)$('markers').children[module].querySelector('button').click()
}
function tab(name){
  if(controller&&name!=='sim'&&!(name==='log'&&liveRecord))return
  if(challenge&&['sensors','diagnosis','files','compare','setup'].includes(name))name='judge'
  const changeClues=(panel==='diagnosis')!==(name==='diagnosis')
  const entering=name==='sensors',leaving=panel==='sensors'
  panel=name
  if(entering||leaving){
    if(entering)stop()
    sensorView(entering)
    if(!entering)render()
  }
  if(changeClues&&!controller&&player.done){drawMarkers(view());syncBoards()}
  if(controller)$('openLive').textContent=name==='log'?'Hide recorder':'Recorder'
  $('drawer').hidden=name==='sim'||entering
  document.querySelector('main').classList.toggle('split',!$('drawer').hidden)
  for(const page of $('panels').children)page.hidden=page.id!==name
  document.querySelectorAll('[data-tab]').forEach(b=>{
    b.classList.toggle('active',(b.dataset.tab===name||(name==='judge'&&b.dataset.tab==='diagnosis')))
    b.setAttribute('aria-pressed',(b.dataset.tab===name||(name==='judge'&&b.dataset.tab==='diagnosis')))
  })
  $('panelName').textContent={judge:'Blind challenge',setup:'Controls',trace:'Power',diagnosis:'Diagnosis',log:run.guest||controller?'Messages · QNX':'Messages',compare:'Release comparison',files:'Runs'}[name]||''
  $('panels').scrollTop=0
  if(name==='trace')energy()
  if(name==='files'){
    const report=verdict(run)
    $('gate').innerHTML=`<h3 class="${report.result==='PASS'?'mint':'amber'}">${report.result}</h3>
      <p>${modeName()} · ${report.source}<br>${powerLabel(run.electrical)}<br>${report.issues.join('<br>')||(report.result==='PASS'?'All modeled checks passed.':'A recorded run and final reading are required.')}</p>`
  }
  if(name==='compare')$('compare').innerHTML=comparison()
  if(name==='log'){
    if(controller)flightDeck.load(liveRecord,true)
    else if(run.guest){flightDeck.load(run);if(!player.done)flightDeck.sync(player.current)}
    else eventTable()
  }
}
$('log').onclick=e=>{
  const index=e.target.closest('[data-delivery]')?.dataset.delivery
  if(index==null)return
  player.inspect(Number(index))
  tab('sim')
}
$('dismiss').onclick=()=>tab('sim')
$('verdict').onclick=()=>tab(['judge','diagnosis'].includes(panel)?'sim':'diagnosis')
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open&&!$('drawer').hidden)tab('sim')})
$('compare').onclick=e=>{
  const mode=e.target.closest('[data-mode]')?.dataset.mode
  if(mode){start({mode,hidden:config.hidden});play()}
  if(e.target.id==='newRun'){native=false;start()}
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(panel===b.dataset.tab&&panel!=='sensors'?'sim':b.dataset.tab))
function energy(){
  $('advice').innerHTML=player.done&&!challenge?adviceCard(analysis.advice,!loaded):''
  if($('tryBound'))$('tryBound').onclick=()=>{
    const {maxErrorMw}=analysis.advice
    if(!loaded&&!challenge&&maxErrorMw!==null)start({electrical:{...run.electrical,errorMw:maxErrorMw}})
  }
  const sample=view().samples.at(-1)
  const reading=sample?.watts
  const bounds=w=>range(w,run.electrical).join('–')+' W'
  $('meterRange').textContent=player.done&&run.status!=='complete'?'Interrupted · no final reading':
    reading==null?'Sample hidden':'Tick '+sample.tick+' · '+reading+' W'+(run.electrical?.errorMw?' · possible draw '+bounds(reading):'')
  const watts=player.done&&run.status==='complete'?run.samples.at(-1).watts:null
  const valid=['days','fleet'].every(id=>$(id).value&&$(id).validity.valid)
  $('energy').textContent=watts===null?'A completed run with a final reading is required.':
    !valid?'Enter 1–365 days and 1–1,000,000 vehicles.':
    (run.electrical?.errorMw?range(watts,run.electrical):[watts]).map(w=>
      energyKWh(w,Number($('days').value),Number($('fleet').value)).toLocaleString('en',{maximumFractionDigits:3})).join('–')+
      ' kWh at constant draw of '+(run.electrical?.errorMw?bounds(watts):watts+' W')+' per vehicle. Hypothetical estimate.'
}
$('days').oninput=$('fleet').oninput=energy
$('export').onclick=()=>download(run,'run')
$('benchmark').onclick=benchmarkPanel(recordings,canStream,showDialog,download)
$('report').onclick=()=>download({...verdict(run),analysis},'decision')
function download(data,type,mode=run.mode){
  const anchor=document.createElement('a')
  anchor.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  anchor.download='parkproof-'+type+'-'+mode+'.json'
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(anchor.href),5000)
}
$('load').onclick=()=>{stop();$('file').click()}
$('file').onchange=async e=>{
  if(controller||challenge)return
  const file=e.target.files[0]
  if(!file) return
  try {
    if(file.size>100000) throw Error()
    const text=await file.text()
    if(controller||challenge)return
    if(file.name.endsWith('.ndjson')){
      const capture=normalize(text,recordings.identity)
      start({},meter(capture,{electrical:config.electrical,faults:config.faults,hidden:config.hidden===13?null:config.hidden}))
    }else{
      const input=JSON.parse(text)
      start({},input.schema===2?replayGuest(input,recordings.identity):replay(vehicle,input))
    }
  } catch {
    showDialog('Unable to load run','<p>Choose a complete run from this ParkProof build. The current simulation was preserved.</p>')
  }
  e.target.value=''
}
start()
tab('sensors')
