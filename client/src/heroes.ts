import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point, type Row } from "./sculpt";
import { head, jewel, sides, skins, gold, pale, steel, bronze, dark } from "./hero-head";
import { equip } from "./hero-weapons";

const mail = "m#424e66",
  leather = "#62312b",
  boot = "#34202a",
  ivory = "#f3e7d4";
const palettes: Record<string, [string, string, string, string, number]> = {
  // Clothing, lining, lacquer or metal, inlaid stone, shoulder width
  warrior: ["#ab2030", "#5a1725", "m#687b9a", "g#ff6832", 1.14],
  hunter: ["#32754a", "#143c31", "m#aa7043", "g#a2f36b", 0.85],
  priest: ["#fff1d2", "#b06c36", "m#ffe4b2", "g#ffd044", 0.84],
  mage: ["#305bab", "#202458", "m#6386ca", "g#48deff", 0.95],
  rogue: ["#59367b", "#21152f", "m#4d4666", "g#b04bff", 0.89],
  druid: ["#579740", "#354427", "m#a15736", "g#beff62", 1.01],
  shaman: ["#198892", "#133452", "m#71899d", "g#53e4ff", 1.05],
  paladin: ["#b12d57", "#791239", "m#eee3cc", "g#ffdc62", 1],
};
function joint(parent: TransformNode, name: string, x: number, y: number, z: number) {
  const node = new TransformNode(parent.name + "-" + name, parent.getScene());
  node.parent = parent;
  node.position.set(x, y, z);
  return node;
}
function band(s: Sculpt, color: string, y: number, xSize: number, zSize: number, h: number, x = 0, z = 0) {
  s.loft(
    color,
    [
      [y - h * 0.5, xSize * 0.91, zSize * 0.91, x, z],
      [y - h * 0.35, xSize, zSize, x, z],
      [y + h * 0.35, xSize, zSize, x, z],
      [y + h * 0.5, xSize * 0.91, zSize * 0.91, x, z],
    ],
    22,
    0.87,
  );
}
function mantle(root: TransformNode, kind: string) {
  const [cloth, lining, armor, stone, w] = palettes[kind];
  const knight = kind === "warrior" || kind === "paladin";
  const caster = kind === "priest" || kind === "mage";
  const robe = caster || kind === "druid";
  const s = new Sculpt(root, "body");
  const surface = knight ? armor : kind === "hunter" ? leather : kind === "rogue" ? "#302539" : cloth;
  const wide = kind === "priest" || kind === "hunter" || kind === "paladin" ? 0.15 : 0.176;
  const cut: Row[] = [
    [0.671, 0.243, 0.16],
    [0.73, 0.258, 0.172],
    [0.816, 0.214, wide * 0.86],
    [0.923, 0.199, wide * 0.87],
    [1.01, 0.225, wide],
    [1.129, 0.265, 0.189],
    [1.194, 0.296, 0.203],
    [1.263, 0.311, 0.176],
    [1.301, 0.292, 0.139],
    [1.344, 0.171, 0.112],
    [1.366, 0.102, 0.093],
  ];
  s.loft(
    surface,
    cut.map(([y, x, z]): Row => [y, x * w, z]),
    32,
    0.84,
  );
  s.loft(
    skins[kind],
    [
      [1.31, 0.119, 0.115],
      [1.41, 0.107, 0.099],
      [1.51, 0.115, 0.115],
    ],
    20,
  );
  if (knight) {
    // Scalloped overlapping waist lames and the raised chevron of the breastplate.
    for (let i = 0; i < 3; i++) {
      const y = 0.879 + i * 0.083;
      s.loft(
        i === 2 ? armor : kind === "paladin" ? "m#c9b58b" : mail,
        [
          [y, 0.236 * w, 0.165],
          [y + 0.062, (0.247 + i * 0.011) * w, 0.189],
          [y + 0.105, (0.23 + i * 0.011) * w, 0.171],
        ],
        24,
        0.9,
      );
      band(s, bronze, y + 0.012, (0.239 + i * 0.006) * w, 0.171, 0.02);
    }
    s.loft(
      armor,
      [
        [1.02, 0.216 * w, 0.177],
        [1.093, 0.261 * w, 0.208],
        [1.184, 0.312 * w, 0.233],
        [1.246, 0.322 * w, 0.207],
        [1.299, 0.32 * w, 0.165],
        [1.34, 0.235 * w, 0.125],
      ],
      32,
      0.84,
    );
    for (const d of sides) {
      const f = (x: number, y: number, z: number): Point => [d * x * w, y, z];
      s.tube(
        gold,
        [f(0, 1.067, -0.204), f(0.09, 1.124, -0.221), f(0.218, 1.192, -0.189), f(0.296, 1.261, -0.104)],
        [0.016, 0.014, 0.021, 0.029],
        10,
        3,
      );
      s.tube(
        bronze,
        [f(0.044, 1.199, -0.238), f(0.167, 1.241, -0.213), f(0.303, 1.303, -0.115)],
        [0.012, 0.013, 0.024],
        8,
        3,
      );
      s.tube(
        pale,
        [f(0.023, 1.18, -0.247), f(0.154, 1.221, -0.22), f(0.311, 1.284, -0.117)],
        [0.014, 0.016, 0.029],
        10,
        4,
      );
      for (let i = 0; i < 3; i++)
        s.orb(gold, f(0.098 + i * 0.043, 1.144 + i * 0.021, -0.228 + i * 0.01), [0.012, 0.012, 0.011], undefined, 8);
    }
    jewel(s, 0, 1.174, -0.252, 0.068, stone);
  } else {
    // Layered surcoat and seams. The diagonal baldric follows the rib cage.
    for (const d of sides) {
      const line: Point[] = [
        [d * 0.212 * w, 1.327, -0.119],
        [d * 0.167 * w, 1.237, -0.173],
        [d * 0.099 * w, 1.11, -0.193],
        [d * 0.089 * w, 0.964, -0.16],
        [d * 0.06 * w, 0.826, -0.153],
      ];
      s.tube(lining, line, [0.044, 0.034, 0.027, 0.02, 0.018], 10, 3);
      s.tube(
        gold,
        line.map(([x, y, z]): Point => [x * 0.86, y, z - 0.016]),
        [0.024, 0.018, 0.012, 0.009, 0.006],
        8,
        3,
      );
    }
    if (!caster) {
      s.tube(
        leather,
        [
          [-0.279 * w, 1.32, -0.085],
          [-0.194 * w, 1.224, -0.18],
          [-0.02, 1.118, -0.197],
          [0.101 * w, 1.013, -0.156],
          [0.207 * w, 0.9, -0.055],
        ],
        [0.05, 0.05, 0.05, 0.047, 0.039],
        12,
        4,
      );
      for (let i = 0; i < 4; i++)
        s.orb(
          gold,
          [-0.14 * w + i * 0.083, 1.196 - i * 0.059, -0.232 + (i > 1 ? (i - 1) * 0.025 : 0)],
          [0.012, 0.012, 0.012],
          undefined,
          8,
        );
    }
    if (kind === "shaman") {
      const flash = new Sculpt(root, "lightning-rune");
      flash.plate(
        "g#74faff",
        [
          [0.061, 1.227],
          [-0.06, 1.106],
          [0.001, 1.11],
          [-0.04, 1.016],
          [0.076, 1.139],
          [0.011, 1.141],
        ],
        -0.254,
        0.016,
      );
      flash.finish();
    }
  }
  // Belt and pouches.
  band(s, boot, 0.835, 0.246 * w, 0.189, 0.124);
  band(s, leather, 0.842, 0.251 * w, 0.19, 0.085);
  band(s, gold, 0.892, 0.244 * w, 0.18, 0.014);
  for (const d of sides) {
    s.orb(boot, [d * 0.229 * w, 0.803, 0.025], [0.087, 0.104, 0.128], [0, 0, d * 0.12]);
    s.orb(leather, [d * 0.237 * w, 0.826, -0.022], [0.084, 0.069, 0.101]);
    s.orb(gold, [d * 0.249 * w, 0.819, -0.124], [0.019, 0.018, 0.012]);
    s.orb(bronze, [d * 0.13 * w, 0.836, -0.172], [0.02, 0.051, 0.018]);
  }
  jewel(s, 0, 0.836, -0.204, 0.056, stone);
  // A fluted hem, interrupted by layered hip plates on heavy armour.
  const length = robe ? 0.108 : kind === "rogue" ? 0.627 : 0.535;
  const width = robe ? 0.392 : 0.307;
  const robeDepth = robe ? 0.294 : 0.218;
  const hem = kind === "hunter" ? cloth : kind === "priest" ? ivory : lining;
  s.loft(
    hem,
    [
      [length, width, robeDepth, 0, 0.047],
      [length + 0.064, width * 0.98, robeDepth * 0.97, 0, 0.043],
      [0.605, 0.289, 0.218],
      [0.703, 0.277, 0.211],
      [0.817, 0.209, 0.154],
    ],
    32,
  );
  for (const y of [length + 0.019, length + 0.059])
    band(s, y < length + 0.05 ? gold : bronze, y, width + 0.002, robeDepth + 0.002, 0.014, 0, 0.043);
  for (const d of sides) {
    if (knight) {
      for (let i = 0; i < 3; i++) {
        const x = d * (0.258 * w - i * 0.012),
          y = 0.602 + i * 0.078;
        s.orb(
          i === 2 ? armor : kind === "warrior" ? mail : "m#c99855",
          [x, y, -0.092],
          [0.107, 0.11, 0.136],
          [0, d * 0.22, d * 0.41],
          18,
        );
        s.tube(
          gold,
          [
            [x - d * 0.072, y - 0.042, -0.205],
            [x, y - 0.068, -0.193],
            [x + d * 0.095, y - 0.037, -0.107],
            [x + d * 0.106, y - 0.024, 0.01],
          ],
          [0.007, 0.012, 0.014, 0.006],
        );
      }
    }
    if (robe) {
      s.tube(
        lining,
        [
          [d * 0.126, 0.762, -0.133],
          [d * 0.175, 0.563, -0.17],
          [d * 0.21, 0.362, -0.171],
          [d * 0.286, 0.147, -0.137],
        ],
        [0.034, 0.036, 0.048, 0.048],
        10,
        4,
      );
      s.tube(
        gold,
        [
          [d * 0.132, 0.758, -0.148],
          [d * 0.155, 0.565, -0.207],
          [d * 0.182, 0.341, -0.205],
          [d * 0.239, 0.173, -0.181],
        ],
        [0.008, 0.011, 0.01, 0.009],
      );
    }
    if (kind === "shaman" || kind === "druid") {
      for (let i = 0; i < 3; i++) {
        const x = (i * 0.087 + 0.039) * d;
        s.tube(
          i % 2 ? cloth : kind === "shaman" ? ivory : "#87ad3e",
          [
            [x, 0.791, -0.18],
            [x * 1.15, 0.627, -0.196 + i * 0.026],
            [x * 1.55, 0.411 + i * 0.055, -0.239 + i * 0.039],
          ],
          [0.025, 0.06, 0.001],
          10,
          4,
        );
      }
    }
  }
  const tabard = new Sculpt(root, "tabard");
  const low = robe ? 0.14 : 0.43,
    z = robe ? -0.245 : -0.213;
  for (const [color, f, offset] of [
    [gold, 1, 0],
    [cloth, 0.86, -0.011],
  ] as const) {
    tabard.plate(
      color,
      [
        [-0.081 * f, 0.79],
        [0.081 * f, 0.79],
        [0.124 * f, low + 0.137],
        [0, low + 0.017 * (1 - f)],
        [-0.124 * f, low + 0.137],
      ],
      z + offset,
      0.025,
      0.008,
    );
  }
  jewel(tabard, 0, low + 0.154, z - 0.034, 0.044, stone);
  tabard.finish();
  if (kind === "rogue") {
    const v = new Sculpt(root, "poison-vial");
    v.orb("g#93f74c", [-0.206, 0.738, -0.178], [0.043, 0.061, 0.041]);
    band(v, bronze, 0.795, 0.025, 0.025, 0.039, -0.206, -0.178);
    v.finish();
  }
  // Thick rolled collar under the chin.
  const collar = kind === "priest" || kind === "shaman" ? ivory : cloth;
  for (const d of sides) {
    s.tube(
      collar,
      [
        [0, 1.265, -0.165],
        [d * 0.135, 1.311, -0.14],
        [d * 0.225, 1.372, -0.029],
        [d * 0.157, 1.417, 0.122],
        [0, 1.406, 0.155],
      ],
      [0.053, 0.066, 0.059, 0.068, 0.071],
      14,
      4,
    );
    s.tube(
      lining,
      [
        [0, 1.299, -0.17],
        [d * 0.144, 1.342, -0.118],
        [d * 0.188, 1.368, -0.047],
        [d * 0.173, 1.391, 0.099],
      ],
      [0.028, 0.04, 0.034, 0.031],
      10,
      3,
    );
  }
  if (kind === "mage" || kind === "priest") {
    for (const d of sides) {
      for (const row of [0, 1]) {
        s.tube(
          row === 1 ? bronze : gold,
          [
            [0, 1.124 - row * 0.047, -0.212],
            [d * 0.085, 1.138 - row * 0.04, -0.201],
            [d * 0.2, 1.203 - row * 0.022, -0.147],
            [d * 0.259, 1.276, -0.111],
          ],
          [0.009, 0.008, 0.009, 0.012],
          8,
          4,
        );
      }
    }
    if (kind === "mage") jewel(s, 0, 1.077, -0.225, 0.05, stone);
  }
  if (kind === "priest") {
    const sun = new Sculpt(root, "sun-emblem");
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      sun.tube(
        pale,
        [
          [0, 1.136, -0.211],
          [Math.sin(a) * 0.11, 1.136 + Math.cos(a) * 0.11, -0.217],
        ],
        [0.021, 0.001],
      );
    }
    sun.orb(gold, [0, 1.136, -0.226], [0.069, 0.069, 0.021]);
    sun.orb(stone, [0, 1.136, -0.243], [0.049, 0.049, 0.015]);
    sun.finish();
  }
  s.finish();
}

