import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point, type Row } from "./sculpt";

// Fists are the local origins of every prop. Weapon lengths are measured from
// the grip, so the blade, fuller, guard and pommel share the same swing.
const gold = "m#e9ad4a";
const glint = "m#ffe6a1";
const bronze = "m#a75a30";
const steel = "m#7895b6";
const silver = "m#dcebf7";
const iron = "m#293349";
const wood = "#693730";
const pearl = "m#fff5d5";
const sides = [-1, 1];

function diamond(s: Sculpt, color: string, [x, y, z]: Point, w: number, h: number, depth: number) {
  s.plate(
    color,
    [
      [x, y + h],
      [x + w, y],
      [x, y - h],
      [x - w, y],
    ],
    z,
    depth,
    Math.min(w * 0.47, depth * 0.46),
  );
}

function band(s: Sculpt, color: string, y: number, radius: number, h: number) {
  s.loft(
    color,
    [
      [y - h, radius * 0.77, radius * 0.77],
      [y - h * 0.56, radius, radius],
      [y + h * 0.56, radius, radius],
      [y + h, radius * 0.77, radius * 0.77],
    ],
    12,
  );
}

function grip(s: Sculpt, color: string, trim = gold) {
  s.tube(
    color,
    [
      [0, -0.157, 0],
      [0, 0.16, 0],
    ],
    0.03,
    10,
    1,
  );
  for (const sign of sides) {
    band(s, trim, sign * 0.144, 0.046, 0.022);
    band(s, bronze, sign * 0.112, 0.035, 0.006);
  }
}

// A raised central boss, two stepped rims and relief wings project out of
// the shield. The back is dark steel and the handle connects to the fist.
function bulwark(hand: TransformNode) {
  const s = new Sculpt(hand, "shield");
  const edge: [number, number][] = [
    [0, 0.388],
    [0.118, 0.336],
    [0.263, 0.29],
    [0.312, 0.112],
    [0.281, -0.054],
    [0.209, -0.185],
    [0.114, -0.303],
    [0, -0.405],
    [-0.114, -0.303],
    [-0.209, -0.185],
    [-0.281, -0.054],
    [-0.312, 0.112],
    [-0.263, 0.29],
    [-0.118, 0.336],
  ];
  const layer = (metal: string, size: number, z: number, depth: number, bevel: number) =>
    s.plate(
      metal,
      edge.map(([x, y]) => [x * size, y * size]),
      z,
      depth,
      bevel,
    );
  s.tube(
    wood,
    [
      [0, -0.165, -0.095],
      [0, -0.125, 0],
      [0, 0.125, 0],
      [0, 0.165, -0.095],
    ],
    0.028,
  );
  layer(iron, 0.99, -0.122, 0.078, 0.026);
  layer(gold, 1, -0.16, 0.057, 0.018);
  layer(iron, 0.893, -0.182, 0.049, 0.016);
  layer("m#812639", 0.802, -0.207, 0.047, 0.016);
  s.orb("m#b52f38", [0, 0.015, -0.218], [0.202, 0.222, 0.063]);
  for (const d of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.2 - i * 0.079;
      s.tube(
        i === 0 ? glint : gold,
        [
          [d * 0.045, y - 0.104, -0.282],
          [d * 0.135, y - 0.067, -0.265],
          [d * (0.232 - i * 0.017), y, -0.234],
          [d * (0.233 - i * 0.016), y + 0.034, -0.226],
        ],
        [0.021, 0.032, 0.016, 0.001],
      );
    }
    for (const [x, y] of [
      [0.23, 0.246],
      [0.262, 0.063],
      [0.188, -0.161],
      [0.079, -0.286],
    ])
      s.orb(glint, [x * d, y, -0.203], [0.017, 0.017, 0.013], undefined, 8);
  }
  diamond(s, gold, [0, 0.007, -0.277], 0.092, 0.307, 0.046);
  diamond(s, iron, [0, 0.028, -0.304], 0.082, 0.131, 0.029);
  diamond(s, "m#e7323e", [0, 0.028, -0.329], 0.056, 0.098, 0.036);
  diamond(s, "g#ffae57", [0, 0.044, -0.35], 0.018, 0.046, 0.008);
  const shield = s.finish();
  shield.rotation.set(0.04, 0.185, -0.09);
}

