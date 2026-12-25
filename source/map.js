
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
function clearPath(){route=[];routeIdx=0;autoDrive=false;goalSite='';pinNode=-1;$('gps').hidden=true}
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
 if(d<2.62&&routeIdx===route.length-1&&!courier){toast('Arrived at '+routeName+'!');clearPath();return}
 if(autoDrive){
  const dir=atan2(dx,dz);
  player.ride=true;player.speed=0;
  yaw=angle(yaw,dir,1-Math.exp(-dt*6));
  player.a=angle(player.a,dir,1-Math.exp(-dt*9));
  const u=min(1,dt*20.5/max(d,.0001));player.x+=dx*u;player.z+=dz*u;player.p+=dt*45
 }
}
let lastGpsText='';
function gpsHUD(){
 const gEl=$('gps');
 if(!route.length||inside){if(!gEl.hidden)gEl.hidden=true;return}
 const n=route[routeIdx],d=max(0,traced)+hypot(ix(n)-player.x,iz(n)-player.z);
 if(gEl.hidden)gEl.hidden=false;
 const txt=(autoDrive?'Stop Auto-Drive':'Auto-Drive')+' • '+(d>320?num((d/320).toFixed(1))+' km':num(Math.ceil(d/scale))+' m');
 if(txt!==lastGpsText){lastGpsText=txt;$('auto').textContent=txt}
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
 for(const k in sites){
  const s=sites[k],x=s[0],z=s[1];
  if(hypot(x-player.x,z-player.z)>110)continue;
  g.fillStyle=k===goalSite?'#ffc82e':'#13bba2';g.beginPath();g.arc(x,z,5/mag,0,TAU);g.fill()
 }
 if(goalSite&&sites[goalSite]){
  const [gx,gz]=sites[goalSite];
  if(hypot(gx-player.x,gz-player.z)<=115){
   g.strokeStyle='#ffb326';g.lineWidth=2.4/mag;g.beginPath();g.arc(gx,gz,9/mag,0,TAU);g.stroke()
  }
 }else if(pinNode>=0){
  const px=ix(pinNode),pz=iz(pinNode);
  if(hypot(px-player.x,pz-player.z)<=115){
   g.strokeStyle='#ffb326';g.lineWidth=2.4/mag;g.beginPath();g.arc(px,pz,8.5/mag,0,TAU);g.stroke();
   g.fillStyle='#ffc82e';g.beginPath();g.arc(px,pz,4.2/mag,0,TAU);g.fill()
  }
 }
 if(typeof courier!=='undefined'&&courier){
  const pKey=courier.pickupKey||'market',dKey=courier.destKey||'manjal';
  if(sites[pKey]){
   const [px,pz]=sites[pKey];
   if(hypot(px-player.x,pz-player.z)<=115){
    g.strokeStyle=courier.loaded?'#4df4bb':'#ffd02c';g.lineWidth=2.2/mag;g.beginPath();g.arc(px,pz,9.5/mag,0,TAU);g.stroke();
    g.fillStyle=courier.loaded?'#4df4bb':'#ffd02c';g.beginPath();g.arc(px,pz,4.8/mag,0,TAU);g.fill()
   }
  }
  if(sites[dKey]){
   const [dx,dz]=sites[dKey];
   if(hypot(dx-player.x,dz-player.z)<=115){
    g.strokeStyle='#ff7a2e';g.lineWidth=2.5/mag;g.beginPath();g.arc(dx,dz,(courier.loaded?10.5:8.5)/mag,0,TAU);g.stroke();
    g.fillStyle=courier.loaded?'#ff5e3a':'#ffb338';g.beginPath();g.arc(dx,dz,5/mag,0,TAU);g.fill()
   }
  }
 }
 for(const d of crowd)if(d.key){g.fillStyle='#fce08d';g.beginPath();g.arc(d.x,d.z,3/mag,0,TAU);g.fill()}
}
function openAtlas(){
 const holder=Object.entries(areas).map(([k,[n,,,l,ic]])=>row('travel:'+k,ic,n,l)).join('');
 dialog('Vadodara',`<div class="maplayout"><div class="mapview"><canvas id="atlas" aria-label="Vadodara street map"></canvas><div class="mapTools"><button id="bigger">+</button><button id="smaller">−</button><button id="here">${icon('pin')}</button></div><div class="legal"><a target="_blank" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="roads.js" download>ODbL 1.0</a></div><button id="mapride" hidden></button></div><div class="areaBar"><input id="findArea" placeholder="Search area" aria-label="Search area"><div id="listArea">${holder}</div></div></div>`,'Drag map • Click any road to set a route','atlasWin');
 const c=$('atlas'),g=c.getContext('2d');
 let w,h,mag=0,x=inside?sites.home[0]:player.x,z=inside?sites.home[1]:player.z,drag=null,labels=[],point=-1;
 const list=$('listArea');
 $('findArea').oninput=e=>{const q=e.target.value.trim().toLowerCase();for(let el of list.children)el.hidden=!el.textContent.toLowerCase().includes(q)};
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
  if(goalSite&&sites[goalSite]){
   const [gu,gv]=pos(...sites[goalSite]);
   if(gu>=-20&&gu<=w+20&&gv>=-20&&gv<=h+20){
    g.beginPath();g.arc(gu,gv,11,0,TAU);g.lineWidth=3;g.strokeStyle='#ffb326';g.stroke();
    dot(gu,gv,5.5,'#ffcc32')
   }
  }else if(pinNode>=0){
   const [pu,pv]=pos(ix(pinNode),iz(pinNode));
   if(pu>=-20&&pu<=w+20&&pv>=-20&&pv<=h+20){
    g.beginPath();g.arc(pu,pv,10.5,0,TAU);g.lineWidth=2.8;g.strokeStyle='#ffb326';g.stroke()
   }
  }
  if(typeof courier!=='undefined'&&courier){
   const pKey=courier.pickupKey||'market',dKey=courier.destKey||'manjal';
   const drawMissionTag=(u,v,text,ringCol,dotCol,rad)=>{
    if(u<-24||u>w+24||v<-24||v>h+24)return;
    g.beginPath();g.arc(u,v,rad,0,TAU);g.lineWidth=2.8;g.strokeStyle=ringCol;g.stroke();
    dot(u,v,6,dotCol);
    const tw=g.measureText(text).width/2+7;
    g.fillStyle='#101c22f0';g.beginPath();g.roundRect(u-tw,v+10,tw*2,20,6);g.fill();
    g.lineWidth=1.2;g.strokeStyle=ringCol;g.stroke();
    g.fillStyle=ringCol;g.fillText(text,u,v+25)
   };
   if(sites[pKey]){
    const [pu,pv]=pos(...sites[pKey]);
    drawMissionTag(pu,pv,'Pickup • '+sectors[pKey],courier.loaded?'#4df4bb':'#ffd02c',courier.loaded?'#4df4bb':'#ffd02c',courier.loaded?9.5:13)
   }
   if(sites[dKey]){
    const [du,dv]=pos(...sites[dKey]);
    drawMissionTag(du,dv,'Drop • '+sectors[dKey],'#ff7a2e',courier.loaded?'#ff5e3a':'#ffb338',courier.loaded?13:10)
   }
  }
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
  if(hypot(e.clientX-prev[0],e.clientY-prev[1])>6||!w||!h||!mag)return;
  const r=c.getBoundingClientRect(),u=e.clientX-r.left,v=e.clientY-r.top;
  const l=labels.find(([a,b,t])=>abs(u-a)<t+2&&v>b-30&&v<b+2);
  if(l){travel(l[3]);return}
  point=closestNode(clamp(x+(u-w/2)/mag,-4500,4500),clamp(z+(h/2-v)/mag,-4900,4900));
  $('mapride').hidden=false;$('mapride').textContent=sectors[district(ix(point),iz(point))]+' • Go Here';draw()
 };
 $('mapride').onclick=()=>{if(typeof courier!=='undefined'&&courier)return jobDetails();if(point<0)return;dismiss();if(inside)door();clearPath();pinNode=point;navigate(point,sectors[district(ix(point),iz(point))]||'Selected Spot',true)};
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
   for(let s=-1;s<=1;s+=2)quad(point(0,0,.51),point(.45*s,0,-.08),point(.45*s,0,-.33),point(0,0,.23),0xffd022);
   step+=5
  }
  step-=seg;prevX=x;prevZ=z
 }
 flush()
}

