import { expect, test } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";

test("each key sends only its own slot after remapping, including the ISO less-than key", async ({page, request}) => {
  const casts: number[] = [];
  page.on("websocket", socket => socket.on("framesent", ({payload}) => {
    const message = JSON.parse(String(payload));
    if (message.type === "cast_ability") casts.push(message.abilitySlot);
  }));
  await request.post(api + "/debug/action", {data: {action: "reset_match", payload: {}}});
  await page.goto("/?q=low");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  const fire = page.locator('#action [data-ability-id="mage_fireball"]');
  await expect(fire).toBeVisible({timeout: 16000});
  const sent: number[] = [];
  for (const [slot, key] of [[5, "5"], [8, "q"], [12, "<"], [15, "x"], [20, "k"]] as const) {
    await fire.evaluate((source, key) => {
      const transfer = new DataTransfer();
      source.dispatchEvent(new DragEvent("dragstart", {bubbles: true, dataTransfer: transfer}));
      document.querySelector(`#action [data-slot="${key}"]`)!.dispatchEvent(
        new DragEvent("drop", {bubbles: true, dataTransfer: transfer}));
      source.dispatchEvent(new DragEvent("dragend", {bubbles: true, dataTransfer: transfer}));
    }, key);
    await expect(fire).toHaveAttribute("data-slot", key);
    if (key === "x") {
      const stats = page.locator("#liveMatch");
      await page.keyboard.down("Control");
      await page.keyboard.down("x");
      await expect(stats).toBeVisible();
      await page.keyboard.up("Control");
      await expect(stats).toBeHidden();
      // Repeating X after releasing Ctrl must not cast slot 15.
      await page.keyboard.down("x");
      await page.keyboard.up("x");
      await page.evaluate(() => {
        const editor = document.createElement("textarea");
        editor.id = "cut-test";
        editor.value = "cut me";
        document.body.append(editor);
        editor.focus();
        editor.select();
      });
      await page.keyboard.down("Control");
      await page.keyboard.down("x");
      await expect(stats).toBeHidden();
      const editor = page.locator("#cut-test");
      await expect(editor).toHaveValue("");
      await page.keyboard.up("x");
      await page.keyboard.up("Control");
      await editor.evaluate(element => element.remove());
      expect(casts).toEqual(sent);
    }
    // The old bindings must not issue an additional cast.
    for (const other of ["v", "m", "8", "Numpad5", key === "5" ? "q" : "5"]) await page.keyboard.press(other);
    if (key === "<") {
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", {
        code: "IntlBackslash", key: "<", bubbles: true, cancelable: true,
      })));
    } else await page.keyboard.press(key);
    sent.push(slot);
    await expect.poll(() => casts).toEqual(sent);
  }
});
