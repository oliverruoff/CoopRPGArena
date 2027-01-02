import { Constants, Mesh, MeshBuilder, Scene, ShaderMaterial, TransformNode, VertexBuffer } from "@babylonjs/core";
import { waveCutout } from "./arena-visibility";
import { bindSight, waveFighter } from "./foliage";
import { Sculpt, type Point } from "./sculpt";

// A volley is immutable once fired. Keep trajectories in world space even as
// the wyrm circles, the camera turns, or a reconnect skips the launch.
export type Volley = [start: number, x: number, z: number, speed: number, angles: number[]];
const { cos, sin, PI } = Math;
const sides = [-1, 1];
const black = "#241631",
  hide = "#6b1938",
  red = "#ba2737",
  mail = "m#512037";
const ivory = "m#ffdda0",
  brass = "m#d68438",
  hot = "g#ff5e0c",
  white = "g#ffeb86";

// Local -Z faces the circle's centre. The pivot at the jaws is also the
// launch origin, so the neck, spine and tail can undulate behind it.
function wyrm(root: TransformNode, low: boolean) {
  const b = new Sculpt(root, "dragon");
  const path: Point[] = [
    [0, 0.54, 0.67],
    [0, 0.8, 1.3],
    [0, 1.38, 2],
    [0, 1.5, 2.4],
    [0, 1.18, 3.3],
    [0, 1.05, 4],
    [0, 0.94, 5.1],
    [0, 1, 6],
    [0, 1.05, 7],
    [0, 0.84, 8],
    [0, 0.77, 9.3],
    [0, 1.08, 10.4],
    [0, 1.6, 11.7],
  ];
  const widths = [0.47, 0.68, 0.5, 0.56, 0.95, 1.03, 0.82, 0.7, 0.54, 0.41, 0.3, 0.2, 0.04];
  b.tube(hide, path, widths, low ? 17 : 26, 5);
  b.tube(
    "#f47c39",
    path.map(([x, y, z], i) => [x, y - widths[i] * 0.66, z]),
    widths.map((w) => w * 0.43),
    15,
    4,
  );
  // Overlapping shields and hot seams follow the spine through to the tail.
  for (let i = 1; i < path.length - 1; i++) {
    const [, y, z] = path[i],
      w = widths[i];
    b.orb(mail, [0, y + 0.34 * w, z], [w * 0.93, w * 0.79, 0.58 + w * 0.14], [-0.12, 0, 0], low ? 12 : 20);
    b.tube(
      brass,
      [
        [0, y + w * 0.89, z - 0.3],
        [0, y + w * 1.35, z],
        [0, y + w * 1.67, z + 0.46],
      ],
      [0.25 * w, 0.16 * w, 0.003],
    );
    for (const s of sides) {
      b.tube(
        hot,
        [
          [0, y + w * 1.08, z - 0.22],
          [s * w * 0.66, y + 0.9 * w, z],
          [s * w * 0.92, y + 0.34 * w, z + 0.28],
        ],
        [0.012, 0.07 * w, 0.018],
      );
      if (!low)
        b.tube(
          red,
          [
            [s * 0.56 * w, y + 0.7 * w, z - 0.29],
            [s * 0.89 * w, y + 0.45 * w, z],
            [s * 1.19 * w, y + 0.44 * w, z + 0.72],
          ],
          [w * 0.21, w * 0.23, 0.001],
        );
    }
  }
  for (const s of sides) {
    b.tube(
      hot,
      [
        [0, 1, 10.4],
        [s * 0.62, 1.4, 11.5],
        [0, 1.87, 12.5],
      ],
      [0.05, 0.17, 0.002],
    );
    b.tube(
      red,
      [
        [0, 1, 10.4],
        [s * 0.3, 1.35, 11.52],
        [0, 1.87, 12.5],
      ],
      [0.21, 0.34, 0.001],
    );
    // Folded hind legs and grasping foreclaws.
    for (const [z, y] of [
      [3.52, 1.06],
      [5.85, 0.85],
    ]) {
      const knee = z < 5 ? 0.52 : -0.25;
      b.tube(
        hide,
        [
          [s * 0.65, y, z],
          [s * 1.06, y - 0.55, z + knee],
          [s * 0.97, y - 1.24, z - knee * 0.22],
          [s * 1.16, y - 1.72, z + 0.42],
        ],
        [0.46, 0.38, 0.26, 0.23],
        13,
      );
      b.orb(brass, [s * 1.08, y - 1.34, z + 0.09], [0.31, 0.2, 0.35]);
      for (let j = -1; j <= 1; j++) {
        const x = s * 1.16 + j * 0.17;
        b.tube(
          ivory,
          [
            [x, y - 1.66, z + 0.36],
            [x + j * 0.04, y - 1.97, z + 0.24],
            [x, y - 2.03, z - 0.07],
          ],
          [0.106, 0.075, 0.002],
        );
      }
    }
  }

  b.orb(red, [0, 0.78, 1.16], [0.88, 0.75, 0.91], undefined, 25);
  b.orb(hide, [0, 0.39, 0.45], [0.63, 0.37, 0.69]);
  b.orb(black, [0, 0.01, 0.46], [0.58, 0.27, 0.68]);
  b.orb(hot, [0, 0, 0.26], [0.5, 0.24, 0.63]);
  // Tapered ridges flank the bridge of the nose. Keep each eye in shadow
  // under the swept crest, with a bright edge that survives camera zoom.
  for (const s of sides) {
    b.tube(
      brass,
      [
        [s * 0.069, 0.628, -0.042],
        [s * 0.078, 0.88, 0.439],
        [s * 0.163, 1.237, 0.842],
        [s * 0.196, 1.504, 1.41],
      ],
      [0.018, 0.067, 0.117, 0.004],
      9,
      1,
    );
    b.tube(
      black,
      [
        [s * 0.179, 1.012, 0.259],
        [s * 0.526, 1.119, 0.354],
        [s * 0.813, 1.24, 0.687],
        [s * 1.193, 1.343, 1.382],
      ],
      [0.039, 0.109, 0.126, 0.002],
      9,
      1,
    );
    for (let i = 0; i < 4; i++) {
      const y = 0.79 - 0.203 * i;
      b.tube(
        i === 1 ? brass : mail,
        [
          [s * 0.523, y, 0.421],
          [s * 0.778, y + 0.083, 0.87],
          [s * (1.17 - 0.09 * i), y + 0.128, 1.491],
        ],
        [0.035, 0.112, 0.006],
        8,
        1,
      );
      if (!low)
        b.tube(
          hot,
          [
            [s * 0.547, y + 0.066, 0.453],
            [s * 0.786, y + 0.131, 0.878],
            [s * (1.172 - 0.09 * i), y + 0.129, 1.46],
          ],
          [0.009, 0.033, 0.002],
          6,
          1,
        );
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (0.247 + i * 0.051),
        z = -0.162 + i * 0.093;
      b.tube(
        ivory,
        [
          [x, 0.223, z],
          [x, 0.063, z - 0.028],
          [x, -0.093, z + 0.029],
        ],
        [0.068, 0.048, 0.002],
        6,
        1,
      );
    }
    // Overlap the flank scales, reducing density on touch devices.
    for (let i = 2; i < (low ? 7 : 10); i++) {
      const [, y, z] = path[i],
        w = widths[i];
      for (let j = 0; j < (low ? 1 : 3); j++) {
        const a = 0.437 + j * 0.56;
        b.tube(
          j === 1 ? brass : mail,
          [
            [s * w * 0.84 * cos(a), y - w * 0.831 * sin(a), z - 0.18],
            [s * w * 1.09 * cos(a), y - w * 0.974 * sin(a), z + 0.23],
            [s * w * 1.13 * cos(a), y - w * 1.084 * sin(a), z + 0.642],
          ],
          [w * 0.071, w * 0.131, 0.002],
          7,
          1,
        );
      }
    }
  }
  for (const s of sides) {
    b.tube(
      black,
      [
        [s * 0.48, 0.6, 0.81],
        [s * 0.43, 0.46, 0.39],
        [s * 0.29, 0.49, -0.13],
      ],
      [0.25, 0.25, 0.16],
    );
    b.orb(brass, [s * 0.25, 0.54, -0.055], [0.14, 0.135, 0.18]);
    b.orb(black, [s * 0.25, 0.57, -0.135], [0.08, 0.116, 0.14]);
    b.orb(black, [s * 0.47, 0.86, 0.54], [0.31, 0.23, 0.26]);
    b.orb(white, [s * 0.51, 0.88, 0.435], [0.26, 0.077, 0.235], [0, 0, s * 0.394]);
    b.tube(
      mail,
      [
        [s * 0.12, 0.91, 0.38],
        [s * 0.65, 1.18, 0.61],
        [s * 1.03, 1.45, 1.34],
      ],
      [0.11, 0.22, 0.006],
    );
    b.tube(
      ivory,
      [
        [s * 0.51, 1.16, 1.14],
        [s * 0.92, 1.68, 1.47],
        [s * 1.08, 1.9, 2.05],
        [s * 0.83, 2.3, 2.77],
      ],
      [0.3, 0.23, 0.13, 0.001],
      15,
      4,
    );
    b.tube(
      brass,
      [
        [s * 0.47, 1.09, 1.15],
        [s * 0.69, 1.44, 1.34],
        [s * 0.83, 1.54, 1.41],
      ],
      [0.35, 0.33, 0.28],
      15,
    );
    for (let j = 0; j < 3; j++) {
      const h = 1.04 - j * 0.3;
      b.tube(
        j === 1 ? mail : red,
        [
          [s * 0.62, h, 0.71],
          [s * 0.97, h + 0.14, 1.33],
          [s * (1.46 - j * 0.15), h + 0.46, 2],
        ],
        [0.24, 0.28, 0.006],
      );
      b.tube(
        ivory,
        [
          [s * (0.45 + j * 0.045), 0.28, j * 0.29],
          [s * (0.46 + j * 0.045), -0.15 + j * 0.06, j * 0.29 - 0.07],
        ],
        [0.11, 0.004],
      );
    }
  }
  b.tube(
    brass,
    [
      [0, 0.79, 0.25],
      [0, 1.39, 0.86],
      [0, 1.69, 1.16],
      [0, 1.9, 1.74],
    ],
    [0.03, 0.25, 0.22, 0.001],
  );
  b.orb(white, [0, 1.38, 0.73], [0.11, 0.19, 0.1], [-0.68, 0, 0]);
  return b.finish();
}

