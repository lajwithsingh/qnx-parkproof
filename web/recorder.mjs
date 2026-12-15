import {flight} from '../api/core/flight.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

const lanes=['Runner',...vehicle.names,'Meter']
const ms=ns=>(ns/1e6).toFixed(3)
const typeOf=e=>e.type==='timeout'||e.late||e.repeat||e.gap?'alert':e.type
const caption=e=>e.type==='work'?e.label:e.name+' · '+e.label
const column=e=>e.cleanup?13:Math.min(12,e.tick)
const key=e=>e.seq?'ipc-'+e.seq:e.name+'-'+e.tick+'-'+e.label
const tickLabel=t=>t===0?'Start':t===13?'End':'Tick '+t

// The grid groups events by applied/received tick. The list retains the
// exact order of dispatch starts, even for simultaneous logical deliveries.
export function recorder(root,select,openLog){
  let rows=[],selected=null,run,live=false,scope='All',kind='All',following=true
  const el=id=>root.querySelector('#'+id)
  function load(record,isLive=false){
    live=isLive
    selected=null
    scope=kind='All'
    following=true
    root.innerHTML=`<div class="between"><h2>QNX flight recorder</h2>
      ${live?'<small class="mint">● Live · provisional</small>':'<button class="link" id="allMessages">Event table</button>'}</div>
      <div id="recInfo"></div><div id="lanes" aria-label="QNX events by service and tick"></div>
      <div class="recLegend"><span>◆ Process</span><span>● IPC</span><span>✓ Off ACK</span><span>! Inspect</span><span>S / E · Start / Exit</span></div>
      <div class="recTools"><select aria-label="Filter process" id="recService">${['All',...lanes].map(s=>`<option value="${s}">${s==='All'?'All processes':s}</option>`).join('')}</select>
      <select aria-label="Filter event" id="recKind">${Object.entries({All:'All events',work:'Work IPC',off:'Off ACK',life:'Lifecycle',meter:'Meter',alert:'Issues & repeats'}).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
      <button id="prevEvent" aria-label="Previous event">‹</button><button id="nextEvent" aria-label="Next event">›</button></div>
      <div id="recDetails"></div><div id="recRows"></div>`
    if(!live)el('allMessages').onclick=openLog
    function filter(){
      scope=el('recService').value
      kind=el('recKind').value
      selected=null
      draw()
    }
    el('recService').onchange=el('recKind').onchange=filter
    el('prevEvent').onclick=()=>pick(filtered()[position()-1])
    el('nextEvent').onclick=()=>pick(filtered()[position()+1])
    el('recRows').onclick=ev=>pick(rows[ev.target.closest('[data-row]')?.dataset.row])
    el('lanes').onclick=ev=>{
      const cell=ev.target.closest('[data-lane]')
      if(!cell)return
      const matching=rows.filter(e=>e.name===cell.dataset.lane&&column(e)===Number(cell.dataset.col))
      const cursor=!following&&scope===cell.dataset.lane?matching.indexOf(selected):-1
      scope=el('recService').value=cell.dataset.lane
      kind=el('recKind').value='All'
      const next=matching[(cursor+1)%matching.length]
      pick(next)
    }
    update(record)
  }
  const filtered=()=>rows.filter(e=>(scope==='All'||e.name===scope)&&
    (kind==='All'||kind===e.type||kind==='alert'&&typeOf(e)==='alert'))
  const position=()=>filtered().indexOf(selected)
  function pick(e){
    if(!e)return
    following=false
    selected=e
    if(!live)select(e)
    draw()
  }
  function update(record){
    run=record
    rows=flight(run)
    const list=filtered()
    const previous=selected&&list.find(r=>key(r)===key(selected))
    selected=live&&following?list.at(-1):previous
    el('recInfo').textContent='QNX '+run.guest.release+'  ·  '+Number(run.guest.width)/1e6+' ms ticks  ·  '+
      rows.filter(r=>r.seq).length+' IPC  ·  '+(run.reaped?'6 exits': 'Recording')
    draw()
  }
  function draw(){
    const focus=document.activeElement?.dataset
    const list=filtered()
    if(!list.includes(selected))selected=list.find(e=>e.type==='timeout'||e.late)||list.find(e=>e.seq)||list[0]
    const i=list.indexOf(selected)
    el('prevEvent').disabled=i<1
    el('nextEvent').disabled=i<0||i>=list.length-1
    const cells=['<span>PID</span>',...['S',1,2,3,4,5,6,7,8,9,10,11,12,'E'].map(t=>'<span>'+t+'</span>')]
    for(const name of lanes){
      const pid=rows.find(e=>e.name===name)?.pid
      cells.push(`<div>${name} <small>${pid??'W'}</small></div>`)
      for(let t=0;t<=13;t++){
        const batch=rows.filter(e=>e.name===name&&column(e)===t)
        if(!batch.length){cells.push('<i></i>');continue}
        const type=batch.some(e=>typeOf(e)==='alert')?'alert':batch.at(-1).type
        const label=name+' · '+tickLabel(t)+' · '+(batch.length>3?batch.length+' events':batch.map(e=>e.label).join(', '))
        const work=batch.filter(e=>e.type==='work').length
        const both=work&&batch.some(e=>e.type==='off')
        const symbol=both?'<span class="ev-work">●</span>✓':type==='alert'?(batch.length>1?batch.length+'!':'!'):
          type==='life'?'◆':type==='off'?'✓':type==='meter'?'▪':work>1?work:'●'
        cells.push(`<button class="ev-${type}" data-col="${t}" data-lane="${name}" title="${label}" aria-label="${label}" aria-pressed="${batch.includes(selected)}">${symbol}</button>`)
      }
    }
    el('lanes').innerHTML=cells.join('')
    const e=selected
    el('recDetails').innerHTML=e?`<div class="between"><b>${caption(e)}</b><small>${i+1} / ${list.length}</small></div>
      <small>${e.tick>12&&!e.cleanup?"Tick "+e.tick+" (late)":tickLabel(column(e))} · ${e.pid?'PID '+e.pid+' · ':''}${ms(e.ns)} ms${e.seq?' · #'+e.seq+' · '+e.duration.toLocaleString('en')+(e.type==='timeout'?' ns waited':' ns round trip'):''}</small>
      <div>${e.detail}</div>
      ${rows.some(r=>r!==e&&r.name===e.name&&column(r)===column(e))?'<small>Select this cell again to cycle through its events.</small>':''}
      ${e.phases?`<div class="phases">${e.phases.map(([k,v])=>`<span title="${v} ns from origin">${k}<b>${(v/1e6).toFixed(6)}</b></span>`).join('')}</div>`:''}`:'No matching events. Change the filters to see more.'
    el('recRows').innerHTML=list.map(r=>`<button data-row="${rows.indexOf(r)}" aria-pressed="${r===selected}">
      <small>${ms(r.ns)}</small><span>${caption(r)}</span><b class="ev-${typeOf(r)}">${r.late?'Late':r.repeat?'Repeat':r.seq?'#'+r.seq:tickLabel(column(r))}</b></button>`).join('')
    if(focus?.lane)root.querySelector('[data-lane="'+focus.lane+'"][data-col="'+focus.col+'"]')?.focus({preventScroll:true})
    if(focus?.row)root.querySelector('[data-row="'+focus.row+'"]')?.focus({preventScroll:true})
    const target=el('recRows').querySelector('[aria-pressed=true]')
    if(target)el('recRows').scrollTop=target.offsetTop-el('recRows').clientHeight/2
  }
  function sync(state){
    if(live||!following||!el('lanes'))return
    const list=filtered()
    const e=state.message?list.find(r=>r.seq===state.message.seq):list.findLast(r=>r.tick===state.tick&&!r.cleanup)
    if(e&&e!==selected){selected=e;draw()}
  }
  return {load,update,sync,follow(){following=true}}
}
