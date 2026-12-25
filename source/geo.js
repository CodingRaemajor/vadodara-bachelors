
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
 if(typeof landmarkPalace==='function')landmarkPalace(...sites.palace);
 if(typeof landmarkMandvi==='function')landmarkMandvi(...sites.mandvi);
 if(typeof landmarkLake==='function')landmarkLake(...sites.lake);
 if(typeof landmarkKirti==='function')landmarkKirti(...sites.kirti);
 if(typeof landmarkGate==='function'){
  landmarkGate(...sites.garden,'garden');
  landmarkGate(...sites.station,'station');
  landmarkGate(...sites.msu,'msu');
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
let destNodeSet=null;
function isMajorJunction(v){
 if(destNodeSet.has(v))return true;
 let deg=0,r2=0,r3=0;
 for(let l=heads[v];l>=0;l=links[l]){deg++;if(ranks[l]>=2)r2++;if(ranks[l]>=3)r3++}
 return deg>=3&&r2>=2&&r3>=1
}
function drawCrosswalks(g,edges){
 if(!destNodeSet)destNodeSet=new Set(Object.values(navNodes));
 const drawAt=(vx,vz,ux,uz,hw)=>{
  const px=-uz,pz=ux,sx=vx+ux*.2,sz=vz+uz*.2;
  g.fillStyle='#ede5d2cf';
  for(let off=-(hw-.55);off<=hw-.55;off+=.72){
   const cx=sx+px*off,cz=sz+pz*off;
   g.beginPath();
   g.moveTo(cx-px*.17-ux*.85,cz-pz*.17-uz*.85);
   g.lineTo(cx+px*.17-ux*.85,cz+pz*.17-uz*.85);
   g.lineTo(cx+px*.17+ux*.85,cz+pz*.17+uz*.85);
   g.lineTo(cx-px*.17+ux*.85,cz-pz*.17+uz*.85);
   g.closePath();g.fill()
  }
  g.strokeStyle='#f2e9d6bb';g.lineWidth=.2;
  g.beginPath();g.moveTo(sx+ux*1.35-px*(hw-.25),sz+uz*1.35-pz*(hw-.25));
  g.lineTo(sx+ux*1.35+px*(hw-.25),sz+uz*1.35+pz*(hw-.25));g.stroke()
 };
 for(let j=0;j<edges.length;j++){
  const e=edges[j];if(ranks[e]<1)continue;
  const a=from[e],b=to[e],ax=ix(a),az=iz(a),dx=ix(b)-ax,dz=iz(b)-az,len=hypot(dx,dz);
  if(len<6)continue;
  const ux=dx/len,uz=dz/len,hw=halfWidth[ranks[e]];
  const qualA=(ranks[e]>=2||destNodeSet.has(a))&&isMajorJunction(a);
  const qualB=(ranks[e]>=2||destNodeSet.has(b))&&isMajorJunction(b);
  const offA=halfWidth[rankV[a]]+1.85,offB=halfWidth[rankV[b]]+1.85;
  if(qualA&&len>offA+(qualB?offB+3.5:3))drawAt(ax+ux*offA,az+uz*offA,ux,uz,hw);
  if(qualB&&len>offB+(qualA?offA+3.5:3))drawAt(ax+dx-ux*offB,az+dz-uz*offB,-ux,-uz,hw)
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
  g.setLineDash([1.75,2.05]);g.strokeStyle='#f2e9d6c2';g.lineWidth=.14;
  for(let r=2;r<5;r++){roadPath(g,edges,r);g.stroke()}
  g.setLineDash([]);
  drawCrosswalks(g,edges)
 }
}
const signs=[-1,1],facList=['apt','facade1','facade2'],roofPCols=[0xead7b7,0xe4c7a0,0xd8c3a5,0xdfc8aa],skyTopCols=[0x6d7074,0x857869,0x5f6870,0x7c7469],bandCols=[0xffad16,0xc53343,0x008c85,0xffdc63];
const lampDists=new Float64Array(16),lampTemp=new Array(16);
function paintLand(a,b){
 const k=markId(a,b);
 if(cache.has(k)){const item=cache.get(k);cache.delete(k);cache.set(k,item);return item}
 const x=a*side,z=b*side,edges=[],forms=new Set(),obstacles=[],foliage=[],fixtures=[];
 around(x+1,z+1,1,cell=>{edges.push(...cell.edges);cell.forms.forEach(f=>forms.add(f))});
 const width=graphics?512:320,pp=width/side,name='tile:'+k;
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
  if(typeof wallList!=='undefined'){
   const pad=r+.6;
   for(let wi=0;wi<wallList.length;wi++){
    const wl=wallList[wi];
    if(u+pad>wl[0]&&u-pad<wl[1]&&v+pad>wl[2]&&v-pad<wl[3])return false
   }
  }
  const minSite=(r+5.2)*(r+5.2);
  for(const sk in sites){
   const s=sites[sk],dx=u-s[0],dz=v-s[1];
   if(dx*dx+dz*dz<minSite)return false
  }
  const minHint=(r+2.4)*(r+2.4);
  for(const hk in hints){
   const h=hints[hk],dx=u-h[0],dz=v-h[1];
   if(dx*dx+dz*dz<minHint)return false
  }
  for(let ei=0;ei<edges.length;ei++){
   const e=edges[ei],p=from[e],q=to[e],dx=ix(q)-ix(p),dz=iz(q)-iz(p),tx=u-ix(p),tz=v-iz(p);
   const t=clamp((dx*tx+dz*tz)/(dx*dx+dz*dz||1),0,1);
   if((tx-dx*t)**2+(tz-dz*t)**2<(r+halfWidth[ranks[e]]+.74)**2)return false
  }
  for(let wi=0;wi<obstacles.length;wi++){const w=obstacles[wi];if((w.u-u)**2+(w.v-v)**2<(r+w.r+.26)**2)return false}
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
  for(let si=0;si<2;si++){
   const sign=signs[si];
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
 const waterTris=tileWater(x,z,k);
 const tile={name,x,z,obstacles,foliage,fixtures,edges,waterTris};
 cache.set(k,tile);if(cache.size>54){let id=cache.keys().next().value;if(typeof graphics!=="undefined"&&graphics)graphics.remove(cache.get(id).name);delete textures[cache.get(id).name];cache.delete(id)}
 return tile
}
let localTiles=[],tileAt=null;
let queue=[],scheduled=false,radarCache=null;
const streetLamps=[],waterTris=new WeakMap();
function triangulateWater(f){
 if(waterTris.has(f))return waterTris.get(f);
 const pts=[];
 for(let i=1;i<f.length;i+=2){
  const x=f[i],z=f[i+1];
  if(!pts.length||hypot(x-pts[pts.length-1][0],z-pts[pts.length-1][1])>1e-4)pts.push([x,z])
 }
 if(pts.length>1&&hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<1e-4)pts.pop();
 if(pts.length<3){waterTris.set(f,[]);return []}
 let area=0;
 for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];area+=p[0]*q[1]-q[0]*p[1]}
 if(area<0)pts.reverse();
 const idx=pts.map((_,i)=>i),tris=[];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const inTri=(p,a,b,c)=>cross(a,b,p)>=-1e-9&&cross(b,c,p)>=-1e-9&&cross(c,a,p)>=-1e-9;
 let guard=0;
 while(idx.length>3&&guard++<5000){
  let clipped=false;
  for(let i=0;i<idx.length;i++){
   const i0=idx[(i-1+idx.length)%idx.length],i1=idx[i],i2=idx[(i+1)%idx.length];
   const a=pts[i0],b=pts[i1],c=pts[i2];
   if(cross(a,b,c)<=1e-9)continue;
   let empty=true;
   for(let j=0;j<idx.length;j++){const k=idx[j];if(k!==i0&&k!==i1&&k!==i2&&inTri(pts[k],a,b,c)){empty=false;break}}
   if(empty){tris.push([a[0],a[1],b[0],b[1],c[0],c[1]]);idx.splice(i,1);clipped=true;break}
  }
  if(!clipped){
   for(let i=0;i<idx.length;i++){
    const i0=idx[(i-1+idx.length)%idx.length],i1=idx[i],i2=idx[(i+1)%idx.length];
    if(abs(cross(pts[i0],pts[i1],pts[i2]))<=1e-9){idx.splice(i,1);clipped=true;break}
   }
   if(!clipped)break
  }
 }
 if(idx.length===3){const a=pts[idx[0]],b=pts[idx[1]],c=pts[idx[2]];if(abs(cross(a,b,c))>1e-9)tris.push([a[0],a[1],b[0],b[1],c[0],c[1]])}
 waterTris.set(f,tris);return tris
}
function clipPolyBox(poly,x0,x1,z0,z1){
 const planes=[
  [p=>p[0]>=x0,(a,b)=>[x0,a[1]+(b[1]-a[1])*(x0-a[0])/(b[0]-a[0])]],
  [p=>p[0]<=x1,(a,b)=>[x1,a[1]+(b[1]-a[1])*(x1-a[0])/(b[0]-a[0])]],
  [p=>p[1]>=z0,(a,b)=>[a[0]+(b[0]-a[0])*(z0-a[1])/(b[1]-a[1]),z0]],
  [p=>p[1]<=z1,(a,b)=>[a[0]+(b[0]-a[0])*(z1-a[1])/(b[1]-a[1]),z1]]
 ];
 let out=poly;
 for(const [insideBox,inter] of planes){
  if(!out.length)return out;
  const nxt=[];
  let s=out[out.length-1],sIn=insideBox(s);
  for(const e of out){
   const eIn=insideBox(e);
   if(eIn){if(!sIn)nxt.push(inter(s,e));nxt.push(e)}
   else if(sIn)nxt.push(inter(s,e));
   s=e;sIn=eIn
  }
  out=nxt
 }
 return out
}
function tileWater(tileX,tileZ,k){
 const forms=grid.get(k)?.forms;
 if(!forms)return null;
 let hasLake=false;
 for(let i=0;i<forms.length;i++)if(forms[i][0]===1){hasLake=true;break}
 if(!hasLake)return null;
 const out=[];
 for(let qo=0;qo<2;qo++)for(let ro=0;ro<2;ro++){
  const qx=tileX+qo*22,qz=tileZ+ro*22,qxIdx=Math.round(qx/22),qzIdx=Math.round(qz/22);
  const flipX=qxIdx&1,flipZ=qzIdx&1;
  for(let fi=0;fi<forms.length;fi++){
   const f=forms[fi];if(f[0]!==1)continue;
   const tris=triangulateWater(f);
   for(let ti=0;ti<tris.length;ti++){
    const t=tris[ti];
    if(max(t[0],t[2],t[4])<qx||min(t[0],t[2],t[4])>qx+22||max(t[1],t[3],t[5])<qz||min(t[1],t[3],t[5])>qz+22)continue;
    const poly=clipPolyBox([[t[0],t[1]],[t[2],t[3]],[t[4],t[5]]],qx,qx+22,qz,qz+22);
    if(poly.length<3)continue;
    const p0=poly[0];
    let u0=clamp((p0[0]-qx)/22,0,1),v0=clamp((p0[1]-qz)/22,0,1);
    if(flipX)u0=1-u0;if(flipZ)v0=1-v0;
    u0=.04+.92*u0;v0=.04+.92*v0;
    for(let kIdx=1;kIdx<poly.length-1;kIdx++){
     const p1=poly[kIdx],p2=poly[kIdx+1];
     let u1=clamp((p1[0]-qx)/22,0,1),v1=clamp((p1[1]-qz)/22,0,1);
     if(flipX)u1=1-u1;if(flipZ)v1=1-v1;
     let u2=clamp((p2[0]-qx)/22,0,1),v2=clamp((p2[1]-qz)/22,0,1);
     if(flipX)u2=1-u2;if(flipZ)v2=1-v2;
     out.push(p0[0],p0[1],u0,v0,p1[0],p1[1],.04+.92*u1,.04+.92*v1,p2[0],p2[1],.04+.92*u2,.04+.92*v2)
    }
   }
  }
 }
 return out.length?new Float32Array(out):null
}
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
  const obj=paintLand(a+i,b+j);localTiles.push(obj);trees.push(...obj.foliage);
  for(let [x,z,ang,s] of obj.fixtures)posts.push([x-s*.97*cos(ang),5.08,z+s*.97*sin(ang)])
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
function waterPoint(x,z,u,v,tNow){
 const p=point(x,.035,z,clamp(u+.02*sin(tNow*1.3+z*.24),.002,.998),clamp(v+.02*cos(tNow*1.1+x*.24),.002,.998));
 p.lit=.92+.14*sin(tNow*2.3+x*.35+z*.28);
 return p
}
function districtScene(){
 refreshLand();skyline();
 streetLamps.length=0;
 if(!inside&&posts.length){
  let count=0,maxD=3600,maxI=0;
  const cx=camera.x,cz=camera.z;
  for(let i=0;i<posts.length;i++){
   const p=posts[i],dx=p[0]-cx,dz=p[2]-cz,dd=dx*dx+dz*dz;
   if(dd>=maxD)continue;
   if(count<16){
    lampDists[count]=dd;lampTemp[count]=p;
    if(count===0||dd>lampDists[maxI])maxI=count;
    count++;if(count===16)maxD=lampDists[maxI]
   }else{
    lampDists[maxI]=dd;lampTemp[maxI]=p;
    maxI=0;for(let k=1;k<16;k++)if(lampDists[k]>lampDists[maxI])maxI=k;
    maxD=lampDists[maxI]
   }
  }
  for(let i=1;i<count;i++){
   const d=lampDists[i],p=lampTemp[i];let j=i-1;
   while(j>=0&&lampDists[j]>d){lampDists[j+1]=lampDists[j];lampTemp[j+1]=lampTemp[j];j--}
   lampDists[j+1]=d;lampTemp[j+1]=p
  }
  for(let i=0;i<count;i++)streetLamps.push(lampTemp[i])
 }
 origin();
 const isGfx=typeof graphics!=='undefined'&&graphics;
 const hasTex=typeof textures!=='undefined';
 const hasWater=isGfx||(hasTex&&textures.water);
 const hasF1=isGfx||(hasTex&&textures.facade1);
 const hasF2=isGfx||(hasTex&&textures.facade2);
 const tNow=typeof clock!=='undefined'?clock:0;
 for(let ti=0;ti<localTiles.length;ti++){
  const g=localTiles[ti];
  if(!visible(g.x+22,0,g.z+22,33,122))continue;
  floorTile(g.x+22,0,g.z+22,44.018,44.018,g.name);
  if(!inside&&hasWater&&g.waterTris){
   const dx=g.x+22-camera.x,dz=g.z+22-camera.z;
   if(dx*dx+dz*dz<11025){
    const wt=g.waterTris;
    for(let i=0,n=wt.length;i<n;i+=12){
     tri(waterPoint(wt[i],wt[i+1],wt[i+2],wt[i+3],tNow),waterPoint(wt[i+4],wt[i+5],wt[i+6],wt[i+7],tNow),waterPoint(wt[i+8],wt[i+9],wt[i+10],wt[i+11],tNow),0xffffff,'water',1)
    }
   }
  }
 }
 flush();
 for(let ti=0;ti<localTiles.length;ti++){
  const g=localTiles[ti],obs=g.obstacles,fix=g.fixtures;
  for(let hi=0;hi<obs.length;hi++){
   const h=obs[hi],{u,v,w,d,angle:a,h:high,n}=h;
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
   const col=floor(n*8),distSq=dx*dx+dz*dz,fIdx=col%3;
   const facMat=fIdx===1?(hasF1?'facade1':'apt'):fIdx===2?(hasF2?'facade2':'apt'):'apt';
   if(abs(z)>d/2){
    const flip=z>0?1:-1;
    wall(0,0,d/2*flip,w,high,facMat,.84+n*.22);
    if(w>5&&distSq<1936){
     wall(0,2.36,(d/2+.026)*flip,-flip*min(w*.91,5.76),.85,'shop'+col);
     box(0,2.28,(d/2+.28)*flip,w*.95,.12,.67,stallColors[col%4]);
     for(let j=-3;j<=3;j++)box(j*w*.134,2.18,(d/2+.6)*flip,w*.134,.21,.054,j%2?cream:stallColors[col%4])
    }
   }
   if(abs(x)>w/2){
    origin(u,0,v,a+PI/2);
    wall(0,0,w/2*(x>0?1:-1),d,high,facMat,.64+n*.2)
   }
   if(distSq<1764){
    origin(u,0,v,a);box(0,high,0,w+.17,.23,d+.17,0xe8d4b2);
    const roofY=high+.115,pCol=roofPCols[col%4];
    for(let si=0;si<2;si++){
     const s=signs[si];
     box(0,roofY+.33,s*(d/2-.01),w+.14,.66,.15,pCol);
     box(s*(w/2-.01),roofY+.33,0,.15,.66,d+.14,pCol)
    }
    const sx=(n>.5?-1:1)*min(w*.22,1.3),sz=(col%2?-1:1)*min(d*.22,1.1),sw=min(2,w*.4),sd=min(1.9,d*.4);
    box(sx,roofY+1,sz,sw,2,sd,0xd9c6a6);
    box(sx,roofY+2.05,sz,sw+.22,.13,sd+.22,0x72594a);
    box(sx,roofY+.9,sz+(sz>0?-sd/2-.02:sd/2+.02),min(.8,sw*.44),1.55,.05,0x4b382c);
    const tankCol=col%2?0x1f252c:0x165387,onStair=col%3===0,tx=onStair?sx:-sx*.65,tz=onStair?sz:-sz*.65,ty=onStair?roofY+2.11:roofY;
    if(!onStair)box(tx,ty+.18,tz,.9,.36,.9,0x8e8679);
    const baseT=onStair?ty:ty+.36;
    if(typeof oval==='function')oval(tx,baseT+.48,tz,.44,.5,.44,tankCol,10);
    else pole(tx,baseT,tz,.78,.95,tankCol);
    pole(tx,baseT+.94,tz,.26,.11,0x14181e);
    if(w>4.2&&d>4.2){
     const ax=sx*.82,az=-sz*.72;
     box(ax,roofY+.31,az,.78,.58,.42,0xd8ddd8);
     pole(ax+.14,roofY+.16,az+.22,.28,.28,0x2b3137)
    }
    const zSign=z>0?1:-1;
    for(let si=0;si<2;si++)box(signs[si]*(w*.5-.09),high*.5,(d/2+.01)*zSign,.165,high,.14,0xf6dfb8)
   }
  }
  for(let fi=0;fi<fix.length;fi++){
   const [x,z,a,s]=fix[fi];
   if(visible(x,2.4,z,3,45)&&!inTheWay(x,z,.48)){
    origin(x,0,z,a);pole(0,0,0,.113,5.2,steel);box(-s*.65,5.16,0,1.4,.12,.24,steel);box(-s*.97,5.08,0,.78,.07,.22,cream)
   }
  }
 }
 for(const key in sites){
  const [x,z,a]=sites[key];
  if(!visible(x,2,z,10,85))continue;
  const h=halfWidth[rankV[navNodes[key]]]+1.27;
  origin(x-cos(a)*h,0,z+sin(a)*h,a);
  pole(0,0,0,.11,3.92,steel);wall(0,3.34,-.08,4.69,1.04,'spot'+key);
  const dx=player.x-x,dz=player.z-z;
  if(dx*dx+dz*dz<2916){
   for(let i=-8;i<8;i++){
    const u=h*i/8,y=5.06+abs(i)*.095;
    tri(point(u,y,0),point(u+h/8,y,0),point(u+h/16,y-.52,.07),bandCols[(i+8)%4])
   }
  }
 }
 flush();
 for(let i=0;i<flatIndex;i++){const g=batches[i];if(visible(g.x,g.y,g.z,g.r,g.far)&&!inTheWay(g.x,g.z,1.26))draw(g.faces)}
}


function skyline(){
 // Only the distant silhouettes are camera-relative. Road geometry uses fixed map coordinates.
 const isGfx=typeof graphics!=='undefined'&&graphics,hasTex=typeof textures!=='undefined';
 const hasF1=isGfx||(hasTex&&textures.facade1),hasF2=isGfx||(hasTex&&textures.facade2);
 for(let i=0;i<54;i++){
  const a=i*TAU/54,r=144+(i%3)*7,x=camera.x+r*sin(a),z=camera.z+r*cos(a);
  const h=9+hash2(i,11)*20+(i%5===0?6:0),w=15+hash2(i,23)*8;
  if(!visible(x,h*.45,z,24,190))continue;
  const pick=facList[i%3];
  const mat=pick==='facade1'?hasF1?'facade1':'apt':pick==='facade2'?hasF2?'facade2':'apt':'apt';
  origin(x,0,z,a);
  wall(0,-3,0,w,h,mat,.78+(i%4)*.04);
  box(0,h-2.5,0,w*.32,1.9,3.6,skyTopCols[i%4]);
  if(h>22)box(w*.22,h-1.6,0,2.2,1.4,2.2,0x2a313a)
 }
 flush()
}

