import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

type Pickup = { id: string; kind: string };
type Arena = HTMLCanvasElement & { scene: Scene };

test("walking over wave pickups replaces ground models with timed buffs and hero highlights", async ({page, request}) => {
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const state = async () => (await request.get(api + "state")).json();
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-paladin").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});

  const {players} = await state();
  const id = Object.keys(players)[0];
  const {x, z} = players[id].position;
  await debug("set_player_hp", {playerId: id, hp: 50});
  const kinds = ["aegis", "frost", "fury", "haste", "renewal", "storm"];
  // The straight path through the spawn circle is free of trees and rocks.
  for (const [i, kind] of kinds.entries()) {
    await debug("spawn_pickup", {kind, x: x - 3, z: z + (i - 2.5) * .4});
  }
  const items: Pickup[] = (await state()).wave.pickups;
  expect(items.map(p => p.kind).sort()).toEqual(kinds);
  const arena = page.getByTestId("arena");
  await expect.poll(() => arena.evaluate((canvas, pickups) => {
    const {scene} = canvas as Arena;
    return pickups.every(item => {
      const model = scene.getTransformNodeByName("wave-pickup-" + item.id);
      return model?.metadata.kind === item.kind && model.getChildMeshes().some(m => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0);
    });
  }, items)).toBe(true);

  const buffs = page.getByTestId("wave-buff");
  await expect(buffs).toHaveCount(0);
  await page.keyboard.down("a");
  try {
    await expect(buffs).toHaveCount(kinds.length);
  } finally {
    await page.keyboard.up("a");
  }
  for (const kind of kinds) {
    await expect(page.locator(`#waveBuffs [data-kind="${kind}"] time`)).toHaveText(/^\d+s$/);
  }
  const collected = await state();
  expect(collected.players[id].hp).toBeGreaterThan(50);
  expect(collected.players[id].waveBuffs.map((b: {kind: string}) => b.kind).sort()).toEqual(kinds);
  await expect.poll(() => arena.evaluate((canvas, {id, items}) => {
    const {scene} = canvas as Arena;
    const hero = scene.getTransformNodeByName(id);
    return items.every(({kind, id: pickup}) => !scene.getTransformNodeByName("wave-pickup-" + pickup) &&
      hero?.metadata.waveBuffs?.includes(kind) && scene.getTransformNodeByName(`wave-buff-${id}-${kind}`)?.isEnabled());
  }, {id, items})).toBe(true);
  // The damage boost expires before the other five powers.
  await expect(page.locator('#waveBuffs [data-kind="fury"]')).toHaveCount(0, {timeout: 7500});
  await expect(buffs).toHaveCount(5);
  expect(errors).toEqual([]);
});
