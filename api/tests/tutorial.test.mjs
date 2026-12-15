import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {inspect} from '../../tutorial/lab/check.mjs'
const read=path=>readFile(new URL('../../tutorial/'+path,import.meta.url),'utf8')
const traces=await Promise.all([1000,250].map(async budget=>JSON.parse(await read('trace-'+budget+'.json'))))
test('tutorial captures distinguish the two timeouts at both budgets',()=>{
  for(const rows of traces){
    const [ack,send,reply]=inspect(rows)
    assert(ack.received!==null)
    assert.equal(send.received,null)
    assert(reply.received!==null)
    assert(send.elapsed>=send.budget&&reply.elapsed>=reply.budget)
  }
})
test('tutorial rejects truncated, inconsistent and misordered trace evidence',()=>{
  for(const mutate of [
    a=>a.pop(),a=>a[2].splice(1,1),a=>a[2][1].request=41,a=>a[0][1].client=3,
    a=>a[1][0].budget=250,a=>a[1][1].end=a[1][1].start,a=>a[0][1].received='0',
    a=>a[1].pop(),a=>a[0][0].os='other',a=>a.reverse()
  ]){
    const bad=structuredClone(traces[0])
    mutate(bad)
    assert.throws(()=>inspect(bad))
  }
})
test('standalone codelab embeds the checked captures, shared validator and matching ZIP digest',async()=>{
  const html=await read('exercise.html')
  assert(html.includes(JSON.stringify(traces)))
  assert(html.includes((await read('lab/check.mjs')).replace(/^export /gm,'')))
  const archive=Buffer.from(html.match(/application\/zip;base64,([A-Za-z0-9+/=]+)/)[1],'base64')
  assert(html.includes(createHash('sha256').update(archive).digest('hex')))
  assert(html.includes((await read('lab/ipc.c')).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')))
  assert(!html.includes('@@'))
})
test('both codelab themes share the app mark and the trace follows the vehicle wiring',async()=>{
  const {delivery}=await import('../../web/cutaway.mjs')
  const html=await read('exercise.html')
  const app=await read('../web/index.html')
  assert.ok(html.includes(app.match(/<svg class="brand".*?<\/svg>/s)[0]))
  assert.equal(html.match(/data:image\/png;base64,/g)?.length,2)
  assert.ok(html.includes('d="'+delivery('Charge','Cache')+'"'))
  assert.doesNotMatch(html,/src="https?:|\/api\/sensors|\.ifs;base64/)
})

async function lab(hash='',reduced=false){
  const html=await read('exercise.html')
  // Run the shipped inline script against the controls declared in the lesson.
  const element=(dataset={})=>({
    dataset,style:{},classList:{toggle(){}},focus(){},querySelector:()=>({focus(){}}),
    setAttribute(key,value){this[key]=value},getTotalLength:()=>100,getPointAtLength:x=>({x,y:0}),
    insertRow:()=>({insertCell:()=>({})}),showModal(){this.open=true},close(){this.open=false}
  })
  const ids=Object.fromEntries(Array.from(html.matchAll(/ id="([^"]+)"/g),([,id])=>[id,element()]))
  const controls={}
  for(const name of ['page','step','mode','answer','record','sheet']){
    controls['[data-'+name+']']=Array.from(html.matchAll(new RegExp(' data-'+name+'="([^"]+)"','g')),([,v])=>element({[name]:v}))
  }
  let callback,now=0
  const document={documentElement:element(),getElementById:id=>ids[id],querySelectorAll:key=>controls[key]??[],
    addEventListener(type,fn){this[type]=fn}}
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{
    document,location:{hash},window:{scrollTo(){},addEventListener(){}},matchMedia:()=>({matches:reduced}),
    performance:{now:()=>now},requestAnimationFrame:cb=>{callback=cb},cancelAnimationFrame:()=>{callback=null}
  })
  return {ids,controls,document,frame(time){now=time;const cb=callback;callback=null;cb?.(time)},pending:()=>!!callback}
}
test('guided lab walks through the recording, failures, quiz, code and local import',async()=>{
  const {ids,controls,frame}=await lab()
  const current=()=>controls['[data-page]'].filter(p=>!p.hidden).map(p=>p.dataset.page)
  assert.deepEqual(current(),['build'])
  ids.next.onclick()
  assert.deepEqual(current(),['observe'])
  ids.next.onclick()
  assert.equal(ids.next.disabled,true)
  frame(1100)
  assert.equal(ids.rx.textContent,'Received 42')
  frame(3000)
  assert.equal(ids.tx.textContent,'Got 42 back')
  ids.next.onclick()
  assert.deepEqual(current(),['compare'])
  for(const budget of ['original','short']){
    ids[budget].onclick()
    controls['[data-mode]'][0].onclick()
    assert.equal(ids.phases.textContent,'Absent')
    controls['[data-mode]'][1].onclick()
    assert.match(ids.phases.textContent,/ ms$/)
  }
  ids.next.onclick()
  assert.deepEqual(current(),['challenge'])
  controls['[data-answer]'][0].onclick()
  assert.match(ids.answer.textContent,/Try again/)
  controls['[data-answer]'][1].onclick()
  assert.match(ids.answer.textContent,/Correct/)
  ids.next.onclick()
  assert.deepEqual(current(),['power'])
  assert.equal(ids.powerWatts.textContent,'Unknown')
  ids.next.onclick()
  assert.equal(ids.powerWatts.textContent,'1 W')
  ids.next.onclick()
  assert.equal(ids.cacheAction.hidden,false)
  ids.cacheAction.onclick()
  assert.equal(ids.powerWatts.textContent,'0 W')
  ids.next.onclick()
  assert.deepEqual(current(),['send'])
  ids.serverCode.onclick()
  ids.walk.onclick()
  assert.equal(ids.sheet.open,true)
  ids.dismiss.onclick()
  ids.next.onclick()
  assert.deepEqual(current(),['build'])
  const upload=rows=>ids.file.onchange({target:{files:[{size:1000,text:async()=>JSON.stringify(rows)}]}})
  await upload([])
  assert.equal(ids.notice.hidden,false)
  await upload(traces[1])
  assert.deepEqual(current(),['compare'])
  assert.match(ids.origin.textContent,/Imported trace .*250 ms/)
  controls['[data-step]'][0].onclick()
  ids.next.onclick()
  assert.deepEqual(current(),['observe'])
  assert.match(ids.origin.textContent,/Imported trace .*250 ms/)
})

test('browser playback explains the evidence and local setup is available immediately',async()=>{
  const {ids,controls}=await lab()
  assert.equal(ids.next.textContent,'Start the interactive lab')
  assert.match(ids.baseline.textContent,/recordings from QEMU/)
  assert.ok(!ids.startTour.hidden)
  controls['[data-sheet]'].find(b=>b.dataset.sheet==='records').onclick()
  controls['[data-record]'][1].onclick()
  assert.equal(ids.recordRx.textContent,'Absent')
  assert.match(ids.recordMeaning.textContent,/Send timeout/)
  controls['[data-record]'][2].onclick()
  assert.match(ids.recordMeaning.textContent,/Reply timeout/)
  assert.equal(ids.recordRx.textContent,inspect(traces[0])[2].received.toFixed(3)+' ms')
  ids.dismiss.onclick()
  assert.equal(controls['[data-page]'][0].hidden,false)
  ids.next.onclick()
  assert.equal(ids.progress.textContent,'Step 2 of 6')
})
test('judge link plays six scenes with the matching trace and stops at 60 seconds',async()=>{
  const {ids,frame,pending}=await lab('#judge')
  assert.equal(ids.exercise.hidden,true)
  frame(1000)
  assert.equal(ids.pulse.style.display,'')
  frame(3000)
  assert.match(ids.cacheLabel.textContent,/Got 42/)
  assert.equal(ids.replyLine.style.visibility,'visible')
  for(const [i,[sample,index]] of [[0,0],[0,1],[0,2],[0,0]].entries()){
    frame(10000*i+6000)
    const r=inspect(traces[sample])[index]
    assert.equal(ids.tourElapsed.textContent,r.elapsed.toFixed(3)+' ms')
    assert.equal(ids.tourReceipt.textContent,index===1?'Absent':r.received.toFixed(3)+' ms')
    assert.match(ids.chargeLabel.textContent,index?/Timeout/:/ACK 42/)
    assert.equal(ids.blocked.style.display,index?'':'none')
    assert.equal(ids.replyLine.style.visibility,index?'hidden':'visible')
  }
  frame(46000)
  assert.equal(ids.meterValue.textContent,'1 W')
  frame(59999)
  assert.equal(ids.meterValue.textContent,'0 W')
  assert.ok(pending())
  frame(60000)
  assert.equal(pending(),false)
  assert.equal(ids.tourToggle.textContent,'Replay')
  assert.match(ids.tourFinding.textContent,/Power/)
  ids.tourToggle.onclick()
  assert.equal(ids.tourSeek.value,'0.0')
  assert.ok(pending())
  ids.tourExit.onclick()
  assert.equal(pending(),false)
  assert.equal(ids.judgeView.hidden,true)
  assert.equal(ids.chargeLabel.textContent,'Charge')
  assert.equal(ids.cacheLabel['text-anchor'],'start')
})

test('judge playback pauses for inspection, scrubs, resumes and restores manual data',async()=>{
  const {ids,frame,pending,controls,document}=await lab('',true)
  await ids.file.onchange({target:{files:[{size:1000,text:async()=>JSON.stringify(traces[1])}]}})
  controls['[data-step]'][0].onclick()
  ids.startTour.onclick()
  frame(1500)
  assert.equal(ids.pulse.style.display,'none')
  ids.tourToggle.onclick()
  frame(8500)
  assert.equal(ids.tourSeek.value,'1.5')
  ids.tourToggle.onclick()
  frame(9000)
  assert.equal(ids.tourSeek.value,'2.0')
  ids.tourSeek.oninput({target:{value:'27'}})
  assert.equal(pending(),false)
  assert.match(ids.tourFinding.textContent,/Final power is unknown/)
  ids.tourToggle.onclick()
  controls['[data-sheet]'].find(b=>b.dataset.sheet==='records').onclick()
  assert.equal(pending(),false)
  assert.deepEqual(JSON.parse(ids.raw.textContent),traces[0][2])
  ids.dismiss.onclick()
  ids.tourRestart.onclick()
  assert.equal(ids.tourSeek.value,'0.0')
  document.hidden=true
  document.visibilitychange()
  assert.equal(pending(),false)
  controls['[data-step]'][2].onclick()
  assert.match(ids.origin.textContent,/Imported trace .*250 ms/)
  assert.equal(ids.exercise.hidden,false)
})

test('public home offers the app and both videos without the old lesson navigation',async()=>{
  const page=await read('overview.html')
  const bytes=path=>readFile(new URL('../../tutorial/'+path,import.meta.url))
  assert.ok(page.includes(createHash('sha256').update(await bytes('ParkProof.zip')).digest('hex')))
  assert.match(page,/href="ParkProof.zip" download/)
  assert.match(page,/bash scripts\/live.sh/)
  assert.doesNotMatch(page,/data-step=|QEMU setup|@@|<iframe/)
  for(const name of ['setup','demo']){
    assert.ok(page.includes('src="media/'+name+'.mp4"'))
    const video=await bytes('media/'+name+'.mp4')
    assert.equal(video.toString('utf8',4,8),'ftyp')
    assert.ok(video.includes('avc1')&&video.includes('mp4a'))
    assert.ok(video.indexOf('moov')<video.indexOf('mdat'))
  }
  new Function(page.match(/<script>([\s\S]*?)<\/script>/)[1])
})
