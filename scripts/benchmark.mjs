import {mkdir,writeFile,rename} from 'node:fs/promises'
import {boot} from './qemu.mjs'
import {identity} from './pack.mjs'
import {benchmark,benchmarkModes} from '../api/core/benchmark.mjs'

const mode=process.argv[2]??'planned',count=Number(process.argv[3]??10)
if(!benchmarkModes.includes(mode)||!Number.isInteger(count)||count<2||count>100||process.argv.length>4)
  throw Error('Usage: node scripts/benchmark.mjs [planned|fast|suppressed|baseline] [2–100]')
const traces=[]
for(let i=1;i<=count;i++){
  traces.push(await boot(mode))
  console.log(mode,i+'/'+count)
}
const report=benchmark(traces,identity,mode)
const file='runs/benchmark/'+mode+'.json'
await mkdir('runs/benchmark',{recursive:true})
const temporary=file+'.'+process.pid+'.tmp'
await writeFile(temporary,JSON.stringify({mode,traces,report},null,2)+'\n')
await rename(temporary,file)
console.table({all:report.allNs,work:report.workNs,off:report.offNs})
console.log('Nanoseconds ·',report.late,'late events ·',file)
