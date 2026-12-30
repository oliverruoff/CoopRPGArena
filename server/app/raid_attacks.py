"""Boss attacks share circles, rings, cones and swept lanes between rendering and hits."""
import math


def _cast(name, hint, radius, windup, power=1.6, school="fire", **options):
    return dict(name=name, hint=hint, radius=radius, windup=windup, power=power, school=school,
                cooldown=5.9, shape="target") | options


def _lethal(name, hint, radius, **options):
    return _cast(name, "Lethal! " + hint, radius, 4, lethal=True, cooldown=9, **options)


BOSS_ATTACKS = {
    "boss_rivet_drill": _cast("Rivet Drill", "Step off the drill track", 1.65, 1.85,
                              school="physical", shape="line", type="enemy_charge"),
    "boss_iron_jaws": _cast("Iron Jaws", "Slip outside the closing jaws", 1.25, 2, school="physical"),
    "boss_prism_focus": _cast("Flame Breath", "Step behind Cinderfang or leave the flame cone", 17, 2.3,
                              shape="cone", halfAngle=.50),
    "boss_glass_seeds": _cast("Scorching Pounce", "Move away from his landing spot", 3.2, 1.95, type="enemy_charge"),
    "boss_sluice_jet": _cast("Pressure Jet", "Cross the jet before the surge", 1.7, 1.8, travel=1.5),
    "boss_brass_bend": _cast("Brass Bend", "Take shelter in either hollow", 6.5, 2.1, innerRadius=3.35),
    "boss_bell_toll": _lethal("Bell Toll", "Stand inside the eye or beyond the ring", 11, innerRadius=4),
    "boss_slag_spill": _cast("Slag Spill", "Leave the center between the furnaces", 3.8, 2.15, 1.85),
    "boss_ash_chorus": _cast("Flame Tornado", "Keep 4 m away from the marked hero", 4, 3.2, power=2.2),
    "boss_hush": _cast("Wildfire", "Stay in the gap between the fires", 18, 2.5, innerRadius=5.8),
    "boss_rail_hammer": _cast("Rail Hammer", "Dodge across the rails", 1.5, 1.95, school="physical", travel=1.35),
    "boss_four_edges": _cast("Four Edges", "Back out of the blades", 1.25, 2, school="physical"),
    "boss_spore_trail": _cast("Burning Procession", "Stand between the waves of fire", 1.55, 2, travel=1.6),
    "boss_split_caps": _cast("Chapel Bells", "Leave the center, then step back in", 2.5, 2.2),
    "boss_orbit": _lethal("Orbital Lock", "Step sideways out of the runic beam", 3, school="arcane"),
    "boss_satellites": _cast("Falling Sigils", "Run between the burning runes", 2.5, 2.05, school="arcane"),
    "boss_spire_dive": _cast("Spire Dive", "Leave the landing zone to avoid knockback", 4.3, 2.2, 1.85, type="enemy_charge"),
    "boss_wing_wake": _cast("Wing Wake", "Sidestep the burning feathers", 1.35, 1.95, travel=1.45),
    "boss_sun_vents": _cast("Sun Vents", "Leave the vents before they burst", 3, 2.05, 1.85),
    "boss_crown_rays": _cast("Crown Rays", "Stand between the rays", 1.25, 2.1, 1.9),
    "boss_cyan_heart": _lethal("Cyan Heart", "Leave the heart. In phase 3, stop in the gap", 4.5, school="arcane"),
}


def pattern(key, boss, mark, allies, cover):
    """Lock the whole pattern at cast start. Delayed shapes share one hit per cast."""
    tx, tz = mark["x"], mark["z"]
    x, z = boss.x, boss.z
    phase = boss.phase
    angle = math.atan2(tz - z, tx - x)
    spin = boss.rotation_index * math.pi / 7

    def circle(dx=0., dz=0., **settings):
        return dict(x=tx + dx, z=tz + dz, **settings)

    def spoke(a, length, width, offset=0., **settings):
        dx, dz = math.cos(a), math.sin(a)
        cx, cz = tx - dz * offset, tz + dx * offset
        return dict(fromX=cx - dx * length, fromZ=cz - dz * length,
                    x=cx + dx * width, z=cz + dz * width, **settings)

    def orbit(count, distance, turn, **settings):
        return [circle(distance * math.cos(turn + i * math.tau / count),
                       distance * math.sin(turn + i * math.tau / count), **settings)
                for i in range(count)]

    if key in ("boss_rivet_drill", "boss_spire_dive", "boss_glass_seeds", "boss_prism_focus"):
        # The base charge or cone already contains the complete hit area.
        return [mark]
    if key == "boss_iron_jaws":
        return [spoke(angle + side * .56 + i * math.pi / 2, 7, 7, _delay=i * .65)
                for i in range(phase) for side in (-1, 1)]
    if key == "boss_sluice_jet":
        return [spoke(angle, 24, 24)] + ([spoke(angle + math.pi, 24, 24, i) for i in (-6, 6)] if phase > 1 else [])
    if key == "boss_brass_bend":
        return [circle(side * 4 * math.sin(angle), -side * 4 * math.cos(angle)) for side in (-1, 1)]
    if key == "boss_bell_toll":
        return [dict(x=x, z=z)]
    if key == "boss_slag_spill":
        return [circle()] + [circle(fromX=p["x"], fromZ=p["z"], radius=1.35, _delay=.5)
                             for p in cover if p["type"] == "furnace"][:phase]
    if key == "boss_ash_chorus":
        return [dict(mark, markedPlayerId=boss.casting["targetId"])]
    if key == "boss_hush":
        return [circle()] + ([circle(innerRadius=0, radius=2.1)] if phase > 1 else [])
    if key == "boss_rail_hammer":
        return [spoke(math.pi / 2 + (math.pi if i and phase > 1 else 0), 28, 28, i * 5.2)
                for i in range(-2, 3)]
    if key == "boss_four_edges":
        return [spoke(spin + i * math.pi / 4, 8 + phase * 2, 8 + phase * 2) for i in range(4)]
    if key == "boss_spore_trail":
        return [spoke(angle, 16, 16, i * 5.5, _delay=abs(i) * .3) for i in range(-phase, phase + 1)]
    if key == "boss_split_caps":
        return [circle()] + [circle(innerRadius=4 + i * 5, radius=7 + i * 5, _delay=1 + .75 * i)
                             for i in range(phase)]
    if key == "boss_orbit":
        return [spoke(angle, 55, 55)]
    if key == "boss_satellites":
        stars = orbit(5, 5.9, spin)
        if phase > 1:
            stars += orbit(5, 10.5, spin + math.pi / 5, _delay=.65)
        return [circle()] + stars
    if key == "boss_wing_wake":
        return [spoke(angle + i * .12, 14, 25, i * 5.8) for i in range(-phase, phase + 1)]
    if key == "boss_sun_vents":
        return [circle()] + orbit(phase + 2, 7, spin, _delay=.4) + [
            dict(x=p.x, z=p.z, radius=2.2) for p in allies[:3]]
    if key == "boss_crown_rays":
        return [dict(fromX=x, fromZ=z, x=x + 50 * math.cos(a), z=z + 50 * math.sin(a))
                for a in (angle + i * math.tau / (5 + phase) for i in range(5 + phase))]
    if key == "boss_cyan_heart":
        if phase == 3:
            # A narrow refuge between the heart and its returning shockwave.
            # Both surfaces are locked and drawn from the start of the cast.
            return [circle(), circle(innerRadius=8, radius=16, _delay=1.6)]
        return [circle()]
    raise ValueError(f"No raid geometry for {key}")
