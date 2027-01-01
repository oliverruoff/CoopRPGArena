// Silhouettes share a 64-unit canvas. Keep the lower edge clear for hotbar labels.
const ink = "#100d20", light = "#fff8d8", metal = "url(#metal)", gem = "url(#gem)";
const red = "#ff4534", amber = "#ff9629", gold = "#ffd042", blue = "#429bff",
  frost = "#43eeff", green = "#65e563", teal = "#2ce4a6", purple = "#ae66ff",
  pink = "#ff4fa6", blood = "#ff2850", silver = "#b4d7ed";

function shape(d: string, fill = metal, edge = 2.4) {
  return `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${edge}" stroke-linejoin="round"/>`;
}
function line(d: string, color = light, width = 3) {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function dot(x: number, y: number, r: number, color = metal, edge = 2) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${ink}" stroke-width="${edge}"/>`;
}
function at(body: string, x = 32, y = 31, scale = 1, angle = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(-32 -32)">${body}</g>`;
}
const mirror = (body: string) => body + `<g transform="translate(64 0) scale(-1 1)">${body}</g>`;
const around = (part: string, n: number, radius: number, scale: number) =>
  Array.from({length: n}, (_,i) => at(at(part,32,32-radius,scale),32,32,1,360*i/n)).join("");
const star = shape("M32 4L38 24L57 31L38 38L32 60L26 38L7 31L26 24Z");
const hit = shape("M31 4L38 18L55 9L46 27L61 34L43 38L50 56L33 45L21 59L20 42L3 45L15 30L4 15L25 20Z",gem);
const cross = shape("M25 9H39V24H55V39H39V54H25V39H9V24H25Z");
const healingArc = "M12 41Q9 12 32 19Q55 12 52 41";
const shield = shape("M32 5Q43 13 54 12Q55 43 32 57Q9 43 10 12Q21 13 32 5Z") +
  shape("M32 12L47 18Q47 37 32 49Q17 37 17 18Z",gem,1.6);
const sword = shape("M32 3L40 16L36 42H28L24 16Z") + line("M32 11V40", "#577493",2) +
  shape("M17 34L26 38H38L47 34L45 44H36V56L32 60L28 56V44H19Z",gold) + dot(32,41,4,gem);
const dagger = shape("M32 3Q44 19 36 39L28 39L25 22Z") +
  shape("M20 34Q32 41 44 34L42 42L36 44L35 58H29L28 44L22 42Z",gem);
const hammer = shape("M28 17H36V54L32 59L28 54Z",gem) +
  shape("M9 10L19 13L32 9L45 13L55 10V32L45 29H19L9 32Z") + shape("M32 11L41 20L32 30L23 20Z",gem);
const arrow = shape("M32 3L45 24L35 21V43L42 49V59L32 53L22 59V49L29 43V21L19 24Z");
const bolt = shape("M31 5H49L36 24H50L19 59L26 36H13Z");
const shard = shape("M32 4L43 30L32 57L21 30Z") + shape("M32 8L40 30L32 49Z",gem,0);
const flake = around(line("M32 56V10M19 22L32 32L45 22",ink,11)+line("M32 56V10M19 22L32 32L45 22",light,6),6,13,.63)+dot(32,31,7,gem);
const heart = shape("M32 54C-14 23 19 -3 32 18C45 -3 78 23 32 54Z",blood)+line("M14 25Q14 17 21 17",light,4);
const drop = shape("M32 4C29 11 13 26 13 37A19 19 0 0 0 51 37C51 26 35 11 32 4Z",gem)+line("M24 28Q14 44 30 48",light,4);
const flame = shape("M33 3C51 15 36 21 47 28L51 17C66 43 49 57 32 57C11 57 3 39 15 20L21 31C23 21 35 19 33 3Z",gem) +
  shape("M34 22Q35 33 25 37L24 30C10 57 48 65 44 38L39 42Q43 32 34 22Z",light,0);
