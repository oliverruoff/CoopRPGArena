import { visuals } from "./visuals";
import { Mesh, StandardMaterial, TransformNode, VertexData } from "@babylonjs/core";
import type { JumpFrame } from "./jump";
import { Sculpt, type Point, type Row } from "./sculpt";
import { smooth } from "./techniques";
import { stroke } from "./melee";
import { poseSpirit, spiritModel, type SpiritRig } from "./druid-spirits";

const sides = [-1, 1];
const bronze = "m#9d5328",
  gold = "m#efb956",
  enamel = "m#166155",
  tooth = "#ffe6b4";
const bearCoat = {
  fur: "#964825",
  dark: "#4c271e",
  black: "#271a1d",
  light: "#d47a39",
  muzzle: "#efb772",
  marking: "g#edac42",
  iris: "g#beff73",
  ear: "#b95732",
};
const catCoat = {
  fur: "#244760",
  dark: "#152941",
  black: "#100f23",
  light: "#44799a",
  muzzle: "#b8d7dc",
  marking: "g#4ee5c9",
  iris: "g#fff074",
  ear: "#824a77",
};
type Coat = typeof bearCoat;

interface Leg {
  upper: Mesh;
  lower: Mesh;
  paw: Mesh;
  height: number;
  length: number;
  front: boolean;
  side: number;
}
interface BeastRig {
  bear: boolean;
  spine: TransformNode;
  head: Mesh;
  tail: Mesh;
  legs: Leg[];
}

function contactShadow(root: TransformNode, bear: boolean) {
  const mesh = new Mesh(root.name + "-contact-shadow", root.getScene());
  const material = new StandardMaterial(mesh.name, root.getScene());
  const data = new VertexData();
  const positions = [0, 0.035, 0],
    indices: number[] = [],
    colors = [0, 0, 0, 0.52];
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    positions.push(Math.sin(a) * (bear ? 1 : 0.73), 0.035, Math.cos(a) * (bear ? 1.37 : 1.09));
    colors.push(0, 0, 0, 0);
    indices.push(0, i + 1, ((i + 1) % 32) + 1);
  }
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = true;
  mesh.parent = root;
  material.backFaceCulling = false;
  material.disableLighting = true;
  mesh.material = material;
  mesh.isPickable = false;
}

