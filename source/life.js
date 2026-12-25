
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

