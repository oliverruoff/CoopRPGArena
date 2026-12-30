"""Server-controlled party members. All actions use the player's actual slots and resources."""
import math

from . import tactics
from .encounters import in_danger

HEALING = {
    "priest": ("heal", "renew", "barrier"),
    "paladin": ("flash_of_light", "lay_on_hands"),
    "druid": ("rejuvenation", "wild_growth"),
    "shaman": ("healing_wave", "riptide", "healing_stream_totem"),
}
RANGED = {"mage", "priest", "warlock", "hunter", "shaman", "druid"}
PVP_RANGE = {"mage": 18, "priest": 16, "warlock": 14, "shaman": 15}
PVP_PREPARATION = {"warlock": "warlock_summon_imp", "deathknight": "deathknight_blood_presence"}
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


def fraction(actor):
    return actor.hp / max(1, actor.stats["maxHealth"] if hasattr(actor, "stats") else actor.max_health)


def upgrade(game, bot):
    hero = bot.class_id
    if bot.pending_upgrades:
        skills = ATTACKS[hero]
        healing = HEALING.get(hero, ())
        order = healing[:1] + skills[:2] + healing[1:] + skills[2:]
        priority = ["learn:" + hero + "_" + skill for skill in order]
        power = "spell_power" if bot.stats["spellPower"] > bot.stats["attackPower"] else "attack_power"
        priority += ["max_health", power, "armor", "crit", "regen", "attack_speed", "resistance"]
        choices = {item["id"] for item in bot.pending_upgrades}
        game._choose_upgrade_locked(bot, next((key for key in priority if key in choices), min(choices)))
    if bot.legacy.run.offers:
        bot.legacy.equip(bot, bot.legacy.run.offers[0]["offer"])


def steer(bot, dx, dz):
    length = math.hypot(dx, dz)
    bot.input = {"up": True} if length > .01 else {}
    bot.direction = (dx / length, dz / length) if bot.input else None


def dodge(game, bot, now):
    zones = [a for a in game.ground_effects if a.get("telegraph") and a["impactAt"] - now < 1.15]
    if not any(in_danger(a, bot.x, bot.z) for a in zones):
        return False

    def danger(direction):
        dx, dz = direction
        score = 0
        for distance in (1, 2.5, 5):
            x, z = bot.x + dx * distance, bot.z + dz * distance
            if math.hypot(x, z) > game.constants["arenaRadius"] - 1 or any(
                o.get("blocksMovement") and math.hypot(x-o["x"], z-o["z"]) < o.get("radius", 0) + .55
                for o in game.map_objects
            ):
                score += 5
            score += sum(in_danger(a, x, z) for a in zones)
        return score

    game._interrupt_movement_locked(bot)
    steer(bot, *min(DIRECTIONS, key=danger))
    return True


def patient(game, bot, pvp, now):
    if bot.class_id not in HEALING:
        return None
    # Keep fighting while every heal is unavailable. This also covers the
    # first waves, before a support class has learned its first healing spell.
    spells = (bot.class_id + "_" + skill for skill in HEALING[bot.class_id])
    if not any(key in bot.ability_slots and now >= bot.cooldowns.get(key, 0)
               and bot.resource >= tactics.ability_cost(bot, game.abilities[key]) for key in spells):
        return None
    # Save mana and global cooldowns for attacks instead of healing every
    # scratch in duels. A paladin in particular needs to reach melee first.
    threshold = (.45 if bot.class_id == "paladin" else .80) if pvp else .94
    friends = [p for p in game.players.values() if not p.spectator and not p.dead
               and p.disconnected_at is None and (not pvp or p.team == bot.team)
               and fraction(p) < threshold and not tactics.protected(p, now)]
    # Spread heals when another healer has already committed a cast.
    pending = {p.casting["targetId"] for p in game.players.values() if p.casting
               and (not pvp or p.team == bot.team) and game.abilities[p.casting["abilityId"]]["targetType"] == "ally"}
    return min(friends, key=lambda p: fraction(p) + .24 * (p.id in pending) + .002 * game._distance(bot, p),
               default=None)


