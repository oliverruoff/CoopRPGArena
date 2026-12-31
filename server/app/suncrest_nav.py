"""Suncrest's authoritative heightfield, bridge decks and ground navigation.

The render mesh and movement grid use the same height samples and footprints.
Route searches use 4 m strides, with 2 m midpoint checks and exact collision
checks when steering, so roads and bridges are faster than fording the lake.
"""
from array import array
from functools import cache, lru_cache
from heapq import heappop, heappush
import json
import math
from pathlib import Path
import sys

DATA = Path(__file__).with_name("game_data")
N = 481
EDGE = 480
RIM = 88
DEEP_WATER = -.8
SWIM_FLOOR = -1.15
CLEARANCE = .32
GRADE = 1.0


@cache
def layout():
    return json.loads((DATA / "suncrest.json").read_text())


@cache
def field():
    samples = array("h", (DATA / "suncrest.bin").read_bytes())
    if sys.byteorder != "little":
        samples.byteswap()
    if len(samples) != N*N:
        raise ValueError("Invalid Suncrest heightfield size")
    return samples


def terrain(x, z):
    if not (-EDGE <= x < EDGE and -EDGE <= z < EDGE):
        return RIM
    u, v = (x + EDGE) * .5, (z + EDGE) * .5
    i, j = int(u), int(v)
    u, v = u-i, v-j
    k = i + j*N
    h = field()
    return ((1-v)*((1-u)*h[k] + u*h[k+1]) + v*((1-u)*h[k+N] + u*h[k+N+1]))*.01


@cache
def boxes():
    # Keep LOS and movement work local even when scenery density increases.
    buckets = {}
    for x, z, width, depth, height in layout()["boxes"]:
        w, d = width*.5 + CLEARANCE, depth*.5 + CLEARANCE
        wall = (x-w, x+w, z-d, z+d, terrain(x, z)+height)
        for i in range(math.floor((x-w)/16), math.floor((x+w)/16)+1):
            for j in range(math.floor((z-d)/16), math.floor((z+d)/16)+1):
                buckets.setdefault((i, j), []).append(wall)
    return buckets


def wall(x, z, y=-math.inf):
    for left, right, bottom, top, ceiling in boxes().get((math.floor(x/16), math.floor(z/16)), ()):
        if left <= x <= right and bottom <= z <= top and y <= ceiling:
            return True
    return False


def deck(x, z):
    for cx, cz, w, d, y in layout()["bridges"]:
        if abs(x-cx) <= w*.5 and abs(z-cz) <= d*.5:
            return y


def surface(x, z, current_y):
    bridge = deck(x, z)
    if bridge is not None and current_y >= bridge-1.6:
        return bridge
    return max(terrain(x, z), SWIM_FLOOR)


def inside(x, z):
    return terrain(x, z) < RIM and not wall(x, z)


def downhill_only(x, z):
    y = terrain(x, z)
    return any(y - terrain(x+dx, z+dz) > 2*GRADE for dx, dz in ((2, 0), (-2, 0), (0, 2), (0, -2)))


