
'use strict';
const $=id=>document.getElementById(id), modal=$('overlay'),music=$('music');
const button=(cmd,content,cls='',label='')=>`<button class="${cls}" data-go="${cmd}" ${label?`aria-label="${label}" title="${label}"`:''}>${content}</button>`;
const chip=(ic,t)=>`<span class="chip">${icon(ic,17)}${t}</span>`;
const tr=(n,v)=>`<div class="line"><span>${n}</span><b>${v}</b></div>`;
const bar=(v,c='var(--gold)')=>`<span class="bar"><i style="width:${clip(v)}%;background:${c}"></i></span>`;
const face=i=>`<i class="face f${i}"></i>`;
const row=(cmd,ic,t,hint='',cls='')=>button(cmd,`${icon(ic,23)}<span>${t}${hint?`<small>${hint}</small>`:''}</span>`,'row '+cls);
const yes=(cmd,t,ic='tick')=>button(cmd,icon(ic)+t,'yes');
const placename=k=>places[k][0]+' • '+places[k][1];
const placeImg=()=>S.loc!=='home'?vistaKey(S.loc):S.t>=1110?'night':S.clean>=65?'tidy':'home';
let current='',pane='',toastT,sayT,game=null,folded=matchMedia('(max-width:680px), (max-height:450px)').matches;
function toast(t){if(modal.open){
 let msg=modal.querySelector('.notice');
 if(!msg){msg=document.createElement('div');msg.className='notice';modal.querySelector('header').append(msg)}
 msg.textContent=t;clearTimeout(toastT);toastT=setTimeout(()=>msg.remove(),2800);return
 }
 $('toast').textContent=t;$('toast').className='visible';clearTimeout(toastT);toastT=setTimeout(()=>$('toast').className='',3100)}
