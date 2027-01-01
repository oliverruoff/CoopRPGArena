import { Matrix, MeshBuilder, ShaderMaterial, TransformNode, type Scene } from "@babylonjs/core";

const floorHeight = .045;

// Sample both the soft directional shadow and the luminous selection edge
// in a single quad at ground height. Leave the feet and danger shapes visible.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection,world;
varying vec2 p;
varying vec2 offset;
void main(){
  p=(uv-.5)*5.;
  offset=(mat3(world)*vec3(p.x,0.,p.y)).xz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec2 p,offset;
uniform float mark,beat;
void main(){
  float radius=length(p);
  vec2 axis=vec2(dot(offset,vec2(.78,.625)),dot(offset,vec2(-.625,.78)));
  vec2 silhouette=vec2((axis.x-.68)*.78,axis.y*1.73);
  float shade=.52*exp(-dot(p,p)*3.65)+.39*(1.-smoothstep(.42,1.08,dot(silhouette,silhouette)));
  float d=abs(radius-1.);
  float sharp=1.-smoothstep(.016,.09,d);
  float soft=1.-smoothstep(.0,.37,d);
  vec3 color= mark>2.5?vec3(1.,.72,.21):mark>1.5?vec3(1.,.17,.08):vec3(.12,.95,.89);
  float energy=step(.5,mark)*(.76*sharp+soft*beat);
  // Hostile copies keep a thinner red rim until selected.
  if(mark>3.5) {
    color=vec3(1.,.05,.075);
    energy=.64*(1.-smoothstep(.012,.065,d))+.11*soft;
  }
  #ifdef HIT_DISC
    // Keep the red edge distinct against bright molten rock.
    if(mark>1.5 && mark<2.5) {
      shade=max(shade,.82*(1.-smoothstep(.076,.14,d)));
      color=vec3(1.,.015,.026);
      energy=min(1.,.91*sharp+soft*beat);
    }
  #endif
  float opacity=min(1.,shade+energy);
  gl_FragColor=vec4(mix(vec3(.029,.031,.071),color+sharp*.18,energy/max(.001,opacity)),opacity);
}`;
export function makeFooting(node: TransformNode, radius: number, hitDisc = false) {
  const name = node.name + "-ring";
  // The fragment shader's radius == 1 contour sits one fifth of the quad
  // width from its centre. Radius is already in world metres.
  const mesh = MeshBuilder.CreateGround(name, { width: 5 * radius, height: 5 * radius }, node.getScene());
  mesh.isPickable = false;
  mesh.parent = node;
  mesh.position.y = floorHeight;
  if (hitDisc) {
    node.metadata.hitRadius = radius;
    // Cancel combat pitch after the cast and impact animations have run.
    // Keep the disc level through knock-ups as well.
    const before = node.getScene().onBeforeRenderObservable;
    const align = before.add(() => {
      const pitch = -node.rotation.x, height = floorHeight - node.position.y;
      mesh.rotation.x = pitch;
      mesh.position.set(0, height * Math.cos(pitch), height * Math.sin(pitch));
    });
    mesh.onDisposeObservable.addOnce(() => before.remove(align));
  }
  mesh.alphaIndex = -2;
  const shader = new ShaderMaterial(
    name + "-mat",
    node.getScene(),
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "world", "mark", "beat"],
      defines: hitDisc ? ["#define HIT_DISC"] : [],
      needAlphaBlending: true,
    },
  );
  mesh.material = shader;
  node.metadata.footing = shader;
  node.metadata.footingMesh = mesh;
}

// Model hits take priority. For a missed click, intersect the same horizontal
// plane and radius as the visible ring, using the interpolated combat positions.
export function pickFooting(scene: Scene, x: number, y: number, actors: Iterable<TransformNode>) {
  const {origin, direction} = scene.createPickingRay(x, y, Matrix.Identity(), scene.activeCamera);
  if (direction.y >= -1e-5) return;
  const t = (floorHeight - origin.y) / direction.y;
  if (t < 0) return;
  const px = origin.x + direction.x * t, pz = origin.z + direction.z * t;
  let best = Infinity, id: string | undefined;
  for (const actor of actors) {
    const radius = actor.metadata?.hitRadius;
    if (!radius || !actor.metadata.entityId || !actor.isEnabled()) continue;
    const distance = (px - actor.position.x) ** 2 + (pz - actor.position.z) ** 2;
    if (distance <= radius * radius && distance < best) {
      best = distance;
      id = actor.metadata.entityId;
    }
  }
  return id;
}

export function paintFooting(node: TransformNode, kind: "none" | "self" | "ally" | "enemy") {
  const shader: ShaderMaterial = node.metadata.footing;
  const mark = kind === "self" ? 1 : kind === "enemy" ? 2 : kind === "ally" ? 3 : node.metadata.hostile ? 4 : 0;
  if (kind === "none" && node.metadata.mark === mark) return;
  node.metadata.mark = mark;
  shader.setFloat("mark", mark).setFloat("beat", 0.37 + Math.sin(performance.now() * 0.004) * 0.12);
}
