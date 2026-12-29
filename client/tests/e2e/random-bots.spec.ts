import { expect, test } from "@playwright/test";

test("co-op shows Random in the lobby and the rolled class in the party frame", async ({page, request}) => {
  const debug = "http://127.0.0.1:8000/debug";
  await request.post(debug + "/action", {data: {action:"reset_match"}});
  await page.goto("/?q=low");
  await page.getByTestId("manage-bots").click();
  await page.getByTestId("add-random").click();
  await expect(page.getByRole("button", {name: "Remove Random"})).toBeVisible();
  await page.getByTestId("bots-done").click();
  await expect(page.locator('#lobbyPlayers [data-class-label="random"]')).toHaveText("Random");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const state = await (await request.get(debug + "/state")).json();
  const bot = Object.values<any>(state.players).find(p => p.isBot);
  expect(bot.randomClass).toBe(true);
  expect(state.classes[bot.classId]).toBeDefined();
  await expect(page.locator(`#party [data-id="${bot.id}"]`)).toHaveAttribute("data-portrait", bot.classId);
});

test.describe("touch bot picker", () => {
  test.use({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}});
  test("random opponents and allies can be added independently and removed by ID", async ({page, request}) => {
    const debug = "http://127.0.0.1:8000/debug/pvp";
    await request.post(debug + "/action", {data: {action:"reset_match"}});
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-add-bot").tap();
    const add = page.getByTestId("add-random");
    const remove = page.getByRole("button", {name: "Remove Random"});
    await expect(add).toBeInViewport();
    await add.tap();
    await add.tap();
    await expect(remove).toHaveCount(2);
    await remove.first().tap();
    await expect(remove).toHaveCount(1);
    await page.locator('#botPicker [data-side="ally"]').tap();
    await expect(remove).toHaveCount(0);
    await add.tap();
    await expect(remove).toHaveCount(1);
    expect(await page.locator("#botPicker").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    await page.getByTestId("bots-done").tap();
    for (const team of ["#pvpBlue", "#pvpRed"]) {
      await expect(page.locator(team).getByText("Random", {exact: true})).toHaveCount(1);
    }
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    await page.getByTestId("pvp-ready").tap();
    const target = page.getByTestId("pvp-enemy-frame");
    await expect(target).toBeVisible({timeout: 16_000});
    const state = await (await request.get(debug + "/state")).json();
    const enemy = Object.values<any>(state.players).find(p => p.team === "red");
    expect(enemy.randomClass).toBe(true);
    await expect(target.locator("img")).toHaveAttribute("src", `/art/${enemy.classId}.svg`);
    await expect(target.locator("b")).toHaveText(state.classes[enemy.classId].name);
  });
});
