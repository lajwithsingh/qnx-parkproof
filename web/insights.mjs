const pair=set=>set.join(' + ')||'Healthy'
function finding(f){
  const seq=f.seq?'Event #'+f.seq+' · ':''
  switch(f.code){
    case 'timeout':return seq+f.service+' (PID '+f.pid+') missed the one-second '+f.event+' reply deadline. Inspect the receiver in Messages. Shutdown and final power are unverified.'
    case 'loop':return seq+f.from+' → '+f.to+' repeats '+f.request+' without suppression. The loop stopped at '+f.dispatches+' dispatches with '+f.pending+' pending.'+(f.lateRepeats?' '+f.lateRepeats+' repeated deliveries missed their tick.':'')
    case 'late':return seq+f.service+' was due at tick '+f.due+' and ran at '+f.actual+'. Check the service timing before retesting.'
    case 'timing':return 'Losing tick '+f.tick+' can make '+f.alternatives.map(pair).join(' and ')+' indistinguishable even with an exact meter.'
    case 'meter':return 'At the current tolerance, '+f.alternatives.map(pair).join(' and ')+' can overlap when tick '+f.tick+' is lost.'
    case 'residual':return (f.watts===null?'':f.watts+' W measured. ')+(f.confirmed.length?'Inspect '+pair(f.confirmed)+'. Every matching explanation includes '+(f.confirmed.length===1?'this load.':'these loads.'):'All matching explanations include a stuck load.')
    case 'missing-final':return 'The final sample is hidden. Restore it for a final meter check.'
  }
}

export function findingsCard({findings,repair},run,source){
  const observations=findings.map(finding).filter(Boolean)
  const action=repair?.mode==='extra'?'Take a second reading at tick 9.':
    run.mode==='fast'?repair?.changes.map(c=>c.service+' moves from tick '+c.from+' to '+c.to+'.').join(' '):
    'Suppress duplicate requests and space off commands on the fast route.'
  return `<div class="findings">${(observations.length?observations:['All modeled checks are clear.']).map(line=>`<p>${line}</p>`).join('')}
    ${repair?`<p><strong>Policy repair</strong> · ${action} ${source}</p>`:''}</div>`
}

export function outcomeCard({result,source}){
  const {before:a,after:b}=result
  const x=result.excluded[0]
  const coverage=r=>r.coverage?.join('/')??'—'
  const counts=r=>r.candidates?.length??'—'
  return `<section class="outcome">
    <div class="between"><strong class="mint">Policy verified</strong><small>${source}</small></div>
    <div class="evidence"><div>Coverage<b>${coverage(a)} → ${coverage(b)}</b></div><div>Causes<b>${counts(a)} → ${counts(b)}</b></div></div>
    <p>Pending ${a.pending} → ${b.pending} · ${b.acks} ACKs · R1 duplicate suppressed · R2 reached Telemetry</p>
    ${x?`<p>Tick ${x.tick}${x.index>1?' · second reading':''} measured ${x.watts} W. ${pair(x.candidate)} would give ${x.expectedW} W${x.errorMw?' ±'+x.errorMw+' mW':''}.</p>`:''}
    <strong class="${b.result==='PASS'?'mint':'amber'}">Release · ${b.result}</strong>
    <div class="between"><button class="link" id="undoRepair">Undo repair</button><button class="link" id="exportRepair">Export comparison</button></div>
    </section>`
}

export function adviceCard(a,canApply){
  if(!a)return '<h3>Sensor accuracy</h3><p>Complete the shutdown to evaluate meter accuracy.</p>'
  const {marginMw:m,maxErrorMw:max,erasure,limitingPair}=a
  const lost='tick '+erasure.tick+(erasure.index>1?' · reading '+erasure.index:'')
  return `<section class="advisor">
    <div class="between"><strong>Sensor accuracy</strong><b class="${m===null||m<0?'amber':'mint'}">${m===null?'Timing gap':m<0?(-m)+' mW over':m+' mW margin'}</b></div>
    <div class="evidence"><div>Current error<b>±${a.errorMw} mW</b></div><div>Maximum error<b>${max===null?'No valid bound':'±'+max+' mW'}</b></div></div>
    <p>${max===null?`Even an exact sensor covers only ${a.firstFailure}/${a.total} cases. Change the timing or add a reading.`:
      `At ±${max} mW all ${a.total} cases are covered. At ±${max+1} mW only ${a.firstFailure} remain guaranteed.`}</p>
    ${canApply&&m!==null&&m<0?`<button id="tryBound" class="primary">Simulate ±${max} mW</button>`:''}
    <details><summary>Why this limit?</summary><p>After losing ${lost}, the largest remaining difference between ${limitingPair.map(pair).join(' and ')} is ${a.separationMw} mW. It must exceed twice the error. This is the tightest bound across all pairs and single losses, using actual off times and whole milliwatts.</p></details>
    </section>`
}
