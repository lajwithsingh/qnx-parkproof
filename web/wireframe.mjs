// Orthographic service drawing. All coordinates in metres, X towards the
// rear, Y towards the driver, Z above the road. Hardware is representative.
export const dimensions={
  p7:{length:4.888,width:1.896,height:1.45,base:2.998},
  w6:{length:4.620,width:1.847,height:1.730,base:2.715}
}
export const hardware=['Onboard charger','Body controller','Infotainment unit','Rear controller','Center display','Roof antenna']
export const inputs=['Charge inlet','Door switch','Occupancy sensor','Hatch switch','Key fob','Phone','Battery pack','Tire pressure sensor']
const tau=Math.PI*2
const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const arc=(n,fn,start=0,end=tau)=>series(n+1,i=>fn(start+(end-start)*i/n))
const loop=points=>[...points,points[0]]
const flat=(xy,z)=>xy.map(([x,y])=>[x,y,z])
const ring=(x,y,z,r)=>arc(18,t=>[x+r*Math.cos(t),y+r*Math.sin(t),z])
function rounded(l,w,r){
  return series(4,i=>{
    const a=i*tau/4,b=a+tau/4
    const x=Math.sign(Math.cos(a+.7))*(l/2-r),y=Math.sign(Math.sin(a+.7))*(w/2-r)
    return arc(4,t=>[x+r*Math.cos(t),y+r*Math.sin(t)],a,b)
  }).flat()
}
const shift=(xy,x,y,z)=>xy.map(([u,v])=>[x+u,y+v,z])
const lid=(x,y,z,l,w,r)=>loop(shift(rounded(l,w,r),x,y,z))
// Open contour and one opaque front surface keep internal details readable.
function housing(x,y,z,outline,depth){
  const top=shift(outline,x,y,z),base=shift(outline,x,y,z-depth)
  return {faces:[loop(top)],paths:[loop(base),...base.flatMap((p,i)=>i%5?[]:[[p,top[i]]])],detail:[]}
}
function tire(x,y,r){
  const rim=(dy,radius)=>arc(36,t=>[x+radius*Math.cos(t),y+dy,r+radius*Math.sin(t)])
  const side=Math.sign(y)
  return [rim(-.11*side,r),rim(.11*side,r),rim(.11*side,r*.72),rim(.108*side,r*.16),
    ...series(8,i=>[.11,-.11].map(d=>[x+r*Math.cos(i*tau/8),y+d,r+r*Math.sin(i*tau/8)]))]
}
function battery(base){
  const l=(base-.76)/2
  const tray=[[-l+.12,-.735],[l-.17,-.735],[l,-.56],[l,-.22],[l+.078,-.14],[l+.078,.14],[l,.22],[l,.56],[l-.17,.735],[-l+.12,.735],[-l,.61],[-l,-.61]]
  const pack=housing(0,0,.32,tray,.154)
  pack.detail.push(loop(flat(tray.map(([x,y])=>[x*.976,y*.956]),.326)))
  const pitch=(2*l-.25)/6
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const x=-l+.125+(i+.5)*pitch
      pack.detail.push(lid(x,side*.35,.33,pitch-.024,.56,.032))
    }
    pack.detail.push([[-l+.09,side*.035,.336],[l-.035,side*.035,.336]])
    for(const p of [-1,1])pack.detail.push(ring((l-.05)*p,.506*side,.33,.017))
  }
  return pack
}
// Three distinct connector and cooling layouts for the charging unit,
// cabin electronics and rear I/O. No generic box meshes.
function charger(x){
  const body=housing(x,0,.65,[[-.18,-.24],[.125,-.24],[.18,-.185],[.18,.185],[.125,.24],[-.18,.24],[-.205,.168],[-.205,-.168]],.128)
  body.detail.push(...series(6,i=>[[x-.136,-.155+i*.062,.657],[x+.07,-.155+i*.062,.657]]))
  for(const k of [-1,1])body.detail.push(ring(x+.125,.125*k,.66,.032),ring(x+.125,.125*k,.66,.017))
  return body
}
function controller([x,y,z],type){
  const length=type===2 ? .296:.222,w=type===3 ? .122:.17
  const body=housing(x,y,z,rounded(length,w,.028),.048)
  const ports=type===3?2:3
  body.detail.push(...series(ports,i=>lid(x+(i-(ports-1)/2)*.063,y+w/2,z+.004,.047,.044,.007)))
  if(type===2){
    body.detail.push(...series(5,i=>[[x-.105,y-.058+i*.02,z+.003],[x+.104,y-.058+i*.02,z+.003]]))
  }else{
    body.detail.push(lid(x-.022,y-.014,z+.005,.066,.056,.006),
      [[x+.011,y-.014,z+.004],[x+.05,y-.014,z+.004],[x+.05,y+.034,z+.004]])
  }
  return body
}
function display(z,w){
  const screen=(width,h,depth)=>loop(rounded(width,h,.018).map(([u,v])=>[-.627+depth-.44*v,u,z+v]))
  return {paths:[screen(w,.204,-.022),[[-.69,0,z-.17],[-.68,0,z]]],
    faces:[screen(w,.204,0)],detail:[screen(w-.028,.174,.002)]}
}
function antenna(x,h){
  const rim=lid(x,0,h,.258,.094,.045),tip=[x+.062,0,h+.076]
  return {paths:[rim],faces:[loop([[x-.12,0,h],tip,[x+.1,.036,h]])],
    detail:[[[x+.1,-.036,h],tip]]}
}
function inlet(x,y,z){
  const socket=(a,b,r)=>arc(28,t=>[x+a+Math.cos(t)*r,y-.004,z+b+Math.sin(t)*r])
  return {faces:[loop(rounded(.205,.216,.069).map(([a,b])=>[x+a,y,z+b]))],
    detail:[socket(0,.02,.069),...series(5,i=>socket(.04*Math.cos(i*tau/5),.02+.04*Math.sin(i*tau/5),.011)),
      socket(-.026,-.069,.016),socket(.026,-.069,.016)]}
}
function contact([x,y,z],open){
  const arm=[x+.11,y+(open ? .08:0),z+(open ? .075:.022)]
  return {faces:[ring(x,y,z,.042)],detail:[ring(x,y,z+.004,.019),[[x,y,z],arm],ring(...arm,.016)]}
}
function occupancy(x,y,z){
  const pads=[]
  for(const side of [-1,1]){
    const a=x+side*.072
    pads.push([[a,y-.09,z],[a,y+.09,z],[x,y+.09,z]],...[-1,0,1].map(j=>ring(a,y+.09*j,z,.028)))
  }
  return {detail:[...pads,[[x,y+.09,z],[x,y+.17,z]]]}
}

