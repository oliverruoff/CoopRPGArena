import { fighterCutout } from "./arena-visibility";

// The same small repeatable texture supplies stone grain, moss and drifting fog.
const air = `
uniform sampler2D grain;
uniform float time;
uniform vec3 cameraPosition;
varying vec3 p;
float noiseAt(vec2 uv) { return texture2D(grain,uv/256.).r; }
float fractal(vec2 uv) { return .55*noiseAt(uv)+.29*noiseAt(uv*2.7)+.16*noiseAt(uv*6.2); }
const vec3 fog = vec3(.292,.51,.51);
`;

export const vault = `
precision highp float;
${air}
void main() {
  vec3 ray=normalize(p-cameraPosition);
  vec2 q=ray.xz/(abs(ray.y)+.22);
  float veil=fractal(3.2*q+vec2(time*.061,.05*time));
  float d=distance(ray,normalize(vec3(.32,.204,1.)));
  vec3 sky=mix(fog,vec3(.039,.066,.155),smoothstep(.0,.48,ray.y));
  sky+=vec3(.46,.79,.64)*(.054/(.038+d)+.74*(1.-smoothstep(.111,.114,d)));
  sky=mix(sky,vec3(.17,.28,.36),smoothstep(.39,.91,veil)*.84);
  sky=mix(sky,fog,.95*smoothstep(.02,.24,-ray.y));
  gl_FragColor=vec4(sky,1.);
}`;

export const courtyard = `
precision highp float;
${air}
uniform float edge, crypt, atmosphere;
uniform vec3 pillar;
float line(float d,float w){return 1.-smoothstep(w,w+.06,abs(d));}
float shadow(vec2 v,float width,vec2 slant){
  float t=clamp(dot(v,slant)/dot(slant,slant),0.,1.);
  return 1.-smoothstep(width-.6,width+.6+t,length(v-slant*t));
}
void main() {
  vec2 q=p.xz;
  float r=length(q);
  vec2 v=abs(q)-pillar.xy;
  float dist=length(v);
  float flecks=noiseAt(q*16.);
  float grainy=noiseAt(q*4.31);
  float moss=fractal(.63*q);
  float wet=.55*moss+.28*grainy+.17*flecks;
  float path=min(min(abs(q.y)*.77,abs(q.x)),min(abs(r-5.0),abs(r-15.5)));
  float grass=smoothstep(1.62,3.54,path+4.5*(wet-.48));
  grass=max(grass,smoothstep(edge-3.1,edge-.5,r+2.*(wet-.37)));
  vec3 earth=mix(vec3(.09,.17,.155),vec3(.49,.53,.213),wet);
  // Worn travertine, laid in staggered courses with chipped bevels.
  vec2 tile=(q+.074*vec2(grainy,moss)) * vec2(.63,.91);
  tile.x+=.51*mod(floor(tile.y),2.);
  float age=noiseAt(floor(tile)+.5);
  vec2 seam=(.5-abs(fract(tile)-.5))*vec2(1.58,1.1);
  float mortar=min(seam.x,seam.y);
  vec3 paving=mix(vec3(.22,.255,.29),vec3(.56,.55,.49),age*.54+.46*wet);
  paving*=.66+.34*smoothstep(.002,.062,mortar)+.09*line(mortar-.065,.009);
  vec3 c=mix(paving,earth,grass)*(.77+.24*grainy+.20*flecks);
  // The lunar seal, oxidised outer rail and broken gold leaf follow the
  // server footprint. Keep telegraphs and the player silhouettes brighter.
  float a=atan(q.y,q.x);
  float spokes=cos(12.*a);
  float arc=max(line(r-crypt-1.6,.044),line(r-crypt-1.97,.085));
  arc=max(arc,line(r-crypt-.8-.45*abs(spokes),.052));
  arc=max(arc,line(r-crypt-2.37,.13)*step(.45,cos(a*48.)));
  arc=max(arc,line(dist-pillar.z-.39,.065));
  float rim=max(line(r-edge+.22,.15),line(r-edge+.61,.042));
  c=mix(c,vec3(.86,.61,.296),max(arc,rim)*(.26+.67*wet));
  c+=vec3(.026,.38,.35)*line(r-crypt-1.33,.038)*(.68+.32*spokes);
  float occlusion=.61*shadow(q,crypt,vec2(-2.6,-2.3));
  occlusion+=.48*shadow(q-sign(q)*pillar.xy,pillar.z,vec2(-2.5,-2.2));
  occlusion+=.56*smoothstep(edge-3.9,edge+.2,r);
  occlusion+=.55*(1.-smoothstep(-.4,.84,min(r-crypt,dist-pillar.z)));
  c*=mix(vec3(1.),vec3(.27,.39,.52),min(1.,occlusion));
  float glow=1.-smoothstep(crypt-.42,crypt+1.6,r);
  c+=vec3(.019,.37,.31)*glow*(.51+.39*spokes+.09*sin(time*2.));
  float torch=1.-smoothstep(.82,3.6,dist);
  c+=vec3(.46,.183,.041)*torch*(.7+.3*sin(time*3.+q.x));
  c+=vec3(.25,.135,.04)*smoothstep(edge-3.,edge,r)*pow(max(0.,cos(a*16.)),3.);
  vec2 wind=vec2(time*.17,.08*time);
  float wisp=fractal(q*vec2(.17,.36)+wind);
  if(atmosphere>.5 && r<edge+.3) {
    // Wet stone mirrors the four flames from the camera's current angle.
    vec3 reflected=reflect(normalize(p-cameraPosition),vec3(0.,1.,0.));
    vec2 samplePoint=q+reflected.xz*3.1/max(.19,reflected.y);
    float gloss=smoothstep(.44,.67,wet)*(1.-grass);
    float gleam=length(abs(samplePoint)-pillar.xy);
    c*=vec3(.69,.79,.92)+.14*wisp;
    c+=vec3(1.,.53,.14)*gloss*(1.-smoothstep(.24,2.4,gleam))*.78;
    c+=vec3(.15,.83,.77)*gloss*(1.-smoothstep(.45,3.1,length(samplePoint)))*.57;
    c+=vec3(.09,.48,.42)*line(r-crypt-2.37,.11)*smoothstep(.45,.94,cos(a*24.-time*.72));
    c+=vec3(.027,.22,.21)*(1.-smoothstep(3.,10.,r))*(.45+.33*wisp);
  }
  c=mix(c,fog,.26*smoothstep(.4,.91,wisp)+.36*smoothstep(edge,edge+8.,r));
  c*=1.-.68*smoothstep(edge+.05,edge+3.1,r);
  c=mix(c,fog,smoothstep(edge+2.,edge+31.,r+4.*(wisp-.5)));
  gl_FragColor=vec4(c,1.);
}`;

