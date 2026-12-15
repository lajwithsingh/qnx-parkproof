import {receiveStream} from '../api/core/stream.mjs'
import {map} from './visuals.mjs'
import {showFlow,move} from './flow.mjs'

export async function streamGuest(mode,identity,signal,show){
  const response=await fetch('/api/live/'+mode,{method:'POST',headers:{'X-ParkProof':'run'},signal})
  if(!response.ok)throw Error(response.status===409?'busy':'unavailable')
  return receiveStream(response.body,mode,identity,show)
}

const $=id=>document.getElementById(id)
// Guest time controls what is known. Display time controls the packet trail.
// The final trace is installed only after the server and client validate it.
export function liveStage(readWatts){
  let active=null,start=0,handle,count=0,snapshot
  function repaint(){
    const {commands,messages,committed,depth,interruption}=snapshot
    const tick=Math.max(committed,messages.at(-1)?.tick??0,commands.at(-1)?.applied??0)
    const watts=readWatts(commands,committed)
    const value=watts===null?'—':watts
    $('liveDraw').textContent=value+' W'
    $('status').textContent=interruption?'IPC timeout':committed?'Sim. meter · Tick '+committed:'Awaiting first sample'
    $('acks').innerHTML=commands.length+'<em> / 6</em>'
    $('pending').textContent=depth
    $('power').innerHTML=value+'<em> W</em>'
    $('power').className=watts===0?'mint':''
    $('markers').innerHTML=map({messages,commands},null,tick)
    const progress=Math.min(1,(performance.now()-start)/350)
    const arrived=progress>=.82
    showFlow({messages,commands},{message:active,delivered:count-Number(!!active&&!arrived),
      arrived,tick,progress},false)
    $('counter').textContent=count+' IPC'
    $('compactTick').textContent='Tick '+tick
    $('streamProgress').value=committed
    $('summary').textContent=interruption?'Waiting for verdict':'Receiving QNX events'
    if(active){
      $('route').querySelector('span').textContent+=' · PID '+active.pid
    }else{
      const last=commands.at(-1)
      const label=last&&last.applied===tick?last.service+' · Off ACK':'Waiting for IPC'
      $('route').innerHTML='<b>'+label+'</b><span>Guest running · '+count+' deliveries</span>'
    }
  }
  function animate(){
    const elapsed=performance.now()-start
    if(elapsed>=980){
      active=null
      repaint()
      return
    }
    move(Math.min(1,elapsed/350))
    handle=requestAnimationFrame(animate)
  }
  return {
    update(next){
      snapshot=next
      if(count!==next.messages.length){
        count=next.messages.length
        active=next.messages.at(-1)
        start=performance.now()
        cancelAnimationFrame(handle)
        handle=requestAnimationFrame(animate)
      }
      repaint()
    },
    close(){cancelAnimationFrame(handle)}
  }
}
