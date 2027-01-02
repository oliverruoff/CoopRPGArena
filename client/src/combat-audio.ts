import type { Sample } from "./soundtrack";
import type { Technique } from "./techniques";

// Small, dry transients sit over longer textures. Gain is linear, delay in
// seconds from the animation cue. All parts go through the same voice budget.
export type Layer = readonly [sample: Sample, gain: number, rate?: number, delay?: number];
type Palette = Record<string, readonly Layer[]>;

export const classSounds: Record<string, Sample[]> = {
  warrior: ["heavy", "block", "earth", "thrust"],
  rogue: ["thrust", "rush", "void", "whip"],
  hunter: ["draw", "release", "warbow", "ignite"],
  mage: ["fireball", "ignite", "ember", "freeze", "icebreak", "frost"],
  priest: ["mend", "void", "radiance"],
  druid: ["wild", "mend", "beast", "heavy"],
  deathknight: ["heavy", "freeze", "icebreak", "void"],
  warlock: ["void", "shade", "fireball", "ignite"],
  paladin: ["heavy", "mend", "block", "radiance"],
  shaman: ["arc", "thunder", "mend", "freeze", "icebreak"],
};

// Motion starts before the first hit. Set the lead time by the head weight.
// The later contact cue supplies the hard edge, even if a frame was skipped.
export function windup(id: string, skill: Technique, tank: boolean, form?: string | null): Layer | undefined {
  const { motion } = skill;
  if (motion === "jab" || motion === "kick") return ["thrust", .34, 1.18];
  if (motion === "claw" || motion === "cross" || id.startsWith("rogue_") && motion === "cut")
    return ["slash", .4, form === "bear" ? .79 : 1.21];
  if (motion === "chop" || motion === "cut") {
    if (tank || id === "paladin_avengers_shield") return ["slash", .39, 1.04];
    if (id === "druid_auto" && form !== "bear" || id === "shaman_auto") return ["slash", .34, 1.09];
    return ["heavy", .5, motion === "chop" ? .86 : .99];
  }
}

// Measured crests of the three air recordings. Aim for peak speed just
// before contact and compensate for the pitch change of heavier weapons.
export function swingDelay(sample: Sample, rate: number, contactIn: number) {
  const crest = sample === "heavy" ? .22 : sample === "slash" ? .2 : .16;
  return Math.max(0, contactIn - crest / rate - .014);
}

export const bowShot = /^hunter_(auto|power_shot|quick_shot|multishot|explosive_shot|arrow_barrage)$/;

// Hold back the brightest, hardest sound for release. Cancelling a charge
// leaves just the bow tension, a small flame, or a layer of growing ice.
export function charging(id: string): Layer {
  if (id === "hunter_power_shot") return ["draw", .71, .91];
  if (id === "deathknight_army_of_the_dead") return ["army", .49, .85];
  if (id === "enemy_chime") return ["radiance", .42, 1.11];
  if (/mind_flay|enemy_mend/.test(id)) return ["shade", .27, .86];
  if (/geyser|crash|breakers|tidal|maelstrom/.test(id)) return ["arena-tide", .25, .92];
  if (/breaths|devour|fangs|dragon|fear|call_wolf|panic|shout/.test(id)) return ["beast", .31, .76];
  if (/swoop|wings|pinions|swarm/.test(id)) return ["wing", .32, .91];
  if (/fork$|tempest|storm_eye|lightning|boss_dive/.test(id) && !/stone|void/.test(id))
    return ["arc", .33, .77];
  if (/frost|ice_|icebolt|glacier|whiteout|hail|blizzard|nx_breath/.test(id)) return ["freeze", .35, .9];
  if (/moonfire|starfire|arcane|polymorph|clock|hourglass|rewind|paradox/.test(id)) return ["circle", .21, 1.07];
  if (/fire|flame|summon_imp|immolate|meteor|bomb|kiln|eclipse|sunburst|magma|pyro|inferno|ignite|nx_rain/.test(id))
    return ["ember", .32, .91];
  if (id === "boss_bloom") return ["wild", .34, .82];
  if (/heal|resurrection|flash_of_light|bloom|restore|conjure/.test(id)) return ["mend", .25, .94];
  if (/priest_smite|sanctify/.test(id)) return ["radiance", .26, .86];
  if (/cleave|pierce|charge|strike|jaws/.test(id)) return ["leather", .36, .86];
  if (/fault|quake|stone_fork|aftershock|uproot/.test(id)) return ["earth", .29, .75];
  if (/brambles|briar|cyclone|pollen/.test(id)) return ["wild", .29, .88];
  return ["void", id.startsWith("boss_") ? .37 : .23, .81];
}

