
const wallList=[],trees=[],posts=[];
const woods=0x9a5932,steel=0x48535c,black=0x232731,cream=0xffedca;
const stallColors=[0xb53622,0xf4ae2b,0x189686,0x305c90];
const addBlock=(x,z,w,d)=>wallList.push([x-w/2,x+w/2,z-d/2,z+d/2]);
function label(name,str,bg,fg='#fff8d7'){
 return tex(name,sheet(512,116,(g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=fg;g.lineWidth=3;g.strokeRect(7,7,w-14,h-14);
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font='bold '+min(70,850/str.length)+'px sans-serif';g.fillText(str,w/2,h*.56,460);
 }),5)
}
function texturesInit(){
 tex('sky',media.sky);
 tex('lamp',sheet(96,96,g=>{const beam=g.createRadialGradient(48,48,0,48,48,48);beam.addColorStop(0,'#fffede');beam.addColorStop(.18,'#ffc470b8');beam.addColorStop(.55,'#ffae4038');beam.addColorStop(1,'#ffae4000');g.fillStyle=beam;g.fillRect(0,0,96,96)}))
 for(const k of ['shirts','heads','apt','tree','home','cricket','map'])tex(k,media[k]);
 tex('palace',sheet(media.palace.width,media.palace.height,(g,w,h)=>{
  g.drawImage(media.palace,0,0);
  const raw=g.getImageData(0,0,w,h),p=raw.data;
  for(let i=0;i<p.length;i+=4)if(p[i+2]>p[i]+42&&p[i+1]>p[i]+45)p[i+3]=0;
  g.putImageData(raw,0,0)
 }));
 tex('reflection',sheet(512,256,(g,w,h)=>{
  g.drawImage(media.sky,0,0,w,h);g.globalAlpha=.56;g.drawImage(media.apt,0,70,w,290);
  g.globalAlpha=1;g.fillStyle='#0c263da8';g.fillRect(0,0,w,h);
  for(let i=0;i<4;i++){g.fillStyle='#d4f3fe0c';g.fillRect(30+i*115,0,54,h)}
 }));
 tex('plate',sheet(256,66,(g,w,h)=>{g.fillStyle='#f3f3e9';g.fillRect(0,0,w,h);g.fillStyle='#174995';g.fillRect(0,0,22,h);g.fillStyle='#151519';g.font='bold 40px sans-serif';g.fillText('GJ 06 4312',30,49,213)}));
 tex('shadow',sheet(96,96,g=>{const grad=g.createRadialGradient(48,48,0,48,48,48);grad.addColorStop(0,'#000d');grad.addColorStop(.42,'#0009');grad.addColorStop(1,'#0000');g.fillStyle=grad;g.fillRect(0,0,96,96)}),4);
 const sh=['JAI MATAJI','RADHE DAIRY','SHREEJI STORES','HARI OM','BALAJI FARSAN','GUJARAT PAAN','MAHAKALI SEV USAL','SURYA MEDICAL','DIVYA CYCLES','RAMESH CHAI','FRESH VEGGIES','AKOTA \u2022 102','ALKAPURI','SURSAGAR','KHANDERAO MARKET','VADODARA','FATEHGUNJ'];
 sh.forEach((str,i)=>label('shop'+i,str,['#84291f','#006667','#ca3c20','#173769','#8a1844'][i%5]));
 people.forEach(([n],i)=>tex('jersey'+i,sheet(256,216,(g,w,h)=>{
  g.textAlign='center';g.fillStyle=i===1?'#4c2d20':'#fff5d8';g.font='bold 41px sans-serif';g.fillText('VADODARA',128,47,244);g.font='bold 155px sans-serif';g.fillText(['01','02','03','04'][i],128,188)
 })));
 tex('tile',sheet(512,512,(g,w,h)=>{
  g.fillStyle='#b89b7e';g.fillRect(0,0,w,h);
  for(let x=0;x<8;x++)for(let y=0;y<8;y++){g.fillStyle=(x+y)%2?'#efe1c6':'#e7d5bc';g.fillRect(64*x,64*y,62,62)}
  for(let i=0;i<3800;i++){g.fillStyle='#88604045';g.fillRect(rand()*512,rand()*512,2,2)}
 }));
 // Keep surface noise independent of the simulation's random stream.
 let state=1823;
 const noise=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 for(const red of [false,true])tex(red?'taillight':'headlight',sheet(96,96,g=>{
  const beam=g.createRadialGradient(45,41,2,48,48,48);
  (red?['#ffac76','#ff3926','#c60724','#600119']:['#fffef2','#fff6ce','#ffda8e','#b98949']).forEach((c,i)=>beam.addColorStop(i/3,c));
  g.fillStyle=beam;g.fillRect(0,0,96,96);
  g.fillStyle='#ffffff1a';for(let i=0;i<96;i+=5)g.fillRect(i,0,2,96)
 }));
 tex('chrome',sheet(128,128,g=>{
  const grad=g.createLinearGradient(0,0,5,128);
  ['#7893ad','#d1eaff','#ffffff','#465462','#a3a49e','#fcffff','#8796a2'].forEach((c,i)=>grad.addColorStop(i/6,c));
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  for(let i=0;i<128;i++){g.fillStyle=i%2?'#ffffff20':'#15223a11';g.fillRect(noise()*40,i,88,1)}
 }));
 for(const mat of ['stone','terracotta','woodfloor','sofa'])tex(mat,sheet(512,512,g=>{
  const wood=mat==='woodfloor',cloth=mat==='sofa',red=mat==='terracotta';
  g.fillStyle=cloth?'#176660':wood?'#613827':'#83543c';g.fillRect(0,0,512,512);
  if(cloth){
   for(let i=0;i<512;i+=4){
    g.fillStyle='#8acbbb38';g.fillRect(i,0,2,512);g.fillStyle='#102e3850';g.fillRect(0,i,512,2)
   }
  }else{
   const w=wood?256:128,h=wood?32:64;
   for(let y=0;y<512;y+=h)for(let x=-(y/h%2)*w/2;x<512;x+=w){
    g.fillStyle=wood?'#b37546':red?'#ba5835':'#dfac78';g.fillRect(x,y,w-2,h-2);
    g.fillStyle='rgba(73,26,10,'+noise()*.22+')';g.fillRect(x,y,w-2,h-2);
    g.fillStyle='#ffe8b960';g.fillRect(x,y,w-2,2);
    if(wood)for(let j=0;j<12;j++){
     const v=y+noise()*h;g.strokeStyle='#501d102b';g.beginPath();g.moveTo(x,v);g.quadraticCurveTo(x+120,v+noise()*10-5,x+w,v);g.stroke()
    }
   }
  }
  for(let j=0;j<8000;j++){g.fillStyle=j%2?'#fff4c51c':'#23151521';g.fillRect(noise()*512,noise()*512,wood?17:2,1)}
 }));
 for(let style=1;style<=2;style++)tex('facade'+style,sheet(768,768,g=>{
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  const warm=style===1,accent=warm?'#a14a32':'#216c70',cols=warm?4:3,bay=768/cols;
  rect(0,0,768,768,warm?'#ecc590':'#d9ddcb');
  for(let r=0;r<4;r++)for(let j=0;j<cols;j++){
   const x=j*bay,y=r*192,balcony=warm?j===1||j===2:(j+r)%2===0;
   rect(x,y,13,192,accent);rect(x+13,y,bay-13,31,'#4f30273b');
   rect(x+31,y+32,bay-61,116,'#ffedce');rect(x+37,y+38,bay-73,104,noise()<.25?'#735444':'#253e4b');
   for(let n=0;n<3;n++){
    const u=x+38+n*(bay-74)/3;
    rect(u,y+39,4,104,'#ac9d82');rect(u+5,y+40,19,99,'#9cccd82b')
   }
   for(let k=0;k<6;k++)rect(x+37,y+48+k*16,bay-73,2,'#172c32');
   rect(x+21,y+21,bay-33,12,'#321d1855');rect(x+18,y+12,bay-30,10,accent);
   if(balcony){
    rect(x+10,y+108,bay-12,54,'#36221d62');
    for(let k=18;k<bay;k+=11)rect(x+k,y+105,3,55,'#233638');
    rect(x+8,y+101,bay-9,6,'#293734');rect(x+7,y+156,bay-7,17,accent);
    rect(x+8,y+173,bay-8,13,'#381d1b50');
    rect(x+25,y+103,33,37,noise()<.5?'#eaa33a':'#b44148')
   }else{
    rect(x+bay-83,y+135,68,45,'#625649');rect(x+bay-86,y+130,68,43,'#eee7cf');
    g.beginPath();g.arc(x+bay-62,y+151,17,0,TAU);g.fillStyle='#687474';g.fill();
    for(let k=0;k<8;k++)rect(x+bay-80,y+135+4*k,55,1,'#dedbc6')
   }
   rect(x,y+187,bay,5,'#fff2d9')
  }
 }));
 tex('foliage',sheet(256,256,g=>{
  g.strokeStyle='#617932';g.lineWidth=5;g.beginPath();g.moveTo(128,256);g.lineTo(128,30);g.stroke();
  for(let i=0;i<6;i++)for(let s of [-1,1]){
   g.save();g.translate(128,224-i*34);g.scale(s,1);g.rotate(-.34-i*.105);
   const l=118-i*10;
   g.fillStyle=['#356330','#528537','#799838'][(i+(s+1)/2)%3];
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*.45,-35,l,0);g.quadraticCurveTo(l*.42,26,0,0);g.fill();
   g.lineWidth=2;g.strokeStyle='#b2bd5f';g.beginPath();g.moveTo(0,0);g.lineTo(l*.88,0);g.stroke();g.restore()
  }
 }));
 tex('clockface',sheet(256,256,g=>{
  g.translate(128,128);g.fillStyle='#ffefcd';g.beginPath();g.arc(0,0,125,0,TAU);g.fill();
  g.fillStyle='#30241f';g.textAlign='center';g.textBaseline='middle';g.font='bold 25px serif';
  for(let i=0;i<60;i++){
   const a=TAU*i/60;
   if(i%5===0)g.fillText(i/5||12,91*sin(a),-91*cos(a));
   g.save();g.rotate(a);g.fillRect(-1,-122,3,i%5?6:12);g.restore()
  }
  g.lineCap='round';g.lineWidth=9;g.strokeStyle='#30241f';g.beginPath();g.moveTo(-48,-29);g.lineTo(0,0);g.lineTo(64,-40);g.stroke()
 }));
 tex('water',sheet(512,512,g=>{
  g.fillStyle='#267e7c';g.fillRect(0,0,512,512);
  for(let i=0;i<1400;i++){
   let x=noise()*560-48,y=noise()*512,l=8+noise()*55;
   g.lineWidth=1+noise()*3;g.strokeStyle=i%3?'#9ae4ce26':'#073f6140';
   g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+l*.3,y-6,x+l*.7,y+5,x+l,y);g.stroke()
  }
 }));
 tex('mat',sheet(384,256,(g,w,h)=>{g.fillStyle='#994931';g.fillRect(0,0,w,h);g.strokeStyle='#f5b167';g.lineWidth=4;g.strokeRect(10,10,w-20,h-20);for(let i=0;i<6;i++){g.beginPath();g.arc(192,128,i*17,0,TAU);g.stroke()}}));
}
function stall(x,z,yaw,shop){
 group(x,0,z,4,()=>{
  const color=shop===9?0xd55925:0xd59b23;
  box(0,.47,0,3,.88,1.15,0x186559);box(0,.96,0,3.25,.12,1.3,woods);
  for(let s of [-1,1])for(let t of [-1,1])pole(s*1.42,0,t*.53,.065,2.74,woods);
  for(let i=-6;i<=6;i++)box(i*.272,2.57,-.1,.275,.12,2.1,i%2?color:cream);
  box(0,2.68,-1.13,3.48,.79,.08,woods);wall(0,2.32,-1.18,3.36,.72,'shop'+shop);
  rod([0,2.51,-.6],[0,2.22,-.6],.013,black);
  oval(0,2.15,-.6,.076,.1,.076,cream);
  wall(0,2.09,-.681,.12,.12,'headlight');
  if(shop===9){
   const brass=0xd59735;
   surface([[1.02,.28,.28,-.84,0],[1.12,.31,.31,-.84,0],[1.58,.29,.29,-.84,0],[1.65,.32,.32,-.84,0],[1.74,.01,.01,-.84,0]],brass,20);
   for(let y of [1.1,1.54,1.63])rod([-.84,y,0],[-.84,y+.026,0],.314,0xffd786,20);
   oval(-.84,1.76,0,.06,.046,.06,black);
   rod([-.84,1.23,-.25],[-.84,1.23,-.48],.033,steel);pole(-.84,1.17,-.47,.052,.17,steel);
   box(-.84,1.35,-.47,.14,.036,.041,0xa62f1c);
   for(let i=0;i<7;i++)rod([.94,1.03+i*.05,0],[.94,1.077+i*.05,0],.168,i%2?0xb96a29:0xe4a754,14);
   for(let x of [.75,1.13])rod([x,1.04,0],[x,1.45,0],.016,0xd8f6eb);
   for(let y of [1.02,1.4])oval(.94,y+.025,0,.211,.046,.21,0xb5d8d6,14);
   wall(.81,1.06,-.16,.024,.32,'chrome');oval(.94,1.47,0,.079,.047,.079,woods);
   for(let j=0;j<4;j++)for(let i=0;i<=j%3;i++){
    let y=1.02+i*.083,x=-.32+j*.22;
    rod([x,y,-.31],[x,y+.155,-.31],.049,0x92bdbf,10,.076);
    rod([x,y+.15,-.31],[x,y+.16,-.31],.078,0xe2fffb,10)
   }
  }else for(let j=0;j<6;j++){
   const x=j*.47-1.18,c=[0x94bd32,0xe63418,0xffcb23,0x219649,0xff7b19,0x752653][j];
   box(x,1.09,0,.45,.14,1,woods);
   for(let t of [-1,1])box(x,1.19,t*.49,.45,.065,.04,0xe09b51);
   for(let n=0;n<12;n++)oval(x+(n%2-.5)*.195,1.21+.038*sin(n*5),-.39+floor(n/2)*.155,.106,.1,.104,c,6)
  }
 },yaw);addBlock(x,z,abs(sin(yaw))>.5?1.25:3.3,abs(sin(yaw))>.5?3.3:1.25)
}
function flat(){
 group(0,0,-80,13,()=>{
  floorTile(-.9,0,0,9.4,9,'woodfloor');floorTile(4.7,0,0,1.8,9,'tile');floorTile(-1,.009,.45,4.5,3.5,'mat');
  box(0,3.92,0,11.4,.12,9.2,0xdbcaae);
  for(let s of [-1,1]){
   box(0,1.95,s*4.55,11.2,4,.12,s>0?0x2c7974:0xf3d3a6);
   box(s*5.64,1.95,0,.13,4,9,0xe4c092);
   box(0,.12,s*4.43,11.2,.24,.09,woods);
   box(s*5.53,.12,0,.09,.24,9,woods)
  }
  for(let y of [.91,2.14,3.25])box(-.55,y,4.32,4.28,.067,.25,0x553723);
  for(let j=-6;j<=6;j++)box(-.55+j*.31,1.32,4.25,.024,.82,.03,steel);
  box(-.55,1.73,4.25,4.15,.055,.055,steel);
  wall(-.55,.92,4.44,4.1,2.32,'apt');for(let j=-2;j<=2;j++)box(-.55+j,2.06,4.38,.07,2.4,.1,woods);
  box(-.6,.86,4.3,4.52,.12,.43,woods);
  box(3.42,2.125,4.45,2.66,1.66,.05,woods);box(3.42,2.125,4.425,2.55,1.55,.02,cream);
  wall(3.42,1.4,4.41,2.45,1.45,'map');
  box(-1,.278,2.27,3.77,.389,1,0x173f41);
  for(let i=0;i<4;i++){
   const x=seatX(i);
   box(x,.448,2.23,.785,.15,.833,0x396965);box(x,.79,2.642,.79,.77,.26,0x2c5757);
   panel([x-.39,1.17,2.504],[x+.39,1.17,2.504],[x+.39,.52,2.393],[x-.39,.52,2.393],'sofa');
   floorTile(x,.526,2.118,.789,.843,'sofa',1.12);wall(x,.38,1.693,.789,.146,'sofa');
   rod([x-.39,.52,1.69],[x+.39,.52,1.69],.012,0x61a69b)
  }
  for(let i of [-1,1]){
   box(-1+i*1.73,.53,2.27,.32,.46,1.05,0x285654);
   oval(-1+i*1.73,.745,2.27,.167,.087,.535,0x3b726a,18)
  }
  box(1.91,.408,-.25,2.2,.087,1.14,woods);for(let s of [-1,1])for(let t of [-1,1])pole(1.91+s,.01,-.25+t*.49,.069,.39,0x573126);
  for(let i=0;i<4;i++){
   const x=seatX(i)*.71+2.62,z=-.149+.173*sin(i*7);
   oval(x,.46,z,.102,.012,.102,0xffecce,14);
   for(let j=0;j<7;j++){
    const grip=t=>[x+.052+.043*sin(t),.519+.038*cos(t),z];
    rod(grip(j*PI/7),grip((j+1)*PI/7),.008,cream)
   }
   surface([[.452,.049,.049,x,z],[.571,.061,.061,x,z],[.578,.06,.06,x,z]],0xf9e5be,16);
   oval(x,.573,z,.056,.002,.056,0x913f12,16)
  }
  box(1.91,.47,-.52,.166,.023,.298,0x202126);
  for(let side of [-1,1]){
   const x=-.56+side*2.04;
   for(let j=-5;j<=5;j++)surface([[.28,.069,.068,x+j*.095,4.053+.053*cos(j*3)],[3.43,.064,.053,x+j*.087,4.09]],0xb75a33,9);
   rod([-3.33,3.46,4.15],[2.28,3.46,4.15],.037,0x593e28,10)
  }
  for(let [x,z] of [[-3.45,2.71],[1.65,2.7]]){
   surface([[0,.163,.163,x,z],[.51,.239,.239,x,z],[.534,.25,.25,x,z]],0xaa5731,18);
   for(let i=0;i<12;i++){
    let a=i*2.4,m=.19+.28*abs(sin(i*4)),y=.93+.79*abs(cos(i*7)),p=[x+m*sin(a),y,z+m*cos(a)];
    rod([x,.47,z],p,.009,0x47632d,5);
    const leaf=(u,v)=>[p[0]+u*cos(a)+v*.32*sin(a),y+v*.38,p[2]-u*sin(a)+v*.32*cos(a)];
    panel(leaf(-.19,1),leaf(.19,1),leaf(.19,0),leaf(-.19,0),'foliage')
   }
  }
  box(4.96,.52,.9,1.12,1.02,5.6,woods);box(4.91,1.1,.9,1.3,.14,5.7,0x2e2e2c);
  for(let i=-1;i<4;i++){
   box(5.15,2.45,i,.72,.92,.96,0xcc8746);box(4.75,2.42,i,.06,.09,.35,cream);if(i<1){
    const h=1.45+.09*(i+1);
    rod([4.75,1.17,i],[4.75,h,i],.147,0xb4c3c4,14);oval(4.75,h,i,.16,.028,.16,0xb3572b,14)
   }
  }
  for(let z of [1.3,2.5]){
   const kettle=z<2;
   box(4.8,1.195,z,.69,.05,.69,black);
   surface([[1.22,.2,.2,4.8,z],[1.29,.254,.254,4.8,z],[1.53,kettle?.13:.25,kettle?.13:.25,4.8,z],[1.56,.01,.01,4.8,z]],kettle?0xb55329:0xb1bec5,18);
   oval(4.8,1.555,z,kettle?.14:.27,.045,kettle?.14:.27,0xd6d9cf,18);
   pole(4.8,1.59,z,.064,.078,black);
   if(kettle){
    rod([4.8,1.32,z-.16],[4.8,1.56,z-.39],.084,0xc97744,10,.036);
    for(let j=0;j<8;j++){
     const hoop=t=>[4.8,1.43+.32*sin(t),z+.21*cos(t)];
     rod(hoop(j*PI/8),hoop((j+1)*PI/8),.023,black)
    }
   }else box(4.44,1.48,z,.36,.064,.083,black)
  }
  box(4.77,1.12,-3,1.42,2.24,1.47,0xadbbbe);box(4.03,1.51,-3,.08,.08,1.49,steel);
  box(0,1.42,-4.4,1.88,2.9,.16,0x533019);
  box(0,1.39,-4.306,1.62,2.76,.05,0x995125);
  for(let s of [-1,1])for(let i=0;i<3;i++){
   box(.376*s,.52+.843*i,-4.27,.668,.735,.033,0x63331c);
   box(.376*s,.52+.843*i,-4.25,.602,.658,.026,0xb26532)
  }
  box(.70,1.13,-4.181,.115,.277,.088,0xce9949);rod([.7,1.17,-4.11],[.47,1.17,-4.11],.036,cream,12);
  box(-1.275,1.29,-4.45,.32,.203,.127,cream);
  for(let x of [-1.365,-1.275,-1.185])box(x,1.29,-4.378,.051,.081,.016,0xfffff9);
  box(-2.79,1.96,-4.433,2.06,1.29,.107,0x553822);
  box(2.95,.458,-4.047,3.55,.725,.667,0x724123);
  for(let i=0;i<4;i++){box(1.676+.85*i,.471,-3.69,.818,.576,.072,0xb07349);box(1.676+.85*i,.59,-3.644,.224,.028,.04,steel)}
  for(let i=0;i<5;i++)box(2.23,.862+i*.056,-4,.65,.052,.401,i%2?0x284448:0xc6a169);
  oval(3.84,1.015,-3.981,.204,.212,.206,0xc8552c,18);
  for(let i=0;i<13;i++)pole(-4.7,0,-3.5+i*.5,.07,1.12,woods)
 });
 group(-5.5,0,-80,5,()=>{box(0,.54,0,4,.98,.65,woods);wall(0,1.3,-.2,3.3,1.86,'home')},-PI/2);
 group(-2.79,0,-84.37,2,()=>wall(0,1.37,0,1.95,1.17,'cricket'),PI);
 for(let i=0;i<4;i++)group(1.67+i*.855,0,-84.42,2,()=>{
  box(0,1.964,0,.784,.91,.103,0x362a28);box(0,1.96,-.06,.71,.845,.045,i%2?0xba8844:0x193d43);
  wall(0,1.684,-.091,.65,.583,'jersey'+i)
 },PI)
}


