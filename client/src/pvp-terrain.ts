import { Color3, Mesh, MeshBuilder, Scene, ShaderMaterial, StandardMaterial, Texture, TransformNode } from "@babylonjs/core";
import type { PvpState } from "./pvp-mode";
import { finishBridge, showBridgeFighters } from "./pvp-bridge";

// The same surface test as the server. Lower-floor players can aim under
// the bridge, upper-floor players can drop effects onto the deck.
export function pvpHeight(state: PvpState, x: number, z: number) {
  if (state.mode === "ffa") return 0;
  if (Math.abs(Math.abs(x) - 7) <= 2.3 && Math.abs(z) >= 4 && Math.abs(z) <= 10)
    return (10 - Math.abs(z)) * 5 / 6;
  return Math.abs(x) <= 18 && Math.abs(z) <= 4 && state.players[state.you]?.position.y > 2.2 ? 5 : 0;
}

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 worldXZ;
void main(){
  worldXZ=position.xz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

const oceanSource = `
precision highp float;
varying vec2 worldXZ;
uniform float time;
uniform float cold;
void main(){
  vec2 p=worldXZ;
  float r=length(p);
  float caustic=sin(.86*p.x+time+.6*cos(1.34*p.y))+cos(p.y*.8+sin(.7*p.x-time*.52));
  float glint=pow(.5+.5*cos(caustic*5.2+sin(p.y+time)),9.);
  float wave=.5+.5*sin(r*4.+caustic-time*2.);
  float coast=cold*(1.-smoothstep(20.,24.,r+.35*wave));
  vec3 water=mix(vec3(.015,.07,.15),vec3(.03,.38,.48),.43+.2*caustic);
  water+=vec3(.45,.97,.84)*(pow(wave,6.)*coast*.69+glint*.16);
  vec3 fire=mix(vec3(.26,.035,.01),vec3(.87,.21,.03),wave*.43+caustic*.19+glint*.23);
  float mountain=1.-smoothstep(38.,64.,r);
  gl_FragColor=vec4(mix(fire,water,cold)*(.36+.64*mountain),1.);
}`;

const tideSource = `
precision highp float;
varying vec2 worldXZ;
uniform float time, radius, centerZ;
void main(){
  if(centerZ<1. && length(worldXZ)>21.) discard;
  if(centerZ>1. && (abs(worldXZ.x)>29. || abs(worldXZ.y)>17.)) discard;
  vec2 p=worldXZ-vec2(0.,centerZ);
  float d=length(p)-radius;
  float line=1.-smoothstep(.085,.18,abs(d));
  float angle=atan(p.y,p.x);
  float teeth=1.-smoothstep(.12,.2,abs(sin(angle*24.+time*.42)));
  float tick=teeth*(1.-smoothstep(.20,.36,abs(d)));
  float edge=max(line,tick);
  float ripple=pow(.5+.5*cos(d*3.+time*3.+sin(angle*12.)),6.);
  vec3 color=mix(vec3(.88,.095,.028),vec3(1.,.88,.45),edge);
  float alpha=max(edge,step(0.,d)*(.26+.2*ripple)+.29*exp(-abs(d)*1.3));
  gl_FragColor=vec4(color,alpha);
}`;

function buildTidevault(scene: Scene, radius: number, pillars: { x:number; z:number; radius:number }[]) {
  const root = new TransformNode("tidevault",scene);
  const slabs = new StandardMaterial("sea slate",scene);
  slabs.diffuseTexture = new Texture("/art/flagstones.jpg",scene);
  slabs.diffuseColor.set(.67,.83,.97);
  slabs.specularColor.set(.045,.054,.06);
  const floor = MeshBuilder.CreateCylinder("tidevault-floor",{ diameter:radius*2, height:1.75, tessellation:128 },scene);
  floor.position.y=-.88;
  floor.material=slabs;
  floor.parent=root;
  floor.isPickable=false;
  const batches = new Map<string,Mesh[]>();
  function batch(piece: Mesh, color: string, x: number, y: number, z: number, angle = 0) {
    piece.position.set(x,y,z);
    piece.rotation.y = angle;
    if (!batches.has(color)) batches.set(color,[]);
    batches.get(color)!.push(piece);
  }
  const basalt="#26344c", stone="#516080", brass="#bc854d", glow="#48e7d2";
  const ring = (r:number,thickness:number) => MeshBuilder.CreateTorus("ring",{diameter:r*2,thickness,tessellation:80},scene);
  const column = (top:number,base:number,height:number) => MeshBuilder.CreateCylinder("pillar",{diameterTop:top,diameterBottom:base,height,tessellation:8},scene);
  batch(ring(radius-.15,.23),brass,0,.03,0);
  batch(ring(radius-.47,.09),glow,0,.02,0);
  batch(ring(3.2,.09),brass,0,.04,0);
  batch(ring(3,.05),glow,0,.04,0);
  for (const p of pillars) {
    batch(column(p.radius*2,p.radius*2,.48),basalt,p.x,.24,p.z);
    batch(column(2.4,2.7,.28),brass,p.x,.57,p.z);
    batch(column(1.4,2.4,2.45),stone,p.x,1.9,p.z);
    batch(column(1.92,1.78,.24),brass,p.x,3.18,p.z);
    batch(column(1.8,1.8,.14),glow,p.x,3.36,p.z);
    batch(column(2.16,1.96,.28),basalt,p.x,3.55,p.z);
    batch(MeshBuilder.CreatePolyhedron("lens",{type:1,size:.55},scene),glow,p.x,4.34,p.z);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      batch(column(0,.52,1.6),brass,p.x+.78*Math.cos(a),4.05,p.z+.78*Math.sin(a));
    }
  }
  for (let i=0;i<72;i++) {
    const a=i*Math.PI/36;
    const c=Math.cos(a),s=Math.sin(a);
    const h=(i%7)*.75 + 2.2;
    const r=28 + 1.8*Math.sin(i*3.1);
    batch(column(3.2,5.25,h*1.9),i%3?basalt:stone,r*c,s<-.1?-3:.04*h,r*s,a);
    batch(MeshBuilder.CreateBox("guide",{width:i%3===0?1.18:.53,height:.07,depth:.17},scene),i%3===0?glow:brass,c*(radius-1.3),.02,s*(radius-1.3),-a);
    if(i%6===0){
      batch(column(1.92,2.42,2),stone,c*(radius+1.23),-.23,s*(radius+1.23));
      batch(column(1.94,1.94,.18),brass,c*(radius+1.23),.83,s*(radius+1.23));
      batch(column(.02,1.7,1.7),glow,c*(radius+1.23),1.75,s*(radius+1.23));
    }
  }
  for (const [hex,parts] of batches) {
    const merged = Mesh.MergeMeshes(parts,true,true)!;
    merged.parent=root;
    merged.name="tidevault-"+hex;
    merged.isPickable=false;
    const material=new StandardMaterial(merged.name,scene);
    material.diffuseColor=Color3.FromHexString(hex);
    material.specularColor.set(.05,.06,.12);
    if(hex===glow) material.emissiveColor=material.diffuseColor.scale(.7);
    merged.material=material;
    merged.freezeWorldMatrix();
  }
  return root;
}

