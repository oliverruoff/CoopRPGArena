import { expect, test } from "@playwright/test";

for (const mobile of [false, true]) {
  test("optional FPS and server latency on " + (mobile ? "touch" : "desktop"), async ({browser,request}) => {
    const api = process.env.ARENA_TEST_API || "http://127.0.0.1:8000";
    const reset = await request.post(api + "/debug/action", {data:{action:"reset_match",payload:{}}});
    expect(reset.ok()).toBe(true);
    const page = await browser.newPage(mobile ? {viewport:{width:393, height:852}, isMobile:true, hasTouch:true} : {});
    let probes = 0, answers = 0;
    page.on("websocket", ws => {
      if (new URL(ws.url()).pathname !== "/ws") return;
      ws.on("framesent", ({payload}) => { if (JSON.parse(String(payload)).type === "ping") probes++; });
      ws.on("framereceived", ({payload}) => { if (JSON.parse(String(payload)).pong) answers++; });
    });
    try {
      await page.goto("/?q=low");
      await page.getByTestId("class-mage").click();
      const meter = page.locator("#performanceMeter");
      await expect(meter).toBeHidden();
      await page.locator(".settingsButton:visible").first().click();
      const option = page.locator("#setting-performanceMeter");
      await expect(option).not.toBeChecked();
      expect(probes).toBe(0);
      await option.check();
      for (const id of ["gear","world","runes","motion"]) {
        await page.locator("#setting-" + id).check();
      }
      await page.getByLabel("Close settings").click();
      await expect(meter).toBeInViewport();
      await expect(meter).toHaveText(/[1-9]\d* FPS\s+\d+ ms/);
      expect(answers).toBeGreaterThan(0);
      await page.reload();
      await expect(meter).toHaveText(/[1-9]\d* FPS\s+\d+ ms/);
      await page.locator(".settingsButton:visible").first().click();
      for (const id of ["gear","world","runes","motion"]) {
        await expect(page.locator("#setting-" + id)).toBeChecked();
      }
      await option.uncheck();
      await expect(meter).toBeHidden();
      const last = probes;
      await page.waitForTimeout(2150);
      expect(probes).toBe(last);
    } finally { await page.close(); }
  });
}
