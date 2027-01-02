"""Server-controlled party members. All actions use the player's actual slots and resources."""
import math
import random
from dataclasses import dataclass
from typing import NamedTuple

from . import battleground, bot_roles, combat_stats, tactics, emberfall_bots, suncrest, suncrest_bots
from .encounters import danger_clearance, in_danger

HEALING = {
    "priest": ("heal", "renew", "barrier"),
    "paladin": ("flash_of_light", "lay_on_hands", "holy_shock"),
    "druid": ("rejuvenation", "wild_growth", "bloom"),
    "shaman": ("healing_wave", "riptide", "healing_stream_totem", "chain_heal"),
}
HEAL_THRESHOLD = .94
RANGED = {"mage", "priest", "warlock", "hunter", "shaman", "druid"}
PVP_RANGE = {"mage": 18, "priest": 16, "warlock": 14, "shaman": 15}
PVP_PREPARATION = {"warlock": "warlock_summon_imp"}
# Order doubles as a co-op learning plan. The first spell of each class is free.
ATTACKS = {
    "warrior": ("thunder_clap", "whirlwind", "charge", "concussive_slam", "execute", "strike"),
    "hunter": ("explosive_shot", "multishot", "quick_shot", "power_shot", "call_wolf"),
    "priest": ("smite", "shadow_word_pain", "holy_nova", "vampiric_embrace"),
    "mage": ("frostbolt", "meteor", "frost_nova", "fireball", "mirror_image"),
    "rogue": ("kidney_shot", "poisoned_blades", "eviscerate", "backstep", "dismantle"),
    "druid": ("starfall", "moonfire"),
    "shaman": ("frost_shock", "chain_lightning", "lightning_bolt", "spirit_wolves"),
    "paladin": ("hammer_of_justice", "divine_storm", "consecration", "judgement"),
    "deathknight": ("blood_presence", "death_grip", "howling_blast", "rune_strike", "army_of_the_dead"),
    "warlock": ("summon_imp", "corruption", "immolate", "soul_harvest", "shadow_bolt"),
}
DIRECTIONS = [(math.cos(i * math.pi / 6), math.sin(i * math.pi / 6)) for i in range(12)]


class CoverSpot(NamedTuple):
    x: float
    y: float
    z: float


@dataclass
class CoverPlan:
    react_at: float = 0
    retry_at: float = 0
    until: float = 0
    spot: CoverSpot | None = None


def fraction(actor):
    return actor.hp / max(1, actor.stats["maxHealth"] if hasattr(actor, "stats") else actor.max_health)


def upgrade(game, bot):
    hero = bot.class_id
    if bot.pending_upgrades:
        if bot.bot_role == bot_roles.BALANCED and hero != "druid":
            skills = ATTACKS[hero]
            healing = HEALING.get(hero, ())
            order = healing[:1] + skills[:2] + healing[1:] + skills[2:]
            priority = ["learn:" + hero + "_" + skill for skill in order]
            power = "spell_power" if bot.stats["spellPower"] > bot.stats["attackPower"] else "attack_power"
            priority += ["max_health", power, "armor", "crit", "regen", "attack_speed"]
        else:
            priority = bot_roles.upgrades(bot)
        choices = {item["id"] for item in bot.pending_upgrades}
        game._choose_upgrade_locked(bot, next((key for key in priority if key in choices), min(choices)))
    if bot.legacy.run.offers:
        bot.legacy.equip(bot, bot_roles.relic(bot)["offer"])


def steer(bot, dx, dz):
    length = math.hypot(dx, dz)
    bot.input = {"up": True} if length > .01 else {}
    bot.direction = (dx / length, dz / length) if bot.input else None


