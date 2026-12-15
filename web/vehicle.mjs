import * as T from './vendor/three.mjs'

// Mustang Mach-E by BadKarma™, CC BY 4.0. See assets/mach-e/CREDITS.md.
// The standalone build embeds the file, so opening it from disk needs no fetch.
export async function loadCar(){
  const data=document.getElementById('mach-e')
  if(data){
    const bytes=Uint8Array.from(atob(data.textContent),c=>c.charCodeAt(0))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return buildCar(await new Response(stream).arrayBuffer())
  }
  const response=await fetch('/web/assets/mach-e/mustang_mach-e.glb')
  if(!response.ok)throw Error('Vehicle unavailable')
  return buildCar(await response.arrayBuffer())
}

// Only the pinned asset's static, tightly packed GLB accessors are used.
// The exporter left the body in Z-up coordinates, with the wheelbase diagonal to the axes.
export function buildCar(buffer){
  const header=new DataView(buffer)
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2)throw Error('Invalid model')
  const size=header.getUint32(12,true)
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)))
  const binary=28+size
  function attribute(index){
    const a=gltf.accessors[index],v=gltf.bufferViews[a.bufferView]
    const width={VEC3:3,SCALAR:1}[a.type]
    const Type={5126:Float32Array,5125:Uint32Array}[a.componentType]
    if(!width||!Type||v.byteStride&&v.byteStride!==width*4)throw Error('Unexpected Mach-E layout')
    return new T.BufferAttribute(new Type(buffer,binary+(v.byteOffset||0)+(a.byteOffset||0),width*a.count).slice(),width)
  }
  const car=new T.Group()
  const materials=finishes()
  for(const mesh of gltf.meshes){
    const p=mesh.primitives[0]
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',attribute(p.attributes.POSITION))
    geometry.setAttribute('normal',attribute(p.attributes.NORMAL))
    geometry.setIndex(attribute(p.indices))
    const part=new T.Mesh(geometry,materials[p.material])
    part.name=gltf.materials[p.material].name
    part.userData.materialId=p.material
    car.add(part)
  }
  const heading=.9389, c=Math.cos(heading),s=Math.sin(heading)
  const align=new T.Matrix4().set(-c,-s,0,0, 0,0,1,0, -s,c,0,0, 0,0,0,1)
  for(const part of car.children)part.geometry.applyMatrix4(align)
  const bounds=new T.Box3().setFromObject(car)
  const center=bounds.getCenter(new T.Vector3())
  const scale=4.72/(bounds.max.x-bounds.min.x)
  for(const part of car.children){
    part.geometry.translate(-center.x,-bounds.min.y,-center.z)
    part.geometry.scale(scale,scale,scale)
  }
  // Reduce the projection of the lower front splitter.
  const aero=car.children[14].geometry.attributes.position
  for(let i=0;i<aero.count;i++){
    if(aero.getX(i)<-2.06&&aero.getY(i)<.16)aero.setX(i,-2.06+(aero.getX(i)+2.06)*.52)
  }
  detail(car,materials)
  glazing(car,materials)
  car.children.sort((a,b)=>Number(a.material.transparent)-Number(b.material.transparent))
  car.userData.bodyPaint=materials[20].uniforms.tint.value
  return car
}