export function installPvpTerrain(scene: Scene, firstArenaMesh: number) {
  const gorge = new TransformNode("blade-gorge",scene);
  const arenaMeshes = scene.meshes.slice(firstArenaMesh);
  for (const mesh of arenaMeshes) {
    mesh.isPickable=false;
    if (!mesh.parent) mesh.parent=gorge;
    else if (!mesh.parent.parent) mesh.parent.parent=gorge;
  }
  const floor = scene.getMeshByName("lower-arena-inset")!.material as StandardMaterial;
  const flagstones = new Texture("/art/flagstones.jpg",scene);
  floor.diffuseTexture = flagstones;
  floor.diffuseColor.set(.89,.64,.53);
  finishBridge(scene,gorge,flagstones);
  scene.getMeshByName("pvp-canyon-floor")!.setEnabled(false);
  const ocean = MeshBuilder.CreateGround("pvp-current",{width:220,height:220},scene);
  ocean.position.y=-1.24;
  ocean.isPickable=false;
  const water = new ShaderMaterial("pvp-water",scene,{vertexSource,fragmentSource:oceanSource},{
    attributes:["position"], uniforms:["worldViewProjection","time","cold"]
  });
  ocean.material=water;
  const field = MeshBuilder.CreateGround("pvp-tide",{width:114,height:94},scene);
  const deck = MeshBuilder.CreateGround("pvp-deck-tide",{width:36,height:8},scene);
  field.position.y=.12;
  deck.position.y=5.12;
  const ring = new ShaderMaterial("closing tide",scene,{vertexSource,fragmentSource:tideSource},{
    attributes:["position"], uniforms:["worldViewProjection","time","radius","centerZ"], needAlphaBlending:true
  });
  for (const mesh of [deck,field]) {
    mesh.material=ring;
    mesh.isPickable=false;
    mesh.setEnabled(false);
  }
  let vault: TransformNode | undefined;
  return (state: PvpState) => {
    if (state.matchState === "lobby") return;
    const ffa=state.mode==="ffa";
    if (ffa && !vault && state.arena?.id === "tidevault")
      vault=buildTidevault(scene,state.arena.radius,state.arena.pillars);
    if(gorge.isEnabled()===ffa) gorge.setEnabled(!ffa);
    if(vault && vault.isEnabled()!==ffa) vault.setEnabled(ffa);
    const me=state.players[state.you];
    if(!ffa) showBridgeFighters(scene,state);
    const t=(performance.now()/1000)%2000;
    water.setFloat("time",t).setFloat("cold",ffa ? 1 : 0);
    const tide=state.tide;
    const visible=Boolean(tide?.warning);
    if(field.isEnabled()!==visible) field.setEnabled(visible);
    const below=!ffa && me?.position.y<=2.2;
    field.renderingGroupId=below?1:0;
    if(deck.isEnabled()!==(!ffa && visible && !below)) deck.setEnabled(!ffa && visible && !below);
    if(tide?.warning) {
      ring.setFloat("time",t).setFloat("radius",tide.collapseIn > 0 ? tide.radius : 0).setFloat("centerZ",tide.z);
    }
  };
}

// Keep nearby fighters' health and cast names legible in a melee cluster.
const nameplates: {x:number; y:number; height:number}[] = [];
export function resetPvpNames() { nameplates.length = 0; }
export function placePvpName(screen: {x:number; y:number; visible:boolean}, height: number) {
  if (!screen.visible) return;
  for (let i=0; i<nameplates.length; i++) {
    const clash = nameplates.find(p => Math.abs(p.x - screen.x) < 106 && screen.y > p.y - p.height && screen.y - height < p.y);
    if(!clash) break;
    screen.y = clash.y - clash.height;
  }
  nameplates.push({x:screen.x, y:screen.y, height});
}
