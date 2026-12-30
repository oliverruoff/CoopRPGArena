import { MeshBuilder, ShaderMaterial, TransformNode, type Scene } from "@babylonjs/core";
import { Sculpt } from "./sculpt";
import type { SealStatus } from "./raid-mode";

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
uniform float time,water,sides;
float band(float x,float w){return 1.-smoothstep(w,w+.024,abs(x));}
void main(){
  float r=length(p);
  float a=atan(p.y,p.x+.00001);
  float edge=smoothstep(0.,.20,2.1-r);
  float turn=a+time*.33;
  float rays=abs(fract(turn*2.54648)-.5);
  float wedge=6.2831853/sides;
  float seal=r*cos(mod(a+time*.21,wedge)-.5*wedge);
  float line=max(band(r-1.6,.04),band(r-1.24,.017));
  line+=band(r-1.42,.09)*band(rays,.095);
  line+=band(seal-.68,.035)+band(r-.32,.052);
  float fluid=sin(r*9.-time*3.+sin(a*4.-time*1.41)*.84);
  float quenched=smoothstep(r-.18,r+.16,water*2.6-.2);
  vec3 light=mix(vec3(1.,.28,.028),vec3(.11,.91,.93),quenched);
  float pulse=.57+.17*sin(3.*time);
  vec3 c=vec3(.1,.055,.07)+light*(line+.2*fluid+.15+pulse*exp(-r*1.65));
  gl_FragColor=vec4(c,edge*(.68+.3*min(1.,line)));
}`;

export function createRaidSeal(scene: Scene, seal: SealStatus) {
  const root = new TransformNode("quenching-basin", scene);
  root.position.set(seal.x!, .075, seal.z!);
  const pool = MeshBuilder.CreateGround("seal-glyph", {width:4.3, height:4.3}, scene);
  pool.parent=root;
  pool.isPickable=false;
  const fire = new ShaderMaterial("seal-fire",scene,{vertexSource,fragmentSource},{
    attributes:["position"],uniforms:["worldViewProjection","time","water","sides"],needAlphaBlending:true,
  });
  fire.setFloat("sides", seal.name==="Fang" ? 3 : seal.name==="Ash" ? 4 : 6);
  fire.disableDepthWrite=true;
  pool.material=fire;
  const stones = new Sculpt(root,"seal-crown");
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const x=1.87*Math.sin(a),z=1.87*Math.cos(a);
    const h=i%2 ? .18 : .32;
    stones.orb("m#5c3640",[x,.03,z],[.2,h,.42],[0,a,0],8);
    stones.orb("m#df9340",[x,.04,z],[.215,h+.02,.076],[0,a,0],8);
  }
  stones.finish().isPickable=false;
  const crystal = new Sculpt(root,"seal-heart");
  crystal.loft("m#d49454",[[-.58,.01,.01],[0,.28,.28],[.49,.01,.01]],6);
  crystal.loft("g#ffe09b",[[-.19,.21,.21],[0,.32,.32],[.19,.21,.21]],6);
  const heart=crystal.finish();
  heart.isPickable=false;
  return {
    update(progress: number) {
      const t=performance.now()/1000;
      fire.setFloat("water",progress).setFloat("time",t%500);
      heart.position.y=.99+.12*Math.sin(t*2.2)+progress*1.55;
      heart.rotation.y=t*1.8+progress*9;
      heart.scaling.setAll(1-progress);
      heart.setEnabled(progress<1);
    },
    dispose() { root.dispose(false,true); }
  };
}
