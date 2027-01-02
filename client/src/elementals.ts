import { Constants, Mesh, ShaderMaterial, TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { Beat, elbow } from "./ascendant-motion";

// The two spirits share a floating rig. Each articulated part is a single
// colour-baked mesh, including the inlaid veins and the cut crystal faces.
const sides = [-1, 1];
const ink = "#24192b",
  bronze = "m#c78942",
  granite = "#554842",
  jade = "g#57ffb6";
const magma = "g#ff5115",
  hot = "g#fff46a",
  slag = "#3e2638",
  brass = "m#eb8630";
const tau = 2 * Math.PI;

function shard(b: Sculpt, at: Point, length: number, width: number, tilt: number) {
  const [x, y, z] = at;
  // A darker rind, a second reflective facet, and a hot sliver on the cut.
  b.loft(
    "m#097968",
    [
      [y, width * 0.75, width * 0.73, x, z],
      [y + length * 0.48, width, width * 0.92, x + tilt * 0.38, z + 0.03],
      [y + length * 0.8, width * 0.57, width * 0.58, x + tilt * 0.84, z + 0.04],
      [y + length, 0.001, 0.001, x + tilt, z + 0.055],
    ],
    8,
    1.32,
  );
  b.tube(
    jade,
    [
      [x, y + length * 0.12, z - width * 0.76],
      [x + tilt * 0.37, y + length * 0.46, z + 0.03 - width * 0.86],
      [x + tilt, y + length, z + 0.055],
    ],
    [0.008, width * 0.49, 0.002],
    5,
    1,
  );
  b.tube(
    "g#25c49d",
    [
      [x, y + length * 0.09, z + width * 0.74],
      [x + tilt * 0.38, y + length * 0.48, z + width * 0.79 + 0.03],
      [x + tilt, y + length, z + 0.055],
    ],
    [0.008, width * 0.39, 0.002],
    5,
    1,
  );
}

function flame(b: Sculpt, at: Point, height: number, width: number, lean: number) {
  const [x, y, z] = at;
  b.tube(
    magma,
    [
      [x, y, z],
      [x - lean * 0.35, y + 0.27 * height, z],
      [x + lean * 0.49, y + 0.57 * height, z + 0.05],
      [x + lean, y + height, z + 0.18],
    ],
    [0.03, width, width * 0.72, 0.001],
    11,
    3,
  );
  b.tube(
    hot,
    [
      [x, y, z - 0.05],
      [x - lean * 0.35, y + 0.25 * height, z - width * 0.68],
      [x + lean * 0.64, y + 0.66 * height, z + 0.04 - width * 0.61],
    ],
    [0.02, width * 0.6, 0.002],
    10,
  );
}

function vortex(b: Sculpt) {
  // A vortex of three strands continues up between the plates of the cuirass.
  for (let i = 0; i < 3; i++) {
    const path: Point[] = [];
    for (let j = 0; j < 9; j++) {
      const a = (i * tau) / 3 + j * 0.44,
        r = 0.024 + j * 0.027;
      path.push([Math.cos(a) * r, 0.13 + j * 0.101, Math.sin(a) * r]);
    }
    b.tube(i === 0 ? hot : magma, path, [0.007, 0.026, 0.057, 0.071, 0.077, 0.091, 0.092, 0.11, 0.14], 7, 1);
  }
}

function fireSpirit(b: Sculpt) {
  b.loft(magma, [
    [0.61, 0.14, 0.12],
    [0.92, 0.33, 0.23],
    [1.22, 0.47, 0.29],
    [1.36, 0.32, 0.19],
  ]);
  b.loft(
    slag,
    [
      [0.56, 0.075, 0.09],
      [0.71, 0.23, 0.17],
      [0.8, 0.26, 0.18],
      [0.79, 0.138, 0.152],
    ],
    12,
    0.7,
  );
  for (const s of sides) {
    b.plate(
      slag,
      [
        [0.033 * s, 1.22],
        [0.42 * s, 1.39],
        [0.49 * s, 1.21],
        [0.23 * s, 0.95],
        [0.061 * s, 0.91],
      ],
      0.03,
      0.51,
      0.04,
    );
    b.tube(
      magma,
      [
        [0.012 * s, 0.934, 0.284],
        [0.197 * s, 1.139, 0.298],
        [0.176 * s, 1.202, 0.294],
        [0.417 * s, 1.354, 0.274],
      ],
      [0.017, 0.043, 0.039, 0.006],
      6,
      1,
    );
    b.tube(
      brass,
      [
        [0, 1.012, -0.29],
        [s * 0.24, 1.11, -0.26],
        [s * 0.4, 1.315, -0.22],
      ],
      [0.056, 0.048, 0.01],
      7,
      1,
    );
    b.tube(
      ink,
      [
        [s * 0.02, 0.75, -0.16],
        [s * 0.19, 0.87, -0.19],
        [s * 0.35, 0.98, -0.05],
      ],
      [0.03, 0.098, 0.044],
      9,
      1,
    );
    b.tube(
      slag,
      [
        [s * 0.22, 1.45, -0.12],
        [s * 0.38, 1.64, 0.01],
        [s * 0.46, 1.91, 0.14],
      ],
      [0.117, 0.086, 0.004],
      10,
      2,
    );
    b.tube(
      brass,
      [
        [s * 0.26, 1.51, -0.08],
        [s * 0.35, 1.62, 0.02],
      ],
      [0.13, 0.09],
      8,
      1,
    );
    flame(b, [s * 0.18, 1.47, 0.012], 0.46, 0.125, s * 0.09);
  }
  b.orb(hot, [0, 1.058, -0.26], [0.117, 0.174, 0.095]);
}

function fireSkull(b: Sculpt, elite: boolean) {
  flame(b, [0, 1.41, 0.03], 0.79, 0.194, 0.072);
  // A dark V-shaped mask frames the white-hot split eyes.
  b.plate(
    ink,
    [
      [0, 1.19],
      [-0.278, 1.41],
      [-0.27, 1.64],
      [0, 1.524],
      [0.27, 1.64],
      [0.278, 1.41],
    ],
    -0.23,
    0.272,
    0.017,
  );
  for (const s of sides) {
    b.plate(
      hot,
      [
        [s * 0.025, 1.407],
        [s * 0.168, 1.367],
        [s * 0.267, 1.516],
      ],
      -0.374,
      0.044,
    );
    b.tube(
      magma,
      [
        [s * 0.009, 1.471, -0.367],
        [s * 0.203, 1.575, -0.329],
        [s * 0.3, 1.708, -0.065],
      ],
      [0.018, 0.041, 0.002],
      6,
      1,
    );
  }
  if (elite) b.orb(hot, [0, 1.589, -0.344], [0.066, 0.118, 0.074]);
}

function earthSpirit(b: Sculpt) {
  // Exposed seams between the offset basalt slabs reveal a jade geode.
  b.loft(
    granite,
    [
      [0.15, 0.048, 0.055],
      [0.31, 0.256, 0.195],
      [0.44, 0.32, 0.23],
    ],
    10,
    0.56,
  );
  b.loft(
    jade,
    [
      [0.36, 0.16, 0.13],
      [0.61, 0.33, 0.245],
      [1.17, 0.54, 0.39],
      [1.38, 0.35, 0.29],
    ],
    10,
    0.6,
  );
  b.loft(
    "#836653",
    [
      [0.535, 0.32, 0.245],
      [0.65, 0.413, 0.32],
      [0.769, 0.355, 0.287],
    ],
    10,
    0.67,
  );
  b.loft(
    granite,
    [
      [0.813, 0.38, 0.31],
      [1.06, 0.525, 0.408],
      [1.34, 0.544, 0.376],
      [1.41, 0.25, 0.193],
    ],
    11,
    0.58,
  );
  for (const s of sides) {
    b.tube(
      bronze,
      [
        [s * 0.035, 0.756, -0.3],
        [s * 0.3, 1.012, -0.415],
        [s * 0.48, 1.342, -0.3],
      ],
      [0.046, 0.077, 0.021],
      7,
      1,
    );
    b.tube(
      jade,
      [
        [s * 0.228, 0.842, -0.342],
        [s * 0.297, 0.917, -0.36],
        [s * 0.253, 0.99, -0.397],
        [s * 0.459, 1.152, -0.333],
      ],
      [0.008, 0.027, 0.02, 0.004],
      5,
      1,
    );
    b.tube(
      "#a4896b",
      [
        [s * 0.051, 0.822, 0.271],
        [s * 0.32, 1.11, 0.398],
        [s * 0.486, 1.328, 0.224],
      ],
      [0.04, 0.105, 0.043],
      8,
      1,
    );
    shard(b, [s * 0.254, 1.209, 0.233], 0.535, 0.154, s * 0.12);
  }
  b.plate(
    bronze,
    [
      [0, 0.666],
      [-0.221, 0.971],
      [0, 1.22],
      [0.221, 0.971],
    ],
    -0.364,
    0.169,
    0.031,
  );
  b.plate(
    ink,
    [
      [0, 0.756],
      [-0.167, 0.971],
      [0, 1.166],
      [0.167, 0.971],
    ],
    -0.442,
    0.065,
  );
  b.plate(
    jade,
    [
      [0, 0.818],
      [-0.116, 0.971],
      [0, 1.116],
      [0.116, 0.971],
    ],
    -0.483,
    0.08,
  );
  shard(b, [0, 1.113, 0.395], 0.213, 0.079, 0);
}

function earthSkull(b: Sculpt, elite: boolean) {
  b.loft(
    "#382e35",
    [
      [1.093, 0.165, 0.172, 0, -0.183],
      [1.314, 0.328, 0.318, 0, -0.175],
      [1.618, 0.35, 0.292, 0, -0.1],
    ],
    12,
    0.6,
  );
  b.loft(
    "#967555",
    [
      [1.195, 0.214, 0.205, 0, -0.284],
      [1.31, 0.278, 0.175, 0, -0.316],
    ],
    10,
    0.58,
  );
  b.loft(
    "#856955",
    [
      [1.469, 0.375, 0.327, 0, -0.145],
      [1.635, 0.356, 0.306, 0, -0.107],
      [1.722, 0.269, 0.253, 0, -0.059],
    ],
    10,
    0.52,
  );
  b.plate(
    ink,
    [
      [-0.333, 1.313],
      [-0.316, 1.512],
      [0.316, 1.512],
      [0.333, 1.313],
    ],
    -0.4,
    0.215,
  );
  for (const s of sides) {
    b.tube(
      jade,
      [
        [s * 0.064, 1.715, -0.184],
        [s * 0.145, 1.713, -0.069],
        [s * 0.069, 1.725, 0.029],
        [s * 0.17, 1.67, 0.184],
      ],
      [0.01, 0.021, 0.027, 0.014],
      6,
      1,
    );
    b.tube(
      bronze,
      [
        [0, 1.062, 0.45],
        [s * 0.224, 1.219, 0.418],
        [0, 1.404, 0.298],
      ],
      [0.033, 0.042, 0.034],
      6,
      1,
    );
    b.tube(
      jade,
      [
        [s * 0.035, 1.37, -0.504],
        [s * 0.171, 1.408, -0.501],
        [s * 0.306, 1.46, -0.476],
      ],
      [0.015, 0.064, 0.017],
      9,
      1,
    );
    b.tube(
      bronze,
      [
        [0, 1.43, -0.509],
        [s * 0.251, 1.532, -0.485],
        [s * 0.399, 1.577, -0.274],
      ],
      [0.032, 0.073, 0.018],
      8,
      1,
    );
  }
  shard(b, [0, 1.515, -0.225], elite ? 0.584 : 0.372, 0.112, 0);
}

function gauntlet(root: TransformNode, fire: boolean, s: number, elite: boolean) {
  const pauldron = new Sculpt(root, s < 0 ? "left-arm" : "right-arm");
  const shell = fire ? slag : granite,
    light = fire ? magma : jade;
  const metal = elite ? "m#ffdd7d" : fire ? brass : bronze;
  const w = fire ? 0.245 : 0.329;
  pauldron.loft(
    shell,
    [
      [-0.14, w * 0.76, w * 0.7],
      [0.11, w, w * 0.91],
      [0.24, w * 0.88, w * 0.76],
      [0.32, w * 0.48, w * 0.52],
    ],
    10,
    0.59,
  );
  for (let j = -1; j <= 1; j++) {
    const center: Point = [j * 0.092 * s, 0.192, j * 0.146];
    if (fire) flame(pauldron, center, 0.436 + 0.11 * j, 0.1, s * (0.092 + 0.048 * j));
    else shard(pauldron, center, 0.44 + 0.105 * j, 0.12, s * (0.145 + 0.035 * j));
  }
  pauldron.tube(
    metal,
    [
      [-0.174 * s, 0.032, -w * 0.78],
      [s * 0.05, -0.105, -w * 0.876],
      [s * 0.25, 0.117, -w * 0.59],
    ],
    [0.032, 0.052, 0.026],
    8,
    1,
  );
  pauldron.tube(
    light,
    [
      [s * 0.055, -0.099, 0],
      [s * 0.12, -0.264, 0.028],
      [s * 0.092, -0.44, -0.145],
    ],
    [0.078, 0.101, 0.113],
    9,
    1,
  );
  for (let i = 0; i < 3; i++) {
    const y = 0.011 + 0.071 * i;
    pauldron.tube(
      i === 1 ? metal : fire ? ink : "#92715b",
      [
        [s * 0.113, y, -w * 0.741],
        [s * w, y + 0.024, -w * 0.406],
        [s * (w + 0.163 - 0.034 * i), y + 0.187 + i * 0.048, 0.122],
      ],
      [0.053, 0.091, 0.002],
      6,
      1,
    );
    pauldron.detailOnly(() =>
      pauldron.tube(
        light,
        [
          [s * 0.011, y, -w * 0.925],
          [s * 0.14, y + 0.035, -w * 0.811],
          [s * (w + 0.13 - 0.033 * i), y + 0.207 + i * 0.038, 0.122],
        ],
        [0.005, 0.014, 0.002],
        5,
        1,
      ),
    );
  }
  const a = new Sculpt(root, s < 0 ? "left-fist" : "right-fist");
  const x = 0.119 * s;
  a.loft(
    shell,
    [
      [-0.702, w * 0.65, w * 0.73, x, -0.178],
      [-0.628, w * 0.9, w * 0.95, x, -0.147],
      [-0.461, w, w, x, -0.064],
      [-0.343, w * 0.76, w * 0.79, x, 0.013],
    ],
    10,
    0.61,
  );
  a.loft(
    metal,
    [
      [-0.497, w * 1.058, w * 1.08, x, -0.085],
      [-0.413, w, w, x, -0.052],
    ],
    10,
    0.61,
  );
  a.loft(
    light,
    [
      [-0.577, w, w * 1.028, x, -0.132],
      [-0.543, w, w * 1.049, x, -0.108],
    ],
    10,
    0.66,
  );
  for (let j = -1; j <= 1; j++) {
    const u = x + j * w * 0.5;
    a.tube(
      fire ? hot : "#998468",
      [
        [u, -0.577, -0.12 - w * 0.82],
        [u, -0.701, -0.16 - w * 0.73],
        [u - s * 0.046, -0.831, -0.36],
      ],
      [w * 0.21, w * 0.23, fire ? 0.003 : w * 0.14],
      7,
      1,
    );
  }
  for (let k = -1; k <= 1; k++) {
    const u = x + k * 0.51 * w,
      z = -0.123 - w * 0.831 + 0.033 * Math.abs(k);
    a.tube(
      fire ? slag : bronze,
      [
        [u, -0.445, z + 0.026],
        [u, -0.612, z - 0.052],
        [u, -0.713, z],
      ],
      [0.033, 0.062, 0.025],
      6,
      1,
    );
    a.tube(
      fire ? "m#ffe185" : "m#526760",
      [
        [u, -0.669, z + 0.044],
        [u + 0.034 * s, -0.841, z - 0.032],
        [u - 0.045 * s, -0.911 + 0.047 * Math.abs(k), z - 0.193],
      ],
      [0.061, 0.043, 0.001],
      6,
      1,
    );
    a.detailOnly(() =>
      a.tube(
        light,
        [
          [u, -0.547, z - 0.109],
          [u, -0.621, z - 0.118],
          [u + 0.027 * s, -0.791, z - 0.071],
        ],
        [0.005, 0.019, 0.001],
        6,
        1,
      ),
    );
  }
  const shoulder = pauldron.finish();
  return { shoulder, hinge: elbow(shoulder, a.finish(), 0.12 * s, -0.264, 0.028) };
}

function carapace(shell: Sculpt, skull: Sculpt, fire: boolean) {
  const edge = fire ? brass : bronze,
    light = fire ? hot : jade;
  const z = fire ? -0.379 : -0.521;
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.038 + i * 0.064);
      skull.tube(
        i === 1 ? edge : fire ? "#582539" : "#6c574e",
        [
          [x, 1.344, z],
          [x * 1.152, 1.27, z - 0.047],
          [x * 0.647, 1.124 + i * 0.043, z - 0.024],
        ],
        [0.032, 0.049, 0.004],
        6,
        1,
      );
      const y = 1.48 + i * 0.043;
      skull.tube(
        i === 0 ? edge : fire ? slag : "#6d594d",
        [
          [0, y, z + 0.016],
          [s * 0.14, y + 0.072, z + 0.006],
          [s * 0.226, y + 0.138, z + 0.082],
          [s * (0.372 - 0.043 * i), y + 0.248, z + 0.263],
        ],
        [0.009, 0.026, 0.034, 0.002],
        7,
        1,
      );
      const x0 = s * (fire ? 0.101 : 0.223),
        depth = fire ? -0.273 : -0.41;
      shell.tube(
        i === 1 ? edge : fire ? slag : "#765749",
        [
          [x0, 0.754 + 0.088 * i, depth + 0.093],
          [x0 + s * 0.137, 0.876 + 0.094 * i, depth + 0.02],
          [x0 + s * 0.308, 1.035 + 0.129 * i, depth + 0.083],
        ],
        [0.013, 0.046, 0.006],
        6,
        1,
      );
      const p = 0.073 * i;
      shell.detailOnly(() =>
        shell.tube(
          i === 1 ? light : edge,
          [
            [s * (0.089 + p), 0.84, 0.177],
            [s * (0.173 + p), 1.01, 0.332],
            [s * (0.269 + p), 1.336, 0.327],
          ],
          [0.003, 0.036, 0.006],
          5,
          1,
        ),
      );
    }
    skull.tube(
      ink,
      [
        [s * 0.196, 1.333, z + 0.073],
        [s * 0.287, 1.197, z + 0.17],
        [s * 0.306, 1.031, z + 0.16],
      ],
      [0.071, 0.06, 0.003],
      6,
      1,
    );
    skull.tube(
      light,
      [
        [s * 0.202, 1.321, z + 0.025],
        [s * 0.283, 1.184, z + 0.106],
        [s * 0.306, 1.031, z + 0.157],
      ],
      [0.008, 0.024, 0.002],
      6,
      1,
    );
  }
  if (!fire)
    for (let j = -1; j < 2; j++) {
      const x = j * 0.175;
      skull.tube(
        "#675049",
        [
          [x * 0.83, 1.526, -0.433],
          [x, 1.664, -0.326],
          [x, 1.741, -0.068],
        ],
        [0.061, 0.072, 0.062],
        6,
        1,
      );
      shard(skull, [x, 1.674, -0.062], j ? 0.273 : 0.38, 0.061, x * 0.31);
    }
}

