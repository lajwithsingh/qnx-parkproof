import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cutaway,parts,modules,viewBox,lead,sensorPoint,signal,percentX,percentY} from '../../web/cutaway.mjs'
import {camera,vehicleGeometry,dimensions} from '../../web/wireframe.mjs'
import {map} from '../../web/visuals.mjs'
import {vehicle} from '../../scenarios/demo/vehicle.mjs'
import {sensors} from '../core/sensors.mjs'

test('standalone dashboard includes the same cutaway without the old 3D assets',()=>{
  const html=readFileSync(process.env.PARKPROOF_BUILD_HTML||new URL('../../ParkProof.html',import.meta.url),'utf8')
  const {imports}=JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1])
  const source=Buffer.from(imports['parkproof/web/cutaway.mjs'].split(',')[1],'base64').toString()
  assert.ok(source.includes('function cutaway()'))
  assert.ok(html.includes('id="cutaway"'))
  assert.doesNotMatch(html,/id="mach-e"|\.glb|web\/(?:vehicle|vendor\/three)\.mjs/)
})

test('each virtual input and service has a unique visible location in the shared drawing',()=>{
  const svg=cutaway()
  assert.ok(svg.includes('viewBox="'+viewBox+'"'))
  assert.equal(parts.length,sensors.length)
  assert.equal(modules.length,vehicle.names.length)
  const positions=new Set()
  for(const [key,points] of [['part',parts],['module',modules]]){
    const indices=Array.from(svg.matchAll(new RegExp('data-'+key+'="(\\d+)"','g')),m=>Number(m[1])).sort()
    assert.deepEqual(indices,[...points.keys()])
    for(const p of points){
      assert.ok(p.x>0&&p.x<1000&&p.y>0&&p.y<560)
      positions.add([p.x,p.y].join(','))
      assert.ok(lead(p).startsWith('M'+p.left+' '+p.top+' '))
    }
  }
  assert.equal(positions.size,parts.length+modules.length)
})

test('sensor signals start at the component and end at its assigned service, including open panels',()=>{
  for(const [i,s] of sensors.entries()){
    const target=modules[s.service]
    for(const on of [false,true]){
      const p=sensorPoint(i,on)
      const path=signal(i,p)
      assert.ok(path.startsWith('M'+p.x+' '+p.y+' '))
      assert.ok(path.endsWith(' '+target.x+' '+target.y),s.name+' misses its service')
      assert.equal(p!==parts[i],on&&(i===1||i===3))
      if(p!==parts[i])assert.notEqual(lead(p),lead(parts[i]))
    }
  }
})

test('shutdown traffic stays anchored to the same hardware before and after diagnosis',()=>{
  const frame={commands:vehicle.names.map(service=>({service})),messages:[]}
  const blind=map(frame,null,12)
  assert.doesNotMatch(blind,/Stuck|drain|suspect/)
  const inferred=map(frame,null,12,{Display:'Still on',Cache:'Possibly on'})
  assert.match(inferred,/Replied drain/)
  assert.match(inferred,/Replied suspect/)
  const revealed=map(frame,['Display'],12)
  assert.match(revealed,/Stuck/)
  for(const [i,p] of modules.entries()){
    assert.ok(cutaway().split(`data-module="${i}"`)[1].split('</g>')[0].includes(`cx="${p.x}" cy="${p.y}"`))
    for(const markup of [blind,inferred,revealed]){
      assert.ok(markup.includes(`class="anchor" style="left:${percentX(p.x)};top:${percentY(p.y)}"`))
      assert.ok(markup.includes(`data-service="${i}" style="left:${percentX(p.left)};top:${percentY(p.top)}"`))
      assert.ok(markup.includes('d="'+lead(p)+'"'))
    }
  }
})

test('both EV wireframes retain all sensor and service anchors through a full orbit',()=>{
  for(const model of Object.keys(dimensions)){
    const body=vehicleGeometry(model,true,true)
    assert.equal(body.parts.length,8)
    assert.equal(body.modules.length,6)
    assert.equal(body.parts[0][0]>0,model==='p7')
    assert.ok(body.parts[6][2]<body.parts[2][2])
    assert.ok(body.parts[1][1]>dimensions[model].width/2)
    assert.ok(body.groups.flatMap(g=>[...g.paths,...g.faces,...g.detail].flat()).every(p=>p.length===3&&p.every(Number.isFinite)))
    for(let k=0;k<36;k++)for(const pitch of [.08,.5,1,Math.PI/2]){
      const project=camera(k*Math.PI/18,pitch,model)
      for(const anchor of [...body.modules,...body.parts]){
        const [x,y]=project(anchor)
        assert.ok(x>0&&x<1000&&y>0&&y<560,`${model} ${k} ${pitch} ${anchor} projects to ${x}, ${y}`)
      }
    }
  }
})

test('service diagram keeps functional sensors without any seat or trim meshes',()=>{
  for(const model of Object.keys(dimensions)){
    const {groups}=vehicleGeometry(model)
    const layer=key=>groups.find(g=>g.key===key)
    assert.deepEqual(groups.map(g=>g.key).filter(k=>!k.startsWith('part')&&!k.startsWith('module')),['shell','glass','wheels'])
    assert.equal(layer('part2').faces.length,0)
    assert.equal(layer('part2').detail.filter(p=>p.length>10).length,6)
    assert.equal(layer('part7').detail.length,2)
    for(const g of groups)assert.ok(g.paths.length+g.faces.length+g.detail.length>0)
  }
})
