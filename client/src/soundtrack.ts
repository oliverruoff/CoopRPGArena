import { Announcer, balanceCall, calls, arenaCalls } from "./announcer";
import { waveLoops } from "./wave-loops";

// Only known server identifiers can ever become file paths.
const arenas = ["blade_ridge", "skyreach", "duskveil", "moonwake", "tidevault", "emberfall", "suncrest"];
const bosses = ["tidecaller", "arena_overlord", "storm_drake", "thorn_king", "sun_empress", "void_hydra", "hourglass"];
type Track = "lobby" | "sunfall" | "timekeeper" | `score-${string}`;
type Cue = { track: Track; mood: "lobby" | "rest" | "battle" | "boss" };
type MusicState = {
  matchState: string;
  selectedArena?: string;
  wave: { state: string; number?: number; boss?: boolean; bossType?: string; special?: string;
    nextWaveIn?: number | null; survivalRemaining?: number };
};

function waveMusic(wave: MusicState["wave"]): Track {
  const number = wave.number ?? 0;
  // The siege clock goes away on the score screen. Retain the same playhead
  // through the horde, intermission and the entire two-minute defense.
  if (wave.special === "horde" || wave.survivalRemaining != null || number % 10 === 4) return "score-breakline";
  if (wave.special === "sundering" || wave.special === "glacier" || wave.special === "mirror") return "score-nightfall";
  // Ease down after Veyra on the first ascent. Repeated eruptions get the heavier score.
  if (wave.special === "rift" || wave.special === "challengers" ||
      (wave.special === "volcano" && number > 20)) return "score-blackglass";
  if (!wave.special && number > 20) {
    const ascents = ["score-blackglass", "score-nightfall", "score-breakline"] as const;
    return ascents[Math.floor(number / 20) % ascents.length];
  }
  return "sunfall";
}

export function gameMusic(state: MusicState, pvp: boolean, raid: boolean): Cue | null {
  if (state.matchState === "lobby") return { track: "lobby", mood: "lobby" };
  if (state.matchState !== "running") return null;
  const { wave, selectedArena } = state;
  if (pvp) {
    // The chosen arena can be random. Follow the actual map through the gate countdown.
    const track = selectedArena && arenas.includes(selectedArena) ? `score-${selectedArena}` as const : "sunfall";
    return { track, mood: wave.nextWaveIn ? "rest" : "battle" };
  }
  const rest = wave.state === "break";
  if (wave.special === "skyfire" && !rest) return { track: "score-storm_drake", mood: "boss" };
  if (rest || !wave.boss) {
    return { track: raid || wave.boss ? "sunfall" : waveMusic(wave), mood: rest ? "rest" : "battle" };
  }
  if (!raid) {
    if (wave.special === "twinBoss") return { track: "score-twinBoss", mood: "boss" };
    if (wave.bossType && bosses.includes(wave.bossType)) return { track: `score-${wave.bossType}`, mood: "boss" };
  }
  return { track: "timekeeper", mood: "boss" };
}

type Loop = { source: AudioBufferSourceNode; gain: GainNode; retire?: number };
const samples = [
  "warning",
  "thunder", "fireball", "ignite", "icebreak", "freeze", "arc", "heavy", "slash", "thrust",
  "block", "hit", "foot", "wing", "earth", "mend", "void", "rush", "leather",
  "parry","guard","wolf","mark","flay","cyclone","wild","grounding","spirits","freedom","kings","pact","army","circle","whip",
  "release", "warbow", "draw", "steel", "radiance", "shade", "ember", "frost", "storm", "beast", "level-up", "arena-lava", "arena-tide", "arena-eruption", "arena-fault", "arena-tempest", "arena-maelstrom"] as const;
const worldSounds = ["skyfire", "sundering", "flood", "caldera", "rift", "emergence", "glacier", "grove"] as const;
export type Sample = typeof samples[number] | typeof worldSounds[number];
const terrain = new Set<Sample>(worldSounds);

// Each of these MP3s holds three equal-length takes. Pick in the buffer
// so the timbre can vary on every hit without more downloads or voices.
const takeLength: Partial<Record<Sample, number>> = { steel: .748, hit: .450, foot: .407 };

// Equal power for two unrelated recordings. Anchor at the actual gain so
// switching targets or muting halfway through a transition cannot snap.
function fade(param: AudioParam, target: number, now: number, duration: number) {
  const current = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current, now);
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const mix = target > current ? Math.sin(Math.PI * .5 * t) : 1 - Math.cos(Math.PI * .5 * t);
    param.linearRampToValueAtTime(current + (target - current) * mix, now + duration * t);
  }
}

