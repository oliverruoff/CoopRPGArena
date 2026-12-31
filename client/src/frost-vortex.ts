import { Constants, Mesh, Scene, ShaderMaterial, Vector3, VertexData } from "@babylonjs/core";

// A hollow, flared jet with a curved leading edge following the spell's
// ground sector. Rotating bands converge at the hand and separate at the rim.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec3 shape;
varying vec2 arc;
void main(){
  float t=shape.x;
  float front=1.-pow(1.-min(1.,t*1.63),2.);
  float tail=smoothstep(.22,1.08,t);
  float q=mix(tail,front,position.y);
  float a=position.x;
  float swirl=3.*a-15.*q+17.*t;
  float d=.38+(shape.y-.38)*q;
  float spread=shape.z*.5*cos(a)*(.92+.045*sin(swirl)+.033*sin(5.*a-28.*t));
  float h=1.21+.22*q+(.09+q*1.36)*sin(a)*(.91+.14*cos(swirl));
  vec3 p=vec3(sin(spread)*d,h,cos(spread)*d);
  gl_Position=worldViewProjection*vec4(p,1.);
  arc=vec2(a,position.y);
}`;

const fragmentSource = `
precision highp float;
varying vec2 arc;
uniform vec3 shape;
void main() {
  float t=shape.x;
  float u=arc.y;
  float a=arc.x;
  float drift=sin(5.*a+14.*u-21.*t)*.33+sin(a*9.-21.*u+12.*t)*.17;
  float spiral=a*3.-u*14.+t*18.+drift;
  float wind=.5+.5*cos(spiral);
  float fine=.5+.5*cos(spiral*3.+1.9*sin(a*7.+9.*u-t*18.));
  float edge=smoothstep(.92,.995,u);
  float streak=pow(wind,9.)*(.44+.56*fine);
  float snow=pow(fine,15.)*wind*.35;
  float fade=smoothstep(0.,.09,t)*(1.-smoothstep(.59,1.,t))*smoothstep(0.,.11,u);
  float brightness=(.115+.19*wind+streak*.68+snow+edge*(.13+.39*wind))*fade;
  vec3 ice=mix(vec3(.035,.23,.69),vec3(.13,.75,.98),wind);
  ice=mix(ice,vec3(.91,1.,1.),min(1.,streak*.95+snow+.2*edge));
  gl_FragColor=vec4(ice,brightness);
}`;

export function frostVortex(scene: Scene, reduced: boolean) {
  function shell() {
    const mesh=new Mesh("frost-vortex",scene);
    const n=reduced?30:54, m=reduced?11:21;
    const points:number[]=[], indices:number[]=[];
    for (let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      const k=j*(n+1)+i;
      points.push(i/n*Math.PI*2,j/m,0);
      if (j<m && i<n) indices.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);
    }
    const geometry=new VertexData();
    geometry.positions=points;
    geometry.indices=indices;
    geometry.applyToMesh(mesh);
    const mat=new ShaderMaterial("frost-wind",scene,{vertexSource,fragmentSource},{
      attributes:["position"],uniforms:["worldViewProjection","shape"],needAlphaBlending:true,
    });
    mat.backFaceCulling=false;
    mat.alphaMode=Constants.ALPHA_COMBINE;
    mat.disableDepthWrite=true;
    mesh.material=mat;
    mesh.alwaysSelectAsActiveMesh=true;
    mesh.isPickable=false;
    return {mesh,mat,shape:new Vector3(),start:0};
  }
  const jets:ReturnType<typeof shell>[]=[];
  scene.onBeforeRenderObservable.add(()=>{
    const now=performance.now();
    for (const jet of jets) {
      if (!jet.mesh.isEnabled()) continue;
      jet.shape.x=(now-jet.start)/925;
      if(jet.shape.x>=1) jet.mesh.setEnabled(false);
      else jet.mat.setVector3("shape",jet.shape);
    }
  });
  return (origin: Vector3, yaw: number, reach: number, angle: number)=>{
    let jet=jets.find(j=>!j.mesh.isEnabled());
    if(!jet) {
      if(jets.length >= (reduced?3:6)) jet=jets.reduce((a,b)=>a.start<b.start?a:b);
      else jets.push(jet=shell());
    }
    jet.start=performance.now();
    jet.shape.set(0,reach,angle);
    jet.mesh.position.copyFrom(origin);
    jet.mesh.rotation.y=yaw;
    jet.mesh.setEnabled(true);
    jet.mat.setVector3("shape",jet.shape);
  };
}
