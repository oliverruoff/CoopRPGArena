import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { arenaCalls, calls, healthCalls, KillCallouts, transitions } from "../../src/announcer";

test("a bot-heavy streak shares one cooldown across all killers and ranks", () => {
  const streaks = new KillCallouts();
  expect(streaks.accept(true, 100)).toBe(true);
  for (let t = 100; t < 15100; t += 250) expect(streaks.accept(false, t)).toBe(false);
  expect(streaks.accept(false, 15100)).toBe(true);
  expect(streaks.accept(false, 30099)).toBe(false);
  streaks.reset();
  expect(streaks.accept(false, 30100)).toBe(true);
});

const fight = {
  matchState: "running",
  wave: {number: 1, state: "active"},
  players: { a: {dead: false}, b: {dead: false}, viewer: {spectator: true, dead: false} },
  enemies: {goblin: {boss: false}},
};

test("announcer reacts only to live transitions and distinguishes an in-combat rescue from a wave reset", () => {
  const fallen = {...fight, players: {...fight.players, b: {dead: true}}};
  const two = {...fight, wave: {number: 2, state: "active"}};
  const three = {...fight, wave: {number: 3, state: "active"}};
  const clear = {...fight, wave: {...fight.wave, state: "break"}};
  expect(transitions(null, fallen)).toEqual([]);
  expect(transitions(fight, fight)).toEqual([]);
  expect(transitions(fight, fallen)).toEqual(["down", "last"]);
  expect(transitions(fallen, fallen)).toEqual([]);
  expect(transitions(fallen, fight)).toEqual(["revived"]);
  expect(transitions(fallen, two)).toEqual(["wave"]);
  expect(transitions(fight, clear)).toEqual(["clear"]);
  expect(transitions(two, three)).toEqual(["incoming"]);
  expect(transitions(three, {...three, wave:{...three.wave, state:"break"}})).toEqual(["clear"]);
  expect(transitions(fallen, {...fallen, matchState: "defeat"})).toEqual(["defeat"]);
  const boss = {...fight, wave:{number: 5, state:"active", boss:true}, enemies: {leader:{boss: true, phase:1}}};
  const enraged = {...boss, enemies:{leader:{boss:true, phase:2}}};
  expect(transitions(clear, boss)).toEqual(["boss"]);
  expect(transitions(boss, enraged)).toEqual(["rally"]);
  expect(transitions(enraged, {...boss, enemies:{}})).toEqual(["slain"]);
});

test("survival calls follow the countdown and skip stale warnings on reconnect", () => {
  const timed = (survivalRemaining: number) => ({
    ...fight, wave: {number: 4, state: "active", survivalRemaining},
  });
  const clear = {...fight, wave: {number: 4, state: "break"}};
  expect(transitions(fight, timed(120))).toEqual(["survival"]);
  expect(transitions(null, timed(50))).toEqual([]);
  expect(transitions(timed(11), timed(10))).toEqual(["hold"]);
  expect(transitions(timed(10), timed(10))).toEqual([]);
  expect(transitions(timed(11), timed(7))).toEqual([]);
  expect(transitions(timed(1), timed(0))).toEqual(["sealed"]);
  expect(transitions(timed(0), timed(0))).toEqual([]);
  expect(transitions(timed(0), clear)).toEqual(["clear"]);
  expect(transitions(timed(1), clear)).toEqual(["clear"]);
});

const api = "http://127.0.0.1:8000/debug";
type AudioTrace = {
  decoded: string[];
  played: { name: string; at: number; end: number }[];
  finished: string[];
  countdown: string[];
};

