import {
  Color3,
  Constants,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexData,
} from "@babylonjs/core";
import { fighterCutout } from "./arena-visibility";

// Static architecture is assembled into a single vertex-coloured mesh per map.
// World-space shading keeps the masonry in scale even on the tall cliff faces.
const vert = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec3 p,n;
varying vec4 tint;
void main(){
 p=position;n=normal;tint=color;
 gl_Position=worldViewProjection*vec4(position,1.);
}`;
const frag = `
precision highp float;
varying vec3 p,n;
varying vec4 tint;
uniform sampler2D stone;
uniform vec3 lightColor;
uniform vec3 cameraPosition,fighter;
${fighterCutout}
uniform float time;
void main(){
 if(coversFighter(p,cameraPosition,fighter,1.56,4.))discard;
 vec3 N=normalize(n);
 vec2 uv=abs(N.y)>.6?p.xz:vec2(dot(p.xz,vec2(N.z,-N.x)),p.y);
 vec3 grain=texture2D(stone,uv*.057).rgb;
 float l=.54+.48*max(0.,dot(N,normalize(vec3(-.6,.93,-.42))))+.13*N.y;
 float depth=smoothstep(-6.,2.,p.y);
 vec3 c=tint.rgb*(grain.r*1.25+.49)*l;
 c+=lightColor*(.12+.8*(1.-depth))*(.45+.35*grain.r-.21*N.y);
 c+=vec3(.11,.15,.23)*max(N.z,0.)*.35;
 if(tint.a>.5)c=tint.rgb*(1.12+.15*sin(time*2.7+p.x+p.z));
 c=mix(c,vec3(.075,.054,.113),smoothstep(35.,74.,length(p.xz))*.89);
 gl_FragColor=vec4(c,1.);
}`;

// Camera-facing additive cards use the same draw for coals, halos and drifting sparks.
const glowVertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 view,projection;
uniform vec3 cameraPosition,fighter;
uniform float time;
varying vec2 q;
varying vec3 rgb;
void main(){
 float seed=position.x*37.+position.z*71.+position.y;
 float f=fract(time*.37+seed);
 vec3 p=position;
 q=uv;rgb=color.rgb;
 float size=color.a;
 if(size<.24){
   p.y+=f*2.9;p.x+=.38*sin(seed+f*3.);rgb*=sin(f*3.14159);
 }else size*=1.+.059*sin(seed+time*8.)+.041*cos(seed+time*11.);
 vec4 v=view*vec4(p,1.);
 vec3 axis=normalize(cameraPosition-fighter);
 if(fighter.y>0. && dot(axis,p-fighter)>0. && length(cross(axis,p-fighter))<1.8)rgb=vec3(0.);
 v.xy+=q*size;
 gl_Position=projection*v;
}`;
const glowPixel = `
precision highp float;
varying vec2 q;
varying vec3 rgb;
void main(){
 float d=max(0.,1.-length(q));
 gl_FragColor=vec4(rgb*d*d*(.48+pow(d,6.)*1.6),1.);
}`;
export function fortress(scene: Scene, root: TransformNode, stone: Texture, cold: boolean, low: boolean, fighter = new Vector3(0,-100,0)) {
  const pos: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const cards: number[] = [],
    tints: number[] = [],
    uv: number[] = [],
    faces: number[] = [];
  const dark = 0x202235,
    rock = 0x414059,
    iron = 0x333045,
    gold = cold ? 0xb9a16c : 0xc28448;
  const fire = cold ? 0x37ffe8 : 0xff781d,
    white = cold ? 0xbaffff : 0xffde82;
  const rgb = (c: number) => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  let seed = 217;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function glow(x: number, y: number, z: number, r: number, c: number) {
    const k = cards.length / 3,
      color = rgb(c);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      cards.push(x, y, z);
      uv.push(a, b);
      tints.push(...color, r);
    }
    faces.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Faceted frusta with duplicated normals along hard edges.
  function drum(
    x: number,
    y: number,
    z: number,
    r: number,
    top: number,
    h: number,
    c: number,
    sides = 8,
    lit = false,
    turn = 0,
  ) {
    const color = rgb(c),
      step = (Math.PI * 2) / sides;
    for (let i = 0; i < sides; i++) {
      const a = i * step + turn,
        b = a + step;
      const k = pos.length / 3;
      for (const [angle, radius, dy] of [
        [a, r, 0],
        [b, r, 0],
        [b, top, h],
        [a, top, h],
      ]) {
        pos.push(x + Math.cos(angle) * radius, y + dy, z + Math.sin(angle) * radius);
        normals.push(Math.cos(a + step / 2), (r - top) / h, Math.sin(a + step / 2));
        colors.push(...color, lit ? 1 : 0);
      }
      indices.push(k, k + 2, k + 1, k, k + 3, k + 2);
      if (top > 0) {
        pos.push(
          x,
          y + h,
          z,
          x + top * Math.cos(a),
          y + h,
          z + top * Math.sin(a),
          x + top * Math.cos(b),
          y + h,
          z + top * Math.sin(b),
        );
        for (let j = 0; j < 3; j++) {
          normals.push(0, 1, 0);
          colors.push(...color, lit ? 1 : 0);
        }
        indices.push(k + 4, k + 6, k + 5);
      }
    }
  }
  const block = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    turn = 0,
    lit = false,
  ) => {
    const k = pos.length / 3,
      color = rgb(c),
      cs = Math.cos(turn),
      sn = Math.sin(turn);
    const box = unitBox;
    for (let i = 0; i < box.positions!.length; i += 3) {
      const v = box.positions!,
        n = box.normals!;
      pos.push(x + cs * v[i] * w - sn * v[i + 2] * d, y + v[i + 1] * h, z + sn * v[i] * w + cs * v[i + 2] * d);
      normals.push(cs * n[i] - sn * n[i + 2], n[i + 1], sn * n[i] + cs * n[i + 2]);
      colors.push(...color, lit ? 1 : 0);
    }
    for (const i of box.indices!) indices.push(k + i);
  };
  const unitBox = VertexData.CreateBox({ size: 1 });
  // Three receding shelves, with channels of open water or magma between them.
  for (let layer = 0; layer < (low ? 2 : 3); layer++) {
    const count = layer ? 68 : 90;
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * (i + rand() * 0.45)) / count,
        s = Math.sin(a),
        c = Math.cos(a);
      const edge = cold ? 21 : Math.min(29 / Math.abs(c), 17 / Math.abs(s));
      const r = edge + 6 + rand() * 5 + layer * 12;
      const h = rand() * 6 + layer * 5;
      const w = 1.3 + rand() * 2.2 + layer * 0.6;
      drum(r * c, -7, r * s, w * 1.28, w * 0.81, h + 1, rand() > 0.42 ? dark : iron, 5, false, a);
      if (i % 4 === 0) glow(r * c, -4.8, r * s, 5, fire);
    }
  }
  function beacon(x: number, y: number, z: number, scale: number, team = fire) {
    drum(x, y, z, 1.35 * scale, 1.62 * scale, 0.52 * scale, iron);
    drum(x, y + 0.51 * scale, z, 1.65 * scale, 1.65 * scale, 0.13 * scale, gold);
    drum(x, y + 0.62 * scale, z, 1.43 * scale, 1.31 * scale, 0.11 * scale, team, 12, true);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      drum(
        x + 1.4 * scale * Math.cos(a),
        y + 0.63 * scale,
        z + 1.4 * scale * Math.sin(a),
        0.21 * scale,
        0,
        1.04 * scale,
        gold,
        4,
      );
    }
    drum(x, y + 0.75 * scale, z, 0, 0.54 * scale, 0.83 * scale, team, 5, true);
    drum(x, y + 1.58 * scale, z, 0.54 * scale, 0, 1.3 * scale, team, 5, true);
    glow(x, y + 1.65 * scale, z, 4.7 * scale, team);
    for (let j = 0; j < (low ? 3 : 12); j++)
      glow(
        x + (rand() - 0.5) * scale,
        y + scale * (1 + rand()),
        z + (rand() - 0.5) * scale,
        0.06 + rand() * 0.11,
        white,
      );
  }
  function tower(x: number, z: number, y: number, team = fire) {
    drum(x, -7, z, 3.55, 2.52, y + 6.6, dark, 12);
    for (const dy of [-3.6, -1.2, -0.54]) drum(x, y + dy, z, 2.84, 2.94, 0.18, gold, 12);
    drum(x, y - 0.4, z, 2.75, 3.06, 0.4, rock, 12);
    for (let j = 0; j < 12; j++) {
      const a = (Math.PI * j) / 6;
      const u = Math.cos(a),
        v = Math.sin(a);
      block(x + 2.56 * u, y - 2.36, z + 2.56 * v, 0.5, 5.9, 0.61, iron, a);
      block(x + 2.89 * u, y - 2.35, z + 2.89 * v, 0.1, 1.72, 0.22, team, a, true);
      drum(x + 2.54 * u, y, z + 2.54 * v, 0.42, 0.29, 0.88, gold, 4, false, a);
      drum(x + 2.54 * u, y + 0.88, z + 2.54 * v, 0.3, 0, j % 3 === 0 ? 1.95 : 0.53, iron, 4, false, a);
    }
    beacon(x, y, z, 1, team);
  }

  if (cold) {
    for (let i = 0; i < 8; i++)
      tower(32 * Math.cos((i * Math.PI) / 4), 32 * Math.sin((i * Math.PI) / 4), i % 2 ? 3 : 6);
  } else {
    for (const s of [-1, 1]) {
      const team = s < 0 ? 0x2aabff : 0xff3924;
      for (const t of [-1, 1]) {
        tower(s * 34, t * 9, 4.2, team);
        tower(s * 24, t * 23, 4, fire);
        tower(s * 9, t * 25, 6, fire);
        for (let i = 0; i < 9; i++) {
          const x = s * (i + 0.5) * 3;
          block(x, -3, t * 24, 2.95, 9, 2, iron);
          block(x, 1.52, t * 24, 3, 0.18, 2.16, gold);
          block(x, 2, t * 24, 1.55, 1, 1.8, rock);
          block(x, -0.97, t * 22.96, 0.21, 2.4, 0.15, fire, 0, true);
          glow(x, -1, t * 22.7, 1.6, fire);
        }
        // Gilded chains sag over the chasm, between the team's gate towers.
        for (let i = 0; i < 35; i++) {
          const f = i / 35;
          block(34, 3.8 - 2.8 * Math.sin(f * Math.PI), t * f * 9, i % 2 ? 0.28 : 0.12, 0.19, 0.38, gold);
        }
      }
      tower(39 * s, 0, 9, team);
    }
    const bowl = new StandardMaterial("blackened brass", scene);
    bowl.diffuseColor.set(0.36, 0.19, 0.09);
    for (const x of [-27, -15, 15, 27])
      for (const side of [-1, 1]) {
        const high = Math.abs(x) === 15,
          z = side * (high ? 4.8 : 11),
          y = high ? 5.3 : 0;
        drum(x, y, z, 0.54, 0.34, 0.45, iron);
        drum(x, y + 0.44, z, 0.32, 0.21, 1.18, gold);
        const cup = MeshBuilder.CreateCylinder(
          "brazier-bowl-" + x + "-" + z,
          { diameterBottom: 0.49, diameterTop: 1.04, height: 0.48, tessellation: 10 },
          scene,
        );
        cup.parent = root;
        cup.position.set(x, y + 1.79, z);
        cup.material = bowl;
        cup.isPickable = false;
        beacon(x, y + 2, z, 0.36);
        glow(x, y + 2.6, z, 2.4, 0xff5609);
      }
  }

  // Reinforce the exact server outline with a sunken cornice and keyed capstones.
  if (!cold) {
    const boundary = scene.getMeshByName("lower-arena")!.getVerticesData("position")!;
    for (let i = 0; i < 40; i++) {
      const a = 3 + i * 3,
        b = 3 + ((i + 1) % 40) * 3;
      const x = (boundary[a] + boundary[b]) * 0.5,
        z = (boundary[a + 2] + boundary[b + 2]) * 0.5;
      const dx = boundary[b] - boundary[a],
        dz = boundary[b + 2] - boundary[a + 2],
        len = Math.hypot(dx, dz),
        angle = Math.atan2(dz, dx);
      const u = dz / len,
        v = -dx / len;
      block(x, -3, z, len + 0.32, 5.97, 1.3, iron, angle);
      block(x + 0.28 * u, 0.35, z + 0.28 * v, len + 0.12, 0.11, 0.73, rock, angle);
      block(x - 0.17 * u, 0.36, z - 0.17 * v, len + 0.14, 0.12, 0.115, gold, angle);
      block(x + 0.69 * u, 0.38, z + 0.69 * v, len + 0.09, 0.08, 0.08, gold, angle);
      block(x + 0.74 * u, -0.67, z + 0.74 * v, len, 0.097, 0.14, fire, angle, true);
      const count = Math.ceil(len / 1.3);
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count - 0.5;
        block(x + t * dx + 0.44 * u, 0.456, z + t * dz + 0.44 * v, len / count - 0.07, 0.122, 0.52, iron, angle);
        block(x + t * dx + 0.44 * u, 0.53, z + t * dz + 0.44 * v, 0.105, 0.05, 0.105, gold, angle + 0.7854);
      }
    }
    for (const s of [-1, 1]) {
      const team = s < 0 ? 0x2aabff : 0xff3924;
      for (const t of [-1, 1]) {
        // Embossed starting lanes and pools of light under the two gate standards.
        const x = s * 25;
        for (let j = 0; j < 3; j++) {
          block(
            x - s * (3.48 + j * 0.72),
            0.04,
            t * 0.46,
            0.155,
            0.023,
            1.15,
            j === 1 ? gold : team,
            -t * s * 0.64,
            true,
          );
        }
        glow(x, 0.12, t * 2.7, 2.4, team);
      }
    }
  }
  function batch(name: string, p: number[], idx: number[], c: number[], vs: string, fs: string, alpha: boolean) {
    const m = new Mesh(name, scene),
      v = new VertexData();
    v.positions = p;
    v.indices = idx;
    v.colors = c;
    if (alpha) v.uvs = uv;
    else v.normals = normals;
    v.applyToMesh(m);
    m.parent = root;
    m.isPickable = false;
    m.freezeWorldMatrix();
    const shader = new ShaderMaterial(
      name,
      scene,
      { vertexSource: vs, fragmentSource: fs },
      {
        attributes: ["position", "color", alpha ? "uv" : "normal"],
        uniforms: ["worldViewProjection", "view", "projection", "time", "lightColor", "cameraPosition", "fighter"],
        samplers: alpha ? [] : ["stone"],
        needAlphaBlending: alpha,
      },
    );
    shader.backFaceCulling = false;
    shader.setVector3("fighter", fighter);
    if (alpha) {
      shader.alphaMode = Constants.ALPHA_ONEONE;
      shader.disableDepthWrite = true;
    } else
      shader
        .setTexture("stone", stone)
        .setColor3("lightColor", cold ? new Color3(0.01, 0.38, 0.48) : new Color3(0.73, 0.135, 0.021));
    m.material = shader;
    return shader;
  }
  const walls = batch(root.name + "-fortress", pos, indices, colors, vert, frag, false);
  const lights = batch(root.name + "-embers", cards, faces, tints, glowVertex, glowPixel, true);
  return (time: number) => {
    walls.setFloat("time", time);
    lights.setFloat("time", time);
  };
}
