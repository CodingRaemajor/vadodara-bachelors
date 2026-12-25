
const shirts=[0x197264,0xffb321,0xd95035,0x4374a0,0x8b3921,0xf1bb64,0xe14d56,0x299bcf,0x454855,0x2e937b,0x5179ab,0xf7ece0,0xa23258,0x607c46];
const shades=[0xb86c46,0xc77c4d,0xcd8758,0xb86a42,0x9c5839,0xd08b60,0xb36f4e,0xb46c4b,0xaf6440,0xc7744b,0x9c5736];
let lod=false;
const circles=new Map(),bandsA=[],bandsB=[];
function circle(n){
 let c=circles.get(n);
 if(!c){
  const s=new Float64Array(n+1),r=new Float64Array(n+1);
  for(let j=0;j<=n;j++){s[j]=sin(TAU*j/n);r[j]=cos(TAU*j/n)}
  c={s,r};circles.set(n,c)
 }
 return c
}
function surface(rings,col,n=10,cloth=-1){
 let prev=null;
 const {s,r}=circle(n);
 for(let i=0;i<rings.length;i++){
  const [y,rx,rz,x=0,z=0]=rings[i];
  const prevR=rings[max(0,i-1)],nextR=rings[min(rings.length-1,i+1)];
  const outer=i%2?bandsA:bandsB,slope=(prevR[1]-nextR[1])/max(.007,nextR[0]-prevR[0]),norm=1/sqrt(1+slope*slope);
  for(let j=0;j<n;j++){
   const dx=s[j],dz=r[j],p=point(x+rx*dx,y,z+rz*dz);
   const light=norm*((cs*dx+sn*dz)*.65-(cs*dz-sn*dx)*.32+.76*slope);
   p.lit=.81+light*.27+max(0,light)*.21;
   if(cloth>=0){
    const back=dz<0,ty=clamp((rings.at(-1)[0]-y)/.57,.002,.993);
    p.u=(cloth%2+.5-dx*.496)/2;
    p.v=((cloth>>1)+(back?.69+ty*.305:ty))/2;
    p.lit=1.02+light*.2;
   }
   outer[j]=p;
  }
  if(i>0)for(let j=0;j<n;j++){
   const u=(j+1)%n;
   quad(prev[j],prev[u],outer[u],outer[j],col,cloth>=0?"shirts":"")
  }
  prev=outer
 }
}
function oval(x,y,z,w,h,d,col,seg=8){
 surface([[y-h,.001,.001,x,z],[y-h*.48,w*.88,d*.86,x,z],[y+h*.3,w,d,x,z],[y+h*.79,w*.65,d*.63,x,z],[y+h,.001,.001,x,z]],col,seg)
}
function limb(p,q,col,w,d,kind=0,fabric=-1){
 const [x,y,z]=p,dx=q[0]-x,dy=q[1]-y,dz=q[2]-z,L=hypot(dy,dz)||1;
 const arr=lod?[[0,1],[1,.76]]:kind===0?[[0,.92],[.2,1],[.63,.9],[.92,.77],[1,.82]]:kind===1?[[0,1],[.21,1.15],[.68,.95],[.87,.8],[1,.85]]:[[0,1],[.38,.97],[.88,.72],[1,.69]];
 const n=lod?7:12;
 const {s,r}=circle(n);
 let prev;
 for(const [t,m] of arr){
  let ring=prev===bandsA?bandsB:bandsA;
  for(let j=0;j<n;j++){
   const a=j*TAU/n,v=r[j]*m*d;
   const node=point(x+dx*t+s[j]*m*w,y+dy*t+v*dz/L,z+dz*t-v*dy/L);
   let light=(cs*.65+sn*.17)*s[j]+((sn*.65-cs*.17)*(-dy/L)+.72*dz/L)*r[j];
   node.lit=.85+light*.37+.032*sin(t*41+a*3);
   if(fabric>=0){node.u=(fabric%2+.19+s[j]*.155)/2;node.v=((fabric>>1)+.158+t*.465)/2;node.lit+=.12}
   ring[j]=node
  }
  if(prev)for(let j=0;j<n;j++){
   const next=(j+1)%n;
   quad(prev[j],prev[next],ring[next],ring[j],col,fabric>=0?"shirts":"")
  }
  prev=ring
 }
}
function person3(d,t,active=false){
 const {x,z,id}=d;
 const act=d.actEnd>t&&!d.ride&&abs(d.speed)<.1?d.action:'',dance=act==='dance',beat=(t-(d.actStart||0))*5.84;
 const a=d.a+(dance?.53*sin(beat*.5)+TAU*clamp((beat-12)*.105,0,1):0);
 let dist=hypot(camera.x-x,camera.z-z);
 if(!active&&(!visible(x,.98,z,1.55,49)||dist<.85))return;
 if(d.ride&&d.car&&d.vehicle?.kind==="auto"){auto({...d,...d.vehicle,spin:d.p,s:1});return}
 if(d.ride&&d.car){origin(x,0,z,a);hatchback(d.vehicle?.color??[0x23584d,0xe9ac2f,0xbe4237,0x3a5f9c][d.id],d.p);return}
 lod=dist>(graphics?9:6.5)&&!active;
 const fabric=id<4?(!S.gear[id].look?id:-1):[3,2,2,0,1,3,0,1,2,3][id-4];
 const shirt=fabric>=0?[0x1d4036,0xb48440,0x9e5045,0x486384][fabric]:id<4?[shirts[id],0x652e73,0x75b7d0,0x3a4251][S.gear[id].look]:shirts[id],skin=shades[id%shades.length],jeans=[0x35333b,0x30496a,0x28292f,0x5a6879,0x593626,0x304463][id%6],hair=id===8?0x635955:0x241c1c;
 const female=[5,6,9,12].includes(id),riding=!!d.ride,jump=d.y||0;
 const speed=d.speed||0,m=dance?.54:riding?0:min(1,speed/1.65),run=riding?0:clamp((speed-2.2)/2.3,0,1),p=dance?beat:d.p||0;
 const progress=d.rise||0,seated=d.sitting,bob=sin(t*1.45+id*5);
 const bend=seated?.067*(1-progress)+.12*sin(progress*PI)+.014*bob:act==="clean"?.156:riding?.084:run*.132,breath=.009*sin(t*2.9+id),bounce=riding?.004*sin(t*16):(.024+.018*run)*abs(sin(p))*m;
 const hip=seated?.608+progress*.325:riding?.904:.933+bounce-.018*m+(dance?.06*abs(sin(beat)):0),neck=hip+.538+breath,swivel=sin(p)*m*.115,idle=sin(t*1.2+id*3)*.07*(1-m);
 origin(x,jump,z,a);
 if(riding)scooter(d.vehicle?.color??[0x24a681,0xff702c,0x943236,0x365cbb][id%4],d.p);
 if(active&&courier?.loaded){
  const py=riding?1.025:1.237,pz=riding?-.5:-.326;
  box(0,py,pz,.48,.42,.36,0xc68945);
  box(0,py,pz,.079,.428,.369,0xffda8a);
  box(0,py,pz,.485,.047,.366,0xecd1a2);
  box(.135,py+.08,pz-.188,.125,.079,.011,cream)
 }
 for(let side of [-1,1]){
  let phase=p+(side>0?0:PI),f=sin(phase),lift=max(0,cos(phase));
  let footY=.12+lift*(.18+.22*run)*m,footZ=.014+f*m*(.34+.16*run),legX=side*(.115+.018*m);
  if(jump>.02){footY+=side>0?.27:.11;footZ+=side>0?.18:-.34}
  if(seated){footZ=(.49+.047*sin(id*13+side))*(1-progress);legX=(.177-.06*progress)*side;footY=.123}
  if(riding){footY=.34;footZ=.343;legX=side*.177}
  let ankle=[legX,footY,footZ],base=[side*.104,hip,0];
  const gap=hip-footY,reach=hypot(gap,footZ),h=sqrt(max(0,.422*.422-reach*reach*.25));let knee=[legX,(hip+footY)*.5+footZ*h/reach,footZ*.5+gap*h/reach];
  if(seated)knee=[legX,.585-.046*progress,.43*(1-progress)];
  if(riding)knee=[legX,.71,.39];
  limb(base,knee,jeans,.102,.117);
  limb(knee,ankle,dark(jeans,.95),.078,.087,1);
  if(!lod)oval(knee[0],knee[1],knee[2],.082,.081,.082,jeans,8);
  if(lod){box(legX,footY-.05,footZ+.05,.14,.14,.25,black)}
  else{
   const h=footY-.118;
   surface([[h,.061,.136,legX,footZ+.052],[h+.038,.073,.149,legX,footZ+.052]],0xe8e1cd,10);
   surface([[h+.037,.073,.148,legX,footZ+.052],[h+.074,.069,.146,legX,footZ+.052],[h+.108,.071,.112,legX,footZ+.024],[h+.162,.064,.079,legX,footZ-.005],[h+.166,.005,.005,legX,footZ]],id%2?0xf0ebe2:0x342e2f,10);
   box(legX,h+.085,footZ-.088,.088,.044,.009,shirt)
  }
 }
 surface([[hip-.085,.144,.092],[hip-.012,.194,.13],[hip+.135,.176,.119]],jeans,lod?6:12);
 origin(x,jump,z,a+swivel+idle*.25);
 const width=female?.181:.211;
 surface([[hip-.034,.191,.14],[hip+.006,.21,.156],[hip+.028,.204,.15],[hip+.058,.214,.153],[hip+.162,.185,.136,0,bend*.45],[hip+.365,width+.028,.154,0,bend*.83],[neck-.073,width+.047,.136,0,bend],[neck-.026,width+.027,.104,0,bend],[neck+.013,.095,.087,0,bend]],shirt,lod?12:28,fabric);
 if(!lod){
  for(let side of [-1,1]){
   const shoeColor=dark(jeans,.78);
   rod([side*.018,hip+.008,-.128],[side*.146,hip-.013,-.102],.009,shoeColor,4)
  }
 }
 if(id<4&&!lod){
  // The print follows the back of a curved shirt.
  for(let k=0;k<6;k++){
   const t0=k/6,t1=(k+1)/6,x1=(t0-.5)*.233,x2=(t1-.5)*.233;
   const v=(x,y,m,u)=>point(x,neck-.094-y*.205,bend*(1-y*.39)-.159+1.53*x*x,u,m);
   quad(v(x1,0,0,t0),v(x2,0,0,t1),v(x2,1,1,t1),v(x1,1,1,t0),shirt,'jersey'+id,.98)
  }
  surface([[neck-.006,.108,.092,0,bend],[neck+.019,.091,.083,0,bend]],dark(shirt,.63),14);
  for(let side of [-1,1])rod([.158*side,hip+.012,-.091],[.144*side,hip+.279,-.097+bend*.4],.004,dark(shirt,.72),3)
 }
 for(let s of [-1,1]){
  let wave=-m*s*sin(p)*(.38+.37*run);
  if(jump>.02)wave=s*.81;
  let armL=neck-.069;
  let top=[s*(width+.01),armL,bend],elbow=[s*(width+.072),armL-.307*cos(wave),bend+.307*sin(wave)-.03],wrist=[s*(width+.065),elbow[1]-.27*cos(wave+.21+run*.76),elbow[2]+.27*sin(wave+.21+run*.76)];
  if(seated){elbow=[s*.29,neck-.356,.159*(1-progress)];wrist=[s*(.167+.114*progress),.72+.011*bob+.152*progress,.38*(1-progress)]}
  if(riding){elbow=[s*.32,1.152,.275];wrist=[s*.283,1.112,.53]}
  if(d.wave&&s===1&&!riding){elbow=[.35,neck-.23,.08];wrist=[.42+.073*sin(t*10),neck+.05,.17]}
  if(dance||act==='cheer'){
   const clap=dance?max(0,cos(beat*2)):0;
   elbow=[s*(.412-.16*clap),neck+.089+.078*sin(beat),.144];
   wrist=[s*(.37-.331*clap),neck+.363-.148*clap+.086*sin(beat),.225+.056*clap]
  }else if(act==='tea'||act==='food'){
   const lift=clamp((1-cos(beat*.78))*.6,0,1);
   if(s===1){
    elbow=[.296,neck-.27+lift*.13,.206];wrist=[.13-.065*lift,neck-.135+.178*lift,.38-.146*lift];
    if(act==='tea'){
     pole(wrist[0]-.049,wrist[1]-.047,wrist[2],.059,.128,cream);
     pole(wrist[0]-.049,wrist[1]+.081,wrist[2],.05,.006,0x935625)
    }else rod(wrist,[.015,wrist[1]+.056,wrist[2]-.058],.014,steel,5)
   }else if(act==='food'){
    elbow=[-.3,neck-.327,.096];wrist=[-.125,neck-.29,.337];
    pole(0,wrist[1]+.029,.34,.17,.043,cream);pole(0,wrist[1]+.074,.34,.14,.031,0xffb325)
   }
  }else if(act==='photo'){
   const lift=.36*(1-clamp(beat*.26,0,1));
   elbow=[s*.305,neck-.12-lift*.53,.22];wrist=[s*.102,neck+.167-lift,.227];
   if(s===1){box(0,wrist[1],.245,.21,.143,.106,black);pole(0,wrist[1]+.075,.245,.023,.024,steel);box(0,wrist[1],.337,.137,.115,.135,beat>7&&beat<8?cream:steel)}
  }else if(act==='clean'){
   const sweep=sin(beat)*.31;
   elbow=[s*.263,neck-.306,.282];
   const grip=neck-.343+s*.117,along=(grip-.042)/(neck-.042);
   wrist=[mix(sweep,.223+sweep*.38,along)-s*.026,grip,mix(.715,.49,along)];
   if(s===1){
    rod([sweep,.042,.715],[.223+sweep*.38,neck,.49],.024,woods,7);
    box(sweep,.04,.715,.61,.077,.123,0x28505b)
   }
  }
  let cuff=top.map((v,i)=>mix(v,elbow[i],.63));
  if(!lod)oval(...top,.087,.078,.088,shirt,16);
  limb(top,cuff,shirt,.097,.103,0,fabric);
  limb(cuff,elbow,skin,.068,.071);limb(elbow,wrist,skin,.055,.059,2);
  if(!lod){
   oval(...elbow,.056,.056,.056,skin,12);
   oval(wrist[0],wrist[1]-(riding?0:.029),wrist[2]+.018,.038,.062,.051,skin,12);
   if(!riding)for(let j=0;j<4;j++){
    let y=wrist[1]-.066,z=wrist[2]+.016+(j-1.5)*.021;
    rod([wrist[0],y,z],[wrist[0]-.019*s,y-.055+.006*abs(j-1),z+.007],.011,skin,6,.009)
   }
   oval(wrist[0]-s*.028,wrist[1]-.034,wrist[2]+.053,.016,.043,.024,skin,5);
   if(s===-1)rod(wrist,wrist.map((v,i)=>mix(v,elbow[i],.13)),.047,0x2d2726,8)
  }else box(wrist[0],wrist[1]-.045,wrist[2],.078,.117,.09,skin)
 }
 const headZ=bend+.018+.028*run;
 surface([[neck-.065,.081,.083,0,bend],[neck+.112,.075,.088,0,headZ]],dark(skin,.84),16);
 if(female&&id===6)surface([[.09,.271,.167],[hip,.203,.136],[hip+.13,.198,.154]],0xbe3855,9);
 const faceY=neck+.168;
 origin(x+sin(a)*headZ,jump+faceY,z+cos(a)*headZ,a+idle+swivel*.4+(seated?.21*sin(t*.74+id*1.3):0));
 const index=[0,1,2,3,4,5,6,7,4,5,7,4,6,7][id]??7;
 const speechName=id<4?id:d.key?locals[d.key][0]:passerNames[d.slot%passerNames.length];
 const open=speechName===speechBox.speaker?.003+.010*abs(sin(clock*14)):0;
 // A UV-mapped cranium with a raised nose bridge, inset eyes and a moving jaw.
 const rings=[
  [-.13,.018,.049,.054,.992,.093],[-.117,.054,.078,.036,.956,.235],[-.095,.071,.092,.025,.893,.307],
  [-.068,.082,.106,.014,.784,.354],[-.058,.086,.109,.012,.747,.362],[-.041,.09,.109,.01,.689,.37],
  [-.025,.093,.112,.008,.615,.374],[.005,.096,.117,.002,.491,.375],[.021,.096,.119,-.003,.426,.374],
  [.046,.098,.126,-.004,.333,.378],[.085,.099,.127,-.007,.17,.387],[.115,.096,.117,-.009,.033,.385],
  [.14,.089,.104,-.011,.009,.344],[.157,.061,.074,-.014,.009,.27],[.164,.001,.001,-.016,.009,.012]];
 let prev;
 const N=lod?10:(active||dist<4.5?28:18);
 for(let i=0;i<rings.length;i++){
  if(lod&&[1,3,5,7,9,11,13].includes(i))continue;
  const [y,w,rz,offset,v,tx]=rings[i],row=[];
  for(let j=0;j<=N;j++){
   const a=TAU*(j/N-.5),s=sin(a),c=cos(a);
   const nose=(i===6?.026:i===7?.016:i===8?.009:0)*max(0,1-abs(s)*3.7);
   const p=point(w*s,y-(i<=3?open:0),offset+rz*c+(c>0?nose:0),((index%4)+.5-s*tx)/4,((index>>2)+v)/2);
   p.lit=.98+.18*(cs*s+sn*c)-.08*(cs*c-sn*s)-.18*abs(s)+(i<3?-.14:0);
   row.push(p);
   if(j&&prev){
    const front=cos(a-PI/N)>0;
    const scalp=i>=12||(i>=5+Math.round(1.9*s*s)&&!front);
    quad(prev[j-1],prev[j],p,row[j-1],scalp?hair:skin,front&&i<12?'heads':'',1)
   }
  }
  prev=row
 }
 if(!lod){
  for(let s of [-1,1])oval(.094*s,-.012,-.008,.014,.035,.021,skin,10);
  if(open)oval(0,-.058-open*.5,.124,.026,open*.57,.006,0x492021);
  if(index!==2)oval(0,.116,-.021,.102,.062,.122,0x201a1b,18);
  if(index===2)for(let q=0;q<13;q++)oval(.09*cos(q*2.4),.119+.013*sin(q*3.13),.109*sin(q*2.4),.029,.039,.033,0x241917,8);
  if(index===1)for(let s of [-1,1])rod([s*.09,.027,.04],[s*.10,.02,-.03],.004,black);
 }
 if(female)oval(0,-.09,-.098,.119,.213,.071,hair,14);
 if(riding){oval(0,.069,-.01,.14,.137,.162,0x222934,16);oval(0,.055,.111,.121,.064,.063,0x35465b,14)}
}
function wheel(x,y,z,r,w,spin=0){
 const detail=hypot(ox-camera.x,oz-camera.z)<(graphics?12:8),N=detail?28:12;
 function pt(t,rad,l){return point(x+w*l,y+r*rad*cos(t),z+r*rad*sin(t))}
 for(let i=0;i<N;i++){
  let u=i*TAU/N+spin,v=(i+1)*TAU/N+spin;
  quad(pt(u,1,-.8),pt(u,1,.8),pt(v,1,.8),pt(v,1,-.8),0x28272a,'',.71+.26*cos(u));
  for(let s of [-1,1]){
   function band(a,b,c,d,col,k=1){quad(pt(u,a,s*b),pt(v,a,s*b),pt(v,c,s*d),pt(u,c,s*d),col,'',k)}
   if(detail)band(1,.8,.91,1,0x2f2d2f,.81+.24*cos(u));
   band(detail?.91:1,detail?1:.8,.68,1,0x201f22);
   band(.68,1,.612,1,0xb7baba,.9+.28*sin(u));
   band(.612,1,0,1,0x282832);
   if(detail){
    band(.48,1.006,.28,1.006,0x535358);
    if(i%4===0)quad(pt(u,.64,1.02*s),pt(v,.64,1.02*s),pt(v+.39,.16,1.02*s),pt(u+.22,.16,1.02*s),0xd5d6d2,'',.89+.24*cos(u));
    band(.158,1.04,0,1.04,0x979797)
   }
  }
 }
}
function scooter(col,p=0){
 for(let z of [-.627,.68])wheel(0,.306,z,.303,.075,p*1.22);
 const detail=hypot(ox-camera.x,oz-camera.z)<16;
 const metal=0xa1aaad;
 for(let s of [-1,1]){
  rod([.093*s,.292,.68],[.093*s,1.06,.467],.034,metal,8);
  rod([.11*s,.297,-.63],[.11*s,.36,.124],.043,0x292731,8);
  rod([.1*s,.3,-.58],[.1*s,.7,-.384],.034,steel,7);
  rod([s*.19,.677,-.44],[s*.128,.32,.028],.027,black,8);
  rod([.134*s,.32,.025],[s*.118,.773,.441],.035,black,8);
  if(detail){
   rod([.194*s,1.103,.52],[.32*s,1.3,.564],.009,steel,5);
   oval(.329*s,1.305,.573,.08,.046,.024,0x303338,12);
   oval(.329*s,1.305,.562,.071,.039,.022,0xa6bdc5,12);
   oval(.236*s,.709,-.758,.042,.035,.053,0xff921f,9)
  }
 }
 oval(0,.392,.065,.168,.183,.208,0x292a30,12);
 for(let i=0;i<6;i++)oval(0,.401+i*.027,.102,.178,.018,.176,0x696c6e,10);
 rod([-.184,.245,-.14],[-.201,.351,-.845],.068,0xbbc1c2,12,.086);
 oval(-.201,.351,-.845,.079,.081,.027,0x161618,12);
 oval(0,.666,-.378,.216,.091,.46,col,16);
 oval(0,.747,-.28,.194,.072,.45,0x27252a,16);
 oval(0,.769,.253,.204,.174,.289,col,18);
 oval(0,.599,.689,.115,.052,.259,col,15);
 box(0,.728,-.84,.261,.064,.051,0xff2e22);box(0,.574,-.905,.233,.098,.022,cream);
 wall(0,.529,-.919,.224,.09,'plate');
 rod([-.364,1.113,.508],[.364,1.113,.508],.03,0x262425,9);
 oval(0,.974,.557,.155,.16,.164,col,14);
 oval(0,.965,.678,.122,.106,.065,0xfff5bc,16);
 oval(0,1.127,.489,.133,.067,.073,black,12)
}
function auto(car){
 origin(car.x,0,car.z,car.a);
 const green=car.color,gold=0xffc32a;
 if(car.bike){
  if(!car.parked&&hypot(car.x-camera.x,car.z-camera.z)<17)person3({...car,id:7,ride:true,vehicle:car,p:car.spin||0},clock);
  else scooter(green,car.spin||0);return
 }
 if(car.kind==='car'){hatchback(car.color,car.spin||0);return}
 for(let s of [-1,1])wheel(.625*s,.307,-.77,.305,.106,car.z*car.s/.305);
 wheel(0,.309,1.06,.309,.095,car.z*car.s/.309);
 box(0,.495,-.1,1.37,.39,2.16,green);box(0,.936,-.943,1.368,.76,.22,green);
 box(0,1.425,-1.019,1.38,.445,.14,0x292828);
 box(0,1.446,-1.104,.934,.29,.029,0x374349);
 box(0,1.758,-.134,1.486,.233,2.175,0x211f20);
 box(0,1.677,.99,1.418,.132,.21,gold);
 box(0,.876,1.01,1.23,.44,.215,green);
 box(0,1.35,.978,1.19,.53,.074,0x39505a);
 box(0,1.083,1.06,1.32,.139,.191,gold);
 box(0,.861,1.139,.38,.139,.041,0xfff1c8);
 box(0,.661,-1.184,.39,.125,.018,gold);
 box(0,1.155,-1.145,1.37,.08,.033,gold);
 box(0,.481,-1.141,1.3,.067,.093,black);
 box(0,.352,-1.058,1.31,.072,.086,steel);
 box(0,1.44,-1.111,.052,.29,.013,black);
 box(0,.84,-1.101,.536,.08,.05,black);
 for(let i=-2;i<3;i++)box(i*.072,.655,-1.203,.028,.062,.016,0x402b11);
 box(0,1.47,1.087,.62,.018,.011,0xa5b3b3);
 box(0,1.367,1.093,.051,.53,.03,black);
 for(let i=-2;i<3;i++)box(i*.205,1.883,-.25,.05,.02,1.52,0x383637);
 box(0,.783,-.64,1.22,.36,.37,0x4a2f22);box(0,1.014,.45,.51,.41,.26,0xe3dacb);
 box(0,1.319,.45,.265,.291,.25,0x6d432e);
 for(let s of [-1,1]){
  box(.64*s,1.291,.954,.077,.773,.14,gold);box(.646*s,1.207,-.904,.097,.87,.31,black);
  box(.649*s,.787,-.681,.11,.21,.47,gold);box(.54*s,.845,1.137,.135,.097,.041,cream);box(.56*s,.793,-1.069,.17,.106,.078,0xe84324)
 }
}


