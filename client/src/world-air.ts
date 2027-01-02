import { Constants, ShaderMaterial, type TransformNode, type Color3, type Vector3 } from "@babylonjs/core";
import { Scenery } from "./scenery";
import { bindSight, exteriorSight, randomSource } from "./foliage";
import { visuals } from "./visuals";

// Each scene has one batch. The vertices hold permanent world anchors.
// Drift, rotation, spawning and fade all run on the GPU. Nothing in this
// layer participates in picking, shadows, obscuring a fighter or navigation.
type Place = "sanctum"|"tidevault"|"forge"|"meadow"|"abbey"|"temple"|"vale"|"basin";
const flight:Record<Place,string>={
  sanctum:`
    if(size>1.) {
      rgb*=size>2.?aura*vec3(.69,.86,.95):vec3(1.,.72,.35);
      size*=1.+.08*sin(time*3.+seed);
    } else {
      p.y+=2.4*sin(f*3.1416); p.xz+=f*vec2(cos(seed),sin(seed))*1.76;
      rgb*=aura*life;
    }`,
  tidevault:`
    if(size<1.){
      p.xz+=vec2(cos(seed+f*4.),sin(seed+f*4.))*.96;
      p.y+=f*3.33;rgb*=life;
    }else size*=.86+.17*sin(time*1.71+seed);`,
  forge:`
    p.x+=sin(seed+5.*f)*.61+f*f*4.1; p.z+=f*1.68;
    p.y+=f*7.;rgb*=life;
    scale.y=1.94;`,
  meadow:`
    p.y+=.75*sin(t*2.7+seed)+f; p.z+=1.78*sin(seed+f*4.);
    p.x+=f*12.-6.;
    scale.y=.42+.39*sin(t*4.3+seed);turn=sin(t+seed);
    opacity*=life;`,
  abbey:`
    if(size>1.) {
      p.x+=4.*sin(seed+t*.45);p.y+=.25*sin(seed+t);
      scale.y=.19;rgb*=.49+.36*cos(t+seed);
    }else{
      float theta=t*.54+seed;
      float radius=3.95+.47*cos(t+seed);
      p.xz+=radius*vec2(sin(theta),cos(theta));
      p.y+=f*4.8; scale.y=1.68;rgb*=life;
    }`,
  temple:`
    p.y+=7.9*(1.-f)+.29*sin(9.*f+seed);
    p.x+=sin(11.*f+seed)+8.*f-4.;p.z+=1.2*sin(9.*f+seed*3.);
    turn=seed+t*1.43;
    scale.y=.3+.68*abs(sin(t*2.2+seed));opacity*=life;`,
  vale:`
    p=drift(p,seed,f);
    rgb=mix(rgb*vec3(1.,.43,.12),rgb,smoothstep(-32.,62.,p.z));
    opacity*=life;`,
  basin:`
    p=drift(p,seed,f);
    scale.y=.36+.51*abs(sin(seed+2.7*t));turn=t*1.68+seed;
    opacity*=life;`
};

const vertex=`
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 view,projection,world;
uniform vec3 focus,aura;
uniform float time;
varying vec3 rgb;
varying vec2 uv;
varying float opacity;
#ifdef CASCADE
varying vec3 worldPoint;
#endif
// Recycle the far side of the volume as riders cross the map. Remain
// anchored when they pan or change direction, without any terrain reads.
vec3 drift(vec3 p,float seed,float f) {
  vec2 q=mod(p.xz+vec2(time*.79+sin(seed+time),cos(time+seed))-focus.xz+27.,54.)-27.;
  opacity*=1.-smoothstep(16.,26.,length(q));
  return vec3(q.x+focus.x,focus.y+p.y+.81*sin(5.*f+seed),q.y+focus.z);
}
void main() {
  vec3 p=(world*vec4(position,1.)).xyz;
  float seed=position.x*11.+position.y*7.+position.z*19.;
  float t=time;
  float f=fract(seed+time*(.17+.041*sin(seed)));
  float life=smoothstep(.04,.31,f)*(1.-smoothstep(.72,.99,f));
  rgb=color.rgb;opacity=1.;
  float size=color.a;
  vec2 scale=vec2(1.);float turn=0.;
  // flight
  vec4 v=view*vec4(p,1.);
  opacity*=smoothstep(3.,9.,abs(v.z));
  uv=normal.xy;
  vec2 offset=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*(uv*scale*size);
#ifdef CASCADE
  // The halo can span the whole opening even when its centre lies
  // outside. Undo the view rotation to test the expanded billboard.
  worldPoint=p+vec3(offset,0.)*mat3(view);
#endif
  v.xy+=offset;
  gl_Position=projection*v;
}`;
const petal=`
  vec2 q=uv;
  q.y+=q.x*.27;
  float lobe=length(q*vec2(1.,1.16))+.24*abs(q.x)-.27*q.x;
  float mask=1.-smoothstep(.60,.95,lobe);
  float blade=1.-smoothstep(.02,.171,abs(q.y));
  gl_FragColor=vec4(rgb*(1.+blade*.39+.21*q.y),opacity*mask*.89);`;