function longsword(hand: TransformNode) {
  const s = new Sculpt(hand, "sword");
  grip(s, "#482233");
  s.loft(
    silver,
    [
      [0.122, 0.051, 0.035],
      [0.19, 0.084, 0.043],
      [0.261, 0.079, 0.04],
      [0.33, 0.063, 0.032],
      [0.884, 0.05, 0.024],
      [0.963, 0.042, 0.021],
      [1.122, 0.001, 0.001],
    ],
    12,
    1.86,
  );
  // Taper the fuller on both faces so it still reads during the turntable.
  for (const d of sides) {
    s.loft(
      "m#5673a3",
      [
        [0.205, 0.002, 0.001, 0, d * 0.044],
        [0.275, 0.038, 0.007, 0, d * 0.034],
        [0.79, 0.021, 0.005, 0, d * 0.022],
        [1.021, 0.001, 0.001, 0, d * 0.015],
      ],
      8,
    );
    s.tube(
      glint,
      [
        [0, 0.244, d * 0.046],
        [0, 0.364, d * 0.041],
        [0, 0.897, d * 0.027],
      ],
      [0.009, 0.006, 0.001],
      6,
    );
    s.tube(
      gold,
      [
        [0, 0.18, 0],
        [d * 0.092, 0.147, 0],
        [d * 0.174, 0.163, 0],
        [d * 0.224, 0.23, 0],
      ],
      [0.05, 0.039, 0.024, 0.002],
      10,
    );
    s.tube(
      iron,
      [
        [d * 0.053, 0.145, 0.002],
        [d * 0.122, 0.12, 0.002],
        [d * 0.185, 0.135, 0.002],
      ],
      [0.026, 0.02, 0.002],
    );
    s.orb(gold, [d * 0.187, 0.177, 0], [0.026, 0.031, 0.029], undefined, 10);
  }
  diamond(s, gold, [0, 0.184, 0], 0.09, 0.135, 0.103);
  diamond(s, "m#b62036", [0, 0.186, -0.058], 0.047, 0.07, 0.033);
  s.orb(gold, [0, -0.181, 0], [0.045, 0.051, 0.045], undefined, 12);
  s.orb("m#b62036", [0, -0.181, -0.036], [0.025, 0.028, 0.017], undefined, 10);
  const blade = s.finish();
  blade.rotation.set(-0.19, -0.09, -0.315);
}

function longbow(hand: TransformNode) {
  const s = new Sculpt(hand, "bow");
  grip(s, wood);
  const forest = "m#176548";
  for (const d of sides) {
    const limb: Point[] = [
      [0, 0.11 * d, 0],
      [0.024, 0.23 * d, 0],
      [0.007, 0.373 * d, 0],
      [-0.076, 0.534 * d, 0],
      [-0.137, 0.638 * d, 0],
      [-0.15, 0.709 * d, 0],
      [-0.126, 0.815 * d, 0],
    ];
    s.tube(wood, limb, [0.037, 0.048, 0.047, 0.034, 0.029, 0.019, 0.002], 10, 3);
    s.tube(
      forest,
      limb.slice(0, 5).map(([x, y]) => [x + 0.014, y, -0.008]),
      [0.024, 0.045, 0.04, 0.027, 0.005],
      10,
      3,
    );
    s.tube(
      gold,
      limb.map(([x, y]) => [x + 0.009, y, -0.046 * (1 - Math.max(0, Math.abs(y) - 0.38) * 1.94)]),
      [0.019, 0.016, 0.012, 0.008, 0.01, 0.009, 0.001],
      6,
      3,
    );
    s.tube(
      gold,
      [
        [0.013, d * 0.173, 0],
        [0.085, d * 0.26, 0],
        [0.102, d * 0.355, 0],
      ],
      [0.025, 0.024, 0.001],
    );
    s.tube(
      glint,
      [
        [-0.116, d * 0.586, 0],
        [-0.151, d * 0.65, 0],
        [-0.152, d * 0.71, 0],
        [-0.122, d * 0.819, 0],
      ],
      [0.029, 0.029, 0.021, 0.001],
    );
    diamond(s, glint, [0.025, 0.226 * d, -0.057], 0.042, 0.059, 0.022);
    diamond(s, "g#8bcf45", [0.025, 0.226 * d, -0.075], 0.021, 0.034, 0.014);
  }
  const arc = s.finish();
  arc.rotation.set(-0.036, -0.1, -0.101);
  const string = new Sculpt(arc, "bow-string");
  string.tube(
    "#ffe4a3",
    [
      [-0.151, -0.68, 0],
      [-0.237, 0, 0],
      [-0.151, 0.68, 0],
    ],
    0.0048,
    6,
    1,
  );
  string.finish();
}

