import { engraving } from "./field-engraving";
import { visuals } from "./visuals";
import { Color3, MeshBuilder, Scene, ShaderMaterial, TransformNode, Vector2, Vector4 } from "@babylonjs/core";

const palette: Record<string, [number, number, number]> = {
  physical: [255,173,68], fire: [255,71,16], frost: [75,213,255], nature: [108,247,83],
  lightning: [122,144,255], arcane: [204,94,255], shadow: [227,49,164],
};
export const strikeRGB = (school?: string) => palette[school || ""] ?? palette.physical;

export type Danger = {
  x: number;
  z: number;
  radius: number;
  fromX?: number;
  fromZ?: number;
  innerRadius?: number;
  cone?: [number, number, number, number];
  duration?: number;
  travel?: number;
  remaining?: number;
  school?: string;
  abilityId?: string;
  sourceId?: string;
  telegraph?: boolean;
  lethal?: boolean;
  markedPlayerId?: string;
};

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 p;
void main(){
  p = position.xz;
  gl_Position = worldViewProjection * vec4(position,1.);
}`;

// A single draw covers circles, cones, safe-centre annuli and round-ended lines.
// Distances use world units, matching the server's position-at-impact check.
const fragmentSource = `
precision highp float;
varying vec2 p;
uniform vec2 ends;
uniform vec4 cone;
uniform vec3 burstColor;
uniform float radius, inner, progress, cold, impact, time, lethal, ornate, motif;
uniform vec2 center;
${engraving}
void main(){
  float along = clamp(dot(p,ends)/max(.00001,dot(ends,ends)),0.,1.);
  float d = length(p - ends*along);
  float sdf = d-radius;
  if (inner>0.) sdf = max(sdf,inner-d);
  bool fan = dot(cone.xy,cone.xy)>.5;
  if(fan) sdf=max(sdf,max(dot(cone.xy,p),dot(cone.zw,p)));
  if(sdf>.08 || (radius>30. && motif>0. && length(center+p)>28.)) discard;
  float depth=-sdf;
  float edge = strokeAt(sdf+.025,.115);
  float wave = inner+(radius-inner)*progress;
  float fill = 1.-smoothstep(-.05,.05,d-wave);
  float band = strokeAt(d-wave,.105);
  float flow=.5+.5*sin(p.x*3.+p.y*4.+time*9.+sin(p.x*2.-time*5.)*2.);
  float heat=progress*progress;
  vec3 core=mix(vec3(.59,.014,.028),vec3(.62,.018,.24),cold);
  vec3 bright=mix(vec3(1.,.26,.033),vec3(1.,.19,.67),cold);
  vec3 light=mix(vec3(1.,.88,.51),vec3(1.,.8,.99),cold);
  if(cold>1.5) {
    core=vec3(.04,.11,.61);
    bright=vec3(.02,.64,1.);
    light=vec3(.77,.98,1.);
  }
  float halo=strokeAt(depth,.58)+.55*strokeAt(d-wave,.54);
  float lastBeat=smoothstep(.72,1.,progress);
  vec2 detail=vec2(0.);
  if(ornate>.5 && impact<.5) {
    detail=inlay(p,d,depth,radius,inner,ends,time,progress);
    // Broad, slow wakes let a tank read facing and movement through the
    // crowd. Boss-specific patterns do not change the damage mask.
    if(fan) {
      float lane=strokeAt(fract(d*.38-time*.84)-.5,.09);
      detail.y+=lane*.47+strokeAt(depth,.54)*.6;
    } else if(motif==2.) {
      float phase=atan(p.y,p.x+.00001)*.95493+d*.32+time*1.54;
      detail.y+=.63*strokeAt(abs(fract(phase)-.5),.125);
      core=vec3(.24,.006,.42); bright=vec3(.86,.06,.6);
    } else if(motif==3.) {
      float a=atan(p.y,p.x+.00001);
      float hand=a+time*2.7;
      detail.x+=strokeAt(sin(hand)*d,.095)*step(0.,cos(hand))*step(d,radius*.72);
      detail.y+=.76*strokeAt(fract(a*1.90986)-.5,.09)*strokeAt(d-radius*.59,.28);
    } else if(motif==4.) {
      float rim=strokeAt(d-inner-.28,.85);
      float rays=sin(atan(p.y,p.x+.00001)*24.+time*.8);
      detail.x+=rim*(.7+.3*rays);
      detail.y+=.43*strokeAt(fract((d-inner)*.33+time*.72+.08*rays)-.5,.085);
    } else if(motif==5.) {
      detail.y+=.58*strokeAt(fract(d*.66+time*1.6)-.5,.102);
    }
  }
  float ink=clamp(max(edge,max(detail.x,band*.9))+.46*detail.y,0.,1.);
  vec3 color=mix(core,bright,clamp(.24+.27*fill+.24*heat+.4*halo+.08*flow,0.,1.));
  color=mix(color,light,ink);
  float alpha=min(.99,.23+.14*fill+.08*heat+.14*lastBeat+.23*halo+ink*.78);
  if(fan || motif==4.) alpha*=.84+.16*ink;
  if(lethal>.5){
    // Broad stripes distinguish a kill zone even without colour. Only the
    // actual hit area is filled, so the hollow centre remains readable.
    float hatch = smoothstep(.44,.55,fract((p.x+p.y)*.52-time*.53));
    float rim = 1.-smoothstep(.055,.175,abs(sdf+.10));
    vec3 warning = mix(vec3(.23,.008,.035),vec3(.99,.045,.045),.23+hatch*.48+progress*.27);
    vec3 rimLight = cold>1.5 ? vec3(.34,1.,1.) : vec3(1.,.86,.55);
    color = mix(warning,rimLight,max(rim,band*.94));
    alpha = min(1.,.50+.10*hatch+.22*fill+.4*rim+.42*band);
  }
  if(impact>.5){
    color = mix(burstColor, vec3(1.), clamp(.35*flow+edge*.7+band*.6,0.,1.));
    alpha = (1.-progress)*(.73+.24*flow);
  }
  gl_FragColor=vec4(color,alpha*(1.-smoothstep(.02,.08,sdf)));
}`;

export function dangerField(scene: Scene, id: string, zone: Danger, burst = false) {
  const root = new TransformNode(id, scene);
  const x = (zone.fromX ?? zone.x) - zone.x;
  const z = (zone.fromZ ?? zone.z) - zone.z;
  const margin = 2 * zone.radius + 0.2;
  const mesh = MeshBuilder.CreateGround(
    id + "-warning",
    { width: Math.abs(x) + margin, height: Math.abs(z) + margin },
    scene,
  );
  // Move vertices, keeping the local origin at the locked end of the cast.
  const positions = mesh.getVerticesData("position")!;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] += x / 2;
    positions[i + 2] += z / 2;
  }
  mesh.setVerticesData("position", positions);
  mesh.refreshBoundingInfo();
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.position.y = burst ? 0.086 : zone.lethal ? .081 : 0.073;
  mesh.alphaIndex = zone.lethal ? 3 : burst ? 2 : 1;
  const shader = new ShaderMaterial(
    id + "-zone",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "ends", "cone", "radius", "inner", "progress", "time", "cold", "impact", "burstColor", "lethal", "ornate", "center", "motif"],
      needAlphaBlending: true,
    },
  );
  mesh.material = shader;
  const motif: Record<string, number> = {
    boss_cleave: 1, boss_vortex: 2, boss_time_lock: 3, boss_paradox: 3,
    boss_eclipse: 4, boss_geyser: 5, boss_crash: 5, boss_dive: 5,
  };
  shader
    .setVector2("ends", new Vector2(x, z))
    .setVector4("cone", zone.cone ? new Vector4(...zone.cone) : Vector4.Zero())
    .setFloat("radius", zone.radius)
    .setFloat("inner", zone.innerRadius ?? 0)
    .setColor3("burstColor", Color3.FromInts(...strikeRGB(zone.school)))
    .setFloat("impact", burst ? 1 : 0)
    .setFloat("lethal", zone.lethal ? 1 : 0)
    .setVector2("center", new Vector2(zone.x,zone.z))
    .setFloat("motif", motif[zone.abilityId || ""] ?? 0)
    .setFloat("cold", zone.school === "frost" || zone.school === "lightning" ? 2 :
      zone.school === "arcane" || zone.school === "shadow" ? 1 : 0);
  root.position.set(zone.x, 0, zone.z);
  const start = performance.now() / 1000;
  let last = 0;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const now = performance.now() / 1000;
    const duration = Math.max(0.01, zone.duration || 1);
    const remaining =
      (root.metadata?.remaining ?? zone.remaining ?? duration) - (now - (root.metadata?.sampleTime ?? start));
    last = Math.min(1, Math.max(last, burst ? (now - start) / 0.45 : 1 - remaining / duration));
    shader.setFloat("progress", last).setFloat("time", now % 200).setFloat("ornate", visuals.runes ? 1 : 0);
    if (burst && last >= 1) root.dispose(false, true);
  });
  root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(observer));
  return root;
}

export function insideZone(zone: Danger, position: { x: number; z: number }) {
  const dx = (zone.fromX ?? zone.x) - zone.x,
    dz = (zone.fromZ ?? zone.z) - zone.z;
  const x = position.x - zone.x,
    z = position.z - zone.z;
  if (zone.cone) {
    const [nx, nz, mx, mz] = zone.cone;
    if (x * nx + z * nz > 0 || x * mx + z * mz > 0) return false;
  }
  const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)));
  const d = Math.hypot(x - dx * t, z - dz * t);
  return d <= zone.radius && d >= (zone.innerRadius ?? 0);
}

// Countdown to the leading edge at this player's position, in server time.
export function localWarning(zone: Danger, position: { x: number; z: number }) {
  if (!zone.travel || zone.fromX == null || zone.fromZ == null) return zone;
  const dx = zone.x - zone.fromX,
    dz = zone.z - zone.fromZ;
  const span = Math.hypot(dx, dz);
  const x = position.x - zone.fromX,
    z = position.z - zone.fromZ;
  const along = (x * dx + z * dz) / span;
  const lateral = (x * dz - z * dx) / span;
  const half = Math.sqrt(Math.max(0, zone.radius ** 2 - lateral ** 2));
  const untilStart = (zone.remaining ?? 0) - zone.travel;
  if (untilStart + ((along + half) / span) * zone.travel < 0) return null;
  return { ...zone, remaining: Math.max(0, untilStart + (Math.max(0, along - half) / span) * zone.travel) };
}
