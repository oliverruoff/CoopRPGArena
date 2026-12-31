import { Constants, ShaderMaterial, type Texture, Vector3, type Scene } from "@babylonjs/core";
import { light } from "./suncrest-light";

// Scenery reserves the fourth colour component for a material or motion weight.
export const masonry=1, grain=2, gilt=3, lamp=4, tile=5, planks=6, flame=7, pennon=8, furnace=10;
const uniforms = ["world","worldViewProjection","view","projection","time","cameraPosition","focus","lift"];
const attributes = ["position","normal","color"];
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 world,worldViewProjection;
uniform float time,lift;
varying vec3 p,n,local;
varying vec4 tint;
void main() {
  local=position; tint=color;
  vec3 v=position;
  // The portcullis retracts into the lintel without protruding through
  // the roof. Its original bounding box encloses the animation.
  if(lift>0.) v.y=min(11.9,v.y+lift);
  if(color.a>7.5 && color.a<9.5) {
    float u=color.a-8.;
    v.z+=u*(.29*sin(2.4*v.x+.7*v.y-4.*time)+.114*cos(4.3*v.x-7.*time));
    v.y+=u*.16*cos(v.x*1.6-2.8*time);
    tint.rgb*=.9+.18*sin(2.4*v.x+.7*v.y-4.*time);
  } else if(color.a>6.5 && color.a<7.5) {
    v.y+=.13*cos(time*11.+v.x*2.+v.y);
    v.x+=.09*sin(time*8.6+v.y*2.);
  }
  p=(world*vec4(v,1.)).xyz;
  n=mat3(world)*normal;
  gl_Position=worldViewProjection*vec4(v,1.);
}`;

const fragmentSource = `
precision highp float;
uniform vec3 focus;
varying vec3 p,n,local;
varying vec4 tint;
${light}
void main() {
  vec3 v=cameraPosition-p;
  float dist=length(v);
  vec3 boom=cameraPosition-focus;
  float along=dot(v,boom)/max(.001,dot(boom,boom));
  if(p.y>focus.y-1.24 && along>0. && along<.995) {
    float r=length(v-along*boom);
    if(r<1.46) discard;
    float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    if(dither>smoothstep(1.46,2.25,r)) discard;
  }
  vec3 N=normalize(n);
  float L=max(0.,dot(N,sun));
  vec2 uv=abs(N.y)>.87?p.xz:vec2(dot(p.xz,vec2(N.z,-N.x)),p.y);
  float k=floor(tint.a+.5);
  float moss=noise(uv*.78);
  float detail=1.-smoothstep(52.,167.,dist);
  vec3 c=tint.rgb*(.78+.26*moss+.18*noise(uv*13.));
  if(k==1. || k==5.) {
    // Stagger the stone courses and scallop the slate tips. Fading the
    // mortar at distance avoids sparkling seams on a small screen.
    bool roof=k==5.;
    vec2 grid=uv*(roof?vec2(1.47,2.4):vec2(.73,1.56));
    grid+=.095*(moss-.5);
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 f=fract(grid);
    if(roof) f.y-=.53*(f.x-.5)*(f.x-.5);
    vec2 seam=.5-abs(f-.5);
    float edge=min(seam.y,.5*seam.x);
    float grout=smoothstep(.008,.066,edge);
    float lip=(1.-smoothstep(.05,.12,f.y))*grout;
    float hue=noise(floor(grid)+.5);
    c*=1.+detail*(.38*(hue-.5)-.38*(1.-grout)+.32*lip);
    if(roof) c*=1.+detail*(.12-.27*f.y);
  } else if(k==2. || k==6.) {
    vec2 rings=k==6.?uv:uv.yx;
    c*=.81+.38*noise(rings*vec2(14.,1.4)+moss);
    if(k==6.) c*=1.-.41*detail*smoothstep(.424,.5,abs(fract(uv.x*2.35)-.5));
  }
  c*=vec3(.61,.67,.78)*(.92+.26*N.y)+vec3(.68,.56,.38)*L;
  c*=.68+.32*smoothstep(-.25,2.1,local.y);
  if(k==3.) {
    float shine=max(0.,dot(N,normalize(sun+normalize(v))));
    c+=vec3(1.,.87,.6)*(.65*pow(shine,26.)+.14*pow(shine,6.));
  }
  if(k==4. || k==7.) c=tint.rgb*(1.16+.095*sin(time*6.8+p.x+p.z));
  if(k==10.) {
    vec2 draught=local.xy*vec2(1.38,.73)-vec2(.17,2.4)*time;
    float heat=.63*noise(draught)+.37*noise(draught*2.7+time);
    float blaze=heat+.65-.142*local.y;
    c=mix(vec3(.29,.048,.03),vec3(1.,.248,.038),smoothstep(.06,.48,blaze));
    c+=vec3(.39,.66,.29)*smoothstep(.49,.85,blaze);
  }
  gl_FragColor=vec4(air(c,p),1.);
}`;

// One depth-tested draw per nearby site for warm light, sparks and smoke.
// Premultiplied blending allows additive sparks and grey plumes in one pass.
const smokeVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 world,view,projection;
uniform float time;
varying vec2 q;
varying vec4 cloud;
void main() {
  vec3 pt=(world*vec4(position,1.)).xyz;
  float seed=position.y*3.1+position.z+position.x*11.;
  float size=color.a;
  cloud=vec4(color.rgb,0.);
  if(size<0.) {
    float f=fract(-size+time*.137);
    pt+=vec3(7.*f*f+sin(7.*f+seed)*f,13.*f,.73*f*sin(9.*f+seed));
    cloud=vec4(color.rgb,1.)*.38*(1.-f)*(1.-f);
    size=.89+f*3.9;
  } else if(size<.14) {
    float f=fract(seed+time*.42);
    pt+=vec3(f*cos(seed+5.*f),4.6*f,f*sin(seed));
    cloud.rgb*=1.-f;
  } else {
    cloud.rgb*=.46+.05*sin(6.7*time+seed)+.04*cos(9.*time);
  }
  vec4 eye=view*vec4(pt,1.);
  cloud*=smoothstep(.46,2.,eye.z)*(1.-smoothstep(64.,138.,eye.z));
  q=normal.xy;
  eye.xy+=q*size;
  gl_Position=projection*eye;
}`;
const smokePixel = `
precision highp float;
varying vec2 q;
varying vec4 cloud;
void main(){
  float r=max(0.,1.-dot(q,q));
  gl_FragColor=cloud*r*r;
}`;

export function architectureLight(scene:Scene,flecks:Texture) {
  const finish=(name:string)=>new ShaderMaterial("suncrest-"+name,scene,{vertexSource,fragmentSource},
    {attributes,uniforms,samplers:["flecks"]}).setTexture("flecks",flecks).setFloat("lift",0);
  const solid=finish("joinery"),gate=finish("portcullis");
  const lights=new ShaderMaterial("suncrest-lanterns",scene,{vertexSource:smokeVertex,fragmentSource:smokePixel},
    {attributes,uniforms,needAlphaBlending:true});
  lights.alphaMode=Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  lights.disableDepthWrite=true;
  lights.backFaceCulling=gate.backFaceCulling=solid.backFaceCulling=false;
  const focus=new Vector3();
  return {solid,gate,lights,update(time:number) {
    const camera=scene.activeCamera!;
    if("target" in camera) focus.copyFrom(camera.target as Vector3);
    solid.setVector3("focus",focus).setFloat("time",time);
    gate.setVector3("focus",focus).setFloat("time",time);
    lights.setFloat("time",time);
  }};
}