async function observeClips(page: Page) {
  // Observe actual buffers from the browser's decoder, leaving the audio pipeline intact.
  await page.addInitScript(() => {
    const urls = new WeakMap<object, string>();
    const trace: AudioTrace = { decoded: [], played: [], finished: [], countdown: [] };
    Object.assign(window, { voiceTrace: trace });
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function() {
      const buffer = await read.call(this);
      if (this.url.includes("/audio/announcer/")) urls.set(buffer, this.url.split("/").pop()!.split(".")[0]);
      return buffer;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const name = urls.get(data);
      const buffer = await decode.call(this, data, ...args);
      if (name) { trace.decoded.push(name); urls.set(buffer, name); }
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      const name = this.buffer && urls.get(this.buffer);
      const at = args[0] ?? this.context.currentTime;
      // The whoosh uses a short slice of the one-second procedural noise buffer.
      if (this.buffer?.duration === 1 && args[2] != null && !this.loop) {
        const beat = document.querySelector("#arenaCountdown b") ?? document.querySelector("#pvpCountdown b");
        if (beat) trace.countdown.push(beat.textContent!);
      }
      if (name) {
        trace.played.push({ name, at, end: at + this.buffer!.duration });
        this.addEventListener("ended", () => trace.finished.push(name), { once: true });
      }
      return start.apply(this, args);
    };
  });
  return () => page.evaluate(() => (window as typeof window & { voiceTrace: AudioTrace }).voiceTrace);
}

test("PvP centers both countdowns, sweeps once per digit and calls Fight at gate lift", async ({page, request}) => {
  await request.post(api + "/pvp/action", {data: {action: "reset_match"}});
  const trace = await observeClips(page);
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("/pvp");
  await page.getByTestId("pvp-choose-arena").click();
  await page.getByTestId("pvp-arena-blade_ridge").click();
  await page.getByTestId("pvp-add-bot").click();
  await page.getByTestId("add-warrior").click();
  await page.getByTestId("bots-done").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect.poll(async () => (await trace()).decoded).toContain("pvp-fight");
  await page.getByTestId("pvp-ready").click();
  for (const id of ["pvp-countdown", "arena-countdown"]) {
    const digit = page.getByTestId(id).locator("b");
    await expect(digit).toHaveText(/^\d$/, {timeout: 10000});
    expect(await digit.evaluate(node => {
      const {x, y, width, height} = node.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(node).fontSize);
      return Math.abs(x + width / 2 - innerWidth / 2) < 2 && Math.abs(y + height / 2 - innerHeight / 2) < 2
        && size > innerHeight / 4 && height > size;
    })).toBe(true);
  }
  await expect.poll(async () => (await trace()).finished, {timeout: 14000}).toContain("pvp-fight");
  const heard = await trace();
  expect(heard.countdown).toEqual(["3", "2", "1", "8", "7", "6", "5", "4", "3", "2", "1"]);
  expect(heard.played.map(clip => clip.name)).toEqual(["pvp-fight"]);
  await expect(page.getByTestId("arena-countdown")).toBeEmpty();
});

