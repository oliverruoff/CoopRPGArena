import {
  Color3, Color4, Constants, DynamicTexture, Effect, Mesh, MeshBuilder, ParticleSystem,
  PostProcess, Scene, ShaderMaterial, Texture, Vector3, type Camera, type TransformNode,
} from "@babylonjs/core";
import { inNaxx, inSpire } from "./raid-campaign";
import { chamber } from "./naxx-terrain-floor";
import { spirePalette } from "./spire-terrain";
import { vaults } from "./raid-terrain-floor";

// Keep the focus plane sharp while the foreground and distant architecture
// scatter light. The same spiral samples also catch the glowing metal inlays.
Effect.ShadersStore.raidLensFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, depthSampler;
uniform vec3 tint;
uniform float time, focus, farPlane, aspect, kick;
void main(){
  vec2 p = vUV - .5;
  float z = texture2D(depthSampler, vUV).r * farPlane;
  float blur = smoothstep(.16, .86, abs(z - focus) / max(4., z));
  vec3 c = texture2D(textureSampler, vUV).rgb;
  vec3 sum = c, glow = vec3(0.);
  vec2 spiral = vec2(.0, 1.);
  for (int i=0; i<12; ++i) {
    spiral = mat2(-.7374, .6755, -.6755, -.7374)*spiral;
    vec2 d = spiral * (vec2(1./aspect, 1.) * (.0011 + .0055*blur)) * sqrt((float(i)+1.)/12.);
    vec3 tap = texture2D(textureSampler, vUV+d).rgb;
    sum += tap;
    glow += max(tap - .62, 0.) * tap;
  }
  c = mix(c, sum/13., .18 + .81*blur);
  c += glow * .063;
  float fog = smoothstep(focus+1., focus+30., z);
  vec3 mist = tint * (.13 + .15*max(0.,1.-abs(p.y)*3.)) + vec3(.034,.024,.054);
  c = mix(c, mist, fog*.58);
  c = max(vec3(0.), (c-.29)*1.09+.28);
  c += tint * kick * (.17 + .13 * c);
  c *= 1.06 - .62*smoothstep(.07,.49,dot(p,p));
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))+fract(time)));
  gl_FragColor = vec4(c + (grain-.5)*.021, 1.);
}`;

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 p;
void main() {
  p = uv * 2. - 1.;
  gl_Position = worldViewProjection * vec4(position,1.);
}`;

// A moving corona behind the principal, with the eclipse cut into it in
// the Moon Court. The same geometry faces the lens during a reverse angle.
const corona = `
precision highp float;
varying vec2 p;
uniform float time, eclipse, kick;
uniform vec3 tint;
void main(){
  float r = length(p);
  float a = atan(p.y,p.x);
  float shafts = .82 + .09*sin(17.*a+time*.31) + .065*sin(29.*a-time*.54)
               + .04*sin(73.*a+time*.91);
  float power = pow(max(0.,1.-r),2.2)*shafts*(.58+kick*.59);
  float edge = abs(r-.28);
  float aureole = .22*exp(-edge*21.) + .9*exp(-edge*195.);
  power = mix(power,power*smoothstep(.274,.284,r) + aureole,eclipse);
  gl_FragColor = vec4(tint + vec3(.15,.08,.04), power);
}`;

const circle = `
precision highp float;
varying vec2 p;
uniform float time, seals, progress, kick;
uniform vec3 tint;
void main(){
  float r = length(p);
  float a = atan(p.y,p.x) / 6.2831853 + .5;
  float i = floor(a*seals+.5);
  vec2 q = vec2((fract(a*seals+.5)-.5)*4.2/seals, r-.68);
  float lit = smoothstep(progress-.045,progress+.025,mod(i,seals)/seals+.11);
  float ring = min(abs(r-.52),abs(r-.84));
  float glyph = min(abs(length(q)-.119), abs(abs(q.x)+abs(q.y)-.078));
  float ray = exp(-180.*abs(r-.48)) * step(.54,fract(a*72.+time*.27));
  float brightness = .73*exp(-ring*155.) + .12*exp(-ring*22.) + ray;
  brightness += 1.38*exp(-glyph*149.)+.45*exp(-glyph*23.);
  gl_FragColor = vec4(tint, (.34+kick*.5)*max(0.,1.-r) + brightness*(.075+lit));
}`;

