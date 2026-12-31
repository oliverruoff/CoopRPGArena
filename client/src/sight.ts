import { Mesh, ShaderMaterial, TransformNode, Vector2, VertexBuffer } from "@babylonjs/core";
import type { NaxxSurface, XZ } from "./naxx-layout";

export type Obstacle = { x: number; z: number; radius?: number; width?: number; depth?: number; blocksSight?: boolean; wall?: XZ };
type Vision = { range: number; halfAngle: number };
const defaultVision = { range: 11, halfAngle: 55 };
const segments = 84;
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 p;
varying float reach;
void main() {
  p=position.xz;
  reach=uv.x;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec2 p;
varying float reach;
uniform float range,strength;
uniform vec2 side;
void main(){
  float d = length(p);
  float arc = (1.-reach)*d/max(.01,reach);
  float border = min(arc, dot(vec2(-abs(p.x),p.y),side));
  float falloff = smoothstep(.3,1.1,d);
  float pixel = clamp(fwidth(border),.02,.27);
  float edge = (1.-smoothstep(.01,.1+pixel,border))*.12/(.10+pixel*.6);
  float halo = 1.-smoothstep(.0,.48,border);
  float focus = 1.-smoothstep(.0,range,d);
  vec3 base = vec3(1.,.76,.045);
  vec3 light = vec3(1.,.96,.48);
  // A quiet, unstriped field. Ground attacks have a moving striped fill above this layer.
  float alpha=(.17+.12*focus+halo*.17)*strength+edge*.53;
  gl_FragColor=vec4(mix(base,light,edge),alpha*falloff);
}`;

function makeSight(node: TransformNode, vision: Vision) {
  const name = node.name + "-fov";
  const mesh = new Mesh(name, node.getScene());
  // Attack poses pitch the actor. A fan parented to it cuts through the floor.
  node.onDisposeObservable.addOnce(() => mesh.dispose(false, true));
  mesh.position.y = 0.029;
  mesh.isPickable = false;
  // Use stable ordering within the sight layer, independent of camera distance.
  mesh.alphaIndex = -4.5 + .4 * mesh.uniqueId / (mesh.uniqueId + 1000);
  const shader = new ShaderMaterial(
    name + "-mat",
    node.getScene(),
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "range", "side", "strength"],
      needAlphaBlending: true,
    },
  );
  mesh.material = shader;
  shader.disableDepthWrite = true;
  shader.backFaceCulling = false;
  const halfAngle = (vision.halfAngle * Math.PI) / 180;
  shader.setVector2("side", new Vector2(Math.cos(halfAngle), Math.sin(halfAngle))).setFloat("range", vision.range);
  const positions = new Float32Array(3 * (segments + 2));
  const indices = new Uint16Array(3 * segments);
  const weights = new Float32Array(2 * (segments + 2));
  const rays = [];
  for (let i = 0; i <= segments; i++) {
    const a = halfAngle * ((2 * i) / segments - 1);
    const x = Math.sin(a),
      z = Math.cos(a);
    rays.push({ x, z });
    weights[2 * (i + 1)] = 1;
    positions[(i + 1) * 3] = x * vision.range;
    positions[(i + 1) * 3 + 2] = z * vision.range;
    if (i > 0) indices.set([0, i, i + 1], 3 * (i - 1));
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setVerticesData(VertexBuffer.UVKind, weights);
  mesh.setIndices(indices);
  return {
    mesh,
    shader,
    rays,
    positions,
    clipped: false,
    x: Infinity,
    z: Infinity,
    angle: 0,
    revision: -1,
    surface: undefined as NaxxSurface | undefined,
    strength: 0,
  };
}

// All rays are unit length. Clip at the first face of the obstacle, not its centre.
export function clipSightRay(x: number, z: number, dx: number, dz: number, limit: number, obstacles: Obstacle[]) {
  for (const item of obstacles) {
    const ox = item.x - x,
      oz = item.z - z;
    if (item.wall) {
      const sx=item.wall[0], sz=item.wall[1];
      const determinant=dx*sz-dz*sx;
      const along=ox*dz-oz*dx;
      // Include both endpoints so rays cannot slip through a shared corner.
      if (Math.abs(determinant)>1e-9) {
        const u=along/determinant;
        if (u < -1e-9 || u > 1+1e-9) continue;
        const t=(ox*sz-oz*sx)/determinant;
        if (t>=0) limit=Math.min(limit,t);
      } else if (Math.abs(along)<1e-9) {
        const a=ox*dx+oz*dz, b=a+sx*dx+sz*dz;
        if (Math.max(a,b)>=0) limit=Math.min(limit,Math.max(0,Math.min(a,b)));
      }
    } else if (item.width != null && item.depth != null) {
      const w = item.width / 2,
        h = item.depth / 2;
      if ((!dx && Math.abs(ox) > w) || (!dz && Math.abs(oz) > h)) continue;
      const a = dx ? (ox - w) / dx : -Infinity,
        b = dx ? (ox + w) / dx : Infinity;
      const c = dz ? (oz - h) / dz : -Infinity,
        d = dz ? (oz + h) / dz : Infinity;
      const near = Math.max(0, Math.min(a, b), Math.min(c, d));
      if (near <= Math.min(Math.max(a, b), Math.max(c, d), limit)) limit = near;
    } else {
      const radius = item.radius ?? 0.8;
      const parallel = ox * dx + oz * dz;
      if (parallel < -radius || parallel > limit + radius) continue;
      const across = ox * dz - oz * dx;
      const remaining = radius * radius - across * across;
      if (remaining >= 0) limit = Math.min(limit, Math.max(0, parallel - Math.sqrt(remaining)));
    }
  }
  return limit;
}

export function updateSight(
  node: TransformNode,
  angle: number | null,
  map: Obstacle[],
  strength: number,
  revision = 0,
  vision = defaultVision,
  surface?: NaxxSurface,
) {
  // A pursuing enemy has no patrol cone. Reuse its clipped fan on losing aggro.
  if (angle === null) {
    if (node.metadata.sight) node.metadata.sight.mesh.isVisible = false;
    return;
  }
  const cache: ReturnType<typeof makeSight> = (node.metadata.sight ??= makeSight(node, vision));
  cache.mesh.isVisible = true;
  const { x, z } = node.position;
  cache.mesh.position.set(x, .029, z);
  cache.mesh.rotation.y = angle;
  if (cache.strength !== strength) {
    cache.strength = strength;
    cache.shader.setFloat("strength", strength);
  }
  if (cache.revision === revision && cache.surface === surface && cache.x === x && cache.z === z && cache.angle === angle) return;
  const { positions, rays } = cache;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const near = map.filter(
    (o) =>
      o.blocksSight &&
      Math.abs(x - o.x) < vision.range + (o.radius ?? o.width ?? 1) &&
      Math.abs(z - o.z) < vision.range + (o.radius ?? o.depth ?? 1),
  );
  if (surface) near.push(...surface.nearby(x,z,vision.range));
  cache.surface = surface;
  cache.revision = revision;
  cache.x = x;
  cache.z = z;
  cache.angle = angle;
  if (!near.length && !cache.clipped) return;
  cache.clipped = near.length > 0;
  for (let i = 0; i < rays.length; i++) {
    const ray = rays[i];
    const distance = clipSightRay(x, z, ray.x * cos + ray.z * sin, ray.z * cos - ray.x * sin, vision.range, near);
    positions[(i + 1) * 3] = ray.x * distance;
    positions[(i + 1) * 3 + 2] = ray.z * distance;
  }
  // The bounding box of the uncut fan still encloses every clipped shape.
  cache.mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false, false);
}
