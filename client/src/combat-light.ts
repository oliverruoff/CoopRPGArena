import { Color3, DirectionalLight, PointLight, Scene, ShadowGenerator, TransformNode, Vector3 } from "@babylonjs/core";
import { mobileGraphics, settings } from "./settings";

export function combatLight(scene: Scene, sun: DirectionalLight) {
  const actors = new Set<TransformNode>();
  let shadows: ShadowGenerator | undefined;
  let reduced = false;
  function setReduced(value: boolean) {
    reduced = value;
    const map = shadows?.getShadowMap();
    if (map) map.refreshRate = reduced ? 2 : 1;
  }
  let flash: PointLight | undefined;
  let start = 0,
    power = 0,
    life = 0;
  // Stable projection across the whole arena. Do not refit to moving limbs.
  sun.position.copyFrom(sun.direction).scaleInPlace(-52);
  sun.shadowFrustumSize = 72;
  sun.shadowMinZ = 10;
  sun.shadowMaxZ = 130;
  function add(actor: TransformNode) {
    for (const mesh of actor.metadata.coverMeshes) {
      if (!/footing|shadow|halo|glow/.test(mesh.name)) shadows?.addShadowCaster(mesh, false);
    }
  }
  function apply() {
    if (settings.shadows && !shadows) {
      shadows = new ShadowGenerator(mobileGraphics ? 1024 : 2048, sun);
      shadows.usePercentageCloserFiltering = true;
      shadows.filteringQuality = mobileGraphics ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
      shadows.bias = 0.00035;
      shadows.normalBias = 0.018;
      shadows.darkness = 0.24;
      setReduced(reduced);
      for (const actor of actors) add(actor);
    } else if (!settings.shadows && shadows) {
      shadows.dispose();
      shadows = undefined;
    }
    if (settings.lighting && !flash) {
      flash = new PointLight("spell-light", Vector3.Zero(), scene);
      flash.intensity = 0;
      flash.specular.setAll(0);
    } else if (!settings.lighting && flash) {
      flash.dispose();
      flash = undefined;
    }
    scene.metadata ??= {};
    scene.metadata.spellLight = flash;
  }
  apply();
  scene.onBeforeRenderObservable.add(() => {
    if (!flash || !life) return;
    const t = Math.min(1, (performance.now() - start) / life);
    flash.intensity = power * (1 - t) * (1 - t);
    if (t === 1) life = 0;
  });
  return {
    apply,
    setReduced,
    track(actor: TransformNode) {
      actors.add(actor);
      add(actor);
      actor.onDisposeObservable.addOnce(() => actors.delete(actor));
    },
    pulse(at: Vector3, color: Color3, size: number) {
      if (!flash || flash.intensity > 1 + size) return;
      flash.position.copyFrom(at);
      flash.position.y += 0.95;
      flash.diffuse.copyFrom(color);
      flash.range = Math.min(9, 2.4 + size * 1.35);
      start = performance.now();
      power = Math.min(3, 0.85 + size * 0.6);
      life = 230 + size * 52;
    },
  };
}
