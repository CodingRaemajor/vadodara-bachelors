(function(){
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

'use strict';
let canvas=$('street'),graphics=null;
function softwareCanvas(){
 const copy=canvas.cloneNode(false);canvas.replaceWith(copy);canvas=copy
}
try{
 let cooldown=false;
 try{cooldown=Number(sessionStorage.getItem('flat.recover'))>Date.now()}catch{}
 if(!cooldown)graphics=createGraphics(canvas)
}catch{softwareCanvas()}
if(graphics)canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();
 try{sessionStorage.setItem('flat.recover',Date.now()+600000);record()}catch{}
 location.reload()
},{once:true});
const ctx=graphics?null:canvas.getContext('2d',{alpha:false}),PI=Math.PI,TAU=2*PI,{sin,cos,atan2,hypot,abs,max,min,floor,sqrt}=Math;
let seed=5763;
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const clamp=(x,l,h)=>max(l,min(x,h)),mix=(a,b,p)=>a+(b-a)*p,angle=(a,b,p)=>a+atan2(sin(b-a),cos(b-a))*p;
const C=(r,g,b)=>0xff000000|((b<255?b:255)<<16)|((g<255?g:255)<<8)|(r<255?r:255);
const tint=(v,m)=>C((v>>16&255)*m,(v>>8&255)*m,(v&255)*m);
const rgb=(r,g,b)=>((min(255,r)|0)<<16)|((min(255,g)|0)<<8)|(min(255,b)|0);
function dark(col,k){return rgb((col>>16&255)*k,(col>>8&255)*k,(col&255)*k)}
const vertexPool=[],facePool=[];let pointIndex=0,faceIndex=0,dynamic=false;
let W=0,H=0,X=0,Y=0,F=0,screen,pix,zb,pass=0,skyPixels,skyWidth,skyHeight,quality=graphics?1:.8;
const camera={x:0,y:2,z:0,yaw:0,pitch:.14},textures={},media={};
let cy=1,sy=0,cp=1,sp=0,night=0,mistR=255,mistG=223,mistB=176;
function sheet(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});draw(g,w,h);return c
}
function tex(name,img,levels=6){
 if(graphics){graphics.texture(name,img);return name}
 const out=[];
 for(let i=0;i<levels;i++){
  const w=max(1,img.width>>i),h=max(1,img.height>>i);
  const c=sheet(w,h,g=>g.drawImage(img,0,0,w,h));
  const data=new Uint32Array(c.getContext('2d').getImageData(0,0,w,h).data.buffer);
  out.push({data,w,h});
 }
 textures[name]=out;return name;
}
let skyCache=new Map(),still=null;
function size(){
 const ratio=innerWidth/innerHeight;
 const budget=graphics?2400000:1150000;
 const target=Math.round(min(innerWidth*min(1.5,devicePixelRatio||1),sqrt(budget*ratio),graphics?2560:1728)*quality);
 const width=max(min(innerWidth,320),target),height=max(1,Math.round(width/ratio));
 X=width*.5;Y=height*.5;F=height*(ratio<.8?.88:ratio>2.1?1.06:.90);
 if(width===W&&height===H)return;
 W=canvas.width=width;H=canvas.height=height;still=null;
 skyWidth=W*2;skyHeight=max(H*1.3,W*.76)|0;
 if(graphics)return;
 screen=ctx.createImageData(W,H);pix=new Uint32Array(screen.data.buffer);zb=new Float32Array(W*H);
 skyPixels=null
}
function skyBuffer(){
 const key=W+'/'+H;
 if(skyCache.has(key))return skyCache.get(key);
 if(skyCache.size>=2)skyCache.delete(skyCache.keys().next().value);
 const b=sheet(skyWidth,skyHeight,(g,w,h)=>{g.drawImage(media.sky,0,0,W,h);g.translate(w,0);g.scale(-1,1);g.drawImage(media.sky,0,0,W,h)});
 const data=new Uint32Array(b.getContext('2d').getImageData(0,0,skyWidth,skyHeight).data.buffer);
 skyCache.set(key,data);return data
}
function begin(){
 cy=cos(camera.yaw);sy=sin(camera.yaw);sp=sin(camera.pitch);cp=cos(camera.pitch);
 pass++;pointIndex=faceIndex=0;dynamic=true;origin();
 if(graphics){graphics.beginFrame();return}
 zb.fill(0);
 let off=floor(((camera.yaw/PI%2+2)%2)*W),top=floor(skyHeight*.858-Y+F*sp/cp);
 if(inside){pix.fill(0xff675048);return}
 if(night<.94){
  if(!skyPixels)skyPixels=skyBuffer();
  for(let j=0;j<H;j++){
   let si=clamp(j+top,0,skyHeight-1)*skyWidth+off,n=min(W,skyWidth-off);
   pix.set(skyPixels.subarray(si,si+n),j*W);
   if(n<W)pix.set(skyPixels.subarray(si+n-skyWidth,si+n-skyWidth+W-n),j*W+n)
  }
 }else{
  for(let i=0;i<H;i++){
   let k=clamp(i/H+camera.pitch,.05,1);
   pix.fill(C(13+50*k,24+59*k,49+68*k),i*W,(i+1)*W)
  }
  for(let i=0;i<300;i++){let a=((i*759.36-off)%W+W)%W|0,b=((i*227.74)%(H*.54)-F*sp)|0;if(b>=0&&b<H)pix[a+b*W]=0xffddd3a8}
 }
}
const near=.075;
function project(x,y,z){
 x-=camera.x;y-=camera.y;z-=camera.z;
 const f=x*sy+z*cy,d=f*cp-y*sp;
 if(d<near)return null;
 return [(X+F*(x*cy-z*sy)/d)/W,(Y-F*(y*cp+f*sp)/d)/H,d]
}
// Clip triangles in camera space before the perspective divide.
function cut(a,b){
 const p=(near-a.d)/(b.d-a.d),q=1/near;
 return {x:X+F*mix(a.cx,b.cx,p)*q,y:Y-F*mix(a.cy,b.cy,p)*q,q,u:mix(a.u,b.u,p),v:mix(a.v,b.v,p),lit:mix(a.lit,b.lit,p)}
}
function clipped(a,b,c,co,mat,k){
 if(a.d<near&&b.d<near&&c.d<near)return;
 const tmp=[];let last=c;
 for(const v of [a,b,c]){
  if((v.d<near)!==(last.d<near))tmp.push(cut(last,v));
  if(v.d>=near)tmp.push(v);
  last=v
 }
 raster(tmp[0],tmp[1],tmp[2],co,mat,k);if(tmp.length===4)raster(tmp[0],tmp[2],tmp[3],co,mat,k)
}
// Scan conversion with reciprocal depth and perspective-correct texture coordinates.
function raster(a,b,c,co,mat,k){
 if((a.x<0&&b.x<0&&c.x<0)||(a.x>W&&b.x>W&&c.x>W)||(a.y<0&&b.y<0&&c.y<0)||(a.y>H&&b.y>H&&c.y>H))return;
 let tmp;
 if(a.y>b.y){tmp=b;b=a;a=tmp}if(b.y>c.y){tmp=c;c=b;b=tmp}if(a.y>b.y){tmp=b;b=a;a=tmp}
 let start=max(0,Math.ceil(a.y-.5)),end=min(H,Math.ceil(c.y-.5));if(start>=end)return;
 const x0=a.x,y0=a.y,x1=b.x-x0,y1=b.y-y0,x2=c.x-x0,y2=c.y-y0;
 const det=x1*y2-x2*y1;if(abs(det)<.05)return;
 const inv=1/det,z0=a.q,z1=b.q-z0,z2=c.q-z0;
 const zx=(z1*y2-z2*y1)*inv,zy=(x1*z2-x2*z1)*inv;
 const long=x2/y2,shortA=x1/(y1||1),shortB=(c.x-b.x)/(c.y-b.y||1);
 let u0=0,v0=0,ux=0,vx=0,uy=0,vy=0,w=0,h=0,tx;
 const avg=3/(a.q+b.q+c.q),fog=inside?0:clamp((avg-5)*.005,0,.68);
 const fade=(1-fog)*k;
 const fr=mistR*fog,fg=mistG*fog,fb=mistB*fog;
 const smooth=a.lit!==1||b.lit!==1||c.lit!==1,dl=b.lit-a.lit,dh=c.lit-a.lit,lx=(dl*y2-dh*y1)*inv,ly=(x1*dh-x2*dl)*inv;
 const color=C((co>>16&255)*fade+fr,(co>>8&255)*fade+fg,(co&255)*fade+fb);
 if(mat){
  let level=textures[mat];if(!level)return;
  const area=abs((b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u));
  const mip=clamp((Math.log2(level[0].w*level[0].h*area/abs(det))*.5+.26)|0,0,level.length-1);
  w=level[mip].w;h=level[mip].h;tx=level[mip].data;
  u0=a.u*z0*w;v0=a.v*z0*h;
  const u1=b.u*b.q*w-u0,v1=b.v*b.q*h-v0,u2=c.u*c.q*w-u0,v2=c.v*c.q*h-v0;
  ux=(u1*y2-u2*y1)*inv;uy=(x1*u2-x2*u1)*inv;
  vx=(v1*y2-v2*y1)*inv;vy=(x1*v2-x2*v1)*inv;
 }
 for(let y=start;y<end;y++){
  const ry=y+.5-y0;
  let l=x0+ry*long,r=ry<y1?x0+ry*shortA:b.x+(ry-y1)*shortB;
  if(r<l){tmp=r;r=l;l=tmp}
  let left=max(0,Math.ceil(l-.5)),right=min(W,Math.ceil(r-.5));if(left>=right)continue;
  let rx=left+.5-x0,q=z0+rx*zx+ry*zy,idx=y*W+left,limit=idx+right-left;
  if(!mat&&smooth){
   let light=a.lit+lx*rx+ly*ry;
   for(;idx<limit;idx++,q+=zx,light+=lx)if(q>zb[idx]){zb[idx]=q;let m=light*fade;pix[idx]=C((co>>16&255)*m+fr,(co>>8&255)*m+fg,(co&255)*m+fb)}
  }else if(!mat){
   for(;idx<limit;idx++,q+=zx)if(q>zb[idx]){zb[idx]=q;pix[idx]=color}
  }else{
   let u=u0+rx*ux+ry*uy,v=v0+rx*vx+ry*vy;
   for(;idx<limit;idx++,q+=zx,u+=ux,v+=vx){
    if(q<=zb[idx])continue;
    const z=1/q,iu=u*z|0,iv=v*z|0;
    const val=tx[(iv>=h?h-1:iv)*w+(iu>=w?w-1:iu)];
    if(mat==='shadow'){
     const m=1-(val>>>24)*.00265,p=pix[idx];pix[idx]=C((p&255)*m,(p>>8&255)*m,(p>>16&255)*m);continue
    }
    if((val>>>24)<112)continue;
    zb[idx]=q;
    const m=smooth?fade*(a.lit+lx*(idx%W+.5-x0)+ly*ry):fade;
    pix[idx]=C((val&255)*m+fr,(val>>8&255)*m+fg,(val>>16&255)*m+fb)
   }
  }
 }
}
const batches=[];let batch=[],ox=0,oy=0,oz=0,cs=1,sn=0;
function origin(x=0,y=0,z=0,a=0){ox=x;oy=y;oz=z;cs=cos(a);sn=sin(a)}
function point(x,y,z,u=0,v=0){
 const px=ox+x*cs+z*sn,py=oy+y,pz=oz+z*cs-x*sn;
 if(!dynamic)return {px,py,pz,u,v,lit:1,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 const id=pointIndex++;
 let p=vertexPool[id];
 if(!p)return vertexPool[id]={px,py,pz,u,v,lit:1,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 p.px=px;p.py=py;p.pz=pz;p.u=u;p.v=v;p.lit=1;p.id=-1;return p
}
function tri(a,b,c,color,mat='',k=1){
 if(!dynamic){batch.push({a,b,c,color,mat,k});return}
 if(graphics){graphics.submit(a,b,c,color,mat,k);return}
 const i=faceIndex++;
 let t=facePool[i];
 if(!t)t=facePool[i]={a,b,c,color,mat,k};
 else{t.a=a;t.b=b;t.c=c;t.color=color;t.mat=mat;t.k=k}
 batch.push(t)
}
function quad(a,b,c,d,col,mat='',k=1){tri(a,b,c,col,mat,k);tri(a,c,d,col,mat,k)}
function panel(a,b,c,d,mat,k=1,col=0xffffff){
 quad(point(...a,0,0),point(...b,1,0),point(...c,1,1),point(...d,0,1),col,mat,k)
}
function wall(x,y,z,w,h,mat,k=1){panel([x-w/2,y+h,z],[x+w/2,y+h,z],[x+w/2,y,z],[x-w/2,y,z],mat,k)}
function floorTile(x,y,z,w,d,mat,k=1){panel([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],mat,k)}
function box(x,y,z,w,h,d,col){
 const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2,f=z+d/2,n=z-d/2;
 const a=point(l,t,n),v=point(r,t,n),c=point(r,b,n),e=point(l,b,n),g=point(l,t,f),j=point(r,t,f),p=point(r,b,f),s=point(l,b,f);
 const lightZ=sn*.32-cs*.19,lightX=cs*.32+sn*.19;
 quad(a,v,c,e,col,'',.79-lightZ);quad(g,j,p,s,col,'',.79+lightZ);
 quad(a,g,s,e,col,'',.79-lightX);quad(v,j,p,c,col,'',.79+lightX);
 quad(a,v,j,g,col,'',1.15);quad(e,c,p,s,col,'',.54)
}
function pole(x,y,z,r,h,c){box(x,y+h/2,z,r,h,r,c)}
function rod(a,b,r,col,n=5,r2=r){
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=hypot(dx,dy,dz)||1;
 dx/=len;dy/=len;dz/=len;
 const s=hypot(dx,dy),ax=s?dy/s:1,ay=s?-dx/s:0,bx=-dz*ay,by=dz*ax,bz=dx*ay-dy*ax;
 let lastA,lastB;
 for(let i=0;i<=n;i++){
  const t=i*TAU/n,u=cos(t),v=sin(t),xx=u*ax+v*bx,yy=u*ay+v*by,zz=v*bz;
  const p=point(a[0]+xx*r,a[1]+yy*r,a[2]+zz*r),q=point(b[0]+xx*r2,b[1]+yy*r2,b[2]+zz*r2);
  if(i)quad(lastA,lastB,q,p,col,'',.81+.25*xx+.18*yy-.11*zz);
  lastA=p;lastB=q
 }
}
function group(x,y,z,r,fn,a=0,far=120){
 origin(x,y,z,a);batch=[];fn();batches.push({x,y,z,r,far,faces:batch});batch=[];origin()
}
function visible(x,y,z,r,far=111){
 x-=camera.x;z-=camera.z;y-=camera.y;
 const f=x*sy+z*cy,d=f*cp-y*sp;
 return d>-r&&d<far+r&&abs(x*cy-z*sy)<r*1.65+max(X,W-X)*d/F&&abs(y*cp+f*sp)<r*1.6+max(Y,H-Y)*d/F
}
function transform(p){
 let x=p.px-camera.x,y=p.py-camera.y,z=p.pz-camera.z;
 const f=x*sy+z*cy;
 p.cx=x*cy-z*sy;p.cy=y*cp+f*sp;p.d=f*cp-y*sp;
 p.q=1/p.d;p.x=X+F*p.cx*p.q;p.y=Y-F*p.cy*p.q;
 p.id=pass
}
function draw(faces){
 if(graphics){if(faces.length)graphics.staticMesh(faces);return}
 for(let i=0;i<faces.length;i++){
  const t=faces[i],a=t.a,b=t.b,c=t.c;
  if(a.id!==pass)transform(a);if(b.id!==pass)transform(b);if(c.id!==pass)transform(c);
  if(a.d<near||b.d<near||c.d<near)clipped(a,b,c,t.color,t.mat,t.k);
  else raster(a,b,c,t.color,t.mat,t.k)
 }
}
function flush(){if(!graphics)draw(batch);batch.length=0;pointIndex=faceIndex=0;origin()}


const wallList=[],trees=[],posts=[];
const woods=0x9a5932,steel=0x48535c,black=0x232731,cream=0xffedca;
const stallColors=[0xb53622,0xf4ae2b,0x189686,0x305c90];
const addBlock=(x,z,w,d)=>wallList.push([x-w/2,x+w/2,z-d/2,z+d/2]);
function label(name,str,bg,fg='#fff8d7'){
 return tex(name,sheet(512,116,(g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=fg;g.lineWidth=3;g.strokeRect(7,7,w-14,h-14);
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font='bold 70px Baroda, sans-serif';g.fillText(str,w/2,h*.56,460);
 }),5)
}
function texturesInit(){
 if(graphics){
  tex('sky',media.sky);
  tex('lamp',sheet(96,96,g=>{const beam=g.createRadialGradient(48,48,0,48,48,48);beam.addColorStop(0,'#fffede');beam.addColorStop(.16,'#ffc069a0');beam.addColorStop(1,'#ffae4010');g.fillStyle=beam;g.fillRect(0,0,96,96)}))
 }
 for(const k of ['shirts','heads','apt','tree','home','cricket','map'])tex(k,media[k]);
 tex('palace',sheet(media.palace.width,media.palace.height,(g,w,h)=>{
  g.drawImage(media.palace,0,0);
  const raw=g.getImageData(0,0,w,h),p=raw.data;
  for(let i=0;i<p.length;i+=4)if(p[i+2]>p[i]+42&&p[i+1]>p[i]+45)p[i+3]=0;
  g.putImageData(raw,0,0)
 }));
 tex('reflection',sheet(512,256,(g,w,h)=>{
  g.drawImage(media.sky,0,0,w,h);g.globalAlpha=.56;g.drawImage(media.apt,0,70,w,290);
  g.globalAlpha=1;g.fillStyle='#0c263da8';g.fillRect(0,0,w,h);
  for(let i=0;i<4;i++){g.fillStyle='#d4f3fe0c';g.fillRect(30+i*115,0,54,h)}
 }));
 tex('plate',sheet(256,66,(g,w,h)=>{g.fillStyle='#f3f3e9';g.fillRect(0,0,w,h);g.fillStyle='#174995';g.fillRect(0,0,22,h);g.fillStyle='#151519';g.font='bold 40px sans-serif';g.fillText('GJ 06 4312',30,49,213)}));
 tex('shadow',sheet(96,96,g=>{const grad=g.createRadialGradient(48,48,0,48,48,48);grad.addColorStop(0,'#000d');grad.addColorStop(.42,'#0009');grad.addColorStop(1,'#0000');g.fillStyle=grad;g.fillRect(0,0,96,96)}),4);
 const sh=['જય માતાજી','રાધે ડેરી','શ્રીજી સ્ટોર્સ','હરિ ઓમ','બાળાજી ફરસાણ','ગુજરાત પાન','મહાકાળી સેવ ઉસળ','સૂર્યા મેડિકલ','દિવ્ય સાઇકલ','રમેશની ચા','તાજાં શાક','અકોટા • ૧૦૨','અલકાપુરી','સૂરસાગર','ખંડેરાવ માર્કેટ','વડોદરા','ફતેગંજ'];
 sh.forEach((str,i)=>label('shop'+i,str,['#84291f','#006667','#ca3c20','#173769','#8a1844'][i%5]));
 people.forEach(([n],i)=>tex('jersey'+i,sheet(256,216,(g,w,h)=>{
  g.textAlign='center';g.fillStyle=i===1?'#4c2d20':'#fff5d8';g.font='bold 55px Baroda';g.fillText('વડોદરા',128,60);g.font='bold 155px Baroda';g.fillText(['૦૧','૦૨','૦૩','૦૪'][i],128,188)
 })));
 tex('tile',sheet(512,512,(g,w,h)=>{
  g.fillStyle='#b89b7e';g.fillRect(0,0,w,h);
  for(let x=0;x<8;x++)for(let y=0;y<8;y++){g.fillStyle=(x+y)%2?'#efe1c6':'#e7d5bc';g.fillRect(64*x,64*y,62,62)}
  for(let i=0;i<3800;i++){g.fillStyle='#88604045';g.fillRect(rand()*512,rand()*512,2,2)}
 }));
 tex('water',sheet(512,512,(g,w,h)=>{g.fillStyle='#45818a';g.fillRect(0,0,w,h);for(let i=0;i<1600;i++){g.fillStyle=rand()<.6?'#e4fff648':'#10446166';g.fillRect(rand()*512,rand()*512,rand()*3,4+rand()*50)}}));
 tex('mat',sheet(384,256,(g,w,h)=>{g.fillStyle='#994931';g.fillRect(0,0,w,h);g.strokeStyle='#f5b167';g.lineWidth=4;g.strokeRect(10,10,w-20,h-20);for(let i=0;i<6;i++){g.beginPath();g.arc(192,128,i*17,0,TAU);g.stroke()}}));
}
function stall(x,z,yaw,shop){
 group(x,0,z,4,()=>{
  const color=shop===9?0xd55925:0xd59b23;
  box(0,.47,0,3,.88,1.15,0x186559);box(0,.96,0,3.25,.12,1.3,woods);
  for(let s of [-1,1])for(let t of [-1,1])pole(s*1.42,0,t*.53,.065,2.74,woods);
  for(let i=-6;i<=6;i++)box(i*.272,2.57,-.1,.275,.12,2.1,i%2?color:cream);
  wall(0,2.58,-.5,3.2,.78,'shop'+shop);wall(0,.27,-.587,2,.48,'shop'+shop);
  if(shop===9){
   for(let i=-3;i<=3;i++)pole(i*.31,1,.21,.22,.34+rand()*.3,i%2?0xdca043:0xcacace);
   for(let i=0;i<5;i++)pole(-.3+i*.2,1,-.3,.128,.19,0x975b39)
  }else for(let j=0;j<6;j++)for(let n=0;n<3;n++)box(j*.47-1.22,1.09+n*.084,0,.42-n*.08,.13,.93-n*.14,[0xaac644,0xd3321a,0xf2ac22,0x43a858,0xe57726,0x88344e][j]);
 },yaw);addBlock(x,z,abs(sin(yaw))>.5?1.25:3.3,abs(sin(yaw))>.5?3.3:1.25)
}
function flat(){
 group(0,0,-80,13,()=>{
  floorTile(0,0,0,11.2,9,'tile');floorTile(-1,.009,.45,4.5,3.5,'mat');
  box(0,3.92,0,11.4,.12,9.2,0xdbcaae);
  for(let s of [-1,1]){
   box(0,1.95,s*4.55,11.2,4,.12,s>0?0x2c7974:0xf3d3a6);
   box(s*5.64,1.95,0,.13,4,9,0xe4c092);
   box(0,.12,s*4.43,11.2,.24,.09,woods);
   box(s*5.53,.12,0,.09,.24,9,woods)
  }
  wall(-.55,.92,4.44,4.1,2.32,'apt');for(let j=-2;j<=2;j++)box(-.55+j,2.06,4.38,.07,2.4,.1,woods);
  box(-.6,.86,4.3,4.52,.12,.43,woods);
  wall(3.42,1.4,4.42,2.45,1.45,'map');
  box(-1,.278,2.27,3.77,.389,1,0x173f41);
  for(let i=0;i<4;i++){
   const x=seatX(i);
   box(x,.448,2.23,.785,.15,.833,0x396965);box(x,.79,2.642,.79,.77,.26,0x2c5757);
   oval(x,.82,2.54,.43,.425,.14,0x386664,18);
   oval(x,.501,2.186,.416,.067,.442,0x417671,20)
  }
  for(let i of [-1,1]){
   box(-1+i*1.73,.53,2.27,.32,.46,1.05,0x285654);
   oval(-1+i*1.73,.745,2.27,.167,.087,.535,0x3b726a,18)
  }
  box(1.91,.408,-.25,2.2,.087,1.14,woods);for(let s of [-1,1])for(let t of [-1,1])pole(1.91+s,.01,-.25+t*.49,.069,.39,0x573126);
  for(let i=0;i<4;i++){
   const x=seatX(i)*.71+2.62,z=-.149+.173*sin(i*7);
   surface([[.452,.049,.049,x,z],[.571,.061,.061,x,z],[.578,.06,.06,x,z]],0xf9e5be,16);
   oval(x,.573,z,.056,.002,.056,0x913f12,16)
  }
  box(1.91,.47,-.52,.166,.023,.298,0x202126);
  for(let side of [-1,1]){
   const x=-.56+side*2.04;
   for(let j=-5;j<=5;j++)surface([[.28,.069,.068,x+j*.095,4.053+.053*cos(j*3)],[3.43,.064,.053,x+j*.087,4.09]],0xb75a33,9);
   rod([-3.33,3.46,4.15],[2.28,3.46,4.15],.037,0x593e28,10)
  }
  for(let [x,z] of [[-3.45,2.71],[1.65,2.7]]){
   surface([[0,.163,.163,x,z],[.51,.239,.239,x,z],[.534,.25,.25,x,z]],0xaa5731,18);
   for(let i=0;i<25;i++){
    let a=i*2.4,m=.19+.28*abs(sin(i*4)),y=.93+.79*abs(cos(i*7)),p=[x+m*sin(a),y,z+m*cos(a)];
    rod([x,.47,z],p,.012,0x47632d,6);oval(...p,.08,.192,.083,i%2?0x416a32:0x547b30,9)
   }
  }
  box(4.96,.52,.9,1.12,1.02,5.6,woods);box(4.91,1.1,.9,1.3,.14,5.7,0x2e2e2c);
  for(let i=-1;i<4;i++){
   box(5.15,2.45,i,.72,.92,.96,0xcc8746);box(4.75,2.42,i,.06,.09,.35,cream);pole(4.8,1.17,i,.27,.3,0xabbbbb)
  }
  box(4.77,1.12,-3,1.42,2.24,1.47,0xadbbbe);box(4.03,1.51,-3,.08,.08,1.49,steel);
  box(0,1.42,-4.4,1.88,2.9,.16,0x533019);
  box(0,1.39,-4.306,1.62,2.76,.05,0x995125);
  for(let s of [-1,1])for(let i=0;i<3;i++){
   box(.376*s,.52+.843*i,-4.27,.668,.735,.033,0x63331c);
   box(.376*s,.52+.843*i,-4.25,.602,.658,.026,0xb26532)
  }
  box(.70,1.13,-4.181,.115,.277,.088,0xce9949);rod([.7,1.17,-4.11],[.47,1.17,-4.11],.036,cream,12);
  box(-1.275,1.29,-4.45,.32,.203,.127,cream);
  for(let x of [-1.365,-1.275,-1.185])box(x,1.29,-4.378,.051,.081,.016,0xfffff9);
  box(-2.79,1.96,-4.433,2.06,1.29,.107,0x553822);
  box(2.95,.458,-4.047,3.55,.725,.667,0x724123);
  for(let i=0;i<4;i++){box(1.676+.85*i,.471,-3.69,.818,.576,.072,0xb07349);box(1.676+.85*i,.59,-3.644,.224,.028,.04,steel)}
  for(let i=0;i<5;i++)box(2.23,.862+i*.056,-4,.65,.052,.401,i%2?0x284448:0xc6a169);
  oval(3.84,1.015,-3.981,.204,.212,.206,0xc8552c,18);
  for(let i=0;i<13;i++)pole(-4.7,0,-3.5+i*.5,.07,1.12,woods)
 });
 group(-5.5,0,-80,5,()=>{box(0,.54,0,4,.98,.65,woods);wall(0,1.3,-.2,3.3,1.86,'home')},-PI/2);
 group(-2.79,0,-84.37,2,()=>wall(0,1.37,0,1.95,1.17,'cricket'),PI);
 for(let i=0;i<4;i++)group(1.67+i*.855,0,-84.42,2,()=>{
  box(0,1.964,0,.784,.91,.103,0x362a28);box(0,1.96,-.06,.71,.845,.045,i%2?0xba8844:0x193d43);
  wall(0,1.684,-.091,.65,.583,'jersey'+i)
 },PI)
}


const shirts=[0x197264,0xffb321,0xd95035,0x4374a0,0x8b3921,0xf1bb64,0xe14d56,0x299bcf,0x454855,0x2e937b,0x5179ab,0xf7ece0,0xa23258,0x607c46];
const shades=[0xb86c46,0xc77c4d,0xcd8758,0xb86a42,0x9c5839,0xd08b60,0xb36f4e,0xb46c4b,0xaf6440,0xc7744b,0x9c5736];
let lod=false;
const circles=new Map(),bandsA=[],bandsB=[];
function circle(n){
 let c=circles.get(n);
 if(!c){
  const s=new Float64Array(n+1),r=new Float64Array(n+1);
  for(let j=0;j<=n;j++){s[j]=sin(TAU*j/n);r[j]=cos(TAU*j/n)}
  c={s,r};circles.set(n,c)
 }
 return c
}
function surface(rings,col,n=10,cloth=-1){
 let prev=null;
 const {s,r}=circle(n);
 for(let i=0;i<rings.length;i++){
  const [y,rx,rz,x=0,z=0]=rings[i];
  const prevR=rings[max(0,i-1)],nextR=rings[min(rings.length-1,i+1)];
  const outer=i%2?bandsA:bandsB,slope=(prevR[1]-nextR[1])/max(.007,nextR[0]-prevR[0]),norm=1/sqrt(1+slope*slope);
  for(let j=0;j<n;j++){
   const dx=s[j],dz=r[j],p=point(x+rx*dx,y,z+rz*dz);
   const light=norm*((cs*dx+sn*dz)*.65-(cs*dz-sn*dx)*.32+.76*slope);
   p.lit=.81+light*.27+max(0,light)*.21;
   if(cloth>=0){
    const back=dz<0,ty=clamp((rings.at(-1)[0]-y)/.57,.002,.993);
    p.u=(cloth%2+.5-dx*.496)/2;
    p.v=((cloth>>1)+(back?.69+ty*.305:ty))/2;
    p.lit=1.02+light*.2;
   }
   outer[j]=p;
  }
  if(i>0)for(let j=0;j<n;j++){
   const u=(j+1)%n;
   quad(prev[j],prev[u],outer[u],outer[j],col,cloth>=0?"shirts":"")
  }
  prev=outer
 }
}
function oval(x,y,z,w,h,d,col,seg=8){
 surface([[y-h,.001,.001,x,z],[y-h*.48,w*.88,d*.86,x,z],[y+h*.3,w,d,x,z],[y+h*.79,w*.65,d*.63,x,z],[y+h,.001,.001,x,z]],col,seg)
}
function limb(p,q,col,w,d,kind=0,fabric=-1){
 const [x,y,z]=p,dx=q[0]-x,dy=q[1]-y,dz=q[2]-z,L=hypot(dy,dz)||1;
 const arr=lod?[[0,1],[1,.76]]:kind===0?[[0,.92],[.2,1],[.63,.9],[.92,.77],[1,.82]]:kind===1?[[0,1],[.21,1.15],[.68,.95],[.87,.8],[1,.85]]:[[0,1],[.38,.97],[.88,.72],[1,.69]];
 const n=lod?7:12;
 const {s,r}=circle(n);
 let prev;
 for(const [t,m] of arr){
  let ring=prev===bandsA?bandsB:bandsA;
  for(let j=0;j<n;j++){
   const a=j*TAU/n,v=r[j]*m*d;
   const node=point(x+dx*t+s[j]*m*w,y+dy*t+v*dz/L,z+dz*t-v*dy/L);
   let light=(cs*.65+sn*.17)*s[j]+((sn*.65-cs*.17)*(-dy/L)+.72*dz/L)*r[j];
   node.lit=.85+light*.37+.032*sin(t*41+a*3);
   if(fabric>=0){node.u=(fabric%2+.19+s[j]*.155)/2;node.v=((fabric>>1)+.158+t*.465)/2;node.lit+=.12}
   ring[j]=node
  }
  if(prev)for(let j=0;j<n;j++){
   const next=(j+1)%n;
   quad(prev[j],prev[next],ring[next],ring[j],col,fabric>=0?"shirts":"")
  }
  prev=ring
 }
}
function person3(d,t,active=false){
 const {x,z,id}=d;
 const act=d.actEnd>t&&!d.ride&&abs(d.speed)<.1?d.action:'',dance=act==='dance',beat=(t-(d.actStart||0))*5.84;
 const a=d.a+(dance?.53*sin(beat*.5)+TAU*clamp((beat-12)*.105,0,1):0);
 let dist=hypot(camera.x-x,camera.z-z);
 if(!active&&(!visible(x,.98,z,1.55,49)||dist<.85))return;
 if(d.ride&&d.car&&d.vehicle?.kind==="auto"){auto({...d,...d.vehicle,spin:d.p,s:1});return}
 if(d.ride&&d.car){origin(x,0,z,a);hatchback(d.vehicle?.color??[0x23584d,0xe9ac2f,0xbe4237,0x3a5f9c][d.id],d.p);return}
 lod=dist>(graphics?9:6.5)&&!active;
 const fabric=id<4?(!S.gear[id].look?id:-1):[3,2,2,0,1,3,0,1,2,3][id-4];
 const shirt=fabric>=0?[0x1d4036,0xb48440,0x9e5045,0x486384][fabric]:id<4?[shirts[id],0x652e73,0x75b7d0,0x3a4251][S.gear[id].look]:shirts[id],skin=shades[id%shades.length],jeans=[0x35333b,0x30496a,0x28292f,0x5a6879,0x593626,0x304463][id%6],hair=id===8?0x635955:0x241c1c;
 const female=[5,6,9,12].includes(id),riding=!!d.ride,jump=d.y||0;
 const speed=d.speed||0,m=dance?.54:riding?0:min(1,speed/1.65),run=riding?0:clamp((speed-2.2)/2.3,0,1),p=dance?beat:d.p||0;
 const progress=d.rise||0,seated=d.sitting,bob=sin(t*1.45+id*5);
 const bend=seated?.067*(1-progress)+.12*sin(progress*PI)+.014*bob:act==="clean"?.156:riding?.084:run*.132,breath=.009*sin(t*2.9+id),bounce=riding?.004*sin(t*16):(.024+.018*run)*abs(sin(p))*m;
 const hip=seated?.608+progress*.325:riding?.904:.933+bounce-.018*m+(dance?.06*abs(sin(beat)):0),neck=hip+.538+breath,swivel=sin(p)*m*.115,idle=sin(t*1.2+id*3)*.07*(1-m);
 origin(x,jump,z,a);
 if(riding)scooter(d.vehicle?.color??[0x24a681,0xff702c,0x943236,0x365cbb][id%4],d.p);
 if(active&&courier?.loaded){
  const py=riding?1.025:1.237,pz=riding?-.5:-.326;
  box(0,py,pz,.48,.42,.36,0xc68945);
  box(0,py,pz,.079,.428,.369,0xffda8a);
  box(0,py,pz,.485,.047,.366,0xecd1a2);
  box(.135,py+.08,pz-.188,.125,.079,.011,cream)
 }
 for(let side of [-1,1]){
  let phase=p+(side>0?0:PI),f=sin(phase),lift=max(0,cos(phase));
  let footY=.12+lift*(.18+.22*run)*m,footZ=.014+f*m*(.34+.16*run),legX=side*(.115+.018*m);
  if(jump>.02){footY+=side>0?.27:.11;footZ+=side>0?.18:-.34}
  if(seated){footZ=(.49+.047*sin(id*13+side))*(1-progress);legX=(.177-.06*progress)*side;footY=.123}
  if(riding){footY=.34;footZ=.343;legX=side*.177}
  let ankle=[legX,footY,footZ],base=[side*.104,hip,0];
  const gap=hip-footY,reach=hypot(gap,footZ),h=sqrt(max(0,.422*.422-reach*reach*.25));let knee=[legX,(hip+footY)*.5+footZ*h/reach,footZ*.5+gap*h/reach];
  if(seated)knee=[legX,.585-.046*progress,.43*(1-progress)];
  if(riding)knee=[legX,.71,.39];
  limb(base,knee,jeans,.102,.117);
  limb(knee,ankle,dark(jeans,.95),.078,.087,1);
  if(!lod)oval(knee[0],knee[1],knee[2],.082,.081,.082,jeans,8);
  if(lod){box(legX,footY-.05,footZ+.05,.14,.14,.25,black)}
  else{
   const h=footY-.118;
   surface([[h,.061,.136,legX,footZ+.052],[h+.038,.073,.149,legX,footZ+.052]],0xe8e1cd,10);
   surface([[h+.037,.073,.148,legX,footZ+.052],[h+.074,.069,.146,legX,footZ+.052],[h+.108,.071,.112,legX,footZ+.024],[h+.162,.064,.079,legX,footZ-.005],[h+.166,.005,.005,legX,footZ]],id%2?0xf0ebe2:0x342e2f,10);
   box(legX,h+.085,footZ-.088,.088,.044,.009,shirt)
  }
 }
 surface([[hip-.085,.144,.092],[hip-.012,.194,.13],[hip+.135,.176,.119]],jeans,lod?6:12);
 origin(x,jump,z,a+swivel+idle*.25);
 const width=female?.181:.211;
 surface([[hip-.034,.191,.14],[hip+.006,.21,.156],[hip+.028,.204,.15],[hip+.058,.214,.153],[hip+.162,.185,.136,0,bend*.45],[hip+.365,width+.028,.154,0,bend*.83],[neck-.073,width+.047,.136,0,bend],[neck-.026,width+.027,.104,0,bend],[neck+.013,.095,.087,0,bend]],shirt,lod?12:28,fabric);
 if(!lod){
  for(let side of [-1,1]){
   const shoeColor=dark(jeans,.78);
   rod([side*.018,hip+.008,-.128],[side*.146,hip-.013,-.102],.009,shoeColor,4)
  }
 }
 if(id<4&&!lod){
  // The print follows the back of a curved shirt.
  for(let k=0;k<6;k++){
   const t0=k/6,t1=(k+1)/6,x1=(t0-.5)*.233,x2=(t1-.5)*.233;
   const v=(x,y,m,u)=>point(x,neck-.094-y*.205,bend*(1-y*.39)-.159+1.53*x*x,u,m);
   quad(v(x1,0,0,t0),v(x2,0,0,t1),v(x2,1,1,t1),v(x1,1,1,t0),shirt,'jersey'+id,.98)
  }
  surface([[neck-.006,.108,.092,0,bend],[neck+.019,.091,.083,0,bend]],dark(shirt,.63),14);
  for(let side of [-1,1])rod([.158*side,hip+.012,-.091],[.144*side,hip+.279,-.097+bend*.4],.004,dark(shirt,.72),3)
 }
 for(let s of [-1,1]){
  let wave=-m*s*sin(p)*(.38+.37*run);
  if(jump>.02)wave=s*.81;
  let armL=neck-.069;
  let top=[s*(width+.01),armL,bend],elbow=[s*(width+.072),armL-.307*cos(wave),bend+.307*sin(wave)-.03],wrist=[s*(width+.065),elbow[1]-.27*cos(wave+.21+run*.76),elbow[2]+.27*sin(wave+.21+run*.76)];
  if(seated){elbow=[s*.29,neck-.356,.159*(1-progress)];wrist=[s*(.167+.114*progress),.72+.011*bob+.152*progress,.38*(1-progress)]}
  if(riding){elbow=[s*.32,1.152,.275];wrist=[s*.283,1.112,.53]}
  if(d.wave&&s===1&&!riding){elbow=[.35,neck-.23,.08];wrist=[.42+.073*sin(t*10),neck+.05,.17]}
  if(dance||act==='cheer'){
   const clap=dance?max(0,cos(beat*2)):0;
   elbow=[s*(.412-.16*clap),neck+.089+.078*sin(beat),.144];
   wrist=[s*(.37-.331*clap),neck+.363-.148*clap+.086*sin(beat),.225+.056*clap]
  }else if(act==='tea'||act==='food'){
   const lift=clamp((1-cos(beat*.78))*.6,0,1);
   if(s===1){
    elbow=[.296,neck-.27+lift*.13,.206];wrist=[.13-.065*lift,neck-.135+.178*lift,.38-.146*lift];
    if(act==='tea'){
     pole(wrist[0]-.049,wrist[1]-.047,wrist[2],.059,.128,cream);
     pole(wrist[0]-.049,wrist[1]+.081,wrist[2],.05,.006,0x935625)
    }else rod(wrist,[.015,wrist[1]+.056,wrist[2]-.058],.014,steel,5)
   }else if(act==='food'){
    elbow=[-.3,neck-.327,.096];wrist=[-.125,neck-.29,.337];
    pole(0,wrist[1]+.029,.34,.17,.043,cream);pole(0,wrist[1]+.074,.34,.14,.031,0xffb325)
   }
  }else if(act==='photo'){
   const lift=.36*(1-clamp(beat*.26,0,1));
   elbow=[s*.305,neck-.12-lift*.53,.22];wrist=[s*.102,neck+.167-lift,.227];
   if(s===1){box(0,wrist[1],.245,.21,.143,.106,black);pole(0,wrist[1]+.075,.245,.023,.024,steel);box(0,wrist[1],.337,.137,.115,.135,beat>7&&beat<8?cream:steel)}
  }else if(act==='clean'){
   const sweep=sin(beat)*.31;
   elbow=[s*.263,neck-.306,.282];
   const grip=neck-.343+s*.117,along=(grip-.042)/(neck-.042);
   wrist=[mix(sweep,.223+sweep*.38,along)-s*.026,grip,mix(.715,.49,along)];
   if(s===1){
    rod([sweep,.042,.715],[.223+sweep*.38,neck,.49],.024,woods,7);
    box(sweep,.04,.715,.61,.077,.123,0x28505b)
   }
  }
  let cuff=top.map((v,i)=>mix(v,elbow[i],.63));
  if(!lod)oval(...top,.087,.078,.088,shirt,16);
  limb(top,cuff,shirt,.097,.103,0,fabric);
  limb(cuff,elbow,skin,.068,.071);limb(elbow,wrist,skin,.055,.059,2);
  if(!lod){
   oval(...elbow,.056,.056,.056,skin,12);
   oval(wrist[0],wrist[1]-(riding?0:.029),wrist[2]+.018,.038,.062,.051,skin,12);
   if(!riding)for(let j=0;j<4;j++){
    let y=wrist[1]-.066,z=wrist[2]+.016+(j-1.5)*.021;
    rod([wrist[0],y,z],[wrist[0]-.019*s,y-.055+.006*abs(j-1),z+.007],.011,skin,6,.009)
   }
   oval(wrist[0]-s*.028,wrist[1]-.034,wrist[2]+.053,.016,.043,.024,skin,5);
   if(s===-1)rod(wrist,wrist.map((v,i)=>mix(v,elbow[i],.13)),.047,0x2d2726,8)
  }else box(wrist[0],wrist[1]-.045,wrist[2],.078,.117,.09,skin)
 }
 const headZ=bend+.018+.028*run;
 surface([[neck-.065,.081,.083,0,bend],[neck+.112,.075,.088,0,headZ]],dark(skin,.84),16);
 if(female&&id===6)surface([[.09,.271,.167],[hip,.203,.136],[hip+.13,.198,.154]],0xbe3855,9);
 const faceY=neck+.168;
 origin(x+sin(a)*headZ,jump+faceY,z+cos(a)*headZ,a+idle+swivel*.4+(seated?.21*sin(t*.74+id*1.3):0));
 const index=[0,1,2,3,4,5,6,7,4,5,7,4,6,7][id]??7;
 const speechName=id<4?id:d.key?locals[d.key][0]:passerNames[d.slot%passerNames.length];
 const open=speechName===speechBox.speaker?.003+.010*abs(sin(clock*14)):0;
 // A UV-mapped cranium with a raised nose bridge, inset eyes and a moving jaw.
 const rings=[
  [-.13,.018,.049,.054,.992,.093],[-.117,.054,.078,.036,.956,.235],[-.095,.071,.092,.025,.893,.307],
  [-.068,.082,.106,.014,.784,.354],[-.058,.086,.109,.012,.747,.362],[-.041,.09,.109,.01,.689,.37],
  [-.025,.093,.112,.008,.615,.374],[.005,.096,.117,.002,.491,.375],[.021,.096,.119,-.003,.426,.374],
  [.046,.098,.126,-.004,.333,.378],[.085,.099,.127,-.007,.17,.387],[.115,.096,.117,-.009,.033,.385],
  [.14,.089,.104,-.011,.009,.344],[.157,.061,.074,-.014,.009,.27],[.164,.001,.001,-.016,.009,.012]];
 let prev;
 const N=lod?10:(active||dist<4.5?28:18);
 for(let i=0;i<rings.length;i++){
  if(lod&&[1,3,5,7,9,11,13].includes(i))continue;
  const [y,w,rz,offset,v,tx]=rings[i],row=[];
  for(let j=0;j<=N;j++){
   const a=TAU*(j/N-.5),s=sin(a),c=cos(a);
   const nose=(i===6?.026:i===7?.016:i===8?.009:0)*max(0,1-abs(s)*3.7);
   const p=point(w*s,y-(i<=3?open:0),offset+rz*c+(c>0?nose:0),((index%4)+.5-s*tx)/4,((index>>2)+v)/2);
   p.lit=.98+.18*(cs*s+sn*c)-.08*(cs*c-sn*s)-.18*abs(s)+(i<3?-.14:0);
   row.push(p);
   if(j&&prev){
    const front=cos(a-PI/N)>0;
    const scalp=i>=12||(i>=5+Math.round(1.9*s*s)&&!front);
    quad(prev[j-1],prev[j],p,row[j-1],scalp?hair:skin,front&&i<12?'heads':'',1)
   }
  }
  prev=row
 }
 if(!lod){
  for(let s of [-1,1])oval(.094*s,-.012,-.008,.014,.035,.021,skin,10);
  if(open)oval(0,-.058-open*.5,.124,.026,open*.57,.006,0x492021);
  if(index!==2)oval(0,.116,-.021,.102,.062,.122,0x201a1b,18);
  if(index===2)for(let q=0;q<13;q++)oval(.09*cos(q*2.4),.119+.013*sin(q*3.13),.109*sin(q*2.4),.029,.039,.033,0x241917,8);
  if(index===1)for(let s of [-1,1])rod([s*.09,.027,.04],[s*.10,.02,-.03],.004,black);
 }
 if(female)oval(0,-.09,-.098,.119,.213,.071,hair,14);
 if(riding){oval(0,.069,-.01,.14,.137,.162,0x222934,16);oval(0,.055,.111,.121,.064,.063,0x35465b,14)}
}
function wheel(x,y,z,r,w,spin=0){
 const detail=hypot(ox-camera.x,oz-camera.z)<(graphics?12:8),N=detail?28:12;
 function pt(t,rad,l){return point(x+w*l,y+r*rad*cos(t),z+r*rad*sin(t))}
 for(let i=0;i<N;i++){
  let u=i*TAU/N+spin,v=(i+1)*TAU/N+spin;
  quad(pt(u,1,-.8),pt(u,1,.8),pt(v,1,.8),pt(v,1,-.8),0x28272a,'',.71+.26*cos(u));
  for(let s of [-1,1]){
   function band(a,b,c,d,col,k=1){quad(pt(u,a,s*b),pt(v,a,s*b),pt(v,c,s*d),pt(u,c,s*d),col,'',k)}
   if(detail)band(1,.8,.91,1,0x2f2d2f,.81+.24*cos(u));
   band(detail?.91:1,detail?1:.8,.68,1,0x201f22);
   band(.68,1,.612,1,0xb7baba,.9+.28*sin(u));
   band(.612,1,0,1,0x282832);
   if(detail){
    band(.48,1.006,.28,1.006,0x535358);
    if(i%4===0)quad(pt(u,.64,1.02*s),pt(v,.64,1.02*s),pt(v+.39,.16,1.02*s),pt(u+.22,.16,1.02*s),0xd5d6d2,'',.89+.24*cos(u));
    band(.158,1.04,0,1.04,0x979797)
   }
  }
 }
}
function scooter(col,p=0){
 for(let z of [-.627,.68])wheel(0,.306,z,.303,.075,p*1.22);
 const detail=hypot(ox-camera.x,oz-camera.z)<16;
 const metal=0xa1aaad;
 for(let s of [-1,1]){
  rod([.093*s,.292,.68],[.093*s,1.06,.467],.034,metal,8);
  rod([.11*s,.297,-.63],[.11*s,.36,.124],.043,0x292731,8);
  rod([.1*s,.3,-.58],[.1*s,.7,-.384],.034,steel,7);
  rod([s*.19,.677,-.44],[s*.128,.32,.028],.027,black,8);
  rod([.134*s,.32,.025],[s*.118,.773,.441],.035,black,8);
  if(detail){
   rod([.194*s,1.103,.52],[.32*s,1.3,.564],.009,steel,5);
   oval(.329*s,1.305,.573,.08,.046,.024,0x303338,12);
   oval(.329*s,1.305,.562,.071,.039,.022,0xa6bdc5,12);
   oval(.236*s,.709,-.758,.042,.035,.053,0xff921f,9)
  }
 }
 oval(0,.392,.065,.168,.183,.208,0x292a30,12);
 for(let i=0;i<6;i++)oval(0,.401+i*.027,.102,.178,.018,.176,0x696c6e,10);
 rod([-.184,.245,-.14],[-.201,.351,-.845],.068,0xbbc1c2,12,.086);
 oval(-.201,.351,-.845,.079,.081,.027,0x161618,12);
 oval(0,.666,-.378,.216,.091,.46,col,16);
 oval(0,.747,-.28,.194,.072,.45,0x27252a,16);
 oval(0,.769,.253,.204,.174,.289,col,18);
 oval(0,.599,.689,.115,.052,.259,col,15);
 box(0,.728,-.84,.261,.064,.051,0xff2e22);box(0,.574,-.905,.233,.098,.022,cream);
 wall(0,.529,-.919,.224,.09,'plate');
 rod([-.364,1.113,.508],[.364,1.113,.508],.03,0x262425,9);
 oval(0,.974,.557,.155,.16,.164,col,14);
 oval(0,.965,.678,.122,.106,.065,0xfff5bc,16);
 oval(0,1.127,.489,.133,.067,.073,black,12)
}
function auto(car){
 origin(car.x,0,car.z,car.a);
 const green=car.color,gold=0xffc32a;
 if(car.bike){
  if(!car.parked&&hypot(car.x-camera.x,car.z-camera.z)<17)person3({...car,id:7,ride:true,vehicle:car,p:car.spin||0},clock);
  else scooter(green,car.spin||0);return
 }
 if(car.kind==='car'){hatchback(car.color,car.spin||0);return}
 for(let s of [-1,1])wheel(.625*s,.307,-.77,.305,.106,car.z*car.s/.305);
 wheel(0,.309,1.06,.309,.095,car.z*car.s/.309);
 box(0,.495,-.1,1.37,.39,2.16,green);box(0,.936,-.943,1.368,.76,.22,green);
 box(0,1.425,-1.019,1.38,.445,.14,0x292828);
 box(0,1.446,-1.104,.934,.29,.029,0x374349);
 box(0,1.758,-.134,1.486,.233,2.175,0x211f20);
 box(0,1.677,.99,1.418,.132,.21,gold);
 box(0,.876,1.01,1.23,.44,.215,green);
 box(0,1.35,.978,1.19,.53,.074,0x39505a);
 box(0,1.083,1.06,1.32,.139,.191,gold);
 box(0,.861,1.139,.38,.139,.041,0xfff1c8);
 box(0,.661,-1.184,.39,.125,.018,gold);
 box(0,1.155,-1.145,1.37,.08,.033,gold);
 box(0,.481,-1.141,1.3,.067,.093,black);
 box(0,.352,-1.058,1.31,.072,.086,steel);
 box(0,1.44,-1.111,.052,.29,.013,black);
 box(0,.84,-1.101,.536,.08,.05,black);
 for(let i=-2;i<3;i++)box(i*.072,.655,-1.203,.028,.062,.016,0x402b11);
 box(0,1.47,1.087,.62,.018,.011,0xa5b3b3);
 box(0,1.367,1.093,.051,.53,.03,black);
 for(let i=-2;i<3;i++)box(i*.205,1.883,-.25,.05,.02,1.52,0x383637);
 box(0,.783,-.64,1.22,.36,.37,0x4a2f22);box(0,1.014,.45,.51,.41,.26,0xe3dacb);
 box(0,1.319,.45,.265,.291,.25,0x6d432e);
 for(let s of [-1,1]){
  box(.64*s,1.291,.954,.077,.773,.14,gold);box(.646*s,1.207,-.904,.097,.87,.31,black);
  box(.649*s,.787,-.681,.11,.21,.47,gold);box(.54*s,.845,1.137,.135,.097,.041,cream);box(.56*s,.793,-1.069,.17,.106,.078,0xe84324)
 }
}


function hatchback(color,roll=0){
 const trim=0x20212a,detail=hypot(ox-camera.x,oz-camera.z)<19,chrome=0xc7cccf;
 for(let s of [-1,1])for(let z of [-1.18,1.19])wheel(.779*s,.33,z,.324,.116,roll);
 // Cross-sections run from the rear bumper to the curved bonnet.
 const stations=[[-1.88,.625,.83],[-1.829,.785,.901],[-1.69,.86,.984],[-1.47,.885,1.023],[-1.16,.895,1.044],[-.82,.876,1.024],[-.19,.866,1.012],[.76,.873,.989],[1.18,.897,.962],[1.508,.881,.917],[1.738,.83,.862],[1.858,.704,.78],[1.896,.573,.74]];
 const rings=[];
 for(const [z,w,h] of stations){
  let arch=.259;
  for(const az of [-1.18,1.19])if(abs(z-az)<.41)arch=max(arch,.33+sqrt(max(0,.151-(z-az)**2)));
  const profile=[[.81,.218,.47],[.97,arch,.68],[1,max(arch+.009,h*.768),.77],[.991,h*.931,1.09],[.943,h*.963,1.28],[.827,h*.987,1.01],[.6,h,1.05],[0,h+.023,1.15]];
  const ring=[];
  for(const s of [-1,1])for(const [k,y,l] of profile){
   const u=point(k*w*s,y,z);u.lit=l+s*.105*cs-.15*sn;ring.push(u)
  }
  rings.push(ring);
 }
 for(let i=0;i<rings.length;i++){
  const a=rings[i],b=rings[i-1];
  for(let j=0;j<7;j++){
   if(!i||i===rings.length-1)quad(a[j],a[j+8],a[j+9],a[j+1],color,'',i?.94:.83);
   if(!i)continue;
   for(let k of [j,j+8])quad(a[k],a[k+1],b[k+1],b[k],j===0?trim:color)
  }
 }
 box(0,.393,0,1.54,.307,3.35,trim);
 // Windshield, quarter glass and roof with sky reflections.
 const cab=[[-1.63,.989,.776],[-1.513,1.217,.754],[-1.316,1.468,.709],[-1.148,1.518,.68],[-.82,1.542,.683],[-.21,1.541,.674],[.312,1.514,.672],[.465,1.461,.683],[.765,1.246,.736],[1.112,.961,.788]];
 let row;
 for(let i=0;i<cab.length;i++){
  const [z,y,w]=cab[i],glass=i<3||i>6,now=[];
  for(let j=0;j<=10;j++){
   const u=j/5-1,p=point(w*u,y+.051*(1-u*u),z,.5+.32*u+.15*sin(camera.yaw+sn),i<=2?.78-i*.345:.07+(i-7)*.37);
   p.lit=glass?.69+.43*(1-u*u)+.37*cos(z*13+u*1.3):1.07+.12*cos(z*6+u*3);
   now.push(p);
   if(j&&i)quad(row[j-1],row[j],p,now[j-1],color,i<=2||i>=8?"reflection":"");
  }
  row=now
 }
 for(let s of [-1,1]){
  const glass=(y,z)=>point(s*(.819-(y-.97)*.27),y,z);
  const contour=[[-1.64,1.006],[-1.31,1.454],[-1.11,1.479],[.297,1.451],[.42,1.408],[1.084,.964]];
  for(let i=1;i<contour.length;i++){
   const [z,y]=contour[i],[u,h]=contour[i-1];
   const a=glass(h,u),b=glass(y,z),c=glass(.966,z),d=glass(.966,u);
   a.lit=b.lit=1.17;c.lit=d.lit=.68;
   a.u=d.u=.49+u*.235+.085*sin(camera.yaw);b.u=c.u=.49+z*.235+.085*sin(camera.yaw);
   a.v=b.v=.12;c.v=d.v=.89;
   quad(a,b,c,d,0x354857,"reflection")
   rod([s*(.819-(h-.97)*.27),h,u],[s*(.819-(y-.97)*.27),y,z],.027,color,7)
  }
  for(const [z,y,v,r,c] of [[-1.598,1.463,-1.279,.104,color],[-.38,1.458,-.35,.055,trim],[1.07,1.456,.422,.04,color]]){
   rod([s*.795,.978,z],[s*.679,y,v],r,c,9)
  }
  rod([s*.821,.99,-1.56],[s*.821,.976,1.072],.019,chrome,7);
  oval(s*.936,1.062,.784,.13,.069,.093,color,14);
  oval(s*.938,1.062,.739,.115,.049,.057,0x414e56,12);
  oval(s*.614,.792,-1.837,.208,.092,.055,0x8f0e1a,14);
  oval(s*.614,.802,-1.876,.184,.025,.031,0xff4234,14);
  oval(s*.588,.739,1.847,.213,.086,.068,0xacaeae,14);
  oval(s*.588,.759,1.882,.179,.039,.049,0xfff7d7,14);
  if(detail){
   for(let z of [-.916,-.19])oval(s*.872,.87,z,.023,.023,.094,chrome,12);
   rod([s*.875,.935,-.38],[s*.87,.332,-.326],.005,trim,4);
   rod([s*.852,.329,-.78],[s*.852,.329,.803],.03,trim,7);
   box(s*.523,.437,-1.889,.218,.032,.017,0xf02928);
   box(s*.57,.477,1.89,.165,.029,.037,cream)
  }
 }
 box(0,.323,-1.826,1.387,.143,.147,trim);
 box(0,.609,-1.887,.518,.151,.049,0x242329);
 wall(0,.546,-1.914,.479,.125,'plate');
 oval(0,.806,-1.893,.055,.047,.024,chrome,12);
 box(0,1.465,-1.337,1.41,.053,.255,color);
 box(0,1.452,-1.47,.47,.037,.019,0xec3523);
 box(0,.537,1.89,1.017,.269,.061,trim);
 if(detail){
  for(let i=0;i<5;i++)box(0,.433+.052*i,1.927,.98,.01,.012,0x686769);
  rod([-.23,1.134,-1.61],[.284,1.184,-1.593],.013,trim,6);
  rod([0,1.57,-1.04],[0,1.781,-1.197],.009,trim,5)
 }
}

const scale=.32,side=44,halfWidth=[1.02,2.03,3.18,4.36,5.27];
const sites={},sectors={},hints={},navNodes={},grid=new Map(),cache=new Map(),U=vadData.nodes,countV=U.length/2;
const heads=new Int32Array(countV).fill(-1),rankV=new Uint8Array(countV),links=[],from=[],to=[],ranks=[],packed=[],landforms=[];
const ix=i=>U[i*2]*scale,iz=i=>U[i*2+1]*scale;
const markId=(a,b)=>a*1024+b;
function cell(a,b){
 const k=markId(a,b);if(!grid.has(k))grid.set(k,{a,b,edges:[],plots:[],forms:[]});return grid.get(k)
}
function linkRoad(a,b,r){
 from.push(a);to.push(b);ranks.push(r);links.push(heads[a]);heads[a]=to.length-1;rankV[a]=max(rankV[a],r)
}
function around(x,z,n,handler){
 const a=floor(x/side),b=floor(z/side);
 for(let p=a-n;p<=a+n;p++)for(let q=b-n;q<=b+n;q++){
  const g=grid.get(markId(p,q));if(g)handler(g)
 }
}
function street(){
 for(const way of vadData.ways){
  const r=way[0];
  for(let j=2;j<way.length;j++){
   let a=way[j-1],b=way[j];if(a===b)continue;
   const k=to.length;linkRoad(a,b,r);linkRoad(b,a,r);
   cell(floor((ix(a)+ix(b))/2/side),floor((iz(a)+iz(b))/2/side)).edges.push(k)
  }
 }
 const buildings=vadData.buildings;
 for(let i=0;i<buildings.length;i+=5){
  const x=buildings[i]*scale,z=buildings[i+1]*scale;
  cell(floor(x/side),floor(z/side)).plots.push([x,z,buildings[i+2]*scale,buildings[i+3]*scale,buildings[i+4]/100])
 }
 for(let f of vadData.areas){
  let x1=1e6,z1=1e6,x2=-1e6,z2=-1e6;
  for(let i=1;i<f.length;i+=2){
   f[i]*=scale;f[i+1]*=scale;
   x1=min(x1,f[i]);x2=max(x2,f[i]);z1=min(z1,f[i+1]);z2=max(z2,f[i+1])
  }
  landforms.push(f);
  for(let a=floor(x1/side);a<=floor(x2/side);a++)for(let b=floor(z1/side);b<=floor(z2/side);b++)cell(a,b).forms.push(f)
 }
 const Q=new Int32Array(countV),seen=new Uint8Array(countV);
 let biggest=0;
 for(let i=0;i<countV;i++){
  if(seen[i])continue;
  Q[0]=i;seen[i]=1;let end=1;
  for(let j=0;j<end;j++)for(let e=heads[Q[j]];e>=0;e=links[e])if(!seen[to[e]]){seen[to[e]]=1;Q[end++]=to[e]}
  if(end>biggest){biggest=end;packed.length=0;for(let j=0;j<end;j++)packed.push(Q[j])}
 }
 for(const [k,[n,x,z]] of Object.entries(areas)){
  let node=closestNode(x*scale,z*scale,k==='home'?3:1,k==='home'?64:3);
  navNodes[k]=node;
  let link=heads[node];for(let e=link;e>=0;e=links[e])if(ranks[e]>ranks[link]||ranks[e]===ranks[link]&&distNode(node,to[e])>distNode(node,to[link]))link=e;
  const a=atan2(ix(to[link])-ix(node),iz(to[link])-iz(node));
  sites[k]=[ix(node),iz(node),a];sectors[k]=n;
  label('spot'+k,n,'#12534c');
 }
 for(let [k,n] of Object.entries(locals)){
  const [x,z,a]=sites[n[1]],b=['r','m','b','p'].includes(k)?-1.55:1.55;
  hints[k]=[x+sin(a)*2.54+cos(a)*b,z+cos(a)*2.54-sin(a)*b]
 }
 for(let key of ['cha','market']){
  const [x,z,a]=sites[key];stall(x+sin(a)*4.36,z+cos(a)*4.36,a,key==='cha'?9:10)
 }
 for(let key of ['mandvi','palace']){
  const [x,z,a]=sites[key];group(x+cos(a)*21,0,z-sin(a)*21,24,()=>wall(0,0,0,38,16,'palace',1),a+PI/2,110)
 }
 pickup=sites.market.slice(0,2);destination=sites.manjal.slice(0,2);
}
function distNode(a,b){return hypot(ix(a)-ix(b),iz(a)-iz(b))}
function closestNode(x,z,want=1,weight=3){
 let best=Infinity,id=0;
 for(let n of packed){
  const dx=ix(n)-x,dz=iz(n)-z,err=dx*dx+dz*dz+max(0,want-rankV[n])*weight*weight;
  if(err<best){id=n;best=err}
 }
 return id
}
function district(x,z,except=''){
 let best=1e9,id='home';
 for(const [k,[a,b]] of Object.entries(sites))if(k!==except){
  const d=(a-x)**2+(b-z)**2;if(d<best){best=d;id=k}
 }
 return id
}
function hash2(x,z){let h=Math.imul(x|0,1597334677)^Math.imul(z|0,3812015801);h=Math.imul(h^(h>>>15),0x85ebca6b);return ((h^(h>>>13))>>>0)/4294967296}
function region(g,forms,map=false){
 g.lineCap='round';g.lineJoin='round';
 for(let f of forms){
  const i=f[0];g.beginPath();g.moveTo(f[1],f[2]);for(let j=3;j<f.length;j+=2)g.lineTo(f[j],f[j+1]);
  let c=i===0?(map?'#547864':'#688053'):i===4?'#5f5242':i===5?'#484952':'#32869c';
  if(i<=1){g.fillStyle=c;g.fill()}else{g.lineWidth=[0,0,7.3,2,1.06,12][i];g.strokeStyle=c;g.stroke()}
 }
}
function roadPath(g,edges,r){
 g.beginPath();for(let j=0;j<edges.length;j++){
  let e=edges[j];if(ranks[e]!==r)continue;
  g.moveTo(ix(from[e]),iz(from[e]));g.lineTo(ix(to[e]),iz(to[e]))
 }
}
function roadNet(g,edges,map=false,mag=1){
 g.lineJoin=g.lineCap='round';
 const low=map?(mag<.08?2:mag<.16?1:0):0;
 if(!map)for(let r=low;r<5;r++){roadPath(g,edges,r);g.strokeStyle='#c1b398';g.lineWidth=halfWidth[r]*2+2.92;g.stroke()}
 for(let r=low;r<5;r++){
  roadPath(g,edges,r);g.lineWidth=map?max((r>=2?1.35:.76)/mag,halfWidth[r]*1.9):halfWidth[r]*2;
  g.strokeStyle=map?['#626f72','#7a8988','#b8bdb0','#e4e1ce','#f2d284'][r]:r===0?'#9d8b72':'#535256';g.stroke()
 }
 if(!map){
  g.setLineDash([1.65,2.1]);g.strokeStyle='#f2e9d6a9';g.lineWidth=.123;
  for(let r=2;r<5;r++){roadPath(g,edges,r);g.stroke()}
  g.setLineDash([])
 }
}
function paintLand(a,b){
 const k=markId(a,b);
 if(cache.has(k)){const item=cache.get(k);cache.delete(k);cache.set(k,item);return item}
 const x=a*side,z=b*side,edges=[],plots=[],forms=new Set(),obstacles=[],foliage=[],fixtures=[];
 around(x+1,z+1,1,cell=>{edges.push(...cell.edges);cell.forms.forEach(f=>forms.add(f))});
 const width=graphics?384:320,pp=width/side,name='tile:'+k;
 const ground=sheet(width,width,g=>{
  g.fillStyle=abs(x)<2020&&abs(z)<2050?'#ac9e7d':'#909065';g.fillRect(0,0,width,width);
  g.save();g.scale(pp,-pp);g.translate(-x,-z-side);region(g,forms);roadNet(g,edges);
  g.restore();g.globalAlpha=.33;g.globalCompositeOperation='overlay';
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)g.drawImage(media.road,i*256,j*256,256,256);
  g.globalCompositeOperation='source-over';g.globalAlpha=1
 });
 const bits=ground.getContext('2d').getImageData(0,0,width,width).data;
 function allowed(u,v,r){
  const pixel=4*(clamp(floor((z+side-v)*pp),0,width-1)*width+clamp(floor((u-x)*pp),0,width-1));
  if(bits[pixel+2]>bits[pixel]+15||bits[pixel+1]>bits[pixel]+16)return false;
  for(let e of edges){
   let p=from[e],q=to[e],dx=ix(q)-ix(p),dz=iz(q)-iz(p),tx=u-ix(p),tz=v-iz(p);
   let t=clamp((dx*tx+dz*tz)/(dx*dx+dz*dz),0,1);
   if((tx-dx*t)**2+(tz-dz*t)**2<(r+halfWidth[ranks[e]]+.74)**2)return false
  }
  for(let w of obstacles)if((w.u-u)**2+(w.v-v)**2<(r+w.r+.26)**2)return false;
  return true
 }
 const shadows=ground.getContext('2d');shadows.save();shadows.scale(pp,-pp);shadows.translate(-x,-z-side);
 function house(u,v,w,d,angle,n){
  const r=hypot(w,d)*.48;
  if(!allowed(u,v,r))return;
  let h=(n>.83?4:1+floor(n*3))*3.13+.75;
  obstacles.push({u,v,r,w,d,angle,h,n});
  shadows.fillStyle='#322a343c';shadows.fillRect(u-r*1.42,v-r*.56,r*2.25,r*1.7)
 }
 for(let [u,v,w,d,angle] of grid.get(k)?.plots||[]){
  house(u,v,clamp(w,2.9,17),clamp(d,2.9,15),angle,hash2(u*10,v*10))
 }
 for(let e of edges){
  let i=from[e],j=to[e],dx=ix(j)-ix(i),dz=iz(j)-iz(i),len=hypot(dx,dz);
  if(len<1.35||!ranks[e])continue;
  let ang=atan2(dx,dz),s=sin(ang),c=cos(ang);
  for(let sign of [-1,1]){
   let midX=(ix(i)+ix(j))/2,midZ=(iz(i)+iz(j))/2;
   const n=hash2(e,sign*1143),n2=hash2(6501,e+sign),w=6+n2*6,d=4.1+n*3.8;
   const road=halfWidth[ranks[e]],offset=sign*(road+hypot(w,d)*.52+1.25);
   const u=midX+c*offset,v=midZ-s*offset;
   if(floor(u/side)===a&&floor(v/side)===b&&n2>.028&&ranks[e]!==4)house(u,v,w,d,ang+PI/2,n);
   const R=sign*(road+1.17),tx=midX+c*R,tz=midZ-s*R;
   if(floor(tx/side)!==a||floor(tz/side)!==b)continue;
   if(n<.36&&allowed(tx,tz,.1)){
    foliage.push([tx,tz,7+4*n2]);shadows.fillStyle='#18203141';shadows.beginPath();shadows.ellipse(tx-1.45,tz+.9,3.29,1.94,-.36,0,TAU);shadows.fill()
   }else if(n>.78&&ranks[e]>=2&&allowed(tx,tz,.08))fixtures.push([tx,tz,ang,sign])
  }
 }
 shadows.restore();tex(name,ground,5);
 const tile={name,x,z,obstacles,foliage,fixtures,edges};
 cache.set(k,tile);if(cache.size>54){let id=cache.keys().next().value;if(typeof graphics!=="undefined"&&graphics)graphics.remove(cache.get(id).name);delete textures[cache.get(id).name];cache.delete(id)}
 return tile
}
let localTiles=[],tileAt=null;
let queue=[],scheduled=false,radarCache=null;
function prepareNeighbourhood(x,z){
 const a=floor(x/side),b=floor(z/side);
 queue=[];
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const key=markId(a+i,b+j);
  if(!cache.has(key))queue.push([a+i,b+j,i*i+j*j])
 }
 queue.sort((a,b)=>a[2]-b[2]);
 if(!scheduled)nextTile()
}
function nextTile(){
 if(!queue.length){scheduled=false;return}
 scheduled=true;
 const idle=window.requestIdleCallback||((fn)=>setTimeout(fn,20));
 idle(()=>{
  if(document.hidden){scheduled=false;return}
  const item=queue.shift();
  if(item&&!cache.has(markId(item[0],item[1])))paintLand(item[0],item[1]);
  nextTile()
 },{timeout:120})
}
function refreshLand(){
 const a=floor(player.x/side),b=floor(player.z/side);
 if(markId(a,b)===tileAt)return;
 tileAt=markId(a,b);radarCache=null;localTiles=[];trees.length=0;posts.length=0;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  const obj=paintLand(a+i,b+j);localTiles.push(obj);trees.push(...obj.foliage);for(let [x,z] of obj.fixtures)posts.push([x,5.1,z])
 }
 prepareNeighbourhood(player.x,player.z)
}
function worldBlocked(x,z,r,cam=false){
 if(abs(x)>4540-r||abs(z)>4930-r)return true;
 for(let row of localTiles){
  if(x<row.x-12||x>row.x+56||z<row.z-12||z>row.z+56)continue;
  if(!cam)for(let [u,v] of row.foliage)if((x-u)**2+(z-v)**2<(.155+r)**2)return true;
  for(let h of row.obstacles){
   const dx=x-h.u,dz=z-h.v;if(abs(dx)>13||abs(dz)>13)continue;
   const c=cos(h.angle),s=sin(h.angle);if(abs(c*dx-s*dz)<h.w/2+r&&abs(s*dx+c*dz)<h.d/2+r)return true
  }
 }
 for(let [a,b,c,d] of wallList)if(x>a-r&&x<b+r&&z>c-r&&z<d+r)return true;
 return false
}
function districtScene(){
 refreshLand();skyline();
 origin();
 for(let g of localTiles)if(visible(g.x+22,0,g.z+22,33,122))floorTile(g.x+22,0,g.z+22,44.018,44.018,g.name);
 flush();
 for(let g of localTiles){
  for(let h of g.obstacles){
   const {u,v,w,d,angle:a,h:high,n}=h;
   if(!visible(u,high*.5,v,h.r+high*.5,95))continue;
   origin(u,0,v,a);
   const dx=camera.x-u,dz=camera.z-v,C=cos(a),T=sin(a);
   const x=dx*C-dz*T,z=dz*C+dx*T;
   // Hide the occluding facade while the camera backs through a tight corner.
   if(abs(dx)<24&&abs(dz)<24){
    const px=(player.x-u)*C-(player.z-v)*T,pz=(player.z-v)*C+(player.x-u)*T;
    const tx=(px-x)||1e-8,tz=(pz-z)||1e-8;
    const l=(-w/2-.13-x)/tx,r=(w/2+.13-x)/tx,b=(-d/2-.13-z)/tz,f=(d/2+.13-z)/tz;
    if(max(0,min(l,r),min(b,f))<min(1,max(l,r),max(b,f)))continue
   }
   let col=floor(n*8);
   if(abs(z)>d/2){
    let flip=z>0?1:-1;
    wall(0,0,d/2*flip,w,high,'apt',.84+n*.22);
    if(w>5&&hypot(dx,dz)<44){
     wall(0,2.36,(d/2+.026)*flip,min(w*.91,5.76),.85,'shop'+col);
     box(0,2.28,(d/2+.28)*flip,w*.95,.12,.67,stallColors[col%4]);
     for(let j=-3;j<=3;j++)box(j*w*.134,2.18,(d/2+.6)*flip,w*.134,.21,.054,j%2?cream:stallColors[col%4])
    }
   }
   if(abs(x)>w/2){
    origin(u,0,v,a+PI/2);
    wall(0,0,w/2*(x>0?1:-1),d,high,'apt',.64+n*.2)
   }
   if(hypot(dx,dz)<40){
    origin(u,0,v,a);box(0,high,0,w+.17,.23,d+.17,0xe8d4b2);
    box(.23,high+.77,.41,1.2,1.41,1.2,0x393f43);
    for(let j of [-1,1])box(j*(w*.5-.09),high*.5,(d/2+.01)*(z>0?1:-1),.165,high,.14,0xf6dfb8)
   }
  }
  for(let [x,z,a,s] of g.fixtures)if(visible(x,2.4,z,3,45)&&!inTheWay(x,z,.48)){
   origin(x,0,z,a);pole(0,0,0,.113,5.2,steel);box(-s*.65,5.16,0,1.4,.12,.24,steel);box(-s*.97,5.08,0,.78,.07,.22,cream)
  }
 }
 for(const [key,[x,z,a]] of Object.entries(sites)){
  if(!visible(x,2,z,10,85))continue;
  const h=halfWidth[rankV[navNodes[key]]]+1.27;
  origin(x-cos(a)*h,0,z+sin(a)*h,a);
  pole(0,0,0,.11,3.92,steel);wall(0,3.34,-.08,4.69,1.04,'spot'+key);
  if(hypot(player.x-x,player.z-z)<54){
   for(let i=-8;i<8;i++){
    const u=h*i/8,y=5.06+abs(i)*.095;
    tri(point(u,y,0),point(u+h/8,y,0),point(u+h/16,y-.52,.07),[0xffad16,0xc53343,0x008c85,0xffdc63][(i+8)%4])
   }
  }
 }
 flush();
 for(let i=0;i<flatIndex;i++){const g=batches[i];if(visible(g.x,g.y,g.z,g.r,g.far)&&!inTheWay(g.x,g.z,1.26))draw(g.faces)}
}


