import {
  Camera, Color4, DirectionalLight, Engine, FreeCamera, HemisphericLight,
  MeshBuilder, Scene, ShaderMaterial, TransformNode, Vector3,
} from "@babylonjs/core";
import { moltenRigs, sculptRaidEnemy } from "./raid-foes";
import { sculptNaxxEnemy, naxxFrame, naxxKinds } from "./naxx-foes";
import { inNaxx } from "./raid-campaign";

// One plinth draw: concentric basalt steps, brass teeth and an inset lava seam.
function pedestal(scene: Scene) {
  const mesh = MeshBuilder.CreateCylinder("molten-plinth", {
    diameter: 1.07, height: .097, tessellation: 64,
  }, scene);
  mesh.position.y = -.048;
  const shader = new ShaderMaterial(mesh.name, scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec3 p;
      void main() {
        p = position;
        gl_Position = worldViewProjection * vec4(position, 1.);
      }`,
    fragmentSource: `
      precision highp float;
      varying vec3 p;
      void main() {
        float r = length(p.xz);
        float a = atan(p.x, p.z);
        float grit = .85 + .15 * sin(dot(p.xz, vec2(112., 83.))) * sin(89. * r + sin(62. * p.z));
        float seams = smoothstep(.87, .96, cos(16. * a));
        vec3 brass = vec3(.83, .46, .16) * (.78 + .22 * cos(a));
        vec3 stone = vec3(.25, .156, .146) * grit;
        vec3 c = stone * (.24 + .76 * smoothstep(.16, .43, r));
        if (r > .407) c = mix(brass, stone, smoothstep(.418, .426, r));
        if (r > .445) c = mix(stone * 1.32, brass, seams);
        if (r > .49) c = brass;
        if (r > .505) c = stone;
        if (p.y < .047) {
          c = stone * (.57 + .25 * cos(a)) * (1. - .6 * seams);
          c += vec3(1., .32, .03) * (.84 - .64 * seams)
             * (1. - smoothstep(.002, .017, abs(p.y + .008)));
          c += brass * smoothstep(.029, .045, p.y);
        }
        gl_FragColor = vec4(${inNaxx ? "c.bgr * vec3(1.,1.62,1.)" : "c"}, 1.);
      }`,
  }, {attributes: ["position"], uniforms: ["worldViewProjection"]});
  mesh.material = shader;
}

function createStage() {
  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "raid-model-preview";
  canvas.tabIndex = 0;
  canvas.title = "Drag or use the arrow keys to rotate";
  canvas.setAttribute("role", "slider");
  canvas.setAttribute("aria-label", "Rotate model");
  canvas.setAttribute("aria-valuemin", "0");
  canvas.setAttribute("aria-valuemax", "360");
  canvas.style.cssText = `
    display:block; width:100%; height:auto; border-radius:inherit; touch-action:pan-y;
    cursor:grab; user-select:none; opacity:0;
    background:
      radial-gradient(ellipse 42% 9% at 50% 87%, #140708ba 30%, transparent),
      radial-gradient(ellipse at 48% 72%, #a74c22 0%, #572421 40%, #29131b 68%, #130b12 95%);
  `;
  const engine = new Engine(canvas, true, {alpha: true, stencil: false, loseContextOnDispose: true});
  if (inNaxx) canvas.style.background = "radial-gradient(ellipse at 48% 72%,#357684,#172f43 44%,#100e23 95%)";
  // A virtual scene keeps the live arena as Babylon's default scene.
  const scene = new Scene(engine, {virtual: true});
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.skipPointerMovePicking = scene.skipPointerDownPicking = scene.skipPointerUpPicking = true;
  const camera = new FreeCamera("stage", new Vector3(0, 2.92, -10), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.setTarget(new Vector3(0, .45, 0));
  const fill = new HemisphericLight("fill", new Vector3(.3, 1, .2), scene);
  fill.intensity = .84;
  fill.groundColor.set(.47, .32, .38);
  const key = new DirectionalLight("key", new Vector3(.65, -1, .52), scene);
  key.intensity = .87;
  key.diffuse.set(1, .89, .78);
  const rim = new DirectionalLight("rim", new Vector3(-.25, -.1, -1), scene);
  rim.diffuse.set(.54, .74, 1);
  rim.intensity = .6;
  pedestal(scene);
  return {engine, scene, camera, canvas};
}

// Reuse the WebGL context across synchronous chapter and guard changes. Closing
// the guide entirely releases the context, textures, rig and frame callback.
let stage: ReturnType<typeof createStage> | undefined;
let unmount: (() => void) | undefined;

export function mountPreview(host: HTMLElement, kind: string): () => void {
  unmount?.();
  const rig = moltenRigs.get(kind as `mc_${number}`);
  if (!rig && !naxxKinds.includes(kind)) return () => {};
  // On devices without a spare WebGL context the host's portrait remains.
  try { stage ??= createStage(); } catch { return () => {}; }
  const {engine, scene, camera, canvas} = stage;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const actor = new TransformNode("turntable", scene);
  actor.metadata = {raidPhase: 1};
  const body = (inNaxx ? sculptNaxxEnemy : sculptRaidEnemy)(actor, kind, 2.4, false);
  actor.scaling.setAll(1 / body.scaling.y);
  canvas.dataset.kind = kind;
  canvas.style.opacity = "0";
  canvas.style.cursor = "grab";
  canvas.style.transition = reduced ? "" : "opacity 180ms ease-out";
  host.append(canvas);
  let angle = rig === "lord" ? .2 : rig === "hound" ? .42 : .48;
  let dragging = -1, lastX = 0, lastFrame = 0, raf = 0, ready = false;
  function orient() {
    actor.rotation.y = angle;
    actor.position.x = rig === "lord" ? .078 * Math.cos(angle) : 0;
    const frame = inNaxx ? naxxFrame(kind) : rig === "hound" ? .78 + .31 * Math.sin(angle) ** 2 :
      rig === "rock" ? .84 : rig === "lord" ? .75 : .694;
    camera.orthoLeft = camera.orthoBottom = -frame;
    camera.orthoRight = camera.orthoTop = frame;
    canvas.setAttribute("aria-valuenow", String(Math.round((angle * 180 / Math.PI % 360 + 360) % 360)));
    if (!raf) raf = requestAnimationFrame(render);
  }
  function render(now: number) {
    raf = 0;
    if (!ready || !reduced) raf = requestAnimationFrame(render);
    if (!reduced && now - lastFrame < 1000 / (dragging < 0 ? 24 : 40)) return;
    if (!host.clientWidth) return;
    if (!ready) {
      // Reduced motion gets a still frame, so wait for all material variants
      // (including the animated embers) to finish compiling.
      if (!scene.meshes.every(mesh => mesh.getTotalVertices()) || !scene.isReady()) return;
      const resolution = Math.min(544, Math.max(192, Math.ceil(host.clientWidth * devicePixelRatio)));
      engine.setSize(resolution, resolution);
    }
    lastFrame = now;
    engine.beginFrame();
    scene.render();
    engine.endFrame();
    if (!ready) {
      canvas.style.opacity = "1";
      ready = true;
    }
  }
  canvas.onpointerdown = e => {
    if (e.button || !e.isPrimary) return;
    dragging = e.pointerId;
    lastX = e.clientX;
    canvas.setPointerCapture(dragging);
    canvas.style.cursor = "grabbing";
  };
  canvas.onpointermove = e => {
    if (dragging !== e.pointerId) return;
    angle -= (e.clientX - lastX) * Math.PI * 1.55 / canvas.clientWidth;
    lastX = e.clientX;
    orient();
  };
  canvas.onlostpointercapture = () => {
    dragging = -1;
    canvas.style.cursor = "grab";
  };
  canvas.onkeydown = e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    angle += (e.key === "ArrowRight" ? 1 : -1) * Math.PI / 12;
    orient();
  };
  orient();
  function cleanup() {
    if (unmount !== cleanup) return;
    unmount = undefined;
    cancelAnimationFrame(raf);
    actor.dispose(false, true);
    canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = canvas.onkeydown = null;
    canvas.remove();
    queueMicrotask(() => {
      if (unmount || stage?.scene !== scene) return;
      scene.dispose();
      engine.dispose();
      stage = undefined;
    });
  }
  return unmount = cleanup;
}
