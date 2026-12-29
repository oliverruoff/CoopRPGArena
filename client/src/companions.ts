import { type Scene, ShaderMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { createHero, poseHero } from "./heroes";
import { makeFooting } from "./footing";
import { techniques } from "./techniques";

export interface Summon {
  id: string;
  abilityId: string;
  kind: "wolf" | "image" | "grounding" | "spirit" | "ghoul" | "circle" | "succubus";
  position: { x: number; y?: number; z: number };
  facing: number;
  hp: number;
  maxHealth: number;
  targetId?: string | null;
}

export const companionMeshes = new Map<string, TransformNode>();
const sides = [-1, 1];
const { sin, cos, PI } = Math;
const brass = "m#ffc056",
  iron = "m#43425d",
  ice = "g#46eaff";
type Animator = (time: number, stride: number, attack: number, age: number) => void;

function joint(parent: TransformNode, name: string, x = 0, y = 0, z = 0) {
  const part = new TransformNode(parent.name + "-" + name, parent.getScene());
  part.position.set(x, y, z);
  part.parent = parent;
  return part;
}

export function sheep(root: TransformNode) {
  const body = joint(root, "fleece", 0, 0.64);
  const fleece = new Sculpt(body, "curls"),
    ivory = "#ffefdc",
    wool = "#dbcab9",
    skin = "#4a3848";
  fleece.orb(wool, [0, 0, 0], [0.44, 0.37, 0.59]);
  for (let i = 0; i < 24; i++) {
    const u = i / 12 - 1,
      a = i * 2.4,
      r = Math.sqrt(1 - u * u);
    fleece.orb(
      i % 4 ? ivory : "#ecdccc",
      [sin(a) * 0.33 * r, cos(a) * 0.3 * r, 0.47 * u],
      [0.205, 0.18, 0.2],
      undefined,
      10,
    );
  }
  fleece.orb(ivory, [0, 0.02, 0.56], [0.13, 0.14, 0.12]).finish();
  const head = joint(body, "head", 0, 0.04, -0.48);
  const face = new Sculpt(head, "muzzle");
  face.orb(skin, [0, 0, -0.085], [0.25, 0.25, 0.3]).orb("#99696d", [0, -0.08, -0.32], [0.175, 0.12, 0.1]);
  for (const d of sides) {
    face.orb(skin, [0.27 * d, 0.055, 0], [0.18, 0.07, 0.07], [0, 0.1 * d, -0.38 * d]);
    face.orb("#fff6ea", [0.134 * d, 0.035, -0.31], [0.077, 0.086, 0.055]);
    face.orb("#211628", [0.139 * d, 0.038, -0.348], [0.044, 0.056, 0.021]);
    face.orb("#331d22", [0.06 * d, -0.065, -0.411], [0.023, 0.019, 0.013]);
    face.orb(ivory, [0.116 * d, 0.205, -0.116], [0.16, 0.13, 0.19]);
  }
  face.orb("#fff9f1", [0, 0.22, -0.24], [0.14, 0.11, 0.13]).finish();
  const feet = sides.map((d) => {
    const foot = joint(body, "leg", d * 0.19, -0.18);
    const legs = new Sculpt(foot, "hooves");
    for (const z of [-0.3, 0.3]) {
      legs.tube(
        skin,
        [
          [0, 0, z],
          [0, -0.38, z],
        ],
        [0.082, 0.054],
      );
      legs.orb("#221c29", [0, -0.394, z], [0.071, 0.074, 0.1]);
    }
    legs.finish();
    return foot;
  });
  return (t: number) => {
    body.position.y = 0.64 + 0.115 * Math.abs(sin(t * 7));
    head.rotation.set(0.08 + 0.19 * sin(t * 4.5), 0.44 * sin(t * 2.7), 0.12 * sin(t * 4));
    feet.forEach((f, i) => (f.rotation.x = sides[i] * sin(t * 7) * 0.34));
  };
}

function wolf(root: TransformNode, spirit: boolean): Animator {
  const dark = spirit ? "#183965" : "#333241",
    fur = spirit ? "#2d99c3" : "#7d7f85";
  const tip = spirit ? "g#53f5ed" : "#eadac0",
    pale = spirit ? "#85edff" : "#c4bcb2";
  const skin = spirit ? "#114c73" : "#562e21",
    teeth = "#fff6e2";
  const torso = joint(root, "back", 0, 0.818);
  const b = new Sculpt(torso, "pelt");
  b.tube(
    fur,
    [
      [0, -0.06, 0.64],
      [0, 0, 0.4],
      [0, -0.025, 0.07],
      [0, 0.02, -0.31],
      [0, 0.1, -0.54],
    ],
    [0.1, 0.29, 0.26, 0.375, 0.235],
    20,
  );
  b.tube(
    dark,
    [
      [0, 0.13, 0.58],
      [0, 0.23, 0.33],
      [0, 0.215, 0],
      [0, 0.31, -0.34],
      [0, 0.48, -0.56],
    ],
    [0.01, 0.116, 0.087, 0.162, 0.09],
  );
  b.orb(pale, [0, -0.065, -0.46], [0.28, 0.29, 0.24]);
  for (const d of sides) {
    for (let i = 0; i < 4; i++) {
      const y = 0.32 - i * 0.15;
      b.tube(
        i < 2 ? fur : pale,
        [
          [0.15 * d, y, -0.55],
          [d * 0.3, y + 0.014, -0.4],
          [d * 0.4, y - 0.106, -0.24],
        ],
        [0.145, 0.122, 0],
      );
    }
    b.tube(
      skin,
      [
        [0, 0.371, -0.36],
        [d * 0.285, 0.26, -0.32],
        [d * 0.392, 0.03, -0.25],
        [d * 0.31, -0.19, -0.17],
        [0, -0.301, -0.18],
      ],
      0.055,
    );
    b.orb(spirit ? tip : brass, [d * 0.392, 0.05, -0.27], [0.05, 0.082, 0.083]);
  }
  b.finish();
  const skull = joint(torso, "neck", 0, 0.25, -0.53);
  const h = new Sculpt(skull, "snout");
  h.orb(fur, [0, 0.04, -0.16], [0.317, 0.3, 0.36]);
  h.tube(
    pale,
    [
      [0, -0.06, -0.27],
      [0, -0.086, -0.48],
      [0, -0.066, -0.637],
    ],
    [0.19, 0.133, 0.084],
  );
  h.orb("#181523", [0, -0.001, -0.628], [0.114, 0.07, 0.076]);
  h.tube(
    dark,
    [
      [0, 0.295, -0.097],
      [0, 0.25, -0.267],
      [0, 0.09, -0.454],
      [0, 0.034, -0.56],
    ],
    [0.103, 0.089, 0.056, 0.01],
  );
  for (const d of sides) {
    h.loft(dark, [
      [0.18, 0.132, 0.104, d * 0.176, -0.12],
      [0.343, 0.095, 0.07, d * 0.205, -0.09],
      [0.57, 0.005, 0.01, d * 0.264, 0],
    ]);
    h.tube(
      spirit ? ice : "#b9736b",
      [
        [d * 0.2, 0.25, -0.225],
        [d * 0.25, 0.505, -0.055],
      ],
      [0.068, 0],
    );
    h.orb(dark, [d * 0.172, 0.059, -0.41], [0.111, 0.081, 0.062], [0, -d * 0.61, d * 0.29]);
    h.orb(spirit ? "g#deffff" : "g#ffae22", [d * 0.155, 0.059, -0.457], [0.063, 0.033, 0.037], [0, -d * 0.6, d * 0.3]);
    h.tube(
      tip,
      [
        [d * 0.185, 0.017, -0.243],
        [d * 0.25, -0.04, -0.17],
        [d * 0.386, -0.098, 0.009],
      ],
      [0.1, 0.134, 0.001],
    );
    h.tube(
      teeth,
      [
        [d * 0.089, -0.125, -0.549],
        [d * 0.099, -0.225, -0.541],
      ],
      [0.031, 0],
    );
  }
  h.finish();
  const jaw = joint(skull, "jaw", 0, -0.127, -0.23);
  new Sculpt(jaw, "chin")
    .tube(
      tip,
      [
        [0, 0, 0],
        [0, -0.084, -0.18],
        [0, -0.072, -0.36],
      ],
      [0.128, 0.087, 0.054],
    )
    .finish();
  const tail = joint(torso, "tail", 0, 0.052, 0.48);
  new Sculpt(tail, "brush")
    .tube(
      fur,
      [
        [0, 0, 0],
        [0, -0.1, 0.32],
        [0, -0.28, 0.59],
        [0, -0.246, 0.788],
      ],
      [0.085, 0.15, 0.105, 0],
    )
    .tube(
      tip,
      [
        [0, -0.254, 0.49],
        [0, -0.294, 0.714],
        [0, -0.22, 0.93],
      ],
      [0.124, 0.097, 0],
    )
    .finish();
  const paws = sides.flatMap((d) =>
    sides.map((end) => {
      const leg = joint(torso, "legs", d * 0.179, -0.093, end * 0.391);
      const paw = new Sculpt(leg, "paw"),
        rear = end === 1;
      paw.tube(
        fur,
        [
          [0, 0.075, 0],
          [0, -0.255, rear ? -0.09 : 0.08],
          [0, -0.454, rear ? 0.102 : 0.036],
        ],
        [0.174, 0.116, 0.061],
      );
      paw.tube(
        pale,
        [
          [0, -0.434, rear ? 0.105 : 0.042],
          [0, -0.636, 0],
        ],
        [0.065, 0.063],
      );
      paw.orb(tip, [0, -0.65, -0.04], [0.094, 0.075, 0.132]).finish();
      return { leg, d, end };
    }),
  );
  return (t, moving, strike, age) => {
    const phase = t * 12,
      stride = sin(phase) * moving;
    const howl = Math.max(0, Math.sin(Math.min(1, age / 1.26) * PI));
    torso.position.y = 0.818 + 0.018 * sin(t * 3) + 0.09 * (1 - cos(phase)) * moving + 0.21 * strike;
    torso.position.z = -0.37 * strike;
    torso.rotation.x = 0.095 * stride;
    skull.rotation.x = 0.61 * howl - 0.42 * strike + 0.07 * sin(phase) * moving;
    skull.rotation.y = sin(t * 1.94) * 0.09;
    jaw.rotation.x = -0.14 - 0.42 * howl - 0.56 * strike - 0.047 * sin(t * 8);
    tail.rotation.y = 0.27 * sin(t * 4.2);
    tail.rotation.x = -0.18 - 0.19 * cos(t * 5);
    for (const { leg, d, end } of paws) {
      leg.rotation.x = 0.64 * sin(phase + 0.46 * d) * end * moving - 0.72 * end * strike;
      leg.position.y = -0.093 + Math.max(0, cos(phase + 0.46 * d) * end) * 0.15 * moving;
    }
  };
}

// An entire army shares five meshes. Babylon instances retain individual
// picking, joint transforms and culling without resculpting every spawn.
const armies = new WeakMap<Scene, ReturnType<typeof ghoulParts>>();
function ghoulParts(scene: Scene) {
  const template = new TransformNode("ghoul-template", scene);
  template.metadata = { summonId: "army" };
  template.setEnabled(false);
  const hide = "#637369",
    rot = "#302440",
    bone = "#d8c495",
    claw = "#bfd6ed";
  const c = new Sculpt(template, "cadaver");
  c.tube(
    hide,
    [
      [0, 0, 0.088],
      [0, 0.226, 0.081],
      [0, 0.436, -0.096],
      [0, 0.49, -0.246],
    ],
    [0.16, 0.101, 0.264, 0.14],
    15,
  );
  c.orb(rot, [0, 0.36, -0.21], [0.21, 0.171, 0.12]);
  c.loft(
    rot,
    [
      [-0.14, 0.242, 0.195, 0, 0.074],
      [0.078, 0.155, 0.14, 0, 0.06],
    ],
    10,
  );
  c.orb("#9aadb2", [0, 0.5, -0.37], [0.19, 0.22, 0.209]);
  c.orb(rot, [0, 0.386, -0.517], [0.139, 0.11, 0.076]);
  c.tube(
    bone,
    [
      [0, 0.312, -0.481],
      [0, 0.285, -0.564],
    ],
    [0.125, 0.081],
  );
  for (let i = 0; i < 4; i++) {
    c.tube(
      bone,
      [
        [0, 0.21 + i * 0.089, 0.093],
        [0, 0.279 + i * 0.1, 0.281],
      ],
      [0.058, 0.003],
    );
    for (const d of sides) {
      c.tube(
        bone,
        [
          [d * 0.2, 0.44 - i * 0.055, -0.065],
          [d * 0.167, 0.46 - i * 0.053, -0.27],
          [d * 0.029, 0.432 - i * 0.055, -0.31],
        ],
        [0.025, 0.018, 0.012],
        7,
        1,
      );
      const x = d * (0.024 + i * 0.025);
      c.tube(
        bone,
        [
          [x, 0.425, -0.57],
          [x, 0.372 - (i === 3 ? 0.053 : 0), -0.58],
        ],
        [0.021, 0.001],
        6,
        1,
      );
    }
  }
  for (const d of sides) {
    c.orb(rot, [d * 0.09, 0.53, -0.534], [0.084, 0.061, 0.048], [0, 0, 0.27 * d]);
    c.orb(ice, [d * 0.087, 0.53, -0.58], [0.051, 0.028, 0.025], [0, 0, 0.23 * d]);
    c.tube(
      hide,
      [
        [d * 0.141, 0.5, -0.344],
        [d * 0.264, 0.62, -0.226],
      ],
      [0.074, 0],
    );
    c.tube(
      "#43314e",
      [
        [d * 0.157, 0.052, 0.061],
        [d * 0.238, -0.074, 0.095],
        [d * 0.277, -0.228, 0.134],
      ],
      [0.08, 0.056, 0],
    );
  }
  const torso = c.finish();
  const members = sides.map((d) => {
    const fore = new Sculpt(template, "talons" + d);
    fore.tube(
      hide,
      [
        [0, 0.02, 0],
        [d * 0.215, -0.183, 0.08],
        [d * 0.242, -0.401, -0.205],
        [d * 0.195, -0.5, -0.407],
      ],
      [0.122, 0.096, 0.092, 0.063],
      11,
    );
    fore.tube(
      iron,
      [
        [d * 0.218, -0.451, -0.286],
        [d * 0.201, -0.49, -0.367],
      ],
      0.091,
    );
    fore.orb(hide, [d * 0.18, -0.529, -0.429], [0.091, 0.072, 0.089]);
    for (let i = -1; i <= 1; i++) {
      const x = 0.179 * d + i * 0.054;
      fore.tube(
        claw,
        [
          [x, -0.503, -0.433],
          [x + i * 0.017, -0.562, -0.594],
          [x, -0.658, -0.579],
        ],
        [0.029, 0.025, 0],
        7,
        1,
      );
    }
    const legs = new Sculpt(template, "shin" + d);
    legs.tube(
      hide,
      [
        [0, 0, 0],
        [d * 0.048, -0.187, -0.149],
        [d * 0.071, -0.348, 0.04],
        [d * 0.07, -0.404, -0.005],
      ],
      [0.086, 0.092, 0.041, 0.045],
    );
    legs.orb(rot, [d * 0.072, -0.414, -0.031], [0.082, 0.054, 0.143]);
    return { arm: fore.finish(), leg: legs.finish(), d };
  });
  return { template, torso, members };
}

function ghoul(root: TransformNode, small: boolean): Animator {
  const scene = root.getScene();
  let parts = armies.get(scene);
  if (!parts) {
    parts = ghoulParts(scene);
    armies.set(scene, parts);
  }
  const spine = parts.torso.createInstance(root.name + "-cadaver");
  spine.parent = root;
  const members = parts.members.map((limb) => {
    const d = limb.d;
    const arm = limb.arm.createInstance(root.name + "-reach" + d);
    arm.parent = spine;
    arm.position.set(d * 0.218, 0.408, -0.106);
    const leg = limb.leg.createInstance(root.name + "-hip" + d);
    leg.parent = spine;
    leg.position.set(d * 0.129, -0.021, 0.052);
    return { arm, leg, d };
  });
  // The hand clears the earth first. Collision and attacks stay server-driven.
  return (t, moving, strike, age) => {
    const climb = (1 - Math.min(1, age / (small ? 0.38 : 0.5))) ** 1.25,
      phase = t * 14;
    spine.position.y = 0.49 - climb * 1.05 + (0.018 + 0.05 * moving) * Math.abs(sin(phase)) + 0.146 * strike;
    spine.position.z = -0.249 * strike;
    spine.rotation.x = -0.19 * strike + 0.07 * sin(phase) * moving;
    spine.rotation.y = 0.21 * sin(phase) * moving + 0.087 * sin(t * 4);
    for (const { arm, leg, d } of members) {
      arm.rotation.x =
        0.038 + 0.16 * sin(t * 7) + d * 0.5 * cos(phase) * moving + 0.88 * strike + (d === 1 ? 1.86 : 1.04) * climb;
      arm.rotation.z = d * (0.193 - 0.61 * strike + 0.16 * sin(t * 5));
      leg.rotation.x = d * 0.66 * cos(phase) * moving - 0.36 * strike;
    }
  };
}

export function disposeCompanion(root: TransformNode) {
  if (root.metadata.kind !== "ghoul") return root.dispose(false, true);
  // Only the selection ring belongs to this ghoul. Materials on the
  // instanced limbs must stay alive until the last ghoul is gone.
  const scene = root.getScene();
  root.metadata.footingMesh.dispose(false, true);
  root.dispose();
  const parts = armies.get(scene);
  if (parts && !parts.torso.instances.length) {
    parts.template.dispose(false, true);
    armies.delete(scene);
  }
}

function succubus(root: TransformNode): Animator {
  // Dusk knight silhouette, crescent horns and a hinged, scalloped pair of wings.
  const body = joint(root, "waist", 0, 0.735);
  const purp = "#915979",
    black = "#251635",
    ruby = "g#ff2073",
    trim = "m#dd9652";
  const b = new Sculpt(body, "cuirass");
  b.loft(iron, [
    [-0.215, 0.26, 0.18],
    [-0.045, 0.187, 0.142],
    [0.12, 0.14, 0.118],
    [0.332, 0.217, 0.169],
    [0.48, 0.21, 0.122],
    [0.502, 0.085, 0.076],
  ]);
  b.loft(purp, [
    [0.46, 0.083, 0.073],
    [0.59, 0.07, 0.07],
  ]);
  b.loft("#7e1d4d", [
    [-0.535, 0.29, 0.237, 0, 0.17],
    [-0.35, 0.305, 0.178, 0, 0.084],
    [0.026, 0.167, 0.16],
  ]);
  b.loft(trim, [
    [-0.04, 0.205, 0.168],
    [0.032, 0.167, 0.157],
  ]);
  b.orb(black, [0, 0.699, 0], [0.22, 0.243, 0.2]);
  b.orb(purp, [0, 0.661, -0.062], [0.17, 0.191, 0.157]);
  b.plate(
    iron,
    [
      [-0.14, 0.645],
      [0, 0.561],
      [0.14, 0.645],
      [0, 0.438],
    ],
    -0.188,
    0.072,
  );
  for (const d of sides) {
    b.orb(ruby, [d * 0.076, 0.674, -0.211], [0.047, 0.015, 0.025], [0, -d * 0.24, d * 0.21]);
    b.orb(iron, [d * 0.226, 0.411, 0], [0.136, 0.129, 0.15]);
    b.tube(
      trim,
      [
        [d * 0.243, 0.479, -0.036],
        [d * 0.36, 0.57, -0.012],
        [d * 0.423, 0.706, 0.036],
      ],
      [0.081, 0.039, 0],
    );
    b.tube(
      black,
      [
        [d * 0.137, 0.856, -0.037],
        [d * 0.26, 0.974, 0.074],
        [d * 0.302, 1.11, 0.162],
        [d * 0.245, 1.222, 0.125],
        [d * 0.166, 1.24, 0.018],
      ],
      [0.097, 0.081, 0.052, 0.029, 0],
    );
    b.tube(
      trim,
      [
        [d * 0.183, 0.899, 0.018],
        [d * 0.225, 0.931, 0.042],
      ],
      [0.097, 0.094],
    );
    b.tube(
      "#4c154a",
      [
        [d * 0.16, 0.779, -0.09],
        [d * 0.195, 0.649, 0.025],
        [d * 0.224, 0.445, 0.13],
        [d * 0.175, 0.294, 0.214],
      ],
      [0.083, 0.095, 0.074, 0],
    );
    b.tube(
      trim,
      [
        [d * 0.148, 0.835, -0.131],
        [d * 0.071, 0.785, -0.196],
        [0, 0.741, -0.235],
      ],
      0.022,
    );
    b.tube(
      trim,
      [
        [d * 0.2, 0.409, -0.11],
        [d * 0.113, 0.318, -0.166],
        [0, 0.204, -0.154],
      ],
      0.026,
    );
    b.plate(
      iron,
      [
        [0.03 * d, -0.032],
        [0.161 * d, -0.017],
        [0.29 * d, -0.385],
        [0.152 * d, -0.512],
      ],
      -0.19,
      0.049,
    );
  }
  for (const y of [0.786, 0.315, 0.008]) b.orb(ruby, [0, y, y > 0.5 ? -0.226 : -0.178], [0.043, 0.061, 0.044]);
  b.finish();
  const tail = joint(body, "tail", 0, -0.093, 0.138);
  new Sculpt(tail, "barb")
    .tube(
      purp,
      [
        [0, 0, 0],
        [0, -0.23, 0.312],
        [-0.242, -0.284, 0.609],
        [-0.277, -0.08, 0.913],
        [-0.112, 0.178, 0.966],
      ],
      [0.07, 0.051, 0.041, 0.033, 0.021],
    )
    .tube(
      ruby,
      [
        [-0.162, 0.109, 0.956],
        [-0.115, 0.186, 0.969],
        [-0.042, 0.324, 0.902],
      ],
      [0.026, 0.082, 0],
    )
    .finish();
  const limbs = sides.map((d) => {
    const wing = joint(body, "pinion", d * 0.117, 0.364, 0.154);
    const w = new Sculpt(wing, "membrane");
    const shoulder: Point = [d * 0.21, 0.165, 0.14],
      apex: Point = [d * 0.526, 0.51, 0.28];
    w.tube(black, [[0, 0, 0], shoulder, apex, [d * 0.567, 0.697, 0.217]], [0.081, 0.054, 0.048, 0.001]);
    const tips: Point[] = [
      [d * 1.047, 0.082, 0.424],
      [d * 0.893, -0.206, 0.476],
      [d * 0.557, -0.404, 0.384],
      [d * 0.292, -0.268, 0.252],
      [0, 0, 0],
    ];
    const roots: Point[] = [apex, apex, apex, shoulder, [0, 0, 0]];
    for (let j = 0; j < 4; j++) {
      const end = tips[j],
        start = roots[j];
      w.tube(black, [start, end], [0.031, 0.006]);
      w.tube(ruby, [start, end], [0.016, 0.005]);
      // Curved trailing edge with actual thickness so both sides catch the light.
      w.surface(j % 2 ? "#9b2357" : "#741f55", 6, 12, (i, k) => {
        const u = (k < 6 ? k : 11 - k) / 5,
          v = i / 5;
        const p = roots[j + 1],
          q = tips[j + 1],
          f = v - 0.174 * Math.sin(PI * u) * v;
        return [0, 1, 2].map(
          (n) =>
            ((1 - u) * start[n] + u * p[n]) * (1 - f) +
            ((1 - u) * end[n] + u * q[n]) * f +
            (n === 2 ? 0.059 * sin(PI * u) + (k < 6 ? 0.009 : -0.009) : 0),
        ) as Point;
      });
    }
    w.finish();
    const arm = joint(body, "arm", d * 0.214, 0.408, 0);
    const a = new Sculpt(arm, "vambrace");
    a.tube(
      purp,
      [
        [0, 0, 0],
        [d * 0.153, -0.239, 0],
        [d * 0.184, -0.405, -0.224],
      ],
      [0.081, 0.058, 0.043],
    );
    a.tube(
      iron,
      [
        [d * 0.145, -0.223, 0.012],
        [d * 0.185, -0.423, -0.218],
      ],
      [0.092, 0.07],
    );
    a.tube(
      trim,
      [
        [d * 0.166, -0.38, -0.178],
        [d * 0.186, -0.406, -0.201],
      ],
      0.076,
    );
    a.orb(black, [d * 0.197, -0.438, -0.244], [0.058, 0.068, 0.084]).finish();
    const thigh = joint(body, "leg", d * 0.11, -0.097);
    new Sculpt(thigh, "boot")
      .tube(
        iron,
        [
          [0, 0, 0],
          [0, -0.272, -0.082],
          [d * 0.06, -0.487, 0.087],
          [d * 0.061, -0.591, 0.005],
        ],
        [0.107, 0.097, 0.046, 0.048],
      )
      .orb(black, [d * 0.061, -0.598, -0.029], [0.067, 0.049, 0.107])
      .finish();
    return { arm, wing, thigh, d };
  });
  const lash = joint(limbs[1].arm, "whip", 0.193, -0.433, -0.22);
  new Sculpt(lash, "ember")
    .tube(
      trim,
      [
        [0, -0.13, 0.052],
        [0, 0.177, -0.104],
      ],
      0.033,
    )
    .tube(
      ruby,
      [
        [0, 0.171, -0.099],
        [0.109, 0.276, -0.418],
        [0.273, 0.139, -0.702],
        [0.192, -0.114, -0.937],
        [0.018, -0.133, -1.23],
      ],
      [0.021, 0.025, 0.018, 0.013, 0.002],
    )
    .finish();
  return (t, moving, hit) => {
    body.position.y = 0.859 + 0.07 * sin(t * 4) + 0.092 * hit;
    body.rotation.y = 0.081 * sin(t * 2.7) + 0.584 * hit;
    body.rotation.x = -0.174 * moving;
    tail.rotation.y = 0.72 * sin(t * 2.9);
    lash.rotation.x = 0.81 + 0.384 * sin(t * 3) - 0.97 * hit;
    lash.rotation.y = -0.59 - 0.21 * sin(t * 4) + 1.55 * hit;
    for (const { wing, arm, thigh, d } of limbs) {
      wing.rotation.y = d * (-0.24 + 0.54 * sin(t * 4.8));
      wing.rotation.z = d * 0.21 * cos(t * 4.8);
      arm.rotation.x = 0.12 + 0.107 * sin(t * 4) + (d === 1 ? 1.053 : -0.46) * hit;
      arm.rotation.z = d * (0.113 + 0.062 * cos(t * 3));
      thigh.rotation.x = -0.226 + d * (0.274 + 0.19 * moving * sin(t * 9));
    }
  };
}

function grounding(root: TransformNode): Animator {
  const pillar = new Sculpt(root, "thunderstone");
  pillar.loft(iron, [
    [0, 0.44, 0.44],
    [0.11, 0.436, 0.436],
    [0.26, 0.19, 0.19],
    [0.94, 0.214, 0.214],
    [1.09, 0.34, 0.34],
  ]);
  for (const [y, r] of [
    [0.11, 0.437],
    [0.28, 0.222],
    [0.865, 0.249],
    [1.044, 0.35],
  ]) {
    pillar.loft("m#bc5932", [
      [y, r, r],
      [y + 0.06, r, r],
    ]);
  }
  for (const d of sides) {
    pillar.tube(
      brass,
      [
        [d * 0.229, 0.873, 0],
        [d * 0.465, 1.14, 0],
        [d * 0.43, 1.39, 0],
      ],
      [0.071, 0.058, 0],
    );
    pillar.tube(
      ice,
      [
        [0, 0.762, d * 0.218],
        [0.055, 0.514, d * 0.242],
        [-0.045, 0.555, d * 0.242],
        [0.008, 0.34, d * 0.199],
      ],
      [0.009, 0.019, 0.018, 0.01],
    );
  }
  pillar.finish();
  const coil = joint(root, "copper", 0, 1.357);
  const c = new Sculpt(coil, "gyroscope");
  for (const d of sides) {
    const path: Point[] = Array.from({ length: 29 }, (_, i) => [
      cos((i * PI) / 14) * 0.415,
      sin((i * PI) / 14) * 0.24,
      sin((i * PI) / 14) * d * 0.327,
    ]);
    c.tube("m#f69d43", path, 0.025, 7, 1);
  }
  c.loft(
    ice,
    [
      [-0.219, 0, 0],
      [0, 0.148, 0.148],
      [0.278, 0, 0],
    ],
    10,
  ).finish();
  return (t) => {
    coil.rotation.y = t * 3.1;
    coil.position.y = 1.415 + 0.084 * sin(t * 4);
  };
}

function circle(root: TransformNode): Animator {
  const emerald = "g#5df42c",
    dark = "m#17293a";
  const band = new Sculpt(root, "portal");
  const glyph = joint(root, "inscription");
  const marks = new Sculpt(glyph, "glyphs");
  for (let i = 0; i < 12; i++) {
    const a = (PI * i) / 6;
    const p = (r: number, da: number, y = 0.05): Point => [r * sin(a + da), y, r * cos(a + da)];
    band.tube(dark, [p(0.91, -0.248), p(0.91, 0), p(0.91, 0.248)], 0.123, 10, 1);
    band.tube(emerald, [p(1.035, -0.227), p(1.035, 0), p(1.035, 0.227)], 0.012, 8, 1);
    band.tube(
      emerald,
      [p(0.93, -0.068, 0.17), p(0.792, 0, 0.094), p(0.93, 0.068, 0.17), p(0.985, 0.012, 0.162)],
      [0.015, 0.026, 0.022, 0.006],
      6,
      1,
    );
    marks.tube(emerald, [p(0.712, 0), p(0.54, 0.17), p(0.712, 0.24), p(0.712, 0.39)], [0.005, 0.014, 0.023, 0.003], 6, 1);
    if (i % 3 === 0) {
      band.tube(dark, [p(1.122, 0), p(1.154, 0, 0.245), p(1.062, 0, 0.607)], [0.123, 0.102, 0.001]);
      band.orb(emerald, p(1.109, 0, 0.374), [0.043, 0.089, 0.043]);
    }
  }
  band.finish();
  marks.finish();
  return (t) => {
    root.rotation.y = t * 0.27;
    glyph.rotation.y = -t * 0.92;
  };
}

function mirror(root: TransformNode): Animator {
  const body = joint(root, "illusion");
  body.metadata = { classId: "mage" };
  createHero(body, "mage");
  return (time, moving, strike) => {
    body.metadata.action = strike ? { id: "mage_frostbolt", skill: techniques.mage_frostbolt, side: 1 } : undefined;
    body.metadata.actionProgress = strike ? 0.44 + 0.56 * (1 - strike) : 1;
    poseHero(body, time, time * 10, moving, false, false);
  };
}

export function companion(root: TransformNode, summon: Summon, small: boolean) {
  const kind = summon.kind;
  root.metadata = { kind, attackAt: -10, summonId: summon.id };
  const move =
    kind === "wolf" || kind === "spirit"
      ? wolf(root, kind === "spirit")
      : kind === "ghoul"
        ? ghoul(root, small)
        : kind === "succubus"
          ? succubus(root)
          : kind === "image"
            ? mirror(root)
            : kind === "circle"
              ? circle(root)
              : grounding(root);
  for (const mesh of root.getChildMeshes()) {
    mesh.isPickable = kind !== "circle";
    if (mesh.isPickable) mesh.metadata = { ...mesh.metadata, summonId: summon.id };
    if (kind === "spirit" && mesh.material instanceof ShaderMaterial) {
      mesh.material.alpha = 0.76;
      mesh.material.setFloat("opacity", 0.76);
    }
  }
  if (kind !== "circle") makeFooting(root, kind === "image" ? 0.82 : kind === "wolf" || kind === "spirit" ? 0.67 : 0.51);
  root.rotation.y = (summon.facing ?? 0) + PI;
  const { x, y, z } = summon.position;
  root.position.set(x, y ?? 0, z);
  const born = performance.now() / 1000;
  let last = born,
    speed = 0;
  const seed = root.uniqueId % 31;
  const lastPos = new Vector3(x, y ?? 0, z);
  return (t: number, pet: Summon) => {
    const dt = Math.max(0.001, Math.min(0.13, t - last)),
      blend = 1 - Math.exp(-dt * 18);
    last = t;
    const p = pet.position;
    lastPos.set(p.x, p.y ?? 0, p.z);
    const dist = Vector3.Distance(lastPos, root.position);
    speed += (Math.min(1, dist * 4.8) - speed) * blend;
    Vector3.LerpToRef(root.position, lastPos, dist > 5 ? 1 : blend, root.position);
    const delta = pet.facing + PI - root.rotation.y;
    if (Number.isFinite(delta)) root.rotation.y += Math.atan2(sin(delta), cos(delta)) * blend;
    const swing = Math.max(0, 1 - (t - root.metadata.attackAt) / 0.435);
    const age = t - born;
    if (kind !== "ghoul") root.scaling.setAll(Math.min(1, 0.15 + age * 3.4) + 0.097 * sin(Math.min(1, age * 3.4) * PI));
    move(t + seed, speed, Math.sin(PI * swing ** 1.8), age);
  };
}
