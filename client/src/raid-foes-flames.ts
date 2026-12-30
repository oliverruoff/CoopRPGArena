import { Color3, Constants, Mesh, ShaderMaterial, Vector3, VertexData } from "@babylonjs/core";

// Emitters follow bones in the same draw as the sparks. Offsets are applied
// in view space so flame tips remain readable from the steep combat camera.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 motion;
uniform mat4 world, view, projection;
uniform vec3 pulse;
varying vec2 vUV;
varying vec3 vLife;
#include<bonesDeclaration>
void main() {
  mat4 finalWorld = world;
  #include<bonesVertex>
  float seed = motion.z;
  float t = pulse.x * (0.82 + .28 * sin(seed)) + seed;
  float life = fract(t * .93);
  float scale = length(world[0].xyz);
  vec4 p = view * finalWorld * vec4(position, 1.);
  float spark = step(0., -motion.y);
  float heat = pulse.y * .18 + pulse.z * .57;
  float h = abs(motion.y) * (1. + heat + .17 * sin(t * 11.));
  vec2 q = vec2((uv.x - .5) * motion.x, (uv.y - .26) * h);
  q.x += uv.y * motion.x * (.14 * sin(7. * t + uv.y * 6.) + .16 * sin(5. * t));
  q += spark * vec2(.036 * sin(5. * t), .4 * life);
  p.xy += q * scale;
  vUV = uv;
  vLife = vec3(t, motion.w * (1. + heat) * mix(1., sin(3.14159 * life), spark), spark);
  gl_Position = projection * p;
}`;

const fragmentSource = `
precision highp float;
varying vec2 vUV;
varying vec3 vLife;
uniform vec3 tint;
void main() {
  float t = vLife.x;
  vec2 uv = vUV;
  float n = sin(uv.y * 19. - t * 9.) * sin(uv.x * 17. + t * 3.);
  vec2 p = vec2(abs(2. * uv.x - 1.) * (1. + uv.y * .76), (uv.y - .31) * 1.42);
  float core = 1. - smoothstep(.16, .95, length(p) + .125 * n);
  core *= smoothstep(0., .28, uv.y) * (1. - smoothstep(.62, 1., uv.y));
  vec3 c = mix(tint, vec3(1., .86, .48), .59 * core + .18 * vLife.z);
  gl_FragColor = vec4(c, core * vLife.y);
}`;

const colors: Record<string, string> = {
  mc_12118: "#ad54ff", mc_12119: "#906dff", mc_12259: "#ff4511", mc_12264: "#488aff",
  mc_12098: "#ff9f14", mc_11662: "#ffaf32", mc_11663: "#56ffc1", mc_12018: "#ff7627",
  mc_12101: "#524cff", mc_12076: "#ffbb34", mc_11667: "#ff2801", mc_11668: "#ffc222",
};

export function moltenFlames(body: Mesh, rig: string, kind: string, elite: boolean) {
  const mesh = new Mesh(body.name + "-glow", body.getScene());
  mesh.isPickable = false;
  mesh.parent = body;
  mesh.skeleton = body.skeleton;
  mesh.numBoneInfluencers = 1;
  const shader = new ShaderMaterial(mesh.name, body.getScene(), {vertexSource, fragmentSource}, {
    attributes: ["position", "uv", "motion"], uniforms: ["world", "view", "projection", "pulse", "tint"],
    needAlphaBlending: true,
  });
  mesh.material = shader;
  shader.setColor3("tint", Color3.FromHexString(colors[kind] ?? "#ff460a"));
  shader.backFaceCulling = false;
  shader.disableDepthWrite = true;
  shader.alphaMode = Constants.ALPHA_ADD;

  const positions: number[] = [], uvs: number[] = [], indices: number[] = [], motion: number[] = [];
  const bones: number[] = [], weights: number[] = [];
  function emit(bone: number, x: number, y: number, z: number, w: number, h: number, light: number) {
    const n = positions.length / 3;
    for (let i = 0; i < 4; i++) {
      positions.push(x, y, z);
      bones.push(bone, 0, 0, 0);
      weights.push(1, 0, 0, 0);
      motion.push(w, h, n * 1.238, light);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const boss = body.scaling.y > 3.3;
  const count = boss ? 28 : elite ? 14 : 8;
  const radius = rig === "hound" || rig === "rock" ? .47 : .28;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, r = radius * (.86 + .21 * Math.sin(i * 5));
    const s = .009 + .009 * Math.sin(i * 4.7) ** 2;
    emit(0, r * Math.cos(a), .17 + .14 * Math.sin(a * 2), r * Math.sin(a), s, -s * 2.7, .95);
  }

  for (const side of [-1, 1]) {
    const hand = side < 0 ? 2 : 3;
    switch (rig) {
      case "lord":
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * i / 6;
          emit(0, side * .22 * Math.sin(a), .07, .22 * Math.cos(a), .13, .29, .68);
          emit(1, side * (.14 + i * .026), .75 + i * .026, .085, .116, .21, .71);
        }
        emit(hand, side * .26, .49, -.09, .17, .32, .94);
        emit(9, -.35 + side * .126, .841, -.215, .1, .17, .78);
        break;
      case "fire":
        for (let i = 0; i < 5; i++) {
          emit(1, side * i * .063, .63, -.018, .22, .39 - i * .02, .7);
          emit(0, side * .03 * i, .18 + i * .045, 0, .15, .41, .67);
        }
        emit(hand, side * .35, .42, -.14, .21, .39, .87);
        emit(1, side * .32, .76, .13, .22, .34, .87);
        break;
      case "rock":
        emit(hand, side * .49, .43, -.17, .22, .29, .65);
        emit(0, side * .16, .12, -.15, .28, .4, .58);
        break;
      case "hound":
        emit(hand + 4, side * .186, .54, -.635, .14, .2, .75);
        emit(0, side * .09, .85, .075, .14, .21, .52);
        break;
      case "giant":
        emit(hand, side * .41, .29, -.17, .19, .23, .6);
        emit(1, side * .21, .84, .1, .14, .27, .61);
        break;
      case "waker":
        emit(hand, side * .19, .22, -.14, .12, .19, .6);
        if (boss) emit(1, side * .186, .68, .01, .13, .24, .65);
        break;
      case "imp":
        emit(hand, side * .28, .38, -.19, .18, .29, .7);
        break;
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  data.matricesIndices = bones;
  data.matricesWeights = weights;
  data.applyToMesh(mesh);
  mesh.setVerticesData("motion", motion, false, 4);
  const pulse = new Vector3();
  return {
    set isVisible(value: boolean) { mesh.isVisible = value; },
    update(time: number, heat: number, windup: number) {
      shader.setVector3("pulse", pulse.set(time, heat, windup));
    },
  };
}
