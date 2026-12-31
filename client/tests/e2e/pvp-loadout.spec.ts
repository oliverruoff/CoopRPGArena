import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:8000/debug/pvp/action", {data: {action: "reset_match"}});
});

test("six lobby spells, drag from the list, swap by key and keep bindings in combat", async ({page}) => {
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-add-bot").click();
  await page.getByTestId("add-warrior").click();
  await page.getByTestId("bots-done").click();
  await page.getByTestId("pvp-class-mage").click();
  const spell = (id: string) => page.getByTestId("pvp-spell-mage_" + id);
  const slot = (key: string) => page.getByTestId("pvp-slot-" + key);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "Q", "E", "F", "R", "<"];
  await expect(page.locator("#pvpSlots kbd")).toHaveText(keys);
  for (const id of ["fireball", "frostbolt", "frost_nova", "meteor", "arcane_blast", "blink"]) {
    await spell(id).click();
    await expect(spell(id)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page.locator("#pvpSpellCount")).toHaveText("6/6");
  await expect(spell("polymorph")).toBeDisabled();
  await expect(page.getByTestId("pvp-ready")).toBeDisabled();
  await expect(page.locator("#pvpHint")).toContainText("Choose attributes");
  await spell("fireball").dragTo(slot("<"));
  await expect(slot("<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await slot("<").press("Enter");
  await slot("3").press("Space");
  await expect(slot("3")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await expect(slot("<")).toHaveAttribute("data-pvp-spell", "mage_frost_nova");
  await page.getByRole("button", {name: "Attributes"}).click();
  for (let points = 7; points <= 10; points++) {
    await page.getByTestId("pvp-stat-max_health").click();
    await expect(page.locator("#pvpPointsUsed")).toHaveText(String(points));
  }
  await page.getByTestId("pvp-ready").click();
  await expect(page.locator("#hud")).toBeVisible({timeout: 15000});
  await expect(page.locator("#action .abilityKey")).toHaveText(keys);
  expect(await page.locator("#action [data-slot]").evaluateAll(
    buttons => buttons.map(button => button.getAttribute("aria-keyshortcuts")))).toEqual(keys);
  await expect(page.getByTestId("ability-slot-3")).toHaveAttribute("data-ability-id", "mage_fireball");
  await expect(page.getByTestId("ability-slot-<")).toHaveAttribute("data-ability-id", "mage_frost_nova");
});

test("old builds merge defenses into armor, refund movement ranks and keep hotkeys", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("sunfall-pvp-builds-v1-mage", JSON.stringify([{
    name: "Old build", build: ["spell:mage_blink", "stat:move_speed", "stat:armor", "stat:move_speed", "stat:resistance"],
    abilitySlots: {mage_blink: 3}
  }])));
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-builds").click();
  const load = page.getByRole("button", {name: "Load Old build"});
  await expect(load).toContainText("3/10 · Armor ×2 · Speed points refunded");
  await load.click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("3");
  await expect(page.getByTestId("pvp-slot-3")).toHaveAttribute("data-pvp-spell", "mage_blink");
  await page.getByRole("button", {name: "Attributes"}).click();
  await expect(page.getByTestId("pvp-stat-armor").locator("strong")).toHaveText("2");
  await expect(page.getByTestId("pvp-stat-move_speed")).toHaveCount(0);
});

test("Cat Form grants Maim on Moonfire's custom key without spending a build point", async ({page, request}) => {
  const api = "http://127.0.0.1:8000/debug/pvp";
  const debug = async (action: string, payload = {}) =>
    (await request.post(api + "/action", {data: {action, payload}})).json();
  await page.goto("/pvp");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-skyreach").click();
  await page.getByTestId("team-blue").click();
  await page.getByTestId("pvp-class-druid").click();
  await expect(page.getByTestId("pvp-spell-druid_cat_form")).toContainText("Maim");
  await expect(page.getByTestId("pvp-spell-druid_maim")).toHaveCount(0);
  await expect(page.getByTestId("pvp-spell-druid_bear_bash")).toHaveCount(0);
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await page.getByTestId("pvp-slot-1").click();
  await page.getByTestId("pvp-slot-<").click();
  await expect(page.getByTestId("pvp-slot-<")).toHaveAttribute("data-pvp-spell", "druid_moonfire");
  const foe = await debug("add_bot", {classId: "priest", team: "red"});
  await debug("start_match");
  await page.getByTestId("ability-slot-4").click();
  const skill = page.getByTestId("ability-slot-<");
  await expect(skill).toHaveAccessibleName("Maim");
  await expect(skill).not.toHaveClass(/onCooldown/);
  const state = await (await request.get(api + "/state")).json();
  const druid = Object.values<any>(state.players).find(p => !p.isBot);
  await debug("place_player", {playerId: druid.id, x: 0, z: 0});
  await debug("place_player", {playerId: foe.playerId, x: 1, z: 0});
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", {
    key: "<", code: "IntlBackslash", bubbles: true, cancelable: true,
  })));
  await expect.poll(async () => (await (await request.get(api + "/state")).json()).players[foe.playerId].stunned).toBe(true);
  await expect(skill).toHaveClass(/onCooldown/);
  await expect(page.getByTestId("ability-slot-4")).not.toHaveClass(/onCooldown/);
  await page.keyboard.press("4");
  await expect(skill).toHaveAccessibleName("Moonfire");
});

