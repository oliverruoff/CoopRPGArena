"""Encounter order, guard formations and collision layouts of Hollow Spire."""
import math

from .raid_data import Chamber, _guard
from .raid_seals import SealRitual


class SpireSigils(SealRitual):
    names = {3: "Silk", 6: "Thorn", 10: "Brass", 13: "Oath"}


CLAW, MOTH, POD = "spire_sickle", "spire_moth", "spire_pod"
COG, BLADE, LAMP = "spire_cog", "spire_blade", "spire_lamp"
GUARDS = {
    CLAW: _guard("Sickle Nymph", 55, 11, 2.2, 2.1, 4.3, 5, 0, "enemy_swing", "enemy_charge"),
    MOTH: _guard("Dustwing", 63, 10, 2.8, 10, 3.8, 0, 10, "enemy_bolt", "spire_pollen"),
    POD: _guard("Carrion Bloom", 81, 13, 2.5, 4, 2.5, 5, 11, "spire_jaws", "spire_blight"),
    COG: _guard("Clockling", 88, 12, 2.5, 11, 3.3, 15, 2, "enemy_volley", "spire_fuse"),
    BLADE: _guard("Hollow Guard", 122, 18, 2.7, 2.2, 3.3, 23, 8, "enemy_pierce", "enemy_quake"),
    LAMP: _guard("Ghostlight", 69, 10, 2.8, 12, 3.5, 2, 17, "enemy_bolt", "spire_restore"),
}
HINTS = {
    CLAW: "Sidestep the charge, then focus the nymph before it can lunge again.",
    MOTH: "Dustwing scatters three patches of pollen. Move between them.",
    POD: "Its jaws snap in a cone. Move around it and avoid the second burst when it dies.",
    COG: "Run clear of the bomb and sidestep the volley. Keep it away from your healer.",
    BLADE: "Step outside the quake or get knocked back. Stay away from adjacent packs.",
    LAMP: "Focus the lantern. Interrupt Soul Wick before it restores 75 HP to a wounded ally.",
}
GUARD_ATTACKS = {
    "spire_restore": dict(name="Soul Wick", hint="Interrupt the lantern", shape="heal", school="arcane",
                          amount=75, range=17, windup=3, cooldown=9),
    "spire_jaws": dict(name="Venom Maw", hint="Move behind the bloom", shape="cone", halfAngle=.68,
                       radius=7, windup=1.6, power=1.45, school="nature"),
    "spire_blight": dict(name="Blight", hint="Avoid the thorns", shape="target", radius=3.1,
                         range=12, windup=1.85, cooldown=7, school="nature", power=1.6),
    "spire_pollen": dict(name="Moon Dust", hint="Find a gap", shape="salvo", radius=1.55,
                         range=14, windup=1.9, cooldown=8, school="shadow", power=1.3),
    "spire_fuse": dict(name="Short Fuse", hint="Leave the bomb", shape="target", radius=3.55,
                       range=15, windup=1.9, cooldown=8, school="fire", power=1.75),
    "spire_decay": dict(name="Last Bloom", hint="Leave the fallen bloom", shape="target",
                        radius=4, windup=2.4, school="nature", power=2.6),
}

# The open centre aisle is always wide enough for a pull in either direction.
def _cover(room: int):
    types = ("spire_arch", "spire_root", "spire_gear", "spire_sword", "spire_ice")
    wing = sum(room > last for last in SpireSigils.names)
    if room in (14, 15):
        return tuple((types[wing], x * side, z, 1.65) for x, z in
                     ((8, -13), (11, -3), (6 if room == 14 else 8, 6), (12, 14)) for side in (-1, 1))
    return tuple((types[wing], side * round(10 + 3.7 * math.cos(i * 1.8 + room * .86 + side), 1),
                  z + side * (room % 3 - 1) * 1.5, 1.5 + (i + room) % 3 * .23)
                 for side in (-1, 1) for i, z in enumerate((-13, -4, 5, 14)))


def _room(n, name, key, boss, hint, phase, packs, skills, hp, damage, reach):
    return Chamber(name, "spire_" + key, boss, hint, phase, packs, _cover(n),
                   tuple("boss_spire_" + s for s in skills.split()), hp, damage, reach,
                   18 if reach < 5 else 8, 10 if reach < 5 else 18)


