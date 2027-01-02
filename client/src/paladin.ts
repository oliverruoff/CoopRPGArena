import { coronet } from "./regalia";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { sides } from "./hero-head";

const gold = "m#f5a12b",
  light = "m#ffe293",
  black = "m#29232b",
  coal = "#221c24",
  red = "m#a21e18",
  silver = "m#ece2d2";
type Vertex = [number, number];

// Inlay a smaller panel into a raised, bevelled gold rim.
function inlay(s: Sculpt, points: Vertex[], z: number, color: string, depth = 0.026, scale = 0.8) {
  const x = points.reduce((a, p) => a + p[0], 0) / points.length,
    y = points.reduce((a, p) => a + p[1], 0) / points.length;
  s.plate(gold, points, z, depth);
  s.plate(
    color,
    points.map(([u, v]): Vertex => [x + (u - x) * scale, y + (v - y) * scale]),
    z + Math.sign(z) * depth * 0.51,
    0.012,
  );
}
function seal(s: Sculpt, x: number, y: number, z: number, r: number) {
  s.orb(gold, [x, y, z], [r, r, 0.024]);
  s.orb(red, [x, y, z + Math.sign(z) * 0.016], [r * 0.73, r * 0.73, 0.018]);
  s.orb(light, [x, y + 0.006, z + Math.sign(z) * 0.032], [r * 0.23, r * 0.32, 0.006]);
}

function visor(root: TransformNode) {
  const s = new Sculpt(root, "vigil-hood");
  s.loft(
    coal,
    [
      [-0.27, 0.254, 0.19, 0, 0.035],
      [-0.2, 0.26, 0.23, 0, 0.03],
      [-0.02, 0.224, 0.233, 0, 0.019],
      [0.143, 0.197, 0.208, 0, 0.015],
      [0.22, 0.146, 0.159, 0, 0.016],
      [0.283, 0.072, 0.088, 0, 0.045],
      [0.372, 0.003, 0.008, 0, 0.08],
    ],
    32,
    0.84,
  );
  const opening: Vertex[] = [
    [0, 0.243],
    [0.136, 0.125],
    [0.189, -0.011],
    [0.191, -0.151],
    [0, -0.268],
    [-0.191, -0.151],
    [-0.189, -0.011],
    [-0.136, 0.125],
  ];
  s.plate("#100e19", opening, -0.191, 0.062);
  for (const d of sides) {
    const seam: Point[] = [
      [0, 0.243, -0.206],
      [d * 0.13, 0.128, -0.217],
      [d * 0.192, -0.006, -0.221],
      [d * 0.2, -0.155, -0.211],
      [d * 0.24, -0.26, -0.127],
    ];
    s.tube("#372c30", seam, [0.026, 0.034, 0.033, 0.031, 0.038], 12, 4);
    s.tube(
      gold,
      seam.map(([x, y, z]): Point => [x, y, z - 0.03]),
      [0.013, 0.014, 0.011, 0.01, 0.006],
      10,
      4,
    );
    s.plate(
      black,
      [
        [d * 0.035, -0.054],
        [d * 0.148, -0.025],
        [d * 0.145, -0.132],
        [d * 0.035, -0.212],
      ],
      -0.229,
      0.024,
    );
    s.tube(
      gold,
      [
        [0, -0.237, -0.251],
        [d * 0.138, -0.139, -0.246],
        [d * 0.158, -0.064, -0.237],
      ],
      [0.012, 0.007, 0.003],
    );
    s.tube(
      red,
      [
        [0, -0.04, -0.246],
        [d * 0.104, -0.03, -0.246],
        [d * 0.158, -0.005, -0.236],
      ],
      [0.032, 0.023, 0.002],
    );
    s.orb("g#729cff", [d * 0.087, 0.006, -0.25], [0.068, 0.029, 0.012], [0, 0, d * 0.21]);
    s.orb("g#f1ffff", [d * 0.084, 0.007, -0.262], [0.057, 0.018, 0.009], [0, 0, d * 0.21]);
    s.tube(
      "#413437",
      [
        [0, 0.346, 0.075],
        [d * 0.134, 0.206, 0.098],
        [d * 0.216, -0.064, 0.108],
        [d * 0.245, -0.236, 0.11],
      ],
      [0.002, 0.013, 0.024, 0.002],
      10,
      4,
    );
  }
  s.plate(
    red,
    [
      [0, 0.202],
      [0.036, 0.138],
      [0.029, -0.19],
      [0, -0.24],
      [-0.029, -0.19],
      [-0.036, 0.138],
    ],
    -0.247,
    0.029,
  );
  s.tube(
    gold,
    [
      [0, 0.209, -0.262],
      [0, 0.044, -0.277],
      [0, -0.19, -0.269],
      [0, -0.248, -0.247],
    ],
    [0.002, 0.013, 0.014, 0.002],
  );
  coronet(s, "paladin");
  s.finish();
}

