
'use strict';
const GU='૦૧૨૩૪૫૬૭૮૯', num=n=>String(n).replace(/\d/g,d=>GU[d]),cash=n=>'₹'+num(n.toLocaleString('en-IN')), pad=n=>num(String(n).padStart(2,'0'));
const days=['સોમવાર','મંગળવાર','બુધવાર','ગુરુવાર','શુક્રવાર','શનિવાર','રવિવાર'];
const time=t=>(t<720?'સવાર':t<960?'બપોર':t<1140?'સાંજ':'રાત')+' '+pad(Math.floor(t/60)%12||12)+':'+pad(t%60);
const duration=m=>(m>=60?num(Math.floor(m/60))+' કલાક ':'')+(m%60?num(m%60)+' મિ.':'');
const people=[
['દેવ','કસરતનો કોચ','માલ પહોંચાડવામાં ₹૨૫૦ વધારે મળે. સફાઈમાં અડધો સમય લાગે.','કસરતનો વિડિયો બનાવો','અલ્યા, કાલે પગની કસરત કરાવી હતી. આજે પગથિયાં કોણ ચઢશે?'],
['પાર્થ','સોફ્ટવેર એન્જિનિયર','ઘરેથી કામ કરીને વધુ કમાય. ઑફિસમાં પણ ₹૨૦૦ વધારે મળે.','ઍપની ભૂલ સુધારો','સાલું વાઇફાઇ ફરી બંધ થઈ ગયું! કોણે બટન દબાવ્યું?'],
['ક્રિશ','ફોટોગ્રાફર','સૂરસાગરનાં ચિત્રોના ₹૩૫૦ વધારે મળે. દોસ્તોનો મિજાજ વધારે સુધારે.','જાહેરાતના ફોટા પાડો','સાલાઓ, ઘરની હાલત જુઓ! અહીં તો ફોટો પાડતાં કેમેરાય શરમાય.'],
['મિલિંદ','રસોઇયો','ઓછા સમયમાં બધાને જમાડે. બજારમાં સસ્તો સામાન અને કીટલી પર વધારે કમાણી.','વાનગીનું શૂટિંગ કરો','ભોસડીનાવ, મૅગી ખાઈને તપેલીમાં પાણી તો નાખતા જાઓ!']
];
const places={
home:['અકોટા','આપણો ફ્લૅટ','ખાવાનું, ઘરકામ અને આરામ',32,64],
cha:['ફતેગંજ','ચાની કીટલી','ચા, સેવ ઉસળ અને ગપ્પાં',40,32],
work:['અલકાપુરી','ઑફિસ','ચારેય માટે અલગ કામ',15,35],
market:['ખંડેરાવ માર્કેટ','શાકબજાર','કરિયાણું અને ડિલિવરી',75,76],
lake:['સૂરસાગર','તળાવની પાળ','ફોટા, સંગીત અને મોજ',80,36]
};
const locals={
r:['રમેશકાકા','cha',41,50,'બોલો ભાઈ, ચા કડક કે પછી પરીક્ષાનું પરિણામ જોઈને જાગી જશો?','તમારું ખાતું તો મારી ચોપડી કરતાં જાડું છે! આજની એક ચા મારા તરફથી.','કાકા, ખાંડ ઓછી ને આદુ ડબલ!','ચા આપીશ, પણ તપેલી ધોવા રોકાવું પડશે હોં!','એ કાકા, હું બે કપ ચા બનાવી દઉં?','ચલ, આજથી તારા નામની ચા કાઢું!'],
n:['નિશા','cha',66,50,'સાંભળ, કૉલેજના મહોત્સવનું પોસ્ટર બપોર પહેલાં જોઈએ. કોઈ ઓળખીતું છે?','અલ્યા કલાકાર! તારું પોસ્ટર આખી ફૅકલ્ટીમાં લાગ્યું. બીજું બનાવીશ?','હું જ બનાવી દઉં, પણ ચા તારી!','પાક્કું! ચા મારી ને સમોસાં કાકાના.','પહેલા તારી કૉલેજના કિસ્સા કહે.','કાલે મારો ફોન વાગ્યો. સરે એમનો ફોન શોધવા માંડ્યો!'],
b:['ભાનુબેન','market',31,58,'આવો બેટા, લીલાં શાક લઈ જાઓ. રોજ બહારનું ખાશો તો પેટ માથે ચડશે!','લે, તારું કોથમીર અલગ જ રાખ્યું છે. હજી પેલી તપેલી બાળે છે કે?','માસી, આટલી મોંઘી ટામેટી? સોનાની છે?','ભાવ કાપી દઉં, પણ પછી બીજી લારી પર જતો નહીં!','ચાલો, ટોપલા ગોઠવવામાં મદદ કરું.','હાશ! ભગવાન તારું ભલું કરે. આ થેલી તારી.'],
j:['જય','market',66,58,'મારે બે પાર્સલ માંજલપુર પહોંચાડવાનાં છે. પેટ્રોલ હું પુરાવી દઈશ. જઈશ?','આજે તું મળ્યો એટલે ચિંતા જ નહીં! એક નવો ઓર્ડર છે.','ચાવી લાવ, હમણાં પતાવીને આવું.','હેલ્મેટ પહેરી લેજે. પૈસા કરતાં માથું મોંઘું છે!','આ રવિવારે ક્રિકેટ રમવા આવીશ?','દોડવાનું તારે, હું તો અમ્પાયર!'],
p:['પ્રણવભાઈ','work',43,51,'ગ્રાહકને કાલનું કામ ગઈ કાલે જોઈતું હતું. કોફી પીવી છે કે સીધા કામે લાગીએ?','તારા કામની વાત મારે ઉપર સુધી કરવી પડી. આજનું મહેનતાણું વધાર્યું છે.','કામ બતાવો, હમણાં પતાવી દઉં.','સરસ! આજે સમયસર ઘરે જવા મળશે.','એક કપ કોફી થઈ જાય?','લઈ લે, એના પૈસા પગારમાંથી નહીં કાપું!'],
m:['મીરા','lake',31,48,'આ તડકો છે ત્યાં સુધીમાં બે ફોટા પાડી આપને. બાકીના હું સંભાળી લઈશ.','ગયા વખતના ફોટા લોકોને બહુ ગમ્યા. આજે ફરી સાથે કામ કરીએ?','ચલ, કેમેરો આપ.','વાહ! પાણીમાં પડતો પડછાયો તો જો!','તને વડોદરામાં સૌથી વધુ શું ગમે?','અહીં પાળે બેસી રહો તો અંધારું ક્યારે થાય એ ખબર જ ના પડે.'],
a:['અભિ','lake',73,61,'ભાઈ, ગરબો જમાવવો છે, તું તાળી આપીશ?','એય, આપણું ટોળું આવી ગયું! એક વાર ફરી થઈ જાય?','બે તાળી કે ત્રણ તાળી?','તું ચાલુ તો કર, બાકી બરોડા સંભાળી લેશે!','આ ગિટાર ક્યાંથી લીધું?','દોસ્તનું છે. છ મહિના થયા, હવે તો મારું જ કહેવાય ને?']
};
const goals={
meal:['સૌને જમાડો','home','food'],tidy:['ફ્લૅટ સાફ કરો','home','clean'],earn:['₹૧,૦૦૦ કમાઓ','work','work'],buy:['કરિયાણું લાવો','market','bag'],deliver:['પાર્સલ પહોંચાડો','market','bag'],studio:['ઑફિસનું કામ પતાવો','work','work'],play:['સાથે મોજ કરો','home','play'],tea:['કીટલી પર ચા પીઓ','cha','tea'],snap:['મીરાના ફોટા પાડો','lake','cam'],friend:['કોઈની સાથે વાત કરો','cha','chat'],garba:['ગરબા રમો','lake','sound'],crew:['બે દોસ્તો કમાય','work','wallet'],issue:['આજનો લોચો ઉકેલો','home','phone'],double:['₹૨,૦૦૦ કમાઓ','work','work'],homejob:['ઘરેથી કામ કરો','home','work']
};
const agenda=[['meal','tidy','earn'],['buy','deliver','issue'],['tea','studio','crew'],['tidy','snap','play'],['homejob','earn','friend'],['garba','buy','double'],['meal','issue','crew']];
const issues=[
['મકાનમાલિક • જગદીશકાકા','રવિવારે ભાડું ભૂલતા નહીં. અને ગેલેરીમાં કચરાની થેલી કોની છે?','કચરો નીચે મૂકી આવો',0,15,'ચાલો, આજે પાડોશીની ફરિયાદ તો નહીં આવે!','કાકાને ભાડાનો હિસાબ મોકલો',0,10,'જગદીશકાકાએ અંગૂઠો મોકલ્યો. હાશ!'],
['ચોકીદાર • મગનભાઈ','ટાંકી ખાલી છે. ટેન્કર આવ્યું છે, ડોલ લઈને નીચે આવો!','ચાર ડોલ ભરી લાવો',0,45,'બધા માટે પાણી આવી ગયું. દેવની આજની કસરત પણ થઈ ગઈ!','પાણીના કેરબા મંગાવો',160,10,'ચાલો, આજે તો નાહવા મળશે!'],
['પડોશી • હેતલબેન','રાતના બે વાગ્યે કોણ ગરબા ગાતું હતું? અમારે સવારે છોકરાંને સ્કૂલે મોકલવાનાં છે!','માફી માગીને ચા પીવડાવો',40,20,'હેતલબેને ગરબાની બે નવી કડીઓ શીખવાડી!','ઊંચો અવાજ બંધ કરવાનું વચન આપો',0,10,'અવાજ ઓછો, મોજ એટલી જ.'],
['ક્રિશ','અલ્યા, વીજળીનું બિલ ભરવાનું રહી ગયું! સાલી છેલ્લી તારીખ આજે જ છે.','હમણાં જ બિલ ભરો',350,5,'વીજળીનું બિલ ભરાઈ ગયું.','જૂનાં છાપાં વેચીને બિલ ભરો',100,60,'પસ્તી ગઈ, વીજળી બચી!'],
['મમ્મી','બેટા, શાક ખાય છે ને? એક વાર વિડિયો ફોન કર. રૂમ પણ બતાવજે.','મમ્મીને ફોન કરો',0,35,'મમ્મીએ દેવને પણ પૂછી લીધું કે વહુ ક્યારે લાવશે.','પહેલાં રૂમ ગોઠવો, પછી ફોન કરો',0,60,'મમ્મીએ કહ્યું કે બીજા ત્રણને પણ મારો આશીર્વાદ આપજે.'],
['દેવ','ભાઈ, સ્કૂટરનું ટાયર બેસી ગયું. કાલે કામે કોણ મૂકશે?','પંક્ચર કરાવી આવો',90,25,'હવા ભરાઈ ગઈ. ક્રિશની હવા કાઢવાની બાકી છે!','સાધનો લઈ જાતે સાંધો',0,60,'એક કલાક લાગ્યો, પણ પૈસા બચ્યા!'],
['જગદીશકાકા','આજે રાતે ભાડું લઈશ. પછી ફરિયાદ નહીં ચાલે. પૈસા ભેગા થયા કે નહીં?','ચારેયનો હિસાબ મેળવો',0,20,'હિસાબ તૈયાર. સૂતી વખતે ભાડું આપોઆપ કપાશે.','કાકાને ચા પર બોલાવો',60,30,'કાકા ખુશ થયા. ભાડું તો પૂરું જ લેશે!']
];
const key='baroda.flat.01';
const fresh=()=>({day:1,t:480,loc:'home',i:1,money:2450,pockets:[520,860,640,430],sound:true,stock:2,clean:34,men:[[91,50,75],[85,58,82],[72,46,90],[80,65,69]],friends:{},jobs:[0,0,0,0],worked:[0,0,0,0],tags:{},income:0,spent:0,bonus:false,music:false,rough:true,history:[],wins:0,total:0,news:true,ended:false});
let S=fresh(),localOK=true;
try{const ob=JSON.parse(localStorage.getItem(key));if(ob&&ob.men&&(places[ob.loc]||ob.street?.mapVer))S=ob}catch{localOK=false}
function save(){try{localStorage.setItem(key,JSON.stringify(S));localOK=true}catch{localOK=false}}
const dow=()=> (S.day-1)%7, week=()=>Math.ceil(S.day/7), rent=()=>Math.min(19000,12000+(week()-1)*1000);
const stats=()=>S.men[S.i], person=()=>people[S.i], done=k=>!!S.tags[k], clip=v=>Math.max(0,Math.min(100,v)), todays=()=>agenda[dow()], count=()=>todays().filter(done).length;
const nameOf=id=>locals[id][0], bond=id=>S.social?.[S.i]?.[id]||0;
const say=t=>S.rough?t:t.replace(/ભોસડીનાવ|સાલાઓ|ચૂતીયાઓ|હરામખોરો/g,'યાર').replace(/સાલું|સાલી/g,'આ').replace(/સાલા|ગધેડા|લોડા|ચૂતિયા/g,'ભાઈ');
function note(t){S.history.unshift([S.day,time(S.t),t]);S.history.length=Math.min(40,S.history.length)}
function fund(v,house=false){
 if(house&&v<0){
  let due=-v;
  for(let j=0;j<4;j++){let cut=Math.min(S.pockets[j],Math.floor(-v/4));S.pockets[j]-=cut;due-=cut}
  for(let j=0;j<4&&due>0;j++){const rest=Math.min(due,S.pockets[j]);S.pockets[j]-=rest;due-=rest}
 }else S.pockets[S.i]+=v;
 S.money+=v;if(v>0){S.income+=v;S.total+=v}else S.spent-=v}
