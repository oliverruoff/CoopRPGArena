"""Readable, server-authoritative casts for Naxxramas."""
import math


def _spell(name, hint, radius, school="shadow", shape="target", windup=2.2, cooldown=5.8, floor=.34, **params):
    return dict(name=name, hint=hint, radius=radius, school=school, shape=shape, windup=windup,
                cooldown=cooldown, floor=floor, power=1.1, **params)


ATTACKS = {"boss_nx_" + key: spell for key, spell in {
    "impale": _spell("Impale", "Clear the line all the way to the wall.", 1.8, "physical", "line"),
    "swarm": _spell("Locust Swarm", "Run along the wall. The three pulses silence anyone caught.", 9,
                    "nature", "self", 2.8, 8, .16),
    "rain": _spell("Rain of Fire", "Leave the burning ground until the rain ends.", 4, "fire", floor=.2),
    "venom": _spell("Poison Bolt Volley", "Spread and dispel. Widow's Embrace suppresses poison.", 3, "nature"),
    "necrotic": _spell("Necrotic Poison", "Dispel the healing reduction on the tank.", 8, "nature", "cone",
                       halfAngle=.71),
    "wrap": _spell("Web Wrap", "Break the cocoon against the outer wall.", 3.2, "nature", floor=.13),
    "spray": _spell("Web Spray", "Heal up before the raid is stunned.", 60, "nature", "self", 3, 7, .14),
    "plague": _spell("Curse of the Plaguebringer", "Dispel or move 7 m away. The curse erupts in six seconds.", 4.3),
    "blink": _spell("Blink", "Reclaim threat after the teleport.", 5, "arcane", type="enemy_charge"),
    "dance": _spell("Eruption", "Follow the open strip. Reverse at the walls.", 7, "nature", "self", 4, 6, .61),
    "blight": _spell("Poison Aura", "Move out of the ring. Rotate direct heals.", 8, "nature", "self"),
    "strike": _spell("Unbalancing Strike", "The strike follows the tank. Use an Understudy's Shield Wall now.",
                     2, "physical", floor=.89),
    "shout": _spell("Disrupting Shout", "Break line of sight behind a pillar.", 60, "physical", "self", 3.7, 7, .49),
    "harvest": _spell("Harvest Soul", "Step out before the shadow weakens you.", 4.7),
    "crossing": _spell("Shadow Gate", "Follow Gothik to the other side.", 5, type="enemy_charge"),
    "fire": _spell("Righteous Fire", "Move out before the flames ignite.", 4, "fire"),
    "wrath": _spell("Holy Wrath", "Spread. Every nearby target increases the damage.", 5, "holy", floor=.22),
    "meteor": _spell("Meteor", "Share the impact with allies or escape.", 6, "fire", floor=.68),
    "void": _spell("Void Zone", "Leave this corner until the zone fades.", 4.5, floor=.22),
    "hateful": _spell("Hateful Strike", "Heal the off-tank. Without another melee, both strikes hit the tank.",
                      1.5, "physical", "target", 1.8, 4.8, .65),
    "slime": _spell("Slime Spray", "Leave the cone to prevent Fallout Slimes.", 12, "nature", "cone", halfAngle=.73),
    "injection": _spell("Mutating Injection", "Drop the cloud on the perimeter and leave it.", 4, "nature", "target",
                        4, 7, .12),
    "wound": _spell("Mortal Wound", "Swap tanks before healing is shut down.", 7, "physical", "cone", halfAngle=.86),
    "polarity": _spell("Polarity Shift", "Read your sign. Stand near matching charges.", 60, "nature", "self", 3),
    "lightning": _spell("Chain Lightning", "Leave the lightning arcs.", 3.2, "nature"),
    "drain": _spell("Life Drain", "Dispel the curse before Sapphiron heals.", 4, "frost", floor=.15),
    "blizzard": _spell("Blizzard", "Move perpendicular to the storm.", 4, "frost", floor=.19),
    "icebolt": _spell("Icebolt", "Spread. Take cover behind the frozen player for the next breath.", 4.5, "frost"),
    "breath": _spell("Frost Breath", "Hide behind ice. A direct hit is lethal.", 96, "frost", "self", 4.5, 8,
                     lethal=True),
    "frostbolt": _spell("Frostbolt", "Interrupt before the bolt hits your tank.", 3, "frost", floor=.78),
    "fissure": _spell("Shadow Fissure", "Get out of the fissure immediately.", 3.7, windup=3, lethal=True),
    "mana": _spell("Detonate Mana", "Carry the blast away from the group.", 8, "arcane", windup=4, floor=.53),
    "blast": _spell("Frost Blast", "Spread ten metres apart. Heal frozen allies.", 10, "frost", floor=.1),
    "chains": _spell("Chains of Kel'Thuzad", "Dispel control before allies reach the throne.", 4, floor=.12),
}.items()}

LANES = (-21, -7, 7, 21)
DANCE = (0, 1, 2, 3, 2, 1)


def pattern(key, boss, mark, allies, cover):
    if key == "boss_nx_dance":
        safe = DANCE[boss.rotation_index % len(DANCE)]
        boss.casting["hint"] = f"Safe strip {safe + 1} of 4 from the west."
        # Cover the full width of the hall. LANES are the four waypoints
        # heroes can reach at 5 m/s, including the fast platform sequence.
        return [dict(fromX=x, fromZ=-42, x=x, z=42, radius=width, _lane=LANES[i])
                for i, (x, width) in enumerate(((-29, 15), (-7, 7), (7, 7), (29, 15))) if i != safe]
    if key == "boss_nx_impale":
        mark.update(x=boss.x + 56 * math.sin(boss.facing), z=boss.z + 56 * math.cos(boss.facing))
    if key == "boss_nx_crossing":
        return [dict(x=-14 if boss.x > 0 else 14, z=0)]
    if key in ("boss_nx_injection", "boss_nx_mana", "boss_nx_wrap", "boss_nx_frostbolt",
               "boss_nx_icebolt", "boss_nx_blast", "boss_nx_strike", "boss_nx_hateful"):
        mark["_carrier"] = boss.casting["targetId"]
    if key == "boss_nx_blizzard":
        direction = 1 if mark["x"] < 0 else -1
        return [dict(x=mark["x"] + direction * 4 * step, z=mark["z"], _delay=step) for step in range(5)]
    if key in ("boss_nx_venom", "boss_nx_lightning", "boss_nx_plague", "boss_nx_rain"):
        marks = [mark] + [dict(x=a.x, z=a.z) for a in allies if a.id != boss.casting["targetId"]][:2]
        return [dict(point, _delay=pulse * 1.35) for point in marks
                for pulse in range(3 if key == "boss_nx_rain" else 1)]
    if key in ("boss_nx_swarm", "boss_nx_void"):
        return [dict(mark, _delay=pulse * 1.65) for pulse in range(3)]
    return [mark]
