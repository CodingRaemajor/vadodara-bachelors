
const shirts=[0x197264,0xffb321,0xd95035,0x4374a0,0x8b3921,0xf1bb64,0xe14d56,0x299bcf,0x454855,0x2e937b,0x5179ab,0xf7ece0,0xa23258,0x607c46];
const shades=[0xb86c46,0xc77c4d,0xcd8758,0xb86a42,0x9c5839,0xd08b60,0xb36f4e,0xb46c4b,0xaf6440,0xc7744b,0x9c5736];
let lod=false,medLod=false;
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
function boxMat(x,y,z,w,h,d,col,mat='',k=1){
 const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2,f=z+d/2,n=z-d/2;
 const a=point(l,t,n),v=point(r,t,n),c=point(r,b,n),e=point(l,b,n),g=point(l,t,f),j=point(r,t,f),p=point(r,b,f),s=point(l,b,f);
 if(mat){
  const a0=k*.92,a1=k*1.04;
  quad(a,v,c,e,col,mat,a0);quad(g,j,p,s,col,mat,a1);
  quad(a,g,s,e,col,mat,a0);quad(v,j,p,c,col,mat,a0);
  quad(a,v,j,g,col,mat,a1);quad(e,c,p,s,col,mat,k*.72);
  return
 }
 const lightZ=sn*.32-cs*.19,lightX=cs*.32+sn*.19;
 quad(a,v,c,e,col,'',(.79-lightZ)*k);quad(g,j,p,s,col,'',(.79+lightZ)*k);
 quad(a,g,s,e,col,'',(.79-lightX)*k);quad(v,j,p,c,col,'',(.79+lightX)*k);
 quad(a,v,j,g,col,'',1.15*k);quad(e,c,p,s,col,'',.54*k)
}
function rodMat(a,b,r,col,n=8,r2=r,mat='',cap=false){
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=hypot(dx,dy,dz)||1;
 dx/=len;dy/=len;dz/=len;
 const s=hypot(dx,dy),ax=s?dy/s:1,ay=s?-dx/s:0,bx=-dz*ay,by=dz*ax,bz=dx*ay-dy*ax;
 let lastA,lastB;
 for(let i=0;i<=n;i++){
  const t=i*TAU/n,u=cos(t),v=sin(t),xx=u*ax+v*bx,yy=u*ay+v*by,zz=v*bz;
  const p=point(a[0]+xx*r,a[1]+yy*r,a[2]+zz*r),q=point(b[0]+xx*r2,b[1]+yy*r2,b[2]+zz*r2);
  nrm(p,xx,yy,zz);nrm(q,xx,yy,zz);
  p.lit=q.lit=mat?.96:.84+.22*xx+.16*yy-.09*zz;
  if(i)quad(lastA,lastB,q,p,col,mat,1);
  lastA=p;lastB=q
 }
 if(cap&&n>=6){
  const ca=point(a[0],a[1],a[2]),cb=point(b[0],b[1],b[2]);
  nrm(ca,-dx,-dy,-dz);nrm(cb,dx,dy,dz);
  let pa,pb;
  for(let i=0;i<=n;i++){
   const t=i*TAU/n,u=cos(t),v=sin(t),xx=u*ax+v*bx,yy=u*ay+v*by,zz=v*bz;
   const qa=point(a[0]+xx*r,a[1]+yy*r,a[2]+zz*r),qb=point(b[0]+xx*r2,b[1]+yy*r2,b[2]+zz*r2);
   nrm(qa,-dx,-dy,-dz);nrm(qb,dx,dy,dz);
   if(i){tri(ca,pa,qa,col,mat,1);tri(cb,qb,pb,col,mat,1)}
   pa=qa;pb=qb
  }
 }
}
function surface(rings,col,n=12,cloth=-1,mat=''){
 let prev=null;
 const {s,r}=circle(n);
 const useMat=cloth>=0?'shirts':mat;
 for(let i=0;i<rings.length;i++){
  const [y,rx,rz,x=0,z=0]=rings[i];
  const prevR=rings[max(0,i-1)],nextR=rings[min(rings.length-1,i+1)];
  const outer=i%2?bandsA:bandsB,slope=(prevR[1]-nextR[1])/max(.007,nextR[0]-prevR[0]),norm=1/sqrt(1+slope*slope);
  for(let j=0;j<n;j++){
   const dx=s[j],dz=r[j],p=point(x+rx*dx,y,z+rz*dz);
   const light=norm*((cs*dx+sn*dz)*.65-(cs*dz-sn*dx)*.32+.76*slope);
   p.lit=mat?.92+.1*slope:.83+light*.25+max(0,light)*.19;
   nrm(p,dx*norm,slope*norm,dz*norm);
   if(cloth>=0){
    const back=dz<0,ty=clamp((rings.at(-1)[0]-y)/.57,.002,.993);
    p.u=(cloth%2+.5-dx*.496)/2;
    p.v=((cloth>>1)+(back?.69+ty*.305:ty))/2;
    p.lit=1.01+light*.16
   }
   outer[j]=p
  }
  if(i>0)for(let j=0;j<n;j++){
   const u=(j+1)%n;
   quad(prev[j],prev[u],outer[u],outer[j],col,useMat)
  }
  prev=outer
 }
}
function oval(x,y,z,w,h,d,col,seg=10,mat=''){
 surface([[y-h,.001,.001,x,z],[y-h*.72,w*.68,d*.68,x,z],[y-h*.32,w*.94,d*.94,x,z],[y+h*.22,w,d,x,z],[y+h*.68,w*.76,d*.76,x,z],[y+h*.9,w*.42,d*.42,x,z],[y+h,.001,.001,x,z]],col,seg,-1,mat)
}
function limb(p,q,col,w,d,kind=0,fabric=-1,mat=''){
 const [x,y,z]=p,dx=q[0]-x,dy=q[1]-y,dz=q[2]-z,L=hypot(dx,dy,dz)||1;
 const arr=lod?[[0,1],[1,.76]]:kind===0?[[0,.94],[.18,1.02],[.46,.98],[.74,.88],[.92,.79],[1,.84]]:kind===1?[[0,1],[.18,1.16],[.45,1.08],[.72,.90],[.88,.79],[1,.84]]:[[0,1],[.24,1.02],[.58,.86],[.86,.72],[1,.70]];
 const n=lod?8:medLod?12:16;
 const {s,r}=circle(n);
 const useMat=fabric>=0?'shirts':mat;
 // Orthonormal basis perpendicular to limb axis for true cylindrical framing even with lateral angles
 const ax=dx/L,ay=dy/L,az=dz/L;
 let bx=1,by=0,bz=0;
 if(abs(ax)>.85){bx=0;by=0;bz=1}
 let uX=by*az-bz*ay,uY=bz*ax-bx*az,uZ=bx*ay-by*ax;
 const uL=hypot(uX,uY,uZ)||1;uX/=uL;uY/=uL;uZ/=uL;
 const vX=ay*uZ-az*uY,vY=az*uX-ax*uZ,vZ=ax*uY-ay*uX;
 let prev;
 for(const [t,m] of arr){
  let ring=prev===bandsA?bandsB:bandsA;
  const cx=x+dx*t,cy=y+dy*t,cz=z+dz*t;
  for(let j=0;j<n;j++){
   const sa=s[j],ca=r[j];
   const nx=sa*uX*m*w+ca*vX*m*d,ny=sa*uY*m*w+ca*vY*m*d,nz=sa*uZ*m*w+ca*vZ*m*d;
   const node=point(cx+nx,cy+ny,cz+nz);
   const nrx=sa*uX+ca*vX,nry=sa*uY+ca*vY,nrz=sa*uZ+ca*vZ;
   nrm(node,nrx,nry,nrz);
   if(mat)node.lit=.93+.06*sin(t*24+j*.7);
   else node.lit=.88+.18*nrx+.16*nry+.03*sin(t*36+j*.9);
   if(fabric>=0){node.u=(fabric%2+.19+sa*.155)/2;node.v=((fabric>>1)+.158+t*.465)/2;node.lit=1.0}
   ring[j]=node
  }
  if(prev)for(let j=0;j<n;j++){
   const next=(j+1)%n;
   quad(prev[j],prev[next],ring[next],ring[j],col,useMat)
  }
  prev=ring
 }
}
function drawHair(index,female,hair,skin){
 const darkH=dark(hair,.72);
 if(female){
  // Smooth volumetric crown + side swept fringe + flowing layered hair down shoulders
  surface([
   [.062,.106,.126,0,-.016],[.104,.106,.126,0,-.012],[.14,.094,.11,.003,-.008],[.168,.055,.066,.004,-.006],[.176,.001,.001,.004,-.006]
  ],hair,lod?10:20,-1,'cloth');
  surface([
   [-.22,.082,.058,0,-.112],[-.14,.112,.068,0,-.108],[-.04,.122,.072,0,-.102],[.06,.116,.078,0,-.082],[.11,.102,.08,0,-.042]
  ],darkH,lod?8:16,-1,'cloth');
  if(!lod){
   for(let s of [-1,1]){
    // Side framing strands & metallic stud earrings
    rodMat([s*.098,.09,.018],[s*.104,-.09,-.036],.028,hair,8,.018,'cloth',true);
    oval(s*.104,-.036,-.008,.011,.011,.011,0xe7c772,8,'alloy')
   }
   oval(0,-.04,-.132,.076,.07,.052,darkH,10,'cloth')
  }
  return
 }
 if(index===0){
  // Dev: sleek sculpted modern fade + smooth swept-up quiff (no bumpy blobs!)
  surface([
   [.078,.102,.122,0,-.012],[.114,.106,.129,0,-.006],[.148,.092,.112,.002,.006],[.174,.058,.078,.003,.016],[.184,.001,.001,.003,.018]
  ],hair,lod?10:22,-1,'cloth');
  if(!lod){
   oval(0,.144,.044,.078,.032,.072,hair,14,'cloth');
   oval(0,.132,-.064,.090,.042,.062,darkH,12,'cloth')
  }
 }else if(index===1){
  // Parth: sleek side-parted wavy volume + thin metallic spectacles
  surface([
   [.082,.103,.124,0,-.012],[.116,.106,.128,-.004,-.008],[.148,.091,.108,-.002,-.004],[.174,.052,.066,.002,-.004],[.181,.001,.001,.002,-.004]
  ],hair,lod?10:22,-1,'cloth');
  if(!lod){
   oval(-.024,.148,.038,.072,.029,.064,hair,14,'cloth');
   oval(.038,.140,.032,.048,.024,.056,darkH,12,'cloth');
   // Modern spectacles (thin alloy frame + subtle glass lenses)
   for(let s of [-1,1]){
    rodMat([s*.09,.026,.038],[s*.096,.021,-.03],.0035,0x2b2d34,6,.0035,'alloy');
    rodMat([s*.014,.028,.116],[s*.066,.028,.102],.0035,0x2b2d34,6,.0035,'alloy');
    rodMat([s*.066,.028,.102],[s*.09,.026,.038],.0035,0x2b2d34,6,.0035,'alloy');
    panel([s*.016,.042,.118],[s*.064,.041,.106],[s*.064,.005,.106],[s*.016,.005,.118],'glass',.85,0x3a4d5c)
   }
   rodMat([-.014,.028,.116],[.014,.028,.116],.0035,0x2b2d34,6,.0035,'alloy')
  }
 }else if(index===2){
  // Krish: full sculpted wavy curly volume (soft overlapping locks, natural silhouette)
  surface([
   [.082,.106,.126,0,-.012],[.118,.112,.132,0,-.006],[.152,.096,.114,0,-.004],[.176,.056,.068,0,-.006],[.184,.001,.001,0,-.006]
  ],hair,lod?10:22,-1,'cloth');
  if(!lod)for(let q=0;q<12;q++){
   const ang=q*2.3999,rad=.062+(q%3)*.015;
   oval(sin(ang)*rad*.95,.126+.015*cos(q*1.9),cos(ang)*rad*1.02-.004,.034,.026,.034,q%2?hair:darkH,10,'cloth')
  }
 }else{
  // Milind & locals: tailored textured short crop with clean hairline
  surface([[.076,.101,.123,0,-.012],[.114,.102,.124,0,-.008],[.146,.084,.102,.004,-.006],[.17,.044,.054,.006,-.008],[.176,.001,.001,.006,-.008]],hair,lod?10:20,-1,'cloth');
  if(!lod)oval(0,.146,.036,.072,.024,.062,darkH,10,'cloth')
 }
}
function shoeDraw(legX,footY,footZ,accent,soleCol=0xede8dc,upperCol=0x2a2d35){
 const h=footY-.118;
 if(lod){boxMat(legX,h+.065,footZ+.05,.135,.13,.245,upperCol,'rubber');return}
 // Rubber tread outsole + white athletic midsole
 surface([[h,.059,.134,legX,footZ+.052],[h+.016,.064,.141,legX,footZ+.052]],0x26262b,14,-1,'rubber');
 surface([[h+.015,.064,.141,legX,footZ+.052],[h+.038,.067,.144,legX,footZ+.052]],soleCol,14,-1,'rubber');
 // Sculpted upper shoe with rounded toe box & padded heel collar
 surface([[h+.036,.066,.141,legX,footZ+.050],[h+.068,.065,.139,legX,footZ+.048],[h+.098,.062,.108,legX,footZ+.020],[h+.138,.060,.082,legX,footZ-.002],[h+.160,.056,.074,legX,footZ-.008],[h+.164,.005,.005,legX,footZ-.008]],upperCol,16,-1,'cloth');
 // Toe cap + side stripe + laces
 oval(legX,h+.056,footZ+.142,.054,.026,.042,dark(upperCol,.85),10,'rubber');
 for(let j=0;j<3;j++)rodMat([legX-.032,h+.115-j*.013,footZ+.084+j*.016],[legX+.032,h+.115-j*.013,footZ+.084+j*.016],.0045,0xf1eee6,5,.0045,'cloth');
 boxMat(legX,h+.082,footZ-.084,.082,.04,.012,accent,'cloth')
}
function driverMini(x,y,z,skin,shirt,hair,wheelPos){
 // Realistic seated driver inside cars, offset directly without clobbering active origin()
 surface([[y-.06,.16,.11,x,z],[y+.18,.18,.125,x,z],[y+.40,.19,.115,x,z],[y+.48,.11,.08,x,z]],shirt,12,-1,'cloth');
 surface([[y+.47,.065,.065,x,z],[y+.57,.06,.062,x,z]],dark(skin,.88),10,-1,'skin');
 oval(x,y+.68,z+.01,.095,.12,.106,skin,12,'skin');
 surface([[y+.69,.098,.112,x,z-.006],[y+.77,.092,.104,x,z-.008],[y+.81,.02,.02,x,z-.01]],hair,12,-1,'cloth');
 for(let s of [-1,1]){
  rodMat([x+s*.17,y+.36,z+.01],[x+s*.18,y+.24,z+.22],.052,shirt,8,.045,'cloth');
  rodMat([x+s*.18,y+.24,z+.22],[wheelPos[0]+s*.14,wheelPos[1]+.02,wheelPos[2]],.042,skin,8,.036,'skin')
 }
}
function person3(d,t,active=false){
 const {x,z,id}=d;
 const act=d.actEnd>t&&!d.ride&&abs(d.speed)<.1?d.action:'',dance=act==='dance',beat=(t-(d.actStart||0))*5.84;
 const a=d.a+(dance?.53*sin(beat*.5)+TAU*clamp((beat-12)*.105,0,1):0);
 let dist=hypot(camera.x-x,camera.z-z);
 if(!active&&(!visible(x,.98,z,1.55,58)||dist<.85))return;
 if(d.ride&&d.car){
  const pKind=['suv','sports','sports','sedan'][d.id%4];
  renderVehicle({...d,...d.vehicle,kind:d.vehicle?.kind||pKind,color:d.vehicle?.color??[0x1e4e44,0xc82328,0x1d689c,0x2e4568][d.id%4],spin:d.p,s:1,driver:{id,skin:shades[id%shades.length],shirt:shirts[id%shirts.length],hair:id===8?0x635955:0x241c1c}});
  return
 }
 lod=dist>(graphics?18:8)&&!active;
 medLod=!lod&&dist>(graphics?7.5:4)&&!active;
 const fabric=id<4?(!S.gear[id].look?id:-1):[3,2,2,0,1,3,0,1,2,3][id-4];
 const shirt=fabric>=0?[0x1d4036,0xb48440,0x9e5045,0x486384][fabric]:id<4?[shirts[id],0x652e73,0x75b7d0,0x3a4251][S.gear[id].look]:shirts[id];
 const skin=shades[id%shades.length],jeans=[0x31323b,0x2c4768,0x262830,0x526174,0x543424,0x2d415f][id%6],hair=id===8?0x665b56:0x2b211e;
 const female=[5,6,9,12].includes(id),riding=!!d.ride,jump=d.y||0;
 const speed=d.speed||0,m=dance?.54:riding?0:min(1,speed/1.65),run=riding?0:clamp((speed-2.2)/2.3,0,1),p=dance?beat:d.p||0;
 const progress=d.rise||0,seated=d.sitting,bob=sin(t*1.45+id*5);
 const bend=seated?.067*(1-progress)+.12*sin(progress*PI)+.014*bob:act==="clean"?.156:riding?.095:run*.132,breath=.010*sin(t*2.9+id),bounce=riding?.004*sin(t*16):(.022+.018*run)*abs(sin(p))*m;
 const hip=seated?.608+progress*.325:riding?.902:.935+bounce-.018*m+(dance?.06*abs(sin(beat)):0),neck=hip+.54+breath,swivel=sin(p)*m*.115,idle=sin(t*1.2+id*3)*.065*(1-m);
 origin(x,jump,z,a);
 if(riding)scooter(d.vehicle?.color??[0x24a681,0xff702c,0x943236,0x365cbb][id%4],d.p);
 if(active&&courier?.loaded){
  const py=riding?1.025:1.237,pz=riding?-.5:-.326;
  boxMat(0,py,pz,.48,.42,.36,0xc68945,'cloth');
  boxMat(0,py,pz,.079,.428,.369,0xffda8a,'cloth');
  boxMat(0,py,pz,.485,.047,.366,0xecd1a2,'cloth');
  boxMat(.135,py+.08,pz-.188,.125,.079,.011,cream,'cloth')
 }
 const legSeg=lod?8:medLod?12:16;
 for(let side of [-1,1]){
  let phase=p+(side>0?0:PI),f=sin(phase),lift=max(0,cos(phase));
  let footY=.12+lift*(.18+.22*run)*m,footZ=.014+f*m*(.34+.16*run),legX=side*(.114+.018*m);
  if(jump>.02){footY+=side>0?.27:.11;footZ+=side>0?.18:-.34}
  if(seated){footZ=(.49+.047*sin(id*13+side))*(1-progress);legX=(.177-.06*progress)*side;footY=.123}
  if(riding){footY=.34;footZ=.343;legX=side*.177}
  let ankle=[legX,footY,footZ],base=[side*.103,hip,0];
  const gap=hip-footY,reach=hypot(gap,footZ),h=sqrt(max(0,.424*.424-reach*reach*.25));
  let knee=[legX,(hip+footY)*.5+footZ*h/reach,footZ*.5+gap*h/reach];
  if(seated)knee=[legX,.585-.046*progress,.43*(1-progress)];
  if(riding)knee=[legX,.71,.39];
  limb(base,knee,jeans,.102,.116,0,-1,'cloth');
  limb(knee,ankle,dark(jeans,.95),.078,.087,1,-1,'cloth');
  if(!lod)oval(knee[0],knee[1],knee[2],.088,.086,.088,jeans,legSeg,'cloth');
  shoeDraw(legX,footY,footZ,shirt,0xeee9df,id%2?0xded9d0:0x2d292a)
 }
 // Pelvis + leather belt + metallic alloy buckle (tucked flush so never clips seated legs)
 surface([[hip-.09,.144,.094],[hip-.016,.194,.13],[hip+.12,.178,.119]],jeans,legSeg,-1,'cloth');
 if(!lod){
  surface([[hip+.044,.186,.132],[hip+.076,.188,.134]],0x2a1f1c,medLod?12:24,-1,'rubber');
  boxMat(0,hip+.060,.128,.050,.032,.012,0xcbd2da,'alloy')
 }
 origin(x,jump,z,a+swivel+idle*.25);
 const width=female?.174:.204,lean=riding?clamp(d.lean||0,-.35,.35):0;
 const shift=.54*lean;
 // Anatomical sculpted torso with natural chest, waist taper, deltoid/clavicle slope & collar
 const tSeg=lod?10:medLod?14:22;
 surface([
  [hip-.028,.182,.132,0,0],
  [hip+.010,.192,.138,0,0],
  [hip+.048,.188,.134,0,0],
  [hip+.12,.170,.128,shift*.22,bend*.36],
  [hip+.24,.178,.137,shift*.46,bend*.62],
  [hip+.36,width+.018,.154,shift*.72,bend*.84],
  [neck-.092,width+.028,.138,shift*.86,bend*.96],
  [neck-.044,width+.006,.112,shift*.94,bend],
  [neck+.014,.086,.078,shift,bend]
 ],shirt,tSeg,fabric,fabric>=0?'':'cloth');
 if(!lod){
  for(let side of [-1,1]){
   // Back pocket & shoulder seam stitching
   rodMat([side*.025,hip-.002,-.129],[side*.142,hip-.02,-.104],.008,dark(jeans,.78),4,.008,'cloth');
   rodMat([side*.158,hip+.02,-.096],[side*.144,hip+.28,-.102+bend*.4],.004,dark(shirt,.74),4,.004,'cloth')
  }
  // Ribbed collar ring seated tightly around neck base (eliminates light sliver under chin)
  surface([[neck-.024,.104,.094,shift,bend],[neck+.028,.082,.077,shift,bend],[neck+.028,.056,.056,shift,bend]],dark(shirt,.68),medLod?14:22,-1,'cloth');
  if(id>=4&&!female){
   // Subtle buttoned shirt placket on front
   for(let k=0;k<4;k++)oval(shift*.7,hip+.14+k*.08,.146+bend*.6,.009,.009,.007,0xeae6dc,6,'alloy')
  }
 }
 if(id<4&&!lod){
  // Curved Vadodara 01..04 back print
  for(let k=0;k<6;k++){
   const t0=k/6,t1=(k+1)/6,x1=(t0-.5)*.233,x2=(t1-.5)*.233;
   const v=(px,py,m,u)=>point(px+shift*(.83-py*.38),neck-.094-py*.205,bend*(1-py*.39)-.160+1.53*px*px,u,m);
   quad(v(x1,0,0,t0),v(x2,0,0,t1),v(x2,1,1,t1),v(x1,1,1,t0),shirt,'jersey'+id,.98)
  }
 }
 // Articulated smooth arms, sleeve cuffs, palms, curved fingers, wristwatch
 for(let s of [-1,1]){
  let wave=-m*s*sin(p)*(.38+.37*run);
  if(jump>.02)wave=s*.81;
  let armL=neck-.092-s*lean*.14;
  let top=[shift+s*(width-.004),armL,bend];
  let elbow=[s*(width+.048),armL-.305*cos(wave),bend+.305*sin(wave)-.028];
  let wrist=[s*(width+.045),elbow[1]-.268*cos(wave+.22+run*.76),elbow[2]+.268*sin(wave+.22+run*.76)];
  if(seated){elbow=[s*.29,neck-.356,.159*(1-progress)];wrist=[s*(.167+.114*progress),.72+.011*bob+.152*progress,.38*(1-progress)]}
  if(riding){elbow=[s*.296+shift*.52,1.152,.275];wrist=[s*.283,1.112,.53]}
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
     rodMat([wrist[0]-.049,wrist[1]-.047,wrist[2]],[wrist[0]-.049,wrist[1]+.081,wrist[2]],.032,cream,10,.042,'paint',true);
     oval(wrist[0]-.049,wrist[1]+.081,wrist[2],.038,.006,.038,0x935625,10,'paint')
    }else rodMat(wrist,[.015,wrist[1]+.056,wrist[2]-.058],.008,0xcdd5db,6,.008,'alloy')
   }else if(act==='food'){
    elbow=[-.3,neck-.327,.096];wrist=[-.125,neck-.29,.337];
    rodMat([0,wrist[1]+.01,0.34],[0,wrist[1]+.045,0.34],.12,cream,14,.14,'paint',true);
    oval(0,wrist[1]+.06,.34,.11,.025,.11,0xffb325,12,'cloth')
   }
  }else if(act==='photo'){
   const lift=.36*(1-clamp(beat*.26,0,1));
   elbow=[s*.305,neck-.12-lift*.53,.22];wrist=[s*.102,neck+.167-lift,.227];
   if(s===1){
    boxMat(0,wrist[1],.245,.21,.143,.106,0x22252b,'rubber');
    rodMat([0,wrist[1],.295],[0,wrist[1],.395],.055,0x363b42,14,.058,'alloy',true);
    oval(0,wrist[1],.398,.048,.048,.012,beat>7&&beat<8?0xffffff:0x22384c,12,'glass')
   }
  }else if(act==='clean'){
   const sweep=sin(beat)*.31;
   elbow=[s*.263,neck-.306,.282];
   const grip=neck-.343+s*.117,along=(grip-.042)/(neck-.042);
   wrist=[mix(sweep,.223+sweep*.38,along)-s*.026,grip,mix(.715,.49,along)];
   if(s===1){rodMat([sweep,.042,.715],[.223+sweep*.38,neck,.49],.022,woods,8,.022,'cloth');boxMat(sweep,.04,.715,.61,.077,.123,0x28505b,'cloth')}
  }
  const cuff=top.map((v,i)=>mix(v,elbow[i],.56));
  const sleeveEnd=top.map((v,i)=>mix(v,elbow[i],.59));
  const armStart=top.map((v,i)=>mix(v,elbow[i],.52));
  // Match shoulder deltoid cap directly to shirt hex color ('cloth', NOT atlas UV 0,0!)
  oval(...top,.063,.060,.068,shirt,lod?6:14,'cloth');
  limb(top,sleeveEnd,shirt,.066,.070,0,fabric,fabric>=0?'':'cloth');
  if(!lod)oval(...cuff,.066,.024,.069,dark(shirt,.82),14,'cloth');
  limb(armStart,elbow,skin,.052,.057,0,-1,'skin');
  limb(elbow,wrist,skin,.045,.049,2,-1,'skin');
  if(!lod){
   oval(...elbow,.045,.045,.045,skin,10,'skin');
   oval(wrist[0],wrist[1]-(riding?0:.031),wrist[2]+.012,.033,.054,.041,skin,12,'skin');
   if(!riding&&!act&&!d.wave&&!medLod)for(let j=0;j<4;j++){
    const fy=wrist[1]-.067,fz=wrist[2]+.016+(j-1.5)*.020;
    rodMat([wrist[0],fy,fz],[wrist[0]-.018*s,fy-.044+.006*abs(j-1),fz+.007],.010,skin,6,.008,'skin',true)
   }
   oval(wrist[0]-s*.024,wrist[1]-.026,wrist[2]+.042,.014,.032,.017,skin,6,'skin');
   // Wristwatch with metallic case on left arm
   if(s===-1){
    const wq=wrist.map((v,i)=>mix(v,elbow[i],.11));
    rodMat(wrist,wq,.049,0x242122,10,.049,'rubber');
    oval(wrist[0]-.044,wrist[1]+.02,wrist[2]+.012,.010,.022,.022,0xd8dfe6,8,'alloy')
   }
  }else boxMat(wrist[0],wrist[1]-.044,wrist[2],.076,.114,.086,skin,'skin')
 }
 // Sculpted neck (slightly fuller & sunk deeper so zero gap shows at collar)
 const headZ=bend+.018+.028*run;
 surface([[neck-.11,.086,.085,shift,bend],[neck-.01,.076,.078,shift*1.04,bend*.7+headZ*.3],[neck+.05,.070,.075,shift*1.12,headZ*.65+bend*.35],[neck+.115,.068,.076,shift*1.19,headZ]],dark(skin,.88),lod?10:20,-1,'skin');
 if(female&&id===6)surface([[.09,.271,.167],[hip,.203,.136],[hip+.13,.198,.154]],0xbe3855,lod?8:16,-1,'cloth');
 // High-resolution sculpted head with brow ridge, eye sockets, contoured nose, cheekbones, jawline & ears
 const faceY=neck+.168;
 origin(x+sin(a)*headZ+cos(a)*shift*1.23,jump+faceY,z+cos(a)*headZ-sin(a)*shift*1.23,a+idle+swivel*.4+(seated?.21*sin(t*.74+id*1.3):0));
 const index=[0,1,2,3,4,5,6,7,4,5,7,4,6,7][id]??7;
 const speechName=id<4?id:d.key?locals[d.key][0]:passerNames[d.slot%passerNames.length];
 const open=speechName===speechBox.speaker?.003+.010*abs(sin(clock*14)):0;
 const rings=[
  [-.13,.018,.049,.054,.992,.093],[-.117,.054,.078,.036,.956,.235],[-.095,.071,.092,.025,.893,.307],
  [-.068,.082,.106,.014,.784,.354],[-.058,.086,.109,.012,.747,.362],[-.041,.09,.109,.01,.689,.37],
  [-.025,.093,.112,.008,.615,.374],[.005,.096,.117,.002,.491,.375],[.021,.096,.119,-.003,.426,.374],
  [.046,.098,.126,-.004,.333,.378],[.085,.099,.127,-.007,.17,.387],[.115,.096,.117,-.009,.033,.385],
  [.14,.089,.104,-.011,.009,.344],[.157,.061,.074,-.014,.009,.27],[.164,.001,.001,-.016,.009,.012]
 ];
 let prev;
 const N=lod?12:medLod?16:24;
 for(let i=0;i<rings.length;i++){
  if(lod&&[1,3,5,7,9,11,13].includes(i))continue;
  const [y,w,rz,offset,v,tx]=rings[i],row=[];
  for(let j=0;j<=N;j++){
   const ang=TAU*(j/N-.5),sa=sin(ang),ca=cos(ang);
   // Subtle anatomical facial sculpting: nose bridge + cheekbones + brow + eye socket recess + chin
   const faceFront=max(0,ca);
   const nose=(i===6?.028:i===7?.019:i===8?.011:0)*max(0,1-abs(sa)*3.9)*faceFront;
   const brow=(i===9?.007:0)*max(0,1-abs(sa)*1.8)*faceFront;
   const socket=(i===8?-.008:0)*max(0,1-abs(abs(sa)-.28)*8.5)*faceFront;
   const cheek=(i===6?.006:0)*max(0,1-abs(abs(sa)-.48)*5.2)*faceFront;
   const chin=(i===2||i===1?.006:0)*max(0,1-abs(sa)*3.2)*faceFront;
   const jaw=(i===3?.004:0)*max(0,1-abs(abs(sa)-.62)*4)*faceFront;
   const p=point(w*sa,y-(i<=3?open:0),offset+rz*ca+nose+brow+socket+cheek+chin+jaw,((index%4)+.5-sa*tx)/4,((index>>2)+v)/2);
   p.lit=1.0+.10*(cs*sa+sn*ca)-.10*abs(sa)+(i<3?-.12:0)+(socket<0?-.08:0);
   nrm(p,sa*1.05,i<4?-.36:i>10?.48:i===9?.16:0,ca);
   row.push(p);
   if(j&&prev){
    const front=cos(ang-PI/N)>0;
    const scalp=i>=12||(i>=5+Math.round(1.9*sa*sa)&&!front);
    quad(prev[j-1],prev[j],p,row[j-1],scalp?hair:skin,front&&i<12?'heads':(scalp?'cloth':'skin'),1)
   }
  }
  prev=row
 }
 if(!lod){
  for(let s of [-1,1]){
   oval(.094*s,-.010,-.006,.014,.034,.022,skin,10,'skin');
   oval(.099*s,-.010,-.004,.006,.020,.010,dark(skin,.74),8,'skin')
  }
  if(open)oval(0,-.058-open*.5,.124,.026,open*.57,.006,0x492021,8,'rubber');
  drawHair(index,female,hair,skin)
 }else if(female)oval(0,-.09,-.098,.115,.20,.068,hair,10,'cloth');
 // Sleek metallic full-face motorcycle helmet with curved smoked glass visor when riding scooter
 if(riding){
  const hCol=[0x185c4e,0xd6362d,0x1d232b,0x274d8c][id%4];
  oval(0,.069,-.01,.146,.143,.168,hCol,lod?10:20,'paint');
  surface([[.01,.132,.145,0,.032],[.055,.139,.151,0,.038],[.095,.125,.138,0,.028]],0x101820,lod?10:18,-1,'glass');
  rodMat([-.144,.012,-.02],[.144,.012,-.02],.014,0x191a1f,8,.014,'rubber')
 }
}

