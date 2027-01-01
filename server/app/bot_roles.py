"""Specialist loadouts. PvE learns the same skills over time, PvP spends ten points."""
import random


BALANCED = "balanced"
KITS = {
    "tank": {
        "warrior": ("shield_wall charge thunder_clap intervene concussive_slam strike",
                    "max_health max_health armor armor"),
        "paladin": ("consecration avengers_shield divine_storm judgement blessing_of_kings divine_shield",
                    "max_health max_health armor armor"),
        "deathknight": ("frost_presence death_grip bone_aegis howling_blast rune_strike chains_of_ice",
                        "max_health max_health armor armor"),
        "druid": ("bear_form maul wild_charge starfall moonfire wild_growth",
                  "max_health max_health armor armor"),
    },
    "healer": {
        "priest": ("renew barrier heal smite shadow_word_pain holy_nova",
                   "spell_power resource_regen cast_speed resource_cost"),
        "paladin": ("flash_of_light holy_shock blessing_of_kings judgement divine_shield divine_storm",
                    "spell_power resource_regen resource_cost max_resource"),
        "shaman": ("healing_wave riptide chain_heal healing_stream_totem frost_shock thunderstorm",
                   "spell_power resource_regen cast_speed resource_cost"),
        "druid": ("tree_form rejuvenation wild_growth moonfire starfall cyclone",
                  "spell_power resource_regen resource_cost max_resource"),
    },
    "damage": {
        "warrior": ("charge execute whirlwind thunder_clap strike concussive_slam",
                    "attack_power attack_power crit cooldown"),
        "paladin": ("divine_storm avengers_shield judgement hammer_of_justice consecration blessing_of_might",
                    "attack_power spell_power crit cooldown"),
        "hunter": ("explosive_shot quick_shot power_shot multishot call_wolf arrow_barrage",
                   "attack_power attack_power crit resource_regen"),
        "mage": ("meteor frostbolt fireball frost_nova mirror_image arcane_missiles",
                 "spell_power spell_power cast_speed crit"),
        "priest": ("shadow_word_pain smite vampiric_embrace mind_flay holy_nova barrier",
                   "spell_power spell_power cast_speed resource_regen"),
        "shaman": ("chain_lightning frost_shock spirit_wolves lightning_bolt searing_totem thunderstorm",
                   "spell_power crit cast_speed resource_regen"),
        "druid": ("cat_form rake wild_charge starfall moonfire wild_growth",
                  "attack_power attack_power cooldown crit"),
        "rogue": ("poisoned_blades eviscerate shadowstep kidney_shot backstep sprint",
                  "attack_power attack_power crit resource_regen"),
        "deathknight": ("plague_presence death_grip soul_reaper rune_strike howling_blast chains_of_ice",
                        "attack_power attack_power crit cooldown"),
        "warlock": ("summon_imp corruption immolate soul_harvest shadow_bolt siphon_life",
                    "spell_power spell_power crit cast_speed"),
    },
}
OWL_KIT = ("owl_form moonfire starfall rejuvenation wild_growth cyclone",
           "spell_power spell_power cast_speed resource_regen")


def druid_strategy(bot):
    """Keep offensive druids on the same path from lobby stats through level-ups."""
    if bot.bot_role == "tank":
        return "bear"
    if bot.bot_role == "healer":
        return "tree"
    if not bot.druid_strategy:
        bot.druid_strategy = random.choice(("cat", "owl"))
    return bot.druid_strategy


def druid_kit(bot):
    if druid_strategy(bot) == "owl":
        return OWL_KIT
    role = "damage" if bot.bot_role == BALANCED else bot.bot_role
    return KITS[role]["druid"]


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
        return ("max_health", "armor", "cooldown_reduction")
    if bot.bot_role == "healer":
        return ("spell_power", "resource_efficiency", "regen")
    caster = (druid_strategy(bot) == "owl" if bot.class_id == "druid"
              else bot.base_stats["spellPower"] > bot.base_stats["attackPower"])
    if bot.bot_role == "damage":
        if caster:
            return ("spell_power", "crit", "cast_speed")
        return ("attack_power", "crit", "attack_speed")
    return ("max_health", "spell_power" if caster else "attack_power", "armor")


def upgrades(bot):
    kit = druid_kit(bot) if bot.class_id == "druid" else KITS[bot.bot_role][bot.class_id]
    skills = kit[0].split()
    if kit is OWL_KIT:
        # Waves already grant Moonfire. Invest remaining levels in caster stats.
        skills = ["owl_form", "starfall"]
    if bot.bot_role == "tank" and bot.class_id == "warrior":
        skills.insert(0, "taunting_blow")
    if bot.bot_role == "healer" and bot.class_id == "paladin":
        skills.insert(1, "lay_on_hands")
    return (["learn:" + bot.class_id + "_" + skill for skill in skills]
            + list(lobby_stats(bot)) + ["max_health", "cooldown_reduction", "regen", "armor"])


def relic(bot):
    preferred = {"tank": ("aegis", "dial"), "healer": ("quill", "dial"),
                 "damage": ("prism", "fang", "quill")}.get(bot.bot_role, ())
    offers = bot.legacy.run.offers
    return next((o for key in preferred for o in offers if o["id"] == key), offers[0])
