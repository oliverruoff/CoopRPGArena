import { resourceLabel } from "./target-hud";

type Stats = Record<string, number>;
type Scaling = { stat: string; coefficient: number };
type Power = { amount?: number; scaling?: Scaling };
type Effect = Power & {
  type: string;
  duration?: number; tickInterval?: number; ticks?: number;
  jumps?: number; jumpFalloff?: number;
  executeThreshold?: number; executeMultiplier?: number;
  damageAmount?: number; damageScaling?: Scaling; healAmount?: number; healScaling?: Scaling;
  percent?: number; healthCost?: number;
  selfHealFraction?: number; excludeCaster?: boolean;
  statMultipliers?: Stats; statAdds?: Stats; armorGrowth?: number;
  damageMultiplier?: number; healingMultiplier?: number;
};
type Spell = {
  id: string;
  requiredForm?: string;
  cooldown: number; castTime?: number;
  threatMultiplier?: number; extraTankThreat?: number;
  resourceCost?: { type: string; amount: number };
  effects?: Effect[];
  summonAttack?: Power & { interval: number; count: number };
};
type Hero = {
  tankThreatMultiplier?: number;
  resourceType?: string;
  damageMultipliers?: { ability: number };
  arenaDamageMultiplier?: number;
};

const round = (n: number) => Math.round((n + 1e-9) * 10) / 10;
const statNames: Record<string, string> = {attackPower: "Attack Power", spellPower: "Spell Power", armor: "Armor"};

type AttackClass = {
  id: string;
  wand?: { pveScaling: number };
  damageMultipliers?: { auto: number };
  arenaDamageMultiplier?: number;
};

// Mirror tactics.auto_attack and the hit multipliers. Show the hit before
// critical strikes, temporary target effects and the target's armor.
export function autoAttackPreview(stats: Stats, hero: AttackClass) {
  const martial = ["warrior", "paladin", "druid", "deathknight"].includes(hero.id);
  const spellScale = hero.arenaDamageMultiplier == null ? hero.wand?.pveScaling ?? .2 : .2;
  const attack = stats.attackPower * .35;
  const power = martial ? attack : Math.max(attack, stats.spellPower * spellScale);
  const factor = (hero.damageMultipliers?.auto ?? 1) * (hero.arenaDamageMultiplier ?? 1);
  const term = martial ? "AP × 0.35" : `max(AP × 0.35, SP × ${spellScale})`;
  const formula = `(${round(stats.autoAttackDamage)} base + ${term})` + (factor === 1 ? "" : ` × ${+factor.toFixed(4)}`);
  return { damage: (stats.autoAttackDamage + power) * factor, formula };
}

// In the lobby a druid is still humanoid. In combat the active form is
// already part of the snapshot, including other buffs and upgrades.
export function formAbilityStats(ability: Spell, stats: Stats, abilities: Record<string, Spell>, current?: string | null) {
  // Shared spells such as Moonfire use the active form. A form-only skill
  // can also be inspected in the lobby before its form is active.
  const form = ability.requiredForm && ability.requiredForm !== "none" ? ability.requiredForm : current;
  if (!form) return stats;
  const formEffect = (id: string) => abilities["druid_" + id + "_form"]?.effects?.[0];
  const previous = current ? formEffect(current) : undefined;
  const next = formEffect(form);
  if (!next) return stats;
  if (form === current && !next.damageMultiplier && !next.healingMultiplier) return stats;
  const result: Stats = {...stats};
  if (form !== current) {
    for (const stat in result) {
      const base = (stats[stat] - (previous?.statAdds?.[stat] ?? 0)) / (previous?.statMultipliers?.[stat] ?? 1);
      result[stat] = base * (next.statMultipliers?.[stat] ?? 1) + (next.statAdds?.[stat] ?? 0);
    }
  }
  // These multiply the complete hit, including its non-scaling base value.
  if (next.damageMultiplier) result.formDamageMultiplier = next.damageMultiplier;
  if (next.healingMultiplier) result.formHealingMultiplier = next.healingMultiplier;
  return result;
}

export function abilityCost(ability: Spell, stats: Stats) {
  return Math.max(0, (ability.resourceCost?.amount ?? 0) * (stats.resourceCostMultiplier ?? 1));
}

export function abilityCooldown(ability: Spell, stats: Stats = {}) {
  return Math.max(0, ability.cooldown * (1 - (stats.cooldownReduction || 0)));
}

export function abilityCastTime(ability: Spell, stats: Stats) {
  const fixed = ability.id === "priest_mind_flay" || ability.id === "deathknight_army_of_the_dead";
  return round((ability.castTime || 0) / (fixed ? 1 : Math.max(.1, stats.castSpeed ?? 1)));
}

