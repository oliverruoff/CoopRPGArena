import {
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
} from "@babylonjs/core";

// Six cuts through the flagstones. Each bank starts with a quarter circle
// about the end of the server's capsule, then follows it out to the wall.
const arms = 6,
  sector = (Math.PI * 2) / arms,
  rim = 28,
  start = 4;
const bank = Math.tan(sector / 2);
const floorY = -0.005;
const hash = (n: number) => {
  const x = Math.sin(n * 134.73 + 2.45) * 43758.5453;
  return x - Math.floor(x);
};

const vertexSource = `
precision highp float;
attribute vec3 position, displacement;
attribute vec4 surface;
uniform mat4 worldViewProjection;
uniform float span;
varying vec3 p;
varying vec4 rock;
void main(){
  p = position + displacement * span;
  rock = surface;
  gl_Position = worldViewProjection * vec4(p,1.);
}`;

const fragmentSource = `
precision highp float;
varying vec3 p;
varying vec4 rock;
uniform float time;
float hash(vec2 p){
  vec3 v = fract(p.xyx * vec3(.1031,.103,.0973));
  v += dot(v,v.yzx + 33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
void main(){
  vec2 q = p.xz;
  float r = length(q);
  float surge = .5+.5*sin(r*2.-time*5.);
  float heat = rock.x;
  vec3 color;
  if (heat<0.){
    float ember = pow(max(0.,1.-rock.y),2.);
    color = vec3(.061,.036,.048)+vec3(1.,.248,.021)*ember*(.79+.41*surge);
  }else if (heat<1.){
    // Broken faces of basalt, hot at the lip and lit from underneath.
    float layers = noise(vec2(r*2.7,p.y*11.))*.45 + noise(q*10.+p.y*4.)*.55;
    float seam = pow(max(0.,1.-heat*8.),2.);
    color = vec3(.146,.09,.092)*(.4+layers+rock.y);
    color += vec3(1.,.28,.031)*(pow(heat,3.)+seam)*(.61+layers*.68);
    color += vec3(.86,.093,.003)*smoothstep(.72,.86,layers)*(.58+surge*.42);
  }else{
    // Counter-flowing eddies and cooling plates split by bright mineral veins.
    vec2 flow = rock.zw*(time*.74);
    float warp = noise(q*1.35-flow);
    float crust = noise(q*2.+warp-flow*.69)*.59
      + noise(q*4.32+warp*1.6+flow*.47)*.28 + noise(q*10.4-flow)*.13;
    float hair = 1.-smoothstep(.009,.051,abs(crust-.46));
    float fire = smoothstep(.31,.82,crust+.054*surge+.038*warp);
    color = mix(vec3(.199,.032,.029),vec3(1.12,.148,.014),smoothstep(.02,.59,fire));
    color = mix(color,vec3(1.18,.79,.162),smoothstep(.38,1.,fire));
    color += vec3(.71,.29,.04)*hair;
  }
  gl_FragColor = vec4(color,1.);
}`;

