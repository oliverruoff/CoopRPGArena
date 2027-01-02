import { engraving } from "./field-engraving";
import { visuals } from "./visuals";
import { MeshBuilder, Scene, ShaderMaterial, TransformNode, Vector2 } from "@babylonjs/core";
import { thornRush } from "./thorn-rush";
import type { Danger } from "./danger";
import { mobileGraphics } from "./settings";

const kinds = ["arena_lava", "arena_tide", "arena_eruption", "arena_maelstrom", "arena_fault", "arena_tempest", "arena_vines"];

// Local x points down the lane. The height field and colour pass share a clock
// with the server, including when a player reconnects mid-wave.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec2 axis, origin;
uniform float span, radius, kind, age, front, time;
varying vec2 p, worldXZ;
varying float height;
void main(){
  p=position.xz;
  vec2 local=axis*(p.x-span*.5)+vec2(-axis.y,axis.x)*p.y;
  worldXZ=origin+local;
  float d=length(vec2(max(0.,abs(p.x)-span*.5),p.y));
  float fall=1.-smoothstep(.62,1.,d/radius);
  height=0.;
  if(kind==1. && age>=0.){
    float crest=p.x+span*.5-front*span+.24*sin(p.y*3.+time*9.);
    float face=exp(-abs(crest)*mix(.65,1.9,step(0.,crest)));
    height=fall*face*(2.45+.22*sin(time*10.+p.y*5.));
    local+=axis*height*.32;
  } else if(age>=0.){
    float t=min(1.,age);
    float lift=sin(t*3.14159);
    if(kind==0.) height=fall*(.11+.08*sin(p.x*3.+time*7.))*lift;
    if(kind==2.) height=fall*exp(-d*d*.65)*3.3*lift;
    if(kind==3.) height=fall*smoothstep(2.6,3.8,d)*(.6+.31*sin(d*4.+time*12.))*lift;
    if(kind==4.) height=fall*(.5+.43*sin(floor(p.x*1.65)*32.))*lift;
  }
  gl_Position=worldViewProjection*vec4(local.x,height,local.y,1.);
}`;
const fragmentSource = `
precision highp float;
uniform float span,radius,inner,kind,age,front,time,arena,ornate;
${engraving}
varying vec2 p,worldXZ;
varying float height;
float hash(vec2 q){
  vec3 v=fract(q.xyx*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 q){
  vec2 i=floor(q), f=fract(q);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
void main(){
  if(length(worldXZ)>arena) discard;
  float d=length(vec2(max(0.,abs(p.x)-span*.5),p.y));
  float sdf=max(d-radius,inner>0.?inner-d:-100.);
  if(sdf>.06)discard;
  float edge=1.-smoothstep(0.,.11,abs(sdf+.04));
  float a=atan(p.y,p.x+.0001);
  bool cold=kind==1.||kind==3.||kind==5.;
  vec3 base=cold?vec3(.03,.38,.99):vec3(1.,.165,.018);
  vec3 light=cold?vec3(.63,1.,1.):vec3(1.,.86,.24);
  if(kind==6.){base=vec3(.14,.67,.06);light=vec3(.94,1.,.28);}
  float q=noise(p*1.9+vec2(-time*2.,time*.53))*.65+noise(p*5.1-time)*.35;
  float slit=abs(p.y+.44*sin(1.7*p.x)+.65*(noise(vec2(p.x*3.,1.))-.5));
  float progress=clamp(1.+age/2.6,0.,1.);
  float f=span>0.?abs(p.y)/radius:d/radius;
  float pulse=.5+.5*sin(time*8.);
  float pattern=span>0.?p.x*.54-abs(p.y)*.55:d*.57+a*.32;
  float ribbon=1.-smoothstep(.03,.12,abs(fract(pattern-time*1.15)-.5));
  if(age<0.){
    float ring=1.-smoothstep(.0,.11,abs(f-progress));
    float crack=kind==0.||kind==4.?1.-smoothstep(.035,.22,slit):0.;
    float bright=max(edge,max(.72*ring,crack*progress));
    vec3 col=mix(base,light,bright);
    float alpha=.22+.17*ribbon+.23*progress+.1*pulse+bright*.68;
    if(ornate>.5){
      vec2 mark=inlay(p,d,-sdf,radius,inner,vec2(-span,0.),time,progress);
      float jewel=clamp(mark.x+.62*mark.y,0.,1.);
      col=mix(col,light,jewel);
      alpha+=jewel*.8+.17*strokeAt(sdf,.54);
    }
    gl_FragColor=vec4(col,min(1.,alpha));
    return;
  }
  float alpha=1.-smoothstep(.52,1.15,age);
  vec3 col;
  if(kind==6.){
    float delta=p.x+span*.5-front*span;
    float braid=cos(p.y*6.+sin(p.x*1.6-time*6.)*2.+q*3.);
    col=mix(vec3(.016,.14,.026),light,smoothstep(.15,1.,braid));
    alpha=(1.-smoothstep(1.,2.3,delta))*smoothstep(-15.,-2.,delta)*(.5+q*.5);
  } else if(kind==1.){
    float delta=p.x+span*.5-front*span;
    float wake=smoothstep(-10.,-1.,delta);
    float foam=smoothstep(.66,2.1,height+q*.62);
    col=mix(vec3(.005,.15,.46),vec3(.04,.79,.96),q);
    col=mix(col,vec3(.88,1.,1.),foam);
    alpha=delta>2.6?.27+.42*edge+.12*ribbon:wake*(.71+.28*foam);
  } else if(kind==0.||kind==4.){
    float width=kind==0.?1.38:.32;
    float split=1.-smoothstep(.0,.19,slit-(width+.66*(q-.5))*alpha);
    float flow=noise(vec2(p.x*.9-time*2.,p.y*2.+q*2.));
    float heat=smoothstep(.17,.85,.53*flow+.47*q);
    col=mix(vec3(.09,.025,.02),mix(vec3(.93,.04,.004),vec3(1.,.89,.14),heat),split);
    col+=vec3(.85,.21,.03)*smoothstep(.63,.77,q);
    alpha*=1.-smoothstep(.61+.28*q,1.,f+.18*(q-.5));
  } else if(kind==3.){
    float spiral=.5+.5*sin(5.*a+2.6*d+age*17.+3.*q);
    col=mix(vec3(.025,.055,.34),vec3(.1,.85,1.),spiral*.76+q*.35)+edge*.49;
    alpha*=.89;
  } else {
    float shock=1.-smoothstep(.0,.1,abs(f-min(1.,age*2.5)));
    col=mix(base,light,clamp(q+height*.4+shock,0.,1.));
    alpha*=.38+.48*q+.45*shock;
  }
  gl_FragColor=vec4(col,alpha*(1.-smoothstep(.0,.06,sdf)));
}`;

export function arenaField(scene: Scene, id: string, zone: Danger, burst: boolean, arena: number) {
  const root = new TransformNode(id, scene);
  const dx = zone.x - (zone.fromX ?? zone.x),
    dz = zone.z - (zone.fromZ ?? zone.z);
  const span = Math.hypot(dx, dz),
    kind = kinds.indexOf(zone.abilityId ?? "");
  const width = span + 2 * zone.radius + 0.2;
  const mesh = MeshBuilder.CreateGround(
    id + "-surface",
    {
      width,
      height: 2 * zone.radius + 0.2,
      subdivisionsX: span ? (mobileGraphics ? 92 : 176) : mobileGraphics ? 18 : 36,
      subdivisionsY: mobileGraphics ? 14 : 32,
    },
    scene,
  );
  mesh.parent = root;
  mesh.position.y = 0.095;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  root.position.set(zone.x, 0, zone.z);
  const shader = new ShaderMaterial(
    id + "-surge",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position"],
      uniforms: [
        "worldViewProjection",
        "axis",
        "origin",
        "span",
        "kind",
        "radius",
        "inner",
        "age",
        "time",
        "front",
        "arena",
        "ornate",
      ],
      needAlphaBlending: true,
    },
  );
  mesh.material = shader;
  shader.backFaceCulling = false;
  shader.disableDepthWrite = true;
  shader
    .setVector2("axis", span ? new Vector2(dx / span, dz / span) : new Vector2(1, 0))
    .setVector2("origin", new Vector2(zone.x, zone.z))
    .setFloat("span", span)
    .setFloat("kind", kind)
    .setFloat("radius", zone.radius)
    .setFloat("inner", zone.innerRadius ?? 0)
    .setFloat("arena", arena);
  const vines=kind===6 && span ? thornRush(root,dx,dz,arena) : undefined;
  const start = performance.now() / 1000;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const now = performance.now() / 1000;
    const remaining =
      (root.metadata?.remaining ?? zone.remaining ?? 2.6) - (now - (root.metadata?.sampleTime ?? start));
    const age = burst ? now - start : zone.travel ? zone.travel - remaining : Math.min(-.001, -remaining);
    vines?.(age/(zone.travel || 1));
    shader
      .setFloat("time", now % 200)
      .setFloat("ornate", visuals.runes ? 1 : 0)
      .setFloat("age", age)
      .setFloat("front", Math.min(1, Math.max(0, age / (zone.travel || 1))));
    if (burst && age >= 1.15) root.dispose(false, true);
  });
  root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(observer));
  return root;
}
