import { expect, test, type Page } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";
const camera = (page: Page) => page.getByTestId("arena").evaluate(canvas => {
  const { alpha, beta, radius } = (canvas as any).scene.activeCamera;
  return { alpha, beta, radius };
});

test.beforeEach(async ({ request }) => {
  await request.post(api + "/action", {data: {action: "reset_match", payload: {}}});
});

async function start(page: Page) {
  await page.goto("/");
  await page.getByTestId("class-hunter").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 14000});
  // The first combat frame is already at maximum zoom.
  const viewport = page.viewportSize()!;
  const radius = viewport.height > viewport.width ? 44 : 34;
  expect((await camera(page)).radius).toBeCloseTo(radius * .54, 2);
}

test("turning changes the world direction of W and the compass resets rotation, tilt and zoom", async ({ page, request }) => {
  await start(page);
  const position = async () => {
    const { players } = await (await request.get(api + "/state")).json();
    return players[Object.keys(players)[0]].position;
  };
  const initial = await camera(page);
  await page.mouse.move(350, 370);
  await page.mouse.down({button: "right"});
  await page.mouse.move(390, 390);
  const arena = page.getByTestId("arena");
  await expect(arena).toHaveCSS("cursor", "none");
  expect(await arena.evaluate(() => document.pointerLockElement)).toBeNull();
  await page.mouse.move(570, 430, { steps: 6 });
  await page.mouse.up({button: "right"});
  await expect.poll(() => arena.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await expect(arena).not.toHaveCSS("cursor", "none");
  await page.mouse.wheel(0, 240);
  await expect.poll(async () => (await camera(page)).alpha).toBeCloseTo(-Math.PI, 2);
  await expect.poll(async () => (await camera(page)).radius).toBeGreaterThan(initial.radius + 3);
  expect((await camera(page)).beta).toBeLessThan(initial.beta - .15);
  const before = await position();
  await page.keyboard.down("w");
  await expect.poll(async () => (await position()).x).toBeGreaterThan(before.x + .45);
  await page.keyboard.up("w");
  expect((await position()).z).toBeCloseTo(before.z, 1);
  await page.getByRole("button", {name: "Reset camera"}).click();
  await expect.poll(async () => (await camera(page)).alpha).toBeCloseTo(initial.alpha, 2);
  await expect.poll(async () => (await camera(page)).radius).toBeCloseTo(initial.radius, 1);
  expect((await camera(page)).beta).toBeCloseTo(initial.beta, 2);
  await page.keyboard.down("ArrowLeft");
  await expect.poll(async () => (await camera(page)).alpha).toBeLessThan(initial.alpha - .15);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.press("Home");
  await expect(page.locator("#cameraReset")).toBeHidden();
});

test("left drag looks around during a run without changing heading or locking the cursor", async ({ page, request }) => {
  const headings: {x:number; z:number}[] = [];
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === "input" && msg.movement.up) headings.push(msg.direction);
  }));
  await page.addInitScript(() => {
    (window as any).locks = 0;
    Element.prototype.requestPointerLock = async () => { (window as any).locks++; };
  });
  await start(page);
  const player = async () => {
    const { players } = await (await request.get(api + "/state")).json();
    return players[Object.keys(players)[0]];
  };
  const initial = await camera(page);
  const startAt = (await player()).position;
  await page.keyboard.down("w");
  await expect.poll(async () => (await player()).position.z).toBeGreaterThan(startAt.z + .2);
  await page.mouse.move(655, 430);
  await page.mouse.down();
  await page.mouse.move(350, 180, { steps: 6 });
  await expect(page.getByTestId("arena")).toHaveCSS("cursor", "none");
  await page.mouse.up();
  await expect(page.getByTestId("arena")).not.toHaveCSS("cursor", "none");
  await expect.poll(async () => (await camera(page)).alpha).toBeCloseTo(initial.alpha + Math.PI / 2, 2);
  await expect.poll(async () => (await camera(page)).beta).toBeCloseTo(1.48, 2);
  // A tree can deflect the character during a long drag on slow renderers.
  // Check every movement sample through the first refresh after release.
  const count = headings.length;
  await expect.poll(() => headings.length).toBeGreaterThan(count);
  await page.keyboard.up("w");
  expect(headings.every(({x,z}) => x === 0 && z === 1)).toBe(true);
  expect((await player()).facing).toBeCloseTo(0, 1);
  await page.mouse.click(350, 370, {button:"right"});
  await expect.poll(async () => (await player()).facing).toBeCloseTo(-Math.PI / 2, 1);
  expect(await page.evaluate(() => (window as any).locks)).toBe(0);
});

