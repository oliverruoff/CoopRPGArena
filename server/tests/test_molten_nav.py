"""Exercise the shipped Molten Core floor with the runtime navigation mesh."""
import math
from itertools import chain, pairwise

import pytest

from app.dungeon_nav import edges, side
from app.molten_guards import ANNIHILATOR, ANCIENT, COMPANIONS, GIANT, HOUND, IMP, SURGER
from app.molten_population import CIRCUITS, DATA, FLOORS, HALLS, MESH, PACK, PATROLS, POSTS, START, STATIONS
from app.raid_data import CHAMBERS, GEDDON, SHAZZRAH


def walk(start, end):
    """Follow actual steering around corners and check each step against the walls."""
    pos = start
    for _ in range(6000):
        if math.dist(pos, end) < .7:
            return
        goal = MESH.toward(pos, end)
        scale = .48 / max(.48, math.dist(pos, goal))
        new = MESH.clamp(tuple(x + (y-x)*scale for x, y in zip(pos, goal)))
        assert not MESH.blocked(pos, new), (pos, new)
        assert .00001 < math.dist(pos, new) < .8, (pos, goal, new)
        pos = new
    pytest.fail(f"Route from {start} to {end} stalled at {pos}")


@pytest.mark.parametrize("room", range(1, len(CHAMBERS)+1))
def test_walk_to_each_boss_including_the_return_to_the_caldera(room):
    start = HALLS[room-1]["spawn"] if room > 1 else START
    walk(start, HALLS[room]["spawn"])


def test_entry_bridges_and_boss_halls_are_connected():
    floor = FLOORS[0]
    walk(floor["entry"], START)
    assert floor["bridges"]
    for a, b, width in floor["bridges"]:
        assert width > 0 and not MESH.blocked(a, b)
        walk(a, b)
    # A straight line between the two wings must not bypass the lava.
    assert MESH.blocked(HALLS[2]["spawn"], HALLS[3]["spawn"])
    origin = MESH.locate(START)
    for hall in HALLS.values():
        assert MESH.route(origin, MESH.locate(hall["spawn"]))


def test_spawns_and_patrol_waypoints_are_on_the_walkable_floor():
    def contains(face, point):
        signs = [side(a, b, point) for a, b in edges(face)]
        return min(signs) >= 0 or max(signs) <= 0

    points = chain((START,), (post[1:] for post in POSTS),
                   (hall["spawn"] for hall in HALLS.values()),
                   *STATIONS.values(), *PATROLS.values(), *CIRCUITS.values())
    for point in points:
        # locate() can return a nearby triangle even for a point in lava.
        assert any(contains(face, point) for face in FLOORS[0]["triangles"]), point
        assert MESH.locate(point) is not None, point
        assert math.dist(MESH.clamp(point), point) < .01, point
    for units in COMPANIONS.values():
        for kind in set(units):
            assert len(STATIONS[kind]) >= units.count(kind)


def test_patrol_ownership_and_linked_packs():
    assert {GEDDON, SHAZZRAH} <= CIRCUITS.keys()
    assert len(set(DATA["routes"].values())) == len(DATA["routes"])
    assert len(DATA["routes"]) + len(CIRCUITS) == len(DATA["patrols"])
    for index, route in DATA["routes"].items():
        assert POSTS[int(index)][0] == DATA["patrols"][route][0]
    for group in DATA["groups"]:
        assert len(set(group)) == len(group)
        assert all(0 <= i < len(POSTS) and PACK[i] == tuple(group) for i in group)
    for index, (kind, _, _) in enumerate(POSTS):
        if f"mc_{kind}" in (HOUND, IMP):
            assert len(PACK[index]) > 1
            assert all(POSTS[i][0] == kind for i in PACK[index])


def test_bridge_and_junction_sweeps_extend_existing_routes_without_moving_bosses():
    def distance(path):
        return sum(math.dist(a, b) for a, b in pairwise([*path, path[0]]))

    original = {int(i): DATA["patrols"][route][1] for i, route in DATA["routes"].items()}
    assert original.keys() <= PATROLS.keys()
    for kind in (ANCIENT, SURGER):
        longer = [i for i, path in original.items() if f"mc_{POSTS[i][0]}" == kind
                  and distance(PATROLS[i]) > distance(path) + 60]
        assert len(longer) >= 3
    for kind, path in DATA["patrols"]:
        if f"mc_{kind}" in CIRCUITS:
            assert CIRCUITS[f"mc_{kind}"] == path
    added = PATROLS.keys() - original.keys()
    assert {f"mc_{POSTS[i][0]}" for i in added} >= {GIANT, ANNIHILATOR}
    for i in added:
        assert distance(PATROLS[i]) > 75
        assert all(math.dist(p, START) > 40 for p in PATROLS[i])
        if i in PACK:
            assert set(PACK[i]) <= added
            for other in PACK[i]:
                spacing = math.dist(POSTS[i][1:], POSTS[other][1:])
                for a, b in zip(PATROLS[i], PATROLS[other], strict=True):
                    assert math.dist(a, b) == pytest.approx(spacing)


def test_every_patrol_can_reach_its_route_and_complete_a_full_lap():
    spawns = {room.boss: HALLS[i]["spawn"] for i, room in enumerate(CHAMBERS, 1)}
    for key, path in chain(PATROLS.items(), CIRCUITS.items()):
        start = spawns[key] if key in spawns else POSTS[key][1:]
        assert len(path) >= 2
        for a, b in pairwise([start, *path, path[0]]):
            walk(a, b)
