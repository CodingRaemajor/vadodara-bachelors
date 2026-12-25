'use strict';
const num=n=>String(n),cash=n=>'₹'+n.toLocaleString('en-IN'), pad=n=>String(n).padStart(2,'0');
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const time=t=>(t<720?'Morning':t<960?'Afternoon':t<1140?'Evening':'Night')+' '+pad(Math.floor(t/60)%12||12)+':'+pad(t%60);
const duration=m=>(m>=60?Math.floor(m/60)+' hr ':'')+(m%60?m%60+' min':'');
const people=[
['Dev','Fitness Coach','Earns ₹250 extra on deliveries. Cleans the flat in half the time.','Record a workout reel','Bro, we did leg day yesterday. Who is climbing the stairs today?'],
['Parth','Software Engineer','Earns more working from home and ₹200 extra at the office.','Fix the client app bug','Man, the Wi-Fi died again! Who tripped the router switch?'],
['Krish','Photographer','Earns ₹350 extra on Sursagar shoots. Boosts everyone\'s mood faster.','Shoot an ad campaign','Guys, look at this flat! Even my camera is too embarrassed to focus here.'],
['Milind','Chef','Cooks for everyone fast. Gets cheaper groceries and earns more at the chai stall.','Film a recipe reel','Bastards, if you eat Maggi straight out of the pan, at least soak it in water!']
];
const places={
home:['Akota','Our Flat','Food, chores, and chilling',32,64],
cha:['Fatehgunj','Chai Tapri','Chai, sev usal, and banter',40,32],
work:['Alkapuri','The Office','Hustle and side gigs for all four',15,35],
market:['Khanderao Market','Sabzi Mandi','Groceries and parcel runs',75,76],
lake:['Sursagar','Lakefront','Photos, garba, and sunset vibes',80,36]
};
const locals={
r:['Ramesh Kaka','cha',41,50,'Tell me beta, strong ginger chai or will checking your grades wake you up?','Your tab is thicker than my ledger! Today\'s first cup is on the house.','Kaka, less sugar and double ginger!','Chai coming right up, though you\'re staying to scrub the kettle!','Hey Kaka, let me brew two cups for the rush?','Deal! From today that\'s our signature house blend.'],
n:['Nisha','cha',66,50,'Listen, I need the college fest poster before noon. Know any designer?','Whoa, artist! Your poster is all over the faculty noticeboard. Ready for round two?','I\'ll design it right now—just sponsor the chai!','Deal! Chai is on me, samosas are on Kaka.','First tell me some campus gossip.','Yesterday my phone rang in class—and the professor started searching his own pocket!'],
b:['Bhanuben','market',31,58,'Come beta, grab fresh greens. Eating outside daily will wreck your stomach!','Look, I saved fresh coriander just for you. Still burning that poor frying pan?','Aunty, tomatoes this pricey? Are they plated in gold?','Fine, special discount for you—just don\'t sneak off to the next cart!','Come on, let me help stack those crates.','Bless you! Here, take this extra bag of veggies.'],
j:['Jay','market',66,58,'Got two urgent parcels for Manjalpur. Petrol is on me—you in?','Good thing you showed up! Just got another delivery order.','Toss me the keys, I\'ll zip right back.','Wear a helmet, bro. Your head costs more than the payout!','Joining us for Sunday cricket?','You do the running—I\'m strictly the umpire!'],
p:['Pranavbhai','work',43,51,'The client wanted yesterday\'s build the day before. Coffee first or straight to work?','I had to pitch your work upstairs. Got your pay bumped for today.','Show me the ticket, I\'ll knock it out now.','Nice! Looks like we actually leave on time today.','Up for a quick coffee break?','Grab a cup—and no, I won\'t dock it from your pay!'],
m:['Meera','lake',31,48,'Catch this golden sunlight and snap a couple frames for me? I\'ll handle the edits.','Everyone loved our last shoot. Up for another lakeside session?','Pass the camera, I\'m ready.','Whoa! Look at that reflection shimmering on Sursagar!','What do you love most about Vadodara?','Sit by the lake edge and you lose track of when dusk turns to night.'],
a:['Abhi','lake',73,61,'Bro, setting up an impromptu garba circle—you in for the clap?','Hey, the squad is here! One more round?','Two-clap or three-clap?','You start the beat—Baroda will join right in!','Where\'d you score that guitar?','Borrowed from a friend. Six months later, it\'s basically mine now.']
};
const goals={
meal:['Feed everyone','home','food'],tidy:['Clean the flat','home','clean'],earn:['Earn ₹1,000','work','work'],buy:['Buy groceries','market','bag'],deliver:['Deliver a parcel','market','bag'],studio:['Finish office work','work','work'],play:['Hang out together','home','play'],tea:['Have chai at Fatehgunj','cha','tea'],snap:['Shoot photos for Meera','lake','cam'],friend:['Chat with someone','cha','chat'],garba:['Dance garba','lake','sound'],crew:['Two roommates earn','work','wallet'],issue:['Solve today\'s crisis','home','phone'],double:['Earn ₹2,000','work','work'],homejob:['Work from home','home','work']
};
const agenda=[['meal','tidy','earn'],['buy','deliver','issue'],['tea','studio','crew'],['tidy','snap','play'],['homejob','earn','friend'],['garba','buy','double'],['meal','issue','crew']];
const issues=[
['Landlord • Jagdish Kaka','Don\'t forget Sunday rent. Also, whose trash bag is sitting on the balcony?','Take the trash downstairs',0,15,'Alright, no neighbour complaints today at least!','Send Kaka the rent tally',0,10,'Jagdish Kaka replied with a thumbs-up. Crisis averted!'],
['Watchman • Maganbhai','Overhead tank is dry! The water tanker just pulled in—bring buckets down!','Haul four buckets upstairs',0,45,'Water is sorted for everyone—and Dev got his workout in!','Order water jars instead',160,10,'Nice, at least everyone gets a shower today!'],
['Neighbour • Hetalben','Who was blasting garba music at 2 AM? My kids have school in the morning!','Apologize and share chai',40,20,'Hetalben ended up teaching us two new garba verses!','Promise to keep the volume down',0,10,'Lower volume, same good vibes.'],
['Krish','Bro, nobody paid the electricity bill! Bloody due date is literally today.','Pay the bill right now',350,5,'Electricity bill cleared just in time.','Sell old newspapers to pay',100,60,'Scrap paper gone, lights saved!'],
['Mom','Beta, are you eating proper veggies? Call me on video—and show me your room too.','Video call Mom now',0,35,'Mom even asked Dev when he\'s bringing home a bride.','Tidy the room first, then call',0,60,'Mom sent her blessings to all three roommates as well.'],
['Dev','Bro, the scooter tire went completely flat. Who\'s dropping us to work tomorrow?','Get the puncture fixed',90,25,'Tire is pumped up. Only Krish\'s ego left to deflate!','Patch the tube yourself',0,60,'Took an hour, saved ninety bucks!'],
['Jagdish Kaka','Collecting rent tonight—no excuses this time. Is the cash pooled together?','Tally all four pockets',0,20,'Accounts ready. Rent will auto-deduct at bedtime.','Invite Kaka for chai first',60,30,'Kaka smiled—and still charged the full rent!']
];
const key='baroda.flat.01';
const heritageSites=['palace','mandvi','lake','kirti','garden','station','msu'];
const fresh=()=>({day:1,t:480,loc:'home',i:1,money:2450,pockets:[520,860,640,430],sound:true,gfx:'ultra',stock:2,clean:34,men:[[91,50,75],[85,58,82],[72,46,90],[80,65,69]],friends:{},jobs:[0,0,0,0],worked:[0,0,0,0],tags:{},income:0,spent:0,bonus:false,music:false,rough:true,history:[],wins:0,total:0,news:true,ended:false});
let S=fresh(),localOK=true;
try{const ob=JSON.parse(localStorage.getItem(key));if(ob&&ob.men&&(places[ob.loc]||ob.street?.mapVer))S=ob}catch{localOK=false}
function save(){try{localStorage.setItem(key,JSON.stringify(S));localOK=true}catch{localOK=false}}
const dow=()=> (S.day-1)%7, week=()=>Math.ceil(S.day/7), rent=()=>Math.min(19000,12000+(week()-1)*1000);
const stats=()=>S.men[S.i], person=()=>people[S.i], done=k=>!!S.tags[k], clip=v=>Math.max(0,Math.min(100,v)), todays=()=>agenda[dow()], count=()=>todays().filter(done).length;
const nameOf=id=>locals[id][0], bond=id=>S.social?.[S.i]?.[id]||0;
const say=t=>S.rough?t:t.replace(/\b(bastards|idiots|morons)\b/gi,'buddies').replace(/\b(bloody|freaking|damn)\b/gi,'total').replace(/\b(crap|hell)\b/gi,'mess');
function note(t){S.history.unshift([S.day,time(S.t),t]);S.history.length=Math.min(40,S.history.length)}
function heritageProgress(i=S.i){
 const g=S.gear?.[i],visits=g?.visits||{};
 const visited=heritageSites.filter(k=>!!visits[k]);
 return {visited,count:visited.length,total:heritageSites.length,done:!!g?.heritage}
}
function checkHeritage(i=S.i){
 const g=S.gear?.[i];
 if(!g||g.heritage)return false;
 if(!heritageSites.every(k=>g.visits?.[k]))return false;
 g.heritage=true;S.tags.heritage=true;
 const prev=S.i;S.i=i;
 fund(500);
 note(people[i][0]+' • "Sanskari Nagari" Heritage Tour  +₹500');
 S.i=prev;
 save();
 return true
}
function fund(v,house=false){
 if(house&&v<0){
  let due=-v,spent=0;
  for(let j=0;j<4;j++){let cut=Math.min(S.pockets[j],Math.floor(-v/4));S.pockets[j]-=cut;due-=cut;spent+=cut}
  for(let j=0;j<4&&due>0;j++){const rest=Math.min(due,S.pockets[j]);S.pockets[j]-=rest;due-=rest;spent+=rest}
  S.money-=spent;S.spent+=spent;return
 }
 const delta=v<0?-Math.min(S.pockets[S.i],-v):v;
 S.pockets[S.i]+=delta;S.money+=delta;
 if(delta>0){S.income+=delta;S.total+=delta}else S.spent-=delta
}
function effect(a,win=false){
 const mins=a.min||0, i=S.i;
 S.t+=mins;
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
 if(S.gear?.[i]){
  if(a.visit)S.gear[i].visits[a.visit]=true;
  if(a.dest)S.gear[i].visits[a.dest]=true;
  if(a.item)S.gear[i].items[a.item]=(S.gear[i].items[a.item]||0)+1;
  if(a.useItem)S.gear[i].items[a.useItem]=Math.max(0,(S.gear[i].items[a.useItem]||0)-1);
  if(a.special)S.gear[i].level++;
 }
 if(a.npc){S.social[S.i][a.npc]=Math.min(5,bond(a.npc)+1);S.tags.friend=true}
 if(a.dest)S.loc=a.dest;
 if(a.once)S.tags[a.once]=true;
 (a.tags||[]).forEach(x=>S.tags[x]=true);
 if(S.worked.filter(Boolean).length>=2)S.tags.crew=true;
 if(S.income>=1000)S.tags.earn=true;
 if(S.income>=2000)S.tags.double=true;
 note(person()[0]+' • '+a.title+(a.prize?'  +'+cash(a.prize):'')+(a.pay?'  +'+cash(a.pay+(win?200:0)):'')+(a.cost?'  −'+cash(a.cost):''));
 checkHeritage(i);
 let reward=false;
 if(count()===3&&!S.bonus){reward=S.bonus=true;S.wins++;fund(350);note('All 3 daily goals complete!  +₹350')}
 if(S.free&&S.t>=1440){S.day++;S.t=480;S.tags={};S.bonus=false;S.worked=[0,0,0,0];S.income=S.spent=0;S.news=true}
 save();return reward
}
function reason(a){
 if(a.useItem&&!S.gear?.[S.i]?.items?.[a.useItem])return 'No items left';
 if(a.once&&done(a.once))return 'Already done today';
 if(a.dest&&a.dest===S.loc)return 'Already here';
 if(!S.free&&a.close&&S.t+a.min>a.close)return 'Too late for this shift today';
 if(!S.free&&S.t+(a.min||0)>1440)return 'Not enough time left today';
 if(S.pockets[S.i]<(a.cost||0))return 'Not enough cash in pocket';
 if(S.stock+(a.food||0)<0)return 'Out of groceries';
 if(!S.free&&stats()[0]<(a.use||0))return 'Get some rest first';
 if(!S.free&&a.pay&&stats()[1]<12)return 'Eat something first';
 if(!S.free&&a.pay&&stats()[2]<12)return 'Boost your mood first';
 return '';
}
function tomorrow(){
 if(dow()===6&&!S.free){
  if(S.money<rent()){S.ended=true;save();return false}
  fund(-rent(),true);note('Paid weekly rent  −'+cash(rent()))
 }
 const bad=S.clean<25;
 const issue=!S.free&&dow()===3&&!done('issue');
 if(issue){let charge=Math.min(S.money,450);fund(-charge,true);note('Utility bill & late fine  −'+cash(charge))}
 S.men.forEach(p=>{p[0]=clip(p[0]+(S.t>1320?45:66)-(bad?15:0)); p[1]=clip(p[1]-16);p[2]=clip(p[2]+(bad?-14:6)-(p[1]<15?10:0)-(done('issue')?0:6))});
 S.t=480;S.day++;S.tags={};S.loc='home';S.spent=0;S.income=0;S.clean=clip(S.clean-24);S.worked=[0,0,0,0];S.news=true;S.bonus=false;
 save();return true
}


