import { Constants, Mesh, ShaderMaterial, type TransformNode, VertexBuffer } from "@babylonjs/core";
import type { Danger } from "./danger";
import { mobileGraphics } from "./settings";

// The warning owns the hit radius and clock. The ribbons and rising sparks
// share one additive mesh, with only the cast progress changing each frame.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 drift;
uniform mat4 worldView, worldViewProjection;
uniform float progress, speed;
varying vec4 light;
void main() {
  float t = progress * speed;
  float wind = t * (7.4 + 2.8 * progress);
  float open = smoothstep(0., .072, progress) * (1. - smoothstep(.915, 1., progress));
  float flare = smoothstep(.58, .92, progress);
  vec3 p = position;
  light = color;
  if (drift.y > 0.) {
    float age = fract(drift.x + drift.y * t);
    p.y += age * (4.34 + 1.06 * sin(drift.x * 17.));
    p.xz *= .86 + .15 * age;
    wind = wind * .55 + 1.28 * age;
    light.a *= smoothstep(0., .18, age) * (1. - smoothstep(.58, 1., age));
  } else {
    float wave = sin(15. * drift.x - 19. * t);
    p.y += .147 * wave;
    p.xz *= 1. + .033 * wave;
    if (drift.y < 0.) {
      float tongue = .56 + .44 * sin(41. * drift.x - 26. * t);
      p.y -= drift.y * (.58 + tongue);
      p.xz *= 1. - drift.y * .062 * tongue;
    }
    light.a *= .82 + .18 * wave;
  }
  p.xz = mat2(cos(wind), sin(wind), -sin(wind), cos(wind)) * p.xz;
  p.y = .13 + max(0., p.y) * open * (1. + .13 * flare);
  light.a *= open * (.78 + .22 * flare);
  // Fade the near arc where it would cross the hero from this camera angle.
  vec2 offset = (worldView * vec4(p - vec3(0., 1., 0.), 0.)).xy;
  light.a *= smoothstep(.88, 1.74, length(offset));
  gl_Position = worldViewProjection * vec4(p, 1.);
}`;

const fragmentSource = `
precision highp float;
varying vec4 light;
void main() { gl_FragColor = light; }`;

export function attachRaidTornado(root: TransformNode, zone: Danger): void {
  const scene = root.getScene();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = mobileGraphics || calm;
  const positions: number[] = [], colors: number[] = [], drift: number[] = [], indices: number[] = [];
  function point(a: number, r: number, y: number, shade: number, alpha: number, phase: number, lift = 0) {
    positions.push(Math.sin(a) * r * zone.radius, y, Math.cos(a) * r * zone.radius);
    if (zone.abilityId === "boss_spire_silk") colors.push(.55 + shade*.4, shade*.65, 1, alpha);
    else if (zone.abilityId === "boss_spire_curse") colors.push(1, shade*.3, shade*.52, alpha);
    else colors.push(1, shade, shade * shade * .61, alpha);
    drift.push(phase, lift);
    return positions.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }

  // A thin gold seam on each streamer trails off into a wider red fringe.
  const steps = small ? 23 : 38;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j <= steps; j++) {
      const u = j / steps, a = Math.PI * 2 * (i / 3 + u * .73);
      const w = Math.sin(Math.PI * u), phase = u + i * .319;
      const r = .739 + .238 * u + .034 * Math.cos(11 * phase);
      const y = .173 + u * (3.01 + .39 * i);
      const k = point(a, r - .026, y - .125 * w, .15, 0, phase);
      point(a, r, y, .91, .99 * w, phase);
      point(a, r + .014, y + .115 * w, .46, .88 * w, phase);
      const tip = .28 + .51 * Math.sin(j * 7.79 + i) ** 4;
      point(a - tip * .23, r + .021, y, .06, 0, phase, -tip * w);
      if (j) for (let edge = k; edge < k + 3; edge++) quad(edge - 4, edge - 3, edge + 1, edge);
    }
  }
  if (!calm) for (let i = 0; i < (small ? 21 : 43); i++) {
    const a = i * 2.39996, r = .889 + .088 * Math.cos(i * 3.32);
    const phase = i * .61803 % 1, lift = 1.46 + .74 * Math.sin(i * 1.923);
    const w = .024 + .009 * Math.cos(i * 1.713);
    quad(point(a - w, r, .01, .59, .96, phase, lift), point(a - .023, r, .15, .95, .95, phase, lift),
      point(a + w, r + .018, .01, .74, .94, phase, lift), point(a + .083, r, -.32, .13, 0, phase, lift));
  }

  const mesh = new Mesh(root.name + "-ash-tornado-glow", scene);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alphaIndex = 2;
  const material = new ShaderMaterial(mesh.name, scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "color", "drift"],
    uniforms: ["worldView", "worldViewProjection", "progress", "speed"],
    needAlphaBlending: true,
  });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_ADD;
  material.setFloat("speed", calm ? 0 : 1);
  mesh.material = material;
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, false, 4);
  mesh.setVerticesData("drift", drift, false, 2);
  mesh.setIndices(indices);

  const start = performance.now() / 1000, duration = Math.max(.01, zone.duration || 1);
  let progress = 0;
  const tick = scene.onBeforeRenderObservable.add(() => {
    const elapsed = performance.now() / 1000 - (root.metadata?.sampleTime ?? start);
    const left = (root.metadata?.remaining ?? zone.remaining ?? duration) - elapsed;
    progress = Math.min(1, Math.max(progress, 1 - left / duration));
    material.setFloat("progress", progress);
    if (progress === 1) mesh.dispose(false, true);
  });
  mesh.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(tick));
}
