import type { BossState } from "./boss-effects";
import type { Danger } from "./danger";
import type { WaveEvent } from "./wave-events";
import type { WavePickup } from "./wave-pickups";

export type Wave = {
  number: number;
  state: string;
  aliveEnemies: number;
  boss?: boolean;
  bossType?: string;
  special?: "horde" | "mirror" | "challengers" | "twinBoss" | WaveEvent["kind"];
  event?: WaveEvent;
  terrainContact?: boolean;
  pickups?: WavePickup[];
  name?: string;
  hint?: string;
  hazard?: string;
  canSkip?: boolean;
  nextWaveIn?: number | null;
  voteCount?: number;
  readyCount?: number;
  survivalRemaining?: number;
  survivalDuration?: number;
  reinforcementInterval?: number;
  reinforcementsIn?: number | null;
};

type Encounter = {
  raid?: { total: number; roomName: string; hint: string; cleared?: number; dungeon?: { choosing: boolean; seals: number[] } };
  matchState: string;
  you: string;
  players: Record<
    string,
    { name: string; hp: number; maxHealth: number; dead: boolean; spectator?: boolean; nextWaveReady?: boolean; targetId?: string | null }
  >;
  wave: Wave;
  enemies: Record<
    string,
    BossState & { id: string; name: string; hp: number; maxHealth: number; boss: boolean; distant?: boolean; phase?: number; targetId?: string;
      casting?: { abilityId: string; name?: string; hint?: string } | null }
  >;
};
let lastWave = 0;
let sealed = false;
let bannerTimeout = 0;

const hourglass = `<svg aria-hidden="true" viewBox="0 0 24 28" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3 2h18M3 26h18M6 3v3q0 5 6 8-6 3-6 8v3m12 0v-3q0-5-6-8 6-3 6-8V3"/>
  <path d="M9 8h6l-3 3zm0 14 3-3 3 3z" fill="currentColor"/></svg>`;

const emblems = {
  rift: "M9 2L5 9 10 12 6 21 17 11 13 8 18 2 M6 12H1L4 9 M1 12L4 15 M18 12H23L20 9 M23 12L20 15",
  glacier: "M12 1V23 M3 6L21 18 M3 18L21 6 M8 4L12 7 16 4 M8 20L12 17 16 20 M3 10L7 9 6 5 M18 19L17 15 21 14",
  grove: "M12 22V10 M12 17L7 12 M12 15L17 10 M8 22H16 M8 16C-1 16 1 7 6 7C5 0 17 0 17 6C23 6 24 16 16 16",
  flood: "M2 9Q9 0 17 6Q10 5 10 11Q10 16 17 13 M2 17Q5 14 9 17T16 17T22 17 M2 21Q5 18 9 21T16 21T22 21",
  skyfire: "M12 19L8 13 3 16 5 10 1 4 9 7 12 11 15 7 23 4 19 10 21 16 16 13Z M10 3L12 6 14 3",
  sundering: "M9 2L5 9 10 12 6 21 17 11 13 8 18 2 M2 13H6 M17 17H22",
  volcano: "M2 21L9 8H15L22 21Z M7 12L10 15 13 11 17 15 M12 4V1 M6 6L3 3 M18 6L21 3",
  horde: "M3 19 6 8 11 3 7 15z M9 21 12 10 17 5 13 17z M15 22 18 12 22 8 19 18z",
  mirror: "M12 2 3 12l9 10 9-10z M12 2v20 M6 12l3-3 M15 15l3-3",
  challengers: "M3 3l4 1 13 16 M3 3l1 4 16 13 M13 19l6-6 M4 20l5-6 M5 13l6 6 M14 8l3-4 4-1-1 4-4 3",
  twinBoss: "M3 16 2 6l6 5 4-8 4 8 6-5-1 10z M4 20h16 M12 11v2",
};

function emblem(type: keyof typeof emblems) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${emblems[type]}"/></svg>`;
}

