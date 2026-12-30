import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8000/debug/pvp";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("loading progress waits for a real connection and the first rendered frame", async ({page, request}) => {
  await request.post(api + "/action", {data: {action:"reset_match"}});
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.routeWebSocket("**/ws/pvp*", async socket => {
    await gate;
    socket.connectToServer();
  });
  await page.goto("/pvp", {waitUntil:"domcontentloaded"});
  const progress = page.getByRole("progressbar", { name: "Loading Sunfall Citadel" });
  await expect(page.locator("#arrival")).toContainText("Connecting");
  const percent = Number(await progress.getAttribute("aria-valuenow"));
  expect(percent).toBeGreaterThan(0);
  expect(percent).toBeLessThan(100);
  await expect(page.locator("#arrival b")).toHaveText(percent + "%");
  release();
  await expect(page.locator("#arrival")).toHaveCount(0);
  await expect(page.getByTestId("pvp-choose-arena")).toBeEnabled();
});

test("a refused first connection shows a reason and a retry button on the loading screen", async ({page}) => {
  await page.routeWebSocket("**/ws/pvp*", socket => socket.close({code: 4001}));
  await page.goto("/pvp");
  await expect(page.locator("#arrival")).toContainText("active in another tab");
  await expect(page.getByRole("button", {name: "Retry"})).toBeVisible();
});

test("Duskveil renders on touch, honors remapped spells and holds the caster until the gates lift", async ({page, request}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error" && /shader|compile effect/i.test(m.text())) errors.push(m.text());
  });
  await request.post(api + "/action", {data: {action:"reset_match"}});
  const snapshot = async () => (await request.get(api + "/state")).json();
  await page.goto("/pvp");
  const button = (id: string) => page.getByTestId("pvp-" + id);
  await button("choose-arena").tap();
  await button("arena-duskveil").tap();
  await expect(button("choose-arena")).toHaveText("Duskveil Abbey");
  await button("add-bot").tap();
  await page.getByTestId("add-warrior").tap();
  await page.getByTestId("bots-done").tap();
  await button("class-warlock").tap();
  await button("quick-build").tap();
  await button("slot-4").tap();
  await button("slot-1").tap();
  await expect(button("slot-1")).toHaveAttribute("data-pvp-spell", "warlock_summon_imp");
  await button("ready").tap();
  await expect(page.locator("#arenaCountdown")).toContainText("Movement locked", { timeout: 15000 });
  const first = page.getByTestId("ability-slot-1");
  const last = page.getByTestId("ability-slot-e");
  await first.tap();
  await page.keyboard.down("KeyD");
  const opening = await snapshot();
  const me = Object.values<any>(opening.players).find(p => !p.isBot);
  expect(opening.arena.id).toBe("duskveil");
  expect(opening.arena.pillars).toHaveLength(5);
  const camera = await page.getByTestId("arena").evaluate(el => {
    const {radius, target} = (el as any).scene.activeCamera;
    return {radius, x: target.x, z: target.z};
  });
  expect(camera.radius).toBeCloseTo(54 * .54, 2);
  expect(camera.x).toBeCloseTo(me.position.x, 1);
  expect(camera.z).toBeCloseTo(me.position.z, 1);
  expect((await first.boundingBox())!.x).toBeLessThan((await last.boundingBox())!.x);
  await expect.poll(async () => {
    const s = await snapshot();
    const caster = s.players[me.id];
    return s.preparation > 0 && caster.position.x === -18 && caster.cooldowns.warlock_summon_imp > 0;
  }).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return ["floor","crypt","cloister","cemetery","lanterns"].every(id => {
      const mesh = scene.getMeshByName("duskveil-" + id);
      return mesh?.isEnabled() && mesh.material.isReady(mesh);
    }) && !scene.getMeshByName("lower-arena").isEnabled();
  })).toBe(true);
  await expect.poll(async () => (await snapshot()).players[me.id].position.x, {timeout: 10000}).toBeGreaterThan(-18);
  await page.keyboard.up("KeyD");
  expect(errors).toEqual([]);
});
