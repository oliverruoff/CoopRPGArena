"""Boss attacks share circles, rings, cones and swept lanes between rendering and hits."""


def _cast(name, hint, radius, windup, power=1.6, school="fire", **options):
    return dict(name=name, hint=hint, radius=radius, windup=windup, power=power, school=school,
                cooldown=5.9, shape="target") | options


def _lethal(name, hint, radius, **options):
    return _cast(name, "Lethal! " + hint, radius, 4, lethal=True, cooldown=9, **options)


BOSS_ATTACKS = {key: {"minDamage": 285, **spell} for key, spell in {
    "boss_lucifron_curse": _cast("Lucifron's Curse", "Dispel to restore normal ability costs", 17, 1.8,
                                 power=0, school="shadow", shape="self"),
    "boss_doom": _cast("Impending Doom", "Leave the circles or dispel before the shadow burst",
                       5, 2.25, 0, "shadow"),
    "boss_magma_breath": _cast("Lava Breath", "Step behind Magmadar or leave the cone", 17, 2.3,
                               shape="cone", halfAngle=.56),
    "boss_panic": _cast("Panic", "Move out of fear range", 9, 2.4, .45, "shadow", shape="self", minDamage=105),
    "boss_lava_bomb": _cast("Lava Bomb", "Leave the burning ground until both bursts fade", 3.8, 2.1),
    "boss_rain_of_fire": _cast("Rain of Fire", "Leave the burning pools", 3.7, 2.15),
    "boss_gehennas_curse": _cast("Gehennas' Curse", "Dispel to remove the 75% healing penalty", 16, 1.85,
                                 0, "shadow", shape="self"),
    "boss_shadow_bolt": _cast("Shadow Bolt", "Dodge the travelling bolt", 1.8, 1.75, school="shadow",
                               shape="line", travel=1.5),
    "boss_magma_shackles": _cast("Magma Shackles", "Leave the blast or be slowed for 5 s", 4, 2),
    "boss_antimagic": _cast("Antimagic Pulse", "Leave the ring to keep your shields", 10, 2.6,
                             school="arcane", shape="self", innerRadius=3),
    "boss_living_bomb": _cast("Living Bomb", "Run the bomb 6 m away from allies", 6, 4, power=2),
    "boss_inferno": _cast("Inferno", "Stay out through all three pulses", 6, 2.35,
                           shape="self", power=1.05, cooldown=7),
    "boss_ignite_mana": _cast("Ignite Mana", "Dispel on mana users to stop the drain", 16, 1.8, 0, shape="self"),
    "boss_blink": _cast("Blink", "Threat resets on arrival. Reclaim the boss", 3, 1.8,
                         school="arcane", type="enemy_charge", cooldown=3.8),
    "boss_arcane_explosion": _cast("Arcane Explosion", "Spread beyond 9 m", 9, 2.5, school="arcane", shape="self"),
    "boss_shazzrah_curse": _cast("Shazzrah's Curse", "Dispel double magic damage. Purge Dampen Magic", 18, 1.9,
                                  0, "arcane", shape="self"),
    "boss_flamespear": _cast("Flamespear", "Step across the spear's path", 1.7, 2, shape="line", travel=1.5),
    "boss_demoralizing_shout": _cast("Demoralizing Shout", "Keep out or lose 25% physical damage", 9, 2,
                                     .85, "physical", shape="self", minDamage=125),
    "boss_pyroblast": _cast("Pyroblast", "Move clear or take a lingering burn", 3.7, 2.35),
    "boss_magma_splash": _cast("Magma Splash", "Leave the blast to restore your armor", 5, 1.9,
                                shape="self"),
    "boss_earthquake": _cast("Earthquake", "Move clear of the quake", 9, 2.65, school="physical", shape="self"),
    "boss_teleport": _cast("Teleport", "Run out of the central fire pit", 4.5, 2.65),
    "boss_reflection": _cast("Magic Reflection", "Hold offensive spells for 4 s after the pulse", 5, 2.2,
                              school="arcane", shape="self"),
    "boss_magma_blast": _lethal("Magma Blast", "Leave the fire. Watch for an outer blast after submerge", 4.5),
    "boss_wrath": _cast("Wrath of Ragnaros", "Back out before the knockback and threat drop", 8.5, 2.5,
                         shape="self"),
    "boss_hand": _cast("Hand of Ragnaros", "Stay 8 m apart and leave the marked areas", 4, 2.4),
}.items()}


def pattern(key, boss, mark, allies, cover):
    """Lock each AoE at the cast location. Only Living Bomb follows a player."""
    if key == "boss_living_bomb":
        return [dict(mark, markedPlayerId=boss.casting["targetId"])]
    if key == "boss_inferno":
        return [dict(mark, radius=6 + i * 1.6, _delay=i * 1.15) for i in range(3)]
    if key in ("boss_lava_bomb", "boss_rain_of_fire"):
        pools = [mark]
        if key == "boss_rain_of_fire":
            pools += [dict(x=p.x, z=p.z) for p in allies[:2]]
        return pools + [dict(p, _delay=1.65) for p in pools]
    if key == "boss_teleport":
        return [dict(x=0, z=0)]
    if key == "boss_hand":
        return [mark] + [dict(x=p.x, z=p.z) for p in allies[:3]]
    if key == "boss_magma_blast" and boss.phase == 3:
        return [mark, dict(mark, innerRadius=8, radius=16, _delay=1.6)]
    return [mark]
