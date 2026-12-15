// Shared by the CLI and the in-browser trace inspector. All times in ns.
export const modes=['reply','no-receive','no-reply']
export function check(rows,mode,budget){
  const fail=why=>{throw Error(mode+' · '+why)}
  const stamp=value=>{
    if(typeof value!=='string'||!/^\d{1,19}$/.test(value))fail('invalid clock')
    return BigInt(value)
  }
  const pid=n=>Number.isSafeInteger(n)&&n>0
  const receives=mode!=='no-receive'
  if(!modes.includes(mode)||!Array.isArray(rows)||rows.length!==(receives?4:3))fail('unexpected record count')
  const header=rows[0],rx=receives?rows[1]:null,result=rows.at(-2)
  if(header?.event!=='open'||header.os!=='QNX'||!/^8\.0\.\d+$/.test(header.version)||
     header.mode!==mode||!Number.isInteger(budget)||budget<100||budget>3000||budget!==header.budget||
     rows.at(-1)?.event!=='closed')fail('invalid header or incomplete cleanup')
  if(!pid(result?.client)||!pid(header.server)||header.server===result.client||
     result.request!==42||result.event!==(mode==='reply'?'ack':'timeout'))fail('wrong process, request or outcome')
  const start=stamp(result.start),end=stamp(result.end)
  if(end<start||end-start>12000000000n)fail('invalid time span')
  if(receives&&(rx?.event!=='receive'||rx.client!==result.client||rx.server!==header.server||
      rx.request!==result.request||stamp(rx.received)<start||stamp(rx.received)>end))fail('unmatched receipt')
  if(result.event==='timeout'&&end-start<BigInt(budget)*1000000n)fail('timeout before budget')
  return {mode,budget,server:header.server,client:result.client,version:header.version,
    elapsed:Number(end-start)/1e6,received:rx?Number(stamp(rx.received)-start)/1e6:null}
}

export function inspect(data){
  if(!Array.isArray(data)||data.length!==3)throw Error('Expected all three runs')
  return modes.map((mode,i)=>check(data[i],mode,data[0]?.[0]?.budget))
}
