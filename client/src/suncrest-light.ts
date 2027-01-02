import { Mesh, MeshBuilder, RawTexture, ShaderMaterial, Texture, Vector3, VertexData, type Scene, type TransformNode } from "@babylonjs/core";
import { visuals } from "./visuals";

const vertexSource = `
precision highp float;
attribute vec3 position,normal;
uniform mat4 worldViewProjection;
varying vec3 p,n;
void main(){
  p=position;
  n=normal;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

export const light = `
uniform vec3 cameraPosition;
uniform sampler2D flecks;
uniform float time;
const vec3 sun=vec3(-.5,.8,.35);
const vec3 haze=vec3(.718,.835,.855);
float noise(vec2 uv) {return texture2D(flecks,uv/256.).r;}
vec3 air(vec3 color,vec3 p) {
  float dist=length(p-cameraPosition);
  float nearFog=smoothstep(35.,410.,dist)*.92;
  float summit=smoothstep(90.,190.,p.y);
  return mix(color,haze,nearFog*(1.-summit*.26)+.08*smoothstep(411.,498.,dist));
}
vec3 sky(vec3 d){
  float solar=clamp(dot(d,normalize(sun)),0.,1.);
  vec3 c=mix(haze,vec3(.16,.42,.71),smoothstep(.005,.65,d.y));
  vec2 p=d.xz*4.9/max(d.y,.04)+vec2(time*.013,0.);
  float clouds=.58*noise(p)+.28*noise(p*2.7)+.14*noise(p*7.9);
  c=mix(c,vec3(1.,.959,.86),smoothstep(.43,.75,clouds)*.81*smoothstep(.04,.31,d.y));
  c+=vec3(.97,.64,.31)*(.4*pow(solar,9.)+pow(solar,350.));
  return c;
}`;

const ground = `
precision highp float;
varying vec3 p,n;
uniform sampler2D albedo;
uniform float atmosphere;
uniform vec3 flash,flashColor;
${light}
void main() {
  vec3 N=normalize(n);
  vec3 c=texture2D(albedo,(p.xz+480.5)/961.).rgb;
  vec2 uv=p.xz+vec2(.31,.77)*p.y;
  float grain=noise(uv*16.);
  float soil=noise(uv*1.1);
  float pebbles=smoothstep(.73,.88,noise(uv*4.+grain*.33));
  c*=.77+.22*grain+.23*soil+.19*pebbles;
  // Rock strata follow the cliff rather than stretching the grass texture
  // up a steep wall. Broken ledges catch warm light on their upper lip.
  vec2 face=vec2(dot(p.xz,vec2(.65,.76)),p.y);
  float erosion=noise(face*.22)+noise(face*.68)*.38;
  float layer=fract(.31*p.y+.4*erosion+.1*soil);
  float ledge=smoothstep(.13,.21,layer)-smoothstep(.21,.5,layer);
  vec3 stone=mix(vec3(.29,.25,.27),vec3(.69,.61,.48),erosion*.76);
  stone*=.74+.28*noise(face*vec2(.8,2.4))+.21*grain+.26*ledge;
  c=mix(c,stone,1.-smoothstep(.58,.88,N.y+.075*(erosion-.62)));
  float lit=clamp(dot(N,sun),0.,1.);
  float cloudShadow=smoothstep(.22,.74,noise(p.xz*.011+time*.012));
  c*=vec3(.48,.53,.62)*(.76+.24*N.y)+vec3(.79,.65,.41)*lit*(.79+.21*cloudShadow);
  c+=vec3(.035,.025,.007)*soil;
  if(atmosphere>.5) {
    // Two bands of sun race across the valley, breaking up in the taller
    // grass. Keep the roads warm and the low ground beside the lake cool.
    float meadow=smoothstep(.03,.16,c.g-c.r)*smoothstep(.72,.93,N.y);
    vec2 gust=uv*vec2(.043,.081)-vec2(.17,.043)*time;
    float wind=smoothstep(.28,.81,noise(gust)+.13*soil);
    float thatch=noise(uv*vec2(4.,1.2)+.18*wind);
    float shore=1.-smoothstep(.09,3.,abs(p.y));
    c*=mix(vec3(.72,.82,.98),vec3(1.13,1.08,.96),cloudShadow);
    c*=1.+(.44*thatch-.27+.19*wind)*meadow;
    c+=vec3(.18,.113,.043)*wind*wind*(.11+.46*meadow);
    c+=vec3(.09,.43,.42)*shore*(.28+.3*grain);
    c+=vec3(.31,.22,.074)*smoothstep(.80,.94,grain*.47+soil*.41+wind*.22)*meadow;
  }
  c+=flashColor*max(0.,1.-length(p-flash)*.14);
  gl_FragColor=vec4(air(c,p),1.);
}`;

const water = `
precision highp float;
varying vec3 p;
uniform sampler2D depth;
uniform float atmosphere;
${light}
float height(vec2 q){
  return noise(q*1.7+time*vec2(.28,.65))+.52*noise(q*5.2-time*vec2(.84,.34));
}
void main() {
  vec2 q=p.xz*vec2(.53,1.21);
  float a=height(q);
  vec3 N=normalize(vec3(a-height(q+vec2(.11,0.)),1.28,a-height(q+vec2(0.,.11))));
  vec3 ray=normalize(p-cameraPosition),refl=reflect(ray,N);
  float shore=texture2D(depth,(p.xz+480.5+.69*N.xz)/961.).r;
  float foam=1.-smoothstep(.004,.038,abs(shore-.473+.026*sin(time*2.+6.*a)));
  float fresnel=pow(1.-clamp(-dot(ray,N),0.,1.),3.);
  vec3 c=mix(vec3(.015,.23,.33),vec3(.19,.72,.69),smoothstep(.025,.55,shore));
  c=mix(c,sky(refl),.16+.63*fresnel);
  c+=vec3(1.,.91,.54)*pow(max(0.,dot(refl,normalize(sun))),91.)*1.8;
  c+=vec3(.58,.8,.71)*(foam*(.13+.39*a)+.14*smoothstep(1.09,1.36,a));
  if(atmosphere>.5) {
    float wave=.5+.5*sin(p.z*3.4+p.x*.72+time*2.35+a*3.5);
    float crest=pow(wave,9.)*smoothstep(.60,1.2,a);
    c+=vec3(.74,.97,1.)*crest*(.24+.64*fresnel);
    c+=vec3(.09,.61,.58)*(1.-smoothstep(.04,.17,abs(shore-.47)))*wave*.32;
  }
  float shadow=(1.-smoothstep(6.,10.,abs(p.x-2.6)))*(1.-smoothstep(25.,31.,abs(abs(p.z)-76.)));
  gl_FragColor=vec4(air(c*(1.-.41*shadow),p),1.);
}`;

const foliageVertex = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec3 cameraPosition;
uniform float time;
varying vec3 p,n;
varying vec4 tint;
void main(){
  p=position;
  n=normal;
  tint=color;
  if(color.a>.5){
    float breeze=sin(2.15*time+p.x*.39+p.z*.61)+.31*cos(4.5*time+p.z*1.23);
    p.x+=.12*breeze;
    p.y+=.047*sin(p.x*3.+time*2.);
    if(color.a>1.5) p.y-=.91*smoothstep(24.,66.,distance(p,cameraPosition));
  }
  gl_Position=worldViewProjection*vec4(p,1.);
}`;
const foliage = `
precision highp float;
varying vec3 p,n;
varying vec4 tint;
uniform vec3 focus;
uniform float atmosphere;
${light}
void main(){
  vec3 v=p-cameraPosition, boom=focus-cameraPosition;
  float along=dot(v,boom)/max(.01,dot(boom,boom));
  if(along>=0. && along<.98 && length(v-along*boom)<2.1) discard;
  float f=noise(p.xz*2.+p.y*.65), grain=noise(p.xy*8.+p.z*5.);
  float sunlit=clamp(dot(n,sun),0.,1.);
  vec3 c=tint.rgb*(.78+.23*f+.2*grain);
  if(tint.a>.5) {
    c*=.8+.35*smoothstep(.3,.85,f+.27*grain);
    c+=vec3(.16,.105,.021)*smoothstep(.76,1.,grain*.46+f*.65)*sunlit;
  }
  c*=vec3(.48,.56,.67)*(.93+.19*n.y)+vec3(.91,.76,.44)*sunlit;
  if(atmosphere>.5 && tint.a>.5){
    float silk=smoothstep(.33,.9,grain*.37+.81*f);
    c*=mix(vec3(.73,.81,.94),vec3(1.09,1.06,1.),silk);
    c+=vec3(.16,.109,.032)*silk*sunlit;
  }
  gl_FragColor=vec4(air(c,p),1.);
}`;

