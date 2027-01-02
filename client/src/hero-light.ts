import { Color3, Constants, Mesh, ShaderMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import { visuals } from "./visuals";

// Find the luminous inlays in hand space, not the end of a nominal blade.
// This also works for an offset censer, angled glaives and asymmetrical shields.
function focus(hand: TransformNode, cutting: boolean) {
  const local = hand.computeWorldMatrix(true).clone().invert();
  const p = new Vector3(), sum = new Vector3();
  let total = 0, reach = .26;
  const tip = new Vector3();
  for (const mesh of hand.getChildMeshes()) {
    if (mesh.name.endsWith("-grip") || mesh.name.endsWith("-arrow")) continue;
    const pos = mesh.getVerticesData("position"), paint = mesh.getVerticesData("color");
    if (!pos || !paint) continue;
    const matrix = mesh.computeWorldMatrix(true).multiply(local);
    for(let i=0,j=3;i<pos.length;i+=3,j+=4){
      if (!cutting && paint[j]<1.5) continue;
      Vector3.TransformCoordinatesFromFloatsToRef(pos[i],pos[i+1],pos[i+2],matrix,p);
      // The leading tine of a twin crescent extends towards -Z. Prefer
      // that edge when both tines are equally far from the wrist.
      const distance = p.lengthSquared() - p.z*.075;
      if (cutting && distance>reach && p.y>-.05) {
        reach=distance;
        tip.copyFrom(p);
      }
      if(paint[j]<1.5) continue;
      const score = Math.min(1, p.lengthSquared());
      sum.addInPlace(p.scaleInPlace(score));
      total += score;
    }
  }
  if (reach>.26) hand.metadata = {...hand.metadata, bladeTip:tip};
  return total ? sum.scaleInPlace(1/total) : undefined;
}

// One additive pass per equipped hero regardless of particle count. The vertex
// shader expands each halo towards the camera from the depth-tested socket.
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
uniform mat4 view,projection;
uniform vec3 cores[6];
uniform float time,actorScale;
varying vec2 p;
varying float strength,spark;
void main(){
  vec3 center=cores[int(normal.x)];
  float seed=normal.y;
  float radius=normal.z*actorScale;
  spark=step(.01,seed);
  float t=fract(seed+.61*time);
  if(spark>.5){
    float angle=seed*117.81+time*1.72;
    center+=radius*vec3(cos(angle)*.38,t*.85-.22,sin(angle)*.32);
    radius*=.054+.024*cos(seed*8.);
  }
  p=position.xy;
  vec4 eye=view*vec4(center,1.);
  eye.z-=radius*.527;
  eye.xy+=radius*p;
  strength=mix(.89+.11*sin(time*3.1+normal.x),sin(t*3.14159),spark);
  gl_Position=projection*eye;
}`;
const fragmentSource = `
precision highp float;
uniform vec3 tint;
uniform float gain;
varying vec2 p;
varying float strength,spark;
void main(){
  float r=dot(p,p);
  float glow=pow(max(0.,1.-r),3.)*.28+.64*exp(-14.*r);
  float crosslight=exp(-19.*min(abs(p.x),abs(p.y)))*max(0.,1.-r);
  glow+=crosslight*(.095+spark*.8);
  gl_FragColor=vec4(tint+vec3(.39)*spark,glow*strength*gain);
}`;

export function gearLight(root: TransformNode, neck: TransformNode, arms: {arm: TransformNode; hand: TransformNode; d:number}[],
                          color: string, enhanced: boolean) {
  const scene=root.getScene(), mesh=new Mesh(root.name+"-rune-glow",scene);
  const sockets: {node:TransformNode; point:Vector3}[]=[];
  const data=new VertexData();
  const positions:number[]=[], indices:number[]=[], normals:number[]=[];
  function add(node: TransformNode, point: Vector3, radius:number, sparks:number){
    const id=sockets.length;
    sockets.push({node,point});
    for(let i=0;i<=sparks;i++){
      const index=positions.length/3;
      positions.push(-1,-1,0, 1,-1,0, 1,1,0, -1,1,0);
      for(let j=0;j<4;j++) normals.push(id,i*.187,radius);
      indices.push(index,index+1,index+2,index+2,index+3,index);
    }
  }
  const melee = ["warrior","deathknight","paladin","shaman","rogue","druid"].includes(root.metadata.classId);
  for(const {hand,arm,d} of arms){
    const bow=hand.getChildMeshes().find(m=>m.name.endsWith("-bow"));
    if(bow) {
      // The bow itself is rotated separately when the arrow is nocked.
      for(const side of [-1,1]) add(bow,new Vector3(.016,.414*side,0),enhanced?.39:.18,enhanced?5:0);
    } else {
      const weapon=focus(hand,melee);
      if(weapon) add(hand,weapon,enhanced?.51:.29,enhanced?8:0);
    }
    if(enhanced) {
      const plate=root.getChildTransformNodes().find(n=>n.name.endsWith("-shoulder-"+d));
      add(plate??arm,new Vector3(.112*d,.096,-.189),.334,4);
    }
  }
  add(neck,new Vector3(0,.044,-.23),enhanced?.204:.148,0);
  data.positions=positions;
  data.normals=normals;
  data.indices=indices;
  data.applyToMesh(mesh);
  mesh.parent=root;
  mesh.isPickable=false;
  const mat=new ShaderMaterial(mesh.name,scene,{vertexSource,fragmentSource},{
    attributes:["position","normal"], uniforms:["view","projection","cores","tint","gain","time","actorScale"], needAlphaBlending:true
  });
  mesh.material=mat;
  mat.alphaMode=Constants.ALPHA_ADD;
  mat.disableDepthWrite=true;
  mat.backFaceCulling=false;
  mat.setColor3("tint",Color3.FromHexString(color.slice(-7)));
  const cores = new Float32Array(18), current = new Vector3();
  mat.onBindObservable.add(()=>{
    for(let i=0;i<sockets.length;i++){
      const socket=sockets[i];
      Vector3.TransformCoordinatesToRef(socket.point,socket.node.getWorldMatrix(),current);
      current.toArray(cores,i*3);
    }
    const effect=mat.getEffect();
    effect.setFloatArray3("cores",cores);
    effect.setFloat("gain",(enhanced?.65:.36)*mat.alpha);
    effect.setFloat("actorScale",root.scaling.x);
    effect.setFloat("time",visuals.motion?performance.now()*.001:0);
  });
  return mesh;
}
