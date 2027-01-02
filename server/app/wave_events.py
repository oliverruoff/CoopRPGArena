"""One authoritative clock for the changing floor, airborne boss and party AI."""
import math
import random
from dataclasses import dataclass, field

from . import motion, tactics
from .charge import HeroicLeap
from .changing_floor import ChangingFloor

# Keep named bosses, duels, sieges and horde waves independent of the template wrap.
SCHEDULE = {
    2: ("flood", "High tide", "The tide sweeps everyone ashore. Hold the dry ground!"),
    7: ("skyfire", "Veyra, the Skyfire", "Dodge fireballs for 60 seconds. Collect green blooms to heal."),
    8: ("volcano", "Cinder peaks", "Keep out of the molten pools. Lure enemies into the lava."),
    12: ("sundering", "The Sundering", "Jump across narrow cracks or cross through the safe center."),
    13: ("rift", "Earthsplit", "The arena is widening. Three pairs of elementals rise from the rift."),
    17: ("glacier", "Frost gates", "Break line of sight behind ice. Sprint along the glowing central lane."),
    18: ("grove", "Elderwood", "Weave between giant trees. Follow the moving green circle to heal."),
}
RIFT_PAIRS = (3.2, 8., 13.)
ELEMENTALS = ("fire_elemental", "earth_elemental")
DURATION = 60
ARMING = .65
HIT_RADIUS = .68
FIRST_VOLLEY = 1.65
# Time, volley interval, missiles, base speed. Speed varies independently per fan.
PHASES = ((0, .56, 9, 7.6), (16, .46, 10, 8.3), (33, .42, 11, 9.1), (48, .35, 12, 10.1))


def stage(elapsed):
    return sum(elapsed >= phase[0] for phase in PHASES) - 1


@dataclass
class Volley:
    start: float
    x: float
    z: float
    speed: float
    angles: list[float]
    hits: set[str] = field(default_factory=set)

    def __post_init__(self):
        self.velocities = [(self.speed * math.cos(a), self.speed * math.sin(a)) for a in self.angles]

    def packet(self):
        return [self.start, self.x, self.z, self.speed, self.angles]

    def intersects(self, player, elapsed, last):
        # Sweep the shot between ticks, clipping the segment to its armed lifetime.
        age = elapsed - self.start
        if age < ARMING or player.id in self.hits:
            return False
        dx, dz = player.x - self.x, player.z - self.z
        near = max(ARMING, last - self.start)
        distance = math.hypot(dx, dz)
        if distance < near * self.speed - HIT_RADIUS or distance > age * self.speed + HIT_RADIUS:
            return False
        for vx, vz in self.velocities:
            t = max(near, min(age, (dx * vx + dz * vz) / (self.speed ** 2)))
            if (dx - vx * t)**2 + (dz - vz * t)**2 <= HIT_RADIUS**2:
                self.hits.add(player.id)
                return True
        return False


