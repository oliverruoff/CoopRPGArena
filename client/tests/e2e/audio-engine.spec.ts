import { expect, test, type Page } from "@playwright/test";
import { gameMusic } from "../../src/soundtrack";
import { waveLoops } from "../../src/wave-loops";

test("battle scores follow the layout and hold the horde theme across the siege intermission", () => {
  const score = (number: number, special?: string, state = "active") =>
    gameMusic({matchState: "running", wave: {number, special, state}}, false, false);
  expect(score(1)?.track).toBe("sunfall");
  expect(score(3, "horde")?.track).toBe("score-breakline");
  expect(score(3, "horde", "break")).toEqual({track: "score-breakline", mood: "rest"});
  expect(score(4)?.track).toBe("score-breakline");
  expect(score(6, "mirror")?.track).toBe("score-nightfall");
  expect(score(7, "skyfire")?.track).toBe("score-storm_drake");
  expect(score(9, "challengers")?.track).toBe("score-blackglass");
  expect(score(12, "sundering")?.track).toBe("score-nightfall");
  expect(score(13, "rift")?.track).toBe("score-blackglass");
  expect(score(17, "glacier")?.track).toBe("score-nightfall");
  expect(score(28, "volcano")?.track).toBe("score-blackglass");
  const raid = {matchState: "running", wave: {number: 4, state: "active"}};
  expect(gameMusic(raid, false, true)?.track).toBe("sunfall");
});

async function stage(page: Page) {
  await page.route("**/sound-check", r => r.fulfill({ contentType: "text/html", body: "<button>Listen</button>" }));
  await page.goto("/sound-check");
  await page.getByRole("button").click();
}

