"""Hollow Spire attacks. Every shape is also the collision geometry."""
from math import atan2, cos, pi, sin, tau

from .raid_attacks import _cast, _lethal


def _lane(name, hint, radius=1.6, windup=2., **kwargs):
    return _cast(name, hint, radius, windup, school="physical", shape="line", type="enemy_charge", **kwargs)


ATTACKS = {"boss_spire_" + key: spec for key, spec in {
    "shear": _cast("Jade Shear", "Step behind Irix", 15, 2.45, school="nature", shape="cone", halfAngle=.51),
    "ribbon": _cast("Scissor Cut", "Move out of the crossing blades", 1.4, 2., school="physical"),
    "rush": _lane("Ferry Rush", "Sidestep the ram or be knocked back", 2),
    "echo": _cast("Grave Echo", "Cross the ring into the hollow", 7.5, 2.1, school="shadow", innerRadius=3.4),
    "silk": _cast("Violet Thread", "Keep 4 m away from the marked hero", 4, 3.2, school="shadow"),
    "wings": _cast("Night Wings", "Move into the gap between the wings", 2, 2.1, school="arcane", travel=1.5),
    "seeds": _cast("Seedburst", "Leave the seeds before they flower", 2.9, 2.25, school="nature"),
    "thorn": _cast("Briar Path", "Cross the thorn trail", 1.65, 1.95, school="nature", travel=1.45),
    "dance": _cast("Glass Waltz", "Cross the strips after they erupt", 2.45, 2.2, school="nature", cooldown=8),
    "miasma": _cast("Miasma", "Run clear of the poison pools", 3.25, 2., school="nature"),
    "roots": _cast("Galloping Roots", "Stand between the growing roots", 1.6, 2.2, school="nature"),
    "canopy": _lethal("Canopy Fall", "Leave the collapsing canopy", 5.2, school="nature"),
    "fist": _cast("Iron Fist", "Highest health targeted. Move out", 4.1, 2.05, 2.6, "physical"),
    "press": _cast("Pile Driver", "Move between the pistons", 2.3, 2.1, school="physical"),
    "swoop": _lane("Gilded Swoop", "Leave the eagle's flight path", 2.45, 2.2),
    "pinions": _cast("Flying Blades", "Sidestep the blades", 1.5, 2.15, school="physical", travel=1.3),
    "pearls": _cast("Pearl Spiral", "Step between the bursting pearls", 2.3, 2., school="arcane"),
    "shell": _cast("Shell Shock", "Stay in the gap between the rings", 12, 2.4, school="arcane", innerRadius=6),
    "zenith": _lethal("Sun Divide", "Leave every striped beam", 2.6, school="arcane"),
    "spokes": _cast("Solar Wheel", "Run between the spokes", 1.4, 2.15),
    "lance": _lane("Blood Lance", "Step off the lance path", 1.65, 1.85),
    "challenge": _cast("Challenge", "Stand behind the Marshal", 16, 2.3, school="physical", shape="cone", halfAngle=.95),
    "curse": _cast("Blood Debt", "Take your mark away from the group", 4, 3.2, school="shadow"),
    "dirge": _cast("Dirge", "Keep clear of the bell circles", 3., 2.25, school="shadow"),
    "blades": _cast("Court of Blades", "Leave the blade paths", 1.45, 2.25, school="physical"),
    "decree": _lethal("Last Decree", "Run clear of the execution circle", 4.5, school="shadow"),
    "whiteout": _lethal("Whiteout", "Find the eye or run past the rim", 12, school="frost", innerRadius=4.5),
    "hail": _cast("Frost Front", "Sidestep the frozen lanes", 1.8, 2.1, school="frost", travel=1.25),
    "moon": _lethal("Moonfall", "Run out of the eclipse", 5.1, school="frost"),
    "antlers": _cast("Ivory Thicket", "Find a path between the antlers", 1.45, 2.2, school="frost"),
    "vigil": _cast("Last Vigil", "Leave the crystal, then return to the eye", 3.1, 2.3, school="arcane"),
}.items()}