// A player technique has exactly one release, even when it hits an entire
// group. Bow releases have a separate route for the individual arrow passes.
export const release: Palette = {
  warrior_auto: [["steel", .36, .97], ["hit", .22, .97, .024]],
  warrior_strike: [["steel", .52, .87], ["hit", .38, .92, .012]],
  warrior_taunting_blow: [["block", .55], ["hit", .3, .92]],
  warrior_spell_reflection: [["parry", .55, .97]],
  warrior_intervene: [["rush", .47], ["block", .48, .85, .17]],
  warrior_whirlwind: [["heavy", .51, .84], ["slash", .3, .88, .29]],
  warrior_shield_wall: [["guard", .52, .87], ["leather", .21, .94, .08]],
  warrior_concussive_slam: [["hit", .59, .77], ["earth", .54, .89, .018]],
  warrior_charge: [["rush", .53, .9], ["block", .39, .87, .21]],
  warrior_thunder_clap: [["earth", .57], ["thunder", .37, 1.13, .065]],
  warrior_execute: [["hit", .63, .76], ["steel", .52, .72, .019]],
  warrior_heroic_leap: [["block", .41, .8], ["earth", .68, .84]],

  hunter_call_wolf: [["wolf", .53, .88]],
  hunter_hunters_mark: [["mark", .38], ["leather", .29, 1.04]],
  hunter_snare_trap: [["leather", .31], ["block", .44, 1.21, .075]],
  hunter_adrenaline: [["rush", .41, 1.13], ["freedom", .22]],
  hunter_disengage: [["rush", .56], ["foot", .35, .91, .27]],
  hunter_raptor_strike: [["hit", .42], ["steel", .33, 1.17]],

  priest_auto: [["radiance", .28, 1.17]],
  priest_heal: [["mend", .57]],
  priest_renew: [["mend", .4, 1.18]],
  priest_sanctify: [["mend", .49, .92], ["radiance", .26, .87, .07]],
  priest_barrier: [["guard", .45, 1.12], ["radiance", .26]],
  priest_resurrection: [["radiance", .51, .85], ["mend", .39, 1.08, .23]],
  priest_shadow_word_pain: [["void", .46], ["whip", .23, .87]],
  priest_holy_nova: [["rush", .45, .87], ["radiance", .44]],
  priest_leap_of_faith: [["rush", .52], ["mend", .32, 1.11, .13]],
  priest_smite: [["radiance", .43], ["hit", .29, 1.12]],
  priest_mind_flay: [["void", .29, 1.08]],
  priest_vampiric_embrace: [["void", .46, .74], ["mend", .19, .8, .14]],

  mage_auto: [["circle", .3, 1.21]],
  mage_fireball: [["fireball", .61]],
  mage_frostbolt: [["frost", .49, 1.11], ["rush", .26, 1.19]],
  mage_frost_nova: [["freeze", .58, 1.11], ["icebreak", .43, .96, .14]],
  mage_frost_shield: [["freeze", .51], ["guard", .28, 1.08, .1]],
  mage_meteor: [["fireball", .56, .76], ["rush", .33, .77, .23]],
  mage_conjure_food: [["leather", .28], ["mend", .32, 1.1]],
  mage_arcane_blast: [["circle", .46, .89], ["rush", .42, .83]],
  mage_blink: [["rush", .51, 1.13], ["void", .22, 1.28]],
  mage_ice_block: [["freeze", .61, .78], ["block", .24, .81, .17]],
  mage_arcane_missiles: [["circle", .33]],
  mage_cone_of_cold: [["rush", .45, .87], ["freeze", .52, 1.09, .04]],
  mage_blizzard: [["frost", .48, .82], ["freeze", .42, .92, .085]],
  mage_flamestrike: [["ignite", .59, .84], ["ember", .41, .93, .12]],
  mage_dragons_breath: [["fireball", .65, .78], ["ember", .42, .87, .115]],
  mage_polymorph: [["circle", .33, 1.13], ["leather", .28, 1.11, .08]],
  mage_mirror_image: [["frost", .33], ["void", .26, 1.25, .09]],
  mage_silence: [["void", .39, 1.16], ["grounding", .31, 1.12, .06]],

  rogue_auto: [["hit", .26, 1.19], ["steel", .18, 1.15]],
  rogue_backstep: [["hit", .38, 1.14], ["rush", .31, 1.26]],
  rogue_poisoned_blades: [["whip", .37, 1.12], ["shade", .23, 1.08]],
  rogue_kidney_shot: [["hit", .57, .92]],
  rogue_blade_flurry: [["slash", .47, 1.15], ["steel", .3, 1.23, .095]],
  rogue_vanish: [["rush", .38, 1.1], ["void", .31, 1.17]],
  rogue_sprint: [["leather", .31], ["rush", .46, 1.18]],
  rogue_eviscerate: [["hit", .48, .92], ["steel", .39, 1.06, .016]],
  rogue_fan_of_knives: [["slash", .47], ["steel", .36, 1.29, .08]],
  rogue_shadowstep: [["void", .28, 1.18], ["hit", .45, 1.11, .05]],
  rogue_kick: [["foot", .31], ["hit", .47, .94]],
  rogue_blind: [["leather", .31, 1.08], ["rush", .3, 1.21]],
  rogue_dismantle: [["parry", .52, 1.13], ["steel", .34, .82, .11]],

  druid_auto: [["hit", .35]],
  druid_bear_form: [["beast", .47, .79], ["earth", .24]],
  druid_cat_form: [["beast", .35, 1.15], ["rush", .24, 1.18]],
  druid_tree_form: [["grounding", .31, .76], ["wild", .48, .94, .08]],
  druid_owl_form: [["wing", .48], ["spirits", .31, 1.07, .08]],
  druid_bloom: [["wild", .3], ["mend", .49, .95, .08]],
  druid_starfire: [["circle", .49, .93], ["arc", .24, 1.08, .085]],
  druid_moonfire: [["circle", .41, 1.11], ["radiance", .19]],
  druid_maul: [["hit", .54, .77], ["beast", .28, .81]],
  druid_bear_bash: [["earth", .5, .86], ["beast", .34, .77]],
  druid_rake: [["hit", .34, 1.14], ["whip", .31, 1.2]],
  druid_maim: [["whip", .42, 1.1], ["beast", .3, 1.16]],
  druid_rejuvenation: [["mend", .41, 1.13], ["wild", .18]],
  druid_starfall: [["circle", .44, .9], ["radiance", .28, 1.12, .13]],
  druid_wild_growth: [["wild", .41, .88], ["mend", .4, .94, .065]],
  druid_cyclone: [["cyclone", .56]],
  druid_wild_charge: [["rush", .48], ["beast", .29, .86, .07]],

  shaman_auto: [["hit", .31], ["arc", .18, 1.18]],
  shaman_lightning_bolt: [["arc", .59], ["thunder", .24, 1.15, .12]],
  shaman_healing_wave: [["mend", .54], ["arena-tide", .14, 1.13]],
  shaman_chain_heal: [["mend", .34, .87]],
  shaman_primal_strike: [["hit", .5, .89], ["arc", .4, .94]],
  shaman_chain_lightning: [["arc", .63, .88], ["thunder", .37, 1.09, .11]],
  shaman_healing_stream_totem: [["grounding", .44], ["mend", .31, 1.04, .11]],
  shaman_searing_totem: [["grounding", .45], ["ignite", .35, 1.12, .09]],
  shaman_earthbind_totem: [["grounding", .49], ["earth", .35, 1.1, .07]],
  shaman_frost_shock: [["freeze", .51, 1.21]],
  shaman_thunderstorm: [["arc", .52, .84], ["thunder", .65, .92, .037]],
  shaman_riptide: [["arena-tide", .32, 1.13], ["mend", .43]],
  shaman_grounding_totem: [["grounding", .53, .92], ["arc", .23, 1.16, .08]],
  shaman_spirit_wolves: [["spirits", .49, .89]],

  paladin_auto: [["hit", .38, .81], ["steel", .31, .8]],
  paladin_judgement: [["radiance", .37], ["block", .47, .81]],
  paladin_flash_of_light: [["mend", .49, 1.17], ["radiance", .21]],
  paladin_holy_shock: [["radiance", .4, 1.04], ["arc", .24, 1.14]],
  paladin_consecration: [["earth", .32], ["radiance", .43, .77, .03]],
  paladin_hammer_of_justice: [["block", .53, .79], ["radiance", .33]],
  paladin_divine_shield: [["guard", .49], ["radiance", .34, .89]],
  paladin_lay_on_hands: [["mend", .55, .84], ["radiance", .39]],
  paladin_blessing_of_might: [["kings", .4], ["steel", .21, .89]],
  paladin_divine_storm: [["heavy", .41, .9], ["radiance", .43]],
  paladin_avengers_shield: [["block", .43, 1.11]],
  paladin_hand_of_freedom: [["freedom", .47], ["steel", .2, 1.16]],
  paladin_blessing_of_kings: [["kings", .47, 1.03], ["radiance", .22, .9, .06]],

  deathknight_auto: [["steel", .34, .8], ["frost", .2]],
  deathknight_rune_strike: [["steel", .41, .84], ["icebreak", .4, .91]],
  deathknight_death_grip: [["whip", .39, .8], ["void", .42, 1.04]],
  deathknight_blood_presence: [["pact", .42, .89]],
  deathknight_plague_presence: [["shade", .41, .93]],
  deathknight_frost_presence: [["freeze", .46, .94]],
  deathknight_howling_blast: [["rush", .45, .77], ["icebreak", .53, .89]],
  deathknight_bone_aegis: [["guard", .46, .8], ["void", .24, .93]],
  deathknight_soul_reaper: [["hit", .49, .84], ["void", .41, .75]],
  deathknight_chains_of_ice: [["freeze", .42], ["steel", .27, 1.19]],
  deathknight_death_pact: [["pact", .51], ["beast", .15, .74]],
  deathknight_army_of_the_dead: [["earth", .48, .83], ["void", .29, .86]],

  warlock_auto: [["void", .31, 1.15]],
  warlock_shadow_bolt: [["void", .54], ["rush", .25, .91]],
  warlock_corruption: [["shade", .43, .95]],
  warlock_fear: [["void", .47, .72], ["beast", .24, .79]],
  warlock_summon_imp: [["ignite", .49, 1.16], ["beast", .19, 1.18]],
  warlock_summon_warden: [["void", .48, .77], ["earth", .32, .84]],
  warlock_immolate: [["fireball", .53, .88]],
  warlock_soul_harvest: [["shade", .44, .77], ["pact", .24, .91, .14]],
  warlock_siphon_life: [["void", .36, 1.09], ["pact", .27, .93]],
  warlock_hellfire: [["ignite", .57, .78], ["ember", .46, .83, .079]],
  warlock_demonic_circle: [["circle", .48], ["void", .26, .9]],
  warlock_summon_succubus: [["whip", .51], ["shade", .27, 1.16]],

  emberfall_warhorse: [["leather", .43, .8], ["foot", .37, .82, .13]],
  suncrest_capture: [["kings", .37, .91]],
};

