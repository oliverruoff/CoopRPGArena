import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

type Mode = "coop" | "raid" | "pvp";
type Bot = { id: string; classId: string; isBot: boolean; randomClass?: boolean; botRole: string; team?: string; waveDamage: number };
const tanks = ["deathknight", "druid", "paladin", "warrior"];
const healers = ["druid", "paladin", "priest", "shaman"];

async function lobby(page: Page, request: APIRequestContext, mode: Mode) {
  const path = mode === "coop" ? "" : "/" + mode;
  const api = (process.env.ARENA_BACKEND || "http://127.0.0.1:8000") + "/debug" + path;
  const reset = await request.post(api + "/action", {data: {action:"reset_match"}});
  expect(reset.ok()).toBe(true);
  await page.goto((path || "/") + "?q=low");
  return async () => {
    const snapshot = await (await request.get(api + "/state")).json();
    return Object.values<Bot>(snapshot.players).filter(p => p.isBot);
  };
}

async function expectPickerFits(page: Page) {
  const picker = page.locator("#botPicker");
  await expect(picker).toBeInViewport({ratio: 1});
  // Only the bot list should scroll, even when adding several party members.
  expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  for (const id of ["bot-role-balanced", "bot-role-healer", "add-random", "add-deathknight", "bots-done"]) {
    await expect(picker.getByTestId(id)).toBeInViewport({ratio: 1});
  }
}

test("co-op restricts classes by role and edits one of two identical bots by ID", async ({page, request}) => {
  const bots = await lobby(page, request, "coop");
  await page.getByTestId("manage-bots").click();
  const panel = page.locator("#botPicker");
  await expect(panel.getByTestId("bot-role-balanced")).toHaveAttribute("aria-pressed", "true");
  await panel.getByTestId("add-mage").click();
  await expect(panel.getByLabel("Role for Mage")).toHaveValue("balanced");
  await expect(panel.getByLabel("Role for Mage").locator("option")).toHaveText(["Balanced", "Damage"]);
  for (const [role, classes] of [["tank", tanks], ["healer", healers]] as const) {
    await panel.getByTestId("bot-role-" + role).click();
    expect(await panel.locator("[data-hero]:enabled").evaluateAll(buttons =>
      buttons.map(button => button.getAttribute("data-hero")).sort())).toEqual(classes);
    await panel.getByTestId("add-druid").click();
  }
  const druids = panel.getByLabel("Role for Druid");
  await expect(druids).toHaveCount(2);
  await expect(druids.first()).toHaveValue("tank");
  await expect(druids.last()).toHaveValue("healer");
  const healerId = await druids.last().getAttribute("data-assign");
  await druids.last().selectOption("damage");
  await expect.poll(async () => (await bots()).find(p => p.id === healerId)?.botRole).toBe("damage");
  await page.getByTestId("bots-done").click();
  await expect(page.locator(`#lobbyPlayers [data-id="${healerId}"] .lobbyStatus`)).toHaveText("Damage");
  await page.getByTestId("manage-bots").click();
  await expect(druids.first()).toHaveValue("tank");
  await expect(druids.last()).toHaveValue("damage");
  await expectPickerFits(page);
});