// Each result describes one unmitigated, non-critical hit on one target.
// Effects that can end early are quoted per pulse, never as guaranteed totals.
export function abilityValues(ability: Spell, stats: Stats, hero?: Hero, cancel = false) {
  const factor = (hero?.arenaDamageMultiplier ?? 1) * (hero?.damageMultipliers?.ability ?? 1) * (stats.formDamageMultiplier ?? 1);
  const cost = cancel ? 0 : abilityCost(ability, stats);
  const resource = resourceLabel(ability.resourceCost?.type || hero?.resourceType || null);
  const hits: number[] = [];
  const details: string[] = [];
  const support: string[] = [];
  const bonuses = new Map<string, {stat: string; part: string; value: number}>();
  let tick = 0;
  let unit = "";
  let variable = "";
  let shortVariable = "";

  function amount(power: Power, multiplier: number, part = "hit") {
    const {scaling} = power;
    const bonus = scaling ? (stats[scaling.stat] ?? 0) * scaling.coefficient : 0;
    if (scaling && bonus) {
      const key = scaling.stat + ":" + part;
      bonuses.set(key, {
        stat: statNames[scaling.stat] ?? scaling.stat, part,
        value: (bonuses.get(key)?.value ?? 0) + bonus * multiplier,
      });
    }
    return ((power.amount ?? 0) + bonus) * multiplier;
  }

  for (const e of cancel ? [] : ability.effects ?? []) {
    if (e.selfHealFraction) {
      const percent = round(e.selfHealFraction * 100);
      if (e.type === "presence") {
        variable = `${percent}% of DMG as healing`;
        shortVariable = `${percent}%`;
      } else support.push(`Heal yourself for ${percent}% of damage dealt`);
    }
    const interval = e.type === "channel_damage" && hero?.arenaDamageMultiplier != null
      ? (e.tickInterval ?? 0) / (stats.castSpeed || 1) : e.tickInterval;
    if (interval && (e.amount || e.healAmount || e.damageAmount)) {
      const duration = e.duration ?? abilityCastTime(ability, stats);
      details.push(`Every ${Math.round(interval * 100) / 100}s${duration ? ` for ${duration}s` : ""}`);
    }
    switch (e.type) {
      case "damage": case "backstep": case "charge": case "trap": case "cone_damage": case "ground_impact":
        hits.push(amount(e, factor));
        break;
      case "dot": case "ground_aoe": case "aura_damage": case "channel_damage":
        tick = amount(e, factor, "tick");
        break;
      case "totem":
        if (e.damageAmount) tick = amount({amount: e.damageAmount, scaling: e.damageScaling}, factor, "tick");
        if (e.healAmount) support.push(`${round(amount({amount: e.healAmount, scaling: e.healScaling}, 1, "heal/tick"))} Heal/tick`);
        break;
      case "execute_damage": {
        const threshold = round((e.executeThreshold ?? .35) * 100);
        const execute = ability.id === "warrior_execute";
        const multiplier = e.executeMultiplier ?? 2.5;
        const hit = amount(e, factor * (execute ? multiplier : 1));
        hits.push(hit);
        details.push(execute ? `Requires a target below ${threshold}% health` : `${round(hit * multiplier)} DMG at ≤${threshold}% HP`);
        break;
      }
      case "chain_lightning": {
        const hit = amount(e, factor);
        hits.push(hit);
        unit = " · first";
        const bounces = Array.from({length: e.jumps ?? 0}, (_, i) => round(hit * (e.jumpFalloff ?? 1) ** (i + 1)));
        details.push(`Jumps to ${bounces.join(" → ")} DMG`);
        break;
      }
      case "harvest": {
        const hit = amount(e, factor);
        hits.push(hit);
        details.push(`1 / 2 DoTs · ${round(hit * 1.65)} / ${round(hit * 2.3)} DMG`);
        break;
      }
      case "siphon": case "tactical":
        if (e.ticks && e.amount) {
          const total = amount(e, factor);
          hits.push(total);
          unit = " total";
          details.push(`${e.ticks} × ${round(total / e.ticks)} DMG`);
        }
        if (ability.id === "warrior_spell_reflection") {
          variable = "75% DMG reflected";
          shortVariable = "75%";
        }
        if (ability.id === "deathknight_death_pact") {
          support.push(`${round(stats.maxHealth * .25)} Heal`);
          const debt = stats.maxHealth * (e.healthCost ?? 0) * 100 / (100 + (stats.armor || 0));
          details.push(`Lose ${round(debt)} HP over ${e.duration}s at current armor`);
        }
        break;
      case "shapeshift": case "presence":
        if (e.healingMultiplier) {
          shortVariable = "+" + round(100 * (e.healingMultiplier - 1)) + "%";
          support.push(shortVariable + " healing");
        }
        if (e.damageMultiplier) {
          shortVariable = "+" + round(100 * (e.damageMultiplier - 1)) + "%";
          variable = shortVariable + " spell DMG";
          if (e.statMultipliers?.castSpeed) support.push("+" + round(100 * (e.statMultipliers.castSpeed - 1)) + "% cast speed");
        }
        if (ability.id === "druid_bear_form" || ability.id === "deathknight_frost_presence") {
          const armor = e.statMultipliers?.armor;
          support.push(armor ? `×${round(armor)} Armor` : `+${e.statAdds?.armor} Armor (+${e.armorGrowth} per level)`);
          if (e.statMultipliers?.attackPower) details.push(`−${round(100 * (1 - e.statMultipliers.attackPower))}% Attack Power`);
          if (hero?.tankThreatMultiplier) details.push(`${hero.tankThreatMultiplier}× threat`);
        }
        if (ability.id === "deathknight_plague_presence") {
          variable = "10% auto DMG/tick";
          shortVariable = "10%";
          details.push("3 ticks per hit");
        }
        break;
      case "heal": case "hot": case "revive": {
        const heal = amount(e, stats.formHealingMultiplier ?? 1, e.type === "hot" ? "heal/tick" : "heal");
        if (ability.id.startsWith("druid_")) shortVariable = "+" + Math.round(heal) + (e.type === "hot" ? "↻" : "");
        if (e.jumps) {
          const chain = Array.from({length: e.jumps + 1}, (_, i) => round(heal * (e.jumpFalloff ?? 1) ** i));
          support.push(`${chain.join(" → ")} Heal`);
          shortVariable = `+${Math.round(heal)}`;
        } else {
          support.push(`${round(heal)} ${e.type === "hot" ? "Heal/tick" : e.type === "revive" ? "Revive" : e.excludeCaster ? "Ally heal" : "Heal"}`);
        }
        break;
      }
      case "heal_percent":
        support.push(`${round((e.percent ?? 1) * 100)}% Heal`);
        break;
      case "shield":
        support.push((e.amount ?? 0) > 10000 ? "Immune" : `Absorbs ${round(amount(e, 1))} damage for ${e.duration}s`);
        break;
    }
  }
  if (!cancel && ability.extraTankThreat && hero?.tankThreatMultiplier) {
    const threat = (ability.threatMultiplier ?? 1) * ability.extraTankThreat * hero.tankThreatMultiplier;
    details.push(`Tank · ${round(threat)}× threat`);
  }
  const summon = ability.summonAttack;
  if (summon && !cancel) {
    hits.push(amount(summon, factor));
    unit = "/hit";
    const count = summon.count > 1 ? `${ability.id === "deathknight_army_of_the_dead" ? "Up to " : ""}${summon.count} summons · ` : "";
    details.push(`${count}Every ${summon.interval}s each`);
  }

  const direct = hits.reduce((sum, hit) => sum + hit, 0);
  if (hits.length > 1) details.push(`${hits.map(round).join(" + ")} DMG`);
  const scaling = [...bonuses.values()].map(({stat, part, value}) =>
    `+${round(value)}${bonuses.size > 1 ? " " + part : ""} from ${stat}`);
  const periodic = direct && tick ? ` + ${round(tick)}/tick` : "";
  const damage = variable || `${round(direct || tick)} DMG${!direct && tick ? "/tick" : unit}${periodic}`;
  const compact = shortVariable || `${Math.round(direct || tick)}${tick ? direct ? "+" + Math.round(tick) : "↻" : ""}`;
  return {damage, compact, cost, resource, support, details, scaling};
}