function cloak(root: TransformNode, kind: string) {
  const [cloth, , , stone] = palettes[kind];
  const s = new Sculpt(root, "cape");
  const end = kind === "rogue" ? 0.532 : kind === "hunter" ? 0.392 : 0.176;
  const outer = kind === "warrior" ? "#c62a36" : kind === "mage" ? "#293470" : cloth;
  // Draped cloth with continuous pleats rather than overlapping strips.
  const contour = s.detailed ? 72 : 38;
  const point = (u: number, t: number, side: number): Point => {
    const v = 1 - t,
      fold = Math.cos(u * Math.PI * 4.5);
    return [
      u * (0.262 + 0.128 * v + 0.026 * Math.sin(Math.PI * t)),
      end + t * (1.337 - end) + v * v * (0.071 * u * u + 0.016 * fold),
      0.199 +
        v * 0.195 +
        0.018 * Math.sin(Math.PI * t) -
        0.071 * u * u +
        side * (0.033 + 0.017 * t) +
        fold * (0.016 + 0.015 * v),
    ];
  };
  s.surface(outer, 10, contour, (i, j) => {
    const a = (2 * Math.PI * j) / contour;
    return point(Math.sin(a), Math.max(0, Math.min(1, (i - 1) / 7)), i === 0 || i === 9 ? 0 : -Math.cos(a));
  });
  const border: Point[] = Array.from({ length: 31 }, (_, i) => {
    const x = (i - 15) / 15;
    return point(x, 0.027, Math.sqrt(Math.max(0, 1 - x * x)));
  });
  s.tube(gold, border, 0.008, 6, 1);
  for (const d of sides) {
    s.tube(gold, [point(d, 0.025, 0), point(d, 0.41, 0), point(d, 0.72, 0), point(d, 0.94, 0)], 0.008);
    s.tube(
      pale,
      [
        [0, 0.883, 0.327],
        [d * 0.091, 1.023, 0.302],
        [d * 0.183, 1.115, 0.273],
        [d * 0.114, 1.096, 0.286],
        [0, 1.148, 0.309],
      ],
      [0.004, 0.012, 0.001, 0.012, 0.008],
    );
  }
  s.orb(gold, [0, 1.044, 0.311], [0.065, 0.095, 0.025]);
  s.orb(stone, [0, 1.044, 0.327], [0.041, 0.066, 0.02]);
  s.finish();
  if (kind === "hunter") {
    const q = new Sculpt(root, "quiver");
    q.tube(
      leather,
      [
        [-0.158, 0.693, 0.36],
        [0.23, 1.281, 0.299],
      ],
      [0.076, 0.101],
      16,
    );
    q.tube(
      gold,
      [
        [0.212, 1.254, 0.305],
        [0.237, 1.293, 0.301],
      ],
      0.108,
      16,
    );
    for (let j = 0; j < 5; j++) {
      const x = 0.162 + j * 0.032,
        h = 1.46 + (j % 3) * 0.06;
      q.tube(
        boot,
        [
          [x, 1.24, 0.317],
          [x + 0.184, h, 0.348],
        ],
        0.009,
      );
      q.tube(
        j % 2 ? ivory : "#f6a944",
        [
          [x + 0.12, h - 0.092, 0.339],
          [x + 0.17, h - 0.025, 0.343],
          [x + 0.2, h, 0.346],
        ],
        [0.007, 0.027, 0.001],
      );
    }
    q.finish();
    const pin = new Sculpt(root, "cloak-pin");
    jewel(pin, -0.186, 1.294, -0.212, 0.049, stone);
    pin.finish();
  }
}

