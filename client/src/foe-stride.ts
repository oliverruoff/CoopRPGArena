import { Mesh, Quaternion, TransformNode, Vector3 } from "@babylonjs/core";
import { Sculpt } from "./sculpt";
import type { EnemyMotion } from "./enemy-motion";

type CombatPose = Pick<EnemyMotion, "cast" | "casting" | "swing" | "release" | "airborne" | "stunned" | "side" | "ability">;

const rest: CombatPose = {
  cast: 0,
  casting: false,
  swing: -1,
  release: -1,
  airborne: 0,
  stunned: false,
  side: 1,
  ability: "",
};
export const ramp = (t: number, from = 0, to = 1) => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export function movement(
  root: TransformNode,
  size: number,
  kind: string,
  hip: number,
  base: string,
  dark: string,
  pose: (time: number, beat: number, run: number, bob: number, action: CombatPose, dt: number) => void,
) {
  const scene = root.getScene(),
    beast = ["runner", "voidstalker", "storm_drake"].includes(kind);
  const feet = hip ? gait(root, size, kind, hip, base, dark, beast) : null;
  let x = root.position.x,
    z = root.position.z,
    cycle = 0,
    run = 0,
    time = (root.uniqueId % 71) * 0.182;
  const tick = scene.onBeforeRenderObservable.add(() => {
    if (root.metadata.fallen) return;
    const c: CombatPose = root.metadata.combat ?? rest;
    const dt = Math.max(0.001, Math.min(0.08, scene.getEngine().getDeltaTime() / 1000));
    const distance = Math.min(dt * 8, Math.hypot(root.position.x - x, root.position.z - z));
    x = root.position.x;
    z = root.position.z;
    time += c.stunned ? 0 : dt;
    // Drive the planting phase from distance rather than wall time. One stride
    // is two full ground sweeps. Brake smoothly as the attack wind-up begins.
    run += ((c.stunned ? 0 : Math.min(1, distance / (dt * 2))) - run) * (1 - Math.exp(-dt * 17));
    cycle += Math.min(dt * (beast ? 18 : 15), (distance * Math.PI) / ((beast ? 1.45 : 1.04) * size * Math.max(0.435, hip)));
    const bob =
      (hip ? (0.041 * Math.cos(cycle * 2) - 0.018) * run : 0.034 * Math.sin(time * 2.7)) + 0.009 * Math.sin(time * 3.6);
    pose(time, cycle, run, bob, c, dt);
    feet?.(cycle, run, bob, c);
  });
  root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(tick));
}

// A two-link solver. Project the preferred bend direction onto the plane
// normal to the shoulder-to-hand axis. Keep the elbow pointing out even
// during an overhead cut. The meshes run down their local Y axis.
export function chain(top: Mesh, lower: Mesh, end: TransformNode, length: number) {
  const axis = new Vector3(),
    bend = new Vector3(),
    middle = new Vector3(),
    delta = new Vector3();
  top.rotationQuaternion = Quaternion.Identity();
  lower.rotationQuaternion = Quaternion.Identity();
  function link(node: Mesh, from: Vector3, to: Vector3) {
    node.position.copyFrom(from);
    to.subtractToRef(from, delta);
    const w = delta.length() - delta.y;
    if (w < 0.00001) node.rotationQuaternion!.set(1, 0, 0, 0);
    else node.rotationQuaternion!.set(-delta.z, 0, delta.x, w).normalize();
  }
  return (origin: Vector3, px: number, py: number, pz: number) => {
    end.position.subtractToRef(origin, axis);
    let distance = axis.length();
    axis.scaleInPlace(1 / Math.max(distance, 0.0001));
    distance = Math.min(distance, length * 1.999);
    axis.scaleToRef(distance, end.position).addInPlace(origin);
    bend.set(px, py, pz);
    axis.scaleToRef(Vector3.Dot(axis, bend), delta);
    bend
      .subtractInPlace(delta)
      .normalize()
      .scaleInPlace(Math.sqrt(Math.max(0, length * length - 0.25 * distance * distance)));
    axis
      .scaleToRef(0.5 * distance, middle)
      .addInPlace(origin)
      .addInPlace(bend);
    link(top, origin, middle);
    link(lower, middle, end.position);
  };
}