test.describe("touch audio", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: {width: 390, height: 844} });
  test("footsteps, strikes and steel alternate takes without playing the full file", async ({page}) => {
    await stage(page);
    const plays = await page.evaluate(async () => {
      const { Soundtrack } = await import("/src/soundtrack.ts" as string) as typeof import("../../src/soundtrack");
      const ctx = new AudioContext();
      await ctx.resume();
      const plays: { file: number; offset: number; seconds: number }[] = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        plays.push({file: this.buffer!.duration, offset: args[1] ?? -1, seconds: args[2] ?? -1});
        return start.apply(this, args);
      };
      const audio = new Soundtrack(ctx, () => null, "waves");
      audio.mix(0, 60, 0);
      for (const name of ["foot", "hit", "steel"] as const) {
        const before = plays.length;
        audio.play(name, .02, 1, .2, 0, name + "-first");
        for (let i = 0; i < 50 && plays.length === before; i++)
          await new Promise(resolve => setTimeout(resolve, 10));
        audio.play(name, .02, 1, .2, 0, name + "-second");
        audio.play(name, .02, 1, .2, 0, name + "-third");
      }
      await ctx.close();
      return plays;
    });
    expect(plays).toHaveLength(9);
    for (const [i, play] of plays.entries()) {
      expect(play.file).toBeCloseTo(3 * play.seconds, 2);
      expect(play.offset).toBeGreaterThanOrEqual(0);
      expect(play.offset + play.seconds).toBeLessThanOrEqual(play.file + .001);
      if (i % 3) expect(play.offset).not.toEqual(plays[i - 1].offset);
    }
  });

  test("master mute skips all audio and live hits get priority over queued samples and swarms", async ({ page }) => {
    await stage(page);
    const result = await page.evaluate(async () => {
      const { Soundtrack } = await import("/src/soundtrack.ts" as string) as typeof import("../../src/soundtrack");
      const ctx = new AudioContext();
      await ctx.resume();
      const requests: string[] = [];
      const fetch = window.fetch;
      let release!: () => void;
      const gate = new Promise<void>(resolve => release = resolve);
      window.fetch = async (url, opts) => {
        requests.push(String(url));
        if (requests.length <= 4) await gate;
        return fetch(url, opts);
      };
      const start = AudioBufferSourceNode.prototype.start;
      let starts = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        starts++;
        return start.apply(this, args);
      };
      const audio = new Soundtrack(ctx, () => ({ track: "lobby", mood: "lobby" }), "waves");
      audio.mix(40, 50, 70, 0);
      audio.play("frost", .01);
      const muted = requests.length;
      audio.mix(0, 60, 0, 90);
      audio.warm("frost");
      // This clip is at the back of the preloads. Neither a repeat nor
      // another actor's hit may request it twice or displace the local hit.
      audio.play("frost", .01, 1, 1, 0, "ice-own");
      audio.play("frost", .01, 1, 1, 0, "ice-world");
      const inFlight = requests.length;
      release();
      for (let i = 0; i < 80 && !starts; i++) await new Promise(resolve => setTimeout(resolve, 10));
      const ready = starts;
      for (let i = 0; i < 100; i++) audio.play("frost", .01, 1, .2, 0, i + "-world");
      const crowd = starts;
      audio.play("frost", .01, 1, .2, 0, "counter-own");
      const local = starts;
      audio.mix(0, 0, 0, 0);
      audio.play("frost", .01, 1, 0, 0, "other-own");
      await ctx.close();
      return { muted, inFlight, requests, ready, crowd, local, starts };
    });
    expect(result.muted).toBe(0);
    expect(result.inFlight).toBe(4);
    expect(result.requests[4]).toBe("/audio/fx-frost.mp3");
    expect(result.requests.filter(r => r.includes("fx-frost"))).toHaveLength(1);
    expect(result.requests.every(r => r.includes("/fx-"))).toBe(true);
    expect(result.ready).toBe(1);
    expect(result.crowd).toBe(12);
    expect(result.local).toBe(13);
    expect(result.starts).toBe(result.local);
  });

  test("a slow first download plays the Skyfire arrival once and discards stale attacks and past waves", async ({ page }) => {
    await stage(page);
    const played = await page.evaluate(async () => {
      const { Soundtrack, gameMusic } = await import("/src/soundtrack.ts" as string) as typeof import("../../src/soundtrack");
      const ctx = new AudioContext();
      await ctx.resume();
      const names = new WeakMap<object, string>();
      const heard: string[] = [];
      let decoded = 0;
      const read = Response.prototype.arrayBuffer;
      const gate = new Promise(resolve => setTimeout(resolve, 1000));
      Response.prototype.arrayBuffer = async function() {
        const bytes = await read.call(this);
        const name = this.url.match(/\/fx-(skyfire|frost|rift)\.mp3$/)?.[1];
        if (name) names.set(bytes, name);
        await gate;
        return bytes;
      };
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = async function(bytes, ...args) {
        const buffer = await decode.call(this, bytes, ...args);
        const name = names.get(bytes);
        if (name) { decoded++; names.set(buffer, name); }
        return buffer;
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        const name = this.buffer && names.get(this.buffer);
        if (name) heard.push(name);
        return start.apply(this, args);
      };
      let wave = {number: 13, state: "active", special: "rift"};
      const audio = new Soundtrack(ctx, () => gameMusic({matchState: "running", wave}, false, false), "waves");
      audio.mix(0, 60, 0);
      audio.play("rift", .01);
      wave = {number: 7, state: "active", special: "skyfire"};
      audio.play("skyfire", .01);
      audio.play("frost", .01);
      await gate;
      for (let i = 0; i < 100 && decoded < 3; i++) await new Promise(resolve => setTimeout(resolve, 15));
      if (decoded !== 3) throw Error("Incomplete or duplicate cold-cache downloads");
      const afterLoad = heard.slice();
      audio.play("frost", .01);
      await ctx.close();
      return { afterLoad, heard };
    });
    expect(played.afterLoad).toEqual(["skyfire"]);
    expect(played.heard).toEqual(["skyfire", "frost"]);
  });

  test("a mobile crossfade retires Sunfall and resumes its playhead without another download", async ({ page }) => {
    await stage(page);
    const downloads: string[] = [];
    page.on("request", r => {
      if (r.url().includes("/audio/")) downloads.push(r.url().split("/").pop()!);
    });
    const trace = await page.evaluate(async () => {
      const { Soundtrack, gameMusic } = await import("/src/soundtrack.ts" as string) as typeof import("../../src/soundtrack");
      const ctx = new AudioContext();
      await ctx.resume();
      const playing: {offset: number; at: number; end: number; gain: AudioParam; stopped: boolean}[] = [];
      const gains = new WeakMap<AudioBufferSourceNode, GainNode>();
      AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
        apply(connect, node, args) {
          if (node instanceof AudioBufferSourceNode && args[0] instanceof GainNode) gains.set(node, args[0]);
          return Reflect.apply(connect, node, args);
        },
      });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        if (this.loop) {
          const entry = {
            offset: args[1] ?? 0, at: args[0] ?? ctx.currentTime, end: this.loopEnd,
            gain: gains.get(this)!.gain, stopped: false,
          };
          playing.push(entry);
          this.addEventListener("ended", () => { entry.stopped = true; });
        }
        return start.apply(this, args);
      };
      const delay = () => new Promise(resolve => setTimeout(resolve, 20));
      const wait = async (ready: () => boolean) => {
        const timeout = performance.now() + 7000;
        while (!ready()) {
          if (performance.now() > timeout) throw Error("Timed out during score change");
          await delay();
        }
      };
      let wave: {number: number; state: string; special?: string} = {number: 1, state: "active"};
      const audio = new Soundtrack(ctx, () => gameMusic({matchState: "running", wave}, false, false), "waves");
      audio.mix(40, 0, 0);
      await wait(() => playing[0]?.gain.value === 1);
      wave = {number: 3, state: "active", special: "horde"};
      await wait(() => playing.length === 2);
      const power: number[] = [];
      await wait(() => {
        power.push(playing[0].gain.value ** 2 + playing[1].gain.value ** 2);
        return playing[0].stopped;
      });
      wave.state = "break";
      await wait(() => playing[1].gain.value < .5);
      wave = {number: 4, state: "active"};
      await wait(() => playing[1].gain.value > .8);
      wave = {number: 2, state: "active", special: "flood"};
      await wait(() => playing.length === 3);
      await ctx.close();
      return {
        power: [Math.min(...power), Math.max(...power)], end: playing[1].end,
        resumed: playing[2].offset, expected: playing[2].at - playing[0].at,
      };
    });
    expect(downloads).toEqual(["sunfall.mp3", "score-breakline.mp3"]);
    expect(trace.end).toBeCloseTo(waveLoops["score-breakline"], 4);
    expect(trace.power[0]).toBeGreaterThan(.97);
    expect(trace.power[1]).toBeLessThan(1.03);
    expect(trace.resumed).toBeCloseTo(trace.expected, 2);
  });
});