function skyline(){
 // Only the distant silhouettes are camera-relative. Road geometry uses fixed map coordinates.
 const r=149;
 for(let i=0;i<54;i++){
  let a=i*TAU/54,x=camera.x+r*sin(a),z=camera.z+r*cos(a);
  if(!visible(x,9,z,22,180))continue;
  let h=11+hash2(i,11)*15;
  origin(x,0,z,a);
  wall(0,-3,0,18.16,h,'apt',.82);
  box(2,h-2.38,0,4,2,4,0x787b78)
 }
 flush()
}


let route=[],routeIdx=0,autoDrive=false,routeName='',pinNode=-1,traced=0;
function shortest(start,end){
 const n=countV,best=new Float32Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),done=new Uint8Array(n),h=[];
 function push(i,cost){
  let j=h.length;h.push(null);while(j>0){let p=(j-1)>>1;if(h[p][1]<=cost)break;h[j]=h[p];j=p}h[j]=[i,cost]
 }
 push(start,0);best[start]=0;
 while(h.length){
  const [v]=h[0],last=h.pop();
  if(h.length){let k=0;while(2*k+1<h.length){let j=k*2+1;if(j+1<h.length&&h[j+1][1]<h[j][1])j++;if(last[1]<=h[j][1])break;h[k]=h[j];k=j}h[k]=last}
  if(done[v])continue;done[v]=1;if(v===end)break;
  for(let e=heads[v];e>=0;e=links[e]){
   const j=to[e];if(done[j])continue;
   const d=best[v]+distNode(v,j)*[2.28,1.14,1.04,1,1.1][ranks[e]];
   if(d>=best[j])continue;best[j]=d;prev[j]=v;push(j,d+distNode(j,end))
  }
 }
 const path=[];for(let k=end;k>=0;k=prev[k]){path.push(k);if(k===start)break}
 return path.reverse()
}
function clearPath(){route=[];routeIdx=0;autoDrive=false;goalSite='';$('gps').hidden=true}
function navigate(id,label,auto=false){
 route=shortest(closestNode(player.x,player.z),id);routeIdx=0;autoDrive=auto;routeName=label;traced=0;
 let sum=0;for(let i=route.length-1;i>0;i--)sum+=distNode(route[i-1],route[i]);traced=sum;
 const next=route[min(1,route.length-1)];
 yaw=atan2(ix(next)-player.x,iz(next)-player.z);player.a=yaw;
 if(auto){player.ride=true;player.speed=0}
 $('gps').hidden=false
}
function routeStep(dt){
 if(!route.length||inside)return;
 let n=route[routeIdx],dx=ix(n)-player.x,dz=iz(n)-player.z,d=hypot(dx,dz);
 while(d<(autoDrive?.65:4)&&routeIdx<route.length-1){
  let i=n;n=route[++routeIdx];traced-=distNode(i,n);dx=ix(n)-player.x;dz=iz(n)-player.z;d=hypot(dx,dz)
 }
 if(d<2.62&&routeIdx===route.length-1&&!courier){toast(routeName+' પહોંચી ગયા!');clearPath();return}
 if(autoDrive){
  const dir=atan2(dx,dz);
  player.ride=true;player.speed=0;
  yaw=angle(yaw,dir,1-Math.exp(-dt*6));
  player.a=angle(player.a,dir,1-Math.exp(-dt*9));
  const u=min(1,dt*20.5/max(d,.0001));player.x+=dx*u;player.z+=dz*u;player.p+=dt*45
 }
}
function gpsHUD(){
 if(!route.length||inside){$('gps').hidden=true;return}
 const n=route[routeIdx],d=max(0,traced)+hypot(ix(n)-player.x,iz(n)-player.z);
 $('gps').hidden=false;
 $('auto').textContent=(autoDrive?'જાતે ચલાવો':'આપમેળે ચલાવો')+' • '+(d>320?num((d/320).toFixed(1))+' કિમી':num(Math.ceil(d/scale))+' મી.')
}
function drawRoute(g,mag){
 if(!route.length)return;
 g.beginPath();g.moveTo(player.x,player.z);
 for(let j=routeIdx;j<route.length;j++){let i=route[j];g.lineTo(ix(i),iz(i))}
 g.strokeStyle='#452d27';g.lineWidth=max(6/mag,1.65);g.stroke();g.strokeStyle='#ffd02c';g.lineWidth=max(3.8/mag,1.04);g.stroke()
}
function actualRadar(g){
 const mag=player.ride?1.48:2.57;
 g.scale(mag,-mag);g.translate(-player.x,-player.z);
 if(!radarCache){
 const background=sheet(660,660,g=>{
 g.translate(330,330);g.scale(3,3);g.translate(-localTiles[12].x-22,-localTiles[12].z-22);
 let edges=[],forms=new Set();
 for(let land of localTiles){
  let gridItem=grid.get(markId(floor(land.x/side),floor(land.z/side)));
  if(gridItem){edges.push(...gridItem.edges);for(let f of gridItem.forms)forms.add(f)}
 }
 region(g,forms,true);roadNet(g,edges,true,3)
 });
 radarCache=background
 }
 g.drawImage(radarCache,localTiles[0].x,localTiles[0].z,220,220);
 drawRoute(g,mag);
 for(const [k,[x,z]] of Object.entries(sites)){
  if(hypot(x-player.x,z-player.z)>110)continue;
  g.fillStyle=k===goalSite?'#ffc82e':'#13bba2';g.beginPath();g.arc(x,z,5/mag,0,TAU);g.fill()
 }
 for(const d of crowd)if(d.key){g.fillStyle='#fce08d';g.beginPath();g.arc(d.x,d.z,3/mag,0,TAU);g.fill()}
}
function openAtlas(){
 const holder=Object.entries(areas).map(([k,[n,,,l,ic]])=>row('travel:'+k,ic,n,l)).join('');
 dialog('વડોદરા',`<div class="maplayout"><div class="mapview"><canvas id="atlas" aria-label="વડોદરાનો રસ્તાનો નકશો"></canvas><div class="mapTools"><button id="bigger">+</button><button id="smaller">−</button><button id="here">${icon('pin')}</button></div><div class="legal"><a target="_blank" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="roads.js" download>ODbL 1.0</a></div><button id="mapride" hidden></button></div><div class="areaBar"><input id="findArea" placeholder="વિસ્તાર શોધો" aria-label="વિસ્તાર શોધો"><div id="listArea">${holder}</div></div></div>`, 'નકશો ખેંચો • કોઈ પણ રસ્તા પર દબાવીને માર્ગ પસંદ કરો','atlasWin');
 const c=$('atlas'),g=c.getContext('2d');
 let w,h,mag=0,x=inside?sites.home[0]:player.x,z=inside?sites.home[1]:player.z,drag=null,labels=[],point=-1;
 const list=$('listArea');
 $('findArea').oninput=e=>{for(let el of list.children)el.hidden=!el.textContent.includes(e.target.value.trim())};
 function draw(){
  const r=c.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;
  c.width=w*1.5;c.height=h*1.5;g.scale(1.5,1.5);mag=clamp(mag||min(w,h)/2210,.04,6);
  g.fillStyle='#26363b';g.fillRect(0,0,w,h);
  g.save();g.translate(w*.5,h*.5);g.scale(mag,-mag);g.translate(-x,-z);
  const edges=[],forms=new Set(),left=floor((x-w/2/mag)/side)-1,right=floor((x+w/2/mag)/side)+1,low=floor((z-h/2/mag)/side)-1,high=floor((z+h/2/mag)/side)+1;
  for(let a=max(-110,left);a<=min(110,right);a++)for(let b=max(-117,low);b<=min(117,high);b++){
   const item=grid.get(markId(a,b));if(!item)continue;
   edges.push(...item.edges);for(let f of item.forms)forms.add(f);
   if(mag>.8)for(let [u,v,bw,bd,t] of item.plots){g.save();g.translate(u,v);g.rotate(-t);g.fillStyle='#49575b';g.fillRect(-bw/2,-bd/2,bw,bd);g.restore()}
  }
  region(g,forms,true);roadNet(g,edges,true,mag);drawRoute(g,mag);g.restore();
  function pos(a,b){return [w/2+(a-x)*mag,h/2-(b-z)*mag]}
  function dot(u,v,r,col){g.beginPath();g.arc(u,v,r,0,TAU);g.fillStyle=col;g.fill();g.lineWidth=1.6;g.strokeStyle='#112633';g.stroke()}
  labels=[];g.textAlign='center';g.font='bold 14px Baroda';
  for(let [key,[a,b]]of Object.entries(sites)){
   const [u,v]=pos(a,b);if(u<0||u>w||v<0||v>h)continue;
   const label=sectors[key],l=g.measureText(label).width/2+6;
   dot(u,v,4.5,'#4df4bb');
   if(labels.some(([j,k,t])=>abs(u-j)<l+t+4&&abs(k-v)<31))continue;
   g.fillStyle='#0c1e24ef';g.beginPath();g.roundRect(u-l,v-29,l*2,21,6);g.fill();g.fillStyle='white';g.fillText(label,u,v-13);labels.push([u,v,l,key])
  }

  dot(...pos(...(inside?sites.home:[player.x,player.z])),7.5,'#ffcc32');
  if(point>=0)dot(...pos(ix(point),iz(point)),7,'#f77461')
 }
 function zoom(q){mag=clamp(mag*q,.04,6);draw()}
 $('bigger').onclick=()=>zoom(1.6);$('smaller').onclick=()=>zoom(1/1.6);$('here').onclick=()=>{[x,z]=inside?sites.home:[player.x,player.z];mag=1.06;draw()};
 c.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.79:1.24)};
 c.onpointerdown=e=>{drag=[e.clientX,e.clientY,x,z];c.setPointerCapture(e.pointerId)};
 let pending=0;
 c.onpointermove=e=>{
  if(!drag)return;x=clamp(drag[2]-(e.clientX-drag[0])/mag,-4520,4520);z=clamp(drag[3]+(e.clientY-drag[1])/mag,-4920,4920);
  if(!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})
 };
 c.onpointercancel=()=>drag=null;
 c.onpointerup=e=>{
  if(!drag)return;const prev=drag;drag=null;
  if(hypot(e.clientX-prev[0],e.clientY-prev[1])>6)return;
  const r=c.getBoundingClientRect(),u=e.clientX-r.left,v=e.clientY-r.top;
  const l=labels.find(([a,b,t])=>abs(u-a)<t+2&&v>b-30&&v<b+2);
  if(l){travel(l[3]);return}
  point=closestNode(clamp(x+(u-w/2)/mag,-4500,4500),clamp(z+(h/2-v)/mag,-4900,4900));
  $('mapride').hidden=false;$('mapride').textContent=sectors[district(ix(point),iz(point))]+' • અહીં જાઓ';draw()
 };
 $('mapride').onclick=()=>{if(courier)return jobDetails();dismiss();if(inside)door();clearPath();navigate(point,'પસંદ કરેલી જગ્યા',true)};
 requestAnimationFrame(draw)
}


