import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const api = "http://127.0.0.1:8000/debug/raid";
async function debug(request: APIRequestContext, action: string, payload = {}) {
  const response = await request.post(api + "/action", { data: { action, payload } });
  expect(response.ok()).toBe(true);
}
const state = async (request: APIRequestContext) => (await request.get(api + "/state")).json();

async function enter(page: Page, hero = "paladin") {
  await page.getByTestId("class-" + hero).click();
  for (let left = 2; left >= 0; left--) {
    await page.getByTestId("lobby-upgrade-max_health").click();
    await expect(page.getByTestId("lobby-upgrade-points")).toHaveText(String(left));
  }
  await page.getByTestId("ready-button").click();
  await expect(page.locator("#raidStatus")).toBeVisible({timeout: 15000});
}

test.beforeEach(async ({request}) => debug(request, "reset_match"));

test("raid guide, animated hammer, ten encounters, relics, wipe recovery and victory", async ({page, request}) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "error" && /shader/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/");
  const nav = page.locator(".modeNav a");
  await expect(nav).toHaveCount(3);
  await expect(nav.nth(1)).toHaveAttribute("href", "/raid");
  await nav.nth(1).click();
  await expect(page.locator(".lobbyBrand h1")).toHaveText("Molten Core");
  await page.getByTestId("raid-guide").click();
  await expect(page.locator("#raidGuide nav button")).toHaveCount(10);
  await page.locator("#raidGuide nav button").last().click();
  await expect(page.locator("#raidGuide article")).toContainText("Cyan Heart");
  await expect(page.locator("#raidGuide article .lethalStrike em")).toHaveText("Lethal · 4s");
  await page.locator("#raidGuide button[data-guard=fume_wisp]").click();
  await expect(page.locator("#raidGuardInfo")).toContainText("root other guards");
  await page.getByRole("button", {name: "Back to boss"}).click();
  await expect(page.locator("#raidGuardInfo")).toBeHidden();
  await expect(page.locator("#raidGuide h3")).toBeFocused();
  await page.keyboard.press("Escape");
  const canvas = page.getByTestId("arena");
  await expect.poll(() => canvas.evaluate((el: any) => el.scene.meshes.some(
    (m: any) => m.name.endsWith("-sunforge-core") && m.isEnabled()))).toBe(true);
  await enter(page);
  const hero = Object.keys((await state(request)).players)[0];
  const status = page.locator("#raidStatus");
  await expect(status).toContainText("Clear pack 1 of 2");
  await expect(page.getByTestId("player-level")).toContainText("4");
  await debug(request, "raid_clear");
  await expect(status).toContainText("Clear pack 2 of 2");
  const bosses = ["Rivetmaw", "Cinderfang", "Tidecoil", "Kilnheart", "Vesper", "Azrak", "Sister Pyra", "Torvok", "Brimwing", "Solkar"];
  for (const [index, boss] of bosses.entries()) {
    const room = index + 1;
    if (room === 1) await debug(request, "raid_clear");
    else await debug(request, "raid_room", {room, stage: "boss"});
    await expect(page.locator("#bossFrame")).toContainText(boss);
    await expect(page.locator("#bossFrame small")).toHaveCount(0);
    await expect(status).toHaveAttribute("title", "Open raid guide");
    const snapshot = await state(request);
    const id = Object.keys(snapshot.enemies)[0];
    await expect.poll(() => canvas.evaluate((el: any, {room, id}) => {
      const scene = el.scene;
      return scene.meshes.filter((m: any) => /^raid-room-\d+-floor$/.test(m.name)).length === 1
        && !!scene.getMeshByName(`raid-room-${room}-floor`)
        && scene.getTransformNodeByName(id)?.getChildMeshes().length >= 5;
    }, {room, id})).toBe(true);
    if (room === 4) {
      await expect(page.locator("#bossFrame")).not.toContainText("Furnace linked");
      await status.click();
      await expect(page.locator("#raidGuide article")).toContainText("5 m");
      await page.locator("#raidGuide header button").click();
      await expect.poll(() => canvas.evaluate((el: any) => {
        const ward = el.scene.getMeshByName("raid-ward-0");
        return ward?.isEnabled() && ward.isReady();
      })).toBe(true);
    }
    if (room === 1) {
      await debug(request, "set_enemy_target", {playerId: hero, targetId: id});
      await expect(page.locator(".targetPortrait")).toHaveCSS("background-image", /embervault-faces/);
      await status.click();
      await expect(page.locator("#raidGuide article")).toContainText("Rivet Drill");
      await page.locator("#raidGuide header button").click();
    }
    await debug(request, "raid_clear");
    if (room === 10) break;
    const advance = page.getByTestId("raid-advance");
    if ([2, 5, 8].includes(room)) {
      const quench = page.getByTestId("raid-quench");
      await expect(quench).toBeVisible();
      await expect(advance).toBeHidden();
      await expect.poll(() => canvas.evaluate((el: any) => el.scene.getMeshByName("seal-glyph")?.isReady())).toBe(true);
      await quench.click();
      await expect(quench).toBeDisabled();
    }
    await expect(advance).toBeVisible({timeout: 6500});
    if (room === 1) {
      await page.locator("#raidLoot").click();
      const offers = page.locator("#legacyLoot [data-offer]");
      await expect(offers).toHaveCount(2);
      await offers.first().click();
      await expect(page.locator("#raidLoot")).toBeHidden();
    }
    await advance.click();
    await expect(status).toContainText("Clear pack 1");
    if (room === 1) {
      await debug(request, "kill_player", {playerId: hero});
      await expect(page.getByTestId("raid-retry")).toHaveText("Retry Cinder Den");
      await page.getByTestId("raid-retry").click();
      await expect(page.getByTestId("end-screen")).toBeHidden();
      await expect(status).toContainText("Cinder Den");
    }
  }
  await expect(page.locator("#endTitle")).toHaveText("Molten Core cleared");
  await expect(page.locator("#legacySummary")).toHaveText("10 / 10 bosses defeated");
  await page.getByTestId("restart-button").click();
  await expect(page.getByTestId("lobby")).toBeVisible();
  await expect.poll(() => canvas.evaluate((el: any) => el.scene.meshes.some(
    (m: any) => m.name.startsWith("raid-room-")))).toBe(false);
  expect(errors).toEqual([]);
});