function makeArm(root: TransformNode, kind: string, d: number, relic?: string) {
  const [cloth, lining, armor, stone, w] = palettes[kind];
  const knight = kind === "warrior" || kind === "paladin";
  const x = 0.322 * w;
  const arm = joint(root, d === 1 ? "right-arm" : "left-arm", x * d, 1.279, 0);
  const reach = d * (0.441 - x);
  const elbow = joint(arm, "elbow", reach, -0.246, -0.022);
  const hand = joint(elbow, "wrist", 0.052 * d, -0.196, -0.225);
  const s = new Sculpt(arm, "sleeve");
  const caster = kind === "priest" || kind === "mage";
  const armCircumference = knight ? 0.107 : 0.083;
  s.tube(
    kind === "shaman" ? skins.shaman : kind === "rogue" ? boot : lining,
    [
      [0, 0, 0],
      [reach * 0.63, -0.127, 0.004],
      [reach, -0.253, -0.021],
    ],
    [armCircumference * 0.9, armCircumference, armCircumference * 0.76],
    14,
    3,
  );
  s.orb(knight ? dark : boot, [reach, -0.247, -0.023], [0.091, 0.084, 0.093]);
  const size = knight ? 0.207 : caster ? 0.144 : kind === "rogue" ? 0.129 : 0.158;
  if (kind === "warrior" || kind === "shaman") {
    const fur = new Sculpt(arm, "shoulder-fur");
    for (let i = 0; i < 8; i++) {
      const a = (i / 7) * 3.48 - 0.2,
        x = Math.sin(a) * d,
        z = -Math.cos(a);
      fur.tube(
        i % 2 ? "#dbb688" : "#feecd0",
        [
          [0, 0.003, 0],
          [x * 0.11, -0.041, z * 0.12],
          [x * size * 1.14, -0.138 - (i % 3) * 0.035, z * size * 1.14],
        ],
        [0.053, 0.066, 0.002],
        9,
        3,
      );
    }
    fur.finish();
  }
  const cap = kind === "mage" || kind === "rogue" ? cloth : armor;
  s.loft(
    cap,
    [
      [-0.093, size * 0.81, size * 0.86, d * 0.033],
      [-0.06, size, size, d * 0.028],
      [0.008, size * 0.99, size, d * 0.024],
      [0.089, size * 0.8, size * 0.81, d * 0.01],
      [0.136, size * 0.5, size * 0.55],
      [0.152, 0.019, 0.029],
    ],
    22,
  );
  band(s, gold, -0.056, size + 0.004, size + 0.004, 0.031, d * 0.031);
  s.tube(
    pale,
    [
      [0, -0.064, -size],
      [0.012 * d, 0.059, -size * 0.924],
      [0.009 * d, 0.127, -size * 0.55],
      [0, 0.152, 0],
      [0.002 * d, 0.132, size * 0.52],
      [0, 0.057, size * 0.92],
      [0.008 * d, -0.059, size],
    ],
    [0.01, 0.012, 0.014, 0.017, 0.013, 0.01, 0.006],
    8,
    3,
  );
  if (knight) {
    s.loft(
      armor,
      [
        [-0.151, size * 0.74, size * 0.895, d * 0.051],
        [-0.144, size * 0.916, size * 0.941, d * 0.053],
        [-0.073, size * 0.87, size * 0.893, d * 0.035],
      ],
      20,
    );
    band(s, bronze, -0.142, size * 0.933, size * 0.957, 0.017, d * 0.054);
  }
  if (kind === "druid" || kind === "hunter" || kind === "rogue" || kind === "paladin") {
    for (let i = 0; i < 4; i++) {
      const a = (i / 3) * 2.52 - 1.26;
      const ux = Math.cos(a) * d,
        uz = Math.sin(a);
      const c =
        kind === "druid" || kind === "hunter"
          ? i % 2
            ? "#387444"
            : "#76ae45"
          : kind === "rogue"
            ? i % 2
              ? mail
              : "#62467d"
            : ivory;
      const rise = kind === "paladin" ? 0.179 : kind === "druid" ? 0.139 : -0.101;
      s.tube(
        c,
        [
          [0, 0.054, 0],
          [ux * size * 0.825, 0.055, uz * size * 0.82],
          [ux * size * 1.51, rise + i * 0.01, uz * size * 1.44],
        ],
        [0.043, 0.061, 0.001],
        10,
        3,
      );
    }
  }
  if (kind === "warrior") {
    for (const i of [-1, 0, 1])
      s.tube(
        i === 0 ? gold : steel,
        [
          [d * 0.112, 0.04, i * 0.089],
          [d * 0.167, 0.097, i * 0.12],
          [d * 0.226, 0.162, i * 0.15],
        ],
        [0.039, 0.028, 0.001],
        10,
      );
  }
  jewel(s, d * 0.014, 0.004, -size - 0.014, 0.045, relic ? "g" + relic : stone);
  s.finish();
  const cuff = new Sculpt(elbow, "vambrace");
  cuff.tube(
    knight ? armor : caster ? cloth : leather,
    [
      [0, 0.003, 0],
      [0.02 * d, -0.062, -0.069],
      [0.04 * d, -0.131, -0.157],
      [0.053 * d, -0.181, -0.211],
    ],
    [0.071, caster ? 0.122 : 0.101, caster ? 0.127 : 0.085, caster ? 0.13 : 0.067],
    16,
    3,
  );
  for (const at of [0.27, 0.67, 0.84]) {
    const radius = (caster ? 0.116 : knight ? 0.113 : 0.108) - (caster ? -0.013 : 0.041) * at;
    cuff.tube(
      at === 0.67 ? bronze : gold,
      [
        [0.052 * d * at, -0.196 * at, -0.225 * at],
        [0.052 * d * at, -0.196 * at - 0.015, -0.225 * at - 0.017],
      ],
      radius,
      14,
    );
  }
  cuff.finish();
  const glove = new Sculpt(hand, "grip");
  const gloveColor = knight ? mail : kind === "rogue" ? boot : caster ? skins[kind] : leather;
  glove.orb(gloveColor, [0, 0, 0.007], [0.079, 0.088, 0.068]);
  for (let i = 0; i < 4; i++) {
    const y = 0.047 - i * 0.032;
    glove.orb(knight ? armor : gloveColor, [0.013 * d, y, -0.041], [0.057, 0.022, 0.04], [0, 0, d * 0.12], 10);
  }
  glove.orb(gloveColor, [-d * 0.043, 0.032, -0.039], [0.028, 0.051, 0.035], [0.15, 0, -0.4 * d], 12);
  glove.finish();
  return { arm, elbow, hand, d };
}