function updateCounter(wave: Wave, danger: string) {
  const host = document.getElementById("wave")!;
  const { aliveEnemies: count, survivalRemaining: left, reinforcementsIn: next } = wave;
  const label = "Wave " + wave.number;
  const dragon = wave.event?.kind === "skyfire" ? wave.event : undefined;
  if (dragon) {
    if (!host.classList.contains("skyfire")) {
      delete host.dataset.special;
      host.classList.remove("sealed");
      host.classList.add("survival", "skyfire");
      host.innerHTML = emblem("skyfire") + `<time role="timer" aria-label="Time until Veyra leaves"
        data-testid="skyfire-timer"></time><strong></strong><small></small><i></i>`;
    }
    const seconds = Math.max(0, Math.ceil(dragon.duration - dragon.elapsed));
    const clock = host.querySelector("time")!;
    const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    if (clock.textContent !== time) {
      clock.textContent = time;
      host.classList.toggle("urgent", seconds <= 10);
      host.querySelector("i")!.style.transform = "scaleX(" + seconds / dragon.duration + ")";
      host.querySelector("strong")!.textContent = label;
      host.querySelector("small")!.textContent = ["Scatter", "Spiral", "Fire fans", "Frenzy"][dragon.stage];
    }
    return;
  }
  if (host.classList.contains("skyfire")) host.classList.remove("skyfire", "survival", "urgent");
  if (left == null) {
    if (host.classList.contains("survival")) host.classList.remove("survival", "urgent", "sealed");
    if (wave.special && wave.state === "active") {
      if (host.dataset.special !== wave.special) {
        host.dataset.special = wave.special;
        host.innerHTML = emblem(wave.special) + "<strong></strong><small></small>";
      }
      const title = host.querySelector("strong")!;
      const detail = host.querySelector("small")!;
      const pending = wave.event?.kind === "rift" ? wave.event.pending : 0;
      const text = pending ? `${label} · ${count} + ${pending} rising` :
        `${label} · ${count} ${count === 1 ? "foe" : "foes"}` + (danger ? " · " + danger : "");
      if (title.textContent !== wave.name) title.textContent = wave.name || "";
      if (detail.textContent !== text) detail.textContent = text;
      return;
    }
    if (host.dataset.special) delete host.dataset.special;
    const text = wave.state === "break" && wave.nextWaveIn != null
      ? label + " cleared" + (wave.canSkip ? "" : ` · ${Math.ceil(wave.nextWaveIn)}s`)
      : label + ` • ${count} ${count === 1 ? "enemy" : "enemies"}` + (danger ? " · " + danger : "");
    if (host.textContent !== text) host.textContent = text;
    return;
  }
  if (!host.classList.contains("survival")) {
    delete host.dataset.special;
    host.classList.add("survival");
    host.innerHTML = hourglass + `<time role="timer" aria-label="Survival time left" data-testid="survival-timer"></time>
      <strong></strong><small></small><i></i>`;
  }
  host.classList.toggle("urgent", left > 0 && left <= 10);
  host.classList.toggle("sealed", left === 0);
  const clock = host.querySelector("time")!;
  const time = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  if (clock.textContent !== time) {
    clock.textContent = time;
    host.querySelector("i")!.style.transform = `scaleX(${left / (wave.survivalDuration || 1)})`;
  }
  const subtitle = host.querySelector("small")!;
  const message = left === 0 ? "Gates sealed" : next == null ? "Last group"
    : next === 0 ? "Incoming" : `Next in ${next}s`;
  if (subtitle.textContent !== message) subtitle.textContent = message;
  const title = host.querySelector("strong")!;
  const detail = `${label} · ${count} ${count === 1 ? "foe" : "foes"}`;
  if (title.textContent !== detail) title.textContent = detail;
}

function directive(boss: BossState, state: Encounter) {
  if (boss.shielded) {
    const count = Object.values(state.enemies).filter(e => e.linkedTo).length;
    return "Immune · Defeat " + (count === 1 ? "the last guard" : "both linked guards");
  }
  if (boss.airborne) return "Airborne · Ranged attacks only";
  return "";
}

function updateTwins(frame: HTMLElement, state: Encounter) {
  const twins = Object.values(state.enemies).filter(e => e.boss && !e.distant && e.hp > 0);
  if (!frame.dataset.special) {
    frame.dataset.special = "twinBoss";
    frame.replaceChildren(document.createElement("small"));
  }
  const guide = frame.querySelector("small")!;
  for (const row of frame.querySelectorAll<HTMLElement>(".twinBoss")) {
    if (!twins.some(b => b.id === row.dataset.enemyId)) row.remove();
  }
  for (const boss of twins) {
    let row = frame.querySelector<HTMLElement>(`[data-enemy-id="${CSS.escape(boss.id)}"]`);
    if (!row) {
      row = document.createElement("div");
      row.className = "twinBoss";
      row.dataset.testid = "twin-boss";
      row.dataset.enemyId = boss.id;
      row.innerHTML = "<strong></strong><em></em><span></span><i></i>";
      frame.insertBefore(row, guide);
    }
    row.classList.toggle("targeted", state.players[state.you]?.targetId === boss.id);
    row.classList.toggle("casting", !!boss.casting);
    const hp = boss.hp / boss.maxHealth;
    const aggro = state.players[boss.targetId || ""]?.name;
    row.querySelector("strong")!.textContent = boss.name;
    row.querySelector("em")!.textContent = boss.airborne ? "Airborne · Ranged only" : boss.shielded ?
      "Immune · Kill guards" : "P" + (boss.phase || 1) + (aggro ? " · On " + aggro : "");
    row.querySelector("span")!.textContent = Math.ceil(100 * hp) + "%";
    row.querySelector("i")!.style.transform = "scaleX(" + hp + ")";
  }
  const casting = twins.find(b => b.casting?.hint);
  const phase = twins.find(b => b.airborne || b.shielded);
  frame.classList.toggle("special", !!casting || !!phase);
  const hint = casting ? casting.name + " · " + casting.casting!.hint : phase ? directive(phase,state) : state.wave.hint || "";
  if (guide.textContent !== hint) guide.textContent = hint;
}

