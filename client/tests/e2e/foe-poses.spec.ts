import { expect, test } from "@playwright/test";

test("wave sentries plant paws, draw bows, cast, bite and sweep their weapons on the contact clock", async ({ page }) => {
  await page.route("**/foe-study", (route) =>
    route.fulfill({ contentType: "text/html", body: '<canvas width="640" height="360"></canvas>' }),
  );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" || /GL_INVALID|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
  });
  await page.goto("/foe-study");
  const result = await page.evaluate(async () => {
    const { sculptEnemy } = (await import("/src/foes.ts" as string)) as typeof import("../../src/foes");
    const { EnemyMotion } = (await import("/src/enemy-motion.ts" as string)) as typeof import("../../src/enemy-motion");
    const core = performance.getEntriesByType("resource").find((e) => e.name.includes("@babylonjs_core.js"));
    if (!core) throw Error("Babylon failed to load");
    const { Engine, TransformNode, Scene, FreeCamera, Vector3 } = (await import(
      core.name
    )) as typeof import("@babylonjs/core");
    const engine = new Engine(document.querySelector("canvas")!, true);
    engine.getDeltaTime = () => 1000 / 60;
    const scene = new Scene(engine);
    scene.activeCamera = new FreeCamera("camera", new Vector3(0, 1, -6), scene);
    const actors = [
      "goblin",
      "bombardier",
      "archer",
      "warden",
      "brute",
      "lancer",
      "tidecaller",
      "arena_overlord",
      "sorcerer",
      "pyromancer",
      "frostweaver",
      "cultist",
      "oracle",
      "reaper",
      "runner",
      "storm_drake",
    ].map((kind) => {
      const actor = new TransformNode(kind, scene);
      actor.metadata = { entityId: kind, combat: new EnemyMotion() };
      sculptEnemy(actor, kind, 1, false);
      return actor;
    });
    const data = (name: string) => scene.getTransformNodeByName(name)!.metadata;
    const part = (name: string) => scene.getMeshByName(name)!;
    const pose = (state: Partial<InstanceType<typeof EnemyMotion>>) => {
      actors.forEach((a) => Object.assign(a.metadata.combat, state));
      scene.render();
    };
    pose({});
    await scene.whenReadyAsync();
    const arrow = data("archer").archerBow;
    const rest = arrow.bowStringPoints[1].z;
    const jaw = part("runner-body-lower-jaw");
    const tucked = jaw.rotation.x;
    pose({ cast: 1, casting: true, ability: "boss_geyser" });
    const radius = arrow.bowStringPoints[1].z - rest;
    const gape = tucked - jaw.rotation.x;
    const teethLinked = jaw.parent?.name === "runner-body-head";
    const staff = part("tidecaller-guard-right-grip");
    const raised = staff.position.y;
    pose({ cast: 0, casting: false, release: 0.26 });
    const drop = raised - staff.position.y;
    const released = !arrow.heldArrow.isVisible;
    const axe = part("arena_overlord-guard-right-grip");
    const spear = part("lancer-guard-right-grip");
    pose({ release: -1, swing: 0.22 });
    const drawn = axe.rotation.x,
      back = spear.position.z;
    pose({ swing: 0.45 });
    const cut = drawn - axe.rotation.x,
      thrust = back - spear.position.z;
    const claw = part("storm_drake-stance-paw-1--0.318");
    const landed = claw.position.y;
    const wing = part("storm_drake-body-wing1-span");
    const feet = actors[0].getChildMeshes().filter((mesh) => mesh.name.includes("-paw-"));
    const steps = new Set<number>();
    let high = -10,
      low = 10;
    for (let i = 0; i < 50; i++) {
      actors[0].position.z -= 0.054;
      pose({ swing: -1, airborne: 1 });
      if (feet[0].position.y - feet[1].position.y > 0.06) steps.add(-1);
      if (feet[1].position.y - feet[0].position.y > 0.06) steps.add(1);
      high = Math.max(high, wing.rotation.z);
      low = Math.min(low, wing.rotation.z);
    }
    const lift = claw.position.y - landed;
    const finite = scene.meshes.every((m) => m.getWorldMatrix().m.every(Number.isFinite));
    const articulated = actors.every((a) => a.metadata.articulated);
    actors.forEach((a) => a.dispose(false, true));
    scene.render();
    const left = scene.meshes.length;
    scene.dispose();
    engine.dispose();
    return {
      radius,
      gape,
      teethLinked,
      drop,
      released,
      cut,
      thrust,
      flap: high - low,
      lift,
      finite,
      articulated,
      left,
      steps: steps.size,
    };
  });
  expect(result).toMatchObject({ finite: true, articulated: true, released: true, teethLinked: true, left: 0, steps: 2 });
  expect(result.radius).toBeGreaterThan(0.4);
  expect(result.gape).toBeGreaterThan(0.35);
  expect(result.drop).toBeGreaterThan(0.4);
  expect(result.cut).toBeGreaterThan(1.5);
  expect(result.thrust).toBeGreaterThan(0.75);
  expect(result.flap).toBeGreaterThan(0.8);
  expect(result.lift).toBeGreaterThan(0.21);
  expect(errors).toEqual([]);
});