// The lower mandible has its own deformation group and pivots from
// the hinge behind the mouth. The projectile origin stays at local zero.
function jaw(root: TransformNode) {
  const bone = new Sculpt(root, "jaw");
  bone.loft(
    hide,
    [
      [-0.567, 0.262, 0.376, 0, 0.554],
      [-0.378, 0.539, 0.691, 0, 0.479],
      [-0.208, 0.55, 0.703, 0, 0.473],
      [-0.161, 0.466, 0.64, 0, 0.478],
    ],
    14,
    0.821,
  );
  bone.orb(hot, [0, -0.179, 0.413], [0.387, 0.092, 0.571]);
  for (const s of sides) {
    bone.tube(
      mail,
      [
        [0, -0.242, -0.226],
        [s * 0.461, -0.356, 0.132],
        [s * 0.584, -0.243, 0.684],
        [s * 0.68, 0.075, 1.145],
      ],
      [0.067, 0.164, 0.122, 0.009],
      9,
      1,
    );
    bone.tube(
      brass,
      [
        [0, -0.422, -0.158],
        [s * 0.349, -0.471, 0.164],
        [s * 0.686, -0.59, 0.861],
      ],
      [0.025, 0.064, 0.003],
      7,
      1,
    );
    for (let i = 0; i < 5; i++) {
      const x = s * (0.316 + i * 0.032),
        z = 0.045 + i * 0.143;
      bone.tube(
        ivory,
        [
          [x, -0.236, z],
          [x * 1.16, -0.121, z - 0.031],
          [x * 1.21, 0.025 + i * 0.027, z + 0.093],
        ],
        [0.063, 0.049, 0.004],
        7,
        1,
      );
    }
  }
  return bone.finish();
}

