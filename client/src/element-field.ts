import { Mesh, ShaderMaterial, Vector2, VertexData, type Scene } from "@babylonjs/core";
import { bindSight, randomSource } from "./foliage";
import { vaultNoise } from "./raid-terrain-shaders";

// All layers use world metres and the same clock, including after a reconnect.
// The server supplies the shoreline position or the lava radius as 'value'.
const uniforms = `
precision highp float;
uniform float time, strength, value;
uniform vec2 axis;
uniform vec3 fighter, eye;
uniform sampler2D grain;
`;
const vertexHeader = `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection, view;
vec3 billboard(vec2 offset) {
  return vec3(offset,0.) * mat3(view);
}
`;

// One static draw for hundreds of independent, GPU-animated splashes or sparks.
export function sprayCards(scene: Scene, name: string, count: number) {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  const random = randomSource(3861);
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < count; i++) {
    const x = (i + .5) / count, y = random(), z = random();
    for (let j = 0; j < 4; j++) {
      positions.push(x, y, z);
      uvs.push(j % 2 ? 1 : -1, j > 1 ? 1 : -1);
    }
    const k = i * 4;
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  data.applyToMesh(mesh);
  return mesh;
}

export function elementField(scene: Scene) {
  const noise = vaultNoise(scene);
  const axis = new Vector2();
  const layers: [Mesh, ShaderMaterial][] = [];
  function layer(mesh: Mesh, vertex: string, fragment: string, alphaIndex: number | null = -4) {
    const material = new ShaderMaterial(mesh.name, scene, {
      vertexSource: uniforms + vertexHeader + vertex,
      fragmentSource: uniforms + fragment,
    }, {
      attributes: ["position", "uv", "normal"],
      uniforms: ["viewProjection", "view", "eye", "fighter", "time", "strength", "axis", "value"],
      samplers: ["grain"],
      needAlphaBlending: alphaIndex !== null,
    }, false);
    material.setTexture("grain", noise);
    material.onBindObservable.add(() => bindSight(material));
    material.backFaceCulling = false;
    material.disableDepthWrite = alphaIndex !== null;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    // Keep floor effects behind targeting guides and combat warnings.
    mesh.alphaIndex = alphaIndex ?? 0;
    layers.push([mesh, material]);
  }
  function update(elapsed: number, strength: number, angle: number, value: number) {
    axis.set(Math.cos(angle), Math.sin(angle));
    for (const [, material] of layers) {
      material.setFloat("time", elapsed).setFloat("strength", strength)
        .setVector2("axis", axis).setFloat("value", value);
    }
  }
  function dispose() {
    for (const [mesh, material] of layers) {
      mesh.dispose();
      material.dispose();
    }
    noise.dispose();
  }
  return { layer, update, dispose };
}
