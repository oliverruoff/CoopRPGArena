import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug";
type Mix = { name: string; level: number }[];

async function observeMusic(page: Page, music = 48) {
  const requests: string[] = [];
  page.on("request", request => {
    const match = new URL(request.url()).pathname.match(/^\/audio\/(lobby|sunfall|timekeeper|score-[\w-]+)\.mp3$/);
    if (match) requests.push(match[1]);
  });
  await page.addInitScript(volume => {
    localStorage.setItem("sunfall-settings", JSON.stringify({ music: volume, effects: 0, voice: 0 }));
    // Follow each real response through decoding and the loop's crossfade gain.
    const names = new WeakMap<object, string>();
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function() {
      const data = await read.call(this);
      const name = this.url.match(/\/audio\/([\w-]+)\.mp3$/)?.[1];
      if (name) names.set(data, name);
      return data;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function(data, ...args) {
      const name = names.get(data);
      const buffer = await decode.call(this, data, ...args);
      if (name) names.set(buffer, name);
      return buffer;
    };
    const gains = new WeakMap<AudioBufferSourceNode, GainNode>();
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node, args) {
        if (node instanceof AudioBufferSourceNode && args[0] instanceof GainNode) gains.set(node, args[0]);
        return Reflect.apply(connect, node, args);
      },
    });
    const playing = new Map<AudioBufferSourceNode, string>();
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      start.apply(this, args);
      const name = this.buffer && names.get(this.buffer);
      if (name && this.loop) {
        playing.set(this, name);
        this.addEventListener("ended", () => playing.delete(this), { once: true });
      }
    };
    Object.assign(window, {
      scoreMix: () => Array.from(playing, ([source, name]) => ({ name, level: gains.get(source)!.gain.value })),
    });
  }, music);
  const mix = () => page.evaluate(() => (window as typeof window & { scoreMix(): Mix }).scoreMix());
  async function hear(...expected: string[]) {
    await expect.poll(async () => (await mix()).filter(track => track.level > .08).map(track => {
      if (track.name !== "sunfall") return track.name;
      return track.level > .7 ? "battle" : "rest";
    }), { timeout: 10_000 }).toEqual(expected);
  }
  return { requests, hear };
}

function controls(request: APIRequestContext, path = api) {
  return async (action: string, payload = {}) => {
    const response = await request.post(path + "/action", { data: { action, payload } });
    expect(response.ok()).toBe(true);
  };
}

async function waves(page: Page, request: APIRequestContext, volume?: number) {
  const debug = controls(request);
  await debug("reset_match");
  const audio = await observeMusic(page, volume);
  await page.goto("/?q=low");
  const warrior = page.getByTestId("class-warrior");
  await expect(warrior).toBeVisible();
  expect(audio.requests).toEqual([]);
  await warrior.click();
  await page.getByTestId("role-tank").click();
  await page.locator("#quickBlessings").click();
  if (volume !== 0) await audio.hear("lobby");
  expect(audio.requests).toEqual(volume === 0 ? [] : ["lobby"]);
  await page.getByTestId("ready-button").click();
  const counter = page.getByTestId("wave-counter");
  await expect(counter).toContainText("Wave 1", { timeout: 16_000 });
  // The level-one test character must survive decoding and both high-level bosses.
  const { players } = await (await request.get(api + "/state")).json();
  await debug("set_player_hp", { playerId: Object.keys(players)[0], hp: 10_000 });
  async function jump(waveNumber: number) {
    await debug("force_wave_start", { waveNumber });
    await expect(counter).toContainText(`Wave ${waveNumber}`);
  }
  return { ...audio, jump, debug };
}