// ---------- SHARED HIGH-DETAIL AUTOMOTIVE WHEEL & INTERIOR BUILDERS ----------
function wheelReal(x,y,z,r,w,spin=0,style=0,calCol=0xd62828,rimCol=0xd6dce2){
 const dist=hypot(ox-camera.x,oz-camera.z);
 const N=dist<(graphics?16:9)?20:dist<32?14:10;
 const hi=N>=20;
 const outSide=x>0?1:x<0?-1:0;
 const {s,r:c}=circle(N);
 const ca=cos(spin),sa=sin(spin);
 const pt=(i,rad,l)=>{
  const u=s[i]*ca+c[i]*sa,v=c[i]*ca-s[i]*sa;
  return point(x+w*l,y+r*rad*u,z+r*rad*v)
 };
 const normAt=(p,i,nx,radScale)=>{
  const u=s[i]*ca+c[i]*sa,v=c[i]*ca-s[i]*sa;
  return nrm(p,nx,u*radScale,v*radScale)
 };
 // Rounded rubber tire tread & sidewalls
 for(let i=0;i<N;i++){
  const j=(i+1)%N;
  const p0=pt(i,.985,-.76),p1=pt(i,1,0),p3=pt(i,.985,.76);
  const q0=pt(j,.985,-.76),q1=pt(j,1,0),q3=pt(j,.985,.76);
  normAt(p0,i,-.35,1);normAt(p1,i,0,1);normAt(p3,i,.35,1);
  normAt(q0,j,-.35,1);normAt(q1,j,0,1);normAt(q3,j,.35,1);
  p0.lit=q0.lit=p3.lit=q3.lit=.88;p1.lit=q1.lit=.94;
  if(hi){quad(p0,p1,q1,q0,0x1e1f24,'rubber');quad(p1,p3,q3,q1,0x1d1e23,'rubber')}
  else quad(p0,p3,q3,q0,0x1c1d22,'rubber');
  for(let sd of [-1,1]){
   const aOut=pt(i,.985,sd*.76),bOut=pt(j,.985,sd*.76);
   const aMid=pt(i,.87,sd*.98),bMid=pt(j,.87,sd*.98);
   const aLip=pt(i,.69,sd*.94),bLip=pt(j,.69,sd*.94);
   const aIn=pt(i,.56,sd*.78),bIn=pt(j,.56,sd*.78);
   const aCen=pt(i,0,sd*.82),bCen=pt(j,0,sd*.82);
   normAt(aOut,i,sd*.7,.7);normAt(bOut,j,sd*.7,.7);
   normAt(aMid,i,sd,0.18);normAt(bMid,j,sd,0.18);
   normAt(aLip,i,sd,-.25);normAt(bLip,j,sd,-.25);
   normAt(aIn,i,sd,-.3);normAt(bIn,j,sd,-.3);
   normAt(aCen,i,sd,0);normAt(bCen,j,sd,0);
   quad(aOut,bOut,bMid,aMid,0x222328,'rubber');
   quad(aMid,bMid,bLip,aLip,0x1d1e23,'rubber');
   const outerFace=outSide===0||sd===outSide;
   if(outerFace){
    const aRim=pt(i,.64,sd*.98),bRim=pt(j,.64,sd*.98);
    normAt(aRim,i,sd,0);normAt(bRim,j,sd,0);
    quad(aLip,bLip,bRim,aRim,rimCol,'alloy');
    quad(aRim,bRim,bIn,aIn,dark(rimCol,.72),'alloy');
    quad(aIn,bIn,bCen,aCen,hi?0x1c1e24:0x363a42,hi?'rubber':'alloy');
    if(hi){
     const rA=pt(i,.48,sd*.79),rB=pt(j,.48,sd*.79),rC=pt(j,.22,sd*.79),rD=pt(i,.22,sd*.79);
     normAt(rA,i,sd,0);normAt(rB,j,sd,0);normAt(rC,j,sd,0);normAt(rD,i,sd,0);
     quad(rA,rB,rC,rD,0x8c9299,'alloy',.92);
     const hA=pt(i,.16,sd*.99),hB=pt(j,.16,sd*.99),hC=pt(j,0,sd*1.01),hD=pt(i,0,sd*1.01);
     normAt(hA,i,sd,0);normAt(hB,j,sd,0);normAt(hC,j,sd,0);normAt(hD,i,sd,0);
     quad(hA,hB,hC,hD,dark(rimCol,.9),'alloy')
    }
   }else{
    quad(aLip,bLip,bCen,aCen,0x1d1e24,'rubber')
   }
  }
 }
 // Sculpted directional alloy spokes + painted brake caliper (only on visible wheel faces!)
 if(N>=14){
  const spokeN=style===2?8:style===1?6:5;
  const spW=style===2?.025:style===1?.044:.038;
  const sides=outSide===0?[-1,1]:[outSide];
  for(let sd of sides){
   const wx=x+sd*w*.97;
   for(let k=0;k<spokeN;k++){
    const ang=k*TAU/spokeN+spin;
    const p1=[wx,y+r*.15*sin(ang),z+r*.15*cos(ang)];
    if(style===0&&hi){
     for(const dA of [-.14,.14]){
      const p2=[x+sd*w*.95,y+r*.64*sin(ang+dA),z+r*.64*cos(ang+dA)];
      rodMat(p1,p2,spW*.62,rimCol,4,spW*.48,'alloy')
     }
    }else{
     const twist=style===2?.14:0;
     const p2=[x+sd*w*.95,y+r*.64*sin(ang+twist),z+r*.64*cos(ang+twist)];
     rodMat(p1,p2,spW,rimCol,4,spW*.78,'alloy')
    }
   }
   if(hi)boxMat(x+sd*w*.76,y+r*.14,z-r*.30,w*.18,r*.29,r*.18,calCol,'paint',1.0)
  }
 }
}
function vehicleLens(x,y,z,w,h,mat,n=12){
 const center=point(x,y,z+Math.sign(z)*.009,.5,.5),{s,r}=circle(n);
 nrm(center,0,0,Math.sign(z));
 let prev;
 for(let i=0;i<=n;i++){
  const p=point(x+w*s[i],y+h*r[i],z,.5+s[i]*.5,.5-r[i]*.5);
  nrm(p,s[i]*.25,r[i]*.25,Math.sign(z));
  if(i)tri(center,prev,p,0xffffff,mat);
  prev=p
 }
}

