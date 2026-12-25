(function(){
// Multi-pass WebGL 2 renderer: directional PCF shadows, procedural Vadodara sky & sun rays,
// PBR-inspired specular/Fresnel, water ripples, night point lights, HDR bloom & ACES tone mapping.
function createGraphics(target){
 const g=target.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:false,failIfMajorPerformanceCaveat:true,preserveDrawingBuffer:false});
 if(!g)return null;

 const floatRT=!!g.getExtension('EXT_color_buffer_float');
 const anis=g.getExtension('EXT_texture_filter_anisotropic');
 const maxAnis=anis?Math.min(4,g.getParameter(anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):0;
 const maxSize=g.getParameter(g.MAX_TEXTURE_SIZE);
 const tex2d=g.TEXTURE_2D;

 function compile(vsSrc,fsSrc){
  const p=g.createProgram();
  for(const [type,src] of [[g.VERTEX_SHADER,vsSrc],[g.FRAGMENT_SHADER,fsSrc]]){
   const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s)+'\n'+src);
   g.attachShader(p,s);g.deleteShader(s)
  }
  g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  return p
 }

 // 1) Shadow depth pass shader
 const shadowVS=`#version 300 es
  layout(location=0) in vec3 world;
  layout(location=1) in vec2 uv;
  uniform mat4 uLightVP;
  uniform float uTime, uWind;
  uniform highp int kind;
  out vec2 vUV;
  void main(){
   vUV=uv;
   vec3 wp=world;
   if(kind==9){
    float sway=sin(uTime*1.7+wp.x*.43+wp.z*.37)*clamp((wp.y-.6)*.045,0.,.18)*uWind;
    wp.x+=sway;wp.z+=sway*.65;
   }
   gl_Position=uLightVP*vec4(wp,1.);
  }`;
 const shadowFS=`#version 300 es
  precision highp float;
  in vec2 vUV;
  uniform sampler2D image;
  uniform highp int kind;
  out vec4 outDepth;
  void main(){
   if(kind==9 && texture(image,vUV).a<.42)discard;
   outDepth=vec4(1.);
  }`;
 const shadowProg=compile(shadowVS,shadowFS);
 const shLoc={
  lightVP:g.getUniformLocation(shadowProg,'uLightVP'),
  time:g.getUniformLocation(shadowProg,'uTime'),
  wind:g.getUniformLocation(shadowProg,'uWind'),
  kind:g.getUniformLocation(shadowProg,'kind'),
  image:g.getUniformLocation(shadowProg,'image')
 };

 // 2) Main HDR world + sky + lighting shader
 const worldVS=`#version 300 es
  layout(location=0) in vec3 world;
  layout(location=1) in vec2 uv;
  layout(location=2) in vec3 color;
  layout(location=3) in float shade;
  layout(location=4) in vec3 normal;
  uniform vec3 eye;
  uniform vec4 basis, lens;
  uniform highp int kind;
  uniform float uTime, uWind;
  uniform mat4 uLightVP;
  out vec2 coord, vScreen;
  out vec3 rgb, vWorld, vNormal;
  out float vLit;
  out vec4 vShadowPos;
  void main(){
   coord=uv;
   if(kind==3){
    gl_Position=vec4(world.xy,0.9999,1.);
    vScreen=world.xy;
    rgb=vec3(1.);vWorld=vec3(0.);vNormal=vec3(0.,1.,0.);vLit=1.;vShadowPos=vec4(0.);
    return;
   }
   vec3 wp=world;
   if(kind==9){
    float h=clamp((wp.y-.6)*.045,0.,.18);
    wp.x+=sin(uTime*1.75+wp.x*.43+wp.z*.37)*h*uWind;
    wp.z+=cos(uTime*1.45+wp.z*.41+wp.x*.29)*h*.7*uWind;
   }
   vec3 p=wp-eye;
   float f=dot(p.xz,basis.yx);
   float z=f*basis.z-p.y*basis.w;
   vec2 v=vec2(p.x*basis.x-p.z*basis.y,p.y*basis.z+f*basis.w);
   gl_Position=vec4(lens.xy*v+lens.zw*z,z*1.000682-.15005,z);
   vWorld=wp;
   vNormal=normal;
   vLit=shade;
   rgb=(kind==0||kind>=13?color:vec3(1.));
   vShadowPos=uLightVP*vec4(wp,1.);
   vScreen=gl_Position.xy/max(0.001,gl_Position.w);
  }`;

 const worldFS=`#version 300 es
  precision highp float;
  in vec2 coord, vScreen;
  in vec3 rgb, vWorld, vNormal;
  in float vLit;
  in vec4 vShadowPos;
  uniform sampler2D image;
  uniform highp sampler2D uShadowMap;
  uniform highp int kind;
  uniform vec2 environment; // x: outside(1)/inside(0), y: night(0..1)
  uniform vec3 eye, uSunDir, uSunCol, uSkyTop, uSkyHor, uHemiGround, uFogCol;
  uniform vec4 basis, lens;
  uniform float uTime, uShadowOn, uLampCount, uQuality, uHeadOn;
  uniform vec4 uLamps[10]; // xyz pos, w radius/intensity
  uniform vec4 uHeadA, uHeadB; // pos.xyz + on, dir.xyz + range
  out vec4 pixel;

  float hash12(vec2 p){
   vec3 p3=fract(vec3(p.xyx)*.1031);
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
  }
  float noise2(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   float a=hash12(i),b=hash12(i+vec2(1.,0.)),c=hash12(i+vec2(0.,1.)),d=hash12(i+vec2(1.,1.));
   return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
  }

  vec3 viewRay(vec2 ndc){
   vec2 v=(ndc-lens.zw)/lens.xy;
   // Invert camera transform at z=1: f = z*cp + v.y*sp, y = v.y*cp - z*sp -> wait:
   // v.y = y*cp + f*sp, z = f*cp - y*sp => y = v.y*cp - z*sp, f = v.y*sp + z*cp
   float cy=basis.x, sy=basis.y, cp=basis.z, sp=basis.w;
   float y=v.y*cp - sp;
   float f=v.y*sp + cp;
   float x=v.x*cy + f*sy;
   float z=f*cy - v.x*sy;
   return normalize(vec3(x,y,z));
  }

  vec3 skyColor(vec3 rd){
   float y=clamp(rd.y,-0.15,1.);
   float hMix=pow(1.-clamp(y,0.,1.),2.6);
   vec3 sky=mix(uSkyTop,uSkyHor,hMix);
   float sunDot=max(0.,dot(rd,uSunDir));
   float dayVis=smoothstep(-0.08,0.16,uSunDir.y)*(1.-environment.y*.85);
   // Mie scattering corona + warm golden sun disc
   float mie=pow(sunDot,10.)*.32 + pow(sunDot,90.)*.75;
   float disc=smoothstep(.99935,.99982,dot(rd,uSunDir));
   sky+=uSunCol*(mie*1.15+disc*4.5)*dayVis;
   // Cylindrical panoramic sky cloud blend using world ray direction
   float su=atan(rd.x,rd.z)/3.14159265;
   float sv=clamp(.84-rd.y*.92,.02,.98);
   vec3 texSky=texture(image,vec2(su,sv)).rgb;
   float cloudLuma=smoothstep(.42,.82,dot(texSky,vec3(.299,.587,.114)));
   vec3 cloudTint=mix(uSkyHor*1.15,uSunCol*1.25+vec3(.28),pow(sunDot,3.)*.6+.35)*(1.-environment.y*.78);
   sky=mix(sky,max(sky,cloudTint),cloudLuma*.38*smoothstep(0.,.25,y+.05));
   // Twinkling stars & crescent moon at night
   if(environment.y>.05 && y>0.02){
    vec2 sp=rd.xz/(y+.22)*34.;
    vec2 cell=floor(sp), gv=fract(sp)-.5;
    float h=hash12(cell);
    if(h>.965){
     float d=length(gv-(vec2(fract(h*41.3),fract(h*97.1))-.5)*.55);
     float tw=.65+.35*sin(uTime*3.2+h*80.);
     sky+=vec3(.88,.93,1.)*smoothstep(.16,.01,d)*tw*environment.y*smoothstep(.02,.25,y)*1.45;
    }
    vec3 moonDir=normalize(vec3(-.48,.52,-.7));
    float md=dot(rd,moonDir);
    float mDisc=smoothstep(.9986,.9992,md);
    float mCut=smoothstep(.9985,.9992,dot(rd,normalize(moonDir+vec3(.024,.012,.0))));
    float mHalo=pow(max(0.,md),36.)*.22;
    sky+=vec3(.78,.86,1.)*(max(0.,mDisc-mCut*.88)*2.4+mHalo)*environment.y;
   }
   return max(sky,vec3(0.));
  }

  vec3 envReflect(vec3 rd){
   if(rd.y>=0.){
    vec3 s=skyColor(rd);
    float hBand=exp(-rd.y*10.5)*(1.-environment.y*.62);
    return s+mix(uSkyHor,uSunCol,.38)*hBand*.42;
   }
   float gMix=smoothstep(0.,-.32,rd.y);
   vec3 ground=mix(uSkyHor*.54+uHemiGround*.46,uHemiGround*.55,gMix);
   float sunGlint=pow(max(0.,dot(rd,normalize(vec3(uSunDir.x,-.08,uSunDir.z)))),22.)*.20*(1.-environment.y*.72);
   return ground+uSunCol*sunGlint;
  }

  float calcShadow(vec3 N){
   if(uShadowOn<.5 || environment.x<.5)return 1.;
   vec3 sc=vShadowPos.xyz/max(0.001,vShadowPos.w)*.5+.5;
   if(sc.x<.01||sc.x>.99||sc.y<.01||sc.y>.99||sc.z>=1.||sc.z<=0.)return 1.;
   float ndl=max(0.,dot(N,uSunDir));
   float bias=max(.0016*(1.-ndl),.00055);
   vec2 texel=vec2(1.)/vec2(textureSize(uShadowMap,0));
   float sum=0.;
   // 4-tap rotated grid PCF for smooth shadows without shimmer
   const vec2 offs[4]=vec2[4](vec2(-.38,-.72),vec2(.72,-.38),vec2(.38,.72),vec2(-.72,.38));
   for(int i=0;i<4;i++){
    float d=texture(uShadowMap,sc.xy+offs[i]*texel*1.5).r;
    sum+=(sc.z-bias<=d)?1.:0.;
   }
   float edge=smoothstep(0.,.12,min(min(sc.x,1.-sc.x),min(sc.y,1.-sc.y)));
   float fade=smoothstep(38.,52.,length(vWorld.xz-eye.xz));
   return mix(1.,sum*.25,edge*(1.-fade));
  }

  void main(){
   float outside=environment.x;
   float night=environment.y;
   if(kind==3){
    vec3 rd=viewRay(vScreen);
    pixel=vec4(skyColor(rd),1.);
    return;
   }
   vec4 ink=(kind==0||kind>=13)?vec4(1.):texture(image,coord);
   if(kind==2){pixel=vec4(0.,0.,0.,ink.a*.56);return;}
   if(kind==4){
    // HDR streetlamp halo for bloom
    float glow=mix(.15,2.6,smoothstep(.05,.65,night))*outside;
    pixel=vec4(ink.rgb*glow,ink.a*clamp(night*1.2+.15,0.,1.));
    return;
   }
   if(ink.a<.40)discard;

   vec3 albedo=ink.rgb*rgb;
   vec3 V=normalize(eye-vWorld);
   vec3 N=normalize(vNormal);
   if(dot(N,V)<0.)N=-N;

   // Material properties by render kind
   float rough=.78, metal=0., specStr=.18, wrap=.18, emissive=0., coatStr=0., coatRough=.06, envRef=0., envBase=0., sssAmt=0., sheenAmt=0.;
   vec3 emitCol=vec3(0.), sssTint=vec3(1.,.40,.24);
   float ndv=max(0.,dot(N,V));

   if(kind==5){ // Water (Sursagar, lakes)
    rough=.08;metal=.15;specStr=1.1;
    vec2 wuv=vWorld.xz*.42;
    float w1=sin(wuv.x*2.4+uTime*1.8+cos(wuv.y*1.9-uTime*1.2));
    float w2=cos(wuv.y*3.1-uTime*2.1+sin(wuv.x*2.2+uTime*1.4));
    N=normalize(vec3((w1+w2)*.055,1.,(w1-w2)*.055));
    vec3 R=reflect(-V,N);
    vec3 skyR=skyColor(normalize(vec3(R.x,max(.02,R.y),R.z)));
    float fres=0.04+0.92*pow(1.-max(0.,dot(N,V)),4.);
    albedo=mix(albedo*vec3(.52,.92,.96),skyR,fres*.54);
   }else if(kind==6){ // Legacy reflection panels & chrome trim
    rough=.08;metal=.88;specStr=1.35;envRef=.72;envBase=.22;
   }else if(kind==7){ // Ground tiles & roads
    float sat=max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b));
    float luma=dot(albedo,vec3(.299,.587,.114));
    float asphalt=smoothstep(.12,.04,sat)*smoothstep(.52,.2,luma);
    float micro=noise2(vWorld.xz*3.8)-.5;
    albedo*=1.+micro*mix(.11,.09,asphalt);
    rough=mix(.88,.34,asphalt);
    specStr=mix(.06,.45,asphalt);
    if(asphalt>.3){
     float pNoise=noise2(vWorld.xz*.18);
     float wet=smoothstep(.58,.78,pNoise)*(.35+.45*night);
     rough=mix(rough,.11,wet);
     specStr=mix(specStr,.85,wet);
     N=normalize(N+vec3(micro*.03,0.,noise2(vWorld.xz*3.8+9.1)*.03-.015));
    }
   }else if(kind==8){ // Textured character heads & shirts (blends with PBR skin/cloth)
    wrap=.42;rough=.58;specStr=.22;sssAmt=.18;sheenAmt=.08;
   }else if(kind==9){ // Foliage
    wrap=.45;rough=.72;specStr=.15;
   }else if(kind==10){ // Headlights / LED DRLs / Ruby Taillights / Amber Signals
    float isRed=step(albedo.g*1.35,albedo.r);
    float isAmber=step(albedo.b*1.65,albedo.g)*step(albedo.r*.45,albedo.g);
    float intensity=max(night,uHeadOn);
    if(isRed>.5){
     // Deep saturated ruby LED red (never washes out to pink under ACES)
     albedo=vec3(.65,.02,.02);
     emitCol=vec3(1.25,.045,.03)*mix(.72,1.95,intensity);
    }else if(isAmber>.5){
     albedo=vec3(.92,.44,.03);
     emitCol=vec3(1.35,.52,.03)*mix(.55,1.65,intensity);
    }else{
     albedo=vec3(.96,.98,1.);
     emitCol=vec3(1.0,.97,.92)*mix(.82,2.6,intensity);
    }
    rough=.12;specStr=.9;coatStr=.8;
   }else if(kind==13){ // Automotive Metallic Clearcoat Paint (energy-conserving Fresnel)
    float flake=noise2(vWorld.xz*48.+vWorld.y*34.)-.5;
    albedo=mix(albedo*.86,albedo*1.06,pow(ndv,.5))*(1.+flake*.025);
    rough=.28;metal=.36;specStr=.56;coatStr=1.15;coatRough=.05;envRef=.36;envBase=.04;
   }else if(kind==14){ // Smoked Tinted Automotive Glass (interior depth + live sky reflection)
    albedo=vec3(.035,.048,.062);
    rough=.04;metal=.12;specStr=1.45;coatStr=1.2;coatRough=.03;envRef=.56;envBase=.14;
   }else if(kind==15){ // Machined Alloy Rims / Mirror Chrome
    rough=.09;metal=.92;specStr=1.45;envRef=.68;envBase=.24;
   }else if(kind==16){ // Matte Tire Rubber & Dark Exterior Trim
    float gNoise=noise2(vWorld.xz*16.+vWorld.y*16.)-.5;
    albedo*=1.+gNoise*.08;
    rough=.90;metal=0.;specStr=.09;wrap=.16;
   }else if(kind==17){ // Subsurface-Scattered Human Skin
    wrap=.46;rough=.52;specStr=.28;sssAmt=.24;sheenAmt=.06;
   }else if(kind==18){ // Woven Fabric / Denim / Leather
    float weave=noise2(vec2(vWorld.x+vWorld.z,vWorld.y)*36.)-.5;
    albedo*=1.+weave*.07;
    wrap=.32;rough=.84;specStr=.12;sheenAmt=.17;
   }else{ // Untextured (0), Architectural textures (1), Facades (11), Shops (12)
    float isDark=smoothstep(.25,.05,dot(albedo,vec3(.3,.59,.11)));
    float isCarGloss=kind==0?smoothstep(.92,.65,abs(N.y))*step(.22,vWorld.y)*step(vWorld.y,2.1)*outside:0.;
    rough=mix(mix(.66,.28,isDark*.6),.14,isCarGloss);
    specStr=mix(mix(.24,.55,isDark*.5),.88,isCarGloss);
    metal=mix(0.,.32,isCarGloss);
    if(kind==11 && night>.12 && outside>.5 && vWorld.y>1.8 && abs(N.y)<.4){
     float winLuma=dot(ink.rgb,vec3(.3,.59,.11));
     float coolTint=ink.b-ink.r*.65;
     float winMask=smoothstep(.45,.15,winLuma)*smoothstep(-.05,.12,coolTint);
     float roomSeed=hash12(floor(vWorld.xz*.35)+floor(vWorld.y*.32));
     float litOn=step(.44,roomSeed)*smoothstep(.12,.55,night);
     emitCol+=vec3(1.,.72,.35)*winMask*litOn*1.35;
    }else if(kind==12 && night>.10 && outside>.5){
     emitCol+=albedo*(.38*smoothstep(.10,.60,night));
    }
   }

   // Base lighting: Sun + Sky/Ground Hemisphere + Shadow
   float sunVis=smoothstep(-0.04,0.18,uSunDir.y)*(1.-night*.78)*outside;
   float rawNdl=dot(N,uSunDir);
   float ndl=clamp((rawNdl+wrap)/(1.+wrap),0.,1.);
   float sh=calcShadow(N);
   vec3 direct=uSunCol*ndl*(0.22+0.78*sh)*sunVis*1.48;

   // Skin subsurface warm bleed near terminator
   if(sssAmt>0. && sunVis>.01){
    float band=smoothstep(-.38,.12,rawNdl)*smoothstep(.65,-.05,rawNdl);
    direct+=uSunCol*sssTint*band*sssAmt*(.35+.65*sh)*sunVis*1.4;
   }

   // Backlight translucency on leaves
   if(kind==9 && sunVis>.01){
    float back=pow(max(0.,dot(-V,uSunDir)),3.)*.55*sunVis;
    direct+=uSunCol*vec3(.6,.95,.35)*back;
   }

   // Hemisphere ambient (warm sky / bounce ground)
   float hemiMix=N.y*.5+.5;
   vec3 ambCol=mix(uHemiGround,uSkyHor*1.05+uSkyTop*.35,hemiMix);
   if(outside<.5){
    vec3 winDir=normalize(vec3(-.2,.35,1.));
    float wLight=clamp((dot(N,winDir)+.45)/1.45,0.,1.);
    vec3 ceilDir=normalize(vec3(0.,1.,0.));
    float cLight=clamp(dot(N,ceilDir)*.5+.5,0.,1.);
    ambCol=vec3(.34,.28,.24)+vec3(.65,.58,.48)*cLight;
    direct=vec3(1.,.86,.64)*wLight*.72+vec3(1.,.93,.80)*pow(max(0.,dot(N,vec3(0.,1.,0.))),1.)*.18;
   }
   // Ground contact ambient occlusion (cavity AO for PBR cars/characters)
   float ao=mix(kind==13||kind==14||kind==15?.78:.68,1.,smoothstep(0.,.45,vWorld.y))*(kind>=13?clamp(.60+vLit*.42,.45,1.16):clamp(.38+vLit*.68,.4,1.25));
   vec3 diffAlbedo=albedo*(kind==14?.55:1.-metal*.42);
   vec3 lit=diffAlbedo*(ambCol*.68+direct)*ao;

   // Physical Fresnel reflections (energy-conserving mix keeps rich car paint colors true!)
   float fres=pow(1.-ndv,kind==13||kind==14?4.2:4.0);
   if(envRef>0.){
    vec3 R=reflect(-V,N);
    vec3 envR=outside>.5?envReflect(R):mix(vec3(.34,.29,.24),vec3(.92,.85,.74),max(0.,R.y*.5+.5));
    if(kind==13){
     // Blend clearcoat sky reflection cleanly (no blue washout on red/white/black paint!)
     float rAmt=clamp(envBase+fres*envRef,0.,.42)*mix(.55,1.,ao);
     vec3 coatTint=mix(envR,envR*albedo*1.25,.28);
     lit=mix(lit,coatTint,rAmt);
    }else if(kind==14){
     // Dark smoked tint shows cabin depth straight-on, crisp sky mirror at grazing angles
     float rAmt=clamp(envBase+fres*envRef,0.,.70)*mix(.6,1.,ao);
     lit=mix(lit*.72,envR*vec3(.90,.95,1.),rAmt);
    }else{
     // Alloy/chrome metallic mirror reflection
     float rAmt=clamp(envBase+fres*envRef,0.,.82)*mix(.6,1.,ao);
     lit=mix(lit,envR*mix(vec3(1.),albedo,.52),rAmt);
    }
   }else{
    vec3 envR=outside>.5?mix(uSkyHor,uSkyTop,.4):vec3(.92,.82,.68);
    lit+=envR*fres*(kind==5?.25:mix(.04,.22,1.-rough));
   }

   // Primary specular + Clearcoat dual-lobe highlight ON TOP of Fresnel base
   vec3 H=normalize(uSunDir+V);
   float ndh=max(0.,dot(N,H));
   float shininess=mix(14.,140.,1.-rough);
   float spec=pow(ndh,shininess)*specStr*(.15+.85*sh)*sunVis;
   lit+=mix(uSunCol,albedo*uSunCol,metal)*spec;
   if(coatStr>0.){
    float cShine=mix(40.,280.,1.-coatRough);
    float cSpec=pow(ndh,cShine)*coatStr*(.2+.8*sh)*sunVis;
    lit+=uSunCol*cSpec;
   }

   // Fabric / skin grazing velvet rim sheen
   if(sheenAmt>0.){
    float rim=pow(1.-ndv,3.2);
    lit+=(ambCol*.6+albedo*.4)*rim*sheenAmt*(kind==17?.65:1.);
   }

   // Night streetlamps & vehicle headlights point lighting
   if(outside>.5 && (night>.08 || uHeadOn>.5)){
    float lampStr=smoothstep(.08,.55,night);
    for(int i=0;i<10;i++){
     if(float(i)>=uLampCount)break;
     vec4 lp=uLamps[i];
     vec3 L=lp.xyz-vWorld;
     float d2=dot(L,L);
     float r=lp.w;
     if(d2<r*r){
      float d=sqrt(d2);
      L/=max(d,.001);
      float att=pow(clamp(1.-d/r,0.,1.),1.85);
      float ln=max(0.,dot(N,L));
      lit+=albedo*vec3(1.,.74,.38)*ln*att*lampStr*2.1;
      vec3 lh=normalize(L+V);
      lit+=vec3(1.,.82,.5)*pow(max(0.,dot(N,lh)),28.)*att*lampStr*specStr*1.4;
     }
    }
    if(uHeadA.w>.5 && uHeadOn>.5){
     vec3 L=vWorld-uHeadA.xyz;
     float d=length(L);
     if(d<uHeadB.w && d>.1){
      vec3 ld=L/d;
      float cone=smoothstep(.68,.95,dot(ld,uHeadB.xyz));
      float att=pow(clamp(1.-d/uHeadB.w,0.,1.),1.6)*cone;
      float ln=max(.15,dot(N,-ld));
      lit+=albedo*vec3(1.,.94,.78)*ln*att*2.2;
     }
    }
   }

   lit+=emitCol;

   // Atmospheric distance haze matching procedural horizon
   if(outside>.5){
    float dist=length(vWorld-eye);
    float fog=clamp((dist-14.)*.0046,0.,.78);
    // Warm sun-tinted haze looking toward the sun
    vec3 fogC=mix(uFogCol,uSunCol*.95+uFogCol*.25,pow(max(0.,dot(normalize(vWorld-eye),uSunDir)),4.)*.45*sunVis);
    lit=mix(lit,fogC,fog);
   }

   pixel=vec4(lit,1.);
  }`;

 const worldProg=compile(worldVS,worldFS);
 const loc=n=>g.getUniformLocation(worldProg,n);
 const wLoc={
  eye:loc('eye'),basis:loc('basis'),lens:loc('lens'),env:loc('environment'),kind:loc('kind'),
  image:loc('image'),shadowMap:loc('uShadowMap'),lightVP:loc('uLightVP'),
  sunDir:loc('uSunDir'),sunCol:loc('uSunCol'),skyTop:loc('uSkyTop'),skyHor:loc('uSkyHor'),
  hemiGround:loc('uHemiGround'),fogCol:loc('uFogCol'),time:loc('uTime'),wind:loc('uWind'),
  shadowOn:loc('uShadowOn'),lampCount:loc('uLampCount'),quality:loc('uQuality'),headOn:loc('uHeadOn'),
  headA:loc('uHeadA'),headB:loc('uHeadB'),
  lamps:Array.from({length:10},(_,i)=>loc('uLamps['+i+']'))
 };

 // 3) Bloom Extract + Blur + ACES Filmic Composite shaders
 const quadVS=`#version 300 es
  layout(location=0) in vec2 pos;
  out vec2 vUV;
  void main(){vUV=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}`;
 const brightFS=`#version 300 es
  precision highp float;
  in vec2 vUV;
  uniform sampler2D tSrc;
  uniform float uThresh;
  out vec4 pixel;
  void main(){
   vec3 c=texture(tSrc,vUV).rgb;
   float l=max(c.r,max(c.g,c.b));
   float k=smoothstep(uThresh,uThresh+.65,l);
   pixel=vec4(c*k,1.);
  }`;
 const blurFS=`#version 300 es
  precision highp float;
  in vec2 vUV;
  uniform sampler2D tSrc;
  uniform vec2 uDir;
  out vec4 pixel;
  void main(){
   vec3 s=texture(tSrc,vUV).rgb*.227027;
   s+=texture(tSrc,vUV+uDir*1.384615).rgb*.316216;
   s+=texture(tSrc,vUV-uDir*1.384615).rgb*.316216;
   s+=texture(tSrc,vUV+uDir*3.230769).rgb*.070270;
   s+=texture(tSrc,vUV-uDir*3.230769).rgb*.070270;
   pixel=vec4(s,1.);
  }`;
 const compFS=`#version 300 es
  precision highp float;
  in vec2 vUV;
  uniform sampler2D tScene, tBloom;
  uniform float uBloom, uExposure, uSat;
  out vec4 pixel;
  vec3 aces(vec3 x){
   return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
  }
  void main(){
   vec3 col=texture(tScene,vUV).rgb;
   vec3 bloom=texture(tBloom,vUV).rgb;
   col+=bloom*uBloom;
   col*=uExposure;
   col=aces(col);
   // Subtle natural saturation & crisp screen vignette
   float l=dot(col,vec3(.299,.587,.114));
   col=mix(vec3(l),col,uSat);
   vec2 d=vUV-.5;
   col*=1.-dot(d,d)*.16;
   pixel=vec4(clamp(col,0.,1.),1.);
  }`;

 const brightProg=compile(quadVS,brightFS),blurProg=compile(quadVS,blurFS),compProg=compile(quadVS,compFS);
 const bSrc=g.getUniformLocation(brightProg,'tSrc'),bThr=g.getUniformLocation(brightProg,'uThresh');
 const blSrc=g.getUniformLocation(blurProg,'tSrc'),blDir=g.getUniformLocation(blurProg,'uDir');
 const cScene=g.getUniformLocation(compProg,'tScene'),cBloom=g.getUniformLocation(compProg,'tBloom');
 const cAmt=g.getUniformLocation(compProg,'uBloom'),cExp=g.getUniformLocation(compProg,'uExposure'),cSat=g.getUniformLocation(compProg,'uSat');
 const fsVBO=g.createBuffer();
 g.bindBuffer(g.ARRAY_BUFFER,fsVBO);
 g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);

 // Fullscreen sky triangle buffer (stride 12)
 const skyVBO=g.createBuffer();
 g.bindBuffer(g.ARRAY_BUFFER,skyVBO);
 g.bufferData(g.ARRAY_BUFFER,new Float32Array([
  -1, 1,0, 0,0, 1,1,1, 1, 0,1,0,
   3, 1,0, 1,0, 1,1,1, 1, 0,1,0,
  -1,-3,0, 0,1, 1,1,1, 1, 0,1,0
 ]),g.STATIC_DRAW);

 const images=new Map(),streams=new Map(),permanent=new WeakMap();
 const staticQueue=[];
 const lightVPMat=new Float32Array(16);
 let fboW=0,fboH=0,hdrFBO=null,hdrTex=null,hdrDepth=null;
 let bloomFBO1=null,bloomTex1=null,bloomFBO2=null,bloomTex2=null,bloomW=0,bloomH=0;
 let shadowFBO=null,shadowTex=null,shadowSize=0,lastBloomDiv=0;
 let gfxMode='ultra';
 let envState={
  time:0,dayFrac:.35,outside:1,night:0,sunDir:[.45,.55,.7],sunCol:[1,.92,.78],
  skyTop:[.18,.48,.82],skyHor:[.88,.78,.64],hemiGround:[.28,.24,.20],fogCol:[.84,.76,.64],
  lamps:[],headlight:[0,0,0,0, 0,0,1,0],wind:1
 };

 function createTex(w,h,internal,fmt,type,filter){
  const t=g.createTexture();g.bindTexture(tex2d,t);
  g.texImage2D(tex2d,0,internal,w,h,0,fmt,type,null);
  g.texParameteri(tex2d,g.TEXTURE_MIN_FILTER,filter);
  g.texParameteri(tex2d,g.TEXTURE_MAG_FILTER,filter);
  g.texParameteri(tex2d,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
  g.texParameteri(tex2d,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  return t
 }

 function ensureBuffers(){
  const targetShadow=gfxMode==='ultra'?1536:gfxMode==='balanced'?1024:0;
  if(targetShadow!==shadowSize){
   if(shadowFBO){g.deleteFramebuffer(shadowFBO);shadowFBO=null}
   if(shadowTex){g.deleteTexture(shadowTex);shadowTex=null}
   shadowSize=targetShadow;
   if(shadowSize>0){
    shadowTex=createTex(shadowSize,shadowSize,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);
    shadowFBO=g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER,shadowFBO);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,tex2d,shadowTex,0);
    if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){
     g.deleteFramebuffer(shadowFBO);g.deleteTexture(shadowTex);shadowFBO=null;shadowTex=null;shadowSize=0;
    }
   }
  }
  const wantPost=gfxMode!=='fast';
  if(!wantPost){
   if(hdrFBO){g.deleteFramebuffer(hdrFBO);g.deleteTexture(hdrTex);g.deleteRenderbuffer(hdrDepth);hdrFBO=hdrTex=hdrDepth=null;fboW=fboH=0}
   if(bloomFBO1){g.deleteFramebuffer(bloomFBO1);g.deleteTexture(bloomTex1);g.deleteFramebuffer(bloomFBO2);g.deleteTexture(bloomTex2);bloomFBO1=bloomTex1=bloomFBO2=bloomTex2=null}
   g.bindFramebuffer(g.FRAMEBUFFER,null);
   return
  }
  const bDiv=gfxMode==='ultra'?1:2;
  if(W===fboW&&H===fboH&&bDiv===lastBloomDiv&&hdrFBO)return;
  if(hdrFBO){g.deleteFramebuffer(hdrFBO);g.deleteTexture(hdrTex);g.deleteRenderbuffer(hdrDepth)}
  if(bloomFBO1){g.deleteFramebuffer(bloomFBO1);g.deleteTexture(bloomTex1);g.deleteFramebuffer(bloomFBO2);g.deleteTexture(bloomTex2)}
  fboW=W;fboH=H;lastBloomDiv=bDiv;
  const iFmt=floatRT?g.RGBA16F:g.RGBA8, type=floatRT?g.HALF_FLOAT:g.UNSIGNED_BYTE;
  hdrTex=createTex(W,H,iFmt,g.RGBA,type,g.LINEAR);
  hdrDepth=g.createRenderbuffer();
  g.bindRenderbuffer(g.RENDERBUFFER,hdrDepth);
  g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,W,H);
  hdrFBO=g.createFramebuffer();
  g.bindFramebuffer(g.FRAMEBUFFER,hdrFBO);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,tex2d,hdrTex,0);
  g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,hdrDepth);
  bloomW=max(64,W>>bDiv);bloomH=max(64,H>>bDiv);
  bloomTex1=createTex(bloomW,bloomH,iFmt,g.RGBA,type,g.LINEAR);
  bloomFBO1=g.createFramebuffer();
  g.bindFramebuffer(g.FRAMEBUFFER,bloomFBO1);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,tex2d,bloomTex1,0);
  bloomTex2=createTex(bloomW,bloomH,iFmt,g.RGBA,type,g.LINEAR);
  bloomFBO2=g.createFramebuffer();
  g.bindFramebuffer(g.FRAMEBUFFER,bloomFBO2);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,tex2d,bloomTex2,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){
   g.deleteFramebuffer(hdrFBO);hdrFBO=null;
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null)
 }

 function remove(name){
  if(images.has(name)){g.deleteTexture(images.get(name));images.delete(name)}
  if(streams.has(name)){g.deleteBuffer(streams.get(name).buffer);streams.delete(name)}
 }
 function texture(name,src){
  remove(name);
  if(src.width>maxSize||src.height>maxSize){
   const f=maxSize/max(src.width,src.height);
   src=sheet(floor(f*src.width),floor(f*src.height),(c,w,h)=>c.drawImage(src,0,0,w,h))
  }
  const tex=g.createTexture();images.set(name,tex);g.bindTexture(tex2d,tex);
  g.texImage2D(tex2d,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);
  g.texParameteri(tex2d,g.TEXTURE_WRAP_S,name==='sky'?g.MIRRORED_REPEAT:(name==='water'||name==='tile'||name==='woodfloor'||name==='sofa'?g.REPEAT:g.CLAMP_TO_EDGE));
  g.texParameteri(tex2d,g.TEXTURE_WRAP_T,name==='water'||name==='tile'||name==='woodfloor'||name==='sofa'?g.REPEAT:g.CLAMP_TO_EDGE);
  g.texParameteri(tex2d,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(tex2d,g.TEXTURE_MAG_FILTER,g.LINEAR);
  if(anis&&(name.startsWith('tile:')||name==='tile'||name==='apt'||name==='facade1'||name==='facade2'))g.texParameterf(tex2d,anis.TEXTURE_MAX_ANISOTROPY_EXT,maxAnis);
  g.generateMipmap(tex2d)
 }

 const stride=12;
 function vertexData(a,p,r,b,c,k,nx,ny,nz,j){
  a[j]=p.px;a[j+1]=p.py;a[j+2]=p.pz;a[j+3]=p.u;a[j+4]=p.v;
  a[j+5]=r;a[j+6]=b;a[j+7]=c;a[j+8]=p.lit*k;
  a[j+9]=nx;a[j+10]=ny;a[j+11]=nz
 }
 function emit(map,a,b,c,col,key,k){
  let s=map.get(key);
  if(!s){
   s={key,buffer:g.createBuffer(),count:0,cap:0,data:new Float32Array(key?1152:18432)};map.set(key,s)
  }
  const n=s.count;
  if(n+36>s.data.length){const larger=new Float32Array(s.data.length*2);larger.set(s.data);s.data=larger}
  const ux=b.px-a.px,uy=b.py-a.py,uz=b.pz-a.pz,vx=c.px-a.px,vy=c.py-a.py,vz=c.pz-a.pz;
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const nl=hypot(nx,ny,nz);
  if(nl>1e-7){nx/=nl;ny/=nl;nz/=nl}else{nx=0;ny=1;nz=0}
  const r=(col>>16&255)/255,h=(col>>8&255)/255,t=(col&255)/255;
  vertexData(s.data,a,r,h,t,k,a.hasN?a.nx:nx,a.hasN?a.ny:ny,a.hasN?a.nz:nz,n);
  vertexData(s.data,b,r,h,t,k,b.hasN?b.nx:nx,b.hasN?b.ny:ny,b.hasN?b.nz:nz,n+12);
  vertexData(s.data,c,r,h,t,k,c.hasN?c.nx:nx,c.hasN?c.ny:ny,c.hasN?c.nz:nz,n+24);
  s.count+=36
 }

 function modeOf(name){
  if(!name)return 0;
  if(name==='shadow')return 2;
  if(name==='sky')return 3;
  if(name==='lamp')return 4;
  if(name==='water')return 5;
  if(name==='reflection'||name==='chrome')return 6;
  if(name.startsWith('tile:'))return 7;
  if(name==='heads'||name==='shirts')return 8;
  if(name==='tree'||name==='foliage')return 9;
  if(name==='headlight'||name==='taillight')return 10;
  if(name==='apt'||name==='facade1'||name==='facade2')return 11;
  if(name.startsWith('shop'))return 12;
  if(name==='paint')return 13;
  if(name==='glass')return 14;
  if(name==='alloy')return 15;
  if(name==='rubber')return 16;
  if(name==='skin')return 17;
  if(name==='cloth')return 18;
  return 1
 }

 function bindAttrib(vbo,full=true){
  g.bindBuffer(g.ARRAY_BUFFER,vbo);
  g.vertexAttribPointer(0,3,g.FLOAT,false,48,0);
  g.vertexAttribPointer(1,2,g.FLOAT,false,48,12);
  if(!full)return;
  g.vertexAttribPointer(2,3,g.FLOAT,false,48,20);
  g.vertexAttribPointer(3,1,g.FLOAT,false,48,32);
  g.vertexAttribPointer(4,3,g.FLOAT,false,48,36)
 }

 function upload(s,keep=false){
  if(!s.count||!s.data)return;
  g.bindBuffer(g.ARRAY_BUFFER,s.buffer);
  if(keep){
   g.bufferData(g.ARRAY_BUFFER,s.data,g.STATIC_DRAW,0,s.count);
   s.data=null
  }else if(s.count<=s.cap){
   g.bufferSubData(g.ARRAY_BUFFER,0,s.data,0,s.count)
  }else{
   g.bufferData(g.ARRAY_BUFFER,s.data,g.STREAM_DRAW);
   s.cap=s.data.length
  }
 }

 let lastDrawMode=-1,lastDrawTex=null;
 function drawSet(s,progLocKind,shadowPass=false){
  if(!s.count)return;
  const mode=modeOf(s.key);
  if(shadowPass&&(mode===2||mode===3||mode===4||mode===5||mode===7||mode===10))return;
  if(mode!==lastDrawMode){g.uniform1i(progLocKind,mode);lastDrawMode=mode}
  if(mode!==0&&mode<13&&(!shadowPass||mode===9)){
   const t=images.get(s.key)||images.get('sky');
   if(t!==lastDrawTex){g.activeTexture(g.TEXTURE0);g.bindTexture(tex2d,t);lastDrawTex=t}
  }
  bindAttrib(s.buffer,!shadowPass);
  g.drawArrays(g.TRIANGLES,0,s.count/stride)
 }

 function orthoLightVP(sun){
  const cx=typeof player!=='undefined'&&player?player.x:camera.x;
  const cz=typeof player!=='undefined'&&player?player.z:camera.z;
  const range=44,snap=(range*2)/max(1,shadowSize||1024);
  const tx=Math.round(cx/snap)*snap, tz=Math.round(cz/snap)*snap;
  const sx=sun[0],sy=max(.18,sun[1]),sz=sun[2],sl=hypot(sx,sy,sz)||1;
  const lx=sx/sl,ly=sy/sl,lz=sz/sl;
  const px=tx+lx*95,py=ly*95,pz=tz+lz*95;
  const fx=-lx,fy=-ly,fz=-lz;
  let ux=0,uy=1,uz=0;
  let rx=fy*uz-fz*uy,ry=fz*ux-fx*uz,rz=fx*uy-fy*ux;
  const rl=hypot(rx,ry,rz)||1;rx/=rl;ry/=rl;rz/=rl;
  ux=ry*fz-rz*fy;uy=rz*fx-rx*fz;uz=rx*fy-ry*fx;
  const invR=1/range,m=lightVPMat;
  m[0]=rx*invR; m[4]=ry*invR; m[8]=rz*invR; m[12]=-(rx*px+ry*py+rz*pz)*invR;
  m[1]=ux*invR; m[5]=uy*invR; m[9]=uz*invR; m[13]=-(ux*px+uy*py+uz*pz)*invR;
  m[2]=fx/100; m[6]=fy/100; m[10]=fz/100; m[14]=-(fx*px+fy*py+fz*pz)/100-1;
  m[3]=0; m[7]=0; m[11]=0; m[15]=1;
  return m
 }

 function beginFrame(){
  staticQueue.length=0;
  ensureBuffers()
 }

 function staticMesh(faces){
  let entry=permanent.get(faces);
  if(!entry){
   const sets=new Map();
   let minX=1e9,maxX=-1e9,minZ=1e9,maxZ=-1e9;
   for(let f of faces){
    emit(sets,f.a,f.b,f.c,f.color,f.mat,f.k);
    for(const pt of [f.a,f.b,f.c]){
     if(pt.px<minX)minX=pt.px;if(pt.px>maxX)maxX=pt.px;
     if(pt.pz<minZ)minZ=pt.pz;if(pt.pz>maxZ)maxZ=pt.pz
    }
   }
   for(let s of sets.values())upload(s,true);
   entry={sets,cx:(minX+maxX)*.5,cz:(minZ+maxZ)*.5,r:hypot(maxX-minX,maxZ-minZ)*.5+2};
   permanent.set(faces,entry)
  }
  staticQueue.push(entry)
 }

 function fsQuad(prog){
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER,fsVBO);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
  for(let i=1;i<5;i++)g.disableVertexAttribArray(i);
  g.drawArrays(g.TRIANGLES,0,3)
 }

 function finish(){
  // Upload all dynamic streams once
  for(let s of streams.values())upload(s,false);

  const sun=envState.sunDir;
  const lightVP=orthoLightVP(sun);
  const useShadow=shadowFBO&&!inside&&gfxMode!=='fast'&&envState.night<.85;

  // PASS 1: Directional Shadow Map
  if(useShadow){
   g.bindFramebuffer(g.FRAMEBUFFER,shadowFBO);
   g.viewport(0,0,shadowSize,shadowSize);
   g.colorMask(false,false,false,false);
   g.depthMask(true);
   g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);
   g.clear(g.DEPTH_BUFFER_BIT);
   g.useProgram(shadowProg);
   g.uniformMatrix4fv(shLoc.lightVP,false,lightVP);
   g.uniform1f(shLoc.time,envState.time);
   g.uniform1f(shLoc.wind,envState.wind);
   g.uniform1i(shLoc.image,0);
   for(let i=0;i<2;i++)g.enableVertexAttribArray(i);
   for(let i=2;i<5;i++)g.disableVertexAttribArray(i);
   lastDrawMode=-1;lastDrawTex=null;
   const px=typeof player!=='undefined'&&player?player.x:camera.x,pz=typeof player!=='undefined'&&player?player.z:camera.z;
   for(const b of staticQueue){
    if(abs(b.cx-px)>47+b.r||abs(b.cz-pz)>47+b.r)continue;
    for(const s of b.sets.values())drawSet(s,shLoc.kind,true)
   }
   for(const s of streams.values())drawSet(s,shLoc.kind,true);
   g.colorMask(true,true,true,true)
  }

  // PASS 2: Main HDR Scene Pass
  const usePost=!!hdrFBO&&gfxMode!=='fast';
  g.bindFramebuffer(g.FRAMEBUFFER,usePost?hdrFBO:null);
  g.viewport(0,0,W,H);
  g.clearColor(.06,.08,.10,1);
  g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  g.useProgram(worldProg);
  for(let i=0;i<5;i++)g.enableVertexAttribArray(i);

  g.uniform3f(wLoc.eye,camera.x,camera.y,camera.z);
  g.uniform4f(wLoc.basis,cy,sy,cp,sp);
  g.uniform4f(wLoc.lens,2*F/W,2*F/H,2*X/W-1,1-2*Y/H);
  g.uniform2f(wLoc.env,inside?0:1,inside?0:night);
  g.uniformMatrix4fv(wLoc.lightVP,false,lightVP);
  g.uniform3fv(wLoc.sunDir,sun);
  g.uniform3fv(wLoc.sunCol,envState.sunCol);
  g.uniform3fv(wLoc.skyTop,envState.skyTop);
  g.uniform3fv(wLoc.skyHor,envState.skyHor);
  g.uniform3fv(wLoc.hemiGround,envState.hemiGround);
  g.uniform3fv(wLoc.fogCol,envState.fogCol);
  g.uniform1f(wLoc.time,envState.time);
  g.uniform1f(wLoc.wind,inside?0:envState.wind);
  g.uniform1f(wLoc.shadowOn,useShadow?1:0);
  g.uniform1f(wLoc.quality,gfxMode==='ultra'?1:gfxMode==='balanced'?.7:.3);
  g.uniform1f(wLoc.headOn,envState.headlight[3]);
  g.uniform4f(wLoc.headA,envState.headlight[0],envState.headlight[1],envState.headlight[2],envState.headlight[3]);
  g.uniform4f(wLoc.headB,envState.headlight[4],envState.headlight[5],envState.headlight[6],envState.headlight[7]);
  const lc=min(10,envState.lamps.length);
  g.uniform1f(wLoc.lampCount,lc);
  for(let i=0;i<lc;i++){const l=envState.lamps[i];g.uniform4f(wLoc.lamps[i],l[0],l[1],l[2],l[3])}
  g.uniform1i(wLoc.image,0);
  if(shadowTex){g.activeTexture(g.TEXTURE1);g.bindTexture(tex2d,shadowTex);g.uniform1i(wLoc.shadowMap,1)}

  // Draw Sky first without writing depth
  lastDrawMode=-1;lastDrawTex=null;
  if(!inside){
   g.depthMask(false);g.disable(g.DEPTH_TEST);
   g.uniform1i(wLoc.kind,3);lastDrawMode=3;
   const skyT=images.get('sky');
   g.activeTexture(g.TEXTURE0);g.bindTexture(tex2d,skyT);lastDrawTex=skyT;
   bindAttrib(skyVBO,true);
   g.drawArrays(g.TRIANGLES,0,3);
   g.enable(g.DEPTH_TEST);g.depthMask(true);g.depthFunc(g.LEQUAL)
  }

  // Opaque static + dynamic meshes
  for(const b of staticQueue)for(const s of b.sets.values())drawSet(s,wLoc.kind,false);
  for(const s of streams.values())if(s.key!=='shadow'&&s.key!=='lamp'){drawSet(s,wLoc.kind,false);s.count=0}

  // Blended ground shadows & glowing lamp halos
  g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);
  if(streams.has('shadow')){const s=streams.get('shadow');drawSet(s,wLoc.kind,false);s.count=0}
  if(streams.has('lamp')){
   g.blendFunc(g.SRC_ALPHA,g.ONE);
   const s=streams.get('lamp');drawSet(s,wLoc.kind,false);s.count=0
  }
  g.depthMask(true);g.disable(g.BLEND);

  if(!usePost)return;

  // PASS 3: Half-Res Bloom + Separable Blur + ACES Filmic Composite
  g.disable(g.DEPTH_TEST);g.depthMask(false);
  g.bindFramebuffer(g.FRAMEBUFFER,bloomFBO1);
  g.viewport(0,0,bloomW,bloomH);
  g.useProgram(brightProg);
  g.activeTexture(g.TEXTURE0);g.bindTexture(tex2d,hdrTex);
  g.uniform1i(bSrc,0);
  g.uniform1f(bThr,inside?1.08:.95);
  fsQuad(brightProg);

  const blurPasses=gfxMode==='ultra'?2:1;
  g.useProgram(blurProg);
  for(let p=0;p<blurPasses;p++){
   g.bindFramebuffer(g.FRAMEBUFFER,bloomFBO2);
   g.bindTexture(tex2d,bloomTex1);g.uniform1i(blSrc,0);g.uniform2f(blDir,(1.4+p*.9)/bloomW,0);
   fsQuad(blurProg);
   g.bindFramebuffer(g.FRAMEBUFFER,bloomFBO1);
   g.bindTexture(tex2d,bloomTex2);g.uniform1i(blSrc,0);g.uniform2f(blDir,0,(1.4+p*.9)/bloomH);
   fsQuad(blurProg)
  }

  // Final Composite to screen
  g.bindFramebuffer(g.FRAMEBUFFER,null);
  g.viewport(0,0,W,H);
  g.useProgram(compProg);
  g.activeTexture(g.TEXTURE0);g.bindTexture(tex2d,hdrTex);
  g.activeTexture(g.TEXTURE1);g.bindTexture(tex2d,bloomTex1);
  g.uniform1i(cScene,0);
  g.uniform1i(cBloom,1);
  g.uniform1f(cAmt,gfxMode==='ultra'?.38:.24);
  g.uniform1f(cExp,inside?1.06:1.06+envState.night*.12);
  g.uniform1f(cSat,1.15);
  fsQuad(compProg);
  g.enable(g.DEPTH_TEST);g.depthMask(true)
 }

 return {
  beginFrame,staticMesh,texture,remove,finish,
  setEnv(next){Object.assign(envState,next)},
  setGfx(mode){if(['ultra','balanced','fast'].includes(mode))gfxMode=mode},
  getGfx(){return gfxMode},
  submit(a,b,c,col,key,k){emit(streams,a,b,c,col,key,k)}
 }
}


