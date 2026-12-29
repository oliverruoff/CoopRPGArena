import { expect, test } from "@playwright/test";

test("Frost Nova pins enemies in ice spikes and Ice Block encases the mage until expiry", async ({page, request}) => {
  const api = "http://127.0.0.1:8000/debug/pvp";
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => { if (e.type() === "error" && /shader|WebGL/i.test(e.text())) errors.push(e.text()); });
  await debug("reset_match");
  await page.goto("/pvp");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-skyreach").click();
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-paladin").click();
  await expect(page.getByTestId("pvp-spell-paladin_judgement")).toBeVisible();
  await expect(page.getByTestId("pvp-spell-paladin_lay_on_hands")).toHaveCount(0);
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  const foe = await debug("add_bot", {classId: "priest", team: "red", name: "Rival"});
  await debug("start_match");
  await expect(page.locator("#hud")).toBeVisible();
  const state = await (await request.get(api + "/state")).json();
  const mage = Object.values<any>(state.players).find(p => !p.isBot);
  expect(mage.maxResource).toBe(160);
  await debug("place_player", {playerId: mage.id, x: -2, z: 0});
  await debug("place_player", {playerId: foe.playerId, x: 3, z: 0});
  await debug("cast_ability", {playerId: mage.id, slot: 3});
  const ice = () => page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return scene.meshes.filter((m: any) => /-ice-(block|spikes)$/.test(m.name) &&
      m.isEnabled() && m.isReady() && !m.isPickable && m.parent.scaling.y > .95)
      .map((m: any) => m.name.split("-").pop()).sort();
  });
  await expect.poll(ice).toEqual(["spikes"]);
  await expect(page.getByTestId("enemy-hp-bar").first()).toContainText("FROZEN");
  await expect.poll(async () => {
    await debug("cast_ability", {playerId: mage.id, slot: 6});
    return (await (await request.get(api + "/state")).json()).players[mage.id].iceBlocked;
  }).toBe(true);
  await expect.poll(ice).toContain("block");
  await expect.poll(ice, {timeout: 6500}).toEqual([]);
  expect(errors).toEqual([]);
});
