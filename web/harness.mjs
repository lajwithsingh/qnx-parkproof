// Illustrative low-voltage routing. Both the solid cable loom and the
// animated overlays use these centre lines. The orange traction cables
// have no role in software messaging.
import {sensors} from '../api/core/sensors.mjs'
import {spline} from './mesh.mjs'

export function harness({parts:p,modules:m}){
  const rail=x=>[x,-.141,.407]
  const charge=Math.sign(m[0][0])
  const dash=m[4][0]-.144
  const front=rail(dash),rear=rail(m[3][0]-.149)
  const chargeTap=rail(m[0][0]-.39*charge)
  const branches=[
    [m[0],[m[0][0]-.216*charge,-.14,.596],chargeTap],
    [m[1],[dash,.601,m[1][2]-.038],[dash,-.141,m[1][2]-.038],front],
    [m[2],[dash,-.42,m[2][2]-.065],[dash,-.141,m[2][2]-.065],front],
    [m[3],[rear[0],.52,.435],rear],
    [m[4],[dash,0,m[4][2]-.19],[dash,-.141,m[4][2]-.19],front],
    [m[5],[m[5][0]+.21,-.51,m[5][2]-.087],[m[5][0]+.32,-.732,.875],[m[5][0]+.32,-.73,.433],rail(m[5][0]+.32)]
  ]
  const spine=[...branches.map(b=>b.at(-1)),rail(p[6][0]),rail(.23),rail(.13)].sort((a,b)=>a[0]-b[0])
  function join(a,b){
    const start=a.at(-1),end=b.at(-1)
    return [...a,...(start[0]===end[0]?[]:[end]),...b.slice(0,-1).reverse()]
  }
  const leads=[
    [p[0],[p[0][0],-.739,.783],[m[0][0]+.165,-.342,.712],m[0]],
    [p[1],[.23,.843,.495],[.23,.701,.391],rail(.23)],
    [p[2],[.13,.42,.402],rail(.13)],
    [p[3],[p[3][0]-.04,.28,.635],m[3]],
    [p[4],rail(.07)],
    [p[5],rail(-.223)],
    [p[6],[-.38,-.682,.403],rail(-.38)],
    [p[7],[p[7][0],-.605,.414],rail(p[7][0])]
  ]
  const radio=new Set([4,5,7])
  // Round bends without overshooting the duct or shifting the taps.
  function route(points){
    const path=[points[0]]
    for(let i=1;i<points.length-1;i++){
      const b=points[i]
      const toward=a=>{
        const k=Math.min(.4,.038/(Math.hypot(...b.map((x,j)=>x-a[j]))||1))
        return b.map((x,j)=>x+(a[j]-x)*k)
      }
      path.push(...spline([toward(points[i-1]),b,toward(points[i+1])],3))
    }
    path.push(points.at(-1))
    return path
  }
  return {
    cables:[[spine[0],spine.at(-1)],...branches.map(route),
      ...leads.filter((_,i)=>!radio.has(i)).map(route)],
    inputs:leads.map((lead,i)=>route(i===0||i===3?lead:join(lead,branches[sensors[i].service]))),
    between:(a,b)=>route(join(branches[a],branches[b]))
  }
}
