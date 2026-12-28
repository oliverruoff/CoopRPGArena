import { Color3, Matrix, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";

type Mode = "burst" | "rise" | "smoke";
type Spark = { p: Vector3; v: Vector3; size: number; age: number; life: number; color: Color3; mode: Mode };

// One bounded set of hardware instances for the entire party. A burst no
// longer creates a material, observer and draw call per particle.
export function createParticles(scene: Scene, low: boolean) {
  const capacity = low ? 100 : 320;
  const sparks: Spark[] = [];
  const shape = MeshBuilder.CreateBox("combat-sparks", { size: 1 }, scene);
  shape.alwaysSelectAsActiveMesh = true;
  shape.isPickable = false;
  const mat = new StandardMaterial("embers", scene);
  mat.emissiveColor.set(1, 1, 1);
  mat.disableLighting = true;
  shape.material = mat;
  const colors = new Float32Array(4 * capacity);
  const transforms = new Float32Array(16 * capacity);
  shape.thinInstanceSetBuffer("matrix", transforms, 16, false);
  shape.thinInstanceSetBuffer("color", colors, 4, false);
  shape.setEnabled(false);
  const matrix = Matrix.Identity(),
    angle = Quaternion.Identity(),
    scale = Vector3.One();
  const velocityStep = Vector3.Zero();
  scene.onBeforeRenderObservable.add(() => {
    if (!sparks.length) return;
    const dt = Math.min(0.09, scene.getEngine().getDeltaTime() / 1000);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        sparks.splice(i, 1);
        continue;
      }
      s.v.scaleToRef(dt, velocityStep);
      s.p.addInPlace(velocityStep);
      if (s.mode === "burst") s.v.y -= 5.9 * dt;
    }
    shape.setEnabled(sparks.length > 0);
    shape.thinInstanceCount = sparks.length;
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i],
        t = s.age / s.life;
      const r = s.size * (s.mode === "smoke" ? Math.sin(t * Math.PI) : 1 - t * t);
      scale.set(r, r * (s.mode === "smoke" ? 1 : 1.55), r);
      Quaternion.RotationYawPitchRollToRef(t * 3 + i, t * 5, t * 4 + i, angle);
      Matrix.ComposeToRef(scale, angle, s.p, matrix);
      matrix.copyToArray(transforms, i * 16);
      s.color.toArray(colors, 4 * i);
      colors[4 * i + 3] = 1;
    }
    shape.thinInstanceBufferUpdated("matrix");
    shape.thinInstanceBufferUpdated("color");
  });
  return (center: Vector3, color: Color3, count: number, force: number, mode: Mode) => {
    count = Math.min(capacity - sparks.length, low ? Math.ceil(count * 0.44) : count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = mode === "burst" ? force * (0.65 + Math.random() * 1.7) : 0.31;
      sparks.push({
        p: center.add(
          new Vector3((Math.random() - 0.5) * 0.49, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.49),
        ),
        v: new Vector3(Math.sin(a) * v, 0.86 + Math.random() * force * 1.72, Math.cos(a) * v),
        mode,
        age: 0,
        life: mode === "smoke" ? 0.82 : 0.33 + Math.random() * 0.32,
        size: mode === "smoke" ? 0.32 : 0.052 + Math.random() * 0.103,
        color: mode === "smoke" ? color.scale(0.25) : Color3.Lerp(color, Color3.White(), Math.random() * 0.52),
      });
    }
  };
}
