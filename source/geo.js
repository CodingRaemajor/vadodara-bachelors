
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

