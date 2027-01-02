import { expect, test } from "@playwright/test";

test("late wave enemies articulate a windup, contact, spell and release without displacing their roots", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /GL_INVALID|INVALID_OPERATION/.test(m.text())) errors.push(m.text());
  });
  await page.route("**/bestiary", (r) =>
    r.fulfill({ contentType: "text/html", body: '<!DOCTYPE html><canvas width="380" height="270"></canvas>' }),
  );
  await page.goto("/bestiary");
  const results = await page.evaluate(async () => {
    const { sculptEnemy } = (await import("/src/foes.ts" as string)) as typeof import("../../src/foes");
    const { createSkyfire } = (await import("/src/skyfire.ts" as string)) as typeof import("../../src/skyfire");
    const path = performance.getEntriesByType("resource").find((e) => e.name.includes("@babylonjs_core.js"))!.name;
    const { Engine, Scene, TransformNode, FreeCamera, Vector3 } = (await import(
      path
    )) as typeof import("@babylonjs/core");
    const engine = new Engine(document.querySelector("canvas")!, true);
    engine.getDeltaTime = () => 1000 / 60;
    const scene = new Scene(engine);
    const cam = new FreeCamera("camera", new Vector3(0, 1.8, -5.5), scene);
    cam.setTarget(new Vector3(0, 1.36, 0));
    const kinds = [
      "thorn_king",
      "thornling",
      "sun_empress",
      "sunblade",
      "hourglass",
      "chronomancer",
      "voidstalker",
      "void_hydra",
      "bellwing",
      "fire_elemental",
      "earth_elemental",
    ];
    const samples = [];
    for (const kind of kinds) {
      const root = new TransformNode(kind, scene);
      const combat = {
        casting: false,
        cast: 0,
        release: -1,
        swing: -1,
        stunned: false,
        side: 1,
        ability: "",
        airborne: 0,
      };
      root.metadata = { entityId: kind, size: 1.41, combat };
      sculptEnemy(root, kind, 1.41, kind === "thornling");
      const meshes = root.getChildMeshes();
      const pose = (swing = -1, cast = 0, release = -1) => {
        Object.assign(combat, { swing, casting: !!cast, cast, release });
        scene.onBeforeRenderObservable.notifyObservers(scene);
        return meshes.map((m) => Array.from(m.computeWorldMatrix(true).m));
      };
      const difference = (a: number[][], b: number[][]) =>
        a.filter((matrix, i) => matrix.some((value, j) => Math.abs(value - b[i][j]) > 0.19)).length;
      const idle = pose(),
        loading = pose(0.244),
        strike = pose(0.4),
        raised = pose(-1, 0.98),
        release = pose(-1, 0, 0.26);
      pose();
      const finite = [idle, loading, strike, raised, release].every((p) => p.every((m) => m.every(Number.isFinite)));
      const fixed = root.position.length() === 0 && root.rotation.length() === 0;
      const jaws = meshes.filter((m) => m.name.endsWith("-mandible"));
      const bite = kind !== "void_hydra" || (jaws.length === 3 && jaws.every((j) => j.parent?.name.includes("head")));
      // Compare only the rotational part of the world transform so a
      // rigid mesh translated down the lane cannot pass as a walk cycle.
      const basis = idle.map((m) => m.slice(0, 12));
      let motion = 0;
      for (let i = 0; i < 32; i++) {
        root.position.z -= 0.036;
        motion = Math.max(motion, difference(basis, pose()));
      }
      samples.push({
        kind,
        fixed,
        finite,
        bite,
        articulated: root.metadata.articulated,
        attack: difference(loading, strike),
        spell: difference(raised, release),
        distinct: difference(strike, raised),
        motion,
      });
      scene.render();
      await scene.whenReadyAsync();
      scene.render();
      root.dispose(false, true);
    }
    const sky = createSkyfire(scene, false);
    sky.update(1.65, [[1.65, -5, 7, 9, [1, 2]]]);
    scene.render();
    await scene.whenReadyAsync();
    scene.render();
    if (!scene.getMeshByName("skyfire-jaw")?.isReady(true)) throw Error("Dragon jaw did not render");
    sky.dispose();
    const remaining = scene.meshes.length;
    scene.dispose();
    engine.dispose();
    return { samples, remaining };
  });
  for (const entry of results.samples) {
    expect(entry, entry.kind).toMatchObject({ finite: true, fixed: true, bite: true, articulated: true });
    for (const value of [entry.attack, entry.spell, entry.distinct, entry.motion])
      expect(value, entry.kind).toBeGreaterThanOrEqual(2);
  }
  expect(results.remaining).toBe(0);
  expect(errors).toEqual([]);
});
