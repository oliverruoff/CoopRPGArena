import { expect, test } from "@playwright/test";
import type { TransformNode } from "@babylonjs/core";

test("the hero rig plants and rolls both feet, absorbs a jump and changes detail live", async ({page}) => {
  await page.route("**/motion-study", route => route.fulfill({ contentType:"text/html", body:'<!doctype html><canvas width="464" height="320"></canvas>' }));
  await page.goto("/motion-study");
  const errors: string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",msg=>{
    if(msg.type()==="error" || /GL_INVALID|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
  });
  const result=await page.evaluate(async () => {
    const {createHero,poseHero}=await import("/src/heroes.ts" as string) as typeof import("../../src/heroes");
    // Use Vite's exact URLs so the detail registry and live switches are
    // shared even during development after a hot update.
    const loaded=(path:string)=>performance.getEntriesByType("resource").find(e=>e.name.includes(path))?.name??path;
    const {jumpFrame}=await import("/src/jump.ts" as string) as typeof import("../../src/jump");
    const {setBattleDetail}=await import(loaded("/src/sculpt.ts")) as typeof import("../../src/sculpt");
    const {visuals,applyVisuals}=await import(loaded("/src/visuals.ts")) as typeof import("../../src/visuals");
    const core=performance.getEntriesByType("resource").find(e=>e.name.includes("@babylonjs_core.js"));
    if(!core) throw Error("Babylon failed to load");
    const {Engine,Scene,TransformNode,FreeCamera,Vector3}=await import(core.name) as typeof import("@babylonjs/core");
    const engine=new Engine(document.querySelector("canvas")!,true);
    const scene=new Scene(engine);
    setBattleDetail(scene,false);
    const camera=new FreeCamera("camera",new Vector3(0,1.8,-4),scene);
    camera.setTarget(new Vector3(0,1,0));
    const prefs={...visuals,gear:true,motion:true};
    applyVisuals(prefs,false);
    const heroes=["warrior","deathknight","hunter","mage","rogue","paladin","priest","warlock","shaman","druid"];
    const samples=[];
    for(const [index,classId] of heroes.entries()){
      const actor=new TransformNode(classId,scene);
      actor.metadata={classId,entityId:classId,combatRole:classId==="warrior"?"tank":"damage"};
      createHero(actor,classId,undefined,index%2?"default":"molten");
      const rig=actor.metadata.rig;
      const feet: TransformNode[]=rig.legs.map((l:{foot:TransformNode})=>l.foot);
      let bottom=1, stride=0, contacts=0, maxDelta=0;
      const previous=[new Vector3(),new Vector3()];
      const point=new Vector3();
      for(let f=0;f<=120;f++){
        poseHero(actor,f/190,Math.PI*f/60,1,false,false);
        for(const [i,foot] of feet.entries()){
          const matrix=foot.computeWorldMatrix(true);
          let min=1;
          for(const z of [-.22,.111]){
            Vector3.TransformCoordinatesFromFloatsToRef(0,-.085,z,matrix,point);
            min=Math.min(min,point.y);
          }
          if(f%60===0 && min<.033) contacts++;
          bottom=Math.min(bottom,min);
          stride=Math.max(stride,min);
          if(f) maxDelta=Math.max(maxDelta,Vector3.Distance(previous[i],point));
          previous[i].copyFrom(point);
        }
      }
      actor.metadata.jump=jumpFrame(291,0,0);
      poseHero(actor,1.1,8,1,false,false);
      const apex=rig.chest.position.y;
      actor.metadata.jump=jumpFrame(644,0,0,7.3,60);
      poseHero(actor,1.4,11,1,false,false);
      const compression=apex-rig.chest.position.y;
      delete actor.metadata.jump;
      actor.metadata.charging=true;
      poseHero(actor,1.56,13,1,false,false);
      const lean=rig.chest.rotation.x;
      scene.render();
      await scene.whenReadyAsync();
      scene.render();
      const triangles=()=>actor.getChildMeshes().reduce((s,m)=>s+(m.subMeshes[0]?.indexCount||0)/3,0);
      const full=triangles();
      const enabled=rig.light.isEnabled() && rig.light.isReady(true) && rig.fabric.y>0;
      applyVisuals(prefs,true);
      setBattleDetail(scene,true);
      poseHero(actor,1.58,13.3,1,false,false);
      scene.render();
      const reduced=triangles()/full;
      const quiet=!rig.light.isEnabled() && !rig.fabric.lengthSquared();
      applyVisuals(prefs,false);
      setBattleDetail(scene,false);
      poseHero(actor,1.59,13.4,1,false,false);
      const restored=rig.light.isEnabled() && triangles()===full;
      samples.push({classId,bottom,stride,contacts,maxDelta,compression,lean,enabled,quiet,restored,reduced});
      actor.dispose(false,true);
    }
    const remaining=scene.meshes.length;
    scene.dispose();
    engine.dispose();
    return {samples,remaining};
  });
  for(const s of result.samples) {
    expect(s.bottom,s.classId).toBeGreaterThan(-.035);
    expect(s.contacts,s.classId).toBeGreaterThanOrEqual(3);
    expect(s.stride,s.classId).toBeGreaterThan(.09);
    expect(s.maxDelta,s.classId).toBeLessThan(.075);
    expect(s.compression,s.classId).toBeGreaterThan(.067);
    expect(s.lean,s.classId).toBeLessThan(-.5);
    expect(s.reduced,s.classId).toBeLessThan(.56);
    expect(s.enabled && s.quiet && s.restored,s.classId).toBe(true);
  }
  expect(result.remaining).toBe(0);
  expect(errors).toEqual([]);
});