'use strict';
let canvas=$('street'),graphics=null;
function softwareCanvas(){
 const copy=canvas.cloneNode(false);canvas.replaceWith(copy);canvas=copy
}
try{
 let cooldown=false;
 try{cooldown=Number(sessionStorage.getItem('flat.recover'))>Date.now()}catch{}
 if(!cooldown)graphics=createGraphics(canvas)
}catch{softwareCanvas()}
if(graphics)canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();
 try{sessionStorage.setItem('flat.recover',Date.now()+600000);record()}catch{}
 location.reload()
},{once:true});
const ctx=graphics?null:canvas.getContext('2d',{alpha:false}),PI=Math.PI,TAU=2*PI,{sin,cos,atan2,hypot,abs,max,min,floor,sqrt}=Math;
let seed=5763;
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const clamp=(x,l,h)=>max(l,min(x,h)),mix=(a,b,p)=>a+(b-a)*p,angle=(a,b,p)=>a+atan2(sin(b-a),cos(b-a))*p;
const C=(r,g,b)=>0xff000000|((b<255?b:255)<<16)|((g<255?g:255)<<8)|(r<255?r:255);
const tint=(v,m)=>C((v>>16&255)*m,(v>>8&255)*m,(v&255)*m);
const rgb=(r,g,b)=>((min(255,r)|0)<<16)|((min(255,g)|0)<<8)|(min(255,b)|0);
function dark(col,k){return rgb((col>>16&255)*k,(col>>8&255)*k,(col&255)*k)}
const vertexPool=[],facePool=[];let pointIndex=0,faceIndex=0,dynamic=false;
let W=0,H=0,X=0,Y=0,F=0,screen,pix,zb,pass=0,skyPixels,skyWidth,skyHeight,quality=graphics?1:.8;
const camera={x:0,y:2,z:0,yaw:0,pitch:.14},textures={},media={};
let cy=1,sy=0,cp=1,sp=0,night=0,mistR=255,mistG=223,mistB=176;
function sheet(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});draw(g,w,h);return c
}
function tex(name,img,levels=6){
 if(graphics){graphics.texture(name,img);return name}
 const out=[];
 for(let i=0;i<levels;i++){
  const w=max(1,img.width>>i),h=max(1,img.height>>i);
  const c=sheet(w,h,g=>g.drawImage(img,0,0,w,h));
  const data=new Uint32Array(c.getContext('2d').getImageData(0,0,w,h).data.buffer);
  out.push({data,w,h});
 }
 textures[name]=out;return name;
}
let skyCache=new Map(),still=null;
function size(){
 const ratio=innerWidth/innerHeight;
 const budget=graphics?2400000:1150000;
 const target=Math.round(min(innerWidth*min(1.5,devicePixelRatio||1),sqrt(budget*ratio),graphics?2560:1728)*quality);
 const width=max(min(innerWidth,320),target),height=max(1,Math.round(width/ratio));
 X=width*.5;Y=height*.5;F=height*(ratio<.8?.88:ratio>2.1?1.06:.90);
 if(width===W&&height===H)return;
 W=canvas.width=width;H=canvas.height=height;still=null;
 skyWidth=W*2;skyHeight=max(H*1.3,W*.76)|0;
 if(graphics)return;
 screen=ctx.createImageData(W,H);pix=new Uint32Array(screen.data.buffer);zb=new Float32Array(W*H);
 skyPixels=null
}
function skyBuffer(){
 const key=W+'/'+H;
 if(skyCache.has(key))return skyCache.get(key);
 if(skyCache.size>=2)skyCache.delete(skyCache.keys().next().value);
 const b=sheet(skyWidth,skyHeight,(g,w,h)=>{g.drawImage(media.sky,0,0,W,h);g.translate(w,0);g.scale(-1,1);g.drawImage(media.sky,0,0,W,h)});
 const data=new Uint32Array(b.getContext('2d').getImageData(0,0,skyWidth,skyHeight).data.buffer);
 skyCache.set(key,data);return data
}
function begin(){
 cy=cos(camera.yaw);sy=sin(camera.yaw);sp=sin(camera.pitch);cp=cos(camera.pitch);
 pass++;pointIndex=faceIndex=0;dynamic=true;origin();
 if(graphics){graphics.beginFrame();return}
 zb.fill(0);
 let off=floor(((camera.yaw/PI%2+2)%2)*W),top=floor(skyHeight*.858-Y+F*sp/cp);
 if(inside){pix.fill(0xff675048);return}
 if(night<.94){
  if(!skyPixels)skyPixels=skyBuffer();
  for(let j=0;j<H;j++){
   let si=clamp(j+top,0,skyHeight-1)*skyWidth+off,n=min(W,skyWidth-off);
   pix.set(skyPixels.subarray(si,si+n),j*W);
   if(n<W)pix.set(skyPixels.subarray(si+n-skyWidth,si+n-skyWidth+W-n),j*W+n)
  }
 }else{
  for(let i=0;i<H;i++){
   let k=clamp(i/H+camera.pitch,.05,1);
   pix.fill(C(13+50*k,24+59*k,49+68*k),i*W,(i+1)*W)
  }
  for(let i=0;i<300;i++){let a=((i*759.36-off)%W+W)%W|0,b=((i*227.74)%(H*.54)-F*sp)|0;if(b>=0&&b<H)pix[a+b*W]=0xffddd3a8}
 }
}
const near=.075;
function project(x,y,z){
 x-=camera.x;y-=camera.y;z-=camera.z;
 const f=x*sy+z*cy,d=f*cp-y*sp;
 if(d<near)return null;
 return [(X+F*(x*cy-z*sy)/d)/W,(Y-F*(y*cp+f*sp)/d)/H,d]
}
// Clip triangles in camera space before the perspective divide.
function cut(a,b){
 const p=(near-a.d)/(b.d-a.d),q=1/near;
 return {x:X+F*mix(a.cx,b.cx,p)*q,y:Y-F*mix(a.cy,b.cy,p)*q,q,u:mix(a.u,b.u,p),v:mix(a.v,b.v,p),lit:mix(a.lit,b.lit,p)}
}
function clipped(a,b,c,co,mat,k){
 if(a.d<near&&b.d<near&&c.d<near)return;
 const tmp=[];let last=c;
 for(const v of [a,b,c]){
  if((v.d<near)!==(last.d<near))tmp.push(cut(last,v));
  if(v.d>=near)tmp.push(v);
  last=v
 }
 raster(tmp[0],tmp[1],tmp[2],co,mat,k);if(tmp.length===4)raster(tmp[0],tmp[2],tmp[3],co,mat,k)
}
// Scan conversion with reciprocal depth and perspective-correct texture coordinates.
const pbrMats=new Set(['paint','glass','alloy','rubber','skin','cloth']);
function raster(a,b,c,co,mat,k){
 if(mat&&pbrMats.has(mat))mat='';
 if((a.x<0&&b.x<0&&c.x<0)||(a.x>W&&b.x>W&&c.x>W)||(a.y<0&&b.y<0&&c.y<0)||(a.y>H&&b.y>H&&c.y>H))return;
 let tmp;
 if(a.y>b.y){tmp=b;b=a;a=tmp}if(b.y>c.y){tmp=c;c=b;b=tmp}if(a.y>b.y){tmp=b;b=a;a=tmp}
 let start=max(0,Math.ceil(a.y-.5)),end=min(H,Math.ceil(c.y-.5));if(start>=end)return;
 const x0=a.x,y0=a.y,x1=b.x-x0,y1=b.y-y0,x2=c.x-x0,y2=c.y-y0;
 const det=x1*y2-x2*y1;if(abs(det)<.05)return;
 const inv=1/det,z0=a.q,z1=b.q-z0,z2=c.q-z0;
 const zx=(z1*y2-z2*y1)*inv,zy=(x1*z2-x2*z1)*inv;
 const long=x2/y2,shortA=x1/(y1||1),shortB=(c.x-b.x)/(c.y-b.y||1);
 let u0=0,v0=0,ux=0,vx=0,uy=0,vy=0,w=0,h=0,tx;
 const avg=3/(a.q+b.q+c.q),fog=inside?0:clamp((avg-5)*.005,0,.68);
 const fade=(1-fog)*k;
 const fr=mistR*fog,fg=mistG*fog,fb=mistB*fog;
 const smooth=a.lit!==1||b.lit!==1||c.lit!==1,dl=b.lit-a.lit,dh=c.lit-a.lit,lx=(dl*y2-dh*y1)*inv,ly=(x1*dh-x2*dl)*inv;
 const color=C((co>>16&255)*fade+fr,(co>>8&255)*fade+fg,(co&255)*fade+fb);
 if(mat){
  let level=textures[mat];if(!level)return;
  const area=abs((b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u));
  const mip=clamp((Math.log2(level[0].w*level[0].h*area/abs(det))*.5+.26)|0,0,level.length-1);
  w=level[mip].w;h=level[mip].h;tx=level[mip].data;
  u0=a.u*z0*w;v0=a.v*z0*h;
  const u1=b.u*b.q*w-u0,v1=b.v*b.q*h-v0,u2=c.u*c.q*w-u0,v2=c.v*c.q*h-v0;
  ux=(u1*y2-u2*y1)*inv;uy=(x1*u2-x2*u1)*inv;
  vx=(v1*y2-v2*y1)*inv;vy=(x1*v2-x2*v1)*inv;
 }
 for(let y=start;y<end;y++){
  const ry=y+.5-y0;
  let l=x0+ry*long,r=ry<y1?x0+ry*shortA:b.x+(ry-y1)*shortB;
  if(r<l){tmp=r;r=l;l=tmp}
  let left=max(0,Math.ceil(l-.5)),right=min(W,Math.ceil(r-.5));if(left>=right)continue;
  let rx=left+.5-x0,q=z0+rx*zx+ry*zy,idx=y*W+left,limit=idx+right-left;
  if(!mat&&smooth){
   let light=a.lit+lx*rx+ly*ry;
   for(;idx<limit;idx++,q+=zx,light+=lx)if(q>zb[idx]){zb[idx]=q;let m=light*fade;pix[idx]=C((co>>16&255)*m+fr,(co>>8&255)*m+fg,(co&255)*m+fb)}
  }else if(!mat){
   for(;idx<limit;idx++,q+=zx)if(q>zb[idx]){zb[idx]=q;pix[idx]=color}
  }else{
   let u=u0+rx*ux+ry*uy,v=v0+rx*vx+ry*vy;
   for(;idx<limit;idx++,q+=zx,u+=ux,v+=vx){
    if(q<=zb[idx])continue;
    const z=1/q,iu=u*z|0,iv=v*z|0;
    const val=tx[(iv>=h?h-1:iv)*w+(iu>=w?w-1:iu)];
    if(mat==='shadow'){
     const m=1-(val>>>24)*.00265,p=pix[idx];pix[idx]=C((p&255)*m,(p>>8&255)*m,(p>>16&255)*m);continue
    }
    if((val>>>24)<112)continue;
    zb[idx]=q;
    const m=smooth?fade*(a.lit+lx*(idx%W+.5-x0)+ly*ry):fade;
    pix[idx]=C((val&255)*m+fr,(val>>8&255)*m+fg,(val>>16&255)*m+fb)
   }
  }
 }
}
const batches=[];let batch=[],ox=0,oy=0,oz=0,cs=1,sn=0;
function origin(x=0,y=0,z=0,a=0){ox=x;oy=y;oz=z;cs=cos(a);sn=sin(a)}
function point(x,y,z,u=0,v=0){
 const px=ox+x*cs+z*sn,py=oy+y,pz=oz+z*cs-x*sn;
 if(!dynamic)return {px,py,pz,u,v,lit:1,nx:0,ny:0,nz:0,hasN:false,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 const id=pointIndex++;
 let p=vertexPool[id];
 if(!p)return vertexPool[id]={px,py,pz,u,v,lit:1,nx:0,ny:0,nz:0,hasN:false,x:0,y:0,q:0,cx:0,cy:0,d:0,id:-1};
 p.px=px;p.py=py;p.pz=pz;p.u=u;p.v=v;p.lit=1;p.hasN=false;p.id=-1;return p
}
function nrm(p,lx,ly,lz){
 const l=hypot(lx,ly,lz)||1;lx/=l;ly/=l;lz/=l;
 p.nx=lx*cs+lz*sn;p.ny=ly;p.nz=lz*cs-lx*sn;p.hasN=true;return p
}
function tri(a,b,c,color,mat='',k=1){
 if(!dynamic){batch.push({a,b,c,color,mat,k});return}
 if(graphics){graphics.submit(a,b,c,color,mat,k);return}
 const i=faceIndex++;
 let t=facePool[i];
 if(!t)t=facePool[i]={a,b,c,color,mat,k};
 else{t.a=a;t.b=b;t.c=c;t.color=color;t.mat=mat;t.k=k}
 batch.push(t)
}
function quad(a,b,c,d,col,mat='',k=1){tri(a,b,c,col,mat,k);tri(a,c,d,col,mat,k)}
function panel(a,b,c,d,mat,k=1,col=0xffffff){
 quad(point(a[0],a[1],a[2],0,0),point(b[0],b[1],b[2],1,0),point(c[0],c[1],c[2],1,1),point(d[0],d[1],d[2],0,1),col,mat,k)
}
function wall(x,y,z,w,h,mat,k=1){panel([x-w/2,y+h,z],[x+w/2,y+h,z],[x+w/2,y,z],[x-w/2,y,z],mat,k)}
function floorTile(x,y,z,w,d,mat,k=1){panel([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],mat,k)}
function box(x,y,z,w,h,d,col){
 const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2,f=z+d/2,n=z-d/2;
 const a=point(l,t,n),v=point(r,t,n),c=point(r,b,n),e=point(l,b,n),g=point(l,t,f),j=point(r,t,f),p=point(r,b,f),s=point(l,b,f);
 const lightZ=sn*.32-cs*.19,lightX=cs*.32+sn*.19;
 quad(a,v,c,e,col,'',.79-lightZ);quad(g,j,p,s,col,'',.79+lightZ);
 quad(a,g,s,e,col,'',.79-lightX);quad(v,j,p,c,col,'',.79+lightX);
 quad(a,v,j,g,col,'',1.15);quad(e,c,p,s,col,'',.54)
}
function pole(x,y,z,r,h,c){box(x,y+h/2,z,r,h,r,c)}
function rod(a,b,r,col,n=5,r2=r){
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=hypot(dx,dy,dz)||1;
 dx/=len;dy/=len;dz/=len;
 const s=hypot(dx,dy),ax=s?dy/s:1,ay=s?-dx/s:0,bx=-dz*ay,by=dz*ax,bz=dx*ay-dy*ax;
 let lastA,lastB;
 for(let i=0;i<=n;i++){
  const t=i*TAU/n,u=cos(t),v=sin(t),xx=u*ax+v*bx,yy=u*ay+v*by,zz=v*bz;
  const p=point(a[0]+xx*r,a[1]+yy*r,a[2]+zz*r),q=point(b[0]+xx*r2,b[1]+yy*r2,b[2]+zz*r2);
  if(i)quad(lastA,lastB,q,p,col,'',.81+.25*xx+.18*yy-.11*zz);
  lastA=p;lastB=q
 }
}
function group(x,y,z,r,fn,a=0,far=120){
 origin(x,y,z,a);batch=[];fn();batches.push({x,y,z,r,far,faces:batch});batch=[];origin()
}
function visible(x,y,z,r,far=111){
 x-=camera.x;z-=camera.z;y-=camera.y;
 const f=x*sy+z*cy,d=f*cp-y*sp;
 return d>-r&&d<far+r&&abs(x*cy-z*sy)<r*1.65+max(X,W-X)*d/F&&abs(y*cp+f*sp)<r*1.6+max(Y,H-Y)*d/F
}
function transform(p){
 let x=p.px-camera.x,y=p.py-camera.y,z=p.pz-camera.z;
 const f=x*sy+z*cy;
 p.cx=x*cy-z*sy;p.cy=y*cp+f*sp;p.d=f*cp-y*sp;
 p.q=1/p.d;p.x=X+F*p.cx*p.q;p.y=Y-F*p.cy*p.q;
 p.id=pass
}
function draw(faces){
 if(graphics){if(faces.length)graphics.staticMesh(faces);return}
 for(let i=0;i<faces.length;i++){
  const t=faces[i],a=t.a,b=t.b,c=t.c;
  if(a.id!==pass)transform(a);if(b.id!==pass)transform(b);if(c.id!==pass)transform(c);
  if(a.d<near||b.d<near||c.d<near)clipped(a,b,c,t.color,t.mat,t.k);
  else raster(a,b,c,t.color,t.mat,t.k)
 }
}
function flush(){if(!graphics)draw(batch);batch.length=0;pointIndex=faceIndex=0;origin()}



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


const scale=.32,side=44,halfWidth=[1.02,2.03,3.18,4.36,5.27];
const sites={},sectors={},hints={},navNodes={},grid=new Map(),cache=new Map(),U=vadData.nodes,countV=U.length/2;
const heads=new Int32Array(countV).fill(-1),rankV=new Uint8Array(countV),links=[],from=[],to=[],ranks=[],packed=[],landforms=[];
const ix=i=>U[i*2]*scale,iz=i=>U[i*2+1]*scale;
const markId=(a,b)=>a*1024+b;
function cell(a,b){
 const k=markId(a,b);if(!grid.has(k))grid.set(k,{a,b,edges:[],plots:[],forms:[]});return grid.get(k)
}
function linkRoad(a,b,r){
 from.push(a);to.push(b);ranks.push(r);links.push(heads[a]);heads[a]=to.length-1;rankV[a]=max(rankV[a],r)
}
function around(x,z,n,handler){
 const a=floor(x/side),b=floor(z/side);
 for(let p=a-n;p<=a+n;p++)for(let q=b-n;q<=b+n;q++){
  const g=grid.get(markId(p,q));if(g)handler(g)
 }
}
function street(){
 for(const way of vadData.ways){
  const r=way[0];
  for(let j=2;j<way.length;j++){
   let a=way[j-1],b=way[j];if(a===b)continue;
   const k=to.length;linkRoad(a,b,r);linkRoad(b,a,r);
   cell(floor((ix(a)+ix(b))/2/side),floor((iz(a)+iz(b))/2/side)).edges.push(k)
  }
 }
 const buildings=vadData.buildings;
 for(let i=0;i<buildings.length;i+=5){
  const x=buildings[i]*scale,z=buildings[i+1]*scale;
  cell(floor(x/side),floor(z/side)).plots.push([x,z,buildings[i+2]*scale,buildings[i+3]*scale,buildings[i+4]/100])
 }
 for(let f of vadData.areas){
  let x1=1e6,z1=1e6,x2=-1e6,z2=-1e6;
  for(let i=1;i<f.length;i+=2){
   f[i]*=scale;f[i+1]*=scale;
   x1=min(x1,f[i]);x2=max(x2,f[i]);z1=min(z1,f[i+1]);z2=max(z2,f[i+1])
  }
  landforms.push(f);
  for(let a=floor(x1/side);a<=floor(x2/side);a++)for(let b=floor(z1/side);b<=floor(z2/side);b++)cell(a,b).forms.push(f)
 }
 const Q=new Int32Array(countV),seen=new Uint8Array(countV);
 let biggest=0;
 for(let i=0;i<countV;i++){
  if(seen[i])continue;
  Q[0]=i;seen[i]=1;let end=1;
  for(let j=0;j<end;j++)for(let e=heads[Q[j]];e>=0;e=links[e])if(!seen[to[e]]){seen[to[e]]=1;Q[end++]=to[e]}
  if(end>biggest){biggest=end;packed.length=0;for(let j=0;j<end;j++)packed.push(Q[j])}
 }
 for(const [k,[n,x,z]] of Object.entries(areas)){
  let node=closestNode(x*scale,z*scale,k==='home'?3:1,k==='home'?64:3);
  navNodes[k]=node;
  let link=heads[node];for(let e=link;e>=0;e=links[e])if(ranks[e]>ranks[link]||ranks[e]===ranks[link]&&distNode(node,to[e])>distNode(node,to[link]))link=e;
  const a=atan2(ix(to[link])-ix(node),iz(to[link])-iz(node));
  sites[k]=[ix(node),iz(node),a];sectors[k]=n;
  label('spot'+k,n,'#12534c');
 }
 for(let [k,n] of Object.entries(locals)){
  const [x,z,a]=sites[n[1]],b=['r','m','b','p'].includes(k)?-1.55:1.55;
  hints[k]=[x+sin(a)*2.54+cos(a)*b,z+cos(a)*2.54-sin(a)*b]
 }
 for(let key of ['cha','market']){
  const [x,z,a]=sites[key];stall(x+sin(a)*4.36,z+cos(a)*4.36,a,key==='cha'?9:10)
 }
 if(typeof landmarkPalace==='function')landmarkPalace(...sites.palace);
 if(typeof landmarkMandvi==='function')landmarkMandvi(...sites.mandvi);
 if(typeof landmarkLake==='function')landmarkLake(...sites.lake);
 if(typeof landmarkKirti==='function')landmarkKirti(...sites.kirti);
 if(typeof landmarkGate==='function'){
  landmarkGate(...sites.garden,'garden');
  landmarkGate(...sites.station,'station');
  landmarkGate(...sites.msu,'msu');
 }
 pickup=sites.market.slice(0,2);destination=sites.manjal.slice(0,2);
}
function distNode(a,b){return hypot(ix(a)-ix(b),iz(a)-iz(b))}
function closestNode(x,z,want=1,weight=3){
 let best=Infinity,id=0;
 for(let n of packed){
  const dx=ix(n)-x,dz=iz(n)-z,err=dx*dx+dz*dz+max(0,want-rankV[n])*weight*weight;
  if(err<best){id=n;best=err}
 }
 return id
}
function district(x,z,except=''){
 let best=1e9,id='home';
 for(const [k,[a,b]] of Object.entries(sites))if(k!==except){
  const d=(a-x)**2+(b-z)**2;if(d<best){best=d;id=k}
 }
 return id
}
function hash2(x,z){let h=Math.imul(x|0,1597334677)^Math.imul(z|0,3812015801);h=Math.imul(h^(h>>>15),0x85ebca6b);return ((h^(h>>>13))>>>0)/4294967296}
function region(g,forms,map=false){
 g.lineCap='round';g.lineJoin='round';
 for(let f of forms){
  const i=f[0];g.beginPath();g.moveTo(f[1],f[2]);for(let j=3;j<f.length;j+=2)g.lineTo(f[j],f[j+1]);
  let c=i===0?(map?'#547864':'#688053'):i===4?'#5f5242':i===5?'#484952':'#32869c';
  if(i<=1){g.fillStyle=c;g.fill()}else{g.lineWidth=[0,0,7.3,2,1.06,12][i];g.strokeStyle=c;g.stroke()}
 }
}
function roadPath(g,edges,r){
 g.beginPath();for(let j=0;j<edges.length;j++){
  let e=edges[j];if(ranks[e]!==r)continue;
  g.moveTo(ix(from[e]),iz(from[e]));g.lineTo(ix(to[e]),iz(to[e]))
 }
}
let destNodeSet=null;
function isMajorJunction(v){
 if(destNodeSet.has(v))return true;
 let deg=0,r2=0,r3=0;
 for(let l=heads[v];l>=0;l=links[l]){deg++;if(ranks[l]>=2)r2++;if(ranks[l]>=3)r3++}
 return deg>=3&&r2>=2&&r3>=1
}
function drawCrosswalks(g,edges){
 if(!destNodeSet)destNodeSet=new Set(Object.values(navNodes));
 const drawAt=(vx,vz,ux,uz,hw)=>{
  const px=-uz,pz=ux,sx=vx+ux*.2,sz=vz+uz*.2;
  g.fillStyle='#ede5d2cf';
  for(let off=-(hw-.55);off<=hw-.55;off+=.72){
   const cx=sx+px*off,cz=sz+pz*off;
   g.beginPath();
   g.moveTo(cx-px*.17-ux*.85,cz-pz*.17-uz*.85);
   g.lineTo(cx+px*.17-ux*.85,cz+pz*.17-uz*.85);
   g.lineTo(cx+px*.17+ux*.85,cz+pz*.17+uz*.85);
   g.lineTo(cx-px*.17+ux*.85,cz-pz*.17+uz*.85);
   g.closePath();g.fill()
  }
  g.strokeStyle='#f2e9d6bb';g.lineWidth=.2;
  g.beginPath();g.moveTo(sx+ux*1.35-px*(hw-.25),sz+uz*1.35-pz*(hw-.25));
  g.lineTo(sx+ux*1.35+px*(hw-.25),sz+uz*1.35+pz*(hw-.25));g.stroke()
 };
 for(let j=0;j<edges.length;j++){
  const e=edges[j];if(ranks[e]<1)continue;
  const a=from[e],b=to[e],ax=ix(a),az=iz(a),dx=ix(b)-ax,dz=iz(b)-az,len=hypot(dx,dz);
  if(len<6)continue;
  const ux=dx/len,uz=dz/len,hw=halfWidth[ranks[e]];
  const qualA=(ranks[e]>=2||destNodeSet.has(a))&&isMajorJunction(a);
  const qualB=(ranks[e]>=2||destNodeSet.has(b))&&isMajorJunction(b);
  const offA=halfWidth[rankV[a]]+1.85,offB=halfWidth[rankV[b]]+1.85;
  if(qualA&&len>offA+(qualB?offB+3.5:3))drawAt(ax+ux*offA,az+uz*offA,ux,uz,hw);
  if(qualB&&len>offB+(qualA?offA+3.5:3))drawAt(ax+dx-ux*offB,az+dz-uz*offB,-ux,-uz,hw)
 }
}
function roadNet(g,edges,map=false,mag=1){
 g.lineJoin=g.lineCap='round';
 const low=map?(mag<.08?2:mag<.16?1:0):0;
 if(!map)for(let r=low;r<5;r++){roadPath(g,edges,r);g.strokeStyle='#c1b398';g.lineWidth=halfWidth[r]*2+2.92;g.stroke()}
 for(let r=low;r<5;r++){
  roadPath(g,edges,r);g.lineWidth=map?max((r>=2?1.35:.76)/mag,halfWidth[r]*1.9):halfWidth[r]*2;
  g.strokeStyle=map?['#626f72','#7a8988','#b8bdb0','#e4e1ce','#f2d284'][r]:r===0?'#9d8b72':'#535256';g.stroke()
 }
 if(!map){
  g.setLineDash([1.75,2.05]);g.strokeStyle='#f2e9d6c2';g.lineWidth=.14;
  for(let r=2;r<5;r++){roadPath(g,edges,r);g.stroke()}
  g.setLineDash([]);
  drawCrosswalks(g,edges)
 }
}
const signs=[-1,1],facList=['apt','facade1','facade2'],roofPCols=[0xead7b7,0xe4c7a0,0xd8c3a5,0xdfc8aa],skyTopCols=[0x6d7074,0x857869,0x5f6870,0x7c7469],bandCols=[0xffad16,0xc53343,0x008c85,0xffdc63];
const lampDists=new Float64Array(16),lampTemp=new Array(16);
function paintLand(a,b){
 const k=markId(a,b);
 if(cache.has(k)){const item=cache.get(k);cache.delete(k);cache.set(k,item);return item}
 const x=a*side,z=b*side,edges=[],forms=new Set(),obstacles=[],foliage=[],fixtures=[];
 around(x+1,z+1,1,cell=>{edges.push(...cell.edges);cell.forms.forEach(f=>forms.add(f))});
 const width=graphics?512:320,pp=width/side,name='tile:'+k;
 const ground=sheet(width,width,g=>{
  g.fillStyle=abs(x)<2020&&abs(z)<2050?'#ac9e7d':'#909065';g.fillRect(0,0,width,width);
  g.save();g.scale(pp,-pp);g.translate(-x,-z-side);region(g,forms);roadNet(g,edges);
  g.restore();g.globalAlpha=.33;g.globalCompositeOperation='overlay';
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)g.drawImage(media.road,i*256,j*256,256,256);
  g.globalCompositeOperation='source-over';g.globalAlpha=1
 });
 const bits=ground.getContext('2d').getImageData(0,0,width,width).data;
 function allowed(u,v,r){
  const pixel=4*(clamp(floor((z+side-v)*pp),0,width-1)*width+clamp(floor((u-x)*pp),0,width-1));
  if(bits[pixel+2]>bits[pixel]+15||bits[pixel+1]>bits[pixel]+16)return false;
  if(typeof wallList!=='undefined'){
   const pad=r+.6;
   for(let wi=0;wi<wallList.length;wi++){
    const wl=wallList[wi];
    if(u+pad>wl[0]&&u-pad<wl[1]&&v+pad>wl[2]&&v-pad<wl[3])return false
   }
  }
  const minSite=(r+5.2)*(r+5.2);
  for(const sk in sites){
   const s=sites[sk],dx=u-s[0],dz=v-s[1];
   if(dx*dx+dz*dz<minSite)return false
  }
  const minHint=(r+2.4)*(r+2.4);
  for(const hk in hints){
   const h=hints[hk],dx=u-h[0],dz=v-h[1];
   if(dx*dx+dz*dz<minHint)return false
  }
  for(let ei=0;ei<edges.length;ei++){
   const e=edges[ei],p=from[e],q=to[e],dx=ix(q)-ix(p),dz=iz(q)-iz(p),tx=u-ix(p),tz=v-iz(p);
   const t=clamp((dx*tx+dz*tz)/(dx*dx+dz*dz||1),0,1);
   if((tx-dx*t)**2+(tz-dz*t)**2<(r+halfWidth[ranks[e]]+.74)**2)return false
  }
  for(let wi=0;wi<obstacles.length;wi++){const w=obstacles[wi];if((w.u-u)**2+(w.v-v)**2<(r+w.r+.26)**2)return false}
  return true
 }
 const shadows=ground.getContext('2d');shadows.save();shadows.scale(pp,-pp);shadows.translate(-x,-z-side);
 function house(u,v,w,d,angle,n){
  const r=hypot(w,d)*.48;
  if(!allowed(u,v,r))return;
  let h=(n>.83?4:1+floor(n*3))*3.13+.75;
  obstacles.push({u,v,r,w,d,angle,h,n});
  shadows.fillStyle='#322a343c';shadows.fillRect(u-r*1.42,v-r*.56,r*2.25,r*1.7)
 }
 for(let [u,v,w,d,angle] of grid.get(k)?.plots||[]){
  house(u,v,clamp(w,2.9,17),clamp(d,2.9,15),angle,hash2(u*10,v*10))
 }
 for(let e of edges){
  let i=from[e],j=to[e],dx=ix(j)-ix(i),dz=iz(j)-iz(i),len=hypot(dx,dz);
  if(len<1.35||!ranks[e])continue;
  let ang=atan2(dx,dz),s=sin(ang),c=cos(ang);
  for(let si=0;si<2;si++){
   const sign=signs[si];
   let midX=(ix(i)+ix(j))/2,midZ=(iz(i)+iz(j))/2;
   const n=hash2(e,sign*1143),n2=hash2(6501,e+sign),w=6+n2*6,d=4.1+n*3.8;
   const road=halfWidth[ranks[e]],offset=sign*(road+hypot(w,d)*.52+1.25);
   const u=midX+c*offset,v=midZ-s*offset;
   if(floor(u/side)===a&&floor(v/side)===b&&n2>.028&&ranks[e]!==4)house(u,v,w,d,ang+PI/2,n);
   const R=sign*(road+1.17),tx=midX+c*R,tz=midZ-s*R;
   if(floor(tx/side)!==a||floor(tz/side)!==b)continue;
   if(n<.36&&allowed(tx,tz,.1)){
    foliage.push([tx,tz,7+4*n2]);shadows.fillStyle='#18203141';shadows.beginPath();shadows.ellipse(tx-1.45,tz+.9,3.29,1.94,-.36,0,TAU);shadows.fill()
   }else if(n>.78&&ranks[e]>=2&&allowed(tx,tz,.08))fixtures.push([tx,tz,ang,sign])
  }
 }
 shadows.restore();tex(name,ground,5);
 const waterTris=tileWater(x,z,k);
 const tile={name,x,z,obstacles,foliage,fixtures,edges,waterTris};
 cache.set(k,tile);if(cache.size>54){let id=cache.keys().next().value;if(typeof graphics!=="undefined"&&graphics)graphics.remove(cache.get(id).name);delete textures[cache.get(id).name];cache.delete(id)}
 return tile
}
let localTiles=[],tileAt=null;
let queue=[],scheduled=false,radarCache=null;
const streetLamps=[],waterTris=new WeakMap();
function triangulateWater(f){
 if(waterTris.has(f))return waterTris.get(f);
 const pts=[];
 for(let i=1;i<f.length;i+=2){
  const x=f[i],z=f[i+1];
  if(!pts.length||hypot(x-pts[pts.length-1][0],z-pts[pts.length-1][1])>1e-4)pts.push([x,z])
 }
 if(pts.length>1&&hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<1e-4)pts.pop();
 if(pts.length<3){waterTris.set(f,[]);return []}
 let area=0;
 for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];area+=p[0]*q[1]-q[0]*p[1]}
 if(area<0)pts.reverse();
 const idx=pts.map((_,i)=>i),tris=[];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const inTri=(p,a,b,c)=>cross(a,b,p)>=-1e-9&&cross(b,c,p)>=-1e-9&&cross(c,a,p)>=-1e-9;
 let guard=0;
 while(idx.length>3&&guard++<5000){
  let clipped=false;
  for(let i=0;i<idx.length;i++){
   const i0=idx[(i-1+idx.length)%idx.length],i1=idx[i],i2=idx[(i+1)%idx.length];
   const a=pts[i0],b=pts[i1],c=pts[i2];
   if(cross(a,b,c)<=1e-9)continue;
   let empty=true;
   for(let j=0;j<idx.length;j++){const k=idx[j];if(k!==i0&&k!==i1&&k!==i2&&inTri(pts[k],a,b,c)){empty=false;break}}
   if(empty){tris.push([a[0],a[1],b[0],b[1],c[0],c[1]]);idx.splice(i,1);clipped=true;break}
  }
  if(!clipped){
   for(let i=0;i<idx.length;i++){
    const i0=idx[(i-1+idx.length)%idx.length],i1=idx[i],i2=idx[(i+1)%idx.length];
    if(abs(cross(pts[i0],pts[i1],pts[i2]))<=1e-9){idx.splice(i,1);clipped=true;break}
   }
   if(!clipped)break
  }
 }
 if(idx.length===3){const a=pts[idx[0]],b=pts[idx[1]],c=pts[idx[2]];if(abs(cross(a,b,c))>1e-9)tris.push([a[0],a[1],b[0],b[1],c[0],c[1]])}
 waterTris.set(f,tris);return tris
}
function clipPolyBox(poly,x0,x1,z0,z1){
 const planes=[
  [p=>p[0]>=x0,(a,b)=>[x0,a[1]+(b[1]-a[1])*(x0-a[0])/(b[0]-a[0])]],
  [p=>p[0]<=x1,(a,b)=>[x1,a[1]+(b[1]-a[1])*(x1-a[0])/(b[0]-a[0])]],
  [p=>p[1]>=z0,(a,b)=>[a[0]+(b[0]-a[0])*(z0-a[1])/(b[1]-a[1]),z0]],
  [p=>p[1]<=z1,(a,b)=>[a[0]+(b[0]-a[0])*(z1-a[1])/(b[1]-a[1]),z1]]
 ];
 let out=poly;
 for(const [insideBox,inter] of planes){
  if(!out.length)return out;
  const nxt=[];
  let s=out[out.length-1],sIn=insideBox(s);
  for(const e of out){
   const eIn=insideBox(e);
   if(eIn){if(!sIn)nxt.push(inter(s,e));nxt.push(e)}
   else if(sIn)nxt.push(inter(s,e));
   s=e;sIn=eIn
  }
  out=nxt
 }
 return out
}
function tileWater(tileX,tileZ,k){
 const forms=grid.get(k)?.forms;
 if(!forms)return null;
 let hasLake=false;
 for(let i=0;i<forms.length;i++)if(forms[i][0]===1){hasLake=true;break}
 if(!hasLake)return null;
 const out=[];
 for(let qo=0;qo<2;qo++)for(let ro=0;ro<2;ro++){
  const qx=tileX+qo*22,qz=tileZ+ro*22,qxIdx=Math.round(qx/22),qzIdx=Math.round(qz/22);
  const flipX=qxIdx&1,flipZ=qzIdx&1;
  for(let fi=0;fi<forms.length;fi++){
   const f=forms[fi];if(f[0]!==1)continue;
   const tris=triangulateWater(f);
   for(let ti=0;ti<tris.length;ti++){
    const t=tris[ti];
    if(max(t[0],t[2],t[4])<qx||min(t[0],t[2],t[4])>qx+22||max(t[1],t[3],t[5])<qz||min(t[1],t[3],t[5])>qz+22)continue;
    const poly=clipPolyBox([[t[0],t[1]],[t[2],t[3]],[t[4],t[5]]],qx,qx+22,qz,qz+22);
    if(poly.length<3)continue;
    const p0=poly[0];
    let u0=clamp((p0[0]-qx)/22,0,1),v0=clamp((p0[1]-qz)/22,0,1);
    if(flipX)u0=1-u0;if(flipZ)v0=1-v0;
    u0=.04+.92*u0;v0=.04+.92*v0;
    for(let kIdx=1;kIdx<poly.length-1;kIdx++){
     const p1=poly[kIdx],p2=poly[kIdx+1];
     let u1=clamp((p1[0]-qx)/22,0,1),v1=clamp((p1[1]-qz)/22,0,1);
     if(flipX)u1=1-u1;if(flipZ)v1=1-v1;
     let u2=clamp((p2[0]-qx)/22,0,1),v2=clamp((p2[1]-qz)/22,0,1);
     if(flipX)u2=1-u2;if(flipZ)v2=1-v2;
     out.push(p0[0],p0[1],u0,v0,p1[0],p1[1],.04+.92*u1,.04+.92*v1,p2[0],p2[1],.04+.92*u2,.04+.92*v2)
    }
   }
  }
 }
 return out.length?new Float32Array(out):null
}
function prepareNeighbourhood(x,z){
 const a=floor(x/side),b=floor(z/side);
 queue=[];
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const key=markId(a+i,b+j);
  if(!cache.has(key))queue.push([a+i,b+j,i*i+j*j])
 }
 queue.sort((a,b)=>a[2]-b[2]);
 if(!scheduled)nextTile()
}
function nextTile(){
 if(!queue.length){scheduled=false;return}
 scheduled=true;
 const idle=window.requestIdleCallback||((fn)=>setTimeout(fn,20));
 idle(()=>{
  if(document.hidden){scheduled=false;return}
  const item=queue.shift();
  if(item&&!cache.has(markId(item[0],item[1])))paintLand(item[0],item[1]);
  nextTile()
 },{timeout:120})
}
function refreshLand(){
 const a=floor(player.x/side),b=floor(player.z/side);
 if(markId(a,b)===tileAt)return;
 tileAt=markId(a,b);radarCache=null;localTiles=[];trees.length=0;posts.length=0;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  const obj=paintLand(a+i,b+j);localTiles.push(obj);trees.push(...obj.foliage);
  for(let [x,z,ang,s] of obj.fixtures)posts.push([x-s*.97*cos(ang),5.08,z+s*.97*sin(ang)])
 }
 prepareNeighbourhood(player.x,player.z)
}
function worldBlocked(x,z,r,cam=false){
 if(abs(x)>4540-r||abs(z)>4930-r)return true;
 for(let row of localTiles){
  if(x<row.x-12||x>row.x+56||z<row.z-12||z>row.z+56)continue;
  if(!cam)for(let [u,v] of row.foliage)if((x-u)**2+(z-v)**2<(.155+r)**2)return true;
  for(let h of row.obstacles){
   const dx=x-h.u,dz=z-h.v;if(abs(dx)>13||abs(dz)>13)continue;
   const c=cos(h.angle),s=sin(h.angle);if(abs(c*dx-s*dz)<h.w/2+r&&abs(s*dx+c*dz)<h.d/2+r)return true
  }
 }
 for(let [a,b,c,d] of wallList)if(x>a-r&&x<b+r&&z>c-r&&z<d+r)return true;
 return false
}
function waterPoint(x,z,u,v,tNow){
 const p=point(x,.035,z,clamp(u+.02*sin(tNow*1.3+z*.24),.002,.998),clamp(v+.02*cos(tNow*1.1+x*.24),.002,.998));
 p.lit=.92+.14*sin(tNow*2.3+x*.35+z*.28);
 return p
}
function districtScene(){
 refreshLand();skyline();
 streetLamps.length=0;
 if(!inside&&posts.length){
  let count=0,maxD=3600,maxI=0;
  const cx=camera.x,cz=camera.z;
  for(let i=0;i<posts.length;i++){
   const p=posts[i],dx=p[0]-cx,dz=p[2]-cz,dd=dx*dx+dz*dz;
   if(dd>=maxD)continue;
   if(count<16){
    lampDists[count]=dd;lampTemp[count]=p;
    if(count===0||dd>lampDists[maxI])maxI=count;
    count++;if(count===16)maxD=lampDists[maxI]
   }else{
    lampDists[maxI]=dd;lampTemp[maxI]=p;
    maxI=0;for(let k=1;k<16;k++)if(lampDists[k]>lampDists[maxI])maxI=k;
    maxD=lampDists[maxI]
   }
  }
  for(let i=1;i<count;i++){
   const d=lampDists[i],p=lampTemp[i];let j=i-1;
   while(j>=0&&lampDists[j]>d){lampDists[j+1]=lampDists[j];lampTemp[j+1]=lampTemp[j];j--}
   lampDists[j+1]=d;lampTemp[j+1]=p
  }
  for(let i=0;i<count;i++)streetLamps.push(lampTemp[i])
 }
 origin();
 const isGfx=typeof graphics!=='undefined'&&graphics;
 const hasTex=typeof textures!=='undefined';
 const hasWater=isGfx||(hasTex&&textures.water);
 const hasF1=isGfx||(hasTex&&textures.facade1);
 const hasF2=isGfx||(hasTex&&textures.facade2);
 const tNow=typeof clock!=='undefined'?clock:0;
 for(let ti=0;ti<localTiles.length;ti++){
  const g=localTiles[ti];
  if(!visible(g.x+22,0,g.z+22,33,122))continue;
  floorTile(g.x+22,0,g.z+22,44.018,44.018,g.name);
  if(!inside&&hasWater&&g.waterTris){
   const dx=g.x+22-camera.x,dz=g.z+22-camera.z;
   if(dx*dx+dz*dz<11025){
    const wt=g.waterTris;
    for(let i=0,n=wt.length;i<n;i+=12){
     tri(waterPoint(wt[i],wt[i+1],wt[i+2],wt[i+3],tNow),waterPoint(wt[i+4],wt[i+5],wt[i+6],wt[i+7],tNow),waterPoint(wt[i+8],wt[i+9],wt[i+10],wt[i+11],tNow),0xffffff,'water',1)
    }
   }
  }
 }
 flush();
 for(let ti=0;ti<localTiles.length;ti++){
  const g=localTiles[ti],obs=g.obstacles,fix=g.fixtures;
  for(let hi=0;hi<obs.length;hi++){
   const h=obs[hi],{u,v,w,d,angle:a,h:high,n}=h;
   if(!visible(u,high*.5,v,h.r+high*.5,95))continue;
   origin(u,0,v,a);
   const dx=camera.x-u,dz=camera.z-v,C=cos(a),T=sin(a);
   const x=dx*C-dz*T,z=dz*C+dx*T;
   // Hide the occluding facade while the camera backs through a tight corner.
   if(abs(dx)<24&&abs(dz)<24){
    const px=(player.x-u)*C-(player.z-v)*T,pz=(player.z-v)*C+(player.x-u)*T;
    const tx=(px-x)||1e-8,tz=(pz-z)||1e-8;
    const l=(-w/2-.13-x)/tx,r=(w/2+.13-x)/tx,b=(-d/2-.13-z)/tz,f=(d/2+.13-z)/tz;
    if(max(0,min(l,r),min(b,f))<min(1,max(l,r),max(b,f)))continue
   }
   const col=floor(n*8),distSq=dx*dx+dz*dz,fIdx=col%3;
   const facMat=fIdx===1?(hasF1?'facade1':'apt'):fIdx===2?(hasF2?'facade2':'apt'):'apt';
   if(abs(z)>d/2){
    const flip=z>0?1:-1;
    wall(0,0,d/2*flip,w,high,facMat,.84+n*.22);
    if(w>5&&distSq<1936){
     wall(0,2.36,(d/2+.026)*flip,-flip*min(w*.91,5.76),.85,'shop'+col);
     box(0,2.28,(d/2+.28)*flip,w*.95,.12,.67,stallColors[col%4]);
     for(let j=-3;j<=3;j++)box(j*w*.134,2.18,(d/2+.6)*flip,w*.134,.21,.054,j%2?cream:stallColors[col%4])
    }
   }
   if(abs(x)>w/2){
    origin(u,0,v,a+PI/2);
    wall(0,0,w/2*(x>0?1:-1),d,high,facMat,.64+n*.2)
   }
   if(distSq<1764){
    origin(u,0,v,a);box(0,high,0,w+.17,.23,d+.17,0xe8d4b2);
    const roofY=high+.115,pCol=roofPCols[col%4];
    for(let si=0;si<2;si++){
     const s=signs[si];
     box(0,roofY+.33,s*(d/2-.01),w+.14,.66,.15,pCol);
     box(s*(w/2-.01),roofY+.33,0,.15,.66,d+.14,pCol)
    }
    const sx=(n>.5?-1:1)*min(w*.22,1.3),sz=(col%2?-1:1)*min(d*.22,1.1),sw=min(2,w*.4),sd=min(1.9,d*.4);
    box(sx,roofY+1,sz,sw,2,sd,0xd9c6a6);
    box(sx,roofY+2.05,sz,sw+.22,.13,sd+.22,0x72594a);
    box(sx,roofY+.9,sz+(sz>0?-sd/2-.02:sd/2+.02),min(.8,sw*.44),1.55,.05,0x4b382c);
    const tankCol=col%2?0x1f252c:0x165387,onStair=col%3===0,tx=onStair?sx:-sx*.65,tz=onStair?sz:-sz*.65,ty=onStair?roofY+2.11:roofY;
    if(!onStair)box(tx,ty+.18,tz,.9,.36,.9,0x8e8679);
    const baseT=onStair?ty:ty+.36;
    if(typeof oval==='function')oval(tx,baseT+.48,tz,.44,.5,.44,tankCol,10);
    else pole(tx,baseT,tz,.78,.95,tankCol);
    pole(tx,baseT+.94,tz,.26,.11,0x14181e);
    if(w>4.2&&d>4.2){
     const ax=sx*.82,az=-sz*.72;
     box(ax,roofY+.31,az,.78,.58,.42,0xd8ddd8);
     pole(ax+.14,roofY+.16,az+.22,.28,.28,0x2b3137)
    }
    const zSign=z>0?1:-1;
    for(let si=0;si<2;si++)box(signs[si]*(w*.5-.09),high*.5,(d/2+.01)*zSign,.165,high,.14,0xf6dfb8)
   }
  }
  for(let fi=0;fi<fix.length;fi++){
   const [x,z,a,s]=fix[fi];
   if(visible(x,2.4,z,3,45)&&!inTheWay(x,z,.48)){
    origin(x,0,z,a);pole(0,0,0,.113,5.2,steel);box(-s*.65,5.16,0,1.4,.12,.24,steel);box(-s*.97,5.08,0,.78,.07,.22,cream)
   }
  }
 }
 for(const key in sites){
  const [x,z,a]=sites[key];
  if(!visible(x,2,z,10,85))continue;
  const h=halfWidth[rankV[navNodes[key]]]+1.27;
  origin(x-cos(a)*h,0,z+sin(a)*h,a);
  pole(0,0,0,.11,3.92,steel);wall(0,3.34,-.08,4.69,1.04,'spot'+key);
  const dx=player.x-x,dz=player.z-z;
  if(dx*dx+dz*dz<2916){
   for(let i=-8;i<8;i++){
    const u=h*i/8,y=5.06+abs(i)*.095;
    tri(point(u,y,0),point(u+h/8,y,0),point(u+h/16,y-.52,.07),bandCols[(i+8)%4])
   }
  }
 }
 flush();
 for(let i=0;i<flatIndex;i++){const g=batches[i];if(visible(g.x,g.y,g.z,g.r,g.far)&&!inTheWay(g.x,g.z,1.26))draw(g.faces)}
}


