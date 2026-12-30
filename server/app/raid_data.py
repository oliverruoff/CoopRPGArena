"""Molten Core's ten chambers. Coordinates are in metres, looking north from the entrance."""
from dataclasses import dataclass

from .molten_guards import PACKS


@dataclass(frozen=True)
class Chamber:
    name: str
    boss: str
    boss_name: str
    hint: str
    phase_hint: str
    packs: tuple[tuple[str, ...], ...]
    cover: tuple[tuple[str, float, float, float], ...]
    rotation: tuple[str, ...]
    health: int
    damage: int
    reach: float
    armor: int
    resistance: int

    def boss_stats(self):
        return dict(id=self.boss, name=self.boss_name, hint=self.hint, maxHealth=self.health,
                    damage=self.damage, attackInterval=2.8, attackRange=self.reach, moveSpeed=3.45,
                    basic="enemy_swing" if self.reach < 4 else "enemy_bolt",
                    armor=self.armor, resistance=self.resistance, xp=0, rotation=self.rotation)


def _guard(name, health, damage, interval, reach, speed, armor, resist, basic, special=None):
    return dict(name=name, maxHealth=health, damage=damage, attackInterval=interval, attackRange=reach,
                moveSpeed=speed, armor=armor, resistance=resist, basic=basic, special=special, xp=0)


LUCIFRON, MAGMADAR, GEHENNAS, GARR, GEDDON = "mc_12118", "mc_11982", "mc_12259", "mc_12057", "mc_12056"
SHAZZRAH, SULFURON, GOLEMAGG, EXECUTUS, RAGNAROS = "mc_12264", "mc_12098", "mc_11988", "mc_12018", "mc_11502"

