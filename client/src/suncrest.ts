import { TransformNode, type ArcRotateCamera, type Scene } from "@babylonjs/core";
import { readBasin } from "./suncrest-surface";
import { buildLandscape } from "./suncrest-light";
import { buildSuncrestArchitecture } from "./suncrest-architecture";
import { plantBasin } from "./suncrest-woods";
import { objectives } from "./emberfall-objectives";
import { buildObjectives } from "./emberfall-props";
import type { PvpState } from "./pvp-mode";

export async function loadBasin(scene:Scene) {
  const {layout,surface}=await readBasin();
  const root=new TransformNode("suncrest",scene);
  root.setEnabled(false);
  const day=buildLandscape(scene,root,surface.height);
  const architecture=buildSuncrestArchitecture(scene,root,surface.height,layout,day.flecks);
  const woods=await plantBasin(root,day.plants,surface.height,layout);
  const models=new Map<string,TransformNode>();
  buildObjectives(scene,root,models,false);
  const animate=objectives(scene,root,models);
  return {
    root,surface,
    update(state:PvpState,camera:ArcRotateCamera,actors:Map<string,TransformNode>,reduced:boolean) {
      if(!state.battleground) return;
      const time=performance.now()/1000;
      day.update(time,camera.target);
      architecture(time,state.preparation>0,reduced);
      woods(camera.position,reduced);
      animate(state.battleground,actors,time);
    }
  };
}
