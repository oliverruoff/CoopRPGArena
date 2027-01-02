"""Playable footprints shared by walking, forced movement, summons and targeting."""
import math

from .layout_paths import LayoutPaths


def units(game):
    for p in game.players.values():
        if p.spectator:
            continue
        yield p
        yield from p.battle.summons
        if p.bond.demon:
            yield p.bond.demon
    yield from game.enemies.values()
    yield from game.pickups.drops


class ChangingFloor:
    def __init__(self, kind, angle):
        self.kind = kind
        self.dx, self.dz = math.cos(angle), math.sin(angle)
        self.value = -28 if kind == "flood" else 0
        self.elapsed = self.strength = 0.
        self.washing = {}
        self.paths = None
        self.props = []
        self.growing = []
        if kind == "glacier":
            points = [(x, z) for x in (-7, 7) for z in (-16, -12, -8, 0, 8, 12, 16)]
            radius = 2.2
        elif kind == "grove":
            angles = [(12, i * math.pi / 3) for i in range(6)]
            angles += [(21, math.pi / 6 + i * math.tau / 3) for i in range(3)]
            points = [(r * math.cos(a), r * math.sin(a)) for r, a in angles]
            radius = 2.9
        else:
            return
        for i, (x, z) in enumerate(points):
            self.props.append(dict(id=f"{kind}_{i}", type=kind, x=x*self.dx - z*self.dz,
                                   z=x*self.dz + z*self.dx, radius=radius,
                                   blocksMovement=True, blocksSight=True))
        self.paths = LayoutPaths(kind, angle, self.props)
        # Clients receive the final radii once, then use the same growth
        # scalar as the server. No need to resend the static packet per tick.
        self.growing = [dict(p, radius=0., blocksMovement=False, blocksSight=False) for p in self.props]

    def project(self, actor, radius=27):
        """Project onto a capsule or a circular segment, including its two corners."""
        x, z = actor.x, actor.z
        if self.kind == "rift":
            center = max(-self.value, min(self.value, x))
            distance = math.hypot(x - center, z)
            if distance > radius:
                actor.x = center + (x - center) * radius / distance
                actor.z = z * radius / distance
            return
        # The current always carries a fighter to the dry side, even in a leap.
        distance = math.hypot(x, z)
        if distance > radius:
            x, z = x * radius / distance, z * radius / distance
        depth = x * self.dx + z * self.dz
        edge = self.value + .75
        if depth < edge:
            tangent = z * self.dx - x * self.dz
            half = math.sqrt(max(0., radius * radius - edge * edge))
            tangent = max(-half, min(half, tangent))
            x, z = edge * self.dx - tangent * self.dz, edge * self.dz + tangent * self.dx
            if hasattr(actor, "id") and depth < edge - .005:
                self.washing[actor.id] = self.elapsed + .32
        actor.x, actor.z = x, z

    def accepts(self, x, z, radius):
        if self.kind == "rift":
            return math.hypot(max(0, abs(x) - self.value), z) <= radius
        if self.kind == "flood" and x * self.dx + z * self.dz < self.value:
            return False
        return math.hypot(x, z) <= radius

    def advance(self, game, elapsed, strength, value):
        self.elapsed = elapsed
        old = self.value
        self.value = value
        if self.props:
            if self.strength < 1:
                for p, original in zip(self.growing, self.props):
                    p.update(radius=original["radius"] * strength, blocksSight=strength > .01,
                             blocksMovement=strength > .01)
                for actor in units(game):
                    game._push_out_of_map_objects_locked(actor)
            self.strength = strength
            return
        self.washing = {key: t for key, t in self.washing.items() if t > elapsed}
        for actor in units(game):
            # Each bank carries its occupants. Fighters on newly formed rock
            # can cross the seam without being pulled back to the old bank.
            if self.kind == "rift" and value > old and abs(actor.x) >= old:
                actor.x += math.copysign(value - old, actor.x)
            self.project(actor)

    def settle(self, game):
        # Also catch teleports, fears, pets, motion during casts and new drops.
        for actor in units(game):
            if self.props:
                if not hasattr(actor, "battle") and not hasattr(actor, "waypoint"):
                    game._push_out_of_map_objects_locked(actor)
            else:
                self.project(actor)
