// Bake only illustrations and the public brand into the lesson. No simulator,
// guest image, dashboard source or local service is required by the reader.
import {crc32,deflateSync} from 'node:zlib'
import {readFile} from 'node:fs/promises'
import {cutawayMesh} from '../web/drivetrain.mjs'
import {camera} from '../web/wireframe.mjs'
import {renderCutaway} from '../web/paint.mjs'
import {highlightPixels} from '../web/components.mjs'
import {serviceID} from '../web/mesh.mjs'
import {delivery,home,modules} from '../web/cutaway.mjs'

const integer=n=>{const bytes=Buffer.alloc(4);bytes.writeUInt32BE(n);return bytes}
function chunk(type,body){
  const payload=Buffer.concat([Buffer.from(type),body])
  return Buffer.concat([integer(body.length),payload,integer(crc32(payload))])
}
function illustration(mesh,light,fields){
  const width=1000,height=560
  const frame=renderCutaway(mesh,camera(...home,'p7'),width*2,light)
  if(!light){
    // Horizontal spans of the visible Cache material, in the car's viewBox.
    const spans=[]
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const visible=u=>frame.pick[(y*width*2+u)*2]===serviceID(1)
      if(!visible(x))continue
      const start=x
      while(x+1<width&&visible(x+1))x++
      spans.push('M'+start+' '+y+'h'+(x-start+1)+'v1H'+start+'Z')
    }
    if(!spans.length)throw Error('Cache must be visible on the teaching vehicle')
    fields.CACHE_MASK=spans.join('')
  }
  const tint=new Uint8ClampedArray(frame.data.length)
  const states=[]
  states[serviceID(0)]='hover'
  states[serviceID(1)]='selected'
  highlightPixels(frame,states,tint)
  const rgb=(k)=>frame.data[k]+(tint[k]-frame.data[k])*tint[k-k%4+3]/255
  // Average four samples and use PNG's left-pixel filter.
  const pixels=Buffer.alloc(height*(3*width+1))
  for(let y=0;y<height;y++){
    let offset=y*(width*3+1)
    pixels[offset++]=1
    const previous=[0,0,0]
    for(let x=0;x<width;x++)for(let c=0;c<3;c++){
      const a=(y*width*4+x*2)*4+c,b=a+width*8
      const byte=Math.round((rgb(a)+rgb(a+4)+rgb(b)+rgb(b+4))/4)
      pixels[offset++]=byte-previous[c]
      previous[c]=byte
    }
  }
  const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([integer(width),integer(height),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
  return 'data:image/png;base64,'+png.toString('base64')
}
export async function labVisuals(){
  const app=await readFile(new URL('../web/index.html',import.meta.url),'utf8')
  const mesh=cutawayMesh('p7')
  const fields={}
  return {
    BRAND:app.match(/<svg class="brand".*?<\/svg>/s)[0],
    ICON:app.match(/<link rel="icon"[^>]+>/)[0],
    NIGHT:illustration(mesh,false,fields),
    DAY:illustration(mesh,true,fields),
    ...fields,
    ROUTE:delivery('Charge','Cache'),
    SENDER:modules[0].x+' '+modules[0].y,
    RECEIVER:modules[1].x+' '+modules[1].y
  }
}
