import { Commentary, extras, healthCalls, type CommentaryCall, type Fight } from "./commentary";
export { healthCalls } from "./commentary";

// Derive calls from transitions, never from the server's replayable event log.
// A fresh connection into a running match is silent until something changes.
const terrainCalls = ["flood", "skyfire", "volcano", "sundering", "rift", "glacier", "grove"] as const;
const events = [...terrainCalls, "elementals", "start", "wave", "incoming", "clear", "down", "revived", "boss", "slain", "last", "defeat", "rally",
  "survival", "hold", "sealed"] as const;
export const calls = [...events, ...extras];
type EventCall = typeof events[number];
const classes = ["warrior","mage","hunter","priest","paladin","druid","shaman","rogue","deathknight","warlock"];
const ranks = ["spree","dominating","unstoppable","godlike","legendary"];
type ArenaCall = `pvp-${string}`;
export const arenaCalls = ["fight", "first-blood", ...classes, ...ranks].map((name): ArenaCall => `pvp-${name}`);
export type Call = EventCall | CommentaryCall | ArenaCall;

// Measured against the other announcer takes, with a little headroom for
// MP3 peaks. Match the names before stitching them to the PvP streak lines.
const trimDb: Partial<Record<Call, number>> = {
  elementals: -2, flood: -2.5, glacier: -2.8, grove: -2.7, hold: -1.1,
  rift: -2.7, skyfire: -2.7, sundering: -2.7, volcano: -3.2,
  "pvp-deathknight": -1.5, "pvp-dominating": -1.3, "pvp-druid": -2.4,
  "pvp-hunter": -3, "pvp-legendary": -1.6, "pvp-mage": -2.7,
  "pvp-paladin": -3.2, "pvp-priest": 2.1, "pvp-rogue": -2.3,
  "pvp-shaman": -1.5, "pvp-unstoppable": -1.5, "pvp-warlock": -4.6, "pvp-warrior": -2.7,
};

/** Apply once to a new decode, before any source has acquired its channels. */
export function balanceCall(name: string, buffer: AudioBuffer) {
  const db = trimDb[name as Call];
  if (!db) return;
  const gain = 10 ** (db / 20);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
}

// One lane for both the banner and voice across all classes and ranks.
// Drop skipped milestones instead of playing a backlog after a team fight.
export class KillCallouts {
  private nextAt = 0;
  reset() { this.nextAt = 0; }
  accept(firstBlood: boolean, now = performance.now()) {
    if (!firstBlood && now < this.nextAt) return false;
    this.nextAt = now + 15_000;
    return true;
  }
}

export function transitions(before: Fight | null, after: Fight): EventCall[] {
  if (!before) return [];
  if (after.matchState === "defeat" && before.matchState === "running") return ["defeat"];
  if (after.matchState !== "running") return [];
  const wave = after.wave;
  if (before.matchState === "lobby") return [wave.boss ? "boss" : "start"];
  if (before.matchState !== "running") return [];
  if (wave.state === "active" && (before.wave.number !== wave.number || before.wave.state === "break")) {
    // At the start of a wave the whole party can automatically respawn.
    if (wave.survivalRemaining) return ["survival"];
    const terrain = terrainCalls.find(key => key === wave.event?.kind);
    if (terrain) return [terrain];
    return [wave.boss ? "boss" : wave.number % 2 ? "incoming" : "wave"];
  }
  const lines: EventCall[] = [];
  if (wave.event?.kind === "rift" && before.wave.event?.batch === 0 && wave.event.batch === 1)
    lines.push("elementals");
  const left = wave.survivalRemaining, previous = before.wave.survivalRemaining;
  if (left != null && previous != null) {
    if (left === 0 && previous > 0) lines.push("sealed");
    else if (left === 10 && previous > 10) lines.push("hold");
  }
  let down = false, revived = false, standing = 0;
  for (const id in after.players) {
    const player = after.players[id], old = before.players[id];
    if (player.spectator) continue;
    if (!player.dead) standing++;
    if (!old || old.spectator) continue;
    if (player.dead && !old.dead) down = true;
    if (old.dead && !player.dead) revived = true;
  }
  const cleared = wave.state === "break" && before.wave.state === "active";
  if (down && standing > 0) lines.push("down");
  if (revived) lines.push("revived");
  if (down && standing === 1 && wave.state === "active") lines.push("last");
  if (wave.boss) {
    for (const key in before.enemies) {
      const enemy = before.enemies[key];
      if (!enemy.boss) continue;
      const next = after.enemies[key];
      if (!next) lines.push("slain");
      else if (enemy.phase === 1 && next.phase === 2) lines.push("rally");
      break;
    }
  } else if (cleared) {
    lines.push("clear");
  }
  return lines;
}

