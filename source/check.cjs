// Deterministic simulation and street connectivity tests. No browser environment needed.
const fs=require('node:fs'),assert=require('node:assert/strict');
const raw=f=>fs.readFileSync(f,'utf8');
const pre=`const {sin,cos,atan2,hypot,abs,max,min,floor,sqrt}=Math,PI=Math.PI,TAU=PI*2;
const clamp=(x,l,h)=>max(l,min(x,h)),label=()=>{},stall=()=>{},group=()=>{},localStorage={getItem(){},setItem(){}},addEventListener=()=>{},document={addEventListener},window={};
let pickup,destination;`;
const code=['dist/game.js','dist/world.js','dist/roads.js','source/geo.js','source/map.js'].map(raw).join('\n');
const tests=()=>{
 street();
 console.log('Destinations',Object.keys(areas).length,'graph',packed.length,'points of',countV,'routable','ways',vadData.ways.length);
 let distances=[];
 for(const [k,n] of Object.entries(navNodes)){
  let path=shortest(navNodes.home,n);assert.equal(path[0],navNodes.home);assert.equal(path.at(-1),n);
  let len=0;
  for(let i=1;i<path.length;i++)len+=distNode(path[i-1],path[i]);
  distances.push(len/scale);
  const [x,z]=sites[k];assert.equal(district(x,z),k);
  let error=Math.round(hypot(x/scale-areas[k][1],z/scale-areas[k][2]));
  if(error>100)console.log('Snap',k,error);
  if(!['home','work','cha','market','lake'].includes(k))assert(localActions(k).length>0)
 }
 console.log('Longest route from home (m)',Math.round(Math.max(...distances)));
 for(const [a,b] of [['home','market'],['market','manjal'],['station','work'],['cha','msu'],['home','lake']]){
  const q=shortest(navNodes[a],navNodes[b]);
  assert.equal(q[0],navNodes[a]);assert.equal(q.at(-1),navNodes[b]);assert(q.length>=2);
  let sum=0;for(let i=1;i<q.length;i++)sum+=distNode(q[i-1],q[i]);
  assert(sum>0);
  console.log('Route leg',a,'->',b,Math.round(sum/scale),'m',Math.ceil(sum/20.5),'seconds')
 }
 const invariant=()=>{assert.equal(S.money,S.pockets.reduce((a,b)=>a+b));assert(Math.min(...S.pockets)>=0)};
 invariant();
 // Verify English formatting helpers
 assert.equal(num(1234),'1234');
 assert.equal(cash(2450),'₹2,450');
 assert.equal(days[0],'Monday');
 // Verify vehicle job structures & character bonuses
 S=fresh();ensurePersonal();
 const marketRide=actions().market[1];
 assert.equal(marketRide.game,'ride');assert.equal(marketRide.pickupKey,'market');assert.equal(marketRide.destKey,'manjal');assert.equal(marketRide.rideKind,'bike');assert.equal(marketRide.bonusSec,100);
 S.i=1;
 const chaTiffin=actions().cha.find(a=>a.game==='ride');
 assert(chaTiffin);assert.equal(chaTiffin.pickupKey,'cha');assert.equal(chaTiffin.destKey,'msu');assert.equal(chaTiffin.rideKind,'bike');assert.equal(chaTiffin.pay,640);assert.equal(chaTiffin.bonusSec,85);
 S.i=3;assert(actions().cha.find(a=>a.game==='ride').pay>640);
 S.i=1;
 const camExpress=actions().home.find(a=>a.pickupKey==='home'&&a.destKey==='lake');
 assert(camExpress);assert.equal(camExpress.game,'ride');assert.equal(camExpress.rideKind,'bike');assert.equal(camExpress.pay,690);assert.equal(camExpress.bonusSec,95);
 assert(actions().lake.some(a=>a.pickupKey==='home'&&a.destKey==='lake'&&a.game==='ride'));
 S.i=2;assert(actions().home.find(a=>a.pickupKey==='home'&&a.destKey==='lake').pay>690);
 const autoFare=actions().home.find(a=>a.pickupKey==='station'&&a.destKey==='work');
 assert(autoFare);assert.equal(autoFare.game,'ride');assert.equal(autoFare.rideKind,'auto');assert.equal(autoFare.pay,760);assert.equal(autoFare.bonusSec,95);
 assert(localActions('station').some(a=>a.pickupKey==='station'&&a.destKey==='work'&&a.rideKind==='auto'&&a.pay===760));
 // Verify landmark-specific actions
 for(const lm of ['palace','mandvi','garden','msu','kirti','station']){
  const list=localActions(lm);
  assert(list.length>=3,lm+' should have >=3 actions');
  assert(list.every(a=>a.visit===lm),lm+' actions should mark visit');
 }
 // Verify Heritage Explorer (+₹500 once for visiting all 7 landmarks)
 S=fresh();ensurePersonal();invariant();
 const startMoney=S.money,startPocket=S.pockets[S.i];
 for(const lm of ['palace','mandvi','lake','kirti','garden','station','msu']){
  effect({title:'Visit '+lm,min:10,visit:lm});
 }
 assert.equal(S.gear[S.i].heritage,true);
 assert.equal(S.tags.heritage,true);
 assert.equal(S.money,startMoney+500);
 assert.equal(S.pockets[S.i],startPocket+500);
 invariant();
 // Day rollover must not re-award heritage bonus
 S.men.forEach((_,j)=>S.men[j]=[100,100,100]);
 assert(tomorrow());
 effect({title:'Revisit palace',min:10,visit:'palace'});
 assert.equal(S.money,startMoney+500);
 invariant();
 // Verify character spending, office work, rent, free roam & gfx migration
 S=fresh();ensurePersonal();
 for(let i=0;i<4;i++){
  S.i=i;const p=S.pockets.slice();
  const tea=actions().cha[0];effect(tea);for(let j=0;j<4;j++)assert.equal(S.pockets[j],p[j]-(j===i?15:0));
  assert.equal(bond('r'),1);invariant()
 }
 for(let j=0;j<7;j++){
  for(let i=0;i<4;i++){
   S.i=i;const work=actions().work[0];
   S.men[i]=[100,100,100];assert.equal(reason(work),'');effect(work);invariant()
  }
  let total=S.money;const due=dow()===6?rent():0;
  assert(tomorrow());invariant();if(due)assert.equal(total-S.money,due)
 }
 S=fresh();assert.equal(S.gfx,'ultra');
 S.day=7;S.free=true;ensurePersonal();assert(tomorrow());invariant();assert.equal(S.money,2450);
 // Free roam rollover across midnight keeps action + 3-goal bonus before resetting day
 S=fresh();ensurePersonal();S.free=true;S.t=1430;S.tags={meal:true,tidy:true};
 const preRollMoney=S.money;
 const wonBonus=effect({title:'Late shift',min:30,pay:500,tags:['earn']});
 assert.equal(wonBonus,true);
 assert.equal(S.money,preRollMoney+500+350);
 assert.equal(S.day,2);assert.equal(S.t,480);assert.deepEqual(S.tags,{});assert.equal(S.income,0);
 invariant();
 S=fresh();S.day=7;ensurePersonal();assert(!tomorrow());
 let old=fresh();delete old.pockets;delete old.gfx;old.money=32119;S=old;ensurePersonal();invariant();assert.equal(S.gfx,'ultra');
 let invalidGfx=fresh();invalidGfx.gfx='potato';S=invalidGfx;ensurePersonal();assert.equal(S.gfx,'ultra');
 let savedGfx=fresh();savedGfx.gfx='balanced';S=savedGfx;ensurePersonal();assert.equal(S.gfx,'balanced');
 console.log('Passed English conversion, multi-route jobs, heritage tour, gfx migration, spending, rent & free roam')
};
new Function('assert',pre+code+'\n;('+tests.toString()+')()')(assert);
for(const f of ['dist/game.js','dist/world.js','dist/ui.js']){
 const txt=raw(f);
 assert(!/[\u0A80-\u0AFF]/.test(txt),'Unexpected Gujarati script remaining in '+f);
}
console.log('Verified zero Gujarati script remaining in dist/game.js, dist/world.js, dist/ui.js');
