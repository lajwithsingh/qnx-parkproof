import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {modes,check,inspect} from './check.mjs'

function boot(mode,budget){
  return new Promise((resolve,reject)=>{
    const vm=spawn('qemu-system-x86_64',['-accel','tcg','-cpu','max','-m','512',
      '-nic','none','-display','none','-monitor','none','-serial','stdio',
      '-no-reboot','-kernel','build/lab.ifs'])
    let sent=false,output='',err=''
    const watchdog=setTimeout(()=>vm.kill('SIGKILL'),22000)
    vm.on('error',reject)
    vm.stderr.on('data',data=>err+=data)
    vm.stdin.on('error',()=>vm.kill())
    vm.stdout.on('data',chunk=>{
      output+=chunk
      if(output.length>65536)return vm.kill('SIGKILL')
      if(!sent&&output.includes('LAB_READY')){
        sent=true
        vm.stdin.write(mode+' '+budget+'\n')
      }
      if(output.includes('LAB_END'))vm.kill()
    })
    vm.on('close',()=>{
      clearTimeout(watchdog)
      try{
        if(!sent||!output.includes('LAB_END'))throw Error('Guest did not finish')
        const rows=output.replaceAll('\r','').split('\n').filter(s=>s.startsWith('{')).map(JSON.parse)
        check(rows,mode,budget)
        resolve(rows)
      }catch(error){reject(Error(error.message+'\n'+output.slice(-450)+err.slice(-250)))}
    })
  })
}
const budget=Number(process.argv[2]??1000)
if(!Number.isInteger(budget)||budget<100||budget>3000||process.argv.length>3)
  throw Error('Usage: node run.mjs [100–3000 milliseconds]')
const rows=[]
for(const mode of modes)rows.push(await boot(mode,budget))
for(const r of inspect(rows)){
  console.log('PASS',r.mode,'· QNX',r.version,'· PID',r.client,'to',r.server,
    '· receive',r.received===null?'absent':r.received.toFixed(3)+' ms','· elapsed',r.elapsed.toFixed(3)+' ms')
}
await mkdir('build',{recursive:true})
const path='build/trace-'+budget+'.json'
await writeFile(path,JSON.stringify(rows,null,2)+'\n')
console.log('Validated all three cases. Open '+path+' in the tutorial.')