// Arrival follows the same flight delay as the visible projectile.
export const arrival: Palette = {
  mage_fireball: [["ignite", .57], ["ember", .32, .93, .06]],
  mage_meteor: [["earth", .62, .8], ["ignite", .63, .79, .04]],
  mage_frostbolt: [["icebreak", .53, 1.1]],
  mage_auto: [["hit", .19, 1.23]],
  priest_auto: [["hit", .18, 1.08]],
  warlock_auto: [["hit", .22, .91]],
  warlock_shadow_bolt: [["hit", .39, .83], ["shade", .26, .91]],
  warlock_immolate: [["ignite", .57, .88], ["ember", .32, 1.1, .085]],
  warlock_corruption: [["void", .29, 1.03]],
  shaman_frost_shock: [["icebreak", .44, 1.08]],
  deathknight_chains_of_ice: [["icebreak", .43, .88]],
  paladin_avengers_shield: [["block", .57, .85]],
  hunter_explosive_shot: [["ignite", .52], ["hit", .23, .82]],
};

export const magicBolt: Record<string, Sample> = {
  frost: "frost", fire: "fireball", arcane: "circle", nature: "wild",
  shadow: "void", lightning: "arc", holy: "radiance", poison: "shade",
};
const material: Record<string, Sample> = {
  ...magicBolt, physical: "hit", fire: "ignite", frost: "icebreak", lightning: "thunder",
};
const hazards: Record<string, Sample> = {
  arena_lava: "arena-lava", arena_tide: "arena-tide", arena_fault: "arena-fault",
  arena_eruption: "arena-eruption", arena_maelstrom: "arena-maelstrom", arena_vines: "grove",
  enemy_volley: "warbow", enemy_swing: "steel", enemy_pierce: "thrust",
  enemy_quake: "earth", enemy_charge: "hit", enemy_bombs: "ignite",
  enemy_kiln: "caldera", enemy_stone_fork: "arena-fault", enemy_reap: "void",
  boss_geyser: "arena-tide", boss_crash: "arena-tide", boss_cleave: "heavy",
  boss_breakers: "arena-tide", boss_tidal_cross: "arena-tide", boss_maelstrom: "arena-maelstrom",
  boss_aftershock: "earth", boss_fault: "arena-fault", boss_triple_meteor: "ignite",
  boss_eclipse: "caldera", boss_vortex: "void", boss_breaths: "void",
  boss_briar_wall: "grove", boss_uproot: "earth",
  boss_time_lock: "circle", boss_paradox: "void", boss_clock: "steel",
  boss_rewind: "circle", boss_hourglass: "circle", boss_midnight: "void",
  // Raid schools describe resistance. The prop or material can differ,
  // especially for nature damage from electricity, insects and machinery.
  boss_magma_breath: "fireball", boss_lava_bomb: "arena-lava", boss_magma_blast: "caldera",
  boss_magma_splash: "arena-eruption", boss_demoralizing_shout: "beast", boss_earthquake: "earth",
  boss_reflection: "parry", boss_blink: "rush", boss_flamespear: "fireball",
  boss_nx_lightning: "thunder", boss_nx_polarity: "arc", boss_nx_swarm: "wing",
  boss_nx_shout: "beast", boss_nx_impale: "thrust", boss_nx_wrap: "whip",
  boss_nx_wound: "slash", boss_nx_strike: "block", boss_nx_dance: "earth",
  boss_nx_chains: "steel", boss_nx_drain: "void", boss_nx_breath: "frost",
  boss_nx_blink: "rush", boss_nx_venom: "shade", boss_nx_necrotic: "shade",
  boss_spire_wings: "wing", boss_spire_swoop: "wing", boss_spire_pinions: "slash",
  boss_spire_lance: "thrust", boss_spire_blades: "steel", boss_spire_ribbon: "slash",
  boss_spire_rush: "rush", boss_spire_fist: "block", boss_spire_press: "block",
  boss_spire_dance: "icebreak", boss_spire_roots: "grove", boss_spire_miasma: "shade",
  boss_spire_thorn: "wild", boss_spire_canopy: "earth", boss_spire_silk: "whip",
};

