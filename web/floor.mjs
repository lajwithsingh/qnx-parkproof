import {Vector3,Matrix4} from './vendor/three.mjs'

// Reflect the scene in the ground plane before drawing the upright car.
// This keeps each wheel touching its own reflection even when orbiting.
export function studio(stage,renderer,scene,camera){
  const surface=stage.querySelector('#floor'),car=stage.querySelector('#car')
  const ctx=surface.getContext('2d')
  const mirror=new Matrix4().makeScale(1,-1,1)
  return function floor(w,h,pitch,dragging){
    surface.width=w;surface.height=h
    function project(x,z){
      const p=new Vector3(x,.001,z).project(camera)
      return [(1+p.x)*w/2,(1-p.y)*h/2]
    }
    if(pitch<.87&&!dragging){
      const reflection=camera.clone()
      reflection.projectionMatrix.multiply(camera.matrixWorldInverse).multiply(mirror).multiply(camera.matrixWorld)
      renderer.render(scene,reflection)
      ctx.drawImage(car,0,0,w,h)
      ctx.globalCompositeOperation='destination-in'
      const light=document.documentElement.dataset.theme==='light'
      const fade=ctx.createLinearGradient(0,h*.5,0,h*(light ? .91 : .99))
      fade.addColorStop(0,'rgba(0,0,0,'+((light ? .21 : .33)*(1-pitch/.87))+')')
      fade.addColorStop(1,'transparent')
      ctx.fillStyle=fade
      ctx.fillRect(0,0,w,h)
      ctx.globalCompositeOperation='source-over'
    }
    const footprint=[[-2.15,-.61],[-1.40,-.91],[1.27,-.91],[2.00,-.67],[2.00,.67],[1.27,.91],[-1.40,.91],[-2.15,.61]]
    const size=Math.min(w,h*1.7)
    function shadow(points,blur,opacity){
      ctx.filter='blur('+Math.max(1,blur*size)+'px)'
      ctx.fillStyle='rgba(0,0,0,'+opacity+')'
      ctx.beginPath()
      for(const p of points)ctx.lineTo(...project(...p))
      ctx.closePath();ctx.fill()
    }
    shadow(footprint,.026,.42)
    shadow(footprint,.009,.65)
    for(const x of [-1.405,1.27])for(const z of [-.81,.81]){
      shadow([[-.24,-.14],[.24,-.14],[.24,.14],[-.24,.14]].map(([a,b])=>[x+a,z+b]),.006,.96)
    }
  }
}