// A single, continuous surface from the throat to the croup. In this loft
// the section axis becomes local Z after rotation, and the depth points down.
function trunk(spine: TransformNode, coat: Coat, bear: boolean) {
  const body = new Sculpt(spine, "coat");
  const rows: Row[] = bear
    ? [
        [-0.79, 0.02, 0.02, 0, -0.96],
        [-0.71, 0.31, 0.32, 0, -0.94],
        [-0.54, 0.48, 0.485, 0, -0.91],
        [-0.36, 0.54, 0.56, 0, -0.88],
        [-0.22, 0.55, 0.55, 0, -0.86],
        [0, 0.49, 0.48, 0, -0.81],
        [0.24, 0.445, 0.39, 0, -0.81],
        [0.42, 0.454, 0.408, 0, -0.79],
        [0.61, 0.456, 0.415, 0, -0.77],
        [0.79, 0.369, 0.35, 0, -0.77],
        [0.9, 0.26, 0.24, 0, -0.76],
        [0.965, 0.11, 0.11, 0, -0.76],
        [0.98, 0.01, 0.01, 0, -0.76],
      ]
    : [
        [-0.68, 0.016, 0.018, 0, -0.72],
        [-0.62, 0.21, 0.23, 0, -0.711],
        [-0.47, 0.294, 0.31, 0, -0.67],
        [-0.3, 0.326, 0.35, 0, -0.635],
        [-0.12, 0.316, 0.311, 0, -0.615],
        [0.06, 0.26, 0.255, 0, -0.64],
        [0.24, 0.225, 0.21, 0, -0.68],
        [0.45, 0.284, 0.255, 0, -0.69],
        [0.585, 0.291, 0.266, 0, -0.66],
        [0.716, 0.221, 0.214, 0, -0.641],
        [0.79, 0.136, 0.14, 0, -0.65],
        [0.834, 0.01, 0.01, 0, -0.67],
      ];
  body.loft(coat.fur, rows, 26).finish().rotation.x = Math.PI / 2;

  const back = new Sculpt(spine, "mantle");
  if (bear) {
    // Layered tufts form a sunburst around the collar.
    back.orb(coat.dark, [0, 1.015, -0.385], [0.56, 0.459, 0.494]);
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.367,
        x = Math.sin(a),
        y = Math.cos(a);
      back.tube(
        Math.abs(i) % 2 ? coat.fur : coat.light,
        [
          [0.45 * x, 1 + 0.38 * y, -0.555],
          [0.541 * x, 1 + 0.465 * y, -0.433],
          [0.572 * x, 1 + 0.485 * y, -0.289],
          [0.617 * x, 0.945 + 0.54 * y, -0.115 + 0.03 * (i % 2)],
        ],
        [0.081, 0.127, 0.097, 0.003],
        10,
      );
    }
    back.orb(coat.dark, [0, 0.859, 0.932], [0.161, 0.153, 0.17]);
    for (const side of sides) {
      back.tube(
        coat.light,
        [
          [0.31 * side, 0.91, 0.72],
          [0.28 * side, 0.913, 0.843],
          [0.163 * side, 0.87, 0.96],
        ],
        [0.082, 0.052, 0.002],
      );
    }
  } else {
    back.orb(coat.dark, [0, 0.585, -0.472], [0.299, 0.32, 0.322]);
  }

  // The gold-bound emerald collar is visible from the overhead camera.
  const radius = bear ? 0.548 : 0.32,
    y = bear ? 0.905 : 0.675,
    z = bear ? -0.118 : -0.414;
  const collar = (dz: number) =>
    Array.from({ length: 25 }, (_, i): Point => {
      const a = (i * Math.PI) / 12;
      return [radius * Math.sin(a), y + radius * 0.93 * Math.cos(a), z + dz + 0.065 * Math.cos(a)];
    });
  back.tube(enamel, collar(0), bear ? 0.063 : 0.041, 10, 1);
  for (const side of sides) back.tube(gold, collar(side * (bear ? 0.05 : 0.032)), bear ? 0.022 : 0.015, 8, 1);
  const sealY = y + radius * 0.93 + 0.041;
  back.orb(bronze, [0, sealY, z + 0.06], [0.135, 0.045, 0.147]);
  back.orb(gold, [0, sealY + 0.017, z + 0.06], [0.115, 0.046, 0.128]);
  back.orb(coat.marking, [0, sealY + 0.042, z + 0.06], [0.073, 0.048, 0.087]);
  // Layer a second row of guard hairs and brass collar scales into the
  // existing mantle. Their tips point along the running silhouette.
  back.detailOnly(()=>{
    for(const d of sides) for(let i=0;i<6;i++) {
      const a=.205+.21*i, x=Math.sin(a)*d, up=Math.cos(a);
      const tuft=(r:number,offset:number):Point=>[x*radius*r,y+up*radius*.93*r,z+offset];
      back.tube(i%2?coat.light:coat.dark,[tuft(.91,.061),tuft(1.09,.112),tuft(1.05,.26)],
        [.013,radius*.119,.002],7,2);
      back.tube(i%2?bronze:gold,[tuft(1.03,-.034),tuft(1.163,.03),tuft(1.126,.104)],
        [.011,radius*.076,.001],6,1);
    }
  });
  for (const side of sides) {
    if (bear) {
      back.tube(
        bronze,
        [
          [0.028 * side, 1.37, 0.055],
          [0.28 * side, 1.198, 0.147],
          [0.461 * side, 0.979, 0.337],
          [0.428 * side, 0.65, 0.512],
        ],
        0.045,
      );
      back.tube(
        gold,
        [
          [0.028 * side, 1.396, 0.055],
          [0.28 * side, 1.221, 0.147],
          [0.47 * side, 0.989, 0.337],
          [0.445 * side, 0.647, 0.512],
        ],
        0.014,
      );
    }
    // Tapering markings follow the elliptical surface of each section.
    for (const row of rows.slice(bear ? 7 : 4, bear ? 10 : 9)) {
      const [ax, rx, ry, , offset = 0] = row;
      const path = [0.19, 0.44, 0.74, 1.02, 1.23].map((a, i): Point => [
        side * (rx + 0.004) * Math.sin(a),
        -offset + (ry + 0.004) * Math.cos(a),
        ax + 0.026 * Math.sin(i * 1.35),
      ]);
      back.tube(bear ? coat.light : coat.marking, path, [0.004, 0.024, 0.021, 0.014, 0.002], 7);
    }
  }
  back.finish();
}

