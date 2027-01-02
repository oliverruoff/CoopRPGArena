import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";
import { expectNoRaidRelics } from "./raid-relics";

const backend = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const api = backend + "/debug/raid";
async function debug(request: APIRequestContext, action: string, payload = {}) {
  const response = await request.post(api + "/action", { data: { action, payload } });
  expect(response.ok()).toBe(true);
}
const state = async (request: APIRequestContext) => (await request.get(api + "/state")).json();

async function ready(page: Page, hero = "paladin") {
  await page.getByTestId("class-" + hero).click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpSpellCount")).toHaveText("6/6");
  await page.getByTestId("ready-button").click();
}

async function enter(page: Page, hero = "paladin") {
  await ready(page, hero);
  await skipRaidIntro(page);
}

test.beforeEach(async ({request}) => debug(request, "reset_match"));

test("the raid prologue downloads only the enabled audio tracks", async ({page}) => {
  const tracks: string[] = [];
  page.on("request", r => {
    if (r.url().includes("/audio/raids/")) tracks.push(new URL(r.url()).pathname);
  });
  await page.addInitScript(() => localStorage.setItem("sunfall-settings", JSON.stringify({
    master: 100, voice: 0, music: 0, effects: 50,
  })));
  await page.goto("/raid?q=low");
  await expect(page.getByTestId("class-paladin")).toBeVisible();
  await expect.poll(() => tracks).toEqual(["/audio/raids/core-effects.mp3"]);
});

test("Escape skips only the local prologue while the other player watches through the title", async ({page, context, request}) => {
  test.setTimeout(130_000);
  const viewer = await context.newPage();
  const errors: string[] = [];
  for (const client of [page, viewer]) client.on("pageerror", error => errors.push(error.message));
  // Observe the narration, score and effects, excluding looping game music.
  await context.addInitScript(() => {
    const tracks = new Set<AudioBufferSourceNode>();
    Object.assign(window, {raidTracks: tracks});
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (!this.loop && this.buffer && this.buffer.duration > 57) {
        tracks.add(this);
        this.addEventListener("ended", () => tracks.delete(this), {once: true});
      }
      return start.apply(this, args);
    };
  });
  const tracks = (client: Page) => client.evaluate(() => (window as any).raidTracks.size);
  await Promise.all([page.goto("/raid?q=low"), viewer.goto("/raid?q=low")]);
  await expect(page.getByTestId("lobby-player")).toHaveCount(2, {timeout: 20_000});
  await Promise.all([ready(page), ready(viewer, "priest")]);
  const film = viewer.locator("#raid-cinematic");
  await expect(film).toBeVisible({timeout: 20_000});
  const started = Date.now();
  await expect.poll(() => Promise.all([tracks(page), tracks(viewer)]), {timeout: 12_000}).toEqual([3, 3]);
  await skipRaidIntro(page);
  await expect.poll(() => Promise.all([tracks(page), tracks(viewer)])).toEqual([0, 3]);
  await expect(film).toBeVisible();
  await expect(viewer.locator("#raidStatus")).toBeHidden();

  // Both press the same key. Only the player who skipped may move.
  const {players} = await state(request);
  const runner = Object.keys(players).find(id => players[id].classId === "paladin")!;
  const watcher = Object.keys(players).find(id => players[id].classId === "priest")!;
  await viewer.keyboard.down("d");
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(request)).players[runner].position.x)
    .toBeGreaterThan(players[runner].position.x);
  await page.keyboard.up("d");
  await viewer.keyboard.up("d");
  expect((await state(request)).players[watcher].position).toEqual(players[watcher].position);
  await expect(film.locator(".cinema-line")).toHaveText(/\w+/, {timeout: 10_000});
  await expect(film).toHaveAttribute("data-shot", /^[1-9]\d*$/, {timeout: 18_000});

  // A rejoin even in the first room must not restart the film.
  await page.reload();
  await expect(page.locator("#raidStatus")).toBeVisible({timeout: 15_000});
  await expect(page.locator("#raid-cinematic")).toHaveCount(0);
  await expect(film.locator(".cinema-title")).toContainText(/Molten Core/i);
  await expect(film.locator(".cinema-title")).toHaveCSS("opacity", "1", {timeout: 60_000});
  await expect(film).toHaveCount(0, {timeout: 10_000});
  expect(Date.now() - started).toBeGreaterThan(50_000);
  await expect.poll(() => tracks(viewer)).toBe(0);
  await expect(viewer.locator("#raidStatus")).toBeVisible();
  await expect(viewer.getByTestId("ability-slot-1")).toBeVisible();
  await expect.poll(() => viewer.getByTestId("arena").evaluate((el: any) =>
    el.scene.activeCamera.getClassName())).toBe("ArcRotateCamera");
  expect(errors).toEqual([]);
});

