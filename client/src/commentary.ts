// Contextual lines have no playback queue. Every snapshot rechecks that a
// warning or celebration is still true before the announcer can say it.
export const extras = ["party-low", "finish", "onslaught"] as const;
const classes = ["warrior", "hunter", "priest", "mage", "rogue", "druid", "shaman", "paladin"] as const;
type Hero = typeof classes[number];
export type CommentaryCall = typeof extras[number] | `${Hero}-low` | `${Hero}-safe`;
const recordings = new Map<string, readonly [`${Hero}-low`, `${Hero}-safe`]>(
  classes.map(id => [id, [`${id}-low`, `${id}-safe`]]),
);
export function healthCalls(classId?: string | null) {
  return recordings.get(classId ?? "") ?? [];
}

type Health = { hp?: number; maxHealth?: number };
type Player = Health & { dead: boolean; spectator?: boolean; classId?: string | null };
export type Fight = {
  matchState: string;
  wave: { number: number; state: string; boss?: boolean; survivalRemaining?: number; event?: {kind:string; batch?:number} };
  players: Record<string, Player>;
  enemies: Record<string, Health & { boss: boolean; phase?: number }>;
};
type Incident = { since: number; warnedAt?: number; safeSince?: number };
type Speak = (name: CommentaryCall) => boolean;
const WARN_GAP = 8000, CLASS_GAP = 20000, HIGHLIGHT_GAP = 30000;

function ratio(actor?: Health) {
  return actor?.maxHealth && actor.hp !== undefined ? actor.hp / actor.maxHealth : 0;
}
function living(p?: Player) {
  return p && !p.dead && !p.spectator && ratio(p) > 0;
}

export class Commentary {
  private incidents = new Map<string, Incident>();
  private warned = new Map<string, number>();
  private nextWarning = 0;
  private nextHighlight = 0;
  private kills: number[] = [];
  private finishUntil = 0;
  private rampageUntil = 0;
  private highlighted = false;

  reset() {
    this.resetWave();
    this.warned.clear();
    this.nextWarning = this.nextHighlight = 0;
  }

  private resetWave() {
    this.incidents.clear();
    this.kills.length = 0;
    this.finishUntil = this.rampageUntil = 0;
    this.highlighted = false;
  }

  observe(before: Fight | null, after: Fight, now: number, speak: Speak) {
    if (!before || before.matchState !== "running" || after.matchState !== "running" ||
        before.wave.number !== after.wave.number || after.wave.state !== "active" || before.wave.state !== "active") {
      this.resetWave();
      return;
    }
    const players = after.players;
    for (const id of this.incidents.keys()) {
      if (!living(players[id]) || before.players[id]?.classId !== players[id]?.classId) this.incidents.delete(id);
    }
    let lowCount = 0;
    let urgent: string | undefined, rescued: string | undefined;
    for (const id in players) {
      const p = players[id], old = before.players[id];
      if (!living(p) || !p.classId || !recordings.has(p.classId)) continue;
      const fraction = ratio(p);
      if (fraction < .1) lowCount++;
      // A resurrection, reconnect or spectator joining must never count as a hit.
      if (!living(old) || old.classId !== p.classId) continue;
      let incident = this.incidents.get(id);
      if (!incident && fraction < .1 && ratio(old) >= .1 && now >= this.nextWarning &&
          now - (this.warned.get(p.classId) ?? -Infinity) >= CLASS_GAP) {
        incident = { since: now };
        this.incidents.set(id, incident);
      }
      if (!incident) continue;
      if (incident.warnedAt === undefined) {
        // Coalesce damage from one attack, but drop the request if help already arrived.
        if (fraction >= .1 || now - incident.since > 3800) this.incidents.delete(id);
        else if (now - incident.since >= 150) urgent = id;
      } else if (fraction > .3) {
        incident.safeSince ??= now;
        if (now - incident.safeSince > 4000) this.incidents.delete(id);
        else if (now - incident.safeSince >= 650 && now - incident.warnedAt >= 3350) rescued = id;
      } else {
        incident.safeSince = undefined;
      }
    }

    if (!this.highlighted) this.checkHighlights(before, after, now);
    if (urgent) {
      const group = lowCount > 1;
      const name = group ? "party-low" : healthCalls(players[urgent].classId)[0];
      if (!name || !speak(name)) return;
      this.nextWarning = now + WARN_GAP;
      for (const [id, incident] of this.incidents) {
        const hero = players[id];
        if (hero.classId && ratio(hero) < .1) this.warned.set(hero.classId, now);
        // Only a spoken, individual request can have a matching rescue line.
        if (!group && id === urgent) incident.warnedAt = now;
        else this.incidents.delete(id);
      }
      return;
    }
    if (lowCount) return;
    if (rescued) {
      const name = healthCalls(players[rescued].classId)[1];
      if (name && speak(name)) this.incidents.delete(rescued);
      return;
    }
    if (now < this.nextHighlight || this.highlighted) return;
    const highlight = now < this.finishUntil ? "finish" : now < this.rampageUntil ? "onslaught" : null;
    if (highlight && speak(highlight)) {
      this.highlighted = true;
      this.nextHighlight = now + HIGHLIGHT_GAP;
    }
  }

  private checkHighlights(before: Fight, after: Fight, now: number) {
    // PvE removes an enemy on its killing blow. Compare live rosters so old
    // death events in the server's sliding event history are never counted twice.
    for (const id in before.enemies) {
      const enemy = before.enemies[id], current = after.enemies[id];
      if (enemy.boss) {
        if (!current || ratio(current) > .15) this.finishUntil = 0;
        else if (ratio(current) > 0 && ratio(enemy) > .15) this.finishUntil = now + 1800;
      } else if (!current && !after.wave.boss) {
        this.kills.push(now);
      }
    }
    while (this.kills.length && now - this.kills[0] > 3500) this.kills.shift();
    if (this.kills.length >= 4) {
      this.rampageUntil = now + 1400;
      this.kills.length = 0;
    }
  }
}
