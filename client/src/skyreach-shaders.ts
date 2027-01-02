import { fighterCutout } from "./arena-visibility";

// All four materials share one 64 KiB, repeating noise texture. Sampling it at
// different scales keeps the wind moving across foliage, shadow and stone.
const grain = `
uniform sampler2D grain;
uniform float time;
uniform float reduced;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
float mist(vec2 p){return .62*noiseAt(p)+.26*noiseAt(2.07*p)+.12*noiseAt(4.31*p);}
`;

export const surfaceVertex = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 p;
void main(){
  p=position;
  gl_Position=worldViewProjection*vec4(p,1.);
}`;

export const skyPixel = `
precision highp float;
varying vec3 p;
uniform vec3 cameraPosition;
${grain}
void main(){
  vec3 ray = normalize(p-cameraPosition);
  float h=ray.y;
  vec3 c=mix(vec3(.84,.72,.56),vec3(.135,.42,.71),smoothstep(-.23,.16,h));
  vec3 sun=normalize(vec3(-.54,.005,.84));
  float s=length(ray-sun);
  c+=vec3(1.,.58,.26)*(.083/(s+.058)+.88*(1.-smoothstep(.043,.047,s)));
  vec3 moon=normalize(vec3(.29,.006,.93));
  float d=length(ray-moon);
  // The planet and rings span under 0.36 in ray space. Outside that patch
  // none of the sharply banded detail or trigonometry contributes.
  if(d<.40){
    float aura=1.-smoothstep(.15,.26,d);
    c+=vec3(.19,.18,.16)*aura;
    vec2 satellite=(ray.xy-moon.xy)/.174;
    vec3 normal=vec3(satellite,sqrt(max(.0,1.-dot(satellite,satellite))));
    float sunward=smoothstep(-.6,.59,dot(normal,vec3(-.86,.19,.28)));
    float bands=mist(vec2(satellite.x*4.,satellite.y*23.+satellite.x*8.+normal.z*9.));
    vec3 planet=mix(vec3(.19,.27,.54),vec3(.96,.75,.48),sunward*.9);
    planet+=vec3(.26,.17,.08)*(bands-.43)+.24*pow(min(1.,d/.174),10.);
    float ring=length(vec2(satellite.x,(satellite.y-.29*satellite.x)*4.));
    float orbit=(smoothstep(1.35,1.43,ring)-smoothstep(1.81,1.825,ring))*(.8+.16*cos(ring*146.));
    float disk=(1.-smoothstep(.173,.174,d));
    c=mix(c,planet,.84*disk*smoothstep(-.26,-.04,h));
    c+=vec3(.35,.28,.23)*orbit*step(.0,ray.z)*(1.-disk*step(.29*satellite.x,satellite.y));
  }
  vec2 q=ray.xz/(abs(h)+.07)*3.2;
  float cloud=mist(q+vec2(time*.03,0.))+(reduced>.5 ? .09 : .18*mist(q*4.6-time*.012));
  float depth=smoothstep(.22,.80,cloud);
  vec3 ocean=mix(vec3(.15,.43,.58),vec3(.55,.79,.80),depth);
  ocean=mix(ocean,vec3(.99,.90,.73),smoothstep(.61,.88,cloud));
  c=mix(c,ocean, .92*smoothstep(.096,.42,-h));
  c=mix(c,vec3(1.,.93,.75),smoothstep(.68,.87,cloud)*smoothstep(.04,.26,h));
  gl_FragColor=vec4(c,1.);
}`;

export const grassPixel = `
precision highp float;
varying vec3 p;
uniform float edge,atmosphere;
uniform vec3 pillar;
${grain}
float stripe(float r,float w){return 1.-smoothstep(w,w+.05,abs(r));}
void main(){
  vec2 q=p.xz;
  float r=length(q);
  if(r>edge+.08) discard;
  float stone=noiseAt(q*16.);
  float grainy=noiseAt(q*3.2);
  float flecks=reduced>.5?stone:noiseAt(q*32.);
  float soil=mist(q*.61);
  float aged=soil*.53+grainy*.26+stone*.21;
  vec2 post=abs(q)-pillar.xy;
  float dis=length(post);
  float rut=abs(r-10.)+1.6*aged;
  float road=min(rut,abs(q.y)*.71)+aged*3.;
  float wear=smoothstep(3.,6.,road)*smoothstep(4.,8.,r);
  float grass=smoothstep(.34,.79,wear+1.46*(aged-.56));
  grass=max(grass,smoothstep(edge-3.1,edge-.3,r+aged*1.6));
  grass=max(grass,1.-smoothstep(pillar.z+.25,pillar.z+1.,dis+.86*(aged-.5)));
  vec3 dust=mix(vec3(.46,.258,.146),vec3(.90,.69,.397),aged);
  vec3 moss=mix(vec3(.115,.306,.16),vec3(.65,.78,.247),aged);
  vec3 earth=mix(dust,moss,grass);
  earth+=vec3(.13,.105,.07)*smoothstep(.89,.99,flecks)+.068*(flecks-.5);
  // Sandstone sun compass, broken into alternating brass inlays.
  if(r<4.2){
    float a=atan(q.y,q.x);
    float arc=cos(a*16.);
    float ray=cos(a*8.);
    float mark=max(stripe(r-3.66,.063),stripe(r-4.1,.033));
    mark=max(mark,stripe(r-3.89,.116)*step(.25,arc));
    mark=max(mark,stripe(r-2.58-.65*ray,.088));
    mark=max(mark,stripe(r-1.42,.07));
    mark=max(mark,stripe(r-.97,.09));
    mark=max(mark,stripe(r-2.,.57)*smoothstep(.89,.96,ray));
    mark*=smoothstep(.15,.53,aged);
    earth=mix(earth,vec3(.38,.17,.078),mark*.57);
  }else if(r>edge-1.1){
    float rim=max(stripe(r-edge+.24,.105),stripe(r-edge+.56,.047));
    rim=max(rim,stripe(r-edge+.87,.17)*step(.43,cos(atan(q.y,q.x)*80.)));
    earth=mix(earth,vec3(.97,.79,.35),rim*.89);
  }
  // Contact shadows at the bases; long, penumbral shadows follow the key.
  vec2 delta=q-sign(q)*pillar.xy;
  vec2 dir=vec2(3.9,3.12);
  float k=clamp(dot(delta,dir)/dot(dir,dir),0.,1.);
  float shade=(1.-smoothstep(.74,1.53,length(delta-dir*k)))*.44;
  shade+=.50*(1.-smoothstep(.74,2.52,dis));
  shade+=.32*smoothstep(edge-1.6,edge+.2,r);
  shade+=.39*smoothstep(16.8,17.4,-q.x)*(1.-smoothstep(4.4,5.1,abs(q.y-2.37)));
  vec2 gust=q*.09+vec2(-time*.055,time*.015);
  float breeze=smoothstep(.2,.82,reduced>.5 ? .15+.7*noiseAt(gust) : mist(gust));
  earth*=mix(vec3(.84,.90,.97),vec3(1.13,1.07,1.),breeze);
  earth=mix(earth,earth*vec3(.22,.35,.47),shade);
  if(atmosphere>.5){
    // Clouds race across the open ring. The lee of each post stays cool.
    float wind=smoothstep(.22,.78,breeze+.35*(soil-.5));
    earth*=mix(vec3(.69,.77,1.),vec3(1.12,1.08,.93),wind);
    float sun=1.-smoothstep(.0,7.,r);
    earth+=vec3(.25,.145,.051)*sun*(.57+.43*wind);
    float die=stripe(r-3.52,.04)+stripe(r-1.11,.03);
    earth+=vec3(1.,.75,.28)*die*(.27+.62*wind);
    vec3 silk=q.x<0.?vec3(.08,.51,1.):vec3(1.,.24,.06);
    float dust=1.-smoothstep(1.4,3.8,dis);
    earth+=silk*(.22*dust+.57*stripe(dis-1.63,.036))*(1.-.45*shade);
  }
  gl_FragColor=vec4(earth,1.);
}`;

// The fourth colour channel encodes motion: fabric/grass weight, waterfalls,
// lanterns, spectators, and the sliding portcullises. No per-piece updates.
export const sceneryVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform float time,gate;
varying vec3 p,n;
varying vec4 tint;
void main(){
  p=position;
  tint=color;
  n=normal;
  if(color.a>0. && color.a<=1.){
    float breeze=sin(2.85*time-p.x*1.5+p.z*.8+.73*p.y);
    p.x+=color.a*.25*(.72+breeze);
    p.z+=color.a*.19*sin(4.27*time+1.57*p.x-2.2*p.y);
    p.y+=color.a*.096*breeze;
  }else if(color.a==4.) p.y+=.113*sin(time*4.+position.x*.65+position.z);
  else if(color.a==5.) p.y+=gate*5.7;
  else if(color.a==6.) p.y+=.23*sin(time*4.+position.x*.65+position.z)+.32*sin(time*6.+position.x*11.);
  else if(color.a>=7.){
    p.y+=.85*sin(position.x*.13+time*.86)+.42*(color.a-7.)*sin(5.*time+position.x*.8);
    float turn=time*.071;
    p.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
  }
  gl_Position=worldViewProjection*vec4(p,1.);
}`;
export const sceneryPixel = `
precision highp float;
varying vec3 p,n;
varying vec4 tint;
uniform vec3 cameraPosition;
uniform vec3 fighter;
${grain}
${fighterCutout}
void main(){
  if(tint.a>4.99&&tint.a<5.01&&p.y>4.76)discard;
  if(coversFighter(p,cameraPosition,fighter,1.56,4.))discard;
  vec3 N=normalize(n);
  float key=max(0.,dot(N,normalize(vec3(-.65,1.,-.52))));
  float hemi=.51+.23*N.y;
  vec2 uv=abs(N.y)>.62?p.xz:vec2(dot(p.xz,vec2(N.z,-N.x)),p.y);
  float grainy=noiseAt(uv*9.);
  vec3 c=tint.rgb*(hemi*vec3(.91,.99,1.15)+vec3(.69,.61,.41)*key);
  c*=.77+.22*noiseAt(uv*1.13)+.18*grainy;
  c+=vec3(.20,.15,.07)*pow(max(0.,dot(normalize(cameraPosition-p),reflect(normalize(vec3(.65,-1.,.52)),N))),13.);
  if(tint.a>1.99&&tint.a<2.1){
    float wave=noiseAt(vec2(uv.x*5.,p.y*.75+time*5.));
    c=tint.rgb*(.8+.35*wave)+.11*grainy;
  }
  if(tint.a>2.99&&tint.a<3.1){
    float twinkle=pow(max(.0,sin(2.4*time+N.z*8.+p.z)),8.);
    c=tint.rgb*(.86+.44*key+.16*N.x)+vec3(.35*twinkle+.21*key);
  }
  float haze=.61*smoothstep(27.,67.,length(p.xz))+.47*smoothstep(3.,21.,-p.y);
  c=mix(c,vec3(.57,.76,.81),min(.91,haze));
  gl_FragColor=vec4(c,1.);
}`;
