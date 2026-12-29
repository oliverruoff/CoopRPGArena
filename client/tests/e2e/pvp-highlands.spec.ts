import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8000/debug/pvp";

test.describe("Skyreach Highlands", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("all five FFA opponents fit on a small phone in both orientations", async ({page, request}) => {
    const action = (action: string, payload = {}) => request.post(api + "/action", {data: {action, payload}});
    await action("reset_match");
    await page.setViewportSize({width: 320, height: 568});
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-mode-ffa").tap();
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    for (const classId of ["warrior", "mage", "shaman", "paladin", "druid"]) {
      await action("add_bot", {classId, name: classId});
    }
    await action("start_match");
    const frames = page.getByTestId("pvp-enemy-frame");
    await expect(frames).toHaveCount(5);
    for (const [width, height] of [[320, 568], [568, 320]]) {
      await page.setViewportSize({width, height});
      await expect.poll(() => page.locator("#pvpOpponents").evaluate(el =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
      const target = width === 320 ? frames.last() : frames.first();
      await target.tap();
      await expect(target).toHaveAttribute("aria-pressed", "true");
    }
  });

  for (const [mode, width, height] of [["teams", 390, 844], ["ffa", 844, 390]] as const) {
    test(`tap the arena picker, join ${mode} and play in ${width} × ${height}`, async ({ page, request }) => {
      test.setTimeout(60_000);
      const errors:string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", m => {
        if (m.type() === "error" && /shader|compile effect/i.test(m.text())) errors.push(m.text());
      });
      const action = (action:string) => request.post(api + "/action", {data:{action,payload:{}}});
      await action("reset_match");
      await page.setViewportSize({width,height});
      await page.goto("/pvp");
      const button = (name:string) => page.getByTestId("pvp-" + name);
      await expect(button("choose-arena")).toHaveText("Random arena");
      if (mode === "ffa") await button("mode-ffa").tap();
      await button("choose-arena").tap();
      await expect(button(mode === "ffa" ? "arena-tidevault" : "arena-blade_ridge")).toBeVisible();
      await expect(button(mode === "ffa" ? "arena-blade_ridge" : "arena-tidevault")).toBeHidden();
      await button("arena-skyreach").tap();
      await expect(button("choose-arena")).toHaveText("Skyreach Highlands");
      await expect(page.evaluate(() => document.getElementById("lobby")!.scrollWidth)).resolves.toBeLessThanOrEqual(width);
      await button("add-bot").tap();
      await page.getByTestId("add-warrior").tap();
      await page.getByTestId("bots-done").tap();
      await button("class-mage").tap();
      await button("quick-build").tap();
      await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
      await action("start_match");
      await expect(page.locator("#hud")).toBeVisible();
      await expect.poll(() => page.evaluate(() => {
        const scene=(document.querySelector("#renderCanvas") as any).scene;
        return ["skyreach-floor","skyreach-pillars","skyreach-grandstand","skyreach-grass","skyreach-islands"]
          .every(name => {
            const mesh=scene.getMeshByName(name);
            return mesh?.isEnabled() && mesh.material.isReady(mesh);
          }) && !scene.getMeshByName("lower-arena").isEnabled();
      })).toBe(true);
      const snapshot = await (await request.get(api + "/state")).json();
      expect(snapshot.mode).toBe(mode);
      expect(snapshot.arena.id).toBe("skyreach");
      expect(snapshot.arena.pillars).toHaveLength(4);
      const enemy = button("enemy-frame");
      await expect(enemy).toBeInViewport({ratio: 1});
      const bounds = (await enemy.boundingBox())!;
      expect(bounds.x).toBeGreaterThan(width - 80);
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.width).toBeLessThanOrEqual(56);
      await enemy.tap();
      await expect(page.getByTestId("target-resource-bar")).toHaveText(/Rage \d+\/\d+/);
      const blink = page.getByTestId("ability-slot-4");
      await blink.tap();
      await expect.poll(async () => {
        const state = await (await request.get(api + "/state")).json();
        return Object.values<any>(state.players).some(p => p.cooldowns.mage_blink > 0);
      }).toBe(true);
      expect(errors).toEqual([]);
    });
  }
});
