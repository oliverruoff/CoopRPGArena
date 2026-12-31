import type { Danger } from "./danger";

export type Wave = {
  number: number;
  state: string;
  aliveEnemies: number;
  boss?: boolean;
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
    { name: string; hp: number; maxHealth: number; boss: boolean; distant?: boolean; phase?: number; targetId?: string;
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

function updateCounter(wave: Wave, danger: string) {
  const host = document.getElementById("wave")!;
  const { aliveEnemies: count, survivalRemaining: left, reinforcementsIn: next } = wave;
  const label = "Wave " + wave.number;
  if (left == null) {
    if (host.classList.contains("survival")) host.classList.remove("survival", "urgent", "sealed");
    const text = wave.state === "break" && wave.nextWaveIn != null
      ? label + " cleared" + (wave.canSkip ? "" : ` · ${Math.ceil(wave.nextWaveIn)}s`)
      : label + ` • ${count} ${count === 1 ? "enemy" : "enemies"}` + (danger ? " · " + danger : "");
    if (host.textContent !== text) host.textContent = text;
    return;
  }
  if (!host.classList.contains("survival")) {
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

export function updateEncounter(state: Encounter, names: Record<string, string>, warnings: Danger[], region: string) {
  const me = state.players[state.you];
  const wave = state.wave;
  const running = state.matchState === "running";
  const alert = document.querySelector<HTMLElement>("#dangerAlert")!;
  const bossFrame = document.querySelector<HTMLElement>("#bossFrame")!;
  const intro = document.querySelector<HTMLElement>("#waveIntro")!;
  const boss = Object.values(state.enemies).find((e) => e.boss && !e.distant);
  if (!state.raid) updateCounter(wave, wave.hazard ? names[wave.hazard] : "");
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
  alert.hidden = !ordinary.length || !running;
  if (!alert.hidden) {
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
  document.body.classList.toggle("inDanger", running && warnings.length > 0);
  document.body.classList.toggle("criticalHealth", running && !!me && !me.dead && me.hp < me.maxHealth * 0.28);
  bossFrame.hidden = !boss || !running;
  if (boss && running) {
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
      const advice = boss.casting?.hint || wave.hint || "";
      if (guide.textContent !== advice) guide.textContent = advice;
    }
    bossFrame.classList.toggle("special", !!boss.casting?.hint);
    bossFrame.querySelector("strong")!.textContent = boss.name + " · Phase " + (boss.phase || 1);
    bossFrame.querySelector("span")!.textContent =
      (aggro ? "On " + aggro + " · " : "") + Math.ceil((100 * boss.hp) / boss.maxHealth) + "%";
    bossFrame.querySelector("i")!.style.transform = "scaleX(" + boss.hp / boss.maxHealth + ")";
  }
  if (!running || wave.state !== "active") {
    lastWave = 0;
    sealed = false;
    intro.hidden = true;
    return;
  }
  const closing = wave.survivalRemaining === 0;
  const dungeon = state.raid?.dungeon;
  const scene = dungeon?.choosing ? -1 : wave.number;
  if (!wave.number || (lastWave === scene && !(closing && !sealed))) return;
  lastWave = scene;
  sealed = closing;
  const survival = wave.survivalRemaining != null;
  intro.hidden = false;
  intro.classList.toggle("survival", survival);
  intro.classList.toggle("sealed", closing);
  intro.setAttribute("role", "status");
  intro.innerHTML = "<small></small><strong></strong>";
  intro.querySelector("small")!.textContent = dungeon?.choosing
    ? region + "   ·   " + dungeon.seals.length + " / 4 seals"
    : dungeon && state.raid
    ? region + "   ·   " + (state.raid.cleared ?? 0) + " / " + state.raid.total + " cleared"
    : state.raid
    ? region + "   ·   " + wave.number + " / " + state.raid.total
    : (survival ? "Survival" : region) + "  /  Wave " + wave.number;
  intro.querySelector("strong")!.textContent = survival ? (closing ? "Gates sealed" : "Hold the line")
    : state.raid?.roomName || boss?.name || wave.name || "Stand together";
  if (state.raid && !boss) {
    const hint = document.createElement("span");
    hint.textContent = state.raid.hint;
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
  bannerTimeout = window.setTimeout(() => (intro.hidden = true), survival ? 3800 : 2250);
}