export class Soundtrack {
  readonly announcer?: Announcer;
  readonly effects: GainNode;
  readonly noise: AudioBuffer;
  private master: GainNode;
  private music: GainNode;
  private depth: BiquadFilterNode;
  private ambience: GainNode;
  private midField: BiquadFilterNode;
  private farField: BiquadFilterNode;
  private buffers = new Map<string, AudioBuffer>();
  private bufferBytes = 0;
  private readonly compact = matchMedia("(pointer: coarse)").matches;
  private readonly byteBudget = (this.compact ? 24 : 40) * 1024 * 1024;
  private queue = new Map<string, number>();
  private loadingSamples = new Set<string>();
  private onReady = new Map<string, { local: boolean; play: () => void }>();
  private lastSound = new Map<string, number>();
  private lastTake = new Map<Sample, number>();
  private loops = new Map<Track, Loop>();
  private waveBed?: { bytes: ArrayBuffer; started: number };
  private current: Cue | null = null;
  private loading?: { track: Track; controller: AbortController };
  private retryAfter = new Map<string, number>();
  private effectsOn = false;
  private musicOn = false;
  private voiceOn = false;
  private warmedCalls = false;
  private warmedEffects = false;
  private voices = new Set<AudioBufferSourceNode>();
  private decoder = typeof OfflineAudioContext !== "undefined" ? new OfflineAudioContext(2, 1, 32000) : null;

