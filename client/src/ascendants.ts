import type { Mesh, TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

// A boss shares design cues with the first scouts of its wave set. Everything
// on a moving joint is baked into one vertex-coloured mesh, including light.
type Place = (part: Sculpt, x: number, y: number, z: number) => Mesh;
type Pose = { hip: number; animate?: (dt: number, windup: number, bob: number) => void };
type Rig = { root: TransformNode; place: Place; elite: boolean };
const sides = [-1, 1],
  tau = 2 * Math.PI;
const gold = "m#ffc056",
  brass = "m#c67a38",
  ink = "#180f2b",
  ivory = "#fff4d6";
const sun = "g#fff279",
  flame = "g#ff5b1d",
  ember = "#cb2d19";
const ice = "g#58faff",
  sapphire = "m#2061b6";
const voidGem = "g#ff5ad8",
  lilac = "m#9d70e7";

function ring(part: Sculpt, paint: string, radius: number, width: number, y = 0, z = 0) {
  const arc: Point[] = [];
  for (let i = 0; i <= 32; i++) arc.push([Math.sin((tau * i) / 32) * radius, y + Math.cos((tau * i) / 32) * radius, z]);
  part.tube(paint, arc, width, 9, 1);
}

function gem(part: Sculpt, paint: string, x: number, y: number, z: number, r: number) {
  part.loft(
    paint,
    [
      [y - r * 1.6, 0.001, 0.001, x, z],
      [y, r, r * 0.79, x, z],
      [y + r * 1.6, 0.001, 0.001, x, z],
    ],
    8,
  );
}

function mask(h: Sculpt, light: string, z: number, y: number, spread: number) {
  for (const s of sides) {
    const rot: Point = [0, -0.26 * s, 0.36 * s];
    h.orb(ink, [s * spread, y, z], [0.116, 0.082, 0.062], rot, 13);
    h.orb(light, [s * spread, y - 0.004, z - 0.038], [0.091, 0.045, 0.045], rot, 13);
  }
}

// Taper the leaf width and depth independently to catch the overhead light.
function leaf(part: Sculpt, paint: string, [x, y, z]: Point, dx: number, dy: number, dz: number, width: number) {
  const scale = width / Math.hypot(dx, dy);
  part.surface(paint, 6, 6, (i, j) => {
    const t = i / 5,
      angle = (j * tau) / 6,
      shape = 0.002 + Math.sin(t * Math.PI) * (1.3 - 0.68 * t);
    const v = -Math.sin(angle) * scale * shape;
    return [x + t * dx + dy * v, y + t * dy - dx * v, z + t * dz + shape * width * (0.32 * Math.cos(angle) - 0.55)];
  });
}

function grove({ root, place, elite }: Rig, king: boolean): Pose {
  const b = new Sculpt(root, "body"),
    h = new Sculpt(root, "head");
  const moss = king ? "#1b6038" : "#388534",
    bark = "#5d3024",
    wood = "#a76337";
  const light = king ? "g#c0ff49" : sun;
  const hip = king ? 0.47 : 0.345;
  const girth = king ? 0.455 : 0.32;
  // Intertwined roots make the torso broader at the shoulder girdle.
  b.loft(bark, [
    [-0.27, girth * 0.66, 0.23],
    [-0.13, girth * 0.7, 0.25],
    [0.16, girth, 0.312],
    [0.3, girth * 0.9, 0.239],
    [0.37, 0.17, 0.12],
  ]);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    b.tube(
      i % 2 ? wood : "#85412e",
      [
        [0.7 * girth * Math.cos(a + 0.46), -0.244, 0.207 * Math.sin(a + 0.46)],
        [0.82 * girth * Math.cos(a + 0.16), 0.024, 0.215 * Math.sin(a + 0.16)],
        [girth * Math.cos(a), 0.25, 0.214 * Math.sin(a)],
      ],
      [0.063, 0.104, 0.125],
      9,
    );
  }
  gem(b, moss, 0, 0.048, -0.319, 0.153);
  gem(b, light, 0, 0.048, -0.391, 0.095);
  for (let i = -1; i <= 1; i++) {
    leaf(b, i === 0 ? "#95cc43" : "#36863c", [i * 0.081, 0.314, 0.371], i * 0.165, -0.395, 0.018, 0.112);
  }
  h.loft(
    wood,
    [
      [-0.224, 0.12, 0.17],
      [-0.095, 0.256, 0.264],
      [0.107, 0.285, 0.255],
      [0.268, 0.308, 0.221],
      [0.334, 0.148, 0.165],
    ],
    20,
    0.74,
  );
  h.orb(bark, [0, 0.02, -0.208], [0.278, 0.206, 0.118]);
  mask(h, light, -0.303, -0.004, 0.126);
  for (const s of sides) {
    const arm = new Sculpt(root, s < 0 ? "left-arm" : "right-arm");
    const width = king ? 0.186 : 0.121;
    arm.tube(
      bark,
      [
        [0, 0, 0],
        [s * 0.153, -0.27, 0.039],
        [s * 0.147, -0.501, -0.198],
      ],
      [width, width * 0.82, width * 1.05],
      14,
    );
    for (let i = -1; i <= 1; i++) {
      const x = s * (0.166 + width * i * 0.6);
      arm.tube(
        i === 0 ? wood : "#955131",
        [
          [x, -0.27, -0.015],
          [x, -0.37, -0.192],
          [x, -0.524, -0.237],
          [x, -0.618, -0.171],
        ],
        [width * 0.28, width * 0.46, width * 0.31, 0.005],
      );
      arm.tube(
        i === 0 ? light : "#dfbc72",
        [
          [x, -0.32, -0.02],
          [x + s * 0.15, -0.233, 0.203],
        ],
        [0.071, 0.003],
      );
    }
    arm.orb(moss, [0, 0, 0], [1.55 * width, 1.31 * width, 1.6 * width]);
    for (let i = -1; i <= 1; i++) {
      const dz = 0.161 * i;
      leaf(arm, i === 0 ? "#73bc37" : "#408f32", [0, 0.134, dz * 0.65], s * (width * 2.15), -0.166, dz, 0.143);
    }
    if (king) {
      arm.tube(
        wood,
        [
          [s * 0.063, 0.116, 0.085],
          [s * 0.261, 0.22, 0.187],
          [s * 0.408, 0.434, 0.207],
        ],
        [0.084, 0.062, 0.002],
      );
      arm.tube(
        light,
        [
          [s * 0.122, 0.209, 0.117],
          [s * 0.32, 0.344, 0.159],
        ],
        [0.051, 0.004],
      );
    }
    place(arm, s * girth, king ? 0.832 : 0.756, 0);
    h.tube(
      wood,
      [
        [s * 0.012, 0.025, -0.347],
        [s * 0.143, 0.12, -0.324],
        [s * 0.347, 0.117, -0.216],
        [s * 0.395, 0.18, -0.087],
      ],
      [0.025, 0.082, 0.064, 0.005],
    );
    h.tube(
      moss,
      [
        [s * 0.202, 0.16, -0.209],
        [s * 0.258, 0.002, -0.154],
        [s * 0.198, -0.126, -0.239],
        [s * 0.124, -0.295, -0.208],
      ],
      [0.082, 0.089, 0.059, 0.004],
    );
    if (king) {
      // Long, forked antlers turn the canopy into a crown.
      h.tube(
        wood,
        [
          [s * 0.181, 0.162, 0.065],
          [s * 0.396, 0.325, 0.061],
          [s * 0.63, 0.367, 0.088],
          [s * 0.774, 0.593, 0.1],
          [s * 0.731, 0.802, 0.162],
        ],
        [0.105, 0.091, 0.069, 0.046, 0.006],
        11,
      );
      h.tube(
        wood,
        [
          [s * 0.411, 0.326, 0.065],
          [s * 0.479, 0.52, 0.039],
          [s * 0.449, 0.769, 0.064],
        ],
        [0.061, 0.058, 0.007],
      );
      h.tube(
        bark,
        [
          [s * 0.658, 0.414, 0.075],
          [s * 0.897, 0.475, 0.095],
          [s * 0.993, 0.605, 0.085],
        ],
        [0.057, 0.04, 0.004],
      );
      for (let j = 0; j < 3; j++) {
        const origin: Point = [s * (0.426 + j * 0.241), 0.47 + 0.107 * (j % 2), 0.048];
        leaf(h, j === 1 ? "#419f4d" : "#82bd33", origin, s * (0.19 + j * 0.023), 0.206, 0.066, 0.094);
        h.orb(j === 1 ? light : "#f7a530", [origin[0], origin[1] - 0.088, 0.021], [0.055, 0.084, 0.051], undefined, 11);
      }
    }
  }
  for (let i = -2; i <= 2; i++) {
    const k = Math.abs(i);
    leaf(
      h,
      k % 2 ? "#87cf3e" : "#3a953e",
      [i * 0.103, 0.138, 0.025],
      i * 0.165,
      (king ? 0.56 : 0.71) - k * 0.187,
      0.148 + k * 0.078,
      0.148,
    );
    if (king) leaf(h, k % 2 ? "#41873a" : moss, [i * 0.074, -0.068, -0.29], i * 0.032, -0.339 + k * 0.067, -0.084, 0.061);
  }
  h.orb(moss, [0, 0.274, 0.007], [0.367, 0.154, 0.298]);
  if (king || elite) {
    for (let j = -1; j <= 1; j++) {
      h.tube(
        gold,
        [
          [j * 0.119, 0.112, -0.222],
          [j * 0.189, 0.332, -0.229],
          [j * 0.26, 0.602 - Math.abs(j) * 0.123, -0.141],
        ],
        [0.071, 0.084, 0.002],
      );
    }
    gem(h, light, 0, 0.286, -0.313, 0.067);
  } else {
    h.orb("#ff973a", [0, 0.349, -0.199], [0.117, 0.12, 0.116]);
    gem(h, sun, 0, 0.363, -0.295, 0.042);
  }
  place(b, 0, king ? 0.689 : 0.594, 0);
  const head = place(h, 0, king ? 1.103 : 0.961, -0.12);
  let time = 0;
  return {
    hip,
    animate(dt, windup) {
      time += dt;
      head.rotation.z = 0.065 * Math.sin(time * 2.8);
      head.rotation.x = -windup * 0.24;
    },
  };
}

