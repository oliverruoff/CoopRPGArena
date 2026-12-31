import { expect, test, type Page } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
test.beforeEach(async ({ request }) => {
  for (const mode of ["", "/pvp"]) {
    await request.post(api + "/debug" + mode + "/action", {data: {action: "reset_match"}});
  }
});

async function createToken(page: Page) {
  await page.getByTestId("profile-button").click();
  await page.locator("[data-create]").click();
  await expect(page.locator("#legacyStatus")).toHaveText("Saved profile");
  await page.locator("[data-reveal]").click();
  const token = await page.locator("#legacySecret").inputValue();
  expect(token).toMatch(/^[a-f0-9]{8}-[a-f0-9]{48}$/);
  await page.keyboard.press("Escape");
  return token;
}

test("a desktop token restores builds through settings during a mobile raid", async ({ page, browser, request }) => {
  test.setTimeout(75_000);
  await request.post(api + "/debug/raid/action", { data: { action: "reset_match" } });
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-name").fill("Iris");
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await page.getByTestId("pvp-builds").click();
  await page.getByTestId("pvp-build-name").fill("Frost");
  await page.getByTestId("pvp-save-build").click();
  await page.keyboard.press("Escape");
  await page.locator("#lobby .settingsButton").click();
  await page.getByTestId("settings-profile").click();
  await page.locator("[data-create]").click();
  await page.locator("[data-reveal]").click();
  const token = await page.locator("#legacySecret").inputValue();
  expect(token).toMatch(/^[a-f0-9]{8}-[a-f0-9]{48}$/);
  await page.close();

  const phone = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 780 } });
  try {
    await phone.goto("/raid?q=low");
    await phone.getByTestId("class-mage").tap();
    await phone.getByTestId("pvp-quick-build").tap();
    await phone.getByTestId("ready-button").tap();
    await skipRaidIntro(phone, true);
    await phone.locator("#hud .settingsButton").tap();
    await phone.getByTestId("settings-profile").tap();
    await expect(phone.locator("#legacyDialog nav")).toBeHidden();
    await phone.locator("#legacyImport").fill(token);
    await phone.locator("[data-restore]").tap();
    await expect(phone.locator("#legacyStatus")).toHaveText("Saved profile");
    await expect(phone.locator("[data-logout]")).toHaveCount(0);
    await phone.locator("[data-reveal]").tap();
    expect(await phone.locator("#legacySecret").inputValue()).toBe(token);
    await phone.locator("#legacyDialog [data-close]").tap();
    await phone.getByTestId("vote-end-match").tap();
    await expect(phone.getByTestId("player-name-input")).toHaveValue("Iris");
    await expect(phone.locator("#gameSettings")).toBeHidden();
    await phone.locator("#lobby .settingsButton").tap();
    await expect(phone.getByTestId("settings-profile")).toHaveAttribute("data-status", "saved");
    await expect(phone.getByTestId("vote-end-match")).toBeHidden();
    await phone.locator("#setting-arcHud").check();
    await phone.goto("/pvp?q=low");
    await expect(phone.getByTestId("pvp-name")).toHaveValue("Iris");
    await expect(phone.locator("#setting-arcHud")).toBeChecked();
    await phone.getByTestId("pvp-class-mage").tap();
    for (const mode of ["teams", "ffa", "battleground"]) {
      await phone.getByTestId("pvp-mode-" + mode).tap();
      await expect(phone.getByTestId("pvp-mode-" + mode)).toHaveAttribute("aria-pressed", "true");
      await phone.getByTestId("pvp-builds").tap();
      await phone.getByRole("button", { name: "Load Frost" }).tap();
      await expect(phone.locator("#pvpPointsUsed")).toHaveText("10");
      await phone.locator("#pvpReset").tap();
      await expect(phone.locator("#pvpPointsUsed")).toHaveText("0");
    }
  } finally { await phone.close(); }
});

test("a guest name survives a reload and a mode switch in a name-only cookie", async ({page, context}) => {
  await page.goto("/pvp");
  const name = "Lú & Mika";
  await page.getByTestId("pvp-name").fill(name);
  const cookie = (await context.cookies()).find(c => c.name === "sunfall-name")!;
  expect(decodeURIComponent(cookie.value)).toBe(name);
  expect(cookie.path).toBe("/");
  expect(cookie.expires).toBeGreaterThan(Date.now() / 1000);
  await page.reload();
  await expect(page.getByTestId("pvp-name")).toHaveValue(name);
  await page.goto("/");
  await expect(page.getByTestId("player-name-input")).toHaveValue(name);
  await expect(page.getByTestId("lobby-player")).toContainText(name);
  await page.getByTestId("player-name-input").fill("Nox");
  await page.reload();
  await expect(page.getByTestId("lobby-player")).toContainText("Nox");
});

