import { Announcer, calls, arenaCalls } from "./announcer";

// Only known server identifiers can ever become file paths.
const arenas = ["blade_ridge", "skyreach", "duskveil", "moonwake", "tidevault", "emberfall", "suncrest"];
const bosses = ["tidecaller", "arena_overlord", "storm_drake", "thorn_king", "sun_empress", "void_hydra", "hourglass"];
type Track = "lobby" | "sunfall" | "timekeeper" | `score-${string}`;
type Cue = { track: Track; mood: "lobby" | "rest" | "battle" | "boss" };
type MusicState = {
  matchState: string;
  selectedArena?: string;
  wave: { state: string; boss?: boolean; bossType?: string; special?: string; nextWaveIn?: number | null };
};

export function gameMusic(state: MusicState, pvp: boolean, raid: boolean): Cue | null {
  if (state.matchState === "lobby") return { track: "lobby", mood: "lobby" };
  if (state.matchState !== "running") return null;
  const { wave, selectedArena } = state;
  if (pvp) {
    // The chosen arena can be random. Follow the actual map through the gate countdown.
    const track = selectedArena && arenas.includes(selectedArena) ? `score-${selectedArena}` as const : "sunfall";
    return { track, mood: wave.nextWaveIn ? "rest" : "battle" };
  }
  if (wave.state === "break") return { track: "sunfall", mood: "rest" };
  if (wave.special === "skyfire") return { track: "score-storm_drake", mood: "boss" };
  if (!wave.boss) return { track: "sunfall", mood: "battle" };
  if (!raid) {
    if (wave.special === "twinBoss") return { track: "score-twinBoss", mood: "boss" };
    if (wave.bossType && bosses.includes(wave.bossType)) return { track: `score-${wave.bossType}`, mood: "boss" };
  }
  return { track: "timekeeper", mood: "boss" };
}

type Loop = { source: AudioBufferSourceNode; gain: GainNode; retire?: number };
const samples = [
  "parry","guard","wolf","mark","flay","cyclone","wild","grounding","spirits","freedom","kings","pact","army","circle","whip",
  "release", "warbow", "draw", "steel", "radiance", "shade", "ember", "frost", "storm", "beast", "level-up", "arena-lava", "arena-tide", "arena-eruption", "arena-fault", "arena-tempest", "arena-maelstrom"] as const;
const worldSounds = ["skyfire", "sundering", "flood", "caldera", "rift", "emergence", "glacier", "grove"] as const;
export type Sample = typeof samples[number] | typeof worldSounds[number];

export class Soundtrack {
  readonly announcer?: Announcer;
  readonly effects: GainNode;
  readonly noise: AudioBuffer;
  private master: GainNode;
  private music: GainNode;
  private depth: BiquadFilterNode;
  private ambience: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private requested = new Set<string>();
  private lastSound = new Map<string, number>();
  private loops = new Map<Track, Loop>();
  private current: Cue | null = null;
  private loading?: { track: Track; controller: AbortController };
  private retryAfter = new Map<Track, number>();
  private effectsOn = false;
  private musicOn = false;
  private voices = 0;
  private decoder = typeof OfflineAudioContext !== "undefined" ? new OfflineAudioContext(2, 1, 32000) : null;

  constructor(private ctx: AudioContext, private cue: () => Cue | null, private mode: "pvp" | "raid" | "waves") {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.22;
    this.master = ctx.createGain();
    limiter.connect(this.master).connect(ctx.destination);
    this.effects = ctx.createGain();
    this.music = ctx.createGain();
    this.depth = ctx.createBiquadFilter();
    this.depth.Q.value = -2;
    const soundtrack = ctx.createGain();
    this.depth.connect(this.music).connect(soundtrack);
    this.effects.connect(soundtrack);
    soundtrack.connect(limiter);
    this.announcer = new Announcer(ctx, limiter, soundtrack, name => {
      const key = "announcer/" + name;
      if (!this.buffers.has(key)) void this.load(key);
      return this.buffers.get(key);
    });
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;

    // Two short, dark reflections give close weapon recordings a shared space.
    this.ambience = ctx.createGain();
    const stone = ctx.createBiquadFilter();
    stone.frequency.value = 3900;
    this.ambience.connect(stone);
    for (const [seconds, pan, level] of [[.055, -.6, .18], [.107, .62, .095]]) {
      const wall = ctx.createDelay(.2), position = ctx.createStereoPanner(), gain = ctx.createGain();
      wall.delayTime.value = seconds;
      position.pan.value = pan;
      gain.gain.value = level;
      stone.connect(wall).connect(position).connect(gain).connect(this.effects);
    }
    document.addEventListener("visibilitychange", () => this.update());
    window.setInterval(() => this.update(), 160);
  }

  private async load(name: string) {
    if (this.requested.has(name)) return;
    this.requested.add(name);
    try {
      const response = await fetch("/audio/" + name + ".mp3");
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.arrayBuffer();
      this.buffers.set(name, await this.ctx.decodeAudioData(data));
    } catch (error) {
      // A network interruption must not stall combat or cause a request every frame.
      console.warn("Could not load audio", name, error);
      window.setTimeout(() => this.requested.delete(name), 20_000);
    }
  }