function sunBlade(arm: Sculpt) {
  arm.tube(
    brass,
    [
      [0.064, -0.531, -0.349],
      [0.24, -0.202, -0.349],
    ],
    0.042,
  );
  arm.tube(
    gold,
    [
      [0.06, -0.154, -0.343],
      [0.218, -0.221, -0.345],
      [0.408, -0.366, -0.353],
    ],
    [0.013, 0.064, 0.012],
  );
  // The blade has a white hot edge and a deep orange fuller on both faces.
  arm.plate(
    flame,
    [
      [0.146, -0.182],
      [0.339, -0.232],
      [0.722, 0.438],
      [0.714, 0.853],
      [0.525, 0.541],
    ],
    -0.345,
    0.103,
  );
  for (const z of [-0.4, -0.29]) {
    arm.plate(
      sun,
      [
        [0.193, -0.17],
        [0.268, -0.199],
        [0.625, 0.466],
        [0.714, 0.853],
        [0.553, 0.489],
      ],
      z,
      0.017,
    );
  }
  gem(arm, sun, 0.208, -0.222, -0.4, 0.061);
}

function hourStaff(arm: Sculpt, master: boolean) {
  const x = 0.36,
    y = 0.555,
    z = -0.34;
  arm.tube(
    brass,
    [
      [0.058, -0.829, z],
      [x, 0.346, z],
    ],
    0.039,
  );
  arm.tube(
    gold,
    [
      [0.254, -0.062, z],
      [x, 0.328, z],
    ],
    [0.045, 0.078],
  );
  if (!master) {
    for (const s of sides)
      arm.tube(
        gold,
        [
          [x, 0.292, z],
          [x + s * 0.165, 0.467, z],
          [x + s * 0.156, 0.607, z],
        ],
        [0.066, 0.042, 0.005],
      );
    gem(arm, ice, x, 0.541, z, 0.126);
    return;
  }
  for (const s of sides) {
    arm.tube(
      gold,
      [
        [x + s * 0.181, y - 0.223, z],
        [x + s * 0.213, y, z],
        [x + s * 0.181, y + 0.223, z],
      ],
      0.031,
    );
    arm.tube(
      gold,
      [
        [x - 0.234, y + s * 0.223, z],
        [x + 0.234, y + s * 0.223, z],
      ],
      0.046,
    );
    arm.tube(
      ice,
      [
        [x, y, z],
        [x, y + s * 0.198, z],
      ],
      [0.02, 0.148],
      14,
      1,
    );
  }
  gem(arm, ice, x, y + 0.31, z, 0.069);
}

