"""Boss attacks use ordinary circles, rings and swept lanes for both rendering and hits."""
import math


def _cast(name, hint, radius, windup, power=1.6, school="fire", **options):
    return dict(name=name, hint=hint, radius=radius, windup=windup, power=power, school=school,
                cooldown=5.9, shape="target") | options


BOSS_ATTACKS = {
    "boss_rivet_drill": _cast("Rivet Drill", "Step off the drill track", 1.65, 1.85,
                              school="physical", shape="line", type="enemy_charge"),
    "boss_iron_jaws": _cast("Iron Jaws", "Slip outside the closing jaws", 1.25, 2, school="physical"),
    "boss_prism_focus": _cast("Prism Focus", "Move away from the beam junction", 1.1, 2.1, school="arcane"),
    "boss_glass_seeds": _cast("Glass Seeds", "Step sideways out of the shards", 2.3, 1.95, school="arcane"),
    "boss_sluice_jet": _cast("Pressure Jet", "Cross the jet before the surge", 1.7, 1.8, travel=1.5),
    "boss_brass_bend": _cast("Brass Bend", "Take shelter in either hollow", 6.5, 2.1, innerRadius=3.35),
    "boss_bell_toll": _cast("Bell Toll", "Run into the eye or past the outer ring", 8.5, 2.2, innerRadius=3.2),
    "boss_slag_spill": _cast("Slag Spill", "Leave the center between the furnaces", 3.8, 2.15, 1.85),
    "boss_ash_chorus": _cast("Ash Chorus", "Move off your mark, away from allies", 2.8, 2.05, school="shadow"),
    "boss_hush": _cast("Hush", "Stay in the quiet center", 18, 2.5, innerRadius=5.8, school="shadow"),
    "boss_rail_hammer": _cast("Rail Hammer", "Dodge across the rails", 1.5, 1.95, school="physical", travel=1.35),
    "boss_four_edges": _cast("Four Edges", "Back out of the blades", 1.25, 2, school="physical"),
    "boss_spore_trail": _cast("Spore Trail", "Step off the winding trail", 2.5, 2, school="nature"),
    "boss_split_caps": _cast("Split Caps", "Stand between the spores", 2.3, 2.2, school="nature"),
    "boss_orbit": _cast("Orbital Lock", "Stand between the rings", 9, 2.25, school="arcane"),
    "boss_satellites": _cast("Falling Satellites", "Run between the stars", 2.5, 2.05, school="arcane"),
    "boss_spire_dive": _cast("Spire Dive", "Leave the landing zone", 4.3, 2.2, 1.85, type="enemy_charge"),
    "boss_wing_wake": _cast("Wing Wake", "Sidestep the burning feathers", 1.35, 1.95, travel=1.45),
    "boss_sun_vents": _cast("Sun Vents", "Leave the vents before they burst", 3, 2.05, 1.85),
    "boss_crown_rays": _cast("Crown Rays", "Stand between the rays", 1.25, 2.1, 1.9),
    "boss_cyan_heart": _cast("Cyan Heart", "Escape the core, then step back in", 4, 2.3, 2.05, "arcane"),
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

    if key in ("boss_rivet_drill", "boss_spire_dive"):
        # A charge has exactly one landing point, even when it hits multiple players.
        return [mark]
    if key == "boss_iron_jaws":
        return [spoke(angle + side * .56 + i * math.pi / 2, 7, 7, _delay=i * .65)
                for i in range(phase) for side in (-1, 1)]
    if key == "boss_prism_focus":
        prisms = sorted(cover, key=lambda p: math.hypot(p["x"] - tx, p["z"] - tz))
        return [circle(fromX=p["x"], fromZ=p["z"]) for p in prisms[:phase + 2]]
    if key == "boss_glass_seeds":
        seeds = [circle(i * 4.3 * math.cos(spin), i * 4.3 * math.sin(spin)) for i in range(-2, 3)]
        if phase > 1:
            seeds += [dict(x=-s["x"], z=-s["z"], _delay=.8) for s in seeds]
        return seeds
    if key == "boss_sluice_jet":
        return [spoke(angle, 24, 24)] + ([spoke(angle + math.pi, 24, 24, i) for i in (-6, 6)] if phase > 1 else [])
    if key == "boss_brass_bend":
        return [circle(side * 4 * math.sin(angle), -side * 4 * math.cos(angle)) for side in (-1, 1)]
    if key == "boss_bell_toll":
        return [circle(), dict(x=x, z=z, radius=5.8, innerRadius=2.4, _delay=.8)]
    if key == "boss_slag_spill":
        return [circle()] + [circle(fromX=p["x"], fromZ=p["z"], radius=1.35, _delay=.5)
                             for p in cover if p["type"] == "furnace"][:phase]
    if key == "boss_ash_chorus":
        return [circle()] + [dict(x=p.x, z=p.z, _delay=.35 * (i + 1)) for i, p in enumerate(allies[:4])]
    if key == "boss_hush":
        return [circle()] + ([circle(innerRadius=0, radius=2.1)] if phase > 1 else [])
    if key == "boss_rail_hammer":
        return [spoke(math.pi / 2 + (math.pi if i and phase > 1 else 0), 28, 28, i * 5.2)
                for i in range(-2, 3)]
    if key == "boss_four_edges":
        return [spoke(spin + i * math.pi / 4, 8 + phase * 2, 8 + phase * 2) for i in range(4)]
    if key == "boss_spore_trail":
        return [circle(i * 3.5 * math.cos(angle) - math.sin(i) * 2 * math.sin(angle),
                       i * 3.5 * math.sin(angle) + math.sin(i) * 2 * math.cos(angle), _delay=.22 * abs(i))
                for i in range(-3, 4)]
    if key == "boss_split_caps":
        return [circle()] + orbit(5 + phase, 6, spin, _delay=.7)
    if key == "boss_orbit":
        return [circle(radius=2.6), circle(innerRadius=6),
                circle(innerRadius=13, radius=16, _delay=.55)]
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
        return [circle(), circle(innerRadius=4.8, radius=13 + phase, _delay=1.5)]
    raise ValueError(f"No raid geometry for {key}")
