import {test} from 'node:test'
import assert from 'node:assert/strict'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {simulate, frame, modes} from '../core/simulator.mjs'
import {sequence, playbackFrame, settled, Player} from '../../web/playback.mjs'

function experiment(mode){
  return simulate(vehicle,{mode,deadline:mode==='slowPlan'?13:12,hidden:9,faults:['Cache','Display']})
}
for(const mode of Object.keys(modes)){
  test(mode+' delivers the log in order and commits each tick after its last message',()=>{
    const run=experiment(mode)
    const steps=sequence(run)
    const flights=steps.filter(s=>s.message)
    assert.deepEqual(flights.map(s=>s.message),run.messages)
    assert.equal(steps.at(-1).count,run.messages.length)
    for(const [index,step] of flights.entries()){
      const before=playbackFrame(run,step,.5*step.duration)
      const after=playbackFrame(run,step,.95*step.duration)
      assert.equal(before.delivered,index)
      assert.equal(after.delivered,index+1)
      assert.equal(before.pending,run.messages[index-1]?.depth)
      assert.equal(after.pending,step.message.depth)
      assert.equal(after.committed,step.tick-1)
      assert.ok(settled(steps,step.tick)>steps.indexOf(step))
    }
    for(const step of steps.filter(s=>!s.message)){
      const at=playbackFrame(run,step,0)
      const expected=frame(vehicle,run,at.tick)
      assert.equal(at.committed,at.tick)
      assert.equal(at.delivered,expected.messages.length)
      assert.equal(at.pending??vehicle.inputs.length,expected.pending)
    }
  })
}

test('step, pause and resume preserve simultaneous deliveries and suppressed duplicates',t=>{
  let paint
  t.mock.method(globalThisStub(t,'requestAnimationFrame'),'requestAnimationFrame',fn=>{paint=fn;return 1})
  t.mock.method(globalThisStub(t,'cancelAnimationFrame'),'cancelAnimationFrame',()=>{paint=null})
  const run=experiment('fast')
  const player=new Player(()=>{},()=>{},()=>1)
  const advance=()=>paint(player.time+60)
  function finish(){
    for(let i=0;i<600&&player.playing;i++)advance()
    assert.equal(player.playing,false)
  }
  player.load(run)
  assert.ok(player.done)
  player.play(true)
  advance()
  advance()
  const paused=player.current
  player.stop()
  assert.equal(paint,null)
  assert.ok(paused.progress>0&&paused.progress<1)
  player.play(true)
  assert.deepEqual(player.current,paused)
  finish()
  assert.equal(player.current.committed,1)
  assert.equal(player.current.delivered,3)
  const skip=run.messages.findIndex(e=>e.suppressed)
  player.inspect(skip)
  assert.equal(player.current.message,run.messages[skip])
  assert.equal(player.current.delivered,skip)
  assert.equal(player.playing,false)
  player.play()
  finish()
  assert.ok(player.done)
  player.seek(0)
  assert.equal(player.current.delivered,0)
})
function globalThisStub(t,key){
  Object.defineProperty(globalThis,key,{value:()=>{},configurable:true,writable:true})
  t.after(()=>{delete globalThis[key]})
  return globalThis
}
