import {harness} from './harness.mjs'
import {builder,seq,circle,spline,inputID,serviceID} from './mesh.mjs'
import {dimensions,vehicleGeometry} from './wireframe.mjs'
import {bodyShell} from './shell.mjs'

const both=[-1,1]
function wheel(mesh,x,y,r){
  const {lathe,panel,rod,tube}=mesh
  const s=Math.sign(y),axis=[0,s,0],center=[x,y,r],lip=r*.71
  const radial=(a,k,u)=>[x+k*Math.cos(a),y+s*u,r+k*Math.sin(a)]
  const turn=(material,profile,n=56)=>lathe(material,center,axis,profile,n)
  turn('rubber',[[-.115,lip],[-.126,r*.8],[-.124,r-.035],[-.115,r-.013],[-.096,r],
    [.096,r],[.115,r-.013],[.124,r-.035],[.128,r*.78],[.11,lip]])
  for(const d of [-.073,-.025,.025,.073])turn('tread',[[d-.004,r+.0002],[d+.004,r+.0002]])
  turn('rubber',[[.124,r*.84],[.129,r*.851],[.124,r*.86]])
  turn('black',[[.109,lip],[.10,lip-.012],[-.09,lip-.012],[-.105,lip],[-.105,.10]])
  turn('alloy',[[.103,lip-.006],[.122,lip],[.125,lip-.006],[.119,lip-.013]])
  turn('rotor',[[.034,.04],[.035,.192],[.051,.19],[.052,.04]])
  turn('graphite',[[.053,.11],[.054,.098],[.06,.079],[.109,.058]])
  turn('alloy',[[.104,.062],[.117,.053],[.119,.042]])
  turn('black',[[.118,.043],[.124,.036],[.125,.001]])
  for(let i=0;i<10;i++){
    const a=i*circle/10
    const p=(k,t,u)=>radial(a+t,k,u)
    const inner=lip-.009
    const vertices=[p(.045,-.22,.11),p(inner,-.14,.105),p(inner,.17,.11),p(.045,.27,.11)]
    panel('black',vertices)
    panel('alloy',[p(.052,-.16,.118),p(inner,-.13,.115),p(inner,.005,.115),p(.052,.18,.118)])
    panel('brushed',[p(.052,.18,.118),p(inner,.005,.115),p(inner,.11,.101),p(.052,.29,.099)])
    if(i%2===0)rod('chrome',p(.068,.18,.105),p(.068,.18,.122),.008,6)
  }
  for(let i=0;i<32;i++){
    const a=i*circle/32
    for(const k of both)panel('tread',[radial(a,r+.0003,k*.08),radial(a+.047,r-.004,k*.111),
      radial(a+.069,r-.004,k*.111),radial(a+.026,r+.0003,k*.08)])
  }
  mesh.block('caliper',[x-.157,y+s*.046,r],[.072,.064,.162],.028)
  mesh.target()
  // Independent upright, half shaft, control arms and coil-over.
  const j=y-s*.195
  rod('steel',[x,0,r],[x,y,r],.034)
  for(const k of both)rod('graphite',[x+k*.24,j*.66,.205],[x,j,.247],.033)
  rod('black',[x,j,.245],[x,j,.735],.047)
  rod('chrome',[x,j,.69],[x,j,.855],.028)
  for(const h of [.48,.8])rod('steel',[x,j,h],[x,j,h+.03],.093,18)
  tube('spring',seq(88,i=>{
    const a=i*circle/15
    return [x+.077*Math.cos(a),j+.077*Math.sin(a),.516+i*.00323]
  }),.011,6)
}

