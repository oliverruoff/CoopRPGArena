import {
  Color3, Constants, MeshBuilder, ShaderMaterial, TransformNode, Vector2, Vector3,
  type ArcRotateCamera, type Scene,
} from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import type { NaxxLayout, XZ } from "./naxx-layout";
import { moteVertex, wingVertex } from "./naxx-terrain-shaders";
import { emberFragment, skyFragment, vaultNoise } from "./raid-terrain-shaders";
import { vaults, type RaidObstacle } from "./raid-terrain-floor";
import { approach, coastline, crossing, fixtures } from "./molten-terrain-works";
import { escarpment, river, shelf } from "./molten-terrain-shaders";
import { survey } from "./molten-terrain-survey";

export function createMoltenTerrain(scene:Scene,lowSpec:boolean){
  const noise=vaultNoise(scene);
  const materials:ShaderMaterial[]=[];
  function shader(name:string,fragmentSource:string,vertexSource=wingVertex){
    const additive=vertexSource===moteVertex;
    const m=new ShaderMaterial("mc-"+name,scene,{vertexSource,fragmentSource},{
      attributes:["position","normal","color"],
      uniforms:["world","worldViewProjection","viewProjection","focus","eye","haze","origin",
        "time","pressure","surge","mapUV","portal","gate","guiding","goal","heart","exterior","room","shrine"],
      samplers:name==="shelf"?["grain","lightMap"]:["grain"],
      needAlphaBlending:additive,
    });
    m.backFaceCulling=false;
    m.setTexture("grain",noise);
    if(additive){
      m.alphaMode=Constants.ALPHA_ADD;
      m.disableDepthWrite=true;
    }
    materials.push(m);
    return m;
  }
  const paving=shader("shelf",shelf);
  const sea=shader("magma",river);
  const sky=shader("smoke",skyFragment);
  const exterior=shader("fault",escarpment).setFloat("exterior",1);
  const interior=shader("cover",escarpment).setFloat("exterior",0);
  const embers=shader("ash",emberFragment,moteVertex);
  const world=new TransformNode("mc-caverns",scene);
  const dome=MeshBuilder.CreateSphere("mc-smoke",{diameter:3800,segments:12},scene);
  dome.material=sky;
  dome.parent=world;
  dome.isPickable=false;
  dome.freezeWorldMatrix();
  let chart:NaxxLayout["floor"]|undefined;
  let atlas:ReturnType<typeof survey>|undefined;
  let terrain:TransformNode, threshold:TransformNode|undefined, cover:TransformNode|undefined;
  const tiles=new Map<number,TransformNode>();
  let lastX=Infinity,lastZ=Infinity;
  let marker="",fixturesKey="",disposed=false;
  let elapsed=0,pressure=0,target=0,surge=0;
  const haze=new Color3(.36,.129,.109),color=haze.clone();

  function batch(group:TransformNode,s:Scenery,material:ShaderMaterial,name:string){
    const mesh=s.create(group,material,name);
    mesh.unfreezeWorldMatrix();
    if(material===embers)mesh.alphaIndex=1;
  }
  function rebuild(floor:NaxxLayout["floor"]){
    terrain?.dispose();
    terrain=new TransformNode("mc-continent",scene);
    terrain.parent=world;
    chart=floor;
    atlas?.map.dispose();
    atlas=survey(scene,floor,lowSpec);
    tiles.clear();
    lastX=Infinity;
    const heart=floor.halls.find(h=>h.room===10);
    paving.setTexture("lightMap",atlas.map).setVector3("mapUV",atlas.uv)
      .setVector2("heart",new Vector2(...(heart?.center??[2000,2000])));
    const platform=new Scenery();
    for(const tri of floor.triangles){
      platform.face(0,tri.map(([x,z]):Point=>[x,0,z]),0,[0,1,0]);
    }
    batch(terrain,platform,paving,"shelf");
    const lake=new Scenery();
    lake.face(0,[[-1200,-3.3,-1200],[-1200,-3.3,1200],[1200,-3.3,1200],[1200,-3.3,-1200]]);
    batch(terrain,lake,sea,"lava");
    for(const bridge of atlas.bridges){
      const {deck,sparks}=crossing(bridge,lowSpec);
      batch(terrain,deck,exterior,"bridge");
      batch(terrain,sparks,embers,"beacons");
    }
    const mouth=approach([floor.entry[0]+59,floor.entry[1]+30],.8);
    batch(terrain,mouth.frameStone,exterior,"entrance");
    batch(terrain,mouth.sparks,embers,"torchlight");
  }

  // Only a neighbourhood of the party is tessellated. Keep a second ring
  // loaded on the way out so a camera turn never recreates a tile.
  function stream(x:number,z:number){
    if(!atlas || Math.hypot(x-lastX,z-lastZ)<6)return;
    lastX=x;lastZ=z;
    const radius=lowSpec?91:111;
    for(const [i,tile] of atlas.tiles.entries()){
      const dist=Math.hypot(x-tile.x,z-tile.z);
      let group=tiles.get(i);
      if(!group && dist<radius){
        group=new TransformNode("mc-rim-"+i,scene);
        group.parent=terrain;
        const {rock,sparks,bright}=coastline(tile.edges,lowSpec);
        batch(group,rock,exterior,"basalt");
        if(bright)batch(group,sparks,embers,"cinders");
        tiles.set(i,group);
      }else if(group && dist>radius+26){
        group.dispose();
        tiles.delete(i);
      }
    }
  }

  const observer=scene.onBeforeRenderObservable.add(()=>{
    const camera=scene.activeCamera as ArcRotateCamera|null;
    if(!camera || !terrain)return;
    const focus=camera.getTarget?.()??Vector3.ZeroReadOnly;
    stream(focus.x-terrain.position.x,focus.z-terrain.position.z);
    const dt=Math.min(.1,scene.getEngine().getDeltaTime()*.001);
    elapsed+=dt;
    surge=Math.max(0,surge-dt*.72);
    pressure+=(target-pressure)*(1-Math.exp(-dt*2.7));
    Color3.LerpToRef(haze,color,Math.min(1,dt*1.6),haze);
    for(const m of materials){
      m.setVector3("eye",camera.globalPosition).setVector3("focus",focus)
        .setFloat("time",elapsed).setFloat("pressure",pressure).setFloat("surge",surge)
        .setColor3("haze",haze);
    }
  });
  return {
    update(room:number,open:boolean,objects:RaidObstacle[],phase:number,layout:NaxxLayout){
      if(disposed)return;
      if(layout.floor!==chart)rebuild(layout.floor);
      const {origin,goal,exit}=layout;
      terrain.position.set(-origin[0],0,-origin[1]);
      const next=phase>=3?1:phase===2?.6:phase===1?.21:0;
      if(room===10 && next!==target && (phase===1 || phase===3))surge=1;
      target=next;
      const tint=vaults[room-1].haze;
      color.set((tint>>16)/430+.054,((tint>>8)&255)/434+.041,(tint&255)/444+.064);
      const offset=new Vector2(...origin);
      for(const m of materials)m.setVector2("origin",offset);
      const [x,z]:XZ=layout.floor.halls.find(h=>h.room===room)?.center??origin;
      paving.setFloat("room",room).setVector2("shrine",new Vector2(x,z));
      paving.setFloat("gate",+open).setFloat("guiding",phase?.21:1)
        .setVector2("portal",new Vector2(...exit)).setVector2("goal",new Vector2(...goal));

      const key=objects.length?JSON.stringify([room,objects.map(o=>[o.id,o.type,o.x,o.z,o.radius])]):"";
      if(key!==fixturesKey){
        fixturesKey=key;
        cover?.dispose();
        cover=undefined;
        if(objects.length){
          cover=new TransformNode("mc-cover",scene);
          cover.parent=world;
          const {rock,sparks}=fixtures(objects,room);
          batch(cover,rock,interior,"obstacles");
          batch(cover,sparks,embers,"brands");
        }
      }
      const gate=open?[...exit,...origin].join("/"):"";
      if(gate!==marker){
        marker=gate;
        threshold?.dispose();
        threshold=undefined;
        if(open){
          threshold=new TransformNode("mc-threshold",scene);
          threshold.parent=world;
          const angle=Math.atan2(exit[0]+origin[0]-x,exit[1]+origin[1]-z);
          const arch=approach(exit,angle,true);
          batch(threshold,arch.frameStone,exterior,"arch");
          batch(threshold,arch.sparks,embers,"waypoint");
        }
      }
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      scene.onBeforeRenderObservable.remove(observer);
      world.dispose();
      atlas?.map.dispose();
      noise.dispose();
      for(const m of materials)m.dispose();
    },
  };
}
