import {hardware,inputs} from './wireframe.mjs'
import {parts,panels,modules,percentX,percentY,signal} from './cutaway.mjs'
import {defaults,sensors,preview,asserted,verifiedSensors} from '../api/core/sensors.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
import {faultLab} from './recovery.mjs'
import {sensorFlow,duration} from './sensor-flow.mjs'
import {icon} from './icons.mjs'

const $=id=>document.getElementById(id)
const watts=mw=>mw/1000+' W'
const value=(s,v)=>s.states?s.states[v]:v+' '+s.unit
const actions=['Plug in','Open door','Occupy seat','Open hatch','Bring key near','Sync phone','Heat battery','Lower pressure']
const reset=['Unplug','Close door','Empty seat','Close hatch','Move key away','Stop sync','Cool battery','Restore pressure']
const explanation=['Plug detection wakes the charge controller.','An open door wakes the display.','An occupied seat keeps the display awake.','An open hatch keeps the event log awake.','A nearby key keeps the session in memory.','Phone activity keeps AppSync running.','At 45 °C or above, Charge monitors the battery.','Below 30 psi, Telemetry reports low pressure.']
const names=vehicle.names

export function sensorLab(live,show,download,test,nativeTest,recordings){
  const targets=$('targets')
  const traffic=sensorFlow($('sensorTraffic'),live)
  const boards=modules.map((_,i)=>$('cutaway').querySelector('[data-module="'+i+'"]'))
  let input=[...defaults],selected=1,result=null,pending=false,error='',active=false
  let inspecting=null
  function inspectRoute(i){
    inspecting=i
    if(!active||document.body.classList.contains('faultLab'))return
    const id=i??selected,s=sensors[id]
    const overlay=$('selectedSignal')
    overlay.querySelector('path').setAttribute('d',signal(id))
    overlay.classList.toggle('powered',asserted(id,input[id]))
    for(const [j,board] of boards.entries())board.classList.toggle('chosen',j===s.service)
    for(const [j,{part,pin}] of pins.entries()){
      part.classList.toggle('chosen',j===id)
      pin.classList.toggle('chosen',j===id)
    }
    $('explanation').textContent=inputs[id]+' · '+value(s,input[id])+'  →  '+hardware[s.service]+(live?' · QNX':' · Simulation')
  }
  const pins=sensors.map((s,i)=>{
    const pin=document.createElement('div')
    pin.className='sensorPin'
    const part=$('cutaway').querySelector('[data-part="'+i+'"]')
    pin.innerHTML='<button></button>'
    targets.append(pin)
    const button=pin.querySelector('button')
    button.onclick=()=>toggle(i)
    for(const target of [button,part]){
      target.onpointerenter=target.onfocus=()=>{if(!pending&&$('sensorTraffic').hidden)inspectRoute(i)}
      target.onpointerleave=target.onblur=()=>{if(inspecting===i)inspectRoute(null)}
    }
    button.onfocus=()=>{part.classList.add('focused');inspectRoute(i)}
    button.onblur=()=>{part.classList.remove('focused');inspectRoute(null)}
    return {pin,button,part}
  })
  function position(){
    pins.forEach(({pin},i)=>{
      pin.style.setProperty('--x',percentX(parts[i].x))
      pin.style.setProperty('--y',percentY(parts[i].y))
    })
    if(active)inspectRoute(inspecting)
  }
  $('cutaway').addEventListener('pose',position)
  position()
  $('sensorTitle').innerHTML=sensors.map((s,i)=>`<option value="${i}">${inputs[i]} → ${names[s.service]}</option>`).join('')
  $('sensorTitle').onchange=e=>{selected=Number(e.target.value);traffic.clear();paint()}
  const awake=()=>result?.replies.filter(r=>r.reasons).map(r=>names[r.service])??[]
  function paint(proposed=input){
    if(!active)return
    const s=sensors[selected],on=asserted(selected,input[selected])
    const reply=result?.replies[s.service],services=awake()
    const label=!live?'Local simulation':pending?'Waiting for QNX':error?'Retry QNX':result?'QNX · Read again':'Start QNX'
    $('injectFault').disabled=pending||(!live&&!recordings)
    $('sensorSource').textContent=label
    $('sensorSource').disabled=pending||!live
    $('question').textContent='What keeps a parked EV awake?'
    panels(!!proposed[1],!!proposed[3])
    $('title').title='Virtual sensors · Parked EV'
    $('liveDraw').textContent=result?watts(result.totalMw):'— W'
    $('status').textContent='Simulated power'
    boards.forEach((board,i)=>{
      board.classList.toggle('awake',!!result?.replies[i].reasons)
    })
    for(const [i,{pin,button,part}] of pins.entries()){
      const v=value(sensors[i],input[i]),state=asserted(i,input[i])
      button.disabled=pending
      button.setAttribute('aria-pressed',state)
      button.dataset.label=inputs[i]+' · '+v
      button.setAttribute('aria-label',button.dataset.label+' · '+(state?reset[i]:actions[i]))
      const isOn=!!(result?.replies[sensors[i].service].reasons&(1<<i))
      for(const node of [pin,part]){
        node.classList.toggle('awake',isOn)
      }
    }
    inspectRoute(null)
    $('sensorTitle').value=selected
    $('sensorTitle').disabled=pending
    $('resetSensors').disabled=pending||!input.some((v,i)=>v!==defaults[i])
    $('sensorControl').innerHTML=`<button id="changeSensor" class="primary" ${pending?'disabled':''}>${on?reset[selected]:actions[selected]}</button>`+
      (s.values?`<input type="range" id="adjustSensor" aria-label="${s.name} ${s.unit}" min="${selected===6?0:10}" max="${selected===6?70:50}" value="${input[selected]}" ${pending?'disabled':''}>`:'')+
      `<b id="setting">${value(s,input[selected])}</b>`
    $('changeSensor').onclick=()=>toggle(selected)
    if(s.values){
      $('adjustSensor').oninput=e=>$('setting').textContent=value(s,Number(e.target.value))
      $('adjustSensor').onchange=e=>send(input.with(selected,Number(e.target.value)),true)
    }
    let note=explanation[selected]
    if(reply&&!on){
      const others=sensors.filter((_,i)=>reply.reasons&(1<<i)).map(s=>s.name)
      note=others.length?names[s.service]+' is still awake because of '+others.join(' + ')+'.':
        names[s.service]+' is asleep. '+explanation[selected]
    }
    $('sensorNote').textContent=error||note
    $('sensorNote').classList.toggle('amber',!!error)
    $('sensorResult').textContent=pending?'Reading sensors…':error?'Update failed':!result?'Try opening the door':services.length?services.length+' of 6 systems awake':'All systems asleep'
    $('awakeList').textContent=services.join(' · ')
    $('awakeList').hidden=!services.length
    $('sensorWatts').textContent=result?watts(result.totalMw):'— W'
    $('sensorWatts').className=services.length?'amber':'mint'
    $('sensorDetails').disabled=pending
    $('sensorDetails').innerHTML=(result?(live?`QNX #${result.seq} · PID ${reply.pid} · ${duration(reply).toFixed(1)} µs`:'View simulated responses'):live?'Read all sensors':'Run simulation')+icon('arrow')
    $('testSensors').hidden=!services.length||services.length>2||pending||!!error
  }
  async function send(next,trace=false){
    if(pending||!active)return
    pending=true
    error=''
    paint(next)
    if(trace)traffic.send(selected,next[selected],value(sensors[selected],next[selected]))
    else traffic.clear()
    try{
      let data
      if(live){
        const res=await fetch('/api/sensors',{method:'POST',headers:{'X-ParkProof':'run','Content-Type':'application/json'},
          body:JSON.stringify(next),signal:AbortSignal.timeout(15000)})
        if(!res.ok)throw Error(res.status===409?'busy':'unavailable')
        const packet=await res.json()
        data=verifiedSensors(packet,next,packet.seq)
      }else data=preview(next)
      input=next
      result=data
      if(trace&&active)traffic.accept(data.replies[sensors[selected].service])
    }catch(e){
      traffic.clear()
      error=(e.message==='busy'?'Guest busy.':'No verified reply.')+(result?' Previous readings retained.':' Retry to connect.')
    }finally{pending=false;paint()}
  }
  function toggle(i){
    if(pending)return
    selected=i
    const s=sensors[i]
    const next=Number(!asserted(i,input[i]))
    return send(input.with(i,s.values?.[next]??next),true)
  }
  function inspect(){
    if(!result)return send(input)
    const rows=result.replies.map(r=>{
      const sources=sensors.filter((s,i)=>r.reasons&(1<<i)).map(s=>s.name).join(' + ')
      return `<tr><td>${names[r.service]}<br><small>${sources||'Asleep'}</small></td>
        ${live?`<td>${r.pid}</td><td>${duration(r).toFixed(1)} µs</td>`:''}<td>${watts(r.mw)}</td></tr>`
    })
    show(live?'QNX sensor replies':'Simulated responses',`<p>${live?'QNX '+result.release+' in QEMU · Sample #'+result.seq+' · Runner PID '+result.runner+'. Six processes replied via QNX IPC. Times measure send to reply.':'Offline browser model. No QNX guest ran.'}</p>
      <p>Sensor inputs and power are simulated. Each awake service contributes its rated power once, even if several sensors wake it.</p>
      <div class="table"><table><thead><tr><th>System</th>${live?'<th>PID</th><th>Time</th>':''}<th>Draw</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <button class="link" id="saveSensors">Export ${live?'QNX replies':'simulation'}</button>`)
    $('saveSensors').onclick=()=>download({source:live?'QNX / QEMU':'Browser simulation',sensors:sensors.map(s=>s.name),services:names,result},'sensors','snapshot')
  }
  // Clicking a service probes the current snapshot without toggling inputs.
  $('cutaway').addEventListener('probe',({detail:service})=>{
    if(!active||pending||document.body.classList.contains('faultLab'))return
    if(sensors[selected].service!==service)selected=sensors.findIndex(s=>s.service===service)
    send([...input],true)
  })
  $('sensorSource').onclick=()=>send(input)
  $('sensorDetails').onclick=inspect
  $('resetSensors').onclick=()=>send([...defaults])
  $('testSensors').onclick=()=>{
    const services=awake()
    show('Test a shutdown fault',`<p>${services.join(' and ')} ${services.length===1?'is':'are'} awake because of your sensor settings. This is an expected response.</p>
      <p>For a separate fault test, simulate the same ${services.length===1?'system staying':'systems staying'} on after all sensors clear. Keep the same power ratings, allow ±0.1 W of meter error and hide one reading. ${nativeTest?'A new QNX guest will run the shutdown.':'The browser will simulate the shutdown.'}</p>
      <button class="primary" id="confirmSensorTest">Run shutdown test</button>`)
    $('confirmSensorTest').onclick=()=>{$('dialog').close();test(services)}
  }
  const closeFault=faultLab(live,recordings,download,()=>({input,selected}),after=>{
    if(after){result=after;error=''}
    paint()
  },traffic.clear)
  return enabled=>{
    closeFault()
    active=enabled
    document.body.classList.toggle('sensing',enabled)
    $('sensorSource').hidden=$('sensorCards').hidden=targets.hidden=!enabled
    $('shutdownCards').hidden=enabled
    if(enabled)paint()
    else {traffic.clear();panels(false,false)}
  }
}
