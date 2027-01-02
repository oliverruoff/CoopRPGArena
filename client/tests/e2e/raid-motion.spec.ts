import { expect, test } from "@playwright/test";

test("raid creatures swing from real joints, cast and walk without tilting target circles", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" || /GL_INVALID|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
  });
  await page.route("**/raid-study", (url) =>
    url.fulfill({
      contentType: "text/html",
      body: '<!doctype html><canvas width="380" height="270"></canvas>',
    }),
  );
  await page.goto("/raid-study");
  const count = await page.evaluate(async () => {
    const { sculptNaxxEnemy, naxxKinds } = (await import(
      "/src/naxx-foes.ts" as string
    )) as typeof import("../../src/naxx-foes");
    const { sculptRaidEnemy, moltenRigs } = (await import(
      "/src/raid-foes.ts" as string
    )) as typeof import("../../src/raid-foes");
    const { sculptSpireEnemy } = (await import(
      "/src/spire-foes.ts" as string
    )) as typeof import("../../src/spire-foes");
    const { EnemyMotion } = (await import("/src/enemy-motion.ts" as string)) as typeof import("../../src/enemy-motion");
    const core = performance.getEntriesByType("resource").find((e) => e.name.includes("@babylonjs_core.js"))!;
    const { Engine, Scene, TransformNode, FreeCamera, Vector3 } = (await import(
      core.name
    )) as typeof import("@babylonjs/core");
    const engine = new Engine(document.querySelector("canvas")!, true);
    engine.getDeltaTime = () => 1000 / 60;
    const scene = new Scene(engine);
    const camera = new FreeCamera("camera", new Vector3(0, 1.8, -4), scene);
    camera.setTarget(new Vector3(0, 1, 0));
    const { spireNames } = (await import(
      "/src/raid-campaign.ts" as string
    )) as typeof import("../../src/raid-campaign");
    const models = [...moltenRigs.keys(), ...naxxKinds, ...spireNames];
    for (const kind of models) {
      const root = new TransformNode(kind, scene);
      const combat = new EnemyMotion();
      root.metadata = { combat };
      const body = kind.startsWith("mc_")
        ? sculptRaidEnemy(root, kind, 1, false)
        : kind.startsWith("nx_")
          ? sculptNaxxEnemy(root, kind, 1, false)
          : sculptSpireEnemy(root, kind, 1, false);
      if (!root.metadata.articulated) throw Error(kind + " missing pose");
      const bones = body?.skeleton?.bones;
      if (bones && body) {
        const ids = body.getVerticesData("matricesIndices")!;
        for (let i = 0; i < ids.length; i += 4) if (!bones[ids[i]]) throw Error(kind + " bad skin joint");
      }
      const sample = () => {
        // Sample before-render callbacks directly to cover the full catalogue
        // without blocking software rendering on hundreds of frame readbacks.
        scene.onBeforeRenderObservable.notifyObservers(scene);
        const pose = bones
          ? bones.flatMap((b) => Array.from(b.getLocalMatrix().m))
          : root
              .getDescendants()
              .filter((p) => p instanceof TransformNode)
              .flatMap((p) => Array.from((p as import("@babylonjs/core").TransformNode).computeWorldMatrix(true).m));
        if (!pose.length || !pose.every(Number.isFinite) || root.rotation.lengthSquared())
          throw Error(kind + " invalid pose");
        return pose;
      };
      const neutral = sample();
      combat.swing = 0.2;
      const wind = sample();
      combat.swing = 0.4;
      const hit = sample();
      combat.swing = -1;
      combat.casting = true;
      combat.cast = 0.95;
      for (let j = 0; j < 12; j++) sample();
      const cast = sample();
      combat.casting = false;
      combat.release = 0.23;
      const impact = sample();
      combat.release = -1;
      for (let j = 0; j < 26; j++) {
        root.position.z -= 0.043;
        sample();
      }
      const moved = sample();
      for (const [a, b] of [
        [neutral, wind],
        [wind, hit],
        [cast, impact],
        [neutral, moved],
      ]) {
        if (!a.some((x, i) => Math.abs(x - b[i]) > 0.015)) throw Error(kind + " frozen pose");
      }
      root.metadata.fallen = true;
      sample();
      root.dispose(false, true);
    }
    const clean = !scene.meshes.length && !scene.skeletons.length;
    scene.dispose();
    engine.dispose();
    if (!clean) throw Error("Raid geometry leaked after disposal");
    return models.length;
  });
  expect(count).toBeGreaterThan(140);
  expect(errors).toEqual([]);
});