def unsafe_dash(game, bot, target):
    """Keep gap closers out of lethal raid warnings, including delayed rings."""
    for zone in game.ground_effects:
        if not zone.get("lethal"):
            continue
        # Charge, Backstep and Wild Charge land up to 1.45 m beyond the target's edge.
        if danger_clearance(zone, target.x, target.z) <= 1.5 + getattr(target, "hit_radius", 0):
            return True
        # A safe destination across a beam is still unsafe to charge through.
        dx, dz = target.x - bot.x, target.z - bot.z
        steps = max(1, math.ceil(math.hypot(dx, dz)))
        for i in range(steps):
            t = (i + .5) / steps
            if danger_clearance(zone, bot.x + dx * t, bot.z + dz * t) <= .5:
                return True
    return False


def dodge(game, bot, now):
    zones = []
    for zone in game.ground_effects:
        if not zone.get("telegraph") or zone.get("_targetOnly"):
            continue
        move = zone.get("abilityId")
        if move == "boss_eclipse":
            # Start running at the tell, since crossing the room takes several seconds.
            if danger_clearance(zone, bot.x, bot.z) < 1.6:
                game._interrupt_movement_locked(bot)
                steer(bot, *game._approach_direction(bot, zone["x"], zone["z"]))
                return True
            continue
        if move == "boss_cleave" and zone.get("_braced") == bot.id and bot.bot_role == "tank" and fraction(bot) > .3:
            continue
        if move == "boss_vortex":
            # Allow for the inward current between two AI decisions.
            zones.append(dict(zone, radius=zone["radius"] + 1.2))
        elif move in ("boss_geyser", "boss_time_lock", "boss_paradox"):
            # Multiple allies can be marked together. Seek the far side of the
            # whole cluster and leave enough margin for the next AI decision.
            zones.append(dict(zone, radius=zone["radius"] + .75))
        elif move == "boss_cleave" or zone["impactAt"] - now < 1.15:
            zones.append(zone)
    if not any(in_danger(a, bot.x, bot.z) for a in zones):
        return False

    def danger(direction):
        dx, dz = direction
        score = 0
        for distance in (1, 2.5, 5):
            x, z = bot.x + dx * distance, bot.z + dz * distance
            if not game._inside_arena_locked(x, z, 1) or any(
                o.get("blocksMovement") and math.hypot(x-o["x"], z-o["z"]) < o.get("radius", 0) + .55
                for o in game.map_objects
            ):
                score += 5
            for a in zones:
                clearance = danger_clearance(a, x, z)
                score += clearance <= 0
                if a.get("abilityId") in ("boss_vortex", "boss_cleave", "boss_geyser", "boss_time_lock", "boss_paradox"):
                    # Deep in a cone, all short probes can be unsafe. Favour
                    # the nearest flank rather than running along the axis.
                    score += max(0, -clearance) * .03
        return score

    game._interrupt_movement_locked(bot)
    steer(bot, *min(DIRECTIONS, key=danger))
    return True


def allies(game, bot, pvp):
    return [p for p in game.players.values() if not p.spectator and not p.dead
            and p.disconnected_at is None and (not pvp or p.team == bot.team)]


def patient(game, bot, pvp, now):
    if bot.class_id not in HEALING or bot.bot_role == "damage":
        return None
    # Keep fighting while every heal is unavailable. This also covers the
    # first waves, before a support class has learned its first healing spell.
    spells = (bot.class_id + "_" + skill for skill in HEALING[bot.class_id])
    _, slots = tactics.action_bar(bot, game.form_skills)
    if not any(key in slots and now >= bot.cooldowns.get(key, 0)
               and game._ability_form_allowed_locked(bot, game.abilities[key])
               and bot.resource >= tactics.ability_cost(bot, game.abilities[key]) for key in spells):
        return None
    # Save mana and global cooldowns for attacks instead of healing every
    # scratch in duels. A paladin in particular needs to reach melee first.
    threshold = (.45 if bot.class_id == "paladin" else .80) if pvp else HEAL_THRESHOLD
    friends = allies(game, bot, pvp)
    if bot.bot_role == "healer":
        # A healer left alone (including FFA) must leave room for offense.
        threshold = HEAL_THRESHOLD if len(friends) > 1 else .56
    elif bot.bot_role == "tank":
        friends, threshold = [bot], .4
    bg = getattr(game, "bg", None) if pvp else None
    if bg:
        friends = [p for p in friends if game._distance(bot, p) <= 23]
    friends = [p for p in friends if fraction(p) < (.94 if bg and bg.carried(p) else threshold)
               and not tactics.protected(p, now)]
    # Spread heals when another healer has already committed a cast.
    pending = {p.casting["targetId"] for p in game.players.values() if p.casting
               and (not pvp or p.team == bot.team) and casting_at(game, p, "ally")}
    return min(friends, key=lambda p: fraction(p) + .24 * (p.id in pending) + .002 * game._distance(bot, p)
               - (.27 if bg and bg.carried(p) else 0),
               default=None)