export function groundSample(id: string, school?: string): Sample {
  if (/^(arena_tempest|boss_fork|boss_tempest|boss_storm_eye|boss_dive)$/.test(id)) return "thunder";
  return hazards[id] || material[school ?? ""] || "hit";
}

type Ground = {
  abilityId?: string;
  school?: string;
  x?: number;
  z?: number;
  fromX?: number;
  fromZ?: number;
  radius?: number;
};
type Point = { x: number; z: number };
export const stereo = (x: number, z: number, yaw: number) =>
  Math.max(-.76, Math.min(.76, (-x * Math.sin(yaw) + z * Math.cos(yaw)) / 13));

type Strike = {
  id: string;
  sample: Sample;
  distance: number;
  pan: number;
  large: boolean;
};

// Use the closest point of each line to the listener. For a fork, meteor
// shower or storm cluster, keep the closest branch in the server tick.
export function locateStrike(event: Ground, listener: Point | undefined, yaw: number): Strike {
  const x = event.x ?? 0, z = event.z ?? 0;
  const dx = (event.fromX ?? x) - x, dz = (event.fromZ ?? z) - z;
  const along = listener
    ? Math.max(0, Math.min(1, ((listener.x-x)*dx + (listener.z-z)*dz) / (dx*dx + dz*dz || 1)))
    : 0;
  const rx = x + dx * along - (listener?.x ?? x), rz = z + dz * along - (listener?.z ?? z);
  const id = event.abilityId ?? "";
  return {
    id, sample: groundSample(id, event.school),
    distance: Math.hypot(rx, rz), pan: stereo(rx, rz, yaw),
    large: /^(boss_|arena_|enemy_quake|enemy_kiln)/.test(id)
  };
}

