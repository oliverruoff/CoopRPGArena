import { Color3, Mesh, ShaderMaterial, TransformNode, VertexData } from "@babylonjs/core";
import { bindSight, exteriorSight, lightScenery, Foliage, randomSource } from "./foliage";
import { Sculpt, type Point } from "./sculpt";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
varying vec3 worldPoint;
varying vec2 p;
void main(){
  p=uv;
  worldPoint=(world*vec4(position,1.)).xyz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
uniform float time,fire,ice,element;
varying vec2 p;
${exteriorSight}
void main(){
  if (blocksView()) discard;
  float x=p.x, y=p.y;
  float t=time*(1.-fire*.52);
  float channel=sin(x*21.)+cos(x*79.);
  float curtain=.85+sin(x*27.+y*4.-t*6.)*.13;
  float streak=.5+.5*sin(x*151.+sin(y*11.+t)*.24);
  float rush=.5+.5*sin(7.*y+t*3.1+channel+streak);
  float foam=1.-smoothstep(.08,.38,y+.055*channel+.13*rush);
  float glow=pow(1.-abs(2.*x-1.),3.);
  vec3 water=mix(vec3(.06,.32,.38),vec3(.22,.74,.72),.86-.65*y+.34*rush+.18*streak);
  vec3 lava=mix(vec3(.53,.06,.02),vec3(.98,.56,.11),.38+.37*rush+.15*channel+.24*streak);
  vec3 color=mix(water+vec3(.05,.17,.26)*ice,lava,fire);
  color+=mix(vec3(.62,.85,.98),vec3(.88,.52,.13),fire)*(.58*foam+.31*glow);
  if(element==1.){
    float bolt=abs(x-.5+.071*sin(14.*y+t*3.)+.032*sin(54.*y+t*6.)+.012*channel);
    color=vec3(.11,.12,.32)*(.64+.81*rush)+vec3(.68,.81,1.)*exp(-bolt*13.)*(.9+.44*rush);
  } else if(element==2.) color=vec3(.84,.51,.19)*(.56+.37*streak+.26*rush);
  else if(element==3.) color=vec3(.41,.14,.86)*(.37+.57*rush+.39*glow);
  else if(element==4.) color=vec3(.96,.18,.06)*(.17+.37*rush+.57*step(.75,streak));
  float alpha=smoothstep(.03,.25,min(x,1.-x))*(curtain-.12+.06*channel);
  gl_FragColor=vec4(color,alpha);
}`;

// The cascades all share a single draw and the same season transition as
// the river below. The geometry is outside the playable disc.
export function aqueduct(root: TransformNode, low: boolean) {
  const scene = root.getScene(),
    rand = randomSource(10665);
  const cliffs = new Sculpt(root, "ridge");
  const temple = new Sculpt(root, "arcades");
  const f = new Foliage(root);
  const tau = Math.PI * 2;
  const radial = (angle: number, x: number, y: number, d = 31): Point => [
    Math.sin(angle) * d + Math.cos(angle) * x,
    y,
    Math.cos(angle) * d - Math.sin(angle) * x,
  ];
  const color = Color3.FromHexString;
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  const basalt = ["#263448", "#2e4657", "#435563", "#314453"];
  const bronze = "#bd8546",
    gold = "#ffda91",
    slate = "#536884";

  // Stagger the skyline, keep foreground cliffs well below the camera.
  const n = low ? 49 : 72;
  for (let i = 0; i < n; i++) {
    const a = (tau * (i + rand() * 0.32)) / n;
    const h = (Math.cos(a) > -0.39 ? 1 : 0.33) * (4 + 3.1 * Math.cos(a * 7) + rand() * 5.6);
    const d = 37.6 + rand() * 2.2;
    const breadth = (2.25 + rand() * 1.7) * (low ? 1.41 : 1);
    const ridge = [1.28, 1, 0.97, 0.78, 0.06],
      tilt = rand() - 0.5;
    const perimeter = Array.from({ length: 9 }, () => 0.83 + 0.41 * rand());
    cliffs.surface(basalt[i % 4], 5, 9, (k, j) => {
      const b = (j * tau) / 9,
        lateral = Math.sin(b) * breadth * ridge[k] * perimeter[j];
      return radial(
        a,
        lateral + tilt * k * 0.68,
        [-2, h * 0.54, h * 0.84, h, h + 0.55][k] + tilt * lateral * 0.44,
        d - Math.cos(b) * breadth * ridge[k] + k * 0.24,
      );
    });
    if (low && i % 2) continue;
    const leaf = color(i % 4 ? "#296453" : "#537646");
    const capY = h + 0.24;
    if (i % 3 !== 1) {
      f.spray(0, radial(a, 0, capY, d), breadth * 2.7, breadth * 0.86, a, 0.49, leaf);
      f.spray(3, radial(a, tilt, capY - 1.6, d - breadth * 0.76), breadth * 1.6, 4.1, a, -0.12, leaf);
    }
    if (rand() < 0.21) continue;
    // Outcroppings and small thickets grow between the columns. Keep the
    // middle of the water channel clear below each cascade.
    const delta = Math.abs(((a + tau / 16) % (tau / 8)) - tau / 16);
    if (delta < 0.084) continue;
    const ledge = 31.96 + rand() * 1.1;
    const length = 0.77 + rand() * 1.93;
    const y = rand() * 1.4 - 0.47;
    cliffs.orb("#434f60", radial(a, 0, -1.23, ledge), [length, y + 1.25, 1.3], [0.17, a, 0.36 - rand() * 0.72], 14);
    f.spray(0, radial(a, -0.08, y, ledge), 2.6 * length, 0.93 + rand() * 0.84, a, 0.46, leaf);
    f.spray(2, radial(a, 0.56, y + 0.13, ledge - 0.59), 1.72, 0.89 + rand(), a, 0.46, leaf);
    if (!low) {
      f.spray(3, radial(a, -0.35, y - 0.48, ledge - 0.84), 1.57, 1.54, a, -0.24, color("#558c49"));
      const upper = y + 0.71 + rand() * 1.16;
      cliffs.orb("#374959", radial(a, -0.55, -0.77, 34.52), [length * 1.14, upper + 0.51, 1.52], [0.08, a, 0.13], 10);
      f.spray(0, radial(a, -0.55, upper, 34.34), 2.44 * length, 3.34, a, 0.34, leaf);
    }
  }

  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      front = Math.cos(a) < -0.3;
    const y = front ? 0.34 : i % 2 ? 2.3 : 3.65;
    const broken = i % 2 !== 0 || front;
    for (const side of [-1, 1]) {
      const x = side * 2.12;
      const decorated = !broken || side > 0;
      const top = decorated ? y : y * 0.34;
      const bands = [
        [-1.8, 1.14],
        [-0.65, 1.03],
        [-0.43, 0.97],
        [-0.33, 0.81],
        [top - 0.47, 0.65],
        [top - 0.23, 0.87],
        [top, 0.88],
      ];
      temple.surface(slate, bands.length, 12, (k, j) => {
        const b = (tau * j) / 12,
          r = bands[k][1] * (j % 2 ? 0.92 : 1);
        return radial(a, x + Math.sin(b) * r, bands[k][0], 31 - Math.cos(b) * r);
      });
      for (const [b, r, hue] of [
        [-0.4, 0.93, bronze],
        [top - 0.33, 0.81, bronze],
        [top, 0.97, gold],
      ] as const) {
        temple.surface(hue, 4, 10, (k, j) => {
          const phi = (tau * j) / 10,
            width = [0.78, 1, 1, 0.78][k] * r;
          return radial(a, x + Math.sin(phi) * width, b + k * 0.052, 31 - Math.cos(phi) * width);
        });
      }
      temple.orb(slate, radial(a, x, top + 0.11), [0.97, 0.25, 0.91], [0, a, 0], 14);
      if (!front && !low) {
        for (const z of [-1, 1]) {
          const center = radial(a, x + z * 0.26, top - 0.12, 30.36);
          f.spray(3, center, 1.15, 0.84 + rand() * 0.95, a, -0.1, color("#3e7d4b"));
        }
      }
      if (!front && decorated) {
        if (!broken) {
          temple.orb("g#ffd994", radial(a, x, top + 0.58, 30.42), [0.19, 0.47, 0.23], [0, a, 0], 8);
        }
        f.spray(0, radial(a, x + 0.1, top + 0.2, 30.65), 1.92, 0.68, a, 0.57, color("#6c9e45"));
        f.spray(3, radial(a, x - 0.16, top - 0.72, 30.24), 1.32, 2.1, a, -0.12, color("#537d43"));
      }
    }
    if (front) continue;
    // Rotate each stone wedge into its radial position so the bridge
    // remains a continuous arc even at oblique camera angles.
    for (let j = 0; j < (broken ? 3 : 11); j++) {
      const left = (Math.PI * j) / 11 + 0.012,
        right = (Math.PI * (j + 1)) / 11 - 0.012;
      const keystone = j === 5;
      const depth = keystone ? 0.68 : 0.51;
      const shade = keystone ? gold : j % 2 ? "#637792" : "#475d72";
      const outer = keystone ? 2.77 : 2.55;
      const mid = (left + right) * 0.5;
      temple.surface(shade, 6, 4, (k, l) => {
        const t = l < 2 ? right : left;
        const r = l === 0 || l === 3 ? 1.7 : outer;
        const size = [0.0001, 0.89, 1, 1, 0.89, 0.0001][k];
        const cx = Math.cos(mid) * 2.12,
          cy = Math.sin(mid) * 2.12;
        return radial(
          a,
          cx + (Math.cos(t) * r - cx) * size,
          y + 0.12 + cy + (Math.sin(t) * r - cy) * size,
          31 + [-depth, -depth, -depth + 0.09, depth - 0.09, depth, depth][k],
        );
      });
    }
    if (broken) continue;
    f.spray(0, radial(a, 0, y + 2.55), 3.7, 1.1, a, 0.66, color("#5f874b"));
    f.spray(3, radial(a, 1, y + 1.55, 30.36), 1.44, 1.65, a, -0.05, color("#5c8e50"));
    const base = positions.length / 3;
    for (let row = 0; row < 5; row++) {
      const v = row / 4;
      for (let j = 0; j <= 12; j++) {
        const u = j / 12;
        positions.push(
          ...radial(
            a,
            (u - 0.5) * (5.6 - v * 1.92),
            -1.39 + v * (y + 1.36 + 1.99 * Math.sin(u * Math.PI)),
            31.45 - 1.3 * (1 - v) * (1 - v),
          ),
        );
        uvs.push(u, v);
        if (row && j) {
          const k = base + row * 13 + j;
          indices.push(k - 14, k - 1, k, k - 14, k, k - 13);
        }
      }
    }
  }

  for (const s of [cliffs, temple]) {
    const mesh = s.finish();
    lightScenery(mesh, exteriorSight);
    mesh.name = "sanctum-" + mesh.name;
    mesh.freezeWorldMatrix();
  }
  f.finish(exteriorSight);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  const falls = new Mesh("sanctum-falls", scene);
  data.applyToMesh(falls);
  falls.isPickable = false;
  falls.parent = root;
  falls.freezeWorldMatrix();
  const mat = new ShaderMaterial(
    "cascades",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "uv"],
      uniforms: ["world", "worldViewProjection", "time", "fire", "ice", "element", "fighter", "eye"],
      needAlphaBlending: true,
    },
    false,
  );
  mat.onBindObservable.add(() => bindSight(mat));
  mat.backFaceCulling = false;
  falls.material = mat;
  return mat;
}