test("all three wave scores wrap without a silent frame at the browser decoder's sample rate", async ({ page }) => {
  await stage(page);
  for (const track of ["score-breakline", "score-nightfall", "score-blackglass"]) {
    const end = waveLoops[track];
    expect(end, track).toBeGreaterThan(10);
    const seam = await page.evaluate(async ({track, end}) => {
      const ctx = new OfflineAudioContext(2, 3200, 32000);
      const response = await fetch("/audio/" + track + ".mp3");
      if (!response.ok) throw Error(response.statusText);
      const src = ctx.createBufferSource();
      src.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      src.loop = true;
      src.loopEnd = Math.min(end, src.buffer.duration);
      src.connect(ctx.destination);
      src.start(0, src.loopEnd - .05);
      const rendered = await ctx.startRendering();
      const samples = rendered.getChannelData(0);
      // Inspect a window on either side of the wrap and one straddling it.
      const rms = [0, 1200, 2400].map(i => Math.sqrt(
        samples.subarray(i, i + 800).reduce((s, v) => s + v * v, 0) / 800,
      ));
      return { duration: src.buffer.duration, rms };
    }, {track, end});
    // The exported MP3 deliberately carries 100 ms of post-roll past the wrap.
    expect(Math.abs(seam.duration - end - .1), track).toBeLessThan(.04);
    expect(Math.min(...seam.rms), track).toBeGreaterThan(.001);
  }
});