function streetDirections(){
 if(!route.length)return;
 let prevX=player.x,prevZ=player.z,step=3.25;
 for(let j=routeIdx;j<route.length&&j<routeIdx+30;j++){
  const x=ix(route[j]),z=iz(route[j]),dx=x-prevX,dz=z-prevZ,seg=hypot(dx,dz);
  if(hypot(x-player.x,z-player.z)>65)break;
  if(seg>.001)while(step<seg){
   origin(prevX+dx*step/seg,.042,prevZ+dz*step/seg,atan2(dx,dz));
   for(let s of [-1,1])quad(point(0,0,.51),point(.45*s,0,-.08),point(.45*s,0,-.33),point(0,0,.23),0xffd022);
   step+=5
  }
  step-=seg;prevX=x;prevZ=z
 }
 flush()
}


let flatIndex=0,restoreOutside=null;
function populate(){
 for(let i=0;i<4;i++)heroes.push(body(0,0,i));
 let j=0;
 for(const [k,[x,z]] of Object.entries(hints)){
  const d=body(x,z,(j++)+4);d.key=k;d.a=sites[locals[k][1]][2]+PI;crowd.push(d)
 }
 for(let i=0;i<14;i++)crowd.push({...body(-18000,0,[5,7,8,6,10,4,9,11,8,12,7,13][i%12]),slot:i});
 for(let i=0;i<11;i++)traffic.push({x:-18000,z:0,a:0,color:[0x13794c,0x276798,0xb32521,0xe5e2de,0x237455,0xf3aa25,0xab1e17,0x465765,0x2c6074,0x174877,0xd7572a][i],bike:i%3===2,kind:i%3===2?'bike':i%4===0?'auto':'car',s:1,slot:i});
 const [u,v,a]=sites.home;
 for(let k of [-1,1]){
  traffic.push({x:u+cos(a)*k*2.64+sin(a)*3.35,z:v-sin(a)*k*2.64+cos(a)*3.35,a:a-.16*k,color:k<0?0xa61a22:0x175481,bike:k<0,kind:k<0?'bike':'car',parked:true,s:1,slot:fleetID++})
 }
}
function getLane(d,car){
 const valid=car?1:0;
 if(d.link!=null&&hypot(player.x-d.x,player.z-d.z)<(car?100:63))return true;
 let candidates=[];
 for(let item of localTiles){
  if(abs(item.x+22-player.x)>58||abs(item.z+22-player.z)>58)continue;
  for(let e of item.edges){
   if(ranks[e]<valid||car&&ranks[e]<2&&rand()<.68)continue;
   const a=from[e],r=hypot(ix(a)-player.x,iz(a)-player.z);
   if(r<(car?57:38)&&r>(car?11:4.5))candidates.push(e)
  }
 }
 if(!candidates.length){d.link=null;return false}
 d.link=candidates[floor(rand()*candidates.length)]+(d.slot%2);d.travel=rand()*.96;d.a=atan2(ix(to[d.link])-ix(from[d.link]),iz(to[d.link])-iz(from[d.link]));
 return true
}
function alongStreet(d,dt,car){
 if(d.parked)return;
 if(!getLane(d,car))return;
 const e=d.link,a=from[e],b=to[e],dx=ix(b)-ix(a),dz=iz(b)-iz(a),len=hypot(dx,dz)||1,speed=(car?6.9:1.28)*(.87+d.slot*.018);
 let travel=min(1,d.travel+speed*dt/len);
 const left=(car?min(1.48,halfWidth[ranks[e]]*.45):halfWidth[ranks[e]]+.44);
 const x=ix(a)+dx*travel-dz/len*left,z=iz(a)+dz*travel+dx/len*left;
 if(hypot(x-player.x,z-player.z)<(car?2:.62)&&hypot(d.x-player.x,d.z-player.z)>hypot(x-player.x,z-player.z)){d.speed=0;return}
 if(car&&traffic.some(c=>c!==d&&abs(c.x-x)<2.54&&abs(c.z-z)<2.54&&(c.x-x)**2+(c.z-z)**2<(c.bike&&d.bike?1.21:6.4516)&&(c.x-d.x)**2+(c.z-d.z)**2>(c.x-x)**2+(c.z-z)**2)){
  d.speed=0;d.delay=(d.delay||0)+dt;
  if(d.delay>6&&hypot(d.x-player.x,d.z-player.z)>24)d.link=null;
  return
 }
 d.delay=0;
 if(car){d.spin=(d.spin||0)+dt*speed*3.3}
 d.a=angle(d.a,atan2(dx,dz),min(1,dt*9));d.x=x;d.z=z;d.speed=speed;d.travel=travel;
 if(!car){d.p+=dt*speed*4.32;d.wave=false}
 if(travel>=1){
  let next=e^1,best=-3;
  for(let l=heads[b];l>=0;l=links[l]){
   if(l===(e^1)||car&&ranks[l]===0)continue;
   const q=to[l],v=((ix(q)-ix(b))*dx+(iz(q)-iz(b))*dz)/len/(distNode(b,q)||1)+rand()*.64;
   if(v>best){best=v;next=l}
  }
  d.link=next;d.travel=0
 }
}
let choosing=false,rising=null;
const seatX=i=>-1+(i-1.5)*.78;
function sit(h){
 Object.assign(h,{x:seatX(h.id),z:-77.86,a:PI-(1.5-h.id)*.088,ride:false,vehicle:null,car:false,speed:0,y:0,vy:0,gesture:0,actEnd:0,wave:false,sitting:true})
}
function stand(h){
 Object.assign(h,{x:seatX(h.id),z:-78.88,a:PI,ride:false,car:false,vehicle:null,sitting:false,y:0,vy:0,speed:0,actEnd:0})
}
function startWorld(load){
 const rec=load?S.street:null;
 player=heroes[S.i];lastI=S.i;nowDay=S.day;
 heroes.forEach(sit);clearPath();restoreOutside=null;
 inside=rec?!!rec.room:true;
 if(rec?.roster?.[S.i]&&!inside)Object.assign(player,rec.roster[S.i],{sitting:false});
 else if(inside){
  stand(player);
  const saved=rec?.roster?.[S.i];
  if(rec?.livingRoom&&saved&&!blocked(saved.x,saved.z,.24)){player.x=saved.x;player.z=saved.z;player.a=saved.a}
 }
 else {const [x,z,a]=sites[S.loc];Object.assign(player,{x,z,a,sitting:false})}
 if(inside)S.loc='home';
 lastLoc=S.loc;courier=rec?.job||null;pitch=.165;yaw=rec?.yaw??(inside?atan2(-player.x,-84-player.z):player.a);cinema=0;follow=4.12;
 if(!inside)refreshLand();
 if(courier)faceRoute();
 positionCam(1)
}
function roster(){return heroes.map(({x,z,a,ride,car,vehicle})=>({x,z,a,ride,car,vehicle}))}
function useDoor(force=false){
 if(courier)return jobDetails();
 if(!inside&&!force&&hypot(player.x-sites.home[0],player.z-sites.home[1])>4){setTarget('home');return}
 clearPath();
 if(inside){
  inside=false;
  const [x,z,a]=sites.home;Object.assign(player,{x,z,a,sitting:false});refreshLand()
 }else{
  leaveVehicle(false);inside=true;heroes.forEach(sit);stand(player)
 }
 S.loc=lastLoc='home';player.ride=player.car=false;player.y=player.vy=player.speed=player.actEnd=0;
 yaw=player.a;pitch=.165;cinema=.45;positionCam(1);record();dismiss();paint();toast(inside?'ફ્લૅટ ૧૦૨ • અકોટા':'અકોટા • સોસાયટીની બહાર')
}
function handoff(){
 if(courier){stopJob();toast("દોસ્ત બદલતાં ડિલિવરી છૂટી ગઈ.")}
 clearPath();leaveVehicle(false);sit(player);
 player=heroes[S.i];lastI=S.i;stand(player);inside=true;
 yaw=atan2(-player.x,-84-player.z);pitch=.165;cinema=.45;positionCam(1);
 let changed=S.loc!=='home';lastLoc=S.loc='home';record();if(changed)paint()
}
function destinationTrip(k){
 if(courier)stopJob();clearPath();leaveVehicle(false);
 inside=false;lastLoc=S.loc=k;bag().visits[k]=true;
 let [x,z,a]=sites[k];Object.assign(player,{x,z,a,speed:0,ride:false,car:false,vy:0,y:0,actEnd:0});
 yaw=a;pitch=.135;cinema=.5;refreshLand();positionCam(1);record()
}
const lounge=document.createElement('section');
function introCamera(){
 const dist=clamp(3.9*F/W,2.18,5.82);
 F=min(F,dist*W/3.9);Y=H*(W/H<.9?.436:.448);
 Object.assign(camera,{x:-1+(graphics?.043*sin(clock*.5):0),y:1.12+(graphics?.012*sin(clock*.74):0),z:-77.86-dist,yaw:0,pitch:.04})
}
function entrance(){
 if(Array.isArray(S.street?.parking)){traffic.splice(11);for(const c of S.street.parking)traffic.push({...c,s:1,parked:true,slot:fleetID++})}
 choosing=true;inside=true;player=heroes[S.i];lastI=S.i;lastLoc=S.loc;nowDay=S.day;
 heroes.forEach(sit);clearPath();introCamera();document.body.classList.add('picking');
 $('game').inert=true;
 lounge.id='lounge';
 lounge.innerHTML='<header><div>અકોટા　•　ફ્લૅટ ૧૦૨</div><h1>વડોદરા <em>બૅચલર્સ</em></h1></header><footer><h2>કોની સાથે રમશો?</h2><div class="castRow">'+
 people.map(([name,role],i)=>'<button data-pick="'+i+'"><small>'+num(i+1)+'</small><b>'+name+'</b><span>'+role+'</span><strong>'+cash(S.pockets[i])+'</strong></button>').join('')+'</div>'+
 (S.street?'<button data-pick="-1" class="resume">છેલ્લી રમત આગળ રમો　•　'+person()[0]+'　↗</button>':'')+'</footer>';
 document.body.append(lounge);
 lounge.onclick=e=>{let el=e.target.closest('[data-pick]');if(el)choose(+el.dataset.pick)};
}
function choose(i){
 if(!choosing||rising)return;
 if(i>=0){
  player=heroes[i];rising={i,begin:clock};lounge.classList.add('picked');
  return
 }
 finishPick(i)
}
function riseFrame(){
 const h=player,e=clamp((clock-rising.begin)/.86,0,1);
 const progress=e*e*(3-2*e);
 h.rise=progress;
 h.z=-77.86-progress*.60;
 h.a=angle(h.a,PI,.3);
 camera.x=mix(camera.x,h.x,progress*.79);
 camera.z-=.55*progress;
 camera.y+=.23*progress;
 if(e===1){delete h.rise;const i=rising.i;rising=null;finishPick(i);return true}
 return false
}
function finishPick(i){
 choosing=false;lounge.remove();$('game').inert=false;document.body.classList.remove('picking');
 if(i>=0){
  const prev=S.street?.roster?.[S.i];
  if(prev?.vehicle&&prev.ride)traffic.push({...prev.vehicle,x:prev.x,z:prev.z,a:prev.a,slot:fleetID++,parked:true,s:1});
  S.i=i
 }
 size();startWorld(i<0);record();paint();HUD();
 canvas.animate([{opacity:.22},{opacity:1}],{duration:365});
 if(i>=0)voice(i,quips[i][S.day%3])
}