const motion = shape("M3 16H37L31 22ZM1 28H40L33 36ZM5 43H36L26 49Z",gem,1);
const sweep = shape("M4 35Q6 13 38 8Q18 14 17 25Q22 38 59 19C55 42 17 37 8 49L16 38Z");
const gust = sweep+shape("M10 49Q40 44 56 33Q50 53 24 56L32 48Z",gem);
const eye = shape("M3 31Q32 -2 61 31Q32 64 3 31Z")+dot(32,31,12,gem)+dot(32,31,6,ink)+dot(28,27,3,light,0);
const hood = shape("M32 5Q52 10 55 44L43 40L32 56L21 40L9 44Q12 10 32 5Z",gem) +
  shape("M17 31L32 19L47 31L32 50Z",ink) + mirror(shape("M20 30L30 33V37L23 35Z",light,0));
const skull = shape("M21 45L12 39L11 24Q12 8 32 8Q52 8 53 24L52 39L43 45V54H21Z") +
  mirror(shape("M17 26L29 30Q29 42 17 36Z", ink,1)) + line("M28 49V54M36 49V54M31 42L32 40L33 42", ink,3);
const leaf = shape("M9 49Q-1 16 33 15L54 6Q60 54 15 51Z",gem) + line("M6 57L44 20M23 39L22 29M31 33H41",light,4);
const wings = mirror(shape("M31 27L5 9Q3 25 19 30L8 28Q11 38 23 39L16 40Q22 48 32 45Z"));
const paw = shape("M11 45Q30 9 51 42Q58 57 33 51Q6 59 11 45Z")+
  dot(12,26,6)+dot(25,15,7)+dot(40,15,7)+dot(53,26,6);
const wolf = shape("M7 6L23 16L32 13L41 16L57 6L52 28L57 39L46 37L38 54H26L18 37L7 39L12 28Z")+
  mirror(shape("M12 14L21 21L15 23ZM16 26L28 30L27 35L20 33Z",ink,1))+shape("M25 42H39L32 49Z",ink);
const snow = around(at(shard,32,32,1,15),6,18,.37);
const crack = line("M5 51L19 45L27 48L32 41L36 47L51 43L59 52M32 43L26 55",light,3);
const totem = shape("M19 25H45V46L51 54H13L19 46Z",gem)+shape("M12 28L31 33L52 28L48 39L32 45L16 39Z")+
  mirror(shape("M19 34L29 36V40L22 38Z",ink,0))+line("M21 49H43",gold,3);
const sprout = shape("M32 52Q34 22 8 21Q8 40 27 41L28 55ZM32 40Q27 12 55 9Q57 33 32 40Z");
const fist = shape("M12 32L10 17L18 13L22 16L24 9L31 8L35 13L41 10L46 17L52 17L55 33L46 45L45 56H21L19 45L9 39L5 29Z") +
  line("M21 17L23 28M34 14L35 26M45 17L46 26M11 32L28 29L34 34L23 39",ink,3);
