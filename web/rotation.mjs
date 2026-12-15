// The interactive pass draws the same indexed surfaces, studio highlights
// and camera as paint.mjs. The worker adds contact occlusion at rest.
export const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 material;
layout(location=3) in float componentID;
uniform vec4 orbit;
uniform vec2 lens;
uniform int layer;
out vec3 N;
flat out vec4 finish;
out vec2 screen;
out float depth;
void main(){
  finish=layer==5 ? vec4(componentID/255.,0.,0.,1.) : material;
  N=normal;
  if(layer==0){
    screen=vec2(gl_VertexID==1 ? 3.0:-1.0,gl_VertexID==2 ? 3.0:-1.0);
    gl_Position=vec4(screen,0.99,1.0);
    depth=0.0;
    return;
  }
  float z=layer==1 ? -position.z : position.z;
  float x=dot(position.xy,orbit.xy);
  float q=dot(position.xy,vec2(-orbit.y,orbit.x));
  depth=q*orbit.w+z*orbit.z;
  screen=lens.x*vec2(x/500.0,((z-lens.y)*orbit.w-q*orbit.z)/280.0);
  if(layer==5)screen.y=-screen.y;
  gl_Position=vec4(screen,-(depth+(layer==4 ? .042 : 0.0))/5.0,1.0);
}`

export const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform vec4 orbit;
uniform vec2 lens;
uniform vec3 car;
uniform int layer;
uniform bool light;
in vec3 N;
flat in vec4 finish;
in vec2 screen;
in float depth;
out vec4 color;
float sq(float f){return f*f;}
void main(){
  if(layer==5){color=finish;return;}
  vec2 uv=.5+.5*screen;
  float q=(-screen.y*280.0/lens.x-lens.y*orbit.w)/orbit.z;
  if(layer==0){
    float u=screen.x*500.0/lens.x;
    vec2 ab=abs(u*orbit.xy+q*vec2(-orbit.y,orbit.x));
    vec2 box=max(vec2(0.),ab-car.xy*vec2(.37,.31));
    vec2 tire=ab-.5*car.zy+vec2(0.,.125);
    float shadow=.51/(1.+dot(box,box)*15.)+.18/(1.+dot(box,box)*4.)+.48/(1.+dot(tire,tire)*49.);
    vec2 edge=min(uv,1.-uv);
    float fade=min(1.,edge.x/.065)*min(1.,edge.y/.18);
    float studio=(light ? -33.:49.)*max(0.,1.-sq(uv.x-.5)*3.-sq(uv.y-.5)*4.);
    vec3 bg=light ? vec3(245,246,247):vec3(22,23,25);
    color=vec4(mix(bg,(bg+studio)*(1.-min(.95,shadow)),smoothstep(0.,1.,fade))/255.,1.);
    return;
  }
  if(layer==1){
    float fade=smoothstep(0.,.18,min(uv.y,1.-uv.y));
    color=vec4(finish.rgb*.62/255.,fade*.164*max(0.,1.-(q*orbit.w-depth)*orbit.z*1.42));
    return;
  }
  if(layer==4){
    float ink=light&&finish.g>180.&&finish.a<.8 ? -126.:0.;
    color=vec4((finish.rgb+ink)/255.,finish.a);
    return;
  }
  vec3 V=vec3(-orbit.y*orbit.w,orbit.x*orbit.w,orbit.z);
  vec3 n=N*inversesqrt(dot(N,N)+1e-8);
  if(dot(n,V)<0.)n=-n;
  vec3 R=reflect(-V,n);
  float band=1./(1.+sq((R.z+.32*R.x-.59)*10.));
  float side=1./(1.+sq((R.y-.26*R.x+.23)*12.));
  float rim=pow(max(0.,1.-dot(n,V)),3.);
  if(layer==3){
    float glare=.85*band+.44*side+1.1*rim;
    float alpha=min(.86,(finish.a>.5 ? .103:.048)+glare*(light ? .49:.29));
    float tint=light ? -.25+.52*glare:.02+.15*glare;
    color=vec4(finish.rgb*(1.+tint)/255.,alpha);
    return;
  }
  float key=max(0.,dot(n,vec3(-.46,-.46,.76)));
  float fill=.41+.26*n.z+key*.45+.1*max(0.,n.x+.3*n.y);
  float spec=finish.a*(band*.86+side*.48+rim*.57+max(0.,R.z)*.135);
  color=vec4((finish.rgb*fill+spec)/255.,1.);
}`

