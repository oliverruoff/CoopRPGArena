import { common, stoneHeader } from "./raid-terrain-shaders";

// Keep tactical marks quiet. All movement on the floor is reflected light
// or a guide to an open exit. Hazard geometry belongs to the combat renderer.
export const marble = `${common}
uniform sampler2D masonry;
void main() {
  vec2 q=p.xz;
  float r=length(q);
  vec4 a=texture2D(grain,q*.048);
  vec4 b=texture2D(grain,q*.215+a.rg*.035);
  vec4 grainy=texture2D(grain,q*.787);
  vec3 slab=texture2D(masonry,q/56.+.5+(b.rg-.5)*.00057).rgb;
  float cut=1.-smoothstep(.012,.078,b.b);
  float vein=smoothstep(.33,.79,a.g)*cut;
  vec3 n=normalize(vec3(.133*(b.r-.54),1.,.087*(grainy.a-.48)));
  vec3 v=normalize(eye-p);
  float gloss=pow(max(0.,dot(n,normalize(vec3(-.25,.84,.56)+v))),26.);
  float pool=smoothstep(.26,.65,a.r+.09*b.g);
  vec3 col=slab*(.62+.42*a.g+.25*b.r+.13*grainy.a-.28*vein);
  col+=lightTint*(.062*gloss+.033*pool+.012*(grainy.a-.5));
  float beam=sin(q.x*.74+q.y*.34+room+a.r*1.52+sin(time*.32)*.65);
  col+=lightTint*pow(.5+.5*beam,7.)*(.018+.046*b.g);
  float frost=step(13.5,room);
  col+=frost*lightTint*(.21*vein+.055*cut+.1*gloss+.049*pool);
  vec2 mist=q*.041+vec2(time*.013,-time*.007);
  float vapour=streak(mist+a.r*.041)*.62+streak(mist*2.7+time*.003)*.38;
  float border=smoothstep(19.,28.,r);
  col=mix(col,haze+accent*.19,border*smoothstep(.15,.83,vapour)*.53);
  col+=accent*(.03+.048*phaseLight)*(.58+pool)*border;
  col+=accent*(.29+.08*sin(time*1.7))*exp(-1.68*abs(r-27.76));
  float beacon=distance(q,vec2(0.,22.));
  float stripe=abs(fract((q.y+abs(q.x)*.71-time*2.)/3.)-.5);
  float path=(1.-smoothstep(.026,.075,stripe))*(1.-smoothstep(.73,1.33,abs(q.x)));
  vec3 guide=vec3(.39,.98,.91);
  col+=gate*guide*(.89*exp(-beacon*.38)+path*.65*smoothstep(-18.,-10.,q.y)*(1.-smoothstep(17.,21.,q.y)));
  gl_FragColor=vec4(mix(col,haze,smoothstep(34.,82.,length(eye-p))*.51),1.);
}`;

// The floating fortress hangs above a low bank of windblown clouds.
export const cloudSea = `${common}
void main(){
  vec2 q=p.xz*.019;
  float a=streak(q+vec2(time*.007,time*.002));
  float b=streak(2.94*q+a*.139-time*.008);
  float curl=.39*a+.28*b+.33*streak(5.7*q+vec2(a,b)*.119+time*.013);
  float radius=length(p.xz);
  vec3 col=mix(haze*.38,haze*1.27+lightTint*.21,smoothstep(.24,.84,curl));
  col+=accent*pow(max(0.,curl),4.)*.31;
  col+=accent*exp(-.51*abs(radius-28.))*.28;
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
  gl_FragColor=vec4(col,1.);
}`;

// The shared wall cutaway also clears the player's silhouette if an
// obstacle passes between the hero and the camera while orbiting.
export const cryptStone = `${stoneHeader}
  vec3 n=normalize(norm);
  if(dot(n,v)<0.)n=-n;
  vec2 q=p.xz+vec2(.34,.86)*p.y;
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
  col=mix(col,haze,(.77-.18*step(1.5,tag))*depth);
  gl_FragColor=vec4(col,1.);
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
