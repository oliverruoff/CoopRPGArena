import { expect, test } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("PvP and raids share saved spells, ranks and key assignments on touch", async ({page, request}) => {
  test.setTimeout(75_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  for (const mode of ["raid", "pvp"]) {
    await request.post(api + "/debug/" + mode + "/action", {data: {action: "reset_match"}});
  }
  const button = (name: string) => page.getByTestId("pvp-" + name);
  const save = async (name: string) => {
    await button("builds").tap();
    await button("build-name").fill(name);
    await button("save-build").tap();
    await page.getByRole("button", {name: "Close saved builds"}).tap();
  };
  await page.goto("/pvp?q=low");
  await button("class-mage").tap();
  await button("quick-build").tap();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await button("slot-1").tap();
  await button("slot-<").tap();
  await expect(button("slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await save("Arena");
  await page.goto("/raid?q=low");
  await page.getByTestId("class-mage").tap();
  await expect(page.getByTestId("ready-button")).toBeDisabled();
  await page.getByRole("button", {name: "Attributes"}).tap();
  for (let count = 1; count <= 4; count++) {
    await button("stat-armor").tap();
    await expect(button("stat-armor").locator("strong")).toHaveText(String(count));
  }
  await expect(button("stat-armor")).toBeDisabled();
  await expect(page.getByTestId("ready-button")).toBeDisabled();
  await page.locator("#pvpReset").tap();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("0");
  await button("builds").tap();
  await page.getByRole("button", {name: "Load Arena"}).tap();
  await expect(page.locator("#pvpSpellCount")).toHaveText("6/6");
  await expect(button("slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  // Arrow shortcuts must not activate a hidden class and reset the build.
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", {name: "Attributes"}).tap();
  await page.getByRole("button", {name: "Refund Max Health"}).tap();
  await expect(page.getByTestId("ready-button")).toBeDisabled();
  await expect(button("slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await button("stat-spell_power").tap();
  await expect(button("stat-spell_power").locator("strong")).toHaveText("2");
  await save("Raid");
  await page.getByRole("button", {name: "Live Stats"}).tap();
  await expect(page.getByTestId("lobby-stats-drawer")).toContainText("Raid build");
  await page.locator("#closeLobbyStats").tap();
  for (const viewport of [{width: 1280, height: 720}, {width: 320, height: 640}, {width: 568, height: 320}, {width: 844, height: 390}]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("button", {name: "Live Stats"})).toBeInViewport({ratio: 1});
    await expect(button("builds")).toBeInViewport({ratio: 1});
    await expect(page.getByTestId("ready-button")).toBeInViewport({ratio: 1});
    expect(await page.locator("#prepare").evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  }
  await page.getByTestId("ready-button").tap();
  await skipRaidIntro(page, true);
  await expect(page.getByTestId("ability-slot-<")).toHaveAttribute("data-ability-id", "mage_fireball");
  // The live dungeon shows a destination. Use the isolated room for pack progression.
  await expect(page.locator("#raidStatus")).toContainText("Reach Lucifron");
  await request.post(api + "/debug/raid/action", {data: {action: "raid_room", room: 1}});
  await expect(page.locator("#raidStatus")).toContainText("Clear pack 1");
  await request.post(api + "/debug/raid/action", {data: {action: "raid_clear"}});
  await expect(page.locator("#raidStatus")).toContainText("Clear pack 2");
  await expect(page.getByTestId("level-up-panel")).toBeHidden();
  await expect(page.getByTestId("xp-bar")).toBeHidden();
  await page.goto("/pvp?q=low");
  await button("class-mage").tap();
  await button("builds").tap();
  await page.getByRole("button", {name: "Load Raid"}).tap();
  await expect(button("slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await page.getByRole("button", {name: "Attributes"}).tap();
  await expect(button("stat-spell_power").locator("strong")).toHaveText("2");
  expect(errors).toEqual([]);
});