test.describe("touch role selection", () => {
  test.use({hasTouch: true, isMobile: true});

  test("Endless Waves lets a player recruit allies next to Ready and start with them", async ({page, request}) => {
    await page.setViewportSize({width: 568, height: 320});
    const bots = await lobby(page, request, "coop");
    const allies = page.getByTestId("wave-ally-bots");
    const header = page.getByTestId("manage-bots");
    const ready = page.getByTestId("ready-button");
    await page.getByTestId("class-mage").tap();
    await expect(allies).toBeHidden();
    await page.locator("#quickBlessings").tap();
    await expect(allies).toBeInViewport({ratio: 1});
    await allies.tap();
    await expect(page.locator("#botPicker .botSides")).toBeHidden();
    await page.getByTestId("bot-role-damage").tap();
    await page.getByTestId("add-hunter").tap();
    await page.getByTestId("bot-role-healer").tap();
    await page.getByTestId("add-priest").tap();
    await expect(page.getByLabel("Role for Priest")).toHaveValue("healer");
    await page.getByTestId("bots-done").tap();
    await expect(allies).toHaveText("Ally bots · 2");
    await expect(header).toHaveText("Bots · 2");
    await expect(ready).toBeInViewport({ratio: 1});

    await header.tap();
    await page.getByRole("button", {name: "Remove Priest"}).tap();
    await page.getByTestId("bots-done").tap();
    await expect(allies).toHaveText("Ally bots · 1");
    await ready.tap();
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
    expect(await bots()).toMatchObject([{classId: "hunter", botRole: "damage"}]);
    await expect.poll(async () => (await bots())[0].waveDamage, {timeout: 12_000}).toBeGreaterThan(0);
  });

  test("raid keeps the selected role for a random companion when combat starts", async ({page, request}) => {
    await page.setViewportSize({width: 390, height: 844});
    const bots = await lobby(page, request, "raid");
    await page.getByTestId("manage-bots").tap();
    await page.getByTestId("bot-role-tank").tap();
    await page.getByTestId("add-random").tap();
    await page.getByTestId("add-deathknight").tap();
    const random = page.getByLabel("Role for Random");
    await expect(random).toHaveValue("tank");
    await random.selectOption("healer");
    await expect.poll(async () => (await bots()).find(p => p.randomClass)?.botRole).toBe("healer");
    await expectPickerFits(page);
    await page.getByTestId("bots-done").tap();
    await page.getByTestId("class-mage").tap();
    await page.getByTestId("pvp-quick-build").tap();
    await page.getByTestId("ready-button").tap();
    await skipRaidIntro(page, true);
    const party = await bots();
    const healer = party.find(p => p.randomClass)!;
    expect(healers).toContain(healer.classId);
    expect(healer.botRole).toBe("healer");
    expect(party.find(p => p.classId === "deathknight")?.botRole).toBe("tank");
  });

  test("team PvP keeps separate roles across sides, including narrow landscape", async ({page, request}) => {
    await page.setViewportSize({width: 320, height: 568});
    const bots = await lobby(page, request, "pvp");
    await page.getByTestId("pvp-add-bot").tap();
    const panel = page.locator("#botPicker");
    await page.getByTestId("bot-role-damage").tap();
    await page.getByTestId("add-paladin").tap();
    await page.getByTestId("add-mage").tap();
    await page.getByTestId("add-deathknight").tap();
    await expect(panel.locator("select")).toHaveCount(3);
    await expectPickerFits(page);
    await page.setViewportSize({width: 568, height: 320});
    await expectPickerFits(page);
    await panel.locator('[data-side="ally"]').tap();
    await page.getByTestId("bot-role-healer").tap();
    await page.getByTestId("add-paladin").tap();
    const role = panel.getByLabel("Role for Paladin");
    await expect(role).toHaveValue("healer");
    await role.selectOption("tank");
    await expect.poll(async () => (await bots()).filter(p => p.classId === "paladin")
      .map(p => [p.team, p.botRole]).sort()).toEqual([["blue", "tank"], ["red", "damage"]]);
    await panel.locator('[data-side="enemy"]').tap();
    await expect(role).toHaveValue("damage");
    await panel.getByRole("button", {name: "Remove Paladin"}).tap();
    await expect.poll(async () => (await bots()).filter(p => p.classId === "paladin").map(p => p.botRole)).toEqual(["tank"]);
    await page.getByTestId("bots-done").tap();
    await expect(page.locator("#pvpBlue .pvpPlayer:not(.me) em")).toHaveText("Tank");
    await expect(page.locator("#pvpRed .pvpPlayer em")).toHaveText(["Damage", "Damage"]);
  });

  test("free-for-all hides team controls and supports a random tank and a healer", async ({page, request}) => {
    await page.setViewportSize({width: 844, height: 390});
    const bots = await lobby(page, request, "pvp");
    await page.getByTestId("pvp-mode-ffa").tap();
    await page.getByTestId("pvp-add-bot").tap();
    await expect(page.locator("#botPicker .botSides")).toBeHidden();
    await page.getByTestId("bot-role-tank").tap();
    await page.getByTestId("add-random").tap();
    await page.getByTestId("bot-role-healer").tap();
    await page.getByTestId("add-shaman").tap();
    await expect(page.getByLabel("Role for Random")).toHaveValue("tank");
    await expect(page.getByLabel("Role for Shaman")).toHaveValue("healer");
    await expectPickerFits(page);
    const opponents = await bots();
    expect(tanks).toContain(opponents.find(p => p.randomClass)?.classId);
    expect(opponents.map(p => p.botRole).sort()).toEqual(["healer", "tank"]);
    await page.getByRole("button", {name: "Clear bots"}).tap();
    await expect.poll(async () => (await bots()).length).toBe(0);
  });
});
