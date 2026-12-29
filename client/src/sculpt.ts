import { Color3, Mesh, Quaternion, ShaderMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";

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
uniform mat4 world,worldViewProjection;
varying vec3 N,P;
varying vec4 C;
void main(){
  P=(world*vec4(position,1.)).xyz;
  N=normalize(mat3(world)*normal);
  C=color;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec3 N,P;
varying vec4 C;
uniform vec3 cameraPosition;
uniform float opacity;
uniform float shadowForm;
uniform vec3 spellPosition,spellColor;
uniform float spellRange;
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
  }else{
    result+=pow(spec,19.)*.085;
  }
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

// Sweep closed contours to make continuous surfaces with smooth normals.
// Scene units are metres, Y is up. Character faces point towards local -Z.
export class Sculpt {
  private positions: number[] = [];
  private indices: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  readonly detailed: boolean;
  constructor(
    private parent: TransformNode,
    private name: string,
  ) {
    let n: TransformNode | null = parent;
    while (n && !n.name.startsWith("preview-")) n = n.parent as TransformNode | null;
    this.detailed = !!n;
  }
  private density(sides: number, min = 5) {
    return this.detailed ? sides : Math.max(min, Math.round(sides * 0.54));
  }
  surface(color: string, count: number, width: number, evalPoint: (i: number, j: number) => Point) {
    const paint = pigment(color);
    const start = this.positions.length / 3,
      pos = this.positions;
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
    return this.surface(color, steps + 1, sides, (i, j) => {
      const latitude = Math.PI * (i / steps - 0.5),
        radius = Math.max(0.0005, Math.cos(latitude)),
        a = (TAU * j) / sides;
      point.set(Math.sin(a) * radius * radii[0], Math.sin(latitude) * radii[1], -Math.cos(a) * radius * radii[2]);
      if (q) point.applyRotationQuaternionInPlace(q);
      return [point.x + center[0], point.y + center[1], point.z + center[2]];
    });
  }
  loft(color: string, rows: Row[], sides = 20, power = 1) {
    const n = this.density(sides, 8);
    const end = (row: Row): Row => [row[0], 0.00005, 0.00005, row[3], row[4]];
    const rings = [end(rows[0]), ...rows, end(rows[rows.length - 1])];
    return this.surface(color, rings.length, n, (i, j) => {
      const [y, rx, rz, x = 0, z = 0] = rings[i],
        a = (TAU * j) / n;
      return [
        x + Math.max(rx, 0.0001) * signedPower(Math.sin(a), power),
        y,
        z - Math.max(rz, 0.0001) * signedPower(Math.cos(a), power),
      ];
    });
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
    return this.surface(color, samples.length + 2, n, (row, j) => {
      const i = Math.min(Math.max(row - 1, 0), samples.length - 1),
        a = (TAU * j) / n;
      const r = row === 0 || row === samples.length + 1 ? 0.00001 : Math.max(0.0001, radiuses[i]);
      const u = r * Math.cos(a),
        v = r * Math.sin(a),
        p = samples[i],
        A = ringA[i],
        B = ringB[i];
      return [p.x + A.x * u + B.x * v, p.y + A.y * u + B.y * v, p.z + A.z * u + B.z * v];
    });
  }
  plate(color: string, outline: [number, number][], centerZ: number, depth: number, bevel = 0.01) {
    const n = outline.length;
    const x = outline.reduce((s, p) => s + p[0], 0) / n,
      y = outline.reduce((s, p) => s + p[1], 0) / n;
    const area = outline.reduce(
      (sum, p, i) => sum + p[0] * outline[(i + 1) % n][1] - p[1] * outline[(i + 1) % n][0],
      0,
    );
    const edge = Math.min(bevel, depth * 0.45);
    const layers = [
      [0.0001, -depth / 2],
      [0.94, -depth / 2],
      [1, -depth / 2 + edge],
      [1, depth / 2 - edge],
      [0.94, depth / 2],
      [0.0001, depth / 2],
    ];
    return this.surface(color, layers.length, n, (i, j) => {
      const [px, py] = outline[area > 0 ? n - j - 1 : j],
        [size, d] = layers[i];
      return [x + (px - x) * size, y + (py - y) * size, centerZ + d];
    });
  }
  finish() {
    const scene = this.parent.getScene();
    const mesh = new Mesh(this.parent.name + "-" + this.name, scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.normals = this.normals;
    data.colors = this.colors;
    data.indices = this.indices;
    data.applyToMesh(mesh);
    mesh.parent = this.parent;
    const mat = new ShaderMaterial(
      mesh.name + "-paint",
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ["position", "normal", "color"],
        uniforms: ["worldViewProjection", "world", "cameraPosition", "opacity", "shadowForm", "spellPosition", "spellColor", "spellRange"],
      },
    );
    mat.setFloat("opacity", 1);
    mat.setFloat("shadowForm", 0);
    mat.onBindObservable.add(()=>{
      const light = scene.metadata?.spellLight;
      const effect = mat.getEffect();
      effect.setFloat("spellRange", light?.intensity ? light.range : 0);
      if (light?.intensity) {
        effect.setVector3("spellPosition",light.position);
        const c = light.diffuse, f = light.intensity;
        effect.setFloat3("spellColor",c.r*f,c.g*f,c.b*f);
      }
    });
    mesh.material = mat;
    return mesh;
  }
}
