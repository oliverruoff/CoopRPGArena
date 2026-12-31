"""Spatial index for the necropolis. Shared, immutable across expeditions."""
from collections import defaultdict
from functools import lru_cache
import heapq
import math

from .game import load_json

DATA = load_json("naxx.json")
FLOORS = DATA["floors"]
HALLS = {h["room"]: h for floor in FLOORS for h in floor["halls"] if h["room"] > 0}
CELL = 24


def cells(x, z, end_x, end_z, pad=0):
    for i in range(math.floor((min(x, end_x)-pad)/CELL), math.floor((max(x, end_x)+pad)/CELL)+1):
        for j in range(math.floor((min(z, end_z)-pad)/CELL), math.floor((max(z, end_z)+pad)/CELL)+1):
            yield i, j


def side(a, b, p):
    return (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])


def project(a, b, p):
    dx, dz = b[0]-a[0], b[1]-a[1]
    t = max(0., min(1., ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / (dx*dx + dz*dz)))
    return a[0]+t*dx, a[1]+t*dz


def edges(points):
    return zip(points, points[1:] + points[:1])


class Mesh:
    def __init__(self, floor, nav):
        self.walls = defaultdict(list)
        self.faces = defaultdict(list)
        self.centres = []
        self.links = defaultdict(dict)
        portals = {}
        for ring in floor["rings"]:
            for a, b in edges(ring):
                for key in cells(*a, *b, 1):
                    self.walls[key].append((a, b))
        for i, face in enumerate(nav):
            xs, zs = zip(*face)
            self.centres.append((sum(xs)/3, sum(zs)/3))
            for key in cells(min(xs), min(zs), max(xs), max(zs), 4):
                self.faces[key].append((i, face))
            for a, b in edges(face):
                edge = tuple(sorted((tuple(a), tuple(b))))
                if edge in portals:
                    j = portals[edge]
                    self.links[i][j] = self.links[j][i] = ((a[0]+b[0])/2, (a[1]+b[1])/2)
                portals[edge] = i

    def blocked(self, p, q):
        if p == q:
            return False
        for key in cells(*p, *q):
            for a, b in self.walls.get(key, ()):
                if side(p, q, a)*side(p, q, b) <= 0 and side(a, b, p)*side(a, b, q) <= 0:
                    return True
        return False

    def clamp(self, p):
        # The rings are oriented with the walkable side to the left. At a
        # reflex corner slide along the closest edge, never across the void.
        walls = self.walls.get((math.floor(p[0]/CELL), math.floor(p[1]/CELL)), ())
        for _ in range(3):
            nearest = math.inf
            for a, b in walls:
                foot = project(a, b, p)
                d = math.dist(p, foot)
                if d < nearest or (d == nearest and side(a, b, p) > 0):
                    nearest, edge, contact = d, (a, b), foot
            if nearest > 9:
                break
            a, b = edge
            inside = side(a, b, p) >= 0
            if inside and nearest >= .54:
                break
            if inside and nearest > .001:
                dx, dz = (p[0]-contact[0])/nearest, (p[1]-contact[1])/nearest
            else:
                length = math.dist(a, b)
                dx, dz = (a[1]-b[1])/length, (b[0]-a[0])/length
            p = contact[0]+dx*.55, contact[1]+dz*.55
        return p

    def locate(self, point):
        result, distance = None, math.inf
        for i, face in self.faces.get((math.floor(point[0]/CELL), math.floor(point[1]/CELL)), ()):
            signs = [side(a, b, point) for a, b in edges(face)]
            if max(signs) <= 0 or min(signs) >= 0:
                return i
            for a, b in edges(face):
                d = math.dist(point, project(a, b, point))
                if d < distance:
                    result, distance = i, d
        return result

    @lru_cache(maxsize=2048)
    def route(self, start, end):
        """A* on triangle portals. The cache contains no player positions."""
        if start is None or end is None or start == end:
            return ()
        prev, costs = {}, {start: 0}
        queue = [(0, start)]
        while queue:
            _, i = heapq.heappop(queue)
            if i == end:
                path = []
                while i != start:
                    path.append(self.links[prev[i]][i])
                    i = prev[i]
                return tuple(reversed(path))
            for j in self.links[i]:
                cost = costs[i] + math.dist(self.centres[i], self.centres[j])
                if cost < costs.get(j, math.inf):
                    costs[j], prev[j] = cost, i
                    heapq.heappush(queue, (cost + math.dist(self.centres[j], self.centres[end]), j))
        return ()

    def toward(self, p, q):
        if not self.blocked(p, q):
            return q
        path = self.route(self.locate(p), self.locate(q))
        # Skip portals on straight runs, aim well inside the next bend.
        goal = path[0] if path else q
        for waypoint in path[1:]:
            if self.blocked(p, waypoint):
                break
            goal = waypoint
        return goal


MESHES = tuple(Mesh(floor, nav) for floor, nav in zip(FLOORS, DATA["nav"]))
POSTS = DATA["posts"]
NEAR = defaultdict(list)
for index, (_, x, z) in enumerate(POSTS):
    NEAR[math.floor(x/CELL), math.floor(z/CELL)].append(index)


def _flock_weight(x, z):
    count = sum(math.dist((x, z), POSTS[j][1:]) < 12
                for cell in cells(x, z, x, z, 12) for j in NEAR.get(cell, ()))
    return min(1., (3 / count)**.7)


WEIGHTS = [_flock_weight(x, z) for _, x, z in POSTS]

# Assign a route to the closest matching patrol start, once. Some alternate
# occupants share a route. The three streams of Living Poison are scripted.
PATROLS, BOSS_PATHS, POISON = {}, {}, []
circuits = set()
for unit, path in DATA["patrols"]:
    if unit == 16027:
        POISON.append(path)
    elif unit in (16028, 15931, 16061):
        BOSS_PATHS[unit] = path
    else:
        # Alternate sludge belchers and bile retchers share the same circuit.
        circuit = (16018 if unit == 16029 else unit, tuple(map(tuple, path)))
        if circuit in circuits:
            continue
        circuits.add(circuit)
        matches = (i for i, (kind, x, z) in enumerate(POSTS) if i not in PATROLS and
                   (kind == unit or {kind, unit} == {16018, 16029}))
        distance, index, step = min(((math.dist(POSTS[i][1:], q), i, j)
                                     for i in matches for j, q in enumerate(path)), default=(math.inf, 0, 0))
        if distance <= 36:
            PATROLS.setdefault(index, path[step:] + path[:step])