function effect(a,win=false){
 const mins=a.min||0, i=S.i;
 S.t+=mins;
 if(S.free&&S.t>=1440){S.day++;S.t=480;S.tags={};S.bonus=false;S.worked=[0,0,0,0];S.income=S.spent=0;S.news=true}
 if(a.cost)fund(-a.cost);
 if(a.prize)fund(a.prize);
 if(a.pay){fund(a.pay+(win?200:0));S.worked[i]++;S.jobs[i]++}
 S.stock+=(a.food||0);
 S.clean=clip(S.clean+(a.house||0));
 S.men.forEach((p,j)=>{
  p[1]=clip(p[1]-(S.free?0:Math.round(mins/15)));
  if(j===i)p[0]=clip(p[0]-(S.free?0:a.use||0)+(a.energy||0));
  if(j===i||a.all){p[1]=clip(p[1]+(a.fill||0));p[2]=clip(p[2]+(a.fun||0)+(win?8:0))}
 });
 if(a.visit)S.gear[i].visits[a.visit]=true;
 if(a.item)S.gear[i].items[a.item]=(S.gear[i].items[a.item]||0)+1;
 if(a.useItem)S.gear[i].items[a.useItem]--;
 if(a.special)S.gear[i].level++;
 if(a.npc){S.social[S.i][a.npc]=Math.min(5,bond(a.npc)+1);S.tags.friend=true}
 if(a.dest)S.loc=a.dest;
 if(a.once)S.tags[a.once]=true;
 (a.tags||[]).forEach(x=>S.tags[x]=true);
 if(S.worked.filter(Boolean).length>=2)S.tags.crew=true;
 if(S.income>=1000)S.tags.earn=true;
 if(S.income>=2000)S.tags.double=true;
 note(person()[0]+' • '+a.title+(a.prize?'  +'+cash(a.prize):'')+(a.pay?'  +'+cash(a.pay+(win?200:0)):'')+(a.cost?'  −'+cash(a.cost):''));
 let reward=false;
 if(count()===3&&!S.bonus){reward=S.bonus=true;S.wins++;fund(350);note('આજનાં ત્રણેય કામ પૂરાં!  +₹૩૫૦')}
 save();return reward
}
function reason(a){
 if(a.useItem&&!S.gear[S.i].items[a.useItem])return "સામાન નથી";
 if(a.once&&done(a.once))return 'આજે થઈ ગયું';
 if(a.dest&&a.dest===S.loc)return 'અહીં જ છો';
 if(!S.free&&a.close&&S.t+a.min>a.close)return 'આજે કામનો સમય પૂરો';
 if(!S.free&&S.t+(a.min||0)>1440)return 'આજ માટે સમય નથી';
 if(S.pockets[S.i]<(a.cost||0))return 'પૈસા ઓછા છે';
 if(S.stock+(a.food||0)<0)return 'કરિયાણું ખૂટી ગયું';
 if(!S.free&&stats()[0]<(a.use||0))return 'પહેલાં આરામ કરો';
 if(!S.free&&a.pay&&stats()[1]<12)return 'પહેલાં કંઈક ખાઓ';
 if(!S.free&&a.pay&&stats()[2]<12)return 'પહેલાં થોડી મોજ કરો';
 return '';
}
function tomorrow(){
 if(dow()===6&&!S.free){
  if(S.money<rent()){S.ended=true;save();return false}
  fund(-rent(),true);note('ભાડું ચૂકવ્યું  −'+cash(rent()))
 }
 const bad=S.clean<25;
 const issue=!S.free&&dow()===3&&!done('issue');
 if(issue){let charge=Math.min(S.money,450);fund(-charge,true);note('વીજળી અને દંડ  −'+cash(charge))}
 S.men.forEach(p=>{p[0]=clip(p[0]+(S.t>1320?45:66)-(bad?15:0)); p[1]=clip(p[1]-16);p[2]=clip(p[2]+(bad?-14:6)-(p[1]<15?10:0)-(done('issue')?0:6))});
 S.t=480;S.day++;S.tags={};S.loc='home';S.spent=0;S.income=0;S.clean=clip(S.clean-24);S.worked=[0,0,0,0];S.news=true;S.bonus=false;
 save();return true
}