function arrow(hand: TransformNode) {
  const s = new Sculpt(hand, "arrow");
  s.tube(
    wood,
    [
      [0, -0.41, 0],
      [0, 0.49, 0],
    ],
    0.013,
    8,
    1,
  );
  for (const d of sides) {
    s.plate(
      "#59a567",
      [
        [0, -0.361],
        [d * 0.059, -0.411],
        [d * 0.051, -0.274],
        [0, -0.19],
      ],
      0,
      0.016,
      0.006,
    );
    s.tube(
      glint,
      [
        [0, -0.227, -0.009],
        [d * 0.049, -0.299, -0.009],
      ],
      0.006,
      6,
      1,
    );
    s.tube(
      silver,
      [
        [0, 0.478, 0],
        [d * 0.046, 0.459, 0],
        [d * 0.07, 0.438, 0],
      ],
      [0.018, 0.014, 0.002],
      6,
    );
  }
  band(s, gold, 0.428, 0.023, 0.024);
  s.loft(
    silver,
    [
      [0.454, 0.013, 0.012],
      [0.483, 0.052, 0.026],
      [0.618, 0.002, 0.002],
    ],
    8,
    1.71,
  );
  diamond(s, "m#228c69", [0, 0.5, -0.025], 0.016, 0.047, 0.012);
  s.finish().rotation.set(-0.15, 0.15, 0.41);
}

function tome(hand: TransformNode, sacred: boolean) {
  const s = new Sculpt(hand, sacred ? "book" : "spellbook");
  const cover = sacred ? "m#902839" : "m#293564";
  const gem = sacred ? "g#ffca4e" : "g#4ecafe";
  const panel = (color: string, width: number, height: number, z: number, depth: number) => {
    const x = width * 0.5,
      y = height * 0.5;
    s.plate(
      color,
      [
        [-x, y - 0.025],
        [-x + 0.024, y],
        [x - 0.024, y],
        [x, y - 0.025],
        [x, -y + 0.025],
        [x - 0.024, -y],
        [-x + 0.024, -y],
        [-x, -y + 0.025],
      ],
      z,
      depth,
      Math.min(0.009, depth * 0.4),
    );
  };
  panel(cover, 0.32, 0.425, -0.082, 0.031);
  panel("#edce92", 0.293, 0.4, -0.131, 0.077);
  panel(cover, 0.32, 0.425, -0.182, 0.031);
  panel(gold, 0.27, 0.374, -0.199, 0.015);
  panel(sacred ? "#fff0cb" : "#404488", 0.248, 0.352, -0.209, 0.013);
  s.tube(
    cover,
    [
      [-0.148, -0.202, -0.132],
      [-0.148, 0.202, -0.132],
    ],
    0.061,
    10,
    1,
  );
  for (const d of sides) {
    for (const y of [0.109, 0.186])
      s.tube(
        gold,
        [
          [-0.148, d * y - 0.011, -0.132],
          [-0.148, d * y + 0.011, -0.132],
        ],
        0.065,
        10,
        1,
      );
    for (const a of sides)
      s.plate(
        glint,
        [
          [a * 0.157, d * 0.186],
          [a * 0.128, d * 0.211],
          [a * 0.055, d * 0.211],
          [a * 0.157, d * 0.113],
        ],
        -0.207,
        0.026,
        0.008,
      );
  }
  if (sacred) {
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      s.tube(
        gold,
        [
          [0.048 * Math.sin(t), 0.048 * Math.cos(t), -0.223],
          [0.1 * Math.sin(t), 0.14 * Math.cos(t), -0.223],
        ],
        [0.017, 0.001],
        6,
        1,
      );
    }
    s.orb(bronze, [0, 0, -0.224], [0.062, 0.062, 0.015], undefined, 12);
    s.orb(gem, [0, 0, -0.239], [0.042, 0.042, 0.016], undefined, 12);
  } else {
    diamond(s, gold, [0, 0, -0.22], 0.106, 0.151, 0.02);
    diamond(s, "#261b4b", [0, 0, -0.232], 0.077, 0.123, 0.016);
    diamond(s, gem, [0, 0, -0.244], 0.043, 0.089, 0.02);
    for (const d of sides) diamond(s, glint, [d * 0.092, 0, -0.248], 0.017, 0.025, 0.009);
  }
  s.tube(
    sacred ? "#a9203d" : "#3178b7",
    [
      [0.061, -0.19, -0.135],
      [0.065, -0.25, -0.159],
      [0.042, -0.303, -0.163],
    ],
    [0.021, 0.016, 0.005],
    8,
  );
  const book = s.finish();
  book.position.y = 0.044;
  book.rotation.set(0.16, 0.29, 0.145);
}

