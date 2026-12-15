import {wireframe} from './wireframe.mjs'
import {studio} from './floor.mjs'
import * as T from './vendor/three.mjs'
import {loadCar} from './vehicle.mjs'

import {softwareRenderer} from './raster.mjs'
export async function orbit(stage){
  const car=await loadCar()
  const canvas=stage.querySelector('#car')
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true})
  const renderer=context ? new T.WebGLRenderer({canvas,context,alpha:true,antialias:true}) : softwareRenderer(canvas,car)
  renderer.setPixelRatio?.(Math.min(window.devicePixelRatio,2))
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(24,1,.1,100)
  scene.add(car)
  const pins=[[-1.59,.83,-.36],[.08,1.35,-.28],[1.57,1.16,-.31],[-1.4,.766,.86],[.04,.946,.74],[1.38,.954,.83]]
  const floor=studio(stage,renderer,scene,camera)
  const drawWire=wireframe(stage,car,pins)
  const initial=[-.705,.19],distance=12.8
  let [yaw,pitch]=initial,drag=null
  // Fit the projected silhouette between the two service rows at every angle.
  const hull=[]
  car.updateMatrixWorld()
  for(const mesh of car.children) {
    const buffer=mesh.geometry.attributes.position
    for(let i=0;i<buffer.count;i+=9) hull.push(new T.Vector3().fromBufferAttribute(buffer,i).applyMatrix4(mesh.matrixWorld))
  }
  function fit(){
    camera.zoom=1
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const bounds=new T.Box3(),v=new T.Vector3()
    for(const point of hull) bounds.expandByPoint(v.copy(point).project(camera))
    const {min,max}=bounds
    const wide=stage.clientWidth>660
    camera.zoom=Math.min((wide?1.58:1.72)/(max.x-min.x),(wide?1.15:1.30)/(max.y-min.y))
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8]=(max.x+min.x)*camera.zoom*.5
    camera.projectionMatrix.elements[9]=(max.y+min.y)*camera.zoom*.5
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  const tags=stage.querySelector('#markers')
  function position(){
    const units=[...tags.children]
    if(!units.length||!stage.querySelector('#targets').hidden)return
    const projected=pins.map((v,i)=>{
      const point=new T.Vector3(...v).project(camera)
      return {i,a:50+point.x*50,b:50-point.y*50}
    })
    for(const group of [projected.slice(0,3),projected.slice(3)]){
      group.sort((p,q)=>p.a-q.a).forEach(({i,a,b},j)=>{
        const top=i<3,x=T.MathUtils.clamp(a,...[[16,23],[45,55],[77,84]][j]),y=top?9:91
        const unit=units[i]
        const tag=unit.querySelector('button')
        tag.style.left=x+'%'
        const dot=unit.querySelector('.anchor')
        dot.style.left=a+'%';dot.style.top=b+'%'
        unit.querySelector('path').setAttribute('d',`M${x} ${y+(top?1:-1)*Math.min(10,2400/stage.clientHeight)} V${top?17:83} L${a} ${b}`)
      })
    }
    stage.dispatchEvent(new Event('projection'))
  }
  function draw(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w||!h)return
    camera.aspect=w/h
    const light=document.documentElement.dataset.theme==='light'
    car.userData.bodyPaint.set(light?0xf1f4f5:0xc6c8ce)
    camera.position.set(Math.sin(yaw)*Math.cos(pitch)*distance,.72+Math.sin(pitch)*distance,Math.cos(yaw)*Math.cos(pitch)*distance)
    camera.lookAt(0,.72,0)
    fit()
    if(!context)renderer.setSize(w,h,true)
    if(stage.querySelector('#targets').hidden)floor(w,h,pitch,drag)
    if(!context&&!drag)renderer.setSize(w,h)
    renderer.render(scene,camera)
    drawWire(camera,drag)
    position()
  }
  stage.addEventListener('sensorView',draw)
  new ResizeObserver(()=>{
    if(context&&stage.clientWidth)renderer.setSize(stage.clientWidth,stage.clientHeight,false)
    draw()
  }).observe(stage)
  new MutationObserver(position).observe(tags,{childList:true})
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw,pitch}
  }
  let queued=false
  const paint=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;draw()})}}
  new MutationObserver(paint).observe(document.documentElement,{attributeFilter:['data-theme']})
  canvas.onpointermove=e=>{
    if(!drag)return
    yaw=drag.yaw-(e.clientX-drag.x)*.012
    pitch=T.MathUtils.clamp(drag.pitch+(e.clientY-drag.y)*.009,.09,1.55)
    paint()
  }
  canvas.onlostpointercapture=()=>{drag=null;paint()}
  canvas.onkeydown=e=>{
    const sign={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key]
    if(!sign)return
    e.preventDefault()
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=sign*.22
    else pitch=T.MathUtils.clamp(pitch+sign*.14,.09,1.55)
    draw()
  }
  const controls=stage.parentElement.querySelector('.camera')
  controls.hidden=false
  const labels=controls.querySelector('#labels')
  labels.onclick=()=>{
    tags.hidden=!tags.hidden
    labels.title=tags.hidden?'Show labels':'Hide labels'
    labels.setAttribute('aria-label',labels.title)
    labels.setAttribute('aria-pressed',tags.hidden)
  }
  controls.querySelector('#resetView').onclick=()=>{[yaw,pitch]=initial;draw()}
  controls.querySelector('[data-top]').onclick=()=>{yaw=0;pitch=1.55;draw()}
  stage.classList.add('rendered')
  canvas.onwebglcontextlost=()=>{stage.classList.remove('rendered');controls.hidden=true}
}
