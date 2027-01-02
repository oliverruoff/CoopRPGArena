import { coronet } from "./regalia";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { sides, jewel, pale } from "./hero-head";

const ivory = "#fff8eb",
  sky = "#568fba",
  steel = "m#5c6e8d",
  navy = "#22223b",
  gold = "m#edd07a",
  moon = "m#c8dcf5",
  aqua = "g#22e2df";
type XY = [number, number];

// Raised enamel with a gold lip on both front and rear faces.
function panel(s: Sculpt, outline: XY[], z: number, paint: string) {
  const x = outline.reduce((v, p) => v + p[0], 0) / outline.length;
  const y = outline.reduce((v, p) => v + p[1], 0) / outline.length;
  s.plate(gold, outline, z, 0.027);
  s.plate(
    paint,
    outline.map(([u, v]): XY => [x + (u - x) * 0.82, y + (v - y) * 0.82]),
    z + Math.sign(z) * 0.017,
    0.014,
  );
}

function feather(s: Sculpt, base: Point, tip: Point, width: number) {
  const [x, y, z] = base,
    dx = tip[0] - x,
    dy = tip[1] - y,
    dz = tip[2] - z;
  const mid: Point = [x + dx * 0.53, y + dy * 0.53 - 0.017, z + dz * 0.53];
  s.tube(gold, [base, mid, tip], [width * 0.36, width, 0.001], 8, 3);
  const shift = Math.sign(z) * width;
  s.tube(pale, [[x, y, z + shift * 0.38], [mid[0], mid[1], mid[2] + shift * 0.94], tip], [0.003, 0.009, 0.001], 6, 3);
}

function mask(neck: TransformNode) {
  const s = new Sculpt(neck, "oracle-mask");
  s.loft(
    ivory,
    [
      [-0.26, 0.256, 0.19, 0, 0.032],
      [-0.182, 0.27, 0.214, 0, 0.035],
      [0.008, 0.204, 0.221, 0, 0.014],
      [0.158, 0.183, 0.194, 0, 0.006],
      [0.233, 0.111, 0.139],
      [0.283, 0.004, 0.015],
    ],
    32,
    0.82,
  );
  panel(
    s,
    [
      [0, 0.165],
      [0.16, 0.071],
      [0.15, -0.132],
      [0, -0.238],
      [-0.15, -0.132],
      [-0.16, 0.071],
    ],
    -0.208,
    navy,
  );
  for (const d of sides) {
    const path: Point[] = [
      [0, 0.171, -0.221],
      [d * 0.151, 0.07, -0.224],
      [d * 0.157, -0.109, -0.217],
      [d * 0.211, -0.186, -0.154],
      [d * 0.222, -0.248, -0.111],
    ];
    s.tube(ivory, path, [0.023, 0.039, 0.037, 0.048, 0.037], 14, 4);
    s.tube(
      gold,
      path.map(([x, y, z]): Point => [x, y, z - 0.036]),
      [0.018, 0.016, 0.012, 0.014, 0.006],
      10,
      4,
    );
    // Opposing silver and gunmetal cheeks frame the split visor.
    const facet = (points: XY[]) => points.map(([x, y]): XY => [x * d, y]);
    s.plate(
      d < 0 ? moon : "m#455578",
      facet([
        [0.004, 0.012],
        [0.074, -0.047],
        [0.13, -0.023],
        [0.108, -0.113],
        [0.006, -0.193],
      ]),
      -0.242,
      0.027,
    );
    s.plate(
      d < 0 ? steel : moon,
      facet([
        [0, 0.113],
        [0.115, 0.06],
        [0.134, 0.024],
        [0.072, 0.048],
        [0, 0.012],
      ]),
      -0.252,
      0.021,
    );
    s.tube(
      d < 0 ? "g#fffae4" : "g#45d6ff",
      [
        [d * 0.022, -0.007, -0.257],
        [d * 0.081, 0.014, -0.26],
        [d * 0.121, 0.014, -0.256],
      ],
      [0.003, 0.014, 0.001],
      10,
      3,
    );
    s.tube(
      pale,
      [
        [0, 0.027, -0.27],
        [d * 0.068, 0.067, -0.265],
        [d * 0.122, 0.047, -0.259],
      ],
      [0.012, 0.01, 0.001],
    );
    for (const f of sides) {
      feather(s, [d * 0.074, 0.154, f * 0.148], [d * 0.166, 0.306, f * 0.045], 0.041);
      feather(s, [d * 0.151, 0.062, f * 0.121], [d * 0.217, 0.209, f * 0.024], 0.03);
      s.tube(
        gold,
        [
          [0, -0.228, f * 0.263],
          [d * 0.16, -0.163, f * 0.203],
          [d * 0.24, -0.126, f * 0.103],
        ],
        [0.021, 0.015, 0.006],
      );
    }
    s.tube(
      gold,
      [
        [0, 0.083, 0.234],
        [d * 0.132, 0.135, 0.173],
        [d * 0.209, 0.237, 0.065],
      ],
      [0.012, 0.025, 0.001],
    );
    s.tube(
      moon,
      [
        [0, -0.153, 0.258],
        [d * 0.146, -0.1, 0.207],
        [d * 0.214, 0.028, 0.074],
      ],
      [0.01, 0.021, 0.001],
      10,
      4,
    );
    s.tube(
      gold,
      [
        [0, -0.184, 0.259],
        [d * 0.143, -0.129, 0.224],
        [d * 0.246, -0.059, 0.063],
      ],
      [0.014, 0.016, 0.001],
      10,
      4,
    );
    s.tube(
      steel,
      [
        [d * 0.068, 0.2, 0.16],
        [d * 0.131, 0.046, 0.2],
        [d * 0.157, -0.119, 0.201],
      ],
      [0.001, 0.007, 0.002],
      8,
      3,
    );
  }
  panel(
    s,
    [
      [0, 0.079],
      [0.054, 0.006],
      [0, -0.117],
      [-0.054, 0.006],
    ],
    0.245,
    aqua,
  );
  s.plate(
    moon,
    [
      [0, 0.035],
      [0.028, -0.078],
      [0, -0.1],
      [-0.028, -0.078],
    ],
    -0.27,
    0.045,
  );
  s.tube(
    navy,
    [
      [0, -0.095, -0.265],
      [0, -0.19, -0.253],
    ],
    [0.014, 0.002],
  );
  jewel(s, 0, 0.157, -0.245, 0.055, aqua);
  panel(
    s,
    [
      [0, 0.279],
      [0.066, 0.194],
      [0, 0.075],
      [-0.066, 0.194],
    ],
    0.186,
    sky,
  );
  coronet(s, "priest");
  s.finish();
}