function censer(hand: TransformNode) {
  const s = new Sculpt(hand, "censer");
  const light = "g#ffcd55";
  // A suspended brass vessel with an openwork cage around the light.
  const row: Row[] = [
    [-0.597, 0.004, 0.004],
    [-0.533, 0.049, 0.049],
    [-0.503, 0.043, 0.043],
    [-0.448, 0.114, 0.114],
    [-0.408, 0.125, 0.125],
    [-0.374, 0.107, 0.107],
  ];
  s.loft(gold, row, 18);
  band(s, bronze, -0.445, 0.121, 0.011);
  band(s, glint, -0.39, 0.128, 0.018);
  s.orb(light, [0, -0.35, 0], [0.105, 0.121, 0.105], undefined, 14);
  s.loft(
    gold,
    [
      [-0.3, 0.121, 0.121],
      [-0.272, 0.107, 0.107],
      [-0.248, 0.059, 0.059],
      [-0.185, 0.006, 0.006],
    ],
    16,
  );
  band(s, glint, -0.3, 0.129, 0.014);
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    const radial = (r: number, y: number): Point => [r * Math.cos(t), y, r * Math.sin(t)];
    s.tube(gold, [radial(0.108, -0.391), radial(0.122, -0.34), radial(0.112, -0.294)], 0.011, 6);
    if (i % 2 === 0) {
      s.tube(gold, [radial(0.115, -0.302), radial(0.028, -0.078), [0, 0, 0]], 0.007, 6, 1);
      s.orb(glint, radial(0.085, -0.224), [0.014, 0.016, 0.014], undefined, 8);
    }
  }
  band(s, gold, -0.074, 0.042, 0.028);
  s.tube(
    bronze,
    [
      [0, -0.064, 0],
      [0, 0.145, 0],
    ],
    0.018,
    8,
    1,
  );
  diamond(s, gold, [0, 0.143, 0], 0.062, 0.086, 0.055);
  diamond(s, light, [0, 0.143, -0.025], 0.035, 0.059, 0.037);
  s.finish().rotation.x = 0.075;
}