// ---------- REALISTIC UPGRADED SCOOTER & AUTO-RICKSHAW ----------
function scooter(col,p=0){
 const detail=hypot(ox-camera.x,oz-camera.z)<(graphics?22:10),n=detail?20:10;
 wheelReal(0,.304,-.63,.301,.078,p,3,0xd43030,0xcad1d8);
 wheelReal(0,.306,.68,.303,.076,p,3,0xd43030,0xcad1d8);
 boxMat(0,.262,.195,.41,.076,.69,0x1d1e24,'rubber');
 surface([[.31,.12,.22,0,-.22],[.51,.20,.44,0,-.39],[.65,.24,.50,0,-.39],[.74,.20,.44,0,-.36]],col,n,-1,'paint');
 surface([[.705,.198,.448,0,-.355],[.778,.216,.446,0,-.355],[.835,.182,.41,0,-.35],[.84,.005,.005,0,-.35]],0x222026,n,-1,'cloth');
 oval(0,.838,-.535,.198,.046,.235,0x2f2b33,n,'cloth');
 surface([[.285,.186,.070,0,.521],[.52,.206,.070,0,.509],[.81,.242,.118,0,.586],[.93,.218,.105,0,.561],[1.06,.106,.076,0,.51]],col,n,-1,'paint');
 oval(0,.61,.705,.124,.062,.272,col,n,'paint');
 rodMat([-.37,1.113,.508],[.37,1.113,.508],.028,0x202228,8,.028,'rubber');
 oval(0,1.084,.557,.182,.108,.134,col,n,'paint');
 oval(0,1.148,.484,.130,.056,.084,0x202228,n,'rubber');
 // DRL LED projector headlamp & taillight
 vehicleLens(0,1.081,.690,.140,.082,'alloy',n);
 vehicleLens(0,1.081,.703,.116,.064,'headlight',n);
 vehicleLens(0,.679,-.890,.162,.052,'taillight',n);
 boxMat(0,.546,-.874,.25,.123,.046,0x1d1e24,'rubber');wall(0,.495,-.899,.232,.098,'plate');
 for(let s of [-1,1]){
  rodMat([s*.093,.30,.68],[s*.093,.858,.559],.027,0xb8c2cc,8,.027,'alloy');
  rodMat([s*.101,.302,-.63],[s*.102,.37,-.123],.044,0x454b52,8,.044,'alloy');
  if(detail){
   rodMat([s*.19,1.104,.52],[s*.327,1.298,.564],.011,0xd8e0e8,8,.011,'alloy');
   oval(.333*s,1.31,.573,.08,.048,.024,0x1d1e24,10,'rubber');
   vehicleLens(.333*s,1.31,.547,.068,.037,'glass',10);
   rodMat([s*.17,.754,-.632],[s*.154,.855,-.839],.017,0xcbd3dc,8,.017,'alloy');
   oval(s*.18,.813,.659,.032,.064,.027,0xffab24,8,'headlight')
  }
 }
 if(detail){
  rodMat([-.154,.855,-.839],[.154,.855,-.839],.018,0xcbd3dc,8,.018,'alloy');
  rodMat([-.162,.25,-.19],[-.187,.354,-.845],.071,0x646b73,12,.086,'alloy');
  vehicleLens(-.187,.354,-.848,.062,.063,'alloy');
  panel([-.27,.425,-.791],[-.248,.347,-.343],[-.248,.259,-.343],[-.27,.318,-.791],'alloy');
  panel([-.092,1.187,.526],[.092,1.187,.526],[.085,1.154,.405],[-.085,1.154,.405],'glass',.85,0x2a3d4c)
 }
}
function renderAutoRickshaw(car){
 const green=0x0d7249,gold=0xffbe1f,roof=0x1e1d20,dist=hypot(car.x-camera.x,car.z-camera.z);
 const detail=dist<(graphics?24:11),n=detail?20:10,spin=car.spin||0;
 for(let s of [-1,1])wheelReal(.625*s,.307,-.77,.305,.106,spin,3,0x6a6d75,0xc6ccd2);
 wheelReal(0,.309,1.06,.309,.095,spin,3,0x6a6d75,0xc6ccd2);
 boxMat(0,.444,-.16,1.35,.27,1.98,green,'paint');
 boxMat(0,.867,-1.02,1.367,.63,.214,gold,'paint');
 boxMat(0,1.407,-1.048,1.38,.514,.16,roof,'cloth');
 wall(0,1.256,-1.131,.957,.307,'glass');
 boxMat(0,.436,-1.167,1.4,.088,.119,0x1d1e24,'rubber');
 panel([-.65,.45,-1.229],[.65,.45,-1.229],[.65,.41,-1.229],[-.65,.41,-1.229],'alloy');
 wall(0,.613,-1.14,.413,.113,'plate');
 surface([[.57,.52,.22,0,.826],[.75,.66,.29,0,.898],[1.02,.658,.275,0,.909],[1.12,.61,.235,0,.9]],green,n,-1,'paint');
 oval(0,.62,1.125,.152,.079,.322,gold,n,'paint');
 boxMat(0,1.076,1.088,1.22,.108,.131,gold,'paint');
 panel([-.59,1.644,.88],[.59,1.644,.88],[.625,1.128,1.123],[-.625,1.128,1.123],'glass',.9,0x2a3b47);
 vehicleLens(0,.864,1.192,.162,.158,'alloy',n);
 vehicleLens(0,.864,1.206,.13,.128,'headlight',n);
 boxMat(0,1.703,-.093,1.45,.16,2.118,roof,'cloth');
 surface([[1.766,.784,1.132,0,-.093],[1.88,.69,1.04,0,-.093],[1.92,.01,.01,0,-.093]],roof,detail?16:8,-1,'cloth');
 boxMat(0,1.674,.961,1.411,.114,.141,gold,'paint');
 boxMat(0,.689,-.713,1.21,.194,.47,0x493226,'cloth');
 boxMat(0,.901,-.903,1.19,.412,.126,0x3a281e,'cloth');
 boxMat(0,.694,.244,.511,.23,.423,0x1d1e24,'rubber');
 if(!car.parked)driverMini(0,.78,.22,0xa2603b,0xe2d4b5,0x1f1918,[0,1.048,.71]);
 for(let s of [-1,1]){
  boxMat(.659*s,.866,-.693,.084,.592,.729,gold,'paint');
  boxMat(.659*s,1.375,-.923,.088,.59,.291,roof,'cloth');
  rodMat([.676*s,.554,-.261],[.676*s,1.68,-.261],.024,0xcbd2da,8,.024,'alloy');
  rodMat([s*.636,1.08,1.13],[s*.605,1.68,.873],.048,gold,8,.044,'paint');
  rodMat([s*.117,.31,1.06],[s*.117,.789,.885],.034,0xb8c0c8,8,.034,'alloy');
  vehicleLens(s*.536,.814,-1.137,.095,.076,'taillight',12);
  boxMat(s*.536,.931,-1.145,.156,.052,.044,0xff8814,'headlight');
  boxMat(s*.541,1.075,1.159,.134,.062,.036,0xff9f15,'headlight');
  if(detail){
   rodMat([s*.623,1.29,1.039],[s*.816,1.42,1.01],.014,0xcbd2da,6,.014,'alloy');
   oval(s*.821,1.445,1.018,.069,.106,.033,0x1c1e24,10,'rubber');
   vehicleLens(s*.821,1.445,.982,.057,.088,'glass')
  }
 }
 if(detail){
  for(let j=-2;j<=2;j++)rodMat([j*.217,1.829,-1.055],[j*.217,1.851,.867],.022,0x303238,6,.022,'rubber');
  rodMat([-.38,1.145,1.124],[.25,1.409,1.011],.013,0x1c1e24,6,.013,'rubber');
  rodMat([-.34,1.048,.71],[.34,1.048,.71],.025,0x1d1e24,8,.025,'rubber');
  boxMat(-.447,1.147,.771,.202,.202,.154,0x1c1e24,'rubber');wall(-.447,1.106,.689,.158,.095,'chrome');
  for(let j=0;j<4;j++)boxMat(0,.81+j*.052,-1.139,.601,.023,.031,0xb8c0c8,'alloy')
 }
}