# Keep a clear centre line from the entrance through the packs to each dais.
# The lateral rock formations provide cover for separating linked guards.
CHAMBERS = (
    Chamber("Cavern Mouth", LUCIFRON, "Lucifron",
            "Split the two Protectors and kill them first. Dispel Dominate Mind to free allies.",
            "Impending Doom ticks once after 5 s. Dispel it before the shadow burst.",
            PACKS[0],
            (("basalt", -8, -11, 1.5), ("basalt", 8, -11, 1.5),
             ("basalt", -13, 1, 2), ("basalt", 13, 1, 2),
             ("column", -8, 10, 1.6), ("column", 8, 10, 1.6)),
            ("boss_lucifron_curse", "boss_doom"), 610, 18, 9, 12, 14),
    Chamber("Magmadar Cavern", MAGMADAR, "Magmadar",
            "Turn both heads away from allies. Stand behind him or spread at range.",
            "At half health Magmadar goes into a frenzy. Hunters can use Tranquilizing Shot.",
            PACKS[1],
            (("basalt", -11, -12, 1.65), ("basalt", 9, -8, 1.4),
             ("basalt", -8, 1, 1.75), ("furnace", 16, 2, 2),
             ("basalt", 8, 10, 1.5), ("furnace", -14, 14, 1.75)),
            ("boss_magma_breath", "boss_panic", "boss_lava_bomb"), 735, 21, 2.9, 11, 14),
    Chamber("Gehennas' Reach", GEHENNAS, "Gehennas",
            "Pull the two Flamewakers apart. Drop them before they can chain their stuns.",
            "Dispel the curse on your tank before committing a big heal.",
            PACKS[2],
            tuple(("basalt", x, z, 1.45) for x in (-9, 9) for z in (-13, -4, 5, 14)),
            ("boss_rain_of_fire", "boss_gehennas_curse", "boss_shadow_bolt"), 780, 23, 10, 10, 15),
    Chamber("Garr's Breach", GARR, "Garr",
            "Banish Firesworn and burn down Garr first. Every fallen guard speeds up his swings.",
            "The eight Firesworn survive Garr. Finish them one at a time and back away before they explode.",
            PACKS[3],
            (("furnace", -11, -8, 2.4), ("furnace", 12, 14, 2.4),
             ("basalt", 14, -10, 1.8), ("basalt", -14, 10, 1.8),
             ("basalt", -7, 3, 1.4), ("basalt", 7, -3, 1.4)),
            ("boss_magma_shackles", "boss_antimagic"), 880, 22, 3.2, 25, 9),
    Chamber("The Burning Path", GEDDON, "Baron Geddon",
            "Run the Living Bomb out of the group. Stay out until the last Inferno pulse.",
            "Dispel Ignite Mana before the next tick. Healers take priority.",
            PACKS[4],
            tuple(("basalt", sign * x, z, 1.5) for sign in (-1, 1)
                  for x, z in ((14, -12), (9, -5), (8, 4), (13, 12))),
            ("boss_living_bomb", "boss_inferno", "boss_ignite_mana"), 1140, 29, 3.2, 7, 22),
    Chamber("The Shattered Shelf", SHAZZRAH, "Shazzrah",
            "Spread at maximum range. Purge Dampen Magic and dispel the curse on allies.",
            "Blink resets all threat. Reclaim Shazzrah before his next Arcane Explosion.",
            PACKS[5],
            (("basalt", -16, -9, 2), ("basalt", 16, -9, 2),
             ("column", -9, -1, 1.45), ("column", 9, -1, 1.45),
             ("basalt", -16, 10, 2), ("basalt", 16, 10, 2)),
            ("boss_blink", "boss_arcane_explosion", "boss_shazzrah_curse"), 1230, 30, 3, 11, 18),
    Chamber("Sulfuron's Vigil", SULFURON, "Sulfuron Harbinger",
            "Separate the four Priests. Interrupt Dark Mending and focus one Priest at a time.",
            "Pull Sulfuron away from his Priests to break Inspire. Finish him once the healers fall.",
            PACKS[6],
            (("column", -9, -13, 2.2), ("column", 14, -9, 1.55),
             ("basalt", -15, 2, 2.6), ("column", 8, -1, 1.65),
             ("furnace", 11, 12, 2.1), ("column", -9, 8, 1.6), ("furnace", -13, 16, 1.5)),
            ("boss_flamespear", "boss_demoralizing_shout"), 1250, 29, 3.3, 16, 15),
    Chamber("The Incinerator", GOLEMAGG, "Golemagg the Incinerator",
            "Keep both Core Ragers away. They heal while Golemagg lives and die with him.",
            "Swap tanks to drop Magma Splash. At 10% health, expect Earthquake and faster swings.",
            PACKS[7],
            tuple(("basalt" if z else "furnace", sign * x, z, 1.8)
                  for sign in (-1, 1) for x, z in ((10, -14), (17, 0), (10, 14))),
            ("boss_pyroblast", "boss_magma_splash"), 1550, 33, 3.6, 21, 17),
    Chamber("The Majordomo", EXECUTUS, "Majordomo Executus",
            "Polymorph the four Healers. Kill all four Elites and four Healers to force a surrender.",
            "Stop offensive spells during Magic Reflection. Move out of the central fire pit after a teleport.",
            PACKS[8],
            (("column", -9, -10, 2.1), ("column", 9, -10, 2.1),
             ("basalt", -8, -3, 1.35), ("basalt", 15, 0, 2.3),
             ("column", -12, 7, 1.9), ("basalt", 10, 9, 1.8), ("basalt", -10, 16, 1.35)),
            ("boss_teleport", "boss_reflection"), 1680, 25, 9, 16, 16),
    Chamber("Ragnaros' Lair", RAGNAROS, "Ragnaros",
            "Spread 8 m apart. Back away before Wrath and have a second tank ready to take over.",
            "At half health he submerges. Keep the eight Sons of Flame away from mana users and kill them to bring him back.",
            PACKS[9],
            (("furnace", -12, -12, 2.1), ("furnace", 12, -12, 2.1),
             ("basalt", -16, 0, 2.4), ("basalt", 16, 0, 2.4),
             ("basalt", -10, 12, 1.9), ("basalt", 10, 12, 1.9),
             ("column", -6, 18, 1.4), ("column", 6, 18, 1.4)),
            ("boss_magma_blast", "boss_wrath", "boss_hand"), 2490, 41, 18, 20, 18),
)