def actions(bot, enemy, distance, hurt, pvp=False):
    hero = bot.class_id
    if pvp and hero == "paladin" and fraction(bot) < .45 and not bot.shield:
        yield "divine_shield"
    if hurt:
        spells = HEALING[hero]
        if hero == "priest" and fraction(hurt) < .35 and not hurt.shield:
            yield "barrier"
        if hero == "priest" and fraction(hurt) > (.60 if pvp else .76):
            yield "renew"
        yield from spells
        return
    if not enemy:
        return
    if hero == "warrior":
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
        yield "strike"
        return
    if not pvp and hero == "paladin" and fraction(bot) < .35:
        yield "divine_shield"
    if hero == "mage":
        if distance < 4:
            yield "frost_nova"
        if pvp:
            if distance > 5 and not enemy.slow_percent:
                yield "frostbolt"
            yield "fireball"
        yield from ("mirror_image", "meteor", "frostbolt" if not getattr(enemy, "slow_percent", 0) else "fireball", "fireball")
        return
    if hero == "priest":
        yield from ("vampiric_embrace", "shadow_word_pain", "smite")
        return
    if hero == "hunter":
        yield "call_wolf"
        if distance < 3:
            yield "snare_trap"
        yield from ("explosive_shot", "arrow_barrage", "multishot", "quick_shot", "power_shot")
        return
    if hero == "warlock" and bot.bond.pet:
        if pvp and distance < 6:
            yield "fear"
        yield from ATTACKS[hero][1:]
        return
    if hero == "deathknight":
        if not bot.bond.presence:
            yield "blood_presence"
        if distance > 4:
            yield "death_grip"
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
    if hero == "rogue" and distance > 6:
        yield "sprint"
    yield from ATTACKS[hero]


def drive(game, bot, now, pvp):
    if bot.charge or now < bot.think_at:
        return
    bot.think_at = now + (.16 if not pvp or len(game.players) > 6 else 0)
    if pvp:
        if now < max(bot.stun_until, bot.fear_until, game.gates_open_at or 0):
            steer(bot, 0, 0)
            if game.gates_open_at and now < game.gates_open_at and not bot.casting:
                spell = PVP_PREPARATION.get(bot.class_id)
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
    steer(bot, 0, 0)
    frozen = pvp and tactics.frozen(bot, now)
    if bot.casting:
        target = game.players.get(bot.casting.get("targetId")) if pvp else None
        if frozen or not target or bot.class_id != "hunter" or game._distance(bot, target) <= 9:
            return
        game._interrupt_movement_locked(bot)

    def sight(target):
        if pvp:
            return game._has_los_locked(bot, target)
        return not game._line_of_sight_blocked_locked(bot.x, bot.z, target.x, target.z)

    if pvp:
        foes = [p for p in game.players.values() if game._is_enemy_locked(bot, p)
                and not p.dead and tactics.visible(bot, p, now) and not tactics.protected(p, now)]
    else:
        foes = [e for e in game.enemies.values() if e.hp > 0 and not tactics.protected(e, now)]

    def score(foe):
        priority = 3 if foe.id == bot.target_id else 0
        if pvp and foe.shield > 10000:
            # Switch focus away from Ice Block / Divine Shield in team fights.
            priority -= 30
        elif not pvp:
            priority += 5 * foe.alerted + 6 * (foe.type in ("bellwing", "oracle"))
        return game._distance(bot, foe) + 5 * fraction(foe) - priority + (0 if sight(foe) else 6)

    enemy = min(foes, key=score, default=None)
    bot.target_id = enemy.id if enemy else None
    hurt = patient(game, bot, pvp, now)
    bot.ally_target_id = hurt.id if hurt else None
    goal = hurt or enemy
    if goal is None:
        return
    distance = game._distance(bot, goal)
    visible = sight(goal)
    reach = 11 if hurt else 9 if bot.class_id in RANGED else 1.65
    if pvp and not hurt:
        reach = PVP_RANGE.get(bot.class_id, reach)
    if pvp and hurt and bot.class_id == "shaman":
        reach = 4
    if not frozen and (distance > reach or not visible):
        if pvp:
            game._route_bot_locked(bot, goal, visible)
        else:
            steer(bot, *game._approach_direction(bot, goal.x, goal.z))
    if not visible or now < bot.global_cooldown_until:
        return
    for name in actions(bot, enemy, distance, hurt, pvp):
        key = bot.class_id + "_" + name
        slot = bot.ability_slots.get(key)
        if not slot or now < bot.cooldowns.get(key, 0):
            continue
        ability = game.abilities[key]
        if frozen and tactics.requires_movement(bot, ability):
            continue
        if bot.resource < tactics.ability_cost(bot, ability):
            continue
        if ability["targetType"] != "self" and distance > ability["range"]:
            continue
        if pvp and name == "healing_stream_totem" and distance > ability["effects"][0]["radius"]:
            continue
        if ability["targetType"] == "self" and not hurt and distance > 5 and name in (
                "divine_storm", "consecration", "holy_nova", "starfall"):
            continue
        if ability.get("castTime"):
            if bot.input and not hurt:
                continue
            steer(bot, 0, 0)
        ground = {"x": goal.x, "z": goal.z} if ability["targetType"] == "ground" else None
        cast = game._cast_locked if pvp else game._cast_ability_locked
        cast(bot, slot, ground)
        return
