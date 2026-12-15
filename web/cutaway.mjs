import {components} from './components.mjs'
import {harness} from './harness.mjs'
import {cutawayMesh} from './drivetrain.mjs'
import {rotationRenderer} from './rotation.mjs'
import {scenePainter} from './paint.mjs'
import {vehicleGeometry,camera,hardware,dimensions,inputs} from './wireframe.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
import {sensors} from '../api/core/sensors.mjs'

export const viewBox='0 0 1000 560'
export const percentX=x=>x/10+'%'
export const percentY=y=>100*y/560+'%'
const pin=(left,top)=>({left,top,x:0,y:0})
export const parts=[pin(875,40),pin(375,520),pin(625,520),pin(875,40),pin(125,520),pin(375,40),pin(625,40),pin(875,520)]
export const modules=[pin(625,40),pin(125,520),pin(125,40),pin(875,520),pin(375,520),pin(875,40)]
export const home=Object.freeze([-2.54,.435])
let model='p7',yaw=home[0],pitch=home[1],door=false,hatch=false
let geometry,project,paint,mesh,wires,interaction
const round=x=>Math.round(x*10)/10
function xy(p){const [x,y]=project(p);return {x:round(x),y:round(y)}}
function prepare(rebuild){
  if(rebuild){
    geometry=vehicleGeometry(model,door,hatch)
    wires=harness(geometry)
  }
  project=camera(yaw,pitch,model)
  for(const [i,p] of geometry.parts.entries())Object.assign(parts[i],xy(p))
  for(const [i,p] of geometry.modules.entries())Object.assign(modules[i],xy(p))
  // Order callouts by projected X so labels stay legible from either side.
  for(const list of [parts,modules]){
    const order=[...list].sort((a,b)=>a.y-b.y)
    for(const [row,set] of [order.slice(0,list.length/2),order.slice(list.length/2)].entries()){
      set.sort((a,b)=>a.x-b.x).forEach((a,i)=>{a.left=round((i+.5)*1000/set.length);a.top=row?518:42})
    }
  }
}
prepare(true)
export function sensorPoint(i,on){
  if(i!==1&&i!==3||on===(i===1?door:hatch))return parts[i]
  const pose=vehicleGeometry(model,i===1?on:door,i===3?on:hatch)
  return {...parts[i],...xy(pose.parts[i])}
}
export function lead({x,y,left,top}){
  return `M${left} ${top} V${top+(top<280?34:-34)} L${x} ${y}`
}
function cable(points,a,b){
  const via=points.slice(1,-1).map(xy)
  return 'M'+[a,...via,b].map(p=>p.x+' '+p.y).join(' L ')
}
export function signal(i,a=parts[i]){
  return cable(wires.inputs[i],a,modules[sensors[i].service])
}
export function delivery(from,to){
  if(from==='Charger')return signal(0)
  const src=from==='Driver'?4:vehicle.names.indexOf(from),dst=vehicle.names.indexOf(to)
  return cable(wires.between(src,dst),modules[src],modules[dst])
}
export function componentAt(e){
  return interaction?interaction.node(e):e.target.closest('[data-part],[data-module]')
}
const pathData=paths=>paths.map(row=>'M'+row.map(p=>project(p).map(round).join(' ')).join('L')).join('')
const layers=['paths','faces','detail']
function draw(group){
  const {key}=group
  const i=Number(key.at(-1)),part=key.startsWith('part'),board=key.startsWith('module')
  const title=board?hardware[i]+' · '+vehicle.names[i]:part?inputs[i]:''
  const attr=part?`data-part="${i}"`:board?`data-module="${i}"`:''
  const {x,y}=board?modules[i]:part?parts[i]:{}
  return `<g class="${board?'board':key}" ${attr} data-geometry="${key}">
    ${title?`<title>${title}</title>`:''}
    ${layers.map(layer=>group[layer].length?`<path class="geo-${layer}" d="${pathData(group[layer])}" vector-effect="non-scaling-stroke"/>`:'').join('')}
    ${title?`<circle cx="${x}" cy="${y}" r="17"/>`:''}
  </g>`
}
export function cutaway(){
  return `<canvas id="powertrain" aria-hidden="true"></canvas><canvas id="illumination" aria-hidden="true"></canvas><span hidden class="component-name" aria-hidden="true"></span><svg class="blueprint" viewBox="${viewBox}" preserveAspectRatio="none" role="img" aria-label="Rotatable electric vehicle cutaway. Illustrative hardware and software locations.">${geometry.groups.map(draw).join('')}</svg>`
}
function redraw(rebuild=false){
  prepare(rebuild)
  const root=document.getElementById('cutaway')
  if(paint){
    if(!mesh||rebuild)mesh=cutawayMesh(model,door,hatch)
    paint(mesh,project,!rebuild)
  }
  if(!root.classList.contains('solid-view'))for(const group of geometry.groups){
    const {key}=group
    const g=root.querySelector('[data-geometry="'+key+'"]')
    for(const layer of layers)if(group[layer].length)g.querySelector('.geo-'+layer).setAttribute('d',pathData(group[layer]))
    const circle=g.querySelector('circle')
    if(key.startsWith('module')||key.startsWith('part')){
      const p=(key.startsWith('module')?modules:parts)[Number(key.at(-1))]
      circle.setAttribute('cx',p.x)
      circle.setAttribute('cy',p.y)
    }
  }
  root.dispatchEvent(new Event('pose'))
}
export function panels(openDoor,openHatch){
  if(door===openDoor&&hatch===openHatch)return
  door=openDoor
  hatch=openHatch
  redraw(true)
}
export function setModel(id){
  if(!Object.hasOwn(dimensions,id))return
  model=id
  redraw(true)
}
export function orbit(root){
  interaction=components(root)
  paint=scenePainter(root,interaction?.show,rotationRenderer)
  let down,frame,dragged=false
  function rotate(x,y){
    yaw=x
    pitch=Math.max(.08,Math.min(Math.PI/2,y))
    if(!frame)frame=requestAnimationFrame(()=>{frame=null;redraw()})
  }
  root.onpointerdown=e=>{
    dragged=false
    if(e.button===0&&!down)down={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
  }
  root.onpointermove=e=>{
    if(!down)return interaction?.hover(e)
    if(down.id!==e.pointerId)return
    const dx=e.clientX-down.x,dy=e.clientY-down.y
    if(!down.drag&&Math.hypot(dx,dy)<5)return
    dragged=down.drag=true
    interaction?.hover(null)
    root.setPointerCapture(e.pointerId)
    rotate(down.yaw+dx*4/root.clientWidth,down.pitch+dy*2/root.clientHeight)
  }
  root.onpointercancel=root.onpointerup=root.onlostpointercapture=()=>{down=null}
  root.onpointerleave=()=>{interaction?.hover(null);if(!down?.drag)down=null}
  root.addEventListener('click',e=>{
    if(dragged){e.stopImmediatePropagation();dragged=false}
    else interaction?.hover(null)
  },true)
  root.addEventListener('pose',()=>interaction?.hover(null))
  root.onkeydown=e=>{
    const keys={ArrowLeft:[yaw-.16,pitch],ArrowRight:[yaw+.16,pitch],ArrowUp:[yaw,pitch+.14],ArrowDown:[yaw,pitch-.14],Home:home}
    if(Object.hasOwn(keys,e.key)){e.preventDefault();rotate(...keys[e.key])}
  }
  document.getElementById('homeView').onclick=()=>rotate(...home)
  document.getElementById('planView').onclick=()=>rotate(0,Math.PI/2)
}
