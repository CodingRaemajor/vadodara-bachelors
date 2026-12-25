'use strict';
const $=id=>document.getElementById(id), modal=$('overlay'),music=$('music');
const button=(cmd,content,cls='',label='')=>`<button class="${cls}" data-go="${cmd}" ${label?`aria-label="${label}" title="${label}"`:''}>${content}</button>`;
const chip=(ic,t)=>`<span class="chip">${icon(ic,17)}${t}</span>`;
const tr=(n,v)=>`<div class="line"><span>${n}</span><b>${v}</b></div>`;
const bar=(v,c='var(--gold)')=>`<span class="bar"><i style="width:${clip(v)}%;background:${c}"></i></span>`;
const face=i=>`<i class="face f${i}"></i>`;
const row=(cmd,ic,t,hint='',cls='')=>button(cmd,`${icon(ic,23)}<span>${t}${hint?`<small>${hint}</small>`:''}</span>`,'row '+cls);
const yes=(cmd,t,ic='tick')=>button(cmd,icon(ic)+t,'yes');
const placename=k=>(places[k]||places.home)[0]+' • '+(places[k]||places.home)[1];
const placeImg=()=>S.loc!=='home'?vistaKey(S.loc):S.t>=1110?'night':S.clean>=65?'tidy':'home';
const htmlCache=new WeakMap();
function setHTML(el,html){
 if(!el||htmlCache.get(el)===html)return false;
 htmlCache.set(el,html);el.innerHTML=html;return true
}
const narrowView=matchMedia('(max-width:680px), (max-height:450px)');
let current='',pane='',toastT,sayT,game=null,wasNarrow=narrowView.matches,folded=wasNarrow;
function toast(t){const hdr=modal.open?modal.querySelector('header'):null;if(hdr){
 let msg=modal.querySelector('.notice');
 if(!msg){msg=document.createElement('div');msg.className='notice';hdr.append(msg)}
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
 modal.innerHTML=`<header><div>${sub?`<div class="over">${sub}</div>`:''}<h2 id="caption">${title}${cls==='conversation'?button('repeat',icon('volume',18),'replay','Replay'):''}</h2></div>${S.ended?'':button('close',icon('close'),'round','Close')}</header><article>${body}</article>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function dismiss(){if(S.ended)return;speechBox.stop();game=null;pane='';modal.close()}
function musicState(){
 music.volume=.35;
 if(S.music)music.play().catch(()=>{});else music.pause();
}
function paint(){
 ensurePersonal();const gotHeritage=checkHeritage(S.i);paintPersonal();
 let src=placeImg();
 if(current!==src){
 current=src;const pic=`url("art/${src}.webp")`;
 $('photo').style.backgroundImage=$('back').style.backgroundImage=pic;
 $('photo').animate([{opacity:.45},{opacity:1}],{duration:500});
 }
 const gameCls=(S.t>=1110&&src!=='night'?'late':S.t>=960&&S.t<1110?'eve':'')+(S.loc==='home'?' inside':'');
 if($('game').className!==gameCls)$('game').className=gameCls;
 setHTML($('clock'),button('sleep',icon(S.t>=1110?'moon':'sun',23)+`<span>${S.free?'Free Roam':days[dow()]}<em>•</em>${time(S.t)}</span>`,'clockpart',"Today's Ledger")+button('map',icon('pin',19)+`<span>${placename(S.loc)}</span>`,'clockpart','Vadodara Map'));
 setHTML($('utility'),button('ledger',icon('wallet',21)+cash(pocket()),'wallet',person()[0]+"'s Pocket")+button('music',icon(S.music?'volume':'mute'),'round',S.music?'Mute music':'Play music')+button('pause',icon('pause'),'round','Pause'));
 const goalCls=folded?'fold':'';
 if($('goals').className!==goalCls)$('goals').className=goalCls;
 setHTML($('goals'),button('fold',icon('list',21)+'Daily Goals'+`<small>${num(count())}/3</small>`+icon('down',16),'goalhead')+`<div class="taskbody">${todays().map(k=>button('goal:'+k,`<i>${done(k)?icon('tick',13):''}</i>${goals[k][0]}`,'goal '+(done(k)?'done':''))).join('')}</div>`);
 setHTML($('players'),people.map(([n],i)=>button('switch:'+i,face(i)+`<small>${num(i+1)}</small><b>${n}</b>`,'player '+(i===S.i?'chosen':''),n+' • '+people[i][1])).join(''));
 setHTML($('vitals'),button('profile',details(),'bars','Character Stats'));
 const spot=places[S.loc]||places.home;
 setHTML($('controls'),button('phone',icon('phone',26)+(S.news?'<i></i>':''),'mobile round','Phone')+button('actions',icon('grid',21)+'Actions','acts')+button('map',`<div style="background-position:${spot[3]}% ${spot[4]}%"></div>${icon('pin',31)}<b>Map</b>`,'minimap','Vadodara Map'));
 placeTags();window.city?.sync();
 if(gotHeritage)toast('Sanskari Nagari Explorer complete! +₹500')
}
function details(i=S.i){return [['bolt','Energy','#ffc53e'],['food','Hunger','#71eaa0'],['mood','Mood','#62cffb']].map(([ic,t,c],k)=>`<span class="stat" style="color:${c}">${icon(ic,19)}<span>${t}</span>${bar(S.men[i][k],c)}<strong>${num(S.men[i][k])}</strong></span>`).join('')}
function placeTags(){
 if(document.body.classList.contains('roaming')){setHTML($('hot'),'');return}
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
 setHTML($('hot'),ht)
}
const quips=[
 ['Chai\'s getting cold—let me grab two sips first.','Hitting a six in cricket today. Who\'s paying for the broken window?','Grab the helmet, let\'s tour half the city!'],
 ['Sofa spot is mine. Until payday clears, that is officially my desk.','New client wants it cheap, spotless, and delivered yesterday!','Need Fatehgunj ASAP—my brain doesn\'t boot without chai.'],
 ['Heading to Sursagar? The sunlight is killer for photos right now.','Smile for the camera guys, rent won\'t pay itself!','Suit up! Garba night is locked in for this evening.'],
 ['Keep the pan clean and I\'ll flip fresh theplas for breakfast tomorrow.','Want to hit the market for fresh veggies with aunty?','Seriously bro, who puts an empty ice-cream tub back in the fridge?']
];
function switchTo(i){
 if(i===S.i){profile();return}
 S.i=i;save();dismiss();paint();voice(i,S.t<600&&S.day===1?person()[4]:stats()[1]<20?'Find something to eat first, bro!':stats()[0]<25?'Zero energy left today. Let me crash for five minutes.':quips[i][(S.day+Math.floor(S.t/60)+S.worked[i])%3])
}
function profile(i=S.i){
 if(i===S.i)return kit();
 const p=people[i];dialog(p[0],`<div class="bio">${face(i)}<div><b>${p[1]}</b><p>${p[2]}</p></div></div><div class="bars">${details(i)}</div>`+tr('Total Paid Gigs',num(S.jobs[i]))+tr('Experience Bonus per Gig',cash(Math.min(200,Math.floor(S.jobs[i]/3)*50)))+yes(i===S.i?'actions':'switch:'+i,i===S.i?'Actions':'Play as '+p[0],'play'),'Character Bio')
}
function talk(i){
 if(i===S.i)return showActions();
 const part=[...chats[i],extra[i]][(S.day-1+(S.tags['chat'+i]||0))%3];
 dialog(people[i][0],`<div class="bio">${face(i)}<p>“${say(part[0].replace('Parth,',person()[0]+','))}”</p></div>`+row(`reply:${i}:1`,'chat',say(part[1]),'15 min • Mood +8 for both')+row(`reply:${i}:2`,'chat',say(part[2]),'15 min • Mood +8 for both')+yes('switch:'+i,'Play as '+people[i][0],'user'),person()[0]+' chatting','conversation');
 speechBox.speak([i,part[0].replace('Parth,',person()[0]+',')])
}
function reply(i,k){
 if(!S.free&&S.t>1425)return dayEnd();
 const answer=[...chats[i],extra[i]][(S.day-1+(S.tags['chat'+i]||0))%3][k];
 S.tags['chat'+i]=(S.tags['chat'+i]||0)+1;
 S.men[i][2]=clip(S.men[i][2]+8);
 finish({title:'Hang out with '+people[i][0],fun:8,min:15,tags:['friend'],answer,line:k===1?'Hahaha! Nobody can out-talk you, man.':'Fair point, bro. Alright, back to the hustle.',speaker:i})
}
function desc(a){
 if(a.hint)return a.hint;
 if(a.game==='cricket')return '1 hr • Energy −10 • Win ₹300 prize';
 return [duration(a.min||0),a.cost?'−'+cash(a.cost):'',a.pay?'+'+cash(a.pay):'',a.use?'Energy −'+num(a.use):'',a.energy?'Energy +'+num(a.energy):'',a.food?'Groceries '+(a.food>0?'+':'−')+num(Math.abs(a.food)):'',a.fill?'Hunger +'+num(a.fill):'',a.fun?'Mood '+(a.fun>0?'+':'−')+num(Math.abs(a.fun)):'',a.house?'Clean '+(a.house>0?'+':'−')+num(Math.abs(a.house)):'',a.all?'All four':''].filter(Boolean).join(' • ')
}
let choices=[];
function pick(list){
 choices=list;
 return list.map((a,i)=>row('do:'+i,a.ic,a.title,(reason(a)?`<b>${reason(a)}</b> · `:'')+desc(a),reason(a)?'locked':'')).join('')
}
function showActions(kind=S.loc){
 const summary=`<div class="chips">${chip('time',time(S.t))}${chip('wallet',cash(pocket()))}${chip('bolt',num(stats()[0]))}${S.loc==='home'?chip('bag',num(S.stock)+' meals')+chip('clean',num(S.clean)+'%'):''}</div>`;
 const more=S.loc==='home'?row('issue','phone',"Today's Crisis",done('issue')?'Resolved':issues[dow()][0]):row('map','map','Travel Somewhere Else');
 const list=[...(actions()[kind]||localActions(kind))];
 if(kind==='home'&&window.city)list.unshift({...actions().market[1],title:'Scooter Parcel Run (Market → Manjalpur)'});
 const doorRow=kind==='home'&&window.city?row('flat','home',window.city.inside()?'Step Outside Flat':'Enter Flat 102','Akota • Flat 102'):'';
 dialog('What do you want to do?',summary+doorRow+row('ability',kits[S.i][2],kits[S.i][3],person()[0]+"'s special skill")+pick(list)+row('shop','bag','Snack Shop')+more,person()[0]+' • '+placename(S.loc));
}
function npc(k){
 const n=locals[k],options=actions()[k].map(a=>({...a,line:n[7],speaker:n[0]}));
 if(k==='r'){options[1].line='Boss, say the word if you want extra sev on top!';options[2].line=n[9];options[2].title=n[8]}
 if(k==='b'){options[1].line=n[9];options[1].title=n[8]}
 if(k==='p'){options[1].line=n[9];options[1].title=n[8]}
 options[0].title=n[6];
 if(!['r','b','p'].includes(k))options.push({title:n[8],min:15,fun:12,npc:k,speaker:n[0],line:n[9],ic:'chat'});
 dialog(n[0],`<div class="aff">${icon('heart',18)} Bond ${num(bond(k))}/5 ${bar(bond(k)*20,'#ff8279')}</div><p class="quote">“${n[bond(k)>1?5:4]}”</p>`+pick(options),places[n[1]][0]+' • '+person()[0],'conversation');
 for(let a of options)a.answer=a.title;
 speechBox.speak([n[0],n[bond(k)>1?5:4]])
}
function goal(k){
 const [t,loc,ic]=goals[k];if(done(k))return toast('Goal already completed!');
 const list=(actions()[S.loc]||localActions(S.loc)).filter(a=>a.once===k||(a.tags||[]).includes(k)||(['earn','double','crew'].includes(k)&&a.pay)||(k==='friend'&&a.npc));
 const msg=({earn:'Earned today: '+cash(S.income)+' / ₹1,000',double:'Earned today: '+cash(S.income)+' / ₹2,000',crew:'Switch between roommates and earn. Roommates earned so far: '+num(S.worked.filter(Boolean).length),friend:'Tap any roommate or local on the map to chat.',meal:'Cook at home or eat sev usal in Fatehgunj.'})[k];
 if(k==='issue')return issue();
 dialog(t,(msg?`<p>${msg}</p>`:'')+pick(list)+(S.loc!==loc?row('travel:'+loc,'map','Go to '+placename(loc),places[loc][2]):'')+row('map','pin','Explore Vadodara','Open Map'),'Finish all 3 daily goals for +₹350')
}


function showMap(){
 if(window.city)return window.city.map();
 dialog('Vadodara',`<div class="bigmap">${Object.entries(places).map(([k,[title,sub,h,x,y]])=>`<button class="maptag ${k===S.loc?'here':''}" data-go="travel:${k}" style="left:${x}%;top:${y}%">${icon(({cha:'tea',market:'bag'})[k]||k,19)}${title}</button>`).join('')}</div><div class="legend">${icon('pin',17)} Currently at ${placename(S.loc)} <span>Pick a destination</span></div>`,`${time(S.t)} • ${cash(pocket())}`,'mapwin')
}
function travel(k){
 if(!places[k])return;
 if(k===S.loc&&!window.city)return showActions();
 const [t,sub,h]=places[k];
 const lines={
  home:'Home sweet home! Who is doing dishes tonight?',
  cha:'Kaka, make one cup sugar-free please!',
  work:'Back on the grind—Kaka isn\'t paying our rent for us!',
  market:'Leave the bargaining to me!',
  lake:'Aah! Sitting by Sursagar beats everything.',
  palace:'Whoa! Look at the scale of Laxmi Vilas Palace!',
  mandvi:'Right into the bustling heart of Old Baroda—Mandvi!',
  garden:'Fresh breeze under Sayaji Baug\'s banyan trees!',
  msu:'That iconic M.S. University dome is unmistakable!',
  kirti:'History feels alive right by Kirti Stambh!',
  station:'Vadodara Junction never stops moving!'
 };
 const trip=(title,min,cost,use)=>({title:title+' • '+t,ic:cost?'pin':'map',min,cost,use,dest:k,line:lines[k]});
 dialog(t,`<div class="vista" style="background-image:url(art/${vistaKey(k)}.webp)"><b>${sub}</b></div><p>${h}</p>`+(window.city?row('route:'+k,'pin','Set GPS Route','Walk or ride there yourself'):'')+(k===S.loc?row('actions','grid','Actions'):pick([trip('Take an Auto-Rickshaw',15,45,0),trip('Walk There',45,0,6)]))+row('map','map','Back to Map'),'From '+placename(S.loc));
}
function ledger(){
 const r=S.free?0:rent();dialog('Flat Ledger',accountLines()+tr('Combined Savings',cash(S.money))+tr('Earned Today','+'+cash(S.income))+tr('Spent Today','−'+cash(S.spent))+tr('Sunday Rent',cash(r))+bar(r?S.money/r*100:100,'#6add9b')+(S.free?'<p>Free Roam is ON. Rent will not be deducted.</p>':`<p>${S.money>=r?'Rent is covered for this week!':cash(r-S.money)+' still needed.'} Rent auto-deducts when ending Sunday.</p>`)+tr('Kitchen Groceries',num(S.stock)+' meals')+tr('Flat Cleanliness',num(S.clean)+'%')+row('history','list','View Activity Log'),`Week ${num(week())} • Day ${num(dow()+1)}/7`)
}
function historyView(){
 dialog('Activity Log',S.history.map(([d,t,m])=>`<div class="entry"><small>Day ${num(d)} • ${t}</small>${m}</div>`).join('')||'<p>No activity yet. Open Actions to get started!</p>','Last 40 entries')
}
function phone(){
 S.news=false;save();paint();
 dialog(person()[0]+"'s Phone",row('kit','bag','My Gear',cash(pocket()))+row('map','map','Vadodara Map')+row('issue','chat',issues[dow()][0],done('issue')?'Resolved':"Today's Crisis • Reply now")+row('ledger','wallet','Flat Ledger',cash(S.money)+(S.free?' • Free Roam':' • '+cash(rent())+' Sunday rent'))+row('bonds','heart','Contacts & Heritage Tour','Friends and landmarks across Vadodara')+row('history','list','Activity Log')+row('sleep','bed','End the Day'),person()[0]+' • '+time(S.t))
}
function issue(){
 const it=issues[dow()];S.news=false;save();paint();
 const option=(j,ic)=>({title:it[j],cost:it[j+1],min:it[j+2],line:it[j+3],ic,once:'issue',all:true,fun:8,house:dow()===4&&j===6?40:0});
 dialog(it[0],`<p class="quote">“${it[1]}”</p>`+(done('issue')?`<p>Today\'s crisis has been handled!</p>`:pick([option(2,'chat'),option(6,'tick')]))+row('phone','phone','Back to Phone'),"Today's Crisis");speechBox.speak([it[0],it[1]])
}
function bonds(){
 const h=heritageProgress(),visits=bag().visits||{};
 const heritageList=heritageSites.map(k=>row(S.loc===k?'actions':'travel:'+k,visits[k]?'tick':'pin',areas[k][0],visits[k]?'Visited':areas[k][3]+' • Visit landmark')).join('');
 dialog('Contacts & Heritage Tour','<p>Hang out often to unlock new lines. Reaching Bond 2 with Ramesh Kaka, Bhanuben, and Pranavbhai unlocks special perks.</p>'+Object.entries(locals).map(([k,n])=>row(S.loc===n[1]?'npc:'+k:'travel:'+n[1],'heart',n[0]+' • '+num(bond(k))+'/5',places[n[1]][0])).join('')+`<div class="line"><span>"Sanskari Nagari" Heritage Tour</span><b>${num(h.count)} / 7${h.done?' • +₹500':''}</b></div>`+bar(h.count/h.total*100,h.done?'#6aeda4':'var(--gold)')+`<p>${h.done?'All 7 heritage landmarks explored! +₹500 bonus earned.':'Visit all 7 major Vadodara landmarks to earn a +₹500 heritage bonus.'}</p>`+heritageList,'Vadodara Friends & Landmarks')
}
function dayEnd(){
 const last=!S.free&&dow()===6, poor=last&&S.money<rent();
 dialog('End the day?',tr('Daily Goals',num(count())+'/3')+tr('Today Income & Spend','+'+cash(S.income)+'   −'+cash(S.spent))+tr('Total Savings',cash(S.money))+tr('Sunday Rent',cash(S.free?0:rent()))+`<p>${last?(poor?'You are short '+cash(Math.max(0,rent()-S.money))+' for rent. Sleeping now ends the game.':'Rent will be deducted from your savings tonight.'):'Everyone heads back to Flat 102 and sleeps until 8:00 AM.'}</p><p>${S.clean<25?'The flat is messy, reducing sleep recovery and mood. ':''}${!done('issue')?(!S.free&&dow()===3?'Unpaid crisis will trigger a utility fine.':"Today's crisis is unresolved. Everyone's mood drops by 6."):''}</p>`+yes('next',poor?'Accept Defeat & Sleep':'Yes, Sleep Now','bed')+row('close','play','Keep Playing'),days[dow()]+' • '+time(S.t))
}
function nextDay(){
 let last=!S.free&&dow()===6,prev=rent();
 if(!tomorrow())return ending();window.city?.reset();
 paint();
 dialog(last?'Rent Paid!':days[dow()]+' Morning',`<div class="chips">${chip('wallet',cash(pocket()))}${chip('clean',num(S.clean)+'%')}${chip('bag',num(S.stock)+' meals')}</div>`+(last?`<p>Paid ${cash(prev)}. All four roommates survived another week! Next week\'s rent is ${cash(rent())}.</p>`:'')+`<p class="quote">${issues[dow()][0]}<br>“${issues[dow()][1]}”</p>`+yes('issue','Reply Now','chat')+row('close','sun','Start Day'),`Week ${num(week())} • Day ${num(S.day)}`)
}
function ending(){
 dialog('Missed Rent!',`<p>Jagdish Kaka says, “Pack your bags, boys. Next time go easy on the takeout!”</p>`+tr('Days Survived',num(S.day))+tr('Total Earnings',cash(S.total))+tr('Perfect Goal Days',num(S.wins))+tr('Short on Rent',cash(Math.max(0,rent()-S.money)))+yes('reset','Play Again','redo'),'Game Over')
}
function pause(){
 const gfxLabel={ultra:'Ultra',balanced:'Balanced',fast:'Fast'}[S.gfx]||'Ultra';
 dialog('Pause',yes('close','Resume Game','play')+row('gfx','sun','Graphics • '+gfxLabel,'Ultra / Balanced / Fast — adjust 3D visual quality')+row('free','map','Free Roam • '+(S.free?'ON':'OFF'),'Explore freely without rent, hunger, or fatigue')+row('speechToggle','volume','Dialogue Voice • '+(S.sound?'ON':'OFF'))+row('help','help','How to Play?')+row('toggle','chat','Spicy Talk • '+(S.rough?'ON':'OFF'),'Tap to toggle clean/spicy roommate banter')+row('tune',S.music?'volume':'mute','Music • '+(S.music?'ON':'OFF'))+row('sleep','moon','End the Day')+row('credits','help','Map & Voice Credits')+row('confirm','redo','Restart Game'),localOK?'Progress saves automatically on this device':'Storage unavailable on this device')
}
function help(){
 dialog('How to Play',`<p><b>Explore Vadodara</b> • Walk and turn with <b>WASD</b> or Arrow keys. Drag anywhere to look around, or use the left thumbstick on touch screens.</p><p>Hold <b>Shift</b> to sprint, press <b>Space</b> to jump, and <b>E</b> near anyone or any landmark to interact.</p><p><b>Vehicles & Driving Keys</b> • Press <b>V</b> for your scooter, <b>X</b> for your personal car (once unlocked), or walk up to any bike, car, or auto-rickshaw and press <b>E</b> to board/exit. Press <b>L</b> to toggle headlights, <b>H</b> to honk while driving (opens Help on foot), <b>Space</b> to brake, and <b>G</b> for Autopilot.</p><p><b>My Gear & Transfers</b> • Tap your character portrait (or press <b>B</b>) to change outfits, eat snacks, view photos, or buy car keys. Press <b>Q</b> for your signature ability. Tap your wallet to transfer cash between roommates.</p><p><b>Multi-Route Missions</b> • Take scooter parcels from <b>Khanderao Market → Manjalpur</b>, auto-rickshaw fares from <b>Vadodara Junction → Alkapuri</b>, Tiffin Express from <b>Fatehgunj → M.S. University</b> (bonus for Milind), or Camera Express from <b>Akota → Sursagar</b> (bonus for Krish). Beat the timer for a ₹200 speed bonus! Fast-traveling mid-mission cancels the run.</p><p><b>"Sanskari Nagari" Heritage Tour</b> • Visit all 7 iconic Vadodara landmarks — Laxmi Vilas Palace, Mandvi, Sursagar, Kirti Stambh, Sayaji Baug, Vadodara Junction, and M.S. University — to earn a <b>+₹500</b> bonus! Check progress in Gear (<b>B</b>) or Phone → Contacts.</p><p><b>Graphics & Rent</b> • Switch Graphics (Ultra / Balanced / Fast) anytime in Pause (<b>Esc</b>). Save ${cash(rent())} across all four pockets before Sunday night to pay rent!</p>`+yes('close',"Let's Play!",'play'),'Vadodara Bachelors')
}
function attempt(index){
 const a=choices[index];if(!a)return;
 if(a.link)return dispatch(a.link);
 const r=reason(a);
 if(r){if(r==='Not enough time left today')return dayEnd();return toast(r)}
 if(a.game==='ride'&&window.city){if(narrowView.matches&&!folded){folded=true;$('goals')?.classList.add('fold')}return window.city.startJob(a)}
 if(a.game==='cricket')openCricket(a);else if(a.game)mini(a);else finish(a)
}
function finish(a,win=false,played=false){
 if(reason(a))return toast(reason(a));
 const hadHeritage=!!bag().heritage;
 const reward=effect(a,win);dismiss();paint();window.city?.act(a,win);
 const gotHeritage=!hadHeritage&&!!bag().heritage;
 let result=win?(a.pay?'Awesome! +₹200 bonus':'Awesome! +8 bonus mood'):played?'Just missed it!':'';
 toast([gotHeritage?'Sanskari Nagari Explorer complete! +₹500':'',reward?'All 3 daily goals complete! +₹350':result,a.prize?'+'+cash(a.prize):a.pay?'+'+cash(a.pay+(win?200:0)):a.cost?'−'+cash(a.cost):a.dest?places[a.dest][0]:a.title,duration(a.min)].filter(Boolean).join('  •  '));
 if(a.line)voice(a.speaker??S.i,a.line,a.answer?[S.i,a.answer]:null);
 if(!S.free&&S.t>=1440)dayEnd()
}
const miniData={
 code:['Workflow Match','Match the exact icon sequence below.',['edit','work','star','clean']],
 ride:['Delivery Route','Tap the route checkpoints in order.',['home','pin','tea','bag']],
 cook:['Perfect Temper','Hit Stir when the needle lands in the green zone.','Stir Now'],
 photo:['Golden Frame','Hit Snap when the needle lands in the green zone.','Snap Photo'],
 beat:['Catch the Beat','Clap right when the needle enters the green zone.','Clap Now']
};
function mini(a){
 const [t,how,mode]=miniData[a.game],seq=Array.from({length:5},()=>Math.floor(Math.random()*4));
 const seqMode=Array.isArray(mode);
 const gameUI=seqMode?`<div class="seq">${seq.map(n=>`<i>${icon(mode[n],24)}</i>`).join('')}</div><div class="beats">${mode.map((k,i)=>button('match:'+i,icon(k,28),'round',['First','Second','Third','Fourth'][i])).join('')}</div>`:`<div class="track"><div></div><i id="needle"></i></div>`+yes('hit',mode,a.ic);
 dialog(t,`<p>${how}</p><div class="reward">${a.pay?'Nail it for an extra ₹200':'Nail it for +8 bonus mood'}</div>${gameUI}`+row('skip','time','Finish normally',desc(a)),a.title,'minigame');
 game={a,seq,step:0,seqMode};
 if(!seqMode)$('needle').animate([{left:'0%'},{left:'100%'}],{duration:1150,iterations:Infinity,direction:'alternate'})
}
function hit(){
 if(!game||game.seqMode)return;
 const el=$('needle'), rect=el?.parentNode?.getBoundingClientRect();
 if(!el||!rect?.width)return;
 const pos=(el.getBoundingClientRect().x+2-rect.x)/rect.width;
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
 case 'free':S.free=!S.free;if(S.free&&S.t>=1440){S.day++;S.t=480;S.tags={};S.bonus=false;S.worked=[0,0,0,0];S.income=S.spent=0;S.news=true}save();paint();if(!S.free&&S.t>=1440)return dayEnd();pause();return;
 case 'gfx':{const order=['ultra','balanced','fast'];S.gfx=order[(order.indexOf(S.gfx)+1)%order.length];save();window.city?.setGfx?.(S.gfx);pause();return;}
 case 'credits':return credits();
 case 'kit':return kit();
 case 'shop':return personalStore();
 case 'send':return transfer(+v);
 case 'pay':return transfer(+v,true);
 case 'tint':bag().look=(bag().look+1)%4;save();paint();return kit();
 case 'ability':return special();
 case 'repeat':return speechBox.repeat();
 case 'speechToggle':case 'sound':S.sound=!S.sound;save();paint();if(type==='speechToggle')pause();if(S.sound)voice(S.i,'Yes bro, loud and clear!');else{speechBox.stop();toast('Dialogue voice OFF')};return;
 case 'album':return album();
 case 'passer':return passerReply(+v);
 case 'talk':return talk(+v);
 case 'reply':return reply(+v,+b);
 case 'goal':return goal(v);
 case 'npc':return npc(v);
 case 'jobgo':return window.city?.continueJob();
 case 'jobstop':return window.city?.cancelJob();
 case 'flat':return window.city?.enter();
 case 'route':if(narrowView.matches&&!folded){folded=true;$('goals')?.classList.add('fold')}return window.city?.invoke('route:'+v);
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
 case 'confirm':return dialog('Restart Game?','<p>All current progress will be cleared.</p>'+yes('reset','Yes, Start Fresh','redo')+row('pause','play','Keep Playing'),'Day 1');
 case 'reset':S={...fresh(),rough:S.rough,music:S.music,sound:S.sound,gfx:S.gfx};ensurePersonal();window.city?.setGfx?.(S.gfx);window.city?.reset();save();dismiss();paint();return;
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
 if(['INPUT','TEXTAREA'].includes(e.target?.tagName))return;
 let k=e.key.toLowerCase();
 if(k==='escape'){e.preventDefault();pause();return}
 if(k>='1'&&k<='4'&&k.length===1)return switchTo(+k-1);
 if(k==='g')return window.city?.invoke('auto');
 if(k==='x')return window.city?.invoke('car');
 if(k==='l'){if(window.city&&!window.city.inside())window.city.invoke('lights');return}
 if(k==='h'){if(window.city?.riding?.())return window.city.invoke('horn');return dispatch('help')}
 const c={m:'map',p:'phone',a:'actions',b:'kit',q:'ability'}[k];if(c)dispatch(c)
});
$('jump').innerHTML=icon('jump');$('bike').innerHTML=icon('bike',25);$('run').innerHTML=icon('run');$('look').innerHTML=icon('cam');
document.title='Vadodara Bachelors';
if($('brand')){$('brand').innerHTML='<strong>Vadodara</strong><span>Bachelors</span>';$('brand').setAttribute('aria-label','Vadodara Bachelors • How to Play?')}
if($('guide'))$('guide').innerHTML='<span>WASD / Arrows</span> Walk &amp; Turn　•　Drag screen to look around';
if($('run'))$('run').title='Sprint';
if($('jump'))$('jump').title='Jump';
if($('bike'))$('bike').title='Scooter';
if($('look'))$('look').title='Camera';
if($('halt'))$('halt').title='Clear Route';
if($('stick'))$('stick').setAttribute('aria-label','Drag to move');
if($('street'))$('street').setAttribute('aria-label','Streets of Vadodara');
{const r=document.querySelector('.radar');if(r){r.title='Map';const b=r.querySelector('b');if(b)b.textContent='Map'}}
window.addEventListener('resize',()=>{
 const narrow=narrowView.matches;
 if(narrow!==wasNarrow){wasNarrow=narrow;folded=narrow;const g=$('goals');if(g)g.className=folded?'fold':''}
 placeTags()
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)music.pause();else musicState()});
document.addEventListener('pointerdown',()=>{if(S.music)musicState()},{once:true});
$('particles').innerHTML=Array.from({length:35},()=>`<i style="top:${Math.random()*100}%;left:${Math.random()*100}%;animation-delay:-${Math.random()*18}s;animation-duration:${10+Math.random()*9}s"></i>`).join('');
paint();if(S.ended)ending();
setTimeout(()=>['map','tidy','night','cha','market','work','lake'].forEach(k=>{let img=new Image();img.src='art/'+k+'.webp'}),2000)


