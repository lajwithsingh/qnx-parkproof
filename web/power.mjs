import {profiles,electricalModel,totalMw} from '../api/core/electrical.mjs'
import {vehicle} from '../scenarios/demo/vehicle.mjs'
const $=id=>document.getElementById(id)
const presetTitle={reference:'Reference',mixed:'Mixed loads',noisy:'Noisy meter'}
const keyOf=p=>Object.keys(profiles).find(k=>JSON.stringify(profiles[k])===JSON.stringify(p))
export function powerLabel(profile=profiles.reference){
  return (presetTitle[keyOf(profile)]??'Custom')+' · '+totalMw(profile)/1000+' W · ±'+profile.errorMw+' mW'
}
export function editPower(current=profiles.reference,show,apply){
  show('Electrical model',`<form id="modelForm">
    <p>Set the draw of each active load in watts. Off loads draw zero unless stuck. These values are illustrative.</p>
    <label>Profile<select id="profileKey">
      <option value="reference">Reference · 6 W, exact meter</option>
      <option value="mixed">Mixed loads · 18 W, ±100 mW</option>
      <option value="noisy">Noisy meter · 18 W, ±500 mW</option>
      <option value="custom" disabled>Custom</option>
    </select></label>
    <div class="pair">${vehicle.names.map((s,i)=>`<label>${s} · W<input type="number" id="rate${i}" min="0.001" max="100" step="0.001" required></label>`).join('')}</div>
    <label>Meter error · ±mW<input type="number" id="errorMw" min="0" max="10000" step="1" required></label>
    <p>Each sample includes repeatable noise within this bound. Coverage checks every allowed error, including both endpoints.</p>
    <div class="between"><strong id="totalDraw"></strong><button class="primary">Apply model</button></div></form>`)
  const rates=vehicle.names.map((_,i)=>$('rate'+i))
  const error=$('errorMw'),preset=$('profileKey')
  function read(){
    return electricalModel({mw:rates.map(input=>Math.round(input.valueAsNumber*1000)),errorMw:error.valueAsNumber})
  }
  function refresh(){
    preset.value='custom'
    $('totalDraw').textContent='Check values'
    if(![...rates,error].every(el=>el.validity.valid))return
    const p=read()
    $('totalDraw').textContent=totalMw(p)/1000+' W total'
    preset.value=keyOf(p)??'custom'
  }
  function fill(p){
    rates.forEach((el,i)=>el.value=p.mw[i]/1000)
    error.value=p.errorMw
    refresh()
  }
  fill(current)
  preset.onchange=()=>fill(profiles[preset.value])
  for(const input of [...rates,error])input.oninput=refresh
  $('modelForm').onsubmit=ev=>{
    ev.preventDefault()
    const p=read()
    $('dialog').close()
    apply(keyOf(p)==='reference'?undefined:p)
  }
}
