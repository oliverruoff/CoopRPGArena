// Silhouettes sized for the smallest buff chip. Cache the painted sigil once per spell.
const art: Record<string, [string, string]> = {
  warrior_spell_reflection: ["47caff", "M11 14L32 6L53 14Q53 42 32 54Q11 42 11 14M29 15L17 29L29 41V33Q38 32 45 39Q43 25 29 24Z"],
  warrior_intervene: ["ff9f40", "M3 19H31L17 25H8ZM1 31H24L12 37H4ZM9 43H26L17 49H12ZM23 30L39 10L59 18L52 39L32 53Z M33 29H48V34H33ZM38 24H43V39H38Z"],
  hunter_call_wolf: ["adc7d0", "M8 6L24 16L32 13L40 16L56 6L52 27L57 38L46 36L40 50L32 55L24 50L18 36L7 38L12 27ZM15 25L27 29L27 34L20 32ZM49 25L37 29L37 34L44 32ZM26 43H38L32 50Z"],
  hunter_hunters_mark: ["ff4935", "M7 8L32 20L57 8L34 35H30ZM13 23A22 22 0 1 0 51 23L46 29A16 16 0 1 1 18 29ZM29 41H35V57H29Z"],
  priest_mind_flay: ["bb63ff", "M7 22Q32 -5 57 22Q32 47 7 22M22 22A10 10 0 1 0 42 22A10 10 0 1 0 22 22M30 15L36 22L30 29ZM21 36Q36 47 14 55Q24 47 21 36M34 36Q29 46 40 56Q24 51 34 36M44 34Q56 42 46 51Z"],
  priest_vampiric_embrace: ["d82b92", "M31 22Q18 7 5 10L13 34L18 28L24 40L30 36L32 54L39 36L45 40L49 28L54 34L60 10Q45 7 31 22M16 17L28 25L25 30ZM49 17L36 25L39 30Z"],
  mage_polymorph: ["ef91ff", "M13 21Q8 10 24 11Q30 1 41 11Q57 8 52 21Q66 26 53 37Q56 49 42 47Q31 60 22 47Q7 49 12 37Q-1 24 13 21M11 24L21 33Q32 62 43 33L53 24L41 26Q32 19 23 26ZM23 29H27V34H23ZM37 29H41V34H37Z"],
  mage_mirror_image: ["52e5ff", "M32 5L46 25L39 45L32 52L25 45L18 25ZM24 26L30 28V33L25 31ZM40 26L34 28V33L39 31ZM15 15L4 29L13 46L20 40L14 25L19 18ZM49 15L60 29L51 46L44 40L50 25L45 18Z"],
  rogue_blind: ["efb964", "M5 31Q25 8 48 20L42 25Q29 17 24 30L17 37ZM59 31Q39 54 16 42L22 37Q35 45 40 32L47 25ZM8 51L51 7L56 12L13 56Z"],
  rogue_dismantle: ["ff6744", "M6 6L18 10L45 37L51 31L54 35L49 41L58 50L52 56L43 47L37 53L33 49L39 43L10 15ZM58 6L54 17L40 30L34 24L47 10ZM24 34L30 40L25 44L30 50L26 54L20 48L12 56L6 50L14 42L9 36L13 32L19 38Z"],
  druid_cyclone: ["64eedc", "M5 17C12 3 65 4 57 17Q50 29 12 27C55 20 62 10 5 17M6 21L36 20Q13 28 6 21M10 31Q44 32 52 23Q53 37 19 39ZM21 43L44 37Q39 51 27 55L32 46Z"],
  druid_wild_charge: ["c4ff55", "M13 47Q12 39 27 29Q32 26 37 29Q52 39 51 47Q50 54 32 48Q14 54 13 47M6 16Q21 19 19 32Q8 34 6 16M22 5Q34 16 27 24Q17 22 22 5M42 5Q47 22 37 24Q30 16 42 5M58 16Q56 34 45 32Q43 19 58 16"],
  shaman_grounding_totem: ["44baff", "M7 16L26 21L23 28L6 24ZM57 16L40 21L37 28L58 24ZM19 31H45L42 48H22ZM27 35L32 43L37 35ZM17 51H47V55H17ZM35 3L24 17L32 16L28 28L43 11L35 12Z"],
  shaman_spirit_wolves: ["6affa7", "M4 8L22 18L29 13L27 32L18 45L10 33ZM10 22L20 26L19 31ZM60 8L42 18L35 13L37 32L46 45L54 33ZM54 22L44 26L45 31ZM32 31L38 44L32 55L26 44Z"],
  paladin_hand_of_freedom: ["ffb432", "M9 49Q30 38 31 16L60 7Q56 20 37 21L54 19Q50 30 33 30L47 29Q43 40 26 40L39 39Q29 52 9 49ZM4 30L13 27L17 13L20 27L27 30L19 33L16 43L13 33Z"],
  paladin_blessing_of_kings: ["ffbd2c", "M6 14L21 26L32 7L43 26L58 14L50 42H14ZM26 31L32 38L38 31L32 24ZM14 45H50V51H14Z"],
  deathknight_death_pact: ["ff204e", "M31 53Q-9 22 14 12Q23 7 32 19Q41 7 50 12Q73 22 31 53M32 20L23 34L33 32L28 46L42 27L33 28Z"],
  deathknight_army_of_the_dead: ["6bcfff", "M22 53L8 32L8 20L16 29L21 33L16 16L18 7L24 13L29 29L29 10L34 4L37 11L36 29L44 13L51 9L50 19L43 34L54 23L59 25L52 39L41 53ZM29 36H42L34 42L37 41L29 49L32 40H26Z"],
  warlock_demonic_circle: ["69ff36", "M6 30A26 24 0 1 0 58 30A26 24 0 1 0 6 30M10 30A22 20 0 1 0 54 30A22 20 0 1 0 10 30M14 22L50 22L32 48ZM24 27L40 27L32 39ZM32 11L38 19H26Z"],
  warlock_summon_succubus: ["ff4894", "M11 4Q7 23 25 19L32 23L39 19Q57 23 53 4Q65 21 48 27L57 35L46 34L42 44L32 53L22 44L18 34L7 35L16 27Q-1 21 11 4M19 27L30 32L28 36L23 35ZM45 27L34 32L36 36L41 35ZM26 42H38L32 46Z"],
};