export function abilityMetrics(ability: Spell, stats: Stats, hero?: Hero, cancel = false) {
  const v = abilityValues(ability, stats, hero, cancel);
  const info = [v.details, v.scaling].filter(group => group.length)
    .map(group => `<span class="metricDetails">${group.join(" · ")}</span>`).join("");
  const support = v.support.map(text => `<span class="metricSupport">${text}</span>`).join("");
  return `<span class="abilityMetrics">
    <span class="metricDamage">${v.damage}</span>
    <span class="metricCost"><span class="costLabel">Cost: </span>${round(v.cost)} ${v.resource}</span>
    ${support}${info}
  </span>`;
}

export const hotbarStrip = '<span class="hotbarValues" aria-hidden="true" hidden><span class="metricDamage"></span><span class="metricCost"></span></span>';

export function updateHotbarValues(button: HTMLButtonElement, values?: ReturnType<typeof abilityValues>) {
  const strip = button.querySelector<HTMLElement>(".hotbarValues")!;
  strip.hidden = !values;
  if (!values) {
    button.removeAttribute("aria-description");
    return;
  }
  strip.querySelector(".metricDamage")!.textContent = values.compact;
  strip.querySelector(".metricCost")!.textContent = String(Math.round(values.cost));
  const {damage, cost, resource, support, details} = values;
  button.setAttribute("aria-description", [damage, round(cost) + " " + resource, ...support, ...details].join(", "));
}
