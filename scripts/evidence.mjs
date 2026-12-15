import {readFile} from 'node:fs/promises'
import {benchmark} from '../api/core/benchmark.mjs'
import {identity} from './pack.mjs'
import {normalize,scenarios} from '../api/core/guest.mjs'

export async function evidence(){
  const traces={}
  for(const name of Object.keys(scenarios)){
    const raw=await readFile(new URL('../runs/guest/'+name+'.ndjson',import.meta.url),'utf8')
    if(normalize(raw,identity).mode!==name)throw Error('Guest case mismatch')
    traces[name]=raw
  }
  let performance=null
  try{
    const saved=JSON.parse(await readFile(new URL('../runs/benchmark/planned.json',import.meta.url),'utf8'))
    benchmark(saved.traces,identity,'planned')
    performance={mode:'planned',traces:saved.traces}
  }catch(error){
    if(error.code!=='ENOENT')console.warn('Skipping incompatible benchmark',error.message)
  }
  const recovery=JSON.parse(await readFile(new URL('../runs/recovery.json',import.meta.url)))
  return {identity,traces,performance,recovery}
}
