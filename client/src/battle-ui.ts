import type { Danger } from "./danger";

type Encounter = {
  matchState: string;
  you: string;
  players: Record<
    string,
    { name: string; hp: number; maxHealth: number; dead: boolean; spectator?: boolean; nextWaveReady?: boolean }
  >;
  wave: {
    number: number;
    state: string;
    boss?: boolean;
    name?: string;
    hint?: string;
    canSkip?: boolean;
    nextWaveIn?: number;
    voteCount?: number;
    readyCount?: number;
  };
  enemies: Record<
    string,
    { name: string; hp: number; maxHealth: number; boss: boolean; phase?: number; targetId?: string;
      casting?: { abilityId: string; name?: string; hint?: string } | null }
  >;
};
let lastWave = 0;
let bannerTimeout = 0;
export function updateEncounter(state: Encounter, names: Record<string, string>, warnings: Danger[], region: string) {
  const me = state.players[state.you];
  const wave = state.wave;
  const running = state.matchState === "running";
  const alert = document.querySelector<HTMLElement>("#dangerAlert")!;
  const bossFrame = document.querySelector<HTMLElement>("#bossFrame")!;
  const intro = document.querySelector<HTMLElement>("#waveIntro")!;
  const boss = Object.values(state.enemies).find((e) => e.boss);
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
  alert.hidden = !warnings.length || !running;
  if (!alert.hidden) {
    const danger = warnings.sort((a, b) => (a.remaining || 0) - (b.remaining || 0))[0];
    const cast = state.enemies[danger.sourceId || ""]?.casting;
    const hint = cast?.abilityId === danger.abilityId && cast?.hint;
    const instruction = hint || "Dodge · " + (names[danger.abilityId || ""] || "Strike");
    alert.textContent = instruction + " · " + (danger.remaining || 0).toFixed(1) + "s";
  }
  document.body.classList.toggle("inDanger", !alert.hidden);
  document.body.classList.toggle("criticalHealth", running && !!me && !me.dead && me.hp < me.maxHealth * 0.28);
  bossFrame.hidden = !boss || !running;
  if (boss && running) {
    if (!bossFrame.firstChild) bossFrame.innerHTML = "<strong></strong><span></span><small></small><i></i>";
    const aggro = state.players[boss.targetId || ""]?.name;
    const guide = bossFrame.querySelector("small")!;
    const advice = boss.casting?.hint || wave.hint || "";
    if (guide.textContent !== advice) guide.textContent = advice;
    bossFrame.classList.toggle("special", !!boss.casting?.hint);
    bossFrame.querySelector("strong")!.textContent = boss.name + " · Phase " + (boss.phase || 1);
    bossFrame.querySelector("span")!.textContent =
      (aggro ? "On " + aggro + " · " : "") + Math.ceil((100 * boss.hp) / boss.maxHealth) + "%";
    bossFrame.querySelector("i")!.style.transform = "scaleX(" + boss.hp / boss.maxHealth + ")";
  }
  if (!running) {
    lastWave = 0;
    intro.hidden = true;
    return;
  }
  if (!wave.number || lastWave === wave.number) return;
  lastWave = wave.number;
  intro.hidden = false;
  intro.innerHTML = "<small></small><strong></strong>";
  intro.querySelector("small")!.textContent = region + "  /  Wave " + wave.number;
  intro.querySelector("strong")!.textContent = boss?.name || wave.name || "Stand together";
  window.clearTimeout(bannerTimeout);
  bannerTimeout = window.setTimeout(() => (intro.hidden = true), 2250);
}
