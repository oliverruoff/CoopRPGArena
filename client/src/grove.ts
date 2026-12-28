import { Color3, MeshBuilder, ShaderMaterial, TransformNode, Vector2 } from "@babylonjs/core";
import { lightScenery, Foliage, randomSource } from "./foliage";
import { Sculpt, type Point } from "./sculpt";

const tau = Math.PI * 2;
const tint = Color3.FromHexString;
const leaves = ["#75ac43", "#327957", "#307861", "#e99226", "#60aa70", "#e65036", "#7db343", "#308f7b"].map((c) =>
  tint(c),
);
const stone = "#788599",
  slate = "#4b5569",
  trim = "#d8b274",
  lit = "g#59efdf";
const rootShadow = new WeakMap<TransformNode, "ruin" | "tree">();

function ring(s: Sculpt, x: number, y: number, r: number, h: number, color: string, z = 0) {
  s.loft(
    color,
    [
      [y, r * 0.9, r * 0.9, x, z],
      [y + h * 0.19, r, r, x, z],
      [y + h * 0.82, r, r, x, z],
      [y + h, r * 0.9, r * 0.9, x, z],
    ],
    20,
  );
}

function pedestal(s: Sculpt, x: number, y: number, r: number) {
  ring(s, x, 0, r, 0.18, slate);
  ring(s, x, 0.16, r * 0.93, 0.13, stone);
  ring(s, x, 0.27, r * 0.78, 0.065, trim);
  // Fluted stone drums with dark recessed seams.
  const steps = Math.max(1, Math.round((y - 0.4) / 0.55)),
    step = (y - 0.36) / steps;
  for (let i = 0; i < steps; i++) {
    const width = r * (0.67 - (0.068 * i) / steps);
    const bottom = 0.33 + i * step;
    s.surface(i % 2 ? "#8392a5" : "#7c8897", 4, 24, (k, j) => {
      const a = (j * tau) / 24;
      const d = (j % 2 ? 0.89 : 1) * width * (k === 0 || k === 3 ? 0.94 : 1);
      return [x + Math.sin(a) * d, bottom + [0, 0.04, step - 0.04, step][k], -Math.cos(a) * d];
    });
    ring(s, x, bottom + step - 0.012, width, 0.034, slate);
  }
  ring(s, x, y - 0.045, r * 0.71, 0.095, trim);
  ring(s, x, y + 0.04, r * 0.85, 0.11, stone);
}

function ivy(f: Foliage, x: number, y: number, z: number, length: number, width: number) {
  f.spray(3, [x, y - length * 0.37, z], width, length, 0, -0.083, tint("#8eae49"), 0.68);
  f.spray(3, [x + 0.05, y - length * 0.22, z - 0.016], width * 0.7, length * 0.74, 0.28, 0.05, tint("#57904b"), 0.63);
}

function arch(s: Sculpt, f: Foliage, rand: () => number) {
  const side = rand() < 0.5 ? 1 : -1;
  for (const sign of [-1, 1]) {
    const x = 0.68 * sign,
      y = sign === side ? 1.53 : 0.89;
    pedestal(s, x, y, 0.4);
    ring(s, x, y + 0.14, 0.37, 0.11, "#abafac");
    ivy(f, x, y + 0.28, -0.35, 0.96, 0.58);
  }
  // Individually bevelled voussoirs follow a broken arch. Its two sides
  // have different heights and the missing wedge is visibly fractured.
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 8 + 0.023,
      b = ((i + 1) * Math.PI) / 8 - 0.024;
    const corner = (angle: number, r: number): [number, number] => [
      side * r * Math.cos(angle),
      1.78 + r * Math.sin(angle),
    ];
    const p = i === 4,
      r = p ? 1.09 : 0.94 + rand() * 0.05;
    s.plate(
      i % 2 === 0 ? stone : "#a5a9ae",
      [corner(a, 0.49), corner(a, r), corner(b, r), corner(b, 0.49)],
      0,
      p ? 0.53 : 0.47,
      0.04,
    );
    s.plate(trim, [corner(a, 0.57), corner(a, 0.61), corner(b, 0.61), corner(b, 0.57)], -0.239, 0.048);
  }
  const x = -side * 0.15;
  s.plate(
    trim,
    [
      [x, 2.38],
      [x + 0.13, 2.52],
      [x, 2.72],
      [x - 0.13, 2.52],
    ],
    -0.28,
    0.1,
    0.018,
  );
  s.plate(
    lit,
    [
      [x, 2.42],
      [x + 0.08, 2.52],
      [x, 2.67],
      [x - 0.08, 2.52],
    ],
    -0.33,
    0.04,
  );
  ivy(f, -side * 0.54, 2.61, -0.27, 0.85, 0.58);
  ivy(f, side * 0.62, 2.42, -0.28, 0.6, 0.51);
}