function battery({block,rod,tube},base){
  const l=base-.76
  block('graphite',[0,0,.196],[l+.02,1.49,.111],.044)
  block('alloy',[0,0,.247],[l+.045,1.52,.024],.025)
  block('darkSteel',[0,0,.256],[l,1.48,.026])
  for(const s of both){
    block('brushed',[0,s*.744,.277],[l+.018,.032,.055])
    block('steel',[0,s*.705,.282],[l-.045,.024,.035])
    for(let j=0;j<12;j++){
      const x=(j-5.5)*(l-.06)/11
      rod('black',[x,s*.743,.304],[x,s*.743,.312],.011,6)
    }
    const step=(l-.11)/4
    for(let i=0;i<4;i++){
      const x=(i-1.5)*step
      block('black',[x,s*.37,.284],[step-.012,.619,.041])
      block('silver',[x,s*.37,.315],[step-.022,.598,.068],.03)
      block('brushed',[x,s*.37,.348],[step-.094,.516,.011],.01)
      for(const k of both){
        block('alloy',[x+k*(step/2-.062),s*.37,.356],[.014,.490,.011])
        block('darkSteel',[x+k*.043,s*.085,.352],[.057,.049,.013])
      }
      block('steel',[x,s*.594,.356],[.089,.033,.006])
      for(const k of both)for(const t of both)
        rod('graphite',[x+k*(step/2-.046),s*.37+t*.271,.346],[x+k*(step/2-.046),s*.37+t*.271,.355],.009,6)
      for(let j=-3;j<=3;j++)tube('silver',[[x+j*.033,s*.175,.353],[x+j*.033,s*.528,.353]],.0035,4)
    }
    // Coolant return and shield running along the pack flange.
    tube('steel',spline([[-l/2-.1,s*.41,.294],[-l/2+.03,s*.676,.348],
      [-l/2+.35,s*.688,.348],[l/2-.35,s*.688,.348],[l/2-.03,s*.676,.348],[l/2+.1,s*.41,.294]]),.015)
    block('graphite',[s*l/2,0,.292],[.059,1.405,.079])
    tube('black',[[-l/2-.03,s*.044,.334],[l/2+.03,s*.044,.334]],.026)
    tube('orange',[[-l/2-.03,s*.044,.369],[l/2+.03,s*.044,.369]],.013)
    for(let j=-1;j<=1;j++)block('graphite',[j*step,s*.04,.382],[.035,.075,.012])
  }
}

function driveUnit({lathe,rod,block,tube,target},x,main){
  const k=Math.sign(x),origin=[x,0,.375]
  for(const s of both){
    block('graphite',[x,s*.434,.239],[.66,.08,.12],.032)
    block('steel',[x+k*.27,s*.23,.231],[.074,.53,.113])
    rod('black',[x,s*.23,.35],[x,s*.48,.35],.066)
    for(let i=0;i<5;i++)rod('darkSteel',[x,s*(.375+i*.021),.35],[x,s*(.388+i*.021),.35],.074,16)
  }
  lathe('steel',origin,[0,1,0],[[-.368,.023],[-.34,.101],[-.29,.143],[-.23,.166],[.245,.166],[.335,.138],[.364,.041]],28)
  for(const s of both){
    rod('graphite',[x,s*.275,.375],[x,s*.302,.375],.169,28)
    rod('alloy',[x,s*.251,.375],[x,s*.265,.375],.174,28)
  }
  for(let i=0;i<14;i++){
    const a=i*circle/14
    const p=y=>[x+.165*Math.cos(a),y,.375+.165*Math.sin(a)]
    rod('brushed',p(-.255),p(.255),.008,6)
  }
  if(main)target(serviceID(0))
  block('graphite',[x,0,.536],[.401,.565,.068],.025)
  block('steel',[x,0,.593],[.38,.542,.093],.032)
  block(main?'silver':'brushed',[x,0,.648],[.342,.5,.025],.018)
  for(let i=0;i<9;i++)block('alloy',[x,(-4+i)*.046,.665],[.284,.011,.014])
  target()
  for(const s of both){
    block('black',[x+k*.223,s*.145,.521],[.085,.129,.132])
    const exit=x-k*.202
    block('darkSteel',[exit,s*.099,.583],[.081,.165,.102])
    rod('orange',[exit,s*.096,.582],[exit-k*.053,s*.096,.582],.035)
    tube('orange',spline([[exit-k*.052,s*.096,.582],[exit-k*.106,s*.095,.567],
      [x-k*.313,s*.096,.464],[x-k*.354,s*.055,.382],[x-k*.417,s*.042,.369]]),.016,9)
    tube('graphite',spline([[x+k*.205,s*.16,.5],[x+k*.29,s*.245,.46],[x+k*.315,s*.34,.306],[x+k*.3,s*.45,.286]]),.027)
  }
}

