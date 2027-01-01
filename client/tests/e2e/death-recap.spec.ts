import { expect, test } from "@playwright/test";

test("the local death recap pins the killing blow, scrolls and yields to stats and respawn", async ({page, request}) => {
  const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
  const reset = await request.post(api + "/debug/action", {data: {action: "reset_match"}});
  expect(reset.ok()).toBe(true);
  // Supply an exact five-second history so that repeated impacts, simultaneous
  // hits and overflow are deterministic even on low-frame-rate machines.
  const history = Array.from({length: 11}, (_, i) => ({
    sourceId: "hex", sourceName: "Nightshade", abilityId: "warlock_corruption",
    abilityName: "Corruption", school: "shadow", amount: 5, secondsAgo: 5 - .375*i, killingBlow: false,
  }));
  history.push(
    {sourceId: "environment", sourceName: "Environment", abilityId: "arena_lava",
      abilityName: "Lava fissure", school: "fire", amount: 19, secondsAgo: .85, killingBlow: false},
    {sourceId: "wolf", sourceName: "Wolf (Rook <3)", abilityId: "hunter_call_wolf",
      abilityName: "Bite", school: "physical", amount: 12, secondsAgo: 0, killingBlow: false},
    {sourceId: "mage", sourceName: "Scarlet", abilityId: "mage_frostbolt",
      abilityName: "Frostbolt", school: "frost", amount: 42, secondsAgo: 0, killingBlow: true},
  );
  let dead = true;
  await page.routeWebSocket(/\/ws(\/|\?|$)/, socket => {
    const server = socket.connectToServer();
    server.onMessage(raw => {
      const frame = JSON.parse(String(raw));
      if (frame.matchState === "running") {
        const me = frame.players[frame.you];
        me.dead = dead;
        me.hp = dead ? 0 : me.maxHealth;
        frame.deathRecap = dead ? history : undefined;
      }
      socket.send(JSON.stringify(frame));
    });
  });
  await page.goto("/?q=low");
  await page.getByTestId("class-warrior").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  const panel = page.getByTestId("death-recap");
  await expect(panel).toBeVisible({timeout: 16_000});
  const rows = panel.getByTestId("recap-hit");
  await expect(rows).toHaveCount(history.length);
  await expect(panel.locator("header strong")).toHaveText("128");
  await expect(panel.locator('[data-killing-blow="true"]')).toHaveCount(1);
  await expect(rows.first()).toContainText("Killing blow");
  await expect(rows.first()).toContainText("Frostbolt");
  await expect(rows.first()).toContainText("Scarlet");
  await expect(rows.first()).toContainText("−42");
  await expect(rows.nth(1)).toContainText("Wolf (Rook <3)");
  await expect(rows.nth(2)).toContainText("−0.85s");
  await expect(rows.last()).toContainText("−5.00s");
  await page.setViewportSize({width: 390, height: 844});
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport();
  await expect(rows.first()).toBeInViewport();
  await page.keyboard.down("l");
  await expect(panel).toBeHidden();
  await expect(page.locator("#liveMatch")).toBeVisible();
  await page.keyboard.up("l");
  await expect(panel).toBeVisible();
  await expect(rows.last()).toBeInViewport();
  dead = false;
  await expect(panel).toBeHidden();
  await expect(rows).toHaveCount(0);
});