export function paladinArmor(upper: TransformNode, neck: TransformNode) {
  visor(neck);
  const s = new Sculpt(upper, "body");
  s.loft(
    black,
    [
      [0.74, 0.244, 0.173],
      [0.91, 0.222, 0.154],
      [1.04, 0.245, 0.173],
      [1.2, 0.316, 0.207],
      [1.31, 0.332, 0.181],
      [1.39, 0.214, 0.14],
      [1.45, 0.154, 0.13],
    ],
    30,
    0.79,
  );
  s.loft(
    coal,
    [
      [0.76, 0.273, 0.197],
      [0.895, 0.265, 0.194],
    ],
    24,
  );
  for (const y of [0.767, 0.84, 0.9])
    s.loft(
      gold,
      [
        [y - 0.012, 0.273, 0.2],
        [y + 0.012, 0.274, 0.201],
      ],
      24,
    );
  for (const f of sides) {
    s.tube(
      gold,
      [
        [0, 0.85, f * 0.21],
        [0, 1.08, f * 0.193],
        [0, 1.32, f * 0.208],
      ],
      [0.045, 0.032, 0.047],
      12,
    );
    inlay(
      s,
      [
        [0, 1.38],
        [0.13, 1.31],
        [0.096, 1.177],
        [0, 1.074],
        [-0.096, 1.177],
        [-0.13, 1.31],
      ],
      f * 0.218,
      f < 0 ? silver : red,
    );
    seal(s, 0, 0.836, f * 0.209, 0.061);
    for (const d of sides) {
      const x = d * 0.159;
      inlay(
        s,
        [
          [x - 0.034, 1.286],
          [x + 0.034, 1.286],
          [x + 0.029, 1.075],
          [x, 1.02],
          [x - 0.029, 1.075],
        ],
        f * 0.188,
        silver,
      );
      seal(s, x, 1.295, f * 0.198, 0.044);
      s.tube(
        gold,
        [
          [d * 0.24, 1.334, f * 0.126],
          [d * 0.115, 1.36, f * 0.181],
          [0, 1.329, f * 0.215],
        ],
        [0.021, 0.017, 0.024],
      );
      seal(s, d * 0.107, 1.015, f * 0.165, 0.043);
    }
  }
  s.finish();
}

export function pauldron(s: Sculpt, d: number, relic?: string) {
  const outline: Vertex[] = [
    [-0.12, -0.082],
    [-0.12, 0.104],
    [0.018, 0.289],
    [0.112, 0.229],
    [0.368, -0.076],
    [0.319, -0.121],
    [0.037, -0.126],
  ];
  const mirror = (points: Vertex[]) => points.map(([x, y]): Vertex => [x * d, y]);
  s.plate(black, mirror(outline), 0, 0.41, 0.054);
  for (const f of sides) {
    const z = f * 0.207;
    inlay(s, mirror(outline), z, black, 0.029, 0.9);
    s.tube(
      red,
      [
        [d * -0.071, -0.125, z],
        [d * 0.128, -0.137, z],
        [d * 0.32, -0.117, z],
      ],
      [0.017, 0.02, 0.014],
    );
    s.tube(
      gold,
      [
        [d * 0.014, 0.272, z],
        [d * 0.113, 0.151, z],
        [d * 0.349, -0.065, z],
      ],
      [0.016, 0.046, 0.026],
      12,
    );
    s.tube(
      light,
      [
        [d * 0.035, 0.261, z * 1.14],
        [d * 0.12, 0.164, z * 1.2],
        [d * 0.317, -0.036, z * 1.15],
      ],
      [0.004, 0.012, 0.002],
    );
    const x = d * 0.012;
    inlay(
      s,
      mirror([
        [0.012, 0.136],
        [0.116, 0.014],
        [0.012, -0.115],
        [-0.091, 0.014],
      ]),
      f * 0.252,
      relic ? "g" + relic : red,
      0.032,
    );
    const t = f * 0.277;
    s.tube(
      light,
      [
        [x, -0.052, t],
        [x, 0.078, t],
      ],
      0.006,
    );
    s.tube(
      light,
      [
        [x - 0.045, 0.033, t],
        [x + 0.045, 0.033, t],
      ],
      0.005,
    );
    for (const side of sides) {
      const a = x + side * 0.037;
      s.tube(
        gold,
        [
          [a - 0.019, -0.008, t],
          [a, 0.033, t],
          [a + 0.019, -0.008, t],
        ],
        0.003,
      );
      s.orb(light, [a, -0.009, t], [0.022, 0.009, 0.005]);
    }
  }
  for (const f of sides)
    s.tube(
      gold,
      [
        [d * 0.067, 0.269, f * 0.176],
        [d * 0.313, -0.014, f * 0.176],
      ],
      0.028,
    );
  s.tube(
    gold,
    [
      [d * 0.066, 0.267, -0.19],
      [d * 0.066, 0.267, 0.19],
    ],
    0.023,
  );
}

