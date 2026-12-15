// Orthographic software rasterizer. No GPU, external models or network
// connection required. Distances in the depth buffer are in metres.
export const finishes={
  // base red, green, blue, specular intensity
  loom:[39,103,119,74],graphite:[54,63,71,89],alloy:[192,202,211,148],darkSteel:[81,92,100,96],
  brushed:[142,157,165,95],steel:[113,126,134,138],silver:[184,192,197,114],
  black:[20,25,30,40],rubber:[24,28,33,18],tread:[8,10,12,11],
  rotor:[95,98,100,72],chrome:[200,211,221,206],screen:[14,41,58,95],
  orange:[255,102,12,55],spring:[255,122,32,65],caliper:[194,66,27,68],
  pearl:[225,236,246,1],glass:[190,213,228,0],
  seam:[240,253,255,.64],trim:[255,255,255,.92],lamp:[220,249,255,.89],tail:[255,129,94,.72]
}
const sq=x=>x*x
function surface({v,i,mats,tags},camera,w,h,scale,mirror=false,edges=false,base=null){
  const n=w*h,depth=base?.depth??new Float32Array(n).fill(-100),id=base?.id??new Uint8Array(n)
  const normals=mirror||edges?null:base?.normals??new Float32Array(n*3)
  const pick=tags&&!mirror?(base?.pick??new Uint8Array(n)):null
  const offset=base?.colors.length??0
  const p=projectVertices(v,camera,w,h,scale,mirror)
  rasterize(v,i,p,w,h,depth,id,normals,pick,tags,offset)
  return {depth,id,normals,pick,colors:[...(base?.colors??[]),...mats.map(m=>finishes[m])]}
}

function projectVertices(v,camera,w,h,scale,mirror){
  const p=new Float32Array(v.length/2)
  const {cos,sin,lift,tilt,center}=camera
  for(let k=0,j=0;k<v.length;k+=6,j+=3){
    const x=v[k],y=v[k+1],z=mirror?-v[k+2]:v[k+2],q=-x*sin+y*cos
    p[j]=w*.5+scale*(x*cos+y*sin)-.5
    p[j+1]=h*.5+scale*(q*tilt-(z-center)*lift)-.5
    p[j+2]=q*lift+z*tilt
  }
  return p
}

function rasterize(v,i,p,w,h,depth,id,normals,pick,tags,offset){
  for(let k=0;k<i.length;k+=4){
    const a=i[k]*3,b=i[k+1]*3,c=i[k+2]*3
    const ax=p[a],ay=p[a+1],az=p[a+2]
    const x0=Math.max(0,Math.ceil(Math.min(ax,p[b],p[c])))
    const x1=Math.min(w-1,Math.floor(Math.max(ax,p[b],p[c])))
    if(x0>x1)continue
    const y0=Math.max(0,Math.ceil(Math.min(ay,p[b+1],p[c+1])))
    const y1=Math.min(h-1,Math.floor(Math.max(ay,p[b+1],p[c+1])))
    if(y0>y1)continue
    const bx=p[b]-ax,by=p[b+1]-ay,bz=p[b+2]-az
    const cx=p[c]-ax,cy=p[c+1]-ay,cz=p[c+2]-az
    const det=bx*cy-by*cx
    if(Math.abs(det)<.00001)continue
    const du=cy/det,dt=-by/det
    for(let y=y0;y<=y1;y++){
      let u=(x0-ax)*du-(y-ay)*cx/det,t=(x0-ax)*dt+(y-ay)*bx/det
      for(let x=x0,l=y*w+x0;x<=x1;x++,l++,u+=du,t+=dt){
        if(u<-.000001||t<-.000001||u+t>1.000001)continue
        const z=az+u*bz+t*cz
        if(z<=depth[l])continue
        depth[l]=z
        id[l]=offset+i[k+3]
        if(pick)pick[l]=tags[k/4]
        if(normals)for(let d=0;d<3;d++){
          normals[l*3+d]=(1-u-t)*v[2*a+3+d]+u*v[2*b+3+d]+t*v[2*c+3+d]
        }
      }
    }
  }
}

