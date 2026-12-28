import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { makeFooting, paintFooting } from "./footing";

const skin = "#849647",
  shade = "#46532a",
  fur = "#333923",
  horn = "#332719",
  bone = "#f4dc92",
  claw = "#17151c";

function joint(parent: TransformNode, name: string, at: Point, build: (s: Sculpt) => void) {
  const n = new TransformNode(name, parent.getScene());
  n.parent = parent;
  n.position.set(...at);
  const s = new Sculpt(n, name);
  build(s);
  s.finish().isPickable = false;
  return n;
}

export function buildImp(root: TransformNode) {
  makeFooting(root, 0.31);
  paintFooting(root, "none");
  const body = joint(root, "imp-spine", [0, 0.4, 0], (s) => {
    s.tube(
      shade,
      [
        [0, 0, 0],
        [0, 0.1, 0.02],
        [0, 0.21, -0.055],
        [0, 0.26, -0.16],
      ],
      [0.11, 0.073, 0.135, 0.084],
    );
    s.orb(skin, [0, 0.2, -0.103], [0.18, 0.124, 0.114]);
    for (const d of [-1, 1]) {
      s.orb(skin, [0.158 * d, 0.229, -0.087], [0.084, 0.082, 0.084]);
      for (let i = 0; i < 4; i++)
        s.tube(
          fur,
          [
            [0.064 * d, 0.037, 0.06 - 0.036 * i],
            [d * (0.134 + 0.012 * i), -0.103, 0.108 - 0.055 * i],
          ],
          [0.056, 0.002],
        );
    }
  });
  const head = joint(body, "imp-head", [0, 0.31, -0.224], (s) => {
    s.orb(skin, [0, 0, 0], [0.155, 0.145, 0.128]);
    s.orb(shade, [0, -0.071, -0.042], [0.119, 0.09, 0.1]);
    s.orb(claw, [0, -0.086, -0.119], [0.089, 0.039, 0.037]);
    for (const d of [-1, 1]) {
      s.orb(fur, [0.064 * d, 0.006, -0.107], [0.073, 0.049, 0.04], [0, 0, 0.33 * d]);
      s.orb("g#ffca19", [0.064 * d, 0.004, -0.139], [0.047, 0.024, 0.021], [0, 0, 0.33 * d]);
      s.tube(
        shade,
        [
          [0.008 * d, 0.028, -0.138],
          [0.087 * d, 0.06, -0.121],
          [0.16 * d, 0.069, -0.049],
        ],
        [0.017, 0.036, 0.003],
      );
      s.tube(
        skin,
        [
          [0.098 * d, -0.04, -0.085],
          [0.137 * d, -0.042, -0.067],
          [0.183 * d, -0.025, -0.03],
        ],
        [0.033, 0.027, 0.001],
      );
      for (let i = 0; i < 3; i++)
        s.tube(
          bone,
          [
            [d * (0.028 + i * 0.022), -0.105, -0.145],
            [d * (0.031 + i * 0.023), -0.082 + i * 0.012, -0.158],
          ],
          [0.012, 0.001],
          6,
          1,
        );
      s.tube(
        fur,
        [
          [0.113 * d, 0.02, 0],
          [0.217 * d, 0.086, 0.013],
          [0.337 * d, 0.121, 0.064],
          [0.46 * d, 0.1, 0.138],
        ],
        [0.049, 0.06, 0.034, 0.001],
      );
      s.tube(
        skin,
        [
          [0.129 * d, 0.059, -0.02],
          [0.237 * d, 0.131, 0.006],
          [0.34 * d, 0.142, 0.06],
          [0.46 * d, 0.1, 0.138],
        ],
        [0.022, 0.025, 0.014, 0.001],
      );
      for (const x of [0.21, 0.27]) {
        const ring: Point[] = Array.from({ length: 13 }, (_, i) => [
          d * (x + 0.021 * Math.cos((i * Math.PI) / 6)),
          0.025 + (x - 0.21) * 0.5 + 0.038 * Math.sin((i * Math.PI) / 6),
          -0.018,
        ]);
        s.tube("m#fabc42", ring, 0.006, 5, 1);
      }
      const curve = (t: number): Point => [
        d * (0.079 + 0.185 * Math.sin(2 * t)),
        0.09 + 0.385 * t,
        0.012 + 0.11 * t * t,
      ];
      const path = Array.from({ length: 17 }, (_, i) => curve(i / 16));
      s.tube(
        horn,
        path,
        path.map((_, i) => 0.061 * (1 - i / 17)),
        10,
        1,
      );
      for (let i = 0; i < 7; i++) {
        const t = i / 8,
          r = 0.066 * (1 - t);
        s.tube(
          i % 2 ? "#86633b" : "#b79956",
          [curve(t), curve(t + 0.046), curve(t + 0.089)],
          [r, r * 0.99, r * 0.82],
          10,
          1,
        );
      }
    }
    s.tube(
      skin,
      [
        [0, 0.039, -0.106],
        [0, -0.032, -0.164],
        [0, -0.117, -0.201],
      ],
      [0.034, 0.046, 0.006],
    );
  });
  const limbs = [-1, 1].map((d) => {
    const arm = joint(body, "imp-arm", [0.179 * d, 0.222, -0.072], (s) => {
      s.tube(
        shade,
        [
          [0, 0, 0],
          [0.078 * d, -0.175, 0.07],
          [0.13 * d, -0.248, -0.048],
          [0.134 * d, -0.281, -0.13],
        ],
        [0.062, 0.037, 0.054, 0.032],
      );
      for (let i = 0; i < 3; i++)
        s.tube(
          "#66673c",
          [
            [0.115 * d, -0.25, -0.056],
            [d * (0.13 + 0.03 * i), -0.143, 0.084 - 0.032 * i],
          ],
          [0.041, 0.001],
        );
      s.orb(skin, [0.134 * d, -0.302, -0.154], [0.057, 0.069, 0.061]);
      for (let i = -1; i <= 1; i++)
        s.tube(
          claw,
          [
            [0.14 * d + i * 0.032, -0.329, -0.17],
            [0.14 * d + i * 0.052, -0.393, -0.206],
            [0.14 * d + i * 0.05, -0.413, -0.253],
          ],
          [0.023, 0.014, 0.001],
          6,
        );
    });
    const thigh = joint(body, "imp-leg", [0.079 * d, 0, 0], (s) => {
      s.tube(
        shade,
        [
          [0, 0, 0],
          [0.033 * d, -0.095, -0.046],
          [0.055 * d, -0.17, -0.078],
        ],
        [0.077, 0.072, 0.044],
      );
    });
    const shin = joint(thigh, "imp-hock", [0.055 * d, -0.17, -0.078], (s) => {
      s.tube(
        fur,
        [
          [0, 0, 0],
          [0.012 * d, -0.129, 0.129],
          [0, -0.2, 0.086],
        ],
        [0.049, 0.034, 0.028],
      );
      s.orb(shade, [0, -0.199, 0.045], [0.054, 0.031, 0.087]);
      for (let i = -1; i <= 1; i++)
        s.tube(
          claw,
          [
            [i * 0.031, -0.197, 0.01],
            [i * 0.042, -0.224, -0.071],
          ],
          [0.02, 0.002],
          6,
          1,
        );
    });
    return { d, arm, thigh, shin };
  });
  let phase = 0;
  return (time: number, distance: number, dt: number, age: number) => {
    const run = Math.min(1, distance / (dt * 3)),
      cast = age < 0.42 ? Math.sin((Math.PI * age) / 0.42) : 0;
    phase += distance * 5.2;
    body.position.y = 0.4 + 0.008 * Math.sin(time * 4) + run * (0.045 * Math.sin(phase) ** 2 - 0.021);
    body.rotation.y = 0.15 * run * Math.sin(phase) - cast * 0.27;
    head.rotation.x = 0.07 * Math.sin(time * 3) - cast * 0.16;
    for (const { d, arm, thigh, shin } of limbs) {
      const stride = d * Math.sin(phase) * run;
      thigh.rotation.x = 0.87 * stride;
      shin.rotation.x = -0.8 * run * Math.max(0, d * Math.cos(phase));
      arm.rotation.x = -0.77 * stride + 0.08 * Math.cos(time * 4 + d) + (d === 1 ? 1.32 : -0.24) * cast;
    }
  };
}