// The face has a shortened wedge-shaped muzzle, layered eyelids and a
// separate light catch on the nose. Local -Z is the direction of travel.
function face(spine: TransformNode, coat: Coat, bear: boolean) {
  const head = new Sculpt(spine, "mask");
  head.loft(
    coat.fur,
    [
      [-0.315, 0.04, 0.05],
      [-0.267, 0.212, 0.242],
      [-0.156, 0.309, 0.322],
      [0.008, 0.386, 0.362],
      [0.135, 0.359, 0.326],
      [0.229, 0.294, 0.256],
      [0.295, 0.183, 0.164],
      [0.319, 0.04, 0.05],
    ],
    24,
  );
  for (const side of sides) {
    if (bear) {
      head.orb(coat.dark, [side * 0.312, 0.231, 0.054], [0.15, 0.152, 0.094], [0, side * -0.38, 0]);
      head.orb(coat.ear, [side * 0.326, 0.238, -0.011], [0.099, 0.098, 0.047], [0, side * -0.38, 0]);
      head.orb(coat.black, [side * 0.328, 0.231, -0.04], [0.06, 0.063, 0.029], [0, side * -0.38, 0]);
    } else {
      head.loft(
        coat.dark,
        [
          [0.078, 0.145, 0.113, side * 0.243, 0.037],
          [0.213, 0.157, 0.109, side * 0.267, 0.045],
          [0.396, 0.081, 0.07, side * 0.329, 0.099],
          [0.488, 0.041, 0.046, side * 0.361, 0.131],
          [0.634, 0.004, 0.004, side * 0.408, 0.214],
        ],
        14,
      );
      head.loft(
        coat.ear,
        [
          [0.187, 0.107, 0.04, side * 0.275, -0.043],
          [0.268, 0.091, 0.036, side * 0.298, -0.039],
          [0.436, 0.011, 0.021, side * 0.354, 0.04],
        ],
        12,
      );
      head.tube(
        coat.marking,
        [
          [side * 0.181, 0.21, -0.087],
          [side * 0.259, 0.326, -0.062],
          [side * 0.352, 0.464, 0.036],
        ],
        [0.004, 0.024, 0.003],
      );
      head.tube(
        coat.light,
        [
          [side * 0.153, 0.176, 0.162],
          [side * 0.272, 0.29, 0.17],
          [side * 0.372, 0.478, 0.163],
        ],
        [0.059, 0.063, 0.008],
      );
    }
    // Cheek ruffs and swept back sideburns.
    for (let i = 0; i < 3; i++) {
      const h = 0.058 - i * 0.082;
      head.tube(
        i === 1 ? coat.light : coat.fur,
        [
          [0.228 * side, h, -0.156],
          [0.325 * side, h - 0.044, -0.111],
          [(0.451 - i * 0.023) * side, h - 0.12, 0.034],
          [side * (0.501 - 0.042 * i), h - 0.162, 0.146],
        ],
        [0.095, 0.116, 0.06, 0.003],
        10,
      );
    }
    head.tube(
      coat.dark,
      [
        [side * 0.069, 0.042, -0.303],
        [side * 0.154, 0.05, -0.291],
        [side * 0.27, 0.101, -0.237],
      ],
      [0.028, 0.084, 0.052],
    );
    head.orb(coat.black, [side * 0.171, 0.049, -0.335], [0.108, 0.076, 0.044], [0, -side * 0.39, side * 0.32]);
    head.orb(coat.iris, [side * 0.173, 0.055, -0.362], [0.075, 0.049, 0.031], [0, -side * 0.39, side * 0.29]);
    head.orb(coat.black, [side * 0.162, 0.055, -0.392], [bear ? 0.026 : 0.013, 0.035, 0.01]);
    head.orb("g#fffadd", [side * 0.147, 0.074, -0.401], [0.012, 0.013, 0.009]);
    head.tube(
      coat.light,
      [
        [side * 0.038, 0.072, -0.35],
        [side * 0.153, 0.133, -0.313],
        [side * 0.293, 0.179, -0.169],
      ],
      [0.017, 0.053, 0.015],
    );
    head.tube(
      coat.marking,
      [
        [side * 0.232, -0.01, -0.276],
        [side * 0.284, -0.055, -0.243],
        [side * 0.359, -0.064, -0.127],
      ],
      [0.012, 0.029, 0.003],
    );
    head.tube(
      coat.marking,
      [
        [side * 0.114, 0.173, -0.261],
        [side * 0.179, 0.254, -0.14],
        [side * 0.26, 0.291, 0.081],
      ],
      [0.008, 0.031, 0.004],
    );
  }
  const muzzle = bear ? -0.473 : -0.391;
  head.orb(coat.dark, [0, -0.221, muzzle + 0.099], [0.191, 0.096, 0.166]);
  head.orb(coat.black, [0, -0.194, muzzle + 0.043], [0.173, 0.062, 0.141]);
  head.orb(coat.muzzle, [0, -0.076, muzzle + 0.104], [0.154, 0.122, 0.207]);
  for (const side of sides) {
    head.orb(coat.muzzle, [side * 0.089, -0.134, muzzle], [0.119, 0.09, 0.112]);
    head.tube(
      tooth,
      [
        [side * 0.144, -0.166, muzzle - 0.041],
        [side * 0.146, -0.226, muzzle - 0.037],
        [side * 0.135, bear ? -0.292 : -0.372, muzzle + 0.002],
      ],
      [0.032, 0.024, 0.003],
      8,
    );
  }
  head.loft(
    coat.black,
    [
      [-0.152, 0.018, 0.025, 0, muzzle - 0.074],
      [-0.113, 0.086, 0.051, 0, muzzle - 0.075],
      [-0.068, 0.107, 0.06, 0, muzzle - 0.065],
      [-0.037, 0.092, 0.052, 0, muzzle - 0.058],
      [-0.025, 0.043, 0.039, 0, muzzle - 0.053],
    ],
    16,
    0.76,
  );
  head.orb("#676273", [0, -0.049, muzzle - 0.114], [0.056, 0.009, 0.009]);
  // Diamond inlaid on the brow, with tapering branches on the crown.
  head.tube(
    gold,
    [
      [0, 0.121, -0.335],
      [0, 0.241, -0.26],
      [0, 0.322, -0.108],
      [0, 0.34, 0.037],
      [0, 0.242, 0.234],
    ],
    [0.008, 0.033, 0.027, 0.02, 0.01],
  );
  head.plate(
    gold,
    [
      [0, 0.099],
      [0.078, 0.202],
      [0, 0.279],
      [-0.078, 0.202],
    ],
    -0.314,
    0.059,
  );
  head.plate(
    coat.marking,
    [
      [0, 0.131],
      [0.05, 0.2],
      [0, 0.255],
      [-0.05, 0.2],
    ],
    -0.351,
    0.023,
  );
  const mesh = head.finish();
  mesh.position.set(0, bear ? 1.129 : 0.842, bear ? -0.888 : -0.755);
  if (!bear) mesh.scaling.setAll(0.762);
  return mesh;
}