function skyline(){
 // Only the distant silhouettes are camera-relative. Road geometry uses fixed map coordinates.
 const isGfx=typeof graphics!=='undefined'&&graphics,hasTex=typeof textures!=='undefined';
 const hasF1=isGfx||(hasTex&&textures.facade1),hasF2=isGfx||(hasTex&&textures.facade2);
 for(let i=0;i<54;i++){
  const a=i*TAU/54,r=144+(i%3)*7,x=camera.x+r*sin(a),z=camera.z+r*cos(a);
  const h=9+hash2(i,11)*20+(i%5===0?6:0),w=15+hash2(i,23)*8;
  if(!visible(x,h*.45,z,24,190))continue;
  const pick=facList[i%3];
  const mat=pick==='facade1'?hasF1?'facade1':'apt':pick==='facade2'?hasF2?'facade2':'apt':'apt';
  origin(x,0,z,a);
  wall(0,-3,0,w,h,mat,.78+(i%4)*.04);
  box(0,h-2.5,0,w*.32,1.9,3.6,skyTopCols[i%4]);
  if(h>22)box(w*.22,h-1.6,0,2.2,1.4,2.2,0x2a313a)
 }
 flush()
}



let route=[],routeIdx=0,autoDrive=false,routeName='',pinNode=-1,traced=0;
function shortest(start,end){
 const n=countV,best=new Float32Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),done=new Uint8Array(n),h=[];
 function push(i,cost){
  let j=h.length;h.push(null);while(j>0){let p=(j-1)>>1;if(h[p][1]<=cost)break;h[j]=h[p];j=p}h[j]=[i,cost]
 }
 push(start,0);best[start]=0;
 while(h.length){
  const [v]=h[0],last=h.pop();
  if(h.length){let k=0;while(2*k+1<h.length){let j=k*2+1;if(j+1<h.length&&h[j+1][1]<h[j][1])j++;if(last[1]<=h[j][1])break;h[k]=h[j];k=j}h[k]=last}
  if(done[v])continue;done[v]=1;if(v===end)break;
  for(let e=heads[v];e>=0;e=links[e]){
   const j=to[e];if(done[j])continue;
   const d=best[v]+distNode(v,j)*[2.28,1.14,1.04,1,1.1][ranks[e]];
   if(d>=best[j])continue;best[j]=d;prev[j]=v;push(j,d+distNode(j,end))
  }
 }
 const path=[];for(let k=end;k>=0;k=prev[k]){path.push(k);if(k===start)break}
 return path.reverse()
}
function clearPath(){route=[];routeIdx=0;autoDrive=false;goalSite='';pinNode=-1;$('gps').hidden=true}
function navigate(id,label,auto=false){
 route=shortest(closestNode(player.x,player.z),id);routeIdx=0;autoDrive=auto;routeName=label;traced=0;
 let sum=0;for(let i=route.length-1;i>0;i--)sum+=distNode(route[i-1],route[i]);traced=sum;
 const next=route[min(1,route.length-1)];
 yaw=atan2(ix(next)-player.x,iz(next)-player.z);player.a=yaw;
 if(auto){player.ride=true;player.speed=0}
 $('gps').hidden=false
}
function routeStep(dt){
 if(!route.length||inside)return;
 let n=route[routeIdx],dx=ix(n)-player.x,dz=iz(n)-player.z,d=hypot(dx,dz);
 while(d<(autoDrive?.65:4)&&routeIdx<route.length-1){
  let i=n;n=route[++routeIdx];traced-=distNode(i,n);dx=ix(n)-player.x;dz=iz(n)-player.z;d=hypot(dx,dz)
 }
 if(d<2.62&&routeIdx===route.length-1&&!courier){toast('Arrived at '+routeName+'!');clearPath();return}
 if(autoDrive){
  const dir=atan2(dx,dz);
  player.ride=true;player.speed=0;
  yaw=angle(yaw,dir,1-Math.exp(-dt*6));
  player.a=angle(player.a,dir,1-Math.exp(-dt*9));
  const u=min(1,dt*20.5/max(d,.0001));player.x+=dx*u;player.z+=dz*u;player.p+=dt*45
 }
}
let lastGpsText='';
function gpsHUD(){
 const gEl=$('gps');
 if(!route.length||inside){if(!gEl.hidden)gEl.hidden=true;return}
 const n=route[routeIdx],d=max(0,traced)+hypot(ix(n)-player.x,iz(n)-player.z);
 if(gEl.hidden)gEl.hidden=false;
 const txt=(autoDrive?'Stop Auto-Drive':'Auto-Drive')+' • '+(d>320?num((d/320).toFixed(1))+' km':num(Math.ceil(d/scale))+' m');
 if(txt!==lastGpsText){lastGpsText=txt;$('auto').textContent=txt}
}
function drawRoute(g,mag){
 if(!route.length)return;
 g.beginPath();g.moveTo(player.x,player.z);
 for(let j=routeIdx;j<route.length;j++){let i=route[j];g.lineTo(ix(i),iz(i))}
 g.strokeStyle='#452d27';g.lineWidth=max(6/mag,1.65);g.stroke();g.strokeStyle='#ffd02c';g.lineWidth=max(3.8/mag,1.04);g.stroke()
}
function actualRadar(g){
 const mag=player.ride?1.48:2.57;
 g.scale(mag,-mag);g.translate(-player.x,-player.z);
 if(!radarCache){
 const background=sheet(660,660,g=>{
 g.translate(330,330);g.scale(3,3);g.translate(-localTiles[12].x-22,-localTiles[12].z-22);
 let edges=[],forms=new Set();
 for(let land of localTiles){
  let gridItem=grid.get(markId(floor(land.x/side),floor(land.z/side)));
  if(gridItem){edges.push(...gridItem.edges);for(let f of gridItem.forms)forms.add(f)}
 }
 region(g,forms,true);roadNet(g,edges,true,3)
 });
 radarCache=background
 }
 g.drawImage(radarCache,localTiles[0].x,localTiles[0].z,220,220);
 drawRoute(g,mag);
 for(const k in sites){
  const s=sites[k],x=s[0],z=s[1];
  if(hypot(x-player.x,z-player.z)>110)continue;
  g.fillStyle=k===goalSite?'#ffc82e':'#13bba2';g.beginPath();g.arc(x,z,5/mag,0,TAU);g.fill()
 }
 if(goalSite&&sites[goalSite]){
  const [gx,gz]=sites[goalSite];
  if(hypot(gx-player.x,gz-player.z)<=115){
   g.strokeStyle='#ffb326';g.lineWidth=2.4/mag;g.beginPath();g.arc(gx,gz,9/mag,0,TAU);g.stroke()
  }
 }else if(pinNode>=0){
  const px=ix(pinNode),pz=iz(pinNode);
  if(hypot(px-player.x,pz-player.z)<=115){
   g.strokeStyle='#ffb326';g.lineWidth=2.4/mag;g.beginPath();g.arc(px,pz,8.5/mag,0,TAU);g.stroke();
   g.fillStyle='#ffc82e';g.beginPath();g.arc(px,pz,4.2/mag,0,TAU);g.fill()
  }
 }
 if(typeof courier!=='undefined'&&courier){
  const pKey=courier.pickupKey||'market',dKey=courier.destKey||'manjal';
  if(sites[pKey]){
   const [px,pz]=sites[pKey];
   if(hypot(px-player.x,pz-player.z)<=115){
    g.strokeStyle=courier.loaded?'#4df4bb':'#ffd02c';g.lineWidth=2.2/mag;g.beginPath();g.arc(px,pz,9.5/mag,0,TAU);g.stroke();
    g.fillStyle=courier.loaded?'#4df4bb':'#ffd02c';g.beginPath();g.arc(px,pz,4.8/mag,0,TAU);g.fill()
   }
  }
  if(sites[dKey]){
   const [dx,dz]=sites[dKey];
   if(hypot(dx-player.x,dz-player.z)<=115){
    g.strokeStyle='#ff7a2e';g.lineWidth=2.5/mag;g.beginPath();g.arc(dx,dz,(courier.loaded?10.5:8.5)/mag,0,TAU);g.stroke();
    g.fillStyle=courier.loaded?'#ff5e3a':'#ffb338';g.beginPath();g.arc(dx,dz,5/mag,0,TAU);g.fill()
   }
  }
 }
 for(const d of crowd)if(d.key){g.fillStyle='#fce08d';g.beginPath();g.arc(d.x,d.z,3/mag,0,TAU);g.fill()}
}
function openAtlas(){
 const holder=Object.entries(areas).map(([k,[n,,,l,ic]])=>row('travel:'+k,ic,n,l)).join('');
 dialog('Vadodara',`<div class="maplayout"><div class="mapview"><canvas id="atlas" aria-label="Vadodara street map"></canvas><div class="mapTools"><button id="bigger">+</button><button id="smaller">−</button><button id="here">${icon('pin')}</button></div><div class="legal"><a target="_blank" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="roads.js" download>ODbL 1.0</a></div><button id="mapride" hidden></button></div><div class="areaBar"><input id="findArea" placeholder="Search area" aria-label="Search area"><div id="listArea">${holder}</div></div></div>`,'Drag map • Click any road to set a route','atlasWin');
 const c=$('atlas'),g=c.getContext('2d');
 let w,h,mag=0,x=inside?sites.home[0]:player.x,z=inside?sites.home[1]:player.z,drag=null,labels=[],point=-1;
 const list=$('listArea');
 $('findArea').oninput=e=>{const q=e.target.value.trim().toLowerCase();for(let el of list.children)el.hidden=!el.textContent.toLowerCase().includes(q)};
 function draw(){
  const r=c.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;
  c.width=w*1.5;c.height=h*1.5;g.scale(1.5,1.5);mag=clamp(mag||min(w,h)/2210,.04,6);
  g.fillStyle='#26363b';g.fillRect(0,0,w,h);
  g.save();g.translate(w*.5,h*.5);g.scale(mag,-mag);g.translate(-x,-z);
  const edges=[],forms=new Set(),left=floor((x-w/2/mag)/side)-1,right=floor((x+w/2/mag)/side)+1,low=floor((z-h/2/mag)/side)-1,high=floor((z+h/2/mag)/side)+1;
  for(let a=max(-110,left);a<=min(110,right);a++)for(let b=max(-117,low);b<=min(117,high);b++){
   const item=grid.get(markId(a,b));if(!item)continue;
   edges.push(...item.edges);for(let f of item.forms)forms.add(f);
   if(mag>.8)for(let [u,v,bw,bd,t] of item.plots){g.save();g.translate(u,v);g.rotate(-t);g.fillStyle='#49575b';g.fillRect(-bw/2,-bd/2,bw,bd);g.restore()}
  }
  region(g,forms,true);roadNet(g,edges,true,mag);drawRoute(g,mag);g.restore();
  function pos(a,b){return [w/2+(a-x)*mag,h/2-(b-z)*mag]}
  function dot(u,v,r,col){g.beginPath();g.arc(u,v,r,0,TAU);g.fillStyle=col;g.fill();g.lineWidth=1.6;g.strokeStyle='#112633';g.stroke()}
  labels=[];g.textAlign='center';g.font='bold 14px Baroda';
  for(let [key,[a,b]]of Object.entries(sites)){
   const [u,v]=pos(a,b);if(u<0||u>w||v<0||v>h)continue;
   const label=sectors[key],l=g.measureText(label).width/2+6;
   dot(u,v,4.5,'#4df4bb');
   if(labels.some(([j,k,t])=>abs(u-j)<l+t+4&&abs(k-v)<31))continue;
   g.fillStyle='#0c1e24ef';g.beginPath();g.roundRect(u-l,v-29,l*2,21,6);g.fill();g.fillStyle='white';g.fillText(label,u,v-13);labels.push([u,v,l,key])
  }

  dot(...pos(...(inside?sites.home:[player.x,player.z])),7.5,'#ffcc32');
  if(goalSite&&sites[goalSite]){
   const [gu,gv]=pos(...sites[goalSite]);
   if(gu>=-20&&gu<=w+20&&gv>=-20&&gv<=h+20){
    g.beginPath();g.arc(gu,gv,11,0,TAU);g.lineWidth=3;g.strokeStyle='#ffb326';g.stroke();
    dot(gu,gv,5.5,'#ffcc32')
   }
  }else if(pinNode>=0){
   const [pu,pv]=pos(ix(pinNode),iz(pinNode));
   if(pu>=-20&&pu<=w+20&&pv>=-20&&pv<=h+20){
    g.beginPath();g.arc(pu,pv,10.5,0,TAU);g.lineWidth=2.8;g.strokeStyle='#ffb326';g.stroke()
   }
  }
  if(typeof courier!=='undefined'&&courier){
   const pKey=courier.pickupKey||'market',dKey=courier.destKey||'manjal';
   const drawMissionTag=(u,v,text,ringCol,dotCol,rad)=>{
    if(u<-24||u>w+24||v<-24||v>h+24)return;
    g.beginPath();g.arc(u,v,rad,0,TAU);g.lineWidth=2.8;g.strokeStyle=ringCol;g.stroke();
    dot(u,v,6,dotCol);
    const tw=g.measureText(text).width/2+7;
    g.fillStyle='#101c22f0';g.beginPath();g.roundRect(u-tw,v+10,tw*2,20,6);g.fill();
    g.lineWidth=1.2;g.strokeStyle=ringCol;g.stroke();
    g.fillStyle=ringCol;g.fillText(text,u,v+25)
   };
   if(sites[pKey]){
    const [pu,pv]=pos(...sites[pKey]);
    drawMissionTag(pu,pv,'Pickup • '+sectors[pKey],courier.loaded?'#4df4bb':'#ffd02c',courier.loaded?'#4df4bb':'#ffd02c',courier.loaded?9.5:13)
   }
   if(sites[dKey]){
    const [du,dv]=pos(...sites[dKey]);
    drawMissionTag(du,dv,'Drop • '+sectors[dKey],'#ff7a2e',courier.loaded?'#ff5e3a':'#ffb338',courier.loaded?13:10)
   }
  }
  if(point>=0)dot(...pos(ix(point),iz(point)),7,'#f77461')
 }
 function zoom(q){mag=clamp(mag*q,.04,6);draw()}
 $('bigger').onclick=()=>zoom(1.6);$('smaller').onclick=()=>zoom(1/1.6);$('here').onclick=()=>{[x,z]=inside?sites.home:[player.x,player.z];mag=1.06;draw()};
 c.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.79:1.24)};
 c.onpointerdown=e=>{drag=[e.clientX,e.clientY,x,z];c.setPointerCapture(e.pointerId)};
 let pending=0;
 c.onpointermove=e=>{
  if(!drag)return;x=clamp(drag[2]-(e.clientX-drag[0])/mag,-4520,4520);z=clamp(drag[3]+(e.clientY-drag[1])/mag,-4920,4920);
  if(!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})
 };
 c.onpointercancel=()=>drag=null;
 c.onpointerup=e=>{
  if(!drag)return;const prev=drag;drag=null;
  if(hypot(e.clientX-prev[0],e.clientY-prev[1])>6||!w||!h||!mag)return;
  const r=c.getBoundingClientRect(),u=e.clientX-r.left,v=e.clientY-r.top;
  const l=labels.find(([a,b,t])=>abs(u-a)<t+2&&v>b-30&&v<b+2);
  if(l){travel(l[3]);return}
  point=closestNode(clamp(x+(u-w/2)/mag,-4500,4500),clamp(z+(h/2-v)/mag,-4900,4900));
  $('mapride').hidden=false;$('mapride').textContent=sectors[district(ix(point),iz(point))]+' • Go Here';draw()
 };
 $('mapride').onclick=()=>{if(typeof courier!=='undefined'&&courier)return jobDetails();if(point<0)return;dismiss();if(inside)door();clearPath();pinNode=point;navigate(point,sectors[district(ix(point),iz(point))]||'Selected Spot',true)};
 requestAnimationFrame(draw)
}