export function vehicleGeometry(model,door=false,hatch=false){
  const {length,width,height,base}=dimensions[model]
  const suv=model==='w6',L=length/2,W=width/2,B=base/2,r=suv ? .36:.345
  const waist=suv ? .99:.91,roof=height-.04,dash=-.86
  const groups=[],parts=[],modules=[]
  const add=(key,{paths=[],faces=[],detail=[]})=>groups.push({key,paths,faces,detail})
  function part(i,xyz,shape){parts[i]=xyz;add('part'+i,shape)}
  function service(i,xyz,shape){modules[i]=xyz;add('module'+i,shape)}

  // A few body datums give orientation. No upholstery, doors or cabin trim.
  const shell=[],roofline=[],wheels=[]
  const contour=(z,scale,n)=>{
    const power=v=>Math.sign(v)*Math.pow(Math.abs(v),2/n)
    return arc(112,t=>[L*scale*power(Math.cos(t)),W*scale*power(Math.sin(t)),z+.058*Math.cos(t)])
  }
  shell.push(contour(waist-.12,1,suv?6.4:4.1))
  const nose=suv?-.56:-.36,back=suv?1.36:.78
  const span=(x,w,z)=>arc(16,t=>[x,W*t*w,z+.038*(1-t*t)],-1,1)
  for(const side of [-1,1]){
    const y=side*W
    const pt=(x,z,w=1)=>[x,y*w,z]
    for(const axle of [-B,B]){
      wheels.push(...tire(axle,side*(W-.125),r))
      shell.push(arc(20,t=>pt(axle+Math.cos(t)*(r+.055),r+Math.sin(t)*(r+.055)),0,Math.PI))
    }
    shell.push([pt(-B+r+.055,r),pt(-B+r+.095,.205),pt(B-r-.095,.205),pt(B-r-.055,r)],
      [pt(-B-r-.055,r),pt(-L+.19,.265,.82),pt(-L+.04,.49,.57),pt(-L+.085,waist-.18,.51)],
      [pt(B+r+.055,r),pt(L-.17,.275,.86),pt(L-.046,.52,.71),pt(L-.044,waist-.07,.55)])
    shell.push([pt(-L+.07,waist-.18,.49),pt(-B,waist-.088,.68),pt(-1.14,waist-.07,.935)],
      [pt(-L+.045,.565,.55),pt(-L+.146,.602,.78),pt(-L+.32,.635,.87)],
      [pt(L-.085,.665,.59),pt(L-.145,.72,.77),pt(L-.325,.74,.895)])
    roofline.push([pt(-1.14,waist-.07,.935),pt(nose-.085,roof-.095,.8),pt(nose,roof-.04,.765),pt(.04,roof,.75),pt(back,roof-.035,.76),pt(back+.14,roof-.10,.785),pt(suv?1.95:1.7,waist,.86)])
  }
  shell.push(span(-L+.04,.57,.49),span(L-.046,.71,.52))
  roofline.push(span(-1.14,.935,waist-.07),span(nose,.765,roof-.04),span(back,.76,roof-.035))
  add('shell',{paths:shell})
  add('glass',{paths:roofline})
  add('wheels',{paths:wheels})
  part(6,[-.38,-.73,.314],battery(base))
  const z=suv ? .55:.47
  const pad=[.13,.455,z]
  part(2,pad,occupancy(...pad))
  const latch=[.245,W+(door ? .143:0),waist-.235]
  part(1,latch,contact(latch,door))
  const lid=[L-.094,0,waist-.09+(hatch ? .255:0)]
  part(3,lid,contact(lid,hatch))
  // The pressure pickup sits on the rim, not at the wheel centre.
  const valve=[B-.157,-W+.014,r+.159]
  part(7,valve,{detail:[arc(22,t=>[valve[0]+.042*Math.cos(t),valve[1],valve[2]+.042*Math.sin(t)]),
    [valve,[B-.152,-W+.11,r+.163],[B-.195,-W+.11,r+.157]]]})
  const port=suv?-B+.34:B+.41
  part(0,[port,-W,.84],inlet(port,-W,.84))
  const key=[.07,-.008,z+.215],phone=[-.223,-.084,z+.215]
  part(4,key,{faces:[lidAt(key,.132,.069,.033)],detail:[ring(key[0]+.037,key[1],key[2],.014)]})
  part(5,phone,{faces:[lidAt(phone,.178,.09,.018)],detail:[lidAt(phone,.15,.074,.01)]})
  const charge=suv?-B:B
  service(0,[charge,0,.65],charger(charge))
  for(const [i,p] of [[1,[dash+.074,.638,waist-.155]],[2,[suv?dash+.19:dash-.095,-.45,waist-.125]],[3,[L-.43,.6,.57]]])service(i,p,controller(p,i))
  service(4,[-.627,0,waist+.036],display(waist+.036,suv ? .32:.38))
  const fin=suv?1.25:.73
  service(5,[fin,0,roof+.04],antenna(fin,roof))
  return {groups,parts,modules}
}
function lidAt([x,y,z],l,w,r){return lid(x,y,z,l,w,r)}

export function camera(yaw,pitch,model){
  const cos=Math.cos(yaw),sin=Math.sin(yaw),tilt=Math.sin(pitch),lift=Math.cos(pitch)
  const {length,width,height}=dimensions[model]
  const xExtent=length*Math.abs(cos)+width*Math.abs(sin)
  const yExtent=(length*Math.abs(sin)+width*Math.abs(cos))*tilt+height*lift
  const scale=Math.min(975/xExtent,546/yExtent)
  const project=([x,y,z])=>[500+scale*(x*cos+y*sin),280+scale*((-x*sin+y*cos)*tilt-(z-height*.46)*lift)]
  return Object.assign(project,{cos,sin,tilt,lift,scale,center:height*.46})
}
