import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const coop = "http://127.0.0.1:8000/debug";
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
  await expect(arcs.locator("[data-meter]")).toHaveCount(2);
  for (const meter of ["health", "resource"]) {
    const path = arcs.locator('path[data-meter="' + meter + '"]');
    const label = arcs.getByTestId("arc-hud-" + meter);
    await expect(path).toHaveAttribute("pathLength", "100");
    await expect(path).toBeVisible();
    await expect(label).toBeInViewport({ratio: 0.99});
    await expect(label).toHaveText(/^\d+\/\d+$/);
    // Read both HUDs in one frame, even when resources regenerate between snapshots.
    const readSnapshot = () => path.evaluate((node, meter) => {
      const id = meter === "health" ? "hp" : "res";
      const bar = document.getElementById(id)!;
      const label = document.querySelector('[data-testid="arc-hud-' + meter + '"]')!;
      const path = node as SVGPathElement;
      const mid = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
      const rect = label.getBoundingClientRect();
      const through = (x: number, y: number) => {
        const hit = document.elementFromPoint(x, y);
        return !!hit && !hit.closest("#arcHud");
      };
      return {
        label: label.textContent,
        expected: document.getElementById(id + "Label")!.textContent!.match(/\d+\/\d+$/)?.[0],
        offset: parseFloat(path.getAttribute("stroke-dashoffset") ?? ""),
        percent: parseFloat(bar.style.width),
        correctSide: meter === "health" ? mid.x < innerWidth / 2 : mid.x > innerWidth / 2,
        clickThrough: through(mid.x, mid.y) && through(rect.x + rect.width / 2, rect.y + rect.height / 2),
      };
    }, meter);
    // The fixed HUD updates less frequently than the projected arcs.
    await expect(async () => {
      const snapshot = await readSnapshot();
      expect(snapshot.label).toBe(snapshot.expected);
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
  await expect(page.getByTestId("arc-hud-health")).toHaveText("51/" + Math.round(players[playerId].maxHealth));
  await expect(page.getByTestId("arc-hud-resource")).toHaveText(/^[3-9]\d\//);
  await checkArcs(page, "mana");
  await toggleArcs(page, false);
  await expect(arcs).toBeHidden();
  await expect(page.locator("#hud")).toBeVisible();
});

test.describe("ArcHUD on touch devices", () => {
  test.use({hasTouch: true, isMobile: true, viewport: {width: 390, height: 844}});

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
