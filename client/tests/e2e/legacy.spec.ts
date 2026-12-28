import { expect, test, type Page } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

test.beforeEach(async ({ page, request }) => {
  await request.post(api + "/debug/action", { data: { action: "reset_match", payload: {} } });
  await page.goto("/?quality=low");
  await expect(page.getByTestId("lobby-player-count")).toContainText("1");
});

async function enterArena(page: Page) {
  await page.getByTestId("class-mage").click();
  for (let i = 2; i >= 0; i--) {
    await page.getByTestId("lobby-upgrade-max_health").click();
    await expect(page.getByTestId("lobby-upgrade-points")).toHaveText(String(i));
  }
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", { timeout: 14_000 });
}

test("a guest can earn a relic, save a journal and restore capped talents", async ({ page, request }) => {
  const debug = (action: string, payload: Record<string, string> = {}) =>
    request.post(api + "/debug/action", { data: { action, payload } });
  await page.getByTestId("player-name-input").fill("Eira");
  await enterArena(page);
  const state = await (await request.get(api + "/debug/state")).json();
  const playerId = Object.keys(state.players)[0];
  for (const enemyId of Object.keys(state.enemies)) await debug("kill_enemy", { enemyId });
  const result = await (await request.get(api + "/debug/state")).json();
  if (result.players[playerId].pendingUpgrades.length) {
    await page.getByRole("button", { name: "Spend upgrade" }).click();
    await page.locator('#levelPanel [data-upgrade="max_health"]').click();
  }
  const relics = page.locator("#legacyLoot [data-offer]");
  await expect(relics).toHaveCount(2);
  await relics.first().click();
  await expect(page.locator("#legacyRelicToggle")).not.toHaveAttribute("data-new", "");
  await debug("kill_player", { playerId });
  await expect(page.locator("#legacySummary")).toContainText("First light");
  await page.getByTestId("restart-button").click();
  await page.getByTestId("legacy-button").click();
  await page.locator('[data-talent="heart"]').click();
  await expect(page.locator('[data-talent="heart"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-talent="eye"]')).toBeDisabled();
  await page.locator("#legacyDialog nav [data-page=profile]").click();
  await page.locator("[data-create]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Saved profile");
  await page.locator("[data-reveal]").click();
  const recovery = await page.locator("#legacySecret").inputValue();
  expect(recovery).toMatch(/^[a-f0-9]{8}-[a-f0-9]{48}$/);

  await page.reload();
  await expect(page.getByTestId("player-name-input")).toHaveValue("Eira");
  await page.getByTestId("legacy-button").click();
  await expect(page.locator('[data-talent="heart"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#legacyDialog nav [data-page=profile]").click();
  await page.locator("[data-logout]").click();
  await page.locator("[data-logout]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Guest hero");
  await page.locator("#legacyImport").fill(recovery);
  await page.locator("[data-restore]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Saved profile");
  await page.locator("#legacyDialog nav [data-page=feats]").click();
  await expect(page.locator("#legacyDialog .earned")).toContainText("First light");
  await page.keyboard.press("Escape");
  await expect(page.locator("#legacyDialog")).toBeHidden();
});

test("mobile journal rejects invalid keys and keeps the guest playable", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 852 });
  await page.getByTestId("legacy-button").click();
  await page.locator("#legacyDialog nav [data-page=profile]").click();
  await page.locator("#legacyImport").fill("invalid");
  await page.locator("[data-restore]").click();
  await expect(page.locator("#legacyNotice")).toContainText("recovery key");
  await expect(page.locator("#legacyStatus")).toHaveText("Guest hero");
  await page.locator("[data-create]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Saved profile");
  await expect(page.locator("[data-copy]")).toBeInViewport();
  await page.locator("#legacyDialog [data-close]").click();
  await expect(page.locator("#legacyDialog")).toBeHidden();
  await page.getByTestId("class-mage").click();
  await expect(page.getByTestId("lobby-upgrade-points")).toHaveText("3");
});

test("late spectator joins after a wipe without inheriting another tab's profile", async ({ page, context, request }) => {
  await page.getByTestId("legacy-button").click();
  await page.locator("#legacyDialog nav [data-page=profile]").click();
  await page.locator("[data-create]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Saved profile");
  await page.keyboard.press("Escape");
  await enterArena(page);
  const state = await (await request.get(api + "/debug/state")).json();
  const watcher = await context.newPage();
  await watcher.setViewportSize({ width: 384, height: 852 });
  await watcher.goto("/?quality=low");
  await expect(watcher.locator("body")).toHaveAttribute("data-spectator", "true");
  await request.post(api + "/debug/action", {
    data: { action: "kill_player", payload: { playerId: Object.keys(state.players)[0] } },
  });
  await expect(watcher.locator("#legacySummary")).toContainText("Waiting");
  await page.getByTestId("restart-button").click();
  await watcher.getByTestId("join-party").click();
  await expect(watcher.getByTestId("class-mage")).toBeEnabled();
  await expect(watcher.getByTestId("legacy-button")).toContainText("!");
  await watcher.getByTestId("legacy-button").click();
  await expect(watcher.locator("#legacyNotice")).toContainText("another tab");
  await expect(watcher.locator("#legacyStatus")).toHaveText("Guest hero");
  await expect(watcher.locator("[data-reveal]")).toHaveCount(0);
  await watcher.locator("[data-create]").click();
  await expect(watcher.locator("#legacyDialog")).toContainText("Only this tab remembers your key");
  expect(await watcher.evaluate(() => {
    const storage = "cooprpg.journal.v1";
    return !!sessionStorage.getItem(storage) && !!localStorage.getItem(storage)
      && sessionStorage.getItem(storage) !== localStorage.getItem(storage);
  })).toBe(true);
});
