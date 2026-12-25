
const wallList=[],trees=[],posts=[];
const woods=0x9a5932,steel=0x48535c,black=0x232731,cream=0xffedca;
const stallColors=[0xb53622,0xf4ae2b,0x189686,0x305c90];
const addBlock=(x,z,w,d)=>wallList.push([x-w/2,x+w/2,z-d/2,z+d/2]);
function label(name,str,bg,fg='#fff8d7'){
 return tex(name,sheet(512,116,(g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=fg;g.lineWidth=3;g.strokeRect(7,7,w-14,h-14);
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font='bold 70px Baroda, sans-serif';g.fillText(str,w/2,h*.56,460);
 }),5)
}
function texturesInit(){
 if(graphics){
  tex('sky',media.sky);
  tex('lamp',sheet(96,96,g=>{const beam=g.createRadialGradient(48,48,0,48,48,48);beam.addColorStop(0,'#fffede');beam.addColorStop(.16,'#ffc069a0');beam.addColorStop(1,'#ffae4010');g.fillStyle=beam;g.fillRect(0,0,96,96)}))
 }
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
 const sh=['જય માતાજી','રાધે ડેરી','શ્રીજી સ્ટોર્સ','હરિ ઓમ','બાળાજી ફરસાણ','ગુજરાત પાન','મહાકાળી સેવ ઉસળ','સૂર્યા મેડિકલ','દિવ્ય સાઇકલ','રમેશની ચા','તાજાં શાક','અકોટા • ૧૦૨','અલકાપુરી','સૂરસાગર','ખંડેરાવ માર્કેટ','વડોદરા','ફતેગંજ'];
 sh.forEach((str,i)=>label('shop'+i,str,['#84291f','#006667','#ca3c20','#173769','#8a1844'][i%5]));
 people.forEach(([n],i)=>tex('jersey'+i,sheet(256,216,(g,w,h)=>{
  g.textAlign='center';g.fillStyle=i===1?'#4c2d20':'#fff5d8';g.font='bold 55px Baroda';g.fillText('વડોદરા',128,60);g.font='bold 155px Baroda';g.fillText(['૦૧','૦૨','૦૩','૦૪'][i],128,188)
 })));
 tex('tile',sheet(512,512,(g,w,h)=>{
  g.fillStyle='#b89b7e';g.fillRect(0,0,w,h);
  for(let x=0;x<8;x++)for(let y=0;y<8;y++){g.fillStyle=(x+y)%2?'#efe1c6':'#e7d5bc';g.fillRect(64*x,64*y,62,62)}
  for(let i=0;i<3800;i++){g.fillStyle='#88604045';g.fillRect(rand()*512,rand()*512,2,2)}
 }));
 tex('water',sheet(512,512,(g,w,h)=>{g.fillStyle='#45818a';g.fillRect(0,0,w,h);for(let i=0;i<1600;i++){g.fillStyle=rand()<.6?'#e4fff648':'#10446166';g.fillRect(rand()*512,rand()*512,rand()*3,4+rand()*50)}}));
 tex('mat',sheet(384,256,(g,w,h)=>{g.fillStyle='#994931';g.fillRect(0,0,w,h);g.strokeStyle='#f5b167';g.lineWidth=4;g.strokeRect(10,10,w-20,h-20);for(let i=0;i<6;i++){g.beginPath();g.arc(192,128,i*17,0,TAU);g.stroke()}}));
}
function stall(x,z,yaw,shop){
 group(x,0,z,4,()=>{
  const color=shop===9?0xd55925:0xd59b23;
  box(0,.47,0,3,.88,1.15,0x186559);box(0,.96,0,3.25,.12,1.3,woods);
  for(let s of [-1,1])for(let t of [-1,1])pole(s*1.42,0,t*.53,.065,2.74,woods);
  for(let i=-6;i<=6;i++)box(i*.272,2.57,-.1,.275,.12,2.1,i%2?color:cream);
  wall(0,2.58,-.5,3.2,.78,'shop'+shop);wall(0,.27,-.587,2,.48,'shop'+shop);
  if(shop===9){
   for(let i=-3;i<=3;i++)pole(i*.31,1,.21,.22,.34+rand()*.3,i%2?0xdca043:0xcacace);
   for(let i=0;i<5;i++)pole(-.3+i*.2,1,-.3,.128,.19,0x975b39)
  }else for(let j=0;j<6;j++)for(let n=0;n<3;n++)box(j*.47-1.22,1.09+n*.084,0,.42-n*.08,.13,.93-n*.14,[0xaac644,0xd3321a,0xf2ac22,0x43a858,0xe57726,0x88344e][j]);
 },yaw);addBlock(x,z,abs(sin(yaw))>.5?1.25:3.3,abs(sin(yaw))>.5?3.3:1.25)
}
function flat(){
 group(0,0,-80,13,()=>{
  floorTile(0,0,0,11.2,9,'tile');floorTile(-1,.009,.45,4.5,3.5,'mat');
  box(0,3.92,0,11.4,.12,9.2,0xdbcaae);
  for(let s of [-1,1]){
   box(0,1.95,s*4.55,11.2,4,.12,s>0?0x2c7974:0xf3d3a6);
   box(s*5.64,1.95,0,.13,4,9,0xe4c092);
   box(0,.12,s*4.43,11.2,.24,.09,woods);
   box(s*5.53,.12,0,.09,.24,9,woods)
  }
  wall(-.55,.92,4.44,4.1,2.32,'apt');for(let j=-2;j<=2;j++)box(-.55+j,2.06,4.38,.07,2.4,.1,woods);
  box(-.6,.86,4.3,4.52,.12,.43,woods);
  wall(3.42,1.4,4.42,2.45,1.45,'map');
  box(-1,.278,2.27,3.77,.389,1,0x173f41);
  for(let i=0;i<4;i++){
   const x=seatX(i);
   box(x,.448,2.23,.785,.15,.833,0x396965);box(x,.79,2.642,.79,.77,.26,0x2c5757);
   oval(x,.82,2.54,.43,.425,.14,0x386664,18);
   oval(x,.501,2.186,.416,.067,.442,0x417671,20)
  }
  for(let i of [-1,1]){
   box(-1+i*1.73,.53,2.27,.32,.46,1.05,0x285654);
   oval(-1+i*1.73,.745,2.27,.167,.087,.535,0x3b726a,18)
  }
  box(1.91,.408,-.25,2.2,.087,1.14,woods);for(let s of [-1,1])for(let t of [-1,1])pole(1.91+s,.01,-.25+t*.49,.069,.39,0x573126);
  for(let i=0;i<4;i++){
   const x=seatX(i)*.71+2.62,z=-.149+.173*sin(i*7);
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
   for(let i=0;i<25;i++){
    let a=i*2.4,m=.19+.28*abs(sin(i*4)),y=.93+.79*abs(cos(i*7)),p=[x+m*sin(a),y,z+m*cos(a)];
    rod([x,.47,z],p,.012,0x47632d,6);oval(...p,.08,.192,.083,i%2?0x416a32:0x547b30,9)
   }
  }
  box(4.96,.52,.9,1.12,1.02,5.6,woods);box(4.91,1.1,.9,1.3,.14,5.7,0x2e2e2c);
  for(let i=-1;i<4;i++){
   box(5.15,2.45,i,.72,.92,.96,0xcc8746);box(4.75,2.42,i,.06,.09,.35,cream);pole(4.8,1.17,i,.27,.3,0xabbbbb)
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