@lru_cache(maxsize=16384)
def _ceiling(i, j):
    """Conservative maximum blocker height in a 4 m cell of the static map."""
    x, z = i*4, j*4
    if not (-EDGE <= x < EDGE and -EDGE <= z < EDGE):
        return math.inf
    k = (j*2+240)*N+i*2+240
    heights = field()
    # Bilinear interpolation cannot exceed the highest of these nine samples.
    top = max(max(heights[p:p+3]) for p in (k, k+N, k+2*N)) * .01
    for left, right, bottom, upper, y in boxes().get((i//4, j//4), ()):
        if x <= right and x+4 >= left and z <= upper and z+4 >= bottom:
            top = max(top, y)
    for cx, cz, width, depth, y in layout()["bridges"]:
        if abs(cx-x-2) <= width/2+2 and abs(cz-z-2) <= depth/2+2:
            top = max(top, y)
    return top


def blocks(a, b):
    # A moving endpoint invalidates its own entry. Reuse reverse rays and
    # repeated targeting/visibility checks at exactly the same coordinates.
    start, end = (a.x, a.z, a.y), (b.x, b.z, b.y)
    return _blocked(start, end) if start <= end else _blocked(end, start)


@lru_cache(maxsize=2048)
def _blocked(start, end):
    ax, az, ay = start
    dx, dz, dy = end[0]-ax, end[1]-az, end[2]-ay
    samples = math.ceil(max(abs(dx), abs(dz), abs(dy)) * 1.25)
    for k in range(1, samples):
        t = k/samples
        x, z, y = ax+dx*t, az+dz*t, ay+dy*t+1.35
        if y > _ceiling(math.floor(x*.25), math.floor(z*.25)):
            continue
        if terrain(x, z) > y or wall(x, z, y):
            return True
        bridge = deck(x, z)
        if bridge is not None and bridge-1 <= y <= bridge:
            return True
    return False


def resolve(player, dt, previous_x=None, previous_z=None):
    x = player.x if previous_x is None else previous_x
    z = player.z if previous_z is None else previous_z
    y = surface(x, z, player.y)
    # Subdivide charges and knockbacks as well as running. Slide along a
    # blocked face but never use airtime to gain height on a cliff.
    if player.x != x or player.z != z:
        steps = math.ceil(max(abs(player.x-x), abs(player.z-z)) * 2)
        dx, dz = (player.x-x)/steps, (player.z-z)/steps
        climb = math.hypot(dx, dz) * GRADE + 1e-6
        for _ in range(steps):
            for u, v, limit in ((dx, dz, climb), (dx, 0, abs(dx)*GRADE), (0, dz, abs(dz)*GRADE)):
                if not (u or v):
                    continue
                floor = surface(x+u, z+v, y)
                # A swimmer can scramble up the short, steep lip of a bank.
                if y < 4 and floor <= 4.5:
                    limit *= 2.5
                if floor < RIM and floor-y <= limit and not wall(x+u, z+v):
                    x, z, y = x+u, z+v, floor
                    break
    player.x, player.z = x, z
    player.y = max(y, player.y-20*dt) if dt else y
    if player.y < DEEP_WATER and getattr(player, "mounted", False) and not getattr(player, "jump", None):
        player.mount_health = 0


def _index(x, z):
    return (round(z/4)*2+240)*N + round(x/4)*2+240


def _position(index):
    j, i = divmod(index, N)
    return i*2-EDGE, j*2-EDGE


@cache
def prepare_routes():
    """Centimetres and travel cost per 2 m sample. Zero cost means blocked."""
    h = array("h", field())
    cost = bytearray([13]) * (N*N)
    for path in layout()["roads"]:
        for (x1, z1), (x2, z2) in zip(path, path[1:]):
            length = math.ceil(math.hypot(x1-x2, z1-z2))
            for k in range(length+1):
                i = _index(x1+(x2-x1)*k/length, z1+(z2-z1)*k/length)
                for delta in (0, -2, 2, -2*N, 2*N):
                    cost[i+delta] = 10
    for cx, cz, width, depth, y in layout()["bridges"]:
        for z in range(math.ceil((cz-depth/2)/2), math.floor((cz+depth/2)/2)+1):
            # A horse approaches each bridge from its end. Entering the
            # deck sideways from a bank leads underneath the crossing.
            for x in range(math.floor((cx-width/2)/2)-2, math.ceil((cx+width/2)/2)+3):
                i = (z+240)*N+x+240
                if abs(x*2-cx) <= width/2:
                    h[i] = round(y*100)
                elif abs(z*2-cz) < depth/2-2:
                    cost[i] = 45
    for i, y in enumerate(h):
        if y >= RIM*100:
            cost[i] = 0
        elif y < 0:
            h[i] = max(round(SWIM_FLOOR*100), y)
            cost[i] = 45
    # Invalid edge samples cannot be expanded by a 4 m stride.
    cost[:2*N] = cost[-2*N:] = bytes(2*N)
    for row in range(N):
        cost[row*N:row*N+2] = cost[(row+1)*N-2:(row+1)*N] = bytes(2)
    for x, z, w, d, _ in layout()["boxes"]:
        for j in range(math.ceil((z-d/2-1.4)/2), math.floor((z+d/2+1.4)/2)+1):
            for i in range(math.ceil((x-w/2-1.4)/2), math.floor((x+w/2+1.4)/2)+1):
                cost[(j+240)*N+i+240] = 0
    return h, cost


def _nearest(actor):
    cost = prepare_routes()[1]
    i = _index(actor.x, actor.z)
    if 0 <= i < N*N and cost[i]:
        return i
    for r in range(1, 6):
        valid = [j for x in range(-r, r+1) for z in range(-r, r+1)
                 if max(abs(x), abs(z)) == r and 0 <= (j := i+2*x+2*z*N) < N*N and cost[j]]
        if valid:
            return min(valid, key=lambda j: math.dist(_position(j), (actor.x, actor.z)))
    return None


@lru_cache(maxsize=16384)
def _neighbors(i):
    h, cost = prepare_routes()
    result = []
    for dx, dz in ((0, 1), (0, -1), (1, 0), (-1, 0), (-1, -1), (1, -1), (-1, 1), (1, 1)):
        diagonal = dx and dz
        k = i + dx + dz*N
        j = i + 2*(dx + dz*N)
        if not (cost[k] and cost[j]):
            continue
        if diagonal and not (cost[i+2*dx] and cost[i+2*dz*N]):
            continue
        limit = 400 if max(h[k], h[j], h[i]) <= 400 else 238 if diagonal else 170
        if max(abs(h[j]-h[k]), abs(h[k]-h[i])) > limit:
            continue
        result.append((j, (14 if diagonal else 10)*cost[j]))
    return tuple(result)


@lru_cache(maxsize=512)
def _path(start, end):
    """Weighted A* favors roads and lands on the deck instead of in the water."""
    if start is None or end is None:
        return ()
    ex, ez = _position(end)
    queue = [(0, 0, start)]
    parent, cost = {start: None}, {start: 0}
    while queue and len(cost) < 12000:
        _, total, i = heappop(queue)
        if i == end:
            path = []
            while i is not None:
                path.append(_position(i))
                i = parent[i]
            return tuple(reversed(path))
        if total != cost[i]:
            continue
        for j, travel in _neighbors(i):
            step = total + travel
            if step >= cost.get(j, math.inf):
                continue
            x, z = _position(j)
            priority = step + 30*math.hypot(ex-x, ez-z)
            heappush(queue, (priority, step, j))
            cost[j], parent[j] = step, i
    return ()


def _clear(actor, x, z):
    steps = max(1, math.ceil(math.hypot(x-actor.x, z-actor.z)))
    dx, dz = (x-actor.x)/steps, (z-actor.z)/steps
    climb = .96*math.hypot(dx, dz)
    y = actor.y
    dry = y >= 0 and (deck(x, z) is not None or terrain(x, z) >= 0)
    for i in range(1, steps+1):
        u, v = actor.x+dx*i, actor.z+dz*i
        floor = surface(u, v, y)
        limit = climb * 2.5 if y < 4 and floor <= 4.5 else climb
        if floor >= RIM or floor-y > limit or (dry and floor < 0) or wall(u, v):
            return False
        y = floor
    return True


def direction(routes, actor, goal):
    if math.hypot(goal.x-actor.x, goal.z-actor.z) < 22 and _clear(actor, goal.x, goal.z):
        return goal.x-actor.x, goal.z-actor.z
    path, k = routes.get(actor.id, ((), 0))
    if path and math.dist(path[-1], (goal.x, goal.z)) > 6:
        path = ()
    for _ in range(2):
        if not path:
            path, k = _path(_nearest(actor), _nearest(goal)), 0
        if not path:
            break
        pos = (actor.x, actor.z)
        k = min(range(k, min(k+8, len(path))), key=lambda i: math.dist(path[i], pos))
        lookahead = min(k+5, len(path)-1)
        # Preserve the entry waypoint. Smoothing this turn cuts the corner,
        # dropping riders under the deck and into the current.
        for cx, cz, width, depth, y in layout()["bridges"]:
            x, z = path[lookahead]
            if (abs(x-cx) < width/2 and abs(z-cz) <= depth/2 and
                    abs(actor.x-cx) > width/2 - 1 and actor.y >= y-1):
                entrance = cz + math.copysign(depth/2, actor.z-cz)
                if _clear(actor, cx, entrance):
                    routes[actor.id] = path, k
                    return cx-actor.x, entrance-actor.z
        for i in range(lookahead, k-1, -1):
            x, z = path[i]
            if math.dist(pos, path[i]) > 1 and _clear(actor, x, z):
                routes[actor.id] = path, k
                return x-actor.x, z-actor.z
        path = ()
    return goal.x-actor.x, goal.z-actor.z