const wisp=`
  float k=1.-min(1.,length(uv));
  float flare=max(0.,1.-abs(uv.y)*27.)*k;
  gl_FragColor=vec4(rgb*opacity*(k*k*.68+.41*k*k*k*k+.15*flare),1.);`;

export function worldAir(root:TransformNode,place:Place,low=false) {
  const rand=randomSource(562);
  const scene=root.getScene(), cards=new Scenery();
  const petals=place==="temple"||place==="meadow"||place==="basin"||place==="vale";
  const bg=place==="vale"||place==="basin";
  const cascade=place==="sanctum";
  const n=low?64:169;
  const tau=Math.PI*2;
  const ink=new ShaderMaterial(place+"-air",scene,{
    vertexSource:vertex.replace("// flight",flight[place]),
    fragmentSource:`precision highp float;
      varying vec3 rgb;
      varying vec2 uv;
      varying float opacity;
      ${cascade?exteriorSight:""}
      void main(){
        ${cascade?"if (blocksView()) discard;":""}
        ${petals?petal:wisp}
      }`
  },{
    attributes:["position","normal","color"],
    uniforms:["view","projection","time","world","aura","focus","fighter","eye"],
    defines:cascade?["#define CASCADE"]:[],
    needAlphaBlending:true,
  });
  ink.backFaceCulling=false;
  ink.disableDepthWrite=true;
  ink.alphaMode=petals?Constants.ALPHA_COMBINE:Constants.ALPHA_ONEONE;
  if(cascade) {
    ink.onBindObservable.add(()=>bindSight(ink));
    for(let i=0;i<8;i++){
      const a=i*tau/8,c=Math.cos(a),s=Math.sin(a);
      if(c<-.3) continue;
      cards.billboard(0x87edff,[s*30,.4,c*30],4.7);
      cards.billboard(0x87edff,[s*30.6,3.8,c*30.6],3.52);
      for(const d of [-2.12,2.12]) cards.billboard(0xffda73,[s*30.32+c*d,4.23,c*30.32-s*d],1.7);
      for(let j=0;j<(low?12:34);j++) {
        const d=rand()*4-2;
        cards.billboard(0xffffff,[s*29.84+c*d,-.52,c*29.84-s*d],.06+rand()*.19);
      }
    }
  } else if(place==="tidevault") {
    for(let i=0;i<6;i++){
      const a=(i+.5)*tau/6,x=10*Math.cos(a),z=10*Math.sin(a);
      cards.billboard(0x29ffe6,[x,4.46,z],2.65);
      for(let j=0;j<(low?6:14);j++) cards.billboard(0x83ffeb,[x,3.21+rand()*.48,z],.085+rand()*.15);
    }
  } else if(place==="abbey") {
    for(let i=0;i<(low?22:47);i++){
      cards.billboard(i%6?0x37edc9:0xe7fff9,[0,.15+rand(),0],.061+rand()*.225);
      const a=rand()*tau,d=12+rand()*11;
      if(i%2===0) cards.billboard(0x2a766d,[d*Math.sin(a),.45,d*Math.cos(a)],3.43+rand()*3);
    }
  } else for(let i=0;i<n;i++) {
    const a=rand()*tau,d=6+14*Math.sqrt(rand());
    const x=d*Math.cos(a),z=d*Math.sin(a);
    if(place==="forge"){
      const high=i%4===0;
      cards.billboard(i%3?0xff8224:0xffe682,[high?(i%8?14:-14):rand()*55-27.5,high?6.81:.39,(high?4.7:17.2)*(i%3?1:-1)],.067+rand()*.123);
    } else if(place==="temple"){
      cards.billboard(i%4?0xf99bc1:0xffdee5,[x,.04,z],.063+rand()*.089);
    } else if(place==="meadow") {
      cards.billboard(i%4?0xffda71:0xffebbd,[x,1.58+rand()*2.38,z],.054+.11*rand());
    } else {
      cards.billboard(i%2?0xffcb49:0xfff0b2,[rand()*54,.45+rand()*4,rand()*54],.046+rand()*.091);
    }
  }
  const mesh=cards.create(root,ink,"air");
  if(place==="sanctum")mesh.name="sanctum-air";
  mesh.alwaysSelectAsActiveMesh=bg||place==="abbey";
  mesh.setEnabled(false);
  return (time:number,focus?:Vector3,aura?:Color3)=>{
    if(mesh.isEnabled(false)!==visuals.world) mesh.setEnabled(visuals.world);
    if(!visuals.world)return;
    ink.setFloat("time",time%2048);
    if(focus)ink.setVector3("focus",focus);
    if(aura)ink.setColor3("aura",aura);
  };
}