// The Empress opens her fire pinions as she channels. Each side is a single
// hinged fan with swept feathers and a contrasting edge along the ray tips.
function pinions({ root, place }: Rig) {
  return sides.map((s) => {
    const wing = new Sculpt(root, "pinion" + s);
    for (let i = 0; i < 6; i++) {
      const t = i / 5,
        x = s * (1.042 - t * 0.364),
        y = 0.93 - t * 1.52;
      wing.tube(
        i % 2 ? ember : "#fe7121",
        [
          [0, 0, 0],
          [x * 0.451, y * 0.411, 0.115],
          [x * 0.84, y * 0.735, 0.218],
          [x, y, 0.357],
        ],
        [0.074, 0.143, 0.092, 0.002],
        11,
      );
      wing.tube(
        i % 2 ? flame : sun,
        [
          [x * 0.299, y * 0.267, 0.021],
          [x * 0.671, y * 0.6, 0.088],
          [x * 0.838, y * 0.726, 0.139],
          [x, y, 0.357],
        ],
        [0.018, 0.037, 0.051, 0.003],
        8,
      );
    }
    wing.tube(
      gold,
      [
        [0, 0, 0],
        [s * 0.318, 0.274, 0.021],
        [s * 0.546, 0.654, 0.15],
        [s * 0.563, 0.889, 0.164],
      ],
      [0.059, 0.106, 0.064, 0.004],
      11,
    );
    return place(wing, 0.258 * s, 0.927, 0.189);
  });
}