function makeLeg(root: TransformNode, kind: string, d: number) {
  const [, lining, armor, , w] = palettes[kind];
  const knight = kind === "warrior" || kind === "paladin";
  const x = 0.137 * w * d;
  const leg = joint(root, "hip-" + d, x, 0.745, 0);
  const knee = joint(leg, "knee", d * 0.027, -0.33, 0);
  const foot = joint(knee, "ankle", d * 0.024, -0.33, 0);
  const thigh = new Sculpt(leg, "leg-" + d);
  thigh.tube(
    lining,
    [
      [0, 0.033, 0],
      [d * 0.009, -0.131, 0],
      [d * 0.023, -0.247, 0],
      [d * 0.027, -0.328, 0],
    ],
    [0.113, 0.12, 0.099, 0.085],
    16,
    3,
  );
  thigh.finish();
  const shin = new Sculpt(knee, "greave");
  shin.loft(
    knight ? armor : boot,
    [
      [-0.343, 0.078, 0.079, 0.023 * d],
      [-0.302, 0.078, 0.077, 0.022 * d],
      [-0.209, 0.09, 0.092, 0.017 * d, 0.004],
      [-0.114, 0.112, 0.111, 0.011 * d, 0.01],
      [-0.035, 0.095, 0.102, 0, 0.011],
      [0.013, 0.079, 0.09],
    ],
    18,
  );
  band(shin, gold, -0.079, 0.114, 0.117, 0.027, 0.014 * d);
  band(shin, bronze, -0.268, 0.091, 0.092, 0.026, 0.021 * d);
  shin.orb(knight ? dark : leather, [0, 0, -0.022], [0.112, 0.105, 0.106]);
  shin.orb(knight ? armor : bronze, [0, -0.01, -0.074], [0.09, 0.098, 0.07]);
  shin.tube(
    gold,
    [
      [0.022 * d, -0.31, -0.077],
      [0.012 * d, -0.122, -0.096],
      [0, -0.049, -0.142],
      [0, 0.039, -0.123],
    ],
    [0.006, 0.013, 0.014, 0.004],
  );
  shin.finish();
  const shoe = new Sculpt(foot, "boot-" + d);
  shoe.loft(
    "#211925",
    [
      [-0.085, 0.102, 0.164, 0, -0.056],
      [-0.067, 0.109, 0.169, 0, -0.059],
      [-0.04, 0.105, 0.164, 0, -0.059],
    ],
    18,
    0.78,
  );
  shoe.loft(
    boot,
    [
      [-0.05, 0.106, 0.161, 0, -0.058],
      [-0.015, 0.104, 0.158, 0, -0.055],
      [0.036, 0.092, 0.117, 0, -0.024],
      [0.078, 0.075, 0.078],
    ],
    18,
    0.77,
  );
  shoe.orb(knight ? armor : leather, [0, -0.012, -0.144], [0.104, 0.056, 0.084], [0.034, 0, 0], 16);
  shoe.finish();
  return { leg, knee, foot, d };
}

