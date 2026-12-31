import { TransformNode, type Mesh, type Scene, type Texture } from "@babylonjs/core";
import { architectureLight } from "./suncrest-architecture-light";
import type { Kit } from "./suncrest-architecture-kit";
import { bridge, keep, shrine } from "./suncrest-architecture-keeps";
import { workshop } from "./suncrest-architecture-workshops";
import type { Layout } from "./suncrest-surface";

// Each landmark is batched in its own local frame for frustum culling.
// Only the sails and the saw have moving transforms.
export function buildSuncrestArchitecture(
  scene:Scene, root:TransformNode, height:(x:number,z:number)=>number, layout:Layout, flecks:Texture,
) {
  const paint=architectureLight(scene,flecks);
  const gates:Mesh[]=[], wheels:{mesh:Mesh;speed:number}[]=[];
  const clusters:{x:number;z:number;center:TransformNode;fx?:Mesh}[]=[];
  function draw(name:string,kit:Kit,x:number,z:number,yaw:number,y=height(x,z)) {
    const center=new TransformNode("suncrest-"+name,scene);
    center.parent=root;
    center.position.set(x,y,z);
    center.rotation.y=yaw;
    kit.create(center,paint.solid,"hull");
    const fx=kit.lights?.create(center,paint.lights,"glow");
    clusters.push({x,z,center,fx});
    return center;
  }
  for(const [team,[x,z]] of Object.entries(layout.starts)) {
    const blue=team==="blue";
    const fortress=keep(blue);
    const center=draw(team,fortress.keep,x,z+(blue?-20:20),blue?Math.PI:0);
    gates.push(fortress.bars.create(center,paint.gate,"gate"));
  }
  // The bake writes both footprints for each trade before the keep walls
  // and rock outcrops. Orient the workshop face towards its own banner.
  layout.bases.forEach(({id,x,grave},i)=>{
    const [bx,bz]=layout.boxes[i*2], [ax,az]=layout.boxes[i*2+1];
    const yaw=Math.sign(x-bx)*Math.PI/2;
    const site=workshop(id);
    const main=draw(id,site.main,bx,bz,yaw);
    const annex=draw(id+"-yard",site.annex,ax,az,yaw);
    for(const part of site.moving) {
      const mesh=part.kit.create(part.annex?annex:main,paint.solid,"rotor");
      mesh.unfreezeWorldMatrix();
      mesh.position.set(...part.center);
      wheels.push({mesh,speed:part.speed});
    }
    draw(id+"-shrine",shrine(),grave[0],grave[1],0);
  });
  for(const [x,z,width,length,y] of layout.bridges) {
    draw("bridge-"+z,bridge(width,length),x,z,0,y);
  }
  let closedAt=-Infinity;
  return (time:number,gatesClosed:boolean,reduced:boolean) => {
    paint.update(time);
    if(gatesClosed) closedAt=time;
    const open=Math.min(1,Math.max(0,(time-closedAt)/1.27));
    paint.gate.setFloat("lift",13.2*open*open*(3-2*open));
    for(const grille of gates) grille.isVisible=open<1;
    for(const {mesh,speed} of wheels) mesh.rotation.z=time*speed;
    const eye=scene.activeCamera!.position;
    for(const {x,z,center,fx} of clusters) {
      const distance2=(x-eye.x)**2+(z-eye.z)**2;
      const enabled=distance2<(reduced?305:425)**2;
      if(center.isEnabled(false)!==enabled) center.setEnabled(enabled);
      if(fx) fx.isVisible=distance2<(reduced?82:158)**2;
    }
  };
}