export function updateEncounter(state: Encounter, names: Record<string, string>, warnings: Danger[], region: string) {
  const me = state.players[state.you];
  const wave = state.wave;
  const running = state.matchState === "running";
  const alert = document.querySelector<HTMLElement>("#dangerAlert")!;
  const bossFrame = document.querySelector<HTMLElement>("#bossFrame")!;
  const intro = document.querySelector<HTMLElement>("#waveIntro")!;
  const boss = Object.values(state.enemies).find((e) => e.boss && !e.distant);
  if (!state.raid) updateCounter(wave, wave.hazard && !wave.event ? names[wave.hazard] : "");
  const skip = document.querySelector<HTMLButtonElement>("#nextWave")!;
  skip.hidden = !running || !wave.canSkip || !!me?.spectator;
  if (!skip.hidden) {
    const solo = wave.readyCount === 1;
    const ready = !!me?.nextWaveReady;
    const left = Math.ceil(wave.nextWaveIn ?? 0);
    const label = solo ? "Start wave " : ready ? "Ready for wave " : "Join wave ";
    const title = label + (wave.number + 1);
    const detail = solo ? "Auto-start in" : (wave.voteCount ?? 0) + "/" + wave.readyCount + " ready" + (ready ? " · Undo" : "");
    const key = [title, detail, left].join("|");
    if (skip.dataset.display !== key) {
      skip.dataset.display = key;
      skip.querySelector("strong")!.textContent = title;
      skip.querySelector("small")!.textContent = detail;
      skip.querySelector("time")!.textContent = left + "s";
      skip.classList.toggle("ready", ready);
      skip.classList.toggle("urgent", left <= 5);
      if (solo) skip.removeAttribute("aria-pressed");
      else skip.setAttribute("aria-pressed", String(ready));
      skip.title = solo ? "Start the next wave now" : ready ? "Withdraw your ready vote" : "Start early when everyone is ready";
    }
  }
  const ordinary = state.raid ? warnings.filter(w => !w.lethal) : warnings;
  const contact = wave.terrainContact ? wave.event : undefined;
  const safe = contact && ["flood", "glacier", "grove"].includes(contact.kind);
  alert.classList.toggle("inWater", !!safe && !ordinary.length);
  alert.classList.toggle("healingGrove", contact?.kind === "grove" && !ordinary.length);
  alert.hidden = (!ordinary.length && !contact) || !running;
  if (!alert.hidden && !ordinary.length && contact) {
    alert.classList.remove("bossStrike");
    alert.textContent = contact.kind === "flood" ? "Swept ashore!" : contact.kind === "glacier" ? "Ice sprint · +65%"
      : contact.kind === "grove" ? "Healing light" : contact.kind === "volcano" ? "Leave the lava!" : "Jump the rift!";
  } else if (!alert.hidden) {
    const danger = ordinary.sort((a, b) => (a.remaining || 0) - (b.remaining || 0))[0];
    alert.classList.toggle("bossStrike", Boolean(state.raid && danger.abilityId?.startsWith("boss_")));
    const cast = state.enemies[danger.sourceId || ""]?.casting;
    const hint = cast?.abilityId === danger.abilityId && cast?.hint;
    const attack = names[danger.abilityId || ""] || "Strike";
    const label = state.raid && boss
      ? (alert.classList.contains("bossStrike") ? "Heavy hit · " : "") + attack
      : hint || "Dodge · " + attack;
    alert.textContent = label + " · " + (danger.remaining || 0).toFixed(1) + "s";
  }
  document.body.classList.toggle("inDanger", running && (warnings.length > 0 || (!!contact && !safe)));
  document.body.classList.toggle("criticalHealth", running && !!me && !me.dead && me.hp < me.maxHealth * 0.28);
  const twins = wave.special === "twinBoss" && wave.state === "active";
  if (bossFrame.dataset.special && !twins) {
    delete bossFrame.dataset.special;
    bossFrame.replaceChildren();
    bossFrame.classList.remove("special");
  }
  bossFrame.hidden = !boss || !running;
  if (twins && boss && running) {
    updateTwins(bossFrame, state);
  } else if (boss && running) {
    const target = me?.targetId;
    bossFrame.classList.toggle("targetedBoss", Boolean(state.raid && target && state.enemies[target] === boss));
    const phase = String(boss.phase || 1);
    if (bossFrame.dataset.phase !== phase) bossFrame.dataset.phase = phase;
    if (!bossFrame.firstChild) {
      bossFrame.innerHTML = "<strong></strong><span></span><i></i>";
      // Only wave bosses have inline advice. Raid tactics live in the guide.
      if (!state.raid) bossFrame.insertBefore(document.createElement("small"), bossFrame.lastChild);
    }
    const aggro = state.players[boss.targetId || ""]?.name;
    if (!state.raid) {
      const guide = bossFrame.querySelector("small")!;
      const advice = boss.casting?.hint || directive(boss,state) || wave.hint || "";
      if (guide.textContent !== advice) guide.textContent = advice;
    }
    bossFrame.classList.toggle("special", !!(boss.casting?.hint || boss.shielded || boss.airborne));
    bossFrame.querySelector("strong")!.textContent = boss.name + " · Phase " + (boss.phase || 1);
    bossFrame.querySelector("span")!.textContent =
      (aggro ? "On " + aggro + " · " : "") + Math.ceil((100 * boss.hp) / boss.maxHealth) + "%";
    bossFrame.querySelector("i")!.style.transform = "scaleX(" + boss.hp / boss.maxHealth + ")";
  }
  if (!running || wave.state !== "active") {
    lastWave = 0;
    sealed = false;
    intro.hidden = true;
    delete intro.dataset.special;
    return;
  }
  const closing = wave.survivalRemaining === 0;
  const dungeon = state.raid?.dungeon;
  const scene = dungeon?.choosing ? -1 : wave.number;
  if (!wave.number || (lastWave === scene && intro.dataset.special === wave.special && !(closing && !sealed))) return;
  lastWave = scene;
  sealed = closing;
  const survival = wave.survivalRemaining != null;
  intro.hidden = false;
  intro.classList.toggle("survival", survival);
  intro.classList.toggle("sealed", closing);
  if (wave.special) intro.dataset.special = wave.special;
  else delete intro.dataset.special;
  intro.setAttribute("role", "status");
  intro.innerHTML = "<small></small><strong></strong>";
  intro.querySelector("small")!.textContent = dungeon?.choosing
    ? region + "   ·   " + dungeon.seals.length + " / 4 seals"
    : dungeon && state.raid
    ? region + "   ·   " + (state.raid.cleared ?? 0) + " / " + state.raid.total + " cleared"
    : state.raid
    ? region + "   ·   " + wave.number + " / " + state.raid.total
    : wave.event ? (wave.event.kind === "skyfire" ? "Dodge" : "Changing terrain") + "  /  Wave " + wave.number
    : (survival ? "Survival" : wave.special && !wave.hazard ? region.split(" · ")[0] : region) + "  /  Wave " + wave.number;
  intro.querySelector("strong")!.textContent = survival ? (closing ? "Gates sealed" : "Hold the line")
    : wave.special ? wave.name || "" : state.raid?.roomName || boss?.name || wave.name || "Stand together";
  if (wave.special) intro.insertAdjacentHTML("afterbegin", emblem(wave.special));
  if (wave.special || (state.raid && !boss)) {
    const hint = document.createElement("span");
    hint.textContent = (wave.special ? wave.hint : state.raid?.hint) || "";
    intro.append(hint);
  }
  if (survival) {
    intro.insertAdjacentHTML("afterbegin", hourglass);
    const help = document.createElement("span");
    help.textContent = closing ? "Defeat the remaining foes" : wave.reinforcementsIn == null
      ? "No more reinforcements" : `Reinforcements every ${wave.reinforcementInterval}s`;
    intro.append(help);
  }
  // Restart the fade if another announcement was still on screen.
  for (const animation of intro.getAnimations()) animation.currentTime = 0;
  window.clearTimeout(bannerTimeout);
  bannerTimeout = window.setTimeout(() => (intro.hidden = true), survival || wave.special ? 3800 : 2250);
}