ROOMS = (
    _room(1, "Jade Landing", "mantis", "Irix, First Sickle",
          "Sidestep the scythes. Turn the mantis away from the party.",
          "The second cut closes behind the first. Keep moving.",
          ((CLAW, MOTH),), "shear ribbon", 585, 18, 2.9),
    _room(2, "Ferry of Bones", "ram", "The Pale Ferryman",
          "His charge throws you back. Leave a clear path behind you.",
          "The aftershock leaves a second ring. Move into the eye.",
          ((CLAW, CLAW, MOTH),), "rush echo", 650, 20, 3.2),
    _room(3, "Silk Belfry", "mothqueen", "Veyra of the Veil",
          "Take the purple mark away from your allies. Its carrier is safe.",
          "Two Dustwings hatch. Clear them before the next wingbeat.",
          ((MOTH, MOTH), (CLAW, MOTH, LAMP)), "silk wings", 720, 20, 11),
    _room(4, "Rotting Choir", "thistle", "The Thorn Eye",
          "Leave the seeds before they flower. Step between the petals.",
          "Outer petals bloom a beat later. The empty centre can save you.",
          ((POD, CLAW, MOTH),), "seeds thorn", 800, 22, 10),
    _room(5, "Atrium of Mists", "mask", "Doctor Corva",
          "Cross each burning strip after it flashes. Do not outrun the wave.",
          "The floor erupts in reverse. Look for the brightest edge.",
          ((POD, POD, LAMP),), "dance miasma", 875, 23, 11),
    _room(6, "Root Cathedral", "oak", "Old Gallows",
          "Stay out of the roots and save an interrupt for the lanterns.",
          "Destroy the two Ghostlights. Each keeps the tree protected.",
          ((POD, MOTH, CLAW), (BLADE, POD, LAMP)), "roots canopy", 945, 24, 3.4),
    _room(7, "Engine Hall", "fist", "The Bellows",
          "The healthiest hero draws the iron fist. Move out of the impact.",
          "The engine accelerates. Expect a faster melee rhythm.",
          ((COG, COG, CLAW),), "fist press", 1040, 26, 3.2),
    _room(8, "Brass Eyrie", "eagle", "Cyr, the Gilded",
          "Step off the flight path. Do not get pushed into the blade trails.",
          "Cyr changes targets. The tank needs to reclaim threat.",
          ((COG, MOTH, BLADE),), "swoop pinions", 1090, 27, 4),
    _room(9, "Cobalt Spiral", "snail", "Ormund the Patient",
          "Watch the order of the pearls. The spiral rolls outwards.",
          "The shell repels frontal hits. Circle behind for extra damage.",
          ((POD, COG, LAMP), (BLADE, BLADE, COG)), "pearls shell", 1130, 27, 4.3),
    _room(10, "Gilded Zenith", "eclipse", "Twofold Sun",
          "Leave the beam. The second strike falls across the first.",
          "Two crossing beams lock at once. Run diagonally.",
          ((MOTH, LAMP, COG), (COG, COG, BLADE)), "zenith spokes", 1260, 28, 12),
    _room(11, "Oath Gallery", "knight", "Marshal Rhen",
          "Keep the lance away from allies and sidestep the charge.",
          "The Marshal calls a guard. Avoid the quake and flank the Marshal.",
          ((BLADE, BLADE, CLAW),), "lance challenge", 1310, 30, 3.3),
    _room(12, "Shrine of Loss", "specter", "The Red Witness",
          "Drop the curse on the outskirts. Stay apart during the bell.",
          "Kill the Ghostlight to break the shield. Dodge its escort.",
          ((BLADE, MOTH, LAMP),), "curse dirge", 1380, 31, 12),
    _room(13, "Blade Court", "crown", "The Iron Vow",
          "Avoid the four converging blades. Find the gap at the edge.",
          "The blades turn before striking again. Wait for the second cut.",
          ((COG, MOTH, LAMP), (BLADE, BLADE, POD)), "blades decree", 1510, 32, 3.6),
    _room(14, "Winter Roost", "owl", "Iska, the Snow Queen",
          "Leave the frost ring. The eye at the locked centre is safe.",
          "Two frost fronts cross the room. Watch each lane in turn.",
          ((MOTH, MOTH, LAMP), (BLADE, COG, LAMP)), "whiteout hail", 1690, 34, 13),
    _room(15, "Moonless Throne", "stag", "Vael, the Last Moon",
          "Escape the eclipse. At half health destroy the lantern protecting Vael.",
          "At 25% the crown shatters. Dodge both sets of antlers and the returning eclipse.",
          ((BLADE, POD, COG, LAMP),), "moon antlers vigil", 2120, 36, 10),
)
