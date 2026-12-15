// Run against a freshly built private image. Never substitute prerecorded data.
import assert from 'node:assert/strict'
import {boot,cases} from './qemu.mjs'
import {identity} from './pack.mjs'
import {liveReader} from '../api/core/guest.mjs'
import {performance} from 'node:perf_hooks'

for(const mode of process.argv.length>2?process.argv.slice(2):cases){
  const reader=liveReader(mode,identity)
  const start=performance.now()
  let first=null,count=0,ticks=0,problem
  const raw=await boot(mode,{emit:packet=>{
    if(problem)return
    try{
      const update=reader.accept(packet)
      if(!update)return
      if(update.messages.length>count){
        first??=performance.now()
        count++
      }
      ticks=update.committed
    }catch(e){problem=e}
  }})
  if(problem)throw problem
  const finished=performance.now()
  reader.accept({verified:true})
  const capture=reader.finish()
  assert.equal(capture.raw,raw)
  assert.equal(count,capture.messages.length)
  assert(first&&finished-first>500)
  if(capture.status==='complete')assert.equal(ticks,12)
  console.log(mode,capture.status,count,'deliveries, first at',Math.round(first-start),'ms, finished at',Math.round(finished-start),'ms, coverage',capture.coverage?.unique??'unknown')
}