const ring = (r = 22) => dot(32,31,r,metal)+dot(32,31,r-6,ink,1);
const spark = at(star,48,15,.43);
const slash = shape("M6 50Q24 6 55 7Q33 16 6 50Z");
const healMark = at(cross,45,38,.51);
const flash = at(hit,32,31,1.05);
const triple = (part:string) => at(part,14,30,.63,-31)+at(part,50,30,.63,31)+at(part,32,28,.82);
const art: Record<string, [string,string]> = {
  warrior_strike: [amber,at(slash,28,29,.92)+at(sword,33,30,1.06,43)],
  warrior_taunting_blow: [red,at(hit,21,35,.68)+at(fist,35,34,.86,-22)+line("M46 7V20M46 26V27",light,5)],
  warrior_whirlwind: [silver,at(sword,32,32,1,-42)+at(gust,32,31,1.08,-12)],
  warrior_shield_wall: [blue,mirror(at(shield,12,30,.61))+at(shield,32,32,.98)+line("M32 18V42",light,4)],
  warrior_concussive_slam: [amber,crack+at(hammer,32,26,.76,149)+spark],
  warrior_charge: [red,motion+at(shield,38,31,.91,18)+at(arrow,38,28,.47,90)],
  warrior_thunder_clap: [blue,crack+mirror(at(bolt,21,24,.78,15))],
  warrior_execute: [blood,at(skull,26,37,.79)+at(shape("M28 9H35V58H28Z",gold)+shape("M7 7Q32 21 56 7Q47 37 32 30Q17 37 7 7Z"),34,28,.98,44)],
  warrior_heroic_leap: [gold,crack+shape("M5 43Q16 -9 48 18L52 9L58 34L34 27L42 23Q24 7 5 43Z")],
  warrior_spell_reflection: [frost,at(shield,37,29,.97)+shape("M27 16L7 29L27 42V34Q43 33 53 46Q49 22 27 24Z")],
  warrior_intervene: [teal,motion+at(shield,38,31,.93,16)+at(cross,39,29,.46)],
  hunter_power_shot: [amber,shape("M10 10Q57 8 55 54L39 33L26 29Z",gem)+line("M9 9L13 51L55 55",light,2)+at(arrow,32,31,1.16,45)],
  hunter_quick_shot: [green,motion+at(arrow,33,30,1,-295)],
  hunter_multishot: [amber,triple(arrow)],
  hunter_snare_trap: [amber,shape("M6 18L18 26L21 15L31 27L39 15L46 27L58 18L55 41L43 32L39 46L31 34L22 46L18 34L7 43Z")+line("M9 48Q32 57 55 48",gold,4)],
  hunter_adrenaline: [red,heart+line("M4 33H19L26 23L32 43L40 27L44 33H60",ink,7)+line("M4 33H19L26 23L32 43L40 27L44 33H60")],
  hunter_arrow_barrage: [green,at(arrow,13,25,.66,-158)+at(arrow,32,32,.82,-158)+at(arrow,50,22,.58,-158)+crack],
  hunter_explosive_shot: [red,at(hit,42,21,.72)+at(arrow,27,34,.96,45)],
  hunter_disengage: [teal,shape("M30 7L4 28L30 49V36L52 36L59 20H30Z")+line("M42 43L51 49M34 49L39 56",gold,4)],
  hunter_raptor_strike: [amber,at(dagger,32,30,1,55)+shape("M10 6Q61 30 43 55L39 43L30 47L36 34Z")],
  hunter_call_wolf: [silver,wolf],
  hunter_hunters_mark: [red,ring(21)+dot(32,31,7,red)+line("M32 4V19M32 43V58M5 31H20M44 31H59",light,4)],
  priest_heal: [teal,cross+spark],
  priest_smite: [gold,at(hit,32,44,.61)+at(bolt,33,25,.88,16)],
  priest_renew: [green,shape("M14 28A18 18 0 0 1 43 16L36 22L56 25L54 5L49 10A26 26 0 0 0 5 28ZM50 34A18 18 0 0 1 21 46L28 40L8 37L10 57L15 52A26 26 0 0 0 59 34Z")+at(cross,32,31,.5)],
  priest_sanctify: [gold,shape("M4 44Q29 26 60 44Q33 63 4 44Z",gem)+at(cross,32,24,.79)+line("M10 29V17M54 29V17",light,3)],
  priest_barrier: [blue,shape("M4 48C3 -2 61 -2 60 48L51 45C52 9 12 9 13 45Z")+at(cross,32,36,.57)],
  priest_resurrection: [gold,wings+at(arrow,32,28,.88)+line("M17 54H47",light,4)],
  priest_shadow_word_pain: [purple,at(skull,32,30,.88)+at(bolt,36,32,.9,-8)],
  priest_holy_nova: [gold,around(shard,8,21,.32)+at(cross,32,31,.74)],
  priest_leap_of_faith: [teal,wings+at(heart,32,35,.65)+at(star,32,15,.42)],
  priest_mind_flay: [purple,at(eye,32,22,.92)+mirror(line("M20 36Q10 45 21 50",light,3))+line("M32 35L28 44L35 48L31 56",pink,5)],
  priest_vampiric_embrace: [pink,shape("M31 25L5 9L9 40L17 32L22 44L32 39L42 44L47 32L55 40L59 9Z",gem)+at(heart,32,37,.66)+at(cross,32,35,.32)],
  mage_fireball: [red,shape("M8 53L8 16L18 24L21 5L39 26L56 22Q54 62 8 53Z",gem)+at(flame,32,31,.99,45)+dot(23,39,9,light,1)],
  mage_conjure_food: [amber,shape("M8 27Q30 9 56 26V43Q33 62 8 44Z","#d5752a")+shape("M8 27Q9 11 34 12Q58 13 56 27Q54 43 29 40Q9 40 8 27Z","#ffcc79")+line("M12 30C19 42 57 33 49 23C45 16 21 15 20 25Q19 32 37 26","#813017",3.5)+spark],
  mage_frostbolt: [frost,at(motion,27,34,1,-45)+at(shard,35,27,1.14,45)+at(shard,16,24,.5,45)+at(shard,43,45,.4,45)],
  mage_frost_nova: [frost,flake+at(star,32,31,.35)],
  mage_frost_shield: [blue,shield+at(flake,32,29,.58)+mirror(at(shard,9,16,.47,-26))],
  mage_meteor: [amber,shape("M10 31L31 7L30 19L57 4L49 25L60 23L32 51Z",gem)+dot(22,39,16,"#a73729")+shape("M11 39L19 27L33 33L24 35L27 43L16 48Z",gold,1)+line("M38 27L49 15",light,3)],
  mage_arcane_blast: [purple,hit+at(star,32,31,.89)+dot(32,31,6,light,1)],
  mage_blink: [blue,motion+at(hood,38,31,.93)+at(star,18,33,.52)],
  mage_ice_block: [frost,shape("M8 18L32 5L56 18V46L32 57L8 46Z",gem)+line("M9 18L32 30L55 18M32 30V54",light,3)+line("M16 28V40L22 44",light,3)+spark],
  mage_arcane_missiles: [pink,at(triple(shard),33,31,1,39)+dot(12,46,6,gem)+dot(24,52,3)],
  mage_cone_of_cold: [blue,shape("M6 48L42 6Q60 18 58 47Z",gem)+at(flake,41,28,.62)+line("M6 48L26 39",light,3)],
  mage_blizzard: [blue,shape("M8 29Q1 13 19 14Q32 -3 44 14Q63 10 56 29Z")+at(shard,14,39,.48,18)+at(shard,31,44,.58,18)+at(shard,49,39,.48,18)],
  mage_flamestrike: [amber,at(flame,32,25,.89)+crack+line("M7 17L10 34M56 11L54 33",gold,3)],
  mage_dragons_breath: [red,shape("M3 5L20 12L37 7L31 17L47 28L38 35L25 25L29 37L9 51L14 29L6 24L15 21Z")+dot(24,18,3,red,1)+at(flame,46,43,.63,140)],
  mage_polymorph: [pink,shape("M9 26Q3 14 19 13Q23 3 33 9Q44 3 48 14Q62 14 55 27Q65 37 51 39Q48 53 34 50Q18 57 14 43Q0 41 9 26Z")+shape("M10 25L24 27Q32 21 40 27L54 25L43 34Q31 60 21 34Z",ink)+mirror(dot(26,32,2.4,light,0))+spark],
  mage_mirror_image: [frost,mirror(at(hood,16,27,.56))+at(hood,32,36,.82)],
  mage_silence: [purple,shape("M5 31Q22 15 32 22Q42 15 59 31Q32 61 5 31Z")+line("M8 31Q32 36 56 31",ink,4)+line("M12 52L52 9",ink,11)+line("M12 52L52 9",frost,6)],
  rogue_kick: [amber,at(hit,49,21,.48)+shape("M5 24L28 30L36 18L47 20L45 31L37 39L33 51L6 44Z")+shape("M14 24L22 26L21 48L12 46Z",gem)+line("M34 51L38 39L45 31L48 21",ink,4)],
  rogue_backstep: [purple,shape("M12 44Q12 8 41 11V4L59 17L40 30V21Q22 19 12 44Z",gem)+at(dagger,33,38,.78,66)],
  rogue_poisoned_blades: [green,at(dagger,26,28,.88,-38)+at(dagger,38,28,.88,38)+at(drop,32,41,.59)],
  rogue_kidney_shot: [amber,at(hit,42,23,.81)+at(fist,27,33,.86,51)],
  rogue_blade_flurry: [silver,around(at(dagger,32,32,1,54),4,14,.62)+dot(32,31,5,gem)],
  rogue_vanish: [purple,at(hood,32,27,1)+shape("M8 32L49 39L24 41L57 50L4 44Z",gem)+dot(51,26,4)+dot(10,52,3)],
  rogue_sprint: [green,motion+shape("M26 9L46 12L38 32L46 40L57 42L59 51H15L12 42L25 31Z")+line("M25 25L37 28M24 33L34 36",ink,3)],
  rogue_eviscerate: [blood,at(slash,26,24,1)+at(slash,37,35,1)+at(dagger,32,31,1,-41)],
  rogue_fan_of_knives: [silver,triple(dagger)+dot(32,49,5,gem)],
  rogue_shadowstep: [pink,at(hood,44,21,.58)+at(hood,20,39,.67)+shape("M31 51L41 40L41 45L57 36L48 55L45 51Z")],
  rogue_blind: [amber,eye+line("M10 53L54 9",ink,12)+line("M10 53L54 9",red,7)],
  rogue_dismantle: [red,at(sword,32,31,1,44)+shape("M9 13L20 9L24 21L36 24L25 36L21 24Z")+line("M9 9L55 54",ink,10)+line("M9 9L55 54",red,6)],
  druid_bear_form: [amber,mirror(dot(13,17,9,"#d18b53"))+dot(32,32,23,"#dba169")+mirror(dot(22,28,4,ink,1))+shape("M19 44Q19 30 32 34Q45 30 45 44Q33 60 19 44Z")+shape("M25 37H39L32 44Z",ink)],
  druid_cat_form: [gold,shape("M8 6L23 16L41 16L56 6L52 37L39 51L32 55L25 51L12 37Z",gem)+mirror(shape("M14 25L28 30L28 35L20 34Z",ink,1)+line("M8 38L23 40M12 46L23 43",light,2.5))+shape("M27 40H37L32 46Z",ink,1)+line("M32 16V23",ink,3)],
  druid_tree_form: [green,shape("M6 52L22 40L23 29L11 19L20 17L32 26L44 17L53 19L41 29L42 40L58 52L37 48L32 57L27 48Z","#b47036")+
    mirror(shape("M30 30Q8 31 4 14Q23 10 30 30Z",gem)+line("M10 19L25 25",light,2.2))+
    shape("M32 3Q13 19 32 29Q51 19 32 3Z",gem)+at(star,32,36,.36)],
  druid_owl_form: [purple,shape("M6 7L22 14L32 11L42 14L58 7L55 36L43 49L32 55L21 49L9 36Z",gem)+
    mirror(dot(21,30,11,light)+dot(22,30,7,gold,1.3)+dot(23,30,3.8,ink,0)+
      shape("M5 8L24 15L32 25L29 31L22 23L11 20Z"))+shape("M26 38L32 33L38 38L32 49Z",gold,1.7)+at(star,32,13,.29)],
  druid_bloom: [teal,mirror(shape("M4 35Q25 32 32 55Q10 59 4 35Z",green))+
    at(around(shape("M32 5Q8 24 32 59Q56 24 32 5Z","#ff9bb2",3),6,14,.49),32,26,.95)+
    dot(32,26,12,gold)+at(cross,32,26,.45)],
  druid_starfire: [blue,shape("M15 27L58 4L32 47L16 45Z",gem)+line("M34 30L52 11M39 18L25 24M35 41L44 27",frost,3)+
    at(hit,24,36,.82,13)+at(star,24,37,.67,12)+at(star,13,13,.29)+at(star,51,43,.32)],
  druid_moonfire: [blue,shape("M43 6Q6 38 55 45A25 25 0 1 1 43 6Z")+at(star,45,24,.53)],
  druid_maul: [red,paw+at(slash,35,32,.89)],
  druid_bear_bash: [amber,mirror(
    shape("M10 6H27L26 21Q34 25 29 38L17 43L5 38Q2 25 11 20Z","#bf6128")+
    shape("M8 11L28 14L27 21L7 18Z",gold)+
    shape("M6 32L12 30L10 43ZM14 32L21 32L17 46ZM23 30L29 32L25 43Z",metal,1.6)+
    line("M3 38L7 44",gold,3))+crack+at(star,32,44,.45)],
  druid_rake: [blood,at(slash,21,28,.86)+at(slash,33,32,.87)+at(slash,44,36,.8)],
  druid_maim: [teal,shape("M9 5Q15 35 58 45Q14 45 9 5ZM5 22Q14 45 46 54Q12 53 5 22ZM24 6Q33 24 57 33Q31 30 24 6Z")+
    at(hit,46,36,.57)+at(star,46,36,.54)],
  druid_rejuvenation: [green,leaf+healMark],
  druid_starfall: [purple,at(star,20,20,.61)+at(star,44,31,.65)+at(star,19,46,.42)+line("M27 12L31 5M49 19L56 8M28 37L34 31",frost,3)],
  druid_wild_growth: [teal,sprout+at(cross,46,43,.52)],
  druid_cyclone: [frost,shape("M4 13Q34 -2 60 13Q52 30 13 24Q49 22 49 14ZM8 24Q38 35 56 22Q51 38 20 37ZM17 39Q40 44 48 35L25 57L30 47Z")],
  druid_wild_charge: [green,motion+at(paw,39,29,.84,30)],
  druid_return: [teal,at(sprout,33,31,.8)+shape("M48 13A25 25 0 1 1 12 18L5 12L23 6L24 26L18 22A17 17 0 1 0 46 20Z")],
  shaman_lightning_bolt: [blue,at(bolt,32,31,1.08)+line("M10 19L18 23M45 45L54 49M18 10L21 15",frost,3)],
  shaman_healing_wave: [teal,shape("M4 51Q16 41 22 22Q35 1 54 18Q38 16 39 28Q40 44 60 48Q40 60 4 51Z",gem)+at(cross,25,33,.56)],
  shaman_chain_heal: [teal,line(healingArc,ink,8)+line(healingArc,green,5)+line(healingArc,light,1.8)+at(cross,12,41,.41)+at(cross,32,19,.55)+at(cross,52,41,.41)],
  shaman_primal_strike: [amber,at(hammer,32,31,1,39)+at(bolt,24,24,.75)],
  shaman_chain_lightning: [frost,shape("M11 11L31 23L24 25L47 33L42 22L57 31L51 54L28 42L35 38L11 31L16 23Z")+dot(11,13,7,gem)+dot(32,32,6,gem)+dot(51,50,7,gem)],
  shaman_healing_stream_totem: [teal,totem+at(cross,32,18,.64)],
  shaman_searing_totem: [red,totem+at(flame,32,17,.61)],
  shaman_earthbind_totem: [amber,totem+mirror(shape("M31 13L15 6L23 22L5 20L19 32L32 27Z"))+line("M19 41L7 49M45 41L57 49",gold,4)],
  shaman_frost_shock: [frost,at(flake,28,30,.89)+at(bolt,42,30,.84,-8)],
  shaman_thunderstorm: [purple,shape("M9 29Q0 15 18 14Q32 -3 44 14Q63 10 55 29Z")+mirror(at(bolt,20,39,.63))],
  shaman_riptide: [blue,at(gust,32,29,1,167)+at(drop,34,32,.67)+at(cross,33,36,.36)],
  shaman_grounding_totem: [blue,totem+at(bolt,32,17,.65)+mirror(line("M7 17L15 21",frost,4))],
  shaman_spirit_wolves: [teal,at(wolf,18,27,.59,-18)+at(wolf,46,27,.59,18)+at(shard,32,44,.53)],
  paladin_judgement: [gold,at(hammer,32,31,.94,36)+at(star,16,19,.55)],
  paladin_flash_of_light: [gold,flash+at(cross,32,30,.73)],
  paladin_holy_shock: [gold,hit+at(bolt,35,31,.96)+at(cross,15,19,.43)],
  paladin_consecration: [amber,at(ring(),32,39,1)+at(sword,32,25,.89,180)+mirror(line("M11 14L16 26",light,3))],
  paladin_hammer_of_justice: [amber,at(hit,32,18,.79)+at(hammer,32,32,.92)+at(star,32,20,.36)],
  paladin_divine_shield: [gold,wings+at(shield,32,30,.85)+at(star,32,27,.46)],
  paladin_lay_on_hands: [teal,mirror(shape("M6 22L12 26L16 36L29 43L30 55L10 45Z"))+at(cross,32,20,.72)],
  paladin_blessing_of_might: [gold,at(fist,32,34,.81)+mirror(line("M7 8L12 16",gold,4))+at(star,32,10,.39)],
  paladin_divine_storm: [gold,around(at(hammer,32,32,1,48),3,14,.62)+at(star,32,31,.54)],
  paladin_avengers_shield: [amber,motion+at(shield,38,31,.89,30)+at(star,39,29,.49)],
  paladin_hand_of_freedom: [gold,shape("M4 48Q24 35 25 14L59 5Q58 20 38 21L54 20Q48 31 33 32L45 31Q35 46 23 43L30 48Q16 57 4 48Z")+at(star,13,25,.49)],
  paladin_blessing_of_kings: [gold,shape("M5 13L20 25L32 6L44 25L59 13L51 42H13ZM14 46H50V53H14Z")+shape("M32 22L39 31L32 39L25 31Z",red,1)],
  deathknight_rune_strike: [frost,at(sword,30,30,1,-45)+line("M43 32V54L55 43L43 34L38 39",ink,8)+line("M43 32V54L55 43L43 34L38 39",frost,4)],
  deathknight_death_grip: [purple,shape("M22 54L9 39L4 22L16 32L13 12L19 7L26 27L29 6L35 4L37 27L45 8L51 13L43 32L57 20L53 37L41 53Z")+at(arrow,32,38,.51,180)],
  deathknight_blood_presence: [blood,ring(23)+at(drop,32,31,.76)],
  deathknight_plague_presence: [green,ring(23)+at(skull,32,31,.71)],
  deathknight_frost_presence: [frost,ring(23)+at(flake,32,31,.69)],
  deathknight_howling_blast: [blue,at(wolf,32,28,.81)+at(gust,32,42,.75)],
  deathknight_bone_aegis: [silver,shield+at(skull,32,30,.55)],
  deathknight_soul_reaper: [purple,at(skull,25,37,.67)+shape("M7 25Q18 -1 55 12L53 23L47 20L39 56L33 55L39 18Q23 10 7 25Z")],
  deathknight_chains_of_ice: [frost,at(ring(18),20,41,.79)+at(ring(18),44,19,.79)+line("M20 42L44 18",ink,11)+line("M20 42L44 18",light,6)+at(shard,15,16,.47,27)],
  deathknight_death_pact: [blood,heart+at(skull,32,30,.56)],
  deathknight_army_of_the_dead: [blue,at(skull,15,21,.56)+at(skull,49,21,.56)+at(skull,32,37,.78)],
  warlock_shadow_bolt: [purple,at(motion,29,31,1.19,-39)+dot(40,23,16,gem)+at(skull,40,23,.5)],
  warlock_corruption: [green,at(drop,32,27,.91)+at(skull,32,32,.56)+dot(11,45,5,green)+dot(50,13,4,green)],
  warlock_fear: [purple,shape("M15 42Q-4 8 32 6Q65 8 49 42L44 54L33 48L19 56Z")+mirror(dot(23,24,6,ink,1))+shape("M25 42Q32 17 39 42Q34 51 25 42Z",ink)],
  warlock_summon_imp: [red,shape("M8 5L25 19L39 19L56 5L52 28L60 23L43 45L32 54L21 45L4 23L12 28Z",gem)+mirror(shape("M15 24L30 29L27 35L20 33Z",light,1))+line("M24 39L32 43L40 39",ink,3)],
  warlock_summon_warden: [blue,shape("M16 23L20 8H44L48 23L59 31L55 45L43 41L32 55L21 41L9 45L5 31Z",gem)+at(hood,32,24,.62)+at(shield,32,44,.51)],
  warlock_immolate: [red,flame+at(skull,32,38,.56)],
  warlock_soul_harvest: [teal,at(hood,32,22,.64)+mirror(shape("M4 17L17 39L28 37L31 55L10 43Z"))+at(shard,32,40,.5)],
  warlock_siphon_life: [pink,at(heart,44,19,.65)+at(drop,17,43,.56)+line("M8 26Q8 10 23 12M40 43Q40 53 30 53",light,3)+at(arrow,32,32,.48,-133)],
  warlock_hellfire: [red,mirror(at(flame,15,36,.56))+at(flame,32,27,.91)+at(ring(18),32,44,.63)],
  warlock_demonic_circle: [green,ring(24)+line("M32 13L44 44L14 24H50L20 44Z",green,3.8)],
  warlock_summon_succubus: [pink,shape("M11 5Q10 19 24 16L32 21L40 16Q54 19 53 5Q64 20 49 28L57 35L45 37L32 54L19 37L7 35L15 28Q0 20 11 5Z",gem)+mirror(shape("M19 26L30 31L28 35L22 33Z",light,1))+at(heart,32,43,.29)],
};

