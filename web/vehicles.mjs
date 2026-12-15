import {setModel} from './cutaway.mjs'
import {cutawayMesh} from './drivetrain.mjs'
import {camera} from './wireframe.mjs'
import {renderCutaway} from './paint.mjs'

// Vehicle choice changes artwork only. Neither preview mutates the live pose.
const models=[
  {
    id:'p7',name:'XPeng P7',body:'Sports sedan',
    use:'BlackBerry QNX and Desay SV collaborated on the P7’s IPU-03 driving controller.',
    source:'https://www.prnewswire.com/news-releases/blackberry-teams-up-with-desay-sv-automotive-to-enable-an-intelligent-and-safe-driving-experience-for-the-new-xpeng-p7---a-leading-level-3-autonomous-ev-301116230.html',
  },
  {
    id:'w6',name:'WM Motor W6',body:'Electric SUV',
    use:'WM Motor selected QNX Neutrino RTOS and QNX Hypervisor for its W6 SUV.',
    source:'https://www.prnewswire.com/news-releases/wm-motor-chooses-blackberry-qnx-to-power-its-w6-all-electric-suv-301286294.html',
  }
]
const previews=new Map()
export function vehiclePreview(id,light){
  const key=id+'-'+light
  // Show more of the side profile so the sedan's fastback and the SUV's
  // extended roofline stay distinct even at the size of the header.
  if(!previews.has(key)){
    const {data,width,height}=renderCutaway(cutawayMesh(id),camera(-2.82,.25,id),500,light)
    previews.set(key,{data,width,height})
  }
  return previews.get(key)
}
function thumbnail(model){
  return `<canvas width="500" height="280" data-preview="${model.id}" aria-hidden="true"></canvas>`
}
function drawPreviews(){
  const light=document.documentElement.dataset.theme==='light'
  for(const canvas of document.querySelectorAll('[data-preview]')){
    const context=canvas.getContext('2d')
    if(!context)continue
    const {data,width,height}=vehiclePreview(canvas.dataset.preview,light)
    context.putImageData(new ImageData(data,width,height),0,0)
  }
}
export function vehiclePicker(show){
  const button=document.getElementById('chooseCar')
  let selected
  function choose(model){
    selected=model
    setModel(model.id)
    button.innerHTML=thumbnail(model)+'<span>'+model.name+'</span><span aria-hidden="true">⌄</span>'
    drawPreviews()
    button.setAttribute('aria-label','Choose vehicle · '+model.name)
    try{localStorage.setItem('parkproof-car',model.id)}catch{}
  }
  let id
  try{id=localStorage.getItem('parkproof-car')}catch{}
  choose(models.find(m=>m.id===id)??models[0])
  new MutationObserver(drawPreviews).observe(document.documentElement,{attributeFilter:['data-theme']})
  button.onclick=()=>{
    show('Choose a vehicle',`<p>Both cutaways run the same experiment. Outer dimensions follow published specifications. Internal components and wiring are illustrative.</p>
      <div class="vehicles">${models.map(m=>`<article>
        <button data-car="${m.id}" aria-pressed="${selected===m}">${thumbnail(m)}<strong>${m.name}</strong><small>${m.body}</small></button>
        <p>${m.use} <a href="${m.source}" target="_blank" rel="noopener noreferrer">BlackBerry announcement</a></p>
      </article>`).join('')}</div>`)
    drawPreviews()
    for(const b of document.querySelectorAll('[data-car]'))b.onclick=()=>{
      choose(models.find(m=>m.id===b.dataset.car))
      document.getElementById('dialog').close()
    }
  }
}
