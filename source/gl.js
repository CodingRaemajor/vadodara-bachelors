// Batched WebGL 2 drawing. No device readbacks on the animation path.
function createGraphics(target){
 const g=target.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:false,failIfMajorPerformanceCaveat:true,preserveDrawingBuffer:false});
 if(!g)return null;
 const vertex=`#version 300 es
 layout(location=0) in vec3 world;
 layout(location=1) in vec2 uv;
 layout(location=2) in vec3 color;
 layout(location=3) in float shade;
 uniform vec3 eye;
 uniform vec4 basis, lens;
 uniform highp int kind;
 out vec2 coord;
 out vec3 rgb;
 void main(){
  coord=uv;
  if(kind==3){gl_Position=vec4(world.xy,1.,1.);rgb=vec3(1.);return;}
  vec3 p=world-eye;
  float f=dot(p.xz,basis.yx);
  float z=f*basis.z-p.y*basis.w;
  vec2 v=vec2(p.x*basis.x-p.z*basis.y,p.y*basis.z+f*basis.w);
  gl_Position=vec4(lens.xy*v+lens.zw*z,z*1.000682-.15005,z);
  rgb=(kind==0?color:vec3(1.))*shade;
 }`;
 const fragment=`#version 300 es
 precision highp float;
 in vec2 coord;
 in vec3 rgb;
 uniform sampler2D image;
 uniform highp int kind;
 uniform vec2 environment;
 out vec4 pixel;
 void main(){
  float night=environment.y;
  if(kind==3){
   vec3 sky=texture(image,coord).rgb;
   vec3 darkSky=mix(vec3(.045,.088,.22),vec3(.23,.32,.43),smoothstep(.14,.91,coord.y));
   pixel=vec4(mix(sky,darkSky,smoothstep(.0,1.,night)),1.);return;
  }
  vec4 ink=kind==0?vec4(1.):texture(image,coord);
  if(kind==2){pixel=vec4(0.,0.,0.,ink.a*.675);return;}
  if(kind==4){pixel=ink;return;}
  if(ink.a<.42)discard;
  float fog=environment.x*clamp((1./gl_FragCoord.w-5.)*.005,0.,.68);
  vec3 base=mix(ink.rgb*rgb,vec3(1.,.875,.69),fog);
  pixel=vec4(mix(base,vec3(.051,.086,.22),night*.59),1.);
 }`;
 const program=g.createProgram();
 for(const [type,source] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){
  const s=g.createShader(type);g.shaderSource(s,source);g.compileShader(s);
  if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
  g.attachShader(program,s);g.deleteShader(s)
 }
 g.linkProgram(program);
 if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
 g.useProgram(program);
 const at=n=>g.getUniformLocation(program,n),eye=at('eye'),basis=at('basis'),lens=at('lens'),env=at('environment'),kind=at('kind');
 const images=new Map(),streams=new Map(),permanent=new WeakMap();
 const anis=g.getExtension('EXT_texture_filter_anisotropic');
 const maxAnis=anis?Math.min(4,g.getParameter(anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):0;
 const maxSize=g.getParameter(g.MAX_TEXTURE_SIZE);
 const tex2d=g.TEXTURE_2D;
 function remove(name){
  if(images.has(name)){g.deleteTexture(images.get(name));images.delete(name)}
  if(streams.has(name)){g.deleteBuffer(streams.get(name).buffer);streams.delete(name)}
 }
 function texture(name,src){
  remove(name);
  if(src.width>maxSize||src.height>maxSize){
   const f=maxSize/max(src.width,src.height);
   src=sheet(floor(f*src.width),floor(f*src.height),(c,w,h)=>c.drawImage(src,0,0,w,h))
  }
  const tex=g.createTexture();images.set(name,tex);g.bindTexture(tex2d,tex);
  g.texImage2D(tex2d,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);
  g.texParameteri(tex2d,g.TEXTURE_WRAP_S,name==='sky'?g.MIRRORED_REPEAT:g.CLAMP_TO_EDGE);
  g.texParameteri(tex2d,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  g.texParameteri(tex2d,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(tex2d,g.TEXTURE_MAG_FILTER,g.LINEAR);
  if(anis&&(name.startsWith('tile:')||name==='tile'||name==='apt'))g.texParameterf(tex2d,anis.TEXTURE_MAX_ANISOTROPY_EXT,maxAnis);
  g.generateMipmap(tex2d)
 }
 const stride=9;
 function vertexData(a,p,r,b,c,k,j){
  a[j]=p.px;a[j+1]=p.py;a[j+2]=p.pz;a[j+3]=p.u;a[j+4]=p.v;
  a[j+5]=r;a[j+6]=b;a[j+7]=c;a[j+8]=p.lit*k
 }
 function emit(map,a,b,c,col,key,k){
  let s=map.get(key);
  if(!s){
   s={key,buffer:g.createBuffer(),count:0,data:new Float32Array(key?864:13824)};map.set(key,s)
  }
  const n=s.count;
  if(n+27>s.data.length){const larger=new Float32Array(s.data.length*2);larger.set(s.data);s.data=larger}
  const r=(col>>16&255)/255,h=(col>>8&255)/255,t=(col&255)/255;
  vertexData(s.data,a,r,h,t,k,n);vertexData(s.data,b,r,h,t,k,n+9);vertexData(s.data,c,r,h,t,k,n+18);
  s.count+=27
 }
 function render(s,keep=false){
  if(!s.count)return;
  const name=s.key;
  const mode=!name?0:name==='shadow'?2:name==='sky'?3:name==='lamp'?4:1;
  g.uniform1i(kind,mode);
  g.bindTexture(tex2d,images.get(name)||images.get('sky'));
  g.bindBuffer(g.ARRAY_BUFFER,s.buffer);
  if(s.data){
   g.bufferData(g.ARRAY_BUFFER,s.data,keep?g.STATIC_DRAW:g.STREAM_DRAW,0,s.count);
   if(keep)s.data=null
  }
  g.vertexAttribPointer(0,3,g.FLOAT,false,36,0);g.vertexAttribPointer(1,2,g.FLOAT,false,36,12);
  g.vertexAttribPointer(2,3,g.FLOAT,false,36,20);g.vertexAttribPointer(3,1,g.FLOAT,false,36,32);
  g.drawArrays(g.TRIANGLES,0,s.count/stride);
  if(!keep)s.count=0
 }
 for(let i=0;i<4;i++)g.enableVertexAttribArray(i);
 g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
 function beginFrame(){
  g.viewport(0,0,W,H);g.clearColor(.26,.24,.22,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  g.uniform3f(eye,camera.x,camera.y,camera.z);g.uniform4f(basis,cy,sy,cp,sp);
  g.uniform4f(lens,2*F/W,2*F/H,2*X/W-1,1-2*Y/H);
  g.uniform2f(env,inside?0:1,inside?0:night);
  if(!inside){
   const u=camera.yaw/PI,v=.858+(-Y+F*sp/cp)/skyHeight;
   const a=point(-1,1,0,u,v),b=point(3,1,0,u+2,v),c=point(-1,-3,0,u,v+2*H/skyHeight);
   emit(streams,a,b,c,0,'sky',1);
   render(streams.get('sky'))
  }
 }
 function staticMesh(faces){
  let sets=permanent.get(faces);
  if(!sets){
   sets=new Map();
   for(let f of faces)emit(sets,f.a,f.b,f.c,f.color,f.mat,f.k);
   permanent.set(faces,sets)
  }
  for(let s of sets.values())render(s,true)
 }
 function finish(){
  for(let s of streams.values())if(s.key!=='shadow'&&s.key!=='lamp')render(s);
  g.enable(g.BLEND);g.depthMask(false);
  if(streams.has('shadow'))render(streams.get('shadow'));
  if(streams.has('lamp'))render(streams.get('lamp'));
  g.depthMask(true);g.disable(g.BLEND)
 }
 return {beginFrame,staticMesh,texture,remove,finish,submit(a,b,c,col,key,k){emit(streams,a,b,c,col,key,k)}}
}
