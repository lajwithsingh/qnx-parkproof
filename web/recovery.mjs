import {recoveryReader} from '../api/core/recovery.mjs'
import {defaults,sensors,asserted} from '../api/core/sensors.mjs'
import {hardware} from './wireframe.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
import {modules,percentX,percentY,panels} from './cutaway.mjs'
import {sensorFlow,duration} from './sensor-flow.mjs'

const $=id=>document.getElementById(id)
const names=vehicle.names

export async function readRecovery(input,service,signal,show,recording=null){
  const reader=recoveryReader(input,service)
  function ingest(event){
    const phase=reader.accept(event)
    if(phase!=='after')show(phase,event)
  }
  if(recording){
    for(const event of recording)ingest(event)
  }else{
    const response=await fetch('/api/recovery',{method:'POST',signal,
      headers:{'X-ParkProof':'run','Content-Type':'application/json'},body:JSON.stringify({service,input})})
    if(!response.ok)throw Error(response.status===409?'busy':'unavailable')
    let buffer='',size=0,committed=false
    for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
      size+=chunk.length
      if(size>12000)throw Error('Oversized recovery stream')
      const lines=(buffer+chunk).split('\n')
      buffer=lines.pop()
      for(const line of lines){
        if(committed)throw Error('Unexpected recovery record')
        const event=JSON.parse(line)
        if(event.verified===true){
          reader.finish()
          committed=true
        }else ingest(event)
      }
    }
    if(!committed||buffer)throw Error('Incomplete recovery stream')
  }
  return reader.finish()
}

