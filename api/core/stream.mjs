import {liveReader} from './guest.mjs'

// A transport chunk can split a record or contain several records.
export async function receiveStream(body,mode,identity,show){
  const reader=liveReader(mode,identity)
  let buffer='',size=0
  for await(const chunk of body.pipeThrough(new TextDecoderStream())){
    size+=chunk.length
    if(size>96000)throw Error('Guest stream too large')
    buffer+=chunk
    const lines=buffer.split('\n')
    buffer=lines.pop()
    for(const line of lines){
      const update=reader.accept(JSON.parse(line))
      if(update)show(update)
    }
  }
  if(buffer)throw Error('Truncated stream')
  return reader.finish()
}