def healer_cover(game, bot, foes, hurt, now):
    """Break focus briefly. Commit to one spot so a flanking opponent can catch up."""
    plan = bot.cover
    if now >= plan.until:
        plan.spot = None
    if not plan.spot and now < plan.retry_at:
        return None

    reach = game.abilities[bot.class_id + "_" + HEALING[bot.class_id][0]]["range"]
    anchor = hurt if hurt is not bot else None
    if anchor and (game._distance(bot, anchor) > reach or not game._has_los_locked(bot, anchor)):
        # Getting a teammate back in healing range takes precedence over hiding.
        plan.spot = None
        plan.react_at = 0
        return None
    if not anchor:
        anchor = min((p for p in allies(game, bot, True) if p is not bot),
                     key=lambda p: fraction(p) + .01 * game._distance(bot, p), default=None)

    def healing_penalty(spot):
        if not anchor:
            return 0
        if game._distance(spot, anchor) > reach:
            return math.inf
        if game._has_los_locked(spot, anchor):
            return 0
        # A healthy teammate fighting right beside the shooter may be screened
        # by the same pillar. Accept that only until they need a heal.
        return 12 if fraction(anchor) >= HEAL_THRESHOLD else math.inf

    if plan.spot:
        if math.isinf(healing_penalty(plan.spot)):
            plan.spot = None
        return plan.spot

    attackers = [p for p in foes if p.disconnected_at is None
                 and (p.target_id == bot.id or (p.casting and p.casting.get("targetId") == bot.id))
                 and game._distance(bot, p) <= (20 if p.class_id in RANGED else 4)
                 and game._has_los_locked(bot, p)]
    if not attackers or bot.y >= 3.8:
        plan.react_at = 0
        return None
    if not plan.react_at:
        plan.react_at = now + random.uniform(.45, 1.05)
    if now < plan.react_at:
        return None
    plan.react_at = 0
    plan.retry_at = now + 2.5
    if random.random() < .18:
        return None

    # Break ranged fire first, even if a melee fighter is already in pursuit.
    ranged = [p for p in attackers if p.class_id in RANGED]
    plan.spot = cover_spot(game, bot, ranged or attackers, healing_penalty)
    if plan.spot:
        plan.until = now + 3
        plan.retry_at = plan.until + random.uniform(2.5, 4)
    return plan.spot


def cover_spot(game, bot, attackers, healing_penalty):
    """Sample outside the collision radius using the same sight test as combat."""
    destination = None
    best = math.inf
    for px, pz, radius in game.pillars:
        for dx, dz in DIRECTIONS:
            x, z = px + dx * (radius + .65), pz + dz * (radius + .65)
            spot = CoverSpot(x, game._surface_height_locked(x, z, bot.y), z)
            distance = game._distance(bot, spot)
            if distance > 12:
                continue
            exposed = sum(game._has_los_locked(p, spot) for p in attackers)
            score = distance + 7 * exposed + healing_penalty(spot)
            if exposed < len(attackers) and score < best:
                best, destination = score, spot
    return destination


def presence(role):
    return {"tank": "frost_presence", "damage": "plague_presence"}.get(role, "blood_presence")


