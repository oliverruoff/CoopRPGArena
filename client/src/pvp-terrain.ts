import { Color3, Mesh, MeshBuilder, Scene, ShaderMaterial, StandardMaterial, Texture, TransformNode, Vector3 } from "@babylonjs/core";
import { trackFighter } from "./arena-visibility";
import { fortress } from "./pvp-fortress";
import type { PvpState } from "./pvp-mode";
import { finishBridge, showBridgeFighters } from "./pvp-bridge";
import { buildSkyreach } from "./skyreach";
import { buildDuskveil } from "./duskveil";
import { terraceHeight } from "./pvp-moonwake-surface";
import { buildMoonwake } from "./pvp-moonwake";
import { Paving } from "./paving";
import { worldAir } from "./world-air";
import { visuals } from "./visuals";

// The same surface test as the server. Lower-floor players can aim under
// the bridge, upper-floor players can drop effects onto the deck.
export function pvpHeight(state: PvpState, x: number, z: number) {
  if (state.arena?.terraces) return terraceHeight(state.arena.terraces,x,z);
  if (!state.arena?.boundary) return 0;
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
uniform float atmosphere;
void main(){
  vec2 p=worldXZ;
  float r=length(p);
  float caustic=sin(.86*p.x+time+.6*cos(1.34*p.y))+cos(p.y*.8+sin(.7*p.x-time*.52));
  float glint=pow(.5+.5*cos(caustic*5.2+sin(p.y+time)),9.);
  float wave=.5+.5*sin(r*4.+caustic-time*2.);
  float coast=cold*(1.-smoothstep(20.,24.,r+.35*wave));
  vec3 water=mix(vec3(.015,.07,.15),vec3(.03,.38,.48),.43+.2*caustic);
  water+=vec3(.45,.97,.84)*(pow(wave,6.)*coast*.69+glint*.16);
  float crust=sin(.48*p.x+caustic*.7+time*.19)+cos(.61*p.y+caustic*.56-time*.24);
  float heat=1.-smoothstep(.0,.63,abs(crust));
  vec3 fire=mix(vec3(.21,.036,.048),vec3(.99,.225,.02),.16+.63*heat+.13*wave);
  fire+=vec3(.92,.44,.03)*pow(heat,5.)*(.54+.43*glint);
  if(atmosphere>.5){
    float chop=sin(3.1*p.y+sin(1.59*p.x+time*.72)+time*.65)+.63*cos(4.6*p.x+time*.93);
    if(cold>.5){
      // Short ripples catch the sky between the longer swells. The
      // breakers curl around the twelve perimeter pylons.
      float crest=.5+.5*cos(p.y*10.+chop*1.72+time*2.7+caustic);
      float eddy=abs(sin(atan(p.y,p.x)*6.))*3.71;
      float pier=length(vec2(eddy,r-22.23));
      float foam=.5+.5*sin(pier*8.-time*2.4+chop);
      water+=vec3(.019,.22,.33)*(.33+.23*chop+.39*wave);
      water+=vec3(.29,.83,.97)*pow(crest,8.)*smoothstep(.15,1.63,chop)*.51;
      water+=vec3(.32,1.,.89)*foam*(1.-smoothstep(.97,2.52,pier))*.68;
    }else{
      float vents=1.-smoothstep(.0,.24,abs(crust+chop*.18));
      fire*=vec3(.75,.55,.49)+chop*.09;
      fire+=vec3(1.,.54,.087)*vents*(.53+.47*wave);
    }
  }
  float mountain=1.-smoothstep(38.,64.,r);
  gl_FragColor=vec4(mix(fire,water,cold)*(.36+.64*mountain),1.);
}`;

function buildTidevault(scene: Scene, radius: number, pillars: { x:number; z:number; radius:number }[]) {
  const root = new TransformNode("tidevault",scene);
  const slabs = new StandardMaterial("sea slate",scene);
  new Paving(slabs,"tidevault");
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
  // The circumference needs a smooth silhouette. The narrow cross
  // section of the brass wire only occupies a few pixels.
  function ring(radius:number,thickness:number) {
    const count=radius>8?112:64;
    const path=Array.from({length:count+1},(_,i)=>{
      const a=i*Math.PI*2/count;
      return new Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius);
    });
    return MeshBuilder.CreateTube("ring",{path,radius:thickness*.5,tessellation:6},scene);
  }
  const column = (top:number,base:number,height:number) => MeshBuilder.CreateCylinder("pillar",{diameterTop:top,diameterBottom:base,height,tessellation:8},scene);
  batch(ring(radius-.15,.23),brass,0,.03,0);
  batch(ring(radius-.47,.09),glow,0,.02,0);
  batch(ring(3.2,.09),brass,0,.04,0);
  batch(ring(3,.05),glow,0,.04,0);
  for (const p of pillars) {
    batch(column(p.radius*2,p.radius*2,.48),basalt,p.x,.24,p.z);
    batch(column(2.4,2.7,.28),brass,p.x,.57,p.z);
    batch(column(1.4,2.4,2.45),stone,p.x,1.9,p.z);
    batch(column(2.39,2.48,.21),basalt,p.x,.83,p.z);
    batch(column(2.37,2.41,.054),glow,p.x,.963,p.z);
    batch(column(1.78,1.91,.16),brass,p.x,2.89,p.z);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a);
      const ridge=MeshBuilder.CreateBox("fluting",{width:.115,height:1.9,depth:.17},scene);
      ridge.rotation.z=.2;
      batch(ridge,brass,p.x+.98*c,1.92,p.z+.98*s,-a);
      const facet=MeshBuilder.CreatePolyhedron("inlay",{type:1,size:.186},scene);
      facet.scaling.set(.72,2.3,.96);
      batch(facet,glow,p.x+1.013*c,1.94,p.z+1.013*s,-a);
    }
    batch(column(1.92,1.78,.24),brass,p.x,3.18,p.z);
    batch(column(1.8,1.8,.14),glow,p.x,3.36,p.z);
    batch(column(2.16,1.96,.28),basalt,p.x,3.55,p.z);
    batch(column(2.04,2.16,.071),brass,p.x,3.72,p.z);
    batch(MeshBuilder.CreatePolyhedron("lens",{type:1,size:.55},scene),glow,p.x,4.34,p.z);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      batch(column(0,.52,1.6),brass,p.x+.78*Math.cos(a),4.05,p.z+.78*Math.sin(a));
    }
  }
  for (let i=0;i<72;i++) {
    const a=i*Math.PI/36;
    const c=Math.cos(a),s=Math.sin(a);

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

export function installPvpTerrain(scene: Scene, firstArenaMesh: number, low: boolean) {
  const gorge = new TransformNode("blade-gorge",scene);
  const arenaMeshes = scene.meshes.slice(firstArenaMesh);
  for (const mesh of arenaMeshes) {
    mesh.isPickable=false;
    if (!mesh.parent) mesh.parent=gorge;
    else if (!mesh.parent.parent) mesh.parent.parent=gorge;
  }
  const floor = scene.getMeshByName("lower-arena-inset")!.material as StandardMaterial;
  new Paving(floor,"gorge");
  const flagstones = new Texture("/art/flagstones.jpg",scene);
  floor.diffuseTexture = flagstones;
  floor.diffuseColor.set(.59,.60,.71);
  floor.specularColor.set(.04,.04,.06);
  const fighter = new Vector3(0, -100, 0);
  const gorgeLights=fortress(scene,gorge,flagstones,false,low,fighter);
  const sparks=worldAir(gorge,"forge",low);
  let jets:ReturnType<typeof worldAir>|undefined;
  let seaLights:ReturnType<typeof fortress>|undefined;
  finishBridge(scene,gorge,flagstones,fighter);
  scene.getMeshByName("pvp-canyon-floor")!.setEnabled(false);
  const ocean = MeshBuilder.CreateGround("pvp-current",{width:220,height:220},scene);
  ocean.position.y=-5.4;
  ocean.isPickable=false;
  const water = new ShaderMaterial("pvp-water",scene,{vertexSource,fragmentSource:oceanSource},{
    attributes:["position"], uniforms:["worldViewProjection","time","cold","atmosphere"]
  });
  ocean.material=water;
  let vault: TransformNode | undefined;
  let highlands: ReturnType<typeof buildSkyreach> | undefined;
  let abbey: ReturnType<typeof buildDuskveil> | undefined;
  let temple: ReturnType<typeof buildMoonwake> | undefined;
  return (state: PvpState, reduced = false) => {
    if (state.matchState === "lobby" || !state.arena) return;
    const sea=state.arena.id==="tidevault", sky=state.arena.id==="skyreach";
    const ruins=state.arena.id==="duskveil", bridge=state.arena.id==="blade_ridge";
    const moonwake=state.arena.id==="moonwake";
    if(moonwake && !temple) temple=buildMoonwake(scene,state.arena,low);
    if(temple && temple.root.isEnabled()!==moonwake) temple.root.setEnabled(moonwake);
    if (sea && !vault)
      vault=buildTidevault(scene,state.arena.radius,state.arena.pillars);
    if (sky && !highlands) highlands=buildSkyreach(scene,state.arena,low);
    if (ruins && !abbey) abbey=buildDuskveil(scene,state.arena,low);
    if(gorge.isEnabled()!==bridge) gorge.setEnabled(bridge);
    if(abbey && abbey.root.isEnabled()!==ruins) abbey.root.setEnabled(ruins);
    if(vault && vault.isEnabled()!==sea) vault.setEnabled(sea);
    if(highlands && highlands.root.isEnabled()!==sky) highlands.root.setEnabled(sky);
    if(ocean.isEnabled()!==(sea||bridge)) ocean.setEnabled(sea||bridge);
    const t=(performance.now()/1000)%2000;
    if(moonwake) { temple!.update(t,state,reduced); return; }
    if(sky) { highlands!.update(t,state,reduced); return; }
    if(ruins) { abbey!.update(t,state,reduced); return; }
    if(bridge) {
      trackFighter(scene,state,fighter);
      showBridgeFighters(scene,state);
      sparks(t);
    }
    if(sea && vault) {
      seaLights??=fortress(scene,vault,flagstones,true,low);
      jets??=worldAir(vault,"tidevault",low);
      jets(t);
    }
    (sea?seaLights:gorgeLights)?.(t);
    ocean.position.y=sea?-1.24:-5.4;
    water.setFloat("time",t).setFloat("cold",sea ? 1 : 0).setFloat("atmosphere",visuals.world?1:0);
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