export function vestments(root: TransformNode) {
  const s = new Sculpt(root, "vestments");
  s.loft(
    "#811820",
    [
      [0.104, 0.366, 0.291],
      [0.18, 0.363, 0.29],
      [0.47, 0.312, 0.238],
      [0.765, 0.267, 0.198],
      [0.818, 0.235, 0.175],
    ],
    32,
    0.88,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      x = Math.sin(a),
      z = Math.cos(a);
    const p = (y: number, w: number, h: number): Point => [x * w, y, z * h];
    s.tube(
      i % 2 ? gold : coal,
      [p(0.19, 0.37, 0.295), p(0.465, 0.326, 0.25), p(0.74, 0.276, 0.207)],
      [0.009, 0.007, 0.004],
      6,
    );
    // Hammered silver scales follow the elliptical hem, with a rivet at each peak.
    const corners = [
      [-0.17, 0.104],
      [0.17, 0.104],
      [0.17, 0.222],
      [0, 0.263],
      [-0.17, 0.222],
    ];
    s.surface(silver, 4, corners.length, (row, j) => {
      const [offset, height] = corners[j];
      const bevel = row === 0 || row === 3 ? 0.94 : 1;
      const angle = a + offset * bevel;
      const rise = 0.18 + (height - 0.18) * bevel;
      const depth = [0, 0.003, 0.012, 0.014][row] - (rise - 0.18) * 0.09;
      return [Math.sin(angle) * (0.371 + depth), rise, Math.cos(angle) * (0.297 + depth)];
    });
    s.surface(silver, 2, corners.length, (row, j) => {
      const [offset, height] = corners[j];
      // Keep a tiny inner ring so the center vertices have a defined normal.
      const scale = row ? 0.94 : 0.001;
      const rise = 0.18 + (height - 0.18) * scale;
      const angle = a + offset * scale;
      const depth = 0.014 - (rise - 0.18) * 0.09;
      return [Math.sin(angle) * (0.371 + depth), rise, Math.cos(angle) * (0.297 + depth)];
    });
    if (i % 2) {
      const hem = (offset: number, y: number): Point => [
        Math.sin(a + offset) * (0.358 - (y - 0.26) * 0.18),
        y,
        Math.cos(a + offset) * (0.29 - (y - 0.26) * 0.17),
      ];
      s.tube(gold, [hem(0, 0.255), hem(0.09, 0.316), hem(0, 0.416), hem(-0.09, 0.316), hem(0, 0.255)], 0.006, 6, 1);
    }
    s.orb(black, p(0.213, 0.384, 0.311), [0.011, 0.012, 0.01], undefined, 8);
  }
  for (const d of sides) {
    s.tube(
      coal,
      [
        [d * 0.242, 0.752, 0],
        [d * 0.261, 0.531, 0],
        [d * 0.304, 0.269, 0],
      ],
      [0.111, 0.108, 0.015],
      16,
      4,
    );
    for (const f of sides) {
      const x = d * 0.184;
      inlay(
        s,
        [
          [x - 0.043, 0.764],
          [x + 0.043, 0.764],
          [x + 0.039, 0.473],
          [x, 0.403],
          [x - 0.04, 0.473],
        ],
        f * 0.212,
        silver,
      );
      seal(s, x, 0.751, f * 0.224, 0.044);
    }
  }
  for (const f of sides) {
    inlay(
      s,
      [
        [-0.119, 0.783],
        [0.119, 0.783],
        [0.095, 0.478],
        [0, 0.207],
        [-0.095, 0.478],
      ],
      f * 0.264,
      black,
    );
    inlay(
      s,
      [
        [-0.099, 0.768],
        [0.099, 0.768],
        [0.087, 0.488],
        [0, 0.312],
        [-0.087, 0.488],
      ],
      f * 0.285,
      f < 0 ? "m#e17b14" : red,
    );
    for (const d of sides)
      s.tube(
        light,
        [
          [0, 0.392, f * 0.304],
          [d * 0.058, 0.543, f * 0.304],
          [d * 0.076, 0.719, f * 0.304],
        ],
        [0.003, 0.009, 0.005],
      );
  }
  s.finish();
}