async function startRun(page: Page, request: APIRequestContext, classId: string) {
  const debug = async (action: string, payload = {}) => {
    const response = await request.post(api + "/action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  await debug("reset_match");
  const trace = await observeClips(page);
  const heard = async () => (await trace()).played.map(clip => clip.name);
  await page.goto("/");
  await page.getByTestId("class-" + classId).click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1", {timeout:14000});
  await expect.poll(heard).toEqual(["start"]);
  await expect.poll(async () => (await trace()).decoded.sort()).toEqual([...calls, ...arenaCalls, ...healthCalls(classId)].sort());
  return { debug, trace, heard };
}

test("real PvE clips decode, play in sequence and respect mute and the PvP boundary", async ({ page, request }) => {
  const { debug, trace, heard } = await startRun(page, request, "hunter");
  await debug("force_wave_start", {waveNumber:5});
  await expect.poll(heard).toEqual(["start","boss"]);
  const state = await (await request.get(api + "/state")).json();
  const enemyId = Object.keys(state.enemies).find(id => state.enemies[id].boss);
  await debug("kill_enemy", {enemyId});
  await expect.poll(heard).toEqual(["start","boss","slain"]);
  const sequence = (await trace()).played;
  for (let i=1; i<sequence.length; i++) expect(sequence[i].at).toBeGreaterThan(sequence[i-1].end);
  await page.locator("#hud .settingsButton").click();
  await page.locator("#setting-voice").focus();
  await page.keyboard.press("Home");
  await expect(page.locator("#setting-voice")).toHaveValue("0");
  await page.keyboard.press("Escape");
  await debug("force_wave_start", {waveNumber:6});
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 6");
  await page.waitForTimeout(360);
  expect(await heard()).toEqual(["start","boss","slain"]);
  await page.reload();
  await expect(page.locator("#setting-voice")).toHaveValue("0");
  await page.goto("/pvp");
  await expect(page.locator("#gameSettings")).toBeAttached();
  await expect(page.locator("#setting-voice")).toHaveValue("0");
});

test("the spoken survival intro and mobile timer stay active while the next group approaches", async ({ page, request }) => {
  const {debug, heard} = await startRun(page, request, "warrior");
  await page.setViewportSize({width: 320, height: 568});
  await debug("force_wave_start", {waveNumber: 4});
  const timer = page.getByTestId("survival-timer");
  await expect(page.locator("#waveIntro")).toContainText("Hold the line");
  await expect(timer).toHaveText(/^(2:00|1:5\d)$/);
  const wave = page.getByTestId("wave-counter");
  expect(await wave.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect.poll(heard).toContain("survival");
  const state = await (await request.get(api + "/state")).json();
  for (const enemyId of Object.keys(state.enemies)) await debug("kill_enemy", {enemyId});
  await expect(wave).toContainText("0 foes");
  await expect(page.locator("#nextWave")).toBeHidden();
  await expect(wave).toContainText("2 foes", {timeout: 12500});
  await expect.poll(() => page.evaluate(() => {
    const scene = (document.querySelector("#renderCanvas") as any).scene;
    return scene.transformNodes.filter((node: any) => node.metadata?.fallen).length;
  })).toBe(0);
  expect((await heard()).filter(name => name === "survival")).toHaveLength(1);
  await debug("force_wave_start", {waveNumber: 5});
  await expect(timer).toHaveCount(0);
});

test("PvE calls a critical paladin and the recovery once, even through a second health dip", async ({ page, request }) => {
  const { debug, trace, heard: allCalls } = await startRun(page, request, "paladin");
  // A nearby auto-attack kill can add an independent first-blood announcement.
  const heard = async () => (await allCalls()).filter(name => !name.startsWith("pvp-"));
  const state = await (await request.get(api + "/state")).json();
  const playerId = Object.keys(state.players)[0];
  const { hp, maxHealth } = state.players[playerId];
  expect(hp / maxHealth).toBeGreaterThan(.3);
  const setHp = (hp: number) => debug("set_player_hp", {playerId, hp});
  const sequence = ["start", "paladin-low", "paladin-safe"];

  await setHp(5);
  await expect.poll(heard).toEqual(sequence.slice(0, 2));
  const warnedAt = Date.now();
  await setHp(maxHealth);
  // Keep the idle player alive through the voice cooldown. A defeat during
  // this wait ends the health announcements before the second dip.
  const {x, z} = state.players[playerId].position;
  await debug("spawn_pickup", {kind: "aegis", x, z});
  await expect.poll(heard, { timeout: 5500 }).toEqual(sequence);
  const [start, low, safe] = (await trace()).played;
  expect(low.at).toBeGreaterThan(start.end);
  expect(safe.at).toBeGreaterThan(low.end);
  expect(safe.at - low.at).toBeGreaterThan(3);

  // Wait for a free voice channel so its queue cannot mask a duplicate.
  await expect.poll(async () => (await trace()).finished).toContain("paladin-safe");
  // Test the class's 20 s cooldown independently of the global 8 s guard.
  await page.waitForTimeout(Math.max(0, 8300 - (Date.now() - warnedAt)));
  // Divine Shield keeps a stray goblin from killing the hero during the second dip.
  await debug("give_xp", { playerId, amount: 120 });
  await debug("choose_upgrade", { playerId, upgradeId: "learn:paladin_divine_shield" });
  await debug("cast_ability", { playerId, slot: 2 });
  await setHp(5);
  await expect(page.getByTestId("hp-label")).toHaveText(/^HP 5\//);
  await page.waitForTimeout(850);
  expect(await heard()).toEqual(sequence);
  await setHp(maxHealth);
  await expect(page.getByTestId("hp-label")).toContainText(`HP ${Math.round(maxHealth)}/`);
  // Give even a wrongly queued recovery time to play after a suppressed warning.
  await page.waitForTimeout(3500);
  expect(await heard()).toEqual(sequence);
});
