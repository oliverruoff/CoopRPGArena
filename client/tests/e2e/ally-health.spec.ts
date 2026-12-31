import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";

async function action(request: APIRequestContext, world: string, action: string, payload = {}) {
  const result = await request.post(api + world + "/action", {data: {action, payload}});
  expect(result.ok()).toBe(true);
}

async function startWithAlly(page: Page, request: APIRequestContext) {
  await action(request, "", "reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("manage-bots").click();
  await page.getByTestId("add-warrior").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.getByTestId("bots-done").click();
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 20000});
  const labels = page.getByTestId("player-name-label");
  await expect(labels).toHaveCount(2);
  const hero = await page.locator(".playerNameLabel.self").getAttribute("data-player-id");
  const ally = page.locator(".playerNameLabel:not(.self)");
  const playerId = await ally.getAttribute("data-player-id");
  return {hero: hero!, ally, playerId: playerId!};
}

test("only personal heals appear in the world, party and target frames", async ({page, request}) => {
  const {hero, playerId} = await startWithAlly(page, request);
  const debug = (name: string, data = {}) => action(request, "", name, data);
  // Finishing a survival wave triggers the normal recovery for every survivor.
  await debug("force_wave_start", {waveNumber:4});
  await debug("set_ally_target", {playerId:hero, targetId:playerId});
  await expect(page.locator("#target")).toHaveAttribute("data-unit", playerId);
  await debug("set_player_hp", {playerId:hero, hp:50});
  await debug("set_player_hp", {playerId, hp:50});
  await debug("force_wave_complete");
  // Both heroes receive a wave-clear heal in the same snapshot.
  await expect(page.locator(`.floatingNumber[data-unit="${hero}"][data-kind=healing]`)).toBeVisible();
  await expect(page.locator("#party .self .portraitNumber[data-kind=healing]")).toHaveCount(1);
  expect(await page.locator(`.floatingNumber[data-unit="${playerId}"], .partyFrame[data-id="${playerId}"] .portraitNumber, #target .portraitNumber`).count()).toBe(0);
  const {events} = await (await request.get(api + "/state")).json();
  for (const targetId of [hero, playerId]) {
    expect(events).toContainEqual(expect.objectContaining({abilityId:"wave_clear_heal", targetId}));
  }
});

test("a click on a moving ally selects the original nameplate and releases the camera", async ({page, request}) => {
  const {ally, playerId} = await startWithAlly(page, request);
  await action(request, "", "force_wave_complete");
  const canvas = page.getByTestId("arena");
  const heading = () => canvas.evaluate(el => (el as any).scene.activeCamera.alpha);
  const initial = await heading();
  // Exercise the browser path where the plate retains capture and receives
  // pointerup itself, even as the world moves away from the mouse.
  await ally.evaluate(el => el.addEventListener("pointerdown", e => el.setPointerCapture((e as PointerEvent).pointerId), {once:true}));
  const plate = (await ally.boundingBox())!;
  const x = plate.x + plate.width / 2, y = plate.y + plate.height / 2;
  await page.mouse.move(x, y);
  await page.keyboard.down("a");
  await page.mouse.down();
  await page.mouse.move(x + 5, y);
  await expect.poll(async () => Math.abs((await ally.boundingBox())!.x - plate.x)).toBeGreaterThan(12);
  await page.mouse.up();
  await page.mouse.move(600, 400);
  await page.keyboard.up("a");
  await expect(page.locator("#target")).toHaveAttribute("data-unit", playerId);
  await expect(canvas).not.toHaveCSS("cursor","none");
  expect(await heading()).toBeCloseTo(initial, 4);

  // A missed release during a drag must also recover on the next hover.
  const mouse = {pointerType:"mouse", pointerId:23, clientX:400, clientY:300, buttons:1};
  await canvas.dispatchEvent("pointerdown", mouse);
  await canvas.dispatchEvent("pointermove", {...mouse, clientX:480});
  await expect(canvas).toHaveCSS("cursor", "none");
  const turned = await heading();
  await canvas.dispatchEvent("pointermove", {...mouse, buttons:0, clientX:600});
  await expect(canvas).not.toHaveCSS("cursor", "none");
  expect(await heading()).toBeCloseTo(turned, 4);
});

