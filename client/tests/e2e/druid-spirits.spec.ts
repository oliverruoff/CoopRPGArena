import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

test("druid switches directly between healing and ranged forms with real casts", async ({ page, request }) => {
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const state = async () => (await request.get(api + "state")).json();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-druid").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const playerId = Object.keys((await state()).players)[0];
  const player = async () => (await state()).players[playerId];
  for (const id of ["tree_form", "owl_form", "rejuvenation", "wild_growth", "starfall"]) {
    const p = await player();
    await debug("give_xp", {playerId, amount: p.xpToNextLevel - p.xp});
    await debug("choose_upgrade", {playerId, upgradeId: "learn:druid_" + id});
  }

  const skills = page.locator("#action button:visible .abilityName");
  const cast = async (slot: number) => {
    const button = page.getByTestId("ability-slot-" + slot);
    await expect(button).toBeVisible();
    await expect(button).not.toHaveClass(/onCooldown|insufficientResource/);
    await page.keyboard.press(String(slot));
  };
  const form = () => page.locator("#renderCanvas").evaluate((canvas, id) => {
    const scene: Scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
    return scene.getTransformNodeByName(id)?.metadata?.beastRig?.form ?? null;
  }, playerId);

  // Avoid random wave damage and spell pushback while verifying both casts.
  const {x, z} = (await player()).position;
  await debug("spawn_pickup", {kind: "aegis", x, z});
  await expect(page.getByTestId("wave-buff")).toBeVisible();
  await debug("set_player_hp", {playerId, hp: 65});
  await cast(2);
  await expect(skills).toHaveText(["Bloom", "Druid Form", "Owl Form", "Rejuvenation", "Wild Growth"]);
  await expect.poll(form).toBe("tree");
  await cast(1);
  await expect.poll(async () => (await player()).casting?.abilityId).toBe("druid_bloom");
  await expect.poll(async () => (await player()).hp).toBeGreaterThan(65);
  await cast(3);
  await expect(skills).toHaveText(["Moonfire", "Tree Form", "Druid Form", "Starfire", "Starfall"]);
  await expect.poll(form).toBe("owl");
  const {enemyId} = await debug("spawn_enemy", {type: "brute", position: {x: x + 3, z}});
  await debug("set_enemy_target", {playerId, targetId: enemyId});
  const hp = (await state()).enemies[enemyId].hp;
  await cast(4);
  await expect.poll(async () => (await player()).casting?.abilityId).toBe("druid_starfire");
  await expect.poll(async () => (await state()).enemies[enemyId]?.hp ?? 0).toBeLessThan(hp);
  await cast(3);
  await expect(skills).toHaveText(["Moonfire", "Tree Form", "Owl Form", "Rejuvenation", "Wild Growth", "Starfall"]);
  await expect.poll(form).toBeNull();
  expect(errors).toEqual([]);
});