function drivetrain(model){
  const {base,width,height,length}=dimensions[model],B=base/2,W=width/2
  const m=builder(),{block,rod,tube,panel}=m
  const {parts,modules}=vehicleGeometry(model)
  const suv=model==='w6',r=suv ? .36:.345
  m.target(inputID(6))
  battery(m,base)
  m.target()
  for(const end of both){
    const x=end*B
    driveUnit(m,x,suv?end<0:end>0)
    for(const k of both){
      if(end===1&&k===-1)m.target(inputID(7))
      wheel(m,x,k*(W-.126),r)
      m.target()
    }
    block('black',[end*(length/2-.262),0,.285],[.13,1.237,.116],.037)
    block('steel',[end*(length/2-.265),0,.353],[.103,1.12,.028])
    for(const k of both){
      block('darkSteel',[x+end*.442,k*.417,.27],[.436,.095,.096])
      block('steel',[x+end*.395,k*.417,.326],[.166,.122,.033])
      for(const d of [-.028,.028])rod('chrome',[x+end*.395,k*.417+d,.34],[x+end*.395,k*.417+d,.355],.011,6)
    }
  }
  for(const end of both){
    const x=end*B
    for(const s of both){
      const j=s*(W-.321),at=(dx,y,z)=>[x+end*dx,s*y,z]
      // Mounting cups and triangulated subframe.
      rod('graphite',[x,j,.823],[x,j,.858],.108,24)
      rod('brushed',[x,j,.857],[x,j,.869],.073,24)
      rod('black',[x,j,.869],[x,j,.895],.027,12)
      for(const k of both){
        rod('steel',[x,j,.843],at(k*.292,.442,.33),.026)
        rod('darkSteel',at(.235,.414,.308),at(.495,.416+k*.106,.379),.022)
        rod('chrome',[x+.05*k,j,.867],[x+.05*k,j,.883],.009,6)
      }
      tube('graphite',spline([at(-.395,.582,.295),at(-.252,.472,.32),at(.274,.462,.328),
        at(.405,.501,.357),at(.567,.527,.344)]),.043)
      tube('steel',spline([at(.12,.283,.557),at(.217,.351,.571),at(.289,.38,.493),at(.422,.407,.344)]),.017)
      block('graphite',at(.395,.322,.474),[.213,.16,.242],.04)
      block('steel',at(.395,.322,.598),[.222,.17,.028])
      for(const d of [-.052,0,.052])block('black',at(.395+d,.368,.621),[.033,.071,.033])
      tube('black',spline([at(.217,.145,.524),at(.353,.115,.561),at(.428,.151,.577),at(.398,.25,.551)]),.023)
    }
    tube('darkSteel',spline([[-.5,-.54],[-.49,-.37],[-.472,0],[-.49,.37],[-.5,.54]].map(([d,y])=>[x+end*d,y,.259])),.032)
    const beam=length/2-.295
    for(const k of [-1,1])rod('graphite',[end*beam,k*.41,.345],[end*(beam+.056),k*.53,.613],.025)
    rod('darkSteel',[end*(beam+.056),-.548,.613],[end*(beam+.056),.548,.613],.029)
    tube('black',spline([[end*beam,.56,.344],[end*(beam+.065),.617,.469],
      [end*(beam+.07),.491,.612],[end*(beam+.069),0,.632],[end*(beam+.073),-.54,.621]]),.014)
  }
  // Cable feeds cross the pack in protective raceways and reach the inlet.
  const port=parts[0],direction=suv?-1:1
  for(const i of [0,1]){
    const a=direction*B,y=-.17+i*.045
    tube('orange',spline([[port[0],port[1]+.062,.803+i*.033],[port[0],-.76,.717+i*.033],
      [a+.282,-.399,.693+i*.033],[a+.265,y,.6],[a+.209,y,.536]]),.014)
  }
  m.target(inputID(0))
  rod('black',[port[0],-W-.01,.84],[port[0],-W+.079,.84],.089,24)
  rod('alloy',[port[0],-W-.023,.84],[port[0],-W-.01,.84],.075,24)
  rod('graphite',[port[0],-W-.028,.84],[port[0],-W-.024,.84],.063,24)
  for(let i=0;i<5;i++){
    const a=i*circle/5,x=port[0]+.035*Math.cos(a),z=.84+.035*Math.sin(a)
    rod('chrome',[x,-W-.03,z],[x,-W-.037,z],.009,8)
  }
  for(const id of [1,2,3]){
    m.target(serviceID(id))
    const [x,y,z]=modules[id]
    block('graphite',[x,y,z-.025],[.24,.147,.063])
    block('brushed',[x,y,z+.012],[.249,.151,.019])
    for(let j=-1;j<=1;j++)block('black',[x+.065*j,y+.077,z-.012],[.051,.044,.031])

  }
  m.target(inputID(7))
  const [tx,ty,tz]=parts[7]
  rod('black',[tx,ty+.041,tz],[tx,ty-.023,tz],.012,8)
  rod('chrome',[tx,ty-.023,tz],[tx,ty-.033,tz],.009,8)
  m.target()
  // The display and two control boards attach to the dash crossmember.
  const [dx,,dz]=modules[4]
  const rail=dz-.206
  tube('graphite',spline([[dx-.176,-.654,.36],[dx-.154,-.602,rail],[dx-.145,0,rail],
    [dx-.154,.602,rail],[dx-.176,.654,.36]]),.022,10)
  for(const index of [1,2]){
    const [x,y,z]=modules[index]
    rod('steel',[dx-.15,y,rail],[x,y,z-.042],.029)
  }
  m.target(serviceID(4))
  const w=suv ? .16:.19
  rod('black',[dx-.15,0,rail],[dx-.04,0,dz],.025)
  const screen=(b,h,d)=>[[-b,h],[b,h],[b,-h],[-b,-h]].map(([u,v])=>[dx-.44*v+d,u,dz+v])
  panel('steel',screen(w+.009,.106,0))
  panel('screen',screen(w,.098,.005))
  panel('black',screen(w,.098,-.004))
  // Thin sensor film and personal devices, without any seats or trim.
  m.target(inputID(2))
  const film=parts[2]
  block('graphite',film,[.319,.281,.009])
  for(let i=-1;i<=1;i++)for(const k of both){
    const x=film[0]+i*.094,y=film[1]+k*.065,z=film[2]+.006
    rod('steel',[x,y,z],[x,y,z+.005],.034,14)
  }
  tube('black',spline([film,[.144,.575,.466],[.19,.615,.377],[.2,.69,.34]]),.007)
  for(const x of [-.096,.096]){
    rod('darkSteel',[film[0]+x,film[1],.36],[film[0]+x,film[1],film[2]-.006],.012)
  }
  m.target(inputID(5))
  const [px,py,pz]=parts[5]
  block('black',[px,py,pz],[.174,.084,.012])
  block('screen',[px,py,pz+.007],[.155,.079,.003])
  m.target(inputID(4))
  const [kx,ky,kz]=parts[4]
  m.lathe('graphite',[kx,ky,kz],[1,0,0],[[-.065,0],[-.056,.022],[.039,.029],[.056,.023],[.063,0]],16)
  m.target(serviceID(5))
  const fin=modules[5][0]
  m.grid('graphite',seq(12,i=>{
    const t=i/11,a=.046*Math.sin(t*Math.PI)
    return [[fin-.11+t*.214,-a,height-.046],[fin-.11+t*.214,0,height-.045+a*2.3*t],[fin-.11+t*.214,a,height-.046]]
  }))
  m.target(inputID(6))
  block('graphite',parts[6],[.081,.045,.026])
  return m.finish().solid
}

// Doors and hatch only affect the shell. Reuse the fixed chassis when a
// contact changes, so a sensor test doesn't rebuild all the hardware.
const chassis=new Map()
export function cutawayMesh(model,door=false,hatch=false){
  if(!chassis.has(model))chassis.set(model,drivetrain(model))
  const m=builder()
  bodyShell(m,model,door,hatch)
  const geometry=vehicleGeometry(model,door,hatch)
  for(const path of harness(geometry).cables)m.tube('loom',path,.009,7)
  for(const index of [1,3]){
    const [x,y,z]=geometry.parts[index]
    m.target(inputID(index))
    m.block('graphite',[x,y,z],[.117,.074,.102],.021)
    m.rod('chrome',[x,y-.049,z],[x,y+.049,z],.021)
    m.tube('brushed',[[x-.042,y,z],[x-.042,y,z+.075],[x+.042,y,z+.075],[x+.042,y,z]],.011)
  }
  const {shell,lines,solid:loom}=m.finish()
  return {solid:chassis.get(model),loom,shell,lines,dimensions:dimensions[model]}
}
