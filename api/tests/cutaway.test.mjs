import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cutawayMesh} from '../../web/drivetrain.mjs'
import {camera,dimensions,vehicleGeometry} from '../../web/wireframe.mjs'
import {renderCutaway} from '../../web/paint.mjs'
import {cutaway,home} from '../../web/cutaway.mjs'

test('both cutaways have complete finite surfaces and reusable drivetrains',()=>{
  assert.match(cutaway(),/<canvas id="powertrain"/)
  for(const model of Object.keys(dimensions)){
    const mesh=cutawayMesh(model)
    for(const {v,i,mats} of [mesh.solid,mesh.shell,mesh.lines]){
      assert.ok(v.length>0&&v.length%6===0&&v.every(Number.isFinite))
      assert.ok(i.length>0&&i.length%4===0)
      assert.ok(i.every((index,j)=>index<(j%4===3?mats.length:v.length/6)))
    }
    for(const mat of ['orange','rubber','spring','screen','alloy'])assert.ok(mesh.solid.mats.includes(mat))
    assert.ok(mesh.shell.mats.includes('glass'))
    const open=cutawayMesh(model,true,true)
    assert.equal(open.solid,mesh.solid)
    assert.notEqual(open.lines.v.length,mesh.lines.v.length)
  }
})

test('the initial camera separates each set of clickable controls on both cars',()=>{
  for(const model of Object.keys(dimensions)){
    const projection=camera(...home,model)
    for(const door of [true,false])for(const hatch of [true,false]){
      const {parts,modules}=vehicleGeometry(model,door,hatch)
      for(const anchors of [parts,modules]){
        const points=anchors.map(projection)
        for(const [i,[x,y]] of points.entries())for(const [j,[a,b]] of points.entries()){
          if(i!==j)assert.ok(Math.hypot(x-a,y-b)>30,model+' overlaps '+i+' and '+j)
        }
      }
    }
  }
})

test('the renderer keeps high voltage runs visible in both themes and the top view',()=>{
  for(const model of Object.keys(dimensions)){
    const mesh=cutawayMesh(model)
    for(const light of [false,true])for(const top of [false,true]){
      const projection=top?camera(0,Math.PI/2,model):camera(...home,model)
      const {width,height,data}=renderCutaway(mesh,projection,400,light,top)
      assert.equal(height,224)
      assert.equal(data.length,width*height*4)
      assert.deepEqual([...data.slice(0,4)],light?[245,246,247,255]:[22,23,25,255])
      let orange=0
      for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i]>1.5*data[i+1]&&data[i+2]<95)orange++
      assert.ok(orange>60,model+' lost its cable contrast')
    }
  }
})

test('rotation preserves the displayed pixel width with and without WebGL',async()=>{
  const {frameWidths}=await import('../../web/paint.mjs')
  for(const css of [355,520,768,960,1040])for(const ratio of [1,1.25,2,3]){
    const {full,software}=frameWidths(css,ratio)
    assert.ok(full>=Math.min(2080,Math.ceil(css*ratio)))
    assert.ok(software>=css)
    assert.ok(full>=software)
  }
})

test('WebGL geometry preserves every triangle, finish and pick ID from the offline renderer',async()=>{
  const {attributes}=await import('../../web/rotation.mjs')
  const {finishes}=await import('../../web/paint.mjs')
  for(const model of Object.keys(dimensions)){
    const mesh=cutawayMesh(model,true,true)
    for(const layer of [mesh.solid,mesh.loom,mesh.shell,mesh.lines]){
      const {indices,values,ids}=attributes(layer,finishes)
      assert.equal(indices.length,layer.i.length*.75)
      assert.ok(values.every(Number.isFinite))
      for(let k=0;k<indices.length;k++){
        const t=Math.floor(k/3),id=indices[k]
        assert.equal(id,layer.i[t*4+k%3])
        assert.equal(ids[id],layer.tags?.[t]??0)
        assert.equal(values[4*id],finishes[layer.mats[layer.i[t*4+3]]][0])
      }
    }
  }
})
