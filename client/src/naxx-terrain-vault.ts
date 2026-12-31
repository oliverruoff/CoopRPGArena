import {
  Color3, Constants, MeshBuilder, ShaderMaterial, TransformNode, Vector2, Vector3,
  type ArcRotateCamera, type DynamicTexture, type Scene,
} from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import type { NaxxLayout, NaxxFloor } from "./naxx-layout";
import { chamber, paveCrypt } from "./naxx-terrain-floor";
import { atrium, soulGate, survey, threshold, wallTiles } from "./naxx-terrain-bays";
import { fixtures } from "./naxx-terrain-props";
import { cloudSea, marble, moteVertex, polarNight, wingStone, wingVertex } from "./naxx-terrain-shaders";
import { emberFragment, surfaceVertex, vaultNoise } from "./raid-terrain-shaders";
import type { RaidObstacle } from "./raid-terrain-floor";

const tint=(c:number)=>Color3.FromInts(c>>16,(c>>8)&255,c&255);
const empty=Vector3.ZeroReadOnly;

export function createNecropolis(scene:Scene,low:boolean) {
  const noise=vaultNoise(scene);
  const materials:ShaderMaterial[]=[];
  function shader(name:string,vertexSource:string,fragmentSource:string) {
    const additive=vertexSource===moteVertex;
    const material=new ShaderMaterial("naxx-"+name,scene,{vertexSource,fragmentSource},{
      attributes:vertexSource===surfaceVertex?["position"]:["position","normal","color"],
      uniforms:["world","worldViewProjection","viewProjection","eye","focus","accent","lightTint","haze","time",
        "gate","room","outer","phaseLight","origin","wardUV","threshold","goal","guiding","hasAtrium"],
      defines:["#define NECROPOLIS"],
      samplers:name==="floor"?["grain","masonry","ward","atriumMap"]:["grain"],
      needAlphaBlending:additive,
    });
    material.backFaceCulling=false;
    material.setTexture("grain",noise);
    if(additive) {
      material.alphaMode=Constants.ALPHA_ADD;
      material.disableDepthWrite=true;
    }
    materials.push(material);
    return material;
  }
  const paving=shader("floor",surfaceVertex,marble);
  const clouds=shader("clouds",surfaceVertex,cloudSea);
  const sky=shader("sky",surfaceVertex,polarNight);
  const exterior=shader("cloister",wingVertex,wingStone).setFloat("outer",1);
  const interior=shader("crypt",wingVertex,wingStone).setFloat("outer",0);
  const lights=shader("wisps",moteVertex,emberFragment);
  const world=new TransformNode("naxx-necropolis",scene);
  const district=new TransformNode("naxx-architecture",scene);
  district.parent=world;
  const dome=MeshBuilder.CreateSphere("naxx-polar-night",{diameter:3800,segments:18},scene);
  dome.parent=world;
  dome.material=sky;
  dome.isPickable=false;
  dome.freezeWorldMatrix();
  const abyss=new Scenery();
  abyss.face(0,[[-1800,-9,-1800],[-1800,-9,1800],[1800,-9,1800],[1800,-9,-1800]]);
  abyss.create(world,clouds,"clouds");

  let chart:NaxxFloor|undefined;
  let atlas:ReturnType<typeof survey>;
  let mosaic:DynamicTexture|undefined;
  let atriumMap:DynamicTexture|undefined;
  let pendingMosaic:(()=>void)|undefined;
  let root:TransformNode, entrance:TransformNode|undefined;
  let obstacles:TransformNode|undefined, gate:TransformNode|undefined;
  let tiles:ReturnType<typeof wallTiles>=[];
  const loaded=new Map<number,TransformNode>();
  let lastX=Infinity,lastZ=Infinity;
  let revision="",cover="",wings="",exit="";
  let time=0,target=0,phaseLight=0;
  const accent=new Color3(),light=new Color3(),fog=new Color3();
  let palette:Color3[]|undefined;
  let transition=0;

  function rebuild(room:number,layout:NaxxLayout,objects:RaidObstacle[]) {
    root?.dispose();
    root=new TransformNode("naxx-room-"+room,scene);
    root.parent=world;
    entrance=obstacles=gate=undefined;
    cover=wings=exit="";
    const {origin,floor}=layout;
    const crossing=chart===floor;
    const geometry=new Scenery();
    for (const tri of floor.triangles) {
      geometry.face(0,tri.map(([x,z]):Point=>[x-origin[0],0,z-origin[1]]),0,[0,1,0]);
    }
    geometry.create(root,paving,"floor");
    if (chart!==floor) {
      atlas?.texture.dispose();
      chart=floor;
      atlas=survey(scene,floor,low);
      paving.setTexture("ward",atlas.texture).setVector3("wardUV",atlas.uv);
      for (const tile of loaded.values()) tile.dispose();
      loaded.clear();
      tiles=wallTiles(atlas.bays);
      lastX=Infinity;
    }
    district.position.set(-origin[0],0,-origin[1]);
    district.computeWorldMatrix(true);
    const hasAtrium=floor.halls.some(h=>h.room===0);
    if(hasAtrium){
      atriumMap??=paveCrypt(scene,1,low,[],true);
    }
    paving.setFloat("hasAtrium",+hasAtrium).setTexture("atriumMap",atriumMap??atlas.texture);
    const style=chamber(layout.choosing?1:room);
    palette=[tint(style.jewel),tint(style.light),tint(style.haze)];
    transition=crossing?.84:0;
    for(const m of materials){
      m.setFloat("room",room).setVector2("origin",new Vector2(...origin));
    }
    mosaic?.dispose();
    mosaic=undefined;
    paving.setTexture("masonry",atriumMap??atlas.texture);
    // At a wing choice the new boss is several hundred metres away. Defer
    // its high-resolution mosaic until the approach, outside the far fog.
    pendingMosaic=layout.choosing?undefined:()=>{
      mosaic=paveCrypt(scene,room,low,objects.filter(o=>o.type!=="soul_gate"));
      paving.setTexture("masonry",mosaic);
      pendingMosaic=undefined;
    };
    phaseLight=0;
  }

  function stream(x:number,z:number){
    if(Math.hypot(x-lastX,z-lastZ)<6)return;
    lastX=x;lastZ=z;
    const radius=low?86:111;
    for(const [i,tile] of tiles.entries()){
      const d=Math.hypot(x-tile.x,z-tile.z);
      let group=loaded.get(i);
      if(d<radius && !group){
        const {wall,sparks,hasLights}=tile.build(low);
        group=new TransformNode("naxx-bay-"+i,scene);
        group.parent=district;
        wall.create(group,exterior,"cloister").unfreezeWorldMatrix();
        if(hasLights)sparks.create(group,lights,"wisps").unfreezeWorldMatrix();
        loaded.set(i,group);
      }else if(group && d>radius+24){
        group.dispose();
        loaded.delete(i);
      }
    }
  }

  const observer=scene.onBeforeRenderObservable.add(()=>{
    const camera=scene.activeCamera as ArcRotateCamera|null;
    if(!camera||!root)return;
    const focus=camera.getTarget?.()??empty;
    stream(focus.x-district.position.x,focus.z-district.position.z);
    if(pendingMosaic && Math.hypot(focus.x,focus.z)<119)pendingMosaic();
    const dt=Math.min(.1,scene.getEngine().getDeltaTime()*.001);
    time+=dt;
    phaseLight+=(target-phaseLight)*(1-Math.exp(-3.1*dt));
    if(palette){
      // Avoid changing the entire sky's colour on the wing selection step.
      const progress=transition>dt?dt/transition:1;
      Color3.LerpToRef(accent,palette[0],progress,accent);
      Color3.LerpToRef(light,palette[1],progress,light);
      Color3.LerpToRef(fog,palette[2],progress,fog);
      transition-=dt;
      for(const m of materials)m.setColor3("accent",accent).setColor3("lightTint",light).setColor3("haze",fog);
      if(transition<=0)palette=undefined;
    }
    for(const m of materials){
      m.setVector3("eye",camera.globalPosition).setVector3("focus",focus)
        .setFloat("time",time).setFloat("phaseLight",phaseLight);
    }
  });
  return {
    update(room:number,open:boolean,objects:RaidObstacle[],phase:number,layout:NaxxLayout) {
      const {origin,seals,goal,choosing}=layout;
      const key=[room,...origin,choosing].join("/");
      if(key!==revision||chart!==layout.floor){
        revision=key;
        rebuild(room,layout,objects);
      }
      target=phase>=3?1:phase===2?.63:phase===1?.21:0;
      paving.setFloat("gate",+open).setFloat("guiding",choosing?0:phase?.21:1)
        .setVector2("threshold",new Vector2(...layout.exit)).setVector2("goal",new Vector2(...goal));
      // Icebolt can add a new shelter several times during a pull. Cover
      // changes never invalidate glasswork, paving, or the wing light map.
      const signature=JSON.stringify(objects.map(o=>[o.id,o.type,o.x,o.z,o.radius]));
      if(signature!==cover){
        cover=signature;
        obstacles?.dispose();
        obstacles=new TransformNode("naxx-cover",scene);
        obstacles.parent=root;
        if(objects.length){
          const hall=new Scenery(), sparks=new Scenery();
          const f=fixtures(hall,sparks,choosing?1:room,low);
          const posts=objects.filter(o=>o.type==="soul_gate");
          if(posts.length)soulGate(posts,hall,sparks,low);
          for(const o of objects) {
            if(o.type==="soul_gate")continue;
            f.blocker(o);
            sparks.billboard(0x7796bd,[o.x,.1,o.z],-.034);
          }
          hall.create(obstacles,interior,"obstacles");
          sparks.create(obstacles,lights,"wisps");
        }
      }
      const unlocked=seals.join("/")+"!";
      if(wings!==unlocked && layout.floor.halls.some(h=>h.room===0)){
        wings=unlocked;
        entrance?.dispose();
        entrance=new TransformNode("naxx-atrium",scene);
        entrance.parent=root;
        const hub=atrium(origin,seals);
        hub.floor.create(entrance,interior,"inlay");
        if(seals.length<4){
          hub.signs.create(entrance,exterior,"sigils");
          hub.sparks.create(entrance,lights,"wisps");
        }
      }
      const portal=open?layout.exit.join("/"):"";
      if(exit!==portal){
        exit=portal;
        gate?.dispose();
        gate=undefined;
        if(open){
          gate=new TransformNode("naxx-threshold",scene);
          gate.parent=root;
          const angle=Math.atan2(layout.exit[0],layout.exit[1]);
          const door=threshold(layout.exit,angle,room,low);
          door.arch.create(gate,interior,"gate");
          door.lights.create(gate,lights,"wisps");
        }
      }
    },
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      world.dispose();
      atlas?.texture.dispose();
      atriumMap?.dispose();
      mosaic?.dispose();
      noise.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
