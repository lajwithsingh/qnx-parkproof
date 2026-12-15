import {checkInput,verifiedSensors} from './sensors.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'

function requireEvidence(ok){
  if(!ok)throw Error('Invalid service recovery evidence')
}
function ns(time){
  requireEvidence(typeof time==='string'&&/^\d{1,20}$/.test(time))
  return BigInt(time)
}
export function checkService(id){
  requireEvidence(Number.isInteger(id)&&id>=0&&id<vehicle.names.length)
}

// The host and browser check the same ordered guest records. A new PID alone
// is insufficient. The replacement must answer the original input correctly.
export function recoveryReader(input,service,sequence){
  checkInput(input)
  checkService(service)
  let before,timeout,restarted,after
  return {
    accept(event){
      requireEvidence(!after&&event?.seq===(sequence??before?.seq??event?.seq))
      if(!before){
        before=verifiedSensors(event,input,event.seq)
        return 'before'
      }
      if(!timeout){
        requireEvidence(event.event==='timeout'&&event.error==='ETIMEDOUT'&&event.service===service&&
          event.pid===before.replies[service].pid&&ns(event.sent)>=ns(before.replies.at(-1).end)&&
          ns(event.end)-ns(event.sent)>=1000000000n)
        timeout=event
        return 'timeout'
      }
      if(!restarted){
        requireEvidence(event.event==='restarted'&&event.service===service&&Number.isSafeInteger(event.pid)&&
          event.pid>0&&event.pid!==before.runner&&before.replies.every(r=>r.pid!==event.pid)&&
          ns(event.ready)>=ns(timeout.end))
        restarted=event
        return 'restarted'
      }
      const sample=verifiedSensors(event,input,before.seq)
      requireEvidence(sample.runner===before.runner&&sample.release===before.release&&
        ns(sample.replies[0].sent)>=ns(restarted.ready)&&
        sample.replies.every((r,i)=>r.pid===(i===service?restarted.pid:before.replies[i].pid)))
      after=sample
      return 'after'
    },
    finish(){
      requireEvidence(after)
      return {service,before,timeout,restarted,after}
    }
  }
}
