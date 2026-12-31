import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const coop = api + "/debug";
const pvp = coop + "/pvp";

function actions(request: APIRequestContext, api: string) {
  return async (action: string, payload = {}) => {
    const response = await request.post(api + "/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
}

async function toggleArcs(page: Page, enabled: boolean) {
  await page.locator(".settingsButton:visible").click();
  await page.locator("#setting-arcHud").setChecked(enabled);
  await page.getByRole("button", {name: "Close settings"}).click();
}

async function checkArcs(page: Page, resource: string) {
  const arcs = page.getByTestId("arc-hud");
  await expect(arcs).toBeVisible();
  // The paths are clipped to a crescent. Check the full SVG's viewport
  // coverage, since IntersectionObserver also subtracts each clipped area.
  await expect(arcs.locator("svg")).toBeInViewport({ratio: 0.99});
  await expect(arcs).toHaveAttribute("id", "arcHud");
  await expect(arcs).toHaveAttribute("data-resource", resource);
  await expect(page.getByTestId("cast-bar")).toHaveCount(1);
  await expect(arcs.locator("[data-meter]")).toHaveCount(4);
  await expect(arcs.locator("span, text")).toHaveCount(0);
  await expect(arcs).not.toContainText(/\d/);
  for (const meter of ["health", "resource"]) {
    const path = arcs.locator('path[data-meter="' + meter + '"]');
    await expect(path).toHaveAttribute("pathLength", "100");
    await expect(path).toBeVisible();
    // Read both HUDs in one frame, even when resources regenerate between snapshots.
    const readSnapshot = () => path.evaluate((node, meter) => {
      const id = meter === "health" ? "hp" : "res";
      const bar = document.getElementById(id)!;
      const path = node as SVGPathElement;
      const mid = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
      const hit = document.elementFromPoint(mid.x, mid.y);
      return {
        offset: parseFloat(path.getAttribute("stroke-dashoffset") ?? ""),
        percent: parseFloat(bar.style.width),
        correctSide: meter === "health" ? mid.x < innerWidth / 2 : mid.x > innerWidth / 2,
        clickThrough: !!hit && !hit.closest("#arcHud"),
      };
    }, meter);
    // The fixed HUD updates less frequently than the projected arcs.
    await expect(async () => {
      const snapshot = await readSnapshot();
      expect(snapshot.correctSide).toBe(true);
      expect(snapshot.offset).toBeCloseTo(100 - snapshot.percent, 1);
      expect(snapshot.clickThrough).toBe(true);
    }).toPass({timeout: 3000});
  }
}

test("ArcHUD is opt-in and shares its saved setting across both lobbies and reloads", async ({page, request}) => {
  await actions(request, coop)("reset_match");
  await actions(request, pvp)("reset_match");
  await page.goto("/?q=low");
  const toggle = page.locator("#setting-arcHud");
  await expect(toggle).toBeAttached();
  await expect(toggle).not.toBeChecked();
  await toggleArcs(page, true);
  await expect(page.getByTestId("arc-hud")).toBeHidden();
  await page.reload();
  await expect(toggle).toBeChecked();
  await page.goto("/pvp?q=low");
  await expect(toggle).toBeChecked();
  await page.reload();
  await expect(toggle).toBeChecked();
  await expect(page.getByTestId("arc-hud")).toBeHidden();
  await toggleArcs(page, false);
  await page.goto("/?q=low");
  await expect(toggle).toBeAttached();
  await expect(toggle).not.toBeChecked();
});

test("ArcHUD can be enabled and disabled mid-wave and tracks partial health and mana", async ({page, request}) => {
  const debug = actions(request, coop);
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 15000});
  const arcs = page.getByTestId("arc-hud");
  await expect(arcs).toBeHidden();
  await toggleArcs(page, true);
  await checkArcs(page, "mana");
  await debug("force_wave_complete");
  const {players} = await (await request.get(coop + "/state")).json();
  const playerId = Object.keys(players)[0];
  await debug("set_player_hp", {playerId, hp: 51});
  await debug("set_player_resource", {playerId, resource: 30});
  const offset = async (meter: string) => {
    const path = arcs.locator('path[data-meter="' + meter + '"]');
    return parseFloat(await path.getAttribute("stroke-dashoffset") ?? "");
  };
  await expect.poll(() => offset("health")).toBeCloseTo(100 - 100 * 51 / players[playerId].maxHealth, 1);
  // Mana regenerates while the wave is paused, so allow it to rise from 30.
  await expect.poll(() => offset("resource")).toBeGreaterThan(50);
  expect(await offset("resource")).toBeLessThan(100);
  await checkArcs(page, "mana");
  await toggleArcs(page, false);
  await expect(arcs).toBeHidden();
  await expect(page.locator("#hud")).toBeVisible();
});