function sunDial(s: Sculpt, f: Foliage) {
  pedestal(s, 0, 0.91, 0.85);
  ring(s, 0, 1.02, 0.68, 0.14, "#c4b8a5");
  ring(s, 0, 1.15, 0.42, 0.12, slate);
  // Split astrolabe framing a suspended shard.
  for (let i = 0; i < 12; i++) {
    if (i === 5 || i === 8) continue;
    const a = (i * tau) / 12 + 0.025,
      b = ((i + 1) * tau) / 12 - 0.025;
    const corner = (angle: number, r: number): [number, number] => [Math.sin(angle) * r, 1.92 - Math.cos(angle) * r];
    s.plate(
      i % 3 === 0 ? trim : stone,
      [corner(a, 0.62), corner(a, 0.84), corner(b, 0.84), corner(b, 0.62)],
      0,
      0.29,
      0.036,
    );
    s.plate(trim, [corner(a, 0.63), corner(a, 0.67), corner(b, 0.67), corner(b, 0.63)], -0.155, 0.019);
  }
  s.loft(
    trim,
    [
      [1.32, 0.08, 0.08],
      [1.54, 0.18, 0.18],
      [1.59, 0.055, 0.055],
    ],
    12,
  );
  s.loft(
    lit,
    [
      [1.6, 0.002, 0.002],
      [1.91, 0.236, 0.21],
      [2.3, 0.002, 0.002],
    ],
    12,
  );
  s.loft(
    "#b8f5db",
    [
      [1.78, 0.008, 0.008, -0.064, -0.16],
      [1.91, 0.1, 0.047, -0.064, -0.16],
      [2.1, 0.008, 0.008, -0.064, -0.11],
    ],
    12,
  );
  ivy(f, -0.43, 1.23, -0.52, 0.98, 0.71);
  ivy(f, 0.53, 1.21, -0.49, 0.62, 0.5);
}

function shrine(s: Sculpt, f: Foliage, rand: () => number) {
  const x = rand() < 0.5 ? 0.27 : -0.27,
    y = 2.09 + rand() * 0.38;
  pedestal(s, x, y, 0.67);
  ring(s, x, y + 0.15, 0.56, 0.14, slate);
  ring(s, x, y + 0.28, 0.62, 0.09, "#b8b2ad");
  ring(s, x, y + 0.36, 0.49, 0.075, trim);
  ring(s, x, y + 0.43, 0.41, 0.13, slate);
  // A weathered brass cage around a sunstone.
  for (let j = 0; j < 5; j++) {
    const a = (tau * j) / 5;
    s.tube(
      trim,
      [
        [x + Math.cos(a) * 0.25, y + 0.53, Math.sin(a) * 0.25],
        [x + Math.cos(a) * 0.28, y + 0.77, Math.sin(a) * 0.28],
        [x + Math.cos(a) * 0.15, y + 0.97, Math.sin(a) * 0.15],
      ],
      [0.05, 0.035, 0.01],
      7,
      1,
    );
  }
  s.loft(
    "g#ffae43",
    [
      [y + 0.5, 0.14, 0.14, x],
      [y + 0.74, 0.244, 0.244, x],
      [y + 1.04, 0.002, 0.002, x],
    ],
    12,
  );
  ivy(f, x - 0.16, y + 0.43, -0.54, 1.41, 0.7);
  ivy(f, x + 0.27, y + 0.36, -0.48, 0.7, 0.41);
  pedestal(s, -x * 2.39, 0.69, 0.38);
  ring(s, -x * 2.39, 0.83, 0.3, 0.15, slate);
  ivy(f, -x * 2.39, 0.99, -0.29, 0.57, 0.6);
}