function astrolabe(hand: TransformNode) {
  const s = new Sculpt(hand, "staff");
  s.loft(
    "#39295a",
    [
      [-0.724, 0.012, 0.012],
      [-0.653, 0.034, 0.034],
      [-0.231, 0.025, 0.025],
      [0.077, 0.031, 0.031],
      [0.494, 0.036, 0.036],
      [0.62, 0.052, 0.052],
      [0.687, 0.025, 0.025],
    ],
    14,
  );
  for (const [y, r] of [
    [-0.67, 0.042],
    [-0.623, 0.035],
    [-0.14, 0.043],
    [0.132, 0.043],
    [0.478, 0.041],
    [0.525, 0.052],
    [0.624, 0.078],
  ])
    band(s, gold, y, r, 0.018);
  for (const d of sides) {
    const path: Point[] = [
      [0, -0.62, 0],
      [d * 0.023, -0.418, -0.018],
      [0, -0.153, d * 0.029],
    ];
    s.tube(gold, path, [0.008, 0.009, 0.006], 6, 4);
    s.tube(
      gold,
      [
        [0, 0.525, 0],
        [0.062 * d, 0.692, 0],
        [d * 0.166, 0.863, 0],
        [d * 0.147, 1.008, 0],
        [d * 0.088, 1.118, 0],
      ],
      [0.027, 0.042, 0.032, 0.016, 0.001],
      10,
      3,
    );
    s.tube(
      silver,
      [
        [0.024 * d, 0.616, 0],
        [0.117 * d, 0.709, 0],
        [0.216 * d, 0.807, 0],
        [d * 0.23, 0.947, 0],
      ],
      [0.025, 0.036, 0.026, 0.001],
      10,
      3,
    );
    diamond(s, glint, [0.166 * d, 0.858, -0.031], 0.031, 0.057, 0.024);
    diamond(s, "g#6df2ff", [0.166 * d, 0.858, -0.048], 0.016, 0.031, 0.016);
  }
  diamond(s, glint, [0, 0.673, -0.036], 0.062, 0.124, 0.043);
  diamond(s, "m#2663ad", [0, 0.673, -0.065], 0.039, 0.084, 0.025);
  const staff = s.finish();
  staff.rotation.set(-0.047, -0.18, -0.147);
  const gem = new Sculpt(staff, "staff-gem");
  gem.loft(
    "m#328bf2",
    [
      [0.745, 0.001, 0.001],
      [0.877, 0.098, 0.098],
      [0.933, 0.086, 0.086],
      [1.079, 0.001, 0.001],
    ],
    7,
    1.38,
  );
  diamond(gem, "g#71eeff", [0, 0.9, -0.08], 0.043, 0.105, 0.05);
  diamond(gem, "g#e1ffff", [0, 0.91, -0.107], 0.012, 0.059, 0.014);
  for (const d of sides) diamond(gem, "g#65dcff", [d * 0.09, 1.063, -0.018], 0.015, 0.035, 0.021);
  gem.finish();
}

function fang(hand: TransformNode, d: number) {
  const s = new Sculpt(hand, `dagger-${d}`);
  grip(s, "#332249", steel);
  // Two swept surfaces meet at the edge of a crescent-shaped fuller.
  const stations: Row[] = [
    [0.14, 0.047, 0.034, 0],
    [0.197, 0.084, 0.043, 0.005],
    [0.291, 0.07, 0.029, 0.041],
    [0.394, 0.053, 0.024, 0.094],
    [0.48, 0.038, 0.019, 0.109],
    [0.553, 0.021, 0.011, 0.09],
    [0.649, 0.001, 0.001, 0.019],
  ];
  s.loft(
    "m#c9b9fb",
    stations.map(([y, w, r, x = 0]) => [y, w, r, d * x]),
    12,
    1.76,
  );
  s.loft(
    "m#5a3596",
    stations.map(([y, w, r, x = 0]) => [y, w * 0.69, r * 1.14, d * (x + 0.102 * w)]),
    10,
    1.52,
  );
  s.tube(
    "g#b3ed67",
    stations.slice(1).map(([y, w, r, x = 0]) => [d * (x + 0.102 * w), y, -1.15 * r]),
    [0.011, 0.009, 0.007, 0.005, 0.003, 0.001],
    6,
  );
  s.tube(
    iron,
    [
      [-0.148 * d, 0.259, 0],
      [-0.086 * d, 0.16, 0],
      [0, 0.145, 0],
      [0.099 * d, 0.113, 0],
      [0.117 * d, 0.027, 0],
    ],
    [0.002, 0.031, 0.047, 0.029, 0.001],
    10,
    3,
  );
  diamond(s, "m#aa87d9", [0, 0.146, -0.035], 0.063, 0.078, 0.045);
  diamond(s, "g#c6fb54", [0, 0.146, -0.06], 0.025, 0.046, 0.017);
  s.orb(steel, [0, -0.182, 0], [0.036, 0.047, 0.036], undefined, 10);
  const blade = s.finish();
  blade.rotation.set(-0.158, -d * 0.13, d < 0 ? 2.54 : -0.645);
}

