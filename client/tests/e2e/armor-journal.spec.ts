import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

test("a guest can preview locked armor and wear a wave reward across lobbies", async ({page, request}) => {
  test.setTimeout(75_000);
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";
  const debug = async (action: string, payload = {}, mode = "") => {
    const response = await request.post(api + mode + "/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const shortcut = page.getByTestId("armor-selector");
  const preview = page.getByTestId("armor-preview");
  const equip = page.getByTestId("equip-armor");
  const waves = page.locator('[data-armor="waves"]');
  await debug("reset_match");
  await page.goto("/?q=low");
  await expect(page.getByTestId("lobby-player-count")).toContainText("1");
  await page.getByTestId("class-mage").click();
  await expect(page.locator("#heroTitle h2")).toContainText("Mage");
  await expect(shortcut).toBeHidden();
  await page.getByTestId("legacy-button").click();
  await page.getByTestId("journal-armor").click();
  await expect(page.locator("[data-armor-hero]")).toHaveCount(10);
  await expect(page.locator(".armorChoices")).toContainText("Molten Core");
  await expect(page.locator(".armorChoices")).toContainText("Naxxramas");
  await expect(page.locator('[data-armor="pvp"]')).toContainText("0/5");
  await expect(waves).toContainText("wave 30");
  await waves.click();
  await expect(preview).toHaveAttribute("data-class-id", "mage");
  await expect(preview).toHaveAttribute("data-armor-set", "waves");
  const angle = await preview.getAttribute("aria-valuenow");
  await preview.press("ArrowRight");
  await expect(preview).not.toHaveAttribute("aria-valuenow", angle!);
  await expect(equip).toBeHidden();
  await page.keyboard.press("Escape");

  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const playerId = Object.keys((await (await request.get(api + "/state")).json()).players)[0];
  await debug("force_wave_start", {waveNumber: 30});
  await debug("kill_player", {playerId});
  await page.getByTestId("restart-button").click();
  await page.getByTestId("class-mage").click();
  await shortcut.click();
  await waves.click();
  await equip.click();
  await expect(waves).toHaveAttribute("data-status", "Equipped");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.getByTestId("arena").evaluate((canvas: any) =>
    canvas.scene.getTransformNodeByName("preview-mage")?.metadata.armorSet)).toBe("waves");

  // The chosen gear must be present on the actual character and on its double.
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  await debug("force_wave_start", {waveNumber: 6});
  const {players, enemies} = await (await request.get(api + "/state")).json();
  const ids = [...Object.keys(players), ...Object.keys(enemies)];
  expect(ids).toHaveLength(2);
  await expect.poll(() => page.getByTestId("arena").evaluate((canvas, ids) => {
    const scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
    return ids.every(id => {
      const actor = scene.getTransformNodeByName(id);
      const meshes = actor?.getChildMeshes().filter(mesh => mesh.isEnabled() && mesh.isVisible);
      return actor?.metadata.armorSet === "waves" && meshes?.some(m => m.name.endsWith("-waves-pauldron"))
        && meshes.some(m => m.name.endsWith("-staff"));
    });
  }, ids)).toBe(true);

  for (const mode of ["/raid", "/pvp"]) {
    await debug("reset_match", {}, mode);
    await page.setViewportSize(mode === "/raid" ? {width: 390, height: 844} : {width: 844, height: 390});
    await page.goto(mode + "?q=low");
    const prefix = mode === "/pvp" ? "pvp-" : "";
    await page.getByTestId(prefix + "class-mage").click();
    await shortcut.click();
    await expect(waves).toHaveAttribute("data-status", "Equipped");
    expect(await page.locator("#legacyDialog").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.locator('[data-armor-hero="priest"]').click();
    await expect(waves).toHaveAttribute("data-status", "Locked");
    await expect(equip).toBeHidden();
    await page.keyboard.press("Escape");
  }
  expect(errors).toEqual([]);
});
