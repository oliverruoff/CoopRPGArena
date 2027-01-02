import type { Mesh, TransformNode } from "@babylonjs/core";
import { attach, Beat, elbow, sovereign, type Limb } from "./ascendant-motion";
import { Sculpt, type Point } from "./sculpt";

// A boss shares design cues with the first scouts of its wave set. Everything
// on a moving joint is baked into one vertex-coloured mesh, including light.
type Place = (part: Sculpt, x: number, y: number, z: number) => Mesh;
type Pose = {
  hip: number;
  animate?: (dt: number, windup: number, bob: number, step?: number, stride?: number) => void;
};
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
    const rot: Point = [0, -0.26 * s, 0.44 * s];
    h.orb(ink, [s * spread, y, z], [0.116, 0.082, 0.062], rot, 13);
    h.orb(light, [s * spread, y - 0.004, z - 0.038], [0.101, 0.026, 0.037], rot, 13);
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
  const limbs: Limb[] = [];
  const moss = king ? "#0e3c31" : "#1d5428",
    bark = "#371c24",
    wood = "#885038";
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
    const hand = new Sculpt(root, s < 0 ? "left-branches" : "right-branches");
    const width = king ? 0.186 : 0.121;
    arm.tube(
      bark,
      [
        [0, 0, 0],
        [s * 0.153, -0.27, 0.039],
      ],
      [width, width * 0.83],
      11,
    );
    hand.tube(
      bark,
      [
        [s * 0.153, -0.24, 0.039],
        [s * 0.147, -0.48, -0.154],
        [s * 0.145, -0.593, -0.212],
      ],
      [width * 0.84, width * 1.03, width * 0.81],
      14,
    );
    for (let i = -1; i <= 1; i++) {
      const x = s * (0.166 + width * i * 0.6);
      hand.tube(
        i === 0 ? wood : "#955131",
        [
          [x, -0.27, -0.015],
          [x, -0.37, -0.192],
          [x, -0.524, -0.237],
          [x + 0.057 * s, -0.749 + 0.054 * Math.abs(i), -0.342],
          [x, -0.785, -0.536],
        ],
        [width * 0.28, width * 0.46, width * 0.41, width * 0.24, 0.002],
      );
      hand.tube(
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
    for (let k = 0; k < 3; k++) {
      const i = k - 1;
      const z = 0.03 + i * 0.108;
      arm.tube(
        k === 1 ? bark : wood,
        [
          [0, 0.01, z],
          [s * 0.158, 0.13, z],
          [s * (0.355 + 0.06 * k), 0.261, z - 0.065],
        ],
        [0.045, 0.082, 0.002],
        7,
        1,
      );
      hand.detailOnly(() =>
        hand.tube(
          k === 1 ? light : "#c27b50",
          [
            [s * (0.171 + i * 0.06), -0.279, -0.08],
            [s * (0.156 + i * 0.072), -0.435, -0.289],
            [s * (0.208 + i * 0.064), -0.617, -0.312],
          ],
          [0.004, 0.018, 0.004],
          5,
          1,
        ),
      );
      h.tube(
        k === 1 ? bark : wood,
        [
          [s * (0.115 + 0.043 * k), -0.061, -0.291],
          [s * (0.135 + 0.029 * k), -0.171, -0.308],
          [s * (0.084 + 0.019 * k), -0.365 + 0.049 * k, -0.316],
        ],
        [0.043, 0.051, 0.003],
        6,
        1,
      );
      // Deep vertical fissures in the wood allow the green heart to show through.
      b.detailOnly(() =>
        b.tube(
          k === 1 ? light : bark,
          [
            [s * (0.207 + i * 0.089), -0.183, -0.214],
            [s * (0.209 + i * 0.092), 0.036, -0.32],
            [s * (0.196 + i * 0.095), 0.166, -0.338],
            [s * (0.286 + i * 0.065), 0.276, -0.27],
          ],
          [0.003, 0.017, 0.024, 0.002],
          5,
          1,
        ),
      );
    }
    h.tube(
      wood,
      [
        [s * 0.064, 0.077, -0.348],
        [s * 0.034, -0.045, -0.384],
        [0, -0.157, -0.446],
      ],
      [0.034, 0.047, 0.003],
      5,
      1,
    );
    for (let i = 0; i < 5; i++) {
      const n = i / 5,
        y = 0.025 + i * 0.071;
      const x = s * (0.176 + 0.055 * Math.sin(n * Math.PI));
      h.tube(
        i % 2 ? "#b47845" : bark,
        [
          [x, y, -0.211],
          [x + s * 0.132, y + 0.072, -0.158],
          [x + s * (0.28 - 0.13 * n), y + 0.203, 0.041],
        ],
        [0.022, 0.052, 0.001],
        6,
        1,
      );
    }
    if (king)
      h.detailOnly(() => {
        // Hanging thorns below the old antlers.
        for (let j = 0; j < 3; j++) {
          const x = s * (0.448 + j * 0.121),
            y = 0.308 + 0.032 * j;
          h.tube(
            bark,
            [
              [x, y + 0.065, 0.109],
              [x, y, -0.008],
              [x - 0.013 * s, y - 0.116 - j * 0.03, -0.053],
            ],
            [0.009, 0.019, 0.002],
            6,
            1,
          );
          gem(h, light, x - 0.013 * s, y - 0.09 - j * 0.03, -0.053, 0.022);
        }
      });
    if (king)
      for (let j = 0; j < 3; j++) {
        b.tube(
          j === 1 ? wood : bark,
          [
            [s * 0.15, 0, 0.179],
            [s * (0.27 + j * 0.079), 0.32, 0.32],
            [s * (0.41 + j * 0.14), 0.816 - j * 0.142, 0.512],
          ],
          [0.104, 0.078, 0.002],
          7,
          1,
        );
      }
    const shoulder = place(arm, s * girth, king ? 0.832 : 0.756, 0);
    limbs.push({ side: s, shoulder, joint: elbow(shoulder, hand.finish(), s * 0.153, -0.27, 0.039) });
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
    if (king)
      leaf(h, k % 2 ? "#41873a" : moss, [i * 0.074, -0.068, -0.29], i * 0.032, -0.339 + k * 0.067, -0.084, 0.061);
  }
  h.orb(moss, [0, 0.274, 0.007], [0.319, 0.136, 0.283]);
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
  const body = place(b, 0, king ? 0.689 : 0.594, 0);
  const head = place(h, 0, king ? 1.103 : 0.961, -0.147);
  return { hip, animate: sovereign(root, king ? "oak" : "briar", body, head, limbs) };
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
      wing.detailOnly(() => {
        wing.tube(
          i % 2 ? gold : sun,
          [
            [x * 0.143, y * 0.112, 0.105],
            [x * 0.425, y * 0.402, 0.254],
            [x * 0.823, y * 0.736, 0.31],
            [x, y, 0.357],
          ],
          [0.021, 0.041, 0.033, 0.003],
          6,
          1,
        );
        for (let j = 0; j < 3; j++) {
          const r = 0.453 + j * 0.143;
          wing.tube(
            i % 2 ? brass : gold,
            [
              [x * r, y * r, 0.084],
              [x * (r + 0.099), y * r - 0.066, 0.087],
              [x * (r + 0.194), y * r - 0.128, 0.127],
            ],
            [0.012, 0.029, 0.003],
            5,
            1,
          );
        }
      });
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
  disk.detailOnly(() => {
    // Minute ticks and the solar prominences turn with the dial, not the skull.
    for (let i = 0; i < 48; i++) {
      if (i % 4 === 0) continue;
      const a = (i * tau) / 48,
        x = Math.sin(a),
        y = Math.cos(a);
      const n = radius - (solar ? 0.129 : 0.109);
      disk.tube(
        i % 2 ? brass : solar ? sun : ice,
        [
          [x * n, y * n, -0.017],
          [x * (radius - 0.012), y * (radius - 0.012), -0.017],
        ],
        [0.004, 0.012],
        5,
        1,
      );
    }
    if (!solar) ring(disk, ice, 0.351, 0.012);
  });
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
  const limbs: Limb[] = [];
  const base = solar ? "#9b1c21" : "m#183e7b",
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
    const shoulder = new Sculpt(root, s < 0 ? "left-arm" : "right-arm");
    const arm = new Sculpt(root, s < 0 ? "left-gauntlet" : "right-gauntlet");
    shoulder.tube(
      trim,
      [
        [0, 0, 0],
        [0.104 * s, -0.136, 0],
        [s * 0.149, -0.245, -0.033],
      ],
      [0.135, 0.121, 0.113],
    );
    arm.tube(
      trim,
      [
        [s * 0.149, -0.245, -0.033],
        [s * 0.151, -0.327, -0.334],
      ],
      [0.106, 0.087],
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
    shoulder.orb(gold, [s * 0.055, 0, 0.034], [0.217, 0.162, 0.232]);
    shoulder.orb(base, [s * 0.046, 0.054, 0.04], [0.183, 0.132, 0.219]);
    gem(shoulder, glow, s * 0.05, 0.044, -0.177, 0.043);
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
    // Lamellar plates overlap and rake backwards, with articulated vambraces below.
    for (let i = 0; i < 3; i++) {
      const lift = 0.021 + i * 0.058;
      shoulder.tube(
        i === 1 ? base : trim,
        [
          [s * 0.011, lift, -0.151],
          [s * 0.189, lift + 0.018, -0.028],
          [s * (0.324 + 0.03 * i), lift + 0.105 + i * 0.047, 0.147],
        ],
        [0.053, 0.091, 0.002],
        7,
        1,
      );
      shoulder.tube(
        i === 1 ? glow : gold,
        [
          [s * 0.034, lift, -0.198],
          [s * 0.211, lift + 0.037, -0.107],
          [s * (0.324 + 0.03 * i), lift + 0.105 + i * 0.047, 0.147],
        ],
        [0.017, 0.021, 0.002],
        6,
        1,
      );
      const z = -0.119 - 0.08 * i;
      arm.tube(
        i === 1 ? trim : base,
        [
          [s * 0.078, -0.237 - 0.024 * i, z],
          [s * 0.221, -0.241 - 0.023 * i, z],
          [s * 0.352, -0.122 - 0.018 * i, z + 0.074],
        ],
        [0.019, 0.063, 0.002],
        6,
        1,
      );
      arm.detailOnly(() =>
        arm.tube(
          gold,
          [
            [s * 0.238, -0.288 - 0.038 * i, -0.302],
            [s * 0.228, -0.29 - 0.04 * i, -0.394],
            [s * 0.171, -0.287 - 0.04 * i, -0.443],
          ],
          [0.018, 0.032, 0.011],
          6,
          1,
        ),
      );
      b.tube(
        i === 1 ? gold : brass,
        [
          [s * 0.263, 0.171 - i * 0.06, -0.094],
          [s * 0.162, 0.101 - i * 0.06, -0.22],
          [s * 0.02, 0.057 - i * 0.068, -0.217],
        ],
        [0.031, 0.025, 0.004],
        6,
        1,
      );
    }
    for (let i = 0; i < 4; i++) {
      const z = 0.038 + i * 0.086;
      const y = 0.16 - i * 0.113;
      b.detailOnly(() =>
        b.tube(
          i === 1 ? glow : gold,
          [
            [s * 0.225, y, z + 0.229],
            [s * 0.162, y - 0.061, z + 0.263],
            [s * 0.069, y - 0.123, z + 0.271],
          ],
          [0.024, 0.016, 0.005],
          5,
          1,
        ),
      );
      if (caster) {
        const x = s * (0.067 + i * 0.06);
        b.tube(
          i % 2 === 0 ? gold : base,
          [
            [x, -0.161, -0.192 + i * 0.018],
            [x * 1.35, -0.389, -0.303 + i * 0.037],
            [x * 1.79, -0.643 + 0.039 * i, -0.324 + i * 0.027],
          ],
          [i % 2 ? 0.054 : 0.014, i % 2 ? 0.07 : 0.021, 0.003],
          6,
          1,
        );
      }
    }
    // Narrow, hollow mask with fluted cheek guards.
    for (let i = 0; i < 3; i++) {
      const x = s * (0.028 + 0.059 * i);
      h.tube(
        solar ? brass : sapphire,
        [
          [x, -0.059, -0.32],
          [x, -0.126, -0.316],
          [x * 0.74, -0.295 + i * 0.022, -0.288],
        ],
        [0.021, 0.038, 0.004],
        6,
        1,
      );
      h.detailOnly(() =>
        h.tube(
          gold,
          [
            [s * 0.013, 0.14 + i * 0.036, -0.278],
            [s * 0.125, 0.22 + i * 0.035, -0.212],
            [s * 0.253, 0.223 + i * 0.043, -0.032],
          ],
          [0.017, 0.021, 0.002],
          6,
          1,
        ),
      );
    }
    if (queen || master) {
      const y = queen ? 0.55 : 0.685;
      h.tube(
        gold,
        [
          [s * 0.194, 0.175, 0],
          [s * 0.267, 0.318, 0.041],
          [s * 0.228, y, 0.174],
        ],
        [0.049, 0.058, 0.003],
        7,
        1,
      );
      gem(h, glow, s * 0.242, 0.413, 0.076, 0.031);
    }
    const upper = place(shoulder, s * 0.307, 0.916, 0);
    limbs.push({ side: s, shoulder: upper, joint: elbow(upper, arm.finish(), s * 0.149, -0.245, -0.033) });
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
        [0.042, 0.031, 0.003],
      );
    }
  }
  gem(h, glow, 0, 0.182, -0.287, 0.073);
  const body = place(b, 0, 0.682, 0);
  const head = place(h, 0, 1.176, -0.081);
  const disk = queen || master ? dial(rig, queen) : undefined;
  const wings = queen ? pinions(rig) : undefined;
  const style = queen ? "queen" : master ? "sundial" : caster ? "mage" : "vanguard";
  return { hip: caster ? 0 : 0.46, animate: sovereign(root, style, body, head, limbs, disk, wings) };
}