test("raid guide, animated hammer, ten encounters, wipe recovery and victory without relics", async ({page, request}) => {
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
  await page.locator("#raidMapToggle").click();
  await expect(page.locator("#raidMap button")).toHaveCount(10);
  await page.locator("#raidMap").getByRole("button", {name: "Ragnaros"}).click();
  await expect(page.getByTestId("raid-model-preview")).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("raid-model-preview")).toHaveAttribute("data-kind", "mc_11502");
  await expect(page.locator(".raidFormation")).toContainText("8× Son of Flame");
  await expect(page.locator("#raidGuide article")).toContainText("Magma Blast");
  await expect(page.locator("#raidGuide article .lethalStrike em")).toHaveText("Lethal · 4s");
  await page.locator("#raidGuide button[data-guard=mc_12143]").click();
  await expect(page.getByTestId("raid-model-preview")).toHaveAttribute("data-kind", "mc_12143");
  await expect(page.locator("#raidGuardInfo")).toContainText("mana drain");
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
  await expect(status).toContainText("Reach Lucifron");
  await expect(page.getByTestId("player-level")).toBeHidden();
  await expect(page.getByTestId("xp-bar")).toBeHidden();
  await expect(page.getByTestId("level-up-panel")).toBeHidden();
  const opening = await state(request);
  expect(Object.keys(opening.raid.dungeon.bosses)).toHaveLength(10);
  expect(opening.raid.dungeon.locked).toEqual([9, 10]);
  expect(opening.raid.dungeon.defeated).toEqual([]);
  await expect(page.getByTestId("molten-minimap")).toBeVisible();
  const pullRadius = await canvas.evaluate((el: any) => el.scene.activeCamera.radius);
  await expect(page.locator("#raidCompass")).toHaveCount(0);
  const bosses = ["Lucifron", "Magmadar", "Gehennas", "Garr", "Baron Geddon", "Shazzrah",
    "Sulfuron Harbinger", "Golemagg", "Majordomo Executus", "Ragnaros"];
  for (const [index, boss] of bosses.entries()) {
    const room = index + 1;
    await debug(request, "raid_room", {room, stage: "boss"});
    await expect(page.locator("#bossFrame")).toContainText(boss);
    await expect(page.locator("#bossFrame small")).toHaveCount(0);
    await expect(status).toHaveAttribute("title", "Open raid guide");
    const snapshot = await state(request);
    const id = Object.keys(snapshot.enemies)[0];
    const kind = snapshot.enemies[id].type;
    const {hitRadius, modelSize} = snapshot.enemies[id];
    expect(hitRadius).toBeGreaterThan(3);
    expect(modelSize).toBeGreaterThan(3.5);
    expect(kind).toMatch(/^mc_\d{5}$/);
    expect(Object.keys(snapshot.enemies)).toHaveLength([3,1,3,9,1,1,5,3,9,1][index]);
    await expect.poll(() => canvas.evaluate((el: any, {room, id, kind, hitRadius, modelSize, pullRadius}) => {
      const scene = el.scene;
      const ring = scene.getMeshByName(id + "-ring");
      return scene.meshes.filter((m: any) => /^raid-room-\d+-floor$/.test(m.name)).length === 1
        && ring?.parent.metadata.size === modelSize
        && ring.parent.metadata.hitRadius === hitRadius
        && Math.abs(scene.activeCamera.radius - pullRadius) < .02
        && Math.abs(ring.getBoundingInfo().boundingBox.extendSize.x / 2.5 - hitRadius) < .001
        && !!scene.getMeshByName(`raid-room-${room}-floor`)
        && !!scene.getMeshByName(`${id}-${kind}-body`)?.skeleton
        && scene.meshes.filter((m:any)=>m.metadata?.entityId===id && m.isPickable && m.skeleton).length === 1
        && scene.getMeshByName(`${id}-${kind}-body`)?.getTotalVertices() > 0;
    }, {room, id, kind, hitRadius, modelSize, pullRadius})).toBe(true);
    if (room === 8) {
      await expect(page.locator("#bossFrame")).not.toContainText("Core Ragers");
      await status.click();
      await expect(page.locator("#raidGuide article")).toContainText("Core Ragers");
      await page.locator("#raidGuide header button[aria-label]").click();
      await expect.poll(() => canvas.evaluate((el: any) => {
        const ward = el.scene.getMeshByName("raid-ward-0");
        return ward?.isEnabled() && ward.isReady();
      })).toBe(true);
    }
    if (room === 1) {
      await debug(request, "set_enemy_target", {playerId: hero, targetId: id});
      await expect(page.locator(".targetPortrait")).toHaveCSS("background-image", /molten-faces/);
      expect(await canvas.evaluate((el:any,id)=>el.scene.getTransformNodeByName(id+"-target-arrow")===null,id)).toBe(true);
      await status.click();
      await expect(page.locator("#raidGuide article")).toContainText("Impending Doom");
      await page.locator("#raidGuide header button[aria-label]").click();
    }
    await debug(request, "raid_clear");
    if (room === 10) break;
    const advance = page.getByTestId("raid-advance");
    if (room >= 2 && room <= 8) {
      const quench = page.getByTestId("raid-quench");
      await expect(quench).toBeVisible();
      await expect(advance).toBeHidden();
      await expect.poll(() => canvas.evaluate((el: any) => el.scene.getMeshByName("seal-glyph")?.isReady())).toBe(true);
      await quench.click();
      await expect(quench).toBeDisabled();
    }
    await expect(advance).toBeVisible({timeout: 6500});
    if (room === 1) await expectNoRaidRelics(page);
    await advance.click();
    await expect(status).toContainText("Clear pack 1");
    if (room === 1) {
      await debug(request, "kill_player", {playerId: hero});
      await expect(page.getByTestId("raid-retry")).toHaveText("Retry Magmadar Cavern");
      await page.getByTestId("raid-retry").click();
      await expect(page.getByTestId("end-screen")).toBeHidden();
      await expect(status).toContainText("Magmadar Cavern");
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
  await guide.locator("#raidMapToggle").click();
  const southernPins = await guide.locator("#raidMap button").evaluateAll(pins =>
    pins.slice(4, 6).map(pin => pin.getBoundingClientRect().toJSON()));
  expect(southernPins[1].right).toBeLessThan(southernPins[0].left);
  await guide.locator("#raidMap").getByRole("button", {name: "Shazzrah"}).click();
  await expect(guide.locator("h3")).toHaveText("Shazzrah");
  await guide.locator("nav button").last().click();
  await expect(guide.locator("h3")).toContainText("Ragnaros");
  await guide.locator("button[data-guard=mc_12143]").click();
  await expect(guide.locator("#raidGuardInfo")).toContainText("mana drain");
  await expect(guide.locator("#raidGuardInfo")).toBeInViewport();
  expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await guide.locator("header button[aria-label]").click();
  await enter(page);
  await page.locator("#raidStatus").click();
  await expect(guide.locator("h3")).toHaveText("Lucifron");
  await guide.locator("header button[aria-label]").click();
  await page.setViewportSize({width: 568, height: 320});
  await page.locator("#raidStatus").click();
  await guide.locator("header button[aria-label]").click();
  await expect(guide).toBeHidden();
});

test("two raiders share a gate, rejoin their own seat and leave the waves lobby separate", async ({page, context, request}) => {
  test.setTimeout(60_000);
  await request.post(backend + "/debug/action", {data: {action:"reset_match"}});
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
  await expect(second.locator("#raidStatus")).toContainText("Magmadar Cavern");
  await second.reload();
  await expect(second.locator("body")).toHaveAttribute("data-spectator", "false");
  await expect(second.locator("#raidStatus")).toContainText("Magmadar Cavern");
  await expect(second.getByTestId("ability-slot-1")).toBeVisible();
  expect(Object.keys((await state(request)).players).sort()).toEqual(ids.sort());
  await debug(request, "raid_room", {room: 2, stage: "gate"});
  await second.getByTestId("raid-quench").click();
  await expect(page.getByTestId("raid-quench")).toBeDisabled();
  await expect(page.getByTestId("raid-advance")).toBeVisible({timeout: 6500});
  await page.getByTestId("raid-advance").click();
  await expect(second.locator("#raidStatus")).toContainText("Gehennas' Reach");
  const waves = await (await request.get(backend + "/debug/state")).json();
  expect(waves.matchState).toBe("lobby");
});


test("the red ring is selectable on bare ground up to its edge", async ({page, request}) => {
  await page.goto("/raid?q=low");
  await enter(page, "warrior");
  await debug(request, "raid_room", {room: 10, stage: "boss"});
  await expect(page.locator("#bossFrame")).toContainText("Ragnaros");
  const canvas = page.getByTestId("arena");
  const snapshot = await state(request);
  const id = Object.keys(snapshot.enemies)[0];
  const hero = Object.keys(snapshot.players)[0];
  const {hitRadius} = snapshot.enemies[id];
  // Keep the hero out of aggro range and zoom manually to see the distant floor.
  await canvas.hover();
  await page.mouse.wheel(0,1050);
  await expect.poll(() => canvas.evaluate((el:any)=>el.scene.activeCamera.radius)).toBeGreaterThan(45);
  // Use the near corner of the circle where the floor is visible even
  // under the hammer. Exclude direct mesh hits from the selection test.
  const point = (fraction: number) => canvas.evaluate((el: any, {id, fraction}) => {
    const scene = el.scene;
    const root = scene.getMeshByName(id + "-ring").parent;
    const p = root.position.clone();
    p.x += .6 * root.metadata.hitRadius * fraction;
    p.z -= .8 * root.metadata.hitRadius * fraction;
    p.y = .045;
    const projected = p.constructor.TransformCoordinates(p, scene.getTransformMatrix());
    const x = (1 + projected.x) * el.clientWidth / 2;
    const y = (1 - projected.y) * el.clientHeight / 2;
    const pick = scene.pick(x, y, (m: any) => m.metadata?.entityId && m.isEnabled() && m.isPickable && m.isVisible);
    if (pick?.hit) throw Error("Expected uncovered ground at the edge");
    return {x, y};
  }, {id, fraction});
  await expect.poll(() => canvas.evaluate((el: any, id) =>
    el.scene.getMeshByName(id + "-ring")?.material.isReady(), id)).toBe(true);
  await canvas.click({position: await point(.88)});
  await expect.poll(async () => (await state(request)).players[hero].targetId).toBe(id);
  await page.locator('#action [data-ability-id="warrior_strike"]').hover();
  await expect.poll(() => canvas.evaluate((el: any) =>
    el.scene.getMeshByName("hover-range-ring")?.metadata.radius)).toBeCloseTo(2.2 + hitRadius);
  await canvas.click({position: await point(1.12)});
  await expect.poll(async () => (await state(request)).players[hero].targetId).toBeFalsy();
});

test("the warlock's raid action banishes a targeted Firesworn", async ({page, request}) => {
  await page.goto("/raid?q=low");
  await enter(page, "warlock");
  const playerId = Object.keys((await state(request)).players)[0];
  await debug(request, "raid_room", {room: 4, stage: "boss"});
  const enemies = (await state(request)).enemies;
  const targetId = Object.keys(enemies).find(id => enemies[id].type === "mc_12099")!;
  await debug(request, "set_enemy_target", {playerId, targetId});
  await page.keyboard.down("w");
  const action = page.getByTestId("raid-counter");
  await expect(action).toContainText("Banish", {timeout: 9000});
  await page.keyboard.up("w");
  await action.click();
  await expect.poll(async () => (await state(request)).enemies[targetId]?.stunRemaining).toBeGreaterThan(0);
  await expect(action).toBeHidden();
});

test("Hammer of Justice damages a boss without showing a stun", async ({page, request}) => {
  await page.goto("/raid?q=low");
  await enter(page);
  const playerId = Object.keys((await state(request)).players)[0];
  const hero = (await state(request)).players[playerId];
  const slot = hero.abilitySlots.paladin_hammer_of_justice;
  expect(slot).toBeGreaterThan(0);
  await debug(request, "spawn_enemy", {type: "mc_12118", position: {x: hero.position.x, z: hero.position.z + 1.5}});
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

test("Magma Blast kills at full health and releases heroes who run clear", async ({page, request}) => {
  test.setTimeout(60_000);
  await page.goto("/raid?q=low");
  await enter(page);
  const warning = page.locator("#raidWarning");
  const hero = Object.keys((await state(request)).players)[0];
  const pull = async () => {
    await debug(request, "raid_room", {room: 10, stage: "boss"});
    await expect(page.locator("#bossFrame")).toContainText("Ragnaros");
    await page.keyboard.down("w");
    await expect(warning).toBeVisible({timeout: 10_000});
    await page.keyboard.up("w");
    await expect(warning).toHaveAttribute("data-risk", "lethal");
    await expect(warning).toContainText("Magma Blast");
    await expect(warning.locator("b")).toHaveText("Lethal · Magma Blast");
    await expect(warning.locator("strong")).toHaveCount(0);
    await expect(page.locator("#bossFrame")).not.toContainText("Leave the fire");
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