// Large studio reflectors and a dark horizon give curved surfaces a
// continuous highlight as the camera orbits.
function shade(layer,camera,w,h,data,glass,light,fast){
  const {depth,id,normals,colors}=layer
  const {cos,sin,lift,tilt}=camera,vx=-sin*lift,vy=cos*lift
  const radius=Math.max(1,Math.round(w*.004)),d=radius*w
  const taps=[radius,-radius,d,-d,2*(d+radius),-2*(d+radius),2*(d-radius),-2*(d-radius)]
  for(let k=0;k<depth.length;k++){
    const z=depth[k]
    if(z===-100||glass&&glass.depth[k]>z+.004)continue
    const j=k*4,c=colors[id[k]]
    let x=normals[k*3],y=normals[k*3+1],a=normals[k*3+2]
    const inv=(x*vx+y*vy+a*tilt<0?-1:1)/Math.sqrt(x*x+y*y+a*a+.00000001)
    x*=inv;y*=inv;a*=inv
    const eye=x*vx+y*vy+a*tilt
    const rx=2*eye*x-vx,ry=2*eye*y-vy,rz=2*eye*a-tilt
    const band=1/(1+sq((rz+.32*rx-.59)*10))
    const side=1/(1+sq((ry-.26*rx+.23)*12))
    const rim=(1-eye)*(1-eye)*(1-eye)
    if(glass){
      const glare=band*.85+side*.44+rim*1.1
      const alpha=Math.min(.86,(c[3] ? .103 : .048)+glare*(light ? .49 : .29))
      const tint=light?-.25+.52*glare:.02+.15*glare
      for(let m=0;m<3;m++)data[j+m]+=alpha*(c[m]*(1+tint)-data[j+m])
      continue
    }
    let ao=1
    if(!fast){
      for(const step of taps){
        const delta=depth[k+step]-z
        if(delta>.014&&delta<.6)ao-=.084*(1-delta*1.6)
      }
    }
    const key=Math.max(0,-.46*x-.46*y+.76*a)
    const fill=.41+.26*a+key*.45+.10*Math.max(0,x+.3*y)
    const spec=c[3]*(band*.86+side*.48+rim*.57+Math.max(0,rz)*.135)
    for(let m=0;m<3;m++)data[j+m]=(c[m]*fill+spec)*ao
  }
}

function floor(data,reflection,{cos,sin,tilt,lift,center},w,h,scale,light,{width,base,length}){
  for(let y=0,k=0;y<h;y++){
    const q=((y+.5-h*.5)/scale-center*lift)/tilt
    for(let x=0;x<w;x++,k++){
      const u=(x+.5-w*.5)/scale
      const a=Math.abs(u*cos-q*sin),b=Math.abs(u*sin+q*cos)
      const blend=Math.min(1,Math.min(x,w-1-x)/(w*.065))*Math.min(1,Math.min(y,h-1-y)/(h*.18))
      const fade=blend*blend*(3-2*blend)
      const box=sq(Math.max(0,a-length*.37))+sq(Math.max(0,b-width*.31))
      const tire=sq(a-base*.5)+sq(b-width*.5+.125)
      const shadow=.51/(1+box*15)+.18/(1+box*4)+.48/(1+tire*49)
      const gloss=reflection&&reflection.depth[k]>-100 ? .164*Math.max(0,1-(q*lift-reflection.depth[k])*tilt*1.42):0
      const glow=light?-33:49
      const studio=glow*Math.max(0,1-sq(x/w-.5)*3-sq(y/h-.5)*4)
      for(let c=0;c<3;c++){
        const bg=(light?245:22)+(c===2&&!light?3:c)
        const floor=(bg+studio)*(1-Math.min(.95,shadow))
        const reflected=gloss?reflection.colors[reflection.id[k]][c]*.62:0
        data[4*k+c]=bg+fade*(floor-bg+gloss*(reflected-floor))
      }
      data[4*k+3]=255
    }
  }
}