const heroes=[],crowd=[],traffic=[],worldKeys=new Set(),control={x:0,z:0,run:false};
let inside=false,yaw=.066,pitch=.125,follow=3.9,previous=0,clock=0,lastSave=0,lastHud=0,steps=0,nowDay=0,focus=null,goalSite='',turn=0,focusLine='',started=false,player,lastI=-1,lastLoc='',wasMoving=false,mode='live',cinema=0,stepClock=0;
const markLayer=$('markers'),prompt=$('interact'),mapCtx=$('radar').getContext('2d'),stage=$('stage');
function body(x,z,id,a=0){return {x,z,id,a,p:0,y:0,vy:0,speed:0,ride:false,wave:false}}
const buildPeople=populate,resetWorld=startWorld,switchActor=handoff,snapTo=destinationTrip,door=useDoor;

function record(){
 if(choosing)return;
 if(!started||choosing)return;
 S.street={mapVer:1,livingRoom:true,parking:traffic.filter(c=>c.parked).map(({x,z,a,color,kind,bike})=>({x,z,a,color,kind,bike})),roster:roster(),outside:restoreOutside,yaw,room:inside,job:courier};
 lastSave=clock;save()
}
function setTarget(k){
 if(courier)return jobDetails();dismiss();if(inside)door();goalSite=k;
 navigate(navNodes[k],sectors[k]);toast('પીળો રસ્તો જુઓ અથવા આપમેળે ચલાવો.')
}
let fleetID=100;
function vehicleName(c){return c.kind==='auto'?'રિક્ષા':c.bike?'બાઇક':'કાર'}
function board(slot){
 const idx=traffic.findIndex(c=>c.slot===slot),c=traffic[idx];
 if(!c||inside||player.ride||hypot(c.x-player.x,c.z-player.z)>12)return toast('વાહનની થોડી નજીક જાઓ.');
 const {kind,bike,color,x,z,a}=c;
 if(c.parked)traffic.splice(idx,1);
 else Object.assign(c,{link:null,x:-18000,z:0});
 Object.assign(player,{x,z,a,vehicle:{kind,bike,color},car:!bike,ride:true,y:0,vy:0,speed:0,actEnd:0});
 yaw=a;autoDrive=false;pitch=.21;positionCam(1);record();HUD();
 toast(vehicleName(player.vehicle)+' • આગળ જાઓ અને વળો. ઊતરવા ઈ દબાવો.')
}
function leaveVehicle(step=true){
 const c=player.vehicle;if(!c)return;
 const {x,z,a}=player;
 traffic.push({...c,x,z,a,s:1,parked:true,slot:fleetID++});
 if(traffic.filter(n=>n.parked).length>32)traffic.splice(traffic.findIndex(n=>n.parked),1);
 Object.assign(player,{car:false,ride:false,vehicle:null,speed:0});autoDrive=false;
 if(!step)return;
 for(const s of [-1,1,2,-2]){
  const r=c.bike?.98:1.56,dx=x+r*cos(a)*s,dz=z-r*sin(a)*s;
  if(!blocked(dx,dz,.25)){player.x=dx;player.z=dz;break}
 }
 positionCam(1);record();HUD();toast('વાહન અહીં ઊભું રાખ્યું છે.')
}
function car(){
 if(player.vehicle)return leaveVehicle();
 if(!bag().car)return kit();
 if(inside||courier)return toast('બહાર જઈને કામ પતાવ્યા પછી કાર ચલાવો.');
 if(!player.car&&blocked(player.x,player.z,1))return toast('કાર માટે ખુલ્લી જગ્યાએ જાઓ.');
 autoDrive=false;player.actEnd=0;player.car=!(player.car&&player.ride);player.ride=player.car;player.speed=0;player.a=yaw;record();
 toast(player.car?'કાર • આગળ જાઓ અને વળો':'કારમાંથી ઊતરી ગયા')
}
function ride(){
 if(player.vehicle)return leaveVehicle();
 autoDrive=false;
 if(inside){return toast('પહેલાં ફ્લૅટની બહાર જાઓ.')}
 if(player.y>0)return;
 if(!player.ride&&blocked(player.x,player.z,.46)){toast('સ્કૂટર માટે થોડી ખુલ્લી જગ્યાએ જાઓ.');return}
 player.actEnd=0;player.ride=player.car||!player.ride;player.car=false;player.speed=0;player.a=yaw;record();
 toast(player.ride?'સ્કૂટર • આગળ જાઓ અને વળો':'સ્કૂટર પરથી ઊતરી ગયા')
}
function jump(){
 autoDrive=false;
 if(player.ride){player.speed=0;return}
 if(player.y<=0&&player.vy===0){player.vy=4.25;player.y=.002}
}
function faceOther(d){
 const a=atan2(d.x-player.x,d.z-player.z);
 leaveVehicle(false);autoDrive=false;conversation=d;player.ride=player.car=false;player.speed=0;player.a=a;if(!d.sitting)d.a=a+PI;d.wave=true;d.gesture=clock+2.9;player.gesture=clock+1.9
}
function invoke(cmd){
 if(modal.open&&cmd!=='door'&&!cmd.startsWith('route:'))return;
 if(cmd==='door')return door();
 if(cmd==='auto'){
  if(!route.length)return showMap();
  if(autoDrive){autoDrive=false;player.speed=0;return}
  return navigate(route.at(-1),routeName,true)
 }
 if(cmd==='halt')return courier?jobDetails():clearPath();
 if(cmd==='job')return jobDetails();
 if(cmd==='car')return car();
 if(cmd==='bike')return ride();
 if(cmd==='jump')return jump();
 if(cmd==='sprint'){control.run=!control.run;$('run').classList.toggle('boost',control.run);return}
 if(cmd==='select')return focus?invoke(focus.cmd):showActions();
 if(cmd==='help')return help();
 if(cmd==='work')return showActions();
 const [k,v]=cmd.split(':');
 if(k==='board')return board(+v);
 if(k==='leave')return leaveVehicle();
 if(k==='route')return setTarget(v);
 if(k==='zoom'){follow=follow>3.4?2.84:4.28;return}
 if(k==='friend'){const d=heroes[+v];if(d===player)return;faceOther(d);return talk(d.id)}
 if(k==='ped'){
  let d=crowd.find(n=>n.slot===+v);if(!d)return;
  autoDrive=false;faceOther(d);streetTalk(d);return
 }
 if(k==='talk'){
  let d=crowd.find(p=>p.key===v);faceOther(d);S.loc=lastLoc=locals[v][1];paint();return npc(v)
 }
 if(k==='place'){
  if(v==='home')return door();
  const [x,z]=sites[v];if(hypot(x-player.x,z-player.z)>5)return setTarget(v);
  S.loc=lastLoc=v;paint();showActions()
 }
}
function sync(){
 if(!started||choosing)return;
 if(S.day!==nowDay){if(S.free&&S.loc===lastLoc)nowDay=S.day;else resetWorld(false);record()}
 else if(lastI!==S.i)switchActor();
 if(S.loc!==lastLoc)snapTo(S.loc);
 if(mode==='live')$('game').classList.add('live');
}
const roomWalls=[[-2.84,.84,-78.34,-76.93],[.81,3.02,-80.85,-79.67],[1.17,4.77,-84.5,-83.62],[4.1,5.55,-83.87,-76.1],[-5.5,-4.37,-83.75,-76.2]];
function blocked(x,z,r,cam=false){
 if(inside){
  if(abs(x)>5.5-r||abs(z+80)>4.36-r)return true;
  if(cam)return false;
  return roomWalls.some(w=>x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r)
 }
 return worldBlocked(x,z,r,cam)
}
function positionCam(dt){
 const d=player;
 const arm=follow+(d.ride?(d.car?2.9:1.4):0)+min(1.1,cinema*1.35),alpha=1-Math.exp(-dt*(cinema>0?7.9:17));
 let t=1.13+(d.ride?(d.car?.55:.11):0)+d.y*.55+(d.ride?0:.007*sin(d.p*2)*min(1,abs(d.speed)*.32)),dist=arm;
 let dx=-sin(yaw)*cos(pitch),dz=-cos(yaw)*cos(pitch);
 if(inside){
  const limitX=(Math.sign(dx)*5.34-d.x)/(dx||1e-10),limitZ=(Math.sign(dz)*4.2-80-d.z)/(dz||1e-10);
  dist=min(arm,abs(dx)>.0001?max(.18,limitX-.1):arm,abs(dz)>.0001?max(.18,limitZ-.1):arm);
  t+=.35*clamp((d.z+80.17)/.95,0,1)*clamp((-cos(yaw)-.38)/.4,0,1)
 }else{
  const least=d.ride&&d.car?5.2:min(3.3,arm);
  for(let q=least;q<arm;q+=.26)if(blocked(d.x+dx*q,d.z+dz*q,.16,true)){dist=max(least,q-.12);break}
 }
 const desiredX=d.x+dist*dx,desiredZ=d.z+dist*dz;
 camera.x=mix(camera.x,desiredX,alpha);camera.z=mix(camera.z,desiredZ,alpha);
 camera.y=mix(camera.y,clamp(t+dist*sin(pitch)+cinema*1.5,.4,inside?3.45:6.6),alpha);
 camera.yaw=atan2(d.x-camera.x,d.z-camera.z);
 camera.pitch=atan2(camera.y-t,hypot(camera.x-d.x,camera.z-d.z))
}
function move(dt){
 let d=player;
 let u=+worldKeys.has('KeyD')-worldKeys.has('KeyA')+control.x,v=+worldKeys.has('KeyW')-worldKeys.has('KeyS')+control.z;
 const run=control.run||worldKeys.has('ShiftLeft')||worldKeys.has('ShiftRight');
 const turnKey=+worldKeys.has('ArrowRight')-worldKeys.has('ArrowLeft');
 yaw+=turnKey*2.26*dt;
 if(worldKeys.has('ArrowUp'))v=1;if(worldKeys.has('ArrowDown'))v=-1;
 let goalSpeed=0,dir=d.a;
 if(abs(u)+abs(v)>.05||d.y>0||d.ride){d.actEnd=0;d.gesture=0}
 if(d.ride){
  yaw+=dt*u*(d.speed>4?1.85:2.4);
  dir=yaw;goalSpeed=worldKeys.has("Space")?0:v*(d.vehicle?.kind==="auto"?(run?18:11):d.car?(run?34:20):run?24:14.2)
 }else if(abs(u)+abs(v)>.06){
  dir=yaw+atan2(u,v);goalSpeed=(run?(S.i===0?8.45:6.32):2.97)*min(1,hypot(u,v))*(inside?.75:1)
 }
 d.speed=mix(d.speed,goalSpeed,1-Math.exp(-dt*(d.ride?5:14)));if(abs(d.speed)<.04)d.speed=0;
 d.a=angle(d.a,dir,1-Math.exp(-dt*(d.ride?11:18)));
 const dx=sin(dir)*d.speed*dt,dz=cos(dir)*d.speed*dt,r=d.ride?(d.car?.965:.44):.246;
 let oldX=d.x,oldZ=d.z;
 if(abs(u)+abs(v)+abs(turnKey)>.09)autoDrive=false;
 routeStep(dt);
 const can=(x,z)=>!blocked(x,z,r)&&!traffic.some(c=>!inside&&abs(c.x-x)<.82+r&&abs(c.z-z)<1.22+r&&hypot(c.x-x,c.z-z)<hypot(c.x-d.x,c.z-d.z))&&!(inside?heroes:crowd).some(n=>n!==d&&hypot(n.x-x,n.z-z)<.21+r&&hypot(n.x-d.x,n.z-d.z)>hypot(n.x-x,n.z-z));
 if(dx&&can(d.x+dx,d.z))d.x+=dx;
 if(dz&&can(d.x,d.z+dz))d.z+=dz;
 const delta=hypot(d.x-oldX,d.z-oldZ);
 if(!autoDrive)d.p+=delta*(d.ride?3.15:mix(4.25,2.62,clamp((abs(d.speed)-2.9)/2.8,0,1)));
 if(delta<.0001&&goalSpeed!==0&&!d.ride)d.speed=0;
 if(d.y>0||d.vy>0){
  d.vy-=10.3*dt;d.y+=d.vy*dt;
  if(d.y<=0){d.y=d.vy=0}
 }
 if(delta>.0001){
  steps+=delta;
  if(!inside){
   let loc='home',near=1e6;
   for(const [k,[x,z]] of Object.entries(sites)){let b=hypot(x-d.x,z-d.z);if(b<near){loc=k;near=b}}
   if(near<20&&!bag().visits[loc]){
    bag().visits[loc]=true;
    if(Object.keys(bag().visits).length%5===0){fund(300);note(person()[0]+' • નવા વિસ્તારની શોધ +₹૩૦૦');toast('પાંચ નવા વિસ્તાર ફર્યા! +₹૩૦૦');save();paint()}
   }
   if(loc!==S.loc){lastLoc=S.loc=loc;paint();record()}
   if(goalSite&&hypot(sites[goalSite][0]-d.x,sites[goalSite][1]-d.z)<2.5){toast(sectors[goalSite]+' પહોંચી ગયા!');goalSite=''}
  }
  if(steps>=62){steps=0;if(S.t<1440){
   S.t++;stepClock++;
   if(!S.free&&stepClock%15===0){for(let p of S.men)p[1]=max(0,p[1]-1);if(!d.ride&&S.i!==0)stats()[0]=max(0,stats()[0]-1)}
   if(S.free&&S.t>=1440){S.day++;S.t=480;S.tags={};S.bonus=false;S.income=S.spent=0;S.worked=[0,0,0,0];S.news=true}paint();if(S.t===1440)dayEnd()
  }}
  if(clock-lastSave>2.5)record()
 }else if(wasMoving)record();
 wasMoving=delta>.0001;
 d.wave=d.gesture>clock;
 if(!modal.open)jobStep(dt);
 cinema=max(0,cinema-dt);
 positionCam(dt)
}
function others(dt){
 for(let d of heroes)if(inside&&d!==player&&!d.sitting){
  const close=hypot(player.x-d.x,player.z-d.z);
  if(close<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*2.55);
  d.wave=d.gesture>clock||close<3.6&&sin(clock*1.3+d.id*2.34)>.78
 }
 if(inside)return;
 for(let d of crowd){
  const near=hypot(player.x-d.x,player.z-d.z);
  if(d.key){
   if(near<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*3);
   d.wave=d.gesture>clock||near<4&&sin(clock*1.33+d.id)>.42
  }else{
   if(d!==conversation||!modal.open)alongStreet(d,dt,false)
  }
 }
 for(let car of traffic)alongStreet(car,dt,true)
}
let conversation=null,dialogMix=0;
function converse(dt){
 const npc=conversation;
 worldKeys.clear();control.x=control.z=0;
 player.speed=player.vy=player.y=0;
 dialogMix=mix(dialogMix,1,1-Math.exp(-dt*6));
 const e=1-Math.exp(-dt*6.8),f=atan2(npc.x-player.x,npc.z-player.z);
 const gap=hypot(npc.x-player.x,npc.z-player.z);
 const narrow=innerWidth<=820;
 const x=(player.x+npc.x)*.5,z=(player.z+npc.z)*.5;
 let pick=null;
 for(let side of [-1,1]){
  const a=f+side*1.29;let range=clamp(gap*(narrow?1.26:.74)+1.4,2.95,9.4);
  const dx=-sin(a),dz=-cos(a);
  for(let q=.40;q<range;q+=.12)if(blocked(x+dx*q,z+dz*q,.24,true)){range=q-.2;break}
  const score=range+cos(a-yaw)*.42;
  if(!pick||score>pick.score)pick={score,cx:x+dx*range,cz:z+dz*range}
 }
 camera.x=mix(camera.x,pick.cx,e);camera.z=mix(camera.z,pick.cz,e);
 camera.y=mix(camera.y,1.59,e);
 camera.yaw=angle(camera.yaw,atan2(x-camera.x,z-camera.z),e*1.4);
 camera.pitch=mix(camera.pitch,.104,e);
 npc.wave=sin(clock*3.23)>.08;player.wave=sin(clock*3.23)<-.47;
}
function act(a,win){
 autoDrive=false;
 if(a.dest||a.link)return;
 const kind=a.tags?.includes('garba')?'dance':a.ic==='cam'?'photo':a.ic==='tea'?'tea':a.ic==='food'?'food':a.ic==='clean'?'clean':win||a.pay?'cheer':'wave';
 leaveVehicle(false);player.ride=player.car=false;player.speed=0;
 const group=a.all?[...heroes,...(kind==='dance'?crowd.filter(n=>n.key==='a'):[])]:[player];
 for(const d of group){
  d.action=kind;d.actStart=clock;d.actEnd=clock+(kind==='dance'?5.4:kind==='clean'?3.8:2.8);
  if(kind==='wave')d.gesture=clock+2
 }
 if(['tea','food','cheer'].includes(kind))player.a=yaw+PI-.52;
 if(kind==='clean')player.a=yaw+1.2;
 if(kind==='photo')player.a=yaw;
 record()
}


