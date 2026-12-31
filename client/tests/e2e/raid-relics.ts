import { expect, type Page } from "@playwright/test";

/** Check after a boss clear has reached the client, while the gate is open. */
export async function expectNoRaidRelics(page: Page) {
  await expect(page.locator("#raidLoot, #legacyLoot [data-offer]")).toHaveCount(0);
  await expect(page.locator("#legacyLoot")).toBeHidden();
  await expect(page.locator("#legacyRelicToggle")).toBeHidden();
  await expect(page.locator("#raidGate")).not.toContainText(/relic/i);
}