test("mobile raid controls fit and keep the guide accessible during combat", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/raid/?q=low");
  await page.getByTestId("raid-guide").click();
  const guide = page.locator("#raidGuide");
  await guide.locator("nav button").last().click();
  await expect(guide.locator("h3")).toContainText("Solkar");
  await guide.locator("button[data-guard=ash_hound]").click();
  await expect(guide.locator("#raidGuardInfo")).toContainText("Ash Breath");
  await expect(guide.locator("#raidGuardInfo")).toBeInViewport();
  expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await guide.locator("header button").click();
  await enter(page);
  await page.locator("#raidStatus").click();
  await expect(guide.locator("h3")).toHaveText("Rivetmaw");
  await guide.locator("header button").click();
  await page.setViewportSize({width: 568, height: 320});
  await page.locator("#raidStatus").click();
  await guide.locator("header button").click();
  await expect(guide).toBeHidden();
});

test("two raiders share a gate, rejoin their own seat and leave the waves lobby separate", async ({page, context, request}) => {
  test.setTimeout(60_000);
  await request.post("http://127.0.0.1:8000/debug/action", {data: {action:"reset_match"}});
  const second = await context.newPage();
  await Promise.all([page.goto("/raid?q=low"), second.goto("/raid?q=low")]);
  await expect(page.getByTestId("lobby-player")).toHaveCount(2);
  await Promise.all([enter(page), enter(second, "priest")]);
  const before = await state(request);
  const ids = Object.keys(before.players);
  expect(ids).toHaveLength(2);
  await debug(request, "raid_room", {room: 1, stage: "gate"});
  await expect(second.getByTestId("raid-advance")).toBeVisible();
  await page.getByTestId("raid-advance").click();
  await expect(second.locator("#raidStatus")).toContainText("Cinder Den");
  await second.reload();
  await expect(second.locator("body")).toHaveAttribute("data-spectator", "false");
  await expect(second.locator("#raidStatus")).toContainText("Cinder Den");
  await expect(second.getByTestId("ability-slot-1")).toBeVisible();
  expect(Object.keys((await state(request)).players).sort()).toEqual(ids.sort());
  await debug(request, "raid_room", {room: 2, stage: "gate"});
  await second.getByTestId("raid-quench").click();
  await expect(page.getByTestId("raid-quench")).toBeDisabled();
  await expect(page.getByTestId("raid-advance")).toBeVisible({timeout: 6500});
  await page.getByTestId("raid-advance").click();
  await expect(second.locator("#raidStatus")).toContainText("Sluice of Brass");
  const waves = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  expect(waves.matchState).toBe("lobby");
});