export class GroundMix {
  private pending = new Map<string, Strike>();
  collect(event: Ground, listener: Point | undefined, yaw: number, enemyType?: string) {
    const strike = locateStrike(event, listener, yaw);
    if (strike.id === "enemy_swing") {
      if (enemyType === "runner" || enemyType === "goblin") strike.sample = "slash";
      else if (enemyType === "brute" || enemyType === "warden") strike.sample = "hit";
    }
    const previous = this.pending.get(strike.id);
    if (!previous || previous.distance > strike.distance) this.pending.set(strike.id, strike);
  }

  flush(emit: (strike: Strike) => void) {
    for (const strike of this.pending.values()) emit(strike);
    this.pending.clear();
  }
}

export function strikeLayers({id, sample, distance, large, pan}: Strike,
                             play: (name: Sample, gain: number, rate: number, delay: number, pan: number, group: string) => void) {
  const gain = (large ? .76 : id === "enemy_swing" ? .32 : .42) / (1 + distance * (large ? .031 : .059));
  if (sample === "thunder") {
    // The local electrical snap follows the flash. Sound travels one metre
    // in ~3 ms. Off-axis lightning has a softer crack and wider, lower roll.
    const lag = Math.min(.19, distance / 343);
    play("arc", gain * .58 / (1 + distance * .12), 1.05, 0, pan, "sky-crack");
    const tail = id === "arena_tempest" && distance > 9 ? "arena-tempest" : "thunder";
    play(tail, gain, .99 - lag * 1.3, .02 + lag, pan * .61, "sky-thunder");
    return;
  }
  play(sample, gain, large ? .94 : 1.05, 0, pan, "strike-" + sample);
  if (id === "boss_cleave" || id === "enemy_pierce") play("block", .62 * gain, .81, .049, pan, "strike-edge");
  if (id === "boss_triple_meteor" || id === "enemy_small_meteor" || id === "boss_briar_wall")
    play("earth", .62 * gain, .86, 0, pan, "strike-debris");
  if (id === "boss_breaths") play("beast", .57 * gain, .78, 0, pan, "strike-roar");
}