function moonSickle(hand: TransformNode) {
  const s = new Sculpt(hand, "moon-sickle");
  grip(s, "#69391b", bronze);
  s.tube(
    wood,
    [
      [0, -0.236, 0],
      [0, 0.18, 0],
      [0.069, 0.335, 0],
      [0.143, 0.374, 0],
    ],
    [0.009, 0.033, 0.049, 0.004],
    10,
    3,
  );
  s.tube(
    gold,
    [
      [0.008, 0.134, 0],
      [0.086, 0.222, 0.008],
      [0.105, 0.329, 0],
    ],
    [0.015, 0.031, 0.003],
    8,
    3,
  );
  // Sample an off-centre pair of arcs, keeping the honed edge thinner than the spine.
  const rim: Row[] = [],
    core: Row[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = -Math.PI * 0.618 + (Math.PI * 1.236 * i) / 24;
    const w = 0.063 * Math.cos(t / 1.236);
    const x = -0.067 + 0.236 * Math.cos(t);
    const y = 0.526 + 0.257 * Math.sin(t);
    rim.push([y, w, 0.041 * Math.cos(t / 1.236), x]);
    core.push([y, w * 0.64, 0.049 * Math.cos(t / 1.236), x - w * 0.1]);
  }
  s.loft(silver, rim, 12, 1.75);
  s.loft("m#579b8b", core, 10, 1.62);
  diamond(s, gold, [0.043, 0.292, -0.019], 0.067, 0.106, 0.066);
  diamond(s, "g#c2ff84", [0.043, 0.292, -0.057], 0.033, 0.056, 0.021);
  s.tube(
    "#326f2d",
    [
      [0, 0.165, -0.02],
      [-0.081, 0.256, -0.026],
      [-0.094, 0.331, -0.01],
    ],
    [0.012, 0.036, 0.001],
    8,
    3,
  );
  s.orb(gold, [0, -0.206, 0], [0.041, 0.056, 0.041], undefined, 10);
  s.finish().rotation.set(-0.05, -0.05, -0.294);
}

function bloom(hand: TransformNode) {
  const s = new Sculpt(hand, "bloom");
  for (let i = 0; i < 5; i++) {
    const a = (2 * i * Math.PI) / 5;
    const at = (d: number, y: number): Point => [d * Math.cos(a), y, d * Math.sin(a)];
    s.tube(
      i % 2 ? "#82b426" : "#327a37",
      [at(0.026, 0.054), at(0.106, 0.133), at(0.147, 0.22)],
      [0.012, 0.046, 0.002],
      8,
      3,
    );
    s.tube(glint, [at(0.068, 0.063), at(0.143, 0.114), at(0.163, 0.19)], [0.006, 0.012, 0.001]);
  }
  s.orb("g#79ec74", [0, 0.245, 0], [0.09, 0.098, 0.09]);
  s.orb("g#f7ffb1", [-0.019, 0.271, -0.061], [0.046, 0.048, 0.03], undefined, 10);
  for (const [x, y] of [
    [-0.092, 0.4],
    [0.093, 0.361],
    [0.074, 0.47],
  ])
    diamond(s, "g#ffeb6d", [x, y, 0], 0.014, 0.033, 0.018);
  s.finish();
}

