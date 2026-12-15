// Host adapter and independent expectations for the QNX trace validator.
export function deliver(model, route, { loop=true, suppress=true, limit=32 }={}) {
  if (!Object.hasOwn(model.routes,route)) throw Error('Unknown route')
  const edges = [...model.routes[route], ...model.common]
  if (loop) edges.push(model.regression)
  const pending = model.inputs.map(e=>({...e}))
  const messages = [], seen = new Map(), ready=model.names.map(()=>1)
  while(pending.length && messages.length<limit) {
    pending.sort((a,b)=>a.tick-b.tick)
    const event = pending.shift()
    const { tick, request, kind, to } = event
    const index = model.names.indexOf(to)
    if (index<0) throw Error('Unknown service')
    const key = JSON.stringify([request,kind,to])
    const repeated = seen.has(key)
    if (repeated && seen.get(key)!==event.payload) throw Error('Conflicting message')
    const suppressed = repeated && suppress && model.idempotent.includes(kind)
    ready[index] = tick
    if (!suppressed) {
      seen.set(key,event.payload)
      for (const [from,input,next,earliest,output=kind] of edges) {
        if (from!==to || input!==kind) continue
        pending.push({tick:Math.max(tick,earliest), request, kind:output, from, to:next})
      }
    }
    messages.push({...event, repeated, suppressed, depth:pending.length})
  }
  const missing = model.required.flatMap(([id,kind,services,only]) =>
    only && only!==route ? [] : services.filter(s=>!seen.has(JSON.stringify([id,kind,s]))))
  return {route, messages, pending, ready, missing,
    status: pending.length ? 'limit' : missing.length ? 'incomplete' : 'complete'}
}