// A jaw hinge sits behind the last tooth. Both jaws carry individual fangs,
// so their tips separate at the start of the bite instead of stretching.
function maw(skull: Sculpt, coat: string, plate: string) {
  skull.loft(
    coat,
    [
      [-0.105, 0.121, 0.241, 0, -0.268],
      [-0.046, 0.151, 0.277, 0, -0.283],
      [0.031, 0.145, 0.263, 0, -0.248],
      [0.107, 0.11, 0.187, 0, -0.159],
    ],
    10,
    0.72,
  );
  skull.orb(ink, [0, -0.107, -0.319], [0.127, 0.024, 0.219]);
  for (const s of sides) {
    skull.tube(
      plate,
      [
        [s * 0.068, -0.024, -0.544],
        [s * 0.084, 0.047, -0.431],
        [s * 0.09, 0.093, -0.224],
      ],
      [0.032, 0.052, 0.025],
      7,
      1,
    );
    skull.orb(ink, [s * 0.064, 0.004, -0.522], [0.024, 0.018, 0.019]);
    for (let i = 0; i < 5; i++) {
      const x = s * (0.098 - 0.007 * Math.abs(2 - i)),
        z = -0.467 + i * 0.071;
      const fang = i === 0 || i === 3;
      skull.tube(
        ivory,
        [
          [x, -0.062, z],
          [x * 1.14, -0.128, z - 0.027],
          [x * 0.962, fang ? -0.237 : -0.168, z - 0.009],
        ],
        [fang ? 0.032 : 0.019, fang ? 0.023 : 0.015, 0.001],
        6,
        1,
      );
    }
    for (let i = 0; i < 3; i++) {
      skull.tube(
        i === 1 ? lilac : plate,
        [
          [s * 0.113, 0.058 - i * 0.07, -0.187],
          [s * 0.218, 0.096 - i * 0.082, -0.032],
          [s * (0.286 + 0.041 * i), 0.185 - i * 0.109, 0.203],
        ],
        [0.024, 0.062, 0.002],
        6,
        1,
      );
    }
  }
}