// ---------- PARAMETRIC SCULPTED CAR BUILDER (6 DISTINCT REALISTIC CLASSES) ----------
function sampleBody(sp,zTarget){
 const bs=sp.body;
 if(zTarget<=bs[0][0])return [bs[0][1],bs[0][2]];
 const last=bs.length-1;
 if(zTarget>=bs[last][0])return [bs[last][1],bs[last][2]];
 for(let i=1;i<=last;i++){
  if(zTarget<=bs[i][0]){
   const t=(zTarget-bs[i-1][0])/(bs[i][0]-bs[i-1][0]||1);
   return [mix(bs[i-1][1],bs[i][1],t),mix(bs[i-1][2],bs[i][2],t)]
  }
 }
 return [bs[last][1],bs[last][2]]
}
const CAR_SPECS={
 hatch:{
  wheelZ:[-1.18,1.19],track:.80,wheelR:.325,wheelW:.125,rimStyle:0,rimCol:0xdde2e8,calCol:0xd92626,
  rideH:.19,roofDark:true,grille:'hex',head:'proj',tail:'wrap',spoiler:'hatch',exhaust:1,sunroof:true,
  body:[
   [-1.92,.72,.84],[-1.84,.82,.92],[-1.68,.88,.99],[-1.44,.905,1.02],[-1.18,.92,1.035],[-.84,.895,1.015],
   [-.20,.885,1.00],[.55,.89,.985],[.98,.905,.965],[1.19,.92,.95],[1.48,.90,.905],[1.72,.84,.84],[1.85,.74,.76],[1.92,.64,.70]
  ],
  cab:[
   [-1.64,.98,.78],[-1.46,1.22,.74],[-1.24,1.46,.70],[-.96,1.51,.68],[-.45,1.53,.68],[.12,1.525,.675],[.38,1.48,.68],[.54,1.42,.70],[.84,1.21,.75],[1.12,.955,.80]
  ],
  pillars:[[-1.56,1.45,-1.22,.095,false],[-.34,1.46,-.32,.058,true],[1.06,1.43,.48,.052,false]],
  sideC:[-1.60,1.00,-1.24,1.44,-.96,1.47,.32,1.45,.48,1.40,1.08,.965],
  frontZ:1.92,rearZ:-1.92,mirrorZ:.78,mirrorY:1.05,doorZ:[-.92,-.10],seatZ:[-.18,.54],driver:[.34,.58,.02]
 },
 sedan:{
  wheelZ:[-1.34,1.34],track:.82,wheelR:.335,wheelW:.128,rimStyle:0,rimCol:0xe2e6eb,calCol:0x9aa2ab,
  rideH:.18,roofDark:false,grille:'slat',head:'proj',tail:'bar',spoiler:'lip',exhaust:2,sunroof:true,
  body:[
   [-2.24,.74,.86],[-2.12,.84,.93],[-1.92,.89,.98],[-1.66,.91,1.00],[-1.34,.93,1.005],[-.95,.905,.995],
   [-.22,.895,.98],[.65,.90,.965],[1.06,.915,.95],[1.34,.93,.935],[1.68,.91,.89],[1.96,.845,.81],[2.14,.75,.73],[2.22,.64,.67]
  ],
  cab:[
   [-1.76,.98,.77],[-1.48,1.22,.73],[-1.12,1.43,.69],[-.78,1.465,.68],[-.26,1.48,.68],[.24,1.47,.675],[.48,1.41,.69],[.84,1.19,.75],[1.18,.95,.80]
  ],
  pillars:[[-1.68,1.40,-1.10,.088,false],[-.26,1.42,-.24,.056,true],[1.12,1.39,.52,.05,false]],
  sideC:[-1.68,1.00,-1.12,1.41,-.78,1.43,.34,1.42,.52,1.37,1.14,.96],
  frontZ:2.22,rearZ:-2.24,mirrorZ:.82,mirrorY:1.03,doorZ:[-.98,-.10],seatZ:[-.28,.55],driver:[.34,.57,.05]
 },
 taxi:{
  wheelZ:[-1.34,1.34],track:.82,wheelR:.335,wheelW:.128,rimStyle:3,rimCol:0xd4d9df,calCol:0x60656d,
  rideH:.18,roofDark:true,taxi:true,grille:'slat',head:'proj',tail:'bar',spoiler:false,exhaust:1,sunroof:false,
  body:[
   [-2.24,.74,.86],[-2.12,.84,.93],[-1.92,.89,.98],[-1.66,.91,1.00],[-1.34,.93,1.005],[-.95,.905,.995],
   [-.22,.895,.98],[.65,.90,.965],[1.06,.915,.95],[1.34,.93,.935],[1.68,.91,.89],[1.96,.845,.81],[2.14,.75,.73],[2.22,.64,.67]
  ],
  cab:[
   [-1.76,.98,.77],[-1.48,1.22,.73],[-1.12,1.43,.69],[-.78,1.465,.68],[-.26,1.48,.68],[.24,1.47,.675],[.48,1.41,.69],[.84,1.19,.75],[1.18,.95,.80]
  ],
  pillars:[[-1.68,1.40,-1.10,.088,false],[-.26,1.42,-.24,.056,true],[1.12,1.39,.52,.05,false]],
  sideC:[-1.68,1.00,-1.12,1.41,-.78,1.43,.34,1.42,.52,1.37,1.14,.96],
  frontZ:2.22,rearZ:-2.24,mirrorZ:.82,mirrorY:1.03,doorZ:[-.98,-.10],seatZ:[-.28,.55],driver:[.34,.57,.05]
 },
 suv:{
  wheelZ:[-1.38,1.40],track:.89,wheelR:.405,wheelW:.155,rimStyle:1,rimCol:0xdde2e8,calCol:0xc62828,
  rideH:.26,roofDark:false,grille:'slat',head:'bar',tail:'bar',spoiler:'hatch',exhaust:2,rails:true,skid:true,sunroof:true,
  body:[
   [-2.28,.83,1.04],[-2.16,.93,1.11],[-1.96,.98,1.15],[-1.68,1.00,1.17],[-1.38,1.025,1.18],[-.96,.98,1.165],
   [-.18,.97,1.16],[.75,.98,1.15],[1.10,1.00,1.14],[1.40,1.025,1.135],[1.78,.99,1.105],[2.08,.93,1.04],[2.22,.84,.96],[2.30,.75,.88]
  ],
  cab:[
   [-2.08,1.14,.86],[-1.92,1.48,.81],[-1.72,1.76,.76],[-1.35,1.81,.75],[-.55,1.825,.75],[.22,1.81,.745],[.52,1.74,.755],[.84,1.48,.81],[1.18,1.13,.86]
  ],
  pillars:[[-1.98,1.73,-1.70,.105,false],[-.92,1.76,-.90,.066,true],[-.04,1.76,-.02,.064,true],[1.12,1.72,.54,.056,false]],
  sideC:[-1.98,1.15,-1.72,1.73,-.92,1.75,.32,1.75,.54,1.69,1.14,1.14],
  frontZ:2.30,rearZ:-2.28,mirrorZ:.85,mirrorY:1.22,doorZ:[-.98,-.08],seatZ:[-.35,.52],driver:[.38,.77,.04]
 },
 sports:{
  wheelZ:[-1.36,1.34],track:.91,wheelR:.355,wheelW:.17,rimStyle:2,rimCol:0xd9b86c,calCol:0xe62020,
  rideH:.14,roofDark:true,grille:'low',head:'quad',tail:'blade',spoiler:'gt',exhaust:4,sunroof:false,engineBay:true,
  body:[
   [-2.24,.84,.80],[-2.12,.95,.86],[-1.90,1.01,.895],[-1.58,1.04,.91],[-1.36,1.06,.905],[-.88,.99,.845],
   [-.18,.97,.825],[.72,.99,.805],[1.12,1.01,.79],[1.34,1.03,.775],[1.72,.97,.715],[2.04,.88,.61],[2.18,.78,.51],[2.28,.65,.44]
  ],
  cab:[
   [-1.80,.88,.76],[-1.36,1.08,.75],[-.92,1.22,.73],[-.45,1.28,.72],[.06,1.28,.71],[.38,1.23,.72],[.76,1.04,.78],[1.16,.79,.84]
  ],
  pillars:[[-1.60,1.16,-.92,.068,false],[-.24,1.24,-.22,.038,true],[1.08,1.20,.40,.042,false]],
  sideC:[-1.32,.86,-.92,1.19,-.32,1.24,.22,1.23,.44,1.18,1.12,.80],
  frontZ:2.28,rearZ:-2.24,mirrorZ:.84,mirrorY:.87,doorZ:[-.82,-.12],seatZ:[-.28,.36],driver:[.36,.36,-.02]
 },
 pickup:{
  wheelZ:[-1.48,1.50],track:.905,wheelR:.425,wheelW:.16,rimStyle:1,rimCol:0xcfd5dc,calCol:0xc44820,
  rideH:.29,roofDark:false,grille:'slat',head:'bar',tail:'pickup',spoiler:false,exhaust:2,bed:true,skid:true,
  body:[
   [-2.42,.89,1.14],[-2.32,.97,1.17],[-1.95,.99,1.185],[-1.48,1.03,1.195],[-.98,.99,1.18],
   [-.30,.98,1.175],[.78,.99,1.165],[1.16,1.01,1.16],[1.50,1.035,1.155],[1.92,1.00,1.12],[2.22,.93,1.06],[2.36,.84,.96],[2.44,.75,.89]
  ],
  cab:[
   [-.72,1.16,.86],[-.62,1.58,.81],[-.48,1.83,.76],[.12,1.84,.76],[.46,1.81,.755],[.66,1.74,.76],[.98,1.48,.82],[1.28,1.14,.87]
  ],
  pillars:[[-.68,1.79,-.54,.086,false],[.08,1.79,.10,.064,true],[1.22,1.72,.68,.056,false]],
  sideC:[-.62,1.17,-.48,1.78,.10,1.79,.46,1.78,.66,1.71,1.24,1.15],
  frontZ:2.44,rearZ:-2.42,mirrorZ:.92,mirrorY:1.24,doorZ:[-.32,.48],seatZ:[-.28,.45],driver:[.40,.80,.16]
 }
};