export function faultLab(live,recordings,download,read,restore,clearTraffic){
  const boards=modules.map((_,i)=>$('cutaway').querySelector('[data-module="'+i+'"]'))
  const traffic=sensorFlow($('sensorTraffic'),live,true)
  const targets=$('faultTargets')
  const source=live?'Live QNX':'Recorded QNX'
  let task=null,opened=false,result=null,service=null
  const buttons=modules.map((m,i)=>{
    const b=document.createElement('button')
    b.style.left=percentX(m.x)
    b.style.top=percentY(m.y)
    b.dataset.label=hardware[i]+' · '+names[i]
    b.title='Freeze '+names[i]
    b.setAttribute('aria-label',b.title)
    b.onfocus=()=>boards[i].classList.add('focused')
    b.onblur=()=>boards[i].classList.remove('focused')
    b.onclick=()=>run(i)
    targets.append(b)
    return b
  })
  $('cutaway').addEventListener('pose',()=>buttons.forEach((b,i)=>{
    b.style.left=percentX(modules[i].x)
    b.style.top=percentY(modules[i].y)
  }))
  $('faultSelect').innerHTML='<option value="">Select a service…</option>'+names.map((n,i)=>`<option value="${i}">${n} · ${hardware[i]}</option>`).join('')
  $('faultSelect').onchange=e=>{if(e.target.value!=='')run(Number(e.target.value))}
  function step(stage,title,note){
    $('faultTitle').textContent=title
    $('faultNote').textContent=note
    $('faultCards').dataset.stage=stage
    for(const [i,item] of [...$('faultSteps').children].entries()){
      item.classList.toggle('complete',i<stage)
      item.classList.toggle('current',i===stage)
    }
    if(service!==null)boards[service].dataset.recovery=['frozen','timeout','restart','healthy'][stage]||'unknown'
  }
  function mode(on){
    opened=on
    document.body.classList.toggle('faultLab',on)
    targets.hidden=$('faultCards').hidden=!on
    $('sensorCards').hidden=$('targets').hidden=$('sensorSource').hidden=on
    if(on&&!live)panels(false,false)
  }
  function reset(){
    task?.abort()
    task=null
    result=null
    service=null
    traffic.clear()
    for(const b of boards)delete b.dataset.recovery
    $('faultSelect').value=''
    $('faultSelect').hidden=false
    buttons.forEach(b=>b.disabled=false)
    $('faultExport').hidden=true
  }
  function arm(){
    clearTraffic()
    reset()
    mode(true)
    $('question').textContent='Which service should stop replying?'
    $('explanation').textContent=live?'Click highlighted hardware to freeze its QNX process. ParkProof will detect the timeout and restart it.':'Choose a service to watch its recorded QNX recovery with default inputs.'
    $('faultSource').textContent=source
    $('faultEvidence').textContent='Choose one of the six services on the car.'
    $('faultProof').textContent='The test checks all six replies after the restart.'
    $('faultExit').textContent='Back to sensors'
    $('faultAgain').hidden=true
    $('liveDraw').textContent='— W'
    step(-1,'Inject a missing reply','Choose the center screen to test Display.')
    $('faultSelect').focus({preventScroll:true})
  }
  function close(){
    if(!opened)return
    const after=live?result?.after:null
    reset()
    mode(false)
    restore(after)
  }
  async function run(i){
    if(task||!opened)return
    reset()
    service=i
    const name=names[i],state=read(),input=live?[...state.input]:[...defaults]
    const matches=j=>sensors[j].service===i
    let sensor=matches(state.selected)?state.selected:sensors.findIndex((s,j)=>matches(j)&&asserted(j,input[j]))
    if(sensor<0)sensor=sensors.findIndex((s,j)=>matches(j))
    const probe=()=>traffic.send(sensor,input[sensor],'Probe')
    const current=task=new AbortController()
    $('faultSelect').hidden=true
    buttons.forEach(b=>b.disabled=true)
    $('faultExit').textContent='Exit test'
    $('faultAgain').hidden=true
    $('question').textContent=name+' recovery test'
    $('explanation').textContent='Watch the missing reply, process restart and retry on the same inputs.'
    $('faultEvidence').textContent=live?'Connecting to the guest…':'Loading QNX recording…'
    $('faultProof').textContent='Checking the initial process IDs.'
    $('liveDraw').textContent='— W'
    step(-1,'Checking services','First, confirm all six processes can reply.')
    // Pace only the visual steps. The guest performs recovery immediately.
    let queue=Promise.resolve()
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
    const schedule=(action,ms)=>{
      queue=queue.then(()=>{
        if(current.signal.aborted)return
        action()
        return pause(ms)
      })
    }
    try{
      const report=await readRecovery(input,i,AbortSignal.any([current.signal,AbortSignal.timeout(15000)]),(phase,event)=>{
        if(phase==='before')schedule(()=>{
          step(0,name+' frozen','The worker is set to withhold its reply. Waiting up to one second.')
          $('faultEvidence').textContent='Original PID '+event.replies[i].pid+' · 6 of 6 initially responsive'
          $('faultProof').textContent='The QNX runner is waiting for '+name+'.'
          probe()
        },1050)
        if(phase==='timeout')schedule(()=>{
          const ms=(duration(event)/1000).toFixed(1)
          traffic.timeout(ms)
          step(1,'QNX detected a timeout',name+' missed its reply deadline. ParkProof will replace this worker.')
          $('faultEvidence').textContent='PID '+event.pid+' · ETIMEDOUT · '+ms+' ms'
          $('faultProof').textContent='No response from '+name+'.'
        },1600)
        if(phase==='restarted')schedule(()=>{
          step(2,'Restarting '+name,'ParkProof started a replacement and is resending the same eight readings.')
          $('faultProof').textContent='New PID '+event.pid+' · Checking all six replies'
          probe()
        },900)
      },live?null:recordings[i])
      await queue
      if(current.signal.aborted)return
      result=report
      const reply=report.after.replies[i]
      traffic.accept(reply)
      step(3,name+' recovered','Only '+name+' was replaced. The other five process IDs stayed the same.')
      $('question').textContent='All six services are responding'
      $('explanation').textContent='The same inputs produced the same wake states and simulated power after recovery.'
      $('faultProof').textContent='PID '+reply.pid+' replied in '+duration(reply).toFixed(1)+' µs · 6 of 6 verified'
      $('liveDraw').textContent=report.after.totalMw/1000+' W'
      $('faultExport').hidden=false
    }catch(error){
      if(current.signal.aborted)return
      current.abort()
      traffic.clear()
      step(-1,'Recovery unverified',error.message==='busy'?'The guest is busy. Try again.':'No complete, verified recovery trace arrived. Try again.')
      $('faultProof').textContent='Previous sensor readings preserved.'
    }finally{
      if(task===current){
        task=null
        $('faultExit').textContent='Back to sensors'
        $('faultAgain').hidden=false
        buttons.forEach(b=>b.disabled=false)
      }
    }
  }
  $('injectFault').onclick=arm
  $('faultAgain').onclick=arm
  $('faultExit').onclick=()=>{
    close()
    $('injectFault').focus({preventScroll:true})
  }
  $('faultExport').onclick=()=>download({source,...result},'recovery',names[service])
  return close
}
