import { Constants, Mesh, MeshBuilder, RawTexture, ShaderMaterial, Texture, Vector3, Vector4, VertexData, type Scene } from "@babylonjs/core";
import { visuals } from "./visuals";

export type Draw = {
  key:string; kind:"ground"|"stone"|"gate"|"prop"|"leaves"|"flame";
  texture:number; mat:string;
  n:number; count:number; positions:number; normals:number; uv:number; colors:number; indices:number;
};

const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 world,worldViewProjection;
uniform vec4 options;
uniform float time;
varying vec3 p,n,light;
varying vec2 tex;
void main(){
  vec3 v=position;
  if(options.x>0.){
    v.x+=sin(time*1.6+v.z*.74+v.y*.4)*.109;
    v.y+=cos(time*1.5+v.x*.38)*.071;
  }else if(options.z==2.){
    v.z+=uv.y*.19*sin(uv.x*9.+v.y*1.75+time*3.);
  }else if(options.z==3.){
    v.x+=.12*sin(10.*time+v.y*3.);
    v.y+=.13*cos(12.*time+v.z*4.);
  }
  p=(world*vec4(v,1.)).xyz;
  n=mat3(world)*normal;
  light=color.rgb;
  tex=uv;
  gl_Position=worldViewProjection*vec4(v,1.);
}`;

const atmosphere = `
uniform vec3 cameraPosition;
uniform float time;
vec3 mist(vec3 ray) {
  float north=smoothstep(-155.,155.,cameraPosition.z+ray.z*100.);
  vec3 haze=mix(vec3(.995,.742,.465),vec3(.62,.776,.84),north);
  vec3 zenith=mix(vec3(.32,.43,.58),vec3(.125,.295,.58),north);
  vec3 sky=mix(haze,zenith,smoothstep(.02,.82,ray.y));
  float sun=clamp(dot(ray,normalize(vec3(-.65,1.,-.52))),0.,1.);
  return sky+vec3(1.,.79,.44)*(.42*pow(sun,15.)+.86*pow(sun,370.));
}`;

const fragmentSource = `
precision highp float;
varying vec3 p,n,light;
varying vec2 tex;
uniform vec4 options;
uniform sampler2D diffuse,shade,ferns,earth,path;
uniform vec3 lamp,hero,flash,flashColor;
uniform float atmosphere;
${atmosphere}
// The sun's depth at each point is stored as two bytes, in 1/256 yard units.
float visible(vec2 uv) {
  float height=dot(texture2D(shade,uv).rg,vec2(.99609375,255.))-24.;
  return smoothstep(-1.25,-.11,p.y-height);
}
void main() {
  vec4 t=texture2D(diffuse,tex);
  if(options.x>0. && t.a<options.x) discard;
  vec3 normal=normalize(n);
  vec3 delta=p-cameraPosition;
  float dist=length(delta);
  vec3 ray=delta/max(.01,dist);
  vec3 toward=hero-cameraPosition;
  float along=dot(delta,toward)/max(.001,dot(toward,toward));
  // Keep the sight line fully clear even at low render scales. Only feather
  // the outer edge, where foliage comes back into view as the camera turns.
  if(options.z==0. && along<.95 && along>0.) {
    float r=length(delta-toward*along);
    if(r<1.85) discard;
    if(r<2.35) {
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(noise>smoothstep(1.85,2.35,r)) discard;
    }
  }
  float north=smoothstep(-55.,73.,p.z);
  vec3 base=t.rgb;
  if(options.z==1.) {
    vec2 uv=p.xz*.104;
    vec3 soil=texture2D(earth,uv).rgb;
    vec3 turf=texture2D(ferns,uv).rgb;
    vec3 trail=texture2D(path,uv).rgb;
    vec3 grain=texture2D(earth,p.xz*.031).rgb;
    float ridge=p.z+8.*sin(p.x*.07)+6.*cos(p.z*.12+p.x*.15)+(grain.r-.8)*123.;
    base=mix(soil,turf,smoothstep(-35.,30.,ridge));
    float track=20.+(1.-smoothstep(54.,130.,abs(p.z)))*(7.*sin(p.z*.037)-5.*cos(p.z*.052));
    float edge=abs(p.x-track)+(grain.r-.8)*16.+2.*sin(.23*p.z);
    base=mix(base,trail,(1.-smoothstep(4.,9.,edge))*(1.-smoothstep(133.,150.,abs(p.z))));
    base*=mix(vec3(.79,.86,.92),vec3(.69,.75,.86),north)*(.84+.28*grain.g);
  }
  vec2 uv=(p.xz+vec2(.65,.52)*p.y+vec2(288.,460.))/vec2(640.,960.);
  vec2 pixel=vec2(.46/2048.,.46/3072.);
  float sun=.25*(visible(uv+pixel)+visible(uv-pixel)+visible(uv+vec2(pixel.x,-pixel.y))+visible(uv-vec2(pixel.x,-pixel.y)));
  float lambert=max(0.,dot(normal,normalize(vec3(-.65,1.,-.52))));
  vec3 fill=mix(vec3(.82,.71,.67),vec3(.68,.76,.89),north);
  vec3 lighting=fill*(.94+.14*normal.y)+vec3(1.,.879,.682)*sun*(.12+.48*lambert);
  float lampStrength=max(0.,1.-length(p-lamp)*.082);
  vec3 accent=mix(vec3(1.,.37,.07),vec3(.25,.68,1.),north);
  lighting+=accent*lampStrength*lampStrength*(.9+.08*sin(time*8.));
  lighting+=flashColor*max(0.,1.-length(flash-p)*.15);
  if(options.z==2.) lighting=vec3(1.07+.10*sin(p.x*3.+time*2.));
  if(options.z==3.) lighting=vec3(1.45+.32*cos(time*9.+p.z*3.));
  if(options.w>0.) lighting+=vec3(.6,.52,.33)*pow(max(0.,dot(reflect(ray,normal),normalize(vec3(-.65,1.,-.52)))),10.);
  lighting+=options.y;
  vec3 col=base*lighting*light;
  if(atmosphere>.5){
    // Project cloud shadows from the same world direction onto every
    // surface, including moving cloth, tree crowns and steep rock faces.
    vec2 skyPoint=p.xz+vec2(.65,.52)*p.y;
    float gust=sin(.125*skyPoint.x+.048*skyPoint.y+.38*time);
    float shade=sin(.058*skyPoint.y+.071*skyPoint.x-.23*time+.43*gust)+gust;
    float lightPool=smoothstep(-1.22,1.35,shade);
    vec3 clear=mix(vec3(1.14,1.06,.93),vec3(1.06,1.07,1.),north);
    col*=mix(vec3(.59,.69,.8),clear,.27*sun+.73*lightPool);
    if(options.z==1.) {
      float fringe=texture2D(ferns,p.xz*vec2(.68,.23)+.011*gust).g;
      float glint=smoothstep(.64,.95,fringe);
      col*=.79+.27*fringe;
      col+=vec3(.13,.092,.019)*glint*sun*lightPool;
    }
    if(options.x>0.) {
      float side=1.-abs(dot(ray,normal));
      col+=vec3(.29,.206,.067)*side*side*sun;
    }
  }
  col=mix(vec3(dot(col,vec3(.28,.59,.13))),col,1.10);
  col=pow(max(col,vec3(0.)),vec3(.94));
  float fog=smoothstep(30.,316.,dist);
  vec3 air=mist(ray);
  gl_FragColor=vec4(mix(col,air,fog),1.);
}`;

const skyFragment = `
precision highp float;
varying vec3 direction;
${atmosphere}
float hash(vec2 p) { return fract(sin(dot(p,vec2(17.39,71.73)))*3558.12); }
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
}
void main(){
  vec3 d=normalize(direction);
  vec2 p=d.xz*2.7/max(.1,d.y)+vec2(time*.013,0.);
  float cloud=noise(p)*.54+noise(p*2.5)*.28+noise(p*6.)*.135+noise(p*15.)*.045;
  vec3 color=mix(mist(d),vec3(1.,.928,.83),smoothstep(.42,.82,cloud)*.72*smoothstep(.03,.24,d.y));
  gl_FragColor=vec4(color,1.);
}`;

// A depth-tested halo and independently rising sparks for every brazier.
function torchlight(scene:Scene,lamps:Vector3[]) {
  const mesh=new Mesh("emberfall-cinders",scene);
  const data=new VertexData();
  const p:number[]=[],uv:number[]=[],indices:number[]=[], seeds:number[]=[];
  for(const light of lamps) for(let j=0;j<13;j++) {
    const n=p.length/3;
    for(let i=0;i<4;i++) {
      p.push(light.x,light.y,light.z);
      seeds.push(j,light.x*3.47+light.z*.516);
    }
    uv.push(-1,-1,1,-1,1,1,-1,1);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  data.positions=p;data.uvs=uv;data.uvs2=seeds;data.indices=indices;
  data.applyToMesh(mesh);
  mesh.isPickable=false;
  const ink=new ShaderMaterial("brazier",scene,{
    vertexSource:`
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv,uv2;
      uniform mat4 view,projection;
      uniform float time;
      varying vec2 v;
      varying vec3 tint;
      varying float strength;
      void main(){
        float seed=uv2.y+uv2.x*2.39;
        float phase=fract(time*(.51+.16*cos(seed))+seed*.38);
        float wind=sin(time*2.3+seed*3.)*.4;
        vec3 p=position;
        float size=3.45;
        strength=.49+.052*sin(6.6*time+seed);
        if(uv2.x>.5) {
          p+=vec3(cos(seed)+wind*phase,phase*3.9-.3,sin(seed))*.89;
          size=.061+.022*wind;
          strength=1.5*(1.-phase);
        }
        v=uv;
        tint=p.z>0.?vec3(.17,.56,1.):vec3(1.,.34,.04);
        vec4 pt=view*vec4(p,1.);
        strength*=(1.-smoothstep(54.,128.,abs(pt.z)))*smoothstep(.6,3.,abs(pt.z));
        pt.xy+=v*size;
        gl_Position=projection*pt;
      }`,
    fragmentSource:`
      precision highp float;
      varying vec2 v;
      varying vec3 tint;
      varying float strength;
      void main(){
        float r=length(v);
        gl_FragColor=vec4(tint, strength*max(0.,exp(-4.*r*r)-.019));
      }`
  },{attributes:["position","uv","uv2"],uniforms:["view","projection","time"],needAlphaBlending:true});
  ink.alphaMode=Constants.ALPHA_ADD;
  ink.backFaceCulling=false;
  mesh.material=ink;
  return {mesh,ink};
}

export function landscapeLight(scene:Scene, depths:Uint8Array, textures:Texture[], lights:number[][], ids:Record<string,number>) {
  const lamps=lights.map(pos=>Vector3.FromArray(pos));
  const glow=torchlight(scene,lamps);
  const nearest=new Vector3(),hero=new Vector3(),flash=new Vector3(),flashColor=new Vector3();
  const shade=new RawTexture(depths,2048,3072,Constants.TEXTUREFORMAT_RG,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
  shade.wrapU=shade.wrapV=Texture.CLAMP_ADDRESSMODE;
  const ferns=textures[ids.grass],earth=textures[ids.sand];
  const sky=MeshBuilder.CreateSphere("emberfall-sky",{diameter:650,segments:18,sideOrientation:Mesh.BACKSIDE},scene);
  sky.isPickable=false;
  const skyInk=new ShaderMaterial("vale-day",scene,{
    vertexSource:`precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 direction;
      void main(){direction=position;gl_Position=worldViewProjection*vec4(position,1.);}`,
    fragmentSource:skyFragment
  },{attributes:["position"],uniforms:["worldViewProjection","time","cameraPosition"]});
  sky.material=skyInk;
  const library=new Map<string,ShaderMaterial>();
  return {
    sky, cinders:glow.mesh,
    surface(draw:Draw) {
      const mode=draw.mat.endsWith("_cloth") ? 2 : draw.kind==="flame" ? 3
        : draw.kind==="ground" && draw.mat!=="rock" ? 1
        : draw.kind==="ground" || draw.kind==="stone" || draw.kind==="gate" ? -1 : 0;
      const key=[draw.texture,mode].join(".");
      const found=library.get(key);
      if(found) return found;
      const m=new ShaderMaterial("vale-"+key,scene,{vertexSource,fragmentSource},{
        attributes:["position","normal","uv","color"],
        uniforms:["world","worldViewProjection","cameraPosition","options","time","lamp","flash","flashColor","hero","atmosphere"],
        samplers:["diffuse","shade","earth","ferns","path"],
      });
      m.backFaceCulling=false;
      m.setVector4("options",new Vector4(draw.mat==="leaf"?.45:0,draw.mat==="gold"?.19:0,mode,draw.mat==="gold"?1:0))
        .setTexture("path",textures[ids.road])
        .setTexture("diffuse",textures[draw.texture]).setTexture("shade",shade).setTexture("ferns",ferns).setTexture("earth",earth)
        .setVector3("lamp",nearest).setVector3("hero",hero).setVector3("flash",flash).setVector3("flashColor",flashColor);
      library.set(key,m);
      return m;
    },
    update(time:number,center:Vector3) {
      // Babylon only applies infiniteDistance to unparented nodes. This
      // sphere belongs to the battleground root so arena rematches hide it.
      sky.position.copyFrom(scene.activeCamera!.position);
      hero.copyFrom(center);
      let best=Infinity;
      for(const point of lamps) {
        const d=Vector3.DistanceSquared(center,point);
        if(d<best){best=d;nearest.copyFrom(point);}
      }
      const source=scene.metadata?.spellLight;
      if(source) {
        flash.copyFrom(source.position);
        flashColor.set(source.diffuse.r,source.diffuse.g,source.diffuse.b).scaleInPlace(source.intensity*.55);
      } else flashColor.setAll(0);
      skyInk.setFloat("time",time);
      glow.ink.setFloat("time",time);
      for(const m of library.values()) m.setFloat("time",time).setFloat("atmosphere",visuals.world?1:0);
    }
  };
}
