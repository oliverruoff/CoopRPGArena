import { expect, test } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";

test("guest armor survives cookie-only reload and transfers to another browser with a private token",
  async ({page, context, browser, request}) => {
    test.setTimeout(95_000);
    const debug = async (action: string, payload = {}) => {
      expect((await request.post(api + "/action", {data: {action, payload}})).ok()).toBe(true);
    };
    await debug("reset_match");
    await page.goto("/?q=low");
    await page.getByTestId("class-hunter").click();
    await page.locator("#quickBlessings").click();
    await page.getByTestId("ready-button").click();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
    const playerId = Object.keys((await (await request.get(api + "/state")).json()).players)[0];
    await debug("force_wave_start", {waveNumber: 30});
    await expect(page.getByTestId("armor-award")).toContainText("Reef Stalker");
    await debug("kill_player", {playerId});
    await page.getByTestId("restart-button").click();
    await page.getByTestId("class-hunter").click();
    await page.getByTestId("armor-selector").click();
    const waves = page.locator('[data-armor="waves"]');
    await waves.click();
    await page.getByTestId("equip-armor").click();
    await expect(waves).toHaveAttribute("data-status", "Equipped");
    const cookie = (await context.cookies()).find(c => c.name === "sunfall-armor")!;
    expect(cookie.value).toMatch(/^[a-f0-9]{48}$/);
    expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 365 * 86400);

    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.reload();
    await page.getByTestId("class-hunter").click();
    await page.getByTestId("armor-selector").click();
    await expect(waves).toHaveAttribute("data-status", "Equipped");
    await page.keyboard.press("Escape");
    await page.getByTestId("profile-button").click();
    await page.locator("[data-create]").click();
    await page.locator("[data-reveal]").click();
    const token = await page.locator("#legacySecret").inputValue();
    expect(token).toMatch(/^[a-f0-9]{8}-[a-f0-9]{48}$/);
    expect((await context.cookies()).every(c => !c.value.includes(token))).toBe(true);
    await page.close();

    const fresh = await browser.newPage();
    try {
      await fresh.goto("/?q=low");
      await expect(fresh.getByTestId("profile-button")).toHaveAttribute("data-status", "guest");
      await fresh.getByTestId("profile-button").click();
      await fresh.locator("#legacyImport").fill(token);
      await fresh.locator("[data-restore]").click();
      await expect(fresh.locator("#legacyStatus")).toHaveText("Saved profile");
      await fresh.keyboard.press("Escape");
      await fresh.getByTestId("class-hunter").click();
      await fresh.getByTestId("armor-selector").click();
      await expect(fresh.locator('[data-armor="waves"]')).toHaveAttribute("data-status", "Equipped");
      await fresh.keyboard.press("Escape");
      await fresh.locator('#prepare [data-step="1"]').click();
      await fresh.getByTestId("class-mage").click();
      await expect(fresh.getByTestId("armor-selector")).toBeHidden();
    } finally { await fresh.close(); }
  });
