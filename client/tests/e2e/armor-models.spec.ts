import { expect, test } from "@playwright/test";
import type { AbstractMesh, TransformNode } from "@babylonjs/core";

test("each armor collection changes the body and held weapons without breaking combat poses", async ({page}) => {
  test.setTimeout(30_000);
  // Load the real Vite modules without starting a game or allocating a WebGL context.
  await page.route("**/armor-geometry", route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.goto("/armor-geometry");
  const duplicates = await page.evaluate(async () => {
    const {createHero, poseHero} = await import("/src/heroes.ts" as string) as typeof import("../../src/heroes");
    const {techniques} = await import("/src/techniques.ts" as string) as typeof import("../../src/techniques");
    // Reuse Vite's exact dependency URL. Loading Babylon twice registers engine extensions twice.
    const core = performance.getEntriesByType("resource").find(e => e.name.includes("@babylonjs_core.js"));
    if (!core) throw new Error("Missing Babylon runtime");
    const {NullEngine, Scene, TransformNode, Vector3} = await import(core.name) as typeof import("@babylonjs/core");
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const classes = ["warrior", "paladin", "deathknight", "hunter", "rogue", "mage", "shaman", "priest", "warlock", "druid"];
    const sets = ["default", "molten", "naxx", "pvp", "waves"] as const;
    const repeats: string[] = [];

    // Envelope of front and side views at 1 cm intervals in body or wrist space.
    // Mesh names, colors, vertex order and the weapon's pose never enter this comparison.
    function silhouette(meshes: AbstractMesh[], anchor: TransformNode) {
      const rows = new Map<number, number[]>();
      const inverse = anchor.computeWorldMatrix(true).clone().invert();
      const pt = new Vector3();
      for (const mesh of meshes) {
        const vertices = mesh.getVerticesData("position");
        const normals = mesh.getVerticesData("normal");
        const indices = mesh.getIndices();
        if (!vertices?.length || vertices.length % 3 || !normals || normals.length !== vertices.length ||
            !normals.every(Number.isFinite) || !indices?.length || indices.length % 3 ||
            indices.some(i => !Number.isInteger(i) || i < 0 || 3 * i >= vertices.length)) {
          throw new Error("Invalid geometry on " + mesh.name);
        }
        const matrix = mesh.computeWorldMatrix(true).multiply(inverse);
        for (let i = 0; i < vertices.length; i += 3) {
          Vector3.TransformCoordinatesFromFloatsToRef(vertices[i], vertices[i + 1], vertices[i + 2], matrix, pt);
          if (!Number.isFinite(pt.x + pt.y + pt.z)) throw new Error("Invalid vertex on " + mesh.name);
          const x = Math.round(pt.x * 100), y = Math.round(pt.y * 100), z = Math.round(pt.z * 100);
          const row = rows.get(y);
          if (!row) rows.set(y, [x, x, z, z]);
          else {
            row[0] = Math.min(row[0], x);
            row[1] = Math.max(row[1], x);
            row[2] = Math.min(row[2], z);
            row[3] = Math.max(row[3], z);
          }
        }
      }
      return JSON.stringify([...rows].sort(([a], [b]) => a - b));
    }

    const seen = new Map<string, string>();
    for (const hero of classes) {
      for (const role of hero === "warrior" || hero === "paladin" ? ["damage", "tank"] : ["damage"]) {
        for (const set of sets) {
          const name = [hero, role, set].join("-");
          const actor = new TransformNode("preview-" + name, scene);
          actor.metadata = {classId: hero, combatRole: role};
          createHero(actor, hero, undefined, set);
          if (actor.metadata.armorSet !== set) throw new Error("Missing set on " + name);
          const arms: {hand: TransformNode}[] = actor.metadata.rig.arms;
          const hands = arms.map(arm => arm.hand);
          const visible = actor.getChildMeshes().filter(m => m.isEnabled() && m.isVisible);
          const body = visible.filter(mesh => !hands.some(hand => mesh.isDescendantOf(hand)));
          const held = hands.map(hand => visible.filter(m => m.isDescendantOf(hand) && !m.name.endsWith("-grip")));
          const twoHanded = role === "damage" && ["warrior", "paladin", "deathknight"].includes(hero);
          if (!body.length || !held[1].length || (!twoHanded && !held[0].length)) {
            throw new Error("Missing armor, weapon or shield on " + name);
          }
          const shapes = {
            armor: silhouette(body, actor),
            weapon: silhouette(held[1], hands[1]),
            offhand: held[0].length ? silhouette(held[0], hands[0]) : "",
          };
          for (const [part, shape] of Object.entries(shapes)) {
            // Tanks reuse class armor. Some classes share a default spellbook.
            if (!shape || (role === "tank" && part === "armor")) continue;
            const key = (part === "offhand" ? hero : "") + part + shape;
            const previous = seen.get(key);
            if (previous) repeats.push(part + " shared by " + previous + " and " + name);
            else seen.set(key, name);
          }
          const prop = held[1][0];
          const idle = prop.computeWorldMatrix(true).clone();
          const id = hero + "_auto";
          actor.metadata.action = {id, skill: techniques[id], start: 0, side: 1};
          actor.metadata.actionProgress = techniques[id].contact;
          poseHero(actor, .35, .8, 0, false, false);
          if (idle.equalsWithEpsilon(prop.computeWorldMatrix(true), .001)) throw new Error("Static weapon on " + name);
          for (const m of visible) {
            if (!m.computeWorldMatrix(true).m.every(Number.isFinite)) throw new Error("Invalid pose on " + m.name);
          }
          delete actor.metadata.action;
          poseHero(actor, .9, 1, 0, false, false);
          if (held.some((meshes, i) => meshes.some(m => !m.isEnabled() || !m.isDescendantOf(hands[i])))) {
            throw new Error("Equipment failed to return to its original hand on " + name);
          }
          actor.dispose(false, true);
        }
      }
    }
    scene.dispose();
    engine.dispose();
    return repeats;
  });
  expect(duplicates).toEqual([]);
});
