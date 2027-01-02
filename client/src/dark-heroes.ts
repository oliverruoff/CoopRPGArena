import { coronet } from "./regalia";
import { buildWarden } from "./warden";
import { buildImp } from "./imp";
import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { sides, jewel } from "./hero-head";

const steel = "m#465572",
  black = "m#18162b",
  edge = "m#90a5ba",
  wine = "#551633",
  brass = "m#b56b38",
  bone = "m#c8af97";
const ice = "g#159aff",
  ember = "g#ff480c";

function skull(s: Sculpt, x: number, y: number, z: number, r: number, light: string) {
  s.orb(bone, [x, y, z], [r, 0.94 * r, r * 0.69]);
  for (const d of sides) {
    s.orb(black, [x + r * 0.38 * d, y - 0.05 * r, z - 0.52 * r], [0.48 * r, 0.36 * r, 0.23 * r], [0, 0, d * 0.27]);
    s.orb(light, [x + r * 0.39 * d, y - 0.04 * r, z - 0.68 * r], [0.29 * r, 0.135 * r, 0.13 * r], [0, 0, d * 0.27]);
    for (const i of [1, 3])
      s.tube(
        bone,
        [
          [x + r * 0.13 * i * d, y - 0.38 * r, z - 0.44 * r],
          [x + r * 0.115 * i * d, y - r * (i === 1 ? 1.12 : 1.32), z - 0.58 * r],
        ],
        [0.17 * r, 0.065 * r],
        7,
        1,
      );
  }
}
export function darkArmor(body: TransformNode, neck: TransformNode, lock = true) {
  const trim = lock ? brass : edge,
    metal = lock ? "m#541d43" : steel,
    light = lock ? ember : ice;
  const s = new Sculpt(body, "soul-plate");
  s.loft(
    black,
    [
      [0.62, 0.26, 0.18],
      [0.81, 0.28, 0.19],
      [0.94, 0.235, 0.16],
      [1.16, 0.35, 0.23],
      [1.31, 0.36, 0.19],
      [1.43, 0.17, 0.14],
    ],
    22,
  );
  for (let i = 0; i < 4; i++) {
    const y = 0.81 + i * 0.128,
      w = 0.265 + i * 0.032,
      z = 0.19 + i * 0.015;
    s.loft(
      metal,
      [
        [y, w * 0.91, z * 0.9],
        [y + 0.095, w, z],
        [y + 0.162, w * 0.91, z * 0.87],
      ],
      18,
    );
    for (const d of sides)
      s.tube(
        i === 3 ? trim : black,
        [
          [0, y - 0.045, -z],
          [w * 0.67 * d, y + 0.052, -z * 0.81],
          [w * d, y + 0.134, -0.026],
        ],
        [0.022, 0.026, 0.008],
        9,
        2,
      );
  }
  for (const d of sides) {
    s.tube(
      trim,
      [
        [0, 1.08, -0.24],
        [0.24 * d, 1.27, -0.217],
        [0.21 * d, 1.42, -0.084],
        [0.22 * d, 1.32, 0.174],
        [0, 1.15, 0.237],
      ],
      [0.014, 0.035, 0.038, 0.027, 0.014],
      10,
      2,
    );
    s.plate(
      metal,
      [
        [0.097 * d, 0.85],
        [0.31 * d, 0.863],
        [0.36 * d, 0.7],
        [0.27 * d, 0.547],
        [0.18 * d, 0.659],
      ],
      -0.142,
      0.07,
    );
  }
  jewel(s, 0, 1.235, -0.266, 0.088, light);
  jewel(s, 0, 0.828, -0.212, 0.055, light);
  jewel(s, 0, 1.27, 0.231, 0.09, light);
  s.finish();
  const h = new Sculpt(neck, lock ? "infernal-crown" : "rime-crown");
  h.loft(
    black,
    [
      [-0.213, 0.13, 0.14],
      [-0.117, 0.202, 0.198],
      [0.089, 0.227, 0.221],
      [0.207, 0.182, 0.172],
      [0.259, 0.059, 0.074],
    ],
    22,
    0.82,
  );
  if (lock) skull(h, 0, -0.026, -0.175, 0.151, ember);
  for (const d of sides) {
    if (lock) {
      const horn: Point[] = [
        [0.14 * d, 0.133, 0],
        [0.281 * d, 0.194, 0],
        [0.435 * d, 0.21, 0.019],
        [0.536 * d, 0.288, 0.061],
        [0.514 * d, 0.392, 0.082],
      ];
      h.tube("m#722d32", horn, [0.108, 0.104, 0.079, 0.043, 0.001], 13, 4);
      h.tube(brass, horn.slice(0, 2), [0.121, 0.103], 12, 1);
      h.tube(
        ember,
        [
          [0.23 * d, 0.12, -0.072],
          [0.38 * d, 0.145, -0.043],
          [0.491 * d, 0.222, 0.012],
        ],
        [0.013, 0.011, 0.002],
      );
      h.tube(
        brass,
        [
          [0, 0.087, -0.239],
          [0.122 * d, 0.135, -0.231],
          [0.224 * d, 0.168, -0.078],
        ],
        [0.031, 0.057, 0.032],
      );
    } else {
      h.plate(
        steel,
        [
          [0.005 * d, 0.139],
          [0.211 * d, 0.185],
          [0.193 * d, 0.045],
          [0.04 * d, 0.011],
        ],
        -0.209,
        0.041,
      );
      h.plate(
        steel,
        [
          [0.018 * d, -0.056],
          [0.2 * d, 0.006],
          [0.163 * d, -0.165],
          [0.029 * d, -0.239],
        ],
        -0.199,
        0.044,
      );
      h.tube(
        ice,
        [
          [0.024 * d, -0.041, -0.238],
          [0.107 * d, -0.012, -0.249],
          [0.182 * d, 0.018, -0.217],
        ],
        [0.012, 0.022, 0.002],
      );
      for (let j = 0; j < 3; j++)
        h.tube(
          black,
          [
            [d * (0.046 + j * 0.04), -0.074, -0.228],
            [d * (0.047 + j * 0.032), -0.194 + j * 0.013, -0.225],
          ],
          [0.012, 0.006],
          6,
          1,
        );
      h.tube(
        steel,
        [
          [0.136 * d, 0.109, 0],
          [0.217 * d, 0.222, 0.025],
          [0.232 * d, 0.394, 0.071],
        ],
        [0.092, 0.057, 0.001],
      );
    }
  }
  h.plate(
    trim,
    [
      [0, lock ? 0.285 : 0.364],
      [0.063, 0.14],
      [0, lock ? 0.01 : -0.237],
      [-0.063, 0.14],
    ],
    -0.24,
    0.034,
  );
  jewel(h, 0, 0.137, -0.266, 0.041, light);
  coronet(h, lock?"warlock":"deathknight");
  h.finish();
}
export function abyssRobe(root: TransformNode) {
  const s = new Sculpt(root, "inferno-skirt");
  s.loft(
    wine,
    [
      [0.062, 0.45, 0.344],
      [0.161, 0.45, 0.345],
      [0.38, 0.389, 0.287],
      [0.68, 0.301, 0.233],
      [0.82, 0.262, 0.211],
    ],
    26,
  );
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 5,
      x = Math.sin(a),
      z = Math.cos(a);
    s.tube(
      black,
      [
        [x * 0.42, 0.068, z * 0.322],
        [x * 0.389, 0.32, z * 0.275],
        [x * 0.25, 0.779, z * 0.193],
      ],
      [0.047, 0.042, 0.019],
      9,
      3,
    );
  }
  for (const d of sides) {
    for (let j = 0; j < 3; j++)
      s.tube(
        j === 1 ? ember : brass,
        [
          [0, 0.095 + j * 0.105, -0.36 + j * 0.018],
          [d * 0.25, 0.19 + j * 0.105, -0.292 + j * 0.018],
          [d * 0.368, 0.368 + j * 0.105, -0.088],
        ],
        [0.018, 0.016, 0.005],
      );
    s.tube(
      brass,
      [
        [d * 0.022, 0.724, -0.243],
        [d * 0.15, 0.571, -0.264],
        [d * 0.29, 0.405, -0.211],
      ],
      [0.041, 0.023, 0.004],
    );
  }
  jewel(s, 0, 0.423, -0.312, 0.078, ember);
  s.loft(
    brass,
    [
      [0.071, 0.465, 0.356],
      [0.104, 0.468, 0.36],
    ],
    28,
  );
  s.finish();
}
export function darkShoulder(s: Sculpt, d: number, lock: boolean) {
  for (let j = 0; j < 3; j++) {
    const y = j * 0.085 - 0.101,
      x = d * (0.117 - j * 0.024),
      r = 0.269 - j * 0.014;
    s.orb(lock ? wine : steel, [x, y, 0], [r, 0.139, r * 0.96]);
    s.loft(
      lock ? brass : black,
      [
        [y - 0.033, r, r * 0.973, x],
        [y, r * 1.04, r, x],
      ],
      18,
    );
  }
  for (let j = -1; j <= 1; j++) {
    const p: Point[] = [
      [d * 0.173, 0.074, j * 0.126],
      [d * 0.273, 0.199, j * 0.167],
      [d * (lock ? 0.451 : 0.35), lock ? 0.216 : 0.361 - Math.abs(j) * 0.082, j * 0.195],
    ];
    s.tube(lock ? "m#862836" : black, p, [0.093, 0.062, 0.002], 10, 3);
    s.tube(lock ? brass : edge, p.slice(0, 2), [0.099, 0.062], 10, 1);
  }
  skull(s, d * 0.15, 0.043, -0.208, 0.089, lock ? ember : ice);
}
export function runeBlade(hand: TransformNode) {
  const s = new Sculpt(hand, "rune-blade");
  s.tube(
    black,
    [
      [0, -0.427, 0],
      [0, 0.24, 0],
    ],
    [0.035, 0.037],
  );
  for (const y of [-0.38, -0.15, 0.109])
    s.tube(
      edge,
      [
        [0, y, 0],
        [0, y + 0.024, 0],
      ],
      [0.045, 0.045],
    );
  s.orb(steel, [0, -0.436, 0], [0.063, 0.082, 0.063]);
  jewel(s, 0, -0.436, -0.049, 0.034, ice);
  s.plate(
    steel,
    [
      [0, 0.125],
      [0.132, 0.328],
      [0.084, 1.068],
      [0, 1.356],
      [-0.084, 1.068],
      [-0.132, 0.328],
    ],
    0,
    0.083,
  );
  for (const d of sides) {
    s.tube(
      edge,
      [
        [d * 0.124, 0.286, 0],
        [d * 0.088, 1.065, 0],
        [0, 1.355, 0],
      ],
      [0.022, 0.019, 0.001],
      9,
      1,
    );
    s.tube(
      black,
      [
        [0, 0.158, 0],
        [d * 0.178, 0.2, 0],
        [d * 0.267, 0.327, 0],
      ],
      [0.069, 0.059, 0.002],
      10,
      3,
    );
    s.tube(
      ice,
      [
        [d * 0.068, 0.25, 0],
        [d * 0.227, 0.192, 0.005],
        [d * 0.278, 0.133, 0],
      ],
      [0.012, 0.015, 0.001],
    );
    for (let j = 0; j < 6; j++) {
      const y = 0.41 + j * 0.122;
      s.tube(
        ice,
        [
          [0, y, d * 0.048],
          [0.044, y + 0.055, d * 0.048],
          [-0.039, y + 0.043, d * 0.048],
          [0, y + 0.116, d * 0.048],
        ],
        [0.009, 0.008, 0.008, 0.004],
        6,
        1,
      );
    }
  }
  skull(s, 0, 0.224, -0.052, 0.102, ice);
  s.finish();
}
export function demonFocus(hand: TransformNode) {
  const s = new Sculpt(hand, "soul-lantern");
  s.tube(
    black,
    [
      [0, -0.72, 0],
      [0, 0.664, 0],
    ],
    [0.022, 0.045],
  );
  for (const d of sides) {
    s.tube(
      brass,
      [
        [0, 0.54, 0],
        [0.207 * d, 0.751, 0],
        [0.16 * d, 0.933, 0],
        [0.087 * d, 1.063, 0],
      ],
      [0.076, 0.054, 0.03, 0.002],
      10,
      3,
    );
    s.tube(
      wine,
      [
        [0, 0.541, 0],
        [0.23 * d, 0.671, 0.071],
        [0.31 * d, 0.878, 0],
      ],
      [0.047, 0.042, 0.001],
    );
  }
  s.orb(ember, [0, 0.819, 0], [0.096, 0.158, 0.099]);
  skull(s, 0, 0.599, -0.041, 0.105, ember);
  s.finish();
}

