import { Bone, Matrix, Mesh, Skeleton, Vector3, type TransformNode } from "@babylonjs/core";
import { moltenFlames } from "./raid-foes-flames";
import { forgeBody } from "./molten-forge";
import { sculptWakers } from "./molten-wakers";
import { sculptStone } from "./molten-stone";
import { sculptBeasts } from "./molten-beasts";
import { sculptFire } from "./molten-fire";

const rigs = {
  waker: [12118,12259,12264,12098,12018,12119,11661,11662,11663,11664],
  giant: [11988,11658,11659],
  rock: [12057,12099,11665,12076,12100,12101],
  hound: [11982,11671,11672,11673],
  imp: [11669],
  fire: [12056,11666,11667,11668,12265,12143],
  lord: [11502],
};
type Rig = keyof typeof rigs;
const designs = {waker:sculptWakers, giant:sculptStone, rock:sculptStone, hound:sculptBeasts,
                 imp:sculptBeasts, fire:sculptFire, lord:sculptFire};
export const moltenRigs = new Map((Object.keys(rigs) as Rig[]).flatMap(
  rig => rigs[rig].map(id => [`mc_${id}`,rig] as const)));

// Fallback for snapshots from older hosts without modelSize and hitRadius.
// New servers send both together so combat range always matches the red ring.
const sizes: Record<string, number> = {
  mc_11502: 3.6, mc_11988: 2.9, mc_11982: 2.7,
  mc_11658: 1.63, mc_11659: 1.82, mc_11669: .86, mc_11672: 1.42, mc_11673: 1.56,
  mc_11668: 1.54, mc_12265: .82, mc_12099: .98, mc_12143: 1.04,
};
export function moltenSize(kind: string, boss: boolean, elite: boolean) {
  return (sizes[kind] ?? (boss ? 2.4 : 1.15)) * (elite && !boss ? 1.16 : 1);
}

// Pivots in model space. Fire emitters and weapons follow their matching joint.
const shoulders: Record<string, [number, number, number]> = {
  waker: [.19, .62, 0], giant: [.28, .63, -.015], imp: [.11, .52, .015],
  hound: [.23, .46, -.09], fire: [.29, .59, 0], rock: [.34, .58, 0], lord: [.19, .66, 0],
};
function bindPose(body: Mesh, rig: string) {
  const skeleton = new Skeleton(body.name, body.name, body.getScene());
  // The small skeleton fits comfortably in uniforms even on mobile.
  skeleton.useTextureToStoreBoneMatrices = false;
  const [x, y, z] = shoulders[rig];
  const base = new Bone("base", skeleton);
  const chest = new Bone("chest", skeleton, base, Matrix.Translation(0, .35, 0));
  const dog = rig === "hound";
  for (const side of [-1, 1]) {
    new Bone("arm" + side, skeleton, dog ? base : chest, Matrix.Translation(x * side, dog ? y : y - .35, z));
  }
  for (const side of [-1, 1]) {
    new Bone("leg" + side, skeleton, base, Matrix.Translation(
      side * (dog ? .15 : .115), dog ? .42 : .31, dog ? .41 : 0));
  }
  for (const side of [-1, 1]) {
    new Bone("head" + side, skeleton, dog ? base : chest, Matrix.Translation(
      dog ? side * .2 : 0, dog ? .65 : rig === "waker" ? .36 : .25, dog ? -.32 : -.06));
  }
  new Bone("tail", skeleton, base, Matrix.Translation(0, dog ? .57 : .13, dog ? .6 : .18));
  if (rig === "lord") {
    // Pivot at the grip to read the hammer's silhouette from above.
    new Bone("hammer", skeleton, skeleton.bones[2], Matrix.Translation(-.16, -.255, -.215));
  }
  return skeleton;
}

