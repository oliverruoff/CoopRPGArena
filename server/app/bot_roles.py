"""Specialist loadouts. PvE learns the same skills over time, PvP spends ten points."""
import random


BALANCED = "balanced"
KITS = {
    "tank": {
        "warrior": ("shield_wall charge thunder_clap intervene concussive_slam strike",
                    "max_health max_health armor resistance"),
        "paladin": ("consecration hammer_of_justice divine_storm judgement blessing_of_kings divine_shield",
                    "max_health armor resistance resource_regen"),
        "deathknight": ("frost_presence death_grip bone_aegis howling_blast rune_strike chains_of_ice",
                        "max_health armor resistance max_health"),
        "druid": ("bear_form maul wild_charge starfall moonfire wild_growth",
                  "max_health armor resistance attack_power"),
    },
    "healer": {
        "priest": ("renew barrier heal smite shadow_word_pain holy_nova",
                   "spell_power resource_regen cast_speed resource_cost"),
        "paladin": ("flash_of_light divine_shield blessing_of_kings judgement hammer_of_justice divine_storm",
                    "spell_power resource_regen resource_cost max_resource"),
        "shaman": ("healing_wave riptide healing_stream_totem lightning_bolt frost_shock thunderstorm",
                   "spell_power resource_regen cast_speed resource_cost"),
        "druid": ("rejuvenation wild_growth moonfire starfall cyclone wild_charge",
                  "spell_power resource_regen resource_cost max_resource"),
    },
    "damage": {
        "warrior": ("charge execute whirlwind thunder_clap strike concussive_slam",
                    "attack_power attack_power crit move_speed"),
        "paladin": ("divine_storm avengers_shield judgement hammer_of_justice consecration blessing_of_might",
                    "attack_power spell_power crit move_speed"),
        "hunter": ("explosive_shot quick_shot power_shot multishot call_wolf arrow_barrage",
                   "attack_power attack_power crit resource_regen"),
        "mage": ("meteor frostbolt fireball frost_nova mirror_image arcane_missiles",
                 "spell_power spell_power cast_speed crit"),
        "priest": ("shadow_word_pain smite vampiric_embrace mind_flay holy_nova barrier",
                   "spell_power spell_power cast_speed resource_regen"),
        "shaman": ("chain_lightning frost_shock spirit_wolves lightning_bolt searing_totem thunderstorm",
                   "spell_power crit cast_speed resource_regen"),
        "druid": ("cat_form rake wild_charge starfall moonfire wild_growth",
                  "attack_power attack_power move_speed crit"),
        "rogue": ("poisoned_blades eviscerate shadowstep kidney_shot backstep sprint",
                  "attack_power attack_power crit resource_regen"),
        "deathknight": ("plague_presence death_grip soul_reaper rune_strike howling_blast chains_of_ice",
                        "attack_power attack_power crit move_speed"),
        "warlock": ("summon_imp corruption immolate soul_harvest shadow_bolt siphon_life",
                    "spell_power spell_power crit cast_speed"),
    },
}


def allowed(classes, hero, role):
    if not isinstance(hero, str) or not isinstance(role, str):
        return False
    pool = classes if role == BALANCED else KITS.get(role, {})
    return bool(pool) and (hero == "random" or (hero in classes and hero in pool))


def roll(classes, role):
    return random.choice(tuple(hero for hero in classes if allowed(classes, hero, role)))


def change(game, msg):
    bot_id, role = msg.get("botId"), msg.get("botRole")
    bot = game.players.get(bot_id) if isinstance(bot_id, str) else None
    if not bot or not bot.is_bot or bot.bot_role == role:
        return
    if not allowed(game.classes, "random" if bot.random_class else bot.class_id, role):
        return
    bot.bot_role = role
    # Keep a compatible preview. Random slots always roll again at match start.
    hero = bot.class_id if allowed(game.classes, bot.class_id, role) else roll(game.classes, role)
    game._equip_bot_locked(bot, hero)
    game._update_countdown_locked()


def lobby_stats(bot):
    if bot.bot_role == "tank":
        return ("max_health", "armor", "resistance")
    if bot.bot_role == "healer":
        return ("spell_power", "resource_efficiency", "regen")
    caster = bot.base_stats["spellPower"] > bot.base_stats["attackPower"]
    if bot.bot_role == "damage":
        if caster and bot.class_id != "druid":
            return ("spell_power", "crit", "cast_speed")
        return ("attack_power", "crit", "attack_speed")
    return ("max_health", "spell_power" if caster else "attack_power", "armor")


def upgrades(bot):
    skills = KITS[bot.bot_role][bot.class_id][0].split()
    if bot.bot_role == "tank" and bot.class_id == "warrior":
        skills.insert(0, "taunting_blow")
    if bot.bot_role == "healer" and bot.class_id == "paladin":
        skills.insert(1, "lay_on_hands")
    return (["learn:" + bot.class_id + "_" + skill for skill in skills]
            + list(lobby_stats(bot)) + ["max_health", "cooldown_reduction", "regen", "armor", "resistance"])


def relic(bot):
    preferred = {"tank": ("aegis", "dial"), "healer": ("quill", "dial"),
                 "damage": ("prism", "fang", "quill")}.get(bot.bot_role, ())
    offers = bot.legacy.run.offers
    return next((o for key in preferred for o in offers if o["id"] == key), offers[0])
