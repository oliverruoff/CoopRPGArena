"""Navigation with actual growing props and combatant movement."""
import math
from types import SimpleNamespace

import pytest

from app import dark_classes, tactics
from app.game import Game


def layout(number):
    game = Game()
    player = game.add_player_locked()
    player.class_id = "warlock"
    game._start_match_locked()
    game.enemies.clear()
    game._start_wave_locked(number)
    floor = game.wave_event.floor
    floor.advance(game, 3, 1, 0)
    return game, player, floor


def world(floor, x, z):
    return x * floor.dx - z * floor.dz, x * floor.dz + z * floor.dx


def assert_clear(game, actor):
    for obj in game.map_objects:
        assert math.hypot(actor.x-obj["x"], actor.z-obj["z"]) >= obj["radius"] + .55 - 1e-5


@pytest.mark.parametrize("wave", [17, 37, 57])
def test_ice_wall_opens_two_walkable_lanes_at_each_rotation(wave):
    game, actor, floor = layout(wave)
    for z in (-4, 4):
        actor.x, actor.z = world(floor, -23, z)
        assert floor.paths.direction(actor, *world(floor, 23, z)) is None
    # Moving lengthways in the middle lane should never introduce a detour.
    actor.x, actor.z = world(floor, 0, -25)
    assert floor.paths.direction(actor, *world(floor, 0, 25)) is None


@pytest.mark.parametrize("wave", [17, 18, 37, 38])
@pytest.mark.parametrize("step", [.22, 1.35])
def test_chase_round_multiple_obstacles_reaches_target_without_collision(wave, step):
    game, player, floor = layout(wave)
    actor = next(iter(game.enemies.values()))
    z = -11.9 if floor.kind == "glacier" else 0
    actor.x, actor.z = world(floor, -21, z)
    player.x, player.z = world(floor, 21, z)
    assert game._line_of_sight_blocked_locked(actor.x, actor.z, player.x, player.z)
    for _ in range(math.ceil(68 / step)):
        dx, dz = game._approach_direction(actor, player.x, player.z)
        assert math.hypot(dx, dz) == pytest.approx(1)
        actor.x += dx * step
        actor.z += dz * step
        assert_clear(game, actor)
        assert math.hypot(actor.x, actor.z) <= 27
        if game._distance(actor, player) < 1.45:
            break
    assert game._distance(actor, player) < 1.45
    assert not game._line_of_sight_blocked_locked(actor.x, actor.z, player.x, player.z)


@pytest.mark.parametrize("wave", [17, 18])
def test_demon_and_summon_follow_owner_across_obstructed_layout(wave):
    game, owner, floor = layout(wave)
    game.enemies.clear()
    owner.facing = 0
    z = 12 if floor.kind == "glacier" else 0
    owner.x, owner.z = world(floor, -20, z)
    tactics.summon(game, owner, "hunter_call_wolf", 0, False)
    wolf = owner.battle.summons[0]
    owner.bond.pet = "imp"
    owner.bond.demon = imp = dark_classes.Demon(owner.x, owner.z, 0, 0)
    owner.x, owner.z = world(floor, 20, z)
    for i in range(220):
        dark_classes.tick_demon(game, owner, i*.05, False)
        tactics.tick_summons(game, owner, i*.05, .05, False)
        assert_clear(game, wolf)
        assert_clear(game, imp)
    for actor in (wolf, imp):
        assert game._distance(actor, owner) < 2.2
        assert not game._line_of_sight_blocked_locked(actor.x, actor.z, owner.x, owner.z)


def test_tangent_route_needs_no_detour():
    _, actor, floor = layout(18)
    actor.x, actor.z = world(floor, 4, 3.45)
    assert floor.paths.direction(actor, *world(floor, 17, 3.45)) is None


def test_companion_brakes_at_reachable_edge_of_obstructed_formation():
    game, _, floor = layout(18)
    tree = floor.props[0]
    actor = SimpleNamespace(x=0, z=0)
    target = world(floor, 10, 0)
    for _ in range(40):
        distance, heading = dark_classes.companion_course(game, actor, *target, False)
        dark_classes.displace(game, actor, heading, min(.4, distance), False)
        assert_clear(game, actor)
    assert distance == pytest.approx(0)
    assert math.hypot(actor.x-tree["x"], actor.z-tree["z"]) == pytest.approx(tree["radius"] + .55)