function gait(root: TransformNode, size: number, kind: string, hip: number, base: string, dark: string, beast: boolean) {
  const tree = kind === "thorn_king" || kind === "thornling";
  const large = ["brute", "arena_overlord", "warden", "thorn_king"].includes(kind);
  const dragon = kind === "storm_drake";
  const g = large ? 0.119 : beast ? 0.098 : 0.079,
    width = beast ? 0.234 : large ? 0.185 : 0.121;
  const shin = tree ? "#60331b" : beast ? dark : large ? "m#46556b" : "#492e2c";
  const toe = tree ? "#985b35" : beast ? dark : "m#303242";
  const trim = tree ? "#be7a4c" : beast ? base : "m#c68b4c";
  const ankle = beast ? 0.069 : 0.082,
    len = (hip - ankle) * (beast ? 0.574 : 0.553);
  const group = new TransformNode(root.name + "-stance", root.getScene());
  group.parent = root;
  group.scaling.setAll(size);
  const limbs: { s: number; z: number; foot: Mesh; origin: Vector3; solve: ReturnType<typeof chain> }[] = [];
  for (const z of beast ? [-0.318, 0.35] : [0])
    for (const s of [-1, 1]) {
      const label = s + "-" + z;
      const thigh = new Sculpt(group, "leg-" + label);
      const knee = new Sculpt(group, "shin-" + label);
      const pad = new Sculpt(group, "paw-" + label);
      thigh.loft(
        beast ? base : tree ? shin : dark,
        [
          [-len - 0.025, 0.81 * g, 0.81 * g],
          [-0.65 * len, g, 1.08 * g],
          [-0.13 * len, 1.21 * g, 1.21 * g],
          [0.051, 0.91 * g, g],
        ],
        12,
      );
      knee.loft(
        shin,
        [
          [-len, 0.68 * g, 0.71 * g],
          [-0.75 * len, 0.77 * g, 0.79 * g],
          [-0.26 * len, g, 1.12 * g],
          [0.014, 0.97 * g, g],
        ],
        12,
        0.84,
      );
      if (!beast && !tree) {
        knee.loft(
          trim,
          [
            [-0.28 * len, g * 1.01, 1.13 * g],
            [-0.18 * len, 1.05 * g, 1.14 * g],
          ],
          10,
          0.78,
        );
        knee.plate(
          large ? "m#798599" : "#803e29",
          [
            [0, g],
            [g * 0.87, 0.032],
            [0.62 * g, -g],
            [0, -g * 1.42],
            [-0.8 * g, -g],
            [-g * 0.87, 0.032],
          ],
          -g,
          0.075,
        );
      }
      if (!beast && !tree)
        knee.detailOnly(() => {
          knee.tube(
            large ? "m#b8c2c7" : trim,
            [
              [0, -0.109, -g - 0.019],
              [0, -len * 0.909, -g * 0.79],
            ],
            [0.023, 0.009],
          );
          knee.loft(
            large ? "m#575a67" : trim,
            [
              [-0.871 * len, g * 0.792, g * 0.824],
              [-0.787 * len, g * 0.848, g * 0.86],
            ],
            11,
            0.74,
          );
        });
      pad.loft(
        toe,
        [
          [-ankle, g, 1.4 * g, 0, -0.045],
          [-0.022, 1.07 * g, 1.48 * g, 0, -0.038],
          [0.04, 0.72 * g, 0.81 * g],
        ],
        12,
        0.77,
      );
      if (beast || tree)
        for (let j = -1; j < 2; j++) {
          const x = j * g * 0.66;
          pad.tube(
            trim,
            [
              [x, 0, -0.079],
              [x, -0.018, -0.154],
              [x * 1.2, -ankle + 0.004, -0.196],
            ],
            [0.053, 0.046, 0.006],
            6,
            1,
          );
          pad.tube(
            tree ? trim : "#f4d8ac",
            [
              [x, -0.001, -0.156],
              [x * 1.21, -ankle + 0.002, -0.251 + 0.03 * Math.abs(j)],
            ],
            [0.032, 0.002],
            6,
            1,
          );
        }
      const foot = pad.finish();
      limbs.push({ s, z, foot, origin: new Vector3(), solve: chain(thigh.finish(), knee.finish(), foot, len) });
    }
  return (phase: number, run: number, bob: number, c: CombatPose) => {
    const air = dragon ? c.airborne : 0;
    const sink = c.swing < 0 ? 0 : ramp(c.swing, 0, 0.209) * (1 - ramp(c.swing, 0.328, 0.92));
    for (const limb of limbs) {
      const { z, s, origin, foot } = limb;
      const beat = phase + (s * (z > 0 ? -1 : 1) > 0 ? Math.PI : 0) + (z > 0 ? 0.37 : 0);
      const sine = Math.sin(beat);
      // Nearly linear backwards travel during the planted half of each step.
      const rise = Math.max(0, -Math.cos(beat)) * run;
      const swing = (0.782 * sine + 0.218 * sine * sine * sine) * run;
      const reach = hip * (beast ? 0.495 : 0.454);
      const weightShift = s * width * root.rotation.z;
      origin.set(s * width, hip + bob - weightShift - 0.043 * sink, z + 0.044 * swing);
      foot.position.set(
        s * (width + 0.035),
        ankle - weightShift + rise * hip * 0.263 + air * hip * 0.54,
        z + s * 0.049 + reach * swing + air * (z > 0 ? 0.42 : 0.23),
      );
      foot.rotation.x = -rise * 0.59 + Math.max(0, -swing) * 0.11 - air * 0.99;
      foot.rotation.y = -s * 0.12;
      limb.solve(origin, s * 0.23, 0, beast && z < 0 ? 1 : -1);
    }
  };
}
