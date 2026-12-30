"""Fifteen encounters from the supplied Naxxramas catalogue.

The six map sheets show patrol starts and possible spawns, not simultaneous
pulls. Keep neighbours and tunnel order, compressing each approach to a few
pulls suitable for the existing party size. The Frostwyrm sheet has no trash.
"""
from .raid_data import Chamber
from .raid_seals import SealRitual


class WingSeals(SealRitual):
    names = {3: "Spider", 6: "Plague", 9: "Military", 13: "Construct"}


def npc(number):
    return f"nx_{number}"


def team(*numbers):
    return tuple(map(npc, numbers))


ANUB, FAERLINA, MAEXXNA, NOTH, HEIGAN, LOATHEB = team(15956, 15953, 15952, 15954, 15936, 16011)
RAZUVIOUS, GOTHIK, MOGRAINE, ZELIEK, KORTHAZZ, BLAUMEUX = team(16061, 16060, 16062, 16063, 16064, 16065)
PATCHWERK, GROBBULUS, GLUTH, THADDIUS, SAPPHIRON, KEL = team(16028, 15931, 15932, 15928, 15989, 15990)
RIDERS = (MOGRAINE, ZELIEK, KORTHAZZ, BLAUMEUX)
SPIRITS = dict(zip(RIDERS, team(16775, 16777, 16778, 16776)))
TWINS = team(15929, 15930)
SPECTRAL = {npc(16124): team(16127), npc(16125): team(16148), npc(16126): team(16150, 16149)}
RIDER_ATTACK = dict(zip(RIDERS, ("fire", "wrath", "meteor", "void")))
RIDER_NAMES = dict(zip(RIDERS, ("Highlord Mograine", "Sir Zeliek", "Thane Korth'azz", "Lady Blaumeux")))

# Opening formations and additional units that can appear later in the fight.
OPENING = {
    ANUB: team(16573, 16573), FAERLINA: team(16505, 16505) + team(16506)*4,
    NOTH: team(16984, 16984), RAZUVIOUS: team(16803)*4, GOTHIK: tuple(SPECTRAL),
    MOGRAINE: RIDERS[1:], THADDIUS: TWINS, KEL: team(16427, 16427, 16428, 16429),
}
SUMMONS = {
    ANUB: team(16698, 16698), MAEXXNA: team(17055, 17055, 17055, 16486),
    NOTH: team(16983, 16981, 16982), LOATHEB: team(16286),
    GOTHIK: team(16127, 16148, 16150, 16149), MOGRAINE: tuple(SPIRITS.values()),
    GROBBULUS: team(16290), GLUTH: team(16360, 16360), KEL: team(16441)*5,
}
PACK_SUMMONS = {npc(16164): team(16420, 16419), npc(16021): team(16385),
                npc(16029): team(16142), npc(16145): team(16390)}

SIZES = {
    **dict.fromkeys(RIDERS, 2.4), SAPPHIRON: 4.65, LOATHEB: 4.1, PATCHWERK: 4.3,
    THADDIUS: 4.35, GLUTH: 3.65, ANUB: 3.95, KEL: 3.55,
    **dict.fromkeys(team(17055, 16698, 15977, 16036, 16037, 16297, 16056, 16057, 16286, 16142, 16385), .72),
    **dict.fromkeys(team(15929, 15930, 16441, 16428, 16017, 16021, 16163, 16861, 16126, 16150), 1.8),
    **dict.fromkeys(team(16573, 15979, 15978, 16167, 16034, 16018, 16025, 16029), 1.5),
    **dict.fromkeys(SPIRITS.values(), 1.6),
}