function canopy(s: Sculpt, f: Foliage, variant: number, low: boolean, rand: () => number) {
  const leaf = leaves[variant],
    bark = "#654032",
    ridge = "#945b39";
  const lean = (rand() - 0.5) * 0.8;
  const h = variant === 1 ? 3.2 : 2.44 + rand() * 0.43;
  const trunk: Point[] = [
    [0, -0.04, 0],
    [-lean * 0.12, 0.43, 0.06],
    [lean * 0.35, 0.96, -0.01],
    [lean, 1.56, 0.12],
    [lean * 0.55, h * 0.78, 0.06],
    [lean * 0.62, h, 0],
  ];
  s.tube(bark, trunk, [0.55, 0.303, 0.227, 0.157, 0.111, 0.038], 18, 3);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6 + rand() * 0.41,
      x = Math.cos(a),
      z = Math.sin(a);
    s.tube(
      i % 2 ? "#54342c" : "#704536",
      [
        [x * 0.95, 0.014, z * 0.93],
        [x * 0.5, 0.18, z * 0.43],
        [x * 0.26, 0.38, z * 0.21],
        [x * 0.13, 0.68, z * 0.14],
      ],
      [0.04, 0.145, 0.121, 0.049],
      8,
      1,
    );
    if (!low)
      s.tube(
        i % 2 ? "#482b25" : ridge,
        trunk
          .slice(0, 4)
          .map(([tx, y, tz], j): Point => [
            tx + x * [0.51, 0.274, 0.208, 0.14][j],
            y,
            tz + z * [0.51, 0.274, 0.208, 0.14][j],
          ]),
        [0.044, 0.033, 0.026, 0.008],
        7,
        2,
      );
  }

  function crown([x, y, z]: Point, spread: number, light: number, angle: number) {
    // Layer loosely interlocking fans over the ends of real branches.
    // The top cards lie almost flat, the outer sprays curl downwards.
    const n = low ? 1 : 2;
    f.spray(0, [x, y + 0.1, z], spread * 2.37, spread * 1.89, angle, 1.47, leaf.scale(light * 1.13));
    for (let i = 0; i < n; i++) {
      const a = Math.sin(angle) * 0.72 + i * 2.52,
        dx = Math.sin(a),
        dz = Math.cos(a);
      const w = spread * (1.17 + 0.54 * rand());
      const center: Point = [x + dx * spread * 0.46, y + spread * (rand() - 0.51) * 0.41, z + dz * spread * 0.46];
      f.spray(
        0,
        center,
        w,
        spread * 1.37,
        a,
        Math.sign(dz) * (0.11 + 0.28 * rand()),
        leaf.scale(light * (0.85 + rand() * 0.3) - dx * 0.068),
      );
    }
  }

  const count = variant === 1 ? 8 : 6,
    angle = rand() * tau;
  for (let i = 0; i < count; i++) {
    const a = angle + i * 2.39996,
      x = Math.cos(a),
      z = Math.sin(a),
      progress = i / count;
    const radius = (0.81 + rand() * 0.27) * (1 - progress * (variant === 1 ? 0.57 : 0.27));
    const joint = trunk[i < 4 ? 2 : 3],
      y = 1.48 + (h - 1.42) * progress + rand() * 0.28;
    const tip: Point = [x * radius + lean * 0.42, y, z * radius];
    const branch: Point = [(tip[0] + joint[0]) * 0.48, y - 0.3, (joint[2] + tip[2]) * 0.51];
    const elbow: Point = [tip[0] * 0.89, y - 0.25, tip[2] * 0.94];
    s.tube(i % 2 ? bark : "#774a34", [joint, branch, elbow, tip], [0.124, 0.095, 0.058, 0.021], 10, 2);
    if (!low)
      s.tube(
        ridge,
        [branch, [tip[0] - 0.21 * z, y - 0.128, tip[2] + 0.21 * x], [tip[0] - 0.29 * z, y, tip[2] + 0.29 * x]],
        [0.054, 0.031, 0.011],
        7,
        1,
      );
    crown(tip, 0.59 + rand() * 0.19, 0.78 + 0.22 * progress - 0.08 * x, a);
  }
  crown(trunk[5], 0.88, 1.13, angle + 0.84);
}

