import { expect, test, type Page } from "@playwright/test";

const debug = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";
const mobile = { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } };
const vote = (page: Page) => page.locator("#gameSettings").getByTestId("vote-end-match");
const votes = (page: Page) => page.locator("#gameSettings").getByTestId("end-match-votes");

async function backInLobby(page: Page) {
  await expect(page.locator("#lobby")).toBeVisible();
  await expect(page.locator("#gameSettings")).toBeHidden();
  await expect(page.locator("#hud")).toBeHidden();
}

test("desktop and mobile can withdraw and unanimously end a co-op game in settings", async ({ page, browser, request }) => {
  test.setTimeout(90_000);
  await request.post(debug + "/action", { data: { action: "reset_match" } });
  const state = async () => (await request.get(debug + "/state")).json();
  const phone = await browser.newPage(mobile);
  try {
    await page.goto("/?q=low");
    await phone.goto(page.url());
    await expect(page.getByTestId("lobby-player-count")).toContainText("2");
    await page.getByTestId("class-warrior").click();
    await page.locator("#quickBlessings").click();
    await page.getByTestId("ready-button").click();
    await phone.getByTestId("class-priest").tap();
    await phone.locator("#quickBlessings").tap();
    await phone.getByTestId("ready-button").tap();

    await page.locator("#hud .settingsButton").click({ timeout: 15_000 });
    await vote(page).click();
    await expect(vote(page)).toContainText("Withdraw vote");
    await phone.locator("#hud .settingsButton").tap();
    await expect(votes(phone)).toContainText("1/2");
    await expect(vote(phone)).toContainText("End game");
    expect((await state()).matchState).toBe("running");

    await vote(page).click();
    await expect(vote(page)).toContainText("End game");
    await expect(votes(phone)).toContainText("0/2");
    await vote(phone).tap();
    await expect(votes(page)).toContainText("1/2");
    await vote(page).click();
    await backInLobby(page);
    await backInLobby(phone);
    await expect(page.getByTestId("lobby-player-count")).toContainText("2");
    expect((await state()).matchState).toBe("lobby");
  } finally {
    await phone.close();
  }
});

test.describe("Mobile battleground", () => {
  test.use(mobile);

  test("one player can end a game against a bot without conceding", async ({ page, request }) => {
    test.setTimeout(90_000);
    const api = debug + "/pvp";
    await request.post(api + "/action", { data: { action: "reset_match" } });
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-mode-battleground").tap();
    const team = page.locator(".pvpMobileTeams [data-team=red]");
    await team.tap();
    await expect(team).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    await request.post(api + "/action", { data: { action: "add_bot", payload: { team: "blue", ready: true } } });
    await expect(page.locator("#renderCanvas")).toHaveAttribute("data-emberfall", "ready", { timeout: 30_000 });
    await page.getByTestId("pvp-ready").tap();
    await expect(page.getByTestId("pvp-score")).toBeVisible({ timeout: 15_000 });
    await page.locator("#hud .settingsButton").tap();
    await expect(votes(page)).toContainText("0/1");
    await vote(page).tap();
    await backInLobby(page);
    expect(await (await request.get(api + "/state")).json()).toMatchObject({ matchState: "lobby", winner: null });
  });
});
