import {inputs} from './wireframe.mjs'
import {signal,sensorPoint} from './cutaway.mjs'
import {sensors,asserted} from '../api/core/sensors.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

export const duration=r=>Number(BigInt(r.end)-BigInt(r.sent))/1000

// The guest sends a full snapshot to all six workers. Follow the selected
// input's worker at a readable speed, independent of its measured IPC time.
const leg=850,turn=180,hold=1400
export function phaseAt(now,received,reduce=false){
  const end=reduce?0:leg
  if(now<end)return {phase:'send',fraction:now/leg}
  if(received===null)return {phase:'wait',fraction:1}
  const elapsed=now-Math.max(end,received)
  if(!reduce&&elapsed<turn+leg)return {phase:'reply',fraction:1-Math.max(0,elapsed-turn)/leg}
  return {phase:elapsed<(reduce?0:turn+leg)+hold?'done':'idle',fraction:0}
}

export function sensorFlow(root,live,recovery=false){
  const track=root.querySelector('.track'),packet=root.querySelector('.envelope')
  const pulse=root.querySelector('.pulse')
  const title=root.querySelector('b'),detail=root.querySelector('span')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let frame,start,received,phase,length,service,reply
  let current=null
  function position(){
    if(!current||root.hidden)return
    const {i,v}=current
    const origin=sensorPoint(i,asserted(i,v))
    const path=signal(i,origin)
    track.setAttribute('d',path)
    pulse.setAttribute('d',path)
    length=track.getTotalLength()
    if(phase==='wait'||phase==='timeout'){
      const tip=track.getPointAtLength(length)
      packet.setAttribute('transform',`translate(${tip.x} ${tip.y})`)
    }
  }
  document.getElementById('cutaway').addEventListener('pose',position)
  function clear(){
    current=null
    if(frame!==undefined)cancelAnimationFrame(frame)
    root.hidden=true
    phase='idle'
  }
  function draw(time){
    const state=phaseAt(Math.max(0,time-start),received,reduced.matches)
    if(state.phase==='idle')return clear()
    if(phase!==state.phase){
      phase=root.dataset.phase=state.phase
      const incoming=phase==='reply'||phase==='done'
      if(incoming){
        title.textContent=live||recovery?(live?'QNX reply':'Recorded reply')+' · '+duration(reply).toFixed(1)+' µs':'Simulated reply'
        detail.textContent=service+' · '+(reply.reasons?'Awake':'Asleep')+' · '+reply.mw/1000+' W'
      }else if(phase==='wait'){
        title.textContent=live?'Waiting for QNX':recovery?'QNX replay':'Simulating'
        detail.textContent=service
      }
    }
    const d=length*state.fraction
    const tip=track.getPointAtLength(d)
    const before=track.getPointAtLength(Math.max(0,d-1))
    const after=track.getPointAtLength(Math.min(length,d+1))
    const angle=Math.atan2(after.y-before.y,after.x-before.x)*180/Math.PI
    const reverse=phase==='reply'||phase==='done'
    // A short luminous stroke follows the arrow in either direction.
    const tailStart=Math.max(0,state.fraction-(reverse?0:.18))
    const end=Math.min(1,state.fraction+(reverse ? .18 : 0))
    pulse.setAttribute('stroke-dasharray',`0 ${tailStart} ${end-tailStart} 1`)
    packet.setAttribute('transform',`translate(${tip.x} ${tip.y}) rotate(${angle+(reverse?180:0)})`)
    // A slow guest can wait on the service without rendering idle frames.
    if(phase!=='wait')frame=requestAnimationFrame(draw)
  }
  function send(i,v,label){
    clear()
    const s=sensors[i]
    service=vehicle.names[s.service]
    root.hidden=false
    current={i,v}
    position()
    title.textContent=(live?'Request':recovery?'Replay':'Simulation')+' · '+label
    detail.textContent=inputs[i]+' → '+service
    start=performance.now()
    received=null
    draw(start)
  }
  function accept(r){
    if(root.hidden)return
    reply=r
    received=performance.now()-start
    if(phase==='wait')frame=requestAnimationFrame(draw)
  }
  function timeout(ms){
    cancelAnimationFrame(frame)
    phase=root.dataset.phase='timeout'
    title.textContent='No reply · '+ms+' ms'
    detail.textContent=service+' · ETIMEDOUT'
  }
  return {send,accept,timeout,clear}
}