function mandible(head: Mesh, coat: string) {
  const jaw = new Sculpt(head, "mandible");
  jaw.loft(
    coat,
    [
      [-0.102, 0.067, 0.137, 0, -0.218],
      [-0.079, 0.115, 0.201, 0, -0.22],
      [-0.019, 0.138, 0.212, 0, -0.218],
      [0.011, 0.111, 0.193, 0, -0.217],
    ],
    9,
    0.68,
  );
  jaw.orb(ink, [0, -0.002, -0.215], [0.11, 0.023, 0.197]);
  jaw.tube(
    voidGem,
    [
      [0, 0.003, 0],
      [0, 0.016, -0.172],
      [0, -0.002, -0.395],
    ],
    [0.036, 0.079, 0.004],
    6,
    1,
  );
  for (const s of sides) {
    jaw.tube(
      lilac,
      [
        [s * 0.007, -0.061, -0.414],
        [s * 0.134, -0.039, -0.264],
        [s * 0.178, 0.027, -0.012],
      ],
      [0.007, 0.026, 0.004],
      6,
      1,
    );
    for (let i = 0; i < 3; i++)
      jaw.tube(
        ivory,
        [
          [s * 0.097, -0.037, -0.305 + i * 0.064],
          [s * 0.123, 0.059, -0.319 + i * 0.064],
        ],
        [0.018, 0.001],
        5,
        1,
      );
  }
  const mesh = jaw.finish();
  mesh.position.set(0, -0.104, -0.098);
  return mesh;
}