function stormIdol(hand: TransformNode) {
  const s = new Sculpt(hand, "shaman-focus");
  const azure = "g#41ecff";
  s.tube(
    wood,
    [
      [0, -0.672, 0],
      [-0.014, -0.393, 0],
      [0, 0.088, 0],
      [0.036, 0.381, 0],
      [0.007, 0.691, 0],
    ],
    [0.023, 0.033, 0.032, 0.053, 0.068],
    12,
    3,
  );
  for (const y of [-0.624, -0.214, -0.155, 0.162, 0.502, 0.622])
    band(s, y < 0.5 ? bronze : gold, y, y < 0.5 ? 0.046 : 0.077, 0.024);
  for (const d of sides) {
    s.tube(
      "#177386",
      [
        [0.035, 0.304, 0],
        [0.114 * d, 0.42, 0],
        [0.132 * d, 0.577, 0],
        [0.165 * d, 0.663, 0],
      ],
      [0.022, 0.042, 0.026, 0.004],
      10,
      3,
    );
    s.tube(
      azure,
      [
        [0.023, 0.302, -0.042],
        [0.1 * d, 0.42, -0.036],
        [0.136 * d, 0.557, -0.028],
      ],
      [0.006, 0.009, 0.001],
      6,
      2,
    );
  }
  diamond(s, bronze, [0.016, 0.498, -0.038], 0.098, 0.136, 0.083);
  diamond(s, azure, [0.016, 0.498, -0.078], 0.057, 0.091, 0.058);
  s.loft(
    azure,
    [
      [0.842, 0.001, 0.001],
      [0.977, 0.062, 0.054],
      [1.025, 0.057, 0.044],
      [1.128, 0.002, 0.001],
    ],
    7,
    1.45,
  );
  const shaft = s.finish();
  shaft.rotation.set(-0.08, -0.059, -0.19);
  const skull = new Sculpt(shaft, "shaman-skull");
  skull.loft(
    "#ffedc5",
    [
      [0.602, 0.036, 0.031, 0, -0.063],
      [0.646, 0.071, 0.056, 0, -0.083],
      [0.745, 0.14, 0.091, 0, -0.028],
      [0.843, 0.134, 0.093],
      [0.893, 0.072, 0.054],
      [0.91, 0.013, 0.024],
    ],
    18,
    0.78,
  );
  for (const d of sides) {
    skull.tube(
      "#e8bf84",
      [
        [0.098 * d, 0.812, 0],
        [0.178 * d, 0.853, 0],
        [0.239 * d, 0.943, 0],
        [0.21 * d, 1.044, 0],
      ],
      [0.056, 0.048, 0.025, 0.002],
      10,
      4,
    );
    skull.orb("#2b2532", [0.061 * d, 0.779, -0.106], [0.049, 0.037, 0.021], [0, 0, 0.4 * d], 12);
    skull.orb(azure, [0.061 * d, 0.779, -0.122], [0.022, 0.02, 0.012], undefined, 10);
    skull.tube(
      pearl,
      [
        [0.065 * d, 0.645, -0.101],
        [0.081 * d, 0.602, -0.103],
        [0.079 * d, 0.566, -0.097],
      ],
      [0.021, 0.014, 0.001],
    );
    skull.tube(
      "#b72e32",
      [
        [0.169 * d, 0.838, 0.017],
        [0.192 * d, 0.725, 0.011],
        [0.171 * d, 0.605, 0.006],
      ],
      [0.006, 0.034, 0.002],
    );
  }
  diamond(skull, "#382c38", [0, 0.677, -0.144], 0.019, 0.033, 0.012);
  diamond(skull, "m#25aeb4", [0, 0.862, -0.089], 0.036, 0.059, 0.022);
  skull.finish();
}

function hatchet(hand: TransformNode) {
  const s = new Sculpt(hand, "tempest-axe");
  grip(s, "#793328", bronze);
  s.tube(
    wood,
    [
      [0, -0.226, 0],
      [0, 0.134, 0],
      [0.028, 0.393, 0],
      [0.006, 0.53, 0],
    ],
    [0.023, 0.029, 0.041, 0.045],
    10,
  );
  band(s, gold, -0.219, 0.045, 0.02);
  const blade: Row[] = [
    [0.158, 0.001, 0.001, -0.18],
    [0.228, 0.035, 0.021, -0.177],
    [0.266, 0.06, 0.029, -0.168],
    [0.324, 0.101, 0.047, -0.147],
    [0.363, 0.144, 0.059, -0.11],
    [0.426, 0.154, 0.064, -0.106],
    [0.488, 0.142, 0.054, -0.109],
    [0.522, 0.089, 0.033, -0.157],
    [0.562, 0.036, 0.014, -0.201],
    [0.621, 0.001, 0.001, -0.212],
  ];
  s.loft(silver, blade, 12, 1.53);
  s.loft(
    "m#20587e",
    blade.map(([y, w, r, x = 0]) => [0.41 + 0.84 * (y - 0.41), w * 0.84, r * 1.135, x + w * 0.16]),
    12,
    1.45,
  );
  s.tube(
    silver,
    [
      [0.017, 0.439, 0],
      [0.1, 0.461, 0],
      [0.193, 0.529, 0],
    ],
    [0.071, 0.041, 0.001],
    10,
    3,
  );
  s.tube(
    bronze,
    [
      [0.002, 0.322, 0],
      [0.018, 0.513, 0],
      [0.026, 0.568, 0],
    ],
    [0.056, 0.059, 0.006],
  );
  diamond(s, gold, [0.016, 0.423, -0.049], 0.068, 0.095, 0.044);
  diamond(s, "g#47e3ff", [0.016, 0.423, -0.079], 0.03, 0.059, 0.02);
  s.finish().rotation.set(-0.06, 0.104, 0.431);
}