function tail(spine: TransformNode, coat: Coat, bear: boolean) {
  const fur = new Sculpt(spine, "tail");
  if (bear) {
    fur.tube(
      coat.light,
      [
        [0, 0, 0],
        [0, 0.018, 0.059],
        [0, -0.023, 0.123],
        [0, -0.066, 0.13],
      ],
      [0.096, 0.092, 0.044, 0.002],
    );
  } else {
    fur.tube(
      coat.dark,
      [
        [0, 0, 0],
        [0.021, 0.034, 0.179],
        [0.089, 0.099, 0.358],
        [0.231, 0.223, 0.519],
        [0.379, 0.417, 0.533],
        [0.437, 0.62, 0.406],
        [0.38, 0.713, 0.293],
      ],
      [0.087, 0.076, 0.064, 0.054, 0.052, 0.071, 0.077],
      12,
      4,
    );
    fur.tube(
      gold,
      [
        [0.416, 0.547, 0.463],
        [0.43, 0.585, 0.436],
      ],
      0.078,
      12,
    );
    fur.tube(
      coat.marking,
      [
        [0.428, 0.581, 0.437],
        [0.437, 0.622, 0.405],
        [0.422, 0.673, 0.364],
      ],
      [0.077, 0.081, 0.086],
      12,
    );
    fur.tube(
      coat.light,
      [
        [0.426, 0.664, 0.37],
        [0.374, 0.722, 0.282],
        [0.234, 0.754, 0.203],
        [0.149, 0.771, 0.189],
      ],
      [0.094, 0.093, 0.051, 0.003],
      12,
      3,
    );
  }
  const mesh = fur.finish();
  mesh.position.set(0, bear ? 0.86 : 0.699, bear ? 1.01 : 0.74);
  return mesh;
}