export function renderCutaway(mesh,camera,width,light=false,fast=false){
  const w=width,h=Math.round(width*.56),scale=camera.scale*w/1000
  const data=new Uint8ClampedArray(w*h*4)
  const reflection=fast||camera.tilt>.9?null:surface(mesh.solid,camera,w,h,scale,true)
  floor(data,reflection,camera,w,h,scale,light,mesh.dimensions)
  const chassis=surface(mesh.solid,camera,w,h,scale)
  const solid=surface(mesh.loom,camera,w,h,scale,false,false,chassis)
  shade(solid,camera,w,h,data,null,light,fast)
  const shell=surface(mesh.shell,camera,w,h,scale)
  shade(shell,camera,w,h,data,solid,light,fast)
  const lines=surface(mesh.lines,camera,w,h,scale,false,true)
  for(let k=0;k<w*h;k++){
    const z=lines.depth[k]
    if(z===-100||solid.depth[k]>z+.02)continue
    const c=lines.colors[lines.id[k]],near=shell.depth[k]<z+.046
    const alpha=c[3]*(near?1:.18)
    const ink=light&&c[1]>180&&c[3]<.8?-126:0
    for(let m=0;m<3;m++)data[k*4+m]+=alpha*(c[m]+ink-data[k*4+m])
  }
  return {width:w,height:h,data,pick:solid.pick}
}

// This module has no imports, so it can also be loaded directly as a
// worker from the standalone dashboard's embedded module URL.
if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope){
  let mesh
  self.onmessage=({data:{scene,camera,width,light,version}})=>{
    if(scene)mesh=scene
    const frame=renderCutaway(mesh,camera,width,light)
    self.postMessage({version,frame},[frame.data.buffer,frame.pick.buffer])
  }
}

// Preserve at least one physical sample per CSS pixel when WebGL is
// unavailable. High-DPI WebGL frames share the worker's full resolution.
export function frameWidths(cssWidth,dpr=1){
  const width=Math.max(1,Math.ceil(cssWidth))
  const full=Math.max(width,Math.min(2080,Math.ceil(width*Math.max(1.9,dpr))))
  const software=Math.max(width,Math.min(1280,Math.ceil(width*Math.min(1.25,Math.max(1,dpr)))))
  return {full,software}
}

export function scenePainter(root,onFrame,makeRenderer){
  const canvas=root.querySelector('#powertrain')
  const ctx=canvas?.getContext?.('2d',{alpha:false})
  if(!ctx)return
  let worker,scene,previous,project,timer,serial=0
  const light=()=>document.documentElement.dataset.theme==='light'
  const sizes=()=>frameWidths(root.clientWidth||800,globalThis.devicePixelRatio)
  let gpu
  function interactive(){
    if(!makeRenderer||gpu===null)return false
    try{
      if(!gpu)gpu=makeRenderer(finishes)
      const {full}=sizes()
      const pickWidth=onFrame?Math.max(640,Math.ceil(root.clientWidth)):0
      const result=gpu?.(scene,project,full,light(),pickWidth)
      if(!result){gpu=null;return false}
      const source=result.canvas
      if(canvas.width!==full||canvas.height!==source.height){
        canvas.width=full
        canvas.height=source.height
      }
      ctx.drawImage(source,0,0)
      root.classList.add('solid-view')
      // The ID map is invisible. No color pixels are scaled from it.
      if(onFrame)onFrame(result.hits)
      return true
    }catch{
      gpu=null
      return false
    }
  }
  function display({data,width,height,pick}){
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width
      canvas.height=height
    }
    ctx.putImageData(new ImageData(data,width,height),0,0)
    root.classList.add('solid-view')
    onFrame?.({width,height,pick})
  }
  function refine(){
    if(!worker){
      display(renderCutaway(scene,project,sizes().full,light()))
      return
    }
    worker.postMessage({scene:scene===previous?null:scene,camera:{...project},width:sizes().full,light:light(),version:serial})
    previous=scene
  }
  function fallback(){
    worker?.terminate()
    worker=null
    if(scene)refine()
  }
  try{
    worker=new Worker(import.meta.url,{type:'module'})
    worker.onmessage=({data})=>{if(data.version===serial)display(data.frame)}
    worker.onerror=fallback
  }catch{fallback()}
  function draw(mesh,camera,drag=false){
    serial++
    clearTimeout(timer)
    scene=mesh
    project=camera
    if(!interactive())display(renderCutaway(mesh,camera,sizes().software,light(),true))
    timer=setTimeout(refine,drag?90:0)
  }
  new MutationObserver(()=>{if(scene)draw(scene,project)}).observe(document.documentElement,{attributeFilter:['data-theme']})
  if(typeof ResizeObserver!=='undefined'){
    let lastWidth=sizes().full
    new ResizeObserver(()=>{
      const width=sizes().full
      if(!scene||!root.clientWidth||width===lastWidth)return
      lastWidth=width
      draw(scene,project)
    }).observe(root)
  }
  return draw
}