const cache = new Map<string,string>();
export function sigil(id: string) {
  if (!Object.hasOwn(art, id)) return "";
  if (!cache.has(id)) {
    const [tint, motif] = art[id];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs>
        <radialGradient id="a" cy=".4" r=".66"><stop stop-color="${tint}"/><stop offset=".44" stop-color="${tint}" stop-opacity=".38"/><stop offset="1" stop-color="#070d1d"/></radialGradient>
        <linearGradient id="metal" x2=".28" y2="1"><stop stop-color="#fff"/><stop offset=".58" stop-color="#fff6cf"/><stop offset="1" stop-color="${tint}"/></linearGradient>
        <linearGradient id="gem" x2=".1" y2="1"><stop stop-color="#fff"/><stop offset=".28" stop-color="${tint}"/><stop offset=".63" stop-color="${tint}"/><stop offset="1" stop-color="#18142d"/></linearGradient>
      </defs>
      <rect width="64" height="64" fill="#06091b"/><rect width="64" height="64" fill="url(#a)"/>
      <path d="M0 11L29 28L7 0L34 25L55 0L41 29L64 17L45 36L64 49L28 38L3 60L22 37L0 40Z" fill="${tint}" opacity=".28"/>
      <g transform="translate(2 0) scale(.94 .92)">${motif}</g>
    </svg>`;
    cache.set(id, "url('data:image/svg+xml," + encodeURIComponent(svg) + "')");
  }
  return cache.get(id)!;
}
