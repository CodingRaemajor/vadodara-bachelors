'use strict';
const areas={
home:['Akota',-1070,-720,'Our Flat','home'],cha:['Fatehgunj',444,2599,'Chai Stall','tea'],work:['Alkapuri',-655,1083,'The Office','work'],market:['Khanderao Market',2189,-366,'Sabzi Mandi','bag'],lake:['Sursagar',2271,35,'Lakefront','lake'],
palace:['Laxmi Vilas Palace',836,-774,'Palace Gate','cam'],mandvi:['Mandvi',3157,19,'Mandvi Gate','cam'],garden:['Sayaji Baug',867,1384,'Public Garden','run'],station:['Vadodara Junction',128,1142,'Railway Station','bag'],msu:['M.S. University',216,1701,'Campus','work'],manjal:['Manjalpur',890,-2849,'Tiffin Market','food'],
kirti:['Kirti Stambh',1808,-473,'Old City','cam'],gotri:['Gotri',-4250,1580,'Gotri Lake','lake'],airport:['Harni Airport',3746,3612,'Terminal Gate','bag'],harni:['Harni',4229,4097,'Harni Lake','lake'],race:['Race Course',-1971,947,'Shopping Strip','bag'],kareli:['Karelibaug',2252,1979,'Sports Ground','run'],nizam:['Nizampura',-117,4398,'Bus Depot','bag'],gorwa:['Gorwa',-3237,3930,'Industrial Hub','work'],bhayli:['Bhayli',-5463,-1050,'Food Lane','food'],wagh:['Waghodia Crossroad',7579,-371,'Snack Carts','food'],ajwa:['Ajwa Crossroad',7765,2623,'Highway Stop','tea'],sama:['Sama',1670,4866,'Chai Corner','tea'],makar:['Makarpura',1710,-5631,'Industrial Estate','work'],vish:['Vishwamitri',-114,-1704,'Station','bag'],atl:['Atladara',-2750,-2872,'Bazaar','bag'],tand:['Tandalja',-3096,-1465,'Food Street','food'],sevasi:['Sevasi',-6181,2013,'Evening Hangout','run'],ellora:['Ellora Park',-2333,2086,'Park','run'],chhani:['Chhani',-1082,6125,'Tea Stall','tea'],pratap:['Pratapnagar',3570,-1930,'Market','bag'],wadi:['Wadi',3706,-274,'Old Lanes','cam'],vasna:['Vasna',-3366,374,'Cafe','tea'],subhan:['Subhanpura',-2484,2215,'Park','run']
};
for(const [k,[n,x,z,label]]of Object.entries(areas))if(!places[k])places[k]=[n,label,n+' — explore the streets and meet locals.',50,50];
const vistaKey=k=>['home','lake','cha','market','work'].includes(k)?k:({run:'cricket',cam:'map',tea:'cha',food:'cha',bag:'market',lake:'lake',work:'work'}[areas[k]?.[4]]||'map');
const speechBox=(()=>{
 const voices=[['m3',39,153],['m1',55,162],['m4',63,164],['m2',44,150],['m5',32,141],['f3',55,165],['f2',44,145],['m3',51,168],['m2',32,149],['f4',56,151],['m1',62,159]];
 let ctx,worker,src,session=0,talking=null,last=null,tail=[],waitTimer=0,waitedVoices=false;
 const synth=window.speechSynthesis;
 function boot(){
  if(!S.sound)return;
  try{
   if(!ctx)ctx=new AudioContext();
   if(ctx.state==='suspended')ctx.resume().catch(()=>{});
   if(synth?.getVoices)synth.getVoices();
  }catch{}
 }
 function loadEngine(){
  worker=new Worker('speech/worker.js');worker.onmessage=play;worker.onerror=unavailable
 }
 function isFemale(who){
  if(typeof who==='number')return false;
  const s=String(who||'');
  return ['Nisha','Bhanuben','Meera','Rina','Lata','Pooja','Janki','Mom','Hetalben'].some(n=>s.includes(n))
 }
 function ttsText(line){
  return say(String(line||''))
   .replace(/₹\s*(\d[\d,]*)/g,'$1 rupees')
   .replace(/\s*[•·|—–]+\s*/g,', ')
   .replace(/\s*[→↗]+\s*/g,' to ')
   .replace(/\s*\/\s*/g,', ')
   .replace(/([,;:])\s*\1+/g,'$1')
   .replace(/\s+([,.;:!?])/g,'$1')
   .replace(/\s+/g,' ')
   .trim()
 }
 function native(who){
  const list=(synth?.getVoices?.()||[]).filter(v=>/^en([-_]|$)/i.test(v.lang));
  if(!list.length)return null;
  const fem=isFemale(who);
  const fRe=/female|woman|linda|zira|hazel|susan|aria|jenny|samantha|karen|moira|tessa|veena|heera|neerja|kalpana|lekha|fiona|victoria|catherine|eva|emily|claire/i;
  const mRe=/male|man|david|mark|richard|george|james|guy|ryan|daniel|rishi|ravi|hemant|prabhat|alex|oliver|sean|liam/i;
  const score=v=>{
   const name=(v.name||'').toLowerCase(),lang=(v.lang||'').toLowerCase();
   let sc=0;
   if(/natural|neural|online|google|apple|aria|jenny|guy|samantha|daniel|rishi|neerja|prabhat|heera|ravi/.test(name))sc+=40;
   if(/microsoft|google/.test(name))sc+=15;
   if(/en[-_]in/.test(lang))sc+=24;
   else if(/en[-_](gb|us)/.test(lang))sc+=19;
   else if(/en[-_](ca|au|ie|nz)/.test(lang))sc+=16;
   if(/espeak|compact/.test(name))sc-=35;
   const fMatch=fRe.test(name),mMatch=mRe.test(name);
   if(fem){if(fMatch)sc+=50;else if(mMatch)sc-=50}
   else{if(mMatch)sc+=50;else if(fMatch)sc-=50}
   if(v.localService)sc+=4;
   return sc
  };
  const ranked=list.map(v=>[v,score(v)]).sort((a,b)=>b[1]-a[1]);
  const top=ranked[0][1];
  const pool=ranked.filter(([,s])=>s>=top-12).map(([v])=>v);
  return pool[id(who)%pool.length]
 }
 function unavailable(){talking=null;toast('Voice unavailable. You can read the dialogue.')}
 function indicator(on){document.body.classList.toggle("speaking",on);for(let b of document.querySelectorAll(".replay"))b.title=on?"Speaking":"Replay"}
 function stop(){
  indicator(false);
  clearTimeout(waitTimer);waitTimer=0;
  session++;tail=[];if(synth)synth.cancel();
  if(src){src.onended=null;try{src.stop()}catch{}src=null}
  talking=null
 }
 function id(who){
  if(typeof who==='number')return who;
  const i=Object.values(locals).findIndex(v=>v[0]===who);
  if(i>=0)return i+4;
  let h=0;const str=String(who||'');
  for(let j=0;j<str.length;j++)h=(h*31+str.charCodeAt(j))>>>0;
  return 4+(h%17)
 }
 async function play(e){
  const {id:n,data,error}=e.data;
  if(error&&n==null)return unavailable();
  if(n!==session)return;
  if(error)return unavailable();
  try{
   const clip=await ctx.decodeAudioData(data);if(n!==session)return;
   const sound=ctx.createBufferSource();src=sound;sound.buffer=clip;sound.connect(ctx.destination);
   sound.onended=()=>{if(n===session)next()};talking=last[0];sound.start();indicator(true);
  }catch{unavailable()}
 }
 function next(){
  talking=null;indicator(false);if(!tail.length)return;
  const n=session;
  if(synth&&!synth.getVoices?.().length&&!waitedVoices){
   waitedVoices=true;
   clearTimeout(waitTimer);
   waitTimer=setTimeout(()=>{waitTimer=0;if(n===session)next()},220);
   return
  }
  const [who,line]=last=tail.shift(),t=ttsText(line);
  if(!t)return next();
  const [v,p,s]=voices[id(who)%voices.length];
  const fallback=()=>{if(!worker)loadEngine();worker.postMessage({id:n,t,v,p,s})};
  const voice=native(who);
  if(voice){
   const utter=new SpeechSynthesisUtterance(t);utter.voice=voice;utter.lang=voice.lang||'en-US';
   utter.pitch=Math.max(.88,Math.min(1.16,(isFemale(who)?1.06:.97)+((p-50)/140)));
   utter.rate=Math.max(.93,Math.min(1.09,s/156));
   utter.onstart=()=>{if(n===session){talking=who;indicator(true)}};
   utter.onend=()=>{if(n===session)next()};
   utter.onerror=()=>{if(n===session)fallback()};synth.speak(utter)
  }else fallback()
 }
 if(synth?.addEventListener)synth.addEventListener('voiceschanged',()=>{
  waitedVoices=true;
  if(waitTimer){clearTimeout(waitTimer);waitTimer=0;next()}
 });
 function speak(...list){stop();if(!S.sound||!list.length)return;boot();tail=list.filter(l=>l[1]);next()}
 addEventListener('pointerdown',boot,{capture:true,once:true});addEventListener('keydown',boot,{capture:true,once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 return {speak,stop,get speaker(){return talking},repeat(){if(last)speak(last)}}
})();
function ensurePersonal(){
 if(!Number.isInteger(S.i)||S.i<0||S.i>3)S.i=1;
 if(!(S.day>=1))S.day=1;
 if(!Number.isFinite(S.t))S.t=480;
 if(!places[S.loc])S.loc='home';
 if(!S.tags||typeof S.tags!=='object')S.tags={};
 if(!Array.isArray(S.worked)||S.worked.length!==4)S.worked=[0,0,0,0];
 if(!Array.isArray(S.jobs)||S.jobs.length!==4)S.jobs=[0,0,0,0];
 if(!Array.isArray(S.history))S.history=[];
 if(!Array.isArray(S.pockets)||S.pockets.length!==4){
  const total=Math.max(0,Number(S.money)||0);
  S.money=total;
  S.pockets=[520,860,640,430].map(x=>Math.floor(total*x/2450));
  S.pockets[S.i]+=total-S.pockets.reduce((a,b)=>a+b,0)
 }
 if(!Array.isArray(S.gear)||S.gear.length!==people.length)S.gear=people.map(()=>({items:{},level:1,visits:{},look:0,album:[],heritage:false}));
 else S.gear=S.gear.map(g=>({items:g?.items||{},level:g?.level??1,visits:g?.visits||{},look:g?.look??0,album:Array.isArray(g?.album)?g.album:[],car:!!g?.car,heritage:!!g?.heritage}));
 if(!Array.isArray(S.social)||S.social.length!==people.length)S.social=people.map(()=>({...S.friends}));
 if(S.sound==null)S.sound=true;
 if(!['ultra','balanced','fast'].includes(S.gfx))S.gfx='ultra';
 if(!S.street?.mapVer)delete S.street
}
const pocket=()=>S.pockets[S.i],bag=()=>S.gear[S.i];
ensurePersonal()


const kits=[
 ['Gym Gear','Train','run','Lead a fitness session','Come on bro, last ten squats with me!'],
 ['Laptop','Code','work','Fix the client app','Nice! The app builds clean now. Tell the client no more last-minute changes today!'],
 ['Camera','Photo','cam','Snap this spot','Now you see why they call Vadodara the Sanskari Nagari!'],
 ['Tiffin Box','Cook','food','Sell hot tiffin boxes','Kept one box for the flat. If Parth ate it, not my problem!']
];
const shopGoods={water:['Lemon Sharbat',25,17,6,3,'tea'],thepla:['Thepla',60,5,52,4,'food'],chikki:['Peanut Chikki',30,9,20,12,'bag']};
const personalCache={t:'',s:''};
function paintPersonal(){
 const k=kits[S.i];
 const tHTML=icon(k[2],18)+k[1],tTitle=person()[0]+' • My Gear';
 const sHTML=icon(S.sound?'volume':'mute',19),sTitle=S.sound?'Mute dialogue voice':'Unmute dialogue voice';
 const tel=$('talent'),spk=$('speaker');
 if(tel){if(personalCache.t!==tHTML){personalCache.t=tHTML;tel.innerHTML=tHTML}if(tel.title!==tTitle)tel.title=tTitle}
 if(spk){if(personalCache.s!==sHTML){personalCache.s=sHTML;spk.innerHTML=sHTML}if(spk.title!==sTitle)spk.title=sTitle}
}
function accountLines(){
 return '<div class="splitAccounts">'+people.map(([n],i)=>button(i===S.i?'kit':'send:'+i,face(i)+`<span>${n} · ${cash(S.pockets[i])}<small>${i===S.i?'My Pocket':'Send Cash'}</small></span>`,i===S.i?'mine':'')).join('')+'</div>'
}
function transfer(i,pay=false){
 if(!Number.isInteger(i)||i<0||i>=people.length)return ledger();
 if(i===S.i)return ledger();
 if(pay){
  if(pocket()<=0)return toast('No cash in your pocket.');
  const inp=$('amount');
  if(!inp)return ledger();
  const raw=String(inp.value??'').trim();
  const x=raw?Number(raw):NaN;
  if(!Number.isSafeInteger(x)||x<=0)return toast('Enter a valid whole amount.');
  if(x>pocket())return toast('Not enough cash in your pocket.');
  S.pockets[S.i]-=x;S.pockets[i]+=x;
  note(person()[0]+' sent '+cash(x)+' to '+people[i][0]);
  save();paint();ledger();toast('Transfer sent!');return
 }
 const avail=pocket();
 const form=avail>0
  ?`<label class="amount">How much (₹)?<input id="amount" type="number" inputmode="numeric" step="1" min="1" max="${avail}" value="${Math.min(100,avail)}"></label>`+yes('pay:'+i,'Send to '+people[i][0],'wallet')
  :`<p>You have no cash in your pocket to send right now.</p>`;
 dialog('Send Money',tr(person()[0],cash(avail))+tr(people[i][0],cash(S.pockets[i]))+form+row('ledger','list','Back to Ledger'),'Your game money')
}
function kit(){
 const g=bag(),i=S.i,k=kits[i],h=heritageProgress(i);
 const bites=Object.entries(g.items).filter(([key,n])=>n>0&&shopGoods[key]).map(([key,n])=>{
  const [title,cost,energy,fill,fun,ic]=shopGoods[key];return {title:title+' • '+num(n)+' left',energy,fill,fun,ic,useItem:key,min:5,line:'Hit the spot! Where are we headed next?'}
 });
 const heritageChips=heritageSites.map(id=>`<span class="chip${g.visits[id]?' hit':''}">${g.visits[id]?icon('tick',14):icon('pin',14)}${areas[id][0]}</span>`).join('');
 dialog(person()[0],`<div class="bio">${face(i)}<div><b>${person()[1]} • ${cash(pocket())}</b><p>${person()[2]}</p></div></div>`+
 tr('Special Gear',k[0])+tr('Skill Level',num(g.level))+tr('Total Jobs',num(S.jobs[i]))+tr('Areas Visited',num(Object.keys(g.visits).length)+' / '+num(Object.keys(areas).length))+
 tr('Sanskari Nagari Heritage Tour',num(h.count)+' / '+num(h.total)+(h.done?' • Complete! (+₹500)':''))+bar(h.count/h.total*100,h.done?'#6aeda4':'var(--gold)')+`<div class="chips heritageChips">${heritageChips}</div>`+
 yes('ability',k[3],k[2])+row('tint','user','Change Outfit','Style '+num(g.look+1)+' / 4')+
 row('ledger','wallet','Wallet & Transfers')+row('garage','star',g.car?'Drive or Exit Car':'Buy Car Keys',g.car?'Your personal car':'₹350 • For this character only')+(i===2?row('album','cam','My Photos',num(g.album.length)):'')+row('shop','bag','Snack Shop','Use bought snacks here')+pick(bites),'My Gear')
}
function album(){
 dialog('My Photos',bag().album.map(([name,day,img])=>`<figure><img width="100%" src="${img}"><figcaption>${name} • Day ${num(day)}</figcaption></figure>`).join('')||'<p>Use your camera gear to capture snapshots across Vadodara.</p>',person()[0])
}
function personalStore(){
 const list=Object.entries(shopGoods).map(([key,[title,cost,energy,fill,fun,ic]])=>({title,cost,ic,item:key,min:5,line:'Stashed in my bag—great fuel for the road.'}));
 dialog('Snack Shop',tr('Pocket',cash(pocket()))+pick(list)+row('kit','bag','Open Gear'),person()[0])
}
function special(){
 const i=S.i,g=bag(),k=kits[i],area=areas[S.loc]?S.loc:'home';
 const label=areas[area][0],once='own'+i+area;
 if(i===2&&window.city){
  try{
   const c=document.createElement('canvas');c.width=400;c.height=Math.max(1,Math.round(400*innerHeight/Math.max(1,innerWidth)));
   c.getContext('2d').drawImage(window.city.snapshot(),0,0,c.width,c.height);
   g.album.unshift([label,S.day,c.toDataURL('image/webp',.75)]);g.album.length=Math.min(g.album.length,10);save()
  }catch{}
 }
 const a={title:k[3],game:['beat','code','photo','cook'][i],ic:k[2],pay:[455,750,485,570][i]+Math.min(300,(g.level-1)*35),use:[12,16,6,10][i],min:[35,65,20,45][i],once,line:k[4],special:true,visit:area,food:i===3?-1:0,fun:6};
 dialog(k[0],`<p>${i===2?'Snapshot saved to your phone gallery. ':''}You can use your signature skill once per day in each neighbourhood.</p>`+pick([a])+(i===2?row('album','cam','View Photos'):'')+row('kit','bag','My Gear'),person()[0]+' • '+label)
}
function localActions(k){
 const [n,x,z,venue,ic]=areas[k]||areas.home;
 if(k==='palace')return [
  {title:'Photograph the palace arches & domes',game:'photo',visit:k,ic:'cam',min:45,pay:520+(S.i===2?240:0),use:10,once:'local'+S.i+k,fun:10,line:'Indo-Saracenic grandeur at its finest! These frames belong in an exhibition.'},
  {title:'Tour the palace museum & durbar hall',ic:'star',visit:k,min:30,cost:60,fun:22,line:'Sayajirao Gaekwad\'s patronage of art still leaves you speechless!'},
  {title:'Chat with a heritage guide at the gate',ic:'chat',visit:k,min:15,fun:15,tags:['friend'],line:'Four times the size of Buckingham Palace—right here in Vadodara!'}
 ];
 if(k==='mandvi')return [
  {title:'Shoot tourist portraits by Mandvi Gate',game:'photo',visit:k,ic:'cam',min:40,pay:460+(S.i===2?225:0),use:10,once:'local'+S.i+k,fun:7,line:'Framed under all four arches—Old Baroda radiates timeless energy!'},
  {title:'Grab hot kachori & chilled lassi in the lane',ic:'food',visit:k,min:15,cost:50,fill:48,fun:10,line:'Crispy kachori and sweet lassi—that\'s an instant mood booster!'},
  {title:'Soak in Old City stories under the clock tower',ic:'chat',visit:k,min:15,fun:16,tags:['friend'],line:'The hustle around Mandvi market never slows down for a second.'}
 ];
 if(k==='garden')return [
  {title:'Host a morning workout in Sayaji Baug',game:'beat',visit:k,ic:'run',min:45,pay:420+(S.i===0?250:0),use:12,once:'local'+S.i+k,fun:10,line:'Training under the banyan shade got everyone pumped up!'},
  {title:'Stroll through Kamati Baug & Baroda Museum',ic:'star',visit:k,min:30,cost:25,energy:12,fun:24,line:'Sayaji Baug is the green lungs of Vadodara—instant stress relief!'},
  {title:'Enjoy roasted corn & lemon sharbat by the gate',ic:'tea',visit:k,min:15,cost:35,fill:30,energy:14,fun:8,line:'Spiced masala bhutta under lush trees never gets old!'}
 ];
 if(k==='msu')return [
  {title:'Assist a coding workshop at Tech Faculty',game:'code',visit:k,ic:'work',min:50,pay:560+(S.i===1?240:0),use:12,once:'local'+S.i+k,fun:6,line:'The energy at M.S. University makes you want to ship a startup tonight!'},
  {title:'Hang out by the iconic Arts Faculty dome',ic:'cam',visit:k,min:20,energy:8,fun:18,line:'That red-brick dome and campus breeze—pure college nostalgia!'},
  {title:'Grab samosas and cutting chai at the canteen',ic:'tea',visit:k,min:15,cost:40,fill:38,energy:12,fun:9,line:'Cheap, piping hot canteen snacks—fueling every student in town!'}
 ];
 if(k==='kirti')return [
  {title:'Capture Kirti Stambh & Rajmahal Road shots',game:'photo',visit:k,ic:'cam',min:40,pay:470+(S.i===2?230:0),use:10,once:'local'+S.i+k,fun:8,line:'Sunlight hitting the white marble pillars looks like a cinema still!'},
  {title:'Read the monument\'s carvings & history',ic:'star',visit:k,min:20,fun:18,line:'A proud reminder of Vadodara\'s golden civic heritage.'},
  {title:'Eat kanda poha & jalebi near Kirti Chowk',ic:'food',visit:k,min:15,cost:40,fill:44,fun:7,line:'A Baroda morning isn\'t official without sev poha and crispy jalebi!'}
 ];
 if(k==='station'){
  const autoFare=actions().home.find(a=>a.pickupKey==='station');
  return [
   ...(autoFare?[autoFare]:[]),
   {title:'Serve hot chai & snacks outside the station',game:'cook',visit:k,ic:'tea',min:45,pay:410+(S.i===3?225:0),use:11,once:'local'+S.i+k,fun:5,line:'Served piping hot chai before the express pulled out—passengers blessed us!'},
   {title:'Grab sev khamani and masala chai at Junction',ic:'food',visit:k,min:15,cost:45,fill:45,energy:10,fun:8,line:'The buzz outside Vadodara Junction never sleeps, day or night!'},
   {title:'Swap shortcut stories with auto drivers',ic:'chat',visit:k,min:15,fun:14,tags:['friend'],line:'Only Vadodara auto drivers know every back-lane shortcut in town!'}
  ]
 }
 const [what,gameType,earn,replyText]=({
  run:['Work out with locals','beat',230,'Exhausted, yet my head feels ten times lighter!'],
  bag:['Organize shop inventory','code',440,'Back is aching—definitely earned a chai break!'],
  food:['Fry hot bhajiya at the cart','cook',370,'Who grabbed the green chillies for these crispy bhajiyas?'],
  tea:['Serve chai at the corner stall','cook',320,'The whole neighbourhood swears by our masala chai!'],
  lake:['Sell lakeside prints','photo',440,'Whoa, look at those reflections across the water!'],
  work:['Sort client account files','code',550,'Even the boss cracked a smile today.'],
  cam:['Snap photos for visitors','photo',430,'Shots are in the bag—time to send them home!']
 })[ic]||['Go for a sprint','beat',230,'Somebody pass the water bottle, bro!'];
 return [{title:what,game:gameType,visit:k,ic,min:45,pay:earn+(gameType===['beat','code','photo','cook'][S.i]?225:0),use:12,once:'local'+S.i+k,fun:5,line:replyText},
 {title:'Grab a quick bite in '+n,ic:'food',min:15,cost:45,fill:42,fun:6,line:'Stomach\'s happy—ready to roll again!'},
 {title:'Chat with locals nearby',ic:'chat',min:15,fun:15,tags:['friend'],line:'Nothing beats swapping stories with old friends around town.'}]
}
const passerNames=['Rina','Deepak','Manubhai','Lata','Vinay','Chirag','Pooja','Neil','Raman Kaka','Janki','Dhruv','Kalpesh'];
let encounter;
function streetTalk(d){
 const name=passerNames[d.slot%passerNames.length],k=S.loc,n=areas[k]?.[0]||places[k]?.[0]||'Vadodara';
 const topic=[
 ['Could you take a family photo for us? Everyone\'s finally together.','Sure, everyone squeeze in closer!','photo','cam','Awesome! First time Dad actually smiled for a photo.'],
 ['Beta, my phone menu switched languages. Could you fix the settings?','Hand it over—sorted in a jiffy.','code','phone','I can read everything again! Bless you!'],
 ['This grocery bag is way too heavy. Mind lending a hand?','Easy—counts as my arm workout for today!','beat','run','Whoa, you\'ve got serious strength, bro!'],
 ['Chai stall is swamped today—can you jump in for a few minutes?','Pass the ginger, I\'ll crush it fresh!','cook','tea','Unreal chai skills, my friend!']
 ][d.slot%4];
 encounter={d,name,k,topic};
 dialog(name,`<p class="quote">“${topic[0]}”</p>`+row('passer:1',topic[3],topic[1],'20 min • ₹180 or more')+row('passer:2','chat','Anything worth seeing nearby?','Ask around')+row('passer:3','tea','Let\'s grab chai together.','₹30 • 10 min'),n+' • '+person()[0],'conversation');
 speechBox.speak([name,topic[0]])
}
function passerReply(v){
 if(!encounter)return;
 const {name,k,topic,d}=encounter;
 const a=v===1?{title:topic[1],answer:topic[1],game:topic[2],ic:topic[3],line:topic[4],pay:topic[2]===['beat','code','photo','cook'][S.i]?350:180,min:20,use:6,once:'street'+S.i+k+d.slot}:v===2?{title:'Local tips',answer:'Anything worth seeing nearby?',line:window.city?.nearbyTip?.()||'Great spots right around the corner—check the map!',min:5,fun:6}:{title:'Chai break',answer:'Let\'s grab chai together.',line:'You made my day! Next round of chai is on me!',cost:30,fill:8,energy:10,min:10};
 choices=[{...a,visit:k,tags:['friend'],speaker:name}];attempt(0)
}


function garage(){
 const gear=bag();
 if(gear.car){
  if(!window.city)return toast('City is still loading.');
  if(window.city?.inside())return toast('Step outside the flat to drive your car.');
  dismiss();return window.city.invoke('car')
 }
 if(pocket()<350)return toast('You need ₹350 in your pocket.');
 fund(-350);gear.car=true;note(person()[0]+' • Bought car keys −₹350');save();paint();kit();toast('Car keys unlocked!')
}


function credits(){
 dialog('Map & Voice Credits',`<p>Vadodara\'s roads and waterways are built from open map data, scaled down for snappy gameplay. Buildings, shops, characters, and missions are stylized works of fiction—not intended for real-world navigation.</p>
 <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> • <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank">ODbL 1.0</a><br><a href="roads.js" download>Map data</a> • <a href="https://download.openstreetmap.fr/extracts/asia/india/" target="_blank">Source archive</a></p>
 <p>English dialogue uses your browser\'s built-in natural voices when available, with local speech synthesis as fallback. The audio badge glows green while speaking.</p>
 <p><a href="speech/README.md" target="_blank">eSpeak NG</a> • <a href="speech/LICENSE" target="_blank">GPL 3.0</a> • <a href="https://github.com/ianmarmour/espeak-ng.js" target="_blank">Source</a></p>`+row('pause','play','Back to Pause'),'Vadodara Bachelors')
}
