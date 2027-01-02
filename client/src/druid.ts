import { coronet } from "./regalia";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { head, jewel, sides } from "./hero-head";

const bark = "#482c22",
  copper = "m#996038",
  moss = "#495923",
  pine = "#183d22",
  violet = "g#b34af3",
  bone = "m#edd7a2";
export function groveArmor(upper: TransformNode, neck: TransformNode) {
  head(neck, "druid");
  const h = new Sculpt(neck, "leaf-crown");
  h.orb(pine, [0, 0.111, 0.044], [0.21, 0.131, 0.178]);
  for (const d of sides) {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.328;
      const x = Math.sin(a) * d,
        z = Math.cos(a);
      h.tube(
        i % 2 ? "#326118" : "#26501b",
        [
          [0.058 * x, 0.221, 0.047 * z],
          [0.196 * x, 0.099, 0.206 * z],
          [0.208 * x, -0.128, 0.223 * z],
          [0.218 * x, -0.281, 0.242 * z],
          [0.181 * x, -0.415 + 0.054 * Math.sin(i * 4), 0.259 * z],
        ],
        [0.053, 0.06, 0.054, 0.04, 0.001],
        12,
        4,
      );
    }
    const antler = new Sculpt(neck, "antler-tip-" + d);
    antler.tube(
      copper,
      [
        [0, 0.079, -0.181],
        [d * 0.081, 0.157, -0.179],
        [d * 0.151, 0.25, -0.131],
        [d * 0.133, 0.338, -0.052],
        [d * 0.074, 0.382, -0.031],
      ],
      [0.025, 0.039, 0.026, 0.014, 0.001],
      12,
      4,
    );
    antler.tube(
      bark,
      [
        [d * 0.122, 0.195, -0.14],
        [d * 0.195, 0.24, -0.078],
        [d * 0.202, 0.301, -0.062],
      ],
      [0.029, 0.017, 0.001],
      12,
      4,
    );
    antler.finish();
  }
  jewel(h, 0, 0.139, -0.185, 0.043, violet);
  coronet(h, "druid");
  h.finish();
  const s = new Sculpt(upper, "body");
  s.loft(
    moss,
    [
      [0.711, 0.26, 0.18],
      [0.882, 0.222, 0.165],
      [1.046, 0.237, 0.174],
      [1.233, 0.312, 0.209],
      [1.323, 0.32, 0.151],
      [1.383, 0.158, 0.115],
    ],
    28,
  );
  s.loft(
    bark,
    [
      [0.754, 0.28, 0.189],
      [0.898, 0.248, 0.18],
    ],
    24,
  );
  for (const y of [0.758, 0.88])
    s.loft(
      copper,
      [
        [y, 0.272, 0.191],
        [y + 0.011, 0.268, 0.192],
      ],
      24,
    );
  for (const f of sides) {
    for (const d of sides) {
      const p = (x: number, y: number, z: number): Point => [d * x, y, f * z];
      s.tube(copper, [p(0, 1.284, 0.221), p(0.177, 1.344, 0.166), p(0.232, 1.423, 0.074)], [0.016, 0.031, 0.009]);
      s.tube(bark, [p(0.124, 0.869, 0.152), p(0.206, 1.102, 0.139), p(0.242, 1.273, 0.143)], [0.021, 0.038, 0.045]);
      s.tube(
        bone,
        [
          p(0, 1.02, 0.191),
          p(0.051, 1.112, 0.215),
          p(0.139, 1.155, 0.191),
          p(0.153, 1.216, 0.188),
          p(0.117, 1.253, 0.201),
        ],
        [0.014, 0.024, 0.016, 0.012, 0.001],
        9,
        4,
      );
      s.tube(bone, [p(0.109, 1.145, 0.199), p(0.074, 1.183, 0.216), p(0.087, 1.233, 0.214)], [0.014, 0.012, 0.001]);
      s.tube(bone, [p(0.058, 1.112, 0.215), p(0.117, 1.11, 0.196), p(0.139, 1.08, 0.177)], [0.012, 0.011, 0.001]);
    }
    s.orb("g#b7ef43", [0, 1.062, f * 0.197], [0.034, 0.063, 0.029]);
    s.orb(copper, [0, 0.819, f * 0.19], [0.078, 0.078, 0.033]);
    s.orb(violet, [0, 0.819, f * 0.218], [0.043, 0.044, 0.023]);
  }
  s.finish();
}

