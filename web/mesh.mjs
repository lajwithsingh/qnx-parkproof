// Indexed surfaces in vehicle coordinates (metres, Z up). The renderer uses
// the same axes and projection as the interactive sensor diagram.
export const circle=Math.PI*2
export const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
export const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>add(a,b,-1)
const unit=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d)}
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
function basis(axis){
  const u=unit(cross(axis,Math.abs(axis[2])>.95?[0,1,0]:[0,0,1]))
  return [u,cross(axis,u)]
}
export function spline(pts,n=5){
  const result=[]
  for(let i=0;i<pts.length-1;i++){
    const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[i+1],d=pts[Math.min(pts.length-1,i+2)]
    for(let j=0;j<n;j++){
      const t=j/n
      result.push(b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))))
    }
  }
  return [...result,pts.at(-1)]
}

export function builder(){
  const layers={solid:{v:[],i:[]},shell:{v:[],i:[]},lines:{v:[],i:[]}}
  // Store the component ID in parallel with triangle indices. ID zero is
  // passive hardware. Positive IDs refer to a sensor or service assembly.
  let current=0
  const tags=[]
  function target(id=0){current=id}
  function grid(material,rows,wrap=false){
    const layer=material==='glass'||material==='pearl'?layers.shell:
      ['seam','trim','lamp','tail'].includes(material)?layers.lines:layers.solid
    const {v,i}=layer,n=rows.length,m=rows[0].length,offset=v.length/6
    for(let a=0;a<n;a++)for(let b=0;b<m;b++){
      const next=rows[Math.min(n-1,a+1)],prev=rows[Math.max(0,a-1)]
      const row=rows[a],r=row[wrap?(b+1)%m:Math.min(b+1,m-1)],l=row[wrap?(b+m-1)%m:Math.max(0,b-1)]
      const normal=unit(cross(sub(r,l),sub(next[b],prev[b])))
      v.push(...row[b],...normal)
      if(a===n-1||(!wrap&&b===m-1))continue
      const p=offset+a*m+b,q=offset+a*m+(b+1)%m
      i.push(p,q,p+m,material,q,q+m,p+m,material)
      if(layer===layers.solid)tags.push(current,current)
    }
  }
  function lathe(material,origin,axis,profile,n=32){
    const [u,v]=basis(axis)
    const rim=seq(n,i=>add(u.map(x=>x*Math.cos(circle*i/n)),v,Math.sin(circle*i/n)))
    grid(material,profile.map(([h,r])=>rim.map(vec=>add(add(origin,axis,h),vec,r))),true)
  }
  function rod(mat,a,b,r,n=12){
    const axis=sub(b,a),d=Math.hypot(...axis)
    if(d<.0001)return
    const bevel=Math.min(r*.12,d*.18)
    lathe(mat,a,unit(axis),[[0,.00001],[0,r-bevel],[bevel,r],[d-bevel,r],[d,r-bevel],[d,.00001]],n)
  }
  function tube(mat,points,r,n=7){
    let last
    grid(mat,points.map((point,j)=>{
      const axis=unit(sub(points[Math.min(points.length-1,j+1)],points[Math.max(0,j-1)]))
      const u=last?unit(cross(cross(axis,last),axis)):basis(axis)[0],v=cross(axis,u)
      last=u
      return seq(n,i=>add(add(point,u,r*Math.cos(i*circle/n)),v,r*Math.sin(i*circle/n)))
    }),true)
  }
  function panel(mat,points){
    grid(mat,[[points[0],points[1]],[points[3],points[2]]])
  }
  function block(mat,[x,y,z],[l,w,h],radius=.015){
    const r=Math.min(radius,l*.45,w*.45,h*.45),a=l/2,b=w/2,c=h/2
    function corners(d,t){
      return [[a-d,b-d],[-a+d,b-d],[-a+d,-b+d],[a-d,-b+d]].flatMap(([p,q],j)=>
        [0,.5,1].map(u=>[x+p+(d-t)*Math.cos((j+u)*Math.PI/2),y+q+(d-t)*Math.sin((j+u)*Math.PI/2)]))
    }
    const ring=(height,inset)=>corners(r,inset).map(([u,v])=>[u,v,z+height])
    const bevel=r*.65
    grid(mat,[ring(-c,bevel),ring(-c+.25*bevel,bevel*.3),ring(-c+bevel,0),ring(c-bevel,0),
      ring(c-bevel*.25,bevel*.3),ring(c,bevel)],true)
    for(const s of [-1,1]){
      const rim=ring(s*c,bevel)
      grid(mat,[rim,rim.map(([u,v])=>[x+(u-x)*.0001,y+(v-y)*.0001,z+s*c])],true)
    }
  }
  function finish(){
    for(const layer of Object.values(layers)){
      const mats=[...new Set(layer.i.filter((_,i)=>i%4===3))]
      const map=new Map(mats.map((k,j)=>[k,j]))
      for(let i=3;i<layer.i.length;i+=4)layer.i[i]=map.get(layer.i[i])
      layer.v=Float32Array.from(layer.v)
      layer.i=Uint32Array.from(layer.i)
      layer.mats=mats
    }
    layers.solid.tags=Uint8Array.from(tags)
    return layers
  }
  return {target,grid,rod,lathe,tube,block,panel,finish}
}

export const inputID=i=>i+1
export const serviceID=i=>i+9
