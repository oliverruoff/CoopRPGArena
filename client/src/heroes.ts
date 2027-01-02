import { stroke, twoHandStrike, oneHandStrike, holdHaft, type HaftPose } from "./melee";
import { gearLight } from "./hero-light";
import { heraldry } from "./regalia";
import { approach, hipHeight, rebound, stride } from "./stride";
import { visuals } from "./visuals";
import type { Mesh, ShaderMaterial } from "@babylonjs/core";
import { darkArmor, abyssRobe, darkShoulder } from "./dark-heroes";
import { groveArmor, groveRobe, briars } from "./druid";
import { nightArmor, thorn } from "./rogue";
import { graveArmor, graveRobe, arcaneMantle, bone } from "./undead";
import { stormArmor, stormRobe, stormShoulder } from "./shaman";
import { forgeArmor, forgeHelm, forgeShoulder, forgeGreave } from "./warrior";
import { priestArmor, priestRobe, sunMantle } from "./priest";
import { paladinArmor, pauldron, vestments } from "./paladin";
import { jumpStyles, type JumpFrame } from "./jump";
import { smooth, techniques, type Action } from "./techniques";
import { TransformNode, Vector3, Quaternion, type AbstractMesh } from "@babylonjs/core";
import { Sculpt, type Point, type Row } from "./sculpt";
import { head, jewel, sides, skins, gold, pale, steel, bronze, dark } from "./hero-head";
import { equip } from "./hero-weapons";
import { casterWeapons } from "./caster-weapons";
import { plateWeapons } from "./plate-weapons";
import { scoutWeapons } from "./scout-weapons";
import { holdReins, poseWarhorse } from "./warhorse";
import { armorTheme, armorPaint, type ArmorSet, type ArmorTheme } from "./armor-sets";
import { casterArmor, casterRobe, casterShoulder } from "./caster-armor";
import { martialArmor, martialGreave, martialRobe, martialShoulder } from "./martial-armor";

const mail = "m#424e66",
  leather = "#62312b",
  boot = "#34202a",
  ivory = "#f3e7d4";
const palettes: Record<string, [string, string, string, string, number]> = {
  // Clothing, lining, lacquer or metal, inlaid stone, shoulder width
  warlock: ["#6e173c","#27122b","m#4a1f46","g#ff6121",.98],
  deathknight: ["#242c49","m#1c1e39","m#414e69","g#22bfff",1.14],
  warrior: ["#602f24", "m#2f2226", "m#473431", "g#ff9716", 1.14],
  hunter: ["#821b39", "#251c34", "m#50385d", "g#21cbb9", 0.85],
  priest: ["#557da4", "#262837", "m#c8d6ed", "g#35e2df", 0.84],
  mage: ["#421e53", "#211437", "m#693686", "g#48deff", 0.95],
  rogue: ["#43121c", "#1a1621", "m#332930", "g#ff2211", 1.08],
  druid: ["#579740", "#354427", "m#a15736", "g#beff62", 1.01],
  shaman: ["#221c54", "#574a22", "m#414761", "g#53e4ff", 1.05],
  paladin: ["#811821", "#25202a", "m#352731", "g#ffdc62", 1],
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
  const knight = kind === "deathknight" || kind === "warrior" || kind === "paladin";
  const caster = kind === "warlock" || kind === "priest" || kind === "mage";
  const robe = caster || kind === "druid";
  const s = new Sculpt(root, "body");
  const surface = knight || kind === "hunter" ? armor : kind === "rogue" ? "#302539" : cloth;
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
  if (kind === "hunter") {
    for (const d of sides) {
      s.tube("m#c6afcc", [[0,1.076,-0.21],[0.134*d,1.125,-0.194],[0.22*d,1.205,-0.119]], [0.019,0.012,0.004],10,4);
      s.tube(armor, [[0,0.94,-0.165],[0.115*d,1.008,-0.14],[0.19*d,1.09,-0.104]], [0.029,0.047,0.01],12,4);
    }
    jewel(s,0,1.065,-0.216,0.043,stone);
  }
  // Belt and pouches.
  band(s, boot, 0.835, 0.246 * w, 0.189, 0.124);
  band(s, kind === "hunter" ? lining : leather, 0.842, 0.251 * w, 0.19, 0.085);
  band(s, gold, 0.892, 0.244 * w, 0.18, 0.014);
  for (const d of sides) {
    s.orb(boot, [d * 0.229 * w, 0.803, 0.025], [0.087, 0.104, 0.128], [0, 0, d * 0.12]);
    s.orb(kind === "hunter" ? armor : leather, [d * 0.237 * w, 0.826, -0.022], [0.084, 0.069, 0.101]);
    s.orb(gold, [d * 0.249 * w, 0.819, -0.124], [0.019, 0.018, 0.012]);
    s.orb(bronze, [d * 0.13 * w, 0.836, -0.172], [0.02, 0.051, 0.018]);
  }
  jewel(s, 0, 0.836, -0.204, 0.056, stone);
  // A fluted hem, interrupted by layered hip plates on heavy armour.
  const length = robe ? 0.108 : kind === "rogue" ? 0.627 : 0.535;
  const width = robe ? 0.392 : 0.307;
  const robeDepth = robe ? 0.294 : 0.218;
  const hem = kind === "hunter" ? armor : kind === "priest" ? ivory : lining;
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
  s.finish();
}