export function priestArmor(upper: TransformNode, neck: TransformNode) {
  mask(neck);
  const s = new Sculpt(upper, "body");
  s.loft(
    "#386989",
    [
      [0.731, 0.25, 0.195],
      [0.905, 0.186, 0.148],
      [1.046, 0.204, 0.161],
      [1.224, 0.286, 0.193],
      [1.324, 0.286, 0.166],
      [1.412, 0.144, 0.125],
    ],
    32,
    0.86,
  );
  s.loft(
    ivory,
    [
      [0.775, 0.251, 0.193],
      [0.86, 0.225, 0.178],
      [0.927, 0.217, 0.167],
    ],
    24,
  );
  for (const y of [0.772, 0.916])
    s.loft(
      gold,
      [
        [y - 0.012, 0.24, 0.188],
        [y + 0.008, 0.234, 0.186],
      ],
      24,
    );
  for (const f of sides) {
    panel(
      s,
      [
        [0, 1.3],
        [0.159, 1.187],
        [0.093, 1.003],
        [0, 0.938],
        [-0.093, 1.003],
        [-0.159, 1.187],
      ],
      f * 0.172,
      ivory,
    );
    for (const d of sides) {
      const xy = (points: XY[]) => points.map(([x, y]): XY => [x * d, y]);
      panel(
        s,
        xy([
          [0, 1.323],
          [0.25, 1.383],
          [0.24, 1.157],
          [0.11, 1.071],
          [0, 1.14],
        ]),
        f * 0.198,
        ivory,
      );
      s.tube(
        steel,
        [
          [0, 1.181, f * 0.223],
          [d * 0.111, 1.117, f * 0.221],
          [d * 0.217, 1.176, f * 0.224],
        ],
        [0.018, 0.024, 0.01],
      );
      s.tube(
        gold,
        [
          [0, 1.304, f * 0.226],
          [d * 0.207, 1.386, f * 0.174],
          [d * 0.274, 1.422, f * 0.047],
        ],
        [0.024, 0.029, 0.009],
      );
      s.plate(
        sky,
        xy([
          [0.19, 1.243],
          [0.288, 1.264],
          [0.27, 1.009],
          [0.199, 1.054],
        ]),
        f * 0.186,
        0.02,
      );
    }
    panel(
      s,
      [
        [0, 1.249],
        [0.039, 1.167],
        [0, 1.09],
        [-0.039, 1.167],
      ],
      f * 0.24,
      moon,
    );
    panel(
      s,
      [
        [0, 0.921],
        [0.075, 0.842],
        [0, 0.752],
        [-0.075, 0.842],
      ],
      f * 0.202,
      aqua,
    );
  }
  s.finish();
}

