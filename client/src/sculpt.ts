import { visuals } from "./visuals";
import { Color3, Mesh, Quaternion, type Scene, ShaderMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";

export type Point = [number, number, number];
export type Row = [number, number, number, number?, number?];
type Paint = [number, number, number, number];
const paints = new Map<string, Paint>();
function pigment(hex: string): Paint {
  const cached = paints.get(hex);
  if (cached) return cached;
  const c = Color3.FromHexString(hex.substring(hex.indexOf("#")));
  const p: Paint = [c.r, c.g, c.b, hex.startsWith("m") ? 1 : hex.startsWith("g") ? 2 : 0];
  paints.set(hex, p);
  return p;
}

// A studio key, cool bounce, warm rim and two reflected light panels for metal.
// Material type travels with each vertex to keep a whole joint in one draw.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 worldViewProjection,viewProjection;
#if defined(FABRIC) || defined(SKIRT) || defined(HUNTER_CAPE)
uniform vec3 cloth;
#endif
varying vec3 N,P;
varying vec4 C;
#ifdef ACTOR
varying vec3 localPos;
#endif
void main(){
  #include<instancesVertex>
  vec3 point=position;
  vec3 facing=normal;
  #ifdef ACTOR
    localPos=position;
  #endif
  #ifdef SKIRT
    float freeHem=1.-smoothstep(.07,.754,point.y);
    float side=clamp(point.x*5.,-1.,1.);
    float stepThrough=side*sin(cloth.x-.41);
    // Gather the fabric over the recovering knee. The belt lies above the
    // free hem, so the top of the garment stays stitched to the waist.
    point.y+=freeHem*(cloth.y*(.079-.073*stepThrough)+cloth.z*.117);
    point.z-=freeHem*stepThrough*cloth.y*.153;
    point.x+=freeHem*cos(cloth.x-.74)*cloth.y*.047;
    facing.y+=normal.z*stepThrough*cloth.y*.32;
  #endif
  #if defined(FABRIC) || defined(HUNTER_CAPE)
    #ifdef HUNTER_CAPE
      float y=max(0.,1.16-position.y);
    #else
      float y=max(0.,-position.y);
    #endif
    float wave=cloth.x-y*5.+position.x*2.7;
    float bend=cloth.y*y*y;
    point.z+=bend*(.62+.37*sin(wave));
    point.x+=y*y*cloth.z+.29*bend*cos(wave);
    point.y+=.21*bend*cos(wave-.61);
    facing.y+=normal.z*bend*(1.15-1.6*cos(wave));
  #endif
  P=(finalWorld*vec4(point,1.)).xyz;
  N=normalize(mat3(finalWorld)*facing);
  C=color;
  #ifdef INSTANCES
  gl_Position=viewProjection*vec4(P,1.);
  #else
  gl_Position=worldViewProjection*vec4(point,1.);
  #endif
}`;
const fragmentSource = `
precision highp float;
varying vec3 N,P;
varying vec4 C;
#ifdef ACTOR
varying vec3 localPos;
#endif
uniform vec3 cameraPosition;
uniform float opacity;
uniform float shadowForm;
uniform vec3 spellPosition,spellColor;
uniform float spellRange;
#ifdef ENCHANTED
uniform float armorTime;
#endif
void main(){
  vec3 v=normalize(cameraPosition-P);
  vec3 n=normalize(N);
  vec3 key=normalize(vec3(-.72,1.15,-.5));
  vec3 back=normalize(vec3(.84,.65,.63));
  float facing=clamp(dot(n,v),0.,1.);
  float rim=pow(1.-facing,3.);
  float diffuse=dot(n,key);
  float lit=smoothstep(-.27,.92,diffuse);
  vec3 base=C.rgb;
  vec3 bounce=vec3(.41,.44,.55)+.095*n.y;
  vec3 lighting=bounce+vec3(.57,.53,.44)*lit+.13*max(0.,diffuse);
  vec3 result=base*lighting;
  float edge=smoothstep(.04,.77,dot(n,back))*rim;
  float spec=max(0.,dot(n,normalize(key+v)));
  if(C.a>.5 && C.a<1.5){
    vec3 r=reflect(-v,n);
    float h=r.y+.14*r.x;
    float sky=smoothstep(-.08,.14,h);
    float panel=pow(max(0.,1.-abs(h-.5)),10.);
    float ground=pow(max(0.,1.-abs(h+.44)),9.);
    vec3 env=mix(vec3(.35,.34,.45),vec3(.82,.93,1.08),sky);
    result=base*(env*.68+lighting*.42+ground*.48)+vec3(1.,.96,.89)*(panel*.32+pow(spec,48.)*.69);
    result+=rim*.17;
  }else if(C.a>1.5){
    result=base*(.99+facing*.33)+vec3(.5)*pow(spec,8.)+.16*rim;
    #ifdef ENCHANTED
      if (armorTime>=0.) {
      // Light travels up the enamel and the weapon's inlaid channels.
      float crest=.5+.5*sin(P.y*8.-armorTime*4.6);
      result*=.78+.62*crest;
      result+=pow(crest,7.)*(base*.62+vec3(.18));
      }
    #endif
  }else{
    result+=pow(spec,19.)*.085;
  }
  #ifdef ACTOR
    // Fine brushed planes and crossed threads, tied to each limb rather than
    // the camera. Fade before the weave reaches the screen's sampling limit.
    float closeUp=0.;
    #if defined(GL_OES_standard_derivatives) || __VERSION__ >= 300
    closeUp=1.-smoothstep(.0025,.012,length(fwidth(localPos)));
    #endif
    if(closeUp>0. && C.a<1.5){
      vec2 uv=vec2(dot(localPos,vec3(1.,.32,.81)),dot(localPos,vec3(-.25,1.,.58)));
      float thread=cos(uv.x*482.)*sin(uv.y*455.);
      float brush=.58*sin(uv.y*380.+sin(uv.x*24.))+.42*sin(uv.y*287.+uv.x*23.);
      result*=1.+closeUp*mix(.125*thread,.106*brush,step(.5,C.a));
    }
    float shade=clamp(.19-.18*n.y,0.,.31);
    result*=1.-shade*.56;
    result+=vec3(.6,.81,1.)*pow(1.-facing,4.)*max(0.,n.y)*.32;
  #endif
  result+=vec3(1.,.75,.39)*edge*.64+vec3(.26,.55,.93)*rim*.27*max(0.,-n.x);
  if(spellRange>0.){
    vec3 ray=spellPosition-P;
    float falloff=max(0.,1.-length(ray)/spellRange);
    result+=spellColor*falloff*falloff*(.15+.85*max(0.,dot(n,normalize(ray))))*(.18+base);
  }
  // A soft shoulder preserves the gold tint in bright highlights.
  vec3 hot = max(vec3(0.), result-.73);
  result=min(result,vec3(.73))+.27*hot/(hot+.26);
  vec3 umbra = result * vec3(.24,.09,.41) + vec3(.52,.12,.89)*pow(1.-facing,1.8);
  gl_FragColor=vec4(mix(result,umbra,shadowForm),opacity);
}`;
function signedPower(n: number, power: number) {
  return Math.sign(n) * Math.pow(Math.abs(n), power);
}
const TAU = Math.PI * 2;
const zero: Point = [0, 0, 0];

// Two index ranges share the same vertices, normals, lighting and skeleton.
// Switching detail never rebuilds a character or uploads new geometry mid-fight.
type BattleDetail = { reduced: boolean; meshes: Map<Mesh, number> };
const battleDetail = new WeakMap<Scene, BattleDetail>();
function selectDetail(mesh: Mesh, fullCount: number, reduced: boolean) {
  const sub = mesh.subMeshes[0];
  sub.indexStart = reduced ? fullCount : 0;
  sub.indexCount = reduced ? mesh.getTotalIndices() - fullCount : fullCount;
  for (const instance of mesh.instances) {
    instance.subMeshes[0].indexStart = sub.indexStart;
    instance.subMeshes[0].indexCount = sub.indexCount;
  }
}
export function setBattleDetail(scene: Scene, reduced: boolean) {
  const state = battleDetail.get(scene);
  if (!state) {
    battleDetail.set(scene, { reduced, meshes: new Map() });
    return;
  }
  if (state.reduced === reduced) return;
  state.reduced = reduced;
  for (const [mesh, fullCount] of state.meshes) selectDetail(mesh, fullCount, reduced);
}

// Sweep closed contours to make continuous surfaces with smooth normals.
// Scene units are metres, Y is up. Character faces point towards local -Z.
export class Sculpt {
  private positions: number[] = [];
  private indices: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private compact: number[] | undefined;
  private paint?: (source: string) => string;
  private actor = false;
  enchanted = false;
  readonly detailed: boolean;
  constructor(
    private parent: TransformNode,
    private name: string,
  ) {
    let root = parent;
    this.detailed = false;
    for (;;) {
      if (root.metadata?.classId) this.actor = true;
      if (root.name.startsWith("preview-")) this.detailed = true;
      if (root.metadata?.armorSet && root.metadata.armorSet !== "default") {
        this.paint = root.metadata.armorPaint;
        this.enchanted = true;
      }
      if (!root.parent) break;
      root = root.parent as TransformNode;
    }
    if (!this.detailed && (root.metadata?.entityId || root.metadata?.classId || root.metadata?.summonId)) this.compact = [];
  }
  // Fine embroidery and knuckle plates are subpixel at the lower resolution.
  // Leave them out of the compact index range without splitting the draw call.
  detailOnly(build: () => void) {
    const start=this.compact?.length;
    build();
    if(start!==undefined && this.compact) this.compact.length=start;
  }
  private density(sides: number, min = 5) {
    return this.detailed ? sides : Math.max(min, Math.round(sides * 0.54));
  }
  surface(
    color: string,
    count: number,
    width: number,
    evalPoint: (i: number, j: number) => Point,
    shape?: "orb" | "loft" | "tube" | "plate",
    step = 1,
  ) {
    const paint = pigment(this.paint ? this.paint(color) : color);
    const start = this.positions.length / 3,
      pos = this.positions;
    const firstIndex = this.indices.length;
    for (let i = 0; i < count; i++) {
      const shade = 0.91 + 0.09 * Math.sin((Math.PI * (i + 0.1)) / count);
      for (let j = 0; j < width; j++) {
        const [x, y, z] = evalPoint(i, j);
        pos.push(x, y, z);
        this.colors.push(paint[0] * shade, paint[1] * shade, paint[2] * shade, paint[3]);
        if (i > 0) {
          const a = start + (i - 1) * width + j,
            b = a + (j + 1 === width ? 1 - width : 1);
          this.indices.push(a, b, a + width, b, b + width, a + width);
        }
      }
    }
    if (this.compact) {
      if (!shape) {
        // Custom surfaces (wings, cloth and cutouts) need every contour.
        for (let i = firstIndex; i < this.indices.length; i++) this.compact.push(this.indices[i]);
      } else {
        const segments =
          shape === "plate"
            ? width
            : Math.min(width, Math.max(shape === "tube" ? 3 : shape === "loft" ? 6 : 4, Math.floor(width * 0.52)));
        const row = (i: number, j: number) => start + i * width + (Math.round((j * width) / segments) % width);
        const connect = (i: number, k: number) => {
          for (let j = 0; j < segments; j++) {
            const a = row(i, j),
              b = row(i, j + 1),
              c = row(k, j),
              d = row(k, j + 1);
            if (i !== 0) this.compact!.push(a, b, c);
            if (k !== count - 1) this.compact!.push(b, d, c);
          }
        };
        // The poles collapse to points. Keep tube control rings, remove
        // intermediate Catmull-Rom samples and bevels smaller than one pixel.
        if (shape === "orb") {
          const bands = Math.max(3, Math.ceil((count - 1) * 0.52));
          for (let i = 0; i < bands; i++)
            connect(Math.round((i * (count - 1)) / bands), Math.round(((i + 1) * (count - 1)) / bands));
        } else if (shape === "plate") {
          connect(0, 2);
          connect(2, 3);
          connect(3, 5);
        } else {
          connect(0, 1);
          for (let i = 1; i < count - 2; i += step) connect(i, Math.min(count - 2, i + step));
          connect(count - 2, count - 1);
        }
      }
    }
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < width; j++) {
        const a = start + i * width + j;
        const u = (j === width - 1 ? a + 1 - width : a + 1) * 3,
          w = (j === 0 ? a + width - 1 : a - 1) * 3;
        const l = (i === 0 ? a : a - width) * 3,
          h = (i === count - 1 ? a : a + width) * 3;
        const x = pos[h] - pos[l],
          y = pos[h + 1] - pos[l + 1],
          z = pos[h + 2] - pos[l + 2];
        const dx = pos[u] - pos[w],
          dy = pos[u + 1] - pos[w + 1],
          dz = pos[u + 2] - pos[w + 2];
        const nx = y * dz - z * dy,
          ny = z * dx - x * dz,
          nz = x * dy - y * dx;
        const length = Math.hypot(nx, ny, nz) || 1;
        this.normals.push(nx / length, ny / length, nz / length);
      }
    }
    return this;
  }
  orb(color: string, center: Point, radii: Point, rotation: Point = zero, segments = 16) {
    const sides = this.density(segments, 6),
      steps = Math.max(4, Math.ceil(sides * 0.55));
    const q = rotation.some((v) => v !== 0) ? Quaternion.FromEulerAngles(...rotation) : null;
    const point = new Vector3();
    return this.surface(
      color,
      steps + 1,
      sides,
      (i, j) => {
        const latitude = Math.PI * (i / steps - 0.5),
          radius = Math.max(0.0005, Math.cos(latitude)),
          a = (TAU * j) / sides;
        point.set(Math.sin(a) * radius * radii[0], Math.sin(latitude) * radii[1], -Math.cos(a) * radius * radii[2]);
        if (q) point.applyRotationQuaternionInPlace(q);
        return [point.x + center[0], point.y + center[1], point.z + center[2]];
      },
      "orb",
    );
  }
  loft(color: string, rows: Row[], sides = 20, power = 1) {
    const n = this.density(sides, 8);
    const end = (row: Row): Row => [row[0], 0.00005, 0.00005, row[3], row[4]];
    const rings = [end(rows[0]), ...rows, end(rows[rows.length - 1])];
    return this.surface(
      color,
      rings.length,
      n,
      (i, j) => {
        const [y, rx, rz, x = 0, z = 0] = rings[i],
          a = (TAU * j) / n;
        return [
          x + Math.max(rx, 0.0001) * signedPower(Math.sin(a), power),
          y,
          z - Math.max(rz, 0.0001) * signedPower(Math.cos(a), power),
        ];
      },
      "loft",
    );
  }
  tube(color: string, points: Point[], radii: number | number[], sides = 8, smooth = 2) {
    const n = this.density(sides),
      steps = Math.max(1, this.detailed ? smooth : Math.ceil(smooth * 0.52));
    const path = points.map((p) => new Vector3(...p));
    const last = path.length - 1;
    const samples: Vector3[] = [];
    const radiuses: number[] = [];
    const radius = (i: number) => (typeof radii === "number" ? radii : (radii[i] ?? radii[radii.length - 1]));
    for (let i = 0; i < last; i++) {
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        samples.push(
          k === 0
            ? path[i]
            : Vector3.CatmullRom(path[Math.max(i - 1, 0)], path[i], path[i + 1], path[Math.min(i + 2, last)], t),
        );
        radiuses.push(radius(i) * (1 - t) + radius(i + 1) * t);
      }
    }
    samples.push(path[last]);
    radiuses.push(radius(last));
    const ringA: Vector3[] = [],
      ringB: Vector3[] = [];
    for (let i = 0; i < samples.length; i++) {
      const tangent = samples[Math.min(i + 1, samples.length - 1)].subtract(samples[Math.max(i - 1, 0)]).normalize();
      let ref = ringA[i - 1] ?? Vector3.Forward();
      if (Math.abs(Vector3.Dot(tangent, ref)) > 0.99) ref = Math.abs(tangent.x) > 0.9 ? Vector3.Up() : Vector3.Right();
      const b = Vector3.Cross(ref, tangent).normalize();
      ringA.push(Vector3.Cross(tangent, b).normalize());
      ringB.push(b);
    }
    return this.surface(
      color,
      samples.length + 2,
      n,
      (row, j) => {
        const i = Math.min(Math.max(row - 1, 0), samples.length - 1),
          a = (TAU * j) / n;
        const r = row === 0 || row === samples.length + 1 ? 0.00001 : Math.max(0.0001, radiuses[i]);
        const u = r * Math.cos(a),
          v = r * Math.sin(a),
          p = samples[i],
          A = ringA[i],
          B = ringB[i];
        return [p.x + A.x * u + B.x * v, p.y + A.y * u + B.y * v, p.z + A.z * u + B.z * v];
      },
      "tube",
      steps,
    );
  }
  plate(color: string, outline: [number, number][], centerZ: number, depth: number, bevel = 0.01) {
    const n = outline.length;
    const x = outline.reduce((s, p) => s + p[0], 0) / n,
      y = outline.reduce((s, p) => s + p[1], 0) / n;
    const area = outline.reduce((sum, p, i) => sum + p[0] * outline[(i + 1) % n][1] - p[1] * outline[(i + 1) % n][0], 0);
    const edge = Math.min(bevel, depth * 0.45);
    const layers = [
      [0.0001, -depth / 2],
      [0.94, -depth / 2],
      [1, -depth / 2 + edge],
      [1, depth / 2 - edge],
      [0.94, depth / 2],
      [0.0001, depth / 2],
    ];
    return this.surface(
      color,
      layers.length,
      n,
      (i, j) => {
        const [px, py] = outline[area > 0 ? n - j - 1 : j],
          [size, d] = layers[i];
        return [x + (px - x) * size, y + (py - y) * size, centerZ + d];
      },
      "plate",
    );
  }
  finish() {
    const scene = this.parent.getScene();
    const mesh = new Mesh(this.parent.name + "-" + this.name, scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.normals = this.normals;
    data.colors = this.colors;
    const detail = this.compact?.length ? battleDetail.get(scene) : undefined;
    data.indices = detail ? this.indices.concat(this.compact!) : this.indices;
    data.applyToMesh(mesh);
    if (detail) {
      detail.meshes.set(mesh, this.indices.length);
      selectDetail(mesh, this.indices.length, detail.reduced);
      mesh.onDisposeObservable.addOnce(() => detail.meshes.delete(mesh));
    }
    mesh.parent = this.parent;
    const mat = new ShaderMaterial(
      mesh.name + "-paint",
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ["position", "normal", "color"],
        defines: [
          ...(this.enchanted ? ["#define ENCHANTED"] : []),
          ...(this.actor ? ["#define ACTOR"] : []),
          ...(this.name === "heraldry" ? ["#define FABRIC"] : []),
          ...(this.actor && this.name === "cape" ? ["#define HUNTER_CAPE"] : []),
          ...(this.actor && this.parent.name.endsWith("-skirts") ? ["#define SKIRT"] : []),
        ],
        uniforms: [
          "worldViewProjection",
          "world",
          "viewProjection",
          "cameraPosition",
          "opacity",
          "shadowForm",
          "spellPosition",
          "spellColor",
          "spellRange",
          "armorTime",
          "cloth",
        ],
      },
    );
    mat.setFloat("opacity", 1);
    mat.setFloat("shadowForm", 0);
    const enchanted = this.enchanted;
    mat.onBindObservable.add(() => {
      const light = scene.metadata?.spellLight;
      const effect = mat.getEffect();
      if (enchanted) effect.setFloat("armorTime", !visuals.gear ? -1 : visuals.motion ? performance.now() / 1000 : 0);
      effect.setFloat("spellRange", light?.intensity ? light.range : 0);
      if (light?.intensity) {
        effect.setVector3("spellPosition", light.position);
        const c = light.diffuse,
          f = light.intensity;
        effect.setFloat3("spellColor", c.r * f, c.g * f, c.b * f);
      }
    });
    mesh.material = mat;
    return mesh;
  }
}