const bearHeight = .805, bearHipZ = .474, bearShoulderZ = -.429;

function leg(root: TransformNode, coat: Coat, bear: boolean, side: number, front: boolean): Leg {
  const key = (front ? "front" : "back") + "-" + side;
  const height = bear ? bearHeight : 0.609;
  const length = bear ? 0.385 : 0.305;
  const w = bear ? 0.187 : 0.128;
  const upperPart = new Sculpt(root, key + "-thigh");
  upperPart.loft(
    front ? coat.dark : coat.fur,
    [
      [-length - w * 0.61, w * 0.21, w * 0.23],
      [-length, w * 0.815, w * 0.79],
      [-length * 0.52, w * 1.069, w * 1.18],
      [-0.01, w * 1.16, w * 1.34],
      [w * 0.73, w * 1.056, w * 1.18],
      [w * 1.44, w * 0.703, w * 0.696],
      [w * 1.68, w * 0.09, w * 0.122],
    ],
    18,
  );
  if (front) {
    // A scaled, chased bronze leaf over the shoulder, facing outwards.
    upperPart.orb(enamel, [side * w * 0.74, 0.038, 0.007], [w * 0.62, w * 1.26, w * 1.34]);
    for (const end of sides) {
      upperPart.tube(
        gold,
        [
          [side * w * 0.867, 0.049 + w * 1.21, 0.009],
          [side * w * 1.22, w * 0.98, w * 0.537 * end],
          [side * w * 1.38, 0.043, w * 0.577 * end],
          [side * w * 1.166, -w * 0.58, w * 0.548 * end],
          [side * w * 0.88, -w * 0.986, 0.019],
        ],
        [0.013, 0.019, 0.019, 0.016, 0.006],
        8,
      );
    }
    upperPart.orb(gold, [side * w * 1.34, 0.04, 0.003], [0.034, w * 0.47, w * 0.385]);
    upperPart.orb(coat.marking, [side * (w * 1.34 + 0.029), 0.04, 0.003], [0.029, w * 0.335, w * 0.247]);
  }
  const upper = upperPart.finish();
  upper.position.set(side * (bear ? 0.359 : 0.214), height, front ? (bear ? bearShoulderZ : -0.366) : bear ? bearHipZ : 0.42);
  const lowerPart = new Sculpt(upper, key + "-shin");
  lowerPart.loft(
    coat.dark,
    [
      [-length - w * 0.195, w * 0.177, w * 0.191],
      [-length, w * 0.53, w * 0.563],
      [-length * 0.68, w * 0.575, w * 0.655],
      [-length * 0.21, w * 0.735, w * 0.802],
      [0, w * 0.71, w * 0.799],
      [w * 0.47, w * 0.315, w * 0.33],
    ],
    16,
  );
  if (front) {
    const ring = (y: number, r: number): Row => [y, r * w, r * w * 1.13];
    lowerPart.loft(enamel, [ring(-length * 0.873, 0.627), ring(-length * 0.408, 0.766)], 14);
    for (const [h, r] of [
      [0.833, 0.68],
      [0.428, 0.796],
    ])
      lowerPart.loft(gold, [ring(-length * h - 0.013, r), ring(-length * h + 0.013, r)], 14);
  }
  const lower = lowerPart.finish();
  lower.position.y = -length;
  const foot = new Sculpt(lower, key + "-paw");
  foot.orb(coat.dark, [0, 0, -0.046], [w * 0.887, w * 0.562, w * 1.19]);
  for (let toe = -1; toe <= 1; toe++) {
    const z = toe === 0 ? -1.35 * w : -1.194 * w;
    foot.orb(coat.fur, [toe * w * 0.523, -w * 0.124, z], [w * 0.344, w * 0.374, w * 0.52], undefined, 11);
    foot.tube(
      tooth,
      [
        [toe * w * 0.523, -w * 0.137, z - w * 0.25],
        [toe * w * 0.518, -w * 0.224, z - w * 0.582],
        [toe * w * 0.507, -w * 0.379, z - w * 0.759],
      ],
      [w * 0.15, w * 0.121, 0.002],
      7,
    );
  }
  const paw = foot.finish();
  paw.position.y = -length;
  return { upper, lower, paw, height, length, front, side };
}