def druid_form(game, bot, pvp):
    """Mirrors inherit the player's actual form and skills, not a random kit."""
    current = bot.shapeshift_form
    if current in ("cat", "bear", "owl"):
        return current
    slots = bot.ability_slots
    if "druid_tree_form" in slots and (current == "tree" or bot.bot_role == "healer"
                                       or not ({"druid_cat_form", "druid_owl_form"} & slots.keys())):
        # In FFA or after losing the party, a tree has to shift back to attack.
        if any(p is not bot and not (p.is_bot and p.class_id == "druid" and p.bot_role == "healer")
               for p in allies(game, bot, pvp)):
            return "tree"
    return next((form for form in ("owl", "cat", "bear") if f"druid_{form}_form" in slots), None)


def preparation(game, bot):
    if bot.class_id == "deathknight":
        return "deathknight_" + presence(bot.bot_role)
    if bot.class_id == "druid" and not bot.shapeshift_form:
        form = druid_form(game, bot, True)
        return f"druid_{form}_form" if form else None
    return PVP_PREPARATION.get(bot.class_id)


def druid_actions(bot, enemy, distance, hurt, pvp, form):
    current = bot.shapeshift_form
    if current != form:
        yield (form or current) + "_form"
    if hurt:
        if current == "tree" and fraction(hurt) < .7:
            yield "bloom"
        yield from HEALING["druid"]
    elif enemy and current in ("bear", "cat"):
        if distance > 4:
            yield "wild_charge"
        if distance <= 3:
            yield "bear_bash" if current == "bear" else "maim"
        yield "maul" if current == "bear" else "rake"
        yield "starfall"
    elif enemy and current != "tree":
        if not current and pvp and bot.bot_role == "healer" and distance < 5 and enemy.target_id == bot.id:
            yield "cyclone"
        yield from ATTACKS["druid"]
        if current == "owl":
            yield "starfire"


