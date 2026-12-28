import type { Danger } from "./danger";

// Each skill in a class has a different silhouette on the action bar.
// Indices run left to right on the four-by-four sigil atlas.
const icons: Record<string, number> = {
  warrior_strike: 0,
  warrior_taunting_blow: 12,
  warrior_execute: 10,
  warrior_whirlwind: 2,
  warrior_shield_wall: 1,
  warrior_concussive_slam: 15,
  warrior_charge: 8,
  warrior_thunder_clap: 5,
  warrior_heroic_leap: 3,
  hunter_power_shot: 8,
  hunter_quick_shot: 5,
  hunter_multishot: 9,
  hunter_snare_trap: 14,
  hunter_adrenaline: 13,
  hunter_arrow_barrage: 2,
  hunter_explosive_shot: 3,
  hunter_disengage: 11,
  hunter_raptor_strike: 0,
  priest_heal: 7,
  priest_smite: 6,
  priest_renew: 11,
  priest_sanctify: 14,
  priest_barrier: 1,
  priest_resurrection: 12,
  priest_shadow_word_pain: 10,
  priest_holy_nova: 2,
  priest_leap_of_faith: 8,
  mage_fireball: 3,
  mage_frostbolt: 4,
  mage_frost_nova: 2,
  mage_meteor: 6,
  mage_arcane_blast: 5,
  mage_blink: 8,
  mage_ice_block: 1,
  mage_arcane_missiles: 9,
  mage_cone_of_cold: 12,
  mage_blizzard: 10,
  mage_flamestrike: 0,
  mage_dragons_breath: 13,
  rogue_backstep: 9,
  rogue_poisoned_blades: 10,
  rogue_kidney_shot: 15,
  rogue_blade_flurry: 2,
  rogue_vanish: 13,
  rogue_sprint: 8,
  rogue_eviscerate: 0,
  rogue_fan_of_knives: 4,
  rogue_shadowstep: 5,
  druid_bear_form: 12,
  druid_cat_form: 13,
  druid_moonfire: 6,
  druid_maul: 0,
  druid_rake: 9,
  druid_rejuvenation: 7,
  druid_starfall: 5,
  druid_wild_growth: 11,
  shaman_lightning_bolt: 5,
  shaman_healing_wave: 7,
  shaman_primal_strike: 15,
  shaman_chain_lightning: 9,
  shaman_healing_stream_totem: 14,
  shaman_searing_totem: 3,
  shaman_earthbind_totem: 11,
  shaman_frost_shock: 4,
  shaman_thunderstorm: 2,
  shaman_riptide: 12,
  paladin_judgement: 0,
  paladin_flash_of_light: 6,
  paladin_consecration: 3,
  paladin_hammer_of_justice: 15,
  paladin_divine_shield: 1,
  paladin_lay_on_hands: 7,
  paladin_blessing_of_might: 12,
  paladin_divine_storm: 2,
  paladin_avengers_shield: 8,
};
export function abilityIcon(id: string) {
  const tile = icons[id] ?? 0;
  return ((tile % 4) * 100) / 3 + "% " + (Math.floor(tile / 4) * 100) / 3 + "%";
}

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
  if (!skip.hidden)
    skip.textContent = (me?.nextWaveReady ? "Waiting" : "Next wave") + " · " + wave.voteCount + "/" + wave.readyCount;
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