export function createDruidFormModel(root: TransformNode, id: string, form: string) {
  if (form === "tree" || form === "owl") {
    contactShadow(root, false);
    root.metadata.beastRig = spiritModel(root, id, form);
    animateBeast(root, 0, 0, 0);
    return;
  }
  const bear = form === "bear";
  const coat = bear ? bearCoat : catCoat;
  const spine = new TransformNode(id + "-" + form + "-spine", root.getScene());
  spine.parent = root;
  contactShadow(root, bear);
  trunk(spine, coat, bear);
  const rig: BeastRig = { bear, spine, head: face(spine, coat, bear), tail: tail(spine, coat, bear), legs: [] };
  for (const front of [true, false]) for (const side of sides) rig.legs.push(leg(root, coat, bear, side, front));
  root.metadata.beastRig = rig;
  animateBeast(root, 0, 0, 0);
}

export function animateBeast(root: TransformNode, time: number, phase: number, blend: number, swing = 0) {
  const rig: BeastRig | SpiritRig = root.metadata.beastRig;
  if ("form" in rig) return poseSpirit(root, rig, time, phase, blend, swing);
  const { bear, spine, head, tail, legs } = rig;
  const action = root.metadata.action;
  // Both paws reach the floor at the quake's contact frame. Pivot the torso
  // about the rear hips, then let the shoulders absorb the landing.
  const bash = bear && action?.id === "druid_bear_bash" ? (1 - swing) / action.skill.contact : 0;
  const rear = bash ? smooth(bash / .6) * (1 - smooth((bash - .6) / .4)) : 0;
  const press = bash ? smooth((bash - .82) / .26) * (1 - smooth((bash - 1.08) / .72)) : 0;
  const pitch = .48 * rear - .15 * press;
  const rise = Math.sin(pitch), shift = 1 - Math.cos(pitch);
  const swipePose = action && stroke(action, 1-swing, bear ? "druid" : "rogue", bear, 1);
  const bite = swipePose ? swipePose.weight*swipePose.reach*(1-.41*swipePose.through) :
    bash ? 0 : Math.sin(Math.PI * Math.min(1, swing));
  const jump: JumpFrame | undefined = root.metadata.jump;
  const tuck = jump?.tuck ?? 0;
  const landing = (jump?.compress ?? 0) * (bear ? .16 : .105);
  const swim = root.metadata.swimming ?? 0;
  const paddle = phase * .76;
  const float = swim * ((bear ? .34 : .57) + .038 * Math.sin(2 * paddle));
  blend *= (1 - tuck) * (1 - swim);
  if (bash) blend *= 1 - smooth(bash / .34) * (1 - smooth((bash - 1.08) / .72));
  const rush = blend * (root.metadata.charging||root.metadata.sprinting?1:bear?.26:.48);
  const coil = Math.cos(phase-.61)*rush;
  const sway = Math.sin(phase) * blend;
  const bob = 0.016 * Math.sin(time * 2.7) * (1 - blend) + 0.032 * Math.cos(phase * 2) * blend;
  spine.position.y = bob - landing + bearHeight * shift + bearHipZ * rise + .055*coil;
  spine.scaling.z=1-.065*coil;
  spine.position.z = bearHipZ * shift - bearHeight * rise;
  const swipe = swipePose?.weight ?? 0;
  const rake = swipePose?.reach ?? 0;
  const lead = swipePose?.side ?? 1;
  spine.position.z += (swipePose?.shift ?? 0)*(bear?.68:1.04);
  spine.position.y -= .43*(swipePose?.dip ?? 0);
  spine.rotation.z = sway * 0.039 + (swipePose?.roll ?? 0)*1.28;
  spine.rotation.y = (swipePose?.turn ?? 0)*.43 + sway*(bear?.055:.035);
  spine.rotation.x = -bite * 0.19 + swipe*.29 + (jump?.pitch ?? 0) * (bear ? .48 : .74) + pitch;
  head.rotation.x = 0.128 + 0.021 * Math.cos(time * 2.7) - bite * 0.128 + 0.045 * blend * Math.sin(phase * 2);
  head.rotation.y = 0.076 * Math.sin(time * 1.47) * (1 - blend) - 0.066 * sway;
  head.rotation.y -= spine.rotation.y*.68;
  head.position.z = (bear ? -0.888 : -0.755) - bite * (bear ? 0.151 : 0.128);
  tail.rotation.y = Math.sin(time * 2.32) * 0.37 + sway * 0.39;
  tail.rotation.x = bear ? 0 : 0.092 * Math.sin(time * 2.77) - 0.15 * blend;
  tail.rotation.x += tuck * (bear ? .28 : .68);
  if(visuals.motion) tail.rotation.x+=rush*.29*Math.sin(phase-.95);
  head.rotation.x -= (jump?.pitch ?? 0) * .28 + pitch * .65;
  // The head stays above water as opposing paws pull beneath the body.
  spine.position.y += float;
  spine.rotation.x += .095 * swim;
  spine.rotation.z += .074 * swim * Math.sin(paddle);
  head.rotation.x += .09 * swim;
  // A diagonal two-beat gait. Resolve both bones relative to a paw target
  // so feet stay level and do not tunnel through the floor at full stride.
  for (const { upper, lower, paw, height, length, front, side } of legs) {
    const sign = front ? -1 : 1;
    const stride = side * sign;
    const beat=phase+sign*rush*.55;
    const pawDrive = front && side===lead ? swipe : 0;
    const z = -stride * Math.sin(beat)*blend * (bear ? .234 : .267) + sign * tuck * (bear ? .12 : .34) - (front ? rear * .4 : 0) + pawDrive*(.088-.521*rake);
    const lift = Math.max(0, stride * Math.cos(beat)) * blend;
    const h = lift * (bear ? 0.116 : 0.149) + pawDrive*(.235+.101*(1-rake)) + (front ? rear * .81 : 0);
    upper.position.y = height + bob * 0.47 - landing + .055*coil;
    upper.rotation.z = .071*side*lift + side*pawDrive*(.51-.647*rake);
    if (front && bear) {
      upper.position.y += (bearHipZ - bearShoulderZ) * rise;
      upper.position.z = bearShoulderZ + (bearHipZ - bearShoulderZ) * shift;
    }
    const drop = upper.position.y - (bear ? 0.108 : 0.075) - h - tuck * (bear ? .26 : .13);
    const halfBend = Math.acos(Math.min(1, Math.hypot(z, drop) / (2 * length)));
    upper.rotation.x = Math.atan2(-z, drop) + sign * halfBend + pawDrive*(.19+.358*rake);
    lower.rotation.x = -sign * halfBend * 2;
    paw.rotation.x = -(upper.rotation.x + lower.rotation.x) - lift * (.261+.153*rush) + pawDrive*(.63-.93*rake);
    if (swim) {
      upper.position.y += float - upper.position.z * swim * .095;
      upper.rotation.x += swim * (stride * .64 * Math.sin(paddle) - .32);
      lower.rotation.x += swim * stride * .56 * Math.cos(paddle);
      paw.rotation.x -= swim * .42;
    }
  }
}
