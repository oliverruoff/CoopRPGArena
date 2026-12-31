import { common, stoneHeader } from "./raid-terrain-shaders";

// Keep tactical marks quiet. All movement on the floor is reflected light
// or a guide to an open exit. Hazard geometry belongs to the combat renderer.
export const marble = `${common}
uniform sampler2D masonry;
#ifdef NECROPOLIS
uniform sampler2D ward,atriumMap;
uniform vec3 wardUV;
uniform vec2 origin,goal,threshold;
uniform float guiding,hasAtrium;

// World-space joints remain continuous when the server changes the
// encounter origin. The second, coarser texture carries baked lamp pools,
// wing colours and contact shadows along the actual walkable perimeter.
vec3 flagstone(vec2 q, vec4 dark, vec4 fleck) {
  vec2 grid=mat2(.7071,-.7071,.7071,.7071)*q/2.42;
  grid+=(dark.rg-.5)*.021+(fleck.rg-.5)*.008;
  vec2 f=fract(grid);
  vec2 edge=min(f,1.-f);
  float corner=edge.x+edge.y;
  float dist=min(min(edge.x,edge.y),.7*(corner-.14));
  float grout=smoothstep(.002,.021,dist);
  float lip=(1.-smoothstep(.017,.041,dist))*grout;
  float face=streak((floor(grid)+.5)/256.);
  float bronze=smoothstep(.015,.039,.14-corner);
  float stud=1.-smoothstep(.004,.019,abs(corner-.067));
  vec3 albedo=texture2D(ward,(q-wardUV.xy)*wardUV.z).rgb;
  vec3 base=albedo*(.79+.41*face);
  vec3 c=base*(.4+.62*grout+lip*(f.y-.4));
  c=mix(c,base*(.81+.42*stud)+vec3(.11,.065,.028)*stud,bronze);
  return mix(c,base,.65*smoothstep(29.,73.,length(eye-p)));
}

// A pair of small, slowly pulsing vanes points down the next unobstructed
// stretch. Keep the centre and all distant combat telegraphs clear.
float compass(vec2 q){
  vec2 to=goal-focus.xz;
  float d=length(to);
  vec2 dir=to/max(.01,d), rel=q-focus.xz;
  float forward=dot(rel,dir), lateral=abs(dot(rel,vec2(dir.y,-dir.x)));
  float drift=.16*sin(time*2.7);
  float pos=forward+lateral*.77-min(3.9,d)-drift;
  float body=min(abs(pos-.18),abs(pos+.22));
  return (1.-smoothstep(.025,.081,body))*(1.-smoothstep(.29,.64,lateral))
       * smoothstep(1.7,3.8,d)*(.76+.18*sin(time*2.7));
}
#endif
void main() {
  vec2 q=p.xz;
  float r=length(q);
  vec2 surface=q;
#ifdef NECROPOLIS
  surface+=origin;
#endif
  vec4 a=texture2D(grain,surface*.048);
  vec4 b=texture2D(grain,surface*.215+a.rg*.035);
  vec4 grainy=texture2D(grain,surface*.787);
  vec3 slab=texture2D(masonry,q/56.+.5+(b.rg-.5)*.00057).rgb;
#ifdef NECROPOLIS
  vec2 worldXZ=q+origin;
  slab=mix(slab,flagstone(worldXZ,a,grainy),smoothstep(20.,25.7,r));
  if(hasAtrium>.5 && length(worldXZ)<25.7){
    vec3 hub=texture2D(atriumMap,worldXZ/56.+.5+(b.rg-.5)*.00057).rgb;
    slab=mix(hub,slab,smoothstep(20.,25.7,length(worldXZ)));
  }
#endif
  float cut=1.-smoothstep(.012,.078,b.b);
  float vein=smoothstep(.33,.79,a.g)*cut;
  vec3 n=normalize(vec3(.133*(b.r-.54),1.,.087*(grainy.a-.48)));
  vec3 v=normalize(eye-p);
  float gloss=pow(max(0.,dot(n,normalize(vec3(-.25,.84,.56)+v))),26.);
  float pool=smoothstep(.26,.65,a.r+.09*b.g);
  vec3 col=slab*(.62+.42*a.g+.25*b.r+.13*grainy.a-.28*vein);
  col+=lightTint*(.062*gloss+.033*pool+.012*(grainy.a-.5));
  float beam=sin(surface.x*.74+surface.y*.34+room+a.r*1.52+sin(time*.32)*.65);
  col+=lightTint*pow(.5+.5*beam,7.)*(.018+.046*b.g);
  float frost=step(13.5,room);
  col+=frost*lightTint*(.21*vein+.055*cut+.1*gloss+.049*pool);
  vec2 mist=surface*.041+vec2(time*.013,-time*.007);
  float vapour=streak(mist+a.r*.041)*.62+streak(mist*2.7+time*.003)*.38;
  float border=smoothstep(19.,28.,r);
#ifdef NECROPOLIS
  col=mix(col,haze+accent*.13,border*smoothstep(.18,.84,vapour)*.29);
#else
  col=mix(col,haze+accent*.19,border*smoothstep(.15,.83,vapour)*.53);
#endif
#ifdef NECROPOLIS
  float light=1.-smoothstep(0.,8.,length(q-focus.xz));
  col+=light*lightTint*.048;
  col+=accent*.047*phaseLight*(1.-border);
  if(room==5. && abs(q.y)<42.){
    // The amber survey joints at -14, 0, 14 continue to the real walls.
    // The active lanes themselves are rendered by the warning system.
    float joint=min(abs(q.x),abs(abs(q.x)-14.));
    float edge=1.-smoothstep(.2,.34,joint);
    vec3 brass=mix(vec3(.087,.072,.054),vec3(.49,.38,.16),smoothstep(.1,.17,joint));
    col=mix(col,brass,edge*.76);
  }
  if(room==8.){
    vec3 tint=mix(vec3(1.,.51,.21),vec3(.29,.76,1.),smoothstep(-.4,.4,q.x));
    col+=.081*tint*(1.-smoothstep(31.,49.,r))*(.48+pool);
  }
  float beacon=distance(q,threshold);
  vec3 cyan=vec3(.27,1.,.86);
  col+=gate*cyan*(.68*exp(-beacon*.47)+.77*exp(-23.*abs(beacon-2.4)));
  col+=guiding*vec3(1.,.82,.38)*compass(q);
  gl_FragColor=vec4(mix(col,haze,smoothstep(36.,98.,length(eye-p))*.94),1.);
#else
  col+=accent*(.03+.048*phaseLight)*(.58+pool)*border;
  col+=accent*(.29+.08*sin(time*1.7))*exp(-1.68*abs(r-27.76));
  float beacon=distance(q,vec2(0.,22.));
  float stripe=abs(fract((q.y+abs(q.x)*.71-time*2.)/3.)-.5);
  float path=(1.-smoothstep(.026,.075,stripe))*(1.-smoothstep(.73,1.33,abs(q.x)));
  vec3 guide=vec3(.39,.98,.91);
  col+=gate*guide*(.89*exp(-beacon*.38)+path*.65*smoothstep(-18.,-10.,q.y)*(1.-smoothstep(17.,21.,q.y)));
  gl_FragColor=vec4(mix(col,haze,smoothstep(34.,82.,length(eye-p))*.51),1.);
#endif
}`;

