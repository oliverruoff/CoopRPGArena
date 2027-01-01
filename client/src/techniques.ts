// Contact time is a fraction of the full wind-up, release and recovery.
type Motion =
  | "cut"
  | "chop"
  | "jab"
  | "cross"
  | "spin"
  | "brace"
  | "rush"
  | "stomp"
  | "kick"
  | "shoot"
  | "loft"
  | "plant"
  | "evade"
  | "invoke"
  | "thrust"
  | "raise"
  | "spread"
  | "pull"
  | "claw";
type Effect =
  | "steel"
  | "quake"
  | "ward"
  | "wind"
  | "shot"
  | "volley"
  | "trap"
  | "haste"
  | "sun"
  | "mend"
  | "curse"
  | "frost"
  | "flame"
  | "nova"
  | "blink"
  | "arcane"
  | "venom"
  | "knives"
  | "shade"
  | "leaf"
  | "stars"
  | "talon"
  | "storm"
  | "tide"
  | "totem"
  | "shield"
  | "seal";
export interface Technique {
  motion: Motion;
  effect: Effect;
  tint: string;
  ms: number;
  radius: number;
  contact: number;
}
const skill = (motion: Motion, effect: Effect, tint: string, ms: number, radius = 1, contact = 0.42): Technique => ({
  motion,
  effect,
  tint: "#" + tint,
  ms,
  radius,
  contact,
});