export function briars(s: Sculpt, d: number, relic?: string) {
  s.orb(bark, [d * 0.077, 0.017, 0], [0.21, 0.167, 0.186]);
  for (const f of sides) {
    const p = (x: number, y: number, z: number): Point => [d * x, y, f * z];
    s.tube(
      copper,
      [
        p(0.017, -0.067, 0.184),
        p(0.112, 0.05, 0.168),
        p(0.219, 0.086, 0.129),
        p(0.374, 0.123, 0.114),
        p(0.473, 0.199, 0.077),
      ],
      [0.025, 0.066, 0.037, 0.021, 0.001],
      10,
      3,
    );
    s.tube(
      bark,
      [p(0.057, 0.12, 0.099), p(0.144, 0.165, 0.111), p(0.264, 0.164, 0.063), p(0.383, 0.23, 0.021)],
      [0.059, 0.038, 0.021, 0.001],
    );
    s.tube(
      bark,
      [p(0.026, -0.036, 0.123), p(0.185, 0.008, 0.181), p(0.325, -0.001, 0.147), p(0.401, -0.041, 0.103)],
      [0.051, 0.045, 0.02, 0.001],
      10,
      3,
    );
    s.tube(copper, [p(-0.036, -0.104, 0.158), p(-0.077, 0.042, 0.145), p(-0.05, 0.252, 0.093)], [0.017, 0.041, 0.002]);
    for (let i = 0; i < 3; i++) {
      const y = 0.088 * i - 0.047;
      s.tube(
        relic ? "g" + relic : violet,
        [p(0.138, y, 0.094), p(0.287, y + 0.032, 0.079), p(0.416 - i * 0.029, y + 0.066, 0.067)],
        [0.027, 0.023, 0.001],
        8,
        3,
      );
    }
    s.orb("m#775344", p(0.067, 0.084, 0.173), [0.096, 0.098, 0.052]);
    s.orb(moss, p(0.067, 0.084, 0.206), [0.067, 0.068, 0.024]);
    s.tube(
      copper,
      Array.from({ length: 20 }, (_, i) =>
        p(0.067 + 0.003 * i * Math.sin(i * 0.48), 0.084 + 0.003 * i * Math.cos(i * 0.48), 0.233),
      ),
      0.008,
      6,
      1,
    );
  }
}
export function groveRobe(root: TransformNode) {
  const s = new Sculpt(root, "grove-robe");
  s.loft(
    "#443323",
    [
      [0.09, 0.361, 0.29],
      [0.19, 0.347, 0.272],
      [0.496, 0.299, 0.222],
      [0.782, 0.26, 0.19],
    ],
    28,
  );
  s.loft(
    moss,
    [
      [0.481, 0.309, 0.244],
      [0.669, 0.283, 0.226],
      [0.775, 0.266, 0.202],
    ],
    28,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const p = (angle: number, y: number): Point => [
      Math.sin(angle) * (0.389 - 0.147 * y),
      y,
      Math.cos(angle) * (0.318 - 0.127 * y),
    ];
    s.tube(copper, [p(a - 0.262, 0.159), p(a, 0.091), p(a + 0.262, 0.159)], 0.011, 8, 1);
    s.tube(i % 2 ? bark : "#745239", [p(a, 0.153), p(a, 0.37), p(a, 0.5)], [0.004, 0.03, 0.008]);
    s.tube(pine, [p(a, 0.523), p(a + 0.081, 0.591), p(a, 0.674), p(a - 0.081, 0.591), p(a, 0.523)], 0.008, 6, 1);
  }
  for (const f of sides) {
    for (const d of sides) {
      s.tube(
        copper,
        [
          [0, 0.656, f * 0.23],
          [d * 0.086, 0.753, f * 0.202],
          [d * 0.252, 0.708, f * 0.103],
        ],
        [0.012, 0.035, 0.055],
      );
      s.tube(
        bark,
        [
          [0, 0.676, f * 0.239],
          [d * 0.088, 0.771, f * 0.214],
          [d * 0.243, 0.732, f * 0.137],
        ],
        [0.007, 0.019, 0.032],
      );
    }
    s.plate(
      "#67512f",
      [
        [0, 0.481],
        [0.12, 0.311],
        [0.168, 0.181],
        [0, 0.105],
        [-0.168, 0.181],
        [-0.12, 0.311],
      ],
      f * 0.272,
      0.017,
    );
  }
  s.finish();
}

