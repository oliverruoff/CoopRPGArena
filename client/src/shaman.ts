import { coronet } from "./regalia";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { sides } from "./hero-head";

const basalt = "m#303242",
  slate = "m#565973",
  obsidian = "#171627",
  azure = "#222160",
  cyan = "g#17caff",
  frost = "g#93ffff",
  silver = "m#9dacce";
function crystal(s: Sculpt, x: number, y: number, z: number, r: number, light = cyan) {
  const sign = Math.sign(z);
  s.orb(obsidian, [x, y, z], [r * 1.38, r * 1.42, 0.041]);
  s.orb(slate, [x, y, z + 0.016 * sign], [r * 1.2, r * 1.25, 0.04]);
  s.orb(light, [x, y, z + 0.038 * sign], [r, r, 0.036]);
  s.orb(frost, [x, y, z + 0.059 * sign], [r * 0.58, r * 0.63, 0.018], undefined, 10);
}

function horn(s: Sculpt, path: Point[], width: number) {
  s.tube(basalt, path, [width, width * 0.82, width * 0.55, 0.001], 9, 1);
  s.tube(
    silver,
    path.map(([x, y, z], i): Point => [x, y, z - width * [0.9, 0.75, 0.49, 0][i]]),
    [0.012, 0.013, 0.008, 0.001],
    6,
    1,
  );
}
function fur(s: Sculpt, d: number, x: number, y: number, r: number) {
  for (let i = 0; i < 13; i++) {
    const a = (i * Math.PI) / 12,
      dx = d * Math.sin(a),
      z = Math.cos(a);
    const p = (length: number, height: number): Point => [d * x + length * dx, y + height, length * z];
    s.tube(
      ["#716860", "#524d49", "#908573"][i % 3],
      [p(r * 0.64, 0.059), p(r, 0.008), p(r + 0.06 + (i % 2) * 0.029, -0.089 + (i % 3) * 0.016)],
      [0.045, 0.061, 0.001],
      8,
      1,
    );
  }
}

export function stormArmor(upper: TransformNode, neck: TransformNode) {
  const h = new Sculpt(neck, "storm-helm");
  h.loft(
    basalt,
    [
      [-0.215, 0.181, 0.17],
      [-0.037, 0.222, 0.212],
      [0.091, 0.211, 0.198],
      [0.192, 0.15, 0.161],
      [0.256, 0.034, 0.057],
    ],
    22,
    0.76,
  );
  h.plate(
    obsidian,
    [
      [-0.186, 0.042],
      [0, 0.017],
      [0.186, 0.042],
      [0.158, -0.074],
      [0, -0.139],
      [-0.158, -0.074],
    ],
    -0.206,
    0.029,
  );
  h.plate(
    azure,
    [
      [-0.151, -0.061],
      [0, -0.099],
      [0.151, -0.061],
      [0.122, -0.199],
      [0, -0.316],
      [-0.122, -0.199],
    ],
    -0.201,
    0.061,
  );
  for (const d of sides) {
    horn(
      h,
      [
        [d * 0.106, 0.147, 0],
        [d * 0.167, 0.214, 0],
        [d * 0.196, 0.249, 0.016],
        [d * 0.221, 0.34, 0.06],
      ],
      0.061,
    );
    h.tube(
      slate,
      [
        [0, 0.013, -0.229],
        [d * 0.127, 0.033, -0.207],
        [d * 0.199, 0.103, -0.113],
      ],
      [0.025, 0.036, 0.007],
    );
    h.tube(
      cyan,
      [
        [d * 0.03, -0.036, -0.236],
        [d * 0.101, -0.019, -0.237],
        [d * 0.161, 0.009, -0.224],
      ],
      [0.005, 0.023, 0.001],
    );
    h.tube(
      silver,
      [
        [d * 0.166, 0.029, -0.169],
        [d * 0.158, -0.088, -0.192],
        [d * 0.105, -0.229, -0.207],
      ],
      [0.029, 0.023, 0.001],
    );
    h.tube(
      "m#3b438f",
      [
        [d * 0.131, -0.077, -0.232],
        [d * 0.047, -0.134, -0.239],
        [0, -0.293, -0.228],
      ],
      [0.004, 0.016, 0.001],
    );
    h.tube(
      slate,
      [
        [0, 0.046, 0.224],
        [d * 0.144, 0.09, 0.157],
        [d * 0.195, 0.161, 0.048],
      ],
      [0.024, 0.02, 0.004],
    );
  }
  crystal(h, 0, 0.128, -0.195, 0.064);
  crystal(h, 0, 0.054, 0.203, 0.044);
  coronet(h, "shaman");
  h.finish();
  const s = new Sculpt(upper, "body");
  s.loft(
    basalt,
    [
      [0.687, 0.271, 0.201],
      [0.865, 0.249, 0.182],
      [1.04, 0.253, 0.196],
      [1.19, 0.33, 0.23],
      [1.312, 0.356, 0.182],
      [1.414, 0.162, 0.13],
    ],
    28,
    0.84,
  );
  for (const d of sides) fur(s, d, 0.145, 1.357, 0.175);
  for (const f of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.819 + i * 0.097;
      s.tube(
        i === 1 ? slate : obsidian,
        [
          [-0.254, y + 0.06, f * 0.126],
          [0, y, f * 0.215],
          [0.254, y + 0.06, f * 0.126],
        ],
        0.026,
        9,
        1,
      );
    }
    s.plate(
      "g#1cb2eb",
      [
        [0, 1.31],
        [0.239, 1.272],
        [0, 1.116],
        [-0.239, 1.272],
      ],
      f * 0.233,
      0.02,
    );
    for (const d of sides) {
      s.tube(
        slate,
        [
          [0, 1.125, f * 0.256],
          [d * 0.159, 1.189, f * 0.226],
          [d * 0.281, 1.274, f * 0.161],
        ],
        [0.029, 0.041, 0.045],
      );
      for (let i = 0; i < 2; i++)
        s.orb(
          cyan,
          [d * (0.102 + i * 0.096), 1.146 + i * 0.057, f * (0.269 - i * 0.027)],
          [0.051, 0.019, 0.012],
          [0, 0, d * 0.27],
        );
      s.tube(
        basalt,
        [
          [0, 1.07, f * 0.216],
          [d * 0.087, 1.061, f * 0.224],
          [d * 0.124, 1.12, f * 0.218],
        ],
        [0.03, 0.026, 0.004],
      );
    }
    crystal(s, 0, 0.801, f * 0.213, 0.064);
  }
  s.finish();
}

