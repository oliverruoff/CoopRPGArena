import { expect, test, type Page } from "@playwright/test";

const api = "http://127.0.0.1:8000/debug";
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
  await page.mouse.move(655, 430, { steps: 6 });
  await page.mouse.up({button: "right"});
  await page.mouse.wheel(0, -180);
  await expect.poll(async () => (await camera(page)).alpha).toBeCloseTo(0, 2);
  await expect.poll(async () => (await camera(page)).radius).toBeLessThan(initial.radius - 3);
  expect((await camera(page)).beta).toBeLessThan(initial.beta - .15);
  const before = await position();
  await page.keyboard.down("w");
  await expect.poll(async () => (await position()).x).toBeLessThan(before.x - .45);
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
    await expect.poll(() => inputs.at(-1)?.x).toBeLessThan(-.98);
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
