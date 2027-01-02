import { Constants, Mesh, ShaderMaterial, Vector3, VertexData, type Scene } from "@babylonjs/core";

export type RaidLink = { fromX: number; fromZ: number; toX: number; toZ: number };

// The pulse travels from the actor granting the buff to its recipient.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 source, sink, eye;
uniform float time;
varying vec2 v;
void main(){
  float t=position.x;
  vec3 axis=sink-source;
  vec3 p=mix(source,sink,t);
  float curve=4.*t*(1.-t);
  p.y+=curve*(.72+.05*sin(17.*t-7.*time));
  vec3 tangent=axis+vec3(0.,2.88*(1.-2.*t),0.);
  vec3 side=normalize(cross(tangent,eye-p)+vec3(.00001));
  p+=side*position.y*.39;
  v=position.xy;
  gl_Position=viewProjection*vec4(p,1.);
}`;

const fragmentSource = `
precision highp float;
uniform float time;
uniform vec3 tint;
varying vec2 v;
void main(){
  float p=v.x*19.-time*6.;
  float y=v.y;
  float twin=.39*sin(p);
  float ribbon=exp(-abs(y-twin)*21.)+exp(-abs(y+twin)*21.);
  float spark=pow(.5+.5*cos(p),12.);
  float core=exp(-abs(y)*(13.-7.*spark));
  vec3 light=tint*(.48*(1.-abs(y))+.64*ribbon+core)+vec3(.86,.78,.62)*core*(.65+spark);
  gl_FragColor=vec4(light,1.);
}`;

export function createRaidLinks(scene: Scene, heartwood = false) {
  const edges = new VertexData();
  const vertices: number[] = [], indices: number[] = [];
  for (let i=0; i<=48; i++) {
    vertices.push(i/48,-1,0, i/48,1,0);
    const n=i*2;
    if (i) indices.push(n-2,n-1,n, n-1,n+1,n);
  }
  edges.positions=vertices;
  edges.indices=indices;
  const tint = heartwood ? new Vector3(.055,.91,.54) : new Vector3(1,.27,.03);
  const pool: Array<{ mesh: Mesh; material: ShaderMaterial; source: Vector3; sink: Vector3 }> = [];
  function make(index: number) {
    const mesh = new Mesh((heartwood ? "heartwood-link-" : "raid-ward-")+index, scene);
    edges.applyToMesh(mesh);
    mesh.isPickable=false;
    mesh.alwaysSelectAsActiveMesh=true;
    const material = new ShaderMaterial(mesh.name,scene,{vertexSource,fragmentSource},{
      attributes:["position"], uniforms:["source","sink","eye","viewProjection","time","tint"],
      needAlphaBlending:true,
    });
    material.alphaMode=Constants.ALPHA_ADD;
    material.disableDepthWrite=true;
    material.backFaceCulling=false;
    mesh.material=material;
    const ward = {mesh, material, source:new Vector3(), sink:new Vector3()};
    pool.push(ward);
    return ward;
  }
  return {
    update(links: RaidLink[], empowerGuards: boolean) {
      for (let i=links.length; i<pool.length; i++) pool[i].mesh.setEnabled(false);
      for (const [i,link] of links.entries()) {
        const {mesh, material, source, sink}=pool[i] || make(i);
        mesh.setEnabled(true);
        material.setVector3("eye",scene.activeCamera!.globalPosition);
        material.setFloat("time",performance.now()*.001);
        if (heartwood) {
          source.set(link.fromX, 1.15, link.fromZ);
          sink.set(link.toX, 1.84, link.toZ);
        } else if (empowerGuards) {
          source.set(link.toX, 2.75, link.toZ);
          sink.set(link.fromX, 1.3, link.fromZ);
        } else {
          source.set(link.fromX, 3.2, link.fromZ);
          sink.set(link.toX, 2.45, link.toZ);
        }
        material.setVector3("source", source);
        material.setVector3("sink", sink);
        material.setVector3("tint", tint);
      }
    },
    dispose() { for (const {mesh} of pool) mesh.dispose(false,true); pool.length=0; },
  };
}