test.describe("ArcHUD on touch devices", () => {
  test.use({hasTouch: true, isMobile: true, viewport: {width: 390, height: 844}});

  test("tapping plates changes the outer target arc, and the casting arc tracks a mount", async ({page,request}) => {
    test.setTimeout(60_000);
    const debug = actions(request, pvp);
    await debug("reset_match");
    await page.addInitScript(() => localStorage.setItem("sunfall-settings", JSON.stringify({arcHud:true})));
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-mode-battleground").tap();
    await page.locator(".pvpMobileTeams [data-team=red]").tap();
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    const others: WebSocket[] = [];
    try {
      for (const [team,classId] of [["blue","priest"],["red","warrior"]]) {
        const ws = new WebSocket(api.replace(/^http/,"ws") + "/ws/pvp");
        others.push(ws);
        await new Promise(resolve => ws.addEventListener("message",resolve,{once:true}));
        for (const data of [{type:"select_team",team},{type:"select_class",classId},{type:"quick_build"},{type:"ready",ready:true}])
          ws.send(JSON.stringify(data));
      }
      await expect(page.locator("#renderCanvas")).toHaveAttribute("data-emberfall","ready",{timeout:30000});
      await page.getByTestId("pvp-ready").tap();
      await expect(page.getByTestId("pvp-score")).toBeVisible({timeout:15000});
      await debug("set_elapsed",{seconds:2});
      const state = async () => (await request.get(pvp + "/state")).json();
      const players = Object.values<any>((await state()).players);
      const me = players.find(p => p.classId === "mage");
      const enemy = players.find(p => p.classId === "priest");
      const ally = players.find(p => p.classId === "warrior");
      for (const [index,p] of [enemy, ally].entries()) {
        await debug("place_player",{playerId:p.id, x:me.position.x + (index ? -3 : 3), y:me.position.y, z:me.position.z + 5});
      }
      await debug("set_player_hp",{playerId:enemy.id,hp:50});
      await page.keyboard.press("v");
      const arcs = page.getByTestId("arc-hud");
      const target = arcs.locator('[data-meter="target"]'), cast = arcs.locator('[data-meter="cast"]');
      await expect(target).toBeHidden();
      await expect(cast).toBeHidden();
      await page.locator(".enemyHpTrack").tap();
      await expect(page.getByTestId("target-resource-bar")).toHaveText(/Mana \d+\/\d+/);
      await expect(target).toBeVisible();
      await expect(target).toHaveCSS("color","rgb(255, 69, 64)");
      await expect.poll(async () => Number(await target.getAttribute("stroke-dashoffset"))).toBeCloseTo(100-5000/enemy.maxHealth,1);
      await page.getByTestId("ally-hp-bar").tap();
      await expect(page.getByTestId("target-resource-bar")).toHaveText(/Rage \d+\/\d+/);
      await expect(target).toHaveCSS("color","rgb(255, 224, 65)");
      await page.getByTestId("mount-button").tap();
      await expect(cast).toBeVisible();
      await expect(cast).toHaveCSS("color","rgb(255, 224, 65)");
      await expect.poll(async () => Number(await cast.getAttribute("stroke-dashoffset"))).toBeLessThan(75);
      await expect(cast).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(target).toBeHidden();
    } finally { others.forEach(ws => ws.close()); }
  });

  for (const [hero, resource] of [["rogue", "energy"], ["hunter", "focus"], ["warrior", "rage"]]) {
    test(hero + " sees the right resource and can still target opponents in PvP", async ({page, request}) => {
      const debug = actions(request, pvp);
      await debug("reset_match");
      await page.goto("/pvp?q=low");
      await page.locator("#lobby .settingsButton").tap();
      await page.locator("#setting-arcHud").tap();
      await page.getByRole("button", {name: "Close settings"}).tap();
      await page.getByTestId("pvp-mode-ffa").tap();
      await page.getByTestId("pvp-class-" + hero).tap();
      await page.getByTestId("pvp-quick-build").tap();
      await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
      await debug("add_bot", {classId: "priest", name: "Rival"});
      await debug("start_match");
      await checkArcs(page, resource);
      await page.setViewportSize({width: 844, height: 390});
      await checkArcs(page, resource);
      const rival = page.getByTestId("pvp-enemy-frame");
      await rival.tap();
      await expect(rival).toHaveAttribute("aria-pressed", "true");
    });
  }
});
