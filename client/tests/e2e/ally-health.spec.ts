import { expect, test, type APIRequestContext } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";

async function action(request: APIRequestContext, world: string, action: string, payload = {}) {
  const result = await request.post(api + world + "/action", {data: {action, payload}});
  expect(result.ok()).toBe(true);
}

test("V toggles an allied health meter that follows healing, targeting and death", async ({page, request}) => {
  const debug = (name: string, data = {}) => action(request, "", name, data);
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("manage-bots").click();
  await page.getByTestId("add-warrior").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.getByTestId("bots-done").click();
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 20000});
  await debug("force_wave_complete");
  const labels = page.getByTestId("player-name-label");
  await expect(labels).toHaveCount(2);
  const hero = await page.locator(".playerNameLabel.self").getAttribute("data-player-id");
  const ally = page.locator(".playerNameLabel:not(.self)");
  const playerId = await ally.getAttribute("data-player-id");
  const bar = page.getByTestId("ally-hp-bar");
  await expect(bar).toHaveCount(0);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(1);
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute("data-player-id", playerId!);
  await expect(bar).toHaveCSS("pointer-events", "none");
  await debug("set_player_hp", {playerId, hp: 51});
  await expect(bar).toHaveAttribute("aria-valuenow", "51");
  const max = Number(await bar.getAttribute("aria-valuemax"));
  const fill = bar.locator(".allyHpFill");
  expect(await fill.evaluate(node => parseFloat((node as HTMLElement).style.width))).toBeCloseTo(5100 / max, 2);
  await debug("set_ally_target", {playerId: hero, targetId: playerId});
  await expect(ally).toContainText("◆");
  await debug("set_player_hp", {playerId, hp: max});
  await expect(bar).toHaveAttribute("aria-valuenow", String(max));
  await expect(fill).toHaveJSProperty("offsetWidth", await bar.evaluate(node => node.clientWidth));
  await debug("set_player_hp", {playerId, hp: 0});
  await expect(bar).toHaveCount(0);
  await debug("set_player_hp", {playerId, hp: max});
  await expect(bar).toBeVisible();
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(0);
  await expect(ally).toBeVisible();
});

test("PvP keeps opponent health and resource bars separate from the green allied meter", async ({page, request}) => {
  await action(request, "/pvp", "reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-add-bot").click();
  await page.getByTestId("add-warrior").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.locator('#botPicker button[data-side="ally"]').click();
  await page.getByTestId("add-priest").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.getByTestId("bots-done").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await page.getByTestId("pvp-ready").click();
  const opponent = page.getByTestId("enemy-hp-bar");
  await expect(opponent).toHaveCount(1, {timeout: 20000});
  const bar = page.getByTestId("ally-hp-bar");
  await expect(bar).toHaveCount(0);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".playerNameLabel:not(.self)").getByTestId("ally-hp-bar")).toBeVisible();
  await expect(opponent.getByTestId("enemy-resource-bar")).toHaveCount(1);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(0);
  await expect(opponent.getByTestId("enemy-resource-bar")).toHaveCount(1);
});
