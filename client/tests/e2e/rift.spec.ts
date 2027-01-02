import { expect, test, type Page } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

type Line = { name: string; at: number; end: number; finished: boolean };

async function listen(page: Page) {
  // Follow each real response through decoding and playback on the voice channel.
  await page.addInitScript(() => {
    localStorage.setItem("sunfall-settings", JSON.stringify({ music: 0, effects: 0, voice: 85 }));
    const clips = new WeakMap<object, string>();
    const lines: Line[] = [];
    Object.assign(window, { lines });
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function() {
      const bytes = await read.call(this);
      const name = this.url.match(/\/audio\/announcer\/([\w-]+)\.mp3$/)?.[1];
      if (name) clips.set(bytes, name);
      return bytes;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const name = clips.get(data);
      const buffer = await decode.call(this, data, ...args);
      if (name) clips.set(buffer, name);
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const name = this.buffer && clips.get(this.buffer);
      if (name) {
        const at = args[0] ?? this.context.currentTime;
        const line = { name, at, end: at + this.buffer!.duration, finished: false };
        lines.push(line);
        this.addEventListener("ended", () => { line.finished = true; }, { once: true });
      }
      return start.apply(this, args);
    };
  });
  return () => page.evaluate(() => (window as typeof window & { lines: Line[] }).lines);
}

test("the rift releases elemental pairs and the announcer reacts to changing layouts", async ({page, request}) => {
  test.setTimeout(55_000);
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const debug = async (action: string, payload = {}) => {
    expect((await request.post(api + "action", {data: {action, payload}})).ok()).toBe(true);
  };
  await debug("reset_match");
  const trace = await listen(page);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });

  // Use the authoritative clock in each frame so renderer stalls do not change spawn timing.
  type Spawn = {type: string; position: {x: number; z: number}};
  const spawns = new Map<string, Spawn & {at: number}>();
  page.on("websocket", socket => {
    if (new URL(socket.url()).pathname !== "/ws") return;
    socket.on("framereceived", ({payload}) => {
      const {wave, enemies} = JSON.parse(String(payload));
      if (wave?.event?.kind !== "rift") return;
      for (const [id, {type, position}] of Object.entries<Spawn>(enemies)) {
        if (type.endsWith("_elemental") && !spawns.has(id)) spawns.set(id, {type, position, at: wave.event.elapsed});
      }
    });
  });
  await page.goto("/?q=low");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const initial = await (await request.get(api + "state")).json();
  const playerId = Object.keys(initial.players)[0];
  const rendered = (name: string) => page.getByTestId("arena").evaluate((canvas, id) => {
    const scene = (canvas as HTMLCanvasElement & {scene: Scene}).scene;
    const mesh = scene.getMeshByName(id);
    return !!mesh?.isEnabled() && mesh.isReady(true) && mesh.getTotalVertices() > 0;
  }, name);
  const calls = ["rift", "elementals", "glacier", "grove"];
  for (const [waveNumber, mesh, cue] of [
    [13, "rift-crust", "rift"], [17, "glacier-crystals", "glacier"], [18, "grove-moss", "grove"],
  ] as const) {
    await debug("set_player_hp", {playerId, hp: 10_000});
    await debug("force_wave_start", {waveNumber});
    await expect.poll(() => rendered(mesh)).toBe(true);
    await expect.poll(async () => (await trace()).some(line => line.name === cue && line.finished),
      {timeout: 8500}).toBe(true);
    if (waveNumber === 13) {
      for (const time of [3.2, 8, 13]) {
        await expect.poll(() => Array.from(spawns.values())
          .filter(s => s.at >= time && s.at < time + 2).map(s => s.type), {timeout: 7500})
          .toEqual(expect.arrayContaining(["fire_elemental", "earth_elemental"]));
      }
      expect(spawns.size).toBe(6);
      for (const [id, spawn] of spawns) {
        const rig = spawn.type === "fire_elemental" ? "inferno" : "geode";
        expect(spawn.position).toEqual({x: 0, z: rig === "inferno" ? 8 : -8});
        if (spawn.at >= 13) await expect.poll(() => rendered(id + "-" + rig + "-shell")).toBe(true);
      }
    }
    await debug("force_wave_complete");
    await expect.poll(() => rendered(mesh)).toBe(false);
  }
  const lines = await trace();
  const announcements = lines.filter(line => calls.includes(line.name));
  expect(announcements.map(line => line.name)).toEqual(calls);
  expect(announcements.every(line => line.finished)).toBe(true);
  for (let i=1; i<lines.length; i++) expect(lines[i].at).toBeGreaterThanOrEqual(lines[i-1].end);
  expect(errors).toEqual([]);
});
