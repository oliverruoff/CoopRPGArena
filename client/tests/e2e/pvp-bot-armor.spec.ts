import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

test("PvP bot models match the shared armor roll and the victim can review the lethal hit", async ({page, request}) => {
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/pvp/";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const state = async () => (await request.get(api + "state")).json();
  await debug("reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.getByTestId("pvp-ready")).toBeEnabled();
  const playerId = Object.keys((await state()).players)[0];
  const ally = (await debug("add_bot", {classId: "warrior", team: "blue", name: "Rook"})).playerId;
  const foe = (await debug("add_bot", {classId: "hunter", team: "red", name: "Ash"})).playerId;
  await debug("start_match");
  const {players} = await state();
  for (const id of [ally, foe]) {
    const armor = players[id].armorSet;
    expect(["pvp", "molten", "naxx", "waves"]).toContain(armor);
    await expect.poll(() => page.locator("#renderCanvas").evaluate((canvas, id) => {
      const scene: Scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
      return scene.getTransformNodeByName(id)?.metadata?.armorSet;
    }, id)).toBe(armor);
  }
  await debug("set_player_hp", {playerId, hp: 1});
  await debug("place_player", {playerId: foe, ...players[playerId].position});
  await debug("set_target", {playerId: foe, targetId: playerId});
  await debug("cast_ability", {playerId: foe, slot: players[foe].abilitySlots.hunter_quick_shot});
  const panel = page.getByTestId("death-recap");
  await expect(panel).toBeVisible({timeout: 10_000});
  const fatal = panel.locator('[data-killing-blow="true"]');
  await expect(fatal).toHaveAttribute("data-source-id", foe);
  await expect(fatal).toContainText("Ash");
  await page.keyboard.down("Control");
  await page.keyboard.down("Tab");
  await expect(page.locator("#liveMatch")).toBeVisible();
  await expect(panel).toBeHidden();
  await page.keyboard.up("Control");
  await expect(panel).toBeVisible();
  await page.keyboard.up("Tab");
  await debug("set_player_hp", {playerId, hp: players[playerId].maxHealth});
  await expect(panel).toBeHidden();
});