export function sunMantle(s: Sculpt, d: number, relic?: string) {
  s.orb(steel, [d * 0.06, 0.047, 0], [0.222, 0.136, 0.19], undefined, 24);
  for (let i = 0; i < 3; i++) {
    const x = d * (0.012 + i * 0.055);
    s.tube(
      i === 1 ? sky : gold,
      [
        [x, -0.013, -0.179],
        [x, 0.141, -0.118],
        [x, 0.19, 0],
        [x, 0.141, 0.118],
        [x, -0.013, 0.179],
      ],
      0.028,
      10,
      4,
    );
  }
  for (const f of sides) {
    const x = -d * 0.024,
      z = f * 0.229;
    feather(s, [x, 0.039, z], [d * 0.053, 0.303, f * 0.092], 0.047);
    for (let i = 0; i < 4; i++) {
      feather(
        s,
        [x, 0.022 - i * 0.016, z],
        [d * [0.397, 0.45, 0.387, 0.301][i], [0.144, 0.017, -0.094, -0.177][i], f * (0.084 + i * 0.039)],
        0.042,
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      s.tube(
        gold,
        [
          [x, 0.018, z],
          [x + 0.154 * Math.cos(a), 0.018 + 0.154 * Math.sin(a), z],
        ],
        [0.068, 0.001],
        6,
        1,
      );
    }
    s.orb(gold, [x, 0.018, z], [0.107, 0.108, 0.042], undefined, 20);
    s.orb(d === f ? moon : navy, [x, 0.018, z + f * 0.032], [0.082, 0.082, 0.026]);
    if (d === f || relic) {
      panel(
        s,
        [
          [x, 0.087],
          [x + 0.052, 0.018],
          [x, -0.05],
          [x - 0.052, 0.018],
        ],
        f * 0.29,
        relic ? "g" + relic : ivory,
      );
    } else {
      s.orb(steel, [x, 0.029, f * 0.282], [0.061, 0.058, 0.027]);
      for (const side of sides)
        s.orb(navy, [x + side * 0.025, 0.026, f * 0.307], [0.017, 0.015, 0.008], [0, 0, side * 0.26]);
      for (const tooth of [-1, 0, 1]) s.orb(moon, [x + tooth * 0.017, -0.019, f * 0.298], [0.007, 0.019, 0.005]);
    }
  }
}

export function priestRobe(root: TransformNode) {
  const s = new Sculpt(root, "oracle-robe");
  s.loft(
    navy,
    [
      [0.093, 0.361, 0.289],
      [0.194, 0.36, 0.282],
      [0.509, 0.301, 0.238],
      [0.784, 0.249, 0.192],
    ],
    32,
    0.88,
  );
  s.loft(
    sky,
    [
      [0.51, 0.313, 0.244],
      [0.662, 0.292, 0.236],
      [0.782, 0.259, 0.214],
    ],
    32,
    0.89,
  );
  for (const y of [0.721, 0.754])
    s.loft(
      gold,
      [
        [y, 0.277, 0.228],
        [y + 0.009, 0.276, 0.229],
      ],
      28,
    );
  s.loft(
    gold,
    [
      [0.09, 0.366, 0.298],
      [0.114, 0.367, 0.297],
    ],
    32,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const point = (t: number, y: number): Point => [
      Math.sin(a + t) * (0.39 - y * 0.145),
      y,
      Math.cos(a + t) * (0.32 - y * 0.146),
    ];
    s.tube(
      steel,
      [point(-0.262, 0.193), point(0, 0.334), point(0.262, 0.193), point(0, 0.133), point(-0.262, 0.193)],
      0.017,
      6,
      1,
    );
  }
  for (const f of sides) {
    for (const d of sides) {
      const xy = (points: XY[]) => points.map(([x, y]): XY => [x * d, y]);
      panel(
        s,
        xy([
          [0, 0.723],
          [0.176, 0.566],
          [0.201, 0.387],
          [0.108, 0.244],
          [0.012, 0.385],
        ]),
        f * 0.241,
        ivory,
      );
      s.tube(
        gold,
        [
          [0, 0.739, f * 0.253],
          [d * 0.148, 0.673, f * 0.218],
          [d * 0.286, 0.568, f * 0.096],
        ],
        [0.014, 0.019, 0.004],
      );
    }
    panel(
      s,
      [
        [0, 0.773],
        [0.124, 0.628],
        [0.109, 0.472],
        [0, 0.363],
        [-0.109, 0.472],
        [-0.124, 0.628],
      ],
      f * 0.269,
      ivory,
    );
    panel(
      s,
      [
        [0, 0.427],
        [0.121, 0.296],
        [0, 0.122],
        [-0.121, 0.296],
      ],
      f * 0.286,
      moon,
    );
    panel(
      s,
      [
        [0, 0.255],
        [0.057, 0.18],
        [0, 0.105],
        [-0.057, 0.18],
      ],
      f * 0.31,
      aqua,
    );
  }
  s.finish();
}
