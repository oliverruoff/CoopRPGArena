import { expect, test } from "@playwright/test";

test("Frost Nova pins enemies in ice spikes and Ice Block encases the mage until expiry", async ({page, request}) => {
  const api = "http://127.0.0.1:8000/debug/pvp";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => { if (e.type() === "error" && /shader|WebGL/i.test(e.text())) errors.push(e.text()); });
  await debug("reset_match");
  await page.goto("/pvp");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-skyreach").click();
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-paladin").click();
  await expect(page.getByTestId("pvp-spell-paladin_judgement")).toBeVisible();
  await expect(page.getByTestId("pvp-spell-paladin_lay_on_hands")).toHaveCount(0);
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  const foe = await debug("add_bot", {classId: "priest", team: "red", name: "Rival"});
  await debug("start_match");
  await expect(page.locator("#hud")).toBeVisible();
  const state = await (await request.get(api + "/state")).json();
  const mage = Object.values<any>(state.players).find(p => !p.isBot);
  expect(mage.maxResource).toBe(210);
  await page.getByTestId("ability-slot-3").hover();
  await expect(page.getByTestId("ability-tooltip")).toContainText("Root 3s");
  await expect(page.getByTestId("ability-tooltip")).not.toContainText(/stun/i);
  await debug("place_player", {playerId: mage.id, x: -2, z: 0});
  await debug("place_player", {playerId: foe.playerId, x: 3, z: 0});
  await debug("cast_ability", {playerId: mage.id, slot: 3});
  const ice = () => page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return scene.meshes.filter((m: any) => /-ice-(block|spikes)$/.test(m.name) &&
      m.isEnabled() && m.isReady() && !m.isPickable && m.parent.scaling.y > .95)
      .map((m: any) => m.name.split("-").pop()).sort();
  });
  await expect.poll(ice).toEqual(["spikes"]);
  const bar = page.getByTestId("enemy-hp-bar").first();
  await expect(bar).toContainText(/FROZEN \d\.\ds/);
  await expect(bar).toHaveClass(/frozenEnemy/);
  await expect(bar).not.toHaveClass(/stunnedEnemy/);
  await expect.poll(async () => {
    await debug("cast_ability", {playerId: mage.id, slot: 6});
    return (await (await request.get(api + "/state")).json()).players[mage.id].iceBlocked;
  }).toBe(true);
  await expect.poll(ice).toContain("block");
  await expect.poll(ice, {timeout: 6500}).toEqual([]);
  await expect(bar).not.toContainText("FROZEN");
  expect(errors).toEqual([]);
});

test("PvP Frost Nova blocks running and jumping but allows a spell to finish", async ({browser, page, request}) => {
  const api = "http://127.0.0.1:8000/debug/pvp";
  const debug = (action: string, payload = {}) => request.post(api + "/action", {data: {action, payload}});
  const players = async () => (await (await request.get(api + "/state")).json()).players;
  await debug("reset_match");
  const rival = await browser.newPage();
  try {
    await Promise.all([page, rival].map(async (p, index) => {
      await p.goto("/pvp?q=low");
      await p.getByTestId(index ? "team-red" : "team-blue").click();
      await p.getByTestId("pvp-class-mage").click();
      await p.getByTestId("pvp-quick-build").click();
      await expect(p.locator("#pvpPointsUsed")).toHaveText("10");
    }));
    await page.getByTestId("pvp-choose-arena").click();
    await page.getByTestId("pvp-arena-skyreach").click();
    await debug("start_match");
    const fighters = Object.values<any>(await players());
    const me = fighters.find(p => p.team === "blue");
    const foe = fighters.find(p => p.team === "red");
    await debug("place_player", {playerId: me.id, x: -2, z: 0});
    await debug("place_player", {playerId: foe.id, x: 3, z: 0});
    await page.getByTestId("pvp-enemy-frame").click();
    await debug("cast_ability", {playerId: foe.id, slot: 3});
    await expect(page.locator("#pvpWarning")).toContainText("Frozen");
    await page.keyboard.down("w");
    await page.keyboard.press("Space");
    await page.keyboard.press("1");
    await expect(page.getByTestId("cast-bar")).toContainText("Firebolt");
    const frozen = (await players())[me.id];
    expect(frozen.activeEffects).toContainEqual(expect.objectContaining({abilityId: "mage_frost_nova"}));
    expect(frozen.stunned).toBeFalsy();
    expect(frozen.stunRemaining ?? 0).toBe(0);
    expect(frozen.jumping).toBe(false);
    expect(frozen.position).toMatchObject({x: -2, z: 0});
    await expect.poll(async () => (await players())[foe.id].hp).toBeLessThan(foe.hp);
    await expect(page.locator("#pvpWarning")).toBeEmpty();
    await expect.poll(async () => (await players())[me.id].position.z).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("w");
    await rival.close();
  }
});

