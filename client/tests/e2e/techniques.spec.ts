import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { techniques } from "../../src/techniques";

test("every playable spell and auto attack has a timed animation and effect", () => {
  const abilities = JSON.parse(
    readFileSync(new URL("../../../server/app/game_data/abilities.json", import.meta.url), "utf8"),
  );
  const classes = new Set(Object.keys(abilities).map((id) => id.split("_")[0]));
  const expected = [...Object.keys(abilities), ...Array.from(classes, (name) => name + "_auto")];
  expect(Object.keys(techniques).sort()).toEqual(expected.sort());
  for (const id of expected) {
    const skill = techniques[id];
    expect(skill.contact).toBeGreaterThan(0);
    expect(skill.contact).toBeLessThan(1);
    expect(skill.ms).toBeGreaterThan(0);
    expect(skill.tint).toMatch(/^#[a-f0-9]{6}$/i);
  }
});

test.describe("touch graphics", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("mobile starts with shadows and spell lighting off", async ({ page, request }) => {
    await request.post("http://127.0.0.1:8000/debug/action", {data: {action:"reset_match"}});
    await page.goto("/");
    await page.locator("#lobby .settingsButton").click();
    await expect(page.locator("#setting-shadows")).not.toBeChecked();
    await expect(page.locator("#setting-lighting")).not.toBeChecked();
  });
});