export function updateBond(
  root: TransformNode,
  kind: string | undefined,
  time: number,
  position?: { x: number; y?: number; z: number },
  facing = 0,
) {
  let node = root.metadata.bondNode as TransformNode | undefined;
  if (root.metadata.bondType !== kind) {
    node?.dispose(false, true);
    node = undefined;
    root.metadata.bondType = kind;
    if (kind) {
      node = new TransformNode(root.name + "-" + kind, root.getScene());
      node.metadata = { lastTime: time, attackAt: -10 };
      if (kind === "imp" || kind === "warden") {
        if (!root.metadata.bondCleanup) {
          root.metadata.bondCleanup = true;
          root.onDisposeObservable.addOnce(() => root.metadata.bondNode?.dispose(false, true));
        }
        if (position) node.position.set(position.x, position.y ?? 0, position.z);
        else node.position.set(root.position.x + (kind === "imp" ? 1.2 : -1.8), root.position.y, root.position.z - 1.2);
        node.rotation.y = facing + Math.PI;
      } else node.parent = root;
      if (kind === "imp") node.metadata.animate = buildImp(node);
      else if (kind === "warden") node.metadata.animate = buildWarden(node);
      else {
        const s = new Sculpt(node, "bond");
        const color = kind === "blood" ? "g#ff213e" : kind === "plague" ? "g#65eb3e" : ice;
        for (let j = 0; j < 5; j++) {
          const a = (j * 2 * Math.PI) / 5;
          const path: Point[] = Array.from({ length: 6 }, (_, i) => [
            0.61 * Math.sin(a + i * 0.181),
            0,
            0.61 * Math.cos(a + i * 0.181),
          ]);
          s.tube(color, path, [0.001, 0.009, 0.014, 0.014, 0.009, 0.001], 6, 1);
        }
        s.finish().isPickable = false;
      }
    }
    root.metadata.bondNode = node;
  }
  if (!node) return;
  if (kind === "warden" || kind === "imp") {
    const dt = Math.max(0.001, time - node.metadata.lastTime);
    node.metadata.lastTime = time;
    const k = 1 - Math.exp(-dt * (position ? 20 : 3.6));
    const dest = position ?? {
      x: root.position.x + (kind === "imp" ? 1.2 : -1.8),
      y: root.position.y,
      z: root.position.z - 1.2,
    };
    const dx = (dest.x - node.position.x) * k,
      dz = (dest.z - node.position.z) * k;
    node.position.x += dx;
    node.position.z += dz;
    node.position.y += ((dest.y ?? 0) - node.position.y) * k;
    const delta = facing + Math.PI - node.rotation.y;
    node.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * k;
    node.metadata.animate?.(time, Math.hypot(dx, dz), dt, time - node.metadata.attackAt);
  } else {
    node.position.y = 0.069;
    node.rotation.y = time * 0.64;
  }
}
