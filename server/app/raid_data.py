"""Molten Core's ten chambers. Coordinates are in metres, looking north from the entrance."""
from dataclasses import dataclass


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


TICK, HOUND, GUARD = "coal_tick", "ash_hound", "slag_guard"
SEER, WISP, DRONE = "glass_seer", "fume_wisp", "forge_drone"


def _guard(name, health, damage, interval, reach, speed, armor, resist, basic, special=None):
    return dict(name=name, maxHealth=health, damage=damage, attackInterval=interval, attackRange=reach,
                moveSpeed=speed, armor=armor, resistance=resist, basic=basic, special=special, xp=0)


# XP is earned on clearing a pack, never for individual enemies or reinforcements.
GUARDS = {
    TICK: _guard("Coal Tick", 54, 10, 2.0, 1.65, 4.1, 4, 0, "enemy_swing"),
    HOUND: _guard("Ash Hound", 76, 12, 2.1, 1.8, 4.7, 5, 6, "enemy_swing", "enemy_charge"),
    GUARD: _guard("Slag Guard", 138, 19, 2.7, 2.4, 3.2, 20, 6, "enemy_pierce", "enemy_quake"),
    SEER: _guard("Glass Seer", 80, 11, 2.8, 11, 3.2, 2, 18, "enemy_bolt", "raid_glass_stitch"),
    WISP: _guard("Fume Wisp", 69, 13, 2.6, 12, 3.6, 1, 16, "enemy_bolt", "raid_cinders"),
    DRONE: _guard("Forge Drone", 96, 14, 2.5, 10, 3.4, 14, 4, "enemy_volley", "raid_shrapnel"),
}
GUARD_ATTACKS = {
    "raid_glass_stitch": dict(name="Glass Stitch", hint="Interrupt the Seer", shape="heal", school="arcane",
                              amount=58, range=16, windup=3.4, cooldown=10),
    "raid_cinders": dict(name="Fume Bloom", hint="Leave the fumes", shape="target", school="fire",
                         radius=2.8, range=15, windup=1.85, power=1.45, cooldown=8),
    "raid_shrapnel": dict(name="Loose Bolts", hint="Step between the bolts", shape="salvo", school="physical",
                          radius=1.65, range=14, windup=1.85, power=1.35, cooldown=8),
}