function dial({ root, place }: Rig, solar: boolean) {
  const disk = new Sculpt(root, solar ? "corona" : "clockface");
  const radius = solar ? 0.456 : 0.648;
  ring(disk, gold, radius, 0.035);
  ring(disk, solar ? flame : sapphire, radius - 0.067, 0.019);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      x = Math.sin(a),
      y = Math.cos(a);
    const r = radius + (solar ? (i % 2 ? 0.089 : 0.192) : 0.043);
    disk.tube(
      i % 3 ? gold : solar ? sun : ice,
      [
        [x * (radius - 0.113), y * (radius - 0.113), 0],
        [x * radius, y * radius, 0],
        [x * r, y * r, 0],
      ],
      solar ? [0.004, 0.065, 0.003] : [0.017, 0.041, 0.019],
      8,
      1,
    );
  }
  if (!solar) {
    for (const angle of [1.32, -1.067]) {
      const x = Math.sin(angle),
        y = Math.cos(angle);
      disk.tube(
        gold,
        [
          [0, 0, -0.021],
          [x * 0.487, y * 0.487, -0.021],
          [x * 0.766, y * 0.766, -0.021],
        ],
        [0.026, 0.061, 0.001],
      );
    }
  }
  return place(disk, 0, solar ? 1.203 : 1.095, 0.239);
}