// The floating fortress hangs above a low bank of windblown clouds.
export const cloudSea = `${common}
void main(){
  vec2 q=p.xz*.019;
  float a=streak(q+vec2(time*.007,time*.002));
  float b=streak(2.94*q+a*.139-time*.008);
  float curl=.39*a+.28*b+.33*streak(5.7*q+vec2(a,b)*.119+time*.013);
  vec3 col=mix(haze*.38,haze*1.27+lightTint*.21,smoothstep(.24,.84,curl));
  col+=accent*pow(max(0.,curl),4.)*.31;
#ifdef NECROPOLIS
  float radius=length(p.xz-focus.xz);
#else
  float radius=length(p.xz);
  col+=accent*exp(-.51*abs(radius-28.))*.28;
#endif
  gl_FragColor=vec4(mix(col,haze,smoothstep(36.,93.,radius)),1.);
}`;

export const polarNight = `${common}
void main(){
  vec3 d=normalize(p-eye);
  vec2 q=d.xz/(1.3+max(0.,d.y));
  float n=streak(q*1.63+time*.004);
  float mist=n*.61+.39*streak(q*5.2+n*.29-time*.006);
  float ribbon=sin(4.6*q.x-2.8*q.y+n*.91+time*.11)*.19;
  float veil=exp(-7.*abs(d.y-.391-ribbon))*smoothstep(.13,.74,mist);
  float flecks=texture2D(grain,q*2.36).a;
  vec3 col=mix(haze,vec3(.031,.039,.096),smoothstep(.0,.54,d.y));
  col+=smoothstep(.1,.49,d.y)*pow(flecks,61.)*lightTint;
  col+=accent*veil*.53+haze*(mist-.39)*.31;
#ifdef NECROPOLIS
  col=mix(haze,col,smoothstep(0.,.19,d.y));
#endif
  gl_FragColor=vec4(col,1.);
}`;

