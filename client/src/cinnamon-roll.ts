import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

export function cinnamonRoll(root: TransformNode) {
  const tilt = new TransformNode("roll-tilt", root.getScene());
  tilt.parent = root;
  const dough = new Sculpt(tilt, "pastry");
  dough.loft("#bf5721", [
    [-0.19, 0.39, 0.39], [-0.14, 0.48, 0.48], [0.03, 0.51, 0.51], [0.11, 0.46, 0.46],
  ], 48);
  const coil: Point[] = [], sugar: Point[] = [], filling: Point[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96, angle = t * 5.2 * Math.PI, r = 0.025 + 0.43 * t;
    const point = (radius: number, height: number): Point =>
      [Math.cos(angle) * radius, height + 0.092 * (1 - t), Math.sin(angle) * radius];
    coil.push(point(r, 0.1));
    sugar.push(point(r + 0.018 * Math.sin(angle * 3), 0.189));
    if (r > 0.085) filling.push(point(r - 0.083, 0.152));
  }
  dough.tube("#f99c39", coil, 0.097, 18, 1);
  dough.tube("#72260f", filling, 0.026, 10, 1);
  dough.tube("#fff1c8", sugar, 0.032, 12, 1);
  for (const i of [66, 74, 81, 89, 95]) {
    const [x, y, z] = sugar[i], scale = 0.53 / Math.hypot(x, z);
    const tip: Point = [x * scale, 0.02 - 0.06 * Math.sin(i), z * scale];
    dough.tube("#fff1c8", [sugar[i], [tip[0] * 0.95, y - 0.02, tip[2] * 0.95], tip], [0.045, 0.039, 0.029], 12, 6);
    dough.orb("#fff1c8", tip, [0.037, 0.047, 0.037]);
  }
  const pastry = dough.finish();
  pastry.isPickable = false;
  const scene = root.getScene(), born = performance.now();
  const animate = scene.onBeforeRenderObservable.add(() => {
    const age = (performance.now() - born) / 1000;
    const t = age + root.position.x * 0.51 + root.position.z * 0.36;
    const rise = Math.min(1, age * 2.6);
    tilt.position.y = 0.24 + 0.68 * rise + Math.sin(t * 2.7) * 0.115;
    const eye = scene.activeCamera?.position;
    const yaw = eye ? Math.atan2(eye.x - root.position.x, eye.z - root.position.z) : 0;
    tilt.rotation.set(0.52 + 0.09 * Math.cos(t * 2), yaw, 0.14 * Math.sin(t * 1.7));
    pastry.rotation.y = t * 0.85;
    pastry.scaling.setAll((rise + 0.28 * Math.sin(Math.PI * rise)) * Math.min(1, root.metadata.remaining * 2));
  });
  root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(animate));
}