test.describe("touch loadout", () => {
  test.use({isMobile: true, hasTouch: true, viewport: {width: 320, height: 568}});
  test("named builds survive reload and restore only the selected class's points and hotkeys", async ({page}) => {
    await page.goto("/pvp?q=low");
    const builds = page.getByTestId("pvp-builds");
    const name = page.getByTestId("pvp-build-name");
    const save = page.getByTestId("pvp-save-build");
    const close = page.getByRole("button", {name: "Close saved builds"});
    const points = page.locator("#pvpPointsUsed");
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    await expect(points).toHaveText("10");
    await builds.tap();
    await name.fill("Quick");
    await save.tap();
    await close.tap();
    await page.getByTestId("pvp-slot-1").tap();
    await page.getByTestId("pvp-slot-<").tap();
    await expect(page.getByTestId("pvp-slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
    await page.getByTestId("pvp-spell-mage_frostbolt").tap();
    await expect(points).toHaveText("9");
    await page.getByRole("button", {name:"Attributes"}).tap();
    await page.getByTestId("pvp-stat-max_health").tap();
    await expect(points).toHaveText("10");
    await builds.tap();
    await name.fill("<Fire>");
    await save.tap();
    await expect(page.getByTestId("pvp-load-build")).toHaveCount(2);
    await expect(page.getByRole("button", {name:"Load <Fire>"})).toContainText("Max Health ×2");
    expect(await page.locator("#pvpBuildPicker").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);

    await page.reload();
    await page.getByTestId("pvp-class-rogue").tap();
    await builds.tap();
    await expect(page.getByTestId("pvp-load-build")).toHaveCount(0);
    await close.tap();
    await page.getByTestId("pvp-class-mage").tap();
    await expect(page.getByTestId("pvp-class-mage")).toHaveAttribute("aria-pressed", "true");
    await builds.tap();
    await page.getByRole("button", {name:"Load <Fire>"}).tap();
    await expect(points).toHaveText("10");
    await expect(page.getByTestId("pvp-slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
    await expect(page.getByTestId("pvp-slot-1")).toBeDisabled();
    await expect(page.getByTestId("pvp-spell-mage_frostbolt")).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", {name:"Attributes"}).tap();
    await expect(page.getByTestId("pvp-stat-max_health").locator("strong")).toHaveText("2");
    await builds.tap();
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", {name:"Delete Quick"}).tap();
    await expect(page.getByTestId("pvp-load-build")).toHaveCount(1);
  });

  test("all slots stay reachable while scrolling and tap-to-swap works in both orientations", async ({page}) => {
    await page.goto("/pvp?q=low");
    await page.getByTestId("pvp-class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    const first = page.getByTestId("pvp-slot-1");
    const last = page.getByTestId("pvp-slot-<");
    await expect(first).toHaveAttribute("data-pvp-spell", /mage_/);
    const spell = await first.getAttribute("data-pvp-spell");
    for (const [width, height] of [[320,568], [568,320]]) {
      await page.setViewportSize({width,height});
      await page.getByTestId("pvp-spell-mage_polymorph").scrollIntoViewIfNeeded();
      await expect.poll(() => page.locator("#pvpSlots button").evaluateAll(buttons =>
        buttons.filter(b => {
          const r = b.getBoundingClientRect();
          return r.width >= 39 && r.height >= 40 && b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
        }).length)).toBe(12);
      const [from, to] = width === 320 ? [first, last] : [last, first];
      await from.tap();
      await to.tap();
      await expect(to).toHaveAttribute("data-pvp-spell", spell!);
    }
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  });
});
