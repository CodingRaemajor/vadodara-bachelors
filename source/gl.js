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
