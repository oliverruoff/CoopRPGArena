"""Multilevel terrain, sight and traversal of the procedural battleground.

The bake script is scripts/bake_emberfall_nav.py. Each one-unit column has
descending floor samples (centimetres), half-unit occupancy bits for sight
and two landmark distances. No mesh processing in the simulation loop.
"""
from functools import lru_cache
from heapq import heappop, heappush
import math
from pathlib import Path
import struct
import zlib

EMPTY = -32768
STEP = 125
DOWNHILL = 65535  # One-way hillside samples have no reversible landmark distance.


class Grid:
    def __init__(self):
        raw = memoryview(zlib.decompress(Path(__file__).with_name("game_data").joinpath("emberfall.nav").read_bytes()))
        self.left, self.south, self.width, self.depth, self.layers, self.stride = struct.unpack_from("<6h", raw)
        area = self.width * self.depth
        size = area * self.layers * 2
        end = 12 + size
        self.floor = raw[12:end].cast('h')
        self.solid = raw[end:end + area * self.stride]
        end += area * self.stride
        self.north_cost = raw[end:end + size].cast('H')
        self.south_cost = raw[end + size:].cast('H')
        self.row = self.width * self.layers
        self.offsets = (self.layers, -self.layers, self.row, -self.row)

    def column(self, x, z):
        x, z = round(x) - self.left, round(z) - self.south
        if not (0 <= x < self.width and 0 <= z < self.depth):
            return -1
        return (z * self.width + x) * self.layers

    def nearest(self, col, cm):
        if col < 0 or self.floor[col] == EMPTY:
            return -1
        while (col + 1) % self.layers and self.floor[col+1] != EMPTY and 2*cm < self.floor[col]+self.floor[col+1]:
            col += 1
        return col

    def node(self, actor):
        return self.nearest(self.column(actor.x, actor.z), actor.y * 100)

    def point(self, i):
        z, x = divmod(i // self.layers, self.width)
        return x + self.left, z + self.south

    def occluded(self, col, y):
        level = round(y * 2) + 40
        return col < 0 or not 0 <= level < self.stride*8 or bool(
            self.solid[col // self.layers * self.stride + (level >> 3)] & (1 << (level & 7)))

    def height(self, x, z, i):
        # Bilinear interpolation across a single floor, excluding cliff edges.
        cm = self.floor[i]
        total = weight = 0
        for ix in (math.floor(x), math.floor(x)+1):
            for iz in (math.floor(z), math.floor(z)+1):
                j = self.nearest(self.column(ix, iz), cm)
                # Blend the steep grass faces too, but keep distinct floors
                # separate at balcony edges and over the tunnel.
                if j < 0:
                    continue
                limit = 260 if self.north_cost[i] == DOWNHILL or self.north_cost[j] == DOWNHILL else 165
                if abs(self.floor[j] - cm) <= limit:
                    w = (1-abs(x-ix)) * (1-abs(z-iz))
                    total += w * self.floor[j]
                    weight += w
        return total / (100 * weight) if weight else cm / 100

    def step(self, i, col, allow_drop=False):
        cm = self.floor[i]
        j = self.nearest(col, cm)
        if j < 0:
            return -1
        delta = self.floor[j] - cm
        if self.north_cost[i] == DOWNHILL or self.north_cost[j] == DOWNHILL:
            if not allow_drop or delta > 0:
                return -1
        if abs(delta) <= STEP:
            return j
        if allow_drop and -3200 <= delta < -STEP:
            # Descend an open balcony, but never fall into a buried tunnel.
            # Start at the first voxel above the landing's step clearance.
            bottom = math.ceil(self.floor[j]/50 + 1.5)
            if not any(self.occluded(col, level/2) for level in range(bottom, (cm+135)//50+1)):
                return j
        return -1

    def downhill_step(self, i):
        # The bake retains only slopes with a strictly descending route out.
        return min((j for d in self.offsets if (j := self.step(i, i+d, True)) >= 0),
                   key=self.floor.__getitem__)


@lru_cache(maxsize=1)
def grid():
    return Grid()


def inside(x, z):
    g = grid()
    col = g.column(x, z)
    return col >= 0 and g.floor[col] != EMPTY


def downhill_only(x, z):
    g = grid()
    col = g.column(x, z)
    return col >= 0 and g.north_cost[col] == DOWNHILL


def surface(x, z, current_y):
    g = grid()
    i = g.nearest(g.column(x, z), current_y * 100)
    return g.height(x, z, i) if i >= 0 else current_y


def blocks(a, b):
    g = grid()
    dx, dz, dy = b.x-a.x, b.z-a.z, b.y-a.y
    samples = math.ceil(max(abs(dx), abs(dz), abs(dy)) * 2.5)
    for k in range(1, samples):
        t = k / samples
        if g.occluded(g.column(a.x + dx*t, a.z + dz*t), a.y + 1.35 + dy*t):
            return True
    return False


def resolve(player, dt, previous_x=None, previous_z=None):
    g = grid()
    x = player.x if previous_x is None else previous_x
    z = player.z if previous_z is None else previous_z
    i = g.nearest(g.column(x, z), player.y * 100)
    if i < 0:
        # Non-walking placements (summons, backsteps, spell landings).
        for r in range(1, 7):
            valid = [(dx*dx + dz*dz + (g.floor[j]/100-player.y)**2, j)
                     for dx in range(-r, r+1) for dz in range(-r, r+1)
                     if max(abs(dx), abs(dz)) == r
                     and (j := g.nearest(g.column(x+dx, z+dz), player.y*100)) >= 0]
            if valid:
                i = min(valid)[1]
                x, z = g.point(i)
                break
        else:
            return
    # Short substeps keep displacement spells inside walls and allow sliding
    # along the unblocked axis. Track the layer throughout the movement.
    steps = max(1, math.ceil(max(abs(player.x-x), abs(player.z-z)) * 2.4))
    dx, dz = (player.x-x)/steps, (player.z-z)/steps
    for _ in range(steps):
        if dx and (j := g.step(i, g.column(x+dx, z), True)) >= 0:
            x, i = x+dx, j
        if dz and (j := g.step(i, g.column(x, z+dz), True)) >= 0:
            z, i = z+dz, j
    player.x, player.z = x, z
    y = g.height(x, z, i)
    player.y = max(y, player.y-20*dt) if dt else y


# Players and bots use the same heightfield. Plan with reversible cardinal
# steps, then take the longest directly walkable segment through each bend.
@lru_cache(maxsize=16384)
def _neighbors(i):
    g = grid()
    col = i - i % g.layers
    return tuple(j for delta in g.offsets if (j := g.step(i, col+delta)) >= 0)


@lru_cache(maxsize=256)
def _path(start, end):
    """Weighted A* using the stand distances to distinguish floors at crossings."""
    g = grid()
    ex, ez = g.point(end)
    north, south = g.north_cost, g.south_cost
    en, es = north[end], south[end]
    parent = {start: None}
    cost = {start: 0}
    queue = [(0, 0, start)]
    while queue:
        _, total, i = heappop(queue)
        if i == end:
            path = []
            while i is not None:
                path.append(i)
                i = parent[i]
            return tuple(reversed(path))
        if total != cost[i]:
            continue
        adjacent = _neighbors(i)
        for j in adjacent:
            new = total + 4 + 2*(4-len(adjacent))
            if new >= cost.get(j, math.inf):
                continue
            x, z = g.point(j)
            dx, dz = x-ex, z-ez
            distance = max(abs(north[j]-en), abs(south[j]-es), 4*(abs(dx)+abs(dz)))
            # Bias ties toward a straight approach through open ground.
            priority = new + 1.24*distance + .15*math.hypot(dx, dz)
            heappush(queue, (priority, new, j))
            cost[j], parent[j] = new, i
    return ()


def _walkable(g, actor, start, end):
    x, z = actor.x, actor.z
    ex, ez = g.point(end)
    steps = max(1, math.ceil(max(abs(ex-x), abs(ez-z))*2))
    dx, dz = (ex-x)/steps, (ez-z)/steps
    i = start
    col = start - start % g.layers
    ix, iz = round(x), round(z)
    for _ in range(steps):
        x, z = x+dx, z+dz
        nx, nz = round(x), round(z)
        if ix == nx and iz == nz:
            continue
        u, v = (nx-ix) * g.layers, (nz-iz) * g.row
        # Both endpoints lie on the walk grid. Traversal can use column
        # offsets directly. Check both crossing orders at diagonal corners.
        if u and v:
            horizontal = g.step(i, col+u)
            vertical = g.step(i, col+v)
            if horizontal < 0 or vertical < 0:
                return False
            if g.step(vertical, col+u+v) < 0:
                return False
            i = horizontal
        col += u+v
        i = g.step(i, col)
        if i < 0:
            return False
        ix, iz = nx, nz
    return i == end


def direction(routes, actor, goal):
    """A short lookahead also lets escorts track a moving carrier smoothly."""
    g = grid()
    i, end = g.node(actor), g.node(goal)
    if i < 0 or end < 0:
        return goal.x-actor.x, goal.z-actor.z
    # A knockback can put a bot on a steep face. Steer it downhill until
    # back on the route graph, and meet a descending target at its foot.
    if g.north_cost[i] == DOWNHILL:
        x, z = g.point(g.downhill_step(i))
        return x-actor.x, z-actor.z
    while g.north_cost[end] == DOWNHILL:
        end = g.downhill_step(end)
    if abs(goal.x-actor.x)+abs(goal.z-actor.z) < 21 and _walkable(g, actor, i, end):
        return goal.x-actor.x, goal.z-actor.z
    route, k = routes.get(actor.id, ((), 0))
    if route:
        gx, gz = g.point(route[-1])
        drift = abs(gx-goal.x)+abs(gz-goal.z)+abs(g.floor[route[-1]]/100-goal.y)
        if drift > min(18, (len(route)-k)*.22):
            route = ()
    for _ in range(2):
        if not route:
            route, k = _path(i, end), 0
        # Continue from the closest sample passed since the previous steer.
        if route:
            k = min(range(k, min(k+17, len(route))), key=lambda n: (
                (g.point(route[n])[0]-actor.x)**2 + (g.point(route[n])[1]-actor.z)**2
                + (g.floor[route[n]]/100-actor.y)**2))
        # Try the longest visible shortcut first. Replan on knockback, or
        # if a bad corner made a previously planned segment unreachable.
        for n in range(min(len(route)-1, k+14), k, -1):
            if route[n] == i:
                break
            if _walkable(g, actor, i, route[n]):
                x, z = g.point(route[n])
                routes[actor.id] = route, k
                return x-actor.x, z-actor.z
        route = ()
    return goal.x-actor.x, goal.z-actor.z