function actions(){
 const i=S.i,chef=i===3,cam=i===2,pro=i===1,strong=i===0,lvl=Math.min(200,Math.floor(S.jobs[i]/3)*50);
 const work={title:person()[3],ic:'work',min:150,use:27,pay:1000+(pro?200:0)+(bond('p')>=2?150:0)+lvl,fun:-7,once:'office'+i,tags:['studio'],npc:'p',game:'code',line:'આજે તો પ્રણવભાઈએ એકેય ફેરફાર ના કરાવ્યો. આ ચમત્કાર છે!'};
 const cook={title:chef?'ચાર જણ માટે ખીચડી બનાવો':'બધા માટે બટાકાપૌંઆ બનાવો',ic:'food',min:chef?20:35,food:-1,fill:chef?84:60,all:true,house:-7,fun:5,game:'cook',tags:['meal'],line:'ચમચી છોડ, તપેલીમાંથી જ ખાઈ લે! વાસણ તો ઓછાં થાય.'};
 const market={title:'બે ટંકનું કરિયાણું લો',min:15,cost:(chef?135:175)-(bond('b')>=2?25:0),food:2,tags:['buy'],npc:'b',ic:'bag',line:'કોથમીર મફત મળી એટલે ખરીદી સફળ ગણાય!'};
 const ride={title:'માંજલપુરમાં પાર્સલ પહોંચાડો',min:90,use:19,pay:(strong?850:600)+lvl,once:'delivery'+i,game:'ride',npc:'j',ic:'bag',tags:['deliver'],line:'સાલા, ગલીમાં ઘર નંબર સાત પછી સીધો સત્તર! તોય શોધી કાઢ્યું.'};
 const snap={title:'પાળ પર ફોટા પાડો',min:75,use:14,pay:(cam?900:550)+lvl,once:'snap'+i,game:'photo',npc:'m',ic:'cam',tags:['snap'],line:'આ ફોટાને તો ફિલ્ટરની પણ જરૂર નથી!'};
 const garba={title:'દોસ્તો સાથે ગરબા રમો',min:45,use:10,fun:cam?44:30,all:true,npc:'a',ic:'sound',game:'beat',tags:['garba','play'],line:'આ તો શરૂઆત છે ભાઈ! હવે પગ ભલે કાલે દુખે.'};
 const tea={title:'આદુવાળી ચા પીઓ',ic:'tea',min:15,cost:bond('r')>=2&&!done('tea')?0:15,energy:19,fill:6,fun:7,tags:['tea'],npc:'r',line:'હાશ! હવે મગજનું બટન ચાલુ થયું.'};
 const poster={title:'નિશાનું પોસ્ટર બનાવો',min:60,pay:cam?650:450,use:10,game:'code',tags:['poster'],once:'poster',npc:'n',ic:'edit',line:'નિશા, નામ મોટું લખ્યું છે ને તારીખ પણ સાચી છે. હવે ચા ક્યાં?'};
 const snacks={title:'સૌને સેવ ઉસળ ખવડાવો',min:30,cost:200,fill:72,all:true,fun:10,tags:['meal'],npc:'r',ic:'food',line:'બોસ, સેવ ઉસળમાં તીખું ઓછું કીધું હતું! પાણી આપો જલદી!'};
 const clean={title:'કચરો વાળો ને પોતું મારો',min:strong?25:50,use:strong?8:14,fun:7,house:70,ic:'clean',once:'tidy',all:true,line:'અલ્યા, આ સોફા નીચેથી મળેલું મોજું કોનું છે? એ તો જાતે જ ચાલે છે!'};
 const homejob={title:pro?'ઘરેથી વેબસાઇટ બનાવો':'ઘરેથી નાનું કામ કરો',min:120,pay:(pro?900:550)+lvl,use:20,fun:-5,ic:'work',game:'code',once:'remote'+i,tags:['homejob'],line:'બે કલાકના કામમાં અડધો કલાક તો અવાજ આવે છે કે નહીં એમાં ગયો!'};
 const play={title:'સાથે વિડિયો ગેમ રમો',min:45,fun:cam?42:26,all:true,house:-4,ic:'play',game:'beat',tags:['play'],line:'એ ચૂતિયા, હારી ગયો એટલે હવે બટન ખરાબ હતું એમ? ફરી રમ!'};
 const eat={title:'ચાર થાળી મંગાવો',min:30,cost:320,fill:85,fun:9,all:true,house:-8,tags:['meal'],ic:'food',line:'ચાર થાળી અને પાંચ પાપડ. હવે ભાઈબંધીની ખરી કસોટી છે.'};
 const sleep={title:'આજનો દિવસ પૂરો કરો',ic:'bed',link:'sleep',hint:'સવાર સુધી બધા આરામ કરશે'};
 const rest={title:'થોડી ઊંઘ ખેંચો',min:45,energy:36,fun:6,ic:'bed',line:'મને પાંચ મિનિટ વધારે સૂવા દીધો હોત તો સપનામાં ભાડું પણ ભરી દેત.'};
 const visit={title:'ચા બનાવવામાં મદદ કરો',min:60,pay:chef?600:350,use:9,once:'serve'+i,npc:'r',game:'cook',ic:'tea',line:'લાવ કાકા, આજે ચાની લારી હું ચલાવું!'};
 const walk={title:'તળાવની પાળ પર બેસો',min:30,fun:23,energy:15,ic:'lake',line:'બધાં ટેન્શન ગયાં પાણીમાં. અહીં તો રોજ આવવું જોઈએ.'};
 const meet={title:'સાથે કોફી પીઓ',min:15,energy:15,fun:8,ic:'tea',npc:'p',once:'coffee'+i,line:'કોફી મફત છે એવું પહેલાં કહેવું હતું ને!'};
 const farm={title:'ટોપલા ગોઠવી આપો',min:45,use:10,food:1,fun:4,npc:'b',once:'farm',ic:'bag',tags:['buy'],line:'માસીએ શાકની સાથે અથાણું પણ આપ્યું. આજનો દિવસ સુધરી ગયો!'};
 const cricket={title:'ગલી ક્રિકેટ રમો',min:60,use:10,fun:18,all:true,game:'cricket',once:'cricket',ic:'trophy',tags:['play']};
 return {home:[cook,clean,homejob,play,rest,eat,cricket,sleep],market:[market,ride,farm],lake:[snap,garba,walk],work:[work,meet],cha:[tea,snacks,poster,visit],kitchen:[cook,eat],rest:[rest,play,sleep],r:[tea,snacks,visit],b:[market,farm],j:[ride],n:[poster],p:[work,meet],m:[snap],a:[garba]}
}
const chats=[
[
['પાર્થ, સોફો ખાલી કર! આજે બધાને દંડબેઠક કરાવું.','પહેલાં તું જાતે ત્યાંથી ઊભો તો થા!','પહેલાં વાસણ ઊંચક, એ પણ કસરત જ છે.'],
['આટલી ટિફિનની થેલીઓ કોની?','કેમ, તારી કસરતના ડબ્બા નથી?','ભૂખ લાગી હતી યાર, ભૂલ થઈ ગઈ!']
],[
['અલ્યા, ગઈ રાતે નેટ બંધ હતું. કોણે બિલ ભર્યું?','મેં તો તને જ પૈસા મોકલ્યા હતા સાલા!','ફરી ચાલુ કરીને જો, એન્જિનિયર સાહેબ.'],
['કામ પત્યું, હવે ચા પીવા લઈ જાઓ.','ચા ના બહાને આખું ફતેગંજ ફરી આવીએ.','ચા મળશે, એ પહેલાં તું કપ ધોઈ લાવ!']
],[
['ફ્લૅટનો એક ફોટો પાડું? મમ્મીને મોકલવો છે.','હરામખોર, મમ્મી તરત ઘરે બોલાવી લેશે!','ફોટો પાડ, પણ પેલી ચડ્ડી હટાવ.'],
['અલ્યા, ગરબા રમવા જવાનું પાક્કું ને?','તું કપડાં કાઢ ત્યાં સુધીમાં તો નવરાત્રિ પતી જશે!','પાક્કું! પહેલાં મારો ચાર્જર પાછો આપ.']
],[
['મારા બચાવેલા બે ગુલાબજાંબુ કોણ ઝાપટી ગયું?','મેં એક જ ખાધું, બીજું તો એકલું પડી ગયું હતું!','ફ્રિજ પર તાળું મારી દે ભાઈ.'],
['આજે રસોડામાં કોણ? હું તો હડતાળ પર છું.','તું બેસ, આજે અમે દાળ બાળીએ.','બહારથી મંગાવીએ, તારે પણ રજા જોઈએ ને!']
]];
const extra=[
['સવારથી શરીર દુખે છે. આજે કોચને કોણ કોચિંગ આપશે?', 'આજે આરામ કર, હું ડિલિવરી સંભાળી લઈશ.','કમાવા તો જવું જ પડશે યાર.'],
['મારો કોડ ચાલે છે. હવે એને હાથ લગાડતાં પણ ડર લાગે છે!', 'અડતો નહીં. પગાર આવે પછી જ જોજે.','હવે એક ઍપ વાસણ ધોવાની પણ બનાવ.'],
['તળાવના ત્રેપન ફોટા પાડ્યા. એક તો પસંદ કર.', 'જેમાં હું દેખાઉં છું એ પાક્કો.','પહેલાં મારું ડબલ ચીન હટાવ.'],
['મીઠું થોડું વધારે પડ્યું કે શું?', 'થોડું? સાલા, પાણી પણ તરસ્યું થઈ ગયું!','વાંધો નહીં, આજે છાશ વધારે પીશું.']
];

