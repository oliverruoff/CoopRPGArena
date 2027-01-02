import { Constants, MeshBuilder, ShaderMaterial, type Scene, type TransformNode } from "@babylonjs/core";
import { createRaidLinks, type RaidLink } from "./raid-links";
import { visuals } from "./visuals";

export type BossState = { airborne?: number; linkedTo?: string; shielded?: boolean };
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection, world;
varying vec3 n,pos;
void main(){
  n=normalize(position);
  pos=(world*vec4(position,1.)).xyz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec3 n,pos;
uniform vec3 eye;
uniform float time;
void main(){
  vec3 v=normalize(n);
  float curve=1.-abs(dot(v,normalize(eye-pos)));
  float rim=curve*curve;
  float longitude=atan(v.z,v.x+.0001);
  // Intertwining stems, with a bright bud where they meet. Keep the
  // centre clear enough to see the King preparing his next attack.
  float a=longitude*6.+time;
  float vein=abs(abs(v.y)-.49*abs(sin(a)));
  float bud=pow(abs(cos(a)),18.)*(1.-smoothstep(.0,.21,abs(v.y)));
  float stem=1.-smoothstep(.0,.046,vein);
  float wave=pow(.5+.5*cos(16.*v.y-time*4.),8.);
  vec3 rgb=vec3(.035,.91,.58)*(.069+rim*1.6+wave*.18)
      +vec3(.96,.72,.19)*(stem*.49+bud)+vec3(.7,1.,.75)*pow(rim,2.);
  gl_FragColor=vec4(rgb,1.);
}`;

function heartwood(root: TransformNode) {
  const scene=root.getScene();
  const bubble=MeshBuilder.CreateSphere("heartwood-ward",{diameter:5.7,segments:16},scene);
  bubble.isPickable=false;
  bubble.parent=root;
  bubble.position.y=1.72;
  const shader=new ShaderMaterial("living-bark",scene,{vertexSource,fragmentSource},{
    attributes:["position"],uniforms:["time","worldViewProjection","world","eye"],needAlphaBlending:true,
  });
  shader.alphaMode=Constants.ALPHA_ADD;
  shader.disableDepthWrite=true;
  bubble.material=shader;
  return {bubble,shader};
}

export function createBossEffects(scene: Scene, models: Map<string,TransformNode>) {
  const links=createRaidLinks(scene, true);
  const wards=new Map<string,ReturnType<typeof heartwood>>();
  const routes: RaidLink[]=[];
  return (enemies?: Record<string,BossState & {id:string}>) => {
    routes.length=0;
    for(const [id,ward] of wards) {
      if(!enemies?.[id]?.shielded || ward.bubble.isDisposed()) {
        if (!ward.bubble.isDisposed()) ward.bubble.dispose(false,true);
        wards.delete(id);
      }
    }
    if(enemies) for(const id in enemies) {
      const enemy=enemies[id];
      if(!enemy.linkedTo && !enemy.shielded) continue;
      const root=models.get(id);
      if(!root) continue;
      if(enemy.linkedTo) {
        const king=models.get(enemy.linkedTo);
        if(king) routes.push({fromX:root.position.x,fromZ:root.position.z,toX:king.position.x,toZ:king.position.z});
      } else {
        const ward=wards.get(id) ?? heartwood(root);
        wards.set(id,ward);
        ward.shader.setVector3("eye",scene.activeCamera!.globalPosition)
          .setFloat("time",visuals.motion ? performance.now()*.001 : 0);
      }
    }
    links.update(routes,false);
  };
}