// The shared wall cutaway also clears the player's silhouette if an
// obstacle passes between the hero and the camera while orbiting.
const finishStone = `
  vec3 n=normalize(norm);
  if(dot(n,v)<0.)n=-n;
  vec2 q=p.xz+vec2(.34,.86)*p.y;
#ifdef NECROPOLIS
  q+=origin;
#endif
  vec4 a=texture2D(grain,q*.101);
  vec4 b=texture2D(grain,q*.448);
  float grainy=.6*a.r+.33*b.g+.07*b.a;
  vec3 key=normalize(vec3(-.45,.84,-.33));
  float lit=max(0.,dot(key,n));
  float edge=pow(1.-clamp(dot(n,v),0.,1.),2.7);
  float spec=pow(max(0.,dot(n,normalize(v+key))),25.);
  float pulse=.91+.09*sin(time*2.6+p.y*1.21+q.y);
  float tag=tint.w;
  vec3 col=tint.rgb*(.28+lit*.73+grainy*.57);
  col+=lightTint*(.18*edge+.09*max(0.,n.y)+.08*spec);
  col+=accent*(.17+.12*phaseLight)*exp(-.59*abs(p.y));
  if(tag<.5){
    float crack=(1.-smoothstep(.014,.064,a.b))*smoothstep(.28,.65,b.r);
    col*=.92+grainy*.17-.23*crack;
#ifdef NECROPOLIS
    vec2 block=vec2(dot(p.xz+origin,vec2(n.z,-n.x))*.48,p.y*.98);
    block.x+=.5*mod(floor(block.y),2.);
    vec2 joint=abs(fract(block+.027*(a.rg-.5))-.5);
    float seam=max(joint.x,joint.y);
    col*=1.-.44*smoothstep(.455,.499,seam)*smoothstep(.14,.66,1.-abs(n.y));
#endif
  }else if(tag<1.5){
    float top=reflect(-v,n).y;
    col+=.45*spec+lightTint*(.21*edge+.23*pow(max(0.,1.-abs(top-.4)),11.));
  }else if(tag<2.5){
    col=tint.rgb*(.94+.23*grainy+.29*phaseLight)*pulse+lightTint*.13;
  }else if(tag<3.5){
    float veins=1.-smoothstep(.013,.113,a.b);
    float sparkle=pow(.5+.5*sin(p.y*3.3-time*2.+b.g+.37*q.y),13.);
    col=col*.79+lightTint*(.36*edge+.65*spec+.21*veins+.27*sparkle);
    col+=accent*(.22+.25*phaseLight)*pulse;
  }else if(tag<4.5){
    // Venom behind leaded glass. The two layers move at different speeds.
    float slime=streak(vec2((p.x+p.z)*.18,p.y*.081+time*.146)+a.g*.093);
    float froth=streak(vec2((p.x-p.z)*.56,p.y*.169+time*.247)+slime*.15);
    col=tint.rgb*(.47+slime*.57+froth*.23)+lightTint*(.42*edge+.24*spec);
    col+=lightTint*.52*smoothstep(.73,.88,froth);
  }else if(tag<5.5){
    float thread=sin(p.y*46.+q.x*6.);
    col*=.81+.16*grainy+.08*thread;
  }else if(tag<6.5){
    float glint=pow(.5+.5*cos(time*1.7+dot(p,vec3(.7,.44,.53))),12.);
    col=tint.rgb*(.37+.24*lit+.56*glint)+.31*lightTint*edge;
  }else{
    float flicker=sin(time*17.+p.y*6.)*sin(time*25.-p.x*4.);
    col=tint.rgb*(1.3+.39*flicker)+lightTint*.32;
  }
  float depth=smoothstep(19.,77.,length(eye-p));
#ifdef NECROPOLIS
  col=mix(col,haze,depth*(.83-.17*step(1.5,tag))+.11*smoothstep(73.,101.,length(eye-p)));
#else
  col=mix(col,haze,(.77-.18*step(1.5,tag))*depth);
#endif
  gl_FragColor=vec4(col,1.);
}`;