function regalia(rig: Rig, kind: string): Pose {
  const { root, place, elite } = rig;
  const queen = kind === "sun_empress",
    master = kind === "hourglass";
  const solar = queen || kind === "sunblade",
    caster = kind !== "sunblade";
  const base = solar ? ember : sapphire,
    trim = solar ? "#7d1631" : "#17205a";
  const glow = solar ? sun : ice;
  const b = new Sculpt(root, "body"),
    h = new Sculpt(root, "head");
  b.loft(base, [
    [-0.267, 0.32, 0.196],
    [-0.098, 0.213, 0.16],
    [0.084, 0.247, 0.202],
    [0.235, 0.328, 0.271],
    [0.293, 0.266, 0.192],
  ]);
  if (caster) {
    b.loft(trim, [
      [-0.573, 0.462, 0.33, 0, 0.066],
      [-0.36, 0.391, 0.295, 0, 0.053],
      [-0.226, 0.297, 0.221],
      [-0.091, 0.249, 0.199],
    ]);
    b.loft(gold, [
      [-0.557, 0.462, 0.345, 0, 0.074],
      [-0.509, 0.446, 0.338, 0, 0.066],
    ]);
    for (let i = -1; i <= 1; i++) {
      b.tube(
        base,
        [
          [i * 0.108, -0.079, -0.149],
          [i * 0.168, -0.351, -0.215],
          [i * 0.294, -0.619 + Math.abs(i) * 0.089, -0.238],
        ],
        [0.101, 0.125, 0.006],
      );
    }
    gem(b, glow, 0, -0.31, -0.34, 0.075);
  }
  b.tube(
    gold,
    [
      [-0.243, -0.064, -0.065],
      [0, -0.111, -0.197],
      [0.243, -0.064, -0.065],
    ],
    0.052,
  );
  b.loft(trim, [
    [-0.552, 0.117, 0.069, 0, 0.479],
    [-0.355, 0.248, 0.096, 0, 0.411],
    [0.042, 0.224, 0.103, 0, 0.297],
    [0.193, 0.254, 0.067, 0, 0.226],
  ]);
  gem(b, gold, 0, -0.087, 0.428, 0.109);
  gem(b, glow, 0, -0.087, 0.472, 0.065);
  for (const s of sides) {
    b.tube(
      gold,
      [
        [s * 0.289, 0.254, -0.131],
        [s * 0.136, 0.118, -0.238],
        [0, -0.018, -0.217],
      ],
      [0.079, 0.044, 0.023],
    );
    b.tube(
      trim,
      [
        [s * 0.221, 0.207, 0.142],
        [s * 0.197, -0.129, 0.332],
        [s * 0.336, -0.545, 0.486],
      ],
      [0.133, 0.176, 0.015],
    );
    b.tube(
      gold,
      [
        [s * 0.275, 0.204, 0.167],
        [s * 0.269, 0.061, 0.371],
        [s * 0.1, -0.068, 0.43],
        [0, -0.097, 0.436],
      ],
      [0.031, 0.055, 0.034, 0.022],
    );
    const arm = new Sculpt(root, s < 0 ? "left-arm" : "right-arm");
    arm.tube(
      trim,
      [
        [0, 0, 0],
        [s * 0.149, -0.245, -0.033],
        [s * 0.151, -0.327, -0.334],
      ],
      [0.117, 0.106, 0.087],
    );
    arm.tube(
      gold,
      [
        [s * 0.138, -0.25, -0.061],
        [s * 0.151, -0.315, -0.254],
      ],
      [0.133, 0.11],
    );
    arm.orb(base, [s * 0.151, -0.331, -0.339], [0.113, 0.105, 0.118]);
    arm.orb(gold, [s * 0.055, 0, 0.034], [0.217, 0.162, 0.232]);
    arm.orb(base, [s * 0.046, 0.054, 0.04], [0.183, 0.132, 0.219]);
    gem(arm, glow, s * 0.05, 0.044, -0.177, 0.043);
    if (!caster && s > 0) sunBlade(arm);
    else if (!solar && s > 0) hourStaff(arm, master);
    else if (caster) {
      arm.orb(gold, [s * 0.151, -0.261, -0.358], [0.123, 0.066, 0.132]);
      arm.orb(solar ? flame : sapphire, [s * 0.155, -0.139, -0.358], [0.135, 0.136, 0.133]);
      gem(arm, glow, s * 0.155, -0.133, -0.445, 0.081);
      if (solar)
        arm.tube(
          flame,
          [
            [s * 0.138, -0.153, -0.36],
            [s * 0.227, 0.025, -0.357],
            [s * 0.16, 0.193, -0.351],
          ],
          [0.117, 0.074, 0.002],
        );
    } else {
      arm.orb(gold, [-0.144, -0.318, -0.447], [0.23, 0.23, 0.076]);
      arm.orb(base, [-0.144, -0.318, -0.501], [0.194, 0.194, 0.074]);
      gem(arm, sun, -0.144, -0.318, -0.563, 0.076);
    }
    place(arm, s * 0.307, 0.916, 0);
  }
  gem(b, gold, 0, 0.105, -0.229, 0.122);
  gem(b, glow, 0, 0.105, -0.299, 0.071);
  h.loft(solar ? gold : trim, [
    [-0.223, 0.156, 0.159],
    [-0.021, 0.294, 0.259],
    [0.131, 0.308, 0.297],
    [0.269, 0.224, 0.193, 0, 0.031],
    [0.34, 0.103, 0.071, 0, 0.106],
  ]);
  h.orb(ink, [0, -0.018, -0.21], [0.245, 0.194, 0.105]);
  mask(h, glow, -0.298, -0.006, 0.115);
  for (const s of sides) {
    h.tube(
      solar ? brass : gold,
      [
        [0, 0.054, -0.323],
        [s * 0.189, 0.119, -0.263],
        [s * 0.298, 0.198, -0.104],
        [s * 0.31, 0.251, 0.086],
      ],
      [0.044, 0.059, 0.046, 0.006],
    );
    h.tube(
      solar ? gold : base,
      [
        [s * 0.208, 0.08, -0.185],
        [s * 0.224, -0.126, -0.192],
        [s * 0.111, -0.253, -0.212],
      ],
      [0.066, 0.076, 0.008],
    );
    if (queen || master || elite) {
      for (let j = 0; j < 3; j++) {
        h.tube(
          j === 1 ? glow : gold,
          [
            [s * 0.189, 0.115 - j * 0.074, 0.034],
            [s * 0.373, 0.212 - j * 0.071, 0.173],
            [s * (0.486 - j * 0.018), 0.421 - j * 0.101, 0.253],
          ],
          [0.071, 0.074, 0.004],
        );
      }
    }
  }
  if (solar) {
    h.tube(
      gold,
      [
        [0, 0.068, -0.298],
        [0, -0.088, -0.328],
        [0, -0.237, -0.203],
      ],
      [0.038, 0.052, 0.007],
    );
    h.tube(
      queen ? flame : ember,
      [
        [0, 0.195, -0.083],
        [0, 0.409, 0.039],
        [0, 0.45, 0.249],
        [0, 0.309, 0.477],
        [0, -0.09, 0.575],
      ],
      [0.093, 0.129, 0.125, 0.11, 0.016],
      12,
      3,
    );
  } else {
    h.tube(
      base,
      [
        [0, 0.125, 0.025],
        [0, 0.293, 0.165],
        [0, 0.342, 0.408],
        [0, 0.236, 0.638],
      ],
      [0.213, 0.156, 0.076, 0.004],
      14,
    );
    for (let i = -1; i <= 1; i++) {
      h.tube(
        master ? ivory : gold,
        [
          [i * 0.095, -0.08, -0.292],
          [i * 0.117, -0.248, -0.315],
          [i * 0.182, master ? -0.413 : -0.302, -0.281],
        ],
        [0.066, 0.056, 0.003],
      );
    }
  }
  gem(h, glow, 0, 0.182, -0.287, 0.073);
  place(b, 0, 0.682, 0);
  place(h, 0, 1.176, -0.081);
  if (!queen && !master) return { hip: caster ? 0 : 0.46 };
  const disk = dial(rig, queen);
  const wings = queen ? pinions(rig) : undefined;
  let time = 0;
  return {
    hip: 0,
    animate(dt, windup, bob) {
      time += dt;
      disk.rotation.z += (queen ? 0.29 : -0.51) * dt * (1 + windup * 5);
      disk.position.y = disk.metadata.baseY + bob;
      if (wings)
        for (let i = 0; i < 2; i++) {
          const side = sides[i],
            wing = wings[i];
          wing.rotation.y = side * (0.21 * Math.sin(time * 2.7) - 0.38 + windup * 0.54);
          wing.rotation.z = side * (0.085 * Math.cos(time * 2.7) + windup * 0.155);
          wing.position.y = wing.metadata.baseY + bob;
        }
    },
  };
}

