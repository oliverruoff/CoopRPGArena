import {
  Camera, Color3, Color4, DirectionalLight, Engine, FreeCamera, HemisphericLight, MeshBuilder, Scene,
  ShaderMaterial, TransformNode, Vector3,
} from "@babylonjs/core";
import type { ArmorSet } from "./armor-sets";
import { createHero, poseHero } from "./heroes";
import { Sculpt } from "./sculpt";

// A single engraved face over the turned bronze base. The soft contact
// shadows are in local space, so rotating the plinth also rotates the feet.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 p;
void main(){
  p=position.xz;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec2 p;
uniform vec3 tint;
float stripe(float x,float w){return 1.-smoothstep(w,w+.005,abs(x));}
void main() {
  float r=length(p);
  if(r>.955)discard;
  float angle=atan(p.x,p.y);
  float rays=abs(cos(angle*6.));
  float highlight=sin(5.*angle+.7)*.09;
  vec3 gold=vec3(.89,.64,.34)*(1.+highlight);
  vec3 slate=mix(vec3(.12,.19,.28),vec3(.24,.34,.45),.34+.28*p.x-.36*p.y);
  vec3 face=slate+tint*(.27*exp(-4.*r*r)+.11*stripe(r-.835,.07));
  face=mix(face,gold,.46*stripe(r-.70-.07*pow(rays,8.),.003));
  face=mix(face,gold,stripe(r-.755,.005)*.75);
  face=mix(face,gold,stripe(r-.916,.009));
  face=mix(face,tint*1.1,stripe(r-.827,.008)*smoothstep(.20,.35,rays));
  face=mix(face,gold,stripe(abs(sin(angle*6.))*.102+abs(r-.829)*.58,.028));
  face=mix(face,tint*1.3,stripe(abs(sin(angle*6.))*.102+abs(r-.829)*.58,.014));
  face*=1.-.55*exp(-4.*dot(p,p));
  for (int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    vec2 delta=(p-vec2(.19*s,.077*s-.055))*vec2(5.,3.2);
    face*=1.-.96*exp(-dot(delta,delta));
  }
  gl_FragColor=vec4(face,1.);
}`;
export function makePlinth(root: TransformNode, color: string) {
  const scene = root.getScene();
  const base = new Sculpt(root, "dais");
  base.loft(
    "m#283753",
    [
      [-0.171, 0.95, 0.95],
      [-0.151, 0.988, 0.988],
      [-0.093, 0.924, 0.924],
      [-0.066, 0.925, 0.925],
      [-0.046, 0.985, 0.985],
      [-0.014, 0.982, 0.982],
    ],
    80,
  );
  for (const height of [-0.155, -0.047]) {
    base.loft(
      "m#d19550",
      [
        [height - 0.016, 0.968, 0.968],
        [height - 0.009, 0.994, 0.994],
        [height + 0.008, 0.996, 0.996],
        [height + 0.016, 0.976, 0.976],
      ],
      80,
    );
  }
  base.loft(
    "m#cca167",
    [
      [-0.021, 0.975, 0.975],
      [-0.007, 0.966, 0.966],
      [-0.004, 0.948, 0.948],
    ],
    80,
  );
  base.loft(
    "g" + color,
    [
      [-0.093, 0.937, 0.937],
      [-0.084, 0.942, 0.942],
    ],
    80,
  );
  base.finish().isPickable = false;
  const top = MeshBuilder.CreateGround("etching", { width: 2, height: 2 }, scene);
  top.parent = root;
  top.position.y = 0;
  top.isPickable = false;
  const mat = new ShaderMaterial(
    "inlay",
    scene,
    { vertexSource, fragmentSource },
    { attributes: ["position"], uniforms: ["worldViewProjection", "tint"] },
  );
  mat.setColor3("tint", Color3.FromHexString(color));
  top.material = mat;
}

// Keep a single turntable for the open journal, independent of the hero
// selected for play. A virtual scene leaves the live arena as Babylon's default.
export function armorStage(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true, {alpha: true, stencil: false, loseContextOnDispose: true});
  const scene = new Scene(engine, {virtual: true});
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.skipPointerMovePicking = scene.skipPointerDownPicking = scene.skipPointerUpPicking = true;
  const camera = new FreeCamera("fitting", new Vector3(0, 2.85, -10), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.setTarget(new Vector3(0, 1, 0));
  const fill = new HemisphericLight("fill", new Vector3(.3, 1, .2), scene);
  fill.groundColor.set(.47, .42, .48);
  fill.intensity = .84;
  const key = new DirectionalLight("key", new Vector3(.62, -1, .58), scene);
  key.diffuse.set(1, .9, .8);
  key.intensity = .86;
  const rim = new DirectionalLight("rim", new Vector3(-.25, -.1, -1), scene);
  rim.intensity = .65;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let actor: TransformNode | undefined;
  let angle = -.31, x = 0, last = 0;
  function rotate(delta: number) {
    angle += delta;
    canvas.setAttribute("aria-valuenow", String(Math.round((angle * 180/Math.PI % 360 + 360) % 360)));
    last = 0;
  }
  canvas.onpointerdown = e => { x = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    rotate((e.clientX - x) * 5 / canvas.clientWidth);
    x = e.clientX;
  };
  canvas.onkeydown = e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    rotate(e.key === "ArrowLeft" ? -.3 : .3);
  };
  const size = new ResizeObserver(() => {
    const {clientWidth: w, clientHeight: h} = canvas;
    if (!w || !h) return;
    const density = Math.min(2, 840 / Math.max(w, h));
    engine.setSize(Math.round(w * density), Math.round(h * density));
    const half = Math.max(1.48, 1.53 * h / w);
    camera.orthoTop = half;
    camera.orthoBottom = -half;
    camera.orthoRight = half * w / h;
    camera.orthoLeft = -camera.orthoRight;
    last = 0;
  });
  size.observe(canvas);
  engine.runRenderLoop(() => {
    const now = performance.now();
    if (!actor || !camera.orthoTop || (last && (reduced || now - last < 33)) || (!last && !scene.isReady())) return;
    last = now;
    actor.rotation.y = angle + (reduced ? 0 : .055 * Math.sin(now / 1700));
    poseHero(actor, reduced ? 0 : now/1000, 0, 0, false, true);
    scene.render();
  });
  return {
    show(classId: string, set: ArmorSet, tint: string, combatRole?: string) {
      if (actor?.metadata.classId === classId && actor?.metadata.armorSet === set && actor?.metadata.combatRole === combatRole) return;
      actor?.dispose(false, true);
      actor = new TransformNode("armor-" + classId, scene);
      actor.metadata = {classId, armorSet: set, combatRole};
      createHero(actor, classId, undefined, set);
      makePlinth(actor, tint);
      rim.diffuse = Color3.FromHexString(tint);
      canvas.dataset.classId = classId;
      canvas.dataset.armorSet = set;
      rotate(0);
    },
    dispose() {
      size.disconnect();
      engine.stopRenderLoop();
      scene.dispose();
      engine.dispose();
    },
  };
}
