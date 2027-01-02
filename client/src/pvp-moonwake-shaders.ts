import { fighterCutout } from "./arena-visibility";

export const templeVertex=`
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 p;
void main(){
  p=position;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

const shared=`
precision highp float;
uniform float time,ward,summit,clock,wellRadius;
uniform vec2 extent;
uniform vec3 eye,focus,fighter;
varying vec3 p;
float hash(vec2 p){
  vec3 u=fract(vec3(p.xyx)*.1031);
  u+=dot(u,u.yzx+33.33);
  return fract((u.x+u.y)*u.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float band(float x,float w){return 1.-smoothstep(.0,w,abs(x));}
vec3 fog(vec3 col){
  float depth=length(p-eye);
  vec3 haze=mix(vec3(.114,.27,.39),vec3(.39,.326,.555),smoothstep(1.,13.,p.y));
  return mix(col,haze,smoothstep(29.,92.,depth)*.91);
}
float caustic(vec2 v) {
  float a=sin(.91*v.x+time*.73+sin(v.y*1.76+time*.37));
  float b=cos(1.09*v.y-time*.55+cos(v.x*1.12-time*.46));
  return pow(.5+.5*cos((a+b)*5.35+cos(v.x*.49+time)),14.);
}
`;

export const tilesPixel=`${shared}
${fighterCutout}
uniform sampler2D tiles;
uniform vec3 colonnade;
uniform float atmosphere;
void main() {
  vec2 q=p.xz;
  float r=length(q);
  if(r>21.)discard;
  if(p.y>fighter.y-.7 && coversFighter(p,eye,fighter,1.53,7.))discard;
  float marble=noise(q*1.36),smudge=noise(q*3.1+marble);
  vec3 base=texture2D(tiles,q/42.+.5).rgb;
  vec3 col=base*(.74+.28*marble+.19*smudge+.095*hash(floor(q*64.)));
  vec3 dir=normalize(eye-p);
  float reflection=pow(max(0.,dot(dir,normalize(vec3(-.25,.84,-.51)))),9.);
  col+=vec3(.084,.15,.23)*reflection*(.3+marble);
  col+=vec3(.03,.16,.19)*smoothstep(18.,21.,r)*(.78+.36*smudge);
  col+=vec3(.01,.048,.077)*caustic(q*1.46)*smoothstep(14.,21.,r);
  if(atmosphere>.5){
    vec2 moon=vec2(1.78,-3.18);
    vec2 nearest=abs(q)-colonnade.yz;
    vec2 inner=abs(q)-vec2(colonnade.x,0.);
    nearest=dot(inner,inner)<dot(nearest,nearest)?inner:nearest;
    float contact=length(nearest);
    nearest*=sign(q);
    float k=clamp(dot(nearest,moon)/dot(moon,moon),0.,1.);
    float shade=1.-smoothstep(.67,1.62+k*.75,length(nearest-moon*k));
    col*=1.-.57*shade;
    col+=vec3(.08,.73,.76)*(1.-smoothstep(1.06,3.05,contact))*(.28+.28*marble);
    col+=vec3(.73,.27,.39)*smoothstep(14.,21.,r)*smoothstep(.28,.92,smudge)*.36;
    col+=vec3(.054,.14,.24)*reflection*caustic(q*.52);
  }
  // Light the two directions of the slopes differently in the overhead view.
  if(p.y>.001 && p.y<summit-.001){
    float z=abs(q.y)-abs(ward);
    float slope=extent.x-abs(q.x)<extent.y-abs(z) ? sign(q.x)*.51 : sign(z*q.y);
    col*=.88+.20*slope;
  }
  vec2 at=q-vec2(0.,ward);
  float d=length(at),w=wellRadius;
  float pulse=.5+.5*sin(time*2.35);
  float soon=1.-smoothstep(0.,3.,clock);
  if(d<w+1.8){
    float angle=atan(at.y,at.x);
    vec3 cyan=vec3(.09,.95,.81);
    vec3 warm=vec3(1.,.61,.14);
    vec3 light=mix(cyan,warm,soon*.95);
    float lake=1.-smoothstep(w-.06,w+.01,d);
    float ripples=caustic(at*.86);
    float arc=band(d-w+.39,.079)*smoothstep(.03,.43,cos(angle*4.-time*1.68));
    float flare=pow(max(.0,cos(angle*16.+time*.52)),14.);
    float rim=band(d-w,.21);
    float mark=band(d-w+.22,.044)+arc+band(d-w-.25,.23)*flare;
    float mist=exp(-2.87*abs(d-w))*(.21+.11*pulse);
    col=mix(col,light*.51+.22*light*ripples,.51*lake);
    col+=light*(mark*.59+mist+rim*(.81+.21*pulse));
    col+=vec3(.62,.85,.76)*band(d-w,.071);
  }
  float next=length(q+vec2(0.,ward));
  col+=vec3(.24,.98,.89)*band(next-w,.172)*soon*pulse*.9;
  gl_FragColor=vec4(fog(col),1.);
}`;

export const seaPixel=`${shared}
void main() {
  float r=length(p.xz);
  vec2 q=p.xz;
  float wave=noise(q*.65+time*.19)*.73+noise(q*1.58-time*.16)*.27;
  float deep=noise(q*.19+wave*.39);
  float tide=sin(r*5.7+wave*6.-time*2.7)*.5+.5;
  float shore=1.-smoothstep(20.8,25.9,r+wave);
  float caustics=caustic(q*.52+wave*.28);
  vec3 col=mix(vec3(.031,.085,.23),vec3(.02,.51,.59),deep*.64+wave*.43);
  vec3 moonlight=vec3(.26,.64,.81);
  float reflectMoon=pow(max(0.,dot(normalize(p-eye),normalize(vec3(.33,-.57,.79)))),16.);
  col+=moonlight*(wave*.61+tide*.41)*reflectMoon;
  col+=vec3(.11,.79,.78)*(pow(tide,5.)*shore*.81+caustics*.21);
  col+=vec3(.87,.97,1.)*smoothstep(.81,1.,wave+.131*tide);
  gl_FragColor=vec4(fog(col),1.);
}`;

export const skyPixel=`${shared}
void main(){
  vec3 d=normalize(p-eye);
  vec2 q=d.xz/(1.4+d.y);
  float cloud=.61*noise(q*7.+vec2(.02*time,.0))+.39*noise(q*22.-time*.013);
  vec3 base=mix(vec3(.95,.56,.52),vec3(.41,.36,.71),smoothstep(-.06,.22,d.y+cloud*.085));
  base=mix(base,vec3(.052,.109,.275),smoothstep(.07,.59,d.y));
  base+=vec3(.29,.19,.3)*smoothstep(.46,.79,cloud);
  float moon=length(d-normalize(vec3(.39,.293,1.)));
  base+=vec3(.43,.58,.67)*exp(-4.11*moon);
  base=mix(base,vec3(1.,.975,.843),1.-smoothstep(.104,.108,moon));
  vec2 sky=q*152.;
  float star=hash(floor(sky));
  base+=vec3(.86,.95,1.)*step(.91,star)*(1.-smoothstep(.0,.13,length(fract(sky)-.5)));
  gl_FragColor=vec4(base,1.);
}`;

export const stoneVertex=`
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform float time;
varying vec3 p,n;
varying vec4 tint;
void main(){
  p=position;n=normal;tint=color;
  if(color.a==4.) p.xz+=.057*sin(vec2(1.3,1.)*time+position.zy*.67);
  gl_Position=worldViewProjection*vec4(p,1.);
}`;

const architecture=`${shared}
${fighterCutout}
varying vec3 n;
varying vec4 tint;
void hideNearWall(){
  if(length(p.xz)>21. && p.y>.19 && dot(p.xz,normalize(focus.xz-eye.xz)) < -11.)discard;
  if(p.y>fighter.y-1.11 && coversFighter(p,eye,fighter,1.61,7.))discard;
}
`;

export const stonePixel=`${architecture}
void main() {
  hideNearWall();
  vec3 v=normalize(eye-p);
  vec3 normal=normalize(n);
  if(dot(normal,v)<0.)normal=-normal;
  vec3 light=normalize(vec3(.47,.81,.56));
  float diffuse=max(0.,dot(normal,light));
  float rim=max(0.,dot(normal,normalize(vec3(-.63,.43,-.33))));
  float spec=pow(max(0.,dot(reflect(-v,normal),light)),12.);
  float edge=pow(1.-abs(dot(v,normal)),2.);
  float tag=tint.w;
  vec3 col=tint.rgb*(.43+.75*diffuse+.43*rim);
  if(tag<1.5){
    float metal=step(.5,tag);
    vec2 uv=abs(normal.y)>.65 ? p.xz : (abs(normal.z)>abs(normal.x)?p.xy:p.zy);
    float patina=noise(uv*1.9);
    col*=.86+patina*.27;
    col+=vec3(.31,.43,.72)*(.14*rim+.39*edge);
    col+=vec3(.15,.43,.51)*(1.-smoothstep(-2.,2.,p.y))*(.32+.34*patina);
    col+=vec3(1.,.79,.44)*(.049*spec+metal*(.33*spec+.13*edge+.09*patina));
  } else if(tag<2.5) {
    col=tint.rgb*(1.24+.16*sin(time*1.94+p.y));
  } else if(tag<3.5) {
    col+=vec3(.69,.92,1.)*(spec+edge*.81)+tint.rgb*.17;
  } else {
    col=tint.rgb*(.69+.38*diffuse+.24*rim);
  }
  gl_FragColor=vec4(fog(col),1.);
}`;

export const fallsPixel=`${architecture}
void main(){
  hideNearWall();
  vec2 uv=vec2(dot(p.xz,normalize(vec2(-n.z,n.x))),p.y);
  float large=noise(uv*vec2(2.62,.29)+vec2(.0,time*1.67));
  float film=noise(uv*vec2(9.3,.46)+vec2(.0,time*3.81)+large*.27);
  float gleam=smoothstep(.52,.89,film*.71+large*.29);
  float foam=1.-smoothstep(-2.3,-.74,p.y-large*.71);
  vec3 water=mix(vec3(.025,.43,.61),vec3(.34,.95,1.),large);
  water+=vec3(.77,.85,1.)*(gleam*.54+foam*.66);
  gl_FragColor=vec4(fog(water),.35+large*.29+gleam*.21+foam*.35);
}`;

export const spriteVertex=`
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform vec3 eye,focus;
uniform float time;
uniform mat4 viewProjection;
varying vec2 uv;
varying vec4 tint;
void main(){
  vec3 p=position;
  uv=normal.xy;
  vec3 f=normalize(focus-eye);
  vec3 right=normalize(cross(vec3(0.,1.,0.),f));
  vec3 up=cross(f,right);
  float k=fract(p.z*.73+p.x*.31+p.y*.19);
  float radius=abs(color.a);
  float opacity=.79+.17*sin(time*1.76+k*18.);
  if(color.a<0.){
    float t=fract(k*36.+time*(.081+.14*k));
    p.y+=t*3.94;
    p.x+=sin(time*.83+23.*k+t*3.71)*.81;
    p.z+=cos(time*.74+17.*k+t*3.27)*.62;
    opacity*=sin(t*3.14159);
  }
  if(length(p.xz)>21. && p.y>.19) opacity*=smoothstep(-11.,-8.,dot(p.xz,normalize(f.xz)));
  tint=vec4(color.rgb,opacity);
  p+=(right*uv.x+up*uv.y)*radius;
  gl_Position=viewProjection*vec4(p,1.);
}`;

export const spritePixel=`
precision mediump float;
varying vec2 uv;
varying vec4 tint;
void main(){
  float g=max(0.,1.-dot(uv,uv));
  gl_FragColor=vec4(tint.rgb,tint.a*g*g*(.33+.52*g*g*g));
}`;