function actions(){
 const i=S.i,chef=i===3,cam=i===2,pro=i===1,strong=i===0,lvl=Math.min(200,Math.floor(S.jobs[i]/3)*50);
 const work={title:person()[3],ic:'work',min:150,use:27,pay:1000+(pro?200:0)+(bond('p')>=2?150:0)+lvl,fun:-7,once:'office'+i,tags:['studio'],npc:'p',game:'code',line:'Pranavbhai didn\'t ask for a single revision today. Must be a miracle!'};
 const cook={title:chef?'Cook khichdi for everyone':'Make poha for all four',ic:'food',min:chef?20:35,food:-1,fill:chef?84:60,all:true,house:-7,fun:5,game:'cook',tags:['meal'],line:'Skip the plates—eat straight out of the pot! Fewer dishes to wash.'};
 const market={title:'Buy groceries for two meals',min:15,cost:(chef?135:175)-(bond('b')>=2?25:0),food:2,tags:['buy'],npc:'b',ic:'bag',line:'Got free coriander tossed in, so the market run is officially a win!'};
 const ride={title:'Deliver parcels to Manjalpur',min:90,use:19,pay:(strong?850:600)+lvl,once:'delivery'+i,game:'ride',npc:'j',ic:'bag',tags:['deliver'],pickupKey:'market',destKey:'manjal',rideKind:'bike',bonusSec:100,pickupMsg:'Ride to the yellow beacon at Khanderao Market to grab parcels from Jay.',dropMsg:'Parcels loaded! Reach Manjalpur within 100 seconds for a ₹200 speed bonus.',line:'House number seven right next to seventeen in that lane—still tracked it down!'};
 const autoRide={title:'Auto-Rickshaw Ride • Junction to Alkapuri',min:75,use:14,pay:760+lvl,once:'autoFare'+i,game:'ride',ic:'pin',tags:['deliver'],visit:'station',pickupKey:'station',destKey:'work',rideKind:'auto',bonusSec:95,pickupMsg:'Head to the yellow beacon outside Vadodara Junction to pick up your passenger.',dropMsg:'Passenger aboard! Reach Alkapuri within 95 seconds for a ₹200 tip.',line:'Alkapuri traffic was wild, but the passenger was thrilled to arrive on time!'};
 const tiffinExpress={title:'Fatehgunj to MSU Tiffin Express',min:65,use:15,pay:640+(chef?160:0)+lvl,once:'tiffin'+i,game:'ride',npc:'r',ic:'food',tags:['deliver'],visit:'msu',pickupKey:'cha',destKey:'msu',rideKind:'bike',bonusSec:85,pickupMsg:'Pick up hot tiffins and cutting chai from Ramesh Kaka\'s stall in Fatehgunj.',dropMsg:'Tiffin packed! Reach M.S. University within 85 seconds for a ₹200 speed bonus.',line:'Delivered piping hot tiffins and strong chai right at the campus gate!'};
 const camDelivery={title:'Akota to Sursagar Camera Express',min:75,use:16,pay:690+(cam?180:0)+lvl,once:'camBag'+i,game:'ride',npc:'m',ic:'cam',tags:['deliver'],visit:'lake',pickupKey:'home',destKey:'lake',rideKind:'bike',bonusSec:95,pickupMsg:'Pick up the padded camera bag at the yellow beacon outside Akota Flat.',dropMsg:'Camera gear secured! Reach Sursagar within 95 seconds for a ₹200 speed bonus.',line:'Not a single scratch on the lens—straight to Sursagar in record time!'};
 const snap={title:'Shoot photos by the lakefront',min:75,use:14,pay:(cam?900:550)+lvl,once:'snap'+i,game:'photo',npc:'m',ic:'cam',tags:['snap'],visit:'lake',line:'These shots don\'t even need a filter!'};
 const garba={title:'Dance garba with friends',min:45,use:10,fun:cam?44:30,all:true,npc:'a',ic:'sound',game:'beat',tags:['garba','play'],visit:'lake',line:'We\'re just getting warmed up! Legs can complain tomorrow.'};
 const tea={title:'Sip ginger cutting chai',ic:'tea',min:15,cost:bond('r')>=2&&!done('tea')?0:15,energy:19,fill:6,fun:7,tags:['tea'],npc:'r',line:'Ahh! Brain cells are finally back online.'};
 const poster={title:'Design Nisha\'s fest poster',min:60,pay:cam?650:450,use:10,game:'code',tags:['poster'],once:'poster',npc:'n',ic:'edit',line:'Nisha, bold headline and right date—now where\'s my chai?'};
 const snacks={title:'Treat everyone to sev usal',min:30,cost:200,fill:72,all:true,fun:10,tags:['meal'],npc:'r',ic:'food',line:'Boss, I asked for mild spice on that sev usal! Pass the water quick!'};
 const clean={title:'Sweep and mop the flat',min:strong?25:50,use:strong?8:14,fun:7,house:70,ic:'clean',once:'tidy',all:true,line:'Bro, whose sock did I just find under the sofa? It practically walked away!'};
 const homejob={title:pro?'Build a client website from home':'Do freelance work from home',min:120,pay:(pro?900:550)+lvl,use:20,fun:-5,ic:'work',game:'code',once:'remote'+i,tags:['homejob'],line:'Two-hour Zoom work session—thirty minutes spent asking "Can you hear me?"'};
 const play={title:'Play video games together',min:45,fun:cam?42:26,all:true,house:-4,ic:'play',game:'beat',tags:['play'],line:'Idiots! You lose one match and suddenly the controller is broken? Rematch!'};
 const eat={title:'Order four thalis',min:30,cost:320,fill:85,fun:9,all:true,house:-8,tags:['meal'],ic:'food',line:'Four thalis and five papads—the ultimate test of brotherhood.'};
 const sleep={title:'End the day',ic:'bed',link:'sleep',hint:'Everyone rests until morning'};
 const rest={title:'Take a power nap',min:45,energy:36,fun:6,ic:'bed',line:'Five more minutes of sleep and I would\'ve paid rent in my dream too.'};
 const visit={title:'Help brew chai at the stall',min:60,pay:chef?600:350,use:9,once:'serve'+i,npc:'r',game:'cook',ic:'tea',line:'Step aside Kaka, I\'m running the chai kettle today!'};
 const walk={title:'Relax by Sursagar steps',min:30,fun:23,energy:15,ic:'lake',visit:'lake',line:'All stress melted straight into the lake. Need this view daily.'};
 const meet={title:'Grab an office coffee',min:15,energy:15,fun:8,ic:'tea',npc:'p',once:'coffee'+i,line:'Should\'ve led with "free coffee" earlier!'};
 const farm={title:'Help stack veggie crates',min:45,use:10,food:1,fun:4,npc:'b',once:'farm',ic:'bag',tags:['buy'],line:'Aunty slipped in homemade pickle with the veggies. Day officially made!'};
 const cricket={title:'Play gully cricket',min:60,use:10,fun:18,all:true,game:'cricket',once:'cricket',ic:'trophy',tags:['play']};
 return {home:[cook,clean,homejob,cricket,play,rest,eat,camDelivery,autoRide,sleep],market:[market,ride,farm],lake:[snap,garba,walk,camDelivery],work:[work,meet],cha:[tea,snacks,poster,visit,tiffinExpress],kitchen:[cook,eat],rest:[rest,play,sleep],r:[tea,snacks,visit],b:[market,farm],j:[ride],n:[poster],p:[work,meet],m:[snap],a:[garba]}
}
const chats=[
[
['Parth, clear the sofa! Time for everyone to do fifty squats.','First try standing up from there yourself!','Start by lifting those dirty dishes—that counts as upper body.'],
['Whose mountain of tiffin bags is this?','Aren\'t those your protein meal-prep boxes?','Got hungry at midnight bro, my bad!']
],[
['Bro, Wi-Fi died again last night. Who forgot the bill?','I literally UPI\'d you my share yesterday, idiot!','Try turning it off and on again, Mr. Engineer.'],
['Work\'s done—somebody take me out for chai.','We go out for one chai and end up touring half of Fatehgunj.','You get chai right after you rinse your mug!']
],[
['Should I snap a pic of the flat to send Mom?','Bastards, Mom will book us all train tickets home on the spot!','Take the pic, just kick those gym shorts off the sofa first.'],
['Guys, garba tonight is still on, right?','By the time you pick an outfit, Navratri will be over!','Locked in—just give my charger back first.']
],[
['Who demolished the two gulab jamuns I saved?','I only ate one—the second looked lonely sitting in the box!','Time to put a padlock on the fridge, bro.'],
['Whose turn in the kitchen today? I\'m officially on strike.','Chill on the sofa, we\'ll handle burning the dal today.','Let\'s order in—even the chef deserves a night off!']
]];
const extra=[
['Sore from head to toe today. Who coaches the fitness coach?','Take the day off—I\'ll cover the parcel run.','Bills don\'t wait though, gotta hustle.'],
['My code finally compiles. Now I\'m scared to even breathe near the keyboard!','Hands off it until payday clears.','Now build an app that washes our dishes too.'],
['Took fifty-three shots of the lake. Pick one for the post.','Whichever one makes me look tallest.','First edit out my double chin, bro.'],
['Did I go a little heavy on the salt today?','A little? Even the drinking water got thirsty!','All good—we\'ll just double up on buttermilk tonight.']
];