function hatchback(color,roll=0){
 const trim=0x20212a,detail=hypot(ox-camera.x,oz-camera.z)<19,chrome=0xc7cccf;
 for(let s of [-1,1])for(let z of [-1.18,1.19])wheel(.779*s,.33,z,.324,.116,roll);
 // Cross-sections run from the rear bumper to the curved bonnet.
 const stations=[[-1.88,.625,.83],[-1.829,.785,.901],[-1.69,.86,.984],[-1.47,.885,1.023],[-1.16,.895,1.044],[-.82,.876,1.024],[-.19,.866,1.012],[.76,.873,.989],[1.18,.897,.962],[1.508,.881,.917],[1.738,.83,.862],[1.858,.704,.78],[1.896,.573,.74]];
 const rings=[];
 for(const [z,w,h] of stations){
  let arch=.259;
  for(const az of [-1.18,1.19])if(abs(z-az)<.41)arch=max(arch,.33+sqrt(max(0,.151-(z-az)**2)));
  const profile=[[.81,.218,.47],[.97,arch,.68],[1,max(arch+.009,h*.768),.77],[.991,h*.931,1.09],[.943,h*.963,1.28],[.827,h*.987,1.01],[.6,h,1.05],[0,h+.023,1.15]];
  const ring=[];
  for(const s of [-1,1])for(const [k,y,l] of profile){
   const u=point(k*w*s,y,z);u.lit=l+s*.105*cs-.15*sn;ring.push(u)
  }
  rings.push(ring);
 }
 for(let i=0;i<rings.length;i++){
  const a=rings[i],b=rings[i-1];
  for(let j=0;j<7;j++){
   if(!i||i===rings.length-1)quad(a[j],a[j+8],a[j+9],a[j+1],color,'',i?.94:.83);
   if(!i)continue;
   for(let k of [j,j+8])quad(a[k],a[k+1],b[k+1],b[k],j===0?trim:color)
  }
 }
 box(0,.393,0,1.54,.307,3.35,trim);
 // Windshield, quarter glass and roof with sky reflections.
 const cab=[[-1.63,.989,.776],[-1.513,1.217,.754],[-1.316,1.468,.709],[-1.148,1.518,.68],[-.82,1.542,.683],[-.21,1.541,.674],[.312,1.514,.672],[.465,1.461,.683],[.765,1.246,.736],[1.112,.961,.788]];
 let row;
 for(let i=0;i<cab.length;i++){
  const [z,y,w]=cab[i],glass=i<3||i>6,now=[];
  for(let j=0;j<=10;j++){
   const u=j/5-1,p=point(w*u,y+.051*(1-u*u),z,.5+.32*u+.15*sin(camera.yaw+sn),i<=2?.78-i*.345:.07+(i-7)*.37);
   p.lit=glass?.69+.43*(1-u*u)+.37*cos(z*13+u*1.3):1.07+.12*cos(z*6+u*3);
   now.push(p);
   if(j&&i)quad(row[j-1],row[j],p,now[j-1],color,i<=2||i>=8?"reflection":"");
  }
  row=now
 }
 for(let s of [-1,1]){
  const glass=(y,z)=>point(s*(.819-(y-.97)*.27),y,z);
  const contour=[[-1.64,1.006],[-1.31,1.454],[-1.11,1.479],[.297,1.451],[.42,1.408],[1.084,.964]];
  for(let i=1;i<contour.length;i++){
   const [z,y]=contour[i],[u,h]=contour[i-1];
   const a=glass(h,u),b=glass(y,z),c=glass(.966,z),d=glass(.966,u);
   a.lit=b.lit=1.17;c.lit=d.lit=.68;
   a.u=d.u=.49+u*.235+.085*sin(camera.yaw);b.u=c.u=.49+z*.235+.085*sin(camera.yaw);
   a.v=b.v=.12;c.v=d.v=.89;
   quad(a,b,c,d,0x354857,"reflection")
   rod([s*(.819-(h-.97)*.27),h,u],[s*(.819-(y-.97)*.27),y,z],.027,color,7)
  }
  for(const [z,y,v,r,c] of [[-1.598,1.463,-1.279,.104,color],[-.38,1.458,-.35,.055,trim],[1.07,1.456,.422,.04,color]]){
   rod([s*.795,.978,z],[s*.679,y,v],r,c,9)
  }
  rod([s*.821,.99,-1.56],[s*.821,.976,1.072],.019,chrome,7);
  oval(s*.936,1.062,.784,.13,.069,.093,color,14);
  oval(s*.938,1.062,.739,.115,.049,.057,0x414e56,12);
  oval(s*.614,.792,-1.837,.208,.092,.055,0x8f0e1a,14);
  oval(s*.614,.802,-1.876,.184,.025,.031,0xff4234,14);
  oval(s*.588,.739,1.847,.213,.086,.068,0xacaeae,14);
  oval(s*.588,.759,1.882,.179,.039,.049,0xfff7d7,14);
  if(detail){
   for(let z of [-.916,-.19])oval(s*.872,.87,z,.023,.023,.094,chrome,12);
   rod([s*.875,.935,-.38],[s*.87,.332,-.326],.005,trim,4);
   rod([s*.852,.329,-.78],[s*.852,.329,.803],.03,trim,7);
   box(s*.523,.437,-1.889,.218,.032,.017,0xf02928);
   box(s*.57,.477,1.89,.165,.029,.037,cream)
  }
 }
 box(0,.323,-1.826,1.387,.143,.147,trim);
 box(0,.609,-1.887,.518,.151,.049,0x242329);
 wall(0,.546,-1.914,.479,.125,'plate');
 oval(0,.806,-1.893,.055,.047,.024,chrome,12);
 box(0,1.465,-1.337,1.41,.053,.255,color);
 box(0,1.452,-1.47,.47,.037,.019,0xec3523);
 box(0,.537,1.89,1.017,.269,.061,trim);
 if(detail){
  for(let i=0;i<5;i++)box(0,.433+.052*i,1.927,.98,.01,.012,0x686769);
  rod([-.23,1.134,-1.61],[.284,1.184,-1.593],.013,trim,6);
  rod([0,1.57,-1.04],[0,1.781,-1.197],.009,trim,5)
 }
}