export const techniques: Record<string, Technique> = {
  warrior_spell_reflection: skill("brace","ward","8adaff",850,1.3,.25),
  warrior_intervene: skill("rush","wind","ffb74a",440,1.2,.25),
  hunter_call_wolf: skill("raise","leaf","eac680",850,1.3),
  hunter_hunters_mark: skill("thrust","shot","ff4031",610,.75,.22),
  priest_mind_flay: skill("invoke","curse","c252ff",600,1.2),
  priest_vampiric_embrace: skill("spread","shade","992aff",890,1.4),
  mage_polymorph: skill("thrust","arcane","dfa2ff",720,1.3),
  mage_mirror_image: skill("spread","blink","81caff",680,1.6,.27),
  mage_silence: skill("thrust","arcane","bc92ff",460,.9,.16),
  rogue_kick: skill("kick","wind","ffb650",420,.8,.36),
  rogue_blind: skill("jab","wind","ffc361",460,1.2,.18),
  rogue_dismantle: skill("cross","steel","ff8959",490,1.1,.29),
  druid_cyclone: skill("raise","wind","a8ffae",810,1.26),
  druid_wild_charge: skill("rush","leaf","bbff50",560,1.44,.28),
  shaman_grounding_totem: skill("plant","totem","75dcff",750,1.28),
  shaman_spirit_wolves: skill("spread","tide","42ffe3",930,1.5),
  paladin_hand_of_freedom: skill("raise","sun","ffa42a",670,1.4,.23),
  paladin_blessing_of_kings: skill("raise","seal","ffca33",880,1.44,.27),
  deathknight_death_pact: skill("pull","curse","fb2044",840,1.15,.28),
  deathknight_army_of_the_dead: skill("plant","storm","47dbff",860,1.93),
  warlock_demonic_circle: skill("plant","blink","85ff2a",810,1.42,.2),
  warlock_summon_succubus: skill("spread","curse","fe3192",940,1.51),
  deathknight_auto: skill("cut","steel","57bcff",690,1.02),
  deathknight_rune_strike: skill("chop","frost","279fff",765,1.46),
  deathknight_death_grip: skill("pull","shade","784aff",660,1.54,.21),
  deathknight_blood_presence: skill("brace","seal","ff1744",850,1.24),
  deathknight_plague_presence: skill("raise","venom","87ff29",780,1.47),
  deathknight_frost_presence: skill("plant","ward","68dfff",910,1.41),
  deathknight_howling_blast: skill("stomp","frost","83cfff",850,4),
  deathknight_bone_aegis: skill("brace","ward","a4caff",760,1.6),
  deathknight_soul_reaper: skill("cut","shade","6c67ff",850,1.95,.51),
  deathknight_chains_of_ice: skill("thrust","frost","72fcff",540,1.32),
  warlock_auto: skill("thrust","shade","bd62ff",480,.61),
  warlock_shadow_bolt: skill("thrust","shade","a22bfe",690,1.48),
  warlock_corruption: skill("pull","curse","c14bff",710,1.3),
  warlock_fear: skill("spread","shade","e73784",915,1.82),
  warlock_summon_imp: skill("plant","flame","ff4411",1080,1.52),
  warlock_summon_warden: skill("raise","nova","8449ff",1130,1.75),
  warlock_immolate: skill("thrust","flame","ff5123",770,1.53),
  warlock_soul_harvest: skill("pull","curse","ff1c78",820,1.83),
  warlock_siphon_life: skill("invoke","venom","87f540",865,1.33),
  warlock_hellfire: skill("spread","flame","ff361a",875,4),
  warrior_auto: skill("cut", "steel", "ffcf88", 530, 0.72),
  warrior_strike: skill("cut", "steel", "ff9832", 625, 1.3),
  warrior_taunting_blow: skill("jab", "quake", "ff4833", 540, 1.45),
  warrior_whirlwind: skill("spin", "wind", "ffac50", 3000, 2.8, 0.07),
  warrior_shield_wall: skill("brace", "ward", "90dfff", 970, 1.3),
  warrior_concussive_slam: skill("chop", "quake", "ffad3d", 810, 1.9, .52),
  warrior_charge: skill("rush", "quake", "ff2412", 370, 1.65, 0.16),
  warrior_thunder_clap: skill("stomp", "quake", "8ccfff", 700, 4),
  warrior_execute: skill("chop", "steel", "ff351f", 840, 1.9, 0.49),
  warrior_heroic_leap: skill("chop", "quake", "ff7025", 1050, 3.5, 0.686),

  hunter_auto: skill("shoot", "shot", "ffe8a5", 415, 0.52),
  hunter_power_shot: skill("shoot", "shot", "ff6829", 620, 1.4),
  hunter_quick_shot: skill("shoot", "shot", "bdff73", 365, 0.8),
  hunter_multishot: skill("shoot", "shot", "87ffae", 505, 3.6),
  hunter_snare_trap: skill("plant", "trap", "ffbd64", 720, 2.2),
  hunter_adrenaline: skill("raise", "haste", "c7ff43", 650, 1.2),
  hunter_arrow_barrage: skill("loft", "volley", "ffe066", 880, 5.2, 0.46),
  hunter_explosive_shot: skill("shoot", "flame", "ff6715", 565, 3.2),
  hunter_disengage: skill("evade", "wind", "eed595", 490, 2.6, 0.18),
  hunter_raptor_strike: skill("jab", "steel", "caff8c", 510, 1.15),

  priest_auto: skill("thrust", "sun", "ffe097", 460, 0.55),
  priest_heal: skill("invoke", "mend", "ffdc73", 750, 1.6),
  priest_smite: skill("thrust", "sun", "fff299", 560, 1.15),
  priest_renew: skill("raise", "mend", "acff96", 640, 1.15),
  priest_sanctify: skill("spread", "seal", "ffda59", 880, 5),
  priest_barrier: skill("thrust", "ward", "ffe599", 660, 1.5),
  priest_resurrection: skill("raise", "sun", "fff7ce", 1160, 2.1),
  priest_shadow_word_pain: skill("pull", "curse", "c252ff", 635, 1.35),
  priest_holy_nova: skill("spread", "sun", "fff274", 690, 5),
  priest_leap_of_faith: skill("pull", "wind", "ffdf84", 660, 1.4),

  mage_auto: skill("thrust", "arcane", "76caff", 470, 0.55),
  mage_fireball: skill("thrust", "flame", "ff5219", 655, 1.65),
  mage_conjure_food: skill("invoke", "mend", "ffbc53", 850, 1.45),
  mage_frostbolt: skill("thrust", "frost", "5bddff", 610, 1.35),
  mage_frost_nova: skill("spread", "frost", "91eeff", 715, 6),
  mage_frost_shield: skill("raise", "frost", "62e1ff", 660, 1.28, .27),
  mage_meteor: skill("pull", "flame", "ff8a24", 920, 3.5),
  mage_arcane_blast: skill("spread", "nova", "cf67ff", 595, 4),
  mage_blink: skill("evade", "blink", "7aafff", 385, 1.4, 0.15),
  mage_ice_block: skill("brace", "frost", "b0ffff", 830, 1.25),
  mage_arcane_missiles: skill("invoke", "arcane", "c77fff", 540, 1.3),
  mage_cone_of_cold: skill("thrust", "frost", "66cfff", 545, 3.8),
  mage_blizzard: skill("raise", "frost", "91caff", 870, 4.5),
  mage_flamestrike: skill("plant", "flame", "ff7526", 740, 3.4),
  mage_dragons_breath: skill("rush", "flame", "ff4a13", 645, 4.5, 0.27),

  rogue_auto: skill("cut", "steel", "64ff9d", 355, 0.63),
  rogue_backstep: skill("jab", "shade", "ae68ff", 410, 1.3),
  rogue_poisoned_blades: skill("cross", "venom", "87ff26", 570, 1.28),
  rogue_kidney_shot: skill("jab", "steel", "ffb466", 410, 1.1),
  rogue_blade_flurry: skill("spin", "wind", "bf8dff", 3000, 2.7, 0.06),
  rogue_vanish: skill("evade", "shade", "a148ec", 525, 1.6, 0.21),
  rogue_sprint: skill("rush", "haste", "ae83ff", 465, 1.1),
  rogue_eviscerate: skill("cross", "steel", "ff3166", 545, 1.6),
  rogue_fan_of_knives: skill("spread", "knives", "c9e6ff", 490, 5),
  rogue_shadowstep: skill("jab", "blink", "923bff", 420, 1.55, 0.24),

  druid_auto: skill("cut", "leaf", "c4ff7c", 500, 0.7),
  druid_bear_form: skill("spread", "quake", "f7a458", 725, 1.95),
  druid_cat_form: skill("evade", "leaf", "b0ff48", 510, 1.55),
  druid_tree_form: skill("spread", "leaf", "75ff92", 780, 1.85, .09),
  druid_owl_form: skill("spread", "stars", "99a4ff", 730, 1.9, .09),
  druid_bloom: skill("invoke", "leaf", "73ff9a", 710, 1.46, .33),
  druid_starfire: skill("raise", "stars", "91c8ff", 780, 1.5, .34),
  druid_moonfire: skill("pull", "stars", "8ccaff", 690, 1.4),
  druid_maul: skill("claw", "talon", "ff9442", 640, 1.45),
  druid_bear_bash: skill("stomp", "quake", "ffb43b", 745, 3, .46),
  druid_rake: skill("claw", "talon", "ff4c34", 395, 1.15),
  druid_maim: skill("claw", "talon", "48ffca", 325, 1.4, .45),
  druid_rejuvenation: skill("invoke", "leaf", "77ff83", 690, 1.45),
  druid_starfall: skill("raise", "stars", "799fff", 910, 8),
  druid_wild_growth: skill("spread", "leaf", "73ef45", 820, 7),

  shaman_auto: skill("cut", "steel", "7eefff", 520, 0.75),
  shaman_lightning_bolt: skill("thrust", "storm", "7aeaff", 580, 1.2),
  shaman_healing_wave: skill("invoke", "tide", "4bffcf", 740, 1.8),
  shaman_chain_heal: skill("spread", "tide", "43ffcf", 760, 1.45, .26),
  shaman_primal_strike: skill("chop", "storm", "77ffba", 690, 1.55),
  shaman_chain_lightning: skill("spread", "storm", "7798ff", 715, 2.4),
  shaman_healing_stream_totem: skill("plant", "totem", "47ffe5", 780, 1.6),
  shaman_searing_totem: skill("plant", "totem", "ff6a2f", 680, 1.35),
  shaman_earthbind_totem: skill("plant", "totem", "ffc053", 850, 2.1),
  shaman_frost_shock: skill("thrust", "frost", "6beaff", 485, 1.55),
  shaman_thunderstorm: skill("raise", "storm", "5ac7ff", 790, 5.5),
  shaman_riptide: skill("pull", "tide", "4ebaff", 635, 1.3),

  paladin_auto: skill("chop", "steel", "ffe78e", 665, 0.85),
  paladin_judgement: skill("chop", "sun", "ffb136", 795, 1.85),
  paladin_flash_of_light: skill("thrust", "mend", "fff6af", 590, 1.35),
  paladin_holy_shock: skill("thrust", "sun", "ffdc68", 480, 1.45, .14),
  paladin_consecration: skill("plant", "seal", "ffbe39", 820, 4),
  paladin_hammer_of_justice: skill("chop", "quake", "fff168", 730, 1.65),
  paladin_divine_shield: skill("brace", "ward", "ffcc53", 830, 1.65),
  paladin_lay_on_hands: skill("invoke", "sun", "fff5bb", 890, 2.35),
  paladin_blessing_of_might: skill("raise", "seal", "ff9e38", 810, 1.5),
  paladin_divine_storm: skill("spin", "sun", "ffcb32", 925, 4.5, 0.23),
  paladin_avengers_shield: skill("cut", "shield", "ffcc51", 620, 1.25),
};
export type Action = {
  id: string;
  skill: Technique;
  start: number;
  side: number;
  target?: string;
  point?: import("@babylonjs/core").Vector3;
  jumps?: import("@babylonjs/core").Vector3[];
};
export const smooth = (n: number) => {
  const x = Math.max(0, Math.min(1, n));
  return x * x * (3 - 2 * x);
};
