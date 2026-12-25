
const heroes=[],crowd=[],traffic=[],worldKeys=new Set(),control={x:0,z:0,run:false};
let inside=false,yaw=.066,pitch=.125,follow=3.9,camMode=0,camFovBoost=1,previous=0,clock=0,lastSave=0,lastHud=0,steps=0,nowDay=0,focus=null,goalSite='',turn=0,focusLine='',started=false,player,lastI=-1,lastLoc='',wasMoving=false,mode='live',cinema=0,stepClock=0,headlights=true,hornT=0,hornCtx=null;
const markLayer=$('markers'),prompt=$('interact'),mapCtx=$('radar').getContext('2d'),stage=$('stage');
const riding=()=>!!player?.ride;
function body(x,z,id,a=0){return {x,z,id,a,p:0,y:0,vy:0,speed:0,lean:0,ride:false,wave:false}}
function playHorn(){
 if(!S.sound)return;
 try{
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  if(!hornCtx)hornCtx=new AC();
  if(hornCtx.state==='suspended')hornCtx.resume().catch(()=>{});
  const t=hornCtx.currentTime,kind=player?.vehicle?.kind||(player?.car?'car':player?.ride?'bike':'');
  const freqs=kind==='sports'?[310,392]:kind==='suv'||kind==='pickup'?[295,370]:kind==='car'||kind==='sedan'||kind==='hatch'||kind==='taxi'?[370,466]:kind==='auto'?[415,523]:[520,655],dur=kind==='suv'||kind==='pickup'?.32:kind==='auto'||kind==='bike'?.2:.26;
  for(const f of freqs){
   const osc=hornCtx.createOscillator(),gain=hornCtx.createGain(),flt=hornCtx.createBiquadFilter();
   osc.type='sawtooth';osc.frequency.setValueAtTime(f,t);
   flt.type='lowpass';flt.frequency.setValueAtTime(1650,t);
   gain.gain.setValueAtTime(.001,t);
   gain.gain.exponentialRampToValueAtTime(.085,t+.018);
   gain.gain.exponentialRampToValueAtTime(.001,t+dur);
   osc.connect(flt);flt.connect(gain);gain.connect(hornCtx.destination);
   osc.start(t);osc.stop(t+dur+.02)
  }
 }catch{}
}
const buildPeople=populate,resetWorld=startWorld,switchActor=handoff,snapTo=destinationTrip,door=useDoor;