test.describe("touch nameplates", () => {
  test.use({hasTouch:true, viewport:{width:844,height:390}, deviceScaleFactor:2});
  test("a second finger selects an ally while the movement stick stays held", async ({page,request,browserName}) => {
    test.skip(browserName !== "chromium");
    const {ally,playerId} = await startWithAlly(page,request);
    await action(request,"","force_wave_complete");
    const cdp = await page.context().newCDPSession(page);
    const stick = (await page.getByTestId("move-stick").boundingBox())!;
    const move = {id:1, x:stick.x+stick.width/2-26, y:stick.y+stick.height/2};
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[move]});
    const box = (await ally.boundingBox())!;
    const tap = {id:2, x:box.x+box.width/2, y:box.y+box.height/2};
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[move,tap]});
    await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[tap]});
    await expect(page.locator("#target")).toHaveAttribute("data-unit", playerId);
    await expect(page.locator("#moveStickKnob")).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[move]});
    await expect(page.locator("#moveStickKnob")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  });
});

test("V toggles an allied health meter that follows healing, targeting and death", async ({page, request}) => {
  const debug = (name: string, data = {}) => action(request, "", name, data);
  const {hero, ally, playerId} = await startWithAlly(page,request);
  await debug("force_wave_complete");
  const bar = page.getByTestId("ally-hp-bar");
  await expect(bar).toHaveCount(0);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(1);
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute("data-player-id", playerId);
  await expect(bar).toHaveCSS("pointer-events", "auto");
  const resource = page.getByTestId("ally-resource-bar");
  await expect(resource).toHaveAttribute("data-resource","rage");
  expect((await bar.boundingBox())!.height).toBeGreaterThan(7);
  expect((await resource.boundingBox())!.height).toBeLessThan((await bar.boundingBox())!.height);
  await debug("set_player_hp", {playerId, hp: 51});
  await expect(bar).toHaveAttribute("aria-valuenow", "51");
  const max = Number(await bar.getAttribute("aria-valuemax"));
  const fill = bar.locator(".allyHpFill");
  expect(await fill.evaluate(node => parseFloat((node as HTMLElement).style.width))).toBeCloseTo(5100 / max, 2);
  await bar.click();
  await expect(page.locator("#target")).toHaveAttribute("data-unit",playerId);
  await expect(page.getByTestId("target-resource-bar")).toHaveText(/Rage \d+\/\d+/);
  await expect.poll(async () => (await (await request.get(api + "/state")).json()).players[hero].allyTargetId).toBe(playerId);
  await expect(ally).toContainText("◆");
  await debug("set_player_hp", {playerId, hp: max});
  await expect(bar).toHaveAttribute("aria-valuenow", String(max));
  await expect(fill).toHaveJSProperty("offsetWidth", await bar.evaluate(node => node.clientWidth));
  await debug("set_player_hp", {playerId, hp: 0});
  await expect(bar).toHaveCount(0);
  await debug("set_player_hp", {playerId, hp: max});
  await expect(bar).toBeVisible();
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(0);
  await expect(resource).toHaveCount(0);
  await expect(ally).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#target")).toHaveClass(/idle/);
  await ally.click();
  await expect(page.locator("#target")).toHaveAttribute("data-unit",playerId);
  // Starting an orbit on the name must not count as another click.
  await page.keyboard.press("Escape");
  await expect(page.locator("#target")).toHaveClass(/idle/);
  const plate = (await ally.boundingBox())!;
  const heading = () => page.getByTestId("arena").evaluate(canvas => (canvas as any).scene.activeCamera.alpha);
  const before = await heading();
  await page.mouse.move(plate.x + plate.width / 2, plate.y + plate.height / 2);
  await page.mouse.down();
  await page.mouse.move(plate.x + plate.width / 2 + 72, plate.y + plate.height / 2, {steps: 3});
  await page.mouse.up();
  await expect.poll(heading).toBeLessThan(before - .1);
  await expect(page.locator("#target")).toHaveClass(/idle/);
});

test("PvP keeps opponent health and resource bars separate from the green allied meter", async ({page, request}) => {
  await action(request, "/pvp", "reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-add-bot").click();
  await page.getByTestId("add-warrior").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.locator('#botPicker button[data-side="ally"]').click();
  await page.getByTestId("add-priest").click();
  await expect(page.locator("#botPicker [data-remove]")).toHaveCount(1);
  await page.getByTestId("bots-done").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await page.getByTestId("pvp-ready").click();
  const opponent = page.getByTestId("enemy-hp-bar");
  await expect(opponent).toHaveCount(1, {timeout: 20000});
  const bar = page.getByTestId("ally-hp-bar");
  await expect(bar).toHaveCount(0);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".playerNameLabel:not(.self)").getByTestId("ally-hp-bar")).toBeVisible();
  await expect(opponent.getByTestId("enemy-resource-bar")).toHaveCount(1);
  await page.keyboard.press("v");
  await expect(bar).toHaveCount(0);
  await expect(opponent.getByTestId("enemy-resource-bar")).toHaveCount(1);
});