export function crescentStaff(hand: TransformNode) {
  const s = new Sculpt(hand, "moon-sickle");
  s.tube(
    bark,
    [
      [0, -0.741, 0],
      [0.021, -0.517, 0],
      [0, 0, 0],
      [-0.031, 0.422, 0],
      [-0.136, 0.632, 0],
      [-0.101, 0.721, 0],
    ],
    [0.008, 0.038, 0.026, 0.033, 0.062, 0.015],
    12,
    4,
  );
  const twist = Array.from(
    { length: 38 },
    (_, i): Point => [Math.cos(i * 0.52) * 0.039 - (0.04 * i) / 38, 0.093 + i * 0.014, Math.sin(i * 0.52) * 0.039],
  );
  s.tube(copper, twist, 0.011, 7, 1);
  const point = (i: number, r: number, z: number): Point => {
    const a = -1.87 + (i * 3.74) / 40;
    return [0.164 - Math.cos(a) * r, 0.842 + Math.sin(a) * r, z];
  };
  // Two sharpened faces and a luminous inner cutting edge.
  const profile = [
    [1, 0],
    [0.63, -0.033],
    [0, -0.052],
    [-0.83, -0.027],
    [-1, 0],
    [-0.83, 0.027],
    [0, 0.052],
    [0.63, 0.033],
  ];
  s.surface("g#8aea41", 41, profile.length, (i, j) => {
    const width = Math.max(0.002, Math.sin((Math.PI * i) / 40));
    return point(i, 0.292 + profile[j][0] * width * 0.063, profile[j][1] * width);
  });
  for (const d of sides) {
    s.tube(
      d > 0 ? pine : "g#d7ff95",
      Array.from({ length: 41 }, (_, i) => point(i, 0.292 + d * 0.062 * Math.sin((i * Math.PI) / 40), 0)),
      Array.from({ length: 41 }, (_, i) => 0.002 + 0.012 * Math.sin((i * Math.PI) / 40)),
      7,
      1,
    );
    for (const i of [9, 15, 20, 24]) {
      s.tube(
        bark,
        [point(i, 0.354, 0), point(i + 2, 0.28, d * 0.058), point(i + 3, 0.221, 0)],
        [0.021, 0.017, 0.001],
        8,
        3,
      );
    }
    s.tube(
      copper,
      [
        [-0.072, 0.541, d * 0.008],
        [-0.259, 0.65, d * 0.042],
        [-0.235, 0.789, d * 0.043],
        [-0.158, 0.747, d * 0.054],
        [-0.203, 0.701, d * 0.05],
      ],
      [0.03, 0.024, 0.022, 0.018, 0.002],
      9,
      4,
    );
  }
  s.orb("g#dbffab", point(40, 0.292, 0), [0.026, 0.026, 0.026]);
  s.finish().rotation.set(-0.12, -0.26, -0.24);
}