function record(){
 if(choosing)return;
 if(!started||choosing)return;
 S.street={mapVer:1,livingRoom:true,parking:traffic.filter(c=>c.parked).map(({x,z,a,color,kind,bike})=>({x,z,a,color,kind,bike})),roster:roster(),outside:restoreOutside,yaw,room:inside,job:courier};
 lastSave=clock;save()
}
function setTarget(k){
 if(courier)return jobDetails();dismiss();if(inside)door();goalSite=k;
 navigate(navNodes[k],sectors[k]);toast('Follow the yellow route or toggle Autopilot.')
}
let fleetID=100;
function vehicleName(c){
 const k=c?.kind;
 if(k==='auto')return 'Auto';
 if(k==='bike'||c?.bike)return 'Scooter';
 return ({sports:'Sports Coupe',suv:'SUV',sedan:'Sedan',hatch:'Hatchback',pickup:'Pickup',taxi:'Taxi',car:'Hatchback'})[k]||'Car'
}
function board(slot){
 if(inside)return toast('Step outside first to drive a vehicle.');
 let idx=traffic.findIndex(c=>c.slot===slot);
 if(idx<0)return toast('Vehicle is no longer here.');
 const pre=traffic[idx];
 if(hypot(pre.x-player.x,pre.z-player.z)>12)return toast('Move a little closer to the vehicle.');
 if(player.ride)leaveVehicle(false);
 idx=traffic.findIndex(c=>c.slot===slot);
 const c=traffic[idx];if(!c)return;
 const {kind,bike,color,x,z,a}=c;
 if(c.parked)traffic.splice(idx,1);
 else Object.assign(c,{link:null,x:-18000,z:0});
 let bx=x,bz=z,br=bike?.44:.92;
 if(blocked(bx,bz,br)){
  let found=false;
  for(let rad=.8;rad<=5.2&&!found;rad+=.8){
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=x+sin(ang)*rad,nz=z+cos(ang)*rad;
    if(!blocked(nx,nz,br)){bx=nx;bz=nz;found=true;break}
   }
  }
 }
 Object.assign(player,{x:bx,z:bz,a,vehicle:{kind,bike,color},car:!bike,ride:true,y:0,vy:0,speed:0,lean:0,actEnd:0});
 yaw=a;autoDrive=false;pitch=.18;positionCam(1);record();HUD();
 toast(vehicleName(player.vehicle)+' • W/S drive, A/D steer, E or F exit')
}
const exitOffsets=[-1,1,2,-2,3,-3];
function leaveVehicle(step=true){
 const c=player.vehicle;
 if(!c){
  if(!player.ride)return;
  Object.assign(player,{car:false,ride:false,speed:0,lean:0});autoDrive=false;
  positionCam(1);record();HUD();toast('Exited vehicle.');return
 }
 const {x,z,a}=player;
 traffic.push({...c,x,z,a,s:1,parked:true,slot:fleetID++});
 if(traffic.filter(n=>n.parked).length>32)traffic.splice(traffic.findIndex(n=>n.parked),1);
 Object.assign(player,{car:false,ride:false,vehicle:null,speed:0,lean:0});autoDrive=false;
 if(!step)return;
 for(let i=0;i<exitOffsets.length;i++){
  const s=exitOffsets[i],r=c.bike?.98:1.68,dx=x+r*cos(a)*s,dz=z-r*sin(a)*s;
  if(!blocked(dx,dz,.25)&&!trafficHit(player,dx,dz,.25)){player.x=dx;player.z=dz;break}
 }
 positionCam(1);record();HUD();toast('Vehicle parked here.')
}
function car(){
 if(player.vehicle)return leaveVehicle();
 if(player.car&&player.ride)return leaveVehicle();
 if(!bag().car){toast('Buy Car Keys (₹350) in Gear — or press E beside any parked car!');return kit()}
 if(inside)return toast('Step outside the flat first.');
 if(blocked(player.x,player.z,.78)||trafficHit(player,player.x,player.z,.95)){
  let found=false;
  for(let rad=.8;rad<=4.2&&!found;rad+=.8){
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=player.x+sin(ang)*rad,nz=player.z+cos(ang)*rad;
    if(!blocked(nx,nz,.78)&&!trafficHit(player,nx,nz,.78)){player.x=nx;player.z=nz;found=true;break}
   }
  }
  if(!found)return toast('Move to an open spot for the car.')
 }
 autoDrive=false;player.actEnd=0;player.car=true;player.ride=true;player.speed=0;player.lean=0;player.a=yaw;record();HUD();
 toast(vehicleName({kind:['suv','sports','sports','sedan'][player.id%4]})+' • W/S drive, A/D steer, E or F exit')
}
function ride(){
 if(player.ride)return leaveVehicle();
 autoDrive=false;
 if(inside)return toast('Step outside the flat first.');
 if(player.y>0)return;
 if(blocked(player.x,player.z,.46))return toast('Move to an open spot for the scooter.');
 player.actEnd=0;player.ride=true;player.car=false;player.speed=0;player.lean=0;player.a=yaw;record();HUD();
 toast('Scooter • W/S drive, A/D steer, E or F exit')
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
 if(cmd==='lights'){headlights=!headlights;toast(headlights?'Headlights ON':'Headlights OFF');if(typeof HUD==='function')HUD();return}
 if(cmd==='horn'){
  if(inside)return;
  hornT=clock+.35;playHorn();
  let reacted=false;
  for(let i=0;i<crowd.length;i++){
   const d=crowd[i];if(d.key)continue;
   const dx=d.x-player.x,dz=d.z-player.z,dist=hypot(dx,dz);
   if(dist<12&&dist>.05){
    d.wave=true;d.gesture=clock+1.6;
    const nx=d.x+dx/dist*.55,nz=d.z+dz/dist*.55;
    if(!blocked(nx,nz,.25)){d.x=nx;d.z=nz}
    d.a=atan2(-dx,-dz);reacted=true
   }
  }
  for(let i=0;i<traffic.length;i++){const c=traffic[i];if(!c.parked&&hypot(c.x-player.x,c.z-player.z)<13){c.delay=0;reacted=true}}
  if(player.ride)toast(reacted?'Honk! Clear the road!':'Honk! Honk!');
  return
 }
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
 if(k==='zoom'){
  camMode=(camMode+1)%3;
  follow=camMode===0?3.9:camMode===1?5.35:2.25;
  toast('Camera: '+['Standard','Wide','Close'][camMode]);
  return
 }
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
 const speedRatio=d.ride?clamp(abs(d.speed)/30,0,1):0;
 if(!choosing&&!inside&&typeof W!=='undefined'&&W&&H){
  const targetFov=d.ride?1-speedRatio*.11:1;
  camFovBoost=mix(camFovBoost,targetFov,1-Math.exp(-dt*5));
  const ratio=W/H;
  F=H*(ratio<.8?.88:ratio>2.1?1.06:.90)*camFovBoost
 }else camFovBoost=1;
 const baseArm=camMode===0?3.9:camMode===1?5.35:d.ride?(d.car?2.55:2.3):2.15;
 const arm=baseArm+(d.ride?(camMode===2?0:d.car?2.6:1.25)+speedRatio*(camMode===2?.55:1.45):0)+min(1.1,cinema*1.35);
 const alpha=1-Math.exp(-dt*(cinema>0?7.9:d.ride?11.5:16));
 const shoulder=camMode===2&&!d.ride&&!inside?.38:0;
 const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
 let t=(camMode===2&&!d.ride?1.42:1.13)+(camMode===1&&d.ride?.2:0)+(d.ride?(d.car?(vk==='suv'||vk==='pickup'?.68:vk==='sports'?.34:.48):.13):0)+d.y*.55+(d.ride?0:.007*sin(d.p*2)*min(1,abs(d.speed)*.32));
 let dist=arm;
 let dx=-sin(yaw)*cos(pitch),dz=-cos(yaw)*cos(pitch);
 const sx=cos(yaw)*shoulder,sz=-sin(yaw)*shoulder;
 if(inside){
  const limitX=(Math.sign(dx)*5.34-d.x)/(dx||1e-10),limitZ=(Math.sign(dz)*4.2-80-d.z)/(dz||1e-10);
  dist=min(arm,abs(dx)>.0001?max(.18,limitX-.1):arm,abs(dz)>.0001?max(.18,limitZ-.1):arm);
  t+=.35*clamp((d.z+80.17)/.95,0,1)*clamp((-cos(yaw)-.38)/.4,0,1)
 }else{
  const least=d.ride&&d.car?(camMode===2?2.1:4.8):min(camMode===2?1.8:3.3,arm);
  for(let q=least;q<arm;q+=.26)if(blocked(d.x+sx+dx*q,d.z+sz+dz*q,.16,true)){dist=max(least,q-.12);break}
 }
 const desiredX=d.x+sx+dist*dx,desiredZ=d.z+sz+dist*dz;
 camera.x=mix(camera.x,desiredX,alpha);camera.z=mix(camera.z,desiredZ,alpha);
 camera.y=mix(camera.y,clamp(t+dist*sin(pitch)+cinema*1.5,.4,inside?3.45:6.6),alpha);
 camera.yaw=atan2(d.x+sx-camera.x,d.z+sz-camera.z);
 camera.pitch=atan2(camera.y-t,hypot(camera.x-d.x-sx,camera.z-d.z-sz))
}
function trafficHit(d,cx,cz,r){
 if(inside)return false;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i],k=c.kind,cw=c.bike?.34:k==='auto'?.74:k==='suv'||k==='pickup'?1.04:k==='sports'?1.06:.92,cl=c.bike?.92:k==='auto'?1.16:k==='pickup'?2.44:k==='suv'?2.30:k==='sedan'||k==='taxi'||k==='sports'?2.26:1.92;
  const dx1=cx-c.x,dz1=cz-c.z,lim=cl+r+.5;
  if(dx1*dx1+dz1*dz1>lim*lim)continue;
  const ca=cos(c.a),sa=sin(c.a);
  const ex1=max(0,abs(dx1*ca-dz1*sa)-cw),ez1=max(0,abs(dx1*sa+dz1*ca)-cl);
  const d1=ex1*ex1+ez1*ez1;
  if(d1<r*r){
   const dx0=d.x-c.x,dz0=d.z-c.z;
   const ex0=max(0,abs(dx0*ca-dz0*sa)-cw),ez0=max(0,abs(dx0*sa+dz0*ca)-cl);
   if(d1<ex0*ex0+ez0*ez0-1e-6)return true
  }
 }
 return false
}
function canStep(d,x,z,r){
 if(blocked(x,z,r)||trafficHit(d,x,z,r))return false;
 const list=inside?heroes:crowd,minR=.21+r,minR2=minR*minR;
 for(let i=0;i<list.length;i++){
  const n=list[i];if(n===d)continue;
  const dx=n.x-x,dz=n.z-z,d2=dx*dx+dz*dz;
  if(d2<minR2){
   const ox=n.x-d.x,oz=n.z-d.z;
   if(ox*ox+oz*oz>d2)return false
  }
 }
 return true
}
function move(dt){
 let d=player;
 let u=+worldKeys.has('KeyD')-worldKeys.has('KeyA')+control.x,v=+worldKeys.has('KeyW')-worldKeys.has('KeyS')+control.z;
 const run=control.run||worldKeys.has('ShiftLeft')||worldKeys.has('ShiftRight');
 const turnKey=+worldKeys.has('ArrowRight')-worldKeys.has('ArrowLeft');
 if(!d.ride)yaw+=turnKey*2.26*dt;
 if(worldKeys.has('ArrowUp'))v=1;if(worldKeys.has('ArrowDown'))v=-1;
 let goalSpeed=0,dir=d.a;
 if(abs(u)+abs(v)>.05||d.y>0||d.ride){d.actEnd=0;d.gesture=0}
 const spd=abs(d.speed);
 if(d.ride){
  const steerIn=clamp(u+turnKey*.85,-1,1);
  const rollFactor=clamp(spd/1.8,0,1);
  const steerRate=mix(1.35,2.45,clamp(spd/4.5,0,1))/(1+max(0,spd-8)*.024);
  if(!autoDrive){
   d.a+=dt*steerIn*steerRate*rollFactor*(d.speed<-.5?-1:1);
   if(abs(d.speed)>.8)yaw=angle(yaw,d.a,1-Math.exp(-dt*(2.6+clamp(spd/14,0,1.8))))
  }
  dir=d.a;
  const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
  const top=vk==='auto'?(run?18:11):vk==='sports'?(run?42:26):vk==='pickup'||vk==='suv'?(run?31:19):d.car?(run?35:21):run?24:14.2;
  goalSpeed=worldKeys.has('Space')?0:v*(v<0?min(5.5,top*.4):top)
 }else if(abs(u)+abs(v)>.06){
  dir=yaw+atan2(u,v);goalSpeed=(run?(S.i===0?8.45:6.32):2.97)*min(1,hypot(u,v))*(inside?.75:1)
 }
 let rate=14;
 if(d.ride){
  const braking=worldKeys.has('Space')||goalSpeed*d.speed<-.5;
  const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
  rate=braking?10.5:abs(goalSpeed)>spd?(vk==='sports'?4.6:d.car?(vk==='auto'?3.8:vk==='suv'||vk==='pickup'?2.9:3.4):4.4):1.9
 }
 d.speed=mix(d.speed,goalSpeed,1-Math.exp(-dt*rate));if(abs(d.speed)<.04)d.speed=0;
 const turnInput=clamp(u+turnKey*.75,-1,1);
 const goalLean=d.ride&&!d.car?turnInput*clamp(abs(d.speed)/8.5,0,1)*.28:0;
 d.lean=mix(d.lean||0,goalLean,1-Math.exp(-dt*9));
 if(!d.ride||autoDrive)d.a=angle(d.a,dir,1-Math.exp(-dt*(d.ride?11:18)));
 const dx=sin(dir)*d.speed*dt,dz=cos(dir)*d.speed*dt,r=d.ride?(d.car?.92:.44):.246;
 let oldX=d.x,oldZ=d.z;
 if(abs(u)+abs(v)+abs(turnKey)>.09)autoDrive=false;
 routeStep(dt);
 if(dx&&canStep(d,d.x+dx,d.z,r))d.x+=dx;
 if(dz&&canStep(d,d.x,d.z+dz,r))d.z+=dz;
 const delta=hypot(d.x-oldX,d.z-oldZ);
 if(!autoDrive)d.p+=delta*(d.ride?3.15:mix(4.25,2.62,clamp((abs(d.speed)-2.9)/2.8,0,1)));
 if(delta<.0001&&goalSpeed!==0&&!d.ride)d.speed=0;
 else if(d.ride&&!autoDrive&&delta<abs(d.speed)*dt*.15&&abs(d.speed)>.15)d.speed*=Math.exp(-dt*12);
 if(d.y>0||d.vy>0){
  d.vy-=10.3*dt;d.y+=d.vy*dt;
  if(d.y<=0){d.y=d.vy=0}
 }
 if(delta>.0001){
  steps+=delta;
  if(!inside){
   let loc='home',near=1e12;
   for(const k in sites){const s=sites[k],bx=s[0]-d.x,bz=s[1]-d.z,b=bx*bx+bz*bz;if(b<near){loc=k;near=b}}
   if(near<400&&!bag().visits[loc]){
    bag().visits[loc]=true;
    if(Object.keys(bag().visits).length%5===0){fund(300);note(person()[0]+' • New area explored +₹300');toast('5 new areas explored! +₹300');save();paint()}
   }
   if(loc!==S.loc){lastLoc=S.loc=loc;paint();record()}
   if(!courier&&goalSite&&hypot(sites[goalSite][0]-d.x,sites[goalSite][1]-d.z)<2.5){toast('Reached '+sectors[goalSite]+'!');goalSite=''}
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
 for(let i=0;i<heroes.length;i++){
  const d=heroes[i];
  if(inside&&d!==player&&!d.sitting){
   const close=hypot(player.x-d.x,player.z-d.z);
   if(close<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*2.55);
   d.wave=d.gesture>clock||close<3.6&&sin(clock*1.3+d.id*2.34)>.78
  }
 }
 if(inside)return;
 for(let i=0;i<crowd.length;i++){
  const d=crowd[i];
  if(d.key){
   const near=hypot(player.x-d.x,player.z-d.z);
   if(near<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*3);
   d.wave=d.gesture>clock||near<4&&sin(clock*1.33+d.id)>.42
  }else if(d!==conversation||!modal.open){
   alongStreet(d,dt,false);if(d.gesture>clock)d.wave=true
  }
 }
 for(let i=0;i<traffic.length;i++)alongStreet(traffic[i],dt,true)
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


let lastDriveKey='',driveHudEl=null;
function updateDriveHUD(){
 let el=driveHudEl;
 if(!el||el.isConnected===false){
  el=$('drivehud');
  if(!el){
   const pad=$('pad');if(!pad)return;
   el=document.createElement('div');el.id='drivehud';el.hidden=true;el.dataset.managed='1';
   pad.appendChild(el);
   if(typeof getComputedStyle==='function'&&getComputedStyle(el).position==='static'){
    Object.assign(el.style,{position:'absolute',left:'50%',bottom:'16px',transform:'translateX(-50%)',display:'flex',alignItems:'center',gap:'10px',padding:'6px 14px',borderRadius:'20px',background:'rgba(12,18,20,.86)',border:'1px solid #fff3',color:'#ffca36',fontSize:'14px',zIndex:'4',whiteSpace:'nowrap',pointerEvents:'auto'});
   }
  }
  driveHudEl=el
 }
 if(inside||!player?.ride){if(!el.hidden)el.hidden=true;return}
 if(el.hidden)el.hidden=false;
 const vType=player.vehicle?vehicleName(player.vehicle):player.car?vehicleName({kind:['suv','sports','sports','sedan'][player.id%4]}):'Scooter';
 const spd=typeof autoDrive!=='undefined'&&autoDrive?74:Math.round(abs(player.speed)*3.6);
 const kmh=num(spd)+' km/h';
 const lText=headlights?'Lights ON':'Lights OFF';
 const key=vType+'|'+kmh+'|'+lText;
 if(key===lastDriveKey)return;
 lastDriveKey=key;
 if(el.dataset.managed==='1'||el.children.length===0){
  el.innerHTML=`<span>${vType}</span><b>${kmh}</b><button type="button" data-act="lights" class="${headlights?'boost':''}">${lText}</button><button type="button" data-act="horn">Horn</button><button type="button" data-act="leave">Exit</button>`
 }else{
  const spdEl=el.querySelector('.speed,b');if(spdEl&&spdEl.textContent!==kmh)spdEl.textContent=kmh;
  const typeEl=el.querySelector('.kind,span');if(typeEl&&typeEl.textContent!==vType)typeEl.textContent=vType;
  const lightBtn=el.querySelector('[data-act="lights"]');
  if(lightBtn){lightBtn.classList.toggle('boost',headlights);if(!lightBtn.querySelector('svg'))lightBtn.textContent=lText}
 }
}