export const cryptStone = stoneHeader + finishStone;

// A wall behind the party can be hundreds of metres away from the boss.
// Take the cut plane through the local camera focus, never through (0,0).
export const wingStone = `${common}
varying vec3 norm;
varying vec4 tint;
uniform float outer;
uniform vec2 origin;
void main() {
  vec3 v=normalize(eye-p);
  if(p.y>.19){
    vec3 axis=eye-(focus+vec3(0.,.9,0.));
    float along=dot(eye-p,axis)/max(.01,dot(axis,axis));
    float across=length(eye-p-axis*along)/max(.21,along);
    float facing=dot(p.xz-focus.xz,normalize(-axis.xz));
    float lateral=abs(dot(p.xz-focus.xz,normalize(vec2(-axis.z,axis.x))));
    float hide=max(outer,1.-smoothstep(2.5,3.55,lateral))*(1.-smoothstep(-2.2,-.12,facing));
    if(along>0. && along<1.035){
      hide=max(hide,1.-smoothstep(1.74+outer,2.4+outer,across));
    }
    if(hide>0. && fract(dot(floor(gl_FragCoord.xy),vec2(.75487767,.56984029)))<hide) discard;
  }
` + finishStone;

// Bay vertices are baked in floor coordinates. Only the parent transform
// changes as the party crosses into another encounter's coordinate frame.
export const wingVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 world,worldViewProjection;
varying vec3 p,norm;
varying vec4 tint;
void main(){
  p=(world*vec4(position,1.)).xyz;
  norm=normal;
  tint=color;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

export const moteVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 world,viewProjection;
uniform vec3 focus,eye;
uniform float time;
varying vec2 uv;
varying vec3 tint;
varying float energy;
void main() {
  uv=normal.xy;
  tint=color.rgb;
  vec3 p=(world*vec4(position,1.)).xyz;
  float seed=fract(position.x*.62+position.z*.48+p.y*1.72);
  vec3 direction=normalize(focus-eye);
  vec3 right=normalize(cross(vec3(0.,1.,0.),direction));
  vec3 up=cross(direction,right);
  float radius=abs(color.a);
  energy=.69+.09*sin(time*(1.+seed)+seed*31.);
  if(color.a<0.){
    float t=fract(time*(.078+seed*.14)+seed*23.);
    p+=vec3(sin(time*1.11+seed*74.+t*7.)*.48,t*(3.+seed*3.),cos(time*.78+seed*88.+t*4.)*.52);
    energy=sin(3.14159265*t);
  }
  energy*=smoothstep(-2.2,-.12,dot(p.xz-focus.xz,normalize(direction.xz)));
  energy*=1.-smoothstep(42.,82.,length(p-eye));
  p+=(right*uv.x+up*uv.y)*radius;
  gl_Position=viewProjection*vec4(p,1.);
}`;

export const veil = `${common}
void main(){
  vec2 q=vec2(p.x/2.5,(p.y-2.94)/3.08);
  float a=atan(q.y,q.x),r=length(q);
  float spiral=.5+.5*cos(9.*r-2.*time+4.*a);
  float cloud=streak(q*.46+spiral*.055+vec2(0.,time*.115));
  float crest=exp(-19.*abs(1.-r));
  vec3 col=mix(vec3(.081,.025,.18),vec3(.19,.96,.93),cloud*.81+spiral*.23);
  col+=vec3(.54,.96,1.)*crest;
  gl_FragColor=vec4(col,gate*gateView*(.43+.33*r+.23*crest));
}`;
