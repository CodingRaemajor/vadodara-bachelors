
let flatIndex=0,restoreOutside=null;
function hitWallList(x,z,r=.55){
 if(typeof wallList==='undefined')return false;
 for(let i=0;i<wallList.length;i++){
  const w=wallList[i];
  if(x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r)return true
 }
 return false
}
const TRAFFIC_LIVE=18;
const FLEET_ROSTER=[
 {kind:'sports',color:0xc82328,bike:false},
 {kind:'suv',color:0xebeef2,bike:false},
 {kind:'auto',color:0x0f754c,bike:false},
 {kind:'sedan',color:0x1b3a63,bike:false},
 {kind:'bike',color:0x178b6e,bike:true},
 {kind:'hatch',color:0xd9482c,bike:false},
 {kind:'taxi',color:0xf4b622,bike:false},
 {kind:'suv',color:0x1a5c49,bike:false},
 {kind:'bike',color:0xb52424,bike:true},
 {kind:'pickup',color:0x4b5c6b,bike:false},
 {kind:'sedan',color:0xc7cdd4,bike:false},
 {kind:'sports',color:0x1783b0,bike:false},
 {kind:'hatch',color:0x2d5894,bike:false},
 {kind:'auto',color:0x0f754c,bike:false},
 {kind:'suv',color:0x1e2228,bike:false},
 {kind:'bike',color:0xe57e22,bike:true},
 {kind:'sedan',color:0x7d2331,bike:false},
 {kind:'pickup',color:0x8a5b38,bike:false}
];
function ensureClearParking(){
 if(!localTiles.length)return;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(!c.parked||c.x<-10000)continue;
  if(abs(c.x-player.x)>55||abs(c.z-player.z)>55)continue;
  const br=c.bike?.45:.98;
  if(!worldBlocked(c.x,c.z,br))continue;
  for(let rad=1.0;rad<=6.5;rad+=1.0){
   let moved=false;
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=c.x+sin(ang)*rad,nz=c.z+cos(ang)*rad;
    if(!worldBlocked(nx,nz,br)&&!traffic.some(t=>t!==c&&t.x>-10000&&hypot(t.x-nx,t.z-nz)<(c.bike||t.bike?2.5:4.2))){
     c.x=nx;c.z=nz;moved=true;break
    }
   }
   if(moved)break
  }
 }
}
function parkNear(key,sideOff,fwdOff,kind,color,bike=false,yawOff=0){
 const s=sites[key];if(!s)return;
 const [u,v,a]=s;
 const x=u+cos(a)*sideOff+sin(a)*fwdOff,z=v-sin(a)*sideOff+cos(a)*fwdOff;
 if(localTiles.length&&worldBlocked(x,z,bike?.55:1.15))return;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(c.x<-10000)continue;
  if(hypot(c.x-x,c.z-z)<(bike||c.bike?2.6:4.6))return
 }
 traffic.push({x,z,a:a+yawOff,color,bike,kind,parked:true,s:1,slot:fleetID++})
}
function populate(){
 for(let i=0;i<4;i++)heroes.push(body(0,0,i));
 let j=0;
 for(const [k,[hx,hz]] of Object.entries(hints)){
  let x=hx,z=hz;
  if(hitWallList(x,z,.65)||(localTiles.length&&worldBlocked(x,z,.5))){
   let placed=false;
   for(let rad=1.3;rad<=4.5&&!placed;rad+=.9){
    for(let s=0;s<8;s++){
     const ang=s*TAU/8,nx=hx+sin(ang)*rad,nz=hz+cos(ang)*rad;
     if(!hitWallList(nx,nz,.65)&&(!localTiles.length||!worldBlocked(nx,nz,.5))){x=nx;z=nz;placed=true;break}
    }
   }
   hints[k][0]=x;hints[k][1]=z
  }
  const d=body(x,z,(j++)+4);d.key=k;d.a=sites[locals[k][1]][2]+PI;crowd.push(d)
 }
 for(let i=0;i<14;i++)crowd.push({...body(-18000,0,[5,7,8,6,10,4,9,11,8,12,7,13][i%12]),slot:i});
 for(let i=0;i<TRAFFIC_LIVE;i++){
  const f=FLEET_ROSTER[i%FLEET_ROSTER.length];
  traffic.push({x:-18000,z:0,a:0,color:f.color,bike:f.bike,kind:f.kind,s:1,slot:i})
 }
 // Showcase parked realistic cars right near Akota Flat 102 & major Vadodara landmarks
 parkNear('home',-1.95,2.05,'bike',0xa61a22,true,.22);
 parkNear('home',2.64,3.35,'sports',0xc82328,false,-.14);
 parkNear('home',2.85,9.6,'suv',0xebeef2,false,-.04);
 parkNear('palace',3.2,4.5,'suv',0xf0f2f5,false,.12);
 parkNear('palace',-3.4,5.2,'sedan',0x1d3b66,false,-.1);
 parkNear('work',3.4,3.8,'sports',0x1783b0,false,.06);
 parkNear('work',-3.2,4.2,'sedan',0xc5ccd4,false,-.08);
 parkNear('lake',3.5,4.2,'suv',0x1a5c49,false,.14);
 parkNear('station',3.3,4.2,'taxi',0xf4b622,false,.04);
 parkNear('station',-3.5,4.8,'pickup',0x4b5c6b,false,-.05)
}
const lanePool=[],pedShifts=[0,.8,-.8,1.5,-1.5,2.2,-2.2];
function pedClear(x,z,skip=null){
 if(worldBlocked(x,z,.34))return false;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(c===skip||c.x<-10000)continue;
  const minR=c.bike?1.1:1.75,dx=c.x-x,dz=c.z-z;
  if(dx*dx+dz*dz<minR*minR)return false
 }
 return true
}
function pickNextEdge(e,b,dx,dz,len,car){
 let next=-1,best=-3;
 const rev=e^1;
 for(let l=heads[b];l>=0;l=links[l]){
  if(l===rev||(car&&ranks[l]===0))continue;
  const q=to[l],d=distNode(b,q)||1;
  if(d<2)continue;
  const v=((ix(q)-ix(b))*dx+(iz(q)-iz(b))*dz)/len/d+rand()*.64;
  if(v>best){best=v;next=l}
 }
 if(next>=0)return next;
 if(!car||ranks[rev]>0)return rev;
 return -1
}
function getLane(d,car){
 const valid=car?1:0;
 if(d.link!=null&&hypot(player.x-d.x,player.z-d.z)<(car?100:63))return true;
 lanePool.length=0;
 const maxEdgeDist=car?64:48,maxEdgeD2=maxEdgeDist*maxEdgeDist;
 for(let ti=0;ti<localTiles.length;ti++){
  const item=localTiles[ti];
  if(abs(item.x+22-player.x)>64||abs(item.z+22-player.z)>64)continue;
  const edges=item.edges;
  for(let ei=0;ei<edges.length;ei++){
   const e=edges[ei];
   if(ranks[e]<valid||(car&&ranks[e]<2&&rand()<.68))continue;
   const a=from[e],b=to[e],edx=ix(b)-ix(a),edz=iz(b)-iz(a);
   if(edx*edx+edz*edz<16)continue;
   const mx=ix(a)+edx*.5-player.x,mz=iz(a)+edz*.5-player.z;
   if(mx*mx+mz*mz<=maxEdgeD2)lanePool.push(e)
  }
 }
 if(lanePool.length){
  const minD2=(car?20:12)**2,maxD2=(car?60:44)**2;
  const blkR=car?1.35:.45,trafR2=(car?5.2:2.2)**2;
  for(let attempt=0;attempt<18;attempt++){
   const e=lanePool[floor(rand()*lanePool.length)],link=e+(d.slot%2);
   const a=from[link],b=to[link],dx=ix(b)-ix(a),dz=iz(b)-iz(a),len=hypot(dx,dz);
   if(len<4)continue;
   const travel=.12+rand()*.76;
   const left=car?min(1.48,halfWidth[ranks[link]]*.45):halfWidth[ranks[link]]+.44;
   const x=ix(a)+dx*travel-dz/len*left,z=iz(a)+dz*travel+dx/len*left;
   const px=x-player.x,pz=z-player.z,dp2=px*px+pz*pz;
   if(dp2<minD2||dp2>maxD2)continue;
   if(worldBlocked(x,z,blkR))continue;
   let clear=true;
   for(let i=0;i<traffic.length;i++){
    const c=traffic[i];if(c===d||c.x<-10000)continue;
    const cx=c.x-x,cz=c.z-z;
    if(cx*cx+cz*cz<trafR2){clear=false;break}
   }
   if(!clear)continue;
   for(let i=0;i<crowd.length;i++){
    const n=crowd[i];if(n===d||n.x<-10000)continue;
    const nx=n.x-x,nz=n.z-z;
    if(nx*nx+nz*nz<4){clear=false;break}
   }
   if(!clear)continue;
   d.link=link;d.travel=travel;d.x=x;d.z=z;d.a=atan2(dx,dz);d.delay=0;d.sideShift=0;
   return true
  }
 }
 d.link=null;d.x=-18000;d.z=0;d.speed=0;
 return false
}
function alongStreet(d,dt,car){
 if(d.parked)return;
 if(!getLane(d,car))return;
 const e=d.link,a=from[e],b=to[e],dx=ix(b)-ix(a),dz=iz(b)-iz(a),len=hypot(dx,dz)||1,speed=(car?6.9:1.28)*(.87+d.slot*.018);
 let travel=min(1,d.travel+speed*dt/len);
 const baseLeft=car?min(1.48,halfWidth[ranks[e]]*.45):halfWidth[ranks[e]]+.44;
 const nx=-dz/len,nz=dx/len;
 let x=ix(a)+dx*travel+nx*(baseLeft+(car?0:(d.sideShift||0))),z=iz(a)+dz*travel+nz*(baseLeft+(car?0:(d.sideShift||0)));
 if(hypot(x-player.x,z-player.z)<(car?2:.62)&&hypot(d.x-player.x,d.z-player.z)>hypot(x-player.x,z-player.z)){d.speed=0;return}
 if(car){
  let blockedAhead=worldBlocked(x,z,d.bike?.45:.95);
  if(!blockedAhead){
   for(let ti=0;ti<traffic.length;ti++){
    const c=traffic[ti];if(c===d||c.x<-10000||abs(c.x-x)>=2.54||abs(c.z-z)>=2.54)continue;
    const d2=(c.x-x)**2+(c.z-z)**2;
    if(d2<(c.bike&&d.bike?1.21:6.4516)&&(c.x-d.x)**2+(c.z-d.z)**2>d2){blockedAhead=true;break}
   }
  }
  if(blockedAhead){
   d.speed=0;d.delay=(d.delay||0)+dt;
   if(d.delay>3&&hypot(d.x-player.x,d.z-player.z)>24){d.link=null;d.x=-18000;d.z=0}
   return
  }
 }else{
  if(!pedClear(x,z)){
   let foundShift=null,fx=x,fz=z;
   for(let si=0;si<pedShifts.length;si++){
    const sh=pedShifts[si],tx=ix(a)+dx*travel+nx*(baseLeft+sh),tz=iz(a)+dz*travel+nz*(baseLeft+sh);
    if(hypot(tx-player.x,tz-player.z)>=.62&&pedClear(tx,tz)){foundShift=sh;fx=tx;fz=tz;break}
   }
   if(foundShift!=null){
    d.sideShift=mix(d.sideShift||0,foundShift,min(1,dt*7));
    x=ix(a)+dx*travel+nx*(baseLeft+d.sideShift);z=iz(a)+dz*travel+nz*(baseLeft+d.sideShift);
    if(!pedClear(x,z)){x=fx;z=fz;d.sideShift=foundShift}
   }else{
    d.speed=0;d.delay=(d.delay||0)+dt;
    if(d.delay>.45){
     const rev=e^1,rt=1-travel,rx=ix(b)-dx*rt-nx*baseLeft,rz=iz(b)-dz*rt-nz*baseLeft;
     if(pedClear(rx,rz)){d.link=rev;d.travel=rt;d.sideShift=0;d.delay=0;return}
    }
    if(d.delay>3&&hypot(d.x-player.x,d.z-player.z)>18){d.link=null;d.x=-18000;d.z=0}
    return
   }
  }else if(d.sideShift){
   d.sideShift*=Math.exp(-dt*4);if(abs(d.sideShift)<.03)d.sideShift=0
  }
 }
 d.delay=0;
 if(car){d.spin=(d.spin||0)+dt*speed*3.3}
 d.a=angle(d.a,atan2(dx,dz),min(1,dt*9));d.x=x;d.z=z;d.speed=speed;d.travel=travel;
 if(!car){d.p+=dt*speed*4.32;d.wave=false}
 if(travel>=1){
  const next=pickNextEdge(e,b,dx,dz,len,car);
  if(next<0){d.link=null;d.x=-18000;d.z=0;d.speed=0;return}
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
 lastLoc=S.loc;courier=rec?.job||null;if(courier){courier.pickupKey||='market';courier.destKey||='manjal'}
 pitch=.165;yaw=rec?.yaw??(inside?atan2(-player.x,-84-player.z):player.a);cinema=0;follow=4.12;
 if(!inside){refreshLand();ensureClearParking()}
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
  const [x,z,a]=sites.home;Object.assign(player,{x,z,a,sitting:false});refreshLand();ensureClearParking()
 }else{
  leaveVehicle(false);inside=true;heroes.forEach(sit);stand(player)
 }
 S.loc=lastLoc='home';player.ride=player.car=false;player.y=player.vy=player.speed=player.actEnd=0;
 yaw=player.a;pitch=.165;cinema=.45;positionCam(1);record();dismiss();paint();toast(inside?'Flat 102 • Akota':'Akota • Outside Society')
}
function handoff(){
 if(courier){stopJob();toast('Delivery cancelled on roommate switch.')}
 clearPath();leaveVehicle(false);sit(player);
 player=heroes[S.i];lastI=S.i;stand(player);inside=true;
 yaw=atan2(-player.x,-84-player.z);pitch=.165;cinema=.45;positionCam(1);
 let changed=S.loc!=='home';lastLoc=S.loc='home';record();if(changed)paint()
}
function destinationTrip(k){
 if(courier)stopJob();clearPath();leaveVehicle(false);
 inside=false;lastLoc=S.loc=k;bag().visits[k]=true;
 let [x,z,a]=sites[k];Object.assign(player,{x,z,a,speed:0,ride:false,car:false,vy:0,y:0,actEnd:0});
 yaw=a;pitch=.135;cinema=.5;refreshLand();ensureClearParking();positionCam(1);record()
}
const lounge=document.createElement('section');
function introCamera(){
 const dist=clamp(3.9*F/W,2.18,5.82);
 F=min(F,dist*W/3.9);Y=H*(W/H<.9?.436:.448);
 Object.assign(camera,{x:-1+(graphics?.043*sin(clock*.5):0),y:1.12+(graphics?.012*sin(clock*.74):0),z:-77.86-dist,yaw:0,pitch:.04})
}
function entrance(){
 if(Array.isArray(S.street?.parking)){
  traffic.splice(TRAFFIC_LIVE);
  for(const c of S.street.parking){
   if(c.x<-10000)continue;
   if(traffic.some((t,idx)=>idx>=TRAFFIC_LIVE&&hypot(t.x-c.x,t.z-c.z)<(c.bike||t.bike?2.4:3.6)))continue;
   traffic.push({...c,s:1,parked:true,slot:fleetID++})
  }
 }
 choosing=true;inside=true;player=heroes[S.i];lastI=S.i;lastLoc=S.loc;nowDay=S.day;
 heroes.forEach(sit);clearPath();introCamera();document.body.classList.add('picking');
 $('game').inert=true;
 lounge.id='lounge';
 lounge.innerHTML='<header><div>Akota　•　Flat 102</div><h1>Vadodara <em>Bachelors</em></h1></header><footer><h2>Who will you play as?</h2><div class="castRow">'+
 people.map(([name,role],i)=>'<button data-pick="'+i+'"><small>'+num(i+1)+'</small><b>'+name+'</b><span>'+role+'</span><strong>'+cash(S.pockets[i])+'</strong></button>').join('')+'</div>'+
 (S.street?'<button data-pick="-1" class="resume">Continue Last Game　•　'+person()[0]+'　↗</button>':'')+'</footer>';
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

// A road job. Pickup and drop-off have to be reached in the live simulation.
let courier=null;
let pickup,destination;
const jobHUD=$('delivery');
function jobPoint(){
 if(!courier)return pickup;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 return (sites[key]||destination||pickup).slice(0,2)
}
function faceRoute(){
 const k=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 goalSite=k;player.speed=0;
 navigate(navNodes[k],sectors[k],autoDrive);pitch=.16;cinema=.42
}
function stopJob(){
 const wasAuto=courier?.autoMission;
 courier=null;clearPath();jobHUD.hidden=true;
 if(wasAuto&&player?.vehicle?.kind==='auto')Object.assign(player,{vehicle:null,car:false,ride:false,speed:0,lean:0})
}
function startJob(a){
 if(courier)return jobDetails();
 if(!S.free&&S.t>1280)return toast('Not enough time left for a delivery today.');
 dismiss();
 if(inside)door();
 const pickupKey=a.pickupKey||'market',destKey=a.destKey||'manjal',bonusSec=a.bonusSec||100;
 goalSite='';courier={a,loaded:false,left:bonusSec,owner:S.i,pickupKey,destKey,autoMission:false};
 if(a.rideKind==='auto'){
  if(!(player.vehicle?.kind==='auto'&&player.ride)){
   leaveVehicle(false);
   player.vehicle={kind:'auto',bike:false,color:0x1b6d46};
   player.car=true;player.ride=true;courier.autoMission=true
  }
 }else{
  leaveVehicle(false);player.car=false;player.ride=!blocked(player.x,player.z,.46)
 }
 player.actEnd=0;player.y=player.vy=0;
 faceRoute();jobHUD.hidden=false;if(typeof HUD==='function')HUD();
 toast(a.pickupMsg||(pickupKey==='market'?'Pick up the parcel from Jay near the yellow beacon.':`Go to the yellow beacon at ${sectors[pickupKey]||pickupKey} for pickup.`));
 record()
}
function jobDetails(){
 if(!courier)return;
 const pName=sectors[courier.pickupKey||'market']||'Khanderao Market';
 const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
 const veh=courier.a?.rideKind==='auto'?'auto-rickshaw':'scooter';
 const bonus=courier.left>0?' • +₹200 bonus if delivered fast':'';
 dialog(courier.a?.title||'Scooter Delivery',`<p>${courier.loaded?`Head to the yellow beacon in ${dName}.`:`Pick up at the yellow beacon near ${pName}. Camera will turn toward ${dName} automatically.`} Hold forward to drive the ${veh}, and steer left or right.</p>`+tr('Payout',cash(courier.a.pay)+bonus)+yes('jobgo','Show Route','pin')+row('jobstop','close','Cancel Job','No payout'),person()[0])
}
function jobStep(dt){
 if(!courier)return;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup);
 const distance=hypot(player.x-pt[0],player.z-pt[1]);
 if(courier.loaded)courier.left=max(0,courier.left-dt);
 if(distance>3.28)return;
 if(!courier.loaded){
  courier.loaded=true;faceRoute();record();
  const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
  toast(courier.a?.dropMsg||(courier.left>0?`Picked up! Deliver to ${dName} within ${num(Math.ceil(courier.left))}s for +₹200 bonus!`:`Picked up! Head to ${dName}.`));return
 }
 const {a,left}=courier;
 stopJob();leaveVehicle(false);player.speed=0;player.ride=false;player.car=false;
 const why=reason(a);
 if(why){record();if(typeof HUD==='function')HUD();return toast(why)}
 finish({...a,title:a.title||'Parcel Delivered',line:a.line||'House 7 right next to 17 in that lane—still found it!'},left>0);
 if(typeof HUD==='function')HUD();record()
}
function jobDraw(){
 if(!courier)return;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup),x=pt[0],z=pt[1],col=0xffc525;
 origin(x,.045,z,0);
 for(let i=0;i<32;i++){
  const a=i*TAU/32,b=(i+1)*TAU/32;
  const q=(a,r)=>point(sin(a)*r,0,cos(a)*r);
  quad(q(a,3.27),q(b,3.27),q(b,3.01),q(a,3.01),i%4?col:cream)
 }
 origin(x,2.58+.18*sin(clock*4),z,camera.yaw);
 for(let s=-1;s<=1;s+=2)rod([s*.61,.45,0],[0,0,0],.093,col,7);
 box(0,.79,0,.166,1.41,.18,col);
 flush()
}
let lastJobText='',lastJobHead=1e9;
function jobUpdate(){
 if(typeof updateDriveHUD==='function')updateDriveHUD();
 const hide=!courier;
 if(jobHUD.hidden!==hide)jobHUD.hidden=hide;
 if(hide)return;
 const pName=sectors[courier.pickupKey||'market']||'Market';
 const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup);
 const dx=pt[0]-player.x,dz=pt[1]-player.z,d=hypot(dx,dz);
 const heading=atan2(dx,dz)-camera.yaw;
 const message=(courier.loaded?'Drop • '+dName:'Pickup • '+pName)+'　'+num(Math.ceil(d/scale))+' m'+(courier.loaded&&courier.left>0?'　'+num(Math.ceil(courier.left))+'s':'');
 if(lastJobText!==message){lastJobText=message;jobHUD.lastElementChild.textContent=message}
 if(abs(heading-lastJobHead)>.005){lastJobHead=heading;jobHUD.firstElementChild.style.transform='rotate('+heading+'rad)'}
}