function stalker({ root, place, elite }: Rig): Pose {
  const b = new Sculpt(root, "body"),
    h = new Sculpt(root, "head"),
    tail = new Sculpt(root, "tail");
  b.orb("#402668", [0, 0, 0.052], [0.343, 0.323, 0.608]);
  b.orb(ink, [0, 0.037, -0.281], [0.412, 0.396, 0.397]);
  b.orb("#503382", [0, 0.132, -0.378], [0.346, 0.34, 0.362]);
  h.orb("#342058", [0, 0, 0], [0.345, 0.28, 0.279]);
  h.orb(ink, [0, -0.091, -0.274], [0.191, 0.125, 0.211]);
  h.orb(lilac, [0, -0.045, -0.429], [0.091, 0.054, 0.062]);
  mask(h, voidGem, -0.232, 0.026, 0.153);
  for (const s of sides) {
    h.tube(
      elite ? gold : lilac,
      [
        [s * 0.21, 0.119, 0.021],
        [s * 0.31, 0.302, 0.13],
        [s * 0.361, 0.44, 0.397],
      ],
      [0.129, 0.109, 0.002],
    );
    h.tube(
      ink,
      [
        [s * 0.201, 0.108, -0.065],
        [s * 0.303, 0.303, 0.019],
        [s * 0.342, 0.388, 0.303],
      ],
      [0.083, 0.066, 0.002],
    );
    h.tube(
      ivory,
      [
        [s * 0.126, -0.118, -0.349],
        [s * 0.119, -0.237, -0.407],
      ],
      [0.038, 0.003],
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.239 - i * 0.103;
      b.tube(
        i === 1 ? lilac : "#7636ae",
        [
          [s * 0.162, y, -0.492],
          [s * 0.39, y + 0.052, -0.288],
          [s * 0.507, y + 0.178, 0.076],
        ],
        [0.119, 0.135, 0.002],
      );
      b.tube(
        i === 1 ? voidGem : "#994bce",
        [
          [s * 0.084, 0.319, -0.23 + i * 0.186],
          [s * 0.172, 0.279, -0.148 + i * 0.186],
          [s * 0.322, 0.08, 0.019 + i * 0.186],
        ],
        [0.023, 0.053, 0.001],
      );
    }
    tail.tube(
      s < 0 ? voidGem : lilac,
      [
        [0, 0, 0],
        [s * 0.11, 0.135, 0.371],
        [s * 0.205, 0.314, 0.637],
        [s * 0.131, 0.544, 0.789],
        [s * 0.042, 0.672, 0.819],
      ],
      [0.12, 0.092, 0.063, 0.042, 0.003],
      9,
    );
  }
  gem(h, elite ? gold : voidGem, 0, 0.152, -0.227, 0.066);
  place(b, 0, 0.482, 0);
  place(h, 0, 0.722, -0.621);
  const lash = place(tail, 0, 0.533, 0.426);
  let t = 0;
  return {
    hip: 0.483,
    animate(dt, windup, bob) {
      t += dt;
      lash.rotation.y = 0.469 * Math.sin(t * 4.85) * (1 - windup);
      lash.rotation.x = -0.138 * Math.sin(t * 3) - windup * 0.24;
      lash.position.y = lash.metadata.baseY + bob;
    },
  };
}

