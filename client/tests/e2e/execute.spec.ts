import { expect, test, type APIRequestContext, type Locator } from "@playwright/test";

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

async function expectExecute(slot: Locator, ready: boolean, timeout = 5000) {
  await expect.poll(() => slot.evaluate(button => ({
    ready: button.classList.contains("executeReady"),
    locked: button.classList.contains("executeLocked"),
    disabled: button.getAttribute("aria-disabled"),
  })), {timeout}).toEqual({ready, locked: !ready, disabled: String(!ready)});
}

test("PvP Execute checks exact health, rage, range, line of sight and both cooldowns", async ({browser, page, request}) => {
  const {action, state} = game(request, "pvp");
  await action("reset_match");
  const other = await browser.newPage();
  try {
    // Two stationary players keep health and distance stable between assertions.
    await Promise.all([page, other].map(async (p, index) => {
      await p.goto("/pvp?q=low");
      await p.getByTestId(index ? "team-red" : "team-blue").click();
      await p.getByTestId("pvp-class-warrior").click();
      await p.getByTestId("pvp-quick-build").click();
      await expect(p.locator("#pvpPointsUsed")).toHaveText("10");
    }));
    await page.getByTestId("pvp-choose-arena").click();
    await page.getByTestId("pvp-arena-skyreach").click();
    await action("start_match");
    const execute = page.getByTestId("ability-slot-e");
    await expect(execute).toHaveAttribute("data-ability-id", "warrior_execute");
    const fighters = Object.values<any>((await state()).players);
    const me = fighters.find(p => p.team === "blue");
    const foe = fighters.find(p => p.team === "red");
    const health = (hp: number) => action("set_player_hp", {playerId: foe.id, hp});
    const rage = (resource: number) => action("set_player_resource", {playerId: me.id, resource});
    const move = (x: number, z: number) => action("place_player", {playerId: foe.id, x, z});
    // 2.2 m is outside the 2 m auto-attack range but inside Execute's 2.4 m.
    await action("place_player", {playerId: me.id, x: 5.9, z: 8.2});
    await move(5.9, 10.4);
    await rage(30);
    const threshold = foe.stats.maxHealth * .35;
    await health(threshold - .01);
    await expectExecute(execute, false);
    await page.getByTestId("pvp-enemy-frame").click();
    await expectExecute(execute, true);

    // These values look identical once rounded for the HUD.
    await health(threshold);
    await expectExecute(execute, false);
    await health(threshold - .01);
    await expectExecute(execute, true);
    await rage(29.99);
    await expectExecute(execute, false);
    await rage(30);
    await expectExecute(execute, true);

    await move(5.9, 10.7);
    await expectExecute(execute, false);
    await move(5.9, 10.4);
    await expectExecute(execute, true);
    // Same 2.2 m distance across the edge of Skyreach's pillar at (7, 7).
    await move(8.1, 8.2);
    await expectExecute(execute, false);
    await move(5.9, 10.4);
    await expectExecute(execute, true);

    await rage(100);
    await page.getByTestId("ability-slot-q").click(); // Shield Wall triggers the GCD.
    await expect(execute).toHaveClass(/globalCooldown/);
    await expectExecute(execute, false);
    await expectExecute(execute, true);

    // Give the opponent a shield so even a critical Execute leaves a valid target.
    await action("set_player_resource", {playerId: foe.id, resource: 100});
    await action("cast_ability", {playerId: foe.id, slot: foe.abilitySlots.warrior_shield_wall});
    await execute.click();
    await expect(execute).toHaveClass(/onCooldown/);
    await expect(page.getByTestId("ability-slot-1")).not.toHaveClass(/onCooldown/);
    await expectExecute(execute, false);
    await expectExecute(execute, true, 7000);
  } finally {
    await other.close();
  }
});

test("co-op Execute lights up as melee hits weaken a target and locks when it dies", async ({page, request}) => {
  const {action, state} = game(request, "pve");
  await action("reset_match");
  await page.goto("/");
  await page.getByTestId("class-warrior").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 14000});
  const warrior = Object.values<any>((await state()).players)[0];
  const playerId = warrior.id;
  await action("give_xp", {playerId, amount: warrior.xpToNextLevel});
  await action("choose_upgrade", {playerId, upgradeId: "learn:warrior_execute"});
  const execute = page.getByTestId("ability-slot-2");
  await expect(execute).toHaveAttribute("data-ability-id", "warrior_execute");
  await action("set_player_resource", {playerId, resource: 100});
  const {x, z} = warrior.position;
  const {enemyId} = await action("spawn_enemy", {type: "lancer", position: {x: x + .75, z}});
  await action("set_enemy_target", {playerId, targetId: enemyId});
  await expect(page.getByTestId("target-frame")).toContainText("Ash Lancer");
  await expectExecute(execute, false);
  await expectExecute(execute, true, 10000);
  await action("kill_enemy", {enemyId});
  await expectExecute(execute, false);
});