export function sculptRaidEnemy(root: TransformNode, kind: string, size: number, elite: boolean): Mesh {
  const rig = moltenRigs.get(kind as `mc_${number}`);
  if (!rig) throw new Error("Missing Molten Core model for " + kind);
  const scene = root.getScene();
  const name = root.name + "-" + kind;
  const body = new Mesh(name + "-body", scene);
  body.parent = root;
  body.scaling.setAll(size * (rig === "hound" ? 1.28 : rig === "rock" ? 1.45 : rig === "lord" ? 1.86 : 1.76));
  body.position.y = rig === "rock" ? .14 : .026;
  body.metadata = {baseY: body.position.y};
  const skeleton = bindPose(body, rig);
  body.skeleton = skeleton;
  forgeBody(body,kind,designs[rig]);

  const fire = moltenFlames(body, rig, kind, elite);
  // The boss rises from the lava on first pull and when the last Son dies.
  // Move only his model so targeting and the arrival flare stay on the floor.
  const emerge = rig === "lord" && root.metadata.entityId && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (emerge) root.metadata.lavaLord = true;
  let rise = emerge ? 0 : 1;
  const [base, spine, right, left, rearR, rearL, head, second, tail, hammer] = skeleton.bones;
  const hover = new Vector3();
  let time = root.uniqueId % 43, stride = 0, cycle = 0, heat = 0;
  let x = root.position.x, z = root.position.z;
  const tick = scene.onBeforeRenderObservable.add(() => {
    if (root.metadata.fallen) {
      fire.isVisible = false;
      return;
    }
    const dt = Math.min(.08, Math.max(.001, scene.getEngine().getDeltaTime() / 1000));
    if (rise < 1) {
      rise = Math.min(1, rise + dt / .86);
      body.position.y = body.metadata.baseY - body.scaling.y * 1.24 * (1 - rise) ** 2 * (1 + 2 * rise);
    }
    const distance = Math.min(7 * dt, Math.hypot(root.position.x - x, root.position.z - z));
    x = root.position.x;
    z = root.position.z;
    stride += (Math.min(1, distance / (dt * 2.5)) - stride) * Math.min(1, dt * 13);
    cycle += distance * 4.7 / size;
    const phase = root.metadata.raidPhase ?? 1;
    heat += (phase - 1 - heat) * dt * 3;
    time += dt * (1 + heat * .16);
    const gait = Math.sin(cycle) * stride;
    const sway = Math.sin(time * 2.6);
    const windup = Math.min(1, Math.max(0, root.rotation.x / .19));
    const strike = Math.max(0, -root.rotation.x / .29);
    const reach = windup * .78 + strike * .31;
    const twist = windup * .18 - strike * .24;
    if (rig === "hound") {
      right.setYawPitchRoll(0, gait * .44, 0);
      left.setYawPitchRoll(0, -gait * .44, 0);
      rearR.setYawPitchRoll(0, -gait * .42, 0);
      rearL.setYawPitchRoll(0, gait * .42, 0);
      head.setYawPitchRoll(.09 * sway + twist, .09 * gait + .43 * windup - .22 * strike, -.04);
      second.setYawPitchRoll(-.1 * sway - twist, -.09 * gait + .24 * windup - .38 * strike, .05);
    } else {
      const floating = rig === "rock" || rig === "fire";
      if (floating) base.setPosition(hover.set(0, .051 + .033 * sway, 0));
      const swing = floating ? .14 * sway : gait * .34;
      const weapon = rig === "waker";
      const lift = (weapon ? .18 : .065) + .11 * windup;
      spine.setYawPitchRoll(twist + .09 * gait + sway * .057, .025 * sway, -.04 * gait);
      head.setYawPitchRoll(-.14 * sway, .062 * Math.sin(time * 2.1) - .09 * strike, .034 * sway);
      right.setYawPitchRoll(-twist, (weapon ? .47 : .085) + reach + swing + .052 * sway, -lift);
      hammer?.setYawPitchRoll(.19 * sway, -.27 - .81 * strike, .36 + .05 * sway - .41 * windup);
      left.setYawPitchRoll(twist, .05 + reach * .65 - swing - .047 * sway, lift);
      rearR.setYawPitchRoll(0, -.49 * gait, 0);
      rearL.setYawPitchRoll(0, .49 * gait, 0);
    }
    tail.setYawPitchRoll(.32 * sway - .4 * gait, .056 * sway, 0);
    fire.update(time, heat, windup + strike * .7);
  });
  root.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(tick);
    skeleton.dispose();
  });
  return body;
}