def _room(n, name, boss, title, hint, phase, packs, cover, rotation, hp, damage, reach=3):
    left, right = (("web", "egg"), ("tank", "crystal"), ("standard", "obelisk"),
                   ("coil", "bones"), ("ice", "column"))[min(4, (n-1)//3) if n != 13 else 3]
    objects = tuple((right if i % 2 else left, x * sign, z, radius)
                    for i, (x, z, radius) in enumerate(cover) for sign in (-1, 1))
    return Chamber(name, boss, title, hint, phase, tuple(team(*pack) for pack in packs), objects,
                   tuple("boss_nx_" + spell for spell in rotation.split()), hp, damage, reach,
                   18 if reach < 5 else 8, 11 if reach < 5 else 20)


ROOMS = (
    _room(1, "The Crypt", ANUB, "Anub'Rekhan",
          "Kill the two Crypt Guards. Spread out across Impale's path.",
          "Kite Locust Swarm along the walls. Clear the scarabs that burst from guards.",
          ((15975, 15977, 15977), (15974, 15976, 15978)),
          ((8, -11, 1.6), (12, 1, 2), (9, 12, 1.7)), "impale swarm", 630, 18),
    _room(2, "Widow's Hall", FAERLINA, "Grand Widow Faerlina",
          "Kill both Followers. Keep four Worshippers for Widow's Embrace.",
          "Use a nearby Worshipper to stop Frenzy, then dodge Rain of Fire and dispel poison.",
          ((16453, 15979, 15975), (15980, 15981, 15980)),
          ((12, -9, 2), (8, -1, 1.6), (13, 13, 1.8)), "rain venom", 670, 19, 9),
    _room(3, "The Brood Pit", MAEXXNA, "Maexxna",
          "Kill spiderlings. Destroy Web Wrap at the wall to free your ally.",
          "Dispel Necrotic Poison before Web Spray. Keep the tank healthy below 30%.",
          ((16368, 16447, 16448), (16446, 16449, 16447)),
          ((15, -12, 1.8), (9, 2, 1.7), (14, 8, 2.3)), "necrotic wrap spray", 850, 23),
    _room(4, "Plague Balcony", NOTH, "Noth the Plaguebringer",
          "Dispel the curse before it erupts. Reclaim threat after Blink.",
          "Clear the balcony wave to bring Noth down. Prioritize Guardians.",
          ((16451, 16452), (16168, 16244, 16243)),
          ((8, -13, 1.6), (17, -2, 2), (10, 10, 1.6)), "plague blink", 940, 24, 10),
    _room(5, "The Dance Floor", HEIGAN, "Heigan the Unclean",
          "Follow the safe strip west to east, then back. Keep mana users away from Heigan.",
          "The dance accelerates on the platform. Keep moving one strip at a time.",
          ((16034, 16297, 16244), (16036, 16037, 16036, 16037)),
          ((21, -11, 1.45), (21, 11, 1.45)), "dance", 1010, 25, 9),
    _room(6, "The Spore Garden", LOATHEB, "Loatheb",
          "Direct heals lock that healer for 60 s. Rotate healers. Damage dealers stand near dying Spores.",
          "Spores boost damage and suppress threat. Inevitable Doom starts after two minutes.",
          ((16056, 16057, 16056), (16236, 16057, 16236)),
          ((11, -11, 1.8), (15, 3, 1.5), (9, 13, 2.1)), "blight", 1210, 26),
    _room(7, "Training Grounds", RAZUVIOUS, "Instructor Razuvious",
          "Use Shield Wall on alternating Understudies before Unbalancing Strike.",
          "Hide behind a pillar for Disrupting Shout. Rotate to a fresh Understudy.",
          ((16145, 16146, 16193), (16156, 16157, 16158), (16163, 16067, 16861)),
          ((9, -9, 2.4), (7, 2, 2.1), (12, 12, 1.7)), "strike shout", 1360, 31),
    _room(8, "Hall of Echoes", GOTHIK, "Gothik the Harvester",
          "Living enemies on the west return as spirits on the east. Kill the Rider first.",
          "Finish the spectral wave to open the gate. Follow Gothik across the hall.",
          ((16164, 16165, 16154), (16167, 16216, 16146)),
          ((15, -12, 1.7), (8, -2, 1.6), (16, 9, 2)), "harvest crossing", 1280, 27, 10),
    _room(9, "The Four Corners", MOGRAINE, "The Four Horsemen",
          "Rotate corners before a third Mark. The spirits keep marking their corner.",
          "Group for Meteor, spread for Holy Wrath and stay out of Void Zones.",
          ((16194, 16215, 16216), (16447, 16368, 16449)),
          ((7, -4, 1.5), (7, 5, 1.5), (19, 0, 2)), "fire wrath meteor void", 510, 15, 10),
    _room(10, "The Slaughterhouse", PATCHWERK, "Patchwerk",
          "Keep two healthy tanks at the top of threat. Hateful Strike prefers healthy melee targets.",
          "Save defensives for Frenzy at 5% health.",
          ((16448, 16446, 16447), (16025, 16368, 16452)),
          ((12, -13, 1.8), (16, 0, 2.4), (10, 13, 1.7)), "hateful", 2010, 33),
    _room(11, "The Slime Channel", GROBBULUS, "Grobbulus",
          "Only the tank faces Slime Spray. Each hit creates a Fallout Slime.",
          "Take Mutating Injection to the edge, then leave the poison cloud behind.",
          ((16017, 16018, 16375), (16029, 16022, 16024)),
          ((17, -8, 1.7), (10, 2, 1.7), (16, 13, 1.9)), "slime injection", 1990, 32),
    _room(12, "Kennel of Bones", GLUTH, "Gluth",
          "Keep Zombie Chow away from Gluth. Hunters can soothe Frenzy.",
          "Decimate reduces the living and the zombies to 5%. Heal the tank and finish the wave.",
          ((16020, 16022, 16018), (16021, 16029, 16024)),
          ((11, -12, 2.1), (14, -2, 1.6), (9, 9, 1.8)), "wound", 2180, 33),
    _room(13, "Tesla Platforms", THADDIUS, "Thaddius",
          "Drop Stalagg and Feugen within five seconds of each other.",
          "Watch your charge. Group positive on the left and negative on the right, 7 m apart.",
          ((16447, 16447, 16447),), ((13, -9, 2), (7, 11, 1.9), (19, 1, 1.5)),
          "polarity lightning", 2270, 36),
    _room(14, "Frostwyrm Lair", SAPPHIRON, "Sapphiron",
          "Dispel Life Drain. Escape the moving Blizzard and spread for Icebolt.",
          "When Frost Breath begins, put an ice pillar between yourself and the dragon.",
          (), ((6, 3, 2.5), (16, -9, 2.1), (8, -10, 2.2), (15, 10, 2.3)),
          "drain blizzard icebolt breath", 2560, 39, 6),
    _room(15, "The Frozen Throne", KEL, "Kel'Thuzad",
          "Defend the centre from the rim. Alternate Frostbolt interrupts. Keep 10 m apart.",
          "Move away with Detonate Mana. Heal Frost Blast and control the five Guardians below 40%.",
          (), ((12, -12, 1.6), (17, 0, 2.1), (11, 11, 2.1)),
          "frostbolt fissure mana blast chains", 2900, 42, 13),
)
