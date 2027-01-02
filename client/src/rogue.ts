import { coronet } from "./regalia";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { sides } from "./hero-head";

const ink = "#100e17",
  leather = "#29191e",
  cloth = "#410e17",
  iron = "m#29232b",
  red = "m#91212a",
  ruby = "g#ff2115";
export function nightArmor(upper: TransformNode, neck: TransformNode) {
  const hood = new Sculpt(neck, "night-hood");
  hood.loft(
    cloth,
    [
      [-0.273, 0.287, 0.191, 0, 0.043],
      [-0.186, 0.272, 0.219, 0, 0.032],
      [0.034, 0.201, 0.198],
      [0.174, 0.159, 0.157],
      [0.278, 0.071, 0.089, 0, 0.025],
      [0.405, 0.003, 0.006, 0, 0.052],
    ],
    30,
    0.79,
  );
  hood.plate(
    ink,
    [
      [0, 0.165],
      [0.154, 0.003],
      [0.206, -0.162],
      [0, -0.292],
      [-0.206, -0.162],
      [-0.154, 0.003],
    ],
    -0.195,
    0.05,
  );
  for (const d of sides) {
    const seam: Point[] = [
      [0, 0.141, -0.221],
      [d * 0.091, 0.088, -0.214],
      [d * 0.141, -0.014, -0.226],
      [d * 0.208, -0.151, -0.204],
      [0, -0.279, -0.193],
    ];
    hood.tube(cloth, seam, [0.023, 0.047, 0.05, 0.046, 0.023], 12, 3);
    hood.tube(
      red,
      seam.map(([x, y, z]): Point => [x, y, z - 0.045]),
      [0.01, 0.012, 0.007, 0.012, 0.006],
      8,
      3,
    );
    hood.tube(
      ruby,
      [
        [d * 0.023, 0.017, -0.239],
        [d * 0.069, 0.042, -0.245],
        [d * 0.105, 0.042, -0.236],
      ],
      [0.004, 0.016, 0.001],
    );
    hood.tube(
      iron,
      [
        [0, 0.038, -0.247],
        [d * 0.067, -0.03, -0.249],
        [d * 0.158, -0.17, -0.244],
      ],
      [0.024, 0.042, 0.005],
    );
    hood.tube(
      red,
      [
        [0, 0.113, -0.263],
        [d * 0.036, 0.154, -0.216],
        [d * 0.069, 0.161, -0.162],
        [d * 0.032, 0.224, -0.134],
      ],
      [0.012, 0.013, 0.008, 0.001],
      6,
      1,
    );
    hood.tube(
      red,
      [
        [0, 0.245, 0.144],
        [d * 0.11, 0.063, 0.17],
        [d * 0.174, -0.108, 0.201],
        [0, -0.246, 0.244],
      ],
      [0.002, 0.01, 0.011, 0.003],
      8,
      1,
    );
  }
  hood.plate(
    leather,
    [
      [0, -0.006],
      [0.132, -0.161],
      [0, -0.26],
      [-0.132, -0.161],
    ],
    -0.231,
    0.026,
  );
  coronet(hood, "rogue");
  hood.finish();
  const s = new Sculpt(upper, "body");
  s.loft(
    iron,
    [
      [0.68, 0.275, 0.189],
      [0.804, 0.29, 0.19],
      [0.934, 0.248, 0.18],
      [1.17, 0.322, 0.218],
      [1.279, 0.339, 0.206],
      [1.404, 0.209, 0.132],
    ],
    26,
    0.8,
  );
  for (const f of sides) {
    for (const d of sides) {
      s.tube(
        red,
        [
          [d * 0.241, 1.336, f * 0.135],
          [d * 0.146, 1.234, f * 0.209],
          [0, 1.101, f * 0.231],
          [-d * 0.21, 0.98, f * 0.148],
        ],
        [0.05, 0.043, 0.027, 0.014],
        10,
        3,
      );
      s.tube(
        leather,
        [
          [d * 0.231, 1.321, f * 0.176],
          [d * 0.116, 1.221, f * 0.227],
          [0, 1.125, f * 0.227],
        ],
        [0.035, 0.037, 0.023],
      );
    }
    for (let i = 0; i < 2; i++) {
      const y = 0.86 + i * 0.103;
      s.tube(
        "#53404a",
        [
          [-0.251, y, f * 0.123],
          [0, y + 0.078, f * 0.204],
          [0.251, y, f * 0.123],
        ],
        [0.013, 0.018, 0.013],
        8,
        1,
      );
    }
    s.plate(
      red,
      [
        [0, 0.872],
        [0.087, 0.796],
        [0, 0.725],
        [-0.087, 0.796],
      ],
      f * 0.211,
      0.028,
    );
  }
  s.loft(
    ink,
    [
      [0.742, 0.3, 0.21],
      [0.83, 0.303, 0.211],
    ],
    22,
  );
  s.finish();
}