function buildCar(kind,color,roll=0,opts=null){
 const sp=CAR_SPECS[kind]||CAR_SPECS.hatch;
 const dist=hypot(ox-camera.x,oz-camera.z);
 const hi=dist<(graphics?16:9),mid=dist<(graphics?38:16);
 const trim=0x1e2026,chrome=0xdce2e8;
 const roofCol=sp.taxi?0xffc41f:sp.roofDark?0x1b1d23:color;
 // 1) 4 multi-piece alloy wheels with tire tread & brake calipers
 for(let s of [-1,1])for(const az of sp.wheelZ){
  wheelReal(sp.track*s,sp.wheelR,az,sp.wheelR,sp.wheelW,roll,sp.rimStyle,sp.calCol,sp.rimCol)
 }
 // Dark inner chassis tub & wheel-well liners
 const tailW=sp.body[0][1],noseW=sp.body[sp.body.length-1][1];
 boxMat(0,sp.rideH+.19,0,min(tailW,noseW)*1.86,.32,(sp.frontZ-sp.rearZ)*.85,trim,'rubber',.66);
 if(hi)for(let s of [-1,1])for(const az of sp.wheelZ){
  surface([[sp.rideH+.08,sp.wheelR*.45,sp.wheelR*1.04,s*(sp.track-.10),az],[sp.rideH+sp.wheelR*1.42,sp.wheelR*.40,sp.wheelR*.98,s*(sp.track-.10),az]],0x14151a,10,-1,'rubber')
 }
 // 2) Smooth sculpted lofted body shell with rounded corners & continuous outward normals
 const st=hi?sp.body:sp.body.filter((_,i)=>i===0||i===sp.body.length-1||i%2===1);
 const rings=[];
 for(let i=0;i<st.length;i++){
  const [z,w,h]=st[i];
  let arch=sp.rideH;
  for(const az of sp.wheelZ){
   const d=abs(z-az),ar=sp.wheelR+.082;
   if(d<ar)arch=max(arch,sp.wheelR+sqrt(max(0,ar*ar-d*d)))
  }
  const prof=[
   [.84,sp.rideH-.01,.70],
   [.965,arch,.84],
   [1.0,max(arch+.014,h*.70),.96],
   [.992,h*.89,1.02],
   [.945,h*.965,1.06],
   [.83,h*.99,1.04],
   [.56,h+(kind==='sports'?-.01:.014),1.05],
   [0,h+(kind==='sports'?.010:.030),1.07]
  ];
  const ring=[];
  const nzSlope=i===0?-.85:i===st.length-1?.85:z>sp.frontZ-.38?.45:z<sp.rearZ+.38?-.45:0;
  for(let side of [-1,1])for(const [k,y,l] of prof){
   const px=k*w*side;
   const u=point(px,y,z);
   u.lit=l;
   nrm(u,side*(y>h*.94?.18:k*.92),y>h*.90?.88:.16,nzSlope);
   ring.push(u)
  }
  rings.push(ring)
 }
 for(let i=0;i<rings.length;i++){
  const a=rings[i],b=rings[i-1];
  for(let j=0;j<7;j++){
   const isTrim=j===0;
   const mat=isTrim?'rubber':(sp.taxi&&j===1?'rubber':'paint');
   const col=isTrim?trim:(sp.taxi&&j===1?0x1b1d22:color);
   if(!i||i===rings.length-1){
    const capN=i?1:-1;
    const qa=a[j],qb=a[j+8],qc=a[j+9],qd=a[j+1];
    quad(qa,qb,qc,qd,color,'paint',.92);
    // Outward flat/slight-crowned front/rear fascia normals
    nrm(qa,0,.05,capN);nrm(qb,0,.05,capN);nrm(qc,0,.05,capN);nrm(qd,0,.05,capN)
   }
   if(!i)continue;
   for(const k of [j,j+8])quad(a[k],a[k+1],b[k+1],b[k],col,mat)
  }
 }
 // 3) Sculpted interior tub + steering wheel + live driver (clamped strictly BELOW hood/beltline!)
 if(mid){
  const cabFloor=sp.rideH+.22;
  const [,dashCowl]=sampleBody(sp,sp.seatZ[1]+.42);
  const dashTop=dashCowl-.16;
  const seatTop=min(dashTop+.18,sp.cab[3][1]-.24);
  const backH=max(.26,seatTop-cabFloor-.14);
  const hrY=min(sp.cab[3][1]-.16,seatTop+.10);
  boxMat(0,cabFloor+.13,sp.seatZ[0],sp.track*1.48,.22,.50,0x25272e,'cloth',.72);
  boxMat(0,cabFloor+.14+backH*.48,sp.seatZ[0]-.22,sp.track*1.42,backH*.9,.14,0x202229,'cloth',.74);
  for(let s of [-1,1]){
   boxMat(s*.34,cabFloor+.14,sp.seatZ[1],.46,.22,.48,0x25272e,'cloth',.72);
   boxMat(s*.34,cabFloor+.15+backH*.48,sp.seatZ[1]-.20,.42,backH*.92,.13,0x202229,'cloth',.74);
   oval(s*.34,hrY,sp.seatZ[1]-.21,.10,.085,.065,0x2b2d34,8,'cloth')
  }
  // Low sleek dashboard tucked cleanly beneath windshield base
  boxMat(0,dashTop-.11,sp.seatZ[1]+.36,sp.track*1.38,.20,.30,0x1d1f25,'rubber',.68);
  const swY=dashTop-.02,swZ=sp.seatZ[1]+.24;
  rodMat([sp.driver[0],swY,swZ],[sp.driver[0],swY+.03,swZ+.14],.020,0x1a1c22,8,.020,'rubber');
  for(let k=0;k<8;k++){
   const a0=k*TAU/8,a1=(k+1)*TAU/8,sr=.125;
   rodMat([sp.driver[0]+sin(a0)*sr,swY+cos(a0)*sr*.85,swZ-cos(a0)*sr*.3],[sp.driver[0]+sin(a1)*sr,swY+cos(a1)*sr*.85,swZ-cos(a1)*sr*.3],.012,0x1c1e24,5,.012,'rubber')
  }
  if(hi&&!opts?.parked){
   const drv=opts?.driver||{skin:0xb8704a,shirt:0x2b4a6e,hair:0x1e1918};
   const dBase=min(sp.driver[1],sp.cab[3][1]-.94);
   driverMini(sp.driver[0],dBase,sp.seatZ[1]-.02,drv.skin,drv.shirt,drv.hair,[sp.driver[0],swY,swZ])
  }
 }
 // 4) Sculpted cabin greenhouse, smoked reflective glass & solid painted curved roof with painted C/D frame shoulders
 const cab=sp.cab;
 let roofMax=0;for(const s of cab)if(s[1]>roofMax)roofMax=s[1];
 const glassThresh=kind==='sports'?.055:.065;
 const slices=hi?8:mid?6:4;
 let prevRow;
 for(let i=0;i<cab.length;i++){
  const [z,y,w]=cab[i];
  const isGlass=y<roofMax-glassThresh;
  const now=[];
  for(let j=0;j<=slices;j++){
   const u=2*j/slices-1;
   const crown=(kind==='sports'?.036:.050)*(1-u*u);
   const p=point(w*u,y+crown,z);
   p.lit=isGlass?.95:1.02;
   nrm(p,u*.38,1,isGlass?(z<0?-.58:.56):0);
   now.push(p);
   if(j&&i){
    const prevY=cab[i-1][1];
    const segGlass=y<roofMax-glassThresh||prevY<roofMax-glassThresh;
    // Frame outer edges of front windshield & rear glass with body-colored A/C/D pillars (real automotive look!)
    const edgeFrame=j===1||j===slices;
    const mat=segGlass&&!edgeFrame?'glass':'paint';
    const col=mat==='glass'?0x1c2833:(segGlass?color:roofCol);
    quad(prevRow[j-1],prevRow[j],p,now[j-1],col,mat,1)
   }
  }
  prevRow=now
 }
 // Solid curved painted roof outer header strips & panoramic sunroof
 if(sp.sunroof&&hi){
  const sy=roofMax+.053;
  panel([-.48,sy,.10],[.48,sy,.10],[.48,sy,-.70],[-.48,sy,-.70],'glass',1,0x101820)
 }
 if(hi&&!sp.taxi&&!sp.bed){
  const ay=roofMax+.046,az=cab[2][0]+.24;
  boxMat(0,ay+.045,az-.05,.034,.085,.17,roofCol,'paint')
 }
 // Side glass greenhouse, sleek painted pillars flush with cab edge & wing mirrors
 const cabEdgeAt=(zT)=>{
  if(zT<=cab[0][0])return cab[0][2];
  if(zT>=cab[cab.length-1][0])return cab[cab.length-1][2];
  for(let i=1;i<cab.length;i++){
   if(zT<=cab[i][0]){
    const t=(zT-cab[i-1][0])/(cab[i][0]-cab[i-1][0]||1);
    return mix(cab[i-1][2],cab[i][2],t)
   }
  }
  return cab[cab.length-1][2]
 };
 for(let s of [-1,1]){
  const sc=sp.sideC;
  for(let i=2;i<sc.length;i+=2){
   const z0=sc[i-2],y0=sc[i-1],z1=sc[i],y1=sc[i+1];
   const [bw0]=sampleBody(sp,z0),[bw1]=sampleBody(sp,z1);
   const topX0=cabEdgeAt(z0),topX1=cabEdgeAt(z1);
   const a=point(s*topX0,y0,z0);
   const b=point(s*topX1,y1,z1);
   const c=point(s*(bw1*.93),sc[1]-.02,z1);
   const d=point(s*(bw0*.93),sc[1]-.02,z0);
   nrm(a,s,0.22,0);nrm(b,s,0.22,0);nrm(c,s,0.12,0);nrm(d,s,0.12,0);
   a.lit=b.lit=c.lit=d.lit=1.0;
   quad(a,b,c,d,0x1c2833,'glass');
   rodMat([s*topX0,y0,z0],[s*topX1,y1,z1],.028,roofCol,6,.028,'paint')
  }
  for(const [z0,yTop,z1,r,isDark] of sp.pillars){
   const [bw]=sampleBody(sp,z0),topX=cabEdgeAt(z1);
   rodMat([s*bw*.92,sc[1]-.02,z0],[s*topX,yTop,z1],r*.72,isDark?trim:roofCol,8,r*.66,isDark?'rubber':'paint')
  }
  const [bm]=sampleBody(sp,sp.mirrorZ);
  if(mid)rodMat([s*bm*.96,sc[1]-.01,sc[0]],[s*bm*.96,sc[1]-.02,sc[sc.length-2]],.016,chrome,6,.016,'alloy');
  rodMat([s*bm*.90,sp.mirrorY-.04,sp.mirrorZ],[s*(bm+.12),sp.mirrorY,sp.mirrorZ+.02],.024,trim,6,.024,'rubber');
  oval(s*(bm+.16),sp.mirrorY+.01,sp.mirrorZ+.02,.108,.056,.080,color,hi?12:6,'paint');
  if(hi){
   vehicleLens(s*(bm+.16),sp.mirrorY+.01,sp.mirrorZ-.064,.086,.038,'glass',8);
   boxMat(s*(bm+.24),sp.mirrorY+.01,sp.mirrorZ+.042,.038,.012,.048,0xffaa18,'headlight')
  }
  if(kind==='sports'&&hi){
   boxMat(s*.97,.66,-.74,.075,.30,.52,0x12141a,'rubber',.55);
   boxMat(s*.99,.72,-.72,.035,.03,.46,color,'paint')
  }
  if(hi){
   for(const dz of sp.doorZ){
    const [bd]=sampleBody(sp,dz);
    oval(s*(bd+.015),sc[1]-.15,dz,.02,.018,.092,kind==='sports'?trim:chrome,10,kind==='sports'?'rubber':'alloy')
   }
   const [br]=sampleBody(sp,0);
   rodMat([s*(br-.01),sp.rideH+.06,sp.wheelZ[0]+.45],[s*(br-.01),sp.rideH+.06,sp.wheelZ[1]-.45],.030,trim,6,.030,'rubber')
  }
 }
 // 5) Front Fascia (width ALWAYS clamped cleanly inside noseW!)
 const fz=sp.frontZ,[,noseH]=sampleBody(sp,fz);
 const fy=kind==='sports'?.44:kind==='suv'||kind==='pickup'?.76:.60;
 const grillW=min(noseW*1.35,kind==='sports'?1.04:1.08);
 const grillH=kind==='sports'?.16:kind==='suv'||kind==='pickup'?.32:.24;
 boxMat(0,fy-.08,fz-.01,grillW,.24,.06,0x14161c,'rubber',.62);
 if(hi){
  const slats=sp.grille==='slat'?4:sp.grille==='hex'?3:2;
  for(let i=0;i<slats;i++){
   const sy=fy-.17+i*(grillH/max(1,slats-1));
   panel([-grillW*.47,sy,fz+.022],[grillW*.47,sy,fz+.022],[grillW*.47,sy-.014,fz+.022],[-grillW*.47,sy-.014,fz+.022],'alloy',.95)
  }
  vehicleLens(0,min(noseH-.04,fy+.05),fz+.024,.068,.046,'alloy',10)
 }
 if(sp.skid)boxMat(0,sp.rideH+.09,fz-.02,noseW*1.4,.14,.10,0xcbd2da,'alloy',.92);
 wall(0,sp.rideH+.17,fz+.028,-.42,.10,'plate');
 // Multi-element front LED projector headlights (flush inside nose width!)
 for(let s of [-1,1]){
  const hx=s*(noseW*.68),hy=min(noseH-.08,kind==='sports'?.46:kind==='suv'||kind==='pickup'?.82:.64),hw=min(.17,noseW*.25),hh=kind==='sports'?.048:.065;
  boxMat(hx,hy,fz-.015,hw*2,.12,.06,0x14171e,'rubber',.7);
  panel([hx-hw,hy+hh*.55,fz+.020],[hx+hw,hy+hh*.60,fz+.010],[hx+hw,hy+hh*.25,fz+.010],[hx-hw,hy+hh*.20,fz+.020],'headlight',1.1);
  if(sp.head==='quad'||hi){
   vehicleLens(hx-s*.055,hy-.01,fz+.022,.040,.036,'headlight',10);
   vehicleLens(hx+s*.055,hy-.01,fz+.016,.038,.034,'headlight',10);
   boxMat(hx+s*.13,hy-.01,fz+.002,.038,.026,.024,0xff9e1a,'headlight')
  }else vehicleLens(hx,hy,fz+.022,.095,.046,'headlight',8);
  if(hi)vehicleLens(s*(noseW*.72),sp.rideH+.18,fz+.012,.044,.032,kind==='sports'?'rubber':'headlight',8)
 }
 // 6) Rear Fascia (width ALWAYS clamped cleanly inside tailW — zero floating bumper bricks or taillights!)
 const rz=sp.rearZ,[,tailH]=sampleBody(sp,rz);
 const ry=min(tailH-.10,kind==='sports'?.72:kind==='suv'||kind==='pickup'?.95:.77);
 boxMat(0,sp.rideH+.09,rz+.02,tailW*1.86,.16,.10,trim,'rubber',.68);
 boxMat(0,sp.rideH+.31,rz+.005,.50,.14,.04,0x1a1c22,'rubber');
 wall(0,sp.rideH+.25,rz-.022,.46,.115,'plate');
 oval(0,ry+.07,rz-.016,.050,.042,.020,chrome,10,'alloy');
 // Full-width smoked rear taillight bezel
 boxMat(0,ry,rz+.008,tailW*1.76,.13,.04,0x14151a,'rubber',.72);
 if(sp.tail==='bar'||sp.tail==='blade'){
  panel([-tailW*.82,ry+.024,rz-.016],[tailW*.82,ry+.024,rz-.016],[tailW*.82,ry-.018,rz-.016],[-tailW*.82,ry-.018,rz-.016],'taillight',1.0)
 }
 for(let s of [-1,1]){
  const tw=min(.18,tailW*.26),tx=s*(tailW*.82-tw),th=sp.tail==='blade'?.038:.052;
  panel([tx-tw,ry+th,rz-.019],[tx+tw,ry+th,rz-.019],[tx+tw,ry-th,rz-.019],[tx-tw,ry-th,rz-.019],'taillight',1.05);
  if(hi){
   // Crisp white reverse strip beneath ruby LED bar
   panel([tx-tw*.6,ry-th-.004,rz-.020],[tx+tw*.6,ry-th-.004,rz-.020],[tx+tw*.6,ry-th-.024,rz-.020],[tx-tw*.6,ry-th-.024,rz-.020],'headlight',.9);
   // Twin / quad chrome exhaust tips flush in diffuser
   const tips=sp.exhaust===4?[.38,.52]:sp.exhaust===2?[.46]:[-.42];
   if(s===1||sp.exhaust!==1)for(const ex of tips)rodMat([s*ex,sp.rideH+.07,rz+.10],[s*ex,sp.rideH+.07,rz-.05],.042,chrome,10,.046,'alloy',true)
  }
 }
 // 7) Integrated Flush Spoilers, Roof Rails, Engine Bay, Cargo Bed & Taxi Beacon
 if(sp.spoiler==='hatch'){
  // Seated directly along the top edge of the hatch rear window (zero floating gap!)
  const sy=cab[2][1]+.025,sz=cab[2][0]-.04;
  boxMat(0,sy,sz,cab[2][2]*1.96,.048,.22,roofCol,'paint');
  wall(0,sy-.025,sz-.11,.46,.028,'taillight')
 }else if(sp.spoiler==='lip'){
  boxMat(0,sp.body[1][2]+.02,rz+.10,tailW*1.76,.042,.12,0x1d1f26,'rubber')
 }else if(sp.spoiler==='gt'){
  // Aggressive integrated GT rear wing mounted cleanly on rear deck
  const deckY=sp.body[1][2]+.01,sy=deckY+.24,sz=rz+.18;
  for(let s of [-1,1])rodMat([s*.42,deckY,sz+.02],[s*.42,sy,sz],.030,0x1d1f26,6,.028,'rubber');
  boxMat(0,sy+.02,sz,tailW*1.92,.038,.22,0x1c1e24,'paint');
  for(let s of [-1,1])boxMat(s*tailW*.96,sy+.01,sz,.024,.13,.28,color,'paint')
 }
 if(sp.rails&&hi){
  const ry2=roofMax+.056;
  for(let s of [-1,1]){
   rodMat([s*.58,ry2,cab[2][0]+.18],[s*.58,ry2,cab[6][0]-.12],.022,chrome,8,.022,'alloy');
   for(const pz of [cab[2][0]+.2,cab[5][0]])rodMat([s*.58,ry2-.05,pz],[s*.58,ry2,pz],.022,trim,6,.022,'rubber')
  }
 }
 if(sp.engineBay&&hi){
  boxMat(0,.87,-1.28,.58,.07,.66,0x252830,'rubber');
  for(let s of [-1,1])rodMat([s*.18,.92,-1.54],[s*.18,.92,-1.04],.038,0xc62424,8,.038,'paint');
  rodMat([0,.93,-1.50],[0,.93,-1.06],.05,chrome,8,.05,'alloy')
 }
 if(sp.bed){
  boxMat(0,.98,-1.56,1.68,.18,1.58,0x1a1c22,'rubber',.62);
  boxMat(0,1.02,-2.35,1.88,.44,.12,color,'paint');
  for(let s of [-1,1]){
   boxMat(s*.88,1.12,-1.56,.16,.32,1.64,color,'paint');
   rodMat([s*.74,1.22,-.82],[s*.74,1.76,-.82],.038,chrome,8,.038,'alloy');
   rodMat([s*.74,1.76,-.82],[s*.74,1.22,-1.68],.034,chrome,8,.034,'alloy')
  }
  rodMat([-.74,1.76,-.82],[.74,1.76,-.82],.04,chrome,8,.04,'alloy')
 }
 if(sp.taxi){
  const ty=roofMax+.09;
  boxMat(0,ty,-.08,.44,.15,.22,0x1c1e24,'rubber');
  wall(0,ty-.055,.035,.38,.11,'headlight');wall(0,ty-.055,-.195,.38,.11,'headlight')
 }
}

function renderVehicle(car){
 origin(car.x,0,car.z,car.a);
 const spin=car.spin||0,dist=hypot(car.x-camera.x,car.z-camera.z);
 if(car.bike){
  if(!car.parked&&dist<24)person3({...car,id:7,ride:true,vehicle:car,p:spin},clock);
  else scooter(car.color,spin);
  return
 }
 if(car.kind==='auto'){renderAutoRickshaw(car);return}
 const k=car.kind==='car'?'hatch':car.kind||'hatch';
 buildCar(k,car.color,spin,car)
}
// Backward-compatible aliases referenced by existing callers
function auto(car){renderVehicle(car)}
function hatchback(color,roll=0){buildCar('hatch',color,roll,null)}