function streetDirections(){
 if(!route.length)return;
 let prevX=player.x,prevZ=player.z,step=3.25;
 for(let j=routeIdx;j<route.length&&j<routeIdx+30;j++){
  const x=ix(route[j]),z=iz(route[j]),dx=x-prevX,dz=z-prevZ,seg=hypot(dx,dz);
  if(hypot(x-player.x,z-player.z)>65)break;
  if(seg>.001)while(step<seg){
   origin(prevX+dx*step/seg,.042,prevZ+dz*step/seg,atan2(dx,dz));
   for(let s=-1;s<=1;s+=2)quad(point(0,0,.51),point(.45*s,0,-.08),point(.45*s,0,-.33),point(0,0,.23),0xffd022);
   step+=5
  }
  step-=seg;prevX=x;prevZ=z
 }
 flush()
}



let flatIndex=0,restoreOutside=null;
function hitWallList(x,z,r=.55){
 if(typeof wallList==='undefined')return false;
 for(let i=0;i<wallList.length;i++){
  const w=wallList[i];
  if(x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r)return true
 }
 return false
}
const TRAFFIC_LIVE=18;
const FLEET_ROSTER=[
 {kind:'sports',color:0xc82328,bike:false},
 {kind:'suv',color:0xebeef2,bike:false},
 {kind:'auto',color:0x0f754c,bike:false},
 {kind:'sedan',color:0x1b3a63,bike:false},
 {kind:'bike',color:0x178b6e,bike:true},
 {kind:'hatch',color:0xd9482c,bike:false},
 {kind:'taxi',color:0xf4b622,bike:false},
 {kind:'suv',color:0x1a5c49,bike:false},
 {kind:'bike',color:0xb52424,bike:true},
 {kind:'pickup',color:0x4b5c6b,bike:false},
 {kind:'sedan',color:0xc7cdd4,bike:false},
 {kind:'sports',color:0x1783b0,bike:false},
 {kind:'hatch',color:0x2d5894,bike:false},
 {kind:'auto',color:0x0f754c,bike:false},
 {kind:'suv',color:0x1e2228,bike:false},
 {kind:'bike',color:0xe57e22,bike:true},
 {kind:'sedan',color:0x7d2331,bike:false},
 {kind:'pickup',color:0x8a5b38,bike:false}
];
function ensureClearParking(){
 if(!localTiles.length)return;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(!c.parked||c.x<-10000)continue;
  if(abs(c.x-player.x)>55||abs(c.z-player.z)>55)continue;
  const br=c.bike?.45:.98;
  if(!worldBlocked(c.x,c.z,br))continue;
  for(let rad=1.0;rad<=6.5;rad+=1.0){
   let moved=false;
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=c.x+sin(ang)*rad,nz=c.z+cos(ang)*rad;
    if(!worldBlocked(nx,nz,br)&&!traffic.some(t=>t!==c&&t.x>-10000&&hypot(t.x-nx,t.z-nz)<(c.bike||t.bike?2.5:4.2))){
     c.x=nx;c.z=nz;moved=true;break
    }
   }
   if(moved)break
  }
 }
}
function parkNear(key,sideOff,fwdOff,kind,color,bike=false,yawOff=0){
 const s=sites[key];if(!s)return;
 const [u,v,a]=s;
 const x=u+cos(a)*sideOff+sin(a)*fwdOff,z=v-sin(a)*sideOff+cos(a)*fwdOff;
 if(localTiles.length&&worldBlocked(x,z,bike?.55:1.15))return;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(c.x<-10000)continue;
  if(hypot(c.x-x,c.z-z)<(bike||c.bike?2.6:4.6))return
 }
 traffic.push({x,z,a:a+yawOff,color,bike,kind,parked:true,s:1,slot:fleetID++})
}
function populate(){
 for(let i=0;i<4;i++)heroes.push(body(0,0,i));
 let j=0;
 for(const [k,[hx,hz]] of Object.entries(hints)){
  let x=hx,z=hz;
  if(hitWallList(x,z,.65)||(localTiles.length&&worldBlocked(x,z,.5))){
   let placed=false;
   for(let rad=1.3;rad<=4.5&&!placed;rad+=.9){
    for(let s=0;s<8;s++){
     const ang=s*TAU/8,nx=hx+sin(ang)*rad,nz=hz+cos(ang)*rad;
     if(!hitWallList(nx,nz,.65)&&(!localTiles.length||!worldBlocked(nx,nz,.5))){x=nx;z=nz;placed=true;break}
    }
   }
   hints[k][0]=x;hints[k][1]=z
  }
  const d=body(x,z,(j++)+4);d.key=k;d.a=sites[locals[k][1]][2]+PI;crowd.push(d)
 }
 for(let i=0;i<14;i++)crowd.push({...body(-18000,0,[5,7,8,6,10,4,9,11,8,12,7,13][i%12]),slot:i});
 for(let i=0;i<TRAFFIC_LIVE;i++){
  const f=FLEET_ROSTER[i%FLEET_ROSTER.length];
  traffic.push({x:-18000,z:0,a:0,color:f.color,bike:f.bike,kind:f.kind,s:1,slot:i})
 }
 // Showcase parked realistic cars right near Akota Flat 102 & major Vadodara landmarks
 parkNear('home',-1.95,2.05,'bike',0xa61a22,true,.22);
 parkNear('home',2.64,3.35,'sports',0xc82328,false,-.14);
 parkNear('home',2.85,9.6,'suv',0xebeef2,false,-.04);
 parkNear('palace',3.2,4.5,'suv',0xf0f2f5,false,.12);
 parkNear('palace',-3.4,5.2,'sedan',0x1d3b66,false,-.1);
 parkNear('work',3.4,3.8,'sports',0x1783b0,false,.06);
 parkNear('work',-3.2,4.2,'sedan',0xc5ccd4,false,-.08);
 parkNear('lake',3.5,4.2,'suv',0x1a5c49,false,.14);
 parkNear('station',3.3,4.2,'taxi',0xf4b622,false,.04);
 parkNear('station',-3.5,4.8,'pickup',0x4b5c6b,false,-.05)
}
const lanePool=[],pedShifts=[0,.8,-.8,1.5,-1.5,2.2,-2.2];
function pedClear(x,z,skip=null){
 if(worldBlocked(x,z,.34))return false;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i];if(c===skip||c.x<-10000)continue;
  const minR=c.bike?1.1:1.75,dx=c.x-x,dz=c.z-z;
  if(dx*dx+dz*dz<minR*minR)return false
 }
 return true
}
function pickNextEdge(e,b,dx,dz,len,car){
 let next=-1,best=-3;
 const rev=e^1;
 for(let l=heads[b];l>=0;l=links[l]){
  if(l===rev||(car&&ranks[l]===0))continue;
  const q=to[l],d=distNode(b,q)||1;
  if(d<2)continue;
  const v=((ix(q)-ix(b))*dx+(iz(q)-iz(b))*dz)/len/d+rand()*.64;
  if(v>best){best=v;next=l}
 }
 if(next>=0)return next;
 if(!car||ranks[rev]>0)return rev;
 return -1
}
function getLane(d,car){
 const valid=car?1:0;
 if(d.link!=null&&hypot(player.x-d.x,player.z-d.z)<(car?100:63))return true;
 lanePool.length=0;
 const maxEdgeDist=car?64:48,maxEdgeD2=maxEdgeDist*maxEdgeDist;
 for(let ti=0;ti<localTiles.length;ti++){
  const item=localTiles[ti];
  if(abs(item.x+22-player.x)>64||abs(item.z+22-player.z)>64)continue;
  const edges=item.edges;
  for(let ei=0;ei<edges.length;ei++){
   const e=edges[ei];
   if(ranks[e]<valid||(car&&ranks[e]<2&&rand()<.68))continue;
   const a=from[e],b=to[e],edx=ix(b)-ix(a),edz=iz(b)-iz(a);
   if(edx*edx+edz*edz<16)continue;
   const mx=ix(a)+edx*.5-player.x,mz=iz(a)+edz*.5-player.z;
   if(mx*mx+mz*mz<=maxEdgeD2)lanePool.push(e)
  }
 }
 if(lanePool.length){
  const minD2=(car?20:12)**2,maxD2=(car?60:44)**2;
  const blkR=car?1.35:.45,trafR2=(car?5.2:2.2)**2;
  for(let attempt=0;attempt<18;attempt++){
   const e=lanePool[floor(rand()*lanePool.length)],link=e+(d.slot%2);
   const a=from[link],b=to[link],dx=ix(b)-ix(a),dz=iz(b)-iz(a),len=hypot(dx,dz);
   if(len<4)continue;
   const travel=.12+rand()*.76;
   const left=car?min(1.48,halfWidth[ranks[link]]*.45):halfWidth[ranks[link]]+.44;
   const x=ix(a)+dx*travel-dz/len*left,z=iz(a)+dz*travel+dx/len*left;
   const px=x-player.x,pz=z-player.z,dp2=px*px+pz*pz;
   if(dp2<minD2||dp2>maxD2)continue;
   if(worldBlocked(x,z,blkR))continue;
   let clear=true;
   for(let i=0;i<traffic.length;i++){
    const c=traffic[i];if(c===d||c.x<-10000)continue;
    const cx=c.x-x,cz=c.z-z;
    if(cx*cx+cz*cz<trafR2){clear=false;break}
   }
   if(!clear)continue;
   for(let i=0;i<crowd.length;i++){
    const n=crowd[i];if(n===d||n.x<-10000)continue;
    const nx=n.x-x,nz=n.z-z;
    if(nx*nx+nz*nz<4){clear=false;break}
   }
   if(!clear)continue;
   d.link=link;d.travel=travel;d.x=x;d.z=z;d.a=atan2(dx,dz);d.delay=0;d.sideShift=0;
   return true
  }
 }
 d.link=null;d.x=-18000;d.z=0;d.speed=0;
 return false
}
function alongStreet(d,dt,car){
 if(d.parked)return;
 if(!getLane(d,car))return;
 const e=d.link,a=from[e],b=to[e],dx=ix(b)-ix(a),dz=iz(b)-iz(a),len=hypot(dx,dz)||1,speed=(car?6.9:1.28)*(.87+d.slot*.018);
 let travel=min(1,d.travel+speed*dt/len);
 const baseLeft=car?min(1.48,halfWidth[ranks[e]]*.45):halfWidth[ranks[e]]+.44;
 const nx=-dz/len,nz=dx/len;
 let x=ix(a)+dx*travel+nx*(baseLeft+(car?0:(d.sideShift||0))),z=iz(a)+dz*travel+nz*(baseLeft+(car?0:(d.sideShift||0)));
 if(hypot(x-player.x,z-player.z)<(car?2:.62)&&hypot(d.x-player.x,d.z-player.z)>hypot(x-player.x,z-player.z)){d.speed=0;return}
 if(car){
  let blockedAhead=worldBlocked(x,z,d.bike?.45:.95);
  if(!blockedAhead){
   for(let ti=0;ti<traffic.length;ti++){
    const c=traffic[ti];if(c===d||c.x<-10000||abs(c.x-x)>=2.54||abs(c.z-z)>=2.54)continue;
    const d2=(c.x-x)**2+(c.z-z)**2;
    if(d2<(c.bike&&d.bike?1.21:6.4516)&&(c.x-d.x)**2+(c.z-d.z)**2>d2){blockedAhead=true;break}
   }
  }
  if(blockedAhead){
   d.speed=0;d.delay=(d.delay||0)+dt;
   if(d.delay>3&&hypot(d.x-player.x,d.z-player.z)>24){d.link=null;d.x=-18000;d.z=0}
   return
  }
 }else{
  if(!pedClear(x,z)){
   let foundShift=null,fx=x,fz=z;
   for(let si=0;si<pedShifts.length;si++){
    const sh=pedShifts[si],tx=ix(a)+dx*travel+nx*(baseLeft+sh),tz=iz(a)+dz*travel+nz*(baseLeft+sh);
    if(hypot(tx-player.x,tz-player.z)>=.62&&pedClear(tx,tz)){foundShift=sh;fx=tx;fz=tz;break}
   }
   if(foundShift!=null){
    d.sideShift=mix(d.sideShift||0,foundShift,min(1,dt*7));
    x=ix(a)+dx*travel+nx*(baseLeft+d.sideShift);z=iz(a)+dz*travel+nz*(baseLeft+d.sideShift);
    if(!pedClear(x,z)){x=fx;z=fz;d.sideShift=foundShift}
   }else{
    d.speed=0;d.delay=(d.delay||0)+dt;
    if(d.delay>.45){
     const rev=e^1,rt=1-travel,rx=ix(b)-dx*rt-nx*baseLeft,rz=iz(b)-dz*rt-nz*baseLeft;
     if(pedClear(rx,rz)){d.link=rev;d.travel=rt;d.sideShift=0;d.delay=0;return}
    }
    if(d.delay>3&&hypot(d.x-player.x,d.z-player.z)>18){d.link=null;d.x=-18000;d.z=0}
    return
   }
  }else if(d.sideShift){
   d.sideShift*=Math.exp(-dt*4);if(abs(d.sideShift)<.03)d.sideShift=0
  }
 }
 d.delay=0;
 if(car){d.spin=(d.spin||0)+dt*speed*3.3}
 d.a=angle(d.a,atan2(dx,dz),min(1,dt*9));d.x=x;d.z=z;d.speed=speed;d.travel=travel;
 if(!car){d.p+=dt*speed*4.32;d.wave=false}
 if(travel>=1){
  const next=pickNextEdge(e,b,dx,dz,len,car);
  if(next<0){d.link=null;d.x=-18000;d.z=0;d.speed=0;return}
  d.link=next;d.travel=0
 }
}
let choosing=false,rising=null;
const seatX=i=>-1+(i-1.5)*.78;
function sit(h){
 Object.assign(h,{x:seatX(h.id),z:-77.86,a:PI-(1.5-h.id)*.088,ride:false,vehicle:null,car:false,speed:0,y:0,vy:0,gesture:0,actEnd:0,wave:false,sitting:true})
}
function stand(h){
 Object.assign(h,{x:seatX(h.id),z:-78.88,a:PI,ride:false,car:false,vehicle:null,sitting:false,y:0,vy:0,speed:0,actEnd:0})
}
function startWorld(load){
 const rec=load?S.street:null;
 player=heroes[S.i];lastI=S.i;nowDay=S.day;
 heroes.forEach(sit);clearPath();restoreOutside=null;
 inside=rec?!!rec.room:true;
 if(rec?.roster?.[S.i]&&!inside)Object.assign(player,rec.roster[S.i],{sitting:false});
 else if(inside){
  stand(player);
  const saved=rec?.roster?.[S.i];
  if(rec?.livingRoom&&saved&&!blocked(saved.x,saved.z,.24)){player.x=saved.x;player.z=saved.z;player.a=saved.a}
 }
 else {const [x,z,a]=sites[S.loc];Object.assign(player,{x,z,a,sitting:false})}
 if(inside)S.loc='home';
 lastLoc=S.loc;courier=rec?.job||null;if(courier){courier.pickupKey||='market';courier.destKey||='manjal'}
 pitch=.165;yaw=rec?.yaw??(inside?atan2(-player.x,-84-player.z):player.a);cinema=0;follow=4.12;
 if(!inside){refreshLand();ensureClearParking()}
 if(courier)faceRoute();
 positionCam(1)
}
function roster(){return heroes.map(({x,z,a,ride,car,vehicle})=>({x,z,a,ride,car,vehicle}))}
function useDoor(force=false){
 if(courier)return jobDetails();
 if(!inside&&!force&&hypot(player.x-sites.home[0],player.z-sites.home[1])>4){setTarget('home');return}
 clearPath();
 if(inside){
  inside=false;
  const [x,z,a]=sites.home;Object.assign(player,{x,z,a,sitting:false});refreshLand();ensureClearParking()
 }else{
  leaveVehicle(false);inside=true;heroes.forEach(sit);stand(player)
 }
 S.loc=lastLoc='home';player.ride=player.car=false;player.y=player.vy=player.speed=player.actEnd=0;
 yaw=player.a;pitch=.165;cinema=.45;positionCam(1);record();dismiss();paint();toast(inside?'Flat 102 • Akota':'Akota • Outside Society')
}
function handoff(){
 if(courier){stopJob();toast('Delivery cancelled on roommate switch.')}
 clearPath();leaveVehicle(false);sit(player);
 player=heroes[S.i];lastI=S.i;stand(player);inside=true;
 yaw=atan2(-player.x,-84-player.z);pitch=.165;cinema=.45;positionCam(1);
 let changed=S.loc!=='home';lastLoc=S.loc='home';record();if(changed)paint()
}
function destinationTrip(k){
 if(courier)stopJob();clearPath();leaveVehicle(false);
 inside=false;lastLoc=S.loc=k;bag().visits[k]=true;
 let [x,z,a]=sites[k];Object.assign(player,{x,z,a,speed:0,ride:false,car:false,vy:0,y:0,actEnd:0});
 yaw=a;pitch=.135;cinema=.5;refreshLand();ensureClearParking();positionCam(1);record()
}
const lounge=document.createElement('section');
function introCamera(){
 const dist=clamp(3.9*F/W,2.18,5.82);
 F=min(F,dist*W/3.9);Y=H*(W/H<.9?.436:.448);
 Object.assign(camera,{x:-1+(graphics?.043*sin(clock*.5):0),y:1.12+(graphics?.012*sin(clock*.74):0),z:-77.86-dist,yaw:0,pitch:.04})
}
function entrance(){
 if(Array.isArray(S.street?.parking)){
  traffic.splice(TRAFFIC_LIVE);
  for(const c of S.street.parking){
   if(c.x<-10000)continue;
   if(traffic.some((t,idx)=>idx>=TRAFFIC_LIVE&&hypot(t.x-c.x,t.z-c.z)<(c.bike||t.bike?2.4:3.6)))continue;
   traffic.push({...c,s:1,parked:true,slot:fleetID++})
  }
 }
 choosing=true;inside=true;player=heroes[S.i];lastI=S.i;lastLoc=S.loc;nowDay=S.day;
 heroes.forEach(sit);clearPath();introCamera();document.body.classList.add('picking');
 $('game').inert=true;
 lounge.id='lounge';
 lounge.innerHTML='<header><div>Akota　•　Flat 102</div><h1>Vadodara <em>Bachelors</em></h1></header><footer><h2>Who will you play as?</h2><div class="castRow">'+
 people.map(([name,role],i)=>'<button data-pick="'+i+'"><small>'+num(i+1)+'</small><b>'+name+'</b><span>'+role+'</span><strong>'+cash(S.pockets[i])+'</strong></button>').join('')+'</div>'+
 (S.street?'<button data-pick="-1" class="resume">Continue Last Game　•　'+person()[0]+'　↗</button>':'')+'</footer>';
 document.body.append(lounge);
 lounge.onclick=e=>{let el=e.target.closest('[data-pick]');if(el)choose(+el.dataset.pick)};
}
function choose(i){
 if(!choosing||rising)return;
 if(i>=0){
  player=heroes[i];rising={i,begin:clock};lounge.classList.add('picked');
  return
 }
 finishPick(i)
}
function riseFrame(){
 const h=player,e=clamp((clock-rising.begin)/.86,0,1);
 const progress=e*e*(3-2*e);
 h.rise=progress;
 h.z=-77.86-progress*.60;
 h.a=angle(h.a,PI,.3);
 camera.x=mix(camera.x,h.x,progress*.79);
 camera.z-=.55*progress;
 camera.y+=.23*progress;
 if(e===1){delete h.rise;const i=rising.i;rising=null;finishPick(i);return true}
 return false
}
function finishPick(i){
 choosing=false;lounge.remove();$('game').inert=false;document.body.classList.remove('picking');
 if(i>=0){
  const prev=S.street?.roster?.[S.i];
  if(prev?.vehicle&&prev.ride)traffic.push({...prev.vehicle,x:prev.x,z:prev.z,a:prev.a,slot:fleetID++,parked:true,s:1});
  S.i=i
 }
 size();startWorld(i<0);record();paint();HUD();
 canvas.animate([{opacity:.22},{opacity:1}],{duration:365});
 if(i>=0)voice(i,quips[i][S.day%3])
}

