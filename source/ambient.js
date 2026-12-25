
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