function cloak(root: TransformNode, kind: string, upper:TransformNode) {
  const trim = kind === "hunter" ? "m#b799b6" : gold;
  const [cloth, , , stone] = palettes[kind];
  const s = new Sculpt(root, "cape");
  const end = kind === "rogue" ? 0.532 : 0.176;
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
  s.tube(trim, border, 0.008, 6, 1);
  for (const d of sides) {
    s.tube(trim, [point(d, 0.025, 0), point(d, 0.41, 0), point(d, 0.72, 0), point(d, 0.94, 0)], 0.008);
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
  s.orb(trim, [0, 1.044, 0.311], [0.065, 0.095, 0.025]);
  s.orb(stone, [0, 1.044, 0.327], [0.041, 0.066, 0.02]);
  for(const d of sides) {
    s.tube(trim,[point(0,.158,1.39),point(.44*d,.247,1.46),point(.811*d,.39,1.25)],[.007,.014,.003]);
    s.tube(stone,[point(0,.22,1.44),point(.094*d,.288,1.56),point(0,.352,1.43)],[.003,.015,.001]);
  }
  const fabric=s.finish();
  if (kind === "hunter") {
    const q = new Sculpt(upper, "quiver");
    q.tube(
      "m#352039",
      [
        [-0.158, 0.693, 0.36],
        [0.23, 1.281, 0.299],
      ],
      [0.076, 0.101],
      16,
    );
    q.tube(
      trim,
      [
        [0.212, 1.254, 0.305],
        [0.237, 1.293, 0.301],
      ],
      0.108,
      16,
    );
    for (let j = 0; j < 5; j++) {
      const x = 0.162 + j * 0.032,
        h = 1.54 + (j % 3) * 0.06;
      q.tube(
        boot,
        [
          [x, 1.24, 0.317],
          [x + 0.184, h, 0.348],
        ],
        0.009,
      );
      q.tube(
        j % 2 ? ivory : "#9cc4d5",
        [
          [x + 0.12, h - 0.092, 0.339],
          [x + 0.17, h - 0.025, 0.343],
          [x + 0.2, h, 0.346],
        ],
        [0.007, 0.027, 0.001],
      );
    }
    q.finish().position.z=.049;
    const pin = new Sculpt(upper, "cloak-pin");
    jewel(pin, -0.186, 1.294, -0.212, 0.049, stone);
    pin.finish();
  }
  return fabric.material as ShaderMaterial;
}

const martial = new Set(["warrior", "paladin", "hunter", "rogue", "deathknight"]);
function makeArm(root: TransformNode, kind: string, d: number, relic?: string, theme?: ArmorTheme) {
  const [cloth, lining, armor, stone, w] = palettes[kind];
  const knight = kind === "deathknight" || kind === "warrior" || kind === "paladin";
  const x = 0.322 * w;
  // Separate clavicle lift keeps the shoulder plate attached to the chest
  // while the humerus and forearm work beneath it.
  const clavicle=joint(root, "clavicle-"+d, 0, 0, 0);
  const arm = joint(clavicle, d === 1 ? "right-arm" : "left-arm", x * d, 1.279, 0);
  const reach = d * (0.441 - x);
  const elbow = joint(arm, "elbow", reach, -0.246, -0.022);
  const hand = joint(elbow, "wrist", 0.052 * d, -0.196, -0.225);
  const s = new Sculpt(arm, "sleeve");
  const caster = kind === "warlock" || kind === "priest" || kind === "mage";
  const armCircumference = kind === "mage" ? .043 : knight ? 0.107 : 0.083;
  s.tube(
    kind === "mage" ? bone : kind === "rogue" ? boot : lining,
    [
      [0, 0, 0],
      [reach * 0.63, -0.127, 0.004],
      [reach, -0.253, -0.021],
    ],
    [armCircumference * 0.9, armCircumference, armCircumference * 0.76],
    14,
    3,
  );
  s.orb(kind === "mage" ? bone : knight || kind === "priest" ? dark : boot, [reach, -0.247, -0.023], [0.091, 0.084, 0.093]);
  if (theme) {
    // Keep large ornamental pieces on the torso so a raised weapon or a
    // two-handed cast never swings a spike through the wearer's face.
    const shoulder = joint(clavicle, "shoulder-" + d, x*d, 1.279, 0);
    const shell = new Sculpt(shoulder, theme.set + "-pauldron");
    const build = martial.has(kind) ? martialShoulder : casterShoulder;
    build(shell,d,theme,relic);
    shell.finish();
  } else if (kind === "paladin" || kind === "deathknight") {
    const shoulder = joint(clavicle, "shoulder-" + d, x*d, 1.279, 0);
    const shell = new Sculpt(shoulder, "pauldron");
    if (kind === "deathknight") darkShoulder(shell,d,false);
    else pauldron(shell, d, relic);
    shell.finish();
  } else if (kind === "warlock") {
    darkShoulder(s,d,true);
  } else if (kind === "warrior") {
    forgeShoulder(s,d,relic);
  } else if (kind === "shaman") {
    stormShoulder(s,d,relic);
  } else if (kind === "mage") {
    arcaneMantle(s,d,relic);
  } else if (kind === "rogue") {
    thorn(s,d,relic);
  } else if (kind === "druid") {
    briars(s,d,relic);
  } else if (kind === "priest") {
    sunMantle(s, d, relic);
  } else {
    const size = knight ? 0.207 : caster ? 0.144 : kind === "rogue" ? 0.129 : kind === "hunter" ? 0.178 : 0.158;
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
    band(s, kind === "hunter" ? "m#d4c6db" : gold, -0.056, size + 0.004, size + 0.004, 0.031, d * 0.031);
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
    if (kind === "hunter") {
      // Layered, swept silver vanes and an inset skull on each pauldron.
      for (const z of [-1, 1]) {
        for (const offset of [0, -0.072]) {
          const ridge: Point[] = [[0, offset, z * size], [0.104*d, offset+0.048, z*0.144],
            [0.186*d, offset+0.035, z*0.085], [0.284*d, offset+0.128, z*0.042]];
          s.tube(armor, ridge, [0.036,0.058,0.053,0.001], 14, 4);
          s.tube("m#c9b5cf", ridge.map(([x,y,w]): Point=>[x,y-0.032,w+0.022*z]), [0.012,0.016,0.013,0.001], 10, 4);
        }
      }
      const skull = "m#c5b5c5";
      s.orb(skull, [d*0.038,0.051,-0.183], [0.079,0.069,0.039]);
      for (const side of sides) {
        s.orb("#24152b", [d*0.038+side*0.032,0.046,-0.216], [0.024,0.019,0.01], [0,0,side*0.33]);
        s.orb("g#ed315f", [d*0.038+side*0.032,0.046,-0.225], [0.01,0.008,0.005]);
      }
      for (const tooth of [-1,0,1]) s.orb(skull,[d*0.038+tooth*0.019,0.002,-0.212],[0.009,0.026,0.009]);
    } else if (kind === "druid" || kind === "rogue") {
      for (let i = 0; i < 4; i++) {
        const a = (i / 3) * 2.52 - 1.26;
        const ux = Math.cos(a) * d,
          uz = Math.sin(a);
        const c =
          kind === "druid"
            ? i % 2
              ? "#387444"
              : "#76ae45"
            : kind === "rogue"
              ? i % 2
                ? mail
                : "#62467d"
              : ivory;
        const rise = kind === "druid" ? 0.139 : -0.101;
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
    if (kind !== "hunter" || relic) jewel(s, d * 0.014, 0.004, -size - 0.014, 0.045, relic ? "g" + relic : stone);
  }
  s.finish();
  const cuff = new Sculpt(elbow, "vambrace");
  cuff.tube(
    kind === "druid" ? "m#6c482d" : kind === "rogue" ? armor : kind === "shaman" ? "m#73612e" : kind === "paladin" ? "m#921b18" : knight || kind === "hunter" ? armor : caster ? cloth : leather,
    [
      [0, 0.003, 0],
      [0.02 * d, -0.062, -0.069],
      [0.04 * d, -0.131, -0.157],
      [0.053 * d, -0.181, -0.211],
    ],
    kind === "mage" ? [.047,.074,.09,.121] : [0.071, caster ? 0.122 : 0.101, caster ? 0.127 : 0.085, caster ? 0.13 : 0.067],
    16,
    3,
  );
  for (const at of [0.27, 0.67, 0.84]) {
    const radius = kind === "mage" ? .056+.069*at : kind === "priest" ? .126 + .012 * at : (caster ? 0.116 : knight ? 0.113 : 0.108) - (caster ? -0.013 : 0.041) * at;
    cuff.tube(
      kind === "rogue" ? "m#78111a" : kind === "shaman" ? "m#3c3440" : kind === "hunter" ? pale : at === 0.67 ? bronze : gold,
      [
        [0.052 * d * at, -0.196 * at, -0.225 * at],
        [0.052 * d * at, -0.196 * at - 0.015, -0.225 * at - 0.017],
      ],
      radius,
      14,
    );
  }
  if (kind === "priest") {
    const inset = new Sculpt(elbow, "cuff-gem");
    jewel(inset, 0, 0, -.133, .049, stone);
    const setting = inset.finish();
    setting.position.set(.03*d, -.107, -.123);
    setting.rotation.x = .86;
  }
  if (kind === "warrior") {
    cuff.tube(armor, [[0,0,0],[.018*d,-.061,-.067],[.052*d,-.166,-.191]],[.129,.151,.093],16,1);
    cuff.tube("m#a17c55", [[0,0,0],[.01*d,-.026,-.029]],[.14,.152],16,1);
    for(let i=0;i<3;i++) cuff.orb("m#d29750",[d*(.102+i*.004),.025-i*.043,-.131-i*.025],[.013,.013,.013],undefined,8);
  }
  cuff.finish();
  const glove = new Sculpt(hand, "grip");
  const gloveColor = kind === "mage" ? bone : kind === "hunter" || kind === "priest" ? lining : knight ? mail : kind === "rogue" ? boot : caster ? skins[kind] : leather;
  glove.orb(gloveColor, [0, 0, 0.007], [0.079, 0.088, 0.068]);
  for (let i = 0; i < 4; i++) {
    const y = 0.047 - i * 0.032;
    const length=[.069,.074,.071,.058][i];
    glove.tube(knight ? armor : gloveColor,[[d*.053,y,.009],[d*length,y,-.035],[d*.039,y,-.068],[-d*.022,y,-.065]],
      [.015,.019,.018,.012],7,2);
    glove.detailOnly(()=>glove.orb(knight||kind==="rogue"?steel:gloveColor,[d*length,y,-.039],[.014,.016,.018],undefined,8));
  }
  glove.orb(gloveColor, [-d * 0.043, 0.032, -0.039], [0.028, 0.051, 0.035], [0.15, 0, -0.4 * d], 12);
  glove.finish();
  return { clavicle, arm, elbow, hand, d };
}

function makeLeg(root: TransformNode, kind: string, d: number, theme?: ArmorTheme) {
  const [, lining, armor, , w] = palettes[kind];
  const armored = kind === "rogue" || kind === "mage" || kind === "shaman" || kind === "hunter" || kind === "deathknight" || kind === "warrior" || kind === "paladin";
  const x = 0.137 * w * d;
  const leg = joint(root, "hip-" + d, x, 0.745, 0);
  leg.scaling.setAll(1.1);
  const knee = joint(leg, "knee", d * 0.027, -0.33, 0);
  const foot = joint(knee, "ankle", d * 0.024, -0.33, 0);
  // The lower boot becomes visible under the raised hem during toe-off.
  if (robedHeroes[kind]) {
    const ankle = new Sculpt(knee, "ankle-wrap");
    ankle.tube(lining, [[.024*d,-.336,0],[.015*d,-.172,0],[0,-.041,0]], [.072,.081,.093], 12, 1);
    ankle.tube(kind==="shaman"?steel:gold,[[.02*d,-.268,0],[.02*d,-.248,0]],.081,10,1);
    ankle.finish();
  } else {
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
    if (kind === "warrior") {
      for(const f of sides) thigh.tube("m#80604b",[[d*.109,0,f*.059],[d*.091,-.127,f*.109],[d*.048,-.231,f*.094]],[.019,.013,.004]);
    }
    thigh.finish();
    const shin = new Sculpt(knee, "greave");
    shin.loft(
      armored ? armor : boot,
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
    band(shin, kind === "rogue" ? "m#82101a" : kind === "hunter" ? pale : gold, -0.079, 0.114, 0.117, 0.027, 0.014 * d);
    band(shin, kind === "druid" ? "#443323" : kind === "rogue" || kind === "hunter" ? armor : bronze, -0.268, 0.091, 0.092, 0.026, 0.021 * d);
    shin.orb(armored ? dark : leather, [0, 0, -0.022], [0.112, 0.105, 0.106]);
    shin.orb(armored ? armor : bronze, [0, -0.01, -0.074], [0.09, 0.098, 0.07]);
    shin.tube(
      kind === "rogue" ? armor : kind === "hunter" ? pale : gold,
      [
        [0.022 * d, -0.31, -0.077],
        [0.012 * d, -0.122, -0.096],
        [0, -0.049, -0.142],
        [0, 0.039, -0.123],
      ],
      [0.006, 0.013, 0.014, 0.004],
    );
    if (theme) martialGreave(shin,d,theme);
    else if (kind === "hunter") {
      shin.orb("g#25b7b0", [0,-0.01,-0.148], [0.023,0.042,0.013]);
      shin.tube(armor, [[0,0,-0.097],[0.051*d,0.064,-0.108],[0.092*d,0.129,-0.09]], [0.054,0.036,0.001]);
    } else if (kind === "warrior") forgeGreave(shin,d);
    shin.finish();
  }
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
  shoe.orb(kind === "druid" ? skins.druid : kind === "priest" ? pale : kind === "paladin" ? gold : armored ? armor : leather, [0, -0.012, -0.144], [0.104, 0.056, 0.084], [0.034, 0, 0], 16);
  // The sabaton bends visually at the toe and catches the key light
  // as the foot rolls forward. Keep both lames in the boot draw.
  if(!robedHeroes[kind]) shoe.detailOnly(()=>{
    const edge = kind==="hunter"?pale:kind==="rogue"?"m#a63732":bronze;
    for(const z of [-.097,-.153]){
      shoe.tube(edge, [[-.096,-.029,z],[-.066,.028,z],[0,.047,z],[.066,.028,z],[.096,-.029,z]],.009,6,2);
    }
    shoe.tube(edge,[[d*.074,-.005,.047],[d*.083,.041,.013],[d*.093,.057,-.036]],[.015,.022,.014],6,1);
  });
  shoe.finish();
  return { leg, knee, foot, d };
}

type Rig = {
  pelvis: TransformNode;
  pennant?: TransformNode;
  fabric: Vector3;
  hem: Vector3;
  light: Mesh;
  lastPose:number;
  charge:number;
  sprint:number;
  braked:number;
  stowed?: TransformNode[];
  lastBlow?: HaftPose;
  interrupt?: HaftPose;
  archery?: { bow: AbstractMesh; arrow: AbstractMesh; string: AbstractMesh };
  chest: TransformNode;
  neck: TransformNode;
  cloak: TransformNode;
  arms: ReturnType<typeof makeArm>[];
  legs: ReturnType<typeof makeLeg>[];
};
const robedHeroes: Record<string, [(body: TransformNode, neck: TransformNode) => void, (root: TransformNode) => void]> = {
  warlock: [darkArmor, abyssRobe],
  druid: [groveArmor, groveRobe],
  mage: [graveArmor, graveRobe],
  paladin: [paladinArmor, vestments],
  shaman: [stormArmor, stormRobe],
  priest: [priestArmor, priestRobe],
};

export function createHero(root: TransformNode, kind: string, relic?: string, armorSet: ArmorSet = "default") {
  const theme = armorTheme(kind,armorSet);
  root.metadata.armorSet = theme?.set ?? "default";
  if (theme) root.metadata.armorPaint = armorPaint(theme,skins[kind],relic);
  const model = kind === "rogue" ? joint(root,"gnome",0,0,0) : root;
  if (kind === "rogue") model.scaling.set(.81,.645,.81);
  const pelvis = joint(model,"pelvis",0,hipHeight,0);
  const legRoot = joint(pelvis,"hips",0,-hipHeight,0);
  const chest = joint(model, "spine", 0, 0.806, 0);
  chest.scaling.set(.936, .966, .962);
  const upper = joint(chest, "upper", 0, -0.806, 0);
  const neck = joint(upper, "head", 0, 1.625, -0.031);
  neck.scaling.setAll(.90);
  const cape = joint(upper, "mantle", 0, .771, .288);
  const fabric=new Vector3(), hem=new Vector3();
  if (kind === "deathknight") {
    darkArmor(upper,neck,false);
  } else if (kind === "warrior") {
    forgeHelm(neck);
    forgeArmor(upper);
  } else if (kind === "rogue") {
    neck.scaling.set(1.19,1.32,1.19);
    neck.position.y = 1.72;
    nightArmor(upper,neck);
  } else if (robedHeroes[kind]) {
    const [armor, robe] = robedHeroes[kind];
    armor(upper, neck);
    cape.parent = root;
    cape.position.set(0, .806, 0);
    const skirt = joint(cape, "skirts", 0, -.806, 0);
    robe(skirt);
    if (theme) {
      if (kind === "paladin") martialRobe(skirt, theme);
      else casterRobe(skirt, theme);
    }
    for(const panel of skirt.getChildMeshes()) (panel.material as ShaderMaterial).setVector3("cloth",hem);
  } else {
    mantle(upper, kind);
    cloak(joint(cape, "folds", 0, -.771, -.288), kind, upper).setVector3("cloth",fabric);
    head(neck, kind);
  }
  const pennant = kind!=="hunter" ? joint(upper,"streamer",0,1.323,.241) : undefined;
  if(pennant) {
    const panel=heraldry(pennant,kind,palettes[kind][3],theme);
    (panel.material as ShaderMaterial).setVector3("cloth",fabric);
  }
  const arms = sides.map((d) => makeArm(upper, kind, d, relic, theme));
  const legs = sides.map((d) => makeLeg(legRoot, kind, d, theme));
  const left = arms[0].hand, right = arms[1].hand, tank = root.metadata.combatRole === "tank";
  if (theme) {
    delete root.metadata.armorPaint;
    if (kind === "warrior" || kind === "paladin" || kind === "deathknight") plateWeapons(theme, left, right, tank);
    else if (kind === "hunter" || kind === "rogue" || kind === "shaman") scoutWeapons(theme, left, right);
    else casterWeapons(theme, left, right);
    const build = martial.has(kind) ? martialArmor : casterArmor;
    build(upper,neck,theme);
  } else equip(kind, left, right, tank);
  const prop = (suffix:string) => root.getChildMeshes().find(m=>m.name.endsWith("-"+suffix))!;
  const archery = kind==="hunter" ? {bow:prop("bow"),arrow:prop("arrow"),string:prop("bow-string")} : undefined;
  const light=gearLight(root,neck,arms,relic??theme?.glow??palettes[kind][3],!!(theme||relic));
  root.metadata.rig = { chest, neck, pelvis, cloak: cape, arms, legs, archery, pennant, fabric, hem, light,
    lastPose:-1, charge:0, sprint:0, braked:-1 } satisfies Rig;
  poseHero(root, 0, 0, 0, false, false);
}

// The wrist is a child of the elbow and keeps a separate grip rotation.
// Solve both knees against a planted shoe so dropping the torso doesn't
// pull the feet through the floor.
export function poseHero(
  root: TransformNode,
  time: number,
  phase: number,
  move: number,
  spin: boolean,
  lobby: boolean,
) {
  const rig: Rig | undefined = root.metadata.rig;
  if (!rig) return;
  const { chest, neck, arms, legs } = rig;
  const kind = root.metadata.classId;
  const dt = rig.lastPose < 0 ? 0 : Math.min(.25,Math.max(0,time-rig.lastPose));
  rig.lastPose = time;
  rig.light.setEnabled(visuals.gear && !root.metadata.wasStealthed && root.rotation.x<.6);
  if (!root.metadata.charging && rig.charge===1) rig.braked=time;
  rig.charge=approach(rig.charge,!!root.metadata.charging,dt);
  rig.sprint=approach(rig.sprint,!!root.metadata.sprinting,dt);
  const charge=smooth(rig.charge), run=smooth(rig.sprint);
  const brake=rebound(time-rig.braked);
  const twoHanded = kind === "deathknight" ||
    (root.metadata.combatRole !== "tank" && (kind === "paladin" || kind === "warrior"));
  const horse: TransformNode | undefined = root.metadata.warhorse;
  const casting = root.metadata.castId as string | undefined;
  const mounting = casting === "emberfall_warhorse";
  const banner = casting === "suncrest_capture";
  const swimming = root.metadata.swimming as number | undefined;
  const freeSwim = swimming && !casting && !root.metadata.action;
  // IK orientations are rebuilt from this frame's gait. On recovery or
  // a mount transition no previous quaternion may override the Euler pose.
  for (const {arm, elbow, hand} of arms) {
    arm.rotationQuaternion = elbow.rotationQuaternion = hand.rotationQuaternion = null;
  }
  rig.pelvis.position.z = 0;
  const stowing=horse?.isEnabled() || mounting || banner || freeSwim;
  if(visuals.motion) rig.fabric.set(time*5.8,.061+.145*move+.113*charge,.046*Math.sin(time*1.6)+.079*move*Math.sin(phase-.83));
  else rig.fabric.setAll(0);
  rig.hem.setAll(0);
  if (stowing) {
    rig.lastBlow = rig.interrupt = undefined;
    rig.pennant?.rotation.set(-.37-.58*move,0,0);
    rig.light.setEnabled(false);
    rig.pelvis.rotation.setAll(0);
    rig.pelvis.position.x=0;
    for(const {clavicle} of arms) clavicle.position.setAll(0);
    for(const {leg} of legs) leg.scaling.setAll(1);
    if (!rig.stowed) {
      rig.stowed = arms.flatMap(({ hand }) => hand.getChildTransformNodes(true, node => !node.name.endsWith("-grip")));
      for (const weapon of rig.stowed) weapon.setEnabled(false);
    }
    if (!horse?.isEnabled()) {
      poseBattleground(rig,kind,phase,move,mounting,banner,root.metadata.castProgress??0,swimming??0);
      return;
    }
    const seat = poseWarhorse(horse,time,phase,move,root.metadata.jump);
    const lean = .085+.13*move+.28*(root.metadata.jump?.tuck ?? 0);
    chest.position.set(0,seat / (kind === "rogue" ? .645 : 1),0);
    chest.rotation.set(-lean-.034*Math.sin(phase*1.24)*move,0,0);
    neck.rotation.set(lean*.84+.021*Math.sin(time*2.7),0,0);
    if (robedHeroes[kind]) {
      rig.cloak.position.y = seat;
      rig.cloak.scaling.set(1.48,.63,1.12);
      rig.cloak.rotation.set(-.05,0,0);
    } else {
      rig.cloak.rotation.set(-.53-.34*move+.055*Math.sin(phase*2),0,.05*Math.sin(time*2));
    }
    for (const { arm, elbow, hand, d } of arms) {
      arm.rotationQuaternion = elbow.rotationQuaternion = hand.rotationQuaternion = null;
      arm.rotation.set(.326,d*.531,-d*.15);
      elbow.rotation.x = .577;
      hand.rotation.set(-.661,0,0);
    }
    holdReins(horse,arms[1].hand);
    for (const {leg,knee,foot,d} of legs) {
      leg.position.y = chest.position.y-.061;
      leg.rotation.set(1.145,-d*.869,0);
      knee.rotation.x = -.948;
      foot.rotation.set(-.207,d*.65,0);
    }
    return;
  }
  if (rig.stowed) {
    for (const weapon of rig.stowed) weapon.setEnabled(true);
    rig.stowed = undefined;
    for (const {leg} of legs) {
      leg.rotation.setAll(0);
      leg.scaling.setAll(1.1);
    }
  }
  const action: Action | undefined = root.metadata.action;
  const age = action ? root.metadata.actionProgress : 1;
  const active = action && age < 1 ? action : undefined;
  const skill = active?.skill ?? (casting ? techniques[casting] : undefined);
  const motion = skill?.motion;
  const contact = skill?.contact ?? 0.42;
  const p = active ? Math.max(0, age) : contact * 0.6;
  const strike = active && !spin ? stroke(active,p,kind,twoHanded,root.metadata.targetSize ?? 1.3) : undefined;
  const ritual = !!skill && !lobby && (active ? root.metadata.charged : casting) &&
    ["mage", "warlock", "shaman", "priest", "paladin"].includes(kind);
  const channel = (active?.id ?? casting) === "mage_arcane_missiles" || casting === "priest_mind_flay";
  const progress = active ? 1 : root.metadata.castProgress ?? 0;
  // Coil into the rear leg, draw the focus behind the shoulder, then
  // uncoil into the impact frame used by the projectile system.
  const wind = smooth((progress - .18) / .64);
  const beat = Math.sin(progress * Math.PI * (channel ? 8 : 2));
  const draw = active ? smooth(p / (contact * .62)) : smooth(progress * (ritual ? 5 : 4));
  const release = active
    ? ritual ? smooth((p / contact - .62) / .38) : smooth((p - contact * .6) / (contact * .64))
    : 0;
  const force = ritual ? (kind === "mage" || kind === "warlock" ? 1 : kind === "shaman" ? .85 : .58) : 0;
  const push = channel ? .52 - .38 * beat : release;
  const recoil = active ? Math.sin(Math.PI * smooth((p - contact) / .29)) : 0;
  const recover = smooth((p - Math.max(0.56, contact * 1.18)) / 0.34);
  const weight = strike ? strike.weight : skill ? (active && root.metadata.charged ? 1 : draw) * (1 - recover) : 0;
  // Carry the decorated limbs clear of the pauldrons. Turn the grip back
  // into the shooting plane as the archer draws the string.
  const carryBow = rig.archery && root.metadata.armorSet !== "default" ? 1 - weight : 0;
  const side = active?.side ?? 1;
  const cut = motion === "cut" || motion === "cross" || motion === "claw";
  const chop = motion === "chop" || motion === "plant" || motion === "stomp";
  const aim = motion === "shoot" || motion === "loft";
  const bolt = !ritual && motion === "thrust" && (kind === "mage" || kind === "priest" || kind === "warlock");
  const snap = active ? smooth((p/contact-.54)/.49) : 0;
  const kickback = active ? Math.sin(Math.PI*smooth((p-contact)/.31)) : 0;
  const up = motion === "loft" ? 1.04 : 0;
  const drive = motion === "jab" || motion === "rush";
  const turn = ritual
    ? force * (-.29 - .39 * wind + .14 * beat + 1.04 * push - .23 * recoil)
    : cut
    ? (release * 1.48 - 0.71) * side
    : chop
      ? (0.7 * release - 0.35) * side
      : aim
        ? 0.72
        : motion === "pull"
          ? 0.51 - release
          : drive
            ? 0.54 * side
            : 0.25 * (release - 0.5);
  const jump: JumpFrame | undefined = root.metadata.jump;
  const style = jumpStyles[kind] ?? jumpStyles.warrior;
  const tuck = Math.min(1,jump?.tuck ?? 0);
  const landing = (jump?.compress ?? 0) * style.landing;
  const balance = tuck * (1 - weight);
  move *= 1 - tuck;
  const breathing = Math.sin(time * 2.14),
    step = Math.sin(phase);
  // A low, uneven stride. Fade out the limp as a jump or spell takes over.
  const undead = kind === "mage" ? 1 - weight : 0;
  const lurch = undead * move;
  const drag = Math.sin(phase - .52);
  // Lowest under load, highest during suspension. Both hip pivots and
  // the spine follow the same centre of mass through contact and recovery.
  const bob = lurch * (.019 * drag - .018 * Math.cos(2 * phase)) +
    breathing * .007 * (1 - move) + (step*step*.094-.082)*move;
  const bend = kind === "mage" ? .16 * undead + lurch * (.26 + .061 * drag) : kind === "rogue" ? 0.116 : kind === "hunter" ? 0.054 : 0.014;
  const crouch = ritual
    ? force * (.14 + .035 * beat - .05 * wind + .045 * push)
    : motion === "plant" ? 0.22 : motion === "stomp" ? 0.14 * release : chop ? 0.09 * release : drive ? 0.08 : 0.024;
  const dip=bob - (strike ? strike.dip : weight*crouch) - landing - .064*brake - .058*charge - .021*run;
  chest.position.y = hipHeight+.061+dip;
  chest.position.x = .023*Math.cos(phase-.28)*move;
  chest.position.z = cut || drive || motion === "chop" ? -.15 * weight * Math.sin(release * Math.PI) : 0;
  chest.rotation.x =
    -bend -
    move * (.218+.071*run) +
    weight *
      (chop
        ? 0.17 - release * (motion === "plant" ? 0.89 : 0.57)
        : aim
          ? 0.08 + up * 0.32
          : drive
            ? -0.36
            : motion === "evade"
              ? 0.33
              : cut
                ? 0.1 - 0.36 * release
                : 0.12 - 0.22 * release);
  chest.rotation.y = (lobby ? 0.109 : 0) - Math.sin(phase-.31) * move * 0.211 * (1 - weight) + weight * turn;
  chest.rotation.z = Math.cos(phase-.29) * move * -.063 + weight * (cut ? side * (0.16 - release * 0.32) : 0);
  // An ability can replace an automatic swing on any frame. Carry its
  // torso and weapon into the next wind-up without delaying contact.
  if (!strike || !twoHanded || !active) rig.lastBlow = rig.interrupt = undefined;
  if (rig.lastBlow && rig.lastBlow.action !== active) rig.interrupt = rig.lastBlow;
  const handover = smooth(p / (contact*.51));
  if (handover >= 1) rig.interrupt = undefined;
  if (strike) {
    chest.position.x += strike.sway;
    chest.position.z = strike.shift;
    chest.rotation.x = -bend - move*(.218+.071*run) + strike.pitch;
    chest.rotation.y = strike.turn - Math.sin(phase-.31)*move*.211*(1-weight);
    chest.rotation.z = strike.roll-.063*move*Math.cos(phase-.29);
    if (rig.interrupt) {
      Vector3.LerpToRef(rig.interrupt.torso, chest.rotation, handover, chest.rotation);
      Vector3.LerpToRef(rig.interrupt.hip, chest.position, handover, chest.position);
    }
    if(visuals.motion) rig.fabric.z += (strike.hips-strike.turn)*.32;
  }
  if (bolt || aim) {
    // Brace into the shot. The drawing elbow and bow hand separate as
    // the string leaves the fingers. Spell foci kick back into the shoulder.
    const recoil = weight * kickback;
    chest.position.z += weight * (bolt ? .064-.197*snap : -.071) + .079*recoil;
    chest.position.y -= weight * (bolt ? .061 : .039);
    chest.rotation.y += weight * (bolt ? -.51+.85*snap : .12) - (bolt?.22:.135)*recoil;
    chest.rotation.x += weight * (bolt ? -.151*snap : -.105) + .122*recoil;
    chest.rotation.z += weight * (bolt ? .132-.196*snap : -.084) + .078*recoil;
  }
  if (motion === "kick") chest.rotation.x += weight * (.24 + .16 * release);
  if (ritual) {
    chest.position.z = force * weight * (.09 * wind - .24 * push + .05 * recoil);
    chest.rotation.x = -bend + weight * force * (-.62 + .44 * wind - .56 * push + .17 * recoil);
    chest.rotation.z = weight * force * (.27 - .5 * wind + .39 * push + .07 * beat);
  }
  if (jump) {
    chest.rotation.x += (jump.pitch * .65 - style.lean * tuck) * (1 - weight) - landing * 1.42;
    chest.rotation.y += balance * style.twist;
    chest.rotation.z -= balance * style.twist * .43;
    chest.position.z += jump.pitch*.11*(1-weight);
  }
  if (kind === "mage") {
    chest.rotation.z += undead * .062 + lurch * .096 * drag;
    chest.rotation.y -= .127 * lurch * drag;
    chest.position.y -= .056 * lurch;
    neck.position.z = -.031 - .063 * undead;
  }
  chest.rotation.x+=.107*brake;
  neck.rotation.x = lurch * (.085 + .042 * Math.sin(2 * phase - .43)) -chest.rotation.x * 0.66 + breathing * 0.019 + up * 0.35 * weight;
  neck.rotation.y = (lobby ? -0.057 + Math.sin(time * 0.89) * 0.106 : 0) - chest.rotation.y * 0.7;
  neck.rotation.y += .051*Math.sin(time*1.31)*(1-weight)*(1-move);
  // The ranger's quiver is buckled to the back. Only the free fabric
  // below it follows the wind, leaving the rigid arrow shafts in place.
  rig.cloak.rotation.x = -(.177*move+.033 + Math.sin(time*2)*.037+.136*weight);
  rig.cloak.rotation.x -= (jump?.cape ?? 0)*.216;
  rig.cloak.rotation.z = 0.04 * Math.sin(time * 1.72) + step * 0.086 * move - weight * turn * 0.34;
  if (ritual) {
    neck.rotation.z = -.65 * chest.rotation.z;
    rig.cloak.rotation.x -= weight * (.28 + .36 * push);
  } else neck.rotation.z = -.61*chest.rotation.z+.023*Math.sin(time*1.32)*(1-move);
  if (robedHeroes[kind]) {
    const skirt = rig.cloak;
    rig.hem.set(phase,move,tuck);
    skirt.position.set(chest.position.x,chest.position.y,chest.position.z*.76);
    skirt.rotation.set(-.092*move-.14*charge-.124*tuck, chest.rotation.y*.32+.088*step*move, step*move*.059);
    skirt.scaling.set(1, Math.min(1.086, chest.position.y / .806) - .22 * tuck, 1 + .22 * move + .26 * tuck);
  }
  for (const { clavicle, arm, elbow, hand: grip, d } of arms) {
    const pump=Math.sin(phase-.24)*move*d;
    clavicle.position.set(0, .009*breathing+.016*pump+.023*balance+.032*weight,
      .041*pump*(1-weight)-.021*weight*release);
    if (strike) {
      const leading = d===strike.side || strike.cross;
      clavicle.position.z += weight * ((leading || twoHanded ? -.086 : .071)*strike.reach + .039*(1-strike.reach));
      clavicle.position.y += weight * ((strike.overhead ? .099 : .035)*(1-strike.reach)-.029*strike.through);
    }
    const lead = d === side || motion === "cross";
    const idle = Math.sin(time * 2.14 + 0.6 * d);
    const guard = kind === "deathknight" || kind === "warrior" || kind === "paladin" ? 0.21 : kind === "rogue" ? 0.25 : 0.04;
    const rest = idle*.045 - pump*(.61+.106*run) + guard*(1-move) - .069*move;
    // Shoulder pitch and yaw, abduction, elbow flexion, absolute blade pitch and cant.
    let x = 0.48,
      y = 0,
      z = d * 0.27,
      flex = 0.1,
      pitch = -0.28,
      roll = 0;
    if (aim) {
      x = d > 0 ? 1.32 + up * 0.68 : 1.2;
      y = d > 0 ? -0.32 : -1.08;
      flex = d > 0 ? -0.72 : 0.67;
      z = d > 0 ? 0.1 : -0.52;
      pitch = up * 0.68;
      if (d < 0) {
        y += .55*kickback;
        z -= .42*kickback;
        flex += .39*kickback;
      } else {
        x += .118*kickback;
        flex += .122*kickback;
      }
    } else if (motion === "spin" || spin) {
      x = 0.4;
      z = d * 1.28;
      pitch = -1.38;
      roll = -d * 1.23;
    } else if (lead && cut) {
      x = 0.38 + Math.sin(release * Math.PI) * 1.04 + 0.46 * release;
      y = d * (-0.84 + 1.44 * release);
      z = d * (0.87 - 0.68 * release);
      flex = 0.22 - 0.78 * Math.sin(release * Math.PI);
      const lowTarget = root.metadata.targetSize < 1.1;
      pitch = 0.24 - 2.02 * release - (lowTarget ? .59 : .32) * Math.sin(Math.PI * release);
      roll = -d * (1.12 - release * 1.96);
    } else if (lead && chop) {
      x = 2.49 - release * 1.96;
      y = d * (0.06 + 0.29 * release);
      z = d * 0.13;
      flex = 0.5 - release * 0.93;
      pitch = 1.04 - release * 2.87;
      roll = -d * 0.15;
    } else if (lead && drive) {
      x = 0.12 + release * 1.18;
      flex = 0.45 - 1.11 * release;
      y = d * 0.24;
      pitch = -0.48 - 1.09 * release;
    } else if (motion === "brace" || (!twoHanded && (kind === "warrior" || kind === "paladin") && !lead)) {
      const guardBack = cut;
      x = guardBack ? -0.38 : 0.67;
      flex = 0.53;
      y = guardBack ? 0.51 : d * 0.44;
      z = d * (guardBack ? 0.48 : 0.08);
      pitch = 0.03;
    } else if (motion === "evade") {
      x = -0.66;
      z = d * 0.82;
      pitch = -0.65;
    } else if (motion === "raise" || motion === "spread") {
      x = motion === "raise" ? 1.92 + release * 0.48 : 1.14;
      z = d * (motion === "spread" ? 0.23 + release * 1.22 : 0.39);
      flex = -0.36;
      pitch = 0.02;
      roll = -d * 0.48;
    } else if (motion === "invoke" || motion === "pull" || motion === "thrust") {
      const push = motion === "pull" ? 1 - release : release;
      x = (d > 0 ? 1.93 : 0.8) - push * (d > 0 ? 0.65 : -0.38);
      y = d * 0.26;
      flex = 0.34 - 0.94 * push;
      pitch = d > 0 ? 0.17 - push * 1.17 : -0.2;
      z = d * (0.59 - 0.44 * push);
    }
    if (bolt) {
      if (d>0) {
        x = .48 + .99*snap - .32*kickback;
        y = -.58+.934*snap;
        z = .79-.61*snap+.18*kickback;
        flex = .93-1.6*snap+.44*kickback;
        pitch = .29-1.39*snap+.294*kickback;
      } else {
        x = 1.02 - .76*snap;
        flex = .42+.13*kickback;
        z = -.37-.22*snap;
        y = -.27;
        pitch = -.15;
      }
    }
    if (ritual) {
      // The book/axe hand sweeps out to aim as the other arm folds back.
      // Bend the elbow first, then extend through the staff on release.
      if (d > 0) {
        x = .45 + .61 * wind + .22 * beat + 1.12 * push - .3 * recoil;
        y = -.38 + .15 * wind + .55 * push;
        z = .98 + .37 * wind - 1.17 * push;
        flex = 1.42 - .41 * wind - .88 * push;
        pitch = .24 + .18 * wind - 1.28 * push;
        roll = -.58 - .06 * wind + .57 * push;
      } else {
        x = 1.18 + .55 * wind - .79 * push - .21 * beat;
        y = -.4 + .62 * wind - .43 * push;
        z = -.89 + .43 * wind - .7 * push;
        flex = 1.14 - .94 * wind + .42 * push;
        pitch = .17 - .36 * wind + .12 * beat;
        roll = .41 - .28 * wind;
      }
    }
    // A striking wrist blends from the actual carry pose into the solved
    // target. The opposite arm still guards or counterbalances.
    const manual = strike && lead && !twoHanded;
    const mix = (a: number, b: number) => manual ? a : a + (b - a) * weight;
    arm.rotation.set(mix(rest, x), manual ? 0 : y * weight, mix(d * (0.064 + idle * 0.017), z));
    elbow.rotation.x = mix(idle*.03 + move*.387 - pump*.288, flex);
    if (jump) {
      const [raise, spread] = d === 1 ? style.right : style.left;
      arm.rotation.x += (raise - rest) * balance - landing * (1-weight);
      arm.rotation.z += d * (spread * balance + landing);
      arm.rotation.x += jump.pitch*balance*d*.45;
      elbow.rotation.x += .31 * balance + jump.pitch*.24;
    }
    if (kind === "mage") {
      arm.rotation.x += .12 * undead + lurch * (.49 + .19 * d * drag);
      arm.rotation.z += d * (.113 * undead + .125 * lurch);
      elbow.rotation.x += lurch * (d < 0 ? .43 - .29 * drag : .21 + .12 * drag);
    }
    if (carryBow) arm.rotation.z += d * .33 * carryBow;
    if (kind === "rogue") arm.rotation.z += d * .24 * (1 - weight);
    if (kind === "rogue") {
      // Cancel the walk swing at the wrist, then release the grip into the attack.
      const level = -chest.rotation.x - arm.rotation.x - elbow.rotation.x;
      grip.rotation.set(mix(level, pitch - arm.rotation.x - elbow.rotation.x), 0,
        mix(-chest.rotation.z, roll) - arm.rotation.z);
      continue;
    }
    // Keep the chain of the priest's censer hanging under the fist.
    if (kind === "priest" && d > 0) {
      pitch = -chest.rotation.x;
      roll = -chest.rotation.z;
    }
    grip.rotation.set(
      mix((kind === "warrior" || kind === "deathknight") && d > 0 ? -.58 + .11 * step * move : rest - guard * (1 - move) + move * step * d * .22, pitch) - arm.rotation.x - elbow.rotation.x,
      (kind === "warrior" || kind === "deathknight") && d > 0 ? -.48 * (1 - weight) : 0,
      mix((kind === "warrior" || kind === "deathknight") && d > 0 ? -.095 : kind === "paladin" && d > 0 ? -.38 : arm.rotation.z * 0.61, roll) - arm.rotation.z,
    );
  }
  if (strike && !twoHanded) {
    for (const chain of arms) {
      if (chain.d === side || strike.cross) {
        const shield = (kind === "warrior" || kind === "paladin") && chain.d < 0;
        oneHandStrike(chain, strike, kind, shield);
      }
    }
  }
  if (charge>0) {
    // Drop behind the leading shoulder during acceleration, then drive
    // the shield with the cadence of the supporting leg.
    const pump=Math.sin(phase-.18);
    const blend=(a:number,b:number)=>a+(b-a)*charge;
    chest.rotation.x=blend(chest.rotation.x,-.625+.08*Math.cos(phase*2));
    chest.rotation.y=blend(chest.rotation.y,-.32-.072*pump);
    neck.rotation.x=blend(neck.rotation.x,.48);
    const [shield, sword] = arms;
    shield.arm.rotation.set(blend(shield.arm.rotation.x,.96-.13*pump),blend(shield.arm.rotation.y,-.23),blend(shield.arm.rotation.z,-.26));
    shield.elbow.rotation.x=blend(shield.elbow.rotation.x,.11+.11*pump);
    shield.hand.rotation.set(blend(shield.hand.rotation.x,-.56),blend(shield.hand.rotation.y,.35),blend(shield.hand.rotation.z,.08));
    sword.arm.rotation.set(blend(sword.arm.rotation.x,-.68+.21*pump),blend(sword.arm.rotation.y,-.26),blend(sword.arm.rotation.z,.59));
    sword.elbow.rotation.x=blend(sword.elbow.rotation.x,.18-.16*pump);
    sword.hand.rotation.set(blend(sword.hand.rotation.x,1.38),blend(sword.hand.rotation.y,0),blend(sword.hand.rotation.z,-.08));
  }
  if(rig.pennant){
    const wind=move*(.39+.10*run)+.19*charge+(jump?.cape??0)*.43;
    rig.pennant.rotation.set(Math.min(-.078,-.121-wind-chest.rotation.x*.56 + .032*Math.sin(time*2.1)),
      -.58*chest.rotation.y,.091*move*Math.sin(phase-.61)-.41*chest.rotation.z);
  }
  if (twoHanded) {
    const blade = kind !== "paladin";
    const striking = chop || cut || motion === "spin";
    if (strike && active) {
      rig.lastBlow = twoHandStrike(arms, strike, kind, step*move, rig.charge, chest, active, rig.interrupt, handover);
    } else if(casting==="deathknight_army_of_the_dead"){
      const plant=smooth(progress*13);
      chest.rotation.set(-.164*plant,0,0);
      neck.rotation.x=.096*plant+.029*Math.sin(time*12.566);
      poseTwoHanded(rig,plant,plant,"army",0,1,kind);
    }else poseTwoHanded(rig, striking || blade ? weight : 0, release, motion, step * move, striking || blade ? 1 : 1 - weight, kind);
  }
  if (rig.archery) {
    rig.archery.bow.rotation.set(0, Math.PI / 2 - .93 * carryBow, -.49 * carryBow);
    if (strike) {
      // A quick melee follow-up may interrupt a shot before the nock resets.
      const { arrow, string } = rig.archery;
      arrow.parent = arms[0].hand;
      arrow.position.setAll(0);
      arrow.rotation.set(-.15,.15,.41);
      arrow.setEnabled(true);
      string.scaling.x=1;
    } else poseBow(rig, aim ? weight : 0, release, up);
  }
  stride(legs,rig.pelvis,phase,move,root.metadata.strideAngle??0,weight,dip-.056*lurch,
    run,charge,lurch,jump,style,motion==="stomp"?weight*(1-release):0,
    motion==="kick"?weight:0,release*(1-smooth((p-contact)/.31)),strike);
  // A short hero still needs air while casting or attacking in the lake.
  if (swimming && kind==="rogue") chest.position.y+=.61*swimming;
}

function poseBattleground(rig:Rig,kind:string,phase:number,move:number,mounting:boolean,banner:boolean,p:number,depth:number) {
  const {chest,neck,cloak,arms,legs}=rig;
  const short=kind==="rogue";
  const swimming=!mounting && !banner;
  const stroke=phase*.53;
  const roll=Math.sin(stroke);
  const run=depth*move;
  // Whistle, beckon the horse, then shift weight onto the near stirrup
  // and swing the trailing leg across. A cancelled cast never shows a horse.
  const call=smooth(p/.2)*(1-smooth((p-.34)/.22));
  const reach=smooth((p-.22)/.27)*(1-smooth((p-.59)/.32));
  const bend=smooth((p-.53)/.22)*(1-smooth((p-.76)/.13));
  const vault=smooth((p-.76)/.24);
  // The ten-second capture uses alternating pulls and a final locking tug.
  const pull=Math.sin(p*16*Math.PI);
  const brace=smooth(p*15);
  const finish=smooth((p-.93)/.07);
  if(mounting) {
    chest.position.set(0,.806+(short?1.95:.98)*vault-.19*bend,0);
    chest.rotation.set(-.04-.33*bend-.08*vault,.44*call-.38*reach,.19*reach-.27*bend);
    neck.rotation.set(.26*bend+.11*call,.43*call-.19*reach,-.09*call);
  } else if(banner) {
    chest.position.set(0,.806-brace*(.15+.062*pull+.08*finish),-.12*brace);
    chest.rotation.set(-.06-brace*(.29+.11*pull-.21*finish),.29*pull*brace,.09*pull);
    neck.rotation.set(.21+.08*pull+.27*finish,-.21*pull,-.054*pull);
  } else {
    // Keep the head above the surface as the trunk flattens into a crawl.
    // The short character has a separate, vertically compressed rig.
    const height=short?1.37+.41*move:.81+.32*move;
    chest.position.set(0,.806+depth*(height-.806+.052*Math.cos(2*stroke)),0);
    chest.rotation.set(-.12-1.03*run,.06*roll,.23*roll*run);
    neck.rotation.set(.17+.86*run,.32*roll*run,-.21*roll*run);
  }
  if(robedHeroes[kind]) {
    cloak.position.y=chest.position.y;
    cloak.scaling.set(1+.48*vault*(mounting?1:0),mounting?1-.37*vault-.2*bend:banner?.8:1,1+.2*run);
    cloak.rotation.set(-1.07*run,.17*chest.rotation.y,.04*roll);
  } else cloak.rotation.set(-.12-.43*run-.38*(mounting?vault:0),0,.09*roll);
  for(const {arm,elbow,hand,d} of arms) {
    arm.rotationQuaternion=elbow.rotationQuaternion=hand.rotationQuaternion=null;
    if(mounting) {
      const whistle=d>0?call:0, wave=d<0?reach:0;
      arm.rotation.set(.21+.79*whistle+1.91*wave+.66*bend+.13*vault,d*(.86*whistle+.39*vault),d*(.14+.92*wave-.32*vault));
      elbow.rotation.x=.1+1.18*whistle+.41*wave+.45*vault;
    } else if(banner) {
      const draw=(1+d*pull)*.5;
      arm.rotation.set(.16+brace*(1.59-.98*draw-.31*finish),d*.48,d*(.14+.37*draw));
      elbow.rotation.x=brace*(1.13*draw-.39+.31*finish);
    } else {
      const recover=Math.max(0,d*Math.cos(stroke));
      arm.rotation.set(.18+depth*(.53+.26*roll)+run*(.72+1.39*d*roll),d*.19,d*(.09+.84*depth+run*(recover*1.14-.69)));
      elbow.rotation.x=.33*depth+run*(recover*.91-.74);
    }
    hand.rotation.set(-.42,0,0);
  }
  for(const {leg,knee,foot,d} of legs) {
    leg.position.y=chest.position.y-.061;
    if(swimming) {
      const kick=d*Math.sin(2*stroke);
      leg.rotation.set(depth*(.15+.24*kick)-1.21*run,0,d*.12*depth);
      knee.rotation.x=depth*(-.58-.24*kick)+run*.32;
      foot.rotation.set(-.6*depth,0,0);
    } else {
      const drop= Math.max(.19,Math.min(.66,leg.position.y-.085));
      const stride=d*(banner?.15*brace:.08);
      const half=Math.acos(Math.min(1,Math.hypot(stride,drop)/.66));
      const hip=half+Math.atan2(stride,drop);
      const seat=mounting?vault:0;
      leg.rotation.set(hip+(1.145-hip)*seat,-d*(.87*seat+(d>0?.71:0)*Math.sin(seat*Math.PI)),0);
      knee.rotation.x=-2*half*(1-seat)-.95*seat;
      foot.rotation.set((-hip+2*half)*(1-seat)-.21*seat,d*.65*seat,0);
    }
  }
}

// The haft defines both wrist targets in chest space. Bend each elbow outwards,
// using the two actual bone lengths so the hands stay on the shaft during impact.
function poseTwoHanded(rig: Rig, swing: number, release: number, motion: string | undefined, stride: number, hold: number, kind: string) {
  if (hold <= 0) return;
  const blade = kind !== "paladin";
  const sweep = motion === "cut" || motion === "spin";
  const casting = blade && !sweep && motion !== "chop" && motion !== "stomp";
  const strikePitch = motion==="army" ? -2.96 : casting ? (motion === "pull" ? -1.28 + release * .94 : -.32)
    : sweep ? -1.32 : .29 - release * (motion === "plant" ? 2.64 : 2.11);
  const restPitch = blade ? -.48 : -.15;
  const pitch = restPitch + swing * (strikePitch - restPitch) + (1-swing)*(.144*stride+.24*rig.charge);
  const restTilt = blade ? -.72 : -.94;
  const tilt = restTilt + swing * ((sweep ? -.52 + .83 * release : -.16) - restTilt) + (1-swing)*(.083*stride-.135*rig.charge);
  // Turn the cutting edge into the arc of an overhead strike.
  const roll = blade && !sweep ? (kind === "warrior" ? 1 : -1) * Math.PI / 2 : 0;
  const restRoll = kind === "warrior" ? .53 : blade ? -.37 : -.83;
  const orientation = Quaternion.FromEulerAngles(pitch, 0, tilt)
    .multiply(Quaternion.RotationAxis(Vector3.Up(), restRoll * (1 - swing) + roll * swing));
  const center = new Vector3(.026,(blade ? 1.073 : 1.055) + stride * .024, blade ? -.343 : -.401);
  const targetHeight = sweep ? 1.17 : 1.423 - release * .347;
  center.y += swing * (targetHeight - center.y);
  center.z += swing * (.107 - .058 * Math.sin(Math.PI * release));
  if(motion==="army") center.z-=.21*swing;
  center.x += swing * (sweep ? (blade ? .029 : .057) * (1 - 2 * release) : -.026);
  holdHaft(rig.arms, center, orientation, hold);
}

// Bow local +X points along the shot. Use the same nock for both halves of
// the cord, the shaft and the pulling hand, including the elevated volley.
function poseBow(rig: Rig, weight: number, release: number, elevation: number) {
  const { bow, arrow, string } = rig.archery!;
  const left = rig.arms[0],
    right = rig.arms[1];
  right.hand.rotationQuaternion = left.arm.rotationQuaternion = null;
  if (weight < 0.02) {
    string.scaling.x = 1;
    arrow.parent = left.hand;
    arrow.position.setAll(0);
    arrow.rotation.set(-0.15, 0.15, 0.41);
    arrow.setEnabled(true);
    return;
  }
  const rotation = (node: TransformNode) => {
    const q = new Quaternion();
    node.computeWorldMatrix(true).decompose(undefined, q);
    return q;
  };
  const root = rig.chest.parent as TransformNode;
  const desired = rotation(root).multiply(Quaternion.RotationAxis(Vector3.Right(), elevation));
  const local = rotation(right.elbow).conjugate().multiply(desired);
  right.hand.rotationQuaternion = Quaternion.Slerp(Quaternion.FromEulerVector(right.hand.rotation), local, weight);
  const draw = weight * (1 - smooth((release - 0.42) * 2.1));
  string.scaling.x = 1 + 4.65 * draw;
  const nock = -0.151 - 0.086 * string.scaling.x;
  arrow.parent = bow;
  arrow.position.set(nock + 0.41, 0.038, 0.03);
  arrow.rotation.set(0, 0, -Math.PI / 2);
  arrow.setEnabled(release < 0.62);
  const nockWorld = Vector3.TransformCoordinates(new Vector3(nock, 0.035, 0), bow.computeWorldMatrix(true));
  const parentInv = (left.arm.parent as TransformNode).computeWorldMatrix(true).clone().invert();
  const toArm = (v: Vector3) => Vector3.TransformCoordinates(v, parentInv).subtract(left.arm.position).normalize();
  const from = toArm(left.hand.computeWorldMatrix(true).getTranslation());
  const correction = Quaternion.Identity();
  Quaternion.FromUnitVectorsToRef(from, toArm(nockWorld), correction);
  const rest = Quaternion.FromEulerVector(left.arm.rotation);
  left.arm.rotationQuaternion = Quaternion.Slerp(
    rest,
    correction.multiply(rest),
    weight * (1 - smooth((release - 0.6) * 2.5)),
  );
}