export function cinematicEffects(scene: Scene, camera: Camera, simple: boolean) {
  let tint = Color3.White(), time = 0, focus = 10, kick = 0;
  const engine = scene.getEngine();
  const caps = engine.getCaps();
  if (!simple && (caps.textureFloatRender || caps.textureHalfFloatRender)) {
    const depth = scene.enableDepthRenderer(camera).getDepthMap();
    const lens = new PostProcess("cinema", "raidLens", ["tint", "time", "focus", "farPlane", "aspect", "kick"],
      ["depthSampler"], 1, camera, Texture.BILINEAR_SAMPLINGMODE);
    lens.onApply = e => {
      e.setTexture("depthSampler", depth);
      e.setColor3("tint", tint);
      e.setFloat("time", time);
      e.setFloat("focus", focus);
      e.setFloat("farPlane", camera.maxZ);
      e.setFloat("aspect", engine.getAspectRatio(camera));
      e.setFloat("kick", kick);
    };
  }
  function light(mesh: Mesh, fragmentSource: string) {
    const m = new ShaderMaterial(mesh.name, scene, {vertexSource, fragmentSource}, {
      attributes: ["position", "uv"], needAlphaBlending: true,
      uniforms: ["worldViewProjection", "time", "tint", "seals", "progress", "eclipse", "kick"],
    });
    m.alphaMode = Constants.ALPHA_ADD;
    m.disableDepthWrite = true;
    m.backFaceCulling = false;
    mesh.material = m;
    return m;
  }
  const halo = MeshBuilder.CreatePlane("corona", {size: 1}, scene);
  halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const sun = light(halo, corona);
  const seal = MeshBuilder.CreateGround("circle", {width: 18, height: 18}, scene);
  seal.position.y = .016;
  const ring = light(seal, circle).setFloat("seals", inSpire || inNaxx ? 4 : 7);

  const tex = new DynamicTexture("cinder", 64, scene, false);
  const ctx = tex.getContext();
  const radial = ctx.createRadialGradient(32,32,0,32,32,32);
  radial.addColorStop(0, "#ffffff");
  radial.addColorStop(.18, "#ffffffcd");
  radial.addColorStop(.44, "#ffffff3a");
  radial.addColorStop(1, "#ffffff00");
  ctx.fillStyle = radial;
  ctx.fillRect(0,0,64,64);
  tex.update();
  const dust = new ParticleSystem("drift", simple ? 180 : 810, scene);
  dust.particleTexture = tex;
  dust.emitter = new Vector3(0, inNaxx ? 12 : 0, 0);
  dust.minEmitBox = new Vector3(-16, -1, -17);
  dust.maxEmitBox = new Vector3(16, 5, 14);
  dust.minLifeTime = 3;
  dust.maxLifeTime = 7;
  dust.updateSpeed = .016;
  dust.emitRate = simple ? 40 : 175;
  dust.preWarmCycles = 72;
  dust.preWarmStepOffset = 5;
  dust.minSize = .032;
  dust.maxSize = .164;
  dust.direction1 = new Vector3(-.6, inNaxx ? -3.2 : 1, .7);
  dust.direction2 = new Vector3(1, inNaxx ? -1 : 3.2, -.8);
  dust.colorDead = new Color4(0,0,0,0);
  dust.start();

  // Soft contact shadows anchor actors even when the arena shadow maps
  // are off. Share one material across all the casts on this stage.
  const shadow = new ShaderMaterial("contact", scene, {vertexSource, fragmentSource: `
    precision highp float;
    varying vec2 p;
    void main(){gl_FragColor=vec4(.014,.004,.031,.86*pow(max(0.,1.-length(p)),1.6));}
  `}, {attributes: ["position", "uv"], uniforms: ["worldViewProjection"], needAlphaBlending: true});
  shadow.disableDepthWrite = true;
  return {
    contact(parent: TransformNode, size: number) {
      const disc = MeshBuilder.CreateGround("shadow", {width: size*2.7, height: size*2.1}, scene);
      disc.parent = parent;
      disc.material = shadow;
      disc.position.y = .035;
      return disc;
    },
    setRoom(room: number) {
      const palette = inNaxx ? chamber(room) : inSpire ? spirePalette(room) : vaults[room-1];
      const {jewel} = palette;
      tint = Color3.FromInts(jewel >> 16, (jewel >> 8) & 255, jewel & 255);
      dust.color1 = Color4.FromColor3(tint, .94);
      dust.color2 = Color4.FromColor3(Color3.Lerp(tint, Color3.White(), .65), .7);
      sun.setFloat("eclipse", +(inSpire && room === 15));
    },
    frame(t: number, distance: number, pulse: number, progress: number, ritual: boolean, height: number, z: number) {
      time = t;
      focus = distance;
      kick = pulse;
      for (const m of [sun, ring]) m.setColor3("tint", tint).setFloat("time", t).setFloat("kick", kick);
      halo.position.set(0, height, z+5);
      seal.position.z = z;
      halo.scaling.setAll(Math.max(19, height * 3.5));
      seal.setEnabled(ritual);
      if (ritual) ring.setFloat("progress", progress);
    },
  };
}