function finishes(){
  // Shared studio reflection shader. Broad softboxes and narrow rims stay
  // fixed in world space while the viewer moves around the metal and glass.
  const finish=(base,shine,opacity=1)=>new T.ShaderMaterial({
    side:T.DoubleSide, transparent:opacity<1,
    uniforms:{tint:{value:new T.Color(base)},shine:{value:shine},opacity:{value:opacity}},
    vertexShader:`varying vec3 n,p;
      void main(){ n=normalize(mat3(modelMatrix)*normal);
      p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader:`varying vec3 n,p;
      uniform vec3 tint; uniform float shine; uniform float opacity;
      void main(){
        vec3 N=normalize(n), V=normalize(cameraPosition-p);
        if(dot(N,V)<0.) N=-N;
        vec3 R=reflect(-V,N);
        float f=pow(1.-max(dot(N,V),0.),3.);
        float top=max(0.,N.y);
        float strip=R.y+.22*R.x-.085*R.z;
        float soft=exp(-pow(abs(strip-.48)*3.4,2.));
        float key=exp(-pow(abs(strip-.59)*16.,2.));
        float rim=exp(-pow(abs(R.y-.16*R.z-.11)*32.,2.));
        float ground=smoothstep(.02,.81,p.y);
        float streak=exp(-pow(abs(strip+.035-.09*R.z)*21.,2.));
        float box=exp(-pow(abs(R.x+.37*R.z-.7)*6.,2.));
        float flank=exp(-pow(abs(strip+.16)*4.,2.));
        float light=.39+.18*top+.19*abs(N.z)+.12*max(0.,dot(N,normalize(vec3(-.66,.58,.47))));
        vec3 rgb=tint*(light+.095*soft+.078*R.y-.18*flank)*(.32+.68*ground);
        rgb+=vec3(.87,.93,1.)*shine*(.22*soft+.38*key+.36*rim+.31*f+.25*streak+.13*box)*(.38+.62*ground);
        gl_FragColor=vec4(rgb,opacity);
        #include <colorspace_fragment>
      }`
  })
  const trim=finish(0x191b20,.075), metal=finish(0x8c9296,.44), red=finish(0xc51c21,.11)
  const rim=finish(0x383a3c,.125)
  return [
    red,metal,trim,trim,finish(0x25272b,.13),
    finish(0xe9eef4,.44),trim,trim,trim,metal,
    trim,metal,trim,trim,finish(0x1c1e22,.088),
    trim,trim,red,finish(0x101721,.21,.65),finish(0x424348,.055),
    finish(0xf1f4f5,.68),rim,rim,rim,rim,
    finish(0x1f2023,.018),finish(0x74767c,.41),finish(0x424345,.13),
    finish(0xe9f7ff,.29),finish(0x101621,.17,.42)
  ]
}

// The source uses one material per wheel and groups aero trim together.
// Separate those surfaces for the studio view without changing the source GLB.
function detail(car,materials){
  const [red,chrome]=materials
  const trim=materials[12],glass=materials[18],paint=materials[20]
  const [rubber,alloy,discs,led,smoke]=materials.slice(25)
  for(const part of [...car.children]){
    const id=part.userData.materialId
    if(![4,5,12,13,14,15,16,18,20,21,22,23,24].includes(id))continue
    const geo=part.geometry, p=geo.attributes.position, indices=geo.index.array
    const groups=new Map()
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
      const y=(p.getY(a)+p.getY(b)+p.getY(c))/3
      const z=Math.abs((p.getZ(a)+p.getZ(b)+p.getZ(c))/3)
      let mat=part.material
      if(id===20&&z<.85&&z>.65&&Math.hypot(x-(x<0?-1.405:1.27),y-.32)<.415)mat=trim
      if(id>=21){
        const rear=id<=22
        const r=Math.hypot(x-(rear?1.27:-1.405),y-(rear ? .329 : .316))
        mat=r>(rear ? .252 : .241)?rubber:z<.875?discs:alloy
      }
      // Omit the large rear wing, its mounts and the front dive planes.
      // These are complete index ranges in the pinned GLB's aero primitive.
      if(id===13 || id===14&&(i<9954 || i>=12816&&i<14568 || i>=16395&&i<18147 ||
        i>=18447&&i<20259 || i>=21951&&i<23763))continue
      if(id===4&&i>=105165&&i<105699 || id===12&&i>=15036&&i<25248)continue
      if(id===16&&x>1.59&&y>1.14)continue
      if(id===4&&z>.76&&y>.24&&y<.56&&x>-.945&&x<1.02)mat=paint
      if(id===14&&x< -2.1&&y>.42&&z<.47)mat=trim
      if(id===5)mat=x>1.5&&z>.21?red:x< -1.53&&z>.32?led:chrome
      if(id===12&&x>1.72&&y>.765&&y<.917&&z>.23)mat=red
      if(id===18)mat=y<.8||x>1.72?smoke:glass
      if(!groups.has(mat))groups.set(mat,[])
      groups.get(mat).push(a,b,c)
    }
    car.remove(part)
    for(const [mat,index] of groups){
      const g=new T.BufferGeometry()
      // Compact split parts so hidden vertices neither affect framing nor cost shading time.
      const lookup=new Map(),pos=[],norm=[],n=geo.attributes.normal
      for(let i=0;i<index.length;i++){
        const v=index[i]
        if(!lookup.has(v)){
          lookup.set(v,lookup.size)
          pos.push(p.getX(v),p.getY(v),p.getZ(v))
          norm.push(n.getX(v),n.getY(v),n.getZ(v))
        }
        index[i]=lookup.get(v)
      }
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
      g.setIndex(index)
      const mesh=new T.Mesh(g,mat)
      mesh.userData.materialId=id
      mesh.name=part.name
      car.add(mesh)
    }
  }
}

// The track model has open side windows. Close the cabin for the parked view.
function glazing(car,materials){
  for(const side of [-1,1]){
    for(const [x,y] of [[-1.404,.316],[1.27,.329]]){
      const wheelWell=new T.Mesh(new T.RingGeometry(y-.045,y+.109,56,1,0,Math.PI),materials[14])
      wheelWell.position.set(x,y,side*.859)
      car.add(wheelWell)
    }
    const sections=[
      [-.78,.925,.955],[-.63,.922,1.05],[-.46,.923,1.169],[-.32,.929,1.23],
      [-.15,.93,1.276],[.13,.948,1.303],[.4,.963,1.299],[.69,.998,1.261],
      [.92,1.035,1.211],[1.1,1.07,1.153],[1.25,1.108,1.124]
    ]
    const pos=[],index=[]
    for(const [i,[x,base,top]] of sections.entries()){
      for(let j=0;j<=8;j++){
        const y=base+(top-base)*j/8
        const z=.737-.36*(y-.92)-.23*(y-.92)**2-.036*(x-.16)**2
        pos.push(x,y,z*side-.005)
        const k=i*9+j
        if(i&&j)index.push(k-10,k-1,k,k-10,k,k-9)
      }
    }
    const surface=new T.BufferGeometry()
    surface.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    surface.setIndex(index)
    surface.computeVertexNormals()
    car.add(new T.Mesh(surface,materials[18]))
  }
}