function voice(who,t,lead=null){
 speechBox.speak(...(lead?[lead]:[]),[who,t]);
 $('saying').innerHTML=(typeof who==='number'?face(who):'')+`<div><b>${typeof who==='number'?people[who][0]:who}</b><span>${say(t)}</span></div>`;
 $('saying').className='visible';clearTimeout(sayT);sayT=setTimeout(()=>$('saying').className='',4900)
}
function dialog(title,body,sub='',cls=''){
 speechBox.stop();
 $('saying').className='';$('toast').className='';
 pane=cls;game=null;
 modal.className=cls;
 modal.innerHTML=`<header><div>${sub?`<div class="over">${sub}</div>`:''}<h2 id="caption">${title}${cls==='conversation'?button('repeat',icon('volume',18),'replay','ફરી સાંભળો'):''}</h2></div>${S.ended?'':button('close',icon('close'),'round','બંધ કરો')}</header><article>${body}</article>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function dismiss(){if(S.ended)return;speechBox.stop();game=null;pane='';modal.close()}
function musicState(){
 music.volume=.35;
 if(S.music)music.play().catch(()=>{});else music.pause();
}
function paint(){
 ensurePersonal();paintPersonal();
 let src=placeImg();
 if(current!==src){
 current=src;const pic=`url("art/${src}.webp")`;
 $('photo').style.backgroundImage=$('back').style.backgroundImage=pic;
 $('photo').animate([{opacity:.45},{opacity:1}],{duration:500});
 }
 $('game').className=(S.t>=1110&&src!=='night'?'late':S.t>=960&&S.t<1110?'eve':'')+(S.loc==='home'?' inside':'');
 $('clock').innerHTML=button('sleep',icon(S.t>=1110?'moon':'sun',23)+`<span>${S.free?'મુક્ત ભ્રમણ':days[dow()]}<em>•</em>${time(S.t)}</span>`,'clockpart','આજનો હિસાબ')+button('map',icon('pin',19)+`<span>${placename(S.loc)}</span>`,'clockpart','વડોદરાનો નકશો');
 $('utility').innerHTML=button('ledger',icon('wallet',21)+cash(pocket()),'wallet',person()[0]+'નું પાકીટ')+button('music',icon(S.music?'volume':'mute'),'round',S.music?'સંગીત બંધ કરો':'સંગીત ચાલુ કરો')+button('pause',icon('pause'),'round','વિરામ');
 $('goals').className=folded?'fold':'';
 $('goals').innerHTML=button('fold',icon('list',21)+'આજનાં કામ'+`<small>${num(count())}/૩</small>`+icon('down',16),'goalhead')+`<div class="taskbody">${todays().map(k=>button('goal:'+k,`<i>${done(k)?icon('tick',13):''}</i>${goals[k][0]}`,'goal '+(done(k)?'done':''))).join('')}</div>`;
 $('players').innerHTML=people.map(([n],i)=>button('switch:'+i,face(i)+`<small>${num(i+1)}</small><b>${n}</b>`,'player '+(i===S.i?'chosen':''),n+' • '+people[i][1])).join('');
 $('vitals').innerHTML=button('profile',details(),'bars','પાત્રની વિગતો');
 $('controls').innerHTML=button('phone',icon('phone',26)+(S.news?'<i></i>':''),'mobile round','ફોન')+button('actions',icon('grid',21)+'પ્રવૃત્તિઓ','acts')+button('map',`<div style="background-position:${places[S.loc][3]}% ${places[S.loc][4]}%"></div>${icon('pin',31)}<b>નકશો</b>`,'minimap','શહેરનો નકશો');
 placeTags();window.city?.sync()
}
function details(i=S.i){return [['bolt','શક્તિ','#ffc53e'],['food','પેટ','#71eaa0'],['mood','મિજાજ','#62cffb']].map(([ic,t,c],k)=>`<span class="stat" style="color:${c}">${icon(ic,19)}<span>${t}</span>${bar(S.men[i][k],c)}<strong>${num(S.men[i][k])}</strong></span>`).join('')}
function placeTags(){
 const w=innerWidth,h=innerHeight,port=w/h<1.04;
 let width=Math.min(Math.max(w,h*1.73),w*1.045),height=Math.max(Math.min(h,width/1.68),width/1.78);
 if(port){width=w*1.17;height=width/1.62}
 if(w/h>1.95)height=w/1.96;
 const top=port?(h-height)*(h<650?.49:.43):(h-height)*(height>h?.27:.42);
 $('viewport').className=height<h-2?'fitted':'';
 const left=(w-width)/2;
 Object.assign($('scene').style,{width:width+'px',height:height+'px',top:top+'px',left:left+'px'});
 const mark=(x,y,label,cmd,on=false)=>{let where=top+height*y/100;
 where=Math.min(h-(port?160:94),Math.max(where,port?104:h<540?80:110));
 return `<button class="tag ${on?'on':''}" style="left:${left+width*x/100}px;top:${where}px" data-go="${cmd}">${on?icon('user',15):icon('chat',16)}${label}</button>`};
 let ht='';
 if(S.loc==='home'){
 let points=[[23.4,27.2],[42.6,29.4],[55.1,18.1],[76.8,26.9]];
 ht=points.map(([x,y],i)=>mark(x,y,people[i][0],'talk:'+i,i===S.i)).join('');
 }else ht=Object.entries(locals).filter(([k,n])=>n[1]===S.loc).map(([k,n])=>mark(n[2],n[3],n[0],'npc:'+k)).join('');
 $('hot').innerHTML=ht
}
const quips=[
 ['ચા ઠંડી થઈ જશે. પહેલાં બે ઘૂંટ મારવા દે.','આજે ક્રિકેટમાં છગ્ગો મારીશ. બારીના પૈસા કોણ આપશે?','હેલ્મેટ લાવ, અડધું શહેર ફરી આવીએ!'],
 ['સોફા પરની જગ્યા મારી. પગાર આવે ત્યાં સુધી એ જ મારી ઑફિસ છે.','નવા ગ્રાહકને સસ્તું, સરસ ને આજે જ જોઈએ છે!','ફતેગંજ જવું છે. ચા પીધા વગર મગજ ચાલતું નથી.'],
 ['સૂરસાગર જઈએ? આ તડકામાં સરસ ફોટા આવશે.','કૅમેરા સામે હસો ને ભાઈ, ભાડું આજે થોડું ભરવાનું છે!','તૈયાર થાઓ! આજે સાંજે ગરબા પાક્કા.'],
 ['તપેલી ચોખ્ખી રાખશો તો કાલે થેપલાં બનાવી આપીશ.','માસી પાસેથી શાક લઈ આવીએ?','એ લોડા, ખાલી ડબ્બો પાછો ફ્રિજમાં શેનો મૂકે છે?']
];
function switchTo(i){
 if(i===S.i){profile();return}
 S.i=i;save();dismiss();paint();voice(i,S.t<600&&S.day===1?person()[4]:stats()[1]<20?'પહેલાં કંઈક ખાવાનું લાવ ભાઈ!':stats()[0]<25?'આજે તો શક્તિ જ નથી. પાંચ મિનિટ સૂવા દે.':quips[i][(S.day+Math.floor(S.t/60)+S.worked[i])%3])
}
function profile(i=S.i){
 if(i===S.i)return kit();
 const p=people[i];dialog(p[0],`<div class="bio">${face(i)}<div><b>${p[1]}</b><p>${p[2]}</p></div></div><div class="bars">${details(i)}</div>`+tr('કુલ કમાણીનાં કામ',num(S.jobs[i]))+tr('દરેક કામ પર અનુભવનું વધારાનું વળતર',cash(Math.min(200,Math.floor(S.jobs[i]/3)*50)))+yes(i===S.i?'actions':'switch:'+i,i===S.i?'પ્રવૃત્તિઓ':p[0]+' બનીને રમો','play'),'પાત્રની ઓળખ')
}
function talk(i){
 if(i===S.i)return showActions();
 const part=[...chats[i],extra[i]][(S.day-1+(S.tags['chat'+i]||0))%3];
 dialog(people[i][0],`<div class="bio">${face(i)}<p>“${say(part[0].replace('પાર્થ,',person()[0]+','))}”</p></div>`+row(`reply:${i}:1`,'chat',say(part[1]),'૧૫ મિ. • બંનેનો મિજાજ +૮')+row(`reply:${i}:2`,'chat',say(part[2]),'૧૫ મિ. • બંનેનો મિજાજ +૮')+yes('switch:'+i,people[i][0]+' બનીને રમો','user'),person()[0]+'ની વાતચીત','conversation');
 speechBox.speak([i,part[0].replace('પાર્થ,',person()[0]+',')])
}
function reply(i,k){
 if(!S.free&&S.t>1425)return dayEnd();
 const answer=[...chats[i],extra[i]][(S.day-1+(S.tags['chat'+i]||0))%3][k];
 S.tags['chat'+i]=(S.tags['chat'+i]||0)+1;
 S.men[i][2]=clip(S.men[i][2]+8);
 finish({title:people[i][0]+' સાથે ગપ્પાં',fun:8,min:15,tags:['friend'],answer,line:k===1?'હા હા હા! તારી જીભને તો કોઈ પહોંચી ના વળે.':'વાતમાં દમ છે યાર. ચાલ, હવે કામે લાગીએ.',speaker:i})
}
function desc(a){
 if(a.hint)return a.hint;
 if(a.game==='cricket')return '૧ કલાક • શક્તિ −૧૦ • જીતશો તો ₹૩૦૦';
 return [duration(a.min||0),a.cost?'−'+cash(a.cost):'',a.pay?'+'+cash(a.pay):'',a.use?'શક્તિ −'+num(a.use):'',a.energy?'શક્તિ +'+num(a.energy):'',a.food?'કરિયાણું '+(a.food>0?'+':'−')+num(Math.abs(a.food)):'',a.fill?'પેટ +'+num(a.fill):'',a.fun?'મિજાજ '+(a.fun>0?'+':'−')+num(Math.abs(a.fun)):'',a.house?'સફાઈ '+(a.house>0?'+':'−')+num(Math.abs(a.house)):'',a.all?'ચારેય માટે':''].filter(Boolean).join(' • ')
}
let choices=[];
function pick(list){
 choices=list;
 return list.map((a,i)=>row('do:'+i,a.ic,a.title,(reason(a)?`<b>${reason(a)}</b> · `:'')+desc(a),reason(a)?'locked':'')).join('')
}
function showActions(kind=S.loc){
 const summary=`<div class="chips">${chip('time',time(S.t))}${chip('wallet',cash(pocket()))}${chip('bolt',num(stats()[0]))}${S.loc==='home'?chip('bag',num(S.stock)+' ટંક')+chip('clean',num(S.clean)+'%'):''}</div>`;
 const more=S.loc==='home'?row('issue','phone','આજનો લોચો',done('issue')?'ઉકેલાઈ ગયો':issues[dow()][0]):row('map','map','બીજી જગ્યાએ જાઓ');
 const list=actions()[kind]||localActions(kind);
 if(kind==='home'){
  list.splice(3,0,...list.splice(6,1));
  if(window.city)list.unshift({...actions().market[1],title:'સ્કૂટર પર પાર્સલ પહોંચાડો'})
 }
 const doorRow=kind==='home'&&window.city?row('flat','home',city.inside()?'ફ્લૅટની બહાર જાઓ':'ફ્લૅટમાં જાઓ','અકોટા • ૧૦૨'):'';
 dialog('શું કરવું છે?',summary+doorRow+row("ability",kits[S.i][2],kits[S.i][3],person()[0]+"ની ખાસ આવડત")+pick(list)+row("shop","bag","નાસ્તાની દુકાન")+more,person()[0]+' • '+placename(S.loc));
}
function npc(k){
 const n=locals[k],options=actions()[k].map(a=>({...a,line:n[7],speaker:n[0]}));
 if(k==='r'){options[1].line='ભાઈ, ઉપરથી સેવ ઓછી પડે તો કહેજો!';options[2].line=n[9];options[2].title=n[8]}
 if(k==='b'){options[1].line=n[9];options[1].title=n[8]}
 if(k==='p'){options[1].line=n[9];options[1].title=n[8]}
 options[0].title=n[6];
 if(!['r','b','p'].includes(k))options.push({title:n[8],min:15,fun:12,npc:k,speaker:n[0],line:n[9],ic:'chat'});
 dialog(n[0],`<div class="aff">${icon('heart',18)} દોસ્તી ${num(bond(k))}/૫ ${bar(bond(k)*20,'#ff8279')}</div><p class="quote">“${n[bond(k)>1?5:4]}”</p>`+pick(options),places[n[1]][0]+' • '+person()[0],'conversation');
 for(let a of options)a.answer=a.title;
 speechBox.speak([n[0],n[bond(k)>1?5:4]])
}
function goal(k){
 const [t,loc,ic]=goals[k];if(done(k))return toast('આ કામ પતી ગયું છે!');
 const list=(actions()[S.loc]||localActions(S.loc)).filter(a=>a.once===k||(a.tags||[]).includes(k)||(['earn','double','crew'].includes(k)&&a.pay)||(k==='friend'&&a.npc));
 
 const msg=({earn:'આજની કમાણી '+cash(S.income)+' / ₹૧,૦૦૦',double:'આજની કમાણી '+cash(S.income)+' / ₹૨,૦૦૦',crew:'અલગ અલગ દોસ્તોને પસંદ કરીને કામ કરાવો. અત્યાર સુધી '+num(S.worked.filter(Boolean).length)+' દોસ્તો કમાયા.',friend:'દોસ્ત કે સ્થાનિક વ્યક્તિના નામ પર દબાવીને વાત કરો.',meal:'ઘરે રસોઈ કરો અથવા ફતેગંજમાં સેવ ઉસળ ખાઓ.'})[k];
 if(k==='issue')return issue();
 dialog(t,(msg?`<p>${msg}</p>`:'')+pick(list)+(S.loc!==loc?row('travel:'+loc,'map',placename(loc)+' જાઓ',places[loc][2]):'')+row('map','pin','વડોદરા ફરો','નકશો ખોલો'),'આજનાં ત્રણેય કામ કરો અને ₹૩૫૦ મેળવો')
}


function showMap(){
 if(window.city)return city.map();
 dialog('વડોદરા',`<div class="bigmap">${Object.entries(places).map(([k,[title,sub,h,x,y]])=>`<button class="maptag ${k===S.loc?'here':''}" data-go="travel:${k}" style="left:${x}%;top:${y}%">${icon(({cha:'tea',market:'bag'})[k]||k,19)}${title}</button>`).join('')}</div><div class="legend">${icon('pin',17)} અત્યારે ${placename(S.loc)} <span>સ્થળ પસંદ કરો</span></div>`,`${time(S.t)} • ${cash(pocket())}`,'mapwin')
}
function travel(k){
 if(k===S.loc&&!window.city)return showActions();
 const [t,sub,h]=places[k];
 const trip=(title,min,cost,use)=>({title:title+' • '+t,ic:cost?'pin':'map',min,cost,use,dest:k,line:({home:'ઘર આવી ગયું! આજે વાસણ કોણ ઘસશે?',cha:'કાકા, ચારમાંથી એક ચા ખાંડ વગરની હોં!',work:'ચાલો, કામે લાગી જઈએ. ભાડું કાકા થોડા ભરશે?',market:'ભાવતાલ કરવાનું મારા પર છોડજો!',lake:'આહા! પાળ પર બેસવાની મજા જ જુદી છે.'})[k]});
 dialog(t,`<div class="vista" style="background-image:url(art/${vistaKey(k)}.webp)"><b>${sub}</b></div><p>${h}</p>`+(window.city?row('route:'+k,'pin','રસ્તો બતાવો','જાતે ચાલીને અથવા સ્કૂટર પર જાઓ'):'')+(k===S.loc?row('actions','grid','પ્રવૃત્તિઓ'):pick([trip('રિક્ષામાં જાઓ',15,45,0),trip('ચાલતા જાઓ',45,0,6)]))+row('map','map','નકશા પર પાછા જાઓ'),placename(S.loc)+'થી');
}
function ledger(){
 const r=S.free?0:rent();dialog('હિસાબ',accountLines()+tr('ચારેયની બચત',cash(S.money))+tr('આજે કમાયા','+'+cash(S.income))+tr('આજે ખર્ચ્યા','−'+cash(S.spent))+tr('રવિવારનું ભાડું',cash(r))+bar(r?S.money/r*100:100,'#6add9b')+(S.free?'<p>મુક્ત ભ્રમણ ચાલુ છે. ભાડું નહીં કપાય.</p>':`<p>${S.money>=r?'ભાડા જેટલી રકમ ભેગી થઈ ગઈ!':cash(r-S.money)+' હજી ખૂટે છે.'} રવિવારે દિવસ પૂરો કરતાં ભાડું આપોઆપ કપાશે.</p>`)+tr('રસોડામાં કરિયાણું',num(S.stock)+' ટંક')+tr('ફ્લૅટની સફાઈ',num(S.clean)+'%')+row('history','list','કામની નોંધ જુઓ'),`અઠવાડિયું ${num(week())} • દિવસ ${num(dow()+1)}/૭`)
}
function historyView(){
 dialog('કામની નોંધ',S.history.map(([d,t,m])=>`<div class="entry"><small>દિવસ ${num(d)} • ${t}</small>${m}</div>`).join('')||'<p>હજી કોઈ કામ કર્યું નથી. પ્રવૃત્તિઓમાંથી શરૂઆત કરો.</p>','છેલ્લાં ૪૦ કામ')
}
function phone(){
 S.news=false;save();paint();
 dialog(person()[0]+'નો ફોન',row('kit','bag','મારી વસ્તુઓ',cash(pocket()))+row('map','map','વડોદરાનો નકશો')+row('issue','chat',issues[dow()][0],done('issue')?'ઉકેલાઈ ગયું':'આજનો લોચો • જવાબ આપો')+row('ledger','wallet','ઘરનો હિસાબ',cash(S.money)+(S.free?' • મુક્ત ભ્રમણ':' • રવિવારે '+cash(rent())+' ભાડું'))+row('bonds','heart','ઓળખાણો','વડોદરામાં કોને કોને મળ્યા?')+row('history','list','કામની નોંધ')+row('sleep','bed','દિવસ પૂરો કરો'),person()[0]+' • '+time(S.t))
}
function issue(){
 const it=issues[dow()];S.news=false;save();paint();
 const option=(j,ic)=>({title:it[j],cost:it[j+1],min:it[j+2],line:it[j+3],ic,once:'issue',all:true,fun:8,house:dow()===4&&j===6?40:0});
 dialog(it[0],`<p class="quote">“${it[1]}”</p>`+(done('issue')?`<p>આજનો લોચો ઉકેલાઈ ગયો!</p>`:pick([option(2,'chat'),option(6,'tick')]))+row('phone','phone','ફોન પર પાછા જાઓ'),'આજનો લોચો');speechBox.speak([it[0],it[1]])
}
function bonds(){
 dialog('ઓળખાણો','<p>વારંવાર મળશો તો વાતો બદલાશે. રમેશકાકા, ભાનુબેન અને પ્રણવભાઈ સાથે દોસ્તી ૨ થતાં ખાસ ફાયદો મળશે.</p>'+Object.entries(locals).map(([k,n])=>row(S.loc===n[1]?'npc:'+k:'travel:'+n[1],'heart',n[0]+' • '+num(bond(k))+'/૫',places[n[1]][0])).join(''),'વડોદરાના મિત્રો')
}
function dayEnd(){
 const last=!S.free&&dow()===6, poor=last&&S.money<rent();
 dialog('દિવસ પૂરો કરવો છે?',tr('આજનાં કામ',num(count())+'/૩')+tr('આવક અને ખર્ચ','+'+cash(S.income)+'   −'+cash(S.spent))+tr('કુલ બચત',cash(S.money))+tr('રવિવારનું ભાડું',cash(S.free?0:rent()))+`<p>${last?(poor?'આજે ભાડાના '+cash(rent()-S.money)+' ખૂટે છે. અત્યારે સૂઈ જશો તો રમત પૂરી થઈ જશે.':'આજે બચતમાંથી ભાડું કપાશે.'):'બધા ઘરે આવીને સવારે આઠ વાગ્યા સુધી ઊંઘશે.'}</p><p>${S.clean<25?'ઘર ગંદું છે એટલે ઊંઘ અને મિજાજ બગડશે. ':''}${!done('issue')?(!S.free&&dow()===3?'વીજળીના બિલનો દંડ લાગશે.':'આજનો લોચો બાકી છે. બધાનો મિજાજ ૬ ઘટશે.'):''}</p>`+yes('next',poor?'હાર સ્વીકારીને દિવસ પૂરો કરો':'હા, સૂઈ જાઓ','bed')+row('close','play','હજી રમવું છે'),days[dow()]+' • '+time(S.t))
}
function nextDay(){
 let last=!S.free&&dow()===6,prev=rent();
 if(!tomorrow())return ending();window.city?.reset();
 paint();
 dialog(last?'ભાડું ભરાઈ ગયું!':days[dow()]+'ની સવાર',`<div class="chips">${chip('wallet',cash(pocket()))}${chip('clean',num(S.clean)+'%')}${chip('bag',num(S.stock)+' ટંક')}</div>`+(last?`<p>${cash(prev)} ચૂકવી દીધા. ચારેય જણા આખું અઠવાડિયું ટકી ગયા! નવું ભાડું ${cash(rent())} છે.</p>`:'')+`<p class="quote">${issues[dow()][0]}<br>“${issues[dow()][1]}”</p>`+yes('issue','જવાબ આપો','chat')+row('close','sun','દિવસ શરૂ કરો'),`અઠવાડિયું ${num(week())} • દિવસ ${num(S.day)}`)
}
function ending(){
 dialog('ભાડું ખૂટી ગયું!',`<p>જગદીશકાકા કહે છે, “સામાન બાંધો ભાઈઓ. આવતા વખતે ખાવાપીવાના ખર્ચમાં થોડો કાપ મૂકજો!”</p>`+tr('ઘરમાં વિતાવેલા દિવસ',num(S.day))+tr('કુલ આવક',cash(S.total))+tr('સફળ દિવસો',num(S.wins))+tr('ભાડામાં ખૂટ્યા',cash(rent()-S.money))+yes('reset','ફરી રમો','redo'),'રમત પૂરી')
}
function pause(){
 dialog('વિરામ',yes('close','રમત ચાલુ રાખો','play')+row('free','map','મુક્ત ભ્રમણ • '+(S.free?'ચાલુ':'બંધ'),'ભાડા, ભૂખ કે થાકની ચિંતા વગર ફરો')+row('speechToggle','volume','સંવાદનો અવાજ • '+(S.sound?'ચાલુ':'બંધ'))+row('help','help','કેમ રમવું?')+row('toggle','chat','ગાળવાળી બોલી • '+(S.rough?'ચાલુ':'બંધ'),'બોલી બદલવા માટે દબાવો')+row('tune',S.music?'volume':'mute','સંગીત • '+(S.music?'ચાલુ':'બંધ'))+row('sleep','moon','દિવસ પૂરો કરો')+row('credits','help','નકશો અને અવાજ વિશે')+row('confirm','redo','રમત નવેસરથી શરૂ કરો'),localOK?'રમત આ ઉપકરણ પર આપમેળે સચવાય છે':'આ ઉપકરણ પર રમત સચવાતી નથી')
}
function help(){
 dialog('કેમ રમવું?',`<p><b>શહેરમાં ફરો</b> • દિશાની ચાવીઓથી ચાલો અને વળો. માઉસ કે આંગળીથી પડદો ખેંચીને આસપાસ જુઓ. ફોન પર ડાબી બાજુનું ગોળ બટન ખેંચો.</p><p>દોડવા માટે શિફ્ટ, કૂદવા માટે સ્પેસ અને સ્કૂટર માટે વી દબાવો. કોઈની નજીક જઈને ઈ દબાવો અથવા નામ પર દબાવો. નકશા પરથી રસ્તો જોઈ શકો છો.</p><p><b>રસ્તાનાં વાહનો</b> • બાઇક, કાર કે રિક્ષા પાસે જઈને તેના નામ પર દબાવો અથવા ઈ દબાવો. ઊતરવા ફરી ઈ દબાવો. વાહન ત્યાં જ ઊભું રહેશે.</p><p><b>પોતાની વસ્તુઓ</b> • પાત્રના ચહેરા પર ફરી દબાવીને કપડાં બદલો, નાસ્તો ખાઓ અથવા કારની ચાવી ખરીદો. નકશામાં સ્થળ પસંદ કરીને રસ્તો જુઓ. આપમેળે ચલાવવા માટે જી દબાવો અને જાતે ચલાવવા માટે ફરી દબાવો.</p><p><b>સ્કૂટર પર કમાણી</b> • અકોટા કે ખંડેરાવ માર્કેટમાં પ્રવૃત્તિઓ ખોલો અને પાર્સલનું કામ લો. નકશામાં પીળી લીટી પરથી રસ્તો જુઓ. પાર્સલ લીધા પછી ૧૦૦ સેકન્ડમાં પહોંચશો તો વધારાના ₹૨૦૦ મળશે. ચાલુ કામ વખતે સ્થળ બદલવા માટે રિક્ષા લેશો તો કામ છૂટી જશે.</p><p>એક ફ્લૅટ, ચાર ભાઈબંધ અને ચાર અલગ પાકીટ. પૈસા મોકલવા માટે પાકીટ પર દબાવો. ભાડું સૌની બચતમાંથી કપાશે. રવિવારની રાત સુધીમાં ${cash(rent())} બચાવો. ભાડું ભરશો તો આવતા અઠવાડિયે નવી શરૂઆત!</p><p><b>દોસ્ત બદલો</b> • નીચેનો ચહેરો અથવા ૧ થી ૪ દબાવો. પાત્રના નામ પર દબાવી વાત કરો. પસંદ કરેલો ચહેરો ફરી દબાવો તો એની ખાસિયત દેખાશે.</p><p><b>કમાઓ અને ફરો</b> • પ્રવૃત્તિઓમાંથી કામ લો. નકશામાંથી સ્થળ પસંદ કરો. ચાલવાથી અને કામ કરવાથી સમય આગળ વધશે. નાની રમતોમાં જીતશો તો વધારાનું વળતર મળશે.</p><p><b>ઘર સાચવો</b> • શક્તિ, પેટ અને મિજાજ સાચવજો. બધાં કામ પતાવો તો ₹૩૫૦ મળશે. ગંદા ઘરમાં કે રાતે દસ પછી સૂવાથી ઓછી શક્તિ મળશે. ફોન પર રોજનો લોચો ઉકેલો. સમય પર દબાવીને દિવસ પૂરો કરો.</p>`+yes('close','ચાલો, રમીએ!','play'),'વડોદરા બૅચલર્સ')
}
function attempt(index){
 const a=choices[index];if(!a)return;
 if(a.link)return dispatch(a.link);
 const r=reason(a);
 if(r){if(r==='આજ માટે સમય નથી')return dayEnd();return toast(r)}
 if(a.game==='ride'&&window.city)return city.startJob(a);
 if(a.game==='cricket')openCricket(a);else if(a.game)mini(a);else finish(a)
}
function finish(a,win=false,played=false){
 if(reason(a))return toast(reason(a));
 const reward=effect(a,win);dismiss();paint();window.city?.act(a,win);
 let result=win?(a.pay?'વાહ! વધારાના ₹૨૦૦':'વાહ! મિજાજમાં વધારાના ૮ ગુણ'):played?'થોડું ચૂકી ગયા!':'';
 toast([reward?'ત્રણેય કામ પૂરાં! +₹૩૫૦':result,a.prize?'+'+cash(a.prize):a.pay?'+'+cash(a.pay+(win?200:0)):a.cost?'−'+cash(a.cost):a.dest?places[a.dest][0]:a.title,duration(a.min)].filter(Boolean).join('  •  '));
 if(a.line)voice(a.speaker??S.i,a.line,a.answer?[S.i,a.answer]:null);
 if(!S.free&&S.t>=1440)dayEnd()
}
const miniData={
 code:['કામનો ક્રમ','નમૂનો જોઈને એ જ ક્રમમાં નીચેની નિશાનીઓ દબાવો.',['edit','work','star','clean']],
 ride:['પાર્સલનો રસ્તો','આપેલા ક્રમમાં રસ્તાની નિશાનીઓ દબાવો.',['home','pin','tea','bag']],
 cook:['વઘાર કરો','કાંટો લીલા ભાગમાં આવે ત્યારે વઘાર કરો.','વઘાર કરો'],
 photo:['સાચી ક્ષણ','કાંટો લીલા ભાગમાં આવે ત્યારે ફોટો પાડો.','ફોટો પાડો'],
 beat:['તાલ મિલાવો','લીલા ભાગમાં કાંટો આવે ત્યારે તાળી પાડો.','તાળી પાડો']
};
function mini(a){
 const [t,how,mode]=miniData[a.game],seq=Array.from({length:5},()=>Math.floor(Math.random()*4));
 const seqMode=Array.isArray(mode);
 const gameUI=seqMode?`<div class="seq">${seq.map(n=>`<i>${icon(mode[n],24)}</i>`).join('')}</div><div class="beats">${mode.map((k,i)=>button('match:'+i,icon(k,28),'round',['પહેલું','બીજું','ત્રીજું','ચોથું'][i])).join('')}</div>`:`<div class="track"><div></div><i id="needle"></i></div>`+yes('hit',mode,a.ic);
 dialog(t,`<p>${how}</p><div class="reward">${a.pay?'સાચું પડશે તો વધારાના ₹૨૦૦':'સાચું પડશે તો મિજાજમાં વધારાના ૮ ગુણ'}</div>${gameUI}`+row('skip','time','સીધું કામ પતાવો',desc(a)),a.title,'minigame');
 game={a,seq,step:0,seqMode};
 if(!seqMode)$('needle').animate([{left:'0%'},{left:'100%'}],{duration:1150,iterations:Infinity,direction:'alternate'})
}
function hit(){
 if(!game||game.seqMode)return;
 const el=$('needle'), rect=el.parentNode.getBoundingClientRect(),pos=(el.getBoundingClientRect().x+2-rect.x)/rect.width;
 finish(game.a,pos>=.38&&pos<=.62,true)
}
function match(n){
 if(!game||!game.seqMode)return;
 if(game.seq[game.step]!==n)return finish(game.a,false,true);
 modal.querySelectorAll('.seq i')[game.step++].classList.add('hit');
 if(game.step===game.seq.length)finish(game.a,true,true)
}
function dispatch(cmd){
 const [type,v,b]=cmd.split(':');
 switch(type){
 case 'switch':return switchTo(+v);
 case 'garage':return garage();
 case 'free':S.free=!S.free;save();paint();pause();return;
 case 'credits':return credits();
 case 'kit':return kit();
 case 'shop':return personalStore();
 case 'send':return transfer(+v);
 case 'pay':return transfer(+v,true);
 case 'tint':bag().look=(bag().look+1)%4;save();paint();return kit();
 case 'ability':return special();
 case 'repeat':return speechBox.repeat();
 case 'speechToggle':case 'sound':S.sound=!S.sound;save();paint();if(type==='speechToggle')pause();if(S.sound)voice(S.i,'હા ભાઈ, સંભળાય છે ને?');else{speechBox.stop();toast('સંવાદનો અવાજ બંધ')};return;
 case 'album':return album();
 case 'passer':return passerReply(+v);
 case 'talk':return talk(+v);
 case 'reply':return reply(+v,+b);
 case 'goal':return goal(v);
 case 'npc':return npc(v);
 case 'jobgo':return window.city?.continueJob();
 case 'jobstop':return window.city?.cancelJob();
 case 'flat':return window.city?.enter();
 case 'route':return window.city?.invoke('route:'+v);
 case 'travel':return travel(v);
 case 'profile':return profile();
 case 'actions':return showActions();
 case 'help':return help();
 case 'ledger':return ledger();
 case 'history':return historyView();
 case 'map':return showMap();
 case 'phone':return phone();
 case 'bonds':return bonds();
 case 'issue':return issue();
 case 'sleep':return dayEnd();
 case 'next':return nextDay();
 case 'pause':return pause();
 case 'close':return dismiss();
 case 'do':return attempt(+v);
 case 'skip':if(game)finish(game.a);return;
 case 'strike':return strike();
 case 'hit':return hit();
 case 'match':return match(+v);
 case 'fold':folded=!folded;return paint();
 case 'music':case 'tune':S.music=!S.music;save();musicState();paint();if(type==='tune')pause();return;
 case 'toggle':S.rough=!S.rough;save();return pause();
 case 'confirm':return dialog('ફરી શરૂ કરવું છે?','<p>અત્યાર સુધીની રમત ભૂંસાઈ જશે.</p>'+yes('reset','હા, નવેસરથી રમો','redo')+row('pause','play','રમત ચાલુ રાખો'),'પહેલો દિવસ');
 case 'reset':S={...fresh(),rough:S.rough,music:S.music,sound:S.sound};ensurePersonal();window.city?.reset();save();dismiss();paint();return;
 }
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-go]');
 if(btn)dispatch(btn.dataset.go);
 else if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)dismiss()}
});
modal.oncancel=e=>{e.preventDefault();dismiss()};
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
 if(modal.open){if(game&&e.code==='Space'&&!game.seqMode){e.preventDefault();if(game.cricket)strike();else hit()}return}
 let k=e.key.toLowerCase();
 if(k==='escape'){e.preventDefault();pause();return}
 if(k>='1'&&k<='4'&&k.length===1)return switchTo(+k-1);
 if(k==='g')return window.city?.invoke('auto');
 if(k==='x')return window.city?.invoke('car');
 const c={m:'map',p:'phone',a:'actions',h:'help',b:'kit',q:'ability'}[k];if(c)dispatch(c)
});
$('jump').innerHTML=icon('jump');$('bike').innerHTML=icon('bike',25);$('run').innerHTML=icon('run');$('look').innerHTML=icon('cam');
window.addEventListener('resize',placeTags);
document.addEventListener('visibilitychange',()=>{if(document.hidden)music.pause();else musicState()});
document.addEventListener('pointerdown',()=>{if(S.music)musicState()},{once:true});
$('particles').innerHTML=Array.from({length:35},()=>`<i style="top:${Math.random()*100}%;left:${Math.random()*100}%;animation-delay:-${Math.random()*18}s;animation-duration:${10+Math.random()*9}s"></i>`).join('');
paint();if(S.ended)ending();
setTimeout(()=>['map','tidy','night','cha','market','work','lake'].forEach(k=>{let img=new Image();img.src='art/'+k+'.webp'}),2000)


// One over with a bouncing ball. Match state is kept separate until the last delivery.
function openCricket(a){
 dialog('સોસાયટી કપ',`<div class="score"><b id="runs">૦ / ૬ દડા</b><span>લક્ષ્ય <b>૧૮ રન</b></span></div>
 <div id="pitch"><div id="shadow"></div><div id="ball"></div><div id="bat"></div><span id="result">છ દડામાં અઢાર રન!</span></div>
 <div class="track pitchbar"><div></div><i id="needle"></i></div>
 <div class="deliveries" id="deliveries">${'<i>–</i>'.repeat(6)}</div>
 <p id="tip">કાંટો લીલા ભાગની વચ્ચે આવે ત્યારે ફટકો મારો. સરખો સમય સાધો તો છગ્ગો! જીતશો તો ઈનામ ₹૩૦૦.</p>
 <button class="yes" id="shot" data-go="strike">પહેલો દડો નાખો</button>`,`${person()[0]} • ૧ કલાક • શક્તિ −૧૦`,'cricket')
 game={a,cricket:true,scores:[],stage:'ready',total:0}
}
function strike(){
 const g=game;if(!g?.cricket)return;
 if(g.stage==='end'){
  const win=g.total>=18;
  const pick={...g.a,fun:win?40:18,prize:win?300:0,line:win?'ચા ને ભજિયાં આજે મારી તરફથી! જોયો મારો છેલ્લો ફટકો?':'સાલા, આમ્પાયર એ લોકોનો સગો હતો! કાલે ફરી રમીશું.'};
  finish(pick);return
 }
 if(g.stage==='flight'){
  const t=(performance.now()-g.start)/g.ms;
  const d=Math.abs(.82-t);
  const runs=d<=.045?6:d<=.089?4:d<=.13?2:d<=.17?1:0;
  g.stage='after';g.since=performance.now();g.fraction=t;g.runs=runs;
  $('bat').classList.add('swing');$('shot').disabled=true;
  return
 }
 if(g.stage!=='ready')return;
 g.start=performance.now();g.ms=1150+Math.random()*520;g.stage='flight';
 $('bat').className='';$('shot').textContent='ફટકો મારો!';$('result').hidden=true;
 const el=$('ball'),shade=$('shadow'),needle=$('needle');
 const drift=(Math.random()-.5)*13;
 function move(x,y,size,ground){
  el.style.cssText=`left:${x}%;top:${y}%;width:${size}%;display:block`;
  shade.style.cssText=`left:${x}%;top:${ground}%;width:${size*1.5}%;display:block`;
 }
 function frame(now){
  if(game!==g||!modal.open)return;
  if(g.stage==='flight'){
   const t=Math.max(0,(now-g.start)/g.ms);
   const z=.3*t+.7*t*t;
   const y=t<.56?33+17*t+30*t*t:52-55*(t-.56)+300*(t-.56)**2;
   move(47+z*(10+drift),y,1.2+5*z,42+48*z);
   needle.style.left=Math.min(t*100,100)+'%';
   if(t>=1){g.runs=0;g.stage='after';g.since=now;g.fraction=t;$('shot').disabled=true}
  }else if(g.stage==='after'){
   const dt=(now-g.since)/470;
   if(g.runs>0)move(55+drift/2+dt*(drift>0?45:-45),58-80*dt+dt*dt*(g.runs===6?5:54),Math.max(.5,5-5*dt),80-dt*25);
   else el.style.display=shade.style.display='none';
   if(dt>=1){
    el.style.display=shade.style.display='none';
    g.total+=g.runs;g.scores.push(g.runs);
    $('deliveries').children[g.scores.length-1].textContent=num(g.runs);
    $('deliveries').children[g.scores.length-1].classList.add('scored');
    $('runs').textContent=num(g.total)+' રન • '+num(g.scores.length)+'/૬ દડા';
    const end=g.scores.length>=6;
    $('result').textContent=end?(g.total>=18?'આપણો કપ! +₹૩૦૦':'આજે હારી ગયા!'):({0:'ખાલી દડો!',1:'એક રન',2:'બે રન',4:'ચોગ્ગો!',6:'છગ્ગો!'})[g.runs];
    $('result').hidden=false;
    $('tip').textContent=end?'કુલ '+num(g.total)+' રન. ચારેયનો મિજાજ +'+num(g.total>=18?40:18)+'!':g.total>=18?'જીત પાક્કી! હવે કેટલા રન બનાવશો?':num(6-g.scores.length)+' દડામાં '+num(18-g.total)+' રન બાકી. કાંટો લીલા ભાગમાં આવે ત્યારે ફટકો મારો.';
    g.stage=end?'end':'ready';$('shot').textContent=end?'મેચ પૂરી કરો':'હવે પછીનો દડો';$('shot').disabled=false;
    $('bat').className='';
    return
   }
  }
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}

