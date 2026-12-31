import { expect, test, type Locator } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

test("Emberfall lobby fills the selected side, permits uneven lineups and returns to arena", async ({page,request}) => {
  const reset = await request.post(api + "/debug/pvp/action", {data:{action:"reset_match",payload:{}}});
  expect(reset.ok()).toBe(true);
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-mode-battleground").click();
  await expect(page.getByTestId("pvp-choose-arena")).toHaveText("Emberfall Vale");
  await expect(page.getByTestId("pvp-choose-arena")).toBeEnabled();
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-suncrest").click();
  await page.getByTestId("pvp-fill-15").click();
  await expect(page.locator("#pvpBlueCount")).toHaveText("15");
  await expect(page.locator("#pvpRedCount")).toHaveText("15");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-emberfall").click();
  await expect(page.getByTestId("pvp-fill-15")).toBeHidden();

  await page.getByTestId("team-red").click();
  await page.getByTestId("pvp-fill-5").click();
  await expect(page.locator("#pvpRed .me")).toHaveCount(1);
  await expect(page.locator("#pvpRed .pvpRandomBot")).toHaveCount(4);
  await expect(page.locator("#pvpBlue .pvpRandomBot")).toHaveCount(5);

  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-fill-10").click();
  await expect(page.locator("#pvpBlue .me")).toHaveCount(1);
  await expect(page.locator("#pvpBlue .pvpRandomBot")).toHaveCount(9);
  await expect(page.locator("#pvpRed .pvpRandomBot")).toHaveCount(10);

  await page.getByTestId("pvp-fill-custom").click();
  await page.locator("#botPicker [data-clear]").click();
  await page.locator("#botPicker [data-side=enemy]").click();
  await page.getByTestId("add-rogue").click();
  await page.getByTestId("add-priest").click();
  await page.getByTestId("bots-done").click();
  await expect(page.locator("#pvpBlueCount")).toHaveText("1");
  await expect(page.locator("#pvpRedCount")).toHaveText("2");
  await expect(page.locator("#pvpRed")).toContainText("Rogue");

  await page.getByTestId("pvp-mode-teams").click();
  await expect(page.getByTestId("pvp-choose-arena")).toBeEnabled();
  await expect(page.getByTestId("pvp-fill-10")).toBeHidden();
  await expect(page.locator(".pvpPlayer")).toHaveCount(0);
});

test.describe("Emberfall touch lobby", () => {
  test.use({viewport:{width:320,height:568}, hasTouch:true, isMobile:true});

  test("keeps teams, class selection and rosters accessible through rotation", async ({page,request}) => {
    // A locator tap can auto-scroll the lobby on a retry while waiting for
    // the server to enable a button. Exercise exactly the visible touch area.
    async function tapVisible(control: Locator) {
      await expect(control).toBeEnabled();
      await expect(control).toBeInViewport({ratio: .98});
      const {x,y,width,height} = (await control.boundingBox())!;
      await page.touchscreen.tap(x+width/2,y+height/2);
    }
    const reset = await request.post(api + "/debug/pvp/action", {data:{action:"reset_match",payload:{}}});
    expect(reset.ok()).toBe(true);
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-mode-battleground").tap();
    await expect(page.getByTestId("pvp-mode-battleground")).toHaveAttribute("aria-pressed","true");
    const roster = page.getByTestId("pvp-rosters");
    await tapVisible(page.locator(".pvpMobileTeams [data-team=red]"));
    await tapVisible(page.getByTestId("pvp-fill-10"));
    await expect(page.locator("#pvpRedCount")).toHaveText("10");
    await tapVisible(page.getByTestId("pvp-class-rogue"));
    await tapVisible(page.getByTestId("pvp-quick-build"));
    await expect(page.getByTestId("pvp-ready")).toBeEnabled();

    for (const viewport of [{width:320,height:568}, {width:568,height:320}, {width:932,height:430}]) {
      await page.setViewportSize(viewport);
      await expect(roster).toBeVisible();
      await expect.poll(() => page.locator("#lobby").evaluate(lobby => {
        const controls = lobby.querySelectorAll(".pvpMobileTeams [data-team], #pvpQuickFill button:not([hidden]), #pvpClasses button, #pvpQuick, footer button");
        const footerTop = lobby.querySelector("footer")!.getBoundingClientRect().top;
        return [...controls].filter(el => {
          const {x,y,width,height} = el.getBoundingClientRect();
          if (!el.closest("footer") && y + height > footerTop + 1) return true;
          return !el.contains(document.elementFromPoint(x + width/2, y + height/2));
        }).map(el => el.textContent);
      })).toEqual([]);
      await tapVisible(roster);
      await expect(page.getByTestId("pvp-fill-10")).toBeHidden();
      await expect(page.locator("#pvpRed .me")).toBeVisible();
      await expect(page.locator("#pvpBlue .pvpRandomBot")).toHaveCount(10);
      await tapVisible(roster);
      await expect(page.getByTestId("pvp-class-rogue")).toHaveAttribute("aria-pressed","true");
    }

    await page.setViewportSize({width:568,height:320});
    await page.getByTestId("pvp-fill-custom").tap();
    await page.locator("#botPicker [data-clear]").tap();
    await page.locator("#botPicker [data-side=enemy]").tap();
    await page.getByTestId("add-priest").tap();
    await page.getByTestId("bots-done").tap();
    await roster.tap();
    await expect(page.locator("#pvpBlue")).toContainText("Priest");
    await page.getByTestId("pvp-mode-teams").tap();
    await expect(roster).toBeHidden();
    await expect(page.getByTestId("pvp-class-rogue")).toBeVisible();
  });
});
