import { expect, test, type Locator } from "@playwright/test";

const api = "http://127.0.0.1:8000/debug";
type Finger = { id: number; x: number; y: number };

async function finger(control: Locator, id: number): Promise<Finger> {
  const box = (await control.boundingBox())!;
  return { id, x: box.x + box.width/2, y: box.y + box.height/2 };
}

test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test("one thumb holds the stick while other fingers cast, jump and aim exactly once", async ({ page, request, browserName }) => {
  test.skip(browserName !== "chromium", "Independent touch contacts use Chromium's input driver");
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", ...touchPoints: Finger[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints });
  const debug = (action: string, payload = {}) => request.post(api+"/action", {data: {action, payload}});
  const state = async () => (await request.get(api+"/state")).json();
  const events: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("websocket", ws => ws.on("framesent", ({payload}) => {
    const message = JSON.parse(String(payload));
    if (message.type !== "input") events.push(message.type);
  }));

  await debug("reset_match");
  await page.goto("/");
  await page.getByTestId("class-hunter").tap();
  await page.locator("#quickBlessings").tap();
  await page.getByTestId("ready-button").tap();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 14000});
  const initial = await state();
  const playerId = Object.keys(initial.players)[0];
  const start = initial.players[playerId].position;
  await debug("give_xp", { playerId, amount: 300 });
  // Only instant shots can fire on the move. Keep Power Shot in slot one for the final tap.
  await debug("choose_upgrade", { playerId, upgradeId: "learn:hunter_quick_shot" });
  await debug("choose_upgrade", { playerId, upgradeId: "learn:hunter_arrow_barrage" });
  await debug("spawn_enemy", { type: "brute", position: { x: start.x - 3, z: start.z + 2 } });
  await expect(page.getByTestId("ability-slot-3")).toContainText("Arrow Barrage");

  const stick = await finger(page.getByTestId("move-stick"), 1);
  stick.x -= 27;
  const shot = await finger(page.getByTestId("ability-slot-2"), 2);
  const jump = await finger(page.getByTestId("jump-button"), 3);
  const barrage = await finger(page.getByTestId("ability-slot-3"), 4);
  events.length = 0;
  await touch("touchStart", stick);
  await expect.poll(async () => (await state()).players[playerId].position.x).toBeLessThan(start.x-.1);

  // The shot must start on contact, before either finger is lifted.
  await touch("touchStart", stick, shot);
  await expect.poll(() => events.slice()).toEqual(["cast_ability"]);
  await touch("touchStart", stick, shot, jump);
  await expect.poll(() => events.slice()).toEqual(["cast_ability", "jump"]);
  const slide = { ...shot, x: barrage.x, y: barrage.y };
  await touch("touchMove", stick, slide, jump);
  await touch("touchEnd", jump);
  await expect.poll(async () => (await state()).events.some((e: { type: string; abilityId: string }) =>
    e.type === "cast_complete" && e.abilityId === "hunter_quick_shot")).toBe(true);
  await touch("touchEnd", slide);
  await expect(page.getByTestId("ability-slot-3")).toContainText("Arrow Barrage");
  await expect(page.getByTestId("ability-slot-3")).not.toHaveClass(/onCooldown/);
  await expect(page.locator("#target")).not.toHaveClass(/aiming/);

  // Three contacts again. The release on the arena owns the placement, even
  // with the spell button and stick still held down.
  await touch("touchStart", stick, barrage);
  await expect(page.locator("#target")).toHaveClass(/aiming/);
  const aim = { id: 5, x: 208, y: 430 };
  await touch("touchStart", stick, barrage, aim);
  aim.x = 195;
  aim.y = 410;
  await touch("touchMove", stick, barrage, aim);
  await expect(page.getByTestId("arena")).toHaveAttribute("data-aim", "ready");
  await touch("touchEnd", aim);
  await expect.poll(async () => (await state()).groundEffects.some((e: { type: string }) => e.type === "volley")).toBe(true);
  await touch("touchEnd", barrage);
  await expect(page.locator("#target")).not.toHaveClass(/aiming/);
  expect((await state()).players[playerId].position.x).toBeLessThan(start.x-1);
  await touch("touchCancel");
  await expect(page.locator("#moveStickKnob")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  await expect(page.locator("#hud .held")).toHaveCount(0);
  expect(events).toEqual(["cast_ability", "jump", "cast_ability"]);

  // A primary tap may also produce a compatibility click after pointerup.
  await page.getByTestId("ability-slot-1").tap();
  await expect.poll(() => events.slice()).toEqual(["cast_ability", "jump", "cast_ability", "cast_ability"]);
  await expect(page.getByTestId("ability-slot-1")).not.toHaveClass(/held/);
  expect(errors).toEqual([]);
});
