import {
  Color3, Constants, MeshBuilder, ShaderMaterial, TransformNode, Vector3,
  type ArcRotateCamera, type DynamicTexture, type Mesh, type Scene,
} from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import type { RaidObstacle } from "./raid-terrain-floor";
import { emberFragment, emberVertex, forgeVertex, surfaceVertex, vaultNoise } from "./raid-terrain-shaders";
import { chamber, paveCrypt } from "./naxx-terrain-floor";
import { raiseCrypt } from "./naxx-terrain-halls";
import { cloudSea, cryptStone, marble, polarNight, veil } from "./naxx-terrain-shaders";
import { createNecropolis } from "./naxx-terrain-vault";
import type { NaxxLayout } from "./naxx-layout";

const tint = (c: number) => Color3.FromInts(c >> 16, (c >> 8) & 255, c & 255);

export function createNaxxTerrain(scene: Scene, lowSpec: boolean, fixedFloor = false) {
  // The cinematic has its own dolly shots and no authoritative map. Never
  // build both sets of geometry, even while waiting for the first snapshot.
  let stage: ReturnType<typeof createStage> | undefined;
  let vault: ReturnType<typeof createNecropolis> | undefined;
  let disposed = false;
  return {
    update(room:number,exitOpen:boolean,objects:RaidObstacle[],phase:number,layout?:NaxxLayout) {
      if (disposed) return;
      if (layout) {
        stage?.dispose();
        stage = undefined;
        vault ??= createNecropolis(scene,lowSpec);
        vault.update(room,exitOpen,objects,phase,layout);
      } else {
        vault?.dispose();
        vault = undefined;
        stage ??= createStage(scene,lowSpec,fixedFloor);
        stage.update(room,exitOpen,objects,phase);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      vault?.dispose();
      stage?.dispose();
    },
  };
}

function createStage(scene: Scene, lowSpec: boolean, fixedFloor: boolean) {
  const noise = vaultNoise(scene);
  const materials: ShaderMaterial[] = [];
  function shader(name: string, vertexSource: string, fragmentSource: string, blend=false) {
    const material = new ShaderMaterial("naxx-"+name, scene, {vertexSource, fragmentSource}, {
      attributes: vertexSource === surfaceVertex ? ["position"] : ["position","normal","color"],
      uniforms: ["worldViewProjection","viewProjection","eye","focus","accent","lightTint",
        "haze","time","gate","gateView","room","outer","phaseLight","eruption"],
      samplers: name === "floor" ? ["grain","masonry"] : ["grain"],
      needAlphaBlending: blend,
    });
    material.backFaceCulling = false;
    material.disableDepthWrite = blend;
    material.setTexture("grain",noise);
    materials.push(material);
    return material;
  }
  const floor = shader("floor",surfaceVertex,marble);
  const deep = shader("clouds",surfaceVertex,cloudSea);
  const sky = shader("sky",surfaceVertex,polarNight);
  const walls = shader("cloister",forgeVertex,cryptStone).setFloat("outer",1);
  const interior = shader("crypt",forgeVertex,cryptStone).setFloat("outer",0);
  const door = shader("veil",surfaceVertex,veil,true);
  const lights = shader("wisps",emberVertex,emberFragment,true).setFloat("eruption",0);
  lights.alphaMode = Constants.ALPHA_ADD;
  let root: TransformNode | undefined;
  let mosaic: DynamicTexture | undefined;
  let gate: Mesh | undefined, portal: Mesh | undefined;
  let disposed = false, open = false, layout = "";
  let time = 0, target = 0, phaseLight = 0;

  function build(room:number, objects:RaidObstacle[]) {
    root?.dispose();
    root = new TransformNode("naxx-room-"+room,scene);
    const style = chamber(room);
    for (const m of materials) {
      m.setFloat("room",room).setColor3("accent",tint(style.jewel))
        .setColor3("lightTint",tint(style.light)).setColor3("haze",tint(style.haze));
    }
    if (!mosaic || !fixedFloor) {
      mosaic?.dispose();
      mosaic = paveCrypt(scene,room,lowSpec || fixedFloor,objects);
      floor.setTexture("masonry",mosaic);
    }
    const paving = new Scenery();
    const rim = (i:number):Point => [28*Math.cos(i*Math.PI/96),0,28*Math.sin(i*Math.PI/96)];
    for(let i=0;i<192;i++) paving.face(0,[[0,0,0],rim(i),rim(i+1)]);
    paving.create(root,floor,"floor");
    const shell = raiseCrypt(room,lowSpec,objects);
    shell.wall.create(root,walls,"cloister");
    if(objects.length) shell.hall.create(root,interior,"obstacles");
    gate = shell.gate.create(root,interior,"gate");
    const clouds = new Scenery();
    clouds.face(0,[[-98,-4.88,-98],[-98,-4.88,98],[98,-4.88,98],[98,-4.88,-98]]);
    clouds.create(root,deep,"clouds");
    const dome = MeshBuilder.CreateSphere(root.name+"-sky",{diameter:380,segments:12},scene);
    dome.parent = root;
    dome.material = sky;
    dome.isPickable = false;
    dome.freezeWorldMatrix();
    portal = shell.portal.create(root,door,"portal");
    portal.alphaIndex = 0;
    const sparks = shell.sparks.create(root,lights,"wisps");
    sparks.alphaIndex = 1;
    sparks.alwaysSelectAsActiveMesh = true;
  }

  const observer = scene.onBeforeRenderObservable.add(() => {
    const camera = scene.activeCamera as ArcRotateCamera | null;
    if (!camera || !root) return;
    const dt = Math.min(.1,scene.getEngine().getDeltaTime()*.001);
    time += dt;
    phaseLight += (target-phaseLight)*(1-Math.exp(-3.1*dt));
    const focus = camera.getTarget?.() ?? Vector3.ZeroReadOnly;
    const dx = focus.x-camera.globalPosition.x, dz = focus.z-camera.globalPosition.z;
    const depth = ((22-focus.z)*dz-focus.x*dx)/Math.max(.001,Math.hypot(dx,dz));
    const visibility = Math.min(1,Math.max(0,.52+depth*.45));
    gate?.setEnabled(open && depth > -1.31);
    door.setFloat("gateView",visibility);
    lights.setFloat("gateView",visibility);
    for(const m of materials) {
      m.setVector3("eye",camera.globalPosition).setVector3("focus",focus)
        .setFloat("time",time).setFloat("gate",+open).setFloat("phaseLight",phaseLight);
    }
  });
  return {
    update(room:number,exitOpen:boolean,objects:RaidObstacle[],phase:number) {
      if(disposed) return;
      const key = JSON.stringify([room,objects.map(o=>[o.id,o.type,o.x,o.z,o.radius])]);
      if(key!==layout) {
        phaseLight = 0;
        build(room,objects);
        layout=key;
      }
      open=exitOpen;
      target = phase >= 3 ? 1 : phase === 2 ? .63 : phase === 1 ? .21 : 0;
      portal?.setEnabled(open);
    },
    dispose() {
      if(disposed) return;
      disposed=true;
      scene.onBeforeRenderObservable.remove(observer);
      root?.dispose();
      mosaic?.dispose();
      noise.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
