import { expect, test } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

for (const mode of ["waves", "raid", "pvp"] as const) {
  test(mode + " · live stats close on either key release or focus loss", async ({page, request}) => {
    const path = mode === "waves" ? "" : "/" + mode;
    const endpoint = api + "/debug" + path;
    const debug = async (action: string, payload = {}) => {
      expect((await request.post(endpoint + "/action", {data: {action, payload}})).ok()).toBe(true);
    };
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await debug("reset_match");
    await page.goto((path || "/") + "?q=low");
    if (mode === "pvp") await page.getByTestId("team-blue").click();
    await page.getByTestId((mode === "pvp" ? "pvp-" : "") + "class-priest").click();
    if (mode === "waves") await page.locator("#quickBlessings").click();
    else {
      await page.getByTestId("pvp-quick-build").click();
      await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    }
    if (mode === "pvp") {
      await debug("add_bot", {classId:"warrior",team:"red"});
      await debug("start_match");
    } else {
      await page.getByTestId("ready-button").click();
      if (mode === "raid") await skipRaidIntro(page);
    }
    await expect(page.getByTestId("ability-slot-1")).toBeVisible({timeout:16000});
    const stats = page.locator("#liveMatch");
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", {ctrlKey:true,key:"y",code:"KeyZ"})));
    await expect(stats).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keyup", {ctrlKey:true,key:"y",code:"KeyZ"})));
    await expect(stats).toBeHidden();
    await page.keyboard.down("Control");
    await page.keyboard.down("x");
    await expect(stats).toBeHidden();
    await page.keyboard.up("x");
    await page.keyboard.down("Tab");
    await expect(stats).toBeHidden();
    await page.keyboard.up("Tab");
    await page.keyboard.down("y");
    await page.keyboard.down("y");
    await expect(stats).toBeVisible();
    await expect(stats.locator("header small")).toHaveText("Hold Ctrl+Y or L");
    for (const name of ["Last Hits", "Damage Dealt", "Damage Taken", "Healing Done", "Healing Received"]) {
      await expect(stats.getByRole("columnheader", {name})).toBeVisible();
    }
    await page.keyboard.up("Control");
    await expect(stats).toBeHidden();
    await page.keyboard.up("y");
    await page.keyboard.down("Control");
    await page.keyboard.down("y");
    await expect(stats).toBeVisible();
    await page.keyboard.up("y");
    await expect(stats).toBeHidden();
    await page.keyboard.up("Control");
    if (mode === "waves") {
      const {players} = await (await request.get(endpoint + "/state")).json();
      await debug("set_player_hp", {playerId:Object.keys(players)[0], hp:50});
      await page.keyboard.press("1");
    }
    await page.keyboard.down("l");
    await expect(stats).toBeVisible();
    if (mode === "waves") {
      const done = stats.locator(".youRow [data-key=healingDone]");
      await expect(done).toHaveText(/^[1-9]/);
      await expect(stats.locator(".youRow [data-key=healingReceived]")).toHaveText((await done.innerText()).trim());
    }
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(stats).toBeHidden();
    await page.keyboard.up("l");
    if (mode === "waves") {
      const {matchStats} = await (await request.get(endpoint + "/state")).json();
      const {healingDone} = Object.values<{healingDone:number}>(matchStats)[0];
      expect(healingDone).toBeGreaterThan(0);
      const healing = String(Math.round(healingDone));
      const meter = page.locator("#damageMeter");
      const heal = meter.getByRole("button", {name:"Heal", exact:true});
      const damage = meter.getByRole("button", {name:"All", exact:true});
      const value = meter.locator("#damageRows b");
      await heal.click();
      await expect(heal).toHaveAttribute("aria-pressed", "true");
      await expect(value).toHaveText(healing);
      await damage.click();
      await expect(damage).toHaveAttribute("aria-pressed", "true");
      await expect(heal).toHaveAttribute("aria-pressed", "false");
      await expect(value).toHaveText(/k$/);
      await heal.click();
      await expect(heal).toHaveAttribute("aria-pressed", "true");
      await expect(damage).toHaveAttribute("aria-pressed", "false");
      await expect(value).toHaveText(healing);
    }
    expect(errors).toEqual([]);
  });
}