function stalker({ root, place, elite }: Rig): Pose {
  const b = new Sculpt(root, "body"),
    h = new Sculpt(root, "head"),
    tail = new Sculpt(root, "tail");
  b.orb("#402668", [0, 0, 0.052], [0.343, 0.323, 0.608]);
  b.orb(ink, [0, 0.037, -0.281], [0.412, 0.396, 0.397]);
  b.orb("#503382", [0, 0.132, -0.378], [0.346, 0.34, 0.362]);
  h.orb("#342058", [0, 0, 0], [0.345, 0.28, 0.279]);
  maw(h, "#281946", lilac);
  for (let i = 0; i < 6; i++) {
    const z = -0.396 + i * 0.161,
      y = 0.407 - 0.046 * i;
    b.tube(
      i === 1 ? voidGem : "#683b9f",
      [
        [0, y - 0.06, z],
        [0, y + 0.116, z + 0.058],
        [0, y + 0.226, z + 0.227],
      ],
      [0.071, 0.065, 0.003],
      6,
      1,
    );
  }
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
      "#250e39",
      [
        [s * 0.018, 0.047, -0.309],
        [s * 0.183, 0.148, -0.224],
        [s * 0.359, 0.231, -0.083],
      ],
      [0.022, 0.062, 0.002],
      7,
      1,
    );
    h.tube(
      voidGem,
      [
        [s * 0.16, 0.193, -0.196],
        [s * 0.258, 0.207, -0.104],
        [s * 0.309, 0.257, -0.018],
      ],
      [0.003, 0.017, 0.002],
      5,
      1,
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
  const body = place(b, 0, 0.482, 0);
  const head = attach(body, place(h, 0, 0.722, -0.621));
  head.scaling.set(0.827, 0.907, 1.123);
  const jaw = mandible(head, "#291547");
  const lash = attach(body, place(tail, 0, 0.533, 0.426));
  const beat = new Beat(root);
  const scale = body.scaling.y;
  return {
    hip: 0.483,
    animate(dt, _windup, bob, step = 0, stride = 0) {
      beat.update(dt);
      const { time: t, load, strike, reach, cast, fire, dazed } = beat;
      const charge = cast + load * 0.71,
        lunge = strike + 0.78 * fire;
      body.position.y =
        body.metadata.baseY + bob + scale * (0.016 * Math.sin(t * 3) - 0.14 * charge + 0.115 * lunge - 0.091 * dazed);
      body.position.z = scale * (0.138 * charge - 0.276 * lunge);
      body.rotation.set(-0.164 * charge + 0.083 * lunge, 0.102 * step - 0.183 * charge, 0.053 * step);
      head.position.z = -0.621 + 0.104 * charge - 0.17 * lunge;
      head.rotation.set(
        0.053 * Math.cos(t * 3) + 0.21 * charge - 0.285 * reach - 0.23 * dazed,
        0.079 * Math.sin(t * 2.7) - 0.11 * step + 0.29 * charge - 0.12 * lunge,
        0.09 * step - 0.16 * charge,
      );
      jaw.rotation.x = -0.11 - 0.13 * stride - 0.66 * charge - 0.42 * fire - 0.09 * Math.sin(t * 5);
      lash.rotation.set(
        -0.152 * Math.sin(t * 3) + 0.24 * stride - 0.68 * charge,
        0.468 * Math.sin(t * 4.85) - 0.35 * step + 0.422 * lunge,
        0.06 * step,
      );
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
  for (let i = 3; i < 26; i++) {
    const [x, y, z] = coil[i],
      r = radii[i];
    const a = (7.9 * i) / 26,
      ux = Math.sin(a),
      uz = Math.cos(a);
    b.tube(
      i % 4 === 0 ? lilac : "#39195e",
      [
        [x, y + r * 0.48, z],
        [x + ux * r * 0.76, y + r * 0.918, z + uz * r * 0.76],
        [x + ux * r * 1.17, y + r * 1.54, z + uz * r * 1.17],
      ],
      [r * 0.43, r * 0.34, 0.002],
      6,
      1,
    );
    if (i > 10)
      b.detailOnly(() =>
        b.tube(
          i % 3 === 0 ? voidGem : lilac,
          [
            [x + ux * r * 0.43, y + r * 0.85, z + uz * r * 0.43],
            [x + ux * r * 0.975, y + r * 0.32, z + uz * r * 0.975],
            [x + ux * r, y - r * 0.337, z + uz * r],
          ],
          [0.003, 0.028, 0.002],
          6,
          1,
        ),
      );
  }
  const body = place(b, 0, 0.442, 0);
  root.metadata.modelHeight = body.scaling.y * 2.016;
  // Three independently moving necks pivot from the shoulders. Keep each
  // skull attached to its own upper vertebra even during a forward strike.
  const necks = [-1, 0, 1].map((s) => {
    const n = new Sculpt(root, "neck" + s),
      h = new Sculpt(root, "head" + s);
    const y = s ? 0.83 : 1.203,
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
    maw(h, "#351758", s === 0 ? gold : lilac);
    for (const k of sides) {
      for (let j = 0; j < 5; j++) {
        const f = j / 4;
        const u = (0.235 + f * 0.391) * y;
        const vx = x * (0.38 + 0.52 * f),
          vz = 0.102 - 0.062 * f;
        n.tube(
          j === 2 ? lilac : "#412169",
          [
            [vx + k * 0.12, u - 0.052, vz - 0.112],
            [vx + k * 0.182, u + 0.042, vz + 0.062],
            [vx + k * 0.247, u + 0.183, vz + 0.213],
          ],
          [0.022, 0.046, 0.001],
          6,
          1,
        );
        n.tube(
          j === 2 ? voidGem : "#a757ca",
          [
            [vx, u - 0.035, vz - 0.209],
            [vx + k * 0.078, u + 0.012, vz - 0.157],
            [vx + k * 0.148, u + 0.069, vz - 0.092],
          ],
          [0.015, 0.026, 0.002],
          6,
          1,
        );
      }
    }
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
        ink,
        [
          [k * 0.011, 0.086, -0.27],
          [k * 0.127, 0.163, -0.192],
          [k * 0.276, 0.201, -0.066],
        ],
        [0.023, 0.055, 0.003],
        7,
        1,
      );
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
    const neck = attach(body, place(n, 0.164 * s, 0.464, 0.033));
    const head = h.finish();
    head.parent = neck;
    head.position.set(x, y, z);
    head.scaling.set(0.968, 1, 1.144);
    return { s, neck, head, jaw: mandible(head, "#462070") };
  });
  const beat = new Beat(root);
  const scale = body.scaling.y;
  return {
    hip: 0,
    animate(dt, _windup, _bob, _step = 0, stride = 0) {
      beat.update(dt);
      const { time: t, load, strike, reach, cast, fire, dazed } = beat;
      const travel = Math.sin(t * 7.7) * stride;
      body.rotation.y = 0.108 * travel + 0.051 * Math.sin(t * 2.14);
      body.position.z = scale * (0.046 * load - 0.122 * strike - 0.069 * fire);
      body.position.x = scale * 0.053 * travel;
      for (const { s, neck, head, jaw } of necks) {
        const theta = t * 2.6 + s * 2.094;
        // The attacking head pulls back as its neighbours fan out.
        const chosen = s === beat.side ? 1 : s === 0 ? 0.53 : -0.18;
        const spread = 0.065 * Math.sin(theta) + s * (0.188 * cast + 0.181 * load - 0.113 * fire);
        const recoil = load * chosen + 0.76 * cast;
        const bite = strike * chosen + fire;
        neck.rotation.set(
          0.093 * Math.cos(theta) + 0.389 * recoil - 0.879 * bite - 0.124 * stride - 0.29 * dazed,
          0.137 * Math.sin(theta) + 0.074 * travel,
          -spread + 0.193 * s * bite,
        );
        head.rotation.y = -s * 0.18 + 0.122 * Math.sin(theta) + 0.107 * s * bite;
        head.rotation.x = -0.65 * neck.rotation.x - 0.134 - 0.114 * cast - 0.094 * reach;
        jaw.rotation.x =
          -0.181 - 0.098 * Math.sin(theta) - 0.649 * cast - 0.577 * load * Math.max(0, chosen) - 0.293 * fire;
      }
    },
  };
}

// A hovering moth with a bronze bell abdomen, jade wing scales and a glowing clapper.
function bellwing({ root, place, elite }: Rig): Pose {
  const jade = "m#128884",
    mint = "g#73ffbc",
    teal = "#143755";
  const body = new Sculpt(root, "body");
  body.loft(
    brass,
    [
      [-0.55, 0.39, 0.33],
      [-0.47, 0.38, 0.32],
      [-0.33, 0.25, 0.23],
      [-0.09, 0.21, 0.18],
      [0.06, 0.08, 0.08],
    ],
    12,
  );
  body.loft(
    gold,
    [
      [-0.57, 0.41, 0.35],
      [-0.51, 0.41, 0.35],
      [-0.49, 0.38, 0.32],
    ],
    12,
  );
  body.loft(
    jade,
    [
      [-0.45, 0.33, 0.29],
      [-0.29, 0.25, 0.22],
      [-0.14, 0.24, 0.21],
    ],
    12,
  );
  gem(body, mint, 0, -0.64, 0, 0.113);
  body.orb(teal, [0, 0.04, -0.05], [0.34, 0.32, 0.31]);
  body.orb(jade, [0, 0.16, -0.16], [0.31, 0.27, 0.25]);
  ring(body, elite ? sun : gold, 0.43, 0.032, 0.17, 0.1);
  for (const s of sides) {
    body.tube(
      teal,
      [
        [0, 0.14, -0.396],
        [s * 0.166, 0.221, -0.34],
        [s * 0.315, 0.311, -0.146],
      ],
      [0.051, 0.116, 0.002],
      7,
      1,
    );
    body.tube(
      mint,
      [
        [s * 0.039, 0.139, -0.421],
        [s * 0.136, 0.177, -0.438],
        [s * 0.241, 0.254, -0.349],
      ],
      [0.009, 0.035, 0.002],
      6,
      1,
    );
    body.tube(
      gold,
      [
        [s * 0.112, 0.104, -0.379],
        [s * 0.142, 0.021, -0.469],
        [s * 0.059, -0.144, -0.437],
      ],
      [0.038, 0.047, 0.003],
      7,
      1,
    );
    body.tube(
      jade,
      [
        [s * 0.135, 0.198, -0.295],
        [s * 0.242, 0.321, -0.162],
        [s * 0.391, 0.44, 0.121],
      ],
      [0.047, 0.078, 0.002],
      7,
      1,
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.041 - 0.084 * i;
      body.tube(
        i === 1 ? gold : teal,
        [
          [s * 0.194, y, 0.058],
          [s * (0.349 + 0.047 * i), y + 0.059, 0.021],
          [s * (0.396 + 0.061 * i), y - 0.207, -0.244],
          [s * (0.309 + 0.04 * i), y - 0.293, -0.385],
        ],
        [0.024, 0.037, 0.023, 0.001],
        6,
        1,
      );
    }
    body.tube(
      gold,
      [
        [s * 0.1, 0.33, -0.18],
        [s * 0.21, 0.6, -0.22],
        [s * 0.41, 0.69, -0.22],
      ],
      [0.036, 0.024, 0.012],
    );
    gem(body, mint, s * 0.41, 0.69, -0.22, 0.047);
    body.tube(
      teal,
      [
        [s * 0.14, -0.12, -0.14],
        [s * 0.3, -0.08, -0.32],
        [s * 0.23, -0.27, -0.45],
      ],
      [0.062, 0.054, 0.03],
    );
    gem(body, gold, s * 0.23, -0.28, -0.45, 0.05);
  }
  gem(body, ivory, 0, 0.071, -0.414, 0.049);
  gem(body, mint, 0, -0.32, -0.26, 0.084);
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12,
      x = Math.sin(a),
      z = Math.cos(a);
    body.tube(
      j % 3 === 0 ? mint : gold,
      [
        [x * 0.223, -0.172, z * 0.197],
        [x * 0.268, -0.33, z * 0.247],
        [x * 0.394, -0.523, z * 0.337],
        [x * 0.373, -0.667, z * 0.316],
      ],
      [0.003, 0.022, 0.038, 0.002],
      6,
      1,
    );
  }
  const thorax = place(body, 0, 1.12, 0);
  const scale = thorax.scaling.y;
  root.metadata.modelHeight = scale * 1.953;
  const wings = sides.map((s) => {
    const wing = new Sculpt(root, "bellwing-fan-" + s);
    for (const [rise, reach, width] of [
      [0.62, 1.02, 0.29],
      [-0.24, 0.756, 0.23],
    ]) {
      const dx = s * reach;
      // Tapered iridescent vanes form a split swallowtail.
      for (let i = 0; i < 5; i++) {
        const f = i / 4,
          end = dx * (1.105 - 0.241 * f);
        const y = rise + width * (0.96 - 2.53 * f);
        wing.tube(
          i % 2 ? jade : teal,
          [
            [0, 0, 0],
            [end * 0.47, y * 0.37, 0.026],
            [end * 0.84, y * 0.771, 0.026],
            [end, y, 0.19],
          ],
          [0.048, 0.101, 0.079, 0.002],
          6,
          1,
        );
        wing.tube(
          i === 0 ? gold : mint,
          [
            [0, 0, -0.025],
            [end * 0.47, y * 0.37, -0.071],
            [end * 0.841, y * 0.775, -0.053],
            [end, y, 0.182],
          ],
          [0.008, 0.013, 0.024, 0.001],
          5,
          1,
        );
      }
      gem(wing, gold, s * reach * 0.685, rise * 0.613 - 0.041, -0.048, 0.065);
      gem(wing, mint, s * reach * 0.685, rise * 0.613 - 0.041, -0.087, 0.041);
      wing.tube(
        gold,
        [
          [0, 0, 0],
          [s * reach * 0.53, rise * 0.49, -0.09],
          [s * reach, rise, 0],
        ],
        [0.045, 0.024, 0.009],
      );
    }
    return { s, wing: attach(thorax, place(wing, 0.21 * s, 1.23, 0.064)) };
  });
  const beat = new Beat(root);
  return {
    hip: 0,
    animate(dt, _windup, _bob, _step = 0, stride = 0) {
      beat.update(dt);
      const { time: t, cast, fire, load, strike, dazed } = beat;
      const flap = t * 12.69;
      const hover =
        0.092 * Math.sin(t * 4.4) + cast * 0.22 + 0.033 * Math.sin(flap * 2.0) - 0.138 * fire - 0.182 * dazed;
      thorax.position.y = thorax.metadata.baseY + scale * hover;
      thorax.position.z = scale * (load * 0.083 - strike * 0.197 - 0.157 * fire);
      thorax.rotation.set(
        -0.177 - 0.33 * stride - 0.48 * strike + 0.411 * cast - 0.536 * fire,
        Math.sin(t * 2.55) * 0.101,
        0.132 * Math.sin(t * 3.48),
      );
      for (const { s, wing } of wings) {
        wing.rotation.y = s * (-0.316 + Math.sin(flap) * (0.802 - 0.396 * cast) + 0.246 * cast - 0.46 * strike);
        wing.rotation.z = s * (0.266 * Math.cos(flap) + 0.41 * cast - 0.31 * fire);
      }
    },
  };
}

export function buildAscendant(root: TransformNode, kind: string, elite: boolean, place: Place): Pose | undefined {
  const rig = { root, place, elite };
  const pose = ascendant(rig, kind);
  if (pose) root.metadata.articulated = true;
  return pose;
}

function ascendant(rig: Rig, kind: string) {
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