// A road job. Pickup and drop-off have to be reached in the live simulation.
let courier=null;
let pickup,destination;
const jobHUD=$('delivery');
function jobPoint(){
 if(!courier)return pickup;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 return (sites[key]||destination||pickup).slice(0,2)
}
function faceRoute(){
 const k=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 goalSite=k;player.speed=0;
 navigate(navNodes[k],sectors[k],autoDrive);pitch=.16;cinema=.42
}
function stopJob(){
 const wasAuto=courier?.autoMission;
 courier=null;clearPath();jobHUD.hidden=true;
 if(wasAuto&&player?.vehicle?.kind==='auto')Object.assign(player,{vehicle:null,car:false,ride:false,speed:0,lean:0})
}
function startJob(a){
 if(courier)return jobDetails();
 if(!S.free&&S.t>1280)return toast('Not enough time left for a delivery today.');
 dismiss();
 if(inside)door();
 const pickupKey=a.pickupKey||'market',destKey=a.destKey||'manjal',bonusSec=a.bonusSec||100;
 goalSite='';courier={a,loaded:false,left:bonusSec,owner:S.i,pickupKey,destKey,autoMission:false};
 if(a.rideKind==='auto'){
  if(!(player.vehicle?.kind==='auto'&&player.ride)){
   leaveVehicle(false);
   player.vehicle={kind:'auto',bike:false,color:0x1b6d46};
   player.car=true;player.ride=true;courier.autoMission=true
  }
 }else{
  leaveVehicle(false);player.car=false;player.ride=!blocked(player.x,player.z,.46)
 }
 player.actEnd=0;player.y=player.vy=0;
 faceRoute();jobHUD.hidden=false;if(typeof HUD==='function')HUD();
 toast(a.pickupMsg||(pickupKey==='market'?'Pick up the parcel from Jay near the yellow beacon.':`Go to the yellow beacon at ${sectors[pickupKey]||pickupKey} for pickup.`));
 record()
}
function jobDetails(){
 if(!courier)return;
 const pName=sectors[courier.pickupKey||'market']||'Khanderao Market';
 const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
 const veh=courier.a?.rideKind==='auto'?'auto-rickshaw':'scooter';
 const bonus=courier.left>0?' • +₹200 bonus if delivered fast':'';
 dialog(courier.a?.title||'Scooter Delivery',`<p>${courier.loaded?`Head to the yellow beacon in ${dName}.`:`Pick up at the yellow beacon near ${pName}. Camera will turn toward ${dName} automatically.`} Hold forward to drive the ${veh}, and steer left or right.</p>`+tr('Payout',cash(courier.a.pay)+bonus)+yes('jobgo','Show Route','pin')+row('jobstop','close','Cancel Job','No payout'),person()[0])
}
function jobStep(dt){
 if(!courier)return;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup);
 const distance=hypot(player.x-pt[0],player.z-pt[1]);
 if(courier.loaded)courier.left=max(0,courier.left-dt);
 if(distance>3.28)return;
 if(!courier.loaded){
  courier.loaded=true;faceRoute();record();
  const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
  toast(courier.a?.dropMsg||(courier.left>0?`Picked up! Deliver to ${dName} within ${num(Math.ceil(courier.left))}s for +₹200 bonus!`:`Picked up! Head to ${dName}.`));return
 }
 const {a,left}=courier;
 stopJob();leaveVehicle(false);player.speed=0;player.ride=false;player.car=false;
 const why=reason(a);
 if(why){record();if(typeof HUD==='function')HUD();return toast(why)}
 finish({...a,title:a.title||'Parcel Delivered',line:a.line||'House 7 right next to 17 in that lane—still found it!'},left>0);
 if(typeof HUD==='function')HUD();record()
}
function jobDraw(){
 if(!courier)return;
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup),x=pt[0],z=pt[1],col=0xffc525;
 origin(x,.045,z,0);
 for(let i=0;i<32;i++){
  const a=i*TAU/32,b=(i+1)*TAU/32;
  const q=(a,r)=>point(sin(a)*r,0,cos(a)*r);
  quad(q(a,3.27),q(b,3.27),q(b,3.01),q(a,3.01),i%4?col:cream)
 }
 origin(x,2.58+.18*sin(clock*4),z,camera.yaw);
 for(let s=-1;s<=1;s+=2)rod([s*.61,.45,0],[0,0,0],.093,col,7);
 box(0,.79,0,.166,1.41,.18,col);
 flush()
}
let lastJobText='',lastJobHead=1e9;
function jobUpdate(){
 if(typeof updateDriveHUD==='function')updateDriveHUD();
 const hide=!courier;
 if(jobHUD.hidden!==hide)jobHUD.hidden=hide;
 if(hide)return;
 const pName=sectors[courier.pickupKey||'market']||'Market';
 const dName=sectors[courier.destKey||'manjal']||'Manjalpur';
 const key=courier.loaded?(courier.destKey||'manjal'):(courier.pickupKey||'market');
 const pt=sites[key]||(courier.loaded?destination:pickup);
 const dx=pt[0]-player.x,dz=pt[1]-player.z,d=hypot(dx,dz);
 const heading=atan2(dx,dz)-camera.yaw;
 const message=(courier.loaded?'Drop • '+dName:'Pickup • '+pName)+'　'+num(Math.ceil(d/scale))+' m'+(courier.loaded&&courier.left>0?'　'+num(Math.ceil(courier.left))+'s':'');
 if(lastJobText!==message){lastJobText=message;jobHUD.lastElementChild.textContent=message}
 if(abs(heading-lastJobHead)>.005){lastJobHead=heading;jobHUD.firstElementChild.style.transform='rotate('+heading+'rad)'}
}