  constructor(private ctx: AudioContext, private cue: () => Cue | null, private mode: "pvp" | "raid" | "waves") {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.22;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    limiter.connect(this.master).connect(ctx.destination);
    this.effects = ctx.createGain();
    this.music = ctx.createGain();
    this.effects.gain.value = this.music.gain.value = 0;
    this.depth = ctx.createBiquadFilter();
    this.depth.Q.value = -2;
    const soundtrack = ctx.createGain();
    this.depth.connect(this.music).connect(soundtrack);
    this.effects.connect(soundtrack);
    soundtrack.connect(limiter);
    // Let sharp close detail cut through a crowd. Sharing these two stereo
    // buses keeps the filter cost fixed even with several simultaneous AoEs.
    const distanceBus = (cutoff: number) => {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = cutoff;
      filter.Q.value = -3;
      filter.connect(this.effects);
      return filter;
    };
    this.midField = distanceBus(9600);
    this.farField = distanceBus(5400);
    this.announcer = new Announcer(ctx, limiter, soundtrack, name => {
      const key = "announcer/" + name;
      this.request(key, 2);
      return this.buffer(key);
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

  private buffer(key: string) {
    const value = this.buffers.get(key);
    if (value) {
      // The order of this map tracks use, not the order of the preloads.
      this.buffers.delete(key);
      this.buffers.set(key, value);
    }
    return value;
  }

  private accepts(key: string) {
    return key.startsWith("fx-") ? this.effectsOn : this.voiceOn;
  }

  // Four requests include decoding. A live attack or spoken warning promotes
  // an existing warmup instead of downloading or decoding the same MP3 twice.
  private request(key: string, priority: number) {
    if (!this.accepts(key) || this.buffers.has(key) || this.loadingSamples.has(key) ||
        (this.retryAfter.get(key) ?? 0) > performance.now()) return;
    this.queue.set(key, Math.max(priority, this.queue.get(key) ?? 0));
    this.pump();
  }

  private pump() {
    while (this.queue.size && this.loadingSamples.size < 4 && !document.hidden) {
      let best = -1, key = "";
      for (const [name, priority] of this.queue) {
        if (priority > best) { best = priority; key = name; }
        if (best === 2) break;
      }
      this.queue.delete(key);
      this.loadingSamples.add(key);
      void this.load(key);
    }
  }

  private async load(name: string) {
    try {
      const response = await fetch("/audio/" + name + ".mp3");
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.arrayBuffer();
      if (!this.accepts(name)) return;
      const decoder = name.startsWith("fx-") ? this.ctx : this.decoder ?? this.ctx;
      const buffer = await decoder.decodeAudioData(data);
      if (name.startsWith("announcer/")) balanceCall(name.slice("announcer/".length), buffer);
      this.retryAfter.delete(name);
      this.buffers.set(name, buffer);
      this.bufferBytes += buffer.length * buffer.numberOfChannels * 4;
      while (this.bufferBytes > this.byteBudget && this.buffers.size > 1) {
        const first = this.buffers.entries().next().value!;
        this.buffers.delete(first[0]);
        this.bufferBytes -= first[1].length * first[1].numberOfChannels * 4;
      }
      this.onReady.get(name)?.play();
    } catch (error) {
      console.warn("Could not load audio", name, error);
      this.retryAfter.set(name, performance.now() + 20_000);
    } finally {
      this.onReady.delete(name);
      this.loadingSamples.delete(name);
      this.pump();
    }
  }

  warm(...names: Sample[]) {
    for (const name of names) this.request("fx-" + name, 1);
  }

  private prepareCalls() {
    // Voice lines outside this mode and effects unique to other classes can
    // stay on disk. Announcer.observe handles the actual party's health calls.
    if (this.mode === "waves") {
      const lines = this.compact ? ["clear", "wave", "incoming", "down", "boss", "party-low"] : calls;
      for (const name of lines) this.request("announcer/" + name, 0);
    }
    // On touch devices let the announcer fetch rare multi-kill lines from its
    // time-limited playback queue rather than decoding every class and rank.
    for (const name of this.compact ? ["pvp-first-blood"] : arenaCalls) this.request("announcer/" + name, 0);
  }

  mix(music: number, effects: number, voice: number, master = 100) {
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(master / 100, now, .012);
    const hadVoice = this.voiceOn, hadEffects = this.effectsOn;
    this.voiceOn = master > 0 && voice > 0;
    this.effectsOn = master > 0 && effects > 0;
    if (!this.voiceOn) this.warmedCalls = false;
    if (!this.effectsOn) this.warmedEffects = false;
    this.musicOn = master > 0 && music > 0;
    this.announcer?.volume(this.voiceOn ? voice : 0);
    this.effects.gain.setTargetAtTime(effects / 100, now, .015);
    this.music.gain.setTargetAtTime(music / 100 * .71, now, .07);
    for (const key of this.queue.keys()) if (!this.accepts(key)) this.queue.delete(key);
    if (hadEffects && !this.effectsOn) {
      this.onReady.clear();
      for (const source of this.voices) source.stop(now + .065);
    }
    if (!hadVoice && this.voiceOn) {
      if (this.mode === "waves") this.request("announcer/start", 1);
      if (this.mode === "pvp") this.request("announcer/pvp-fight", 1);
    }
    if (!hadEffects && this.effectsOn) this.warm("leather", "steel", "hit", "foot", "slash", "radiance");
    this.update();
  }

  private async startLoop(track: Track) {
    const controller = new AbortController();
    this.loading = { track, controller };
    try {
      // On phones retain Sunfall's MP3 (3.6 MiB) across wave changes instead
      // of a silent stereo player (~42 MiB). Decoding detaches its input.
      const keep = this.compact && track === "sunfall" && this.mode !== "pvp";
      const bed = keep ? this.waveBed : undefined;
      let bytes = bed?.bytes;
      if (!bytes) {
        const response = await fetch("/audio/" + track + ".mp3", { signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        bytes = await response.arrayBuffer();
      }
      if (controller.signal.aborted) return;
      const buffer = await (this.decoder ?? this.ctx).decodeAudioData(keep ? bytes.slice(0) : bytes);
      // Decoding may finish after a quick rematch or a tab change.
      if (controller.signal.aborted || this.desiredCue()?.track !== track) return;
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      // Loop at the mastered downbeat even on decoders that expose encoder
      // padding. Web Audio wraps inside the render thread, independent of FPS.
      if (waveLoops[track]) source.loopEnd = Math.min(buffer.duration, waveLoops[track]);
      gain.gain.value = 0;
      source.connect(gain).connect(this.depth);
      const now = this.ctx.currentTime;
      if (keep && !bed) this.waveBed = { bytes, started: now };
      source.start(now, bed ? (now - bed.started) % buffer.duration : 0);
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

  private desiredCue(scene = this.cue()): Cue | null {
    const next = this.musicOn ? scene : null;
    const time = performance.now();
    if (next && (this.retryAfter.get(next.track) ?? 0) > time) {
      const fallback = next.mood === "boss" ? "timekeeper" : "sunfall";
      return next.track.startsWith("score-") && (this.retryAfter.get(fallback) ?? 0) <= time
        ? { ...next, track: fallback } : this.current;
    }
    return next;
  }

  private update() {
    const scene = this.cue();
    if (!this.musicOn || scene?.mood === "lobby") this.waveBed = undefined;
    if (scene && scene.mood !== "lobby") {
      if (this.voiceOn && !this.warmedCalls) {
        this.warmedCalls = true;
        this.prepareCalls();
      }
      if (this.effectsOn && !this.warmedEffects) {
        this.warmedEffects = true;
        this.warm("warning");
        for (const name of ["beast", "shade", "ember", "frost", "storm", "level-up", "mend", "rush"] as const)
          this.request("fx-" + name, 0);
      }
    }
    this.pump();
    const next = this.desiredCue(scene);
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
      const keep = !this.compact && id === "sunfall" && this.mode !== "pvp" && next && next.mood !== "lobby";
      // A third cue can arrive before an earlier fade is done. Leave that
      // fade on its original clock so the retirement timer never cuts it off.
      if (next && !active && !keep && loop.retire !== undefined) continue;
      const level = !active ? 0 : next.mood === "lobby" ? .45 : next.mood === "rest" ? .43 : 1;
      fade(loop.gain.gain, level, now, next ? 1.1 : .15);
      // Preserve the wave playhead during a boss fight or special. Retire other tracks
      // after the fade so long runs never accumulate decoded maps or bosses.
      if (active || keep) {
        window.clearTimeout(loop.retire);
        loop.retire = undefined;
      } else if (loop.retire === undefined) {
        loop.retire = window.setTimeout(() => {
          loop.source.stop();
          loop.source.disconnect();
          loop.gain.disconnect();
          this.loops.delete(id);
        }, next ? 1200 : 210);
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

  play(name: Sample, volume: number, rate = 1, delay = 0, pan = 0, group: string = name, distance = 0) {
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.effectsOn || document.hidden || ctx.state !== "running") return true;
    const key = "fx-" + name;
    if (volume <= 0) return true;
    const sample = this.buffer(key);
    const world = terrain.has(name) || name.startsWith("arena-") || name === "thunder";
    const local = group.endsWith("-own");
    const reward = name === "level-up";
    if (!sample) {
      if ((this.retryAfter.get(key) ?? 0) > performance.now()) return false;
      if (!local && this.onReady.get(key)?.local) return true;
      // A landscape can keep unfolding through a slow download. A sword hit
      // only makes sense next to its animation. Use wall time in case audio
      // was suspended in the background while this request was in flight.
      const scene = terrain.has(name) ? this.cue() : null;
      const at = performance.now() + delay * 1000;
      const grace = scene ? 2200 : world || reward ? 750 : 180;
      this.onReady.set(key, { local, play: () => {
        const remaining = at - performance.now();
        if (remaining < -grace) return;
        if (scene) {
          const current = this.cue();
          if (current?.track !== scene.track || current.mood !== scene.mood) return;
        }
        this.play(name, volume, rate, Math.max(0, remaining / 1000), pan, group, distance);
      } });
      this.request(key, 2);
      return true;
    }
    // A volley hitting twenty targets is one impact. Leave four voices free
    // for the local weapon and arena warnings even in the middle of a swarm.
    const remote = group.endsWith("-world");
    const priority = world || reward || local || group === "sky-crack";
    const limit = this.compact ? 16 : 22;
    const max = reward ? limit + 1 : priority ? limit : limit - 4;
    // Let distant thunder roll out instead of stacking several five-second
    // tails in a team fight. The player's cast and map strike stay independent.
    const gap = remote && name === "thunder" ? 1.25 : reward ? .75 : remote ? .12 : .085;
    if (this.voices.size >= max || now - (this.lastSound.get(group) ?? -Infinity) < gap) return true;
    this.lastSound.set(group, now);
    const source = ctx.createBufferSource(), gain = ctx.createGain(), position = ctx.createStereoPanner();
    source.buffer = sample;
    const spread = world ? .018 : .035;
    source.playbackRate.value = reward ? 1 : rate * (1 + (2 * Math.random() - 1) * spread);
    const crowd = Math.max(0, this.voices.size - 5);
    gain.gain.value = volume / (1 + crowd * (remote ? .065 : priority ? 0 : .025));
    position.pan.value = Math.max(-1, Math.min(1, pan));
    const bus = distance >= 18 ? this.farField : distance >= 8 ? this.midField : this.effects;
    source.connect(gain).connect(position).connect(bus);
    // Thunder and terrain have their own outdoor tails. Keep their transients
    // clear of the early reflections used to place the close combat sounds.
    if (!world) position.connect(this.ambience);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      gain.disconnect();
      position.disconnect();
    };
    this.voices.add(source);
    const length = takeLength[name];
    if (length && Math.abs(sample.duration - 3 * length) < .07) {
      const last = this.lastTake.get(name);
      const take = last === undefined ? 0 : (last + 1 + (Math.random() < .5 ? 1 : 0)) % 3;
      this.lastTake.set(name, take);
      // Some mobile decoders leave encoder delay in the decoded buffer.
      const padding = Math.max(0, sample.duration - 3 * length);
      source.start(now + delay, length * take + Math.min(.025, padding / 2), length);
    } else {
      source.start(now + delay);
    }
    return true;
  }
}
