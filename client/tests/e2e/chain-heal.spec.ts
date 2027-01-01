import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

async function openArena(page: Page, request: APIRequestContext, hero: string, spell: string) {
  const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
  async function debug(action: string, payload = {}) {
    const response = await request.post(api + "/debug/pvp/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  }
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await debug("reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-skyreach").click();
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-" + hero).click();
  await page.getByTestId("pvp-spell-" + spell).click();
  await page.getByRole("button", {name: "Attributes", exact: true}).click();
  for (let points = 2; points <= 10; points++) {
    await page.getByTestId("pvp-stat-max_health").click();
    await expect(page.locator("#pvpPointsUsed")).toHaveText(String(points));
  }

  // Idle clients keep the targets still and avoid unrelated bot casts.
  const others: WebSocket[] = [];
  page.once("close", () => others.forEach(ws => ws.close()));
  for (const [team, classId] of [["blue", "mage"], ["blue", "hunter"], ["red", "warrior"]]) {
    const ws = new WebSocket(api.replace(/^http/, "ws") + "/ws/pvp");
    others.push(ws);
    await new Promise(resolve => ws.addEventListener("message", resolve, {once:true}));
    for (const message of [{type:"select_team", team}, {type:"select_class", classId}, {type:"quick_build"}])
      ws.send(JSON.stringify(message));
  }
  const state = async () => (await request.get(api + "/debug/pvp/state")).json();
  await expect.poll(async () => Object.values<any>((await state()).players).filter(p => p.build.length === 10).length).toBe(4);
  await debug("start_match");
  await expect(page.locator("#hud")).toBeVisible();
  return {debug, errors, state, players: Object.values<any>((await state()).players)};
}

test("Chain Heal animates successive arrivals at two allies and back to the shaman", async ({page, request}) => {
  const {debug, errors, players} = await openArena(page, request, "shaman", "shaman_chain_heal");
  const route = ["mage", "hunter", "shaman"].map(hero => players.find(p => p.classId === hero).id);
  for (const [i, [x, z]] of [[-3.5, 2], [1.5, 3.8], [0, -3]].entries()) {
    await debug("place_player", {playerId: route[i], x, z});
    await debug("set_player_hp", {playerId: route[i], hp: 30});
  }
  await debug("set_target", {playerId: route[2], targetId: route[0]});
  await expect(page.getByTestId("target-frame")).toHaveAttribute("data-unit", route[0]);
  // Sample the rendered particle batch alongside the floating numbers.
  const effects = await page.evaluateHandle(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    const atlas = scene.getMeshByName("spell-atlas");
    const result = { arrivals: new Map<string, number>(), peak: 0 };
    const observer = scene.onAfterRenderObservable.add(() => {
      if (atlas.isEnabled()) result.peak = Math.max(result.peak, atlas.subMeshes[0].indexCount / 6);
      for (const hit of document.querySelectorAll<HTMLElement>('[data-testid="floating-heal"]')) {
        const unit = hit.dataset.unit!;
        if (!result.arrivals.has(unit)) result.arrivals.set(unit, performance.now());
      }
      if (result.arrivals.size === 3) scene.onAfterRenderObservable.remove(observer);
    });
    return result;
  });
  await page.keyboard.press("1");
  await expect.poll(() => effects.evaluate(e => [...e.arrivals.keys()])).toEqual(route);
  const {times, peak} = await effects.evaluate(e => ({times: [...e.arrivals.values()], peak: e.peak}));
  expect(times[2] - times[0]).toBeGreaterThan(200);
  expect(peak).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test("Holy Shock instantly heals the selected ally then damages the selected enemy", async ({page, request}) => {
  const spell = "paladin_holy_shock";
  const {debug, errors, players, state} = await openArena(page, request, "paladin", spell);
  const [playerId, ally, foe] = ["paladin", "mage", "warrior"].map(hero => players.find(p => p.classId === hero).id);
  for (const [id, x] of [[playerId, 0], [ally, -5], [foe, 5]]) {
    await debug("place_player", {playerId: id, x, z: 0});
    await debug("set_player_hp", {playerId: id, hp: 80});
  }
  for (const [targetId, kind] of [[ally, "heal"], [foe, "damage"]]) {
    await debug("set_target", {playerId, targetId});
    await expect(page.getByTestId("target-frame")).toHaveAttribute("data-unit", targetId);
    await page.keyboard.press("1");
    await expect(page.locator(`[data-testid="floating-${kind}"][data-unit="${targetId}"]`).first()).toBeVisible();
    const snapshot = await state();
    const events = snapshot.events.filter((e: any) => e.abilityId === spell && e.targetId === targetId);
    expect(events.map((e: any) => e.type)).toEqual(["cast_complete", kind]);
    expect(events[0].kind).toBe(kind);
    if (kind === "heal") {
      expect(snapshot.players[ally].hp).toBeGreaterThan(80);
      await expect.poll(async () => (await state()).players[playerId].cooldowns[spell], {timeout: 10000}).toBe(0);
    } else expect(snapshot.players[foe].hp).toBeLessThan(80);
  }
  expect(errors).toEqual([]);
});