def actions(bot, enemy, distance, hurt, pvp=False, form=None):
    hero = bot.class_id
    role = bot.bot_role
    if hero == "druid":
        yield from druid_actions(bot, enemy, distance, hurt, pvp, form)
        return
    if pvp and hero == "paladin" and fraction(bot) < .45 and not bot.shield:
        yield "divine_shield"
    if hurt:
        spells = HEALING[hero]
        if role == "healer":
            if hero == "paladin":
                if fraction(hurt) < .3:
                    yield "lay_on_hands"
                if fraction(hurt) < .6:
                    yield "holy_shock"
            if hero == "shaman":
                if fraction(hurt) < .35:
                    yield "riptide"
                yield "chain_heal"
                if fraction(hurt) < .65:
                    yield "riptide"
                if distance <= 6:
                    yield "healing_stream_totem"
        if hero == "priest" and fraction(hurt) < (.65 if role == "healer" else .35) and not hurt.shield:
            yield "barrier"
        if role == "healer" and hero == "priest" and hurt is bot and fraction(bot) < .5:
            # Prefer instant recovery when repeated melee interrupts threaten a hard cast.
            yield "holy_nova"
            yield "renew"
        if hero == "priest" and fraction(hurt) > (.60 if pvp else .76):
            yield "renew"
        yield from spells
        return
    if not enemy:
        return
    if role == "healer" and hero == "priest" and distance < 5:
        yield "holy_nova"
    if hero == "warrior":
        if role == "tank":
            if fraction(bot) < .7 and not bot.shield:
                yield "shield_wall"
            if not pvp and enemy.target_id != bot.id:
                yield "taunting_blow"
            if distance < 4:
                yield "thunder_clap"
        if distance <= 2.4 and fraction(enemy) < .35:
            yield "execute"
        if fraction(bot) < .48 and not bot.shield and distance < 10:
            yield "shield_wall"
        if 4 <= distance <= 14 and abs(getattr(enemy, "y", 0) - getattr(bot, "y", 0)) < 1:
            yield "charge"
        if distance <= 2.4:
            yield "concussive_slam"
        if distance <= 4:
            yield "thunder_clap"
            yield "whirlwind"
        if role == "tank":
            yield "taunting_blow"
        yield "strike"
        return
    if not pvp and hero == "paladin" and fraction(bot) < .35:
        yield "divine_shield"
    if hero == "paladin" and role != bot_roles.BALANCED:
        if role == "tank" and distance <= 4:
            yield "consecration"
        if role in ("damage", "tank"):
            yield "avengers_shield"
    if hero == "mage":
        if distance < 4:
            yield "frost_nova"
        if role == "damage":
            yield from ("mirror_image", "meteor", "arcane_missiles")
        if pvp:
            if distance > 5 and not enemy.slow_percent:
                yield "frostbolt"
            yield "fireball"
        yield from ("mirror_image", "meteor", "frostbolt" if not getattr(enemy, "slow_percent", 0) else "fireball", "fireball")
        return
    if hero == "priest":
        if role == "damage":
            if fraction(bot) < .35 and not bot.shield:
                yield "barrier"
            if distance < 5:
                yield "holy_nova"
        yield from ("vampiric_embrace", "shadow_word_pain")
        if role == "damage":
            yield "mind_flay"
        yield "smite"
        return
    if hero == "hunter":
        yield "call_wolf"
        if distance < 3:
            yield "snare_trap"
        if role == "damage":
            yield from ("explosive_shot", "multishot", "power_shot", "arrow_barrage", "quick_shot")
        else:
            yield from ("explosive_shot", "arrow_barrage", "multishot", "quick_shot", "power_shot")
        return
    if hero == "warlock" and bot.bond.pet:
        if pvp and distance < 6:
            yield "fear"
        if role == "damage" and fraction(bot) < .5:
            yield "siphon_life"
        yield from ATTACKS[hero][1:]
        return
    if hero == "deathknight":
        if not bot.bond.presence:
            yield presence(role)
        if role == "tank" and fraction(bot) < .75 and not bot.shield:
            yield "bone_aegis"
        if distance > 4:
            # Keep Grip for a cast or a pull into allied reach. A long
            # opening pull strands the Death Knight away from the party.
            hold_grip = pvp and role == "tank" and enemy.bot_role == "healer" and distance > 10
            if not hold_grip or enemy.casting:
                yield "death_grip"
            if role in ("damage", "tank"):
                yield "chains_of_ice"
        if role == "damage" and fraction(enemy) <= .35:
            yield "soul_reaper"
        yield "army_of_the_dead"
        if distance < 5:
            yield "howling_blast"
        yield "rune_strike"
        return
    if hero == "shaman":
        yield "spirit_wolves"
        if distance < 4:
            yield "thunderstorm"
        if not pvp or distance <= 6:
            yield "searing_totem"
        if role == "damage":
            yield "chain_lightning"
    if hero == "rogue" and role == "damage":
        if distance > 3:
            yield "shadowstep"
        if fraction(enemy) < .45:
            yield "eviscerate"
    if hero == "rogue" and distance > 6:
        yield "sprint"
    yield from ATTACKS[hero]


def protect(game, bot, foe, now, pvp):
    """Intercept a threatened teammate or apply a missing blessing before attacking."""
    if bot.bot_role == "tank" and bot.class_id == "warrior" and foe:
        target = game.players.get(foe.target_id)
        if (not target or target is bot or target.spectator or target.dead or target.disconnected_at is not None
                or (pvp and target.team != bot.team) or fraction(target) >= .7
                or tactics.frozen(bot, now) or tactics.active(target, tactics.INTERVENE, now)):
            return False
        key = tactics.INTERVENE
    elif bot.class_id == "paladin":
        key = "paladin_blessing_of_might" if bot.bot_role == "damage" else tactics.KINGS
        target = bot
        if bot.bot_role == "healer":
            # Buff the front line first, then yourself. Leave mana for an emergency heal.
            if bot.resource < 60:
                return False
            target = next((p for p in allies(game, bot, pvp) if combat_stats.is_tank(p)
                           and not tactics.active(p, key, now) and game._distance(p, bot) <= 18), bot)
        if tactics.active(target, key, now):
            return False
    else:
        return False
    if key not in bot.ability_slots or now < bot.cooldowns.get(key, 0):
        return False
    ability = game.abilities[key]
    if (game._distance(bot, target) > ability["range"] or not tactics.can_see(game, bot, target, pvp)
            or bot.resource < tactics.ability_cost(bot, ability)):
        return False
    if not pvp and key == tactics.INTERVENE and unsafe_dash(game, bot, target):
        return False
    bot.ally_target_id = target.id
    cast = game._cast_locked if pvp else game._cast_ability_locked
    cast(bot, bot.ability_slots[key], None)
    return True