export function buildLandscape(scene:Scene,root:TransformNode,height:(x:number,z:number)=>number) {
  let seed=38127;
  const flecks=RawTexture.CreateLuminanceTexture(
    Uint8Array.from({length:65536},()=>(seed=seed*16807%2147483647)/2147483647*256),
    256,256,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  flecks.wrapU=flecks.wrapV=Texture.WRAP_ADDRESSMODE;
  const palette=(url:string)=>{
    const t=new Texture("/suncrest/"+url,scene,false,false,Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel=4;
    return t;
  };
  function material(name:string,fragmentSource:string,vertex=vertexSource) {
    const m=new ShaderMaterial("basin-"+name,scene,{vertexSource:vertex,fragmentSource},{
      attributes:vertex===foliageVertex?["position","normal","color"]:["position","normal"],
      uniforms:["worldViewProjection","cameraPosition","time","focus","flash","flashColor","atmosphere"],
      samplers:["flecks","albedo","depth"]
    });
    m.setTexture("flecks",flecks);
    m.backFaceCulling=false;
    return m;
  }
  const sky=MeshBuilder.CreateSphere("suncrest-sky",{diameter:1010,segments:18},scene);
  const clouds=material("cloudscape",`precision highp float;
    varying vec3 p;
    ${light}
    void main() { gl_FragColor=vec4(sky(normalize(p)),1.); }`);
  sky.material=clouds;
  sky.parent=root;
  sky.isPickable=false;
  const lake=MeshBuilder.CreateGround("suncrest-lake",{width:650,height:310},scene);
  lake.isPickable=false;
  lake.parent=root;
  const ripples=material("water",water).setTexture("depth",palette("water.png"));
  lake.material=ripples;
  const grass=material("hills",ground).setTexture("albedo",palette("albedo.webp"));
  const plants=material("forest",foliage,foliageVertex);
  const size=60;
  const indices=new Uint16Array(size*size*6);
  for(let i=0,k=0;i<size*size;i++) {
    const a=i+Math.floor(i/size),b=a+size+1;
    indices[k++]=a;indices[k++]=b;indices[k++]=a+1;
    indices[k++]=a+1;indices[k++]=b;indices[k++]=b+1;
  }
  for(let oz=-480;oz<480;oz+=2*size) for(let ox=-480;ox<480;ox+=2*size) {
    const mesh=new Mesh("basin-"+ox+"-"+oz,scene);
    const v=new VertexData(),p=new Float32Array(3*(size+1)**2),n=new Float32Array(p.length);
    let k=0;
    for(let j=0;j<=size;j++) for(let i=0;i<=size;i++) {
      const x=ox+i*2,z=oz+j*2;
      p[k]=x;n[k++]=(height(x-2,z)-height(x+2,z))*.25;
      p[k]=height(x,z);n[k++]=1;
      p[k]=z;n[k++]=(height(x,z-2)-height(x,z+2))*.25;
    }
    v.positions=p;v.normals=n;v.indices=indices;
    v.applyToMesh(mesh);
    mesh.isPickable=false;
    mesh.parent=root;
    mesh.material=grass;
    mesh.freezeWorldMatrix();
    // Keep every perimeter vertex, even on distant tiles. Adjacent LODs
    // share an exact edge and the shoreline stays watertight.
    const far=new Mesh("basin-distance",scene);
    const sample=new VertexData(),coarse:number[]=[],normals:number[]=[],triangles:number[]=[];
    const ids=new Uint16Array((size+1)**2);
    for(let j=0;j<=size;j++) for(let i=0;i<=size;i++) {
      const id=j*(size+1)+i;
      if(i && j && i<size && j<size && (!(i%2) || !(j%2))) {
        ids[id]=ids[id-((j+1)%2)*(size+1)-(i+1)%2];
      } else {
        ids[id]=coarse.length/3;
        coarse.push(p[3*id],p[3*id+1],p[3*id+2]);
        normals.push(n[3*id],n[3*id+1],n[3*id+2]);
      }
    }
    for(let i=0;i<indices.length;i+=3) {
      const a=ids[indices[i]],b=ids[indices[i+1]],c=ids[indices[i+2]];
      if(a!==b && a!==c && c!==b) triangles.push(a,b,c);
    }
    sample.positions=coarse; sample.normals=normals;sample.indices=triangles;
    sample.applyToMesh(far);
    far.material=grass;
    far.isPickable=false;
    far.parent=root;
    mesh.addLODLevel(173,far);
    mesh.addLODLevel(543,null);
  }
  const glow=new Vector3();
  return {plants,flecks,update(time:number,target:Vector3) {
    sky.position.copyFrom(scene.activeCamera!.position);
    for(const ink of [plants,grass,ripples,clouds]) ink.setFloat("time",time).setFloat("atmosphere",visuals.world?1:0);
    plants.setVector3("focus",target);
    const lamp=scene.metadata?.spellLight;
    if(lamp) {
      glow.set(lamp.diffuse.r,lamp.diffuse.g,lamp.diffuse.b).scaleInPlace(lamp.intensity*.54);
      grass.setVector3("flash",lamp.position);
    } else glow.setAll(0);
    grass.setVector3("flashColor",glow);
  }};
}
