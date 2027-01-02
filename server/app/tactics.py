"""Cross-mode combat rules for the second set of learnable class skills."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from types import SimpleNamespace

from .casting import stop_cast
from . import combat_stats, dark_classes as dark
from .inputs import ground_coordinates

REFLECT = "warrior_spell_reflection"
INTERVENE = "warrior_intervene"
EXECUTE = "warrior_execute"
MARK = "hunter_hunters_mark"
FLAY = "priest_mind_flay"
EMBRACE = "priest_vampiric_embrace"
PAIN = "priest_shadow_word_pain"
SHEEP = "mage_polymorph"
ICE_BLOCK = "mage_ice_block"
FROST_NOVA = "mage_frost_nova"
FROST_SHIELD = "mage_frost_shield"
SILENCE = "mage_silence"
KICK = "rogue_kick"
BLIND = "rogue_blind"
DISARM = "rogue_dismantle"
CYCLONE = "druid_cyclone"
WILD = "druid_wild_charge"
CHAIN_HEAL = "shaman_chain_heal"
HOLY_SHOCK = "paladin_holy_shock"
REQUIRE_LIVING_ALLY = {CHAIN_HEAL, HOLY_SHOCK}
FREEDOM = "paladin_hand_of_freedom"
KINGS = "paladin_blessing_of_kings"
PACT = "deathknight_death_pact"
ARMY = "deathknight_army_of_the_dead"
CIRCLE = "warlock_demonic_circle"
SUCCUBUS = "warlock_summon_succubus"
CHANNELS = {FLAY, ARMY}
BREAKABLE = {BLIND, SHEEP}
ROOTS = {"hunter_snare_trap", FROST_NOVA, WILD}
CONTROL = {SHEEP, BLIND, CYCLONE, SUCCUBUS, "warlock_fear"}
WEAPONS = {
    "warrior_strike", EXECUTE, "warrior_taunting_blow", "warrior_whirlwind",
    "warrior_concussive_slam", "hunter_power_shot", "hunter_quick_shot", "hunter_multishot",
    "hunter_explosive_shot", "hunter_arrow_barrage", "hunter_raptor_strike", "rogue_backstep",
    "rogue_eviscerate", "rogue_blade_flurry", "rogue_kidney_shot", "rogue_fan_of_knives",
    "rogue_poisoned_blades", "deathknight_rune_strike", "deathknight_soul_reaper",
    "paladin_divine_storm", "shaman_primal_strike",
}
# Ratios apply to attributes a player can train, not reach, crit multiplier or geometry.
KING_STATS = {stat: 1.1 for stat in (
    "maxHealth", "maxResource", "attackPower", "spellPower", "moveSpeed", "critChance",
    "armor", "resourceRegen", "cooldownReduction", "castSpeed", "autoAttackDamage",
)}
KING_STATS.update(resourceCostMultiplier=.9, autoAttackInterval=1 / 1.1)


@dataclass
class Battle:
    summons: list = field(default_factory=list)
    serial: int = 0
    control_at: float = -100
    control_count: int = 0
    heal_reset: float = 0
    heal_budget: float = 0


CASTER_SPELLS = {
    "tree": frozenset(("druid_bloom", "druid_rejuvenation", "druid_wild_growth")),
    "owl": frozenset(("druid_starfire", "druid_moonfire", "druid_starfall")),
}


def form_allowed(player, ability):
    form = player.shapeshift_form
    if form in CASTER_SPELLS:
        return ability["id"] in CASTER_SPELLS[form] or any(
            effect["type"] == "shapeshift" for effect in ability["effects"])
    required = ability.get("requiredForm")
    if required == "none":
        return form is None
    return required is None or form == required


def form_amount(game, player, effect, amount):
    """Snapshot the entire scaled spell once, including periodic effects."""
    form = player.shapeshift_form
    if form == "tree" and effect["type"] in ("heal", "hot"):
        return amount * game.abilities["druid_tree_form"]["effects"][0]["healingMultiplier"]
    if form == "owl" and effect["type"] in ("damage", "dot", "aura_damage"):
        return amount * game.abilities["druid_owl_form"]["effects"][0]["damageMultiplier"]
    return amount


def form_binding(player):
    return "druid_rejuvenation" if player.shapeshift_form == "owl" else "druid_moonfire"


def replaced_skill(player):
    if player.shapeshift_form:
        key = form_binding(player)
        if key in player.ability_slots:
            return key
    return None


def form_skills(abilities):
    return {spell["requiredForm"]: key for key, spell in abilities.items() if spell.get("formSkill")}


def action_bar(player, skills):
    """Return the same temporary bindings to the cast handler and the client."""
    known, slots = player.abilities, player.ability_slots
    bonus = skills.get(player.shapeshift_form)
    if not bonus:
        return known, slots
    # Keep the usable spells on their original keys, including custom layouts.
    replaced = replaced_skill(player)
    if replaced:
        keys = [bonus if key == replaced else key for key in known]
        bindings = slots.copy()
        bindings[bonus] = bindings.pop(replaced)
        return keys, bindings
    free = next(i for i in range(1, len(slots) + 2) if i not in slots.values())
    return [*known, bonus], {**slots, bonus: free}


def ability_cost(player, ability: dict) -> float:
    if player.shapeshift_form and ability["id"] == f"druid_{player.shapeshift_form}_form":
        return 0
    amount = ability.get("resourceCost", {}).get("amount", 0)
    return max(0, amount * player.stats.get("resourceCostMultiplier", 1))


def unit_spell(ability, *, friendly):
    """Resolve Holy Shock before checking attacks, counters or healing targets."""
    kind = "heal" if friendly else "damage"
    return dict(ability, targetType="ally" if friendly else "enemy",
                effects=[effect for effect in ability["effects"] if effect["type"] == kind])


def selected_spell(player, ability):
    if ability["targetType"] != "unit":
        return ability
    # Bots can retain an enemy while temporarily selecting a wounded ally.
    return unit_spell(ability, friendly=bool(player.ally_target_id) or not player.target_id)


def active(actor, key, now, owner=None):
    return next((e for e in actor.active_effects if e["abilityId"] == key
                 and (not owner or e["sourceId"] == owner)
                 and (e.get("endAt") or 0) > now), None)


def frozen(actor, now):
    # Use the visible debuff as the timer so cleansing it restores movement
    # immediately, and separate casters can each keep their own duration.
    return bool(active(actor, FROST_NOVA, now))


def silenced(actor, now):
    return any(e["abilityId"] in (SILENCE, KICK) and e["endAt"] > now for e in actor.active_effects)


def requires_movement(player, ability):
    # Blink breaks the root. Placing a circle is stationary, returning is not.
    if ability["id"] == CIRCLE:
        return any(s.kind == "circle" for s in player.battle.summons)
    return ability["targetType"] == "hybrid" or any(
        e["type"] in {"backstep", "disengage", "charge", "ground_impact"} for e in ability["effects"])


def grant_frost_shield(game, player, amount, duration, now, pvp):
    # Keep the frost reserve on its own buff so a priest's Barrier can coexist.
    status(game, player, player, FROST_SHIELD, duration, now, pvp)
    player.active_effects[-1]["absorb"] = amount


def frost_shield_active(player, now):
    return active(player, FROST_SHIELD, now, player.id)


def absorb_frost(player, damage, now):
    frost = frost_shield_active(player, now)
    if not frost or player.shield > 10000:
        return damage
    absorbed = min(frost["absorb"], damage)
    frost["absorb"] -= absorbed
    if frost["absorb"] <= 0:
        player.active_effects.remove(frost)
    return damage - absorbed


def shield_snapshot(player, now):
    frost = frost_shield_active(player, now)
    amount = player.shield + (frost["absorb"] if frost else 0)
    end = max(player.shield_until if player.shield else 0, frost["endAt"] if frost else 0)
    return {"shield": round(amount, 1), "shieldRemaining": max(0, round(end - now, 2))}


def execute_allowed(ability, target):
    if ability["id"] != EXECUTE:
        return True
    maximum = target.max_health if hasattr(target, "max_health") else target.stats["maxHealth"]
    return 0 < target.hp / max(1, maximum) < ability["effects"][0]["executeThreshold"]


def execute_snapshot(game, player, now, pvp):
    if player.class_id != "warrior" or EXECUTE not in (player.ability_slots if pvp else player.abilities):
        return {}
    return {"executeReady": _execute_ready(game, player, now, pvp)}


def _execute_ready(game, player, now, pvp):
    """Check only the selected target, without auto-targeting or rounding HUD values."""
    if (game.match_state != "running" or not player.target_id or player.dead or player.spectator
            or player.disconnected_at is not None or player.casting or player.charge
            or now < player.global_cooldown_until or now < player.cooldowns.get(EXECUTE, 0)):
        return False
    ability = game.abilities[EXECUTE]
    if player.resource < ability_cost(player, ability):
        return False
    if pvp:
        if (now < max(game.gates_open_at or 0, player.stun_until, player.fear_until)
                or active(player, DISARM, now) or silenced(player, now)):
            return False
        target = game._ability_target_locked(player, ability, now)
        if target is None:
            target = find_pet(game, player, player.target_id, now)
        elif target.shield > 10000 or protected(target, now):
            return False
    else:
        target = game.enemies.get(player.target_id)
        if target and protected(target, now):
            return False
    target_distance = game._distance if pvp else game._target_distance
    return (target is not None and execute_allowed(ability, target)
            and target_distance(player, target) <= ability["range"] and can_see(game, player, target, pvp))


def visible(player, target, now):
    return now >= target.stealth_until or bool(active(target, MARK, now, player.id))


def status(game, source, target, key, duration, now, pvp, kind="buff"):
    if pvp:
        game._status_locked(source, target, key, kind, duration)
    else:
        game._upsert_active_effect_locked(target, source.id, key, kind, duration, now)
        game._emit_locked(dict(type="status", sourceId=source.id, targetId=target.id,
                               abilityId=key, status=kind, duration=duration))


def can_see(game, source, target, pvp):
    if pvp:
        return game._has_los_locked(source, target)
    return not game._line_of_sight_blocked_locked(source.x, source.z, target.x, target.z)


def living_ally(source, ally, now, pvp):
    return (ally is not None and not ally.dead and not ally.spectator and ally.disconnected_at is None
            and (not pvp or (ally.team == source.team and not ally.surrendered)) and not protected(ally, now))


def chain_heal(game, source, target, effect, amount, now, pvp):
    """Resolve each jump from its predecessor, keeping healing credit on the caster."""
    visited = set()
    previous = source
    for index in range(effect["jumps"] + 1):
        visited.add(target.id)
        healed = min(target.stats["maxHealth"] - target.hp, amount) if pvp else game._heal_amount_locked(target, amount)
        healed = max(0, healed)
        target.hp += healed
        combat_stats.credit_healing(source, target, healed)
        if not pvp:
            game._healing_threat_locked(source, healed)
        # Include overhealed links so the client can draw a continuous path.
        game._emit_locked(dict(type="heal", sourceId=source.id, targetId=target.id, abilityId=CHAIN_HEAL,
                               amount=round(healed, 1), school=effect["school"], chainFromId=previous.id,
                               chainIndex=index))
        if index == effect["jumps"]:
            break
        previous = target
        candidates = (ally for ally in game.players.values()
                      if ally.id not in visited and living_ally(source, ally, now, pvp)
                      and game._distance(previous, ally) <= effect["jumpRange"] and can_see(game, previous, ally, pvp))
        target = min(candidates, key=lambda a: (a.hp >= a.stats["maxHealth"], game._distance(previous, a)), default=None)
        if target is None:
            break
        amount *= effect["jumpFalloff"]


def apply_stats(game, source, target, key, values, duration, now, pvp):
    if target.dead:
        return
    old_max = target.stats["maxHealth"]
    for stat, multiplier in values.items():
        if stat not in target.stats:
            continue
        previous = next((b for b in target.stat_buffs if b["abilityId"] == key and b.get("stat") == stat), None)
        if previous:
            previous["endAt"] = now + duration
        else:
            target.stat_buffs.append(dict(stat=stat, multiplier=multiplier, add=0,
                                          endAt=now + duration, abilityId=key))
            if not pvp:
                target.stats[stat] *= multiplier
    if pvp:
        game._rebuild_stats_locked(target)
    target.hp *= target.stats["maxHealth"] / old_max
    target.active_effects[:] = [e for e in target.active_effects if e["abilityId"] != key]
    status(game, source, target, key, duration, now, pvp)


def stat_factor(player, stat):
    # Preserve permanent level gains and additive upgrades when multiplicative buffs expire.
    return math.prod(b["multiplier"] for b in player.stat_buffs if b.get("stat") == stat)


def permanent_factor(player, stat):
    return player.stance_multipliers.get(stat, 1) * stat_factor(player, stat)


def cap_resources(player, old_health):
    if old_health and player.stats["maxHealth"] != old_health:
        player.hp *= player.stats["maxHealth"] / old_health
    player.resource = min(player.resource, player.stats["maxResource"])


def clear_slows(game, target, now, include_roots):
    def removable(e):
        key = e["abilityId"]
        return e["kind"] == "debuff" and (
            (include_roots and key in ROOTS)
            or key in {FLAY, FROST_SHIELD, "hunter_call_wolf", "shaman_spirit_wolves"}
            or any(t["type"] in ("slow", "cone_slow") for t in game.abilities.get(key, {}).get("effects", [])))
    target.slow_expirations.clear()
    target.slow_until = target.slow_percent = 0
    if include_roots:
        # Nova has no stun timer to release. Remove its debuff below without
        # touching unrelated control effects, including an active Ice Block.
        release(target, ROOTS - {FROST_NOVA}, now)
    target.active_effects[:] = [e for e in target.active_effects if not removable(e)]


def release(target, keys, now):
    if not any(e["abilityId"] in keys and (e.get("endAt") or 0) > now for e in target.active_effects):
        return
    target.active_effects[:] = [e for e in target.active_effects if e["abilityId"] not in keys]
    target.stun_until = max((e["endAt"] for e in target.active_effects if e.get("stun")), default=0)


def cancel_ice_block(game, player, now, pvp):
    # Releasing an active block isn't another cast. Keep the original cooldown.
    if now < player.global_cooldown_until:
        return game._reject_cast_locked(player, ICE_BLOCK, "cooldown")
    if pvp:
        release(player, {ICE_BLOCK}, now)
        if player.shield > 10000:
            player.shield = player.shield_until = 0
    else:
        player.stat_buffs[:] = [b for b in player.stat_buffs if b["abilityId"] != ICE_BLOCK]
        player.active_effects[:] = [e for e in player.active_effects if e["abilityId"] != ICE_BLOCK]


def cancel_buff(game, player, key, now, pvp):
    """Only remove a positive effect currently on the requesting actor.

    An ability such as Frost Shield can also produce a *negative* effect with
    the same ID. Check kind on both lookup and removal and never touch dots.
    """
    if not isinstance(key, str) or player.dead or player.spectator or player.disconnected_at is not None:
        return
    if player.bond.presence and key == f"deathknight_{player.bond.presence}_presence":
        dark.set_presence(game, player, None, pvp)
        return
    if not any(e["kind"] == "buff" and e["abilityId"] == key and
               (e.get("permanent") or (e.get("endAt") or 0) > now) for e in player.active_effects):
        return
    player.active_effects[:] = [e for e in player.active_effects if e["kind"] != "buff" or e["abilityId"] != key]
    player.hots[:] = [h for h in player.hots if h["abilityId"] != key]
    if player.shield_ability == key:
        player.shield = player.shield_until = 0
        player.shield_ability = None
    if key == ICE_BLOCK and pvp:
        player.stun_until = max((e["endAt"] for e in player.active_effects if e.get("stun")), default=0)
    if key == "rogue_vanish":
        player.stealth_until = 0
    if key == "hunter_adrenaline" and not pvp:
        player.auto_attack_haste_until = 0
        player.auto_attack_haste_multiplier = 1
    if any(e["type"] == "aura_damage" for e in game.abilities.get(key, {}).get("effects", [])):
        if not pvp:
            player.auras[:] = [a for a in player.auras if a["abilityId"] != key]
        game.ground_effects[:] = [e for e in game.ground_effects
                                  if e.get("sourceId") != player.id or e.get("abilityId") != key]
    old_health = player.stats["maxHealth"]
    if player.shapeshift_form and key == f"druid_{player.shapeshift_form}_form":
        if player.casting and game.abilities[player.casting["abilityId"]].get("formSkill"):
            stop_cast(player, now)
        if pvp:
            player.shapeshift_form = None
        else:
            game._clear_shapeshift_locked(player)
    if pvp:
        player.stat_buffs[:] = [b for b in player.stat_buffs if b["abilityId"] != key]
        game._rebuild_stats_locked(player)
    else:
        for buff in list(player.stat_buffs):
            if buff["abilityId"] == key:
                if "stat" in buff:
                    player.stats[buff["stat"]] /= buff["multiplier"]
                player.stat_buffs.remove(buff)
    cap_resources(player, old_health)


def control_duration(target, key, duration, now):
    if active(target, CYCLONE, now) or target.shield > 10000:
        return 0
    if key in ROOTS and active(target, FREEDOM, now):
        return 0
    if key not in CONTROL:
        return duration
    b = target.battle
    if now - b.control_at >= 8:
        b.control_count = 0
    if b.control_count >= 2:
        return 0
    b.control_count += 1
    b.control_at = now
    return duration / b.control_count


def protected(target, now):
    return bool(active(target, CYCLONE, now))


def damage_immune(target, now):
    # Unlike Cyclone, Aegis allows allies to target and heal the wearer.
    aegis = getattr(target, "wave_buffs", {}).get("aegis")
    return bool(aegis and now < aegis.until) or protected(target, now)


def no_auto(player, target, now):
    # The caster drops their target on Blind or Polymorph. A manual re-selection,
    # an ally's attack or an existing DoT must still be able to break it.
    return player.shapeshift_form in CASTER_SPELLS or protected(target, now) or active(player, DISARM, now)


def auto_attack(game, player, *, pvp):
    """Resolve the weapon after range and line of sight checks in either mode."""
    wand = game.classes.get(player.class_id, {}).get("wand", {})
    stats = player.stats
    scaling = .2
    if wand and not pvp:
        scaling = wand["pveScaling"]
        player.resource = min(stats["maxResource"], player.resource + wand["pveMana"])
    power = stats.get("attackPower", 0) * .35
    if player.class_id not in combat_stats.SHIELD_CLASSES and player.class_id not in combat_stats.TANK_STANCES:
        power = max(power, stats.get("spellPower", 0) * scaling)
    damage = stats.get("autoAttackDamage", 5) + power
    return damage, wand.get("school", "physical")


def tick_control(game, target, now, dt, pvp):
    if protected(target, now):
        return
    sheep = active(target, SHEEP, now)
    if sheep:
        maximum = target.stats["maxHealth"] if pvp else target.max_health
        target.hp = min(maximum, target.hp + maximum * .025 * dt)
    if (sheep or active(target, BLIND, now)) and not frozen(target, now):
        dark.displace(game, target, math.sin(now * 3) * 2.8, dt * .8, pvp, now=now)


def refresh_slow(target, now):
    # Each strength expires independently. A frost proc must not extend
    # a stronger snare or the full root from Wild Charge.
    target.slow_expirations = {rate: end for rate, end in target.slow_expirations.items() if end > now}
    target.slow_percent = max(target.slow_expirations, default=0)
    target.slow_until = target.slow_expirations.get(target.slow_percent, 0)


def add_slow(target, fraction, duration, now):
    target.slow_expirations[fraction] = max(now + duration, target.slow_expirations.get(fraction, 0))
    refresh_slow(target, now)


def slow(game, source, target, key, fraction, duration, now, pvp):
    if protected(target, now) or (pvp and (active(target, FREEDOM, now) or target.shield > 10000)):
        return
    add_slow(target, fraction, duration, now)
    status(game, source, target, key, duration, now, pvp, "debuff")


def melee_attack(game, source, ability_id):
    # A bow fired at point-blank range is still ranged. Gap closers strike
    # in melee even though they can be activated from farther away.
    if ability_id == "auto_attack":
        return source.stats.get("autoAttackRange", math.inf) <= 2.5
    ability = game.abilities.get(ability_id, {})
    return ability.get("targetType") == "enemy" and any(
        e["type"] in ("backstep", "charge") or
        (e["type"] in ("damage", "execute_damage") and not e.get("radius") and ability["range"] <= 2.5)
        for e in ability["effects"])


def frost_shield_slow(game, defender, attacker, now, pvp):
    if not frost_shield_active(defender, now) or defender.shield > 10000 or active(defender, ICE_BLOCK, now):
        return
    effect = game.abilities[FROST_SHIELD]["effects"][0]
    fraction, duration = effect["slowPercent"], effect["slowDuration"]
    if isinstance(attacker, Summon):
        # A companion strikes independently of its owner.
        attacker.slow_percent = fraction
        attacker.slow_until = now + duration
    else:
        slow(game, defender, attacker, FROST_SHIELD, fraction, duration, now, pvp)


def moving_away(game, player, dx, dz, now, pvp):
    if player.class_id != "hunter":
        return False
    return any(active(t, MARK, now, player.id) and (player.x - t.x) * dx + (player.z - t.z) * dz > 0
               for t in (game.players if pvp else game.enemies).values() if t.hp > 0)


def damaged(game, source, target, amount, ability, now, pvp):
    if amount <= 0:
        return
    release(target, BREAKABLE, now)
    # Both damage paths supply actual HP loss, after mitigation, absorbs and overkill.
    key = "deathknight_blood_presence" if source.bond.presence == "blood" else ability
    if key in ("paladin_divine_storm", "deathknight_blood_presence") and not source.dead and not protected(source, now):
        effect = game.abilities[key]["effects"][0]
        dark.restore(game, source, amount * effect["selfHealFraction"], key, pvp, effect.get("school", "shadow"))
    if ability not in (FLAY, PAIN) or not active(source, EMBRACE, now):
        return
    b = source.battle
    if now >= b.heal_reset:
        b.heal_reset, b.heal_budget = now + 1, source.stats["maxHealth"] * .12
    amount = min(amount, b.heal_budget / .50)
    b.heal_budget -= amount * .50
    if not protected(source, now):
        dark.restore(game, source, amount * .30, EMBRACE, pvp)
    allies = [a for a in game.players.values() if a is not source and not a.dead and not a.spectator
              and a.disconnected_at is None and (not pvp or a.team == source.team)
              and a.hp < a.stats["maxHealth"] and game._distance(source, a) <= 12
              and not protected(a, now) and can_see(game, source, a, pvp)]
    for ally in allies:
        share = amount * .20 / len(allies)
        heal = min(ally.stats["maxHealth"] - ally.hp, share) if pvp else game._heal_amount_locked(ally, share)
        ally.hp += heal
        combat_stats.credit_healing(source, ally, heal)
        if not pvp:
            game._healing_threat_locked(source, heal)
        game._emit_locked(dict(type="heal", sourceId=source.id, targetId=ally.id, amount=round(heal, 1),
                               abilityId=EMBRACE, school="shadow"))


def debt_tick(game, player, dot, now, pvp):
    while dot["ticks"] and dot["nextTick"] <= now + 1e-6 and not player.dead:
        dot["ticks"] -= 1
        dot["nextTick"] += 1
        if damage_immune(player, now):
            continue
        armor = player.stats["armor"] if pvp else game._effective_armor(player, now)
        amount = min(combat_stats.mitigate(dot["amount"], armor), player.hp)
        player.hp -= amount
        player.death_recap.record(game, amount, player.id, PACT, "shadow", now, lethal=player.hp <= 0)
        if pvp:
            game._damage_mount_locked(player, amount)
        player.damage_taken += amount
        dark.shorten_siphon(player, amount, now)
        release(player, BREAKABLE, now)
        game._emit_locked(dict(type="damage", sourceId=player.id, targetId=player.id, amount=round(amount, 1),
                               abilityId=PACT, school="shadow"))
        if player.hp <= 0:
            if pvp:
                game._eliminate_locked(player)
            else:
                player.dead = True
                player.deaths += 1
                player.kill_streak = 0
                player.casting = player.direction = player.charge = None
                player.input = {}
                game._clear_player_dots_locked(player)
    if not dot["ticks"] and dot in player.dots:
        player.dots.remove(dot)


def intercept(game, target, now):
    guard = active(target, INTERVENE, now)
    if guard:
        protector = game.players.get(guard["sourceId"])
        if protector and not protector.dead and not protector.spectator and protector.disconnected_at is None:
            target.active_effects.remove(guard)
            return protector, .7
    return target, 1


def direct_spell(ability):
    if ability.get("targetType") != "enemy":
        return False
    return ability["id"] in {SILENCE, SHEEP, CYCLONE, "warlock_fear", "warlock_soul_harvest", "warlock_siphon_life",
                             "shaman_chain_lightning", "deathknight_death_grip"} or any(
        e.get("school") not in {None, "physical", "poison"} and e["type"] != "backstep"
        for e in ability["effects"])


def counter(game, source, victim, now, pvp):
    reflection = active(victim, REFLECT, now, victim.id)
    if reflection:
        victim.active_effects.remove(reflection)
        game._emit_locked(dict(type="status", status="reflected", abilityId=REFLECT, sourceId=victim.id,
                               targetId=source.id, x=victim.x, z=victim.z))
        return "reflected"
    for owner in game.players.values():
        if owner.dead or owner.spectator or (pvp and victim.team != owner.team):
            continue
        for summon in owner.battle.summons:
            if (summon.kind == "grounding" and summon.hp > 0 and now < summon.end
                    and game._distance(summon, victim) <= 7 and can_see(game, summon, victim, pvp)):
                owner.battle.summons.remove(summon)
                game._emit_locked(dict(type="status", status="grounded", abilityId=summon.ability,
                                       sourceId=owner.id, targetId=source.id, summonId=summon.id,
                                       x=summon.x, z=summon.z))
                return "grounded"
    return None


@dataclass
class Summon:
    id: str
    ability: str
    kind: str
    x: float
    y: float
    z: float
    facing: float
    hp: float
    max_health: float
    end: float
    attack_at: float
    special_at: float
    slot: int
    target_id: str | None = None
    slow_percent: float = 0
    slow_until: float = 0

    def snapshot(self):
        return dict(id=self.id, abilityId=self.ability, kind=self.kind, targetId=self.target_id,
                    hp=round(self.hp, 1), maxHealth=round(self.max_health, 1), facing=round(self.facing, 3),
                    position=dict(x=round(self.x, 2), y=round(self.y, 2), z=round(self.z, 2)))


# kind, health as a fraction of owner's max HP, duration
SUMMON = {
    "mage_mirror_image": ("image", .17, 7),
    "hunter_call_wolf": ("wolf", .52, math.inf),
    "shaman_grounding_totem": ("grounding", .14, 6),
    "shaman_spirit_wolves": ("spirit", .29, 9),
    SUCCUBUS: ("succubus", .40, math.inf),
    ARMY: ("ghoul", .115, 10),
    CIRCLE: ("circle", 1, math.inf),
}


def summon(game, player, key, now, pvp, index=0):
    kind, fraction, duration = SUMMON[key]
    # Army raises one ghoul per channel pulse. The preview describes a full cast.
    count = 1 if key == ARMY else game.abilities[key].get("summonAttack", {}).get("count", 1)
    battle = player.battle
    if key != ARMY:
        battle.summons[:] = [s for s in battle.summons if s.kind != kind]
    if key == SUCCUBUS:
        player.bond.pet = player.bond.demon = None
    for i in range(count):
        battle.serial += 1
        health = player.stats["maxHealth"] * fraction
        pet = Summon(f"{player.id}:pet:{battle.serial}", key, kind, player.x, getattr(player, "y", 0), player.z,
                     player.facing, health, health, now + duration, now + .55, now + (5 if key == SUCCUBUS else 0),
                     index + i)
        if key != CIRCLE:
            angle = player.facing + (2.4 * index if key == ARMY else 1.65 if i else -1.65)
            distance = (1.7 + index % 3 * .55) if key == ARMY else 1.45
            dark.displace(game, pet, angle, distance, pvp)
        battle.summons.append(pet)
        if key == ARMY:
            game._emit_locked(dict(type="status", status="raise", summonId=pet.id, abilityId=key,
                                   sourceId=player.id, x=pet.x, z=pet.z))


def summons(player, now):
    if player.dead or not player.battle.summons:
        return {}
    return {"summons": [s.snapshot() for s in player.battle.summons if s.hp > 0 and s.end > now]}


def hostile_pets(game, source, now):
    for owner in game.players.values():
        if not owner.dead and game._is_enemy_locked(source, owner):
            for pet in owner.battle.summons:
                if pet.hp > 0 and now < pet.end and pet.kind != "circle":
                    yield pet


def find_pet(game, source, ident, now):
    if not ident or ":pet:" not in ident:
        return None
    return next((s for s in hostile_pets(game, source, now) if s.id == ident), None)


def damage_factor(game, player, ability_id):
    """Scale the whole hit, including power bonuses, once at the damage sink."""
    factors = game.classes.get(player.class_id, {}).get("damageMultipliers")
    if not factors:
        return 1
    if ability_id == "auto_attack":
        return factors["auto"]
    if game.abilities.get(ability_id, {}).get("classId") == player.class_id:
        return factors["ability"]
    return 1


def hit_pet(game, source_id, pet, amount, ability_id):
    source = game.players.get(source_id)
    if source:
        amount *= damage_factor(game, source, ability_id)
    pet.hp = max(0, pet.hp - amount)
    game._emit_locked(dict(type="damage", sourceId=source_id, targetId=pet.id, abilityId=ability_id,
                           amount=round(amount, 1), x=pet.x, z=pet.z))
    if pet.hp <= 0:
        for actor in game.players.values():
            if actor.target_id == pet.id:
                actor.target_id = None


def hit_pets(game, source, center, radius, amount, ability_id, now, cone=None):
    if amount <= 0 or not radius:
        return
    for pet in hostile_pets(game, source, now):
        if game._distance(center, pet) > radius or not game._has_los_locked(center, pet):
            continue
        if cone and math.cos(math.atan2(pet.x-source.x, pet.z-source.z)-source.facing) < cone:
            continue
        hit_pet(game, source.id, pet, amount * game.damage_multiplier, ability_id)


def direct_pet_hit(game, source, pet, ability):
    # Summons are destructible, but never participate in player-only CC, life steal or score.
    for e in ability["effects"]:
        scaling = e.get("scaling", {})
        amount = e.get("amount", 0) + source.stats.get(scaling.get("stat"), 0) * scaling.get("coefficient", 0)
        amount = form_amount(game, source, e, amount)
        if e["type"] == "execute_damage" and pet.hp / max(1, pet.max_health) <= e["executeThreshold"]:
            amount *= e["executeMultiplier"]
        if amount > 0:
            hit_pet(game, source.id, pet, amount * game.damage_multiplier, ability["id"])
            if pet.hp <= 0:
                break


def pet_event(game, player, pet, target, action):
    game._emit_locked(dict(type="status", status=action, sourceId=player.id, summonId=pet.id,
                           targetId=target.id, x=pet.x, z=pet.z, abilityId=pet.ability))


def hit(game, player, target, amount, school, key, pvp, pet=None):
    hp = target.hp
    if pvp:
        game._damage_locked(player, target, amount, school, key, pet=pet)
    else:
        game._damage_enemy_locked(player, target, amount, school, .7, key)
    return max(0, hp - target.hp)


def tick_summons(game, player, now, dt, pvp):
    pets = player.battle.summons
    if not pets:
        return
    pets[:] = [pet for pet in pets if pet.hp > 0 and now < pet.end]
    enemies = game.players if pvp else game.enemies
    target_distance = game._distance if pvp else game._target_distance
    candidates = [e for e in enemies.values() if e.hp > 0 and (
        game._is_enemy_locked(player, e) and not e.dead and e.disconnected_at is None and visible(player, e, now)
        if pvp else game.wave["state"] == "active" and
        (e.alerted or player.target_id == e.id or active(e, MARK, now, player.id)
         or any(p.kind == "ghoul" for p in pets)))
        and not protected(e, now) and not any(active(e, key, now) for key in BREAKABLE)]
    for pet in pets:
        if pet.kind in {"circle", "grounding"}:
            continue
        if pet.slow_until and now >= pet.slow_until:
            pet.slow_until = pet.slow_percent = 0
        reach = 14 if pet.kind == "image" else 2.7 if pet.kind == "succubus" else 1.9
        valid = [e for e in candidates if e.hp > 0 and target_distance(player, e) < 23
                 and (pvp or not e.signature or not e.signature.blocked(game, player, pet.ability))
                 and target_distance(pet, e) < 23 and can_see(game, pet, e, pvp)]
        if pet.kind == "ghoul":
            # Spread the pack among nearby victims; keep each ghoul's target between ticks.
            target = next((e for e in valid if pet.target_id == e.id), None)
            if not target and valid:
                target = valid[pet.slot % len(valid)]
        else:
            target = min(valid, key=lambda e: (
                not (pet.kind == "wolf" and active(e, MARK, now, player.id)),
                player.target_id != e.id, target_distance(pet, e)), default=None)
        pet.target_id = target.id if target else None
        angle = player.facing + (1.9 if pet.slot else -1.9)
        x, z = player.x + 1.65 * math.sin(angle), player.z + 1.65 * math.cos(angle)
        if target:
            # Encircle targets instead of piling all ten units on the same point.
            orbit = pet.slot * 2.4 if pet.kind == "ghoul" else angle
            radius = 0 if pvp else target.hit_radius
            if pet.kind == "image":
                gap = math.hypot(x - target.x, z - target.z)
                factor = min(1, (11 + radius) / max(.1, gap))
                x = target.x + (x - target.x) * factor + math.cos(now * 2 + pet.slot) * 1.6
                z = target.z + (z - target.z) * factor + math.sin(now * 2 + pet.slot)
            else:
                x = target.x + math.sin(orbit) * (1.2 + radius)
                z = target.z + math.cos(orbit) * (1.2 + radius)
        if pvp and game.bg and not target:
            x, z = game.bg.follow_owner(game, player, pet, x, z)
        dist, heading = dark.companion_course(game, pet, x, z, pvp)
        if dist > .12:
            pet.facing = heading
            speed = 5.2 if pet.kind in {"image", "ghoul"} else 7
            if pvp and game.bg and not target:
                speed = max(speed, player.move_speed * 1.15)
            dark.displace(game, pet, pet.facing, min(dist, dt * speed * (1 - pet.slow_percent)), pvp)
        if pvp:
            game._resolve_arena_position_locked(pet, dt, pet.x, pet.z)
        if not target:
            continue
        if pet.kind == "succubus" and now >= pet.special_at:
            victim = min((e for e in valid if not getattr(e, "boss", False) and e.hp > 0
                          and now >= e.stun_until and target_distance(pet, e) <= 8 and can_see(game, pet, e, pvp)),
                         key=lambda e: target_distance(pet, e), default=None)
            if victim:
                pet.special_at = now + 5
                pet_event(game, player, pet, victim, "summon_fear")
                response = counter(game, player, victim, now, True) if pvp else None
                if response == "reflected":
                    dark.apply(game, victim, [player], SUCCUBUS, dict(type="fear", duration=2), 0, now, pvp)
                elif not response:
                    dark.apply(game, player, [victim], SUCCUBUS, dict(type="fear", duration=2), 0, now, pvp)
        if now < pet.attack_at or target_distance(pet, target) > reach or not can_see(game, pet, target, pvp):
            continue
        pet.facing = math.atan2(target.x - pet.x, target.z - pet.z)
        pet_event(game, player, pet, target, "summon_attack")
        attack = game.abilities[pet.ability]["summonAttack"]
        raw = dark.summon_damage(player, attack)
        if pet.kind == "wolf" and now >= pet.special_at:
            pet.special_at = now + 8
            slow(game, player, target, pet.ability, .30, 1.5, now, pvp)
        elif pet.kind == "spirit" and now >= pet.special_at:
            pet.special_at = math.inf
            if pet.slot == 0:
                slow(game, player, target, pet.ability, .35, 1.2, now, pvp)
        pet.attack_at = now + attack["interval"]
        dealt = hit(game, player, target, raw, attack["school"], pet.ability, pvp, pet)
        if pet.kind == "spirit" and not protected(player, now):
            dark.restore(game, player, dealt * .30, pet.ability, pvp)


def tick_channel(game, player, now, pvp):
    cast = player.casting
    key = cast["abilityId"]
    if key not in CHANNELS:
        return dark.tick_siphon(game, player, now, pvp)
    ability = game.abilities[key]
    target = (game.players if pvp else game.enemies).get(cast["targetId"])
    target_distance = game._distance if pvp else game._target_distance
    if key == FLAY and (not target or target.hp <= 0 or target_distance(player, target) > ability["range"]
                        or not can_see(game, player, target, pvp) or protected(target, now)
                        or (pvp and (not visible(player, target, now) or target.disconnected_at is not None))):
        stop_cast(player, now)
        return
    while cast["pulses"] and now + 1e-6 >= cast["endAt"] - (cast["pulses"]-1) * cast["interval"]:
        at = cast["endAt"] - (cast["pulses"]-1) * cast["interval"]
        if key == ARMY:
            summon(game, player, key, at, pvp, round((at - cast["startAt"]) / .5) - 1)
        else:
            e = ability["effects"][0]
            raw = (e["amount"] + player.stats["spellPower"] * e["scaling"]["coefficient"]) / e["ticks"]
            if hit(game, player, target, raw, "shadow", key, pvp) > 0 and target.hp > 0:
                slow(game, player, target, key, .40, .55, now, pvp)
                for dot in target.dots:
                    if dot["abilityId"] == PAIN and dot["sourceId"] == player.id and dot["endAt"] > now:
                        dot["endAt"] = min(now + 6, dot["endAt"] + .5)
                        aura = active(target, PAIN, now, player.id)
                        if aura:
                            aura["endAt"] = dot["endAt"]
        cast["pulses"] -= 1
        if not cast["pulses"] or (key == FLAY and target.hp <= 0):
            stop_cast(player, now)
            return


def dash(game, player, ability, ground, now, pvp, cost):
    key = ability["id"]
    form = player.shapeshift_form if key == WILD else None
    if form:
        target = (game.players if pvp else game.enemies).get(player.target_id)
        if not target or target.hp <= 0 or protected(target, now) or (
                pvp and (not game._is_enemy_locked(player, target) or not visible(player, target, now))):
            return game._reject_cast_locked(player, key, "target")
        if not pvp and target.signature and target.signature.reject_cast(game, player, key):
            return
    elif ground is not None:
        coords = ground_coordinates(ground)
        if not coords:
            return game._reject_cast_locked(player, key, "bounds")
        x, z = coords
        target = SimpleNamespace(x=x, z=z, id=None, y=game._surface_height_locked(x, z, player.y) if pvp else 0)
    else:
        target = game.players.get(player.ally_target_id)
        if (not target or target.dead or target.spectator or target.disconnected_at is not None
                or (pvp and player.team != target.team)):
            return game._reject_cast_locked(player, key, "target")
    # Only shapeshifted Wild Charge has a hostile target. Ally and ground
    # dashes still check the exact destination point.
    target_distance = game._target_distance if form and not pvp else game._distance
    if target_distance(player, target) > ability["range"] + .05:
        return game._reject_cast_locked(player, key, "range")
    if not can_see(game, player, target, pvp):
        return game._reject_cast_locked(player, key, "sight")
    if pvp:
        player.mount_health = 0
    old_x, old_z = player.x, player.z
    x, z = target.x, target.z
    radius = target.hit_radius if form and not pvp else 0
    if form == "cat":
        x, z = x - math.sin(target.facing) * (1.2 + radius), z - math.cos(target.facing) * (1.2 + radius)
    angle = math.atan2(x - old_x, z - old_z)
    distance = math.hypot(x - old_x, z - old_z)
    stop = .9 + radius if target.id and form != "cat" else 0
    dark.displace(game, player, angle, max(0, distance - stop), pvp)
    player.facing = math.atan2(target.x-player.x, target.z-player.z) if target.id else angle
    player.resource -= cost
    cdr = 1 - player.stats["cooldownReduction"]
    player.global_cooldown_until = now + game.constants["globalCooldown"] * cdr
    player.cooldowns[key] = now + ability["cooldown"] * cdr
    game._emit_locked(dict(type="cast_complete", sourceId=player.id, targetId=target.id, abilityId=key,
                           x=player.x, z=player.z, fromX=old_x, fromZ=old_z))
    if key == INTERVENE:
        status(game, player, target if target.id else player, key, 3, now, pvp)
    elif form == "cat":
        apply_stats(game, player, player, key, {"autoAttackInterval": 1 / 1.35}, 3, now, pvp)
        player.auto_attack_at = min(player.auto_attack_at, now + .15)
    elif form == "bear" and not getattr(target, "boss", False):
        slow(game, player, target, key, 1, 1.2, now, pvp)


def circle(game, player, now, pvp):
    origin = next((pet for pet in player.battle.summons if pet.kind == "circle"), None)
    if origin and game._distance(origin, player) > 20:
        return game._reject_cast_locked(player, CIRCLE, "range")
    if pvp:
        player.mount_health = 0
    player.global_cooldown_until = now + game.constants["globalCooldown"] * (1-player.stats["cooldownReduction"])
    event = dict(type="cast_complete", abilityId=CIRCLE, sourceId=player.id, targetId=player.id)
    if not origin:
        summon(game, player, CIRCLE, now, pvp)
    else:
        event.update(fromX=player.x, fromZ=player.z)
        player.x, player.z = origin.x, origin.z
        player.jump, player.jump_until = None, 0
        if pvp:
            player.y = origin.y
            clear_slows(game, player, now, False)
        player.battle.summons.remove(origin)
        player.cooldowns[CIRCLE] = now + 22 * (1 - player.stats["cooldownReduction"])
    game._emit_locked(dict(**event, x=player.x, z=player.z))


def apply(game, source, target, ability, now, pvp):
    key = ability["id"]
    if key in (SILENCE, KICK):
        effect = ability["effects"][0]
        # A finished windup can still await its next server tick. Don't undo
        # it, or confuse an ongoing dash with a cast.
        casting = target.casting and now < target.casting["endAt"]
        if (effect.get("requiresCast") and not casting) or protected(target, now) or (pvp and target.shield > 10000):
            return
        if casting:
            if pvp:
                game._interrupt_attack_locked(target, now, "silenced")
            else:
                game._interrupt_enemy_locked(target, "silenced")
        status(game, source, target, key, effect["duration"], now, pvp, "debuff")
    elif key in SUMMON:
        summon(game, source, key, now, pvp)
    elif key in {REFLECT, EMBRACE}:
        status(game, source, source, key, ability["effects"][0]["duration"], now, pvp)
    elif key == MARK:
        for actor in (game.players if pvp else game.enemies).values():
            actor.active_effects[:] = [e for e in actor.active_effects if not (
                e["abilityId"] == MARK and e["sourceId"] == source.id)]
        status(game, source, target, key, 10, now, pvp, "debuff")
    elif key in (BLIND, SHEEP, CYCLONE):
        if getattr(target, "boss", False):
            return
        if pvp:
            game._stun_locked(source, target, key, ability["effects"][0]["duration"])
        else:
            game._stun_enemy_locked(source, target, key, ability["effects"][0]["duration"], now)
        if key in BREAKABLE:
            # Stop the caster's queued attacks but allow deliberate direct damage and periodic effects.
            source.target_id = None
            if not pvp:
                source.suppress_auto_target = True
    elif key == DISARM:
        if target.casting and (target.casting["abilityId"] in WEAPONS or (
                not pvp and not target.boss and game.enemy_attacks[target.casting["abilityId"]]["school"] == "physical")):
            if pvp:
                stop_cast(target, now)
            else:
                game._interrupt_enemy_locked(target)
        status(game, source, target, key, 3, now, pvp, "debuff")
    elif key == FREEDOM:
        if pvp:
            clear_slows(game, target, now, True)
        apply_stats(game, source, target, key, {"moveSpeed": 1.15}, 4, now, pvp)
    elif key == KINGS:
        apply_stats(game, source, target, key, KING_STATS, ability["effects"][0]["duration"], now, pvp)
    elif key == PACT:
        maximum = source.stats["maxHealth"]
        dark.restore(game, source, maximum * .25, key, pvp)
        source.dots.append(dict(abilityId=key, sourceId=source.id, nextTick=now+1, endAt=now+8,
                                amount=maximum * ability["effects"][0]["healthCost"] / 8, ticks=8, school="shadow", tickInterval=1))
        status(game, source, source, key, 8, now, pvp, "debuff")


def reflect(game, caster, victim, ability, now):
    # Reflected spells use the original caster's power; never bounce between two mirrors.
    for e in ability["effects"]:
        scaling = e.get("scaling", {})
        amount = e.get("amount", 0) + caster.stats.get(scaling.get("stat"), 0) * scaling.get("coefficient", 0)
        amount = form_amount(game, caster, e, amount)
        if caster.dead:
            break
        if e["type"] == "dot":
            caster.dots.append(dict(sourceId=victim.id, abilityId=REFLECT, amount=amount * .75,
                                    school=e["school"], nextTick=now + e["tickInterval"],
                                    endAt=now + e["duration"], tickInterval=e["tickInterval"]))
            status(game, victim, caster, ability["id"], e["duration"], now, True, "debuff")
        elif amount > 0:
            game._damage_locked(victim, caster, amount * .75, e.get("school", "shadow"), REFLECT)
        if e["type"] in ("fear", "grip"):
            dark.apply(game, victim, [caster], ability["id"], e, amount, now, True)
        elif ability["id"] in {SHEEP, CYCLONE}:
            game._stun_locked(victim, caster, ability["id"], ability["effects"][0]["duration"])
        elif ability["id"] == SILENCE:
            apply(game, victim, caster, ability, now, True)
        elif e["type"] == "slow":
            game._apply_effect_locked(victim, caster, ability, e, None)