def casting_at(game, actor, target_type):
    # Mounts use the cast timer but are not part of any class spell book.
    return actor.casting and game.abilities.get(actor.casting["abilityId"], {}).get("targetType") == target_type


def role_priority(game, bot, foe, pvp):
    if bot.bot_role == "tank":
        # Peel enemies off teammates, particularly off a healer. In PvE also
        # hold the boss instead of following damage dealers onto small adds.
        friendly = game.players.get(foe.target_id)
        priority = 8 if not pvp and foe.boss else 0
        if pvp and bot.class_id == "deathknight":
            # Frost can disrupt a heal and pull its caster into the group.
            if casting_at(game, foe, "ally"):
                priority += 25
            elif foe.bot_role == "healer":
                priority += 13
        if friendly and friendly is not bot and (not pvp or friendly.team == bot.team):
            priority += 13 if friendly.bot_role == "healer" else 9
        return priority
    if bot.bot_role == "damage":
        if pvp:
            support = foe.bot_role == "healer" or casting_at(game, foe, "ally")
        else:
            support = foe.type in ("bellwing", "oracle", getattr(game, "healer", None))
        return 12 * (1 - fraction(foe)) + (9 if support else 0)
    if bot.bot_role == "healer" and foe.target_id == bot.id:
        return 6
    return 0


