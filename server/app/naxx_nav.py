"""Spatial index for the necropolis. Shared, immutable across expeditions."""
from collections import defaultdict
import math

from .dungeon_nav import CELL, Mesh, cells
from .game import load_json

DATA = load_json("naxx.json")
FLOORS = DATA["floors"]
HALLS = {h["room"]: h for floor in FLOORS for h in floor["halls"] if h["room"] > 0}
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
