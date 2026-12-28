import {
  Color3,
  DynamicTexture,
  Engine,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

export function seal(actor: TransformNode, kind: string) {
  const scene = actor.getScene();
  const color = kind === "blood" ? "#ff234d" : kind === "plague" ? "#82ff37" : "#37ceff";
  const plane = MeshBuilder.CreatePlane("runic-seal", { size: 1.75 }, scene);
  plane.isPickable = false;
  plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const mat = new StandardMaterial("seal", scene);
  const texture = new DynamicTexture("seal", 384, scene, false);
  const ctx = texture.getContext();
  ctx.translate(192, 192);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 15;
  ctx.lineJoin = "round";
  function ring(r: number, width: number) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  function rune(...points: number[]) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
  }
  ring(150, 6);
  ring(139, 2);
  ring(102, 5);
  for (let i = 0; i < 12; i++) {
    ctx.lineWidth = 4;
    rune(-9, -113, 0, -131, 9, -113, 0, -118, -9, -113);
    rune(0, -149, 0, i % 3 === 0 ? -173 : -155);
    ctx.rotate(Math.PI / 6);
  }
  ctx.strokeStyle = "#f1ffff";
  ctx.lineWidth = 7;
  if (kind === "blood") {
    rune(0, -78, 46, 5, 39, 47, 0, 74, -39, 47, -46, 5, 0, -78);
    rune(0, -14, 14, 22, 0, 40, -14, 22, 0, -14);
  } else
    for (let j = 0; j < (kind === "plague" ? 3 : 6); j++) {
      if (kind === "plague") {
        rune(-14, -10, -42, -51, -20, -79, -23, -51, 0, -36, 23, -51, 20, -79, 42, -51, 14, -10);
        ctx.rotate((Math.PI * 2) / 3);
      } else {
        rune(0, 0, 0, -80);
        rune(-21, -61, 0, -39, 21, -61);
        ctx.rotate(Math.PI / 3);
      }
    }
  texture.hasAlpha = true;
  texture.update();
  mat.emissiveTexture = texture;
  mat.opacityTexture = texture;
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.backFaceCulling = false;
  mat.alphaMode = Engine.ALPHA_ADD;
  mat.disableDepthWrite = true;
  plane.material = mat;
  const start = performance.now();
  const obs = scene.onBeforeRenderObservable.add(() => {
    const t = (performance.now() - start) / 1400;
    if (t >= 1 || actor.isDisposed()) {
      scene.onBeforeRenderObservable.remove(obs);
      plane.dispose(false, true);
      return;
    }
    plane.position.copyFrom(actor.position);
    plane.position.y += 4.45 + 0.72 * t;
    plane.scaling.setAll(Math.min(1, t * 6) + 0.22 * Math.sin(Math.PI * t) + t ** 7 * 0.48);
    mat.alpha = Math.min(1, t * 14, (1 - t) * 3);
    texture.wAng = 0.16 * Math.sin(t * 7) * (1 - t);
  });
}

const pulls = new Map<string, { start: number; x: number; z: number }>();
export function pullPosition(id: string, current: { x: number; z: number }) {
  const pull = pulls.get(id);
  if (!pull) return;
  const t = (performance.now() - pull.start) / 430;
  if (t >= 1) {
    pulls.delete(id);
    return;
  }
  const p = Math.max(0, (t - 0.23) / 0.77) ** 1.65;
  return { x: pull.x + (current.x - pull.x) * p, z: pull.z + (current.z - pull.z) * p };
}

export function deathGrip(actor: TransformNode, target: TransformNode, id: string, x: number, z: number) {
  const scene = actor.getScene(),
    start = performance.now();
  pulls.set(id, { start, x, z });
  const chain = new TransformNode("soul-chain", scene);
  const claw = new TransformNode("soul-claw", scene);
  const s = new Sculpt(chain, "links");
  const count = Math.max(3, Math.ceil(Math.hypot(actor.position.x - x, actor.position.z - z) / 0.41));
  s.tube(
    "g#b66aff",
    [
      [0, 0, 0],
      [0, 0, count * 0.4],
    ],
    0.019,
    6,
    1,
  );
  for (let j = 0; j < count; j++) {
    const loop: Point[] = Array.from({ length: 17 }, (_, k) => {
      const a = (k * Math.PI) / 8,
        h = 0.115 * Math.sin(a);
      return [h * (j % 2 ? 0.94 : 0.27), h * (j % 2 ? 0.27 : 0.94), 0.2 + j * 0.4 + 0.248 * Math.cos(a)];
    });
    s.tube("m#573d88", loop, 0.049, 6, 1);
    s.tube(
      "g#87daff",
      loop.map(([a, b, c]) => [a * 1.35, b * 1.35, c]),
      0.018,
      5,
      1,
    );
  }
  s.finish().isPickable = false;
  const hand = new Sculpt(claw, "talons");
  for (let j = 0; j < 5; j++) {
    const a = j * Math.PI * 0.4;
    const talon: Point[] = [
      [0.07, -0.4],
      [0.44, -0.18],
      [0.59, 0.18],
      [0.24, 0.49],
    ].map(([r, v]) => [r * Math.sin(a), r * Math.cos(a), v]);
    hand.tube("m#341149", talon, [0.095, 0.108, 0.073, 0.003]);
    hand.tube(
      "g#c19aff",
      talon.map(([a, b, c]) => [a * 1.17, b * 1.17, c]),
      [0.024, 0.043, 0.028, 0.002],
    );
  }
  hand.finish().isPickable = false;
  const obs = scene.onBeforeRenderObservable.add(() => {
    const t = (performance.now() - start) / 430;
    if (t >= 1.22 || actor.isDisposed() || target.isDisposed()) {
      scene.onBeforeRenderObservable.remove(obs);
      chain.dispose(false, true);
      claw.dispose(false, true);
      return;
    }
    const from = actor.position.add(new Vector3(0, 1.22, 0));
    const to = target.position.add(new Vector3(0, 1, 0));
    const length = Vector3.Distance(from, to) * Math.min(1, t / 0.23);
    const scale = Math.min(1, (1.22 - t) * 4.6);
    chain.position.copyFrom(from);
    chain.lookAt(to);
    chain.scaling.set(scale, scale, length / (count * 0.4));
    claw.position.copyFrom(Vector3.Lerp(from, to, Math.min(1, t / 0.23)));
    claw.rotation.copyFrom(chain.rotation);
    claw.rotation.z += t * 2.9;
    claw.scaling.setAll(scale * (1 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 2))));
  });
}
