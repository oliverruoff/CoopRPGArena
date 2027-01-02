import { engraving } from "./field-engraving";
import { visuals } from "./visuals";
import { Mesh, RawTexture, Scene, ShaderMaterial, Texture, Vector3, Vector4, VertexData } from "@babylonjs/core";
import { clipSightRay, type Obstacle } from "./sight";
import type { NaxxSurface } from "./naxx-layout";
import { battlegroundSurface } from "./emberfall";
import type { PvpState } from "./pvp-mode";
import type { WaveEvent } from "./wave-events";
import { terraceSurface, type Terraces } from "./pvp-moonwake-surface";

export type Point = { x: number; z: number };
export type AimSurface = {
  origin: Point;
  obstacles: Obstacle[];
  dungeon?: NaxxSurface;
  arenaRadius: number;
  event?: WaveEvent;
  pvp?: PvpState;
};

// Each texel stores the distance to the nearest blocker along one direction.
// A 4 KB upload when the caster moves replaces a per-pixel loop over ~40 props.
const samples = 1024;
const directions = Array.from({ length: samples }, (_, i) => {
  const angle = (i + 0.5) * 2 * Math.PI / samples;
  return { x: Math.cos(angle), z: Math.sin(angle) };
});

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform float arena;
varying vec3 ground;
void main(){
  ground=position;
  // The rendered ramp surface sits 0.14 m above the simulation plane.
  float height=arena<0. ? .18 : .08;
  gl_Position=worldViewProjection*vec4(position + vec3(0.,height,0.),1.);
}`;

const fragmentSource = `
precision highp float;
varying vec3 ground;
uniform vec3 origin;
uniform vec4 aim;
uniform vec4 terrace;
uniform vec4 land;
uniform float incline;
uniform float reach, arena, clock, ready, ornate;
${engraving}
uniform sampler2D limits;
float stroke(float dist, float width){
  return 1.-smoothstep(.0,width,abs(dist));
}
bool clipFace(vec2 distances,inout vec2 span){
  if(min(distances.x,distances.y)>0.) return false;
  if(distances.x>0.) span.x=max(span.x, distances.x/(distances.x-distances.y));
  else if(distances.y>0.) span.y=min(span.y,distances.x/(distances.x-distances.y));
  return span.x<=span.y;
}
bool crossesTerrace(float center){
  vec2 h=vec2(origin.y,ground.y)+1.15;
  vec2 x=vec2(origin.x,ground.x);
  vec2 z=vec2(origin.z,ground.z)-center;
  vec2 span=vec2(0.,1.);
  return clipFace(h-terrace.w,span)
    && clipFace(h*incline+x-terrace.x,span) && clipFace(h*incline-x-terrace.x,span)
    && clipFace(h*incline+z-terrace.y,span) && clipFace(h*incline-z-terrace.y,span);
}
void main(){
  vec2 p=ground.xz;
  vec2 delta=p-origin.xz;
  float dist=length(delta);
  vec2 offset=p-aim.xy;
  float r=length(offset), ring=r-aim.z;
  if(dist>reach+.12 && ring>.42) discard;
  // Match the exact pointer test. The dry half-plane is clipped at the
  // wavefront, and the rift stretches the disc along a horizontal segment.
  if(arena>0. && (dot(p,land.xy)<land.z || length(vec2(max(0.,abs(p.x)-land.w),p.y))>arena)) discard;

  bool blocked=false;
  if(terrace.x>0.) blocked=crossesTerrace(terrace.z)||crossesTerrace(-terrace.z);
  if(arena<0.){
    // Blade Gorge has an upper deck and four sloped ramps above the floor.
    vec2 a=abs(p);
    if(a.x<=18. && a.y<=4. && ((ground.y>4.)!=(origin.y>2.2))) discard;
    if(ground.y==0. && abs(a.x-7.)<2.3 && a.y>4. && a.y<10.) discard;
    if((origin.y>3.5)!=(ground.y>3.5)){
      for(int i=1;i<20;i++){
        vec3 samplePoint=mix(origin,ground,float(i)*.05);
        if(abs(samplePoint.x)<=18. && abs(samplePoint.z)<=4. && samplePoint.y>=4.4 && samplePoint.y<=5.2){
          blocked=true;
          break;
        }
      }
    }
  }
  float angle=atan(delta.y,delta.x)/6.2831853;
  float limit=texture2D(limits,vec2(fract(angle),.5)).r*(reach+1.);
  if(origin.y<4. && ground.y<4. && dist>=limit) blocked=true;
  vec3 mint=vec3(.055,.99,.47);
  vec3 amber=vec3(1.,.51,.21);
  float boundary=stroke(dist-reach,.11);
  vec3 color=mix(mint,vec3(.72,1.,.83),boundary);
  float alpha=.12+.05*(dist/reach)+.55*boundary;
  if(blocked){
    color=amber;
    alpha=.028+.09*smoothstep(.71,.95,cos((p.x+p.y)*10.))+.18*boundary;
  }
  alpha*=step(dist,reach+.04)*(.48+.52*ready);
  if(ring<.42){
    // Luminous area-of-effect outline, four brackets and a cross when invalid.
    vec3 ink=aim.w>0.?mint:vec3(1.,.22,.08);
    float pulse=.5+.5*sin(clock*3.);
    float rim=stroke(ring,.14);
    float brackets=stroke(ring-.25,.085)*stroke(min(abs(offset.x),abs(offset.y)),1.18);
    float inner=stroke(ring+.27,.075)*.48;
    float center=aim.w>0.?max(stroke(r-.35,.09),stroke(r,.12)):
      stroke(abs(offset.x)-abs(offset.y),.145)*step(r,.54);
    float line=max(center,max(inner,max(brackets,rim)));
    if(ornate>.5){
      vec2 mark=inlay(offset,r,-ring,aim.z,0.,vec2(0.),clock,1.);
      line=max(line,mark.x+.75*mark.y);
      // A second moving wave converges on the cursor to identify it
      // among persistent spells without changing the usable radius.
      float sweep=fract(clock*.72);
      line=max(line,.57*stroke(r-aim.z*(1.-sweep),.16)*sin(sweep*3.14159));
    }
    float glow=stroke(ring,.4)*(.32+.20*pulse);
    color=mix(ink,vec3(1.),.72*line);
    alpha=max(alpha,min(1.,line+glow+.26*step(ring,0.)));
  }
  gl_FragColor=vec4(color,alpha);
}`;

// Build one overlay for the playable arena. In teams mode the floor shares
// the server's 40-point boundary, including the small notches in the rim.
function makeSurface(scene: Scene, boundary?: Point[], dungeon?: NaxxSurface) {
  const mesh = new Mesh("ground-placement", scene);
  const positions: number[] = [0, 0, 0];
  const indices: number[] = [];
  function panel(x: number, halfWidth: number, z0: number, y0: number, z1: number, y1: number) {
    const n = positions.length / 3;
    positions.push(x-halfWidth,y0,z0, x+halfWidth,y0,z0, x+halfWidth,y1,z1, x-halfWidth,y1,z1);
    indices.push(n,n+1,n+2, n,n+2,n+3);
  }
  if (dungeon) {
    // The local origin moves with the active boss hall. Use the same triangles
    // as the floor so that disconnected rooms and inner voids stay distinct.
    const [ox,oz] = dungeon.origin;
    positions.length = 0;
    for (const face of dungeon.floor.triangles) for (const [x,z] of face) {
      indices.push(positions.length/3);
      positions.push(x-ox,0,z-oz);
    }
  } else if (boundary) {
    boundary.forEach(({x, z}, i) => {
      positions.push(x, 0, z);
      indices.push(0, i+1, (i+1)%boundary.length+1);
    });
    panel(0, 18, -4, 5, 4, 5);
    for (const x of [-7, 7]) for (const side of [-1, 1]) panel(x, 2.3, side*4, 5, side*10, 0);
  } else panel(0, 36, -32, 0, 32, 0); // Full 28 m disc with up to 8 m of rift on each side.
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alphaIndex = -1; // Preserve enemy attack warnings above the placement guide.
  return mesh;
}

export function createGroundField(scene: Scene) {
  const bytes = new Uint8Array(samples*4);
  const caster = new Vector3();
  const cursor = new Vector4();
  const land = new Vector4();
  const limits = RawTexture.CreateRGBATexture(bytes, samples, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  const material = new ShaderMaterial("ground-placement-ink", scene, { vertexSource, fragmentSource }, {
    attributes: ["position"],
    uniforms: ["worldViewProjection", "origin", "aim", "reach", "arena", "clock", "ready", "terrace", "incline", "land", "ornate"],
    samplers: ["limits"],
    needAlphaBlending: true,
  });
  material.setTexture("limits", limits);
  material.backFaceCulling = false;
  let mesh: Mesh | undefined;
  let previousBoundary: Point[] | undefined;
  let previousDungeon: NaxxSurface | undefined;
  let previousTerraces: Terraces | undefined;
  let previousObstacles: Obstacle[] | undefined;
  let x = Infinity, z = Infinity, range = 0;
  let fieldX=0,fieldZ=0,fieldY=0,fieldRange=-1;
  return {
    hide() { mesh?.setEnabled(false); },
    show(surface: AimSurface, reach: number, point: Point | null, radius: number, valid: boolean, ready: boolean) {
      const { origin, pvp, obstacles, arenaRadius, dungeon } = surface;
      const boundary = pvp?.arena?.boundary;
      const t=pvp?.arena?.terraces;
      const valley=pvp?.mode==="battleground";
      const y = pvp?.players[pvp.you].position.y ?? 0;
      if (!mesh || boundary !== previousBoundary || dungeon !== previousDungeon || t!==previousTerraces ||
          fieldRange!==(valley?reach:0) || valley && Math.hypot(fieldX-origin.x,fieldY-y,fieldZ-origin.z)>5) {
        mesh?.dispose();
        fieldX=origin.x; fieldZ=origin.z; fieldY=y; fieldRange=valley?reach:0;
        mesh = valley ? battlegroundSurface.groundMesh(scene,fieldX,y,fieldZ,reach+14)
          : t ? terraceSurface(scene,t,"ground-placement") : makeSurface(scene, boundary, dungeon);
        mesh.alphaIndex = -1;
        mesh.material = material;
        previousBoundary = boundary;
        previousDungeon = dungeon;
        previousTerraces = t;
        material.setVector4("terrace", t ? new Vector4(t.halfWidth,t.halfDepth,t.center,t.height) : Vector4.Zero());
        material.setFloat("incline",t ? t.ramp/t.height : 0);
      }
      if (!mesh.isEnabled()) mesh.setEnabled(true);
      if (x !== origin.x || z !== origin.z || range !== reach || previousObstacles !== obstacles) {
        x = origin.x;
        z = origin.z;
        range = reach;
        previousObstacles = obstacles;
        for (let i = 0; i < samples; i++) {
          const ray = directions[i];
          const hit = clipSightRay(x, z, ray.x, ray.z, reach+1, obstacles);
          bytes[i*4] = Math.round(hit * 255 / (reach+1));
        }
        limits.update(bytes);
      }
      const event = surface.event;
      if (event?.kind === "flood") land.set(Math.cos(event.angle), Math.sin(event.angle), event.value, 0);
      else land.set(0, 0, 0, event?.kind === "rift" ? event.value : 0);
      material.setVector3("origin", caster.set(x, y, z))
        .setVector4("land", land)
        .setVector4("aim", cursor.set(point?.x ?? 0, point?.z ?? 0, point ? radius : -1, valid ? 1 : 0))
        .setFloat("arena", valley ? 0 : boundary ? -1 : arenaRadius)
        .setFloat("reach", reach)
        .setFloat("ready", ready ? 1 : 0)
        .setFloat("ornate", visuals.runes ? 1 : 0)
        .setFloat("clock", (performance.now() / 1000) % 200);
    },
  };
}