test("Hammer of Justice damages a boss without showing a stun", async ({page, request}) => {
  await page.goto("/raid?q=low");
  await enter(page);
  const playerId = Object.keys((await state(request)).players)[0];
  await debug(request, "choose_upgrade", {playerId, upgradeId: "learn:paladin_hammer_of_justice"});
  const hero = (await state(request)).players[playerId];
  const slot = hero.abilitySlots.paladin_hammer_of_justice;
  expect(slot).toBeGreaterThan(0);
  await debug(request, "spawn_enemy", {type: "rivetmaw", position: {x: 0, z: hero.position.z + 1.5}});
  const before = await state(request);
  const targetId = Object.keys(before.enemies).find(id => before.enemies[id].boss)!;
  await debug(request, "set_enemy_target", {playerId, targetId});
  await debug(request, "cast_ability", {playerId, slot});
  await expect(page.locator("#castFailure")).toContainText("Boss immune to stun");
  await expect(page.locator("#castFailure")).toBeHidden({timeout: 3000});
  const boss = (await state(request)).enemies[targetId];
  expect(boss.hp).toBeLessThan(before.enemies[targetId].hp);
  expect(boss.stunRemaining).toBe(0);
  expect(await page.getByTestId("arena").evaluate((el: any) =>
    el.scene.meshes.some((mesh: any) => mesh.name.startsWith("justice-stun-")))).toBe(false);
});

test("Cyan Heart kills at full health and releases heroes who run clear", async ({page, request}) => {
  test.setTimeout(60_000);
  await page.goto("/raid?q=low");
  await enter(page);
  const warning = page.locator("#raidWarning");
  const hero = Object.keys((await state(request)).players)[0];
  const pull = async () => {
    await debug(request, "raid_room", {room: 10, stage: "boss"});
    await expect(page.locator("#bossFrame")).toContainText("Solkar");
    await page.keyboard.down("w");
    await expect(warning).toBeVisible({timeout: 10_000});
    await page.keyboard.up("w");
    await expect(warning).toHaveAttribute("data-risk", "lethal");
    await expect(warning).toContainText("Cyan Heart");
    await expect(warning.locator("b")).toHaveText("Lethal · Cyan Heart");
    await expect(warning.locator("strong")).toHaveCount(0);
    await expect(page.locator("#bossFrame")).not.toContainText("Leave the heart");
    await expect(page.locator("#raidStatus")).toHaveAttribute("title", "Open raid guide");
    const fighter = (await state(request)).players[hero];
    expect(fighter.hp).toBeCloseTo(fighter.maxHealth, 1);
  };
  await pull();
  await expect(page.locator("#endTitle")).toHaveText("Wipe", {timeout: 7000});
  await page.getByTestId("raid-retry").click();
  await expect(page.getByTestId("end-screen")).toBeHidden();
  await pull();
  await page.keyboard.down("a");
  await expect(warning).toHaveAttribute("data-risk", "clear", {timeout: 3500});
  await page.keyboard.up("a");
  await expect(warning).toBeHidden();
  const after = await state(request);
  expect(after.matchState).toBe("running");
  expect(after.players[hero].hp).toBeGreaterThan(0);
});
