// Software triangle renderer for embedded browsers with WebGL disabled.
// Vertices and normals are in world space. Perspective depth is tested per pixel.
import {Matrix4,Vector3} from './vendor/three.mjs'
const clamp=v=>Math.min(255,Math.round(255*Math.sqrt(Math.max(0,v))))
export function softwareRenderer(canvas,car){
  const ctx=canvas.getContext('2d')
  const parts=[]
  car.updateMatrixWorld(true)
  for(const mesh of car.children){
    const {position,normal}=mesh.geometry.attributes
    const vertices=[],normals=[]
    for(let i=0;i<position.count;i++){
      vertices.push(new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld))
      normals.push(new Vector3().fromBufferAttribute(normal,i).transformDirection(mesh.matrixWorld))
    }
    const mat=mesh.material
    parts.push({vertices,normals,indices:mesh.geometry.index.array,
      opacity:mat.uniforms.opacity.value,color:mat.color||mat.uniforms.tint.value,shine:mat.uniforms?.shine.value,
      projected:new Float32Array(position.count*6)})
  }
  let image,depth
  function setSize(w,h,fast=false){
    const ratio=fast?Math.min(1,790/w):Math.min(2.55,2100/w)
    if(image&&image.width===Math.round(w*ratio)&&image.height===Math.round(h*ratio))return
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    image=ctx.createImageData(canvas.width,canvas.height)
    depth=new Float32Array(image.width*image.height)
  }
  function render(scene,camera){
    if(!image)return
    camera.updateMatrixWorld()
    const m=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements
    const {width:w,height:h,data}=image
    data.fill(0);depth.fill(0)
    const eye=camera.position
    for(const {vertices,normals,indices,color,shine,opacity,projected:v} of parts){
      for(let j=0;j<vertices.length;j++){
        const {x,y,z}=vertices[j],k=j*6
        const iz=1/(m[3]*x+m[7]*y+m[11]*z+m[15])
        v[k]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])*iz)*w*.5
        v[k+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*iz)*h*.5
        v[k+2]=iz
        let light=1,bounce=0
        if(shine!==undefined){
          let {x:a,y:b,z:c}=normals[j]
          const u=eye.x-x,t=eye.y-y,s=eye.z-z,len=Math.sqrt(u*u+t*t+s*s)
          let d=(u*a+t*b+s*c)/len
          if(d<0){a=-a;b=-b;c=-c;d=-d}
          const rx=2*d*a-u/len,ry=2*d*b-t/len,rz=2*d*c-s/len
          const strip=ry+.22*rx-.085*rz
          const soft=Math.exp(-(((strip-.48)*3.4)**2))
          const key=Math.exp(-(((strip-.59)*16)**2))
          const rim=Math.exp(-(((ry-.16*rz-.11)*32)**2))
          const ground=Math.min(1,Math.max(.05,y/.81))
          const streak=Math.exp(-(((strip+.035-.09*rz)*21)**2))
          const box=Math.exp(-(((rx+.37*rz-.7)*6)**2))
          const flank=Math.exp(-(((strip+.16)*4)**2))
          light=(.39+.18*Math.max(0,b)+.19*Math.abs(c)+.12*Math.max(0,-.66*a+.58*b+.47*c)+.095*soft+.078*ry-.18*flank)*(.32+.68*ground)
          bounce=shine*(.22*soft+.38*key+.36*rim+.31*(1-d)**3+.25*streak+.13*box)*(.38+.62*ground)
        }
        v[k+3]=clamp(color.r*light+.87*bounce)
        v[k+4]=clamp(color.g*light+.93*bounce)
        v[k+5]=clamp(color.b*light+bounce)
      }
      for(let i=0;i<indices.length;i+=3){
        const a=6*indices[i],b=6*indices[i+1],c=6*indices[i+2]
        const ax=v[a],ay=v[a+1],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1]
        const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if(Math.abs(det)<1e-6)continue
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx))
        const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy))
        const du=(cy-ay)/det,dv=(ay-by)/det
        for(let y=y0;y<=y1;y++){
          let u=(x0-ax)*du-(y-ay)*(cx-ax)/det,t=(x0-ax)*dv+(y-ay)*(bx-ax)/det
          for(let x=x0;x<=x1;x++,u+=du,t+=dv){
            const r=1-u-t
            if(u<0||t<0||r<0)continue
            const z=r*v[a+2]+u*v[b+2]+t*v[c+2],idx=y*w+x
            if(z<=depth[idx])continue
            depth[idx]=z
            const offset=idx*4
            const alpha=data[offset+3]?opacity:1
            for(let f=0;f<3;f++){
              const col=v[a+3+f]*r+v[b+3+f]*u+v[c+3+f]*t
              data[offset+f]=col*alpha+data[offset+f]*(1-alpha)
            }
            data[offset+3]=255
          }
        }
      }
    }
    ctx.putImageData(image,0,0)
  }
  return {setSize,render}
}