// Each membrane is a scalloped sail between two fingers of the wing. A
// narrow return surface closes the edge without a stretched triangle seam.
function wings(root: TransformNode, low: boolean) {
  const b = new Sculpt(root, "wings");
  const n = low ? 6 : 12;
  for (const s of sides) {
    const hand: Point = [s * 4.12, 2.96, 2.24];
    const tips: Point[] = [
      [s * 9.72, 1.13, 3.75],
      [s * 8.46, 0.76, 6.45],
      [s * 6.37, 0.68, 7.63],
      [s * 4.18, 0.98, 8.05],
      [s * 2.35, 0.88, 7.33],
      [s * 0.35, 1.1, 5.78],
      [s * 0.56, 1.42, 3.34],
    ];
    for (let i = 0; i < tips.length; i++) {
      const end = tips[i],
        next = tips[i + 1] ?? end;
      const point = (r: number, f: number): Point => {
        const arc = sin(f * PI);
        const t = r * (1 - arc * (i === 5 ? 0 : 0.125));
        return [
          hand[0] + t * (end[0] - hand[0] + f * (next[0] - end[0])),
          hand[1] + t * (end[1] - hand[1] + f * (next[1] - end[1])) + sin(t * PI) * (0.39 + 0.41 * arc),
          hand[2] + t * (end[2] - hand[2] + f * (next[2] - end[2])),
        ];
      };
      if (i + 1 < tips.length) {
        b.surface("#bc2334", n + 1, n * 2, (j, k) => {
          const p = point(j / n, k > n ? 2 - k / n : k / n);
          if (k > n) p[1] -= 0.028;
          return p;
        });
        if (i < 5) {
          b.tube(
            hot,
            Array.from({ length: n + 1 }, (_, k) => point(1, k / n)),
            0.044,
            6,
            1,
          );
          if (!low)
            for (const f of [0.28, 0.5, 0.72]) {
              b.tube(
                "#ec593a",
                Array.from({ length: n }, (_, k) => point(0.26 + (0.67 * k) / n, f)),
                0.017,
                6,
                1,
              );
            }
        }
      }
      const finger = [hand, ...[0.25, 0.5, 0.75, 1, 1.065].map((t) => point(t, 0))];
      b.tube(
        black,
        finger,
        i === 0 ? [0.33, 0.24, 0.19, 0.14, 0.08, 0.001] : [0.19, 0.14, 0.11, 0.08, 0.055, 0.001],
        10,
        3,
      );
      if (i < 5) b.tube(ivory, [finger[3], finger[4], finger[5]], [0.015, 0.084, 0.002]);
    }
    b.tube(mail, [[s * 0.58, 1.24, 3.56], [s * 2.28, 1.95, 3.48], hand], [0.54, 0.35, 0.3], 16, 4);
    b.tube(brass, [[s * 0.75, 1.52, 3.18], [s * 2.36, 2.16, 3.15], hand], [0.21, 0.11, 0.19], 11, 4);
    b.tube(ivory, [hand, [s * 4.05, 3.54, 2.04], [s * 4.36, 3.91, 1.91]], [0.27, 0.15, 0.001], 12);
    for (let i = 0; i < 5; i++) {
      const f = i * 0.16 + 0.12,
        x = 0.65 + 3.45 * f,
        y = 1.38 + 1.57 * f,
        z = 3.41 - 1.11 * f;
      b.tube(
        i % 2 ? brass : mail,
        [
          [s * x, y, z],
          [s * (x + 0.086), y + 0.36, z - 0.067],
          [s * (x + 0.275), y + 0.693, z + 0.319],
        ],
        [0.136, 0.122, 0.002],
        7,
        1,
      );
    }
    b.orb(brass, hand, [0.44, 0.37, 0.39]);
    b.orb(white, [hand[0], 3.06, 2.01], [0.21, 0.26, 0.22]);
  }
  return b.finish();
}

