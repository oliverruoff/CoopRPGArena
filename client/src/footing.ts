import { MeshBuilder, ShaderMaterial, TransformNode } from "@babylonjs/core";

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
  float opacity=min(1.,shade+energy);
  gl_FragColor=vec4(mix(vec3(.029,.031,.071),color+sharp*.18,energy/max(.001,opacity)),opacity);
}`;
export function makeFooting(node: TransformNode, radius: number) {
  const name = node.name + "-ring";
  const mesh = MeshBuilder.CreateGround(name, { width: 5 * radius, height: 5 * radius }, node.getScene());
  mesh.isPickable = false;
  mesh.parent = node;
  mesh.position.y = 0.045;
  mesh.alphaIndex = -2;
  const shader = new ShaderMaterial(
    name + "-mat",
    node.getScene(),
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "world", "mark", "beat"],
      needAlphaBlending: true,
    },
  );
  mesh.material = shader;
  node.metadata.footing = shader;
  node.metadata.footingMesh = mesh;
}

export function paintFooting(node: TransformNode, kind: "none" | "self" | "ally" | "enemy") {
  const shader: ShaderMaterial = node.metadata.footing;
  const mark = kind === "self" ? 1 : kind === "enemy" ? 2 : kind === "ally" ? 3 : 0;
  if (!mark && node.metadata.mark === 0) return;
  node.metadata.mark = mark;
  shader.setFloat("mark", mark).setFloat("beat", 0.37 + Math.sin(performance.now() * 0.004) * 0.12);
}