test("auto-walk is opt-in, persists and stops on manual movement, blur or settings", async ({page}) => {
  const messages: {up:boolean; down:boolean}[] = [];
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === "input") messages.push(msg.movement);
  }));
  await start(page);
  const button = page.getByTestId("auto-walk-button");
  const toggle = page.getByRole("checkbox", {name:"Auto-walk"});
  const gear = page.locator("#hud .settingsButton");
  await expect(button).toBeHidden();
  await page.keyboard.press("j");
  expect(messages.at(-1)?.up).toBeFalsy();
  await gear.click();
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await page.keyboard.press("Escape");
  await page.keyboard.press("j");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => messages.at(-1)?.up).toBe(true);
  await page.keyboard.press("s");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => messages.at(-1)?.up).toBe(false);
  await button.click();
  await expect.poll(() => messages.at(-1)?.up).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(() => messages.at(-1)?.up).toBe(false);
  await page.keyboard.press("j");
  await expect.poll(() => messages.at(-1)?.up).toBe(true);
  await gear.click();
  await expect.poll(() => messages.at(-1)?.up).toBe(false);
  await page.reload();
  await expect(page.locator("#setting-autoWalk")).toBeChecked();
  await expect(button).not.toHaveAttribute("aria-pressed","true");
});

test.describe("touch camera", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  test("a second finger can orbit mid-run without pinching, stopping or selecting a target", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium");
    const inputs: {x:number; z:number}[] = [];
    const others: string[] = [];
    page.on("websocket", ws => ws.on("framesent", ({payload}) => {
      const message = JSON.parse(String(payload));
      if (message.type === "input") inputs.push(message.direction);
      else others.push(message.type);
    }));
    await start(page);
    others.length = 0;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart"|"touchMove"|"touchEnd", ...touchPoints: {id:number; x:number; y:number}[]) =>
      cdp.send("Input.dispatchTouchEvent", {type, touchPoints});
    const initial = await camera(page);
    const box = (await page.getByTestId("move-stick").boundingBox())!;
    const stick = {id: 1, x: box.x+box.width/2, y: box.y+box.height/2-26};
    const look = {id: 2, x: 110, y: 430};
    await touch("touchStart", stick);
    await expect.poll(() => inputs.at(-1)?.z).toBeGreaterThan(.98);
    inputs.length = 0;
    await touch("touchStart", stick, look);
    look.x += 150;
    await touch("touchMove", stick, look);
    await touch("touchEnd", look);
    await expect.poll(() => inputs.at(-1)?.x).toBeGreaterThan(.98);
    expect((await camera(page)).radius).toBeCloseTo(initial.radius, 1);
    expect(others).toEqual([]);
    expect(inputs.every(({x,z}) => Math.hypot(x,z) > .99)).toBe(true);
    const compass = (await page.locator("#cameraReset").boundingBox())!;
    const north = {id: 3, x: compass.x+compass.width/2, y: compass.y+compass.height/2};
    await touch("touchStart", stick, north);
    await touch("touchEnd", north);
    await expect.poll(() => inputs.at(-1)?.z).toBeGreaterThan(.98);
    await touch("touchEnd", stick);
    await expect.poll(() => inputs.at(-1)).toEqual({ x: 0, z: 0 });
  });
});

test("both mouse buttons run and steer without releasing keyboard W", async ({ page, request }) => {
  const inputs: {x:number; z:number}[] = [];
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === "input") inputs.push(msg.direction);
  }));
  await start(page);
  await page.mouse.move(350, 370);
  const position = async () => {
    const { players } = await (await request.get(api + "/state")).json();
    return players[Object.keys(players)[0]].position;
  };
  const before = await position();
  await page.mouse.down({button:"left"});
  await page.mouse.down({button:"right"});
  await expect.poll(() => inputs.at(-1)?.z).toBeGreaterThan(.98);
  await expect.poll(async () => (await position()).z).toBeGreaterThan(before.z + .3);
  await page.mouse.move(570, 370);
  await expect.poll(() => inputs.at(-1)?.x).toBeGreaterThan(.98);
  await expect.poll(async () => (await position()).x).toBeGreaterThan(before.x + .3);
  await page.mouse.up({button:"left"});
  await expect.poll(() => inputs.at(-1)).toEqual({ x:0, z:0 });
  await page.keyboard.down("w");
  await page.mouse.down({button:"left"});
  await page.mouse.up({button:"right"});
  await page.mouse.up({button:"left"});
  await expect.poll(() => inputs.at(-1)?.x).toBeGreaterThan(.98);
  await page.keyboard.up("w");
  await expect.poll(() => inputs.at(-1)).toEqual({ x:0, z:0 });
});

const steeringPose = (page: Page) => page.getByTestId("arena").evaluate(canvas => {
  const node = (canvas as any).scene.transformNodes.find((n:any) => n.metadata?.rig && n.metadata.footingMesh);
  return { lean: node.metadata.lean as number, facing: node.metadata.visualFacing as number };
});