def drive(game, bot, now, pvp):
    if bot.charge or now < bot.think_at:
        return
    bg = getattr(game, "bg", None) if pvp else None
    bot.think_at = now + (.09 if bg else .16 if not pvp or len(game.players) > 6 else 0)
    if pvp:
        if now < max(bot.stun_until, bot.fear_until, game.gates_open_at or 0):
            steer(bot, 0, 0)
            if game.gates_open_at and now < game.gates_open_at and not bot.casting:
                spell = preparation(game, bot)
                # Let the partner draw initial focus before breaking stealth.
                if (bot.class_id == "rogue" and game.gates_open_at - now < .6 and not bot.stealth_until
                        and any(p is not bot and p.team == bot.team and not p.spectator for p in game.players.values())):
                    spell = "rogue_vanish"
                if spell in bot.ability_slots and not (bot.bond.presence or bot.bond.pet):
                    game._cast_locked(bot, bot.ability_slots[spell], None)
            return
    else:
        upgrade(game, bot)
        if dodge(game, bot, now):
            return
        if game.wave_event and (step := game.wave_event.dodge(bot, now, DIRECTIONS)):
            game._interrupt_movement_locked(bot)
            steer(bot, *step)
            return
    steer(bot, 0, 0)
    frozen = pvp and tactics.frozen(bot, now)
    if bot.casting:
        target = game.players.get(bot.casting.get("targetId")) if pvp else None
        if bot.bot_role == "healer" and casting_at(game, bot, "enemy"):
            urgent = patient(game, bot, pvp, now)
            if not urgent or ((not pvp or urgent is bot) and fraction(urgent) >= .4):
                return
        elif frozen or not target or bot.class_id != "hunter" or game._distance(bot, target) <= 9:
            return
        game._interrupt_movement_locked(bot)

    def sight(target):
        return tactics.can_see(game, bot, target, pvp)

    form = druid_form(game, bot, pvp) if bot.class_id == "druid" else None
    order = None
    if bg:
        healer = bot.class_id in HEALING and bot.bot_role not in ("damage", "tank") and form not in ("owl", "cat")
        strategy = suncrest_bots if isinstance(bg, suncrest.Battleground) else emberfall_bots
        order = strategy.orders(game, bot, now, healer)
        if bot.casting:
            return
    target_distance = game._distance if pvp else game._target_distance
    if pvp:
        foes = [p for p in game.players.values() if game._is_enemy_locked(bot, p)
                and not p.dead and (not bg or target_distance(bot, p) <= 28)
                and tactics.visible(bot, p, now) and not tactics.protected(p, now)
                and (not isinstance(bg, suncrest.Battleground) or sight(p))]
    else:
        foes = [e for e in game.enemies.values() if e.hp > 0 and not tactics.protected(e, now)
                and not (e.signature and (e.signature.links or e.signature.takeoff is not None
                         and (bot.class_id not in RANGED or form in ("cat", "bear"))))]

    def score(foe):
        priority = role_priority(game, bot, foe, pvp) + (3 if foe.id == bot.target_id else 0)
        if bg:
            if suncrest.opening(foe):
                priority += 30
            if bg.carried(foe):
                priority += 16
            target = game.players.get(foe.target_id)
            if target and bg.carried(target):
                priority += 7
        if pvp and foe.shield > 10000:
            # Switch focus away from Ice Block / Divine Shield in team fights.
            priority -= 30
        elif not pvp:
            priority += 5 * foe.alerted + 6 * (foe.type in ("bellwing", "oracle"))
            if foe.linked_to and bot.bot_role != "tank":
                priority += 16
            if hasattr(game, "raid_priority"):
                priority += game.raid_priority(bot, foe, now)
        return target_distance(bot, foe) + 5 * fraction(foe) - priority + (0 if sight(foe) else 6)

    enemy = min(foes, key=score, default=None)
    bot.target_id = enemy.id if enemy else None
    hurt = patient(game, bot, pvp, now)
    bot.ally_target_id = hurt.id if hurt else None
    cover = healer_cover(game, bot, foes, hurt, now) if pvp and not bg and bot.bot_role == "healer" and not frozen else None
    if (not cover and bot.bot_role != bot_roles.BALANCED and not hurt and now >= bot.global_cooldown_until
            and protect(game, bot, enemy, now, pvp)):
        return
    goal = hurt or enemy
    if goal is None:
        if order and not frozen:
            # Use the same two-second cast as players on long, clear routes.
            if (not bot.mounted and not bg.carried(bot) and not bot.dots
                    and target_distance(bot, order.goal) > 35):
                bg.toggle_mount(game, bot, now)
                if bot.casting:
                    return
            steer(bot, *emberfall_bots.advance(game, bot, order))
        return
    distance = game._distance(bot, goal) if hurt else target_distance(bot, goal)
    visible = sight(goal)
    reach = 11 if hurt else 9 if bot.class_id in RANGED else 1.65
    if pvp and not hurt:
        reach = getattr(game, "bot_ranges", PVP_RANGE).get(bot.class_id, reach)
    if pvp and hurt and bot.class_id == "shaman":
        reach = 4
    support = bot.bot_role == "healer" and len(allies(game, bot, pvp)) > 1
    if bot.bot_role == "healer":
        # Work from the back line when there is a party to protect. In FFA
        # and after allies die, close to auto-attack range once mana runs low.
        reach = 12 if hurt or support or bot.resource > 25 else bot.stats["autoAttackRange"] * .85
        if hurt and bot.class_id == "shaman" and "shaman_healing_stream_totem" in bot.ability_slots:
            reach = 5
    elif not hurt and form == "owl":
        reach = 15
    elif not hurt and (bot.bot_role == "tank" or form in ("cat", "bear")):
        reach = 1.65
    elif not pvp and bot.bot_role == "damage" and bot.class_id in RANGED:
        reach = 12
    if bg and reach >= 9 and (bot.class_id in battleground.CASTERS or hurt and bot.class_id == "paladin"):
        # Preserve the preferred distance as a fraction of the new spell range.
        reach *= battleground.SPELL_REACH
    if order:
        if not frozen:
            steer(bot, *emberfall_bots.advance(game, bot, order, goal, visible and distance <= reach))
        # A warrior with no rage needs a melee swing before it can cast.
        if bot.mounted and not bot.input and not hurt and visible and distance <= bot.stats["autoAttackRange"]:
            bg.toggle_mount(game, bot, now)
    elif cover:
        if game._distance(bot, cover) > .3:
            game._route_bot_locked(bot, cover, False)
        if not hurt:
            return
    elif not frozen and (distance > reach or not visible):
        if pvp:
            game._route_bot_locked(bot, goal, visible)
        else:
            steer(bot, *game._approach_direction(bot, goal.x, goal.z))
    elif (not pvp and not hurt and bot.bot_role == "tank" and enemy.type == "arena_overlord"
          and enemy.target_id == bot.id):
        # Turn Crown Cleaver away from the party before the direction locks.
        others = [p for p in allies(game, bot, False) if p is not bot]
        if others:
            dx = sum(enemy.x-p.x for p in others)
            dz = sum(enemy.z-p.z for p in others)
            length = max(.01, math.hypot(dx, dz))
            x, z = enemy.x + dx*1.35/length, enemy.z + dz*1.35/length
            if math.hypot(x-bot.x, z-bot.z) > .45 and game._inside_arena_locked(x, z, 1):
                steer(bot, *game._approach_direction(bot, x, z))
    elif (not pvp and not hurt and bot.bot_role == "damage" and reach < 2 and enemy.target_id
          and enemy.target_id != bot.id):
        # Melee specialists go behind a distracted enemy.
        behind = 1.3 + enemy.hit_radius
        x, z = enemy.x - behind * math.sin(enemy.facing), enemy.z - behind * math.cos(enemy.facing)
        if math.hypot(x - bot.x, z - bot.z) > .5:
            steer(bot, *game._approach_direction(bot, x, z))
    if not visible or now < bot.global_cooldown_until:
        return
    if support and not hurt and bot.resource < .35 * bot.stats["maxResource"]:
        return
    _, slots = tactics.action_bar(bot, game.form_skills)
    for name in actions(bot, enemy, distance, hurt, pvp, form):
        key = bot.class_id + "_" + name
        slot = slots.get(key)
        if not slot or now < bot.cooldowns.get(key, 0):
            continue
        ability = game.abilities[key]
        if not pvp and not hurt and enemy.signature and enemy.signature.blocked(game, bot, key):
            continue
        if not game._ability_form_allowed_locked(bot, ability):
            continue
        if order and order.carrier and name in ("divine_shield", "vanish", "ice_block"):
            continue
        if (frozen or cover or order and order.committed) and tactics.requires_movement(bot, ability):
            continue
        if bot.resource < tactics.ability_cost(bot, ability):
            continue
        if key == tactics.CHAIN_HEAL:
            reach = ability["effects"][0]["jumpRange"]
            if not any(p is not hurt and tactics.living_ally(bot, p, now, pvp) and fraction(p) < HEAL_THRESHOLD
                       and game._distance(hurt, p) <= reach and tactics.can_see(game, hurt, p, pvp)
                       for p in game.players.values()):
                continue
        # Ground attacks still need the exact point the bot will submit in range.
        cast_distance = game._distance(bot, goal) if ability["targetType"] == "ground" else distance
        if ability["targetType"] != "self" and cast_distance > ability["range"]:
            continue
        if not pvp and game.ground_effects and tactics.requires_movement(bot, ability) and unsafe_dash(game, bot, goal):
            continue
        if (pvp or bot.bot_role == "healer") and name == "healing_stream_totem" and distance > ability["effects"][0]["radius"]:
            continue
        if ability["targetType"] == "self" and not hurt and distance > 5 and name in (
                "divine_storm", "consecration", "holy_nova", "starfall"):
            continue
        if ability.get("castTime"):
            # Keep moving between instant self-heals. Always stop for teammates
            # or a critical self-heal, and never interrupt a heal to take cover.
            if bot.input and (not hurt or (cover and hurt is bot and fraction(bot) >= .3)):
                continue
            steer(bot, 0, 0)
        ground = {"x": goal.x, "z": goal.z} if ability["targetType"] == "ground" else None
        cast = game._cast_locked if pvp else game._cast_ability_locked
        cast(bot, slot, ground)
        return
