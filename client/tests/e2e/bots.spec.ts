import { expect, test } from "@playwright/test";

test("team picker allows mixed and repeated classes on both sides", async ({ page, request }) => {
  const debug = "http://127.0.0.1:8000/debug/pvp";
  await request.post(debug + "/action", {data: {action:"reset_match", payload:{}}});
  await page.goto("/pvp");
  const open = page.getByTestId("pvp-add-bot");
  await open.click();
  const panel = page.locator("#botPicker");
  await expect(panel.locator("[data-hero]")).toHaveCount(10);
  for (const hero of ["warrior", "priest", "warrior", "mage"]) await page.getByTestId("add-" + hero).click();
  await expect(panel.locator("[data-remove]")).toHaveCount(4);
  await panel.locator('[data-side="ally"]').click();
  for (const hero of ["shaman", "priest", "paladin", "rogue"]) await page.getByTestId("add-" + hero).click();
  await expect(panel.locator("[data-remove]")).toHaveCount(4);
  await panel.getByRole("button", {name: "Remove Priest"}).click();
  await expect(panel.locator("[data-remove]")).toHaveCount(3);
  await page.getByTestId("bots-done").click();
  await expect(open).toContainText("7");
  const state = await (await request.get(debug + "/state")).json();
  const players = Object.values<any>(state.players);
  const team = players.find(p => !p.isBot).team;
  expect(players.filter(p => p.team !== team).map(p => p.classId).sort()).toEqual(["mage","priest","warrior","warrior"]);
  expect(players.filter(p => p.team === team && p.isBot).map(p => p.classId).sort()).toEqual(["paladin","rogue","shaman"]);
});

test("co-op cycles companions with Shift+Tab and renders the hotbar and Bellwing", async ({page, request}) => {
  test.setTimeout(75_000);
  const debug = (action: string, payload = {}) => request.post("http://127.0.0.1:8000/debug/action", {data:{action, payload}});
  await debug("reset_match");
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await page.getByTestId("manage-bots").click();
  await expect(page.locator("#botPicker [data-side=enemy]")).toBeHidden();
  await page.getByTestId("add-priest").click();
  await page.getByTestId("add-warrior").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(2);
  await page.getByTestId("bots-done").click();
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const {players} = await (await request.get("http://127.0.0.1:8000/debug/state")).json();
  const allies = Object.keys(players).filter(id => players[id].isBot);
  expect(allies).toHaveLength(2);
  for (const id of [...allies, allies[0]]) {
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByTestId("target-frame")).toHaveAttribute("data-unit", id);
    await expect(page.locator("#liveMatch")).toBeHidden();
  }
  const spell = page.getByTestId("ability-slot-1");
  await expect.poll(() => spell.evaluate(btn => getComputedStyle(btn, "::before").backgroundImage)).toContain("data:image/svg+xml");
  await debug("force_wave_start", {waveNumber:5});
  await expect.poll(() => page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return scene.meshes.filter((m: any) => m.name.includes("bellwing-fan") && m.isEnabled()).length;
  }), {timeout:10_000}).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});
