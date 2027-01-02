import { Bone, Matrix, Mesh, Skeleton, Vector3, type TransformNode } from "@babylonjs/core";
import { RaidMotion } from "./raid-foes-motion";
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
  if (rig === "waker") {
    for (const side of [-1,1]) new Bone("grip"+side,skeleton,skeleton.bones[side<0?2:3],
      Matrix.Translation(.073*side,-.311,-.098));
  }
  if (dog) {
    for (const side of [-1,1]) new Bone("jaw"+side,skeleton,skeleton.bones[side<0?6:7],
      Matrix.Translation(.016*side,-.157,-.147));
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

  const motion = new RaidMotion(root);
  const fire = moltenFlames(body, rig, kind, elite);
  // The boss rises from the lava on first pull and when the last Son dies.
  // Move only his model so targeting and the arrival flare stay on the floor.
  const emerge = rig === "lord" && root.metadata.entityId && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (emerge) root.metadata.lavaLord = true;
  let rise = emerge ? 0 : 1;
  const [base, spine, right, left, rearR, rearL, head, second, tail, rightHinge, leftHinge] = skeleton.bones;
  const hover = new Vector3();
  const floating = rig === "rock" || rig === "fire";
  const pole = rig === "waker", lord = rig === "lord";
  const dual = kind === "mc_11661" || kind === "mc_11664";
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
    motion.update(dt, lord || (pole && !dual) ? -1 : undefined);
    const {side, cast, wind, drive, strike, trail, recoil, stun} = motion;
    const gait = Math.sin(cycle) * stride, lift = Math.cos(cycle) * stride;
    const sway = Math.sin(time*2.6), tide = Math.sin(time*2.6-.81);
    const brace = wind + cast;
    const twist = side*(.47*drive-.39*wind-.16*cast-.095*recoil);
    // Keep forward reach on the skeleton so targeting and ground circles
    // never tip with the shoulders, even during the hammer follow-through.
    const float = floating ? .05+.038*sway : .014*gait*gait;
    base.setPosition(hover.set(.014*gait, float+.023*cast-.012*drive,
      (floating?.072:.022)*brace-(floating?.15:rig==="hound"?.107:.055)*drive));
    if (rig === "hound") {
      const leading = side === -1;
      right.setYawPitchRoll(0, gait*.47+.081*lift+.23*drive,0);
      left.setYawPitchRoll(0, -gait*.47-.081*lift+.23*drive,0);
      rearR.setYawPitchRoll(0, -gait*.43+.109*lift,0);
      rearL.setYawPitchRoll(0, gait*.43-.109*lift,0);
      spine.setYawPitchRoll(.069*gait,.073*brace-.076*drive-.12*stun,.055*lift);
      // The first jaw lunges and clamps, then the second follows.
      head.setYawPitchRoll(.081*sway-.101*drive,.085*gait+.33*brace-.33*(leading?strike:trail)-.24*stun,-.072);
      second.setYawPitchRoll(-.087*tide+.13*drive,-.085*gait+.265*brace-.33*(leading?trail:strike)-.24*stun,.061);
      rightHinge.setYawPitchRoll(0,-.093-.052*sway-.43*brace+.112*(leading?strike:trail),0);
      leftHinge.setYawPitchRoll(0,-.072-.054*tide-.36*brace+.114*(leading?trail:strike),0);
    } else {
      const swing = floating ? .146*tide : .36*gait;
      const armR = side<0, radius=pole?.19:.1;
      spine.setYawPitchRoll(twist+.127*gait+.052*sway,
        .03*tide+.145*brace-.259*drive-.29*stun-.039*stride,-.057*gait+side*(.107*wind-.092*strike));
      head.setYawPitchRoll(-.128*sway-.72*twist-.08*gait,.045*tide-.114*brace+.129*strike-.216*stun,.031*sway);
      const load = pole || lord ? 1.13 : 1.39;
      const attack = pole || lord ? .52 : .98;
      const rightArm = armR ? load*wind+attack*strike-.17*recoil : .44*wind-.24*drive;
      const leftArm = armR ? .41*wind-.218*drive : load*wind+attack*strike-.17*recoil;
      right.setYawPitchRoll(-.18*strike+.18*wind, (pole?.343:.085)+.88*cast+rightArm+swing+.042*sway-.24*stun,
        -radius-.298*cast-(armR?.19*wind:.28*strike));
      left.setYawPitchRoll(.196*strike-.094*wind, .104+1.07*cast+leftArm-swing-.056*tide-.22*stun,
        radius+.37*cast+(armR?.28*strike:.19*wind));
      if (pole || lord) {
        // Counter-rotate a staff as the elbow lifts. Cut across and down
        // through a separate wrist pivot, lagging the shoulder at contact.
        const arc = -(lord?1.99:1.817)*trail-.46*cast-.47*wind;
        rightHinge.setYawPitchRoll(.134*tide+.29*wind,-.33+(armR?arc:-.205*cast),
          .217+.039*sway-.28*brace-.238*strike);
        if (dual) leftHinge.setYawPitchRoll(-.09*tide,-.33+(armR?0:arc),-.217+.19*brace);
      }
      rearR.setYawPitchRoll(0,-.44*gait+.135*Math.max(0,lift)+side*.17*drive,0);
      rearL.setYawPitchRoll(0,.44*gait+.135*Math.max(0,-lift)-side*.17*drive,0);
    }
    tail.setYawPitchRoll(.295*tide-.455*gait-.61*twist,.06*tide,.074*lift);
    fire.update(time, heat, cast + wind*.58 + strike*.86);
  });
  root.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(tick);
    skeleton.dispose();
  });
  return body;
}
