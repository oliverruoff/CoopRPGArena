import { aqueduct } from "./aqueduct";
import { Paving } from "./paving";
import { worldAir } from "./world-air";
import { updateFoliage } from "./foliage";
import {
  Color3,
  Mesh,
  MeshBuilder,
  VertexData,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  TransformNode,
  VertexBuffer,
} from "@babylonjs/core";

export const regions = {
  jungle:"Jungle · Thorn rush", grove:"Sunfall Grove", caldera:"Fire · Lava fissure", tide:"Water · Breaking wave",
  storm:"Storm · Lightning", fault:"Earth · Fault lines", abyss:"Abyss · Maelstrom", eruption:"Ash · Volcanic vents"
};
export type Region = keyof typeof regions;
const fountain = {
  jungle:new Color3(.36,.88,.14), storm:new Color3(.31,.52,1), fault:new Color3(.94,.56,.11),
  abyss:new Color3(.73,.24,1), eruption:new Color3(1,.17,.035), grove:new Color3(.04,.77,.68),
  caldera:new Color3(1,.37,.036), tide:new Color3(.055,.71,1),
};
const tint = {
  jungle:new Color3(.48,.84,.42), storm: new Color3(.64,.64,.98), fault:new Color3(.97,.82,.52),
  abyss:new Color3(.69,.53,.88), eruption:new Color3(.91,.53,.46),
  grove: new Color3(0.94, 1, 0.95),
  caldera: new Color3(1, 0.74, 0.62),
  tide: new Color3(0.66, 0.93, 1.08),
};

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 p;
void main(){
  p=position.xz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec2 p;
uniform float time,fire,ice,element;
void main(){
  float r=length(p);
  float foam=sin(4.8*r-time*3.+sin(p.x+p.y+time));
  vec2 q=p*.57+vec2(time*.31,-time*.23);
  float s=sin(q.x*1.9+cos(q.y*3.+time*.4))+sin(q.y*1.6+cos(q.x*2.7));
  float a=sin(5.*s+sin(2.*q.x-3.*q.y+time*.4));
  float crack=smoothstep(.86,1.,a);
  float coast=1.-smoothstep(27.5,31.+foam*.22,r);
  vec3 water=mix(vec3(.02,.16,.22),vec3(.04,.40,.48),.45+.22*s+ice*.2);
  water+=vec3(.07,.55,.51)*(coast+crack*.32+max(0.,foam)*.07);
  vec3 lava=mix(vec3(.24,.047,.045),vec3(1.,.24,.015),.47+.21*s);
  lava+=vec3(.8,.55,.03)*(coast+crack*.72);
  vec2 q8=abs(p);
  float d=min(min(q8.x,q8.y),abs(q8.x-q8.y)*.71);
  float splash=1.-smoothstep(.0,3.8,d+abs(r-30.)*1.5);
  vec3 mist=mix(vec3(.39,.75,.73),vec3(.69,.31,.06),fire);
  vec3 base=mix(lava,water,1.-fire)+mist*splash*(.91+.2*foam);
  if(element==1.) {
    // Radial lightning forks on a band of moving storm clouds.
    float flash=pow(.5+.5*sin(time*2.7),10.);
    float bolt=abs(sin(atan(p.y,p.x)*11.+.23*s+.05*sin(17.*r)));
    base=vec3(.113,.14,.32)*(.88+.32*s)+vec3(.51,.68,1.)*(.25*coast+(.3+.7*flash)*exp(-bolt*13.));
  } else if(element==2.) {
    base=vec3(.38,.225,.079)*(.8+.19*s)+vec3(.84,.59,.19)*crack*.49;
  } else if(element==3.) {
    float swirl=sin(atan(p.y,p.x)*8.+r*1.83+time*2.+s*.44);
    base=vec3(.167,.06,.33)+vec3(.43,.19,.81)*pow(.5+.5*swirl,3.)+coast*vec3(.19,.04,.32);
  } else if(element==4.) {
    base=vec3(.23,.054,.064)*(.74+.28*s)+vec3(1.,.254,.026)*pow(max(0.,s*.54),4.);
  } else if(element==6.) {
    float leaves=pow(.5+.5*sin(p.x*2.+s*2.+time*.6)*cos(p.y*1.6+s),3.);
    base=vec3(.012,.12,.064)+vec3(.15,.55,.09)*leaves+vec3(.42,.81,.11)*coast*.42;
  } else if(element==5.) {
    base+=vec3(.25,.55,.69)*pow(.5+.5*foam,5.);
  }
  gl_FragColor=vec4(base*(1.-smoothstep(36.,61.,r)*.83),1.);
}`;

// No decorative obstacles inside the playable disc. All cover comes from the server.
export function createSanctum(scene: Scene, low: boolean) {
  const root = new TransformNode("sunfall", scene);
  // An annulus avoids running the animated river shader under the full
  // opaque arena on every frame. Its inner edge sits beneath the wall.
  const surface = new Mesh("current", scene);
  const channel = new VertexData();
  const banks: number[] = [],
    faces: number[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48;
    for (const radius of [27.8, 145]) banks.push(radius * Math.cos(a), 0, radius * Math.sin(a));
    const k = 2 * i,
      l = (k + 2) % 192;
    faces.push(k, k + 1, l, l, k + 1, l + 1);
  }
  channel.positions = banks;
  channel.indices = faces;
  channel.applyToMesh(surface);
  surface.parent = root;
  surface.position.y = -1.38;
  const current = new ShaderMaterial(
    "river",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "time", "fire", "ice", "element"],
    },
  );
  current.backFaceCulling = false;
  surface.material = current;
  const floor = MeshBuilder.CreateCylinder("arena-floor", { diameter: 56, height: 1.55, tessellation: 128 }, scene);
  floor.parent = root;
  floor.position.y = -0.78;
  const paving = new StandardMaterial("sunfall slate", scene);
  const inlay = new Paving(paving,"sanctum");
  paving.diffuseTexture = new Texture("/art/flagstones.jpg", scene);
  paving.specularColor = new Color3(0.035, 0.045, 0.055);
  paving.diffuseColor = tint.grove.clone();
  floor.material = paving;
  floor.receiveShadows = true;
  // A cool penumbra at the outer wall and a warm pool of light around
  // the spawn point. Cylinder vertices interpolate the falloff for free.
  const positions = floor.getVerticesData(VertexBuffer.PositionKind)!;
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] / 28,
      z = positions[i + 2] / 28;
    const edge = Math.hypot(x, z);
    const sun = 0.1 * z - 0.08 * x;
    colors.push(1.09 - 0.44 * edge + sun, 1.03 - 0.34 * edge + sun, 1.02 - 0.19 * edge + sun * 0.5, 1);
  }
  floor.setVerticesData(VertexBuffer.ColorKind, colors);

  const falls = aqueduct(root, low);
  const mist = worldAir(root,"sanctum",low);
  const seed = MeshBuilder.CreatePolyhedron("firefly", { type: 1, size: 0.052 }, scene);
  seed.parent = root;
  seed.isPickable = false;
  const glow = new StandardMaterial("glow", scene);
  glow.disableLighting = true;
  seed.material = glow;
  const moteCount = low ? 31 : 111;
  const transforms = new Float32Array(moteCount * 16);
  for (let i = 0; i < moteCount; i++) transforms[i * 16 + 15] = 1;
  seed.alwaysSelectAsActiveMesh = true;
  seed.thinInstanceSetBuffer("matrix", transforms, 16, false);
  const elements: Record<Region, number> = { grove:0, caldera:0, storm:1, fault:2, abyss:3, eruption:4, tide:5, jungle:6 };
  let region: Region = "grove";
  let fire = 0,
    ice = 0;
  scene.onBeforeRenderObservable.add(() => {
    if (!root.isEnabled()) return;
    const t = performance.now() / 1000;
    const mix = Math.min(1, scene.getEngine().getDeltaTime() * 0.002);
    fire += ((region === "caldera" || region === "eruption" ? 1 : 0) - fire) * mix;
    ice += ((region === "tide" || region === "storm" || region === "abyss" ? 1 : 0) - ice) * mix;
    updateFoliage(scene, t % 2000, fire, ice);
    Color3.LerpToRef(paving.diffuseColor, tint[region], mix, paving.diffuseColor);
    Color3.LerpToRef(inlay.light, fountain[region], mix, inlay.light);
    mist(t,undefined,inlay.light);
    current.setFloat("element",elements[region])
      .setFloat("time", t % 2000)
      .setFloat("fire", fire)
      .setFloat("ice", ice);
    falls.setFloat("element",elements[region])
      .setFloat("time", t % 2000)
      .setFloat("fire", fire)
      .setFloat("ice", ice);
    glow.emissiveColor.set(1 - 0.68 * ice, 0.84 - 0.55 * fire, 0.38 + 0.62 * ice - 0.3 * fire);
    const rain = region==="storm";
    if(region==="jungle")glow.emissiveColor.set(.64,1,.12);
    if(rain)glow.emissiveColor.set(.57,.74,1);
    if(region==="abyss")glow.emissiveColor.set(.81,.26,1);
    for (let i = 0; i < moteCount; i++) {
      const a = i * 2.39996 + 0.016 * t;
      const d = 30 * Math.sqrt(((i * 37) % 113) / 113);
      const f = (t * (0.092 + 0.015 * (i % 4)) + i * 0.127) % 1;
      const offset = i * 16;
      const size = Math.sin(f * Math.PI) * (0.6 + (i % 5) * 0.17);
      transforms[offset] = transforms[offset + 5] = transforms[offset + 10] = size;
      transforms[offset + 12] = Math.sin(a) * d + Math.sin(t * 0.51 + i);
      transforms[offset + 13] = 0.16 + f * 5;
      if(rain){
        const h=1-((t*1.58+i*.117)%1);
        transforms[offset]=transforms[offset+10]=.36;
        transforms[offset+5]=3.8;
        transforms[offset+12]+=h*2.4;
        transforms[offset+13]=h*9;
      }
      transforms[offset + 14] = Math.cos(a) * d + Math.sin(t * 0.31 + i * 0.6);
    }
    seed.thinInstanceBufferUpdated("matrix");
  });
  root.setEnabled(false);
  return (active: boolean, next: Region = "grove") => {
    if (root.isEnabled() !== active) root.setEnabled(active);
    region = next;
  };
}
