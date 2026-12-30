import { expect, type Page } from "@playwright/test";

/** Leave the local prologue through the same controls as the player. */
export async function skipRaidIntro(page: Page, touch = false) {
  const intro = page.locator("#raid-cinematic");
  await expect(intro).toBeVisible({timeout: 20_000});
  if (touch) await page.locator("#raid-cinematic-skip").tap();
  else await page.keyboard.press("Escape");
  await expect(intro).toHaveCount(0);
  await expect(page.locator("#raidStatus")).toBeVisible();
}