function hydra({ root, place }: Rig): Pose {
  const b = new Sculpt(root, "body");
  const purple = "#512994";
  const coil: Point[] = [],
    radii: number[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26,
      a = t * 7.9;
    coil.push([(0.15 + 0.65 * t) * Math.sin(a), -0.179 - 0.049 * t, (0.06 + t * 0.64) * Math.cos(a)]);
    radii.push(0.302 - 0.298 * t * t);
  }
  b.tube(purple, coil, radii, 15, 1);
  b.orb(ink, [0, 0.014, 0], [0.508, 0.389, 0.476]);
  // From above, the heart and the three nested rows of scales make the
  // coiled body readable between moving necks.
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.058 * i;
      b.tube(
        i === 1 ? "#864bc9" : "#572d9e",
        [
          [0, y - 0.012, -0.477],
          [s * 0.246, y + 0.038, -0.417],
          [s * 0.425, y + 0.069, -0.216],
          [s * 0.47, y + 0.148, -0.07],
        ],
        [0.079, 0.068, 0.084, 0.004],
        10,
      );
    }
    b.tube(
      lilac,
      [
        [0, 0.121, -0.537],
        [s * 0.183, 0.218, -0.418],
        [s * 0.37, 0.285, -0.247],
        [s * 0.402, 0.385, -0.17],
      ],
      [0.043, 0.056, 0.046, 0.004],
    );
    b.tube(
      voidGem,
      [
        [0, 0.103, -0.572],
        [s * 0.183, 0.195, -0.467],
        [s * 0.375, 0.293, -0.271],
      ],
      [0.021, 0.017, 0.002],
    );
  }
  gem(b, brass, 0, 0.196, -0.497, 0.145);
  gem(b, voidGem, 0, 0.196, -0.594, 0.097);
  for (let i = -2; i <= 2; i++) {
    b.tube(
      i === 0 ? voidGem : lilac,
      [
        [i * 0.136, 0.217, 0.113],
        [i * 0.168, 0.35, 0.377],
        [i * 0.198, 0.644, 0.604],
      ],
      [0.131, 0.088, 0.003],
    );
  }
  place(b, 0, 0.442, 0);
  // Three independently moving necks pivot from the shoulders. Keep each
  // skull attached to its own upper vertebra even during a forward strike.
  const necks = [-1, 0, 1].map((s) => {
    const n = new Sculpt(root, "neck" + s),
      h = new Sculpt(root, "head" + s);
    const y = s ? 0.622 : 0.998,
      x = s * 0.537,
      z = s ? -0.348 : -0.123;
    n.tube(
      purple,
      [
        [0, 0, 0],
        [x * 0.45, y * 0.269, 0.112],
        [x * 0.95, y * 0.666, 0.041],
        [x, y, z],
      ],
      [0.214, 0.172, 0.143, 0.152],
      14,
      4,
    );
    n.tube(
      "#ba86d8",
      [
        [0, 0, -0.108],
        [x * 0.396, y * 0.306, -0.023],
        [x * 0.928, y * 0.632, -0.08],
        [x, y, z - 0.118],
      ],
      [0.114, 0.091, 0.087, 0.078],
      12,
    );
    for (let j = 0; j < 3; j++) {
      n.tube(
        j === 1 ? voidGem : lilac,
        [
          [x * (0.454 + j * 0.207), y * (0.277 + j * 0.131), 0.18],
          [x * (0.535 + j * 0.217), y * (0.528 + j * 0.18), 0.439],
        ],
        [0.079, 0.004],
      );
    }
    h.orb("#563487", [0, 0, 0], [0.239, 0.216, 0.263]);
    h.orb(ink, [0, -0.072, -0.144], [0.181, 0.119, 0.257]);
    h.orb(voidGem, [0, -0.113, -0.201], [0.153, 0.054, 0.189]);
    h.orb("#7745a3", [0, -0.031, -0.303], [0.17, 0.094, 0.158]);
    h.orb("#573494", [0, -0.174, -0.234], [0.162, 0.057, 0.147]);
    mask(h, voidGem, -0.194, 0.062, 0.105);
    for (const k of sides) {
      h.tube(
        s === 0 ? gold : lilac,
        [
          [k * 0.104, 0.098, 0.086],
          [k * 0.159, 0.184, 0.236],
          [k * 0.209, 0.359, 0.343],
        ],
        [0.082, 0.064, 0.003],
      );
      h.tube(
        s === 0 ? gold : lilac,
        [
          [0, 0.083, -0.222],
          [k * 0.134, 0.148, -0.174],
          [k * 0.224, 0.167, -0.047],
        ],
        [0.016, 0.046, 0.003],
      );
      h.tube(
        ivory,
        [
          [k * 0.104, -0.041, -0.391],
          [k * 0.086, -0.181, -0.419],
        ],
        [0.032, 0.003],
      );
      h.orb(ink, [k * 0.057, -0.007, -0.436], [0.032, 0.022, 0.021], undefined, 9);
      h.tube(
        lilac,
        [
          [k * 0.178, 0.027, 0.014],
          [k * 0.252, 0.018, 0.118],
          [k * 0.345, 0.118, 0.292],
        ],
        [0.061, 0.075, 0.002],
      );
    }
    gem(h, s === 0 ? sun : voidGem, 0, 0.15, -0.171, 0.049);
    const neck = place(n, 0.164 * s, 0.464, 0.033);
    const head = h.finish();
    head.parent = neck;
    head.position.set(x, y, z);
    return { s, neck, head };
  });
  let t = 0;
  return {
    hip: 0,
    animate(dt, windup, bob) {
      t += dt;
      for (const { s, neck, head } of necks) {
        const theta = t * 2.6 + s * 2.094;
        neck.position.y = neck.metadata.baseY + bob;
        neck.rotation.z = 0.071 * Math.sin(theta) - s * 0.224 * windup;
        neck.rotation.x = 0.114 * Math.cos(theta) + windup * 0.182;
        head.rotation.y = -s * 0.136 + 0.121 * Math.sin(theta);
        head.rotation.x = -neck.rotation.x - 0.114 - 0.074 * windup;
      }
    },
  };
}

