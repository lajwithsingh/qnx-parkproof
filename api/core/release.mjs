import {range} from './electrical.mjs'
export function verdict(run){
  const complete=run.status==='complete'
  const residual=complete?run.samples.at(-1).watts:null
  const coverage=run.coverage
  const late=run.commands.filter(c=>c.applied>c.planned).map(c=>c.service)
  const issues=[]
  if(!complete)issues.push(run.interruption?run.interruption.service+' IPC timeout':'Unfinished delivery loop')
  if(run.pending.length)issues.push('Pending work')
  if(run.commands.length!==6)issues.push('Missing off acknowledgments')
  if(late.length)issues.push('Late commands · '+late.join(', '))
  if(run.messages.some(m=>m.due && m.tick>m.due))issues.push('Late deliveries')
  if(coverage&&coverage.unique!==coverage.total)issues.push('Single-loss coverage incomplete')
  const interval=residual===null?null:range(residual,run.electrical)
  if(interval?.[0]>0 || (complete && run.survivors.every(candidate=>candidate.length>0)))issues.push('Residual simulated power')
  const result=issues.length?'FAIL':residual===null||!run.guest?'INCONCLUSIVE':'PASS'
  return {result,issues,...(run.electrical?{electrical:run.electrical,finalRangeW:interval}:{}),source:run.source,build:run.guest?.build??null,mode:run.mode,
    pending:run.pending.length,acks:run.commands.length,simulatedWatts:residual,
    coverage:coverage?[coverage.unique,coverage.total]:null,candidates:complete?run.survivors:null,
    commands:run.commands.map(({service,planned,applied})=>({service,planned,applied}))}
}

export function energyKWh(watts,days,vehicles){
  if(![watts,days,vehicles].every(x=>Number.isFinite(x)&&x>=0)||!Number.isSafeInteger(vehicles)||vehicles<1)
    throw Error('Invalid projection')
  return watts*days*24*vehicles/1000
}
