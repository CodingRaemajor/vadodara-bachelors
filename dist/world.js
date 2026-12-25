
'use strict';
const areas={
home:['અકોટા',-1070,-720,'આપણો ફ્લૅટ','home'],cha:['ફતેગંજ',444,2599,'ચાની કીટલી','tea'],work:['અલકાપુરી',-655,1083,'ઑફિસ','work'],market:['ખંડેરાવ માર્કેટ',2189,-366,'શાકબજાર','bag'],lake:['સૂરસાગર',2271,35,'તળાવની પાળ','lake'],
palace:['લક્ષ્મી વિલાસ મહેલ',836,-774,'મહેલનો દરવાજો','cam'],mandvi:['માંડવી',3157,19,'માંડવી દરવાજા','cam'],garden:['સયાજી બાગ',867,1384,'બગીચો','run'],station:['વડોદરા જંક્શન',128,1142,'રેલવે સ્ટેશન','bag'],msu:['એમ. એસ. યુનિવર્સિટી',216,1701,'કૅમ્પસ','work'],manjal:['માંજલપુર',890,-2849,'ટિફિન બજાર','food'],
kirti:['કીર્તિ સ્તંભ',1808,-473,'જૂનું શહેર','cam'],gotri:['ગોત્રી',-4250,1580,'તળાવ','lake'],airport:['હરણી વિમાનમથક',3746,3612,'પ્રવેશદ્વાર','bag'],harni:['હરણી',4229,4097,'હરણી તળાવ','lake'],race:['રેસકોર્સ',-1971,947,'દુકાનો','bag'],kareli:['કારેલીબાગ',2252,1979,'રમતગમત','run'],nizam:['નિઝામપુરા',-117,4398,'બસ ડેપો','bag'],gorwa:['ગોરવા',-3237,3930,'કારખાનાં','work'],bhayli:['ભાયલી',-5463,-1050,'ખાણીપીણી','food'],wagh:['વાઘોડિયા ચોકડી',7579,-371,'નાસ્તાની લારીઓ','food'],ajwa:['આજવા ચોકડી',7765,2623,'મુસાફરી','tea'],sama:['સમા',1670,4866,'ચાની લારી','tea'],makar:['મકરપુરા',1710,-5631,'ઔદ્યોગિક વિસ્તાર','work'],vish:['વિશ્વામિત્રી',-114,-1704,'સ્ટેશન','bag'],atl:['અટલાદરા',-2750,-2872,'બજાર','bag'],tand:['તાંદલજા',-3096,-1465,'નાસ્તો','food'],sevasi:['સેવાસી',-6181,2013,'સાંજની મોજ','run'],ellora:['એલોરા પાર્ક',-2333,2086,'ઉદ્યાન','run'],chhani:['છાણી',-1082,6125,'ચાની લારી','tea'],pratap:['પ્રતાપનગર',3570,-1930,'બજાર','bag'],wadi:['વાડી',3706,-274,'ગલીઓ','cam'],vasna:['વાસણા',-3366,374,'કૅફે','tea'],subhan:['સુભાનપુરા',-2484,2215,'બગીચો','run']
};
for(const [k,[n,x,z,label]]of Object.entries(areas))if(!places[k])places[k]=[n,label,n+'માં ફરો અને લોકોને મળો.',50,50];
const vistaKey=k=>['home','lake','cha','market','work'].includes(k)?k:({run:'cricket',cam:'map',tea:'cha',food:'cha',bag:'market',lake:'lake',work:'work'}[areas[k]?.[4]]||'map');
const speechBox=(()=>{
 const voices=[['m3',39,153],['m1',55,162],['m4',63,164],['m2',44,150],['m5',32,141],['f3',55,165],['f2',44,145],['m3',51,168],['m2',32,149],['f4',56,151],['m1',62,159]];
 let ctx,worker,src,session=0,talking=null,last=null,tail=[];
 const synth=window.speechSynthesis;
 function boot(){
  if(!S.sound)return;
  try{
   if(!ctx)ctx=new AudioContext();
   if(ctx.state==='suspended')ctx.resume().catch(()=>{});
   if(!worker&&!native())loadEngine()
  }catch{}
 }
 function loadEngine(){
  worker=new Worker('speech/worker.js');worker.onmessage=play;worker.onerror=unavailable
 }
 function native(){return synth?.getVoices().find(v=>/^gu[-_]|^gu$/i.test(v.lang))}
 function unavailable(){talking=null;toast('અવાજ ઉપલબ્ધ નથી. સંવાદ વાંચી શકો છો.')}
 function indicator(on){document.body.classList.toggle("speaking",on);for(let b of document.querySelectorAll(".replay"))b.title=on?"બોલે છે":"ફરી સાંભળો"}
 function stop(){
  indicator(false);
  session++;tail=[];if(synth)synth.cancel();
  if(src){src.onended=null;try{src.stop()}catch{}src=null}
  talking=null
 }
 function id(who){
  if(typeof who==='number')return who;
  const i=Object.values(locals).findIndex(v=>v[0]===who);
  return i<0?4+(who?.charCodeAt(0)||1)%7:i+4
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
  const [who,line]=last=tail.shift(),t=say(line);
  const [v,p,s]=voices[id(who)%voices.length],n=session;
  const fallback=()=>{if(!worker)loadEngine();worker.postMessage({id:n,t,v,p,s})};
  const voice=native();
  if(voice){
   const utter=new SpeechSynthesisUtterance(t);utter.voice=voice;utter.lang='gu-IN';utter.pitch=.98+(p-50)/90;utter.rate=s/159;
   utter.onstart=()=>{if(n===session){talking=who;indicator(true)}};
   utter.onend=()=>{if(n===session)next()};
   utter.onerror=()=>{if(n===session)fallback()};synth.speak(utter)
  }else fallback()
 }
 function speak(...list){stop();if(!S.sound||!list.length)return;boot();tail=list.filter(l=>l[1]);next()}
 addEventListener('pointerdown',boot,{capture:true,once:true});addEventListener('keydown',boot,{capture:true,once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 return {speak,stop,get speaker(){return talking},repeat(){if(last)speak(last)}}
})();
function ensurePersonal(){
 if(!S.pockets){
  S.pockets=[520,860,640,430].map(x=>Math.floor(S.money*x/2450));
  S.pockets[S.i]+=S.money-S.pockets.reduce((a,b)=>a+b,0)
 }
 if(!S.gear)S.gear=people.map(()=>({items:{},level:1,visits:{},look:0,album:[]}));
 if(!S.social)S.social=people.map(()=>({...S.friends}));
 if(S.sound==null)S.sound=true;
 if(!S.street?.mapVer)delete S.street
}
const pocket=()=>S.pockets[S.i],bag=()=>S.gear[S.i];
ensurePersonal()


const kits=[
 ['કસરતનો સામાન','દોડ','run','કસરતનો વર્ગ લો','ચાલો ભાઈ, છેલ્લી દસ બેઠક મારી સાથે!'],
 ['લૅપટૉપ','કોડ','work','ગ્રાહકની ઍપ સુધારો','વાહ! હવે તો ઍપ ચાલે છે. ગ્રાહકને કહેજો કે આજે બીજા ફેરફાર નહીં થાય!'],
 ['કૅમેરો','ફોટો','cam','અહીંનો ફોટો પાડો','અલ્યા, હવે ખબર પડી કે બરોડાને સંસ્કારી નગરી કેમ કહે છે!'],
 ['રસોઈનો ડબ્બો','રસોઈ','food','ગરમાગરમ ટિફિન વેચો','એક ડબ્બો ઘર માટે રાખ્યો છે. પાર્થે ખાઈ લીધો હોય તો મારી જવાબદારી નહીં!']
];
const shopGoods={water:['લીંબુ શરબત',25,17,6,3,'tea'],thepla:['થેપલાં',60,5,52,4,'food'],chikki:['સિંગની ચીકી',30,9,20,12,'bag']};
function paintPersonal(){
 const k=kits[S.i];
 $('talent').innerHTML=icon(k[2],18)+k[1];$('talent').title=person()[0]+' • મારી વસ્તુઓ';
 $('speaker').innerHTML=icon(S.sound?'volume':'mute',19);$('speaker').title=S.sound?'સંવાદનો અવાજ બંધ કરો':'સંવાદનો અવાજ ચાલુ કરો'
}
function accountLines(){
 return '<div class="splitAccounts">'+people.map(([n],i)=>button(i===S.i?'kit':'send:'+i,face(i)+`<span>${n} · ${cash(S.pockets[i])}<small>${i===S.i?'મારું પાકીટ':'પૈસા મોકલો'}</small></span>`,i===S.i?'mine':'')).join('')+'</div>'
}
function transfer(i,pay=false){
 if(i===S.i)return ledger();
 if(pay){
  const x=Number($('amount').value);
  if(!Number.isSafeInteger(x)||x<=0||x>pocket())return toast('સાચી રકમ નાખો.');
  S.pockets[S.i]-=x;S.pockets[i]+=x;
  note(person()[0]+' પાસેથી '+people[i][0]+'ને '+cash(x)+' મળ્યા');
  save();paint();ledger();toast('પૈસા મોકલાઈ ગયા.');return
 }
 dialog('પૈસા મોકલો',tr(person()[0],cash(pocket()))+tr(people[i][0],cash(S.pockets[i]))+`<label class="amount">કેટલા રૂપિયા?<input id="amount" type="number" min="1" max="${pocket()}" value="${Math.min(100,pocket())}"></label>`+yes('pay:'+i,people[i][0]+'ને મોકલો','wallet')+row('ledger','list','હિસાબ પર પાછા જાઓ'),'તમારી રમતના પૈસા')
}
function kit(){
 const g=bag(),i=S.i,k=kits[i];
 const bites=Object.entries(g.items).filter(([key,n])=>n>0).map(([key,n])=>{
  const [title,cost,energy,fill,fun,ic]=shopGoods[key];return {title:title+' • '+num(n)+' બાકી',energy,fill,fun,ic,useItem:key,min:5,line:'મજા પડી! હવે આગળ ક્યાં જવું છે?'}
 });
 dialog(person()[0],`<div class="bio">${face(i)}<div><b>${person()[1]} • ${cash(pocket())}</b><p>${person()[2]}</p></div></div>`+
 tr('મારી વસ્તુ',k[0])+tr('આવડતનું સ્તર',num(g.level))+tr('કુલ કામ',num(S.jobs[i]))+tr('ફરેલાં સ્થળો',num(Object.keys(g.visits).length)+' / '+num(Object.keys(areas).length))+
 yes('ability',k[3],k[2])+row('tint','user','કપડાં બદલો','રંગ '+num(g.look+1)+' / ૪')+
 row('ledger','wallet','પાકીટ અને લેવડદેવડ')+row('garage','star',g.car?'કાર ચલાવો અથવા ઊતરો':'કારની ચાવી ખરીદો',g.car?'તમારી પોતાની કાર':'₹૩૫૦ • ફક્ત આ પાત્ર માટે')+(i===2?row('album','cam','મારી તસવીરો',num(g.album.length)):'')+row('shop','bag','નાસ્તો ખરીદો','ખરીદેલો નાસ્તો અહીંથી વાપરો')+pick(bites),'મારી વસ્તુઓ')
}
function album(){
 dialog('મારી તસવીરો',bag().album.map(([name,day,img])=>`<figure><img width="100%" src="${img}"><figcaption>${name} • દિવસ ${num(day)}</figcaption></figure>`).join('')||'<p>કૅમેરો ખોલીને શહેરની તસવીર પાડો.</p>',person()[0])
}
function personalStore(){
 const list=Object.entries(shopGoods).map(([key,[title,cost,energy,fill,fun,ic]])=>({title,cost,ic,item:key,min:5,line:'થેલીમાં મૂકી દઉં, રસ્તામાં કામ લાગશે.'}));
 dialog('નાસ્તાની દુકાન',tr('પાકીટ',cash(pocket()))+pick(list)+row('kit','bag','થેલી ખોલો'),person()[0])
}
function special(){
 const i=S.i,g=bag(),k=kits[i],area=S.loc;
 const label=areas[area][0],once='own'+i+area;
 if(i===2&&window.city){
  const c=document.createElement('canvas');c.width=400;c.height=Math.round(400*innerHeight/innerWidth);
  c.getContext('2d').drawImage(city.snapshot(),0,0,c.width,c.height);
  g.album.unshift([label,S.day,c.toDataURL('image/webp',.75)]);g.album.length=Math.min(g.album.length,10);save()
 }
 const a={title:k[3],game:['beat','code','photo','cook'][i],ic:k[2],pay:[455,750,485,570][i]+Math.min(300,(g.level-1)*35),use:[12,16,6,10][i],min:[35,65,20,45][i],once,line:k[4],special:true,visit:area,food:i===3?-1:0,fun:6};
 dialog(k[0],`<p>${i===2?'તસવીર ફોનમાં સચવાઈ. ':''}દરેક વિસ્તારમાં રોજ એક વાર આ કામથી કમાઈ શકો છો.</p>`+pick([a])+(i===2?row('album','cam','તસવીરો જુઓ'):'')+row('kit','bag','મારી વસ્તુઓ'),person()[0]+' • '+label)
}
function localActions(k){
 const [n,x,z,venue,ic]=areas[k];
 const [what,gameType,earn,replyText]=({
  run:['મિત્રો સાથે કસરત કરો','beat',230,'થાકી ગયો પણ મન એકદમ હળવું થઈ ગયું!'],
  bag:['દુકાનમાં માલ ગોઠવો','code',440,'પીઠ તૂટી ગઈ. હવે ચા પીવા જઈએ!'],
  food:['લારી પર ભજીયાં તળો','cook',370,'ગરમ ભજીયાં સાથે મરચાં કોણ લાવ્યું?'],
  tea:['કીટલી પર ચા વહેંચો','cook',320,'આપણી ચાનો તો આખો વિસ્તાર ચાહક છે!'],
  lake:['તળાવના ફોટા વેચો','photo',440,'વાહ! પાણીમાં રંગો જુઓ તો ખરા.'],
  work:['હિસાબની ફાઇલ ગોઠવો','code',550,'આજે તો બૉસ પણ હસી પડ્યા.'],
  cam:['પ્રવાસીઓને ફોટા પાડી આપો','photo',430,'ફોટા પડી ગયા. હવે ઘરવાળાને મોકલી દેજો.']
 })[ic]||['દોડવા જાઓ','beat',230,'હવે પાણી લાવ ને ભાઈ!'];
 return [{title:what,game:gameType,visit:k,ic,min:45,pay:earn+(gameType===['beat','code','photo','cook'][S.i]?225:0),use:12,once:'local'+S.i+k,fun:5,line:replyText},
 {title:n+'માં નાસ્તો કરો',ic:'food',min:15,cost:45,fill:42,fun:6,line:'ચાલો, પેટ ભરાઈ ગયું!'},
 {title:'સ્થાનિક લોકો સાથે ગપ્પાં મારો',ic:'chat',min:15,fun:15,tags:['friend'],line:'આવી મજા તો જૂના દોસ્તો સાથે જ આવે.'}]
}
const passerNames=['રીના','દીપક','મનુભાઈ','લતા','વિનય','ચિરાગ','પૂજા','નીલ','રમણકાકા','જાનકી','ધ્રુવ','કલ્પેશ'];
let encounter;
function streetTalk(d){
 const name=passerNames[d.slot%passerNames.length],k=S.loc,n=areas[k][0];
 const topic=[
 ['એક ફોટો પાડી આપશો? આખો પરિવાર સાથે છે.','હા, બધાં જરા નજીક આવો.','photo','cam','સરસ! પપ્પાના ચહેરા પર તો પહેલી વાર હાસ્ય આવ્યું.'],
 ['બેટા, ફોનની ભાષા બદલાઈ ગઈ છે. ગુજરાતી કરી આપશો?','આપો, હમણાં જ કરી આપું.','code','phone','હવે બધું વંચાય છે! ભગવાન તારું ભલું કરે.'],
 ['થેલી બહુ ભારે છે. જરા ઊંચકવામાં હાથ આપશો?','આ તો મારી કસરત થઈ જશે.','beat','run','વાહ ભાઈ, તારા બાવડામાં જોર છે હોં!'],
 ['ચાની લારી પર આજે ભીડ છે, થોડો હાથ આપશો?','લાવો, આદુ હું ખાંડી આપું.','cook','tea','ગજબની ચા બનાવી યાર!']
 ][d.slot%4];
 encounter={d,name,k,topic};
 dialog(name,`<p class="quote">“${topic[0]}”</p>`+row('passer:1',topic[3],topic[1],'૨૦ મિ. • ₹૧૮૦ અથવા વધારે')+row('passer:2','chat','અહીં નજીકમાં શું જોવા જેવું છે?','વાત કરો')+row('passer:3','tea','ચાલો, સાથે ચા પીએ.','₹૩૦ • ૧૦ મિ.'),n+' • '+person()[0],'conversation');
 speechBox.speak([name,topic[0]])
}
function passerReply(v){
 const {name,k,topic,d}=encounter;
 const a=v===1?{title:topic[1],answer:topic[1],game:topic[2],ic:topic[3],line:topic[4],pay:topic[2]===['beat','code','photo','cook'][S.i]?350:180,min:20,use:6,once:'street'+S.i+k+d.slot}:v===2?{title:'વિસ્તારની વાતો',answer:'અહીં નજીકમાં શું જોવા જેવું છે?',line:city.nearbyTip(),min:5,fun:6}:{title:'સાથે ચા',answer:'ચાલો, સાથે ચા પીએ.',line:'તમે તો જલસો કરાવી દીધો. બીજી વાર ચા મારી!',cost:30,fill:8,energy:10,min:10};
 choices=[{...a,visit:k,tags:['friend'],speaker:name}];attempt(0)
}


function garage(){
 const gear=bag();
 if(gear.car){
  if(!window.city)return toast('શહેર હજી તૈયાર થઈ રહ્યું છે.');
  if(window.city?.inside())return toast('કાર ચલાવવા બહાર જાઓ.');
  dismiss();return city.invoke('car')
 }
 if(pocket()<350)return toast('તમારા પાકીટમાં ₹૩૫૦ જોઈએ.');
 fund(-350);gear.car=true;note(person()[0]+' • કારની ચાવી ખરીદી −₹૩૫૦');save();paint();kit();toast('કારની ચાવી મળી!')
}


function credits(){
 dialog('નકશો અને અવાજ',`<p>વડોદરાના રસ્તા અને જળાશયો ખુલ્લા નકશાના ડેટા પરથી બનાવ્યા છે. અંતર રમત માટે ટૂંકાવ્યું છે. મકાનો, દુકાનો, પાત્રો અને પ્રવૃત્તિઓમાં કલ્પનાનો ઉપયોગ થયો છે. આ નકશો વાસ્તવિક મુસાફરી માટે નથી.</p>
 <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> • <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank">ODbL 1.0</a><br><a href="roads.js" download>નકશાનો ડેટા</a> • <a href="https://download.openstreetmap.fr/extracts/asia/india/" target="_blank">મૂળ સંગ્રહ</a></p>
 <p>ગુજરાતી સંવાદ માટે ઉપકરણનો અવાજ અથવા સ્થાનિક વાણીયંત્ર વપરાય છે. ઉચ્ચાર બદલાઈ શકે છે. બોલતી વખતે અવાજનું ચિહ્ન લીલું થાય છે.</p>
 <p><a href="speech/README.md" target="_blank">eSpeak NG</a> • <a href="speech/LICENSE" target="_blank">GPL 3.0</a> • <a href="https://github.com/ianmarmour/espeak-ng.js" target="_blank">સ્ત્રોત</a></p>`+row('pause','play','પાછા જાઓ'),'વડોદરા બૅચલર્સ')
}

