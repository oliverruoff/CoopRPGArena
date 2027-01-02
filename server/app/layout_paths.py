"""Steering around the ice walls and tree trunks in Endless Waves."""
from heapq import heappop, heappush
from math import cos, dist, hypot, inf, pi, sin, tau


class LayoutPaths:
    def __init__(self, kind, angle, objects):
        # The corners of a circumscribed polygon give its edges room for the
        # actor's footprint and a little extra turning space between ticks.
        count = 6 if kind == "glacier" else 8
        self.circles = [(o["x"], o["z"], o["radius"] + .55) for o in objects if o["blocksMovement"]]
        self.points = []
        self.edges = []
        self.costs = {}
        for x, z, radius in self.circles:
            extent = (radius + .25) / cos(pi / count)
            for i in range(count):
                a = angle + (i + .5) * tau / count
                point = x + extent * cos(a), z + extent * sin(a)
                if self._inside(point):
                    continue  # Two neighbouring columns can form a single wall.
                edges = []
                for j, other in enumerate(self.points):
                    if self._clear(point, other):
                        length = dist(point, other)
                        edges.append((j, length))
                        self.edges[j].append((len(self.points), length))
                self.points.append(point)
                self.edges.append(edges)

    def _inside(self, point):
        x, z = point
        for cx, cz, r in self.circles:
            if (x-cx)**2 + (z-cz)**2 < r*r - 1e-6:
                return True
        return False

    def _clear(self, start, end):
        # Both endpoints are walkable. Test whether the interior of this
        # segment passes through a clearance disc, allowing exact tangents.
        x, z = start
        dx, dz = end[0] - x, end[1] - z
        length = dx*dx + dz*dz
        for cx, cz, r in self.circles:
            u, v = cx - x, cz - z
            if 0 < u*dx + v*dz < length and (u*dz - v*dx)**2 < length * (r*r - 1e-6):
                return False
        return True

    def _distances(self, target):
        # Solve backwards once for the pack chasing the same target. Cache
        # only a few positions so a moving target cannot grow this unbounded.
        if target in self.costs:
            return self.costs[target]
        costs, queue = [inf] * len(self.points), []
        for i, point in enumerate(self.points):
            if self._clear(target, point):
                costs[i] = dist(point, target)
                heappush(queue, (costs[i], i))
        while queue:
            cost, i = heappop(queue)
            if cost > costs[i]:
                continue
            for j, length in self.edges[i]:
                if cost + length < costs[j]:
                    costs[j] = cost + length
                    heappush(queue, (costs[j], j))
        if len(self.costs) >= 32:
            self.costs.clear()
        self.costs[target] = costs
        return costs

    def destination(self, x, z):
        # A pet's formation offset or a patrol point can be in a trunk. Use
        # its nearest edge, or a free corner for overlapping ice columns.
        for cx, cz, r in self.circles:
            dx, dz = x - cx, z - cz
            if dx*dx + dz*dz >= r*r - 1e-6:
                continue
            d = hypot(dx, dz)
            if d > .001:
                edge = cx + r*dx/d, cz + r*dz/d
                if not self._inside(edge):
                    return edge
            return min(self.points, key=lambda p: dist((x, z), p))
        return x, z

    def direction(self, actor, x, z):
        if not self.points:
            return None
        origin = actor.x, actor.z
        target = self.destination(x, z)
        if self._inside(origin):
            # A freshly expanded wall may still be separating two bodies.
            waypoint = min(self.points, key=lambda p: dist(origin, p))
        elif self._clear(origin, target):
            if target == (x, z):
                return None
            waypoint = target
        else:
            best, waypoint = inf, None
            for point, tail in zip(self.points, self._distances(target)):
                length = dist(origin, point)
                if length + tail < best and length > .01 and self._clear(origin, point):
                    best, waypoint = length + tail, point
            if waypoint is None:
                return None
        dx, dz = waypoint[0] - actor.x, waypoint[1] - actor.z
        length = hypot(dx, dz)
        return (dx / length, dz / length) if length > .01 else None
