import {inputID,serviceID} from './mesh.mjs'
import {hardware,inputs} from './wireframe.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'

// Only sample visible triangles. Tolerance helps with narrow handles and
// connectors on touch screens, but an exact hit always wins.
export function pickComponent({width,height,pick},x,y,radius,servicesOnly=false){
  let distance=radius*radius+1,hit=0
  const x0=Math.max(0,x-radius),x1=Math.min(width-1,x+radius)
  const y0=Math.max(0,y-radius),y1=Math.min(height-1,y+radius)
  for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
    const id=pick[v*width+u]
    if(!id||servicesOnly&&id<serviceID(0))continue
    const d=(x-u)**2+(y-v)**2
    if(d<distance){distance=d;hit=id}
  }
  return hit
}

const colors={
  hover:[61,221,255,115],selected:[10,238,178,72],awake:[255,168,46,80],
  ready:[255,172,54,46],timeout:[255,71,63,154],restart:[69,163,255,132],
  healthy:[0,240,156,125],repeat:[255,133,32,142],refresh:[167,110,255,132]
}

// Tint the visible material and give its silhouette a brighter edge.
// An overlay redraw never reruns lighting or rebuilds the chassis.
export function highlightPixels({pick,width},states,out){
  out.fill(0)
  const edge=Math.max(1,Math.round(width/800))
  for(let k=0;k<pick.length;k++){
    const id=pick[k]
    if(!id||!states[id])continue
    const color=colors[states[id]]
    if(!color)continue
    const boundary=pick[k-edge]!==id||pick[k+edge]!==id||pick[k-width*edge]!==id||pick[k+width*edge]!==id
    out[k*4]=color[0]
    out[k*4+1]=color[1]
    out[k*4+2]=color[2]
    out[k*4+3]=boundary?Math.min(255,color[3]+134):color[3]
  }
}

export function components(root){
  const overlay=root.querySelector('#illumination')
  const ctx=overlay?.getContext?.('2d')
  if(!ctx)return
  const label=root.querySelector('.component-name')
  const items=[]
  for(const [i,name] of inputs.entries())items[inputID(i)]={node:root.querySelector('[data-part="'+i+'"]'),name}
  for(const [i,name] of hardware.entries())items[serviceID(i)]={node:root.querySelector('[data-module="'+i+'"]'),name:name+' · '+vehicle.names[i]}
  const fault=()=>document.body.classList.contains('faultLab')
  const sensing=()=>document.body.classList.contains('sensing')
  let frame,buffer,hovered=0,last=''
  function update(){
    if(!frame)return
    const armed=fault(),sensors=sensing()
    const busy=armed&&items.some(({node})=>node.dataset.recovery)
    const states=items.map(({node},id)=>{
      const board=id>=serviceID(0)
      const has=k=>node.classList.contains(k)
      if(!board&&(!sensors||armed))return
      if(armed&&node.dataset.recovery)return ({frozen:'awake',unknown:'timeout'})[node.dataset.recovery]||node.dataset.recovery
      if(hovered===id||has('focused'))return 'hover'
      if(armed)return !busy?'ready':undefined
      if(sensors)return has('awake')?'awake':has('chosen')?'selected':undefined
      if(has('transit'))return node.dataset.tone==='charge'?'healthy':node.dataset.tone
      if(has('fault')||has('uncertain'))return 'awake'
    })
    const signature=states.join(',')
    if(signature===last)return
    last=signature
    highlightPixels(frame,states,buffer.data)
    ctx.putImageData(buffer,0,0)
  }
  const changes=new MutationObserver(update)
  for(const item of items.slice(1))changes.observe(item.node,{attributeFilter:['class','data-recovery','data-tone']})
  changes.observe(document.body,{attributeFilter:['class']})
  function inspect(id,e){
    if(hovered===id)return
    const old=items[hovered]
    hovered=id
    old?.node.onpointerleave?.()
    root.classList.toggle('over-hardware',!!id)
    label.hidden=!id
    if(id){
      const {node,name}=items[id]
      node.onpointerenter?.()
      label.textContent=name
      const rect=root.getBoundingClientRect()
      const bound=label.offsetWidth/2+4
      label.style.left=Math.max(bound,Math.min(rect.width-bound,e.clientX-rect.left))+'px'
      label.style.top=Math.max(36,e.clientY-rect.top-12)+'px'
    }
    update()
  }
  function hit(e){
    if(!frame)return 0
    const rect=root.getBoundingClientRect(),scale=frame.width/rect.width
    const x=Math.floor((e.clientX-rect.left)*scale),y=Math.floor((e.clientY-rect.top)*frame.height/rect.height)
    return pickComponent(frame,x,y,Math.ceil(scale*(e.pointerType==='touch'?9:4)),fault()||!sensing())
  }
  return {
    show(next){
      frame=next
      if(!buffer||overlay.width!==frame.width||overlay.height!==frame.height){
        overlay.width=frame.width
        overlay.height=frame.height
        buffer=ctx.createImageData(frame.width,frame.height)
      }
      last=''
      update()
    },
    hover(e){inspect(e&&e.pointerType!=='touch'?hit(e):0,e)},
    node(e){return items[hit(e)]?.node}
  }
}
