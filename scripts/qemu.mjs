import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {writeFile,mkdir} from 'node:fs/promises'

export const cases=['baseline','loop','suppressed','fast','planned','late','freeze','lost']
export const image=fileURLToPath(new URL('../.parkproof/guest/parkproof.ifs',import.meta.url))

export function boot(mode,{emit,signal}={}){
  if(![...cases,'probe','timeout'].includes(mode)) throw Error('Unknown guest case')
  if(emit&&!cases.includes(mode)) throw Error('Probes do not stream')
  signal?.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const vm=spawn('qemu-system-x86_64',['-accel','tcg','-cpu','max','-m','512','-nic','none',
      '-display','none','-monitor','none','-serial','stdio','-no-reboot','-kernel',image])
    let out='',error='',sent=false,finished=false,offset=0
    const cancel=()=>vm.kill('SIGKILL')
    signal?.addEventListener('abort',cancel,{once:true})
    const timer=setTimeout(cancel,emit?36000:22000)
    vm.on('error',reject)
    vm.stderr.on('data',chunk=>error+=chunk)
    vm.stdin.on('error',()=>vm.kill())
    vm.stdout.on('data',chunk=>{
      out+=chunk
      if(out.length>65536) return vm.kill('SIGKILL')
      if(!sent && out.includes('PP_READY')){
        sent=true
        vm.stdin.write((emit?'live:':'')+mode+'\n')
      }
      if(emit){
        let index
        while((index=out.indexOf('\n',offset))>=0){
          const line=out.slice(offset,index).trim()
          offset=index+1
          if(line.startsWith('{')) emit({line})
          if(/^PP_TICK \d+$/.test(line)) emit({tick:Number(line.slice(8))})
        }
      }
      if(out.includes('PP_END')){
        finished=true
        vm.kill()
      }
    })
    vm.on('close',()=>{
      clearTimeout(timer)
      signal?.removeEventListener('abort',cancel)
      if(signal?.aborted) return reject(signal.reason)
      const raw=out.replace(/\r/g,'').split('\n').filter(line=>line.startsWith('{')).join('\n')
      if(!finished || !raw) reject(Error('Incomplete guest output\n'+out.slice(-550)+error.slice(-200)))
      else resolve(raw+'\n')
    })
  })
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const mode=process.argv[2]||'planned'
  for(const name of mode==='all'?['probe','timeout',...cases]:[mode]){
    const raw=await boot(name)
    const dir=['probe','timeout'].includes(name)?'runs/probe':'runs/guest'
    await mkdir(dir,{recursive:true})
    await writeFile(dir+'/'+name+'.ndjson',raw)
    console.log(name,raw.trim().split('\n').at(-1))
  }
}