export function stormShoulder(s: Sculpt, d: number, relic?: string) {
  fur(s, d, 0.092, -0.088, 0.256);
  s.orb(basalt, [0.089 * d, 0.035, 0], [0.263, 0.188, 0.225], undefined, 18);
  horn(
    s,
    [
      [0.028 * d, 0.024, -0.168],
      [0.013 * d, 0.222, -0.104],
      [0.091 * d, 0.403, -0.068],
      [0.028 * d, 0.529, -0.028],
    ],
    0.095,
  );
  horn(
    s,
    [
      [0.229 * d, 0.06, 0],
      [0.36 * d, 0.185, 0.01],
      [0.495 * d, 0.211, 0.012],
      [0.591 * d, 0.319, 0.033],
    ],
    0.089,
  );
  for (const f of sides) {
    s.tube(
      slate,
      [
        [d * 0.019, -0.102, f * 0.199],
        [d * 0.104, -0.069, f * 0.227],
        [d * 0.338, 0.051, f * 0.118],
      ],
      [0.037, 0.04, 0.019],
      8,
      1,
    );
    s.tube(
      "#3154a0",
      [
        [d * 0.055, 0.187, f * 0.099],
        [d * 0.174, 0.267, f * 0.078],
        [d * 0.331, 0.125, f * 0.097],
      ],
      [0.029, 0.066, 0.028],
      10,
      1,
    );
    s.tube(
      cyan,
      [
        [d * 0.054, 0.201, f * 0.117],
        [d * 0.179, 0.307, f * 0.089],
        [d * 0.343, 0.138, f * 0.109],
      ],
      [0.013, 0.028, 0.007],
      8,
      1,
    );
    crystal(s, 0.183 * d, 0.057, f * 0.219, 0.079, relic ? "g" + relic : cyan);
    for (let i = 0; i < 3; i++) {
      const x = d * (0.117 + i * 0.061);
      s.tube(
        i === 1 ? frost : cyan,
        [
          [x, 0.199, f * 0.084],
          [x + 0.033 * d, 0.287, f * 0.077],
          [x - 0.025 * d, 0.35 + 0.052 * (i % 2), f * 0.051],
        ],
        [0.022, 0.013, 0.001],
        6,
        1,
      );
    }
  }
}
export function stormRobe(root: TransformNode) {
  const s = new Sculpt(root, "storm-robe");
  s.loft(
    azure,
    [
      [0.096, 0.358, 0.289],
      [0.214, 0.36, 0.279],
      [0.513, 0.298, 0.243],
      [0.77, 0.264, 0.198],
    ],
    28,
    0.84,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const p = (a: number, y: number, r: number): Point => [Math.sin(a) * r, y, Math.cos(a) * r * 0.83];
    s.tube(
      "m#2478ae",
      [p(a, 0.137, 0.37), p(a, 0.348, 0.35), p(a + 0.14, 0.412, 0.341), p(a + 0.14, 0.586, 0.31)],
      [0.006, 0.026, 0.024, 0.027],
      8,
      1,
    );
    s.tube(slate, [p(a - 0.315, 0.151, 0.375), p(a, 0.083, 0.38), p(a + 0.315, 0.151, 0.375)], 0.029, 8, 1);
  }
  s.loft(
    basalt,
    [
      [0.511, 0.312, 0.264],
      [0.557, 0.324, 0.267],
      [0.71, 0.283, 0.227],
      [0.769, 0.265, 0.208],
    ],
    24,
  );
  for (const f of sides) {
    for (const d of sides) {
      s.tube(
        slate,
        [
          [0, 0.716, f * 0.236],
          [d * 0.171, 0.647, f * 0.244],
          [d * 0.295, 0.532, f * 0.126],
        ],
        [0.038, 0.029, 0.008],
      );
      s.tube(
        obsidian,
        [
          [0, 0.456, f * 0.273],
          [d * 0.154, 0.482, f * 0.251],
          [d * 0.289, 0.564, f * 0.115],
        ],
        [0.023, 0.05, 0.024],
      );
    }
    crystal(s, 0, 0.561, f * 0.271, 0.087);
  }
  s.finish();
}