test("wave music follows each boss, both twin deaths and the quieter wave break", async ({ page, request }) => {
  const { requests, hear, debug, jump } = await waves(page, request);
  await hear("battle");
  expect(requests).toEqual(["lobby", "sunfall"]);
  await jump(5);
  await hear("score-tidecaller");
  expect(requests).toEqual(["lobby", "sunfall", "score-tidecaller"]);
  await jump(15);
  await hear("score-twinBoss");
  const { enemies } = await (await request.get(api + "/state")).json();
  const bosses = Object.values<{ id: string; boss: boolean }>(enemies).filter(e => e.boss);
  expect(bosses).toHaveLength(2);
  await debug("kill_enemy", { enemyId: bosses[0].id });
  await expect(page.getByTestId("twin-boss")).toHaveCount(1);
  await hear("score-twinBoss");
  for (const enemyId of Object.keys(enemies)) {
    if (enemyId !== bosses[0].id) await debug("kill_enemy", { enemyId });
  }
  await hear("rest");
  await jump(2);
  await hear("battle");
  expect(requests).toEqual(["lobby", "sunfall", "score-tidecaller", "score-twinBoss"]);
  await jump(7);
  await hear("score-storm_drake");
  await debug("force_wave_complete");
  await hear("rest");
  await jump(8);
  await hear("battle");
  expect(requests.slice(4)).toEqual(["score-storm_drake"]);
});

test("muted music skips downloads and resumes only the current boss", async ({ page, request }) => {
  const { requests, hear, jump } = await waves(page, request, 0);
  await jump(5);
  await page.locator("#hud .settingsButton").click();
  const volume = page.locator("#setting-music");
  await expect(volume).toHaveValue("0");
  expect(requests).toEqual([]);
  await volume.fill("55");
  await hear("score-tidecaller");
  await volume.fill("0");
  await hear();
  await jump(10);
  await hear();
  expect(requests).toEqual(["score-tidecaller"]);
  await volume.fill("55");
  await hear("score-arena_overlord");
  expect(requests).toEqual(["score-tidecaller", "score-arena_overlord"]);
});

test("a missing boss track falls back to Timekeeper without a retry loop", async ({ page, request }) => {
  await page.route("**/audio/score-tidecaller.mp3", route => route.fulfill({ status: 404 }));
  const { requests, hear, jump } = await waves(page, request);
  await hear("battle");
  await jump(5);
  await hear("timekeeper");
  expect(requests).toEqual(["lobby", "sunfall", "score-tidecaller", "timekeeper"]);
  await jump(2);
  await hear("battle");
  await jump(5);
  await hear("timekeeper");
  expect(requests.filter(name => name === "score-tidecaller")).toHaveLength(1);
});

for (const [mode, arena] of [["teams", "blade_ridge"], ["ffa", "skyreach"], ["battleground", "suncrest"]]) {
  test(`PvP loads just the selected ${arena} score after the lobby`, async ({ page, request }) => {
    const debug = controls(request, api + "/pvp");
    await debug("reset_match");
    const { requests, hear } = await observeMusic(page);
    await page.goto("/pvp?q=low");
    if (mode !== "teams") {
      const button = page.getByTestId("pvp-mode-" + mode);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await page.getByTestId("pvp-choose-arena").click();
    await page.getByTestId("pvp-arena-" + arena).click();
    if (mode !== "ffa") await page.getByTestId("team-blue").click();
    await debug("add_bot", { team: "red", classId: "warrior", ready: true });
    await page.getByTestId("pvp-class-mage").click();
    await page.getByTestId("pvp-quick-build").click();
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    await hear("lobby");
    expect(requests).toEqual(["lobby"]);
    if (mode === "teams") {
      await page.getByTestId("pvp-ready").click();
      await expect(page.getByTestId("arena-countdown").locator("b")).toHaveText(/^\d$/, { timeout: 12_000 });
      await hear("score-" + arena);
      await debug("set_elapsed", { seconds: 2 });
      await expect(page.getByTestId("arena-countdown")).toBeEmpty();
    } else {
      await debug("start_match");
    }
    await hear("score-" + arena);
    expect(requests).toEqual(["lobby", "score-" + arena]);
  });
}