CHAMBERS = (
    Chamber("Chainworks", "rivetmaw", "Rivetmaw",
            "Sidestep the drill. Keep clear of the jaws.",
            "Its shell has cracked. Watch for the second pair of jaws.",
            ((TICK, TICK), (GUARD, TICK)),
            (("column", -8, -11, 1.5), ("column", 8, -11, 1.5),
             ("basalt", -13, 1, 2), ("basalt", 13, 1, 2),
             ("column", -7, 11, 1.6), ("column", 7, 11, 1.6)),
            ("boss_rivet_drill", "boss_iron_jaws"), 660, 20, 2.7, 23, 5),
    Chamber("Glass Gardens", "velka", "Velka",
            "Crystal beams meet at your feet. Run across the gaps.",
            "The other side of the garden now reflects every shard.",
            ((WISP, TICK), (HOUND, SEER)),
            (("crystal", -11, -12, 1.65), ("crystal", 6, -8, 1.4),
             ("crystal", -7, 1, 1.75), ("crystal", 16, 2, 2),
             ("crystal", 8, 10, 1.5), ("crystal", -14, 14, 1.75)),
            ("boss_prism_focus", "boss_glass_seeds"), 680, 20, 12, 5, 18),
    Chamber("Sluice of Brass", "tidecoil", "Tidecoil",
            "Step across the current. Stay in the clear bend.",
            "Two return currents flank the main jet.",
            ((HOUND, HOUND), (DRONE, WISP, TICK)),
            tuple(("column", x, z, 1.35) for x in (-7.5, 7.5) for z in (-13, -4, 5, 14)),
            ("boss_sluice_jet", "boss_brass_bend"), 860, 25, 9, 12, 12),
    Chamber("Bell Foundry", "kilnheart", "Kilnheart",
            "Pull Kilnheart more than 5 m from the furnaces to break its 35% damage reduction.",
            "Keep Kilnheart away from both furnaces. Watch the second bell.",
            ((TICK, TICK, DRONE), (GUARD, WISP)),
            (("furnace", -11, -8, 2.4), ("furnace", 4.5, 14, 2.4),
             ("basalt", 14, -10, 1.8), ("basalt", -14, 10, 1.8),
             ("column", -6, 3, 1.4), ("column", 6, -3, 1.4)),
            ("boss_bell_toll", "boss_slag_spill"), 1050, 27, 3.2, 25, 9),
    Chamber("Choir of Ash", "vesper", "Vesper",
            "Leave the marked voices. The choir sings in turns.",
            "Silence the Glass Seer before it mends Vesper.",
            ((SEER, GUARD), (HOUND, DRONE), (WISP, SEER, TICK)),
            tuple(("column", sign * x, z, 1.45) for sign in (-1, 1)
                  for x, z in ((14, -12), (9, -5), (7, 4), (13, 12))),
            ("boss_ash_chorus", "boss_hush"), 1120, 30, 13, 7, 22),
    Chamber("Rail Crucible", "azrak", "Azrak",
            "Turn Azrak away from the party. Hits from behind deal 30% more damage.",
            "Keep striking from behind as the rails reverse and the blades spread.",
            ((DRONE, DRONE), (GUARD, HOUND, TICK), (GUARD, SEER, DRONE)),
            (("furnace", -16, -9, 2), ("furnace", 16, -9, 2),
             ("column", -9, -1, 1.45), ("column", 9, -1, 1.45),
             ("furnace", -16, 10, 2), ("furnace", 16, 10, 2)),
            ("boss_rail_hammer", "boss_four_edges"), 1300, 32, 3.3, 20, 13),
    Chamber("Spore Cistern", "mycelia", "Mycelia",
            "Leave the spore trail. Avoid the next bloom.",
            "The husk bursts into ticks. Keep moving.",
            ((WISP, WISP, HOUND), (SEER, DRONE, TICK), (TICK, TICK, GUARD, WISP)),
            (("basalt", -7, -13, 2.2), ("crystal", 14, -9, 1.55),
             ("basalt", -15, 2, 2.6), ("crystal", 6, -1, 1.65),
             ("basalt", 11, 12, 2.1), ("crystal", -8, 8, 1.6), ("crystal", -13, 16, 1.5)),
            ("boss_spore_trail", "boss_split_caps"), 1480, 35, 10, 12, 20),
    Chamber("Star Forge", "the_orrery", "The Orrery",
            "Move between the orbit rings. Watch the falling stars.",
            "A second set of satellites crosses your path.",
            ((DRONE, SEER, HOUND), (GUARD, DRONE, DRONE), (WISP, WISP, SEER)),
            tuple(("crystal" if z else "furnace", sign * x, z, 1.7)
                  for sign in (-1, 1) for x, z in ((9, -14), (17, 0), (9, 14))),
            ("boss_orbit", "boss_satellites"), 1690, 38, 13, 18, 19),
    Chamber("Broken Spire", "brimwing", "Brimwing",
            "Get out of the landing zone. Slip between the wing trails.",
            "The wyvern leaves burning feathers on both flanks.",
            ((HOUND, HOUND, WISP), (GUARD, SEER, TICK), (DRONE, WISP, HOUND, TICK)),
            (("column", -9, -10, 2.1), ("column", 9, -10, 2.1),
             ("basalt", -6, -3, 1.35), ("basalt", 15, 0, 2.3),
             ("column", -12, 7, 1.9), ("basalt", 8, 9, 1.8), ("basalt", -5, 16, 1.35)),
            ("boss_spire_dive", "boss_wing_wake"), 1980, 40, 4.5, 16, 16),
    Chamber("Sunken Crown", "solkar", "Solkar, the Caldera",
            "Escape the vents. Switch to the two Forge Drones at half health.",
            "Destroy both Forge Drones. They halve damage to Solkar until 25% health.",
            ((GUARD, GUARD, SEER), (HOUND, WISP, DRONE, TICK), (SEER, DRONE, WISP, GUARD)),
            (("furnace", -12, -12, 2.1), ("furnace", 12, -12, 2.1),
             ("basalt", -16, 0, 2.4), ("basalt", 16, 0, 2.4),
             ("crystal", -10, 12, 1.9), ("crystal", 10, 12, 1.9),
             ("column", -6, 18, 1.4), ("column", 6, 18, 1.4)),
            ("boss_sun_vents", "boss_crown_rays", "boss_cyan_heart"), 2650, 44, 13, 20, 18),
)