const heritageStone=0xdba572,heritageTrim=0x99452c,heritageGold=0xeeb347;
// Coordinates are local to the street tangent at each navigation node.
function siteOffset(x,z,a,u,v){return [x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a)]}
function heritagePier(x,z,w,h){
 box(x,h/2,z,w,h,w,heritageStone);
 for(let s of [-1,1]){
  wall(x,0,z+s*(w/2+.006),w,h,'stone');
  panel([x+s*(w/2+.006),h,z-w/2],[x+s*(w/2+.006),h,z+w/2],[x+s*(w/2+.006),0,z+w/2],[x+s*(w/2+.006),0,z-w/2],'stone',.84)
 }
 for(let y of [.24,h-.5,h-.15])box(x,y,z,w*1.19,.22,w*1.19,heritageTrim)
}
function heritageArch(span,base,rise,depth,offset=0,cross=false){
 const pt=(u,y,v)=>cross?[offset+v,y,u]:[u,y,offset+v];
 const arc=(i,r=0)=>pt((span+r)*cos(i*PI/18),base+(rise+r)*sin(i*PI/18),0);
 for(let i=0;i<18;i++){
  const [u,y]=[span*cos(i*PI/18),base+rise*sin(i*PI/18)];
  const v=span*cos((i+1)*PI/18),h=base+rise*sin((i+1)*PI/18),top=base+rise+.52;
  panel(pt(u,y,-depth),pt(v,h,-depth),pt(v,h,depth),pt(u,y,depth),'stone',.64);
  for(let s of [-1,1]){
   const d=s*depth;
   panel(pt(u,top,d),pt(v,top,d),pt(v,h,d),pt(u,y,d),'stone');
   const edge=(j,r)=>{const p=arc(j,r);p[cross?0:2]+=d+s*.015;return p};
   panel(edge(i,.31),edge(i+1,.31),edge(i+1,0),edge(i,0),'terracotta',i%2?1.12:.91)
  }
 }
}
function chhatri(x,y,z,r,col=heritageTrim){
 const ring=(h,w)=>[y+h*r,w*r,w*r,x,z];
 surface([ring(0,1.1),ring(.17,1.1),ring(.23,.01)],heritageStone,12);
 for(let i=0;i<8;i++){
  const u=x+.74*r*sin(i*PI/4),v=z+.74*r*cos(i*PI/4);
  rod([u,y+.17*r,v],[u,y+1.39*r,v],.085*r,cream,6)
 }
 surface([ring(1.34,.01),ring(1.35,1.19),ring(1.48,1.19),ring(1.6,.83),ring(1.83,.89),ring(2.18,.74),ring(2.48,.42),ring(2.76,.07)],col,16);
 surface([ring(2.72,.11),ring(2.89,.17),ring(3.03,.07),ring(3.37,.001)],heritageGold,10)
}
function landmarkPalace(x,z,a){
 // The road ends here. Place the palace grounds beyond its terminus.
 group(x,0,z,33,()=>{
  panel([24,17,-17],[-24,17,-17],[-24,0,-17],[24,0,-17],'palace');
  heritageArch(4.8,4,4,.86,-5);
  box(0,8.6,-5,13.8,.34,2.4,heritageTrim);
  for(let s of [-1,1]){
   heritagePier(s*5.8,-5,2,10);chhatri(s*5.8,10,-5,1.51);
   box(s*10,1.25,-5,6.4,2.5,.75,heritageStone);
   wall(s*10,0,-4.61,6.4,2.5,'stone');box(s*10,2.55,-5,6.6,.21,1,heritageTrim);
   for(let i=1;i<5;i++)pole(s*i,8.72,-5,.36,.62,cream)
  }
  chhatri(0,8.75,-5,.94)
 },a,170);
 for(let s of [-1,1]){
  addBlock(...siteOffset(x,z,a,s*5.8,-5),2.2,2.2);
  addBlock(...siteOffset(x,z,a,s*10,-5),6.4,.85)
 }
}
function landmarkMandvi(x,z,a){
 // Align both arch axes with the four approaches to the traffic circle.
 [x,z]=siteOffset(x,z,a,4.9,.55);a+=.51;
 const b=8;
 group(x,0,z,23,()=>{
  for(let s of [-1,1]){
   for(let t of [-1,1]){
    heritagePier(s*b,t*b,1.8,10.6);chhatri(s*b,10.66,t*b,1.42)
   }
   for(let cross of [false,true]){
    heritageArch(b-.9,4.2,4.1,.81,s*b,cross);
    const rail=(u,y,w,h,d,col)=>box(cross?s*b:u,y,cross?u:s*b,cross?d:w,h,cross?w:d,col);
    for(let y of [8.92,10.54])rail(0,y,18.4,.34,2.33,heritageTrim);
    for(let i=-7;i<=7;i++)rail(i*1.1,9.74,.21,1.4,.54,cream);
    rail(0,9.77,3.08,3.3,2.47,heritageStone);
    const p=(u,v)=>cross?[s*(b+1.25),v,u*s]:[-s*u,v,s*(b+1.25)];
    panel(p(-1.25,11.03),p(1.25,11.03),p(1.25,8.53),p(-1.25,8.53),'clockface')
   }
  }
  box(0,10.64,0,17,.24,17,heritageStone);
  surface([[10.75,8.6,8.6],[11.74,7,7],[12.05,5.4,5.4],[12.31,.01,.01]],heritageTrim,8);
  chhatri(0,12.27,0,1.87,0xd38545)
 },a,170);
 for(let s of [-1,1])for(let t of [-1,1])addBlock(...siteOffset(x,z,a,s*b,t*b),2.35,2.35)
}
function landmarkLake(x,z,a){
 // The west bank runs along local +Z. Keep the water inside the mapped shoreline.
 group(x,0,z,21,()=>{
  for(let i=0;i<6;i++)box(5.5+i*.58,.36-i*.057,5,.59,.72-i*.114,20,heritageStone);
  for(let j of [-2,1]){
   const v=5+j*5+2.5;
   box(5.5,1.39,v,.52,.18,5.5,heritageTrim);
   for(let i=-3;i<=3;i++)pole(5.5,.71,v+i*.81,.29,.69,cream)
  }
 },a,130);
 const [u,v]=siteOffset(x,z,a,55,21);
 group(u,0,v,24,()=>{
  floorTile(0,.043,0,29,25,'water');
  surface([[0,7,7],[.55,7,7],[.65,6.2,6.2],[1.23,6.2,6.2],[1.34,5.3,5.3],[1.84,5.3,5.3],[1.85,.01,.01]],heritageStone,16);
  chhatri(0,1.85,0,3.62,0xd2a04b);
  surface([[10.8,1.36,1.36],[12.3,1.12,1.12],[14.8,.52,.52],[16.2,.02,.02]],heritageGold,12);
  for(let s of [-1,1])chhatri(s*4.4,1.85,0,.67)
 },a,190);
 addBlock(u,v,10,10)
}
function landmarkKirti(x,z,a){
 [x,z]=siteOffset(x,z,a,-4.48,.32);
 group(x,0,z,17,()=>{
  for(let i=0;i<4;i++)box(0,.18+i*.36,0,1.92-i*.101,.36,1.92-i*.101,heritageStone);
  surface([[1.43,.82,.82],[2.21,.88,.88],[2.52,.81,.81],[9.6,.65,.65],[10.24,1.53,1.53],[10.47,1.56,1.56],[10.48,.01,.01]],heritageStone,12);
  for(let i=0;i<12;i++){
   const p=(r,y)=>[r*sin(i*PI/6),y,r*cos(i*PI/6)];
   rod(p(.83,2.46),p(.67,9.67),.098,0xbc7346,7,.076);
   rod(p(1.42,10.46),p(1.42,11.13),.056,heritageTrim);
   rod(p(1.42,11.13),[1.42*sin((i+1)*PI/6),11.13,1.42*cos((i+1)*PI/6)],.076,heritageTrim)
  }
  for(let h of [2.42,3,8.98,9.39])rod([0,h,0],[0,h+.17,0],h<4?1.04:.92,heritageTrim,12);
  chhatri(0,10.47,0,1.07)
 },0,160);
 addBlock(x,z,1.92,1.92)
}
function landmarkGate(x,z,a,key){
 const station=key==='station',campus=key==='msu',trim=station?0x982f28:campus?0x863c25:0x236454;
 [x,z]=siteOffset(x,z,a,0,6);
 group(x,0,z,18,()=>{
  heritageArch(5.45,3.75,campus?3.7:2.31,.71);
  for(let s of [-1,1]){
   heritagePier(s*6.25,0,1.6,7.8);
   chhatri(s*6.25,7.8,0,campus?1.08:.78,trim);
   if(!campus&&!station)for(let j=0;j<3;j++)wall(s*(6.25+.36*(j-1)),5.93,-.86,.84,1.21,'foliage')
  }
  const h=campus?7.88:6.56;
  box(0,h,0,14.8,.38,2.1,trim);
  box(0,h+.78,0,5.54,1.25,1.52,heritageStone);
  for(let s of [-1,1])wall(0,h+.25,s*.78,-s*5.19,1.1,'spot'+key);
  if(station){
   box(0,9.23,0,3.31,2.82,1.58,trim);
   for(let s of [-1,1])wall(0,8.04,s*.81,-s*2.37,2.37,'clockface');
   box(0,10.7,0,3.82,.3,2,cream)
  }else if(campus)chhatri(0,h+1.36,0,2.25,0xf6dab3)
 },a,150);
 for(let s of [-1,1])addBlock(...siteOffset(x,z,a,s*6.25,0),1.91,1.91)
}