test("PvP Ice Block can be cancelled by clicking its hotkey slot once the global cooldown ends", async ({page, request}) => {
  const api = "http://127.0.0.1:8000/debug/pvp";
  const debug = (action: string, payload = {}) => request.post(api + "/action", {data: {action, payload}});
  await debug("reset_match");
  await page.goto("/pvp");
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await debug("add_bot", {classId: "priest", team: "red", name: "Rival"});
  await debug("start_match");
  await expect(page.locator("#hud")).toBeVisible();
  const block = page.getByTestId("ability-slot-e");
  await page.keyboard.press("e");
  await expect(block).toHaveAccessibleName("Cancel Ice Block");
  await expect(block).not.toHaveClass(/onCooldown/);
  await block.click();
  await expect(block).toHaveAccessibleName("Ice Block", {timeout: 1500});
  await expect(block).toHaveClass(/onCooldown/);
  const state = await (await request.get(api + "/state")).json();
  const mage = Object.values<any>(state.players).find(p => !p.isBot);
  expect(mage.iceBlocked || mage.stunned).toBe(false);
  expect(mage.cooldowns.mage_ice_block).toBeGreaterThan(0);
});

test.describe("Co-op Ice Block", () => {
  test.use({hasTouch: true, viewport: {width: 390, height: 844}});

  test("the same slot can break the ice after the global cooldown with no mana", async ({page, request}) => {
    const api = "http://127.0.0.1:8000/debug";
    const debug = (action: string, payload = {}) => request.post(api + "/action", {data: {action, payload}});
    const snapshot = async () => (await (await request.get(api + "/state")).json()).players;
    await debug("reset_match");
    await page.goto("/");
    await page.getByTestId("class-mage").tap();
    await page.locator("#quickBlessings").tap();
    await page.getByTestId("ready-button").tap();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 14000});
    const players = await snapshot();
    const playerId = Object.keys(players)[0];
    await debug("give_xp", {playerId, amount: players[playerId].xpToNextLevel});
    await debug("choose_upgrade", {playerId, upgradeId: "learn:mage_ice_block"});
    const block = page.getByTestId("ability-slot-2");
    await expect(block).toHaveAccessibleName("Ice Block");
    await page.keyboard.press("2");
    await expect(block).toHaveAccessibleName("Cancel Ice Block");
    await debug("set_player_resource", {playerId, resource: 0});
    await expect(page.getByTestId("ability-slot-1")).toHaveClass(/insufficientResource/);
    await expect(block).not.toHaveClass(/onCooldown|insufficientResource/);
    expect((await snapshot())[playerId].iceBlocked).toBe(true);
    await block.tap();
    await expect(block).toHaveAccessibleName("Ice Block", {timeout: 1500});
    await expect(block).toHaveClass(/onCooldown/);
    const mage = (await snapshot())[playerId];
    expect(mage.iceBlocked).toBe(false);
    expect(mage.cooldowns.mage_ice_block).toBeGreaterThan(0);
  });
});