// Build two meshes for all twelve banks. One shares the original lit,
// shadow-receiving paving material, the other exposes the molten rock below.
function splitFloor(root: TransformNode, low: boolean) {
  const scene = root.getScene();
  const floor = scene.getMeshByName("arena-floor")!;
  root.parent = floor.parent;
  const slabs = new Mesh("sundering-slabs", scene);
  const clefts = new Mesh("sundering-rifts", scene);
  slabs.parent = clefts.parent = root;
  slabs.isPickable = clefts.isPickable = false;
  slabs.receiveShadows = true;
  slabs.material = floor.material;
  const magma = new ShaderMaterial(
    "sundering-magma",
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ["position", "surface", "displacement"],
      uniforms: ["worldViewProjection", "span", "time"],
    },
  );
  magma.backFaceCulling = false;
  clefts.material = magma;
  const top: number[] = [],
    normals: number[] = [],
    faces: number[] = [];
  const base: number[] = [],
    motion: number[] = [],
    stone: number[] = [],
    cuts: number[] = [];
  const shifts: number[] = [],
    textureShift: number[] = [],
    light: number[] = [];
  const steps = low ? 32 : 60,
    cap = low ? 5 : 8;
  const corner = rim * Math.cos(sector / 2);
  for (let k = 0; k < arms; k++)
    for (const sign of [-1, 1]) {
      const a = sector * k,
        c = Math.cos(a),
        s = Math.sin(a);
      function rotate(out: number[], x: number, y: number, z: number) {
        out.push(c * x - sign * s * z, y, s * x + sign * c * z);
      }
      function strip(indices: number[], i: number, n: number, reverse = false) {
        if (reverse) indices.push(i - n, i + 1, i, i - n, i - n + 1, i + 1);
        else indices.push(i - n, i, i + 1, i - n, i + 1, i - n + 1);
      }
      // 'x' is the position on the centreline. (dx,dz) pushes the stone
      // out with the server width. The high bank meets its neighbour on
      // the sector bisector, then follows the circular perimeter.
      for (let j = -1; j <= cap + steps; j++) {
        const t = Math.max(0, j - cap) / steps;
        const bend = (Math.max(0, Math.min(j / cap, 1)) * Math.PI) / 2;
        const x = j < 0 ? 0 : start + (rim - start) * t;
        const dx = j < 0 ? 0 : -Math.cos(bend) - 0.03 * t ** 6;
        const grain = hash(j + 193 * k + (j ? 12 * sign : 0));
        const dz = Math.sin(bend);
        const outer = Math.max(0, (x - corner) / (rim - corner));
        const arc = (sector / 2) * (1 - outer);
        const bx = outer ? rim * Math.cos(arc) : x;
        const bz = outer ? rim * Math.sin(arc) : x * bank;
        const mx = outer ? -outer * (Math.sin(arc) + 0.03 * outer) : dx;
        const mz = outer ? outer * Math.cos(arc) : dx * bank;
        const n = top.length / 3;
        for (const fraction of [0, 0.14, 1]) {
          rotate(top, x + (bx - x) * fraction, floorY, bz * fraction);
          rotate(shifts, dx + (mx - dx) * fraction, 0, dz + (mz - dz) * fraction);
          // Keep the central refuge fixed. Away from the hub the original
          // flagstones drift outwards with their individual sector.
          const slide = Math.min(1, t * 3);
          rotate(textureShift, slide * 1.04, 0, slide * 1.04 * bank);
          normals.push(0, 1, 0);
          light.push(j < 0 ? 0 : fraction === 0 ? 1 : fraction === 1 ? 0 : 0.44);
        }
        if (j >= 0) {
          strip(faces, n, 3, sign < 0);
          strip(faces, n + 1, 3, sign < 0);
        }
        if (j < 0) continue;
        const bottom = base.length / 3;
        // Scalloped ledges lead down into a continuous glowing river.
        for (const [wide, depth, heat] of [
          [1, 0, 0],
          [0.83 + 0.165 * grain, -0.023 + 0.063 * grain, 0.086],
          [0.91 + 0.09 * grain, 0.13 + 0.14 * grain, 0.32],
          [0.76 + 0.15 * grain, 0.49, 0.999],
          [0.76 + 0.15 * grain, 0.49, 1.1],
          [0, 0.49, 1.1],
        ]) {
          rotate(base, x, floorY, 0);
          rotate(motion, dx * wide, -depth, dz * wide);
          stone.push(heat, grain, c, s);
        }
        if (j > 0) for (const i of [0, 1, 2, 4]) strip(cuts, bottom + i, 6);
      }

      // Hairline fractures propagate out of the lip with the widening fault.
      for (let j = 0; j < 11; j++) {
        const seed = j * 37 + 929 * k + sign;
        const x = 4.65 + 2 * j + 1.66 * hash(seed);
        const slope = hash(seed + 1) * 1.6 - 0.8;
        const reach = Math.min((x - 1) * bank - 1.6, 0.41 + 1.18 * hash(seed + 2));
        for (let i = 0; i <= 7; i++) {
          const d = i / 7;
          const jag = i ? 0.41 * (hash(seed + 3 + i) - 0.5) : 0;
          const begin = base.length / 3;
          for (const edge of [-1, 1]) {
            rotate(base, x, floorY, 0);
            rotate(motion, slope * d + jag + edge * 0.044 * (1 - d), 0.005, 1 + d * reach);
            stone.push(-1, d, c, s);
          }
          if (i) strip(cuts, begin, 2);
        }
      }
    }
  const pos = new Float32Array(top),
    uvs = new Float32Array((top.length / 3) * 2);
  const colors = new Float32Array((top.length / 3) * 4);
  slabs.setVerticesData(VertexBuffer.PositionKind, pos, true);
  slabs.setVerticesData(VertexBuffer.NormalKind, normals);
  slabs.setVerticesData(VertexBuffer.UVKind, uvs, true);
  slabs.setVerticesData(VertexBuffer.ColorKind, colors, true);
  slabs.setIndices(faces);
  clefts.setVerticesData(VertexBuffer.PositionKind, base);
  clefts.setVerticesData("displacement", motion, false, 3);
  clefts.setVerticesData("surface", stone, false, 4);
  clefts.setIndices(cuts);
  const enabled = floor.isEnabled(false);
  floor.setEnabled(false);
  root.onDisposeObservable.addOnce(() => {
    floor.setEnabled(enabled);
    magma.dispose();
  });
  let lastWidth = -1, lastStrength = -1;
  return (time: number, strength: number, angle: number, width: number) => {
    magma.setFloat("span", width).setFloat("time", time);
    if (lastWidth === width && lastStrength === strength && root.rotation.y === -angle) return;
    lastWidth = width;
    lastStrength = strength;
    root.rotation.y = -angle;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0, v = 0; i < pos.length; i += 3, v++) {
      pos[i] = top[i] + shifts[i] * width;
      pos[i + 2] = top[i + 2] + shifts[i + 2] * width;
      const px = pos[i] - textureShift[i] * width,
        pz = pos[i + 2] - textureShift[i + 2] * width;
      const x = (px * c - pz * s) / rim,
        z = (px * s + pz * c) / rim;
      uvs[2 * v] = 0.5 + 0.5 * x;
      uvs[2 * v + 1] = 0.5 + 0.5 * z;
      const r = Math.sqrt(x * x + z * z);
      const sun = 0.1 * z - 0.08 * x,
        glow = light[v] * strength;
      colors[4 * v] = (1.09 - 0.44 * r + sun) * (1 - 0.19 * strength) + glow * 0.64;
      colors[4 * v + 1] = (1.03 - 0.34 * r + sun) * (1 - 0.33 * strength) - glow * 0.22;
      colors[4 * v + 2] = (1.02 - 0.19 * r + sun * 0.5) * (1 - 0.24 * strength) - glow * 0.38;
      colors[4 * v + 3] = 1;
    }
    slabs.updateVerticesData(VertexBuffer.PositionKind, pos);
    slabs.updateVerticesData(VertexBuffer.UVKind, uvs);
    slabs.updateVerticesData(VertexBuffer.ColorKind, colors);
  };
}

