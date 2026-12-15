import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {sensorImage,readSensors,stopSensors} from './sensors.mjs'
import {checkService} from '../api/core/recovery.mjs'
import {checkInput} from '../api/core/sensors.mjs'
import {boot,image} from './qemu.mjs'
import {evidence} from './evidence.mjs'
import {normalize,scenarios} from '../api/core/guest.mjs'
import {identity} from './pack.mjs'
let port=Number(process.env.PORT||4173)
let busy=false
const types={html:'text/html',woff2:'font/woff2',css:'text/css',mjs:'text/javascript',png:'image/png',json:'application/json',glb:'model/gltf-binary'}
const server=createServer(async (req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname
    if(path==='/api/recordings'){
      const data=await evidence()
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
      return res.end(JSON.stringify({...data,canBoot:existsSync(image),canSense:existsSync(sensorImage)}))
    }
    const recovery=path==='/api/recovery'
    const sensors=path==='/api/sensors'||recovery
    if(sensors||path.startsWith('/api/boot/')||path.startsWith('/api/live/')){
      const live=path.startsWith('/api/live/')
      const mode=path.slice('/api/boot/'.length)
      if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:'+port||
        req.headers.host!=='127.0.0.1:'+port||req.headers['x-parkproof']!=='run'||
        (!sensors&&!Object.hasOwn(scenarios,mode)))return res.writeHead(403).end()
      if(busy)return res.writeHead(409).end()
      busy=true
      if(sensors){
        try{
          let body='',values,service=null
          try{
            for await(const chunk of req){
              body+=chunk
              if(body.length>128)throw Error('Too large')
            }
            const data=JSON.parse(body)
            if(recovery){
              service=data.service
              checkService(service)
              values=data.input
            }else values=data
            checkInput(values)
          }catch{return res.writeHead(400).end()}
          if(recovery){
            res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
            res.flushHeaders()
            await readSensors(values,service,event=>res.write(JSON.stringify(event)+'\n'))
            return res.end('{"verified":true}\n')
          }
          const result=await readSensors(values)
          return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result))
        }catch{return res.headersSent?res.end():res.writeHead(502).end()}
        finally{busy=false}
      }
      stopSensors()
      const controller=new AbortController()
      res.on('close',()=>controller.abort())
      const emit=record=>res.write(JSON.stringify(record)+'\n')
      try{
        if(live){
          res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store, no-transform',
            'X-Accel-Buffering':'no'})
          res.flushHeaders()
        }
        const raw=await boot(mode,{emit:live?emit:null,signal:controller.signal})
        if(normalize(raw,identity).mode!==mode)throw Error('Wrong run')
        if(live)return res.end('{"verified":true}\n')
        return res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'}).end(raw)
      }catch(err){
        if(controller.signal.aborted)return
        console.error(err.message)
        if(res.headersSent)return res.end('{"verified":false}\n')
        return res.writeHead(502).end()
      }finally{busy=false}
    }
    const file=path==='/'?'/web/index.html':path
    if(file!=='/ParkProof.html' && !/^\/(?:web|api\/core|scenarios\/demo|runs\/demo)\/[\w/-]+\.(?:mjs|html|css|png|json|woff2|glb)$/.test(file)) throw Error()
    const content=await readFile(new URL('..'+file,import.meta.url))
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-cache'})
    res.end(content)
  } catch {res.writeHead(404).end('Not found')}
})
server.on('error',error=>{
  if(error.code==='EADDRINUSE'&&!process.env.PORT&&port===4173){
    port=0
    server.listen(port,'127.0.0.1')
    return
  }
  console.error('Cannot start ParkProof on port '+port+'. '+error.message)
  process.exitCode=1
})
server.on('listening',()=>{
  port=server.address().port
  console.log('ParkProof running on http://127.0.0.1:'+port)
})
server.listen(port,'127.0.0.1')
