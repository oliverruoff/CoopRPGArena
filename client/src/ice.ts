import { Mesh, MeshBuilder, ShaderMaterial, TransformNode, VertexData } from "@babylonjs/core";
import type { Point } from "./sculpt";

// Keep the caster legible through the centre. The crystal facets turn
// white at grazing angles, so the shield reads from any camera direction.
export function frostShield(root: TransformNode) {
  const scene = root.getScene();
  const shell = MeshBuilder.CreateSphere(root.name + "-frost-shield", { diameter: 2.44, segments: 16 }, scene);
  shell.parent = root;
  shell.isPickable = false;
  shell.material = new ShaderMaterial(shell.name + "-mat", scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldView, worldViewProjection;
      varying vec2 coord;
      varying float facing;
      void main() {
        vec3 n = normalize((worldView * vec4(position, 0.)).xyz);
        vec3 viewRay = normalize((worldView * vec4(position, 1.)).xyz);
        facing = -dot(n, viewRay);
        coord = uv;
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec2 coord;
      varying float facing;
      void main() {
        // Two offset lattices of hexagon centres tile the shell seamlessly.
        vec2 p = (coord - .5) * vec2(12., 6.);
        vec2 cell = vec2(1., 1.73205);
        vec2 a = mod(p, cell) - cell * .5;
        vec2 b = mod(p + cell * .5, cell) - cell * .5;
        vec2 q = abs(dot(a,a) < dot(b,b) ? a : b);
        float edge = max(q.x, dot(q, vec2(.5, .866025)));
        float seam = smoothstep(.5 - max(.036, fwidth(edge)), .5, edge);
        seam *= 1. - smoothstep(1.6, 2.55, abs(p.y));
        float rim = 1. - smoothstep(.06, .69, facing);
        float gleam = 1. - smoothstep(.02, .32, facing);
        vec3 ice = mix(vec3(.025,.43,.98), vec3(.24,.91,1.), rim);
        ice = mix(ice, vec3(.88,1.,1.), max(gleam, seam));
        gl_FragColor = vec4(ice, min(.96, .105 + .75 * rim + .26 * seam));
      }`,
  }, {
    attributes: ["position", "uv"],
    uniforms: ["worldView", "worldViewProjection"],
    needAlphaBlending: true,
  });
  return shell;
}

// Each crystal has flat faces, a dark foot and a bright tip. Batch a whole
// cluster into one mesh, including on bosses and in large packs.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec3 p;
varying vec4 tint;
void main() {
  p = position;
  tint = color;
  gl_Position = worldViewProjection * vec4(position, 1.);
}`;

const fragmentSource = `
precision highp float;
varying vec3 p;
varying vec4 tint;
void main() {
  vec4 ice = tint;
  #ifdef BLOCK
    // Narrow fractures and a broad diagonal glint across the cut faces.
    vec3 q = abs(vec3(p.x, p.y - 1.24, p.z));
    float edge = min(1.24-q.y, .96-min(q.x,q.z));
    float frost = 1.-smoothstep(.06,.33,edge);
    float d = dot(p,vec3(.62,-.54,.48));
    float glint = 1.-smoothstep(.0,.13,abs(d+.82));
    float crack = abs(d + .39 + .19*abs(p.y-.73) - .36*abs(p.x+.21) + .09*abs(p.z+.51));
    float vein = 1.-smoothstep(.002,.013+fwidth(crack)*.5,crack);
    float light = .4*frost+.22*glint+.65*vein;
    ice.rgb = mix(ice.rgb,vec3(.92,1.,1.),light);
    ice.a = min(1.,ice.a+light*.64);
  #endif
  gl_FragColor = ice;
}`;

export function sculptIce(root: TransformNode, block: boolean) {
  const scene = root.getScene();
  const mesh = new Mesh(root.name + (block ? "-ice-block" : "-ice-spikes"), scene);
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  function face(points: Point[], shade: number, alpha = 1) {
    const first = positions.length / 3;
    for (const [x, y, z] of points) {
      positions.push(x, y, z);
      const light = shade + (block ? y * .11 : y * .63);
      colors.push(.02 + light * light * .56, .34 + light * .58, .78 + light * .3, alpha);
    }
    for (let i = 2; i < points.length; i++) indices.push(first, first + i - 1, first + i);
  }
  if (block) {
    // Broad square faces with a bevel on all twelve edges.
    const layer = (y: number, r: number, s: number): Point[] => [
      [-s,y,-r], [s,y,-r], [r,y,-s], [r,y,s], [s,y,r], [-s,y,r], [-r,y,s], [-r,y,-s],
    ];
    const base = layer(.01, .85, .72), lower = layer(.16, .96, .77);
    const upper = layer(2.31, .96, .77), cap = layer(2.48, .82, .7);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      face([base[i], base[j], lower[j], lower[i]], .65, .95);
      face([lower[i], lower[j], upper[j], upper[i]], i % 2 ? .79 : i % 4 ? .12 : .38, i % 2 ? .86 : .49);
      face([upper[i], upper[j], cap[j], cap[i]], .82, .92);
    }
    face(cap, .47, .55);
  } else {
    const facetAngle = 2 * Math.PI / 5;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const x = Math.cos(angle), z = Math.sin(angle);
      const tall = i % 2 === 0;
      const width = tall ? .23 : .15;
      const h = (tall ? .99 : .56) + .17 * Math.sin(i * 2.21);
      const tip: Point = [x * .91 + .09 * z, h, z * .91 - .09 * x];
      const ring = (radius: number, y: number, w: number): Point[] =>
        Array.from({length: 5}, (_, j) => [
          x * radius + w * Math.cos(j * facetAngle + angle), y, z * radius + w * Math.sin(j * facetAngle + angle),
        ]);
      const foot = ring(.52, -.025, width), waist = ring(.64, h * .37, width * .88);
      for (let k = 0; k < 5; k++) {
        const j = (k + 1) % 5;
        const shade = [.34, .05, .49, .21, .66][k];
        face([foot[k], foot[j], waist[j], waist[k]], shade);
        face([waist[k], waist[j], tip], shade + .12);
      }
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.colors = colors;
  data.applyToMesh(mesh);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.material = new ShaderMaterial(mesh.name + "-mat", scene, { vertexSource, fragmentSource }, {
    attributes: ["position", "color"],
    uniforms: ["worldViewProjection"],
    defines: block ? ["#define BLOCK"] : [],
    needAlphaBlending: block,
  });
  return mesh;
}
