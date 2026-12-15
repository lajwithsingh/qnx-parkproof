import {modules,viewBox,lead,percentX,percentY} from './cutaway.mjs'
import {totalMw,profiles,range} from '../api/core/electrical.mjs'
import {icon, serviceIcons} from './icons.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

const {names}=vehicle
export function map(frame,truth,tick,evidence={}) {
  const current=frame.messages.filter(e=>e.tick===tick).map(e=>e.to)
  return names.map((name,i)=>{
    const off=frame.commands.find(c=>c.service===name)
    const stuck=off && truth?.includes(name)
    const active=current.includes(name)
    const state=stuck?'Stuck':off?'Replied':active?'Busy':'On'
    const inference=off&&!truth?evidence[name]:null
    const tone=inference==='Still on'?'drain':inference==='Possibly on'?'suspect':''
    const point=modules[i]
    const x=percentX(point.left),y=percentY(point.top)
    const a=percentX(point.x),b=percentY(point.y)
    const line=lead(point)
    return `<div class="unit ${state} ${tone}">
      <svg class="wire" viewBox="${viewBox}" preserveAspectRatio="none"><path d="${line}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>
      <span class="anchor" style="left:${a};top:${b}"></span>
      <button data-service="${i}" style="left:${x};top:${y}" title="Inspect ${name}">${icon(serviceIcons[i])}${name}<span>${inference||state}</span></button></div>`
  }).join('')
}

export function plot(run,frame,tick) {
  const count=run.deadline
  const model=run.electrical??profiles.reference
  const ceiling=(totalMw(model)+model.errorMw)/1000
  const limit=Math.ceil(ceiling*1000/3)*3/1000
  const x=t=>100*t/count, y=w=>100-100*w/limit
  const samples=frame.samples
  let path='',area='',prev
  const dots=[]
  for(const {tick:t,watts:w,index} of samples) {
    if(w===null) {prev=null; continue}
    const step=prev?'H'+x(t)+' V'+y(w):'M'+x(t)+' '+y(w)
    path+=step
    if(prev) area+='M'+x(prev.tick)+' 100 V'+y(prev.watts)+' H'+x(t)+' V100Z'
    if(model.errorMw){
      const [lo,hi]=range(w,model)
      dots.push(`<i class="errorBand" style="left:${x(t)}%;top:${y(hi)}%;height:${y(lo)-y(hi)}%"></i>`)
    }
    dots.push(`<b class="reading" style="left:${x(t)}%;top:${y(w)}%" title="Tick ${t} · ${w} W${index===2?' (second sample)':''}"></b>`)
    prev={tick:t,watts:w}
  }
  return `<div class="plot">
    ${[0,1,2,3].map(i=>Math.round(limit*i*1000/3)/1000).map(w=>`<div class="gridline" style="top:${y(w)}%"><span>${w} W</span></div>`).join('')}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".03"/></linearGradient></defs>
      <path d="${area}" fill="url(#fade)"/><path d="${path}" stroke="currentColor" fill="none" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    ${dots.join('')}
    ${Array.from({length:count+1},(_,t)=>{
      const w=samples.filter(s=>s.tick===t).at(-1)?.watts
      const cmd=frame.commands.find(c=>c.applied===t)
      const title='Tick '+t+(w===null?' · Hidden':w===undefined?'':' · '+w+' W')+(cmd?' · '+cmd.service+' off':'')
      return `<button data-tick="${t}" class="column ${tick===t?'cursor':''} ${run.hidden===t?'gap':''}" title="${title}" aria-label="${title}${t?' · Toggle hidden reading':''}" style="left:${x(t)}%;width:${94/count}%">${cmd?'<i></i>':''}<span>${t}</span></button>`
    }).join('')}
  </div>`
}

export function logTable(run) {
  const events=[]
  for(const [index,e] of run.messages.entries()) {
    const link=`<button class="link" data-delivery="${index}" title="Inspect message ${index+1} on the vehicle">${e.from} → ${e.to}</button>`
    const timing=e.pid?' · PID '+e.pid+' · '+(Number(BigInt(e.end)-BigInt(e.sent))/1e6).toFixed(3)+' ms':''
    events.push([e.tick,e.request,e.suppressed?'Suppressed':e.repeated?'Repeated':'Delivered',link,e.kind+timing,e.depth])
  }
  for(const c of run.commands) events.push([c.applied,'—','Off command',c.service,
    c.pid?'PID '+c.pid+' · due '+c.planned+' · applied '+c.applied:'Acknowledged',''])
  if(run.interruption){
    const x=run.interruption
    events.push([x.tick,'—','Timeout',x.service,'PID '+x.pid+' · no reply',x.depth])
  }
  for(const s of run.samples) events.push([s.tick,'—','Meter',s.index===2?'Second reading':'Shared power',s.watts===null?'Hidden':s.watts+' W',''])
  return `<article class="table"><h2>${icon('list')}Full run · ${events.length} events</h2><p>Choose a sender and receiver to pause that delivery on the car.</p><table><thead><tr><th>Tick</th><th>ID</th><th>Event</th><th>Service</th><th>Detail</th><th>Pending</th></tr></thead><tbody>${events.sort((a,b)=>a[0]-b[0]).map(row=>`<tr class="${row[2]==='Repeated'?'amber':''}">${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></article>`
}
