"""Equipment, stances and armor shared by waves, expeditions and the arena."""

SHIELD_CLASSES = ("warrior", "paladin")
TANK_STANCES = {"druid": "druid_bear_form", "deathknight": "deathknight_frost_presence"}


def mitigate(raw, armor):
    return raw * 100 / (100 + max(0, armor))


def credit_healing(source, target, healed):
    """Keep both sides of effective combat healing at full precision."""
    if healed > 0:
        target.healing_received += healed
        if source is not None:
            source.healing_done += healed


def is_tank(player):
    return ((player.class_id in SHIELD_CLASSES and player.combat_role == "tank")
            or player.shapeshift_form == "bear" or player.bond.presence == "frost")


def choose_role(player, role):
    if player.class_id not in SHIELD_CLASSES or role not in ("tank", "damage") or role == player.combat_role:
        return False
    player.combat_role = role
    player.ready = False
    return True


def equip(player, hero, role):
    player.class_id = hero
    player.combat_role = "tank" if hero in SHIELD_CLASSES and role == "tank" else "damage"


def equipped_stats(player, hero, key="baseStats"):
    """Apply weapon power and shield armor before spending attribute points."""
    stats = dict(hero[key])
    if player.combat_role == "tank" and (gear := hero.get("tankGear")):
        for stat, multiplier in gear["statMultipliers"].items():
            if stat in stats:
                stats[stat] *= multiplier
        stats["armor"] += gear["armor" if key == "baseStats" else "armorGrowth"]
    return stats


def fixed_build_stats(classes, abilities, power_share, levels=0):
    """Resolve the fixed gear budget once, before previews and tooltip snapshots."""
    for hero in SHIELD_CLASSES:
        gear = classes[hero]["tankGear"]
        gear["armor"] += levels * gear["armorGrowth"]
    for hero, key in TANK_STANCES.items():
        # Fixed builds buy % armor, including the bonus from the active stance.
        effect = abilities[key]["effects"][0]
        extra = effect["statAdds"].pop("armor") + levels * effect["armorGrowth"]
        effect["statMultipliers"]["armor"] = 1 + extra / classes[hero]["baseStats"]["armor"]

    # Shift part of each flat hit into its existing power coefficient. With
    # unmodified damage gear the hit is unchanged, and each point of power
    # now matters even for skills with a large flat component at level one.
    for spell in abilities.values():
        hero = spell.get("classId")
        if hero not in SHIELD_CLASSES and hero not in TANK_STANCES:
            continue
        for effect in spell["effects"]:
            if effect["type"] not in ("damage", "execute_damage", "charge", "ground_impact",
                                      "aura_damage", "chain_lightning", "dot"):
                continue
            scaling = effect.get("scaling")
            if scaling and effect.get("amount"):
                moved = effect["amount"] * power_share
                effect["amount"] -= moved
                scaling["coefficient"] += moved / classes[hero]["baseStats"][scaling["stat"]]