// One over with a bouncing ball. Match state is kept separate until the last delivery.
function openCricket(a){
 dialog('Society Cup',`<div class="score"><b id="runs">0 / 6 balls</b><span>Target <b>18 runs</b></span></div>
 <div id="pitch"><div id="shadow"></div><div id="ball"></div><div id="bat"></div><span id="result">18 runs in 6 balls!</span></div>
 <div class="track pitchbar"><div></div><i id="needle"></i></div>
 <div class="deliveries" id="deliveries">${'<i>–</i>'.repeat(6)}</div>
 <p id="tip">Swing when the needle hits the green zone—nail the timing for a six! Win a ₹300 prize.</p>
 <button class="yes" id="shot" data-go="strike">Bowl First Ball</button>`,`${person()[0]} • 1 hr • Energy −10`,'cricket')
 game={a,cricket:true,scores:[],stage:'ready',total:0}
}
function strike(){
 const g=game;if(!g?.cricket)return;
 if(g.stage==='end'){
  const win=g.total>=18;
  const pick={...g.a,fun:win?40:18,prize:win?300:0,line:win?'Chai and bhajiya are on me tonight! Did you see that last six?':'Bro, the umpire was definitely on their payroll! Rematch tomorrow.'};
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
 $('bat').className='';$('shot').textContent='Swing Now!';$('result').hidden=true;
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
    $('runs').textContent=num(g.total)+' runs • '+num(g.scores.length)+'/6 balls';
    const end=g.scores.length>=6;
    $('result').textContent=end?(g.total>=18?'Society Cup Won! +₹300':'Tough Loss Today!'):({0:'Dot Ball!',1:'Single!',2:'Two Runs!',4:'FOUR!',6:'SIX!'})[g.runs];
    $('result').hidden=false;
    $('tip').textContent=end?'Total '+num(g.total)+' runs. Mood +'+num(g.total>=18?40:18)+' for all four!':g.total>=18?'Victory sealed! How big can you finish?':num(18-g.total)+' runs needed off '+num(6-g.scores.length)+' balls. Hit when the needle enters green.';
    g.stage=end?'end':'ready';$('shot').textContent=end?'Finish Match':'Next Delivery';$('shot').disabled=false;
    $('bat').className='';
    return
   }
  }
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
