import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {recoveryReader} from '../api/core/recovery.mjs'
import {checkInput,verifiedSensors} from '../api/core/sensors.mjs'
export const sensorImage=fileURLToPath(new URL('../.parkproof/guest/sensors.ifs',import.meta.url))

// One request at a time, each contains a full snapshot. A later visitor
// never inherits another tab's readings. Retire the guest after idle time.
let vm,seq=0,idle,request
export function stopSensors(){
  const old=vm
  vm=null
  clearTimeout(idle)
  old?.kill('SIGKILL')
  if(request){
    clearTimeout(request.timeout)
    request.reject(Error('QNX sensor session interrupted'))
    request=null
  }
}
function launch(){
  const child=spawn('qemu-system-x86_64',['-accel','tcg','-cpu','max','-m','512','-nic','none',
    '-display','none','-monitor','none','-serial','stdio','-no-reboot','-kernel',sensorImage])
  vm=child
  let buffer='',ready=false
  const closed=()=>{if(vm===child)stopSensors()}
  child.on('error',closed)
  child.stdin.on('error',closed)
  child.on('close',closed)
  child.stderr.resume()
  child.stdout.on('data',chunk=>{
    if(vm!==child)return
    buffer+=chunk
    if(buffer.length>32768)return closed()
    let end
    while((end=buffer.indexOf('\n'))>=0){
      const line=buffer.slice(0,end).trim()
      buffer=buffer.slice(end+1)
      if(!ready&&line==='SENSORS_READY'){
        ready=true
        child.stdin.write(request.line)
      }else if(line.startsWith('{')){
        try{
          const event=JSON.parse(line)
          let result
          if(request.reader){
            const phase=request.reader.accept(event)
            request.emit(event)
            if(phase!=='after')continue
            result=request.reader.finish()
          }else result=verifiedSensors(event,request.input,request.seq)
          clearTimeout(request.timeout)
          request.resolve(result)
          request=null
          idle=setTimeout(stopSensors,60000)
        }catch{return closed()}
      }else if(line==='PP_END')return closed()
    }
  })
}
export async function readSensors(values,service=null,emit=()=>{}){
  checkInput(values)
  if(request)throw Error('busy')
  const input=[...values]
  clearTimeout(idle)
  const reader=service===null?null:recoveryReader(input,service,seq+1)
  const line=(reader?'F'+service+' ':'')+[++seq,...input].join(' ')+'\n'
  return new Promise((resolve,reject)=>{
    request={seq,input,line,reader,emit,resolve,reject,timeout:setTimeout(stopSensors,12000)}
    if(!vm)launch()
    else vm.stdin.write(line)
  })
}