// Resolve all art deterministically from the server's obstacle seed. Ruins
// replace some of the circular blockers, never create invisible collisions.
export function tree(root: TransformNode, variant: number, low: boolean) {
  const seed = Number(root.name.split("_").pop()) || 0;
  const rand = randomSource(seed * 55103 + variant * 993);
  const ruined = variant === 2 || variant === 4 || variant === 7;
  const s = new Sculpt(root, ruined ? "masonry" : "boughs");
  const f = new Foliage(root);
  rootShadow.set(root, ruined ? "ruin" : "tree");
  if (variant === 2) arch(s, f, rand);
  else if (variant === 4) shrine(s, f, rand);
  else if (variant === 7) sunDial(s, f);
  else canopy(s, f, variant, low, rand);
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const a = i * 2.39996,
      x = Math.cos(a),
      z = Math.sin(a),
      r = 0.47 + rand() * 0.52;
    const size = 0.25 + rand() * 0.52;
    f.spray(
      2,
      [x * r, size * 0.41, z * r],
      size * 1.47,
      size,
      a + 0.42,
      0.21,
      tint(i % 3 ? "#8aba42" : "#346d42"),
      0.47,
    );
    if (i % 2 === 0)
      f.spray(
        0,
        [x * r * 0.72, 0.048 + i * 0.001, z * r * 0.72],
        1.45,
        1.34,
        a,
        Math.PI * 0.5,
        tint(i % 3 ? "#546737" : "#535a38"),
        0,
      );
    if (!low && i % 3 === 0) {
      f.spray(1, [x * r, 0.22, z * r], 0.54, 0.35, a, 0.77, tint(ruined ? "#d195fc" : "#ffba3d"), 0.34);
      s.orb(ruined ? stone : "#564c42", [x * r, 0.04, z * r], [0.19, 0.16, 0.14], [0.16, a, 0.66], 10);
    }
  }
  lightScenery(s.finish());
  f.finish();
}

const shadowVertex = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 p;
void main(){
  p=position.xz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const shadowFragment = `
precision highp float;
varying vec2 p;
uniform vec2 light;
void main(){
  vec2 q=p/light.x+vec2(.98,.78);
  vec2 b=q-vec2(1.43,1.02);
  float nearShade=.86*(1.-smoothstep(.15,1.37,length(q)));

  float canopy=(1.-smoothstep(.4,3.54,dot(b,b)))*.41;
  float pole=1.-smoothstep(.29,.81,length(q-clamp(dot(q,vec2(.65,.52))/.6929,0.,2.8)*vec2(.65,.52)));
  float shadow=mix(canopy,pole*.47,light.y);
  float density=nearShade+(1.-nearShade)*shadow;
  gl_FragColor=vec4(.023,.037,.086,density);
}`;
export function groundedShadows(parent: TransformNode, scale = 1) {
  const scene = parent.getScene();
  const mesh = MeshBuilder.CreateGround(parent.name + "-shadow", { width: 5.0 * scale, height: 4.65 * scale }, scene);
  const material = new ShaderMaterial(
    mesh.name,
    scene,
    { vertexSource: shadowVertex, fragmentSource: shadowFragment },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "light"],
      needAlphaBlending: true,
    },
  );
  const type = rootShadow.get(parent);
  material.setVector2("light", new Vector2(scale, type === "ruin" ? 1 : type === "tree" ? 0 : 0.45));
  mesh.position.set(0.98 * scale, 0.019, 0.78 * scale);
  mesh.parent = parent;
  mesh.material = material;
  mesh.isPickable = false;
}

export function rock(root: TransformNode, variant: number, radius: number, low: boolean) {
  const rock = new Sculpt(root, "rock-main");
  const random = randomSource((Number(root.name.split("_").pop()) || 0) * 2227 + 3201);
  // A split seam, scree and patches of moss break up the outline.
  const rockColor = ["#637080", "#7f7d7a", "#586875"];
  function slab(x: number, z: number, r: number, h: number, tone: string, offset = 0) {
    const shift = 0.54 * random() - 0.27;
    const edge = Array.from({ length: 7 }, () => 0.81 + 0.27 * random());
    rock.surface(tone, 5, 7, (i, j) => {
      const a = (tau * j) / 7;
      const d = r * [0.79, 1, 0.86, 0.61, 0.001][i] * edge[j];
      return [
        x + Math.sin(a) * d + i * 0.145 * shift,
        offset + h * [-0.04, 0.23, 0.74, 0.98, 1][i] + shift * Math.sin(a) * d,
        z - Math.cos(a) * d * 0.89,
      ];
    });
  }
  const height = [0.79, 1.08, 0.61][variant % 3];
  slab(-0.21, 0, 0.81, height, rockColor[variant % 3]);
  slab(0.48, 0.1, 0.49, height * 0.61, "#82909c");
  slab(0.24, -0.58, 0.31, height * 0.29, "#4f5c69");
  if (!low) {
    slab(-0.21, 0.06, 0.36, height * 0.16, "#669151", height * 0.87);
    for (let i = 0; i < 3; i++) slab((i - 1) * 0.52, -0.72, 0.15, 0.14, i % 2 ? "#51643c" : "#7f9a53");
  }
  const mesh = rock.finish();
  lightScenery(mesh);
  mesh.scaling.setAll(radius);
  groundedShadows(root, radius * 0.61);
}