const heroes=[],crowd=[],traffic=[],worldKeys=new Set(),control={x:0,z:0,run:false};
let inside=false,yaw=.066,pitch=.125,follow=3.9,camMode=0,camFovBoost=1,previous=0,clock=0,lastSave=0,lastHud=0,steps=0,nowDay=0,focus=null,goalSite='',turn=0,focusLine='',started=false,player,lastI=-1,lastLoc='',wasMoving=false,mode='live',cinema=0,stepClock=0,headlights=true,hornT=0,hornCtx=null;
const markLayer=$('markers'),prompt=$('interact'),mapCtx=$('radar').getContext('2d'),stage=$('stage');
const riding=()=>!!player?.ride;
function body(x,z,id,a=0){return {x,z,id,a,p:0,y:0,vy:0,speed:0,lean:0,ride:false,wave:false}}
function playHorn(){
 if(!S.sound)return;
 try{
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  if(!hornCtx)hornCtx=new AC();
  if(hornCtx.state==='suspended')hornCtx.resume().catch(()=>{});
  const t=hornCtx.currentTime,kind=player?.vehicle?.kind||(player?.car?'car':player?.ride?'bike':'');
  const freqs=kind==='sports'?[310,392]:kind==='suv'||kind==='pickup'?[295,370]:kind==='car'||kind==='sedan'||kind==='hatch'||kind==='taxi'?[370,466]:kind==='auto'?[415,523]:[520,655],dur=kind==='suv'||kind==='pickup'?.32:kind==='auto'||kind==='bike'?.2:.26;
  for(const f of freqs){
   const osc=hornCtx.createOscillator(),gain=hornCtx.createGain(),flt=hornCtx.createBiquadFilter();
   osc.type='sawtooth';osc.frequency.setValueAtTime(f,t);
   flt.type='lowpass';flt.frequency.setValueAtTime(1650,t);
   gain.gain.setValueAtTime(.001,t);
   gain.gain.exponentialRampToValueAtTime(.085,t+.018);
   gain.gain.exponentialRampToValueAtTime(.001,t+dur);
   osc.connect(flt);flt.connect(gain);gain.connect(hornCtx.destination);
   osc.start(t);osc.stop(t+dur+.02)
  }
 }catch{}
}
const buildPeople=populate,resetWorld=startWorld,switchActor=handoff,snapTo=destinationTrip,door=useDoor;

