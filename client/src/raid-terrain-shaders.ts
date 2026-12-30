import { RawTexture, type Scene, Texture } from "@babylonjs/core";
import { randomStream } from "./raid-terrain-floor";

// Periodic, mipmapped fields shared by the stone, smoke and molten rock.
export function vaultNoise(scene: Scene) {
  const rand = randomStream(821);
  const bytes = new Uint8Array(256*256*4);
  const field = Float32Array.from({ length: 256*256 }, rand);
  const smooth = (n: number) => n*n*(3-2*n);
  const cell = (x: number,z: number,n: number) => field[(z&(n-1))*256+(x&(n-1))];
  function noise(x: number,z: number,n: number) {
    const u=x*n, v=z*n, i=Math.floor(u), j=Math.floor(v);
    const a=smooth(u-i), b=smooth(v-j);
    return (1-b)*((1-a)*cell(i,j,n)+a*cell(i+1,j,n)) +
      b*((1-a)*cell(i,j+1,n)+a*cell(i+1,j+1,n));
  }
  for (let j=0; j<256; j++) for(let i=0; i<256; i++){
    const x=i/256,z=j/256,h=(i+j*256)*4;
    let a=4,b=4;
    const px=x*8,pz=z*8;
    for(let u=Math.floor(px)-1;u<=Math.floor(px)+1;u++)for(let v=Math.floor(pz)-1;v<=Math.floor(pz)+1;v++){
      const dx=u+.18+.64*cell(u,v,8)-px, dz=v+.18+.64*cell(v,u+3,8)-pz;
      const d=dx*dx+dz*dz;
      if(d<a){b=a;a=d;}else if(d<b)b=d;
    }
    bytes[h]=255*(.48*noise(x,z,8)+.28*noise(x,z,16)+.14*noise(x,z,32)+.1*noise(x,z,64));
    bytes[h+1]=255*(.63*noise(x,z,4)+.24*noise(x,z,8)+.13*noise(x,z,32));
    bytes[h+2]=255*Math.min(1,(Math.sqrt(b)-Math.sqrt(a))*1.36);
    bytes[h+3]=255*rand();
  }
  const texture=RawTexture.CreateRGBATexture(bytes,256,256,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;
  return texture;
}

export const common = `
precision highp float;
uniform sampler2D grain;
uniform vec3 eye, focus, accent, lightTint, haze;
uniform float time, gate, gateView, room, phaseLight;
varying vec3 p;
const float pi=3.14159265;
vec3 atmosphere(vec3 colour) {
  float dist=length(eye-p);
  vec3 smoke=mix(haze*.83,vec3(.113,.066,.094),smoothstep(1.,13.,p.y));
  return mix(colour,smoke,smoothstep(21.,88.,dist)*.81);
}
float streak(vec2 q){
  return texture2D(grain,q).r;
}
`;

const flowing = `
vec3 magma(vec2 q,float speed){
  float t=time*speed;
  vec4 a=texture2D(grain, q*.048+vec2(.007,-.009)*t);
  vec2 curl=(a.rg-.5)*.069;
  vec4 b=texture2D(grain, q*.101+curl+vec2(.001,.013)*t);
  vec4 c=texture2D(grain, q*.255+curl*.8-vec2(.019,.011)*t);
  float heat=.58*a.r+.34*b.g+.17*c.r;
  float split=1.-smoothstep(.012,.13,b.b);
  float cracks=1.-smoothstep(.006,.042,c.b);
  float crust=1.-smoothstep(.3,.55,heat+split*.17);
  float fire=clamp(heat*1.04+split*.21+cracks*.1,0.,1.);
  vec3 colour=mix(vec3(.31,.02,.014),vec3(1.16,.172,.003),smoothstep(.29,.55,fire));
  colour=mix(colour,vec3(1.32,.68,.019),smoothstep(.5,.76,fire));
  colour+=vec3(.24,.39,.36)*smoothstep(.65,.94,fire);
  return mix(colour,vec3(.15,.037,.053)*(.68+b.r),crust);
}
`;

export const surfaceVertex = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 p;
void main(){
  p=position;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

export const floorFragment = `${common}${flowing}
uniform sampler2D masonry;
uniform float eruption;
void main(){
  vec2 q=p.xz;
  float r=length(q);
  vec4 coarse=texture2D(grain,q*.122);
  vec4 grit=texture2D(grain,q*.395);
  vec2 broken=q+(coarse.rg-.5)*.48+(grit.rg-.5)*.16;
  vec4 stone=texture2D(masonry,broken/56.+.5);
  float height=.64*coarse.r+.36*grit.r;
  float fissure=(1.-smoothstep(.006,.043,coarse.b))*smoothstep(.38,.6,grit.r);
  float grainy=(grit.a-.5)*.161+(coarse.a-.5)*.115;
  float shale=streak(vec2(q.x*.082,(q.y+q.x*.46+coarse.g*.68)*.48));
  float ash=smoothstep(.32,.68,streak(q*.026+broken*.012));
  vec3 rock=stone.rgb*(.34+height*.89+grainy-fissure*.33+shale*.27+.26*ash);
  // A low-angle specular lobe follows the camera across the dark stone.
  vec3 viewDir=normalize(eye-p);
  vec3 n=normalize(vec3(grit.g-.5,2.4,coarse.r-.5));
  vec3 reflected=reflect(-viewDir,n);
  float glimmer=pow(max(0.,dot(reflected,normalize(vec3(-.32,.68,.79)))),13.);
  rock+=glimmer*(.014+.129*smoothstep(.35,.8,height))*mix(accent,vec3(.7,.78,1.),.68);
  rock+=accent*(.015+.05*coarse.g)*smoothstep(.45,.7,coarse.r);
  float ember=.8+.14*sin(time*1.7+coarse.g*8.)+.06*sin(time*3.1+q.x);
  float edge=smoothstep(21.-phaseLight*7.,28.,r)*ember;
  rock=rock*(1.-edge*.34)+vec3(.48,.102,.016)*edge*edge*(.47+height);
  float x=abs(p.x);
  vec3 col=rock;
  if(stone.a<.998) {
    vec3 lava=magma(q*1.26,1.);
    vec3 vein=mix(vec3(.92,.178,.018),vec3(1.46,.65,.131),smoothstep(.15,.83,grit.r));
    col=mix(mix(vein*ember,lava,.61),rock,stone.a);
    col+=vec3(.47,.27,.055)*(1.-stone.a)*phaseLight*ember;
  }
  if(room>9.5){
    // Ragnaros rises out of a pool. A single pressure wave runs across the
    // lava on each emergence. The surface cools when the Sons take over.
    float vent=length(q-vec2(0.,5.));
    if(vent<8.){
      float submerged=1.-smoothstep(.0,.32,abs(phaseLight-.6));
      float pool=2.24+.32*phaseLight+eruption*.62-submerged*.57;
      float bank=vent+(coarse.r-.5)*1.01+(grit.r-.5)*.57;
      float wake=exp(-2.2*abs(vent-7.5*(1.-eruption)))*eruption;
      vec3 liquid=magma(q*.82,3.8)*(1.26-.68*submerged)+vec3(.85,.44,.09)*wake;
      col=mix(col,liquid,1.-smoothstep(pool-.53,pool,bank));
      col+=vec3(.91,.18,.012)*(.66*exp(-abs(bank-pool))+.57*wake);
    }
    col+=accent*phaseLight*smoothstep(13.,25.,r)*(.08+.21*height)*ember;
  }
  // An unbroken procession of turquoise arrows points to the unlocked door.
  vec2 towards=q-vec2(0.,22.);
  float center=length(towards);
  float pulse=.87+.13*sin(time*3.6);
  float track=smoothstep(-18.,-10.,q.y)*(1.-smoothstep(18.,20.,q.y));
  float phase=fract((q.y+x*.55-time*2.)/3.);
  float chevron=(1.-smoothstep(.025,.069,abs(phase-.5)))*(1.-smoothstep(.77,1.04,x));
  vec3 exitTint=vec3(.19,1.,.83);
  float rune=1.-smoothstep(.041,.14,abs(center-2.42));
  col+=gate*exitTint*(track*chevron*.64 + pulse*(rune*.89+.35*exp(-center*.47)));
  if(room<9.5) col+=vec3(.3,.054,.003)*(1.-gate)*exp(-center*.68);
  gl_FragColor=vec4(atmosphere(col),1.);
}`;

export const lavaFragment = `${common}${flowing}
void main() {
  vec3 fire=magma(p.xz,1.)*(1.12+phaseLight*.33);
  float fog=smoothstep(32.,80.,length(p.xz));
  gl_FragColor=vec4(atmosphere(mix(fire, haze*1.09, fog*.62)),1.);
}`;

export const forgeVertex=`
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
#ifdef ROTATE
attribute vec4 pivot;
uniform float time;
vec3 turn(vec3 point,vec3 axis,float angle){
  return point*cos(angle)+cross(axis,point)*sin(angle)+axis*dot(axis,point)*(1.-cos(angle));
}
#endif
varying vec3 p, norm;
varying vec4 tint;
void main(){
  p=position;
  norm=normal;
#ifdef ROTATE
  bool vertical=pivot.w<0.;
  vec3 axis=vertical ? vec3(0.,1.,0.) : vec3(-sin(pivot.w),0.,cos(pivot.w));
  float phase=time*(vertical ? .43*sign(pivot.x) : .20);
  p=pivot.xyz+turn(position-pivot.xyz,axis,phase);
  norm=turn(normal,axis,phase);
#endif
  tint=color;
  gl_Position=worldViewProjection*vec4(p,1.);
}`;

export const stoneHeader=`${common}
varying vec3 norm;
varying vec4 tint;
uniform float outer;
void main() {
  vec3 v=normalize(eye-p);
  float outside=outer;
#ifdef ROTATE
  outside=step(24.,length(p.xz));
#endif
  // Split open the foreground wall when looking into the arena. Stable screen
  // dithering keeps silhouettes legible during a turn without alpha sorting.
  if(p.y>.26){
    vec3 axis=eye-(focus+vec3(0.,1.,0.));
    float face=dot(p.xz,normalize(-axis.xz));
    float fade=outside * (1.-smoothstep(-14.,-10.,face));
    float along=dot(eye-p,axis)/max(.001,dot(axis,axis));
    float across=length(eye-p-axis*along)/max(.2,along);
    if(along>0. && along<1.035) fade=max(fade,1.-smoothstep(1.55,2.02,across));
    if(fade>.0 && fract(dot(floor(gl_FragCoord.xy),vec2(.75487767,.56984029)))<fade) discard;
  }`;

export const forgeFragment=`${stoneHeader}
  vec3 n=normalize(norm);
  if(dot(n,v)<0.)n=-n;
  float tag=tint.w;
  vec2 q=abs(n.y)>.68 ? p.xz : (abs(n.x)>abs(n.z) ? p.zy : p.xy);
  vec4 textureA=texture2D(grain,q*.119);
  vec4 textureB=texture2D(grain,q*.391);
  float edge=pow(1.-abs(dot(n,v)),2.);
  float variation=.48*textureA.r+.52*textureB.r;
  float hot=.89+.09*sin(time*1.8+p.x*.72)+.04*sin(time*3.76+p.z);
  vec3 col=tint.rgb;
  if(tag<1.5){
    float metal=step(.5,tag);
    float diffuse=max(0.,dot(n,normalize(vec3(-.58,.82,-.36))));
    float rim=max(0.,dot(n,normalize(vec3(.56,.36,.78))));
    float shine=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.61,.87,-.37)))),13.);
    float cracks=(1.-smoothstep(.012,.08,textureA.b))*smoothstep(.41,.72,textureB.r);
    float under=(.36+.5*max(-n.y,0.))*(1.-smoothstep(-3.,6.,p.y));
    col*=.33+diffuse*.69+variation*.41+.14*(textureB.a-.5)-cracks*.23;
    col+=mix(accent,vec3(.75,.74,1.),.42)*(.041*max(0.,n.y)+rim*.12+edge*.049);
    col+=vec3(1.,.215,.053)*under*hot*(outside+.2);
    col+=shine*vec3(.9,.67,.41)*(.08+metal*.47)*variation;
    col+=vec3(.16,.063,.029)*metal*(edge+hot*variation);
    if(tag<.5) {
      // Folds of congealed basalt catch reflected light from below. Irregular
      // fissures in the skin carry the same heat and motion as the floor.
      vec2 layered=vec2(q.x*.081,(q.y+.13*q.x+textureA.g*.82+textureB.r*.25)*.46);
      vec4 band=texture2D(grain,layered);
      float strata=band.r*.74+band.g*.26;
      float broken=(1.-smoothstep(.02,.076,textureA.b))*smoothstep(.39,.75,band.g);
      float core=(1.-smoothstep(.17,.79,textureA.g))*(1.-smoothstep(1.,14.,p.y));
      float slash=1.-smoothstep(.01,.06,band.b);
      col*=.39+strata*1.02-.21*slash+textureB.a*.18;
      col+=vec3(.17,.068,.018)*(strata-.4)*(1.-metal);
      col+=vec3(1.23,.263,.028)*hot*core*(broken*1.76+slash*.14+.22);
      col+=vec3(.33,.087,.022)*hot*pow(max(0.,-n.y),2.);
    }
  }else if(tag<2.5){
    col*=hot*(1.23+textureA.r*.22+phaseLight*.34);
  }else if(tag<3.5){
    float facet=.5+.5*dot(n,normalize(vec3(-.66,.25,.58)));
    float veins=(1.-smoothstep(.01,.1,textureA.b))*.27;
    col=col*(.25+facet*.64+variation*.4)+edge*vec3(.48,.63,.77)+veins*accent;
    col+=.39*lightTint*pow(max(0.,n.y),5.)*hot;
    col+=phaseLight*accent*(.14+.27*edge+.08*sin(time*2.7+.8*p.y));
  }else if(tag<4.5){
    // Falling sheets shear into long, fine incandescent ribbons.
    float along=dot(p.xz,vec2(-n.z,n.x))/max(.001,length(n.xz));
    vec2 uv=vec2(along*.19+p.y*.014,p.y*.026+time*.185);
    vec4 a=texture2D(grain,uv);
    vec4 b=texture2D(grain,uv*vec2(2.61,1.44)+a.g*.086);
    float f=.48*a.g+.44*b.r+.15*textureA.r;
    col=mix(vec3(.76,.044,.008),vec3(1.53,.54,.016),smoothstep(.26,.65,f));
    col+=vec3(.38,.66,.29)*smoothstep(.47,.8,f);
    col+=vec3(.37,.21,.023)*(1.-smoothstep(-1.6,.17,p.y));
  }else if(tag<5.5){
    col=mix(vec3(1.02,.16,.025),vec3(.28,1.5,1.24),gate)*hot;
  }else if(tag<7.5){
    float fire=streak(vec2(q.x*.23,q.y*.16-time*.43)+textureA.r*.11);
    col=mix(vec3(.92,.084,.013),vec3(1.56,1.04,.36),smoothstep(.31,.77,fire));
  }else{
    col*=.61+.62*variation+.19*textureB.a+.28*max(0.,dot(n,normalize(vec3(.6,.32,-.7))));
    col+=lightTint*(.053*edge+.031*textureA.r*hot);
  }
  col+=vec3(.38,.14,.012)*outside*(1.-smoothstep(-2.,3.,p.y))*hot;
  gl_FragColor=vec4(atmosphere(col),1.);
}`;

export const skyFragment=`${common}
void main(){
  vec3 d=normalize(p-eye);
  vec2 q=d.xz/(1.35+d.y*.64);
  float cloud=streak(q*1.2+vec2(time*.004,-time*.003))*.74+streak(q*4.3-time*.006)*.26;
  vec3 col=mix(haze*(.82+cloud*.68),vec3(.051,.026,.057),smoothstep(.01,.58,d.y));
  col+=haze*cloud*cloud*.36;
  gl_FragColor=vec4(col,1.);
}`;

export const portalFragment=`${common}
void main(){
  vec2 q=vec2(p.x/2.63,(p.y-2.91)/3.12);
  float r=length(q);
  float a=atan(q.y,q.x);
  vec2 spiral=vec2(r*.71-time*.21, sin(a*3.+r*7.+time*1.42)*.12+r*.21);
  float f=.65*streak(spiral)+.35*streak(q*.65-time*.143);
  float rim=exp(-19.*abs(1.-r));
  vec3 energy=mix(vec3(.008,.102,.21),vec3(.11,.96,.78),smoothstep(.19,.89,f+r*.2));
  energy+=vec3(.7,1.,1.)*(rim+.14*pow(max(0.,sin(14.*r-time*3.44+a*2.)),12.));
  gl_FragColor=vec4(energy,gate*gateView*smoothstep(.0,.45,r+.16)*(.7+rim*.3));
}`;

export const emberVertex=`
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform mat4 viewProjection;
uniform float time, gate, gateView, eruption, phaseLight;
uniform vec3 eye, focus;
varying vec2 uv;
varying vec3 tint;
varying float energy;
void main(){
  uv=normal.xy;
  vec3 p=position;
  float k=fract(position.x*.535+position.z*.422+position.y*.345);
  float radius=abs(color.a);
  vec3 dir=normalize(focus-eye);
  vec3 right=normalize(cross(vec3(0.,1.,0.),dir));
  vec3 up=cross(dir,right);
  bool drift=color.a<0.;
  float t=fract(time*(.095+k*.14)+k*27.3);
  float h=radius;
  float visible=1.;
  if(color.a < -1.){
    // Individual spatters of magma follow ballistic arcs out of the pool.
    float phase=fract(time*(.82+.53*k)+k*17.);
    float lift=sin(eruption*3.14159);
    float strength=min(1.,phaseLight*4.)+.83*lift;
    vec2 outward=normalize(p.xz-vec2(0.,5.));
    p.xz+=outward*phase*(.42+.41*k+lift);
    p.y+=4.*phase*(1.-phase)*(.24+.62*k+lift*3.1)*strength;
    radius-=1.;
    h=radius*(1.+abs(phase-.5)*4.);
    visible=sin(phase*3.14159)*strength;
  }else if(drift){
    p.y+=t*(3.+k*3.);
    p.x+=sin(time*1.24+k*74.+t*7.)*.48+t*.62;
    p.z+=cos(time*1.07+k*88.+t*4.)*.52;
    h*=1.6;
    visible=sin(t*3.14159);
  }
  if(length(p.xz)>28. && p.y>.3) visible*=smoothstep(-14.,-10.,dot(p.xz,normalize(dir.xz)));
  energy=visible*(.83+.17*sin(time*(1.+k*2.)+k*31.));
  tint=color.rgb;
  if(color.a>5.) { radius-=5.;h=radius; energy*=gate*gateView*.68; }
  p+=right*uv.x*radius+up*uv.y*h;
  gl_Position=viewProjection*vec4(p,1.);
}`;

export const emberFragment=`
precision mediump float;
varying vec2 uv;
varying vec3 tint;
varying float energy;
void main(){
  float d=dot(uv,uv);
  float radial=max(0.,1.-d);
  gl_FragColor=vec4(tint,energy*radial*radial*(.19+.57*radial*radial));
}`;