// A road job. Pickup and drop-off have to be reached in the live simulation.
let courier=null;
let pickup,destination;
const jobHUD=$('delivery');
function jobPoint(){return courier?.loaded?destination:pickup}
function faceRoute(){
 const k=courier.loaded?'manjal':'market';goalSite=k;player.speed=0;
 navigate(navNodes[k],sectors[k],autoDrive);pitch=.16;cinema=.42
}
function stopJob(){
 courier=null;clearPath();jobHUD.hidden=true
}
function startJob(a){
 if(courier)return jobDetails();
 if(!S.free&&S.t>1280)return toast('આજે પાર્સલ માટે પૂરતો સમય નથી.');
 dismiss();
 if(inside)door();
 goalSite='';courier={a,loaded:false,left:100,owner:S.i};
 leaveVehicle(false);player.car=false;player.ride=!blocked(player.x,player.z,.46);player.actEnd=0;player.y=player.vy=0;
 faceRoute();jobHUD.hidden=false;
 toast('પીળા ગોળામાં જઈને જય પાસેથી પાર્સલ લો.');
 record()
}
function jobDetails(){
 if(!courier)return;
 const bonus=courier.left>0?' • ઝડપથી પહોંચાડો તો બીજા ₹૨૦૦':'';
 dialog('પાર્સલની ડિલિવરી',`<p>${courier.loaded?'માંજલપુરમાં પીળા ગોળા સુધી જાઓ.':'ખંડેરાવ માર્કેટ પાસે પીળા ગોળામાંથી પાર્સલ લો. કૅમેરા આપોઆપ માંજલપુર તરફ વળશે.'} સ્કૂટર ચલાવવા માટે આગળની ચાવી દબાવી રાખો. દિશા બદલવા ડાબે કે જમણે વળો.</p>`+tr('મહેનતાણું',cash(courier.a.pay)+bonus)+yes('jobgo','રસ્તો બતાવો','pin')+row('jobstop','close','કામ છોડી દો','પૈસા નહીં મળે'),person()[0])
}
function jobStep(dt){
 if(!courier)return;
 const [x,z]=jobPoint();
 const distance=hypot(player.x-x,player.z-z);
 if(courier.loaded)courier.left=max(0,courier.left-dt);
 if(distance>3.28)return;
 if(!courier.loaded){
  courier.loaded=true;faceRoute();record();
  toast('પાર્સલ મળ્યું! ૧૦૦ સેકન્ડમાં પહોંચો તો બીજા ₹૨૦૦');return
 }
 const {a,left}=courier;
 stopJob();leaveVehicle(false);player.speed=0;player.ride=false;
 const why=reason(a);
 if(why){record();return toast(why)}
 finish({...a,title:'પાર્સલ પહોંચાડ્યું',line:'સાલા, ગલીમાં ઘર નંબર સાત પછી સીધો સત્તર! તોય શોધી કાઢ્યું.'},left>0);
 record()
}
function jobDraw(){
 if(!courier)return;
 const [x,z]=jobPoint(),col=0xffc525;
 origin(x,.045,z,0);
 for(let i=0;i<32;i++){
  const a=i*TAU/32,b=(i+1)*TAU/32;
  const q=(a,r)=>point(sin(a)*r,0,cos(a)*r);
  quad(q(a,3.27),q(b,3.27),q(b,3.01),q(a,3.01),i%4?col:cream)
 }
 origin(x,2.58+.18*sin(clock*4),z,camera.yaw);
 for(let s of [-1,1])rod([s*.61,.45,0],[0,0,0],.093,col,7);
 box(0,.79,0,.166,1.41,.18,col);
 flush()
}
function jobUpdate(){
 jobHUD.hidden=!courier;if(!courier)return;
 const [x,z]=jobPoint(),dx=x-player.x,dz=z-player.z,d=hypot(dx,dz);
 const heading=atan2(dx,dz)-camera.yaw;
 const message=(courier.loaded?'માંજલપુર':'પાર્સલ લો • બજાર')+'　'+num(Math.ceil(d/scale))+' મી.'+(courier.loaded&&courier.left>0?'　'+num(Math.ceil(courier.left))+' સે.':'');
 if(jobHUD.lastElementChild.textContent!==message)jobHUD.lastElementChild.textContent=message;
 jobHUD.firstElementChild.style.transform='rotate('+heading+'rad)'
}