def pattern(key, boss, mark, allies, cover):
    move = key.removeprefix("boss_spire_")
    x, z = mark["x"], mark["z"]
    angle = atan2(z - boss.z, x - boss.x)
    spin = boss.rotation_index * .43
    phase = boss.phase

    def lane(a, offset=0., delay=0., span=26):
        cx, cz = x - sin(a) * offset, z + cos(a) * offset
        dx, dz = cos(a) * span, sin(a) * span
        return dict(x=cx + dx, z=cz + dz, fromX=cx - dx, fromZ=cz - dz, _delay=delay)

    def bloom(count, r, delay=0., turn=0.):
        return [dict(x=x + r * cos(i * tau / count + spin + turn),
                     z=z + r * sin(i * tau / count + spin + turn), _delay=delay)
                for i in range(count)]

    if move in ("silk", "curse"):
        return [dict(mark, markedPlayerId=boss.casting["targetId"])]
    if move == "ribbon":
        return [lane(angle + d * .66 + j * pi / 2, delay=j * .85, span=9)
                for j in range(phase) for d in (-1, 1)]
    if move == "echo":
        return [mark] + ([dict(mark, innerRadius=8.5, radius=12, _delay=.8)] if phase > 1 else [])
    if move == "wings":
        return [lane(angle, 0)] + [lane(angle + pi, d * 6, .35 * phase) for d in (-1, 1)]
    if move == "seeds":
        return [mark] + bloom(5, 6.7, .52) + (bloom(6, 12, 1.25, .6) if phase > 1 else [])
    if move == "thorn":
        return [lane(angle)] + ([lane(angle + pi / 2, delay=.7)] if phase > 1 else [])
    if move == "dance":
        direction = 1 if phase == 1 else -1
        return [lane(pi / 2, direction * (2-i) * 5, i * .72) for i in range(5)]
    if move in ("miasma", "dirge"):
        return [mark] + [dict(x=p.x, z=p.z) for p in allies[:4]] + bloom(phase + 1, 7.6, .6)
    if move == "roots":
        return [lane(angle + .18*i, 5*i, abs(i)*.45) for i in range(-phase, phase + 1)]
    if move == "press":
        return [dict(x=x+i*6, z=z+j*6, _delay=abs(i+j)*.5)
                for i in (-1, 0, 1) for j in (-1, 0, 1) if phase == 2 or not (i and j)]
    if move == "pinions":
        return [lane(angle + i*.12, i*5.2, abs(i)*.25) for i in range(-phase, phase + 1)]
    if move == "pearls":
        return [dict(x=x + cos(spin + i) * i*1.35, z=z + sin(spin + i) * i*1.35, _delay=i*.22)
                for i in range(6 + phase*2)]
    if move == "shell":
        return [mark, dict(mark, innerRadius=0, radius=2.4 if phase == 1 else 3.35)]
    if move == "zenith":
        return [lane(angle, span=54), lane(angle + pi/2, delay=1.2 if phase == 1 else 0, span=54)]
    if move == "spokes":
        return [dict(x=boss.x + cos(a)*45, z=boss.z + sin(a)*45, fromX=boss.x, fromZ=boss.z)
                for a in (angle + i*tau/(5+phase) for i in range(5+phase))]
    if move == "blades":
        return [lane(spin + j*pi/4 + i*pi/2, delay=j*.95, span=10)
                for i in (0, 1) for j in range(phase)]
    if move == "hail":
        return [lane(a, i*6, j*.8) for j, a in enumerate((angle, angle+pi/2)[:phase]) for i in (-1, 0, 1)]
    if move == "antlers":
        return [lane(angle + i*.52 + j*pi/2, offset=i*2.7, delay=j*1.1, span=13)
                for j in range(1 if phase < 3 else 2) for i in (-1, 0, 1)]
    if move == "vigil":
        return [mark, dict(mark, innerRadius=4.4, radius=10.5, _delay=1.25)] + bloom(6, 14, 1.8)
    if move in ("shear", "rush", "canopy", "fist", "swoop", "lance", "challenge", "decree", "whiteout", "moon"):
        return [mark]
    raise ValueError(f"No pattern for {key}")