// A single hardware instance batch ejects fragments and drifting cinders.
function debris(root: TransformNode, low: boolean) {
  const scene = root.getScene();
  const mesh = MeshBuilder.CreatePolyhedron("sundering-debris", { type: 3, size: 0.75 }, scene);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const mat = new StandardMaterial("sundering-cinders", scene);
  mat.emissiveColor.set(0.42, 0.27, 0.15);
  mat.specularColor.set(0.016, 0.01, 0.01);
  mesh.material = mat;
  root.onDisposeObservable.addOnce(() => mat.dispose());
  const count = low ? 180 : 456;
  const matrices = new Float32Array(16 * count),
    colors = new Float32Array(4 * count);
  const shards = Array.from({ length: count }, (_, i) => {
    const a = i * sector;
    const rock = i % 5 === 0;
    matrices[i * 16 + 15] = colors[i * 4 + 3] = 1;
    colors.set(rock ? [0.195, 0.089, 0.059] : [1, 0.44 + hash(i) * 0.45, 0.17], 4 * i);
    return {
      rock,
      c: Math.cos(a),
      s: Math.sin(a),
      x: start + hash(i + 2) * 23.8,
      side: hash(i + 3) * 2 - 1,
      offset: hash(i + 4),
      speed: 0.36 + hash(i + 5) * 0.77,
      size: hash(i + 6),
    };
  });
  mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
  mesh.thinInstanceSetBuffer("color", colors, 4);
  return (elapsed: number, strength: number, width: number) => {
    const burst = 1 + 2.6 * Math.sin(strength * Math.PI);
    for (let i = 0; i < count; i++) {
      const { rock, c, s, x, side, offset, speed, size } = shards[i];
      const life = (elapsed * speed + offset) % 1;
      const progress = 4 * life * (1 - life);
      const h = rock ? progress * (0.28 + size * 1.19) * burst - 0.34 : life * (1.9 + size * 2.3);
      const z = side * width * (rock ? 0.84 : 0.48) + Math.sin(i + life * 3.4) * life * 0.57;
      const scale = strength * (rock ? 0.067 + 0.135 * size : progress * (0.012 + 0.023 * size));
      const spin = rock ? elapsed * (speed * 5) + i : 0.19 * Math.sin(i + elapsed);
      const u = Math.cos(spin) * scale,
        v = Math.sin(spin) * scale;
      const j = i * 16;
      matrices[j] = c * u;
      matrices[j + 1] = v;
      matrices[j + 2] = s * u;
      matrices[j + 4] = -c * v;
      matrices[j + 5] = u * (rock ? 1.49 : 2.1);
      matrices[j + 6] = -s * v;
      matrices[j + 8] = -s * scale;
      matrices[j + 10] = c * scale;
      matrices[j + 12] = x * c - z * s;
      matrices[j + 13] = h;
      matrices[j + 14] = x * s + z * c;
    }
    mesh.thinInstanceBufferUpdated("matrix");
  };
}

export function createSundering(scene: Scene, low: boolean) {
  const root = new TransformNode("sundering", scene);
  const floor = splitFloor(root, low);
  const scatter = debris(root, low);
  return {
    update(elapsed: number, strength: number, angle: number, width: number) {
      floor(elapsed, strength, angle, width);
      scatter(elapsed, strength, width);
    },
    // The top material and flagstone texture belong to the original arena.
    dispose() {
      root.dispose();
    },
  };
}