function record(){
 if(choosing)return;
 if(!started||choosing)return;
 S.street={mapVer:1,livingRoom:true,parking:traffic.filter(c=>c.parked).map(({x,z,a,color,kind,bike})=>({x,z,a,color,kind,bike})),roster:roster(),outside:restoreOutside,yaw,room:inside,job:courier};
 lastSave=clock;save()
}
function setTarget(k){
 if(courier)return jobDetails();dismiss();if(inside)door();goalSite=k;
 navigate(navNodes[k],sectors[k]);toast('Follow the yellow route or toggle Autopilot.')
}
let fleetID=100;
function vehicleName(c){
 const k=c?.kind;
 if(k==='auto')return 'Auto';
 if(k==='bike'||c?.bike)return 'Scooter';
 return ({sports:'Sports Coupe',suv:'SUV',sedan:'Sedan',hatch:'Hatchback',pickup:'Pickup',taxi:'Taxi',car:'Hatchback'})[k]||'Car'
}
function board(slot){
 if(inside)return toast('Step outside first to drive a vehicle.');
 let idx=traffic.findIndex(c=>c.slot===slot);
 if(idx<0)return toast('Vehicle is no longer here.');
 const pre=traffic[idx];
 if(hypot(pre.x-player.x,pre.z-player.z)>12)return toast('Move a little closer to the vehicle.');
 if(player.ride)leaveVehicle(false);
 idx=traffic.findIndex(c=>c.slot===slot);
 const c=traffic[idx];if(!c)return;
 const {kind,bike,color,x,z,a}=c;
 if(c.parked)traffic.splice(idx,1);
 else Object.assign(c,{link:null,x:-18000,z:0});
 let bx=x,bz=z,br=bike?.44:.92;
 if(blocked(bx,bz,br)){
  let found=false;
  for(let rad=.8;rad<=5.2&&!found;rad+=.8){
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=x+sin(ang)*rad,nz=z+cos(ang)*rad;
    if(!blocked(nx,nz,br)){bx=nx;bz=nz;found=true;break}
   }
  }
 }
 Object.assign(player,{x:bx,z:bz,a,vehicle:{kind,bike,color},car:!bike,ride:true,y:0,vy:0,speed:0,lean:0,actEnd:0});
 yaw=a;autoDrive=false;pitch=.18;positionCam(1);record();HUD();
 toast(vehicleName(player.vehicle)+' • W/S drive, A/D steer, E or F exit')
}
const exitOffsets=[-1,1,2,-2,3,-3];
function leaveVehicle(step=true){
 const c=player.vehicle;
 if(!c){
  if(!player.ride)return;
  Object.assign(player,{car:false,ride:false,speed:0,lean:0});autoDrive=false;
  positionCam(1);record();HUD();toast('Exited vehicle.');return
 }
 const {x,z,a}=player;
 traffic.push({...c,x,z,a,s:1,parked:true,slot:fleetID++});
 if(traffic.filter(n=>n.parked).length>32)traffic.splice(traffic.findIndex(n=>n.parked),1);
 Object.assign(player,{car:false,ride:false,vehicle:null,speed:0,lean:0});autoDrive=false;
 if(!step)return;
 for(let i=0;i<exitOffsets.length;i++){
  const s=exitOffsets[i],r=c.bike?.98:1.68,dx=x+r*cos(a)*s,dz=z-r*sin(a)*s;
  if(!blocked(dx,dz,.25)&&!trafficHit(player,dx,dz,.25)){player.x=dx;player.z=dz;break}
 }
 positionCam(1);record();HUD();toast('Vehicle parked here.')
}
function car(){
 if(player.vehicle)return leaveVehicle();
 if(player.car&&player.ride)return leaveVehicle();
 if(!bag().car){toast('Buy Car Keys (₹350) in Gear — or press E beside any parked car!');return kit()}
 if(inside)return toast('Step outside the flat first.');
 if(blocked(player.x,player.z,.78)||trafficHit(player,player.x,player.z,.95)){
  let found=false;
  for(let rad=.8;rad<=4.2&&!found;rad+=.8){
   for(let s=0;s<8;s++){
    const ang=s*TAU/8,nx=player.x+sin(ang)*rad,nz=player.z+cos(ang)*rad;
    if(!blocked(nx,nz,.78)&&!trafficHit(player,nx,nz,.78)){player.x=nx;player.z=nz;found=true;break}
   }
  }
  if(!found)return toast('Move to an open spot for the car.')
 }
 autoDrive=false;player.actEnd=0;player.car=true;player.ride=true;player.speed=0;player.lean=0;player.a=yaw;record();HUD();
 toast(vehicleName({kind:['suv','sports','sports','sedan'][player.id%4]})+' • W/S drive, A/D steer, E or F exit')
}
function ride(){
 if(player.ride)return leaveVehicle();
 autoDrive=false;
 if(inside)return toast('Step outside the flat first.');
 if(player.y>0)return;
 if(blocked(player.x,player.z,.46))return toast('Move to an open spot for the scooter.');
 player.actEnd=0;player.ride=true;player.car=false;player.speed=0;player.lean=0;player.a=yaw;record();HUD();
 toast('Scooter • W/S drive, A/D steer, E or F exit')
}
function jump(){
 autoDrive=false;
 if(player.ride){player.speed=0;return}
 if(player.y<=0&&player.vy===0){player.vy=4.25;player.y=.002}
}
function faceOther(d){
 const a=atan2(d.x-player.x,d.z-player.z);
 leaveVehicle(false);autoDrive=false;conversation=d;player.ride=player.car=false;player.speed=0;player.a=a;if(!d.sitting)d.a=a+PI;d.wave=true;d.gesture=clock+2.9;player.gesture=clock+1.9
}
function invoke(cmd){
 if(modal.open&&cmd!=='door'&&!cmd.startsWith('route:'))return;
 if(cmd==='door')return door();
 if(cmd==='auto'){
  if(!route.length)return showMap();
  if(autoDrive){autoDrive=false;player.speed=0;return}
  return navigate(route.at(-1),routeName,true)
 }
 if(cmd==='halt')return courier?jobDetails():clearPath();
 if(cmd==='job')return jobDetails();
 if(cmd==='lights'){headlights=!headlights;toast(headlights?'Headlights ON':'Headlights OFF');if(typeof HUD==='function')HUD();return}
 if(cmd==='horn'){
  if(inside)return;
  hornT=clock+.35;playHorn();
  let reacted=false;
  for(let i=0;i<crowd.length;i++){
   const d=crowd[i];if(d.key)continue;
   const dx=d.x-player.x,dz=d.z-player.z,dist=hypot(dx,dz);
   if(dist<12&&dist>.05){
    d.wave=true;d.gesture=clock+1.6;
    const nx=d.x+dx/dist*.55,nz=d.z+dz/dist*.55;
    if(!blocked(nx,nz,.25)){d.x=nx;d.z=nz}
    d.a=atan2(-dx,-dz);reacted=true
   }
  }
  for(let i=0;i<traffic.length;i++){const c=traffic[i];if(!c.parked&&hypot(c.x-player.x,c.z-player.z)<13){c.delay=0;reacted=true}}
  if(player.ride)toast(reacted?'Honk! Clear the road!':'Honk! Honk!');
  return
 }
 if(cmd==='car')return car();
 if(cmd==='bike')return ride();
 if(cmd==='jump')return jump();
 if(cmd==='sprint'){control.run=!control.run;$('run').classList.toggle('boost',control.run);return}
 if(cmd==='select')return focus?invoke(focus.cmd):showActions();
 if(cmd==='help')return help();
 if(cmd==='work')return showActions();
 const [k,v]=cmd.split(':');
 if(k==='board')return board(+v);
 if(k==='leave')return leaveVehicle();
 if(k==='route')return setTarget(v);
 if(k==='zoom'){
  camMode=(camMode+1)%3;
  follow=camMode===0?3.9:camMode===1?5.35:2.25;
  toast('Camera: '+['Standard','Wide','Close'][camMode]);
  return
 }
 if(k==='friend'){const d=heroes[+v];if(d===player)return;faceOther(d);return talk(d.id)}
 if(k==='ped'){
  let d=crowd.find(n=>n.slot===+v);if(!d)return;
  autoDrive=false;faceOther(d);streetTalk(d);return
 }
 if(k==='talk'){
  let d=crowd.find(p=>p.key===v);faceOther(d);S.loc=lastLoc=locals[v][1];paint();return npc(v)
 }
 if(k==='place'){
  if(v==='home')return door();
  const [x,z]=sites[v];if(hypot(x-player.x,z-player.z)>5)return setTarget(v);
  S.loc=lastLoc=v;paint();showActions()
 }
}
function sync(){
 if(!started||choosing)return;
 if(S.day!==nowDay){if(S.free&&S.loc===lastLoc)nowDay=S.day;else resetWorld(false);record()}
 else if(lastI!==S.i)switchActor();
 if(S.loc!==lastLoc)snapTo(S.loc);
 if(mode==='live')$('game').classList.add('live');
}
const roomWalls=[[-2.84,.84,-78.34,-76.93],[.81,3.02,-80.85,-79.67],[1.17,4.77,-84.5,-83.62],[4.1,5.55,-83.87,-76.1],[-5.5,-4.37,-83.75,-76.2]];
function blocked(x,z,r,cam=false){
 if(inside){
  if(abs(x)>5.5-r||abs(z+80)>4.36-r)return true;
  if(cam)return false;
  return roomWalls.some(w=>x>w[0]-r&&x<w[1]+r&&z>w[2]-r&&z<w[3]+r)
 }
 return worldBlocked(x,z,r,cam)
}
function positionCam(dt){
 const d=player;
 const speedRatio=d.ride?clamp(abs(d.speed)/30,0,1):0;
 if(!choosing&&!inside&&typeof W!=='undefined'&&W&&H){
  const targetFov=d.ride?1-speedRatio*.11:1;
  camFovBoost=mix(camFovBoost,targetFov,1-Math.exp(-dt*5));
  const ratio=W/H;
  F=H*(ratio<.8?.88:ratio>2.1?1.06:.90)*camFovBoost
 }else camFovBoost=1;
 const baseArm=camMode===0?3.9:camMode===1?5.35:d.ride?(d.car?2.55:2.3):2.15;
 const arm=baseArm+(d.ride?(camMode===2?0:d.car?2.6:1.25)+speedRatio*(camMode===2?.55:1.45):0)+min(1.1,cinema*1.35);
 const alpha=1-Math.exp(-dt*(cinema>0?7.9:d.ride?11.5:16));
 const shoulder=camMode===2&&!d.ride&&!inside?.38:0;
 const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
 let t=(camMode===2&&!d.ride?1.42:1.13)+(camMode===1&&d.ride?.2:0)+(d.ride?(d.car?(vk==='suv'||vk==='pickup'?.68:vk==='sports'?.34:.48):.13):0)+d.y*.55+(d.ride?0:.007*sin(d.p*2)*min(1,abs(d.speed)*.32));
 let dist=arm;
 let dx=-sin(yaw)*cos(pitch),dz=-cos(yaw)*cos(pitch);
 const sx=cos(yaw)*shoulder,sz=-sin(yaw)*shoulder;
 if(inside){
  const limitX=(Math.sign(dx)*5.34-d.x)/(dx||1e-10),limitZ=(Math.sign(dz)*4.2-80-d.z)/(dz||1e-10);
  dist=min(arm,abs(dx)>.0001?max(.18,limitX-.1):arm,abs(dz)>.0001?max(.18,limitZ-.1):arm);
  t+=.35*clamp((d.z+80.17)/.95,0,1)*clamp((-cos(yaw)-.38)/.4,0,1)
 }else{
  const least=d.ride&&d.car?(camMode===2?2.1:4.8):min(camMode===2?1.8:3.3,arm);
  for(let q=least;q<arm;q+=.26)if(blocked(d.x+sx+dx*q,d.z+sz+dz*q,.16,true)){dist=max(least,q-.12);break}
 }
 const desiredX=d.x+sx+dist*dx,desiredZ=d.z+sz+dist*dz;
 camera.x=mix(camera.x,desiredX,alpha);camera.z=mix(camera.z,desiredZ,alpha);
 camera.y=mix(camera.y,clamp(t+dist*sin(pitch)+cinema*1.5,.4,inside?3.45:6.6),alpha);
 camera.yaw=atan2(d.x+sx-camera.x,d.z+sz-camera.z);
 camera.pitch=atan2(camera.y-t,hypot(camera.x-d.x-sx,camera.z-d.z-sz))
}
function trafficHit(d,cx,cz,r){
 if(inside)return false;
 for(let i=0;i<traffic.length;i++){
  const c=traffic[i],k=c.kind,cw=c.bike?.34:k==='auto'?.74:k==='suv'||k==='pickup'?1.04:k==='sports'?1.06:.92,cl=c.bike?.92:k==='auto'?1.16:k==='pickup'?2.44:k==='suv'?2.30:k==='sedan'||k==='taxi'||k==='sports'?2.26:1.92;
  const dx1=cx-c.x,dz1=cz-c.z,lim=cl+r+.5;
  if(dx1*dx1+dz1*dz1>lim*lim)continue;
  const ca=cos(c.a),sa=sin(c.a);
  const ex1=max(0,abs(dx1*ca-dz1*sa)-cw),ez1=max(0,abs(dx1*sa+dz1*ca)-cl);
  const d1=ex1*ex1+ez1*ez1;
  if(d1<r*r){
   const dx0=d.x-c.x,dz0=d.z-c.z;
   const ex0=max(0,abs(dx0*ca-dz0*sa)-cw),ez0=max(0,abs(dx0*sa+dz0*ca)-cl);
   if(d1<ex0*ex0+ez0*ez0-1e-6)return true
  }
 }
 return false
}
function canStep(d,x,z,r){
 if(blocked(x,z,r)||trafficHit(d,x,z,r))return false;
 const list=inside?heroes:crowd,minR=.21+r,minR2=minR*minR;
 for(let i=0;i<list.length;i++){
  const n=list[i];if(n===d)continue;
  const dx=n.x-x,dz=n.z-z,d2=dx*dx+dz*dz;
  if(d2<minR2){
   const ox=n.x-d.x,oz=n.z-d.z;
   if(ox*ox+oz*oz>d2)return false
  }
 }
 return true
}
function move(dt){
 let d=player;
 let u=+worldKeys.has('KeyD')-worldKeys.has('KeyA')+control.x,v=+worldKeys.has('KeyW')-worldKeys.has('KeyS')+control.z;
 const run=control.run||worldKeys.has('ShiftLeft')||worldKeys.has('ShiftRight');
 const turnKey=+worldKeys.has('ArrowRight')-worldKeys.has('ArrowLeft');
 if(!d.ride)yaw+=turnKey*2.26*dt;
 if(worldKeys.has('ArrowUp'))v=1;if(worldKeys.has('ArrowDown'))v=-1;
 let goalSpeed=0,dir=d.a;
 if(abs(u)+abs(v)>.05||d.y>0||d.ride){d.actEnd=0;d.gesture=0}
 const spd=abs(d.speed);
 if(d.ride){
  const steerIn=clamp(u+turnKey*.85,-1,1);
  const rollFactor=clamp(spd/1.8,0,1);
  const steerRate=mix(1.35,2.45,clamp(spd/4.5,0,1))/(1+max(0,spd-8)*.024);
  if(!autoDrive){
   d.a+=dt*steerIn*steerRate*rollFactor*(d.speed<-.5?-1:1);
   if(abs(d.speed)>.8)yaw=angle(yaw,d.a,1-Math.exp(-dt*(2.6+clamp(spd/14,0,1.8))))
  }
  dir=d.a;
  const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
  const top=vk==='auto'?(run?18:11):vk==='sports'?(run?42:26):vk==='pickup'||vk==='suv'?(run?31:19):d.car?(run?35:21):run?24:14.2;
  goalSpeed=worldKeys.has('Space')?0:v*(v<0?min(5.5,top*.4):top)
 }else if(abs(u)+abs(v)>.06){
  dir=yaw+atan2(u,v);goalSpeed=(run?(S.i===0?8.45:6.32):2.97)*min(1,hypot(u,v))*(inside?.75:1)
 }
 let rate=14;
 if(d.ride){
  const braking=worldKeys.has('Space')||goalSpeed*d.speed<-.5;
  const vk=d.vehicle?.kind||(d.car?['suv','sports','sports','sedan'][d.id%4]:'');
  rate=braking?10.5:abs(goalSpeed)>spd?(vk==='sports'?4.6:d.car?(vk==='auto'?3.8:vk==='suv'||vk==='pickup'?2.9:3.4):4.4):1.9
 }
 d.speed=mix(d.speed,goalSpeed,1-Math.exp(-dt*rate));if(abs(d.speed)<.04)d.speed=0;
 const turnInput=clamp(u+turnKey*.75,-1,1);
 const goalLean=d.ride&&!d.car?turnInput*clamp(abs(d.speed)/8.5,0,1)*.28:0;
 d.lean=mix(d.lean||0,goalLean,1-Math.exp(-dt*9));
 if(!d.ride||autoDrive)d.a=angle(d.a,dir,1-Math.exp(-dt*(d.ride?11:18)));
 const dx=sin(dir)*d.speed*dt,dz=cos(dir)*d.speed*dt,r=d.ride?(d.car?.92:.44):.246;
 let oldX=d.x,oldZ=d.z;
 if(abs(u)+abs(v)+abs(turnKey)>.09)autoDrive=false;
 routeStep(dt);
 if(dx&&canStep(d,d.x+dx,d.z,r))d.x+=dx;
 if(dz&&canStep(d,d.x,d.z+dz,r))d.z+=dz;
 const delta=hypot(d.x-oldX,d.z-oldZ);
 if(!autoDrive)d.p+=delta*(d.ride?3.15:mix(4.25,2.62,clamp((abs(d.speed)-2.9)/2.8,0,1)));
 if(delta<.0001&&goalSpeed!==0&&!d.ride)d.speed=0;
 else if(d.ride&&!autoDrive&&delta<abs(d.speed)*dt*.15&&abs(d.speed)>.15)d.speed*=Math.exp(-dt*12);
 if(d.y>0||d.vy>0){
  d.vy-=10.3*dt;d.y+=d.vy*dt;
  if(d.y<=0){d.y=d.vy=0}
 }
 if(delta>.0001){
  steps+=delta;
  if(!inside){
   let loc='home',near=1e12;
   for(const k in sites){const s=sites[k],bx=s[0]-d.x,bz=s[1]-d.z,b=bx*bx+bz*bz;if(b<near){loc=k;near=b}}
   if(near<400&&!bag().visits[loc]){
    bag().visits[loc]=true;
    if(Object.keys(bag().visits).length%5===0){fund(300);note(person()[0]+' • New area explored +₹300');toast('5 new areas explored! +₹300');save();paint()}
   }
   if(loc!==S.loc){lastLoc=S.loc=loc;paint();record()}
   if(!courier&&goalSite&&hypot(sites[goalSite][0]-d.x,sites[goalSite][1]-d.z)<2.5){toast('Reached '+sectors[goalSite]+'!');goalSite=''}
  }
  if(steps>=62){steps=0;if(S.t<1440){
   S.t++;stepClock++;
   if(!S.free&&stepClock%15===0){for(let p of S.men)p[1]=max(0,p[1]-1);if(!d.ride&&S.i!==0)stats()[0]=max(0,stats()[0]-1)}
   if(S.free&&S.t>=1440){S.day++;S.t=480;S.tags={};S.bonus=false;S.income=S.spent=0;S.worked=[0,0,0,0];S.news=true}paint();if(S.t===1440)dayEnd()
  }}
  if(clock-lastSave>2.5)record()
 }else if(wasMoving)record();
 wasMoving=delta>.0001;
 d.wave=d.gesture>clock;
 if(!modal.open)jobStep(dt);
 cinema=max(0,cinema-dt);
 positionCam(dt)
}
function others(dt){
 for(let i=0;i<heroes.length;i++){
  const d=heroes[i];
  if(inside&&d!==player&&!d.sitting){
   const close=hypot(player.x-d.x,player.z-d.z);
   if(close<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*2.55);
   d.wave=d.gesture>clock||close<3.6&&sin(clock*1.3+d.id*2.34)>.78
  }
 }
 if(inside)return;
 for(let i=0;i<crowd.length;i++){
  const d=crowd[i];
  if(d.key){
   const near=hypot(player.x-d.x,player.z-d.z);
   if(near<6)d.a=angle(d.a,atan2(player.x-d.x,player.z-d.z),dt*3);
   d.wave=d.gesture>clock||near<4&&sin(clock*1.33+d.id)>.42
  }else if(d!==conversation||!modal.open){
   alongStreet(d,dt,false);if(d.gesture>clock)d.wave=true
  }
 }
 for(let i=0;i<traffic.length;i++)alongStreet(traffic[i],dt,true)
}
let conversation=null,dialogMix=0;
function converse(dt){
 const npc=conversation;
 worldKeys.clear();control.x=control.z=0;
 player.speed=player.vy=player.y=0;
 dialogMix=mix(dialogMix,1,1-Math.exp(-dt*6));
 const e=1-Math.exp(-dt*6.8),f=atan2(npc.x-player.x,npc.z-player.z);
 const gap=hypot(npc.x-player.x,npc.z-player.z);
 const narrow=innerWidth<=820;
 const x=(player.x+npc.x)*.5,z=(player.z+npc.z)*.5;
 let pick=null;
 for(let side of [-1,1]){
  const a=f+side*1.29;let range=clamp(gap*(narrow?1.26:.74)+1.4,2.95,9.4);
  const dx=-sin(a),dz=-cos(a);
  for(let q=.40;q<range;q+=.12)if(blocked(x+dx*q,z+dz*q,.24,true)){range=q-.2;break}
  const score=range+cos(a-yaw)*.42;
  if(!pick||score>pick.score)pick={score,cx:x+dx*range,cz:z+dz*range}
 }
 camera.x=mix(camera.x,pick.cx,e);camera.z=mix(camera.z,pick.cz,e);
 camera.y=mix(camera.y,1.59,e);
 camera.yaw=angle(camera.yaw,atan2(x-camera.x,z-camera.z),e*1.4);
 camera.pitch=mix(camera.pitch,.104,e);
 npc.wave=sin(clock*3.23)>.08;player.wave=sin(clock*3.23)<-.47;
}
function act(a,win){
 autoDrive=false;
 if(a.dest||a.link)return;
 const kind=a.tags?.includes('garba')?'dance':a.ic==='cam'?'photo':a.ic==='tea'?'tea':a.ic==='food'?'food':a.ic==='clean'?'clean':win||a.pay?'cheer':'wave';
 leaveVehicle(false);player.ride=player.car=false;player.speed=0;
 const group=a.all?[...heroes,...(kind==='dance'?crowd.filter(n=>n.key==='a'):[])]:[player];
 for(const d of group){
  d.action=kind;d.actStart=clock;d.actEnd=clock+(kind==='dance'?5.4:kind==='clean'?3.8:2.8);
  if(kind==='wave')d.gesture=clock+2
 }
 if(['tea','food','cheer'].includes(kind))player.a=yaw+PI-.52;
 if(kind==='clean')player.a=yaw+1.2;
 if(kind==='photo')player.a=yaw;
 record()
}


let lastDriveKey='',driveHudEl=null;
function updateDriveHUD(){
 let el=driveHudEl;
 if(!el||el.isConnected===false){
  el=$('drivehud');
  if(!el){
   const pad=$('pad');if(!pad)return;
   el=document.createElement('div');el.id='drivehud';el.hidden=true;el.dataset.managed='1';
   pad.appendChild(el);
   if(typeof getComputedStyle==='function'&&getComputedStyle(el).position==='static'){
    Object.assign(el.style,{position:'absolute',left:'50%',bottom:'16px',transform:'translateX(-50%)',display:'flex',alignItems:'center',gap:'10px',padding:'6px 14px',borderRadius:'20px',background:'rgba(12,18,20,.86)',border:'1px solid #fff3',color:'#ffca36',fontSize:'14px',zIndex:'4',whiteSpace:'nowrap',pointerEvents:'auto'});
   }
  }
  driveHudEl=el
 }
 if(inside||!player?.ride){if(!el.hidden)el.hidden=true;return}
 if(el.hidden)el.hidden=false;
 const vType=player.vehicle?vehicleName(player.vehicle):player.car?vehicleName({kind:['suv','sports','sports','sedan'][player.id%4]}):'Scooter';
 const spd=typeof autoDrive!=='undefined'&&autoDrive?74:Math.round(abs(player.speed)*3.6);
 const kmh=num(spd)+' km/h';
 const lText=headlights?'Lights ON':'Lights OFF';
 const key=vType+'|'+kmh+'|'+lText;
 if(key===lastDriveKey)return;
 lastDriveKey=key;
 if(el.dataset.managed==='1'||el.children.length===0){
  el.innerHTML=`<span>${vType}</span><b>${kmh}</b><button type="button" data-act="lights" class="${headlights?'boost':''}">${lText}</button><button type="button" data-act="horn">Horn</button><button type="button" data-act="leave">Exit</button>`
 }else{
  const spdEl=el.querySelector('.speed,b');if(spdEl&&spdEl.textContent!==kmh)spdEl.textContent=kmh;
  const typeEl=el.querySelector('.kind,span');if(typeEl&&typeEl.textContent!==vType)typeEl.textContent=vType;
  const lightBtn=el.querySelector('[data-act="lights"]');
  if(lightBtn){lightBtn.classList.toggle('boost',headlights);if(!lightBtn.querySelector('svg'))lightBtn.textContent=lText}
 }
}