function dawnHammer(hand: TransformNode) {
  const s = new Sculpt(hand, "mace-head");
  s.loft(
    iron,
    [
      [-0.451, 0.021, 0.021],
      [-0.38, 0.037, 0.037],
      [0.146, 0.035, 0.035],
      [0.491, 0.049, 0.049],
      [0.665, 0.063, 0.063],
    ],
    14,
  );
  for (const y of [-0.398, -0.291, -0.139, 0.145, 0.367, 0.411]) band(s, gold, y, y > 0.31 ? 0.07 : 0.05, 0.023);
  s.orb(gold, [0, -0.435, 0], [0.061, 0.066, 0.061], undefined, 12);
  for (const d of sides) {
    const p = (x: number): Point => [x * d, 0.594, 0];
    s.tube(gold, [p(0), p(0.18), p(0.263), p(0.283)], [0.154, 0.128, 0.173, 0.154], 10, 1);
    s.tube(iron, [p(0.102), p(0.177), p(0.212)], [0.148, 0.134, 0.158], 10, 1);
    s.tube(pearl, [p(0.268), p(0.302), p(0.322)], [0.147, 0.156, 0.132], 10, 1);
    s.tube(glint, [p(0.115), p(0.125)], 0.151, 10, 1);
  }
  s.loft(
    gold,
    [
      [0.378, 0.04, 0.04],
      [0.45, 0.121, 0.081],
      [0.57, 0.142, 0.149],
      [0.704, 0.125, 0.095],
      [0.789, 0.013, 0.025],
    ],
    12,
    0.58,
  );
  diamond(s, bronze, [0, 0.594, -0.146], 0.138, 0.19, 0.037);
  diamond(s, glint, [0, 0.594, -0.168], 0.115, 0.162, 0.032);
  diamond(s, "m#ac2454", [0, 0.594, -0.194], 0.082, 0.12, 0.038);
  diamond(s, "g#ffa5ac", [0, 0.594, -0.219], 0.038, 0.074, 0.021);
  const head = s.finish();
  head.rotation.set(-0.115, -0.22, -0.324);
  for (const d of sides) {
    const wing = new Sculpt(head, "wing-guard-" + d);
    for (let i = 0; i < 3; i++) {
      const y = 0.702 - i * 0.052;
      const x = 0.19 - i * 0.024;
      wing.tube(
        i === 2 ? gold : pearl,
        [
          [d * 0.023, y - 0.068, -0.137],
          [d * x, y + 0.017, -0.136],
          [d * (x + 0.083), y + 0.128, -0.122],
        ],
        [0.013, 0.029, 0.001],
        8,
        3,
      );
    }
    wing.finish();
  }
}

export function equip(classId: string, left: TransformNode, right: TransformNode): void {
  switch (classId) {
    case "warrior":
      bulwark(left);
      longsword(right);
      break;
    case "hunter":
      arrow(left);
      longbow(right);
      break;
    case "priest":
      tome(left, true);
      censer(right);
      break;
    case "mage":
      tome(left, false);
      astrolabe(right);
      break;
    case "rogue":
      fang(left, -1);
      fang(right, 1);
      break;
    case "druid":
      bloom(left);
      moonSickle(right);
      break;
    case "shaman":
      hatchet(left);
      stormIdol(right);
      break;
    case "paladin":
      dawnHammer(right);
      break;
  }
}