class WaveEvent:
    def __init__(self, kind, now, number, cover, xp=0):
        self.kind = kind
        self.start = now
        self.cover = cover
        self.xp = xp
        self.shot_damage = min(.075, .055 + .005 * (number // 20))
        self.angle = round((.43 + (number // 20) * 2.4) % math.tau, 4)
        self.floor = ChangingFloor(kind, self.angle) if kind in ("flood", "rift", "glacier", "grove") else None
        self.reserves = []
        self.batch = 0
        self.axes = [(math.cos(a), math.sin(a)) for a in
                     (self.angle + i * math.pi / 3 for i in range(6))]
        self.last = 0.
        self.next_hit: dict[str, float] = {}
        self.blooms: set[str] = set()
        self.rng = random.Random()
        self.volleys: list[Volley] = []
        self.next_volley = FIRST_VOLLEY
        self.serial = 0

    def surface(self, elapsed):
        duration = {"flood": 4.2, "rift": 3.2}.get(self.kind, 2.5)
        progress = max(0., min(1., elapsed / duration))
        strength = progress * progress * (3 - 2 * progress)
        if self.kind == "flood":
            # The first breaker crosses the centre. Smaller swells reclaim
            # another four metres of beach at their crest.
            value = -28 + 30 * strength + 2 * (1 - math.cos(max(0, elapsed - duration) * .68))
        elif self.kind == "rift":
            value = 8 * strength
        elif self.kind == "grove":
            value = (self.angle + .36 * elapsed) % math.tau
        elif self.kind == "glacier":
            value = 4
        elif self.kind == "sundering":
            value = strength * (1.21 + .54 * math.sin(elapsed * .87))
        else:
            value = strength * (5.25 + 1.75 * math.sin(elapsed * .73))
        return round(strength, 4), round(value, 4)

    def distance(self, x, z):
        """Signed shore coordinate or distance to the nearest vent / radial fault."""
        if self.kind == "flood":
            dx, dz = self.axes[0]
            return x * dx + z * dz
        if self.kind == "volcano":
            return min(math.hypot(x - 12 * dx, z - 12 * dz) for dx, dz in self.axes[::2])
        # Projection onto the closest of six rays, with a round cap at r=4.
        radial = max(x * dx + z * dz for dx, dz in self.axes)
        return math.sqrt(max(0, x*x + z*z - radial**2 + max(0, 4 - radial)**2))

    def keep_cover(self, prop):
        if self.kind in ("skyfire", "glacier", "grove", "rift"):
            return False
        if self.kind == "flood":
            return self.distance(prop["x"], prop["z"]) > 8 + prop.get("radius", 0)
        radius = 1.75 if self.kind == "sundering" else 3.5
        return self.distance(prop["x"], prop["z"]) > radius + prop.get("radius", 0)

    def touches(self, player, elapsed):
        if self.kind == "flood":
            return self.floor.washing.get(player.id, 0) > elapsed
        if self.kind == "rift":
            return False
        if self.kind == "glacier":
            return elapsed >= 2.5 and abs(player.x * self.floor.dx + player.z * self.floor.dz) < 4
        if self.kind == "grove":
            angle = self.surface(elapsed)[1]
            return elapsed >= 2.5 and math.hypot(player.x - 6*math.cos(angle), player.z - 6*math.sin(angle)) <= 3
        if self.kind == "skyfire" or (player.jump and self.start + elapsed < player.jump_until):
            return False
        if isinstance(player.charge, HeroicLeap) or motion.rock_height(player) > .3:
            return False
        return self.distance(player.x, player.z) < self.surface(elapsed)[1]

    def snapshot(self, now):
        elapsed = round(max(0., now - self.start), 3)
        if self.kind == "skyfire":
            return dict(kind=self.kind, elapsed=elapsed, duration=DURATION, stage=stage(elapsed),
                        volleys=[shot.packet() for shot in self.volleys])
        strength, value = self.surface(elapsed)
        data = dict(kind=self.kind, elapsed=elapsed, strength=strength, value=value, angle=self.angle)
        if self.kind == "rift":
            data.update(batch=self.batch, pending=len(self.reserves))
        if self.kind == "flood":
            data.update(washing=list(self.floor.washing))
        return data

    def release_pairs(self, game, now):
        while self.reserves and now - self.start >= RIFT_PAIRS[self.batch]:
            self.batch += 1
            for foe in self.reserves[:2]:
                foe.x, foe.z = 0., 8. if foe.type == "fire_elemental" else -8.
                foe.stun_until = now + .8
                foe.special_attack_at = now + (2.4 if foe.z > 0 else 3.6)
                foe.wander_x, foe.wander_z, foe.wander_until = 0., 0., now + 14
                foe.facing = math.atan2(0., -foe.z)
                foe.patrol_at = now + .8
                game.enemies[foe.id] = foe
            del self.reserves[:2]
            game.wave["aliveEnemies"] = len(game.enemies)

    def launch(self, elapsed, party):
        phase = stage(elapsed)
        _, interval, count, speed = PHASES[phase]
        a = math.pi / 2 + elapsed * .36
        x, z = 9 * math.cos(a), 9 * math.sin(a)
        # Scatter, rotating spokes, hunting fans, then alternating rings and fans.
        # Leave gaps between rays even in the final volley.
        uniform = self.rng.uniform
        base = uniform(0, math.tau)
        arc = math.tau
        if phase == 1 or phase == 3 and self.serial % 2:
            base = elapsed * 1.17
        elif phase >= 2:
            base = a + math.pi * .5 + uniform(-.45, .45)
            arc = math.pi
        step = arc / count
        angles = [base + step * (i + uniform(-.22, .22)) for i in range(count)]
        # Periodically close a stationary player's escape lane. Aim is locked
        # on release and never homes. The next fan rotates to a different hero.
        if self.serial % 2 == 0:
            # Larger groups split the pressure across the arena. Replace rays
            # rather than making the entire ring denser for each extra hero.
            targets = min(3, (len(party) + 1) // 2)
            for i in range(targets):
                target = party[(self.serial // 2 * targets + i) % len(party)]
                aim = math.atan2(target.z - z, target.x - x)
                nearest = min(range(count), key=lambda j: abs(math.remainder(angles[j] - aim, math.tau)))
                angles[nearest] = aim
        self.volleys.append(Volley(round(elapsed, 3), round(x, 3), round(z, 3),
                                   round(speed + uniform(-.55, .55), 2), [round(t, 4) for t in angles]))
        self.serial += 1
        self.next_volley = elapsed + interval

    def tick(self, game, now):
        elapsed = now - self.start
        if self.floor:
            self.floor.settle(game)
            if self.kind != "grove":
                return
        party = [p for p in game.players.values() if game._is_present_locked(p) and not p.dead]
        if not party:
            return
        if self.kind == "grove":
            for player in party:
                if self.next_hit.get(player.id, 0) > elapsed or not self.touches(player, elapsed):
                    continue
                self.next_hit[player.id] = elapsed + 1
                heal = game._heal_amount_locked(player, player.stats["maxHealth"] * .045)
                if heal > 0:
                    player.hp += heal
                    game._emit_locked(dict(type="heal", sourceId="arena", targetId=player.id,
                                           abilityId="grove_bloom", amount=round(heal, 1), school="nature"))
            return
        if self.kind == "skyfire":
            if elapsed >= DURATION:
                for player in game.players.values():
                    game._give_xp_locked(player, self.xp)
                game._clear_wave_locked(now)
                return
            # Each of the two middle phases offers a healing detour near
            # the center. Do not replay old rewards after a long server stall.
            phase = stage(elapsed)
            if phase in (1, 2) and stage(self.last) < phase:
                dx, dz = self.axes[0 if phase == 1 else 3]
                self.blooms.add(game.pickups.spawn("renewal", 5 * dx, 5 * dz, now))
            # A stalled frame cannot queue up several overlapping salvos.
            if self.next_volley <= elapsed <= 58.9:
                self.launch(elapsed, party)
            self.volleys = [v for v in self.volleys if (elapsed - v.start) * v.speed <= 37 + HIT_RADIUS]
            for p in party:
                if elapsed >= self.next_hit.get(p.id, 0) and any(
                        v.intersects(p, elapsed, self.last) for v in self.volleys):
                    self.hit(game, p, now, self.shot_damage, 1.)
            self.last = elapsed
            return
        if elapsed < 2.5:
            return
        value = self.surface(elapsed)[1]
        for p in party:
            if elapsed < self.next_hit.get(p.id, 0) or not self.touches(p, elapsed):
                continue
            self.hit(game, p, now, .105 if self.kind == "sundering" else .075, 1.15)
        if all(p.dead for p in party):
            return
        for e in list(game.enemies.values()):
            if elapsed < self.next_hit.get(e.id, 0) or self.distance(e.x, e.z) >= value or tactics.protected(e, now):
                continue
            self.next_hit[e.id] = elapsed + 1.15
            game._arena_hit_locked(e, e.max_health * .115, "fire", "arena_" + self.kind, now)

    def hit(self, game, player, now, fraction, grace):
        self.next_hit[player.id] = now - self.start + grace
        damage = game._incoming_hit_locked(player, player.stats["maxHealth"] * fraction, now)
        if damage:
            game._record_player_hit_locked(player, damage, "arena", "arena_" + self.kind, "fire", now,
                                            source_name="Veyra" if self.kind == "skyfire" else None)

    def dodge(self, actor, now, directions):
        """Choose a short sidestep only if an impact is imminent."""
        elapsed = now - self.start
        x, z = actor.x, actor.z
        if self.floor:
            return None
        if self.kind != "skyfire":
            if self.distance(x, z) >= self.surface(elapsed)[1]:
                return None
            return max(directions, key=lambda d: self.distance(x + d[0] * 2, z + d[1] * 2))
        nearby = []
        for v in self.volleys:
            if actor.id in v.hits:
                continue
            age = elapsed - v.start
            for vx, vz in v.velocities:
                dx = v.x + vx * age - x
                dz = v.z + vz * age - z
                if dx*dx + dz*dz <= 81:
                    nearby.append((dx, dz, vx, vz, age))

        def margin(direction):
            ux, uz = direction
            if math.hypot(x + 2 * ux, z + 2 * uz) > 27:
                return -1
            speed = actor.stats["moveSpeed"]
            return min(((dx + (vx - ux * speed) * t)**2 + (dz + (vz - uz * speed) * t)**2
                        for dx, dz, vx, vz, age in nearby for t in (.1, .2, .3, .4, .5)
                        if age + t >= ARMING), default=100)

        if margin((0., 0.)) < 1.2:
            return max(directions, key=margin)
        return None