  mix(music: number, effects: number, voice: number, master = 100) {
    this.master.gain.setTargetAtTime(master / 100, this.ctx.currentTime, .012);
    this.announcer?.volume(voice);
    if (this.announcer && voice) for (const name of this.mode === "pvp" ? arenaCalls : [...calls, ...arenaCalls]) void this.load("announcer/" + name);
    const now = this.ctx.currentTime;
    this.effectsOn = !!effects;
    this.musicOn = !!music;
    this.effects.gain.setTargetAtTime(effects / 100, now, .025);
    this.music.gain.setTargetAtTime(music / 100 * .71, now, .07);
    if (effects) {
      for (const sample of samples) void this.load("fx-" + sample);
      if (this.mode === "waves") for (const sample of worldSounds) void this.load("fx-" + sample);
    }
    this.update();
  }

  private async startLoop(track: Track) {
    const controller = new AbortController();
    this.loading = { track, controller };
    try {
      const response = await fetch("/audio/" + track + ".mp3", { signal: controller.signal });
      if (!response.ok) throw new Error(String(response.status));
      const buffer = await (this.decoder ?? this.ctx).decodeAudioData(await response.arrayBuffer());
      // Decoding may finish after a quick rematch or a tab change.
      if (controller.signal.aborted || this.desiredCue()?.track !== track) return;
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(this.depth);
      source.start();
      this.loops.set(track, { source, gain });
      this.retryAfter.delete(track);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Could not load music", track, error);
      this.retryAfter.set(track, performance.now() + 20_000);
    } finally {
      if (this.loading?.controller === controller) {
        this.loading = undefined;
        this.update();
      }
    }
  }

  private desiredCue(): Cue | null {
    const next = this.musicOn ? this.cue() : null;
    const time = performance.now();
    if (next && (this.retryAfter.get(next.track) ?? 0) > time) {
      const fallback = next.mood === "boss" ? "timekeeper" : "sunfall";
      return next.track.startsWith("score-") && (this.retryAfter.get(fallback) ?? 0) <= time
        ? { ...next, track: fallback } : null;
    }
    return next;
  }

  private update() {
    const next = this.desiredCue();
    if (this.loading && this.loading.track !== next?.track) {
      this.loading.controller.abort();
      this.loading = undefined;
    }
    if (next && !this.loops.has(next.track)) {
      // Keep the outgoing music audible until its replacement has decoded.
      if (!this.loading) void this.startLoop(next.track);
      return;
    }
    if (next?.mood === this.current?.mood && next?.track === this.current?.track) return;
    const now = this.ctx.currentTime;
    this.depth.frequency.setTargetAtTime(next?.mood === "rest" ? 1650 : 15500, now, .34);
    for (const [id, loop] of this.loops) {
      const active = next !== null && next.track === id;
      const level = !active ? 0 : next.mood === "lobby" ? .45 : next.mood === "rest" ? .43 : 1;
      loop.gain.gain.setTargetAtTime(level, now, next ? .29 : .045);
      // Preserve the wave playhead during a boss fight. Retire other tracks
      // after the fade so long runs never accumulate decoded maps or bosses.
      if (active || (id === "sunfall" && next?.mood === "boss")) {
        window.clearTimeout(loop.retire);
        loop.retire = undefined;
      } else if (loop.retire === undefined) {
        loop.retire = window.setTimeout(() => {
          loop.source.stop();
          loop.source.disconnect();
          loop.gain.disconnect();
          this.loops.delete(id);
        }, 2100);
      }
    }
    this.current = next;
  }

  countdown(seconds: number) {
    if (seconds === 0) return this.announcer?.fight();
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.effectsOn || document.hidden || ctx.state !== "running") return;
    // The sweep peaks as the numeral lands, then falls away before the next beat.
    const air = ctx.createBufferSource(), sweep = ctx.createBiquadFilter(), gain = ctx.createGain();
    air.buffer = this.noise;
    sweep.type = "bandpass";
    sweep.frequency.setValueAtTime(380, now);
    sweep.frequency.exponentialRampToValueAtTime(seconds === 1 ? 2700 : 2100, now + .11);
    sweep.frequency.exponentialRampToValueAtTime(160, now + .39);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.32, now + .12);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .43);
    air.connect(sweep).connect(gain).connect(this.effects);
    air.start(now, Math.random() * .5, .44);
  }

  play(name: Sample, volume: number, rate = 1, delay = 0, pan = 0, group: string = name) {
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.effectsOn || document.hidden || ctx.state !== "running") return true;
    const key = "fx-" + name;
    const sample = this.buffers.get(key);
    if (!sample) {
      if (!this.requested.has(key)) void this.load(key);
      return false;
    }
    // One volley hitting twenty targets is one impact, not twenty voices.
    const reward = name === "level-up";
    if ((!reward && this.voices >= 22) || now - (this.lastSound.get(group) ?? -1) < (reward ? .75 : .085)) return true;
    this.lastSound.set(group, now);
    const source = ctx.createBufferSource(), gain = ctx.createGain(), position = ctx.createStereoPanner();
    source.buffer = sample;
    source.playbackRate.value = reward ? 1 : rate * (.965 + Math.random() * .07);
    gain.gain.value = volume;
    position.pan.value = pan;
    source.connect(gain).connect(position).connect(this.effects);
    position.connect(this.ambience);
    source.onended = () => { this.voices--; };
    this.voices++;
    source.start(now + delay);
    return true;
  }
}