const skin = {
  vertexSource: `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
uniform mat4 world,worldViewProjection;
uniform float time,wing,burst;
varying vec3 worldPoint,N,p;
varying vec4 C;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main() {
  vec3 q=position, n=normal;
  p=q;
  C=color;
  if(wing>.5){
    float side=sign(q.x), span=abs(q.x);
    float beat=4.2*time-.18*(q.z-2.2);
    // The loaded downstroke is shorter than the folding recovery.
    beat+=.263*sin(beat-1.571);
    // Downstroke starts at the shoulder. The wrist follows a fraction later.
    mat2 shoulder=turn(side*(.341*sin(beat)+.099)*smoothstep(.58,2.1,span));
    mat2 wrist=turn(side*(.392*sin(beat-1.36)+.16)*smoothstep(3.9,6.1,span));
    vec2 h=vec2(4.12*side,2.96), pivot=vec2(.65*side,1.3);
    q.xy=h+wrist*(q.xy-h);
    q.xy=pivot+shoulder*(q.xy-pivot);
    q.z+=smoothstep(1.,8.,span)*(.94*cos(beat)+.12*sin(beat*2.));
    q.y+=.21*sin(time*4.2+.65*p.z)*(1.-smoothstep(.6,3.,span));
    n.xy=shoulder*wrist*n.xy;
  } else {
    float tail=max(0.,q.z-5.);
    q.x+=tail*(.30*sin(time*2.7-tail*.71)-.22);
    q.y+=tail*.15*cos(time*2.7-tail*.82);
    if(wing<-.5){
      mat2 hinge=turn(-.074-.437*burst-.041*sin(5.2*time));
      vec2 pivot=vec2(.054,1.071);
      q.yz=pivot+hinge*(q.yz-pivot);
      n.yz=hinge*n.yz;
    } else {
      // Forelimbs draw in as the wings recover. The hind pair trails with
      // a short delay, then braces during the exhalation.
      float leg=smoothstep(2.58,3.05,p.z)*(1.-smoothstep(6.78,7.39,p.z));
      leg*=1.-smoothstep(-.06,.899,p.y);
      float front=1.-smoothstep(4.55,5.08,p.z);
      float flex=.168*cos(time*4.2+front*1.08+sign(p.x)*.46)+.119*burst;
      vec2 knee=vec2(.594,mix(5.85,3.52,front));
      mat2 bend=turn(flex*leg);
      q.yz=knee+bend*(q.yz-knee);
      n.yz=bend*n.yz;
    }
    q.y+=.21*sin(time*4.2+.65*q.z)*smoothstep(0.,2.8,q.z);
    float throat=1.-smoothstep(.15,2.52,p.z);
    q.y+=.167*burst*throat;
    q.z+=.199*burst*throat;
  }
  worldPoint=(world*vec4(q,1.)).xyz;
  N=mat3(world)*n;
  gl_Position=worldViewProjection*vec4(q,1.);
}`,
  fragmentSource: `
precision highp float;
varying vec3 worldPoint,N,p;
varying vec4 C;
uniform vec3 fighter,eye;
uniform float time,wing,burst;
${waveCutout}
void main(){
  if (coversFighter(worldPoint,eye,fighter,2.65,6.)) discard;
  vec3 V=normalize(eye-worldPoint);
  vec3 n=normalize(N);
  if(dot(n,V)<0.) n=-n;
  vec3 light=normalize(vec3(-.6,.9,-.5));
  float rim=pow(1.-clamp(dot(n,V),0.,1.),2.5);
  float spec=max(0.,dot(n,normalize(light+V)));
  float sheen=smoothstep(-.32,.81,dot(light,n));
  float fury=smoothstep(16.,51.,time);
  vec3 warm=vec3(1.,.51,.22), fire=vec3(1.,.175,.025);
  vec3 c=C.rgb*(vec3(.39,.42,.59)+vec3(.79,.72,.56)*sheen);
  c+=mix(vec3(.25,.36,.78),warm,smoothstep(-.6,.5,n.x))*rim*.58;
  if(C.a>.5 && C.a<1.5){
    c+=pow(spec,29.)*vec3(.98,.85,.58)+rim*.12;
    c+=.55*C.rgb*smoothstep(.64,.99,cos(reflect(-V,n).y*8.));
  } else if(C.a>1.5){
    c=C.rgb*1.14+warm*(.18+.16*sin(4.*p.z-time*5.));
    c+=warm*fury*.38;
  } else if(wing>.5 && C.r>.5){
    vec2 d=vec2(abs(p.x)-4.12,p.z-2.24);
    float r=length(d),a=atan(d.y,d.x+.0001);
    float silk=sin(a*97.+1.2*sin(23.*a+r*2.))+.55*cos(157.*a-r*4.);
    float vein=pow(.5+.5*cos(r*4.-time*4.2+sin(25.*a)+.6*silk),6.);
    float glow=smoothstep(.6,5.5,r);
    c=mix(vec3(.145,.055,.193),c,.18+.66*glow);
    c+=fire*(.12+.55*glow+.065*silk+vein*.12)+pow(spec,14.)*.075;
    c+=warm*fury*glow*(.36+vein*.61+.1*silk);
  } else c+=pow(spec,14.)*.14;
  c+=fire*(.55+burst)*max(0.,1.-length(p)/1.84);
  gl_FragColor=vec4(c,1.);
}`,
};