// A hovering moth with a bronze bell abdomen, jade wing scales and a glowing clapper.
function bellwing({root, place, elite}: Rig): Pose {
  const jade = "m#128884", mint = "g#73ffbc", teal = "#143755";
  const body = new Sculpt(root, "body");
  body.loft(brass, [[-.55,.39,.33],[-.47,.38,.32],[-.33,.25,.23],[-.09,.21,.18],[.06,.08,.08]], 12);
  body.loft(gold, [[-.57,.41,.35],[-.51,.41,.35],[-.49,.38,.32]], 12);
  body.loft(jade, [[-.45,.33,.29],[-.29,.25,.22],[-.14,.24,.21]], 12);
  gem(body, mint, 0,-.64,0,.113);
  body.orb(teal,[0,.04,-.05],[.34,.32,.31]);
  body.orb(jade,[0,.16,-.16],[.31,.27,.25]);
  ring(body, elite ? sun : gold,.43,.032,.17,.1);
  for (const s of sides) {
    body.orb(ink,[s*.153,.17,-.354],[.132,.145,.091]);
    body.orb(mint,[s*.153,.17,-.409],[.084,.097,.063]);
    body.tube(gold,[[s*.1,.33,-.18],[s*.21,.6,-.22],[s*.41,.69,-.22]], [.036,.024,.012]);
    gem(body,mint,s*.41,.69,-.22,.047);
    body.tube(teal,[[s*.14,-.12,-.14],[s*.3,-.08,-.32],[s*.23,-.27,-.45]], [.062,.054,.03]);
    gem(body, gold,s*.23,-.28,-.45,.05);
  }
  gem(body,ivory,0,.04,-.374,.064);
  gem(body,mint,0,-.32,-.26,.084);
  const thorax = place(body,0,1.34,0);
  const wings = sides.map(s => {
    const wing = new Sculpt(root, "bellwing-fan-" + s);
    for (const [rise, reach, width] of [[.62,1.02,.29],[-.24,.756,.23]]) {
      const centre: Point = [s*reach*.54, rise*.54, .08];
      const angle: Point = [0,-s*.2,s*Math.atan2(rise,reach)];
      wing.orb(teal,centre,[reach*.65,width,.064],angle);
      wing.orb(jade,[centre[0],centre[1],0],[reach*.592,width*.81,.067],angle);
      wing.orb(mint,[s*reach*.66,rise*.66,-.045],[reach*.282,width*.42,.056],angle);
      wing.orb(gold,[s*reach*.81,rise*.81,-.068],[.1,.105,.05]);
      wing.orb(ink,[s*reach*.81,rise*.81,-.101],[.058,.061,.031]);
      wing.tube(gold,[[0,0,0],[s*reach*.53,rise*.49,-.09],[s*reach,rise,0]], [.045,.024,.009]);
    }
    return {s, wing: place(wing,.21*s,1.44,.064)};
  });
  let t = 0;
  return { hip: 0, animate(dt, windup, bob) {
    t += dt;
    const hover = .105 * Math.sin(t*4.4) + windup*.21;
    thorax.position.y = thorax.metadata.baseY + bob + hover;
    for (const {s, wing} of wings) {
      wing.position.y = wing.metadata.baseY + bob + hover;
      wing.rotation.y = s * (.14 + Math.sin(t*14)*.76);
      wing.rotation.z = s * (.19 * Math.cos(t*14) + .28*windup);
    }
  }};
}

export function buildAscendant(root: TransformNode, kind: string, elite: boolean, place: Place): Pose | undefined {
  const rig = { root, place, elite };
  switch (kind) {
    case "bellwing":
      return bellwing(rig);
    case "thornling":
    case "thorn_king":
      return grove(rig, kind === "thorn_king");
    case "sunblade":
    case "sun_empress":
    case "chronomancer":
    case "hourglass":
      return regalia(rig, kind);
    case "voidstalker":
      return stalker(rig);
    case "void_hydra":
      return hydra(rig);
  }
}
