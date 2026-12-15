import {modules,lead,percentX,percentY,delivery} from './cutaway.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

const names=vehicle.names
const kinds={charge_done:'Charge complete',receipt:'Receipt',refresh:'Driver refresh',result:'Refresh result'}
const $=id=>document.getElementById(id)
const stage=document.querySelector('.map')
const overlay=$('transfer')
const strip=$('traffic')
const beam=$('beam')
const dot=$('packet')
let event,progress=0

$('cutaway').addEventListener('pose',()=>{
  modules.forEach((point,i)=>{
    const unit=$('markers').children[i]
    if(!unit)return
    unit.querySelector('.wire path').setAttribute('d',lead(point))
    Object.assign(unit.querySelector('.anchor').style,{left:percentX(point.x),top:percentY(point.y)})
    Object.assign(unit.querySelector('button').style,{left:percentX(point.left),top:percentY(point.top)})
  })
  layout()
})
function layout(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!event||!w||!h)return
  const path=delivery(event.from,event.to)
  for(const line of overlay.querySelectorAll('path'))line.setAttribute('d',path)
  const end=modules[names.indexOf(event.to)]
  $('endPin').setAttribute('transform',`translate(${end.x} ${end.y})`)
  move(progress)
}

export function move(fraction){
  progress=fraction
  if(!event)return
  const t=Math.min(1,fraction/.82)
  const length=beam.getTotalLength()
  const tip=beam.getPointAtLength(length*t)
  const tail=beam.getPointAtLength(Math.max(0,length*t-4))
  const angle=Math.atan2(tip.y-tail.y,tip.x-tail.x)*180/Math.PI
  dot.setAttribute('transform',`translate(${tip.x} ${tip.y}) rotate(${angle})`)
  beam.style.strokeDashoffset=1-t
  $('wave').setAttribute('r',9+16*Math.max(0,(fraction-.78)/.22))
  $('wave').style.opacity=String(Math.max(0,1-Math.abs(fraction-.87)*8))
  strip.style.setProperty('--progress',fraction*100+'%')
}

const pad=n=>String(n).padStart(2,'0')
export function syncBoards(message){
  for(const board of document.querySelectorAll('#cutaway [data-module]')){
    const name=names[board.dataset.module]
    const unit=$('markers').children[board.dataset.module]
    board.classList.toggle('transit',!!message&&(name===message.from||name===message.to))
    board.classList.toggle('fault',unit.classList.contains('drain')||unit.classList.contains('Stuck'))
    board.classList.toggle('uncertain',unit.classList.contains('suspect'))
    board.dataset.tone=message?.repeated?'repeat':message?.request==='R2'?'refresh':'charge'
  }
}

export function showFlow(run,state,done){
  const {message,delivered,arrived,tick}=state
  const active=message?state.delivered+Number(!arrived):delivered
  const total=run.messages.length
  const loop=run.status==='limit'
  event=message
  syncBoards(message)
  overlay.style.display=message?'block':'none'
  const tone=!message?'idle':message.repeated?'repeat':message.request==='R2'?'refresh':'charge'
  strip.dataset.tone=overlay.dataset.tone=tone
  strip.style.setProperty('--progress','0%')
  $('counter').textContent=pad(active)+' / '+pad(total)
  $('previousMessage').disabled=!delivered && !message || !!message && active===1
  $('nextMessage').disabled=active>=total
  if(!message){
    const command=run.commands.find(c=>c.applied===tick)
    const summary=done?(run.interruption?run.interruption.service+' IPC timeout':loop?'Wakeup loop halted':'Shutdown replay'):
      tick===0?'Ready to replay':command?command.service+' acknowledged shutdown':'Meter sampled'
    const note=done?(run.interruption?'No reply within 1 s':loop?'Event limit reached':'Follow the messages on the car'):
      tick?'Tick '+tick:'Play to follow the requests'
    $('route').innerHTML=`<b>${summary}</b><span>${note}</span>`
    return
  }
  const {from,to,request,kind,repeated,suppressed}=message
  for(const [name,role] of [[from,'sending'],[to,'receiving']]){
    const pin=$('markers').children[names.indexOf(name)]
    if(!pin)continue
    pin.dataset.tone=tone
    pin.classList.add(role)
    pin.querySelector('button span').textContent=role==='sending'?'Sending':arrived&&suppressed?'Skipped':'Receiving'
  }
  const detail=suppressed?'Duplicate suppressed':repeated?'Repeated delivery':kinds[kind]
  $('route').innerHTML=`<strong>${request}</strong><b>${from} → ${to}</b><span>${detail}</span>`
  progress=state.progress
  layout()
}
new ResizeObserver(layout).observe(stage)

