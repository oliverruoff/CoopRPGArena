import { movement, ramp } from "./foe-stride";
import { animateGuard } from "./foe-guard";
import { buildPredator } from "./foe-predator";
import { Color3, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { buildAscendant } from "./ascendants";
import { sculptElemental } from "./elementals";

// All dimensions are local to the creature, with -Z forward. Keep one mesh
// per moving part, including gear, so late packs do not multiply draw calls.
const sides = [-1, 1];
const iron = "m#3a425e",
  ink = "#16132b",
  mail = "m#9cb6cf",
  gold = "m#dfa350";
const bone = "#ffebc3",
  hide = "#6b3831",
  leather = "#472735",
  sun = "g#fff27a";
const palette: Record<string, [string, string, string]> = {
  goblin: ["#79a851", "#346248", sun],
  runner: ["#973c24", "#782935", sun],
  archer: ["#395746", "#213b39", "g#d2ff90"],
  sorcerer: ["#4f3480", "#352051", "g#f785ff"],
  brute: ["#89402e", "#582637", "g#ff9827"],
  cultist: ["#436b40", "#162e29", "g#95fa3e"],
  pyromancer: ["#a42927", "#77263c", "g#ffb12b"],
  lancer: ["#b83131", "#5a2635", "g#ff942c"],
  frostweaver: ["#3e70a1", "#1a406c", "g#96feff"],
  warden: ["m#6784a4", "m#2f415f", "g#92eeff"],
  oracle: ["#6c3e94", "#442759", "g#ffb4f1"],
  bombardier: ["#9c5030", "#7f3621", "g#ffdc62"],
  reaper: ["#542c77", "#281f3b", "g#e48cff"],
  tidecaller: ["#136378", "#183e61", "g#69fffa"],
  storm_drake: ["#534599", "#312462", "g#abd4ff"],
  arena_overlord: ["m#962934", "m#341e30", "g#ff771f"],
  thornling: ["#70a53b", "#623921", "g#ffe465"],
  thorn_king: ["#317746", "#59302a", "g#b8ff65"],
  voidstalker: ["#402668", "#20183f", "g#fa51d8"],
  sunblade: ["#d04a2d", "#452035", "g#ffce38"],
};

function joint(part: Sculpt, scale: number, x: number, y: number, z: number) {
  const mesh = part.finish();
  mesh.position.set(x * scale, y * scale, z * scale);
  mesh.scaling.setAll(scale);
  mesh.metadata = { baseY: mesh.position.y };
  return mesh;
}

function eyes(h: Sculpt, glint: string, depth: number, spread = 0.134, y = 0.016) {
  for (const s of sides) {
    const rot: Point = [0, -s * 0.3, s * 0.39];
    h.orb(ink, [s * spread, y, depth], [0.111, 0.058, 0.047], rot, 12);
    h.orb(glint, [s * spread, y - 0.008, depth - 0.025], [0.081, 0.025, 0.042], rot, 12);
    h.tube(
      ink,
      [
        [s * 0.032, y + 0.026, depth - 0.034],
        [s * 0.142, y + 0.084, depth - 0.022],
        [s * 0.27, y + 0.097, depth + 0.045],
      ],
      [0.01, 0.032, 0.006],
      7,
    );
  }
}

function horn(h: Sculpt, side: number, x: number, y: number, z: number, shade = bone) {
  h.tube(
    shade,
    [
      [x * side, y, z],
      [(x + 0.13) * side, y + 0.024, z],
      [(x + 0.22) * side, y + 0.14, z + 0.023],
      [(x + 0.25) * side, y + 0.34, z + 0.09],
    ],
    [0.096, 0.088, 0.054, 0.003],
    10,
    3,
  );
  h.tube(
    gold,
    [
      [x * side, y, z],
      [(x + 0.095) * side, y + 0.014, z],
    ],
    0.105,
    10,
  );
}

function flame(b: Sculpt, x: number, y: number, z: number) {
  b.tube(
    "g#ff4924",
    [
      [x, y, z],
      [x - 0.03, y + 0.19, z],
      [x + 0.053, y + 0.31, z],
      [x + 0.01, y + 0.52, z + 0.1],
    ],
    [0.078, 0.144, 0.085, 0.003],
    9,
    3,
  );
  b.tube(
    "g#ffce48",
    [
      [x, y + 0.01, z - 0.06],
      [x + 0.032, y + 0.124, z - 0.107],
      [x - 0.03, y + 0.31, z - 0.108],
    ],
    [0.04, 0.081, 0.002],
  );
}

// An articulated recurve bow. The combat animation pulls the string and
// nocked arrow on this rig using the same coordinates as the bow tips.
function bow(root: TransformNode) {
  const scene = root.getScene(),
    bowRig = new TransformNode(root.name + "-archer-bow-rig", scene);
  bowRig.parent = root;
  bowRig.position.set(0.49, 0.82, -0.65);
  bowRig.rotation.z = -0.16;
  const b = new Sculpt(bowRig, "bow");
  for (const s of sides) {
    b.tube(
      "#c47130",
      [
        [0, 0, 0],
        [0, s * 0.23, -0.035],
        [0, s * 0.5, 0.033],
        [0, s * 0.7, 0.19],
        [0, s * 0.78, 0.16],
      ],
      [0.05, 0.064, 0.043, 0.031, 0.009],
      8,
      3,
    );
    b.tube(
      gold,
      [
        [0, s * 0.16, -0.03],
        [0, s * 0.24, -0.033],
      ],
      0.07,
    );
    b.orb(gold, [0, s * 0.72, 0.19], [0.04, 0.061, 0.04]);
  }
  joint(b, 1, 0, 0, 0);
  const bowStringPoints = [new Vector3(0, 0.72, 0.19), new Vector3(0, 0, 0.26), new Vector3(0, -0.72, 0.19)];
  const bowString = MeshBuilder.CreateLines(root.name + "-bow-string", { points: bowStringPoints, updatable: true }, scene);
  bowString.parent = bowRig;
  bowString.color = Color3.FromHexString("#ffe6bd");
  const a = new Sculpt(bowRig, "held-arrow");
  a.tube(
    "#e2af6c",
    [
      [0, 0, 0.855],
      [0, 0, -0.49],
    ],
    0.023,
    6,
    1,
  );
  a.tube(
    mail,
    [
      [0, 0, -0.45],
      [0, 0, -0.69],
    ],
    [0.082, 0.002],
    6,
    1,
  );
  a.orb("#c8462e", [0, 0, 0.73], [0.031, 0.066, 0.136]);
  const heldArrow = joint(a, 1, 0, 0, -0.68);
  return { bowRig, bowString, bowStringPoints, heldArrow };
}

function goblin(h: Sculpt, skin: string, lit: string, bombs: boolean) {
  h.loft(
    skin,
    [
      [-0.223, 0.139, 0.161, 0, -0.076],
      [-0.103, 0.257, 0.225, 0, -0.053],
      [0.008, 0.326, 0.298],
      [0.142, 0.326, 0.272],
      [0.255, 0.208, 0.184],
      [0.306, 0.069, 0.083],
    ],
    19,
    0.87,
  );
  for (const s of sides) {
    h.tube(
      "#354126",
      [
        [s * 0.069, 0.067, -0.296],
        [s * 0.251, 0.119, -0.161],
        [s * 0.435, 0.227, 0.006],
      ],
      [0.071, 0.078, 0.002],
    );
    h.plate(
      "#526234",
      [
        [s * 0.076, -0.084],
        [s * 0.296, -0.043],
        [s * 0.209, -0.179],
      ],
      -0.255,
      0.072,
    );
    h.tube(
      gold,
      [
        [s * 0.442, 0.124, -0.021],
        [s * 0.442, 0.011, -0.038],
      ],
      0.027,
    );
  }
  h.loft(
    "#465438",
    [
      [-0.277, 0.133, 0.154, 0, -0.177],
      [-0.213, 0.199, 0.179, 0, -0.173],
      [-0.089, 0.154, 0.147, 0, -0.152],
    ],
    15,
    0.87,
  );
  h.orb(skin, [0, -0.103, -0.12], [0.265, 0.158, 0.22]);
  for (const s of sides) {
    h.tube(
      skin,
      [
        [s * 0.218, 0.029, 0],
        [s * 0.395, 0.054, 0],
        [s * 0.591, 0.153, 0.045],
        [s * 0.739, 0.358, 0.348],
      ],
      [0.151, 0.119, 0.067, 0.002],
      10,
      3,
    );
    h.tube(
      "#db8c71",
      [
        [s * 0.31, 0.046, -0.104],
        [s * 0.443, 0.075, -0.087],
        [s * 0.648, 0.192, 0.034],
      ],
      [0.076, 0.071, 0.003],
      8,
    );
    h.tube(
      bone,
      [
        [s * 0.176, -0.195, -0.258],
        [s * 0.208, -0.142, -0.371],
        [s * 0.245, 0.057, -0.438],
      ],
      [0.067, 0.048, 0.002],
    );
  }
  h.tube(
    skin,
    [
      [0, 0.047, -0.266],
      [0, -0.067, -0.369],
      [0, -0.141, -0.494],
    ],
    [0.091, 0.074, 0.009],
  );
  for (let i = -2; i <= 2; i++)
    h.tube(
      bone,
      [
        [i * 0.049, -0.177, -0.336],
        [i * 0.05, -0.113, -0.349],
      ],
      [0.018, 0.001],
    );
  h.tube(
    ink,
    [
      [-0.154, -0.148, -0.297],
      [0, -0.173, -0.333],
      [0.154, -0.148, -0.297],
    ],
    0.012,
  );
  if (!bombs) {
    eyes(h, lit, -0.277, 0.145);
    for (let i = 0; i < 3; i++) {
      h.tube(
        "#20583e",
        [
          [0, 0.21, -0.12 + i * 0.135],
          [0, 0.413 - i * 0.046, 0.008 + i * 0.14],
          [0, 0.52 - i * 0.068, 0.27 + i * 0.185],
        ],
        [0.091, 0.067, 0.002],
      );
    }
  } else {
    h.loft(hide, [
      [0.07, 0.361, 0.31],
      [0.15, 0.338, 0.295],
      [0.263, 0.27, 0.25],
      [0.323, 0.13, 0.14],
      [0.343, 0.012, 0.02],
    ]);
    for (const s of sides) {
      const rot: Point = [0, -s * 0.27, 0];
      h.orb(gold, [s * 0.155, 0.04, -0.265], [0.141, 0.103, 0.096], rot);
      h.orb(iron, [s * 0.16, 0.04, -0.303], [0.131, 0.096, 0.08], rot);
      h.orb("g#ff5b1d", [s * 0.162, 0.041, -0.34], [0.105, 0.041, 0.061], rot);
      h.plate(
        iron,
        [
          [s * 0.04, 0.109],
          [s * 0.241, 0.184],
          [s * 0.319, 0.123],
          [s * 0.012, 0.029],
        ],
        -0.371,
        0.078,
      );
      h.tube(
        iron,
        [
          [s * 0.263, 0.103, -0.026],
          [s * 0.319, 0.378, 0.199],
          [s * 0.381, 0.544, 0.296],
        ],
        [0.12, 0.071, 0.003],
      );
    }
  }
}

function bomb(b: Sculpt, s: number) {
  const x = 0;
  b.orb(iron, [x, 0.047, -0.089], [0.149, 0.149, 0.149]);
  b.tube(
    gold,
    [
      [x, 0.193, -0.089],
      [x, 0.283, -0.089],
    ],
    0.087,
  );
  b.tube(
    bone,
    [
      [x, 0.268, -0.089],
      [x + s * 0.029, 0.345, -0.068],
      [x + s * 0.077, 0.378, -0.015],
    ],
    0.024,
  );
  b.orb("g#ff612d", [x + s * 0.075, 0.388, -0.028], [0.066, 0.077, 0.062]);
}

function mantle(h: Sculpt, base: string, dark: string, lit: string, kind: string) {
  h.loft(
    base,
    [
      [-0.22, 0.295, 0.245],
      [-0.077, 0.348, 0.299],
      [0.138, 0.32, 0.292],
      [0.29, 0.217, 0.22, 0, 0.073],
      [0.397, 0.084, 0.093, 0, 0.186],
      [0.42, 0.005, 0.01, 0, 0.324],
    ],
    18,
  );
  h.orb(dark, [0, -0.019, -0.19], [0.275, 0.236, 0.149]);
  h.orb(ink, [0, -0.034, -0.226], [0.226, 0.202, 0.143]);
  for (const s of sides) {
    const edge = kind === "reaper" ? mail : gold;
    h.tube(
      edge,
      [
        [0, 0.247, -0.225],
        [s * 0.226, 0.148, -0.224],
        [s * 0.269, -0.026, -0.211],
        [s * 0.227, -0.243, -0.237],
      ],
      [0.023, 0.028, 0.039, 0.001],
    );
    h.plate(
      dark,
      [
        [s * 0.051, -0.091],
        [s * 0.219, -0.064],
        [s * 0.165, -0.229],
        [s * 0.033, -0.307],
      ],
      -0.322,
      0.065,
    );
    h.detailOnly(() => {
      for (let j = 0; j < 3; j++)
        h.tube(
          edge,
          [
            [s * (0.071 + j * 0.044), -0.094, -0.364],
            [s * (0.052 + j * 0.047), -0.209 + j * 0.031, -0.367],
          ],
          [0.009, 0.003],
        );
    });
  }
  if (kind === "oracle") {
    h.orb(gold, [0, 0.01, -0.275], [0.242, 0.228, 0.143]);
    h.orb(lit, [0, 0.02, -0.333], [0.205, 0.186, 0.134]);
    h.orb(ink, [0, 0.023, -0.451], [0.034, 0.169, 0.03]);
    h.orb("g#ffffff", [-0.056, 0.099, -0.459], [0.026, 0.028, 0.017]);
    const arc: Point[] = [];
    for (let i = 0; i <= 24; i++)
      arc.push([0.495 * Math.cos((i * Math.PI) / 12), 0.478 * Math.sin((i * Math.PI) / 12), 0.036]);
    h.tube(gold, arc, 0.032, 8, 1);
    for (let i = -2; i <= 2; i++)
      h.orb(lit, [0.493 * Math.sin(i * 0.65), 0.478 * Math.cos(i * 0.65), 0.03], [0.058, 0.061, 0.06]);
    return;
  }
  eyes(h, lit, -0.326, 0.106);
  if (kind === "cultist" || kind === "archer") {
    h.tube(
      kind === "cultist" ? bone : hide,
      [
        [0, -0.049, -0.27],
        [0, -0.071, -0.381],
        [0, -0.145, -0.452],
        [0, -0.226, -0.477],
      ],
      [0.109, 0.085, 0.049, 0.004],
    );
  }
  if (kind === "sorcerer") for (const s of sides) horn(h, s, 0.217, 0.078, 0, "#c49bff");
  if (kind === "reaper") {
    h.orb(bone, [0, -0.044, -0.297], [0.207, 0.182, 0.093]);
    h.orb(bone, [0, -0.152, -0.307], [0.134, 0.109, 0.081]);
    eyes(h, "g#d58aff", -0.366, 0.096, 0.003);
    for (let i = -1; i <= 1; i++) h.orb(ink, [i * 0.053, -0.223, -0.365], [0.015, 0.041, 0.016]);
  }
}

function helm(h: Sculpt, kind: string, base: string, dark: string, lit: string) {
  h.loft(
    iron,
    [
      [-0.229, 0.119, 0.133],
      [-0.129, 0.237, 0.239],
      [0.024, 0.29, 0.269],
      [0.177, 0.266, 0.254],
      [0.273, 0.143, 0.187],
      [0.304, 0.019, 0.019],
    ],
    18,
    0.84,
  );
  h.loft(base, [
    [0.064, 0.304, 0.294],
    [0.115, 0.308, 0.304],
    [0.224, 0.267, 0.273],
    [0.294, 0.169, 0.192],
    [0.325, 0.041, 0.067],
  ]);
  h.loft(gold, [
    [0.072, 0.308, 0.31],
    [0.096, 0.311, 0.313],
  ]);
  for (const s of sides) {
    h.plate(
      iron,
      [
        [s * 0.049, -0.058],
        [s * 0.196, -0.045],
        [s * 0.148, -0.247],
        [s * 0.022, -0.291],
      ],
      -0.246,
      0.066,
    );
    h.tube(
      gold,
      [
        [s * 0.056, 0.071, -0.317],
        [s * 0.271, 0.116, -0.18],
        [s * 0.329, 0.267, 0.043],
      ],
      [0.014, 0.028, 0.002],
    );
    if (kind === "arena_overlord") {
      h.tube(
        iron,
        [
          [s * 0.172, 0.26, 0.119],
          [s * 0.397, 0.412, 0.083],
          [s * 0.534, 0.771, 0.133],
        ],
        [0.124, 0.077, 0.003],
      );
      h.tube(
        lit,
        [
          [s * 0.24, 0.317, 0.029],
          [s * 0.384, 0.424, -0.006],
          [s * 0.526, 0.753, 0.118],
        ],
        [0.012, 0.025, 0.002],
      );
    }
  }
  eyes(h, lit, -0.246, 0.112, 0.006);
  const visor = kind === "warden" ? mail : dark;
  for (const s of sides) {
    h.tube(
      visor,
      [
        [s * 0.239, 0.075, -0.12],
        [s * 0.21, -0.087, -0.167],
        [s * 0.154, -0.254, -0.201],
      ],
      [0.082, 0.086, 0.011],
    );
    if (kind === "arena_overlord") horn(h, s, 0.22, 0.202, -0.025);
  }
  for (let i = -1; i <= 1; i++) {
    h.tube(
      visor,
      [
        [i * 0.084, -0.035, -0.265],
        [i * 0.047, -0.202, -0.175],
      ],
      [0.035, 0.021],
    );
  }
  h.tube(
    gold,
    [
      [0, 0.274, 0.14],
      [0, 0.32, 0],
      [0, 0.206, -0.231],
      [0, 0.088, -0.312],
      [0, -0.074, -0.298],
    ],
    [0.039, 0.045, 0.045, 0.051, 0.003],
  );
  if (kind === "arena_overlord") {
    h.orb(lit, [0, 0.178, -0.283], [0.059, 0.084, 0.036]);
    for (let i = -1; i <= 1; i++) flame(h, i * 0.14, 0.192, 0.15);
  } else if (kind === "lancer") {
    h.tube(
      "#ed3c29",
      [
        [0, 0.285, -0.13],
        [0, 0.436, -0.062],
        [0, 0.445, 0.182],
        [0, 0.326, 0.383],
        [0, 0.11, 0.544],
      ],
      [0.067, 0.105, 0.116, 0.094, 0.014],
      10,
      3,
    );
  } else {
    for (let i = -1; i <= 1; i++)
      h.tube(
        mail,
        [
          [i * 0.115, 0.231, -0.028],
          [i * 0.149, 0.351, 0.099],
          [i * 0.161, 0.429, 0.285],
        ],
        [0.071, 0.058, 0.002],
      );
  }
}

function brute(h: Sculpt, lit: string) {
  h.loft(
    "#66282a",
    [
      [-0.211, 0.279, 0.279],
      [-0.016, 0.366, 0.323],
      [0.132, 0.341, 0.29],
      [0.312, 0.234, 0.231],
      [0.367, 0.121, 0.121],
    ],
    16,
    0.814,
  );
  h.loft(
    "#a75635",
    [
      [-0.239, 0.21, 0.181, 0, -0.223],
      [-0.096, 0.269, 0.23, 0, -0.234],
      [0.013, 0.216, 0.16, 0, -0.169],
    ],
    13,
    0.73,
  );
  eyes(h, lit, -0.242, 0.16, 0.069);
  for (const s of sides) {
    h.orb(ink, [s * 0.069, -0.089, -0.451], [0.041, 0.039, 0.023]);
    h.tube(
      bone,
      [
        [s * 0.195, -0.201, -0.343],
        [s * 0.31, -0.14, -0.507],
        [s * 0.336, 0.106, -0.587],
      ],
      [0.081, 0.056, 0.003],
    );
    h.tube(
      "#462532",
      [
        [s * 0.174, 0.206, 0.143],
        [s * 0.313, 0.322, 0.269],
        [s * 0.36, 0.317, 0.435],
      ],
      [0.12, 0.105, 0.001],
    );
  }
  for (const s of sides) {
    h.tube(
      "#d1b377",
      [
        [s * 0.212, 0.182, 0.008],
        [s * 0.425, 0.317, 0.011],
        [s * 0.571, 0.461, 0.078],
        [s * 0.723, 0.784, 0.219],
      ],
      [0.142, 0.108, 0.063, 0.002],
    );
    h.tube(
      "#51222c",
      [
        [s * 0.046, 0.122, -0.264],
        [s * 0.229, 0.208, -0.201],
        [s * 0.33, 0.238, -0.016],
      ],
      [0.046, 0.078, 0.103],
    );
    for (let i = 0; i < 4; i++)
      h.tube(
        "#402234",
        [
          [s * 0.08 * i, -0.133, -0.235],
          [s * (0.032 + i * 0.092), -0.253, -0.279],
          [s * 0.081 * i, -0.523 + i * 0.063, -0.11],
        ],
        [0.092, 0.079, 0.003],
      );
  }
  const arc: Point[] = [];
  for (let i = 0; i <= 12; i++)
    arc.push([Math.cos((i * Math.PI) / 6) * 0.086, -0.175 + 0.077 * Math.sin((i * Math.PI) / 6), -0.464]);
  h.tube(gold, arc, 0.023, 7, 1);
}

function iceCrown(h: Sculpt, kind: string, lit: string) {
  const sea = kind === "tidecaller";
  for (let i = -2; i <= 2; i++) {
    const k = Math.abs(i);
    h.tube(
      sea ? gold : "m#91eaff",
      [
        [i * 0.086, 0.142, -0.142],
        [i * 0.142, 0.358 - k * 0.038, -0.121],
        [i * 0.192, 0.579 - k * 0.051, -0.003],
      ],
      [0.073, 0.069, 0.004],
      6,
    );
    h.orb(lit, [i * 0.129, 0.305 - k * 0.029, -0.184], [0.036, 0.058, 0.036]);
  }
  if (sea) {
    for (const s of sides)
      for (let i = 0; i < 4; i++) {
        h.tube(
          i % 2 ? "#22cab5" : "#3795b3",
          [
            [s * 0.209, 0.061, 0],
            [s * 0.4, 0.162 - i * 0.078, 0.062],
            [s * 0.582, 0.278 - i * 0.127, 0.163],
          ],
          [0.069, 0.061, 0.001],
        );
      }
  }
}

function handGear(a: Sculpt, kind: string, side: number, base: string, dark: string, lit: string) {
  const x = 0,
    y = 0,
    z = 0;
  if (side < 0 && (kind === "lancer" || kind === "warden")) {
    const tower = kind === "warden";
    const rx = tower ? 0.407 : 0.291;
    for (let i = 0; i < 3; i++) {
      const w = rx * (1 - i * 0.119),
        h = 0.465 - i * 0.056;
      a.plate(
        [gold, iron, dark][i],
        [
          [0, h],
          [w, h * 0.64],
          [w, -h * 0.36],
          [0.53 * w, -0.81 * h],
          [0, -1.16 * h],
          [-0.53 * w, -0.81 * h],
          [-w, -h * 0.36],
          [-w, h * 0.64],
        ],
        -0.112 - i * 0.062,
        0.086,
        0.023,
      );
    }
    for (const s of sides)
      a.tube(
        mail,
        [
          [s * rx * 0.767, 0.226, -0.28],
          [s * rx * 0.56, 0.173, -0.316],
          [0, -0.146, -0.326],
        ],
        [0.031, 0.033, 0.011],
      );
    a.plate(
      gold,
      [
        [x, y + 0.251],
        [x + 0.148, y],
        [x, y - 0.251],
        [x - 0.148, y],
      ],
      z - 0.301,
      0.056,
    );
    a.orb(lit, [x, y, z - 0.331], [0.074, 0.12, 0.038]);
    for (let i = 0; i < 8; i++) {
      const theta = (i * Math.PI) / 4;
      a.orb(mail, [x + Math.sin(theta) * rx * 0.8, y + 0.321 * Math.cos(theta), z - 0.257], [0.034, 0.036, 0.034]);
    }
  }
  if (side < 0) return;
  if (kind === "warden") {
    a.tube(
      iron,
      [
        [0, -0.237, 0],
        [0, 0.703, 0],
      ],
      0.057,
    );
    a.loft(
      iron,
      [
        [0.411, 0.21, 0.128],
        [0.483, 0.328, 0.139],
        [0.69, 0.328, 0.139],
        [0.766, 0.203, 0.122],
      ],
      10,
      0.35,
    );
    for (const s of sides) {
      a.tube(
        gold,
        [
          [s * 0.238, 0.579, 0],
          [s * 0.329, 0.579, 0],
        ],
        0.203,
        9,
        1,
      );
      a.tube(
        mail,
        [
          [s * 0.323, 0.579, 0],
          [s * 0.381, 0.579, 0],
        ],
        0.177,
        9,
        1,
      );
      a.tube(
        lit,
        [
          [s * 0.094, 0.471, -0.141],
          [s * 0.094, 0.697, -0.141],
        ],
        0.019,
      );
    }
  }
  if (kind === "goblin") {
    a.tube(
      hide,
      [
        [x - 0.069, y - 0.15, z],
        [x + 0.036, y + 0.127, z],
      ],
      0.039,
    );
    a.tube(
      gold,
      [
        [x - 0.103, y + 0.159, z],
        [x + 0.19, y + 0.088, z],
      ],
      0.041,
    );
    a.plate(
      mail,
      [
        [x - 0.04, y + 0.153],
        [x + 0.115, y + 0.114],
        [x + 0.255, y + 0.443],
        [x + 0.22, y + 0.652],
        [x + 0.073, y + 0.438],
      ],
      z,
      0.076,
      0.02,
    );
  }
  if (["lancer", "arena_overlord", "reaper", "sorcerer", "frostweaver", "tidecaller"].includes(kind)) {
    const tip = 0.839,
      X = x + 0.199;
    a.tube(
      kind === "reaper" ? iron : hide,
      [
        [x - 0.116, -0.528, z],
        [X, tip, z],
      ],
      0.04,
      9,
      1,
    );
    a.tube(
      gold,
      [
        [X - 0.039, tip - 0.18, z],
        [X, tip, z],
      ],
      0.069,
    );
    a.detailOnly(() => {
      for (let j = 0; j < 5; j++) {
        const d = 0.154 + j * 0.118;
        a.tube(
          j === 2 ? lit : gold,
          [
            [x + d * 0.23, d, z],
            [x + (d + 0.03) * 0.23, d + 0.03, z],
          ],
          0.051,
          8,
          1,
        );
      }
    });
    if (kind === "lancer") {
      a.plate(
        mail,
        [
          [X, tip - 0.03],
          [X - 0.077, tip + 0.157],
          [X + 0.097, tip + 0.563],
          [X + 0.163, tip + 0.141],
        ],
        z,
        0.083,
      );
      a.tube(
        "#d2412a",
        [
          [X, 0.772, z],
          [X + 0.183, 0.74, z + 0.199],
          [X + 0.269, 0.598, 0.298],
        ],
        [0.063, 0.059, 0.006],
      );
    } else if (kind === "arena_overlord") {
      for (const s of sides) {
        const edge: Point[] = [
          [X + s * 0.409, tip + 0.362, z],
          [X + s * 0.531, tip + 0.15, z],
          [X + s * 0.539, tip - 0.03, z],
          [X + s * 0.462, tip - 0.242, z],
        ];
        a.tube(
          iron,
          [
            [X, tip + 0.049, z],
            [X + s * 0.238, tip + 0.038, z],
            [X + s * 0.366, tip + 0.051, z],
          ],
          [0.122, 0.141, 0.231],
          10,
        );
        a.plate(
          iron,
          [
            [X, tip + 0.11],
            [X + s * 0.409, tip + 0.349],
            [X + s * 0.534, tip + 0.054],
            [X + s * 0.453, tip - 0.213],
            [X, tip - 0.047],
          ],
          z,
          0.153,
        );
        a.plate(
          gold,
          [
            [X + s * 0.115, tip + 0.05],
            [X + s * 0.33, tip + 0.169],
            [X + s * 0.349, tip + 0.057],
            [X + s * 0.273, tip - 0.127],
          ],
          z - 0.133,
          0.052,
        );
        a.tube(mail, edge, [0.008, 0.111, 0.116, 0.007], 9, 3);
        a.tube(
          lit,
          edge.map(([px, py, pz]) => [px - s * 0.038, py, pz - 0.104] as Point),
          [0.002, 0.027, 0.027, 0.002],
        );
      }
      a.orb(gold, [X, tip + 0.019, z], [0.151, 0.179, 0.147]);
      a.orb(lit, [X, tip + 0.019, z - 0.126], [0.079, 0.101, 0.042]);
    } else if (kind === "tidecaller") {
      a.tube(
        mail,
        [
          [X, tip, z],
          [X + 0.062, tip + 0.446, z],
        ],
        [0.094, 0.002],
      );
      for (const s of sides)
        a.tube(
          gold,
          [
            [X, tip - 0.05, z],
            [X + s * 0.19, tip + 0.042, z],
            [X + s * 0.207, tip + 0.317, z],
          ],
          [0.044, 0.047, 0.003],
        );
      a.orb(lit, [X, tip + 0.026, z - 0.043], [0.07, 0.08, 0.063]);
    } else if (kind === "reaper") {
      a.tube(
        mail,
        [
          [X + 0.094, tip - 0.04, z],
          [X, tip + 0.107, z],
          [X - 0.344, tip + 0.197, z],
          [X - 0.698, tip + 0.141, z],
          [X - 0.96, tip - 0.046, z],
        ],
        [0.008, 0.091, 0.115, 0.066, 0.002],
        9,
        4,
      );
      a.orb(lit, [X, tip + 0.093, z - 0.07], [0.062, 0.087, 0.046]);
    } else {
      a.orb(lit, [X, tip + 0.123, z], [0.126, 0.165, 0.126]);
      for (const s of sides)
        a.tube(
          gold,
          [
            [X, tip - 0.066, z],
            [X + s * 0.139, tip + 0.04, z],
            [X + s * 0.176, tip + 0.238, z],
          ],
          [0.041, 0.049, 0.004],
        );
    }
  }
}

function upright(root: TransformNode, size: number, kind: string, base: string, dark: string, lit: string, elite: boolean) {
  const actor = root;
  root = new TransformNode(actor.name + "-guard", actor.getScene());
  root.parent = actor;
  root.scaling.setAll(size);
  const b = new Sculpt(root, "body"),
    h = new Sculpt(root, "head");
  const caster = ["sorcerer", "cultist", "pyromancer", "frostweaver", "tidecaller", "oracle", "reaper"].includes(kind);
  const heavy = ["brute", "warden", "arena_overlord"].includes(kind);
  const small = kind === "goblin" || kind === "bombardier";
  const width = heavy ? 0.453 : small ? 0.282 : 0.324;
  const height = small ? 0.886 : caster ? 0.879 : 0.971,
    skirt = caster ? 0.482 : width;
  const jacket = small ? hide : base;
  b.loft(
    jacket,
    [
      [-0.292, skirt * 0.837, 0.242],
      [-0.152, width * 0.767, 0.227],
      [0.014, width * 0.898, 0.239],
      [0.193, width * 1.12, 0.302],
      [0.301, width * 0.97, 0.261],
      [0.359, width * 0.61, 0.185],
    ],
    16,
  );
  b.loft(leather, [
    [-0.139, width * 0.947, 0.242],
    [-0.031, width * 0.922, 0.254],
  ]);
  b.orb(gold, [0, -0.077, -0.25], [0.095, 0.079, 0.031]);
  b.orb(lit, [0, -0.077, -0.277], [0.049, 0.051, 0.02]);
  b.tube(
    dark,
    [
      [-width * 0.735, 0.252, 0.089],
      [0, 0.211, 0.292],
      [width * 0.735, 0.252, 0.089],
    ],
    0.085,
  );
  // Large patterns and contrast on the back matter as much as the eyes
  // from the arena's high trailing camera.
  if (heavy) {
    for (const s of sides) {
      b.tube(
        kind === "brute" ? leather : iron,
        [
          [s * width * 0.85, 0.309, 0.08],
          [s * width * 0.71, 0.278, -0.2],
          [s * width * 0.38, 0.148, -0.278],
          [0, 0.065, -0.256],
        ],
        0.055,
      );
      b.tube(
        kind === "arena_overlord" ? lit : gold,
        [
          [s * width * 0.831, 0.29, -0.071],
          [s * width * 0.701, 0.222, -0.248],
          [s * width * 0.269, 0.093, -0.31],
          [0, 0.022, -0.288],
        ],
        0.016,
      );
      if (kind === "arena_overlord") {
        for (let i = 0; i < 3; i++) {
          b.tube(
            i === 1 ? "#78182a" : base,
            [
              [s * (0.23 - i * 0.08), 0.244, 0.113],
              [s * (0.354 - i * 0.079), -0.045, 0.367],
              [s * (0.437 - i * 0.081), -0.476 - i * 0.048, 0.497],
            ],
            [0.141, 0.126, 0.012],
          );
        }
      }
    }
    b.orb(gold, [0, 0.116, -0.305], [0.086, 0.092, 0.044]);
    b.orb(lit, [0, 0.116, -0.341], [0.051, 0.065, 0.028]);
  }
  if (small || kind === "archer" || kind === "lancer") {
    b.tube(
      leather,
      [
        [-0.19, 0.28, 0.138],
        [-0.206, 0.25, -0.144],
        [-0.079, 0.163, -0.29],
        [0.199, -0.047, -0.209],
        [0.25, -0.097, 0.105],
      ],
      0.066,
    );
    for (let i = 0; i < 3; i++)
      b.orb(gold, [-0.113 + i * 0.074, 0.173 - i * 0.05, -0.342 + i * i * 0.015], [0.023, 0.024, 0.021], undefined, 10);
    b.orb(hide, [0.136, -0.078, 0.239], [0.136, 0.129, 0.114]);
    b.orb(gold, [0.136, -0.077, 0.339], [0.031, 0.03, 0.021], undefined, 12);
  }
  if (kind === "tidecaller" || kind === "oracle" || kind === "reaper")
    for (const s of sides) {
      const c = kind === "tidecaller" ? "#45ddc5" : kind === "oracle" ? "#b47aca" : "#261b42";
      for (let i = 0; i < 3; i++) {
        const offset = kind === "reaper" ? -0.25 : 0.13;
        b.tube(
          i === 0 ? c : base,
          [
            [s * 0.212, 0.205, 0.135],
            [s * (0.387 + i * 0.05), 0.161 - i * 0.063, 0.313],
            [s * (0.785 - i * 0.072), 0.266 - i * 0.275 + offset, 0.505],
          ],
          [0.142, 0.139, 0.002],
        );
      }
      b.tube(
        kind === "reaper" ? mail : gold,
        [
          [0, 0.126, -0.278],
          [s * 0.202, 0.173, -0.267],
          [s * 0.299, 0.243, -0.171],
          [s * 0.38, 0.267, 0.129],
        ],
        0.032,
      );
    }
  if (caster) {
    b.loft(dark, [
      [-0.751, 0.433, 0.34, 0, 0.101],
      [-0.449, 0.412, 0.322, 0, 0.068],
      [-0.193, 0.29, 0.239],
      [-0.09, 0.268, 0.218],
    ]);
    b.loft(gold, [
      [-0.731, 0.435, 0.346, 0, 0.098],
      [-0.701, 0.43, 0.341, 0, 0.092],
    ]);
    for (let i = -1; i <= 1; i++)
      b.tube(
        base,
        [
          [i * 0.17, -0.076, -0.182],
          [i * 0.21, -0.35, -0.197],
          [i * 0.282, -0.584 + i * 0.025, -0.278],
        ],
        [0.063, 0.09, 0.003],
      );
    b.orb(gold, [0, 0.195, -0.303], [0.096, 0.131, 0.04]);
    b.orb(lit, [0, 0.195, -0.342], [0.051, 0.083, 0.025]);
  }
  if (kind === "tidecaller") {
    b.tube(
      base,
      [
        [0, -0.321, 0.145],
        [0.149, -0.52, 0.553],
        [0.491, -0.54, 0.719],
        [0.662, -0.334, 0.61],
        [0.614, -0.225, 0.465],
      ],
      [0.25, 0.159, 0.119, 0.067, 0.006],
      10,
      3,
    );
  }
  if (kind === "archer") {
    b.tube(
      hide,
      [
        [-0.074, -0.195, 0.297],
        [-0.308, 0.461, 0.347],
      ],
      0.132,
      10,
    );
    b.tube(
      gold,
      [
        [-0.275, 0.378, 0.347],
        [-0.311, 0.459, 0.347],
      ],
      0.144,
      10,
    );
    for (let i = 0; i < 3; i++) {
      b.tube(
        "#ebbd8b",
        [
          [-0.241, 0.346, 0.348],
          [-0.55 + i * 0.119, 0.679 - i * 0.047, 0.371],
        ],
        0.02,
      );
      b.orb("#ee7833", [-0.55 + i * 0.119, 0.679 - i * 0.047, 0.371], [0.044, 0.101, 0.036], [0, 0, 0.45]);
    }
    actor.metadata.archerBow = bow(root);
  }
  if (kind === "bombardier") {
    b.orb(hide, [0, 0.081, 0.217], [0.353, 0.366, 0.247]);
    for (const s of sides) {
      b.tube(
        iron,
        [
          [s * 0.124, -0.026, 0.321],
          [s * 0.124, 0.304, 0.394],
        ],
        0.104,
      );
      b.tube(
        gold,
        [
          [s * 0.124, 0.24, 0.373],
          [s * 0.124, 0.276, 0.384],
        ],
        0.11,
      );
      b.tube(
        "#f65b20",
        [
          [s * 0.124, 0.29, 0.394],
          [s * 0.119, 0.406, 0.419],
        ],
        0.022,
      );
    }
  }
  if (small) goblin(h, base, lit, kind === "bombardier");
  else if (kind === "brute") brute(h, lit);
  else if (heavy || kind === "lancer") helm(h, kind, base, dark, lit);
  else {
    mantle(h, base, dark, lit, kind);
    if (kind === "tidecaller" || kind === "frostweaver") iceCrown(h, kind, lit);
    if (kind === "pyromancer") for (let i = -1; i <= 1; i++) flame(h, i * 0.123, 0.124 - 0.061 * Math.abs(i), 0);
  }
  if (elite) {
    for (let i = -2; i <= 2; i++)
      h.tube(
        gold,
        [
          [i * 0.11, 0.115, -0.182],
          [i * 0.152, 0.397 - Math.abs(i) * 0.055, -0.188],
        ],
        [0.064, 0.004],
        7,
      );
  }
  armor(b, kind, width, base, dark, lit, heavy, caster);
  h.enchanted = b.enchanted = elite || kind === "tidecaller" || kind === "arena_overlord";
  const body = joint(b, 1, 0, height, 0);
  const head = joint(h, 1, 0, height + (small ? 0.463 : 0.47), 0);
  actor.metadata.modelHeight = size * (caster || heavy ? 1.793 : small ? 1.473 : 1.689);
  const girth = heavy ? 0.83 : small ? 0.722 : 0.727;
  body.scaling.set(girth, 1, heavy ? 0.87 : 0.76);
  head.scaling.set(small ? 0.529 : 0.504, heavy ? 0.63 : 0.616, small ? 0.648 : 0.588);
  animateGuard(
    actor,
    root,
    size,
    kind,
    base,
    dark,
    lit,
    caster ? 0 : height - 0.205,
    width * girth,
    heavy,
    small,
    body,
    head,
    (a, s) => {
      handGear(a, kind, s, base, dark, lit);
      if (kind === "bombardier" && s === 1) bomb(a, s);
      if (kind === "pyromancer") flame(a, 0, 0.067, 0);
      if (kind === "cultist" || kind === "oracle") {
        a.orb(lit, [0, 0.175, -0.041], [0.089, 0.105, 0.086]);
        a.orb(gold, [0, 0.092, -0.041], [0.115, 0.044, 0.121]);
      }
    },
  );
}

export function sculptEnemy(root: TransformNode, kind: string, size: number, elite: boolean) {
  root.metadata ??= {};
  if (kind === "fire_elemental" || kind === "earth_elemental") {
    return sculptElemental(root, kind === "fire_elemental", size, elite);
  }
  if (kind === "thornling") size *= 0.82;
  const [base, dark, lit] = palette[kind] || palette.goblin;
  const beast = kind === "runner" || kind === "storm_drake";
  const ascendant = buildAscendant(root, kind, elite, (part, x, y, z) => joint(part, size, x, y, z));
  if (ascendant) {
    movement(root, size, kind, ascendant.hip, base, dark, (_, phase, run, bob, c, dt) => {
      ascendant.animate?.(dt, c.casting ? ramp(c.cast) : 0, bob * size, Math.sin(phase) * run, run);
    });
  } else if (beast) buildPredator(root, size, kind, base, dark, lit, elite);
  else upright(root, size, kind, base, dark, lit, elite);
}

// Faceted neck guard, lapped cuirass and split cloth. The chamfers and
// shoulder fittings carry glints from both the front and the chase camera.
function armor(
  b: Sculpt,
  kind: string,
  w: number,
  base: string,
  dark: string,
  lit: string,
  heavy: boolean,
  caster: boolean,
) {
  const sea = kind === "tidecaller",
    lord = kind === "arena_overlord";
  const border = kind === "reaper" || kind === "frostweaver" ? mail : gold;
  const accent = sea ? "m#48bbac" : lord ? "m#aa2f22" : heavy ? iron : dark;
  b.loft(
    ink,
    [
      [0.269, 0.162, 0.148],
      [0.476, 0.112, 0.127, 0, -0.059],
    ],
    16,
  );
  b.loft(
    accent,
    [
      [0.235, w * 0.67, 0.219],
      [0.3, w * 0.73, 0.222],
      [0.383, w * 0.84, 0.206],
    ],
    14,
    0.73,
  );
  b.loft(
    border,
    [
      [0.369, w * 0.85, 0.215],
      [0.391, w * 0.861, 0.212],
    ],
    14,
    0.73,
  );
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.035 + 0.071 * i;
      b.plate(
        i === 1 ? accent : heavy ? base : dark,
        [
          [0, y + 0.024],
          [s * w * 0.796, y + 0.165],
          [s * w * 0.83, y + 0.068],
          [s * w * 0.23, y - 0.043],
          [0, y - 0.06],
        ],
        -0.215 - i * 0.027,
        0.109,
        0.021,
      );
      b.tube(
        i === 2 ? border : ink,
        [
          [0, y - 0.026, -0.283 - i * 0.024],
          [s * w * 0.263, y - 0.004, -0.281 - i * 0.024],
          [s * w * 0.752, y + 0.115, -0.267 - i * 0.023],
        ],
        [0.018, 0.016, 0.005],
        5,
        1,
      );
    }
    b.plate(
      accent,
      [
        [s * 0.063, -0.11],
        [s * w * 0.708, -0.101],
        [s * w * 0.89, -0.29],
        [s * 0.17, -0.364],
      ],
      -0.221,
      0.08,
    );
    if (caster) {
      b.plate(
        base,
        [
          [s * 0.023, -0.113],
          [s * 0.216, -0.083],
          [s * 0.331, -0.644],
          [s * 0.13, -0.812],
          [s * 0.062, -0.486],
        ],
        -0.272,
        0.056,
      );
      b.tube(
        border,
        [
          [s * 0.101, -0.129, -0.309],
          [s * 0.224, -0.529, -0.314],
          [s * 0.144, -0.65, -0.308],
        ],
        [0.019, 0.022, 0.005],
      );
      b.tube(
        lit,
        [
          [s * 0.138, -0.204, -0.316],
          [s * 0.239, -0.471, -0.316],
        ],
        [0.011, 0.019],
      );
    }
    if (sea || lord) {
      for (let i = 0; i < 4; i++) {
        const x = s * (0.166 + i * 0.091);
        b.tube(
          i % 2 ? border : accent,
          [
            [x, 0.276, 0.066],
            [x + s * 0.141, 0.486 - i * 0.047, 0.215],
            [x + s * 0.19, 0.824 - i * 0.111, 0.269],
          ],
          [0.062, 0.056, 0.003],
        );
      }
    }
    if (sea || lord || kind === "sorcerer" || kind === "reaper") {
      for (let j = 0; j < 4; j++) {
        const dx = 0.199 + 0.097 * j;
        b.plate(
          j % 2 ? accent : border,
          [
            [s * dx, 0.149],
            [s * (dx + 0.18), 0.273],
            [s * (dx + 0.265), 0.546 - j * 0.064],
            [s * dx, 0.321],
          ],
          0.178,
          0.074,
        );
        b.tube(
          lit,
          [
            [s * (dx + 0.07), 0.321, 0.111],
            [s * (dx + 0.238), 0.49 - j * 0.064, 0.119],
          ],
          [0.026, 0.002],
        );
      }
    }
    b.detailOnly(() => {
      for (let i = 0; i < 5; i++) {
        const a = s * (0.21 + i * 0.328);
        b.orb(border, [w * 0.944 * Math.sin(a), -0.075, -0.25 * Math.cos(a)], [0.018, 0.02, 0.018], undefined, 8);
      }
      b.tube(
        border,
        [
          [0, -0.038, 0.269],
          [s * w * 0.597, 0.202, 0.321],
          [s * w * 0.942, 0.274, 0.14],
        ],
        0.017,
      );
      b.tube(
        ink,
        [
          [0, 0.049, 0.289],
          [s * w * 0.388, 0.209, 0.357],
          [s * w * 0.818, 0.306, 0.147],
        ],
        0.026,
      );
    });
  }
  b.plate(
    border,
    [
      [0, 0.288],
      [0.072, 0.2],
      [0, 0.088],
      [-0.072, 0.2],
    ],
    -0.36,
    0.045,
  );
  b.plate(
    lit,
    [
      [0, 0.26],
      [0.043, 0.201],
      [0, 0.13],
      [-0.043, 0.201],
    ],
    -0.385,
    0.039,
  );
}
