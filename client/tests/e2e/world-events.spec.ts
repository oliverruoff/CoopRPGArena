import { expect, test, type Page } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

async function observeEffects(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("sunfall-settings", JSON.stringify({ music: 0, effects: 70, voice: 0, adaptive: false }));
    const clips = new WeakMap<object, string>();
    const played: string[] = [];
    Object.assign(window, { played });
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function() {
      const bytes = await read.call(this);
      if (this.url.includes("/audio/fx-")) clips.set(bytes, this.url.split("/").pop()!);
      return bytes;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const buffer = await decode.call(this, data, ...args);
      const name = clips.get(data);
      if (name) clips.set(buffer, name);
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const name = this.buffer && clips.get(this.buffer);
      if (name) played.push(name);
      return start.apply(this, args);
    };
  });
}

function rendered(page: Page, name: string) {
  return page.getByTestId("arena").evaluate((canvas, id) => {
    const scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
    const mesh = scene.getMeshByName(id);
    return !!mesh?.isEnabled() && mesh.isReady(true) && mesh.getTotalVertices() > 0;
  }, name);
}

test("changing terrain and airborne boss stay playable across desktop and phone", async ({page, browser, request}) => {
  test.setTimeout(75_000);
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  async function debug(action: string, payload = {}) {
    const response = await request.post(api + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  }
  const state = async () => (await request.get(api + "state")).json();
  await debug("reset_match");
  const phone = await browser.newPage({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}});
  const clients = [page, phone];
  const errors: string[] = [];
  try {
    await observeEffects(page);
    await Promise.all(clients.map(async p => {
      p.on("pageerror", e => errors.push(e.message));
      p.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
      await p.goto("/?q=low");
      await p.getByTestId(p === page ? "class-mage" : "class-priest").click();
      await p.locator("#quickBlessings").click();
    }));
    await Promise.all(clients.map(async p => {
      await p.getByTestId("ready-button").click();
      await expect(p.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
    }));
    const initial = await state();
    // Both clients start on the low preset. Switch only the desktop
    // scenery on and leave it enabled through the split and restoration.
    await page.locator("#hud .settingsButton").click();
    const details = page.locator("#setting-world");
    await expect(details).not.toBeChecked();
    for (const enabled of [true, false, true]) {
      await details.setChecked(enabled);
      await expect.poll(() => rendered(page, "sanctum-air")).toBe(enabled);
      expect(await rendered(phone, "sanctum-air")).toBe(false);
    }
    await page.getByLabel("Close settings").click();
    for (const [waveNumber, name, mesh, cue] of [
      [2, "High tide", "floodplain", "flood"],
      [8, "Cinder peaks", "volcanic-craters", "caldera"],
      [12, "The Sundering", "sundering-slabs", "sundering"],
      [13, "Earthsplit", "rift-crust", "rift"],
      [17, "Frost gates", "glacier-crystals", "glacier"],
      [18, "Elderwood", "grove-moss", "grove"],
      [7, "Veyra", "skyfire-dragon", "skyfire"],
    ] as const) {
      for (const playerId of Object.keys(initial.players)) await debug("set_player_hp", {playerId, hp: 10000});
      await debug("force_wave_start", {waveNumber});
      await Promise.all(clients.map(async p => {
        await expect(p.locator("#waveIntro")).toContainText(name);
        await expect.poll(() => rendered(p, mesh)).toBe(true);
        if (waveNumber === 12) expect(await rendered(p, "arena-floor")).toBe(false);
      }));
      await expect.poll(() => page.evaluate(() => (window as typeof window & {played: string[]}).played))
        .toContain("fx-" + cue + ".mp3");
      if (waveNumber === 2) {
        await expect.poll(() => rendered(phone, "flood-wakes")).toBe(true);
        await expect.poll(async () => (await state()).wave.event.value).toBeGreaterThan(2);
        const {players, enemies, wave} = await state();
        const {angle, value} = wave.event;
        for (const {position} of Object.values<{position: {x:number; z:number}}>({...players, ...enemies})) {
          expect(position.x * Math.cos(angle) + position.z * Math.sin(angle)).toBeGreaterThan(value + .45);
        }
      }
      if (waveNumber === 13) {
        await expect.poll(() => rendered(phone, "rift-vents")).toBe(true);
        await expect.poll(async () => (await state()).wave.event.batch).toBe(1);
        await expect.poll(() => page.evaluate(() => (window as typeof window & {played: string[]}).played))
          .toContain("fx-emergence.mp3");
      }
      if (waveNumber === 17 || waveNumber === 18) {
        await expect.poll(async () => (await state()).wave.event.strength).toBe(1);
        await expect(phone.getByTestId("wave-counter")).toBeInViewport();
        expect((await state()).mapObjects).toHaveLength(waveNumber === 17 ? 14 : 9);
      }
      if (waveNumber === 7) {
        await expect.poll(async () => (await state()).wave.event.volleys.length).toBeGreaterThan(1);
        for (const p of clients) {
          await expect(p.getByTestId("skyfire-timer")).toHaveText(/0:5\d/);
          expect(await rendered(p, "skyfire-bolts")).toBe(true);
        }
        const players = (await state()).players;
        await page.keyboard.down("d");
        await phone.locator("#moveStick").evaluate(stick => {
          const box = stick.getBoundingClientRect();
          stick.dispatchEvent(new PointerEvent("pointerdown", {
            pointerId: 21, pointerType: "touch", isPrimary: true, bubbles: true,
            clientX: box.left + box.width / 2, clientY: box.top + 6,
          }));
        });
        await expect.poll(async () => {
          const after = (await state()).players;
          return Object.keys(players).every(id => {
            const axis = players[id].classId === "mage" ? "x" : "z";
            return after[id].position[axis] > players[id].position[axis] + .5;
          });
        }).toBe(true);
        await page.keyboard.up("d");
        await phone.locator("#moveStick").dispatchEvent("pointerup", {pointerId: 21, pointerType: "touch"});
        await phone.setViewportSize({width: 844, height: 390});
        await expect(phone.getByTestId("skyfire-timer")).toBeInViewport();
      }
      await debug("force_wave_complete");
      await Promise.all(clients.map(async p => {
        await expect(p.getByTestId("wave-counter")).toContainText("cleared");
        await expect.poll(() => rendered(p, mesh)).toBe(false);
        await expect.poll(() => rendered(p, "arena-floor")).toBe(true);
      }));
      expect((await state()).mapObjects).toEqual(initial.mapObjects);
    }
    await debug("force_wave_start", {waveNumber: 5});
    await expect(phone.locator("#bossFrame")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});
