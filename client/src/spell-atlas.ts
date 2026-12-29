import {
  Constants,
  Mesh,
  RawTexture,
  Scene,
  ShaderMaterial,
  Texture,
  Vector3 as V,
  VertexBuffer,
} from "@babylonjs/core";

// R = tinted light, G = white-hot core, B = extinction. The texture is baked
// once, so turbulence and fine edges cost a single sample in the fragment shader.
export const enum Stamp {
  Halo,
  Spark,
  Fire,
  Smoke,
  Ice,
  Star,
  Rune,
  Wave,
  Leaf,
  Cut,
  Mist,
  Shaft,
  Ember,
  Arrow,
  Shield,
  Vortex,
}
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const seed = Float32Array.from({ length: 256 }, (_, i) => Math.sin(i * 457.13 + 7) * 0.5 + 0.5);
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const k = i + j * 37;
  return (
    (seed[k & 255] * (1 - u) + seed[(k + 1) & 255] * u) * (1 - v) +
    (seed[(k + 37) & 255] * (1 - u) + seed[(k + 38) & 255] * u) * v
  );
}
const sheets = new WeakMap<Scene, RawTexture>();
function atlas(scene: Scene) {
  const cached = sheets.get(scene);
  if(cached) return cached;
  const size = 128,
    width = size * 4,
    pixels = new Uint8Array(width * width * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / 64 - 1,
        y = (j + 0.5) / 64 - 1,
        X = Math.abs(x),
        Y = Math.abs(y);
      const r = Math.sqrt(x * x + y * y),
        angle = Math.atan2(y, x);
      const edge = clamp((0.98 - r) * 9);
      const n =
        noise(x * 3, y * 3) * 0.51 +
        noise(x * 7, y * 7) * 0.27 +
        noise(x * 16, y * 16) * 0.15 +
        noise(x * 36, y * 36) * 0.07;
      const set = (tile: Stamp, light: number, core = 0, dark = 0) => {
        const offset = 4 * ((j + (tile >> 2) * size) * width + i + (tile & 3) * size);
        pixels[offset] = 255 * clamp(light);
        pixels[offset + 1] = 255 * clamp(core);
        pixels[offset + 2] = 255 * clamp(dark);
        pixels[offset + 3] = 255;
      };
      const heat = clamp((0.57 - r + n * 0.52) * 2.5) * edge;
      const shaft = clamp(1 - X) ** 3 * clamp(1 - Y) ** 1.5;
      const mist = clamp(1 - r) * n * edge;
      const ring = (radius: number, k: number) => clamp(1 - Math.abs(r - radius) * k);
      set(Stamp.Halo, clamp(1 - r) ** 3);
      set(Stamp.Spark, shaft, shaft ** 3);
      set(Stamp.Fire, heat * (0.35 + n), heat ** 4 * n * 0.74, heat * 0.32);
      set(Stamp.Ember, heat ** 2, heat ** 5 * 0.86, heat * 0.19);
      set(Stamp.Smoke, mist * 0.18, 0, mist * 1.6);
      set(Stamp.Mist, mist * 1.55, 0, mist * 0.58);
      const ice = clamp((0.91 - X * 1.17 - Y) * 30);
      set(Stamp.Ice, ice * (0.5 + 0.4 * n), ice * (x > 0 ? 0.11 : 0.43) + ice * clamp(1 - X * 13), ice * 0.8);
      const rays = clamp(1 - X) ** 34 * clamp(1 - Y) ** 2 + clamp(1 - Y) ** 34 * clamp(1 - X) ** 2;
      set(Stamp.Star, rays + clamp(1 - r) ** 5, rays * 0.85);
      const petals = ring(0.56 + 0.19 * Math.cos(angle * 6), 62);
      set(
        Stamp.Rune,
        ring(0.91, 72) +
          ring(0.85, 110) +
          petals * 0.87 +
          ring(0.79, 15) * clamp(Math.cos(angle * 36) * 3) +
          ring(0.38, 84),
      );
      set(Stamp.Wave, ring(0.84, 9) ** 2 + ring(0.69, 3) * n * 0.34, ring(0.84, 42) * 0.5);
      const leaf = clamp((1 - Y * Y - X * 1.36) * 18);
      set(Stamp.Leaf, leaf * (x > 0 ? 0.85 : 0.46), leaf * clamp(1 - X * 16) * 0.55, leaf * 0.68);
      const slash = clamp(1 - Math.abs(x - y * y * 0.66) * 5) * clamp(1 - Y * Y);
      set(Stamp.Cut, slash ** 2, slash ** 5);
      set(Stamp.Shaft, shaft * (0.6 + n * 0.5), shaft ** 3 * 0.25);
      const arrow =
        Y < 0.9 && (X < 0.07 || (y > 0.4 && X < (0.94 - y) * 1.5) || (y < -0.48 && X < 0.46 && y > -0.94 + X * 0.3))
          ? 1
          : 0;
      set(Stamp.Arrow, arrow * 0.72, arrow * 0.2, arrow);
      set(Stamp.Shield, edge * (r ** 6 + 0.12 + 0.08 * n), ring(0.92, 27) * 0.34, edge * 0.18);
      set(
        Stamp.Vortex,
        edge * ring(0.66 + 0.17 * (n - 0.5), 3) * (0.5 + 0.5 * Math.sin(5 * angle - 16 * r + 4 * n)) ** 3,
      );
    }
  const texture = RawTexture.CreateRGBATexture(
    pixels,
    width,
    width,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  sheets.set(scene, texture);
  return texture;
}

export function spriteBatch(scene: Scene, small: boolean) {
  const capacity = small ? 384 : 1280;
  const pos = new Float32Array(capacity * 12),
    uv = new Float32Array(capacity * 8),
    color = new Float32Array(capacity * 16);
  const indices = new Uint16Array(capacity * 6);
  for (let i = 0; i < capacity; i++) {
    const b = i * 4;
    indices.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  }
  const mesh = new Mesh("spell-atlas", scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, pos, true);
  mesh.setVerticesData(VertexBuffer.UVKind, uv, true);
  mesh.setVerticesData(VertexBuffer.ColorKind, color, true, 4);
  mesh.setIndices(indices);
  mesh.subMeshes[0].setBoundingInfo(mesh.getBoundingInfo());
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const material = new ShaderMaterial(
    "spell-light",
    scene,
    {
      vertexSource: `precision highp float;
      attribute vec3 position; attribute vec2 uv; attribute vec4 color;
      uniform mat4 worldViewProjection; varying vec2 coord; varying vec4 tint;
      void main(){coord=uv;tint=color;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision mediump float;
      varying vec2 coord; varying vec4 tint; uniform sampler2D sheet;
      void main(){
        vec3 s=texture2D(sheet,coord).rgb;
        gl_FragColor=vec4((s.r*tint.rgb+s.g*mix(tint.rgb,vec3(1.),.78))*tint.a,s.b*min(tint.a,1.));
      }`,
    },
    {
      attributes: ["position", "uv", "color"],
      uniforms: ["worldViewProjection"],
      samplers: ["sheet"],
      needAlphaBlending: true,
    },
  );
  material.setTexture("sheet", atlas(scene));
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  mesh.material = material;
  mesh.setEnabled(false);
  let count = 0;
  const right = V.Right(),
    up = V.Up(),
    forward = V.Forward(),
    normal = V.Zero();
  const groundX = V.Right(),
    groundZ = V.Forward();
  function begin() {
    count = 0;
    const m = scene.activeCamera!.getViewMatrix().m;
    right.set(m[0], m[4], m[8]);
    up.set(m[1], m[5], m[9]);
    forward.set(m[2], m[6], m[10]);
  }
  function draw(
    tile: Stamp,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tint: number,
    alpha: number,
    angle = 0,
    floor = false,
  ) {
    if (alpha < 0.008 || count >= capacity || w <= 0 || h <= 0) return;
    const a = floor ? groundX : right,
      b = floor ? groundZ : up;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const u = (tile & 3) * 0.25,
      v = (tile >> 2) * 0.25;
    for (let i = 0; i < 4; i++) {
      const l = i === 0 || i === 3,
        bottom = i < 2;
      const dx = l ? -w : w,
        dy = bottom ? -h : h;
      const rx = dx * c - dy * s,
        ry = dx * s + dy * c;
      const k = count * 4 + i;
      pos[k * 3] = x + a.x * rx + b.x * ry;
      pos[k * 3 + 1] = y + a.y * rx + b.y * ry;
      pos[k * 3 + 2] = z + a.z * rx + b.z * ry;
      uv[k * 2] = u + (l ? 0.003 : 0.247);
      uv[k * 2 + 1] = v + (bottom ? 0.003 : 0.247);
      color[k * 4] = (tint >> 16) / 255;
      color[k * 4 + 1] = ((tint >> 8) & 255) / 255;
      color[k * 4 + 2] = (tint & 255) / 255;
      color[k * 4 + 3] = alpha;
    }
    count++;
  }
  function ray(tile: Stamp, a: V, b: V, w: number, tint: number, alpha: number) {
    if (count >= capacity || alpha < 0.008) return;
    b.subtractToRef(a, normal);
    const length = normal.length();
    if (length < 0.001) return;
    const angle = Math.atan2(-V.Dot(normal, right), V.Dot(normal, up));
    const h = Math.sqrt(Math.max(0, length * length - V.Dot(normal, forward) ** 2)) * 0.5;
    draw(tile, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5, w, h, tint, alpha, angle);
  }
  function finish() {
    mesh.setEnabled(count > 0);
    if (!count) return;
    mesh.subMeshes[0].indexCount = count * 6;
    mesh.getVertexBuffer(VertexBuffer.PositionKind)!.updateDirectly(pos.subarray(0, count * 12), 0);
    mesh.getVertexBuffer(VertexBuffer.UVKind)!.updateDirectly(uv.subarray(0, count * 8), 0);
    mesh.getVertexBuffer(VertexBuffer.ColorKind)!.updateDirectly(color.subarray(0, count * 16), 0);
  }
  return { begin, draw, ray, finish };
}