// Keep callouts intelligible when several heroes fall in the same attack.
// A new phase replaces stale calls, but never speaks over the current line.
const priority: Record<EventCall, number> = {
  rift: 5, glacier: 5, grove: 5, flood: 5, skyfire: 5, volcano: 5, sundering: 5, elementals: 4,
  defeat: 6, boss: 5, slain: 5, survival: 5, hold: 3, sealed: 4, down: 4, revived: 4, last: 3,
  start: 3, wave: 3, incoming: 3, rally: 2, clear: 1,
};
type Pending = { name: EventCall; expires: number };

export class Announcer {
  private channel: GainNode;
  private commentary = new Commentary();
  private warmed = new Set<string>();
  private quietSince = -Infinity;
  private source?: AudioBufferSourceNode;
  private pending: Pending[] = [];
  private arenaQueue: { clips: ArenaCall[]; rank: number; expires: number }[] = [];
  private recent = new Map<Call, number>();
  private enabled = false;
  private resumeAt = 0;
  private timer = 0;

  constructor(
    private ctx: AudioContext,
    output: AudioNode,
    private duck: GainNode,
    private sample: (name: Call) => AudioBuffer | undefined,
  ) {
    this.channel = ctx.createGain();
    this.channel.connect(output);
    // Brief, dark reflections keep consonants clear on a phone speaker.
    const room = ctx.createBiquadFilter();
    room.frequency.value = 3400;
    this.channel.connect(room);
    for (const [seconds, pan, level] of [[.073, -.48, .16], [.137, .55, .11], [.226, -.15, .06]]) {
      const wall = ctx.createDelay(.3), position = ctx.createStereoPanner(), gain = ctx.createGain();
      wall.delayTime.value = seconds;
      position.pan.value = pan;
      gain.gain.value = level;
      room.connect(wall).connect(position).connect(gain).connect(output);
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.clear(); });
  }

  volume(percent: number) {
    this.enabled = percent > 0;
    this.channel.gain.setTargetAtTime(percent / 100, this.ctx.currentTime, .02);
    if (!this.enabled) this.clear();
  }

  clear() {
    this.commentary.reset();
    this.quietSince = -Infinity;
    this.pending.length = 0;
    this.arenaQueue.length = 0;
    this.recent.clear();
    window.clearTimeout(this.timer);
    this.resumeAt = 0;
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source = undefined;
    }
    const now = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setTargetAtTime(1, now, .095);
  }

  observe(before: Fight | null, after: Fight) {
    if (!this.enabled || document.hidden) return;
    if (after.matchState === "lobby") {
      if (before?.matchState !== "lobby") this.clear();
      return;
    }
    // Only decode the class-specific pairs that are actually in this party.
    if (after.matchState === "running") {
      for (const id in after.players) {
        const { spectator, classId } = after.players[id];
        if (spectator || !classId || this.warmed.has(classId)) continue;
        for (const name of healthCalls(classId)) this.sample(name);
        this.warmed.add(classId);
      }
    }
    const now = performance.now();
    const lines = transitions(before, after);
    if (lines.length) this.queueEvents(lines, after, now);
    this.commentary.observe(before, after, now, this.speak);
  }

  private queueEvents(lines: EventCall[], after: Fight, now: number) {
    if (lines.some(name => ["defeat","wave","incoming","boss","start","survival",...terrainCalls].includes(name))) this.pending.length = 0;
    if (lines.includes("revived")) this.pending = this.pending.filter(p => p.name !== "last" && p.name !== "down");
    if (lines.includes("down")) this.pending = this.pending.filter(p => p.name !== "revived");
    if (after.wave.state === "break") this.pending = this.pending.filter(p =>
      !["last","rally","hold","sealed","elementals",...terrainCalls].includes(p.name));
    for (const name of lines) {
      if (this.pending.some(p => p.name === name)) continue;
      if (now - (this.recent.get(name) ?? -Infinity) < (name === "last" ? 12000 : 2800)) continue;
      this.pending.push({ name, expires: now + (name === "elementals" ? 7200 : name === "hold" ? 850 : priority[name] > 4 ? 4800 : 3400) });
    }
    this.pending.sort((a, b) => priority[b.name] - priority[a.name]);
    this.pending.length = Math.min(2, this.pending.length);
    this.playNext();
  }

  fight() {
    if (!this.enabled || document.hidden) return;
    this.arenaQueue.push({ clips: ["pvp-fight"], rank: 0, expires: performance.now() + 700 });
    this.playNext();
  }

  kill(hero: string, streak: number, first: boolean) {
    if (!this.enabled || document.hidden || (!first && !classes.includes(hero))) return;
    const rank = ranks[streak - 2];
    if (!first && !rank) return;
    // Keep First Blood and the strongest follow-up when an AoE wipes a team.
    const queued = this.arenaQueue.find(line => line.rank > 1);
    if (queued && queued.rank > streak) return;
    if (queued) this.arenaQueue.splice(this.arenaQueue.indexOf(queued), 1);
    this.arenaQueue.push({
      clips: first ? ["pvp-first-blood"] : [`pvp-${hero}`, `pvp-${rank}`],
      rank: streak, expires: performance.now() + 4800,
    });
    this.playNext();
  }

  private playNext() {
    if (this.source || !this.enabled || document.hidden) return;
    this.arenaQueue = this.arenaQueue.filter(line => line.expires > performance.now());
    const next = this.arenaQueue[0];
    if (next) {
      const clips = next.clips.map(this.sample);
      if (clips.some(c => !c) || this.ctx.state !== "running" || performance.now() < this.resumeAt) {
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => this.playNext(), 75);
        return;
      }
      this.arenaQueue.shift();
      const [name, title] = clips as AudioBuffer[];
      if (!title) return this.play(name);
      const joined = this.ctx.createBuffer(1, name.length + title.length, name.sampleRate);
      joined.getChannelData(0).set(name.getChannelData(0));
      joined.getChannelData(0).set(title.getChannelData(0), name.length);
      return this.play(joined);
    }
    if (!this.pending.length) return;
    const now = performance.now();
    this.pending = this.pending.filter(line => line.expires > now);
    const line = this.pending[0];
    if (!line) return;
    const buffer = this.sample(line.name);
    if (!buffer || this.ctx.state !== "running" || now < this.resumeAt) {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.playNext(), Math.max(75, this.resumeAt - now));
      return;
    }
    this.pending.shift();
    this.recent.set(line.name, now);
    this.play(buffer);
  }

  // Emergencies may follow a line promptly. Leave more silence for a save
  // and a full pause for optional colour commentary between combat calls.
  private speak = (name: CommentaryCall): boolean => {
    if (this.source || this.pending.length || this.ctx.state !== "running") return false;
    const gap = name.endsWith("-low") ? 350 : name.endsWith("-safe") ? 950 : 3200;
    if (performance.now() - this.quietSince < gap) return false;
    const buffer = this.sample(name);
    if (!buffer) return false;
    this.play(buffer);
    return true;
  };

  private play(buffer: AudioBuffer) {
    const ctx = this.ctx, start = ctx.currentTime;
    const source = this.source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.channel);
    this.duck.gain.cancelScheduledValues(start);
    this.duck.gain.setTargetAtTime(.43, start, .045);
    this.duck.gain.setTargetAtTime(1, start + buffer.duration, .23);
    source.onended = () => {
      this.source = undefined;
      this.quietSince = performance.now();
      this.resumeAt = this.quietSince + 320;
      this.playNext();
    };
    source.start(start + .05);
  }
}