const cache = new Map<string,string>();
export function sigil(id: string) {
  if (!Object.hasOwn(art, id)) return "";
  if (!cache.has(id)) {
    const [tint, d] = art[id];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="a"><stop stop-color="#${tint}"/><stop offset="1" stop-color="#09081d"/></radialGradient>
        <linearGradient id="b" x2=".24" y2="1"><stop stop-color="#fff"/><stop offset=".62" stop-color="#fffadf"/><stop offset="1" stop-color="#${tint}"/></linearGradient>
      </defs>
      <rect width="64" height="64" fill="url(#a)"/>
      <path d="M0 56L64 5L13 54L64 32L0 61Z" fill="#${tint}" opacity=".36"/>
      <path d="${d}" fill-rule="evenodd" stroke="#130d28" stroke-width="2.6" stroke-linejoin="round" fill="url(#b)" paint-order="stroke"/>
    </svg>`;
    cache.set(id, "url('data:image/svg+xml," + encodeURIComponent(svg) + "')");
  }
  return cache.get(id)!;
}

export type Visibility = {stealthed?: boolean; activeEffects?: {abilityId:string; sourceId:string}[]};
export function concealedFrom(p: Visibility, viewer: string) {
  // Combat line of sight is measured from the fighter. The camera has its own view.
  return p.stealthed && !p.activeEffects?.some(e =>
    e.abilityId === "hunter_hunters_mark" && e.sourceId === viewer);
}