function shade(d,w=.92,l=.65){
 origin(d.x,.018,d.z,d.a);
 floorTile(0,0,0,w,l,'shadow');
 if(!inside)floorTile(-.64,.0005,.29,w*2.34,l*1.13,'shadow')
}
// Clear foreground objects between the follow camera and the active character.
function inTheWay(x,z,r){
 const vx=x-camera.x,vz=z-camera.z,l=vx*sy+vz*cy;
 return l>-r&&l<hypot(player.x-camera.x,player.z-camera.z)-.15&&abs(vx*cy-vz*sy)<r
}
// For a still camera the room does not need to be rasterized again.
function drawApartment(){
 const key=!graphics?[camera.x,camera.y,camera.z,camera.yaw,camera.pitch,X,Y,F].map(n=>Math.round(n*100000)).join('/'):'';
 if(!graphics&&still?.key===key){pix.set(still.color);zb.set(still.depth);return}
 for(let j=flatIndex;j<batches.length;j++)draw(batches[j].faces);
 if(!graphics&&key===lastRoom){
  if(!still)still={color:new Uint32Array(pix.length),depth:new Float32Array(zb.length)};
  still.key=key;still.color.set(pix);still.depth.set(zb)
 }
 lastRoom=key
}
let lastRoom='';
function scene(){
 begin();
 if(inside){
  drawApartment();
  origin(0,3.53,-80,clock*2.8);
  pole(0,0,0,.18,.42,steel);box(0,0,0,2.28,.08,.19,woods);box(0,0,0,.19,.08,2.28,woods);
  origin();
  if(S.clean<65)for(let i=0;i<6;i++)oval(1.36+i*.21,.472,-80.55+sin(i*17)*.131,.069,.019,.056,i%2?0xe0a649:cream,8);
  flush()
 }else{
  districtScene();
  for(let [x,z,h] of trees){
   if(inTheWay(x,z,1.02)||!visible(x,h*.49,z,h*.84,74))continue;
   origin(x,0,z,atan2(x-camera.x,z-camera.z));wall(0,0,0,h*1.08,h*.91,'tree',1.02)
  }
  flush();
  streetDirections();jobDraw();
  for(let c of traffic)if(!inTheWay(c.x,c.z,1.24)&&visible(c.x,1,c.z,2.16,62)){shade(c,c.bike?1.15:2.8,c.bike?2.34:4.53);auto(c)}
  flush()
 }
 let cast=inside?heroes:[player,...crowd];
 for(let d of cast)if(visible(d.x,0,d.z,2,47))shade(d,d.ride?(d.car?2.62:1.17):.94,d.ride?(d.car?4.7:2.1):.68);
 flush();
 for(let d of cast)if(d!==player&&(choosing||!inTheWay(d.x,d.z,d.car?1.68:.52)))person3(d,clock);
 flush();
 if(choosing||hypot(camera.x-player.x,camera.z-player.z)>1.54)person3(player,clock,true);
 flush();
 if(graphics){
  if(!inside&&night>.05){
   for(const [x,y,z] of posts)if(visible(x,y,z,1.5,62)){origin(x,y,z,camera.yaw);wall(0,-.94,0,1.88,1.88,'lamp')}
  }
  graphics.finish();return
 }
 ctx.putImageData(screen,0,0);
 if(!inside&&night>.05){
  ctx.fillStyle='rgba(13,22,56,'+night*.59+')';ctx.fillRect(0,0,W,H);
  for(let p of posts){
   const v=project(...p);if(!v)continue;
   const x=v[0]*W,y=v[1]*H,size=F*.94/v[2];if(x<0||x>W||y<0||y>H||v[2]>zb[(y|0)*W+(x|0)]**-1+.2)continue;
   const light=ctx.createRadialGradient(x,y,0,x,y,size);
   light.addColorStop(0,'#fffcca');light.addColorStop(.16,'#ffca6899');light.addColorStop(1,'#ffb33d00');ctx.fillStyle=light;ctx.fillRect(x-size,y-size,size*2,size*2)
  }
 }
}
const marks=new Map(),labels=[];
let hudPass=0;
function pin(id,str,cmd,x,y,z,ic='pin',major=false){
 let p=project(x,y,z);
 if(!p||p[0]<.04||p[0]>.96||p[1]<.125||p[1]>.79)return;
 const dep=!graphics&&zb[(p[1]*H|0)*W+(p[0]*W|0)];
 if(dep&&1/dep+.6<p[2])return;
 const sx=p[0]*innerWidth,sy=p[1]*innerHeight,half=ic==='chat'?42:67;
 if(sx<half||sx>innerWidth-half||sy<104||sx<half+245&&sy<(folded?176:338)&&innerWidth>680||labels.some(q=>abs(sx-q[0])<half+q[2]&&abs(sy-q[1])<36))return;
 labels.push([sx,sy,half]);
 let el=marks.get(id);
 if(!el){
  el=document.createElement('button');el.className='floatpin';el.dataset.act=cmd;
  el.innerHTML=icon(ic,16)+'<span></span>';marks.set(id,el);markLayer.appendChild(el)
 }
 if(el.lastElementChild.textContent!==str)el.lastElementChild.textContent=str;
 el.classList.toggle('vehiclePin',cmd.startsWith('board:'));el.classList.toggle('major',major);el.style.left=p[0]*100+'%';el.style.top=p[1]*100+'%';el.seen=hudPass;if(el.hidden)el.hidden=false
}
let ridingHud=null;
function HUD(){
 if(!started||choosing)return;
 jobUpdate();gpsHUD();labels.length=0;hudPass++;
 let nearest=3.1;focus=null;
 function candidate(dist,cmd,text){if(dist<nearest){nearest=dist;focus={cmd,text}}}
 if(!inside){
  for(const [k,[x,z]] of Object.entries(sites)){
   const d=hypot(x-player.x,z-player.z),realX=x,cmd='place:'+k;
   if(d<34||goalSite===k&&d<90){
    let label=sectors[k]+' · '+num(Math.round(d/scale))+' મી.';
    if(k==='home')label='ફ્લૅટ ૧૦૨';
    if(k===goalSite||d>4.8||k==='home')pin(k,label,cmd,realX,k==='home'?2.46:3.83,z,k==='home'?'home':'pin',k===goalSite)
   }
   candidate(d,cmd,k==='home'?'ફ્લૅટમાં જાઓ':sectors[k]+' • પ્રવૃત્તિઓ')
  }
  for(const d of crowd)if(d.key){
   const r=hypot(d.x-player.x,d.z-player.z),n=locals[d.key][0],cmd='talk:'+d.key;
   if(r<8)pin('npc'+d.key,n,cmd,d.x,2.04,d.z,'chat');
   candidate(r,cmd,n+' સાથે વાત કરો')
  }else if(d.slot!=null){
   const r=hypot(d.x-player.x,d.z-player.z),n=passerNames[d.slot%passerNames.length],cmd='ped:'+d.slot;
   if(r<6)pin('ped'+d.slot,n,cmd,d.x,2.08,d.z,'chat');
   candidate(r,cmd,n+' સાથે વાત કરો')
  }
 }else{
  pin('door','બહાર જાઓ','door',0,2.4,-84,'home',true);
  candidate(hypot(player.x,player.z+84),'door','બહાર જાઓ');
  pin('kitchen','રસોઈ','work',4.37,1.95,-80,'food');
  candidate(hypot(4.32-player.x,player.z-(-80)),'work','રસોઈ અને ઘરકામ')
 }
 for(let d of heroes)if(inside&&d!==player){
  const r=hypot(d.x-player.x,d.z-player.z),n=people[d.id][0];
  if(r<7)pin('d'+d.id,n,'friend:'+d.id,d.x,d.sitting?1.62:2.06,d.z,'chat');
  candidate(r,'friend:'+d.id,n+' સાથે વાત કરો')
 }
 if(!inside){
  let best=5;
  for(const c of traffic){
   const r=hypot(c.x-player.x,c.z-player.z);
   if(r<10&&r>.6&&!player.ride){
    const label=vehicleName(c)+' ચલાવો';
    pin('v'+c.slot,label,'board:'+c.slot,c.x,c.bike?1.52:2.02,c.z,'bike');
    if(r<best&&(!focus||focus.cmd.startsWith('board:')||r<nearest+.14)){best=r;focus={cmd:'board:'+c.slot,text:label}}
   }
  }
  if(player.vehicle)focus={cmd:'leave',text:vehicleName(player.vehicle)+(player.vehicle.bike?' પરથી ઊતરો':'માંથી ઊતરો')}
 }
 for(let e of marks.values())if(e.seen!==hudPass&&!e.hidden)e.hidden=true;
 const next=focus?.text||'';
 if(next!==focusLine){focusLine=next;prompt.hidden=!next;prompt.innerHTML=icon('chat',18)+next}
 $('bike').hidden=inside;$('bike').classList.toggle('boost',player.ride);
 if(player.ride!==ridingHud){
  ridingHud=player.ride;$('jump').innerHTML=ridingHud?icon('pause',19):icon('jump',23)
 }
 radar()
}
function radar(){
 const g=mapCtx;g.fillStyle='#273537';g.fillRect(0,0,216,216);
 g.save();g.translate(108,108);g.rotate(-camera.yaw);
 if(inside){g.scale(14,-14);g.translate(-player.x,-player.z);g.fillStyle='#969378';g.fillRect(-5.5,-84.5,11,9);g.fillStyle='#57594c';for(let a of roomWalls)g.fillRect(a[0],a[2],a[1]-a[0],a[3]-a[2])}
 else actualRadar(g);
 for(let d of heroes)if(inside&&d!==player){g.beginPath();g.arc(d.x,d.z,inside?.27:1.06,0,TAU);g.fillStyle='#56e4ad';g.fill()}
 g.restore();g.save();g.translate(108,108);g.rotate(player.a-camera.yaw);g.beginPath();g.moveTo(0,-19);g.lineTo(14,14);g.lineTo(0,8);g.lineTo(-14,14);g.closePath();g.fillStyle='#ffd035';g.fill();g.lineWidth=3;g.strokeStyle='#141d24';g.stroke();g.restore()
}
function bind(){
 const tuck=()=>{$('guide').hidden=true};
 window.addEventListener('pointerdown',tuck,{once:true});window.addEventListener('keydown',tuck,{once:true});
 const stop=()=>{worldKeys.clear();control.x=control.z=0;stick=null;pan=null;$('knob').style.transform=''};
 let stick=null,pan=null;
 window.addEventListener('blur',()=>{stop();record()});
 window.addEventListener('pagehide',record);
 document.addEventListener('visibilitychange',()=>{stop();if(document.hidden)record()});
 let resizing;
 window.addEventListener('resize',()=>{clearTimeout(resizing);resizing=setTimeout(()=>{if(started)size()},100)});
 window.addEventListener('keydown',e=>{
  if(choosing){if(!e.repeat&&/^[1-4]$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();choose(+e.key-1)}else if(e.key!=='Tab'&&e.key!=='Enter'&&e.code!=='Space')e.stopImmediatePropagation();return}
  if(modal.open||!started||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','KeyE','KeyV','KeyF','KeyR','KeyC','Space','ShiftLeft','ShiftRight'].includes(e.code)){
   e.preventDefault();e.stopImmediatePropagation();worldKeys.add(e.code);
   if(!e.repeat){
    const what={KeyE:'select',KeyV:'bike',KeyF:'work',KeyR:'sprint',Space:'jump',KeyC:'zoom'}[e.code];
    if(what)invoke(what)
   }
  }
 },true);
 window.addEventListener('keyup',e=>worldKeys.delete(e.code));
 function joy(e){
  const rect=$('stick').getBoundingClientRect(),x=e.clientX-rect.left-rect.width*.5,y=e.clientY-rect.top-rect.height*.5;
  const len=max(hypot(x,y),rect.width*.34);
  control.x=x/len;control.z=-y/len;
  $('knob').style.transform='translate('+control.x*rect.width*.3+'px,'+(-control.z*rect.width*.3)+'px)'
 }
 $('stick').onpointerdown=e=>{e.preventDefault();$('stick').setPointerCapture(e.pointerId);stick=e.pointerId;joy(e)};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pan=e.pointerId;turn=[e.clientX,e.clientY];canvas.classList.add('grab')};
 canvas.oncontextmenu=e=>e.preventDefault();
 window.addEventListener('pointermove',e=>{
  if(e.pointerId===stick)joy(e);
  else if(e.pointerId===pan){
   yaw-=(e.clientX-turn[0])*(e.pointerType==='touch'?.007:.005);pitch=clamp(pitch+(e.clientY-turn[1])*.004,-.145,.69);
   turn=[e.clientX,e.clientY]
  }
 });
 function up(e){
  if(e.pointerId===stick){stick=null;control.x=control.z=0;$('knob').style.transform=''}
  if(e.pointerId===pan){pan=null;canvas.classList.remove('grab');record()}
 }
 window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
 document.addEventListener('click',e=>{
  let b=e.target.closest('[data-act]');if(b)invoke(b.dataset.act)
 });
 canvas.onwheel=e=>{follow=clamp(follow+e.deltaY*.003,2.67,5.88)};
 modal.addEventListener('close',stop);
}
// Use a sustained load window, so a one-off asset upload cannot force a resize.
let timing=0,frames=0,late=0,quiet=0;
function adaptCost(ms,gap){
 timing+=min(ms,60);if(gap>23&&gap<100)late++;
 if(++frames<24)return;
 const avg=timing/frames;
 const over=avg>18.5||late>11;
 const spare=avg<10&&late<3;
 let next=quality;
 if(over)next=max(graphics?.6:.5,quality-(avg>27?.14:.08));
 quiet=spare?quiet+1:0;
 if(quiet>=4){next=min(1,quality+.05);quiet=0}
 frames=timing=late=0;
 if(abs(next-quality)>.01){quality=next;size()}
}
let wasPaused=false;
function animate(now){
 requestAnimationFrame(animate);
 const gap=now-previous;previous=now;
 const talking=modal.open&&pane==='conversation'&&conversation;
 if(document.hidden||modal.open&&!talking){
  worldKeys.clear();wasPaused=true;return
 }
 const dt=wasPaused?1/60:clamp(gap/1000,.001,.1);wasPaused=false;
 const t=performance.now();
 clock+=dt;
 if(choosing){
  introCamera();if(rising)riseFrame();scene();
  if(!rising)adaptCost(performance.now()-t,gap);
  return
 }
 const n=Math.ceil(dt*90),step=dt/n;
 if(!talking){conversation=null;dialogMix*=Math.exp(-dt*7)}
 for(let i=0;i<n;i++){
  if(!talking)move(step);
  others(step);
  if(talking)converse(step)
 }
 const wide=innerWidth>820;
 X=W*(.5-(wide?.164:0)*dialogMix);
 Y=H*(.5-(wide?0:.25)*dialogMix);
 night=clamp((S.t-1050)/74,0,1);
 scene();
 if(!talking&&now-lastHud>80){HUD();lastHud=now}
 adaptCost(performance.now()-t,gap)
}
async function main(){
 await Promise.all(['shirts','heads','sky','tree','palace','road','apt','map','home','cricket'].map(async k=>{
  const img=new Image();img.src='art/'+k+'.webp';await img.decode();media[k]=img
 }));
 await document.fonts.load('bold 22px Baroda','વડોદરા');
 texturesInit();street();flatIndex=batches.length;flat();buildPeople();size();bind();if(!S.ended)entrance();else resetWorld(true);
 started=true;window.city={snapshot(){if(graphics)scene();return canvas},sync,invoke,map:openAtlas,nearbyTip(){return 'અહીંથી '+sectors[district(player.x,player.z,S.loc)]+' નજીક છે. નકશો જોઈ લેજો!'}, inside:()=>inside,enter:()=>door(true),act,startJob,
  continueJob(){dismiss();if(courier)faceRoute()},
  cancelJob(){stopJob();dismiss();record();toast('પાર્સલનું કામ છોડી દીધું.')},reset(){resetWorld(false);record()},record};
 record();paint();scene();if(!choosing)HUD();
 document.body.classList.add('roaming');stage.hidden=false;
 if(inside)prepareNeighbourhood(sites.home[0],sites.home[1]);
 $('loading').remove();previous=performance.now();requestAnimationFrame(animate)
}
main().catch(err=>{console.error(err);$('loading').remove();stage.hidden=true;document.body.classList.remove('roaming');toast('શહેર ખોલવા પાનું ફરી લોડ કરો.')});

})();