export const stoneVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform float time;
varying vec3 p,n;
varying vec4 tint;
void main(){
  p=position; n=normal; tint=color;
  if(color.a>0. && color.a<=1.){
    p.x+=color.a*.28*sin(2.4*time+.91*p.z+1.3*p.y);
    p.z+=color.a*.17*cos(3.1*time+p.x-1.7*p.y);
  }
  if(color.a>2.9 && color.a<3.1) {
    p.y+=.13*sin(3.1*time+p.x*2.+p.z);
    p.x+=.069*sin(4.4*time+p.z*2.);
  }
  if(color.a>=4.) {
    p.y+=.25*sin(time*1.25+p.z);
    p.x+=.52*cos(time*.73+p.x);
  }
  gl_Position=worldViewProjection*vec4(p,1.);
}`;

export const stonePixel = `
precision highp float;
${air}
${fighterCutout}
uniform vec3 fighter;
varying vec4 tint;
varying vec3 n;
void main(){
  vec3 axis=normalize(cameraPosition-fighter);
  vec3 delta=p-fighter;
  float front=dot(axis,delta);
  // The near wall falls away below the camera. Cut a small window through
  // the monument if the camera is directly behind it.
  float r=length(p.xz);
  if(r>21. && front>0. && dot(p.xz,axis.xz)>8. && length(p.xz-cameraPosition.xz)<29.) discard;
  if(coversFighter(p,cameraPosition,fighter,1.82,5.)) discard;
  vec3 N=normalize(n);
  float key=max(0.,dot(N,normalize(vec3(.57,.86,.54))));
  vec2 uv=abs(N.y)>.68?p.xz:vec2(dot(p.xz,vec2(N.z,-N.x)),p.y);
  float grainy=noiseAt(uv*8.);
  float stain=noiseAt(uv*1.42);
  vec3 c=tint.rgb*(vec3(.46,.55,.67)*(.89+.41*N.y)+vec3(.67,.76,.63)*key);
  c*=.72+.38*stain+.18*grainy;
  c+=vec3(.042,.16,.118)*smoothstep(.68,.87,stain)*grainy;
  c*=.63+.37*smoothstep(.03,1.43,p.y);
  if(r<3.3) c+=vec3(.035,.41,.32)*(.35+.16*sin(time*2.1)+.26*grainy)*smoothstep(1.3,3.1,p.y);
  if(tint.a>1.99) c=tint.rgb*(1.07+.17*sin(p.x*3.+p.z+time*3.1));
  float haze=.46*smoothstep(13.,65.,distance(cameraPosition,p))+.38*smoothstep(21.,51.,r);
  float groundFog=smoothstep(21.,38.,r)*(1.-smoothstep(0.,9.,p.y));
  c=mix(c,fog,min(.98,haze*smoothstep(12.,38.,r)+.52*groundFog));
  gl_FragColor=vec4(c,1.);
}`;

export const lanternVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 view,projection;
uniform vec3 cameraPosition,fighter;
uniform float time;
varying vec3 tint;
varying vec2 uv;
void main(){
  vec4 v=view*vec4(position,1.);
  float s=1.+.097*sin(time*3.4+position.x*4.+position.z);
  v.xy+=normal.xy*s*color.a;
  tint=color.rgb;
  vec3 axis=normalize(cameraPosition-fighter);
  vec3 delta=position-fighter;
  if(fighter.y>0. && dot(axis,delta)>0. && length(cross(axis,delta))<2.1)tint=vec3(0.);
  if(length(position.xz)>21. && dot(position.xz,cameraPosition.xz)>210.)tint=vec3(0.);
  uv=normal.xy;
  gl_Position=projection*v;
}`;
export const lanternPixel = `
precision highp float;
varying vec3 tint;
varying vec2 uv;
void main(){
  float g=max(0.,1.-length(uv));
  gl_FragColor=vec4(tint*(g*g*g*.78+g*g*.13),1.);
}`;
