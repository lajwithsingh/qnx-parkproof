import {benchmark,benchmarkModes} from '../api/core/benchmark.mjs'
import {scenarios} from '../api/core/guest.mjs'

const $=id=>document.getElementById(id)
const us=ns=>(ns/1000).toFixed(1)
const ms=ns=>(ns/1e6).toFixed(1)

export async function bootTrace(mode,signal){
  const res=await fetch('/api/boot/'+mode,{method:'POST',headers:{'X-ParkProof':'run'},signal})
  if(!res.ok)throw Error(res.status===409?'busy':'unavailable')
  return res.text()
}

function results({report:r,fresh}){
  const row=([name,s])=>`<tr><td>${name}</td><td>${s.count}</td><td>${us(s.p50)}</td><td>${us(s.p95)}</td><td>${us(s.max)}</td></tr>`
  const cells=Object.entries(r.byServiceNs).sort((a,b)=>b[1].p95-a[1].p95)
  const w=r.worst
  return `<div class="between"><b>${scenarios[r.mode]}</b><small>${fresh?'Fresh':'Recorded'} · ${r.boots.length} boots</small></div>
    <p>QNX ${r.release} · QEMU TCG · 100 ms ticks<br>${r.allNs.count} round trips · ${r.late} late deliveries or off commands</p>
    <div class="evidence">${['p50','p95','p99'].map(p=>`<div>${p.toUpperCase()}<b>${us(r.allNs[p])} µs</b></div>`).join('')}</div>
    <p>Peak by boot · up to ${us(w.ns)} µs</p>
    <div class="peaks">${r.boots.map(b=>`<span style="height:${100*b.peakNs/r.allNs.max}%" title="Boot ${b.boot} · ${us(b.peakNs)} µs"></span>`).join('')}</div>
    <p>Slowest reply · ${w.service} ${w.kind}, boot ${w.boot}, event #${w.seq}. Round-trip standard deviation · ${us(r.allNs.stdDev)} µs.</p>
    <div class="table"><table><thead><tr><th>IPC · µs</th><th>Count</th><th>P50</th><th>P95</th><th>Max</th></tr></thead>
    <tbody>${[['Work',r.workNs],['Off',r.offNs],...cells].map(row).join('')}</tbody></table></div>
    <p>Median service startup · ${ms(r.startupNs.p50)} ms<br>Median shutdown · ${ms(r.shutdownNs.p50)} ms including scheduled waits.</p>
    <button class="link" id="saveBench">Export report and raw traces</button>
    <details><summary>Measurement method</summary><p>Guest send to reply, pooled across boots. Percentiles use nearest rank. Spread uses population standard deviation. Late events compare receive or application tick with the scheduled tick. Service startup runs from launch to the first tick. Host load affects emulation. These observations give no hardware latency guarantee.</p></details>`
}

export function benchmarkPanel(recordings,canBoot,show,download){
  const measure=(mode,traces,fresh)=>({mode,traces,fresh,report:benchmark(traces,recordings.identity,mode)})
  let batch
  const saved=recordings?.performance
  if(saved)batch=measure(saved.mode,saved.traces,false)
  return ()=>{
    show('QNX performance',`<div id="bench">
      ${canBoot?`<div class="pair"><label>Scenario<select id="benchMode">${benchmarkModes.map(m=>`<option value="${m}">${scenarios[m]}</option>`).join('')}</select></label>
        <label>Fresh boots<select id="benchCount"><option>3</option><option>5</option><option selected>10</option><option>20</option></select></label></div>
        <div class="between"><button class="primary" id="benchStart">Run benchmark</button><small id="benchState" role="status"></small></div>`:
        '<p>Offline results · Start the local server with a QNX image for fresh measurements.</p>'}
      <section id="benchResult"></section></div>`)
    function paint(){
      $('benchResult').innerHTML=batch?results(batch):'<p>No verified batch available.</p>'
      if(batch)$('saveBench').onclick=()=>download(batch,'benchmark',batch.mode)
    }
    paint()
    if(!canBoot)return
    const mode=$('benchMode'),count=$('benchCount'),start=$('benchStart'),state=$('benchState')
    if(batch)mode.value=batch.mode
    let task
    $('dialog').addEventListener('close',()=>task?.abort(),{once:true})
    start.onclick=async()=>{
      if(task)return task.abort()
      task=new AbortController()
      mode.disabled=count.disabled=true
      start.textContent='Cancel'
      const traces=[]
      try{
        for(let i=1;i<=Number(count.value);i++){
          state.textContent='Boot '+i+' of '+count.value
          traces.push(await bootTrace(mode.value,task.signal))
          task.signal.throwIfAborted()
        }
        const next=measure(mode.value,traces,true)
        if(!start.isConnected||!$('dialog').open)return
        batch=next
        paint()
        state.textContent='Batch verified'
      }catch(error){
        state.textContent=task.signal.aborted?'Cancelled':error.message==='busy'?'Guest busy':'Batch rejected'
      }finally{
        mode.disabled=count.disabled=false
        start.textContent='Run benchmark'
        task=null
      }
    }
  }
}