// One small, immutable batch for the aura, trailing embers and launch burst.
// Its particles rise along a helix and the launch chips follow ballistic arcs.
function breath(rig: TransformNode, fire: boolean) {
  const mesh = new Mesh(rig.name + "-aura", rig.getScene());
  const corners: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < (fire ? 51 : 40); i++) {
    // Pack the sprite index inside the local bounds of the rig.
    const z = (i - 25) / 32;
    corners.push(-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z);
    const k = 4 * i;
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh.setVerticesData("position", corners);
  mesh.setIndices(indices);
  mesh.parent = rig;
  mesh.isPickable = false;
  const shader = new ShaderMaterial(
    mesh.name,
    rig.getScene(),
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 world, view, projection;
      uniform float time, birth, size, fire, charge;
      varying vec2 uv;
      varying float mode, pulse;
      void main(){
        float id=position.z*32.+25.;
        uv=position.xy;
        float seed=fract(id*.618034);
        float a=id*2.39996;
        pulse=1.;
        vec2 r;
        vec3 p;
        if(id>=40.){
          float t=fract(seed+time*(1.55+.41*seed));
          float side=mod(id,3.)-1.;
          p=vec3(side*.63+sin(time*6.+a)*.107,1.49+.32*t+.18*(1.-abs(side)),.12+.09*t);
          r=vec2(.17,.53+.14*sin(time*6.+a))*(1.-.52*t);
          mode=2.;
          pulse=sin(t*3.14159);
        }else if(id<3.){
          // Light bleeds outward from the core and the embedded shoulder stones.
          float side=id-1.;
          p=vec3(side*.632,1.05+abs(side)*.476,mix(-.51,-.366,fire));
          r=vec2(.485+charge*.126);
          mode=0.;
          pulse=(.42+.23*charge+.064*sin(time*6.+a));
        }else if(id<24.){
          float t=fract(seed+time*(.611+.2*seed+fire*.242));
          float d=.328+seed*.44+sin(t*3.14)*.26;
          float spin=a+time*1.6+t*1.2;
          p=vec3(d*cos(spin),.1+t*2.16,d*sin(spin));
          pulse=sin(t*3.14159);
          r=vec2(.044,.045+fire*.072)*pulse;
          mode=1.;
        }else{
          float t=clamp(birth,0.,1.);
          float d=(.41+seed*1.18)*t;
          p=vec3(d*cos(a),.18+(-1.4+1.4*t)+t*(6.+seed*3.)-9.*t*t,d*sin(a));
          r=vec2(.112,.188)*(1.-t);
          mode=1.;
          pulse=1.-t;
        }
        vec4 v=view*world*vec4(p,1.);
        v.xy+=position.xy*r*size;
        gl_Position=projection*v;
      }`,
      fragmentSource: `
      precision highp float;
      uniform float fire, time;
      varying vec2 uv;
      varying float mode, pulse;
      void main(){
        if(mode>1.5) {
          float v=.5+.5*uv.y;
          float width=abs(uv.x+.28*sin(uv.y*4.-time*9.));
          float edge=smoothstep(.0,.26,v)*(1.-smoothstep(.72,1.,abs(uv.x)));
          float heat=max(0.,1.-width/(1.03-v))*edge;
          gl_FragColor=vec4(1.,.165+.46*heat*(1.-v),.018,heat*pulse*(1.-v)*1.45);
          return;
        }
        vec3 tint=mix(vec3(.12,1.,.61),vec3(1.,.27,.032),fire);
        float halo=pow(max(0.,1.-length(uv)),2.);
        float diamond=1.-smoothstep(.26,1.,abs(uv.x)+abs(uv.y));
        gl_FragColor=vec4((tint+vec3(.34,.32,.045)*mode),mix(halo,diamond,mode)*pulse);
      }`,
    },
    {
      attributes: ["position"],
      uniforms: ["world", "view", "projection", "time", "birth", "size", "fire", "charge"],
      needAlphaBlending: true,
    },
  );
  shader.backFaceCulling = false;
  shader.alphaMode = Constants.ALPHA_ADD;
  shader.disableDepthWrite = true;
  shader.setFloat("fire", fire ? 1 : 0);
  mesh.material = shader;
  return { mesh, shader };
}

export function sculptElemental(root: TransformNode, fire: boolean, size: number, elite: boolean) {
  const rig = new TransformNode(root.name + (fire ? "-inferno" : "-geode"), root.getScene());
  rig.parent = root;
  rig.scaling.setAll(size);
  root.metadata.modelHeight = size * (fire ? 2.16 : 1.99);
  const sculpture = new Sculpt(rig, "shell");
  root.metadata.articulated = true;
  const skull = new Sculpt(rig, "mask");
  let funnel: Mesh | undefined;
  if (fire) {
    fireSpirit(sculpture);
    fireSkull(skull, elite);
    const strands = new Sculpt(rig, "vortex");
    vortex(strands);
    funnel = strands.finish();
  } else {
    earthSpirit(sculpture);
    earthSkull(skull, elite);
  }
  carapace(sculpture, skull, fire);
  sculpture.finish();
  const head = new TransformNode(root.name + "-neck", root.getScene());
  head.parent = rig;
  head.position.set(0, 1.381, -0.154);
  head.scaling.set(fire ? 0.895 : 0.84, 0.931, 0.944);
  const mask = skull.finish();
  mask.parent = head;
  mask.position.set(0, -1.381, 0.154);
  const arms = sides.map((s) => gauntlet(rig, fire, s, elite));
  const field = new Sculpt(rig, "debris");
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      x = 0.524 * Math.cos(a),
      z = 0.524 * Math.sin(a);
    const y = 0.32 + 0.127 * Math.sin(a * 3),
      w = 0.057 + 0.023 * Math.sin(a * 5);
    field.loft(
      fire ? (i % 2 ? magma : ink) : i % 3 ? "#887059" : jade,
      [
        [y - w * 0.97, 0.002, 0.002, x, z],
        [y, w, w, x, z],
        [y + w * 0.62, w * 0.82, w * 0.83, x, z],
        [y + w * 1.62, 0.001, 0.001, x, z],
      ],
      8,
      1.25,
    );
  }
  const stones = field.finish();
  const { mesh, shader } = breath(rig, fire);
  shader.setFloat("size", size);
  const scene = root.getScene(),
    phase = root.uniqueId * 2.4;
  const born = performance.now() / 1000;
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const beat = new Beat(root);
  let x = root.position.x,
    z = root.position.z,
    travel = 0,
    glide = 0;
  const update = scene.onBeforeRenderObservable.add(() => {
    if (root.metadata.fallen) {
      mesh.isVisible = false;
      return;
    }
    const now = performance.now() / 1000;
    const age = reduced ? 1 : Math.min(1, (now - born) / 0.8);
    const rise = 1 - (1 - age) ** 3;
    const t = now + phase,
      bob = Math.sin(t * (fire ? 3.8 : 2.8));
    const dt = Math.max(0.001, Math.min(0.08, scene.getEngine().getDeltaTime() / 1000));
    const distance = Math.min(dt * 7, Math.hypot(x - root.position.x, z - root.position.z));
    x = root.position.x;
    z = root.position.z;
    travel += distance * (fire ? 4.25 : 3.23);
    glide += (Math.min(1, distance / (dt * 2.7)) - glide) * Math.min(1, dt * 11);
    beat.update(dt);
    const { cast: charge, fire: release, strike, reach, load, side, dazed } = beat;
    const step = Math.sin(travel) * glide;
    const up = charge * (fire ? 0.196 : 0.113) - release * (fire ? 0.083 : 0.269);
    rig.position.y =
      size *
      (-2.15 * (1 - rise) +
        Math.sin(age * Math.PI) * 0.17 +
        bob * 0.064 +
        up -
        0.087 * reach -
        0.109 * dazed +
        0.032 * glide * Math.cos(2 * travel));
    rig.position.z = size * (0.091 * load - 0.068 * strike - 0.047 * release);
    rig.rotation.set(
      -0.085 * glide - 0.087 * strike - 0.118 * dazed,
      Math.sin(t * 1.82) * 0.074 + (1 - rise) * 0.97 + 0.107 * step + side * (0.463 * strike - 0.34 * load),
      -0.077 * step - 0.067 * side * reach,
    );
    head.rotation.set(
      0.16 * charge - 0.268 * release - 0.117 * reach - 0.34 * dazed + 0.058 * bob,
      -0.73 * rig.rotation.y + 0.031 * Math.sin(t * 3),
      -0.076 * step,
    );
    stones.rotation.y += dt * (fire ? 3 : -1.73) * (1 + 2 * charge + 3 * release);
    stones.position.y = -0.079 * bob + 0.216 * charge;
    const spread = 1 + 0.286 * charge + 0.483 * release + 0.075 * Math.cos(t * 2.9);
    stones.scaling.set(spread, 1, spread);
    if (funnel) {
      funnel.rotation.y -= dt * (4.97 + 4.4 * charge);
      funnel.scaling.x = funnel.scaling.z = 1 + 0.33 * charge;
    }
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        { shoulder, hinge } = arms[i];
      const sway = Math.sin(t * 3.67 + s * 1.2);
      const lead = s === side,
        punch = lead ? strike : -0.21 * strike;
      const wind = lead ? load : -0.154 * load;
      shoulder.position.set(
        s * (fire ? 0.55 : 0.666),
        1.186 + 0.057 * sway + 0.135 * charge + 0.095 * punch,
        -0.294 * punch - 0.117 * release + 0.085 * wind,
      );
      shoulder.rotation.set(
        0.095 +
          sway * 0.16 -
          0.261 * s * step +
          (fire ? 0.64 : 1.55) * charge +
          (fire ? 0.995 : 0.38) * release +
          1.15 * punch -
          0.583 * wind,
        s * (0.127 + 0.348 * punch - 0.417 * wind - 0.22 * charge),
        s * (0.084 + (fire ? 0.98 : 0.56) * charge + 0.43 * (1 - rise) + 0.354 * wind + 0.11 * release),
      );
      hinge.rotation.set(
        0.103 + 0.071 * sway + 0.541 * wind + 0.303 * charge - 0.293 * release - (lead ? 0.177 * reach : 0),
        s * 0.133,
        -s * (0.136 * charge + 0.09 * punch),
      );
    }
    shader.setFloat("birth", age).setFloat("time", t).setFloat("charge", charge);
  });
  root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(update));
}