function skinMaterial(mesh: Mesh, wing: boolean | -1) {
  // Sculpt batches the surfaces. Replace its standard rigid character paint
  // with the skin deformation and the same sight window used by foliage.
  mesh.material!.dispose();
  const mat = new ShaderMaterial(mesh.name, mesh.getScene(), skin, {
    attributes: ["position", "normal", "color"],
    uniforms: ["world", "worldViewProjection", "time", "wing", "burst", "fighter", "eye"],
  });
  mesh.material = mat;
  mat.backFaceCulling = false;
  mat.setFloat("wing", +wing);
  mat.onBindObservable.add(() => bindSight(mat));
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  return mat;
}

function shadow(root: TransformNode) {
  const mesh = MeshBuilder.CreateGround("skyfire-shadow", { width: 24, height: 22 }, root.getScene());
  mesh.parent = root;
  mesh.position.set(0, 0.018, 4);
  mesh.alphaIndex = -1;
  mesh.isPickable = false;
  const mat = new ShaderMaterial(
    mesh.name,
    mesh.getScene(),
    {
      vertexSource: `attribute vec3 position; varying vec2 p;
      uniform mat4 worldViewProjection;
      void main(){p=position.xz;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `
      precision mediump float;
      varying vec2 p;
      uniform float time, fade, burst, yaw;
      void main() {
        vec2 jaws=p+vec2(0.,4.);
        vec2 spine=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*jaws;
        vec2 q=vec2(abs(spine.x),spine.y-4.);
        q.x*=1.1-.08*cos(time*8.4);
        q.y+=sin(q.x*.64)*.9;
        float wing=length(q*vec2(.10,.33));
        float tail=max(0.,spine.y-5.);
        spine.x-=tail*(.30*sin(time*2.7-tail*.71)-.22);
        float body=length(vec2(spine.x,spine.y-5.8)*vec2(.55,.14));
        float a=1.-smoothstep(.45,1.16,min(wing,body));
        float glow=pow(max(0.,1.-length(jaws)*.16),2.)*(.46+.42*burst);
        vec3 tint=mix(vec3(.036,.012,.046),vec3(1.,.31,.069),smoothstep(.0,.32,glow));
        gl_FragColor=vec4(tint,max(.44*a,glow)*fade);
      }`,
    },
    {
      attributes: ["position"],
      uniforms: ["worldViewProjection", "time", "fade", "yaw", "burst"],
      needAlphaBlending: true,
    },
  );
  mat.disableDepthWrite = true;
  mesh.material = mat;
  return mat;
}

// Mirror the contact geometry in server/app/wave_events.py. These are
// distances from the centre of the avatar's feet, independent of zoom.
const boltGeometry = `const float arming=.65, hitRadius=.68;`;
const bolts = {
  vertexSource: `
precision highp float;
attribute vec3 position;
attribute vec4 origin;
attribute vec2 velocity;
uniform mat4 view,projection;
uniform vec3 fighter;
varying vec2 p, gap;
varying float layer,age,seed;
${boltGeometry}
void main(){
  layer=position.z;
  age=origin.w;
  seed=velocity.x*3.+velocity.y;
  vec2 heading=velocity/max(length(velocity),.001);
  p=position.xy;
  vec4 point;
  if(layer<.5){
    // Before the drop, mark where the bolt will first become dangerous.
    vec2 g=origin.xy+velocity*max(arming,age)+p;
    point=view*vec4(g.x,.052,g.y,1.);
    p=vec2(dot(p,heading),dot(p,vec2(-heading.y,heading.x)));
  } else if(layer<1.5){
    vec2 g=origin.xy+velocity*age;
    float t=clamp(age/arming,0.,1.);
    float y=mix(origin.z,.49,t*t);
    point=view*vec4(g.x,y,g.y,1.);
    vec2 dir=(view*vec4(velocity.x,t<1. ? -2.*(origin.z-.49)*t/arming : 0.,velocity.y,0.)).xy;
    dir=normalize(dir+vec2(.0001));
    p.x=p.x*1.65-.57;
    point.xy+=p.x*dir+p.y*vec2(-dir.y,dir.x);
  } else {
    point=view*vec4(origin.x,origin.z,origin.y,1.);
    point.xy+=p*(1.9+age*.97);
  }
  // Fade the high part of a crossing volley over the hero. Floor
  // telegraphs and armed shots always retain their full contrast.
  vec4 actor=view*vec4(fighter,1.);
  gap=fighter.y<0. ? vec2(10.) : actor.xy-point.xy*actor.z/max(.01,point.z);
  gl_Position=projection*point;
}`,
  fragmentSource: `
precision highp float;
varying vec2 p, gap;
varying float layer,age,seed;
uniform float time;
${boltGeometry}
void main() {
  float r=length(p);
  vec3 flame=vec3(1.,.125,.012),amber=vec3(1.,.66,.08);
  if(layer<.5){
    float ring=abs(r-hitRadius);
    float stroke=1.-smoothstep(.032,.077,ring);
    float shade=1.-smoothstep(.06,.14,ring);
    if(age<arming){
      float a=atan(p.y,p.x+.0001);
      float dashes=step(.0,sin(a*8.+age*6.));
      float target=1.-smoothstep(.01,.08,abs(r-hitRadius*(1.-age/arming)));
      float alpha=max(shade*dashes,.22+.38*target);
      gl_FragColor=vec4(mix(vec3(.48,.04,.015),vec3(1.,.8,.29),max(stroke*dashes,target)),
        alpha*(1.-smoothstep(.74,.87,r)));
    } else {
      vec3 rim=mix(flame,amber,smoothstep(.35,hitRadius,p.x));
      gl_FragColor=vec4(mix(vec3(.3,.012,.03),rim,stroke),
        .92*(1.-smoothstep(hitRadius,hitRadius+.14,r))*(.32+.68*shade));
    }
  } else if(layer<1.5) {
    float wave=sin(p.x*8.+time*26.+seed)+.43*sin(p.x*19.+time*41.-seed);
    float across=abs(p.y+.062*wave);
    float behind=smoothstep(-2.2,-.12,p.x)*(1.-smoothstep(-.2,.22,p.x));
    float tongue=behind*(1.-smoothstep(.035,.11+.27*behind+.065*wave,across));
    float heat=max(.67*tongue,1.-smoothstep(.09,.43,r));
    float sparks=step(.94,sin(17.*p.x+time*19.+seed))*behind*
      (1.-smoothstep(.02,.076,abs(p.y-.3*wave)));
    vec3 col=mix(vec3(.96,.025,.002),amber,smoothstep(.16,.76,heat));
    col=mix(col,vec3(1.,1.,.81),smoothstep(.61,.96,heat));
    float glow=pow(max(0.,1.-r),2.);
    float alpha=max(.8*glow,smoothstep(.0,.54,heat));
    float focus=mix(.08,.54,smoothstep(.8,1.85,length(gap)));
    gl_FragColor=vec4(col+amber*sparks,max(sparks,alpha)*mix(focus,1.,smoothstep(.38,arming,age)));
  } else {
    float star=pow(max(0.,1.-abs(p.y)),19.)*pow(max(0.,1.-abs(p.x)),2.);
    float rays=sin(atan(p.y,p.x+.0001)*13.+time*3.);
    float flare=pow(max(0.,1.-r),3.)*(1.46+age+.53*rays)+star*.57;
    gl_FragColor=vec4(mix(flame,vec3(1.,1.,.78),smoothstep(.56,1.53,flare)),min(.97,flare)*smoothstep(.8,1.85,length(gap)));
  }
}`,
};

function projectiles(root: TransformNode) {
  // One streamed mesh for both the fireballs and their floor rings. Draw
  // floor stamps first so dense crosses never paint over an incoming core.
  const scene = root.getScene(),
    mesh = new Mesh("skyfire-bolts", scene);
  const maxShots = 256,
    quads = maxShots * 2 + 1;
  const corners = new Float32Array(quads * 12),
    indices = new Uint16Array(quads * 6);
  const origins = new Float32Array(quads * 16),
    velocities = new Float32Array(quads * 8);
  for (let i = 0; i < quads; i++) {
    const j = i * 4,
      layer = i === maxShots ? 2 : i < maxShots ? 0 : 1;
    corners.set([-1, -1, layer, 1, -1, layer, 1, 1, layer, -1, 1, layer], i * 12);
    indices.set([j, j + 1, j + 2, j, j + 2, j + 3], i * 6);
  }
  mesh.parent = root;
  mesh.setVerticesData(VertexBuffer.PositionKind, corners);
  mesh.setVerticesData("origin", origins, true, 4);
  mesh.setVerticesData("velocity", velocities, true, 2);
  mesh.setIndices(indices);
  mesh.subMeshes[0].setBoundingInfo(mesh.getBoundingInfo());
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const mat = new ShaderMaterial(mesh.name, scene, bolts, {
    attributes: ["position", "origin", "velocity"],
    uniforms: ["view", "projection", "time", "fighter"],
    needAlphaBlending: true,
  });
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  // A low camera can put a wing or part of the hero between the lens and a shot.
  mat.depthFunction = Constants.ALWAYS;
  mat.setVector3("fighter", waveFighter);
  mesh.material = mat;
  const quad = (i: number, x: number, z: number, y: number, age: number, dx: number, dz: number) => {
    for (let j = i * 4; j < i * 4 + 4; j++) {
      origins[4 * j] = x;
      origins[4 * j + 1] = z;
      origins[4 * j + 2] = y;
      origins[4 * j + 3] = age;
      velocities[2 * j] = dx;
      velocities[2 * j + 1] = dz;
    }
  };
  return (time: number, volleys: Volley[], rootX: number, rootZ: number, y: number, burst: number) => {
    let count = 0;
    for (const [start, x, z, speed, angles] of volleys) {
      const age = time - start;
      if (age < 0 || age * speed > 37) continue;
      const height = mouthHeight(start);
      for (const angle of angles) {
        const dx = cos(angle) * speed,
          dz = sin(angle) * speed;
        if ((x + dx * age) ** 2 + (z + dz * age) ** 2 > 28 ** 2 || count === maxShots) continue;
        // Grow the two batches outwards from the muzzle flash. The live
        // range stays contiguous even when only a few shots remain.
        quad(maxShots - count - 1, x, z, height, age, dx, dz);
        quad(maxShots + count + 1, x, z, height, age, dx, dz);
        count++;
      }
    }
    quad(maxShots, rootX, rootZ, y, burst, 0, 0);
    const first = maxShots - count,
      end = maxShots + count + 1;
    mesh.subMeshes[0].indexStart = first * 6;
    mesh.subMeshes[0].indexCount = (end - first) * 6;
    mesh.getVertexBuffer("origin")!.updateDirectly(origins.subarray(first * 16, end * 16), first * 16);
    mesh.getVertexBuffer("velocity")!.updateDirectly(velocities.subarray(first * 8, end * 8), first * 8);
    mat.setFloat("time", time);
  };
}

const arrival = (time: number) => Math.max(0, 1 - time / 1.3) ** 2;
const departure = (time: number) => Math.max(0, (time - 59.15) / 0.85) ** 2;
const mouthHeight = (time: number) =>
  3.96 + 0.32 * sin(4.2 * time - 0.85) + 0.31 * sin(time * 1.7) + 13 * arrival(time) + 24 * departure(time);

export function createSkyfire(scene: Scene, low: boolean) {
  const root = new TransformNode("skyfire-event", scene);
  const orbit = new TransformNode("skyfire-orbit", scene);
  const body = new TransformNode("skyfire", scene);
  orbit.parent = root;
  body.parent = orbit;
  const armor = skinMaterial(wyrm(body, low), false);
  const sails = skinMaterial(wings(body, low), true);
  const mandible = skinMaterial(jaw(body), -1);
  const shade = shadow(orbit);
  const draw = projectiles(root);
  return {
    update(elapsed: number, volleys: Volley[]) {
      const a = PI / 2 + elapsed * 0.36;
      const y = mouthHeight(elapsed);
      const swoop = arrival(elapsed),
        exit = departure(elapsed);
      const radius = 9 + swoop * 15 + exit * 16;
      const x = radius * cos(a),
        z = radius * sin(a);
      let burst = 0,
        recoil = 0;
      for (const [start] of volleys) {
        const phase = (elapsed - start) * 3.76;
        if (phase < 0 || phase > 1) continue;
        burst = Math.max(burst, 1 - phase * phase * (3 - 2 * phase));
        recoil = Math.max(recoil, sin(phase * PI) ** 2);
      }
      orbit.position.set(x, 0, z);
      orbit.rotation.y = PI / 2 - a;
      body.position.y = y;
      body.rotation.set(
        -swoop * 0.4 + exit * 0.65 + 0.045 * recoil + 0.031 * sin(elapsed * 4.2 - 0.81),
        0.22 + 0.09 * cos(elapsed * 1.5),
        -0.057 + 0.103 * sin(elapsed * 1.7),
      );
      armor.setFloat("time", elapsed).setFloat("burst", burst);
      mandible.setFloat("time", elapsed).setFloat("burst", burst);
      sails.setFloat("time", elapsed).setFloat("burst", burst);
      shade
        .setFloat("time", elapsed)
        .setFloat("fade", 1 - Math.min(1, swoop + exit))
        .setFloat("yaw", body.rotation.y)
        .setFloat("burst", burst);
      draw(elapsed, volleys, x, z, y, burst);
    },
    dispose() {
      root.dispose(false, true);
    },
  };
}
