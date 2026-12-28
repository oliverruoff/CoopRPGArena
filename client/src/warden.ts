import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { makeFooting, paintFooting } from "./footing";

export function buildWarden(root: TransformNode) {
  const dark = "#100e30",
    blue = "#313688",
    mist = "#425bd3",
    edge = "g#695bff",
    gold = "m#d59548";
  makeFooting(root, 0.55);
  paintFooting(root, "none");
  const body = new TransformNode("warden-body", root.getScene());
  body.parent = root;
  const s = new Sculpt(body, "void");
  s.tube(
    dark,
    [
      [0, -0.55, 0],
      [0, -0.28, 0],
      [0, 0.14, 0],
      [0, 0.35, 0],
    ],
    [0.14, 0.28, 0.46, 0.34],
    16,
  );
  s.orb(blue, [0, 0.36, -0.19], [0.32, 0.35, 0.27]);
  s.orb(dark, [0, 0.33, -0.29], [0.267, 0.275, 0.211]);
  for (const d of [-1, 1]) {
    s.orb("g#ffe675", [d * 0.101, 0.348, -0.483], [0.075, 0.026, 0.018], [0, d * -0.18, d * 0.28]);
    s.orb(blue, [d * 0.39, 0.25, 0], [0.318, 0.287, 0.32]);
    s.tube(
      mist,
      [
        [d * 0.68, 0.24, 0],
        [d * 0.44, 0.47, 0.02],
        [d * 0.31, 0.53, 0.2],
        [d * 0.28, 0.69, 0.32],
      ],
      [0.018, 0.086, 0.061, 0.001],
    );
    s.tube(
      edge,
      [
        [d * 0.39, 0.25, -0.28],
        [d * 0.274, 0.072, -0.373],
        [0, -0.141, -0.39],
      ],
      [0.011, 0.027, 0.002],
    );
    for (let j = 0; j < 3; j++) {
      s.tube(
        blue,
        [
          [d * (0.36 + j * 0.07), 0.27, 0.13],
          [d * (0.32 + j * 0.08), 0.39, 0.31],
          [d * (0.22 + j * 0.14), 0.52 + j * 0.06, 0.414],
        ],
        [0.14, 0.095, 0.001],
      );
    }
  }
  s.finish().isPickable = false;
  const arms = [-1, 1].map((d) => {
    const arm = new TransformNode("void-gauntlet", root.getScene());
    arm.parent = body;
    arm.position.set(0.5 * d, 0.224, 0);
    const m = new Sculpt(arm, "fist");
    m.tube(
      blue,
      [
        [0, 0, 0],
        [0.19 * d, -0.294, 0.014],
        [0.174 * d, -0.463, -0.16],
        [0.09 * d, -0.59, -0.34],
      ],
      [0.178, 0.154, 0.172, 0.12],
    );
    m.tube(
      "m#362249",
      [
        [0.185 * d, -0.332, -0.038],
        [0.117 * d, -0.542, -0.288],
      ],
      [0.208, 0.159],
      12,
      1,
    );
    for (const t of [0, 0.16, 0.9]) {
      const band = (u: number): Point => [d * (0.185 - 0.068 * u), -0.332 - 0.21 * u, -0.038 - 0.25 * u];
      m.tube(t === 0.16 ? edge : gold, [band(t), band(t + 0.105)], 0.222 - 0.046 * t, 12, 1);
    }
    m.orb(dark, [d * 0.087, -0.61, -0.374], [0.186, 0.169, 0.179]);
    for (let j = -1; j < 3; j++) m.orb(blue, [d * (0.051 + 0.068 * j), -0.636, -0.47], [0.055, 0.102, 0.083]);
    m.finish().isPickable = false;
    return arm;
  });
  const vortex = new TransformNode("void-vortex", root.getScene());
  vortex.parent = root;
  const v = new Sculpt(vortex, "wisps");
  for (let j = 0; j < 6; j++) {
    const path: Point[] = Array.from({ length: 16 }, (_, i) => {
      const a = j * 1.047 + i * 0.27,
        r = 0.05 + i * 0.02;
      return [r * Math.sin(a), 0.045 + 0.059 * i, r * Math.cos(a)];
    });
    v.tube(
      j % 2 ? blue : dark,
      path,
      path.map((_, i) => 0.004 + i * 0.008),
      8,
      1,
    );
    if (j % 2)
      v.tube(
        edge,
        path.map(([x, y, z]) => [x * 1.33, y, z * 1.33]),
        path.map((_, i) => 0.012 * Math.sin((i * Math.PI) / 15)),
        5,
        1,
      );
  }
  v.finish().isPickable = false;
  return (t: number, distance: number, dt: number, age: number) => {
    const run = Math.min(1, distance / dt / 5),
      strike = age < 0.52 ? Math.sin((Math.PI * age) / 0.52) : 0;
    body.position.y = 1.07 + 0.065 * Math.sin(t * 2.7);
    body.rotation.x = -0.19 * run;
    vortex.rotation.y = -t * 2.1;
    arms[0].rotation.x = 0.1 * Math.sin(t * 3) + strike * 0.95;
    arms[1].rotation.x = -0.1 * Math.sin(t * 3) - strike * 0.24;
  };
}