// Each grid has its own vertices, so the triangle material is also
// constant at every vertex of that grid.
export function attributes({v,i,mats,tags},finishes){
  const values=new Float32Array(v.length/6*4)
  const ids=new Uint8Array(v.length/6)
  const indices=new Uint32Array(i.length/4*3)
  for(let j=0,k=0;j<i.length;j+=4){
    const color=finishes[mats[i[j+3]]]
    for(let n=0;n<3;n++){
      const index=i[j+n]
      indices[k++]=index
      if(tags)ids[index]=tags[j/4]
      values.set(color,index*4)
    }
  }
  return {values,indices,ids}
}

export function rotationRenderer(finishes){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true})
  if(!gl)return null
  const program=gl.createProgram()
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null
  gl.useProgram(program)
  const uniform=k=>gl.getUniformLocation(program,k)
  const orbit=uniform('orbit'),lens=uniform('lens'),layer=uniform('layer'),light=uniform('light'),car=uniform('car')
  const buffers=new Map()
  function draw(id,key,scene){
    const surface=scene[key]
    let entry=buffers.get(key)
    if(!entry){
      entry={vao:gl.createVertexArray(),vertices:gl.createBuffer(),colors:gl.createBuffer(),tags:gl.createBuffer(),elements:gl.createBuffer()}
      buffers.set(key,entry)
    }
    gl.bindVertexArray(entry.vao)
    if(entry.source!==surface){
      const {values,indices,ids}=attributes(surface,finishes)
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.vertices)
      gl.bufferData(gl.ARRAY_BUFFER,surface.v,gl.STATIC_DRAW)
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0)
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12)
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.colors)
      gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW)
      gl.vertexAttribPointer(2,4,gl.FLOAT,false,0,0)
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.tags)
      gl.bufferData(gl.ARRAY_BUFFER,ids,gl.STATIC_DRAW)
      gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,false,0,0)
      for(let k=0;k<4;k++)gl.enableVertexAttribArray(k)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,entry.elements)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
      entry.source=surface
      entry.count=indices.length
    }
    gl.uniform1i(layer,id)
    gl.drawElements(gl.TRIANGLES,entry.count,gl.UNSIGNED_INT,0)
  }
  // Blend just the nearest surface, even on the far side of the cabin.
  function transparent(id,key,scene){
    gl.colorMask(false,false,false,false)
    draw(id,key,scene)
    gl.colorMask(true,true,true,true)
    gl.depthFunc(gl.EQUAL)
    gl.enable(gl.BLEND)
    draw(id,key,scene)
    gl.disable(gl.BLEND)
    gl.depthFunc(gl.LESS)
  }
  // Single-sample ID pass. Antialiasing here would blend neighbouring
  // component numbers into a third (incorrect) ID at shared edges.
  const target=gl.createFramebuffer()
  const rgba=gl.createRenderbuffer(),depth=gl.createRenderbuffer()
  let bytes
  function hitMap(scene,width){
    const height=Math.round(width*.56)
    gl.bindFramebuffer(gl.FRAMEBUFFER,target)
    try{
      if(bytes?.length!==width*height*4){
        for(const [buffer,format,slot] of [[rgba,gl.RGBA8,gl.COLOR_ATTACHMENT0],[depth,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
          gl.bindRenderbuffer(gl.RENDERBUFFER,buffer)
          gl.renderbufferStorage(gl.RENDERBUFFER,format,width,height)
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer)
        }
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unavailable pick buffer')
        bytes=new Uint8Array(width*height*4)
      }
      gl.viewport(0,0,width,height)
      gl.disable(gl.DITHER)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      draw(5,'solid',scene)
      draw(5,'loom',scene)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
      const pick=new Uint8Array(width*height)
      for(let k=0;k<pick.length;k++)pick[k]=bytes[k*4]
      return {pick,width,height}
    }finally{
      gl.enable(gl.DITHER)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    }
  }
  return (scene,camera,width,isLight,pickWidth)=>{
    if(gl.isContextLost())return null
    if(canvas.width!==width){
      canvas.width=width
      canvas.height=Math.round(width*.56)
    }
    const {cos,sin,tilt,lift,scale,center}=camera
    const dims=scene.dimensions
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform4f(orbit,cos,sin,tilt,lift)
    gl.uniform2f(lens,scale,center)
    gl.uniform3f(car,dims.length,dims.width,dims.base)
    gl.uniform1i(light,Number(isLight))
    gl.enable(gl.DEPTH_TEST)
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(null)
    gl.uniform1i(layer,0)
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(tilt<=.9){
      transparent(1,'solid',scene)
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
    draw(2,'solid',scene)
    draw(2,'loom',scene)
    transparent(3,'shell',scene)
    transparent(4,'lines',scene)
    const hits=pickWidth?hitMap(scene,pickWidth):null
    return {canvas,hits}
  }
}
