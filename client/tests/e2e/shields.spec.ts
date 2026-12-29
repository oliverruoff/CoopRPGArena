import { expect, test, type APIRequestContext } from "@playwright/test";

function game(request: APIRequestContext, mode: "pve" | "pvp") {
  const api = "http://127.0.0.1:8000/debug" + (mode === "pvp" ? "/pvp" : "");
  return {
    async action(action: string, payload = {}) {
      const response = await request.post(api + "/action", {data: {action, payload}});
      expect(response.ok()).toBe(true);
      return response.json();
    },
    async state() {
      return (await request.get(api + "/state")).json();
    },
  };
}

for (const {hero, spell, base, coefficient} of [
  {hero: "mage", spell: "mage_frost_shield", base: 35, coefficient: .6},
  {hero: "priest", spell: "priest_barrier", base: 52, coefficient: .9},
]) {
  test(`PvP ${spell} shows its formula in the lobby and the scaled absorption in combat`, async ({page, request}) => {
    const {action, state} = game(request, "pvp");
    await action("reset_match");
    await page.goto("/pvp");
    await page.getByTestId("pvp-choose-arena").click();
    await page.getByTestId("pvp-arena-skyreach").click();
    await page.getByTestId("team-blue").click();
    await page.getByTestId("pvp-class-" + hero).click();
    const choice = page.getByTestId("pvp-spell-" + spell);
    await expect(choice).toContainText(`Absorbs ${base}`);
    await expect(choice).toContainText(`${coefficient * 100}%`);
    await expect(choice).toContainText("6s");

    await page.getByTestId("pvp-quick-build").click();
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    if (hero === "mage") {
      await page.getByTestId("pvp-spell-mage_meteor").click();
      await expect(choice).toBeEnabled();
      await choice.click();
    }
    await expect(page.getByTestId("pvp-slot-q")).toHaveAttribute("data-pvp-spell", spell);
    const ally = await action("add_bot", {classId: "hunter", team: "blue", name: "Ally"});
    await action("add_bot", {classId: "warrior", team: "red", name: "Opponent"});
    await action("start_match");
    const slot = page.getByTestId("ability-slot-q");
    await expect(slot).toHaveAttribute("data-ability-id", spell);
    const me = Object.values<any>((await state()).players).find(p => !p.isBot);
    const total = Math.round((base + coefficient * me.stats.spellPower) * 10) / 10;
    await slot.hover();
    const tooltip = page.getByTestId("ability-tooltip");
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText(`Absorbs ${total} damage for 6s`);

    // Frost Shield must stay on the caster even when a teammate is targeted.
    const targetId = hero === "mage" ? ally.playerId : me.id;
    await page.locator(`#party .partyFrame[data-id="${targetId}"]`).click();
    await expect.poll(async () => (await state()).players[me.id].allyTargetId).toBe(targetId);
    const amount = page.getByTestId("shield-amount");
    await expect(amount).toBeHidden();
    await slot.click();
    await expect(amount).toBeVisible();
    await expect(amount).toHaveText(String(total));
    const after = (await state()).players;
    expect(after[me.id].shield).toBe(total);
    expect(after[me.id].shieldRemaining).toBeGreaterThan(0);
    expect(after[me.id].shieldRemaining).toBeLessThanOrEqual(6);
    expect(after[ally.playerId].shield).toBe(0);
  });
}

test("co-op Frost Shield absorbs a hit, slows the attacker, updates its remaining amount and expires", async ({page, request}) => {
  const {action, state} = game(request, "pve");
  await action("reset_match");
  await page.goto("/");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 14000});
  const party = (await state()).players;
  const playerId = Object.keys(party)[0];
  await action("give_xp", {playerId, amount: party[playerId].xpToNextLevel});
  await action("choose_upgrade", {playerId, upgradeId: "learn:mage_frost_shield"});
  const slot = page.getByTestId("ability-slot-2");
  await expect(slot).toHaveAttribute("data-ability-id", "mage_frost_shield");
  await slot.click();
  const amount = page.getByTestId("shield-amount");
  await expect(amount).toBeVisible();
  const mage = (await state()).players[playerId];
  expect(mage.shield).toBeCloseTo(35 + .6 * mage.stats.spellPower, 1);
  await expect(amount).toHaveText(String(mage.shield));
  const {x, z} = mage.position;
  const {enemyId} = await action("spawn_enemy", {type: "goblin", position: {x: x + .75, z}});
  await expect.poll(async () => (await state()).enemies[enemyId]?.slowed).toBe(true);
  const hit = (await state()).players[playerId];
  expect(hit.hp).toBe(mage.hp);
  expect(hit.shield).toBeLessThan(mage.shield);
  expect(hit.shield).toBeGreaterThan(0);
  await expect(amount).toHaveText(String(hit.shield));
  await expect(amount).toBeHidden({timeout: 7000});
  expect((await state()).players[playerId].shield).toBe(0);
});
