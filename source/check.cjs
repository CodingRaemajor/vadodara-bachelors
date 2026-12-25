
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
 for(let k of ['home','market']){
  const q=shortest(navNodes[k],navNodes[k==='home'?'market':'manjal']);let sum=0;
  for(let i=1;i<q.length;i++)sum+=distNode(q[i-1],q[i]);
  console.log('Delivery leg',k,Math.round(sum/scale),'m',Math.ceil(sum/20.5),'seconds')
 }
 const invariant=()=>{assert.equal(S.money,S.pockets.reduce((a,b)=>a+b));assert(Math.min(...S.pockets)>=0)};
 invariant();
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
 S=fresh();S.day=7;S.free=true;ensurePersonal();assert(tomorrow());invariant();assert.equal(S.money,2450);
 S=fresh();S.day=7;ensurePersonal();assert(!tomorrow());
 let old=fresh();delete old.pockets;old.money=32119;S=old;ensurePersonal();invariant();
 console.log('Passed character spending, rent, free roam and old save migration')
};
new Function('assert',pre+code+'\n;('+tests.toString()+')()')(assert)

