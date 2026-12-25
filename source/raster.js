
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
const pbrMats=new Set(['paint','glass','alloy','rubber','skin','cloth']);
function raster(a,b,c,co,mat,k){
 if(mat&&pbrMats.has(mat))mat='';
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
 if(!dynamic)return {px,py,pz,u,v,lit:1,nx:0,ny:0,nz:0,hasN:false,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 const id=pointIndex++;
 let p=vertexPool[id];
 if(!p)return vertexPool[id]={px,py,pz,u,v,lit:1,nx:0,ny:0,nz:0,hasN:false,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 p.px=px;p.py=py;p.pz=pz;p.u=u;p.v=v;p.lit=1;p.hasN=false;p.id=-1;return p
}
function nrm(p,lx,ly,lz){
 const l=hypot(lx,ly,lz)||1;lx/=l;ly/=l;lz/=l;
 p.nx=lx*cs+lz*sn;p.ny=ly;p.nz=lz*cs-lx*sn;p.hasN=true;return p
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
 quad(point(a[0],a[1],a[2],0,0),point(b[0],b[1],b[2],1,0),point(c[0],c[1],c[2],1,1),point(d[0],d[1],d[2],0,1),col,mat,k)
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

