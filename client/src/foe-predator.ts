import { type Mesh, TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { movement, ramp } from "./foe-stride";

const sides = [-1, 1];
const ink = "#151221",
  ivory = "#f1dfc2",
  gold = "m#d5a860",
  steel = "m#383c57";
function finish(s: Sculpt, x: number, y: number, z: number) {
  const node = s.finish();
  node.position.set(x, y, z);
  return node;
}

// A wing has a muscular upper span and a long, lighter wrist. Each membrane
// is a bowed, scalloped sail between adjacent digits. Its rim is closed
// around a thin section so the wing can be seen from above and below.
function pinion(parent: TransformNode, s: number, base: string, dark: string, lit: string) {
  const upper = new Sculpt(parent, "wing" + s);
  upper.tube(
    dark,
    [
      [0, 0, 0],
      [s * 0.288, 0.318, 0.156],
      [s * 0.53, 0.46, 0.046],
      [s * 0.721, 0.61, -0.153],
    ],
    [0.142, 0.133, 0.085, 0.081],
    11,
    3,
  );
  upper.tube(
    base,
    [
      [0, 0, 0],
      [s * 0.229, 0.282, 0.15],
      [s * 0.372, 0.208, 0.387],
      [s * 0.42, -0.094, 0.584],
    ],
    [0.105, 0.141, 0.099, 0.009],
    8,
    3,
  );
  upper.tube(
    lit,
    [
      [s * 0.069, 0.148, 0.014],
      [s * 0.288, 0.377, 0.039],
      [s * 0.51, 0.478, -0.047],
      [s * 0.721, 0.607, -0.206],
    ],
    [0.008, 0.032, 0.016, 0.005],
  );
  for (let j = 0; j < 3; j++)
    upper.tube(
      "#8176c7",
      [
        [s * (0.312 + j * 0.11), 0.319 + j * 0.091, 0.087 - j * 0.027],
        [s * (0.47 + j * 0.1), 0.408 + j * 0.102, 0.222 - j * 0.053],
      ],
      [0.067, 0.002],
      6,
      1,
    );
  const shoulder = finish(upper, s * 0.212, 0.282, -0.129);
  const fin = new Sculpt(shoulder, "span");
  fin.tube(
    ivory,
    [
      [0, 0, 0],
      [s * 0.011, 0.141, -0.043],
      [s * 0.153, 0.222, -0.166],
    ],
    [0.091, 0.066, 0.002],
  );
  const tips: Point[] = [
    [1.73, -0.37, 0.543],
    [1.37, -0.575, 0.853],
    [0.98, -0.753, 1.176],
    [0.492, -0.813, 1.307],
    [0.078, -0.752, 1.224],
    [-0.385, -0.653, 0.882],
  ];
  function ray(index: number, t: number): Point {
    const [x, y, z] = tips[index],
      arch = Math.sin(Math.PI * t);
    return [s * (x * t + 0.097 * arch), y * t + (0.342 - 0.064 * index) * arch, z * t - 0.149 * arch];
  }
  for (let i = 0; i < tips.length; i++) {
    const line: Point[] = [];
    for (let k = 0; k < 8; k++) line.push(ray(i, k / 7));
    fin.tube(
      i === 0 ? dark : base,
      line,
      i === 0
        ? [0.102, 0.1, 0.082, 0.07, 0.058, 0.046, 0.026, 0.002]
        : [0.06, 0.049, 0.043, 0.037, 0.029, 0.022, 0.015, 0.001],
      7,
      1,
    );
    fin.tube(
      i === 0 ? lit : "#917cc9",
      line.map(([x, y, z]) => [x, y + (i === 0 ? 0.092 : 0.043) * (1 - Math.abs(x) * 0.41), z - 0.013] as Point),
      [0.014, 0.026, 0.023, 0.021, 0.017, 0.013, 0.01, 0.001],
      6,
      1,
    );
    if (i === tips.length - 1) break;
    const strand = (t: number, u: number, thickness: number): Point => {
      const arc = Math.sin(u * Math.PI);
      const d = t * (1 - 0.228 * arc * t * t * t);
      const a = ray(i, d),
        b = ray(i + 1, d);
      return [
        a[0] + u * (b[0] - a[0]),
        a[1] + u * (b[1] - a[1]) + 0.058 * arc * Math.sin(t * Math.PI) + thickness,
        a[2] + u * (b[2] - a[2]),
      ];
    };
    fin.surface(i % 2 ? "#563b92" : "#49388a", 9, 10, (k, j) =>
      strand(k / 8, j < 5 ? j / 4 : (9 - j) / 4, j < 5 ? 0.005 : -0.005),
    );
    fin.detailOnly(() => {
      const border: Point[] = [];
      for (let j = 0; j < 9; j++) border.push(strand(0.984, j / 8, 0.007));
      fin.tube("#9682cf", border, 0.014, 5, 1);
      for (const u of [0.25, 0.5, 0.75]) {
        const vein: Point[] = [];
        for (let k = 2; k < 8; k++) vein.push(strand(k / 8, u, 0.011));
        fin.tube("#806fb8", vein, [0.005, 0.014, 0.017, 0.013, 0.011, 0.002], 5, 1);
      }
    });
  }
  return { s, shoulder, wrist: finish(fin, s * 0.721, 0.61, -0.153) };
}

function tail(body: Mesh, dragon: boolean, base: string, dark: string, lit: string) {
  const bones: Mesh[] = [];
  let parent = body;
  const length = dragon ? 0.457 : 0.36;
  for (let i = 0; i < 3; i++) {
    const t = new Sculpt(parent, "tail" + i);
    const r = dragon ? 0.175 - 0.041 * i : [0.103, 0.164, 0.12][i];
    t.tube(
      i === 2 && !dragon ? ink : base,
      [
        [0, 0, 0],
        [0, 0.03, 0.18],
        [0, 0, length],
      ],
      [r, dragon ? r * 0.92 : r * 1.21, i === 2 ? 0.003 : dragon ? r * 0.81 : r],
      10,
    );
    for (const s of sides) {
      t.tube(
        dragon ? "#7c69b6" : dark,
        [
          [s * 0.048, 0.02, 0.067],
          [s * r, 0.054, 0.191],
          [s * (r + 0.062), 0.107, length],
        ],
        [0.07, 0.089, 0.001],
      );
      if (dragon)
        t.tube(
          lit,
          [
            [s * 0.043, r * 0.95, 0],
            [s * 0.045, r, 0.234],
            [s * 0.019, 0.041, length],
          ],
          [0.01, 0.021, 0.004],
        );
    }
    if (i === 2 && dragon) {
      t.tube(
        steel,
        [
          [0, 0, 0.27],
          [0, 0.039, 0.461],
          [0, 0.087, 0.614],
        ],
        [0.094, 0.136, 0.003],
        6,
      );
      t.tube(
        lit,
        [
          [0, 0.047, 0.236],
          [0, 0.164, 0.45],
          [0, 0.094, 0.595],
        ],
        [0.009, 0.034, 0.002],
      );
    }
    parent = finish(t, 0, i === 0 ? 0.064 : 0, i === 0 ? 0.427 : length - 0.035);
    bones.push(parent);
  }
  return bones;
}

function skull(body: Mesh, dragon: boolean, base: string, dark: string, lit: string, accent: string) {
  const h = new Sculpt(body, "head");
  h.loft(
    base,
    [
      [-0.118, 0.188, 0.197, 0, -0.013],
      [-0.026, 0.261, 0.296],
      [0.116, 0.249, 0.244],
      [0.204, 0.171, 0.187, 0, 0.052],
      [0.248, 0.074, 0.093, 0, 0.097],
    ],
    16,
    0.76,
  );
  // Long, low bridge, sunken sockets and an independently hinged jaw.
  h.loft(
    dark,
    [
      [-0.125, 0.136, 0.246, 0, -0.316],
      [-0.042, 0.157, 0.266, 0, -0.298],
      [0.047, 0.098, 0.175, 0, -0.245],
      [0.117, 0.076, 0.114, 0, -0.167],
    ],
    14,
    0.76,
  );
  h.loft(
    ink,
    [
      [-0.113, 0.092, 0.073, 0, -0.524],
      [-0.046, 0.135, 0.077, 0, -0.519],
      [0.018, 0.079, 0.049, 0, -0.488],
    ],
    12,
    0.65,
  );
  h.plate(
    accent,
    [
      [0, 0.247],
      [0.071, 0.122],
      [0, -0.043],
      [-0.071, 0.122],
    ],
    -0.24,
    0.069,
  );
  const j = new Sculpt(body, "lower-jaw");
  j.loft(
    dark,
    [
      [-0.138, 0.102, 0.136, 0, -0.232],
      [-0.108, 0.133, 0.204, 0, -0.205],
      [-0.049, 0.127, 0.237, 0, -0.214],
    ],
    12,
    0.79,
  );
  j.loft(
    "#66202e",
    [
      [-0.057, 0.115, 0.213, 0, -0.216],
      [-0.03, 0.099, 0.203, 0, -0.23],
    ],
    12,
    0.73,
  );
  for (const s of sides) {
    h.tube(
      dragon ? base : accent,
      [
        [s * 0.152, 0.08, -0.107],
        [s * 0.236, 0.244, 0.065],
        [s * 0.284, 0.408, 0.207],
      ],
      [0.112, 0.079, 0.001],
    );
    h.tube(
      ink,
      [
        [s * 0.169, 0.127, -0.088],
        [s * 0.227, 0.254, 0.006],
        [s * 0.269, 0.388, 0.166],
      ],
      [0.066, 0.042, 0.001],
    );
    if (dragon)
      for (let i = 0; i < 2; i++) {
        const offset = i * 0.16;
        h.tube(
          steel,
          [
            [s * 0.152, 0.147 - offset, 0.064],
            [s * 0.264, 0.271 - offset, 0.222],
            [s * (0.318 + i * 0.123), 0.447 - offset, 0.47],
            [s * (0.392 + i * 0.102), 0.666 - 2 * offset, 0.627],
          ],
          [0.142, 0.106, 0.064, 0.002],
          9,
          3,
        );
        h.tube(
          ivory,
          [
            [s * (0.319 + i * 0.121), 0.439 - offset, 0.461],
            [s * (0.392 + i * 0.102), 0.67 - 2 * offset, 0.632],
          ],
          [0.067, 0.002],
        );
        h.tube(
          gold,
          [
            [s * 0.254, 0.269 - offset, 0.215],
            [s * 0.282, 0.312 - offset, 0.264],
          ],
          0.106,
        );
      }
    for (let k = 0; k < 4; k++) {
      const y = 0.141 - k * 0.072;
      h.tube(
        k % 2 ? dark : base,
        [
          [s * 0.156, y, -0.124],
          [s * 0.271, y, 0.002],
          [s * (0.423 - k * 0.013), y + 0.113 - k * 0.069, 0.256],
        ],
        [0.071, 0.092, 0.003],
        7,
      );
      h.tube(
        k % 2 ? base : accent,
        [
          [s * 0.232, y, -0.113],
          [s * 0.311, y - 0.014, -0.023],
          [s * (0.424 - k * 0.013), y + 0.112 - k * 0.067, 0.253],
        ],
        [0.008, 0.024, 0.002],
        6,
        1,
      );
    }
    h.tube(
      ink,
      [
        [s * 0.057, 0.019, -0.295],
        [s * 0.152, 0.057, -0.245],
        [s * 0.261, 0.138, -0.186],
      ],
      [0.02, 0.067, 0.002],
    );
    h.tube(
      lit,
      [
        [s * 0.067, 0.018, -0.328],
        [s * 0.137, 0.05, -0.301],
        [s * 0.23, 0.111, -0.221],
      ],
      [0.006, 0.026, 0.002],
    );
    h.tube(
      accent,
      [
        [s * 0.029, 0.032, -0.363],
        [s * 0.139, 0.117, -0.275],
        [s * 0.271, 0.196, -0.139],
        [s * 0.328, 0.226, 0.139],
      ],
      [0.018, 0.046, 0.064, 0.002],
    );
    h.tube(
      base,
      [
        [s * 0.107, -0.039, -0.25],
        [s * 0.131, -0.057, -0.388],
        [s * 0.097, -0.093, -0.54],
      ],
      [0.108, 0.081, 0.033],
    );
    h.orb(dragon ? lit : ink, [s * 0.077, -0.043, -0.58], [0.031, 0.017, 0.017]);
    for (let i = 0; i < 6; i++) {
      const z = -0.508 + i * 0.057,
        x = s * (0.096 + Math.sin(i * 0.62) * 0.052);
      h.tube(
        ivory,
        [
          [x, -0.096, z],
          [x, -0.139, z],
          [x * 0.91, i === 1 ? -0.243 : -0.178, z + 0.02],
        ],
        [0.024, 0.019, 0.001],
        5,
        1,
      );
      j.tube(
        ivory,
        [
          [x * 0.88, -0.062, z + 0.123],
          [x * 0.82, i === 1 ? 0.06 : 0.01, z + 0.139],
        ],
        [0.018, 0.002],
        5,
        1,
      );
    }
  }
  const head = finish(h, 0, dragon ? 0.468 : 0.226, -0.694);
  const jaw = finish(j, 0, -0.095, -0.098);
  jaw.parent = head;
  return { head, jaw };
}

export function buildPredator(
  root: TransformNode,
  size: number,
  kind: string,
  base: string,
  dark: string,
  lit: string,
  elite: boolean,
) {
  const dragon = kind === "storm_drake",
    accent = dragon ? "#ac9ae6" : "#ed782e",
    hip = dragon ? 0.719 : 0.538;
  const b = new Sculpt(root, "body");
  b.loft(
    dark,
    [
      [-0.234, 0.163, 0.362],
      [-0.087, 0.269, 0.608],
      [0.048, 0.309, 0.638],
      [0.204, 0.264, 0.571],
      [0.321, 0.152, 0.39, 0, -0.096],
    ],
    17,
  );
  b.tube(
    base,
    [
      [0, 0.049, -0.224],
      [0, 0.185, -0.415],
      [0, dragon ? 0.394 : 0.258, -0.591],
      [0, dragon ? 0.459 : 0.239, -0.701],
    ],
    [0.298, 0.293, 0.224, 0.168],
    14,
    3,
  );
  for (const s of sides) {
    for (let k = 0; k < 6; k++) {
      const z = -0.441 + k * 0.155;
      b.tube(
        k % 2 ? dark : base,
        [
          [s * 0.106, 0.171, z],
          [s * 0.237, 0.047, z + 0.05],
          [s * 0.193, -0.192, z + 0.121],
        ],
        [0.11, 0.117, 0.013],
      );
      b.detailOnly(() =>
        b.tube(
          dragon ? "#9882d9" : "#ab5933",
          [
            [s * 0.211, 0.216, z],
            [s * 0.334, 0.093, z + 0.041],
            [s * 0.273, -0.105, z + 0.091],
          ],
          [0.01, 0.021, 0.002],
        ),
      );
    }
    for (let k = 0; k < 4; k++) {
      const y = 0.287 - 0.091 * k;
      b.tube(
        k % 2 ? dark : base,
        [
          [s * 0.069, y, -0.491],
          [s * 0.24, y + 0.095, -0.392],
          [s * 0.406, y + 0.18 - k * 0.112, -0.042],
        ],
        [0.126, 0.121, 0.002],
        8,
      );
      b.tube(
        k === 1 ? lit : accent,
        [
          [s * 0.141, y, -0.551],
          [s * 0.329, y + 0.117, -0.369],
          [s * 0.4, y + 0.18 - k * 0.112, -0.042],
        ],
        [0.011, 0.033, 0.002],
        6,
      );
    }
    if (elite || dragon) {
      b.loft(
        steel,
        [
          [0.038, 0.144, 0.186, s * 0.252, -0.263],
          [0.139, 0.182, 0.232, s * 0.241, -0.269],
          [0.266, 0.128, 0.144, s * 0.201, -0.243],
        ],
        12,
        0.72,
      );
      b.loft(
        gold,
        [
          [0.068, 0.16, 0.212, s * 0.255, -0.264],
          [0.107, 0.194, 0.226, s * 0.253, -0.27],
        ],
        12,
        0.72,
      );
    }
  }
  for (let j = 0; j < 8; j++) {
    const t = j / 7,
      z = -0.508 + t * 0.981,
      y = 0.258 + 0.124 * (1 - t);
    b.tube(
      j % 3 ? accent : lit,
      [
        [0, y - 0.097, z],
        [0, y + 0.031, z + 0.038],
        [0, y + 0.207 - 0.169 * t, z + 0.196],
      ],
      [0.088, 0.06, 0.003],
      7,
    );
  }
  const body = finish(b, 0, hip * size, 0);
  body.scaling.setAll(size);
  const { head, jaw } = skull(body, dragon, base, dark, lit, accent),
    lash = tail(body, dragon, base, dark, lit);
  const wings = dragon ? sides.map((s) => pinion(body, s, base, dark, lit)) : [];
  if (dragon) root.metadata.wings = wings.map((w) => w.shoulder);
  root.metadata.articulated = true;
  movement(root, size, kind, hip, base, dark, (time, phase, run, bob, c) => {
    const air = c.airborne,
      beat = time * 5.72,
      step = Math.sin(phase) * run,
      stun = +c.stunned;
    const a = stun || c.casting ? -1 : c.swing,
      p = stun || a >= 0 ? -1 : c.release;
    const pre = ramp(a, 0, 0.234) * (1 - ramp(a, 0.237, 0.4));
    const hold = c.casting && !stun ? ramp(c.cast, 0, 0.866) : p >= 0 ? 1 - ramp(p, 0, 0.18) : 0;
    const strike = ramp(a, 0.222, 0.421) * (1 - ramp(a, 0.482, 1)) + ramp(p, 0, 0.195) * (1 - ramp(p, 0.349, 1));
    const snap = ramp(a, 0.322, 0.437) * (1 - ramp(a, 0.548, 0.884));
    const draw = hold + pre;
    body.rotation.set(
      draw * 0.138 - strike * 0.206 - stun * 0.28 + air * 0.084 * Math.cos(beat),
      step * 0.09 - c.side * 0.188 * pre,
      0.056 * step + 0.078 * air * Math.cos(beat * 0.41),
    );
    body.position.set(
      step * 0.046,
      size * (hip + bob - 0.057 * pre + 0.046 * hold - 0.041 * strike),
      size * (0.117 * draw - 0.167 * strike),
    );
    head.position.set(
      0,
      (dragon ? 0.457 : 0.243) + 0.043 * Math.sin(time * 3.1) + 0.031 * step + 0.116 * draw,
      -0.686 + 0.072 * draw - 0.132 * strike,
    );
    head.rotation.set(
      0.249 * draw - 0.114 * strike - 0.021 * step - 0.061 + 0.057 * Math.sin(time * 2.7),
      0.079 * Math.sin(time * 1.72) - step * 0.109,
      -0.096 * c.side * pre,
    );
    jaw.rotation.x =
      -0.072 -
      0.032 * Math.sin(time * 2.61) -
      0.466 * draw -
      0.485 * ramp(p, 0, 0.22) * (1 - ramp(p, 0.32, 0.88)) -
      0.181 * run +
      0.068 * snap;
    for (let i = 0; i < lash.length; i++) {
      lash[i].rotation.y = 0.386 * Math.sin(time * 3.35 - i * 0.582) + 0.139 * step - 0.33 * draw + 0.29 * strike;
      lash[i].rotation.x = -0.179 + 0.123 * Math.sin(time * 2.713 - i * 0.715) + 0.37 * air;
    }
    for (const { s, shoulder, wrist } of wings) {
      // A downstroke carries the whole arm. The wrist follows it later,
      // folding up on recovery to reduce the projected surface.
      const flap = Math.sin(beat) + 0.213 * Math.sin(2 * beat);
      shoulder.rotation.z =
        s * (0.168 + 0.22 * draw - 0.28 * strike + 0.061 * Math.sin(time * 3.176) + air * (0.596 * flap - 0.085));
      shoulder.rotation.y = -s * (0.388 - 0.322 * air - 0.247 * draw + 0.098 * step);
      wrist.rotation.z =
        s * (0.117 + 0.061 * Math.cos(time * 2.6) + 0.209 * draw + air * (0.508 * Math.sin(beat - 1.11) - 0.147));
      wrist.rotation.y = -s * (0.401 + 0.167 * step - 0.195 * draw + air * (-0.288 + 0.234 * Math.cos(beat)));
    }
  });
}
