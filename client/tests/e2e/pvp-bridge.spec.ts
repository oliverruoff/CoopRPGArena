import { expect, test } from "@playwright/test";

test("Blade Gorge keeps a local sight window on the fighter while the bridge stays solid", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error" && /shader|compile effect/i.test(m.text())) errors.push(m.text());
  });
  const api = "http://127.0.0.1:8000/debug/pvp";
  async function action(action: string, payload: Record<string, unknown> = {}) {
    const response = await request.post(api + "/action", { data: { action, payload } });
    expect(response.ok()).toBe(true);
  }
  await action("reset_match");
  await page.goto("/pvp");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-blade_ridge").click();
  await page.getByTestId("pvp-add-bot").click();
  await page.getByTestId("add-warrior").click();
  await page.getByTestId("bots-done").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
  await action("start_match");
  await expect(page.locator("#hud")).toBeVisible();
  const state = await (await request.get(api + "/state")).json();
  const playerId = Object.values<any>(state.players).find((p) => !p.isBot).id;
  const foeId = Object.values<any>(state.players).find((p) => p.isBot).id;
  const inspect = () =>
    page.evaluate((id) => {
      const scene = (document.querySelector("#renderCanvas") as any).scene;
      const player = scene.getTransformNodeByName(id);
      const deck = scene.getMeshByName("high-bridge");
      const ramps = scene.meshes.filter((m: any) => m.name.startsWith("center-ramp-"));
      return {
        tracking: !!player && [deck, ...ramps].every((m: any) => {
          const center = m.material._vectors3.fighter;
          return m.isReady() && center && Math.hypot(center.x - player.position.x,
            center.y - player.position.y - 1.2, center.z - player.position.z) < .01;
        }),
        solid:
          ramps.length === 4 &&
          [deck, ...ramps].every(
            (m: any) =>
              m.isEnabled() &&
              m.isVisible &&
              m.visibility === 1 &&
              m.material.alpha === 1 &&
              !m.isPickable &&
              Math.abs(m.getBoundingInfo().boundingBox.maximumWorld.y - 5) < 0.001,
          ),
        highlighted: player?.metadata.coverMeshes.every((m: any) => m.renderOutline && m.renderingGroupId > 0),
        x: player?.position.x,
        y: player?.position.y,
        z: player?.position.z,
      };
    }, playerId);

  // The deck blocks casts from above. Its depth still occludes the model
  // from that camera angle, without disabling the fighter or painting it over the deck.
  await action("place_player", { playerId, x: 0, y: 5, z: 0 });
  await action("place_player", { playerId: foeId, x: 0, y: 0, z: 0 });
  await expect.poll(() => page.evaluate(id => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    const foe = scene.getTransformNodeByName(id);
    return foe?.isEnabled() && foe.position.y < 1 && Math.abs(foe.position.x) < 4 &&
      foe.metadata.coverMeshes.every((m: any) => m.renderingGroupId === 0 && !m.renderOutline);
  }, foeId)).toBe(true);
  await expect(page.getByTestId("enemy-hp-bar").first()).toBeVisible();
  await action("place_player", { playerId, x: 0, y: 0, z: 3 });
  await expect.poll(async () => (await inspect()).x).toBeCloseTo(0, 1);
  await expect.poll(async () => (await inspect()).z).toBeCloseTo(3, 1);
  await expect.poll(inspect).toMatchObject({ solid: true, highlighted: true, tracking: true });
  await page.keyboard.down("KeyD");
  try {
    await expect
      .poll(async () => {
        const { x, z } = await inspect();
        return Math.hypot(x, z - 3);
      })
      .toBeGreaterThan(0.45);
  } finally {
    await page.keyboard.up("KeyD");
  }
  await action("place_player", { playerId, x: -7, y: 2.5, z: -7 });
  await expect.poll(async () => (await inspect()).y).toBeCloseTo(2.5, 1);
  await expect.poll(inspect).toMatchObject({ solid: true, tracking: true });
  await action("place_player", { playerId, x: 0, y: 5, z: 0 });
  await expect.poll(async () => (await inspect()).y).toBeCloseTo(5, 1);
  await expect.poll(inspect).toMatchObject({ solid: true, highlighted: false, tracking: true });
  expect(errors).toEqual([]);
});
