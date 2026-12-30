import { Announcer, calls, arenaCalls } from "./announcer";

// Music and one-shots have separate busses. Decoding the long loops at 32 kHz
// keeps their total PCM footprint under 80 MiB even on 96 kHz audio devices.
type Mood = "lobby" | "rest" | "battle" | "boss" | "silent";
type Track = "lobby" | "sunfall" | "timekeeper";
const samples = [
  "parry","guard","wolf","mark","flay","cyclone","wild","grounding","spirits","freedom","kings","pact","army","circle","whip",
  "release", "warbow", "draw", "steel", "radiance", "shade", "ember", "frost", "storm", "beast", "level-up", "arena-lava", "arena-tide", "arena-eruption", "arena-fault", "arena-tempest", "arena-maelstrom"] as const;
export type Sample = typeof samples[number];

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
  private loops = new Map<Track, GainNode>();
  private current: Mood = "silent";
  private effectsOn = false;
  private musicOn = false;
  private voices = 0;
  private decoder = typeof OfflineAudioContext !== "undefined" ? new OfflineAudioContext(2, 1, 32000) : null;

  constructor(private ctx: AudioContext, private mood: () => Mood, private pve: boolean) {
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

  private async load(name: string, music = false) {
    if (this.requested.has(name)) return;
    this.requested.add(name);
    try {
      const response = await fetch("/audio/" + name + ".mp3");
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.arrayBuffer();
      this.buffers.set(name, await (music && this.decoder ? this.decoder : this.ctx).decodeAudioData(data));
      if (music) this.update();
    } catch (error) {
      // A network interruption must not stall combat or cause a request every frame.
      console.warn("Could not load audio", name, error);
      window.setTimeout(() => this.requested.delete(name), 20_000);
    }
  }

  mix(music: number, effects: number, voice: number, master = 100) {
    this.master.gain.setTargetAtTime(master / 100, this.ctx.currentTime, .012);
    this.announcer?.volume(voice);
    if (this.announcer && voice) for (const name of this.pve ? [...calls, ...arenaCalls] : arenaCalls) void this.load("announcer/" + name);
    const now = this.ctx.currentTime;
    this.effectsOn = !!effects;
    this.musicOn = !!music;
    this.effects.gain.setTargetAtTime(effects / 100, now, .025);
    this.music.gain.setTargetAtTime(music / 100 * .71, now, .07);
    if (effects) for (const sample of samples) void this.load("fx-" + sample);
    this.update();
  }

  private update() {
    const next = this.musicOn ? this.mood() : "silent";
    if (next === this.current) return;
    const track = next === "lobby" ? "lobby" : next === "boss" ? "timekeeper" : "sunfall";
    const now = this.ctx.currentTime;
    if (next !== "silent" && !this.loops.has(track)) {
      const buffer = this.buffers.get(track);
      if (!buffer) {
        if (!this.requested.has(track)) void this.load(track, true);
        return;
      }
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(this.depth);
      source.start(now);
      this.loops.set(track, gain);
    }
    // Keep the playhead moving across wave breaks so a run never restarts
    // the same fanfare. Pull back the top end while players pick upgrades.
    this.depth.frequency.setTargetAtTime(next === "rest" ? 1650 : 15500, now, .34);
    for (const [id, gain] of this.loops) {
      const level = next === "silent" || track !== id ? 0 : next === "lobby" ? .45 : next === "rest" ? .43 : 1;
      gain.gain.setTargetAtTime(level, now, next === "silent" ? .045 : .29);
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
