// A tick commits commands and meter values only after all its deliveries.
// Presentation durations are independent of the simulated clock.
export function sequence(run) {
  const steps=[{tick:0,count:0,duration:0}]
  let count=0
  const last=Math.max(run.status==='complete'?run.deadline:run.interruption?.tick??0,
    run.messages.at(-1)?.tick??0,...run.commands.map(c=>c.applied))
  for(let tick=1;tick<=last;tick++){
    const before=count
    while(run.messages[count]?.tick===tick){
      const message=run.messages[count]
      steps.push({tick,count,message,duration:message.repeated&&!message.suppressed?440:950})
      count++
    }
    steps.push({tick,count,duration:before===count?640:370})
  }
  return steps
}

export function playbackFrame(run,step,elapsed) {
  const {message,tick,count,duration}=step
  const progress=message?Math.min(1,elapsed/duration):1
  const arrived=message && progress>=.82
  const delivered=count+Number(!!arrived)
  return {
    tick, message, delivered, arrived, progress,
    committed:message?tick-1:tick,
    pending:run.messages[delivered-1]?.depth
  }
}

export function settled(steps,tick){
  return steps.findIndex(s=>s.tick===tick&&!s.message)
}

// endIndex lets a single-step action stop at the next completed tick.
// Pausing, scrubbing and changing speed all use the same presentation clock.
export class Player {
  constructor(update,animate,speed){
    this.update=update
    this.animate=animate
    this.speed=speed
    this.advance=this.advance.bind(this)
  }
  load(run){
    this.stop()
    this.run=run
    this.steps=sequence(run)
    this.index=this.steps.length-1
    this.elapsed=0
  }
  get current(){return playbackFrame(this.run,this.steps[this.index],this.elapsed)}
  get done(){return this.index===this.steps.length-1}
  stop(){
    cancelAnimationFrame(this.handle)
    this.playing=false
  }
  select(index,elapsed=0){
    this.stop()
    this.index=index
    this.elapsed=elapsed
    this.update()
  }
  seek(tick){this.select(settled(this.steps,tick))}
  inspect(messageIndex){
    const i=this.steps.findIndex(s=>s.message && s.count===messageIndex)
    if(i>=0) this.select(i,this.steps[i].duration*.53)
  }
  play(singleTick=false){
    this.stop()
    if(this.done){this.index=0;this.elapsed=0}
    const step=this.steps[this.index]
    this.until=singleTick?settled(this.steps,step.tick+(step.message?0:1)):this.steps.length-1
    this.playing=true
    this.time=performance.now()
    this.update()
    this.handle=requestAnimationFrame(this.advance)
  }
  advance(now){
    if(!this.playing)return
    // Don't skip deliveries on a slow device or after a background tab wakes.
    const delta=Math.max(0,Math.min(90,now-this.time))*this.speed()
    this.time=now
    const was=this.current
    this.elapsed+=delta
    if(this.elapsed>=this.steps[this.index].duration){
      this.elapsed=0
      this.index++
      if(this.index===this.until)this.stop()
      this.update()
    }else if(this.current.arrived!==was.arrived){
      this.update()
    }else if(was.message){
      this.animate(this.current.progress)
    }
    if(this.playing)this.handle=requestAnimationFrame(this.advance)
  }
}
