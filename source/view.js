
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