export function thorn(s: Sculpt, d: number, relic?: string) {
  s.orb(ink, [0.071 * d, 0, 0], [0.209, 0.151, 0.191]);
  for (const f of sides) {
    for (let i = 0; i < 2; i++) {
      const y = -0.114 + i * 0.089;
      s.plate(
        iron,
        [
          [d * -0.081, y + 0.035],
          [d * 0.053, y + 0.205],
          [d * 0.344, y - 0.054],
          [d * 0.16, y - 0.033],
        ],
        f * (0.151 + i * 0.028),
        0.039,
      );
      s.tube(
        red,
        [
          [-d * 0.066, y + 0.04, f * 0.213],
          [d * 0.056, y + 0.199, f * 0.213],
          [d * 0.333, y - 0.05, f * 0.209],
        ],
        [0.02, 0.024, 0.002],
        8,
        1,
      );
    }
    s.tube(
      red,
      [
        [d * 0.111, 0.063, f * 0.136],
        [d * 0.162, 0.175, f * 0.127],
        [d * 0.254, 0.223, f * 0.168],
      ],
      [0.039, 0.025, 0.001],
      9,
      1,
    );
    s.orb(relic ? "g" + relic : cloth, [0.061 * d, 0.049, f * 0.221], [0.041, 0.039, 0.017]);
  }
}

export function glaive(hand: TransformNode, d: number) {
  const s = new Sculpt(hand, "glaive-" + d);
  s.tube(
    iron,
    [
      [0, -0.117, 0],
      [0, 0.117, 0],
    ],
    0.027,
  );
  s.tube(
    iron,
    [
      [0, 0, 0],
      [0, 0, -0.12],
    ],
    0.036,
  );
  for (const side of sides) {
    // Build the crescent as a ribbon with sharpened outer and inner edges.
    const curve = (u: number, v: number, z: number): Point => [
      side * (0.112 + u * 0.552),
      0.024 + 0.46 * u ** 3 + v * (0.109 + 0.036 * Math.sin(Math.PI * u)) * (1 - u ** 4),
      z - 0.112,
    ];
    const section = [
      [1, 0],
      [0.72, -0.029],
      [0, -0.043],
      [-0.78, -0.025],
      [-1, 0],
      [-0.78, 0.025],
      [0, 0.043],
      [0.72, 0.029],
    ];
    s.surface("g#17e458", 21, section.length, (i, j) =>
      curve(i / 20, section[j][0], section[j][1] * (1 - (i / 20) ** 4)),
    );
    for (const rim of sides)
      s.tube(
        rim > 0 ? "m#14734a" : "g#91ff89",
        Array.from({ length: 19 }, (_, i) => curve(i / 18, rim, 0)),
        Array.from({ length: 19 }, (_, i) => 0.014 * (1 - i / 18) + 0.002),
        6,
        1,
      );
    for (const f of sides) {
      s.tube(
        "g#ccffcf",
        [
          [side * 0.174, 0, -0.112 + f * 0.045],
          [side * 0.332, 0.036, -0.112 + f * 0.049],
          [side * 0.294, -0.017, -0.112 + f * 0.047],
          [side * 0.47, 0.157, -0.112 + f * 0.043],
          [side * 0.444, 0.082, -0.112 + f * 0.036],
          [side * 0.572, 0.286, -0.112 + f * 0.025],
        ],
        [0.009, 0.008, 0.01, 0.007, 0.006, 0.001],
        6,
        1,
      );
      s.tube(
        "m#214b42",
        [
          [side * 0.082, 0, -0.112],
          [side * 0.174, f * 0.144, -0.112],
          [side * 0.24, f * 0.218, -0.122],
        ],
        [0.069, 0.048, 0.001],
      );
    }
  }
  s.orb("m#163d38", [0, 0, -0.127], [0.206, 0.16, 0.069]);
  for (const f of sides) {
    s.orb("m#b0a65e", [0, 0, -0.127 + f * 0.06], [0.105, 0.105, 0.032]);
    s.orb("g#60ffb1", [0, 0, -0.127 + f * 0.081], [0.072, 0.073, 0.021]);
  }
  const blade = s.finish();
  // The crescent lies in the fore-aft plane, with both tips above the fist.
  blade.rotation.set(0, (-d * Math.PI) / 2, 0);
}