test("right drag steers a held W immediately, and Ctrl+Tab shows wave stats", async ({page,request}) => {
  let direction: {x:number; z:number} | undefined;
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === "input") direction = msg.direction;
  }));
  await start(page);
  const hero = async () => Object.values<any>((await (await request.get(api+"/state")).json()).players)[0];
  await page.keyboard.down("Control");
  await page.keyboard.down("Tab");
  await expect(page.locator("#liveMatch tbody tr").first()).toBeVisible();
  await page.keyboard.up("Tab");
  await expect(page.locator("#liveMatch")).toBeHidden();
  await page.keyboard.up("Control");
  await page.keyboard.down("l");
  await expect(page.locator("#liveMatch")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#liveMatch")).toBeHidden();
  await page.keyboard.up("l");
  await page.mouse.move(350,370);
  await page.keyboard.down("w");
  await page.mouse.down({button:"right"});
  await page.mouse.move(570,410,{steps:2});
  await expect.poll(async () => (await hero()).facing).toBeCloseTo(Math.PI/2,1);
  const origin = (await hero()).position;
  await expect.poll(async () => (await hero()).position.x).toBeGreaterThan(origin.x+.5);
  // Trees can deflect a long run on a slow renderer. Verify the exact
  // direction sent and forward progress on the server for each heading.
  expect(direction).toEqual({x:1,z:0});
  await expect.poll(async () => (await steeringPose(page)).facing).toBeCloseTo(Math.PI/2,1);
  expect((await steeringPose(page)).lean).toBeCloseTo(0,2);
  // Turn back without re-pressing W. Releasing RMB keeps the latest heading.
  await page.mouse.move(350,370,{steps:2});
  await expect.poll(async () => (await hero()).facing).toBeCloseTo(0,1);
  await page.mouse.up({button:"right"});
  const released = (await hero()).position;
  await expect.poll(async () => (await hero()).position.z).toBeGreaterThan(released.z+.4);
  expect(direction).toEqual({x:0,z:1});
  const walking = await hero();
  await page.keyboard.up("w");
  expect(walking.aiming).toBeUndefined();
  expect(walking.facing).toBeCloseTo(0,1);
});

test("right drag keeps A and D perpendicular to gaze and normalizes diagonal steps", async ({page}) => {
  type Vector = {x:number; z:number};
  let latest: {direction:Vector; look?:Vector} | undefined;
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const msg = JSON.parse(String(payload));
    if (msg.type === "input") latest = msg;
  }));
  await start(page);
  await page.mouse.move(350,370);
  await page.mouse.down({button:"right"});
  await page.keyboard.down("a");
  await expect.poll(() => latest?.direction.x).toBeCloseTo(-1);
  await page.mouse.move(570,370,{steps:4});
  await expect.poll(() => latest?.look?.x).toBeCloseTo(1);
  expect(latest?.direction).toEqual({x:0,z:1});
  await expect.poll(async () => (await steeringPose(page)).lean).toBeGreaterThan(.8);
  await page.keyboard.down("w");
  await expect.poll(() => latest?.direction.x).toBeCloseTo(Math.SQRT1_2,3);
  expect(latest?.direction.z).toBeCloseTo(Math.SQRT1_2,3);
  await page.keyboard.up("a");
  await expect.poll(() => latest?.direction).toEqual({x:1,z:0});
  await expect.poll(async () => (await steeringPose(page)).lean).toBeCloseTo(0,1);
  await page.keyboard.up("w");
  await page.keyboard.down("d");
  await expect.poll(() => latest?.direction).toEqual({x:0,z:-1});
  await expect.poll(async () => (await steeringPose(page)).lean).toBeLessThan(-.8);
  await page.keyboard.up("d");
  await page.keyboard.down("s");
  await expect.poll(() => latest?.direction).toEqual({x:-1,z:0});
  await expect.poll(async () => (await steeringPose(page)).facing).toBeCloseTo(Math.PI/2,1);
  expect(latest?.look?.x).toBeCloseTo(1);
  await page.keyboard.up("s");
  await page.mouse.up({button:"right"});
  await expect.poll(() => latest?.look).toBeUndefined();
});

test("Space lifts the hero while the selection ring stays on the floor", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    const player = scene.transformNodes.find((node:any) => node.metadata?.rig && node.metadata.footingMesh);
    const floor = player.position.y + player.metadata.footingMesh.position.y;
    const sample = (window as any).jumpSample = { height:0, drift:0, landed:false, knee:0 };
    scene.onAfterRenderObservable.add(() => {
      const jump = player.metadata.jump;
      if (!jump) {
        if (sample.height > 0) sample.landed = true;
        return;
      }
      sample.height = Math.max(sample.height, jump.height);
      sample.drift = Math.max(sample.drift, Math.abs(player.position.y + player.metadata.footingMesh.position.y - floor));
      sample.knee = Math.max(sample.knee, ...player.metadata.rig.legs.map((l:any) => Math.abs(l.knee.rotation.x)));
    });
  });
  await page.keyboard.press("Space");
  await expect.poll(() => page.evaluate(() => (window as any).jumpSample.landed)).toBe(true);
  const sample = await page.evaluate(() => (window as any).jumpSample);
  expect(sample.height).toBeGreaterThan(.45);
  expect(sample.knee).toBeGreaterThan(.9);
  expect(sample.drift).toBeLessThan(.001);
});
