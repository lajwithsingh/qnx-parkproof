import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {highlightPixels,pickComponent} from '../../web/components.mjs'
import {renderCutaway} from '../../web/paint.mjs'
import {cutawayMesh} from '../../web/drivetrain.mjs'
import {camera,dimensions,vehicleGeometry} from '../../web/wireframe.mjs'
import {inputID,serviceID} from '../../web/mesh.mjs'
import {harness} from '../../web/harness.mjs'
import {home,delivery,modules,signal} from '../../web/cutaway.mjs'
import {sensors} from '../core/sensors.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'

test('all 14 assemblies have visible, clickable surfaces in the home and top views',()=>{
  for(const model of Object.keys(dimensions)){
    const mesh=cutawayMesh(model)
    for(const layer of [mesh.solid,mesh.loom])assert.equal(layer.tags.length,layer.i.length/4)
    for(const pose of [home,[0,Math.PI/2]]){
      const frame=renderCutaway(mesh,camera(...pose,model),480,false,true)
      const out=new Uint8ClampedArray(frame.data.length)
      const states=[]
      for(let id=1;id<=serviceID(5);id++){
        const k=frame.pick.indexOf(id)
        assert.notEqual(k,-1,model+' missing component '+id)
        const x=k%frame.width,y=Math.floor(k/frame.width)
        assert.equal(pickComponent(frame,x,y,4),id)
        assert.equal(pickComponent(frame,x,y,0,true),id>=serviceID(0)?id:0)
      }
      states[inputID(6)]='hover'
      highlightPixels(frame,states,out)
      for(let k=0;k<frame.pick.length;k++)assert.equal(out[k*4+3]>0,frame.pick[k]===inputID(6))
      highlightPixels(frame,[],out)
      assert.ok(out.every(n=>n===0))
    }
  }
})

test('harness connects each sensor and shutdown delivery to its actual endpoints',()=>{
  for(const model of Object.keys(dimensions))for(const open of [true,false]){
    const geometry=vehicleGeometry(model,open,open),routes=harness(geometry)
    for(const [i,sensor] of sensors.entries()){
      const path=routes.inputs[i]
      assert.deepEqual(path[0],geometry.parts[i])
      assert.deepEqual(path.at(-1),geometry.modules[sensor.service])
      assert.ok(path.flat().every(Number.isFinite))
      assert.ok(path.length>3)
    }
    for(const path of routes.cables)assert.ok(path.flat().every(Number.isFinite))
  }
  const names=vehicle.names
  const routes=[...Object.values(vehicle.routes).flat(),...vehicle.common,vehicle.regression]
  for(const [src,,dst] of routes){
    const path=delivery(src,dst)
    const a=modules[names.indexOf(src)],b=modules[names.indexOf(dst)]
    assert.ok(path.startsWith('M'+a.x+' '+a.y+' L '))
    assert.ok(path.endsWith(' '+b.x+' '+b.y))
    assert.doesNotMatch(path,/NaN|undefined/)
  }
  assert.equal(delivery('Charger','Charge'),signal(0))
  assert.equal(delivery('Driver','AppSync'),delivery('Display','AppSync'))
})

test('offline dashboard includes the new mark, wire animation and component picking',()=>{
  const html=readFileSync(process.env.PARKPROOF_BUILD_HTML||new URL('../../ParkProof.html',import.meta.url),'utf8')
  assert.match(html,/class="monogram"/)
  assert.doesNotMatch(html,/localTime|class="sensorPin"[^>]*:before/)
  assert.match(html,/class="pulse"/)
  const {imports}=JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1])
  for(const name of ['components','harness','paint'])assert.ok(imports['parkproof/web/'+name+'.mjs'])
})

test('the picker renders both car models in the current theme without moving sensor anchors',async()=>{
  const {vehiclePreview}=await import('../../web/vehicles.mjs')
  const original=structuredClone(modules)
  for(const light of [false,true]){
    const p7=vehiclePreview('p7',light),w6=vehiclePreview('w6',light)
    assert.equal(p7.width,500)
    assert.equal(p7.data[0],light?245:22)
    assert.equal(p7,vehiclePreview('p7',light))
    assert.ok(p7.data.some((v,i)=>v!==w6.data[i]))
  }
  assert.deepEqual(modules,original)
})
