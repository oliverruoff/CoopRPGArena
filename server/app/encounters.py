"""PvE wave selection and the exact world-space shapes used for both warning and hit."""

import math
from dataclasses import dataclass
from typing import Any

from .wave_events import SCHEDULE


MAX_ENEMIES = 20
INTRO_WAVES = 15
SURVIVAL_SECONDS = 120
REINFORCEMENT_INTERVAL = 10
HORDE_TYPES = ("goblin", "runner", "thornling", "sunblade", "voidstalker", "chronomancer", "lancer", "archer")
TWIN_HEALTH = .60
TWIN_DAMAGE = .65


@dataclass
class Survival:
    """Reinforcements use a fixed clock, independent of kills and server frame rate."""

    start: float
    pool: list[str]
    batch_size: int
    health_scale: float
    damage_scale: float
    xp: int
    slot: int
    batch: int = 0

    def remaining(self, now: float) -> int:
        return max(0, math.ceil(self.start + SURVIVAL_SECONDS - now))

    def next_in(self, now: float) -> int | None:
        due = (self.batch + 1) * REINFORCEMENT_INTERVAL
        if due >= SURVIVAL_SECONDS or not self.remaining(now):
            return None
        return max(0, math.ceil(self.start + due - now))


def wave_plan(waves: list[dict], number: int) -> dict:
    # Schedule specials by the actual wave, not the template's number after a wrap.
    plan = _base_wave_plan(waves, number)
    if event := SCHEDULE.get(number % 20):
        kind, name, hint = event
        if kind == "rift":
            plan = {**plan, "zone": "caldera"}
        return {**plan, "special": kind, "name": name, "hint": hint, "worldEvent": True}
    if number == 3 or (number > 1 and number % 10 == 1):
        kind = HORDE_TYPES[(number // 10) % len(HORDE_TYPES)]
        return {**plan, "special": "horde", "name": f"Horde · {kind.title()}s",
                "hint": "Group them up and use area attacks.",
                "referenceComposition": plan["composition"], "composition": {kind: 10 if number == 3 else 14}}
    if number % 15 == 0:
        # A guest joins in person on repeat ascents. In the first chapters,
        # pair the new boss with the previous one the party has already seen.
        partner = plan.get("echoBoss") or waves[number - 6]["composition"]["boss"]
        return {**plan, "special": "twinBoss", "name": f'Twin bosses · {plan["name"]}',
                "hint": "Focus one boss first. Watch for alternating attacks.",
                "referenceComposition": plan["composition"], "composition": {"boss": plan["composition"]["boss"], partner: 1}}
    if number % 10 == 6:
        return {**plan, "special": "mirror"}
    if number % 10 == 9:
        return {**plan, "special": "challengers"}
    return plan


def _base_wave_plan(waves: list[dict], number: int) -> dict:
    if number <= len(waves):
        return waves[number - 1]
    # Each ascent repeats only the veteran chapters, keeping the five-wave cadence.
    ascent, offset = divmod(number - INTRO_WAVES - 1, len(waves) - INTRO_WAVES)
    template = waves[INTRO_WAVES + offset]
    repeat = {**template, "number": number, "ascent": ascent,
              "name": f'{template["name"]} · Ascent {ascent + 1}'}
    if "boss" in template["composition"]:
        # Rotate the guest mechanic through all other bosses before repeating it.
        masters = [w["composition"]["boss"] for w in waves[INTRO_WAVES:] if "boss" in w["composition"]]
        index = masters.index(template["composition"]["boss"])
        repeat["echoBoss"] = masters[(index + 1 + (ascent - 1) % (len(masters) - 1)) % len(masters)]
    else:
        # Keep the final chapter's pack size across the wrap from wave 50 to 51.
        composition = template["composition"].copy()
        reserves = ("warden", "sunblade", "reaper", "chronomancer", "voidstalker")
        for i in range(12 - sum(composition.values())):
            kind = reserves[(ascent - 1 + offset + i) % len(reserves)]
            composition[kind] = composition.get(kind, 0) + 1
        repeat["composition"] = composition
    return repeat


def wave_roster(plan: dict, number: int, party_size: int) -> list[str]:
    composition = plan["composition"]
    if "boss" in composition:
        return [composition["boss"]] + [kind for kind in composition if kind != "boss"]
    roster = [kind for kind, count in composition.items() for _ in range(count)]
    # Keep every named specialist. Extra players add a fixed sample from the pack,
    # never a second healer. Independent of combat RNG, player names and past waves.
    extra = min(MAX_ENEMIES - len(roster), round(len(roster) * (party_size - 1) * 0.25))
    pool = [kind for kind in roster if kind not in ("oracle", "bellwing")]
    roster.extend(pool[(number + i * len(pool) // extra) % len(pool)] for i in range(extra))
    offset = plan.get("ascent", 0) % len(roster)
    return roster[offset:] + roster[:offset]


def _late_health_growth(number: int) -> float:
    # Extend durability smoothly through the longer leveling phase. Past wave
    # 70 the extra health continues at the same slope, even on repeat chapters.
    late = max(0, number - 11)
    growth = min(48, max(0, number - 22))
    return .9 * math.log1p(late / 6) + .002 * growth ** 2 + .192 * max(0, number - 70)


def raid_multipliers(number: int) -> tuple[float, float]:
    # Raid damage growth tapers off for fixed builds, independently of Endless Waves.
    early, late = min(11, number), max(0, number - 11)
    health = 1 + (early - 1) * .15 + max(0, early - 7) * .025 + _late_health_growth(number)
    damage = 1 + (early - 1) * .085 + max(0, early - 7) * .012 + .98 * late / (late + 14)
    return health, damage


def wave_multipliers(number: int) -> tuple[float, float]:
    # Spread the early gains evenly so switching packs around boss waves stays smooth.
    health = 1 + .20 * min(10, number - 1) + 1.25 * _late_health_growth(number)
    # Keep adding 20% of base damage per wave, even on repeat chapters.
    return health, 1.25 + .20 * (number - 1)


def pack_health_budget(number: int, party_size: int, health_per_ally: float) -> float:
    """Total raw physical damage required to clear a post-tutorial pack."""
    # Between five and twelve standard enemies for a solo run. Allow fractional
    # steps so adding a unit or swapping in a heavy doesn't spike the clear time.
    units = min(12, 5 + 2.25 * math.log1p((number - 6) / 2.5))
    allies = party_size - 1
    units = min(MAX_ENEMIES, units * (1 + allies * .25))
    health, _ = wave_multipliers(number)
    return units * 110 * health * (1 + allies * health_per_ally)


def danger_shapes(attack: dict, x: float, z: float, tx: float, tz: float, rotation: float) -> list[dict]:
    """Freeze positions at cast start. Never predict or follow the target during windup."""
    shape = attack["shape"]
    if shape == "self":
        return [{"x": x, "z": z}]
    if shape == "cone":
        # Two outward unit normals clip a circular area to a sector. Send the
        # same planes to the HUD and floor shader, including on impact.
        direction = math.atan2(tz - z, tx - x)
        left, right = direction + attack["halfAngle"], direction - attack["halfAngle"]
        return [dict(x=x, z=z, cone=[-math.sin(left), math.cos(left), math.sin(right), -math.cos(right)])]
    if shape == "line":
        return [{"fromX": x, "fromZ": z, "x": tx, "z": tz}]
    if shape in {"cross", "star"}:
        # Intersecting lanes through the locked target, spanning the arena.
        axes = 2 if shape == "cross" else 3
        lines = []
        for i in range(axes):
            angle = rotation + i * math.pi / axes
            dx, dz = 55 * math.cos(angle), 55 * math.sin(angle)
            lines.append({"fromX": tx - dx, "fromZ": tz - dz, "x": tx + dx, "z": tz + dz})
        return lines
    if shape == "hedges":
        dx, dz = math.cos(rotation), math.sin(rotation)
        return [{"fromX": tx - 55 * dx - gap * dz, "fromZ": tz - 55 * dz + gap * dx,
                 "x": tx + 55 * dx - gap * dz, "z": tz + 55 * dz + gap * dx}
                for gap in (0, -6, 6)]
    if shape == "petals":
        # Six petals leave a safe eye, along with a route out between petals.
        return [{"x": tx + 5.2 * math.cos(rotation + i * math.tau / 6),
                 "z": tz + 5.2 * math.sin(rotation + i * math.tau / 6)} for i in range(6)]
    if shape == "corona":
        # Two independent warning meshes with a walkable band between them.
        return [{"x": tx, "z": tz, "radius": 3.2, "innerRadius": 0}, {"x": tx, "z": tz}]
    if shape == "fork":
        facing = math.atan2(tz - z, tx - x)
        return [{"fromX": x, "fromZ": z, "x": x + 55 * math.cos(a), "z": z + 55 * math.sin(a)}
                for a in (facing - 0.6, facing, facing + 0.6)]
    if shape == "salvo":
        # One central bomb plus two flanks. Moving perpendicular is always possible.
        dx = math.cos(rotation) * attack["radius"] * 1.8
        dz = math.sin(rotation) * attack["radius"] * 1.8
        return [{"x": tx + side * dx, "z": tz + side * dz} for side in (0, -1, 1)]
    if shape == "target":
        return [{"x": tx, "z": tz}]
    raise ValueError(f"Unknown attack shape: {shape}")


def sweep_segment(effect: dict, start: float, end: float) -> dict:
    """Clip a travelling lane to the fraction swept this tick or still ahead."""
    segment = {"radius": effect["radius"]}
    for axis in ("x", "z"):
        key = "from" + axis.upper()
        delta = effect[axis] - effect[key]
        segment[key] = effect[key] + delta * start
        segment[axis] = effect[key] + delta * end
    return segment


def danger_clearance(effect: dict[str, Any], x: float, z: float) -> float:
    """Signed clearance of a circle, ring, cone or capsule. Positive means safe."""
    cx, cz = effect["x"], effect["z"]
    if "fromX" in effect:
        dx, dz = effect["fromX"] - cx, effect["fromZ"] - cz
        projection = ((x - cx) * dx + (z - cz) * dz) / max(1e-8, dx * dx + dz * dz)
        t = min(1.0, max(0.0, projection))
        cx += dx * t
        cz += dz * t
    distance = math.hypot(x - cx, z - cz)
    outer = distance - effect["radius"]
    if "cone" in effect:
        nx, nz, mx, mz = effect["cone"]
        return max(outer, (x - cx) * nx + (z - cz) * nz, (x - cx) * mx + (z - cz) * mz)
    inner = effect.get("innerRadius", 0)
    return max(outer, inner - distance) if inner else outer


def in_danger(effect: dict[str, Any], x: float, z: float) -> bool:
    return danger_clearance(effect, x, z) <= 0