type Rig = {
  chest: TransformNode;
  neck: TransformNode;
  cloak: TransformNode;
  arms: ReturnType<typeof makeArm>[];
  legs: ReturnType<typeof makeLeg>[];
};
export function createHero(root: TransformNode, kind: string, relic?: string) {
  const chest = joint(root, "spine", 0, 0.806, 0);
  const upper = joint(chest, "upper", 0, -0.806, 0);
  const neck = joint(upper, "head", 0, 1.625, -0.031);
  const cape = joint(upper, "mantle", 0, 1.294, 0.126);
  mantle(upper, kind);
  cloak(joint(cape, "folds", 0, -1.294, -0.126), kind);
  head(neck, kind);
  const arms = sides.map((d) => makeArm(upper, kind, d, relic));
  const legs = sides.map((d) => makeLeg(root, kind, d));
  equip(kind, arms[0].hand, arms[1].hand);
  root.metadata.rig = { chest, neck, cloak: cape, arms, legs } satisfies Rig;
  poseHero(root, 0, 0, 0, 0, false, false, "right", false);
}

// The wrist is a child of the elbow and keeps a separate grip rotation.
// Solve both knees against a planted shoe so dropping the torso doesn't
// pull the feet through the floor.
export function poseHero(
  root: TransformNode,
  time: number,
  phase: number,
  move: number,
  swing: number,
  cast: boolean,
  spin: boolean,
  hand: string,
  lobby: boolean,
) {
  const rig: Rig | undefined = root.metadata.rig;
  if (!rig) return;
  const { chest, neck, arms, legs } = rig;
  const kind = root.metadata.classId;
  const strike = Math.sin(Math.PI * Math.min(1, swing));
  const breathing = Math.sin(time * 2.14);
  const step = Math.sin(phase);
  const bob = breathing * 0.009 * (1 - move) + Math.abs(step) * 0.047 * move;
  const left = hand === "left" ? -1 : 1;
  const blend = lobby ? 1 : Math.min(1, root.getScene().getEngine().getDeltaTime() * 0.02);
  const bend = kind === "rogue" ? 0.116 : kind === "hunter" ? 0.054 : 0.014;
  const forward = cast ? -0.1 : -bend - move * 0.156 - strike * 0.17;
  chest.position.y = 0.806 + bob;
  chest.rotation.x += (forward - chest.rotation.x) * blend;
  chest.rotation.y = (lobby ? 0.109 : 0) - step * move * 0.145 + strike * 0.49 * left;
  chest.rotation.z = step * move * 0.03;
  neck.rotation.x = -chest.rotation.x * 0.66 + breathing * 0.019 - (cast ? 0.17 : 0);
  neck.rotation.y = (lobby ? -0.057 + Math.sin(time * 0.89) * 0.106 : 0) - chest.rotation.y * 0.53;
  rig.cloak.rotation.x = -(move * 0.48 + 0.033 + Math.sin(time * 2) * 0.037);
  rig.cloak.rotation.z = 0.04 * Math.sin(time * 1.72) + step * 0.086 * move;
  for (const { arm, elbow, hand: grip, d } of arms) {
    const hits = d === left ? strike : 0;
    const reach = cast ? 0.96 + Math.sin(time * 8 + d) * 0.074 : hits * 0.95;
    const idle = Math.sin(time * 2.14 + 0.6 * d);
    const guard = kind === "warrior" || kind === "paladin" ? 0.17 : kind === "rogue" ? 0.2 : 0;
    const targetX = idle * 0.045 - move * d * step * 0.5 + reach + guard * (1 - move) * (1 - hits);
    const targetZ = d * ((lobby ? 0.026 : 0.012) + idle * 0.017 + (spin ? 1 : cast ? 0.32 : hits * 0.21));
    arm.rotation.x += (targetX - arm.rotation.x) * blend;
    arm.rotation.z += (targetZ - arm.rotation.z) * blend;
    arm.rotation.y = hits * 0.64 * d;
    elbow.rotation.x = idle * 0.03 + move * 0.2 + (cast ? 0.26 : hits * 0.24);
    grip.rotation.x =
      -guard * (1 - move) * (1 - hits) - elbow.rotation.x * 0.66 - (cast ? 0.42 : hits * 1.9) + move * step * d * 0.22;
    grip.rotation.z = -arm.rotation.z * 0.39;
  }
  for (const { leg, knee, foot, d } of legs) {
    const lift = Math.max(0, d * Math.cos(phase)) * move;
    const z = d * (0.077 * (1 - move) - step * 0.262 * move);
    const drop = 0.66 - lift * 0.159 - 0.056 * move;
    const half = Math.acos(Math.min(1, Math.hypot(z, drop) / 0.66));
    const pitch = Math.atan2(-z, drop) + half;
    leg.rotation.x = pitch;
    knee.rotation.x = -2 * half;
    foot.rotation.x = -pitch + 2 * half - 0.19 * lift;
    foot.rotation.y = -d * (0.236 - 0.15 * move);
  }
}