function shade(d,w=.92,l=.65){
 origin(d.x,.018,d.z,d.a);
 floorTile(0,0,0,w,l,'shadow');
 if(!inside)floorTile(-.64,.0005,.29,w*2.34,l*1.13,'shadow')
}
function lerp3Into(out,a,b,t){out[0]=a[0]+(b[0]-a[0])*t;out[1]=a[1]+(b[1]-a[1])*t;out[2]=a[2]+(b[2]-a[2])*t}
const _env={
 sunDir:[.45,.55,.7],sunCol:[1,.92,.78],skyTop:[.18,.48,.82],skyHor:[.88,.78,.64],
 hemiGround:[.28,.24,.20],fogCol:[.84,.76,.64],lamps:[],headlight:[0,0,0,0,0,0,1,0],
 time:0,outside:1,night:0,wind:1
};
const _lampSlots=Array.from({length:10},()=>[0,0,0,15]);
const _lampDists=new Float64Array(10);
function vadodaraEnv(mins){
 const phase=clamp((mins-360)/740,0,1);
 const elev=Math.max(.08,sin(phase*PI)*1.12);
 const az=mix(-1.25,1.25,phase);
 const sx=sin(az)*cos(elev*.85),sy=sin(elev*.88),sz=cos(az)*cos(elev*.85);
 const sunLen=hypot(sx,sy,sz)||1;
 _env.sunDir[0]=sx/sunLen;_env.sunDir[1]=sy/sunLen;_env.sunDir[2]=sz/sunLen;
 if(mins<540){
  const k=clamp((mins-360)/180,0,1);
  lerp3Into(_env.sunCol,[1,.62,.34],[1,.92,.78],k);
  lerp3Into(_env.skyTop,[.15,.28,.54],[.22,.52,.84],k);
  lerp3Into(_env.skyHor,[.96,.68,.44],[.88,.84,.72],k);
  lerp3Into(_env.hemiGround,[.24,.18,.14],[.34,.30,.24],k);
  lerp3Into(_env.fogCol,[.90,.68,.48],[.86,.82,.72],k);
 }else if(mins<960){
  const k=clamp((mins-540)/240,0,1);
  lerp3Into(_env.sunCol,[1,.92,.78],[1,.97,.88],k);
  lerp3Into(_env.skyTop,[.22,.52,.84],[.16,.48,.86],k);
  lerp3Into(_env.skyHor,[.88,.84,.72],[.76,.85,.92],k);
  _env.hemiGround[0]=.36;_env.hemiGround[1]=.32;_env.hemiGround[2]=.26;
  lerp3Into(_env.fogCol,[.86,.82,.72],[.78,.84,.88],k);
 }else if(mins<1095){
  const k=clamp((mins-960)/135,0,1);
  lerp3Into(_env.sunCol,[1,.95,.85],[1,.52,.22],k);
  lerp3Into(_env.skyTop,[.16,.48,.86],[.18,.22,.46],k);
  lerp3Into(_env.skyHor,[.78,.84,.88],[.98,.56,.32],k);
  lerp3Into(_env.hemiGround,[.36,.32,.26],[.26,.18,.15],k);
  lerp3Into(_env.fogCol,[.80,.82,.84],[.92,.56,.38],k);
 }else{
  const k=clamp((mins-1095)/55,0,1);
  lerp3Into(_env.sunCol,[1,.52,.22],[.22,.28,.45],k);
  lerp3Into(_env.skyTop,[.18,.22,.46],[.03,.05,.12],k);
  lerp3Into(_env.skyHor,[.98,.56,.32],[.08,.12,.22],k);
  lerp3Into(_env.hemiGround,[.26,.18,.15],[.07,.08,.12],k);
  lerp3Into(_env.fogCol,[.92,.56,.38],[.06,.09,.17],k);
 }
 return _env
}
// Clear foreground objects between the follow camera and the active character.
function inTheWay(x,z,r){
 const vx=x-camera.x,vz=z-camera.z,l=vx*sy+vz*cy;
 return l>-r&&l<hypot(player.x-camera.x,player.z-camera.z)-.15&&abs(vx*cy-vz*sy)<r
}
// For a still camera the room does not need to be rasterized again.
function drawApartment(){
 const key=!graphics?[camera.x,camera.y,camera.z,camera.yaw,camera.pitch,X,Y,F].map(n=>Math.round(n*100000)).join('/'):'';
 if(!graphics&&still?.key===key){pix.set(still.color);zb.set(still.depth);return}
 for(let j=flatIndex;j<batches.length;j++)draw(batches[j].faces);
 if(!graphics&&key===lastRoom){
  if(!still)still={color:new Uint32Array(pix.length),depth:new Float32Array(zb.length)};
  still.key=key;still.color.set(pix);still.depth.set(zb)
 }
 lastRoom=key
}
let lastRoom='';
function scene(){
 begin();
 if(inside){
  drawApartment();
  origin(0,3.53,-80,clock*2.8);
  pole(0,0,0,.18,.42,steel);box(0,0,0,2.28,.08,.19,woods);box(0,0,0,.19,.08,2.28,woods);
  origin();
  if(S.clean<65)for(let i=0;i<6;i++)oval(1.36+i*.21,.472,-80.55+sin(i*17)*.131,.069,.019,.056,i%2?0xe0a649:cream,8);
  flush()
 }else{
  districtScene();
  for(let [x,z,h] of trees){
   const dist=hypot(x-camera.x,z-camera.z);
   if(inTheWay(x,z,1.02)||!visible(x,h*.49,z,h*.84,74))continue;
   if(dist<38){
    // 3D crossed banyan/neem canopy planes so trees keep full volume from any angle
    const w=h*1.06,hh=h*.91;
    origin(x,0,z,0);wall(0,0,0,w,hh,'tree',1.02);
    origin(x,0,z,PI*.5);wall(0,0,0,w,hh,'tree',.94);
   }else{
    origin(x,0,z,atan2(x-camera.x,z-camera.z));wall(0,0,0,h*1.08,h*.91,'tree',1.02)
   }
  }
  flush();
  streetDirections();jobDraw();
  if(night<.72){
   const kiteCols=[0xff4b3e,0xffca28,0x19b5a0,0xe040fb,0x29b6f6,0xff7043];
   for(let i=0;i<6;i++){
    const a=i*1.047+clock*.07,rad=22+i*5.5;
    const kx=player.x+sin(a)*rad,kz=player.z+cos(a)*rad,ky=23+i*2+sin(clock*1.5+i*2.1)*1.4;
    if(!visible(kx,ky,kz,2.2,68))continue;
    origin(kx,ky,kz,a+sin(clock*2+i)*.25);
    const col=kiteCols[i%kiteCols.length];
    quad(point(0,.68,0),point(.52,0,0),point(0,-.68,0),point(-.52,0,0),col,'',1.05);
    tri(point(0,-.68,0),point(.15,-1.28,.18*sin(clock*6+i)),point(-.15,-1.28,.18*cos(clock*6+i)),0xfff6d4,'',1)
   }
   flush()
  }
  if(graphics&&night>.28){
   for(let i=0;i<14;i++){
    const a=i*2.4+clock*.18,r=4.5+(i%5)*3.4;
    const fx=player.x+sin(a)*r,fz=player.z+cos(a)*r,fy=1.1+(i%4)*.75+sin(clock*2.2+i)*0.4;
    if(!visible(fx,fy,fz,.5,36))continue;
    origin(fx,fy,fz,camera.yaw);
    wall(0,-.15,0,.3,.3,'lamp')
   }
   flush()
  }
  for(let c of traffic)if(!inTheWay(c.x,c.z,1.24)&&visible(c.x,1,c.z,2.55,76)){const k=c.kind;shade(c,c.bike?1.15:k==='auto'?2.2:k==='suv'||k==='pickup'?3.1:2.9,c.bike?2.34:k==='auto'?3.1:k==='pickup'?5.6:k==='sedan'||k==='taxi'||k==='sports'?5.2:4.6);auto(c)}
  flush()
 }
 let cast=inside?heroes:[player,...crowd];
 for(let d of cast)if(visible(d.x,0,d.z,2,47))shade(d,d.ride?(d.car?2.62:1.17):.94,d.ride?(d.car?4.7:2.1):.68);
 flush();
 for(let d of cast)if(d!==player&&(choosing||!inTheWay(d.x,d.z,d.car?1.68:.52)))person3(d,clock);
 flush();
 if(choosing||hypot(camera.x-player.x,camera.z-player.z)>1.54)person3(player,clock,true);
 flush();
 if(graphics){
  const env=vadodaraEnv(S.t);
  env.lamps.length=0;
  if(!inside&&night>.05){
   let lampN=0;
   for(let idx=0;idx<posts.length;idx++){
    const p=posts[idx],x=p[0],y=p[1],z=p[2];
    if(!visible(x,y,z,1.5,64))continue;
    origin(x,y,z,camera.yaw);wall(0,-.94,0,1.88,1.88,'lamp');
    const dd=(x-camera.x)**2+(z-camera.z)**2;
    if(dd<3200){
     let pos=lampN<10?lampN++:-1;
     if(pos<0){
      let worst=0;for(let j=1;j<10;j++)if(_lampDists[j]>_lampDists[worst])worst=j;
      if(dd<_lampDists[worst])pos=worst;
     }
     if(pos>=0){_lampDists[pos]=dd;_lampSlots[pos][0]=x;_lampSlots[pos][1]=y-.2;_lampSlots[pos][2]=z}
    }
   }
   for(let i=0;i<lampN;i++)env.lamps.push(_lampSlots[i]);
  }
  const headOn=typeof headlights==='boolean'?headlights:true;
  const vk=player?.vehicle?.kind||(player?.car?['suv','sports','sports','sedan'][player.id%4]:'');
  const isAuto=vk==='auto',fwdOff=player?.car?(isAuto?1.18:vk==='pickup'?2.44:vk==='suv'?2.30:vk==='sports'?2.28:vk==='sedan'||vk==='taxi'?2.22:1.92):.72;
  const hv=env.headlight;
  if(player&&!inside&&player.ride&&headOn){
   const sa=sin(player.a),ca=cos(player.a);
   hv[0]=player.x+sa*fwdOff;hv[1]=vk==='sports'?.65:vk==='suv'||vk==='pickup'?1.0:.92;hv[2]=player.z+ca*fwdOff;hv[3]=1;
   hv[4]=sa;hv[5]=-.14;hv[6]=ca;hv[7]=vk==='sports'?34:28;
   if(night>.15){
    const spread=player.car&&!isAuto?(vk==='sports'?.68:vk==='suv'||vk==='pickup'?.66:.58):0,hy=player.car?(isAuto?.86:vk==='sports'?.56:vk==='suv'||vk==='pickup'?.94:.72):.95;
    for(const s of (spread?[-1,1]:[0])){
     origin(player.x+sa*fwdOff+ca*s*spread,hy,player.z+ca*fwdOff-sa*s*spread,camera.yaw);
     wall(0,-.32,0,.72,.72,'lamp')
    }
   }
  }else{hv[3]=0}
  env.time=clock;env.outside=inside?0:1;env.night=night;env.wind=1;
  graphics.setEnv(env);
  graphics.finish();return
 }
 ctx.putImageData(screen,0,0);
 if(!inside&&night>.05){
  ctx.fillStyle='rgba(13,22,56,'+night*.59+')';ctx.fillRect(0,0,W,H);
  for(let p of posts){
   const v=project(...p);if(!v)continue;
   const x=v[0]*W,y=v[1]*H,size=F*.94/v[2];if(x<0||x>W||y<0||y>H||v[2]>zb[(y|0)*W+(x|0)]**-1+.2)continue;
   const light=ctx.createRadialGradient(x,y,0,x,y,size);
   light.addColorStop(0,'#fffcca');light.addColorStop(.16,'#ffca6899');light.addColorStop(1,'#ffb33d00');ctx.fillStyle=light;ctx.fillRect(x-size,y-size,size*2,size*2)
  }
 }
}
const marks=new Map(),labels=[];
let hudPass=0;
function pin(id,str,cmd,x,y,z,ic='pin',major=false){
 let p=project(x,y,z);
 if(!p||p[0]<.04||p[0]>.96||p[1]<.125||p[1]>.79)return;
 const dep=!graphics&&zb[(p[1]*H|0)*W+(p[0]*W|0)];
 if(dep&&1/dep+.6<p[2])return;
 const sx=p[0]*innerWidth,sy=p[1]*innerHeight,half=ic==='chat'?42:67;
 if(sx<half||sx>innerWidth-half||sy<104||sx<half+245&&sy<(folded?176:338)&&innerWidth>680||labels.some(q=>abs(sx-q[0])<half+q[2]&&abs(sy-q[1])<36))return;
 labels.push([sx,sy,half]);
 let el=marks.get(id);
 if(!el){
  el=document.createElement('button');el.className='floatpin';el.dataset.act=cmd;
  el.innerHTML=icon(ic,16)+'<span></span>';marks.set(id,el);markLayer.appendChild(el)
 }
 if(el.lastElementChild.textContent!==str)el.lastElementChild.textContent=str;
 el.classList.toggle('vehiclePin',cmd.startsWith('board:'));el.classList.toggle('major',major);el.style.left=p[0]*100+'%';el.style.top=p[1]*100+'%';el.seen=hudPass;if(el.hidden)el.hidden=false
}
let ridingHud=null;
function HUD(){
 if(!started||choosing)return;
 jobUpdate();gpsHUD();labels.length=0;hudPass++;
 let nearest=3.1;focus=null;
 function candidate(dist,cmd,text){if(dist<nearest){nearest=dist;focus={cmd,text}}}
 if(!inside){
  for(const k in sites){
   const s=sites[k],x=s[0],z=s[1];
   const d=hypot(x-player.x,z-player.z),cmd='place:'+k;
   candidate(d,cmd,k==='home'?'Enter Flat 102':sectors[k]+' • Activities')
  }
  for(const d of crowd)if(d.key){
   const r=hypot(d.x-player.x,d.z-player.z),n=locals[d.key][0],cmd='talk:'+d.key;
   candidate(r,cmd,'Talk to '+n)
  }else if(d.slot!=null){
   const r=hypot(d.x-player.x,d.z-player.z),n=passerNames[d.slot%passerNames.length],cmd='ped:'+d.slot;
   candidate(r,cmd,'Talk to '+n)
  }
 }else{
  candidate(hypot(player.x,player.z+84),'door','Step Outside');
  candidate(hypot(4.32-player.x,player.z-(-80)),'work','Kitchen & Chores')
 }
 for(let d of heroes)if(inside&&d!==player){
  const r=hypot(d.x-player.x,d.z-player.z),n=people[d.id][0];
  candidate(r,'friend:'+d.id,'Talk to '+n)
 }
 if(!inside){
  let best=5.6;
  for(const c of traffic){
   const r=hypot(c.x-player.x,c.z-player.z);
   if(r<best&&!player.ride){
    const label=(c.bike?'Ride ':'Drive ')+vehicleName(c);
    if(!focus||focus.cmd.startsWith('board:')||r<3.4||r<nearest+1.15){best=r;focus={cmd:'board:'+c.slot,text:label}}
   }
  }
  if(player.ride){
   const vInfo=player.vehicle||{kind:player.car?['suv','sports','sports','sedan'][player.id%4]:'bike',bike:!player.car};
   focus={cmd:'leave',text:(vInfo.bike?'Get off ':'Exit ')+vehicleName(vInfo)}
  }
 }
 for(let e of marks.values())if(!e.hidden)e.hidden=true;
 const next=focus?.text||'';
 if(next!==focusLine){focusLine=next;prompt.hidden=!next;prompt.innerHTML='<kbd>E</kbd>'+icon('chat',16)+next}
 $('bike').hidden=inside;$('bike').classList.toggle('boost',player.ride);
 $('bike').title=player.ride?(player.car?'Exit Car':'Get off Scooter'):'Scooter';
 if(player.ride!==ridingHud){
  ridingHud=player.ride;$('jump').innerHTML=ridingHud?icon('pause',19):icon('jump',23)
 }
 radar()
}
function radar(){
 const g=mapCtx;g.fillStyle='#273537';g.fillRect(0,0,216,216);
 g.save();g.translate(108,108);g.rotate(-camera.yaw);
 if(inside){g.scale(14,-14);g.translate(-player.x,-player.z);g.fillStyle='#969378';g.fillRect(-5.5,-84.5,11,9);g.fillStyle='#57594c';for(let a of roomWalls)g.fillRect(a[0],a[2],a[1]-a[0],a[3]-a[2])}
 else actualRadar(g);
 for(let d of heroes)if(inside&&d!==player){g.beginPath();g.arc(d.x,d.z,inside?.27:1.06,0,TAU);g.fillStyle='#56e4ad';g.fill()}
 g.restore();g.save();g.translate(108,108);g.rotate(player.a-camera.yaw);g.beginPath();g.moveTo(0,-19);g.lineTo(14,14);g.lineTo(0,8);g.lineTo(-14,14);g.closePath();g.fillStyle='#ffd035';g.fill();g.lineWidth=3;g.strokeStyle='#141d24';g.stroke();g.restore()
}
function bind(){
 const tuck=()=>{$('guide').hidden=true};
 window.addEventListener('pointerdown',tuck,{once:true});window.addEventListener('keydown',tuck,{once:true});
 const stop=()=>{worldKeys.clear();control.x=control.z=0;stick=null;pan=null;$('knob').style.transform=''};
 let stick=null,pan=null;
 window.addEventListener('blur',()=>{stop();record()});
 window.addEventListener('pagehide',record);
 document.addEventListener('visibilitychange',()=>{stop();if(document.hidden)record()});
 let resizing;
 window.addEventListener('resize',()=>{clearTimeout(resizing);resizing=setTimeout(()=>{if(started)size()},100)});
 window.addEventListener('keydown',e=>{
  if(choosing){if(!e.repeat&&/^[1-4]$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();choose(+e.key-1)}else if(e.key!=='Tab'&&e.key!=='Enter'&&e.code!=='Space')e.stopImmediatePropagation();return}
  if(modal.open||!started||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','KeyE','KeyV','KeyF','KeyR','KeyC','Space','ShiftLeft','ShiftRight'].includes(e.code)){
   e.preventDefault();e.stopImmediatePropagation();worldKeys.add(e.code);
   if(!e.repeat){
    const what={KeyE:'select',KeyV:'bike',KeyF:(player?.ride||focus?.cmd?.startsWith('board:'))?'select':'work',KeyR:'sprint',Space:'jump',KeyC:'zoom'}[e.code];
    if(what)invoke(what)
   }
  }
 },true);
 window.addEventListener('keyup',e=>worldKeys.delete(e.code));
 function joy(e){
  const rect=$('stick').getBoundingClientRect(),x=e.clientX-rect.left-rect.width*.5,y=e.clientY-rect.top-rect.height*.5;
  const len=max(hypot(x,y),rect.width*.34);
  control.x=x/len;control.z=-y/len;
  $('knob').style.transform='translate('+control.x*rect.width*.3+'px,'+(-control.z*rect.width*.3)+'px)'
 }
 $('stick').onpointerdown=e=>{e.preventDefault();$('stick').setPointerCapture(e.pointerId);stick=e.pointerId;joy(e)};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pan=e.pointerId;turn=[e.clientX,e.clientY];canvas.classList.add('grab')};
 canvas.oncontextmenu=e=>e.preventDefault();
 window.addEventListener('pointermove',e=>{
  if(e.pointerId===stick)joy(e);
  else if(e.pointerId===pan){
   yaw-=(e.clientX-turn[0])*(e.pointerType==='touch'?.007:.005);pitch=clamp(pitch+(e.clientY-turn[1])*.004,-.145,.69);
   turn=[e.clientX,e.clientY]
  }
 });
 function up(e){
  if(e.pointerId===stick){stick=null;control.x=control.z=0;$('knob').style.transform=''}
  if(e.pointerId===pan){pan=null;canvas.classList.remove('grab');record()}
 }
 window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
 document.addEventListener('click',e=>{
  let b=e.target.closest('[data-act]');if(b)invoke(b.dataset.act)
 });
 canvas.onwheel=e=>{follow=clamp(follow+e.deltaY*.003,2.67,5.88)};
 modal.addEventListener('close',stop);
}
// Use a sustained load window, so a one-off asset upload cannot force a resize.
let timing=0,frames=0,late=0,quiet=0;
function adaptCost(ms,gap){
 timing+=min(ms,60);if(gap>23&&gap<100)late++;
 if(++frames<24)return;
 const avg=timing/frames;
 const over=avg>18.5||late>11;
 const spare=avg<10&&late<3;
 let next=quality;
 if(over)next=max(graphics?.6:.5,quality-(avg>27?.14:.08));
 quiet=spare?quiet+1:0;
 if(quiet>=4){next=min(1,quality+.05);quiet=0}
 frames=timing=late=0;
 if(abs(next-quality)>.01){quality=next;size()}
}
let wasPaused=false;
function animate(now){
 requestAnimationFrame(animate);
 const gap=now-previous;previous=now;
 const talking=modal.open&&pane==='conversation'&&conversation;
 if(document.hidden||modal.open&&!talking){
  worldKeys.clear();wasPaused=true;return
 }
 const dt=wasPaused?1/60:clamp(gap/1000,.001,.1);wasPaused=false;
 const t=performance.now();
 clock+=dt;
 if(choosing){
  introCamera();if(rising)riseFrame();scene();
  if(!rising)adaptCost(performance.now()-t,gap);
  return
 }
 const n=Math.ceil(dt*90),step=dt/n;
 if(!talking){conversation=null;dialogMix*=Math.exp(-dt*7)}
 for(let i=0;i<n;i++){
  if(!talking)move(step);
  others(step);
  if(talking)converse(step)
 }
 const wide=innerWidth>820;
 X=W*(.5-(wide?.164:0)*dialogMix);
 Y=H*(.5-(wide?0:.25)*dialogMix);
 night=clamp((S.t-1050)/74,0,1);
 scene();
 if(!talking&&now-lastHud>80){HUD();lastHud=now}
 adaptCost(performance.now()-t,gap)
}
async function main(){
 await Promise.all(['shirts','heads','sky','tree','palace','road','apt','map','home','cricket'].map(async k=>{
  const img=new Image();img.src='art/'+k+'.webp';await img.decode();media[k]=img
 }));
 await document.fonts.load('bold 22px Baroda').catch(()=>{});
 if(S.gfx&&graphics)graphics.setGfx(S.gfx);
 texturesInit();street();flatIndex=batches.length;flat();buildPeople();size();bind();if(!S.ended)entrance();else resetWorld(true);
 started=true;window.city={snapshot(){if(graphics)scene();return canvas},sync,invoke,map:openAtlas,nearbyTip(){return 'Closest area is '+sectors[district(player.x,player.z,S.loc)]+'. Check the city map!'}, inside:()=>inside,enter:()=>door(true),act,startJob,
  riding:()=>!!player?.ride,headlights:()=>typeof headlights==='boolean'?headlights:true,
  setGfx(mode){if(graphics){graphics.setGfx(mode);size()}},
  continueJob(){dismiss();if(courier)faceRoute()},
  cancelJob(){stopJob();dismiss();record();toast('Job cancelled.')},reset(){resetWorld(false);record()},record};
 record();paint();scene();if(!choosing)HUD();
 document.body.classList.add('roaming');stage.hidden=false;
 if(inside)prepareNeighbourhood(sites.home[0],sites.home[1]);
 $('loading').remove();previous=performance.now();requestAnimationFrame(animate)
}
main().catch(err=>{console.error(err);$('loading').remove();stage.hidden=true;document.body.classList.remove('roaming');toast('Reload the page to open the city.')});


})();
