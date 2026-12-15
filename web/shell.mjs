import {seq,spline} from './mesh.mjs'
import {dimensions} from './wireframe.mjs'

// A continuous loft through the bumper, fenders, cowl, pillars and tail.
// Each station controls the belt line and the narrower upper body.
export function bodyShell({grid,tube},model,door,hatch){
  const {length,width,height:H,base}=dimensions[model]
  const L=length/2,W=width/2,B=base/2,suv=model==='w6'
  const r=suv ? .36:.345,waist=suv ? .99:.91
  const stations=spline([
    [-L,.51,waist-.34,.47,waist-.285],
    [-L+.067,.728,waist-.275,.64,waist-.202],
    [-L+.24,.887,waist-.174,.708,waist-.137],
    [-B-.22,W-.012,waist-.092,.729,waist-.066],
    [-B,W,waist-.058,.742,waist-.058],
    [-1.09,W-.025,waist-.063,.784,waist-.014],
    [-.83,W-.031,waist-.053,.782,waist+.118],
    [-.37,W-.026,waist-.034,.711,H-.119],
    [-.06,W-.028,waist-.021,.692,H-.057],
    [.42,W-.029,waist-.008,.688,H-.044],
    ...(suv?[[1.22,W,waist+.021,.697,H-.064],[1.69,W,waist+.044,.694,H-.094],
      [1.914,W-.014,waist+.073,.71,H-.174],[2.08,W-.049,waist+.075,.727,waist+.319]]:
      [[.888,W-.011,waist+.012,.697,H-.082],[1.35,W,waist+.059,.699,H-.214],
      [1.765,W-.003,waist+.083,.72,waist+.135],[2.023,W-.02,waist+.081,.736,waist+.085]]),
    [L-.158,W-.075,waist+.058,.73,waist+.081],
    [L-.065,.768,waist+.025,.682,waist+.052],
    [L,.576,waist-.022,.539,waist+.008]
  ],8)
  const draw=(path,r=.0037,mat='seam')=>tube(mat,path,r,5)
  function section([x,w,b,u,h],s){
    const d=Math.abs(Math.abs(x)-B),radius=r+.052
    const bottom=d<=radius?r+Math.sqrt(radius*radius-d*d):
      Math.max(.184+.104*Math.max(0,Math.abs(x)-B),r-2.7*(d-radius))
    const f=(k,v)=>[x,s*(w+k),bottom+(b-bottom)*v]
    return [f(-.044,0),f(-.009,.061),f(-.002,.175),f(-.014,.55),f(.002,.853),f(0,.957),
      f(-.014,1),[x,s*(w*.79+u*.21-.021),b+(h-b)*.31],
      [x,s*(w*.22+u*.78),b+(h-b)*.89],[x,s*u,h]]
  }
  const roof=stations.map(([x,,,u,h])=>seq(21,i=>{
    const v=i/10-1
    return [x,v*u,h+.043*(1-v*v)]
  }))
  grid('glass',roof)
  const ix=x=>stations.findIndex(([a])=>a>=x)
  const cowl=ix(-1.09),front=ix(-.265),back=ix(suv?1.686:.996),deck=ix(suv?2.08:1.765)
  for(const i of [cowl,front,back,deck])draw(roof[i])
  for(const s of [-1,1]){
    const rows=stations.map(p=>section(p,s))
    const line=(k,a=0,b=rows.length-1)=>rows.slice(a,b+1).map(row=>row[k])
    grid('pearl',rows.map(row=>row.slice(0,7)))
    grid('glass',rows.map(row=>row.slice(6)))
    draw(line(0),.006,'trim')
    draw(line(1),.003)
    draw(line(6),.0046)
    draw(line(9),.005,'trim')
    // A rounded daylight opening makes the profile readable over the pack.
    const window=[]
    const last=ix(suv?1.774:1.55)
    for(let j=cowl+4;j<=last;j++){
      const [x,w,b,u,h]=stations[j]
      const t=Math.min(.8,Math.max(.1,(h-b-.055)/Math.max(.05,h-b)))
      window.push([x,s*(w-.017+(u-w)*t),b+(h-b)*t])
    }
    const bottom=line(6,cowl+4,last).map(([x,y,z])=>[x,y-s*.021,z+.024])
    draw(spline([...window,...bottom.reverse(),window[0]],2),.005,'trim')
    for(const x of [.196,.25,suv?1.174:1.04]){
      const j=ix(x)
      draw([window[j-cowl-4],rows[j][7],rows[j][6]],.0037,'trim')
    }
    draw(line(4,ix(-B+.4),ix(B-.47)),.0024)
    // Door perimeter and the two window dividers. Only the driver's
    // latch edge swings outward with the simulated door contact.
    for(const x of [-.91,.245,B-.42]){
      const row=rows[ix(x)],offset=door&&s>0&&x===.245 ? .143:0
      const upper=rows[ix(x+(x<0?.568:x>1?.31:0))]
      draw(spline([...row.slice(0,7).filter((_,i)=>i!==1&&i!==5),upper[8],upper[9]].map(([a,b,c])=>[a,b+offset,c])),.003)
    }
    for(const x of [.12,B-.54])draw(line(5,ix(x-.071),ix(x+.065)),.009,'seam')
    for(const n of [-1,1]){
      const i=ix(n*B-.47),j=ix(n*B+.47)
      draw(line(1,i,j).map(([a,b,c])=>[a,b,c+.021]),.003)
    }
    const tail=rows.slice(ix(L-.466)).map(row=>row[4])
    draw(tail,.012,'tail')
    draw(tail.slice(2).map(([x,y,z])=>[x,y,z-.044]),.004,'trim')
    draw(spline([rows[ix(L-.13)][3],rows[ix(L-.33)][3],rows[ix(L-.425)][2]]),.005)
    draw(spline([rows[ix(-L+.1)][4],rows[ix(-L+.295)][4],rows[ix(-L+.43)][5]]),.005,'trim')
    draw(rows.slice(0,ix(-L+.467)).map(row=>row[5]),.009,'lamp')
    if(hatch)draw(spline([rows[deck][9],[L-.15,s*.592,waist+.23],[L-.094,0,waist+.165]]),.008,'trim')
  }
  for(const i of [0,stations.length-1]){
    const end=stations[i],sign=Math.sign(end[0])
    const edge=section(end,1)
    const cross=edge.map(([x,y,z],k)=>seq(21,j=>{
      const t=j/10-1
      return [x+sign*(1-t*t)*Math.min(k,9-k)*.009,y*t,z+.043*(1-t*t)*k/9]
    }))
    grid('pearl',cross)
    draw(cross[0],.006)
    draw(cross[2],.004)
    draw(cross[i?4:5],.008,i?'tail':'lamp')
    draw(cross[9],.005)
    if(i){
      draw(spline([[-.417,.683],[-.28,.567],[.28,.567],[.417,.683]].map(([y,z])=>[L+.04,y,z])),.005,'trim')
      draw(spline([[-.572,.31],[-.34,.365],[.34,.365],[.572,.31]].map(([y,z])=>[L+.024,y,z])),.004,'trim')
    }
  }
}
