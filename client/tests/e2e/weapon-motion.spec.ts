import { expect, test } from "@playwright/test";
import { EnemyMotion } from "../../src/enemy-motion";

test("enemy casts interpolate and each weapon makes contact once, including at a low frame rate", () => {
  const cue = new EnemyMotion();
  const cast = { abilityId: "boss_cleave", remaining: 0.38, duration: 1 };
  cue.sample(420, 400, { casting: cast });
  expect(cue.cast).toBeCloseTo(0.64);
  cue.cancel();
  cue.sample(502, 500, {});
  expect(cue.release).toBe(-1);
  cue.impact(510, cast.abilityId);
  cue.sample(740, 730, { airborne: 0.83 });
  expect(cue.airborne).toBe(0.83);
  expect(cue.release).toBeCloseTo(0.5);
  let hits = 0;
  cue.attack(1000, -1, 610, () => hits++);
  cue.sample(1200, 1200, {});
  expect(hits).toBe(0);
  cue.sample(1310, 1300, {});
  expect(cue.swing).toBe(0.4);
  cue.sample(1380, 1350, {});
  expect(cue.swing).toBeGreaterThan(0.4);
  expect(hits).toBe(1);
  cue.attack(1800, 1, 640, () => hits++);
  cue.sample(1990, 1960, { stunRemaining: 1 });
  cue.sample(2200, 2200, {});
  expect(cue.swing).toBe(-1);
  expect(hits).toBe(1);
});

test("strike arcs keep both hands on the shaft, the feet grounded and wrists continuous", async ({ page }) => {
  await page.route("**/strike-study", (r) =>
    r.fulfill({ contentType: "text/html", body: '<canvas width="96" height="96"></canvas>' }),
  );
  await page.goto("/strike-study");
  const results = await page.evaluate(async () => {
    const { createHero, poseHero } = (await import("/src/heroes.ts" as string)) as typeof import("../../src/heroes");
    const { techniques } = (await import("/src/techniques.ts" as string)) as typeof import("../../src/techniques");
    const core = performance.getEntriesByType("resource").find((e) => e.name.includes("@babylonjs_core.js"))!;
    const { Vector3: V, TransformNode, Engine, Scene } = (await import(core.name)) as typeof import("@babylonjs/core");
    const engine = new Engine(document.querySelector("canvas")!, true);
    const scene = new Scene(engine),
      results = [];
    for (const classId of [
      "warrior",
      "deathknight",
      "paladin",
      "shaman",
      "rogue",
      "hunter",
      "druid",
      "mage",
      "warlock",
      "priest",
    ]) {
      const roles = ["warrior", "paladin"].includes(classId) ? ["damage", "tank"] : ["damage"];
      for (const combatRole of roles) {
        const actor = new TransformNode(classId, scene);
        actor.metadata = { classId, combatRole, targetSize: 1.3 };
        createHero(actor, classId);
        const { arms, legs, chest } = actor.metadata.rig;
        for (const [id, skill] of Object.entries(techniques)) {
          if (
            !id.startsWith(classId + "_") ||
            (!id.endsWith("_auto") && !["cut", "chop", "cross", "jab"].includes(skill.motion))
          )
            continue;
          const side = classId === "shaman" || /kidney|taunting|avengers|raptor/.test(id) ? -1 : 1;
          const both = combatRole === "damage" && ["warrior", "deathknight", "paladin"].includes(classId);
          const hand = arms[both || side === 1 ? 1 : 0].hand;
          const tip = classId === "rogue" ? new V(0.11, 0.48, -0.64) : new V(0, classId === "paladin" ? 0.677 : 1, 0);
          actor.metadata.action = { id, start: 0, skill, side };
          let slip = 0,
            minY = 10,
            peak = 0,
            arc = 0,
            after = 0,
            back = -10,
            front = 10;
          let last;
          for (let frame = 0; frame <= 200; frame++) {
            const p = (actor.metadata.actionProgress = frame / 200);
            poseHero(actor, frame / 300, 0.02, 0, false, false);
            const matrix = hand.computeWorldMatrix(true);
            const point = V.TransformCoordinates(tip, matrix);
            if (last) {
              const d = V.Distance(last, point);
              peak = Math.max(peak, d);
              if (p > skill.contact * 0.62 && p <= skill.contact) arc += d;
              if (p > skill.contact && p < skill.contact + 0.4 * (1 - skill.contact)) after += d;
            }
            if (both) {
              const pommel = V.TransformCoordinates(new V(0, -0.252, 0), matrix);
              const left = arms[0].hand.computeWorldMatrix(true).getTranslation();
              slip = Math.max(slip, V.Distance(pommel, left));
            }
            for (const { foot } of legs)
              for (const z of [-0.22, 0.111]) {
                minY = Math.min(minY, V.TransformCoordinates(new V(0, -0.085, z), foot.computeWorldMatrix(true)).y);
              }
            back = Math.max(back, chest.position.z);
            front = Math.min(front, chest.position.z);
            last = point;
          }
          results.push({ id, combatRole, peak, arc, after, slip, minY, travel: back - front, both });
        }
        if (classId === "warrior" && combatRole === "damage") {
          const tip = () => V.TransformCoordinates(new V(0, 1, 0), arms[1].hand.computeWorldMatrix(true));
          actor.metadata.action = { id: "warrior_auto", skill: techniques.warrior_auto, start: 0, side: 1 };
          actor.metadata.actionProgress = 0.61;
          poseHero(actor, 1.3, 0, 0, false, false);
          const outgoing = tip();
          actor.metadata.action = { id: "warrior_execute", skill: techniques.warrior_execute, start: 0, side: 1 };
          actor.metadata.actionProgress = 0;
          poseHero(actor, 1.31, 0, 0, false, false);
          if (V.Distance(outgoing, tip()) > 0.14) throw Error("interrupt snapped weapon to rest");
        }
        actor.dispose(false, true);
      }
    }
    engine.dispose();
    return results;
  });
  expect(results.length).toBeGreaterThan(30);
  for (const sample of results) {
    const label = sample.id + " " + sample.combatRole;
    expect(sample.peak, label).toBeLessThan(0.21);
    expect(sample.minY, label).toBeGreaterThan(-0.012);
    if (sample.both) {
      expect(sample.slip, label).toBeLessThan(0.002);
      expect(sample.travel, label).toBeGreaterThan(0.18);
      expect(sample.arc, label).toBeGreaterThan(1.48);
      expect(sample.after, label).toBeGreaterThan(0.12);
    }
  }
});
