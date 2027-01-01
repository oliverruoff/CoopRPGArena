import { Color3, DynamicTexture, Mesh, Scene, ShaderMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import { fighterCutout, waveCutout } from "./arena-visibility";
import type { Point } from "./sculpt";

export const waveFighter = new Vector3(0,-100,0);
const sightUniforms = `
varying vec3 worldPoint;
uniform vec3 fighter,eye;`;
const sightWindow = `${sightUniforms}
${waveCutout}
bool blocksView(){
  return worldPoint.y > fighter.y - 1.15 && coversFighter(worldPoint,eye,fighter,1.56,4.);
}`;
// Outside the playable disc, use the PvP opening all the way to the camera.
// The cliffs, stonework, leaves and falls can all cover the same fighter.
export const exteriorSight = `${sightUniforms}
${fighterCutout}
bool blocksView(){
  return coversFighter(worldPoint,eye,fighter,1.82,7.);
}`;
export function bindSight(mat: ShaderMaterial) {
  const effect = mat.getEffect();
  effect.setVector3("fighter", waveFighter);
  effect.setVector3("eye", mat.getScene().activeCamera!.globalPosition);
}

// A single mipmapped brush sheet is painted once per scene and shared by
// every tree, vine and fern. Alpha testing keeps the leaves in the opaque
// depth pass, including against other branches of the same tree.
const atlases = new WeakMap<Scene, DynamicTexture>();
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function brushSheet(scene: Scene) {
  const cached = atlases.get(scene);
  if (cached) return cached;
  const atlas = new DynamicTexture("sunfall-foliage", 512, scene, true);
  const c = atlas.getContext() as CanvasRenderingContext2D;
  const random = randomSource(7921);

  function tone(t: number) {
    const value = Math.min(255, Math.round(t));
    return `rgb(${value},${value},${value})`;
  }

  function leaf(x: number, y: number, a: number, w: number, h: number, value: number) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-w, 0);
    c.bezierCurveTo(-w * 0.8, -h * 0.75, w * 0.12, -h * 1.6, w, -h * 0.22);
    c.bezierCurveTo(w * 0.44, h * 1.18, -w * 0.17, h * 0.98, -w, 0);
    c.fillStyle = tone(value);
    c.fill();
    c.beginPath();
    c.moveTo(-w, 0);
    c.bezierCurveTo(-w * 0.8, -h * 0.75, w * 0.12, -h * 1.6, w, -h * 0.22);
    c.quadraticCurveTo(0, -h * 0.3, -w, 0);
    c.fillStyle = tone(value * 1.21);
    c.fill();
    c.restore();
  }

  // Branch clusters in two densities. Work from deep shadow to the tips.
  for (let tile = 0; tile < 2; tile++) {
    c.save();
    c.translate(tile * 256 + 128, 128);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996,
        r = Math.sqrt(i / 34) * (0.68 + 0.32 * random());
      const x = Math.cos(a) * r * 92,
        y = Math.sin(a) * r * 94;
      const tint = 111 - y * 0.55 + random() * 51;
      if (tile === 0) {
        c.beginPath();
        c.ellipse(x, y, 28, 21, a, 0, Math.PI * 2);
        c.fillStyle = tone(tint * 0.7);
        c.fill();
      }
      for (let j = 0; j < (tile ? 4 : 12); j++) {
        const d = a + (random() - 0.5) * 3.2;
        const size = 8 + random() * 13;
        leaf(
          x + Math.cos(d) * j * 1.85,
          y + Math.sin(d) * j * 1.7 - j * 1.15,
          d,
          size,
          size * (0.3 + random() * 0.43),
          tint * 0.76 + j * 3 + random() * 45,
        );
      }
    }
    c.restore();
  }

  c.save();
  c.translate(0, 256);
  for (let k = 0; k < 15; k++) {
    const a = 1.42 * (random() - 0.5),
      l = 87 + random() * 130;
    const x = 128 + (random() - 0.5) * 104;
    c.beginPath();
    c.moveTo(x, 245);
    c.quadraticCurveTo(x + Math.sin(a) * l * 0.56, 245 - l * 0.85, x + Math.sin(a) * l, 245 - l);
    c.quadraticCurveTo(x + Math.sin(a) * l * 0.8 - 22, 245 - l * 0.52, x - 7, 245);
    c.fillStyle = tone(90 + k * 8);
    c.fill();
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const x = 128 + sign * 7.7 * j,
        y = 225 - 18 * j + 0.68 * j * j;
      const w = 28 - 1.42 * j;
      for (const side of [-1, 1]) {
        const a = -Math.PI * 0.5 + sign * (1.15 + side * 0.7);
        leaf(x + Math.cos(a) * w * 0.73, y + Math.sin(a) * w * 0.73, a, w, w * 0.32, 130 + 8 * j);
      }
    }
  }
  c.restore();

  c.save();
  c.translate(256, 256);
  for (let j = 0; j < 6; j++) {
    const count = Math.floor(6 + 10 * random());
    for (let i = 0; i < count; i++) {
      const x = 33 + j * 37 + Math.cos(i * 0.75 + j) * 7;
      const s = i % 2 ? -1 : 1;
      const w = 24 - i * 0.85;
      leaf(x + s * w * 0.43, 17 + i * 13, 1.52 + s * 0.84, w, w * 0.73, 123 + random() * 80 - i * 1.7);
    }
  }
  c.restore();
  atlas.update(false);
  atlases.set(scene, atlas);
  return atlas;
}

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform vec3 weather;
varying vec3 worldPoint;
varying vec4 tint;
varying vec2 tex;
void main(){
  vec3 p=position;
  vec3 q=(world*vec4(p,1.)).xyz;
  float t=weather.x;
  float branch=sin(t*1.53+q.z*1.5+q.x*.63);
  float flutter=sin(t*3.1+q.x*2.72-q.y*2.);
  p.x+=color.a*(branch*.056+flutter*.017);
  p.y+=color.a*flutter*.023;
  worldPoint=(world*vec4(p,1.)).xyz;
  tex=uv;
  tint=vec4(color.rgb*vec3(1.+weather.y*.19-weather.z*.06,1.-weather.y*.19,1.+weather.z*.23-weather.y*.17),color.a);
  gl_Position=worldViewProjection*vec4(p,1.);
}`;
const leafFragment = (sight: string) => `
precision highp float;
varying vec4 tint;
varying vec2 tex;
uniform sampler2D brushes;
${sight}
void main(){
  vec4 leaf=texture2D(brushes,tex);
  if (leaf.a<.43 || blocksView()) discard;
  float v=leaf.r;
  vec3 pigment=tint.rgb*(.12+v*1.27)+vec3(.066,.14,.21)*(.85-v*.84);
  pigment+=vec3(.54,.42,.12)*max(0.,v-.76)*tint.a;
  gl_FragColor=vec4(pigment,1.);
}`;

// Updated with the water/lava shader. One shared clock per scene, no
// animation callbacks or transforms per leaf.
const climates = new WeakMap<Scene, Float32Array>();
export function updateFoliage(scene: Scene, time: number, fire: number, ice: number) {
  const w = climates.get(scene);
  if (w) {
    w[0] = time;
    w[1] = fire;
    w[2] = ice;
  }
}

export class Foliage {
  private positions: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  constructor(private parent: TransformNode) {}

  // Inclination is zero for an upright card and PI/2 for ground cover.
  spray(
    tile: number,
    [x, y, z]: Point,
    width: number,
    height: number,
    yaw: number,
    inclination: number,
    color: Color3,
    wind = 1,
  ) {
    const base = this.positions.length / 3,
      a = Math.cos(yaw),
      b = Math.sin(yaw);
    for (let i = 0; i < 4; i++) {
      const u = i % 2,
        v = Math.floor(i / 2),
        h = (0.5 - v) * height;
      const r = h * Math.sin(inclination),
        s = (u - 0.5) * width;
      this.positions.push(x + a * s + b * r, y + h * Math.cos(inclination), z - b * s + a * r);
      this.uvs.push(((tile % 2) + u * 0.976 + 0.012) / 2, (Math.floor(tile / 2) + v * 0.976 + 0.012) / 2);
      const shade = tile === 3 ? 0.85 + 0.15 * v : 1.06 - 0.22 * v;
      this.colors.push(color.r * shade, color.g * shade, color.b * shade, wind * (tile === 3 ? v : 1 - v * 0.64));
    }
    this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  finish(sight = sightWindow) {
    const scene = this.parent.getScene(),
      atlas = brushSheet(scene);
    if (!climates.has(scene)) climates.set(scene, new Float32Array(3));
    const weather = climates.get(scene)!;
    const mesh = new Mesh(this.parent.name + "-leaves", scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.uvs = this.uvs;
    data.colors = this.colors;
    data.applyToMesh(mesh);
    mesh.parent = this.parent;
    mesh.isPickable = false;
    const mat = new ShaderMaterial(
      mesh.name,
      scene,
      { vertexSource, fragmentSource: leafFragment(sight) },
      {
        attributes: ["position", "uv", "color"],
        uniforms: ["worldViewProjection", "world", "weather", "fighter", "eye"],
        samplers: ["brushes"],
      },
      false,
    );
    mat.backFaceCulling = false;
    // The scene owns the atlas. Destroying a single tree and its material
    // must not destroy the other trees' textures when a new map loads.
    mat.onBindObservable.add(() => {
      const effect = mat.getEffect();
      effect.setTexture("brushes", atlas);
      effect.setFloat3("weather", weather[0], weather[1], weather[2]);
      bindSight(mat);
    });
    mesh.material = mat;
  }
}

// Scenery has no moving joints. Compute its warm key light, cool fill and
// narrow metal highlights per vertex, leaving a single interpolated tint
// in the pixel shader even when a cliff fills the entire screen.
export function lightScenery(mesh: Mesh, sight = sightWindow) {
  const old = mesh.material;
  const mat = new ShaderMaterial(
    mesh.name + "-sun",
    mesh.getScene(),
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position,normal;
      attribute vec4 color;
      uniform mat4 world,worldViewProjection;
      varying vec3 worldPoint;
      varying vec3 pigment;
      void main(){
        worldPoint=(world*vec4(position,1.)).xyz;
        float lit=smoothstep(-.4,.91,dot(normal,vec3(-.5,.79,-.35)));
        float edge=max(0.,dot(normal,vec3(.69,.46,.56)));
        float top=max(0.,normal.y);
        vec3 sun=vec3(.42,.46,.57)+vec3(.62,.54,.41)*lit+.09*top;
        pigment=color.a>1.5 ? color.rgb*1.19 : color.rgb*sun+vec3(.22,.15,.07)*edge*edge;
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
      fragmentSource: `
      precision highp float;
      varying vec3 pigment;
      ${sight}
      void main(){
        if (blocksView()) discard;
        gl_FragColor=vec4(pigment,1.);
      }`,
    },
    { attributes: ["position", "normal", "color"], uniforms: ["world", "worldViewProjection", "fighter", "eye"] },
    false,
  );
  mat.onBindObservable.add(() => bindSight(mat));
  mesh.material = mat;
  old?.dispose();
  mesh.isPickable = false;
}