test("one token carries guest builds, hotkeys and later changes between independent devices and modes", async ({page, browser}) => {
  await page.setViewportSize({width: 375, height: 780});
  await page.goto("/pvp");
  await page.getByTestId("pvp-name").fill("Aria");
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await page.getByTestId("pvp-slot-1").click();
  await page.getByTestId("pvp-slot-<").click();
  await expect(page.getByTestId("pvp-slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
  await page.getByTestId("pvp-builds").click();
  await page.getByTestId("pvp-build-name").fill("Embers");
  await page.getByTestId("pvp-save-build").click();
  await page.keyboard.press("Escape");
  const token = await createToken(page);
  await page.locator("#lobby .settingsButton").click();
  await page.locator("#setting-arcHud").check();
  await page.keyboard.press("Escape");
  await page.goto("/");
  await expect(page.getByTestId("profile-button")).toHaveAttribute("data-status", "saved");
  await expect(page.getByTestId("player-name-input")).toHaveValue("Aria");
  await page.getByTestId("player-name-input").fill("Aria II");
  await expect(page.getByTestId("lobby-player")).toContainText("Aria II");
  await page.close();

  const other = await browser.newPage({viewport: {width: 360, height: 800}});
  try {
    await other.goto("/");
    await expect(other.getByTestId("profile-button")).toHaveAttribute("data-status", "guest");
    await other.getByTestId("profile-button").click();
    await other.locator("#legacyImport").fill(token);
    await other.locator("#legacyImport").press("Enter");
    await expect(other.locator("#legacyStatus")).toHaveText("Saved profile");
    await expect(other.getByTestId("player-name-input")).toHaveValue("Aria II");
    await expect(other.locator("#setting-arcHud")).toBeChecked();
    await other.goto("/pvp");
    await expect(other.getByTestId("profile-button")).toHaveAttribute("data-status", "saved");
    await other.getByTestId("pvp-class-mage").click();
    await other.getByTestId("pvp-builds").click();
    await other.getByRole("button", {name: "Load Embers"}).click();
    await expect(other.getByTestId("pvp-slot-<")).toHaveAttribute("data-pvp-spell", "mage_fireball");
    await expect(other.locator("#pvpPointsUsed")).toHaveText("10");
    await other.getByTestId("pvp-builds").click();
    other.once("dialog", dialog => dialog.accept());
    await other.getByRole("button", {name: "Delete Embers"}).click();
    await expect(other.getByTestId("pvp-load-build")).toHaveCount(0);
    await other.keyboard.press("Escape");
    await other.getByTestId("profile-button").click();
    await other.locator("[data-logout]").click();
    await other.locator("[data-logout]").click();
    await expect(other.locator("#legacyStatus")).toHaveText("Guest hero");
    await expect(other.locator("#setting-arcHud")).not.toBeChecked();
    expect((await other.context().cookies()).some(c => c.name === "sunfall-name")).toBe(false);
    await other.locator("#legacyImport").fill(token);
    await other.locator("[data-restore]").click();
    await expect(other.locator("#legacyStatus")).toHaveText("Saved profile");
    await other.keyboard.press("Escape");
    await other.getByTestId("pvp-class-mage").click();
    await other.getByTestId("pvp-builds").click();
    await expect(other.getByTestId("pvp-load-build")).toHaveCount(0);
  } finally { await other.close(); }
});

test("a co-op token works without cookies and keeps signed-in builds separate from guest builds", async ({page, browser}) => {
  await page.goto("/");
  await page.getByTestId("player-name-input").fill("Corvin");
  const token = await createToken(page);
  await page.close();

  const guest = await browser.newPage();
  try {
    await guest.addInitScript(() => {
      Object.defineProperty(document, "cookie", {get: () => "", set: () => undefined});
    });
    await guest.goto("/pvp");
    await guest.getByTestId("pvp-class-rogue").click();
    await guest.getByTestId("pvp-quick-build").click();
    await expect(guest.locator("#pvpPointsUsed")).toHaveText("10");
    const save = async (label: string) => {
      await guest.getByTestId("pvp-build-name").fill(label);
      await guest.getByTestId("pvp-save-build").click();
      await expect(guest.getByTestId("pvp-load-build")).toContainText(label);
      await guest.keyboard.press("Escape");
    };
    await guest.getByTestId("pvp-builds").click();
    await save("Guest kit");
    await guest.getByTestId("profile-button").click();
    await guest.locator("#legacyImport").fill(token);
    await guest.locator("[data-restore]").click();
    await expect(guest.locator("#legacyStatus")).toHaveText("Saved profile");
    await guest.keyboard.press("Escape");
    await expect(guest.getByTestId("pvp-name")).toHaveValue("Corvin");
    await guest.getByTestId("pvp-builds").click();
    await expect(guest.getByTestId("pvp-load-build")).toHaveCount(0);
    await save("Duel");
    await guest.reload();
    await expect(guest.getByTestId("profile-button")).toHaveAttribute("data-status", "saved");
    await guest.getByTestId("pvp-class-rogue").click();
    await guest.getByTestId("pvp-builds").click();
    await expect(guest.getByTestId("pvp-load-build")).toContainText("Duel");
    await guest.keyboard.press("Escape");
    await guest.getByTestId("profile-button").click();
    await guest.locator("[data-logout]").click();
    await guest.locator("[data-logout]").click();
    await expect(guest.locator("#legacyStatus")).toHaveText("Guest hero");
    await guest.keyboard.press("Escape");
    await guest.getByTestId("pvp-builds").click();
    await expect(guest.getByTestId("pvp-load-build")).toContainText("Guest kit");
  } finally { await guest.close(); }
});
