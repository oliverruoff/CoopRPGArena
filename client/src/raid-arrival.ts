import { spireNames, spireWings, wingOf } from "./raid-campaign";
import { Color3, Constants, Mesh, ShaderMaterial, type TransformNode, VertexBuffer } from "@babylonjs/core";
import { randomStream, vaults } from "./raid-terrain-floor";
import { chamber } from "./naxx-terrain-floor";

const naxxBosses = [15956,15953,15952,15954,15936,16011,16061,16060,16062,16028,15931,15932,15928,15989,15990];

const bosses = [
  "mc_12118", "mc_11982", "mc_12259", "mc_12057", "mc_12056",
  "mc_12264", "mc_12098", "mc_11988", "mc_12018", "mc_11502",
];
const tau = Math.PI * 2;
const tint = (hex: number) => Color3.FromInts(hex >> 16, (hex >> 8) & 255, hex & 255).toLinearSpace();

// Each piece has a start, lifespan, angular travel and vertical travel.
// The descending shaft strikes first, then the facets and spirals spring
// out of the floor. All vertices stay on the GPU until the effect expires.
type Motion = [start: number, life: number, turn: number, lift: number];
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color, motion;
uniform mat4 worldViewProjection;
uniform float time;
varying vec4 light;
void main() {
  float t = clamp((time - motion.x) / motion.y, 0., 1.);
  float rise = smoothstep(0., .29, t);
  float a = motion.z * (1.55 - .55 * t) * t;
  vec3 p = position;
  p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  if (motion.w < 0.) {
    p.y -= motion.w * (1. - rise);
    p.xz *= .65 + .7 * sin(3.14159 * t);
  } else {
    p.y *= .05 + .95 * rise;
    p.y += motion.w * t * t;
    p.xz *= .7 + .3 * rise + .16 * t * t;
  }
  gl_Position = worldViewProjection * vec4(p, 1.);
  light = color;
  light.a *= smoothstep(0., .11, t) * (1. - smoothstep(.44, 1., t));
  light.a *= smoothstep(.7, 3., gl_Position.w);
}`;
const fragmentSource = `
precision highp float;
varying vec4 light;
void main() { gl_FragColor = light; }`;

/** A single, depth-tested additive draw. Keep the floor open for hazard marks. */
export function raidArrival(root: TransformNode, kind: string, size: number, lowSpec: boolean): void {
  const spire = kind.startsWith("spire_");
  const naxx = kind.startsWith("nx_");
  const room = naxx ? naxxBosses.indexOf(Number(kind.slice(3))) : (spire ? spireNames : bosses).indexOf(kind);
  if (room < 0) return;
  const scene = root.getScene(), final = kind === "mc_11502" || kind === "spire_stag" || kind === "nx_15990";
  const random = randomStream(719 + room);
  const palette = spire ? spireWings[wingOf(room + 1)] : naxx ? chamber(room + 1) : vaults[room];
  const jewel = tint(palette.jewel), flame = tint(palette.light), white = Color3.White();
  const broad = ["mc_11982", "mc_12057", "mc_12056", "mc_11988"].includes(kind);
  const radius = final ? 1.43 : broad ? 1.48 : 1.21;

  const positions: number[] = [], colors: number[] = [], motions: number[] = [], indices: number[] = [];
  function point(angle: number, r: number, y: number, c: Color3, alpha: number, motion: Motion) {
    positions.push(r * Math.sin(angle), y, r * Math.cos(angle));
    colors.push(c.r, c.g, c.b, alpha);
    motions.push(...motion);
    return positions.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }

  // Crossed planes give the lightning a fine white seam and a soft halo.
  const shaft: Motion = [0, final ? .76 : .66, .54, -3.1];
  for (const a of [0, tau / 4]) {
    for (const d of [-1, 1]) {
      const start = point(a, 0, .04, white, .72, shaft);
      const edge = point(a, .062 * d, .04, jewel, .39, shaft);
      const outer = point(a, .69 * d, .04, jewel, 0, shaft);
      const tip = point(a, 0, 5.2, jewel, .25, shaft);
      const rim = point(a, .024 * d, 5.2, jewel, .13, shaft);
      const haze = point(a, .24 * d, 5.2, jewel, 0, shaft);
      quad(start, edge, rim, tip);
      quad(edge, outer, haze, rim);
    }
  }
  // The head of the descending light splits into six falling comets.
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6, h = i % 2 ? 2.67 : 2.37;
    const motion: Motion = [.042, .53, 1.82, -2.31];
    quad(point(a, .17, h - .56, jewel, 0, motion), point(a - .11, .26, h, flame, .71, motion),
      point(a, .45, h + 1.17, jewel, 0, motion), point(a + .11, .26, h, white, .53, motion));
  }

  // Split prisms rise in uneven waves, with glowing edges and broad,
  // translucent faces. Stagger them so they never form a solid perimeter.
  const count = (lowSpec ? 9 : 15) + (final ? 6 : 0);
  for (let i = 0; i < count; i++) {
    const a = tau * (i + random() * .28) / count;
    const r = radius * (.78 + .29 * random());
    const h = (.39 + .66 * random()) * (final ? 1.34 : 1);
    const motion: Motion = [.07 + .15 * random(), .51 + .19 * random(), .12, .43 * random()];
    const c = i % 3 ? jewel : flame;
    const base = point(a, r * .79, .019, c, 0, motion);
    const left = point(a - .125, r, h * .32, c, .17, motion);
    const ridge = point(a, r + .057, h * .4, c, .62, motion);
    const right = point(a + .081, r, h * .27, c, .03, motion);
    const tip = point(a + .11, r + .18, h, white, .51, motion);
    quad(base, left, tip, ridge);
    quad(base, ridge, tip, right);
    indices.push(ridge, tip, point(a + .024, r + .057, h * .4, white, .69, motion));
  }

  // A pair of tapered ribbons climb past each other. The thin filaments
  // on the leading edge stay readable at a distance even without bloom.
  const strands = final ? 3 : 2, steps = lowSpec ? 21 : 38;
  for (let i = 0; i < strands; i++) {
    const c = i % 2 ? flame : jewel;
    const motion: Motion = [.075 + .042 * i, .81, -4.3 - .39 * i, 1.24];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, pulse = Math.sin(t * Math.PI);
      const a = tau * (i / strands + .87 * t);
      const r = radius * (1.08 - .46 * t * t + .079 * Math.sin(t * tau * 2));
      const y = .085 + (final ? 2.67 : 2.18) * t * t;
      const k = point(a, r, y, c, .74 * pulse, motion);
      point(a, r - .027 * pulse, y + .045 * pulse, white, .54 * pulse, motion);
      point(a, r + .073, y + .18 * pulse, c, 0, motion);
      if (j) {
        quad(k - 3, k - 2, k + 1, k);
        quad(k - 2, k - 1, k + 2, k + 1);
      }
    }
  }

  // Two wreaths of fire rotate in opposite directions as the final boss rises.
  if (final) for (let layer = 0; layer < 2; layer++) {
    const n = layer ? 12 : 24, y = layer ? 2.49 : 2.38;
    const motion: Motion = [.15 + layer * .08, .73, layer ? -1.32 : 1.76, 1.57];
    const c = layer ? flame : jewel;
    for (let i = 0; i < n; i++) {
      const a = tau * i / n, w = tau * .5 / n;
      const left = point(a - w, .71, y, c, .73, motion);
      const right = point(a + w, .71, y, c, .73, motion);
      const inner = point(a, .56, y - .12, c, .06, motion);
      const ray = point(a, layer ? 1.36 : .93, y + (layer ? .53 : .22), c, .02, motion);
      quad(left, inner, right, ray);
      indices.push(left, right, point(a, .74, y + .051, white, .87, motion));
    }
  }

  const embers = (lowSpec ? 19 : 42) * (final ? 2 : 1);
  for (let i = 0; i < embers; i++) {
    const a = i * 2.4, r = radius * (.7 + .61 * random()), h = random() * .95;
    const w = .017 + .029 * random(), c = i % 2 ? jewel : flame;
    const delay = .08 + .36 * random();
    const motion: Motion = [delay, (1 - delay) * (.8 + random() * .2), -.47 - random(), 1.3 + random() * 2.2];
    quad(point(a - w, r, h, c, .83, motion), point(a - .024, r, h + w * 2, white, 1, motion),
      point(a + w, r, h, c, .88, motion), point(a + .069, r, h - w * 6, c, 0, motion));
  }

  const mesh = new Mesh(root.name + "-arrival-glow", scene);
  mesh.scaling.setAll(size);
  mesh.isPickable = false;
  // Follow the boss position without inheriting its attack or facing rotations.
  mesh.parent = root.parent;
  mesh.alphaIndex = 0; // Hazard marks (1) and impacts (2) draw over the entrance.
  const material = new ShaderMaterial(mesh.name, scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "color", "motion"], uniforms: ["worldViewProjection", "time"],
    needAlphaBlending: true,
  });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_ADD;
  mesh.material = material;
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, false, 4);
  mesh.setVerticesData("motion", motions, false, 4);
  mesh.setIndices(indices);

  let time = 0;
  const tick = scene.onBeforeRenderObservable.add(() => {
    // The first frame can include the cost of constructing the entire room.
    const elapsed = scene.getEngine().getDeltaTime();
    time += (time ? elapsed : Math.min(34, elapsed)) / (final ? 1850 : 1500);
    if (time >= 1 || root.metadata?.fallen) return mesh.dispose(false, true);
    mesh.position.copyFrom(root.position);
    material.setFloat("time", time);
  });
  const cleanup = root.onDisposeObservable.addOnce(() => mesh.dispose(false, true));
  mesh.onDisposeObservable.addOnce(() => {
    scene.onBeforeRenderObservable.remove(tick);
    root.onDisposeObservable.remove(cleanup);
  });
}
