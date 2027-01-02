import { expect, test, type Page, type APIRequestContext } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import {
  arrival, bowShot, charging, classSounds, GroundMix, groundSample, locateStrike, magicBolt,
  release, strikeLayers, windup,
} from "../../src/combat-audio";
import { techniques } from "../../src/techniques";

test("each class attack has an audible release and every enemy ground effect has a recording", () => {
  const hazards = JSON.parse(readFileSync(new URL("../../../server/app/game_data/enemy_attacks.json", import.meta.url), "utf8"));
  const names = new Set(["draw", "release", "warbow", ...Object.values(magicBolt), ...Object.values(classSounds).flat()]);
  for (const [id, skill] of Object.entries(techniques)) {
    if (!bowShot.test(id)) expect(release[id]?.length, id).toBeGreaterThan(0);
    const lead = windup(id, skill, false);
    if (lead) names.add(lead[0]);
    names.add(charging(id)[0]);
  }
  for (const [id, spell] of Object.entries<{ school: string }>(hazards)) {
    names.add(groundSample(id, spell.school));
    names.add(charging(id)[0]);
  }
  for (const layers of [...Object.values(release), ...Object.values(arrival)]) {
    expect(layers.length).toBeLessThanOrEqual(2);
    for (const [name, gain, rate = 1, delay = 0] of layers) {
      names.add(name);
      expect(gain > 0 && gain <= 1 && rate > 0 && delay >= 0, name).toBe(true);
    }
  }
  for (const name of names) {
    expect(statSync(new URL("../../public/audio/fx-" + name + ".mp3", import.meta.url)).size, name).toBeGreaterThan(1024);
  }
  expect(windup("warrior_auto", techniques.warrior_auto, false)?.[0]).toBe("heavy");
  expect(windup("warrior_auto", techniques.warrior_auto, true)?.[0]).toBe("slash");
  expect(windup("rogue_kidney_shot", techniques.rogue_kidney_shot, false)?.[0]).toBe("thrust");
});

test("one flash and one distance-delayed thunderclap follow the nearest point of each storm cell", () => {
  const listener = {x: 0, z: 0};
  const mix = new GroundMix();
  for (const z of [-17, 7, -13, -20]) mix.collect({abilityId:"arena_tempest", x: 0, z}, listener, 0);
  const hits: ReturnType<typeof locateStrike>[] = [];
  mix.flush(hit => hits.push(hit));
  mix.flush(hit => hits.push(hit));
  expect(hits.length).toBe(1);
  expect(hits[0].distance).toBe(7);
  const layers: {name: string, delay: number, pan: number}[] = [];
  strikeLayers(hits[0], (name, _, __, delay, pan) => layers.push({name, delay, pan}));
  expect(layers.map(l => l.name)).toEqual(["arc", "thunder"]);
  expect(layers[0].delay).toBe(0);
  expect(layers[1].delay).toBeCloseTo(.02 + 7 / 343);
  expect(layers[1].pan).toBeGreaterThan(0);
  const line = locateStrike({abilityId:"boss_tempest", fromX:-32, fromZ:7, x:32, z:7}, listener, Math.PI);
  expect(line.distance).toBe(7);
  expect(line.pan).toBeLessThan(0);
  expect(groundSample("boss_fork")).toBe("thunder");
  expect(groundSample("enemy_ice_ring", "frost")).toBe("icebreak");
  expect(groundSample("boss_crash", "frost")).toBe("arena-tide");
});

async function enterArena(page: Page, request: APIRequestContext) {
  // Observe the sound that actually reached the Web Audio source node.
  await page.addInitScript(() => {
    localStorage.setItem("sunfall-settings", JSON.stringify({ music: 0, effects: 80, voice: 0 }));
    const names = new WeakMap<object, string>();
    const events: {name:string, at:number}[] = [];
    Object.assign(window, { cueTrace: events });
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function() {
      const bytes = await read.call(this);
      const name = this.url.match(/\/audio\/fx-([\w-]+)\.mp3/)?.[1];
      if (name) names.set(bytes, name);
      return bytes;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const buffer = await decode.call(this, data, ...args);
      const name = names.get(data);
      if (name) names.set(buffer, name);
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const name = this.buffer && names.get(this.buffer);
      if (name) events.push({name, at: args[0] ?? this.context.currentTime});
      return start.apply(this, args);
    };
  });
  const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/";
  const debug = async (action: string, payload = {}) =>
    (await request.post(api + "action", {data: {action, payload}})).json();
  const heard = () => page.evaluate(() => (window as typeof window & { cueTrace: {name:string, at:number}[] }).cueTrace);
  await debug("reset_match");
  await page.goto("/?q=low");
  await page.getByTestId("class-mage").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout: 16_000});
  const {players} = await (await request.get(api + "state")).json();
  const playerId = Object.keys(players)[0], {x, z} = players[playerId].position;
  return { playerId, players, x, z, heard, debug };
}

test("the mage ignites a projectile on arrival and forms ice before it shatters", async ({page, request}) => {
  const { playerId, players, x, z, heard, debug } = await enterArena(page, request);
  await debug("give_xp", {playerId, amount: players[playerId].xpToNextLevel});
  await debug("choose_upgrade", {playerId, upgradeId: "learn:mage_frost_nova"});
  await debug("set_player_hp", {playerId, hp: 10000});
  const {enemyId} = await debug("spawn_enemy", {type:"brute", position:{x:x + 4,z}});
  await debug("set_enemy_target", {playerId, targetId: enemyId});
  await debug("cast_ability", {playerId, slot: 1});
  await expect.poll(async () => (await heard()).map(c => c.name)).toContain("ignite");
  const fire = (await heard()).filter(({name}) => ["ember", "fireball", "ignite"].includes(name));
  expect(fire.slice(0, 3).map(c => c.name)).toEqual(["ember", "fireball", "ignite"]);
  expect(fire[2].at - fire[1].at).toBeGreaterThan(.21);
  await debug("cast_ability", {playerId, slot: 2});
  await expect.poll(async () => (await heard()).map(c => c.name)).toContain("icebreak");
  const ice = (await heard()).filter(({name}) => ["freeze", "icebreak"].includes(name));
  expect(ice[0].name).toBe("freeze");
  expect(ice.at(-1)!.at).toBeGreaterThan(ice[0].at);
});

test.describe("touch combat mix", () => {
  test.use({hasTouch: true, isMobile: true, viewport: {width: 844, height: 390}});

  test("four simultaneous lightning strikes make a single thunderclap even in a horde", async ({page, request}) => {
    const {playerId, debug, heard} = await enterArena(page, request);
    await debug("set_player_hp", {playerId, hp: 10000});
    await debug("force_wave_start", {waveNumber: 11});
    await expect(page.getByTestId("wave-counter")).toContainText("Wave 11");
    const storm = async () => (await heard()).filter(({name}) => ["arc", "thunder", "arena-tempest"].includes(name));
    await expect.poll(async () => (await storm()).length, {timeout: 16_000}).toBeGreaterThanOrEqual(2);
    const trace = await storm();
    expect(trace.map(c => c.name)).toEqual(["arc", "thunder"]);
    expect(trace[1].at - trace[0].at).toBeGreaterThan(0);
    expect(trace[1].at - trace[0].at).toBeLessThan(.18);
  });
});
