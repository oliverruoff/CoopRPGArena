import math
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from app import bots, pvp_game, emberfall
from app import emberfall_nav as nav


def match(blue, red):
    game = pvp_game.PvPGame()
    game.mode = "battleground"
    people = [game._add_bot_locked(side, hero, None, True)
              for side, roster in (("blue", blue), ("red", red)) for hero in roster]
    people[0].is_bot = False
    game._start_match_locked()
    assert game.match_state == "running"
    game.gates_open_at = 100
    return game, people


@pytest.mark.parametrize("z,low,high", [(230, 42.65, 55.65), (-220, 35.9, 48.9)])
def test_tunnel_and_upper_path_are_separate_layers(z, low, high):
    floor = emberfall.Point(20, nav.surface(20, z, low), z)
    roof = emberfall.Point(20, nav.surface(20, z, high), z)
    assert abs(floor.y-low) < 1 and abs(roof.y-high) < 1
    assert nav.blocks(floor, roof) and nav.blocks(roof, floor)
    neighbor = emberfall.Point(20, nav.surface(20, z+3, low), z+3)
    assert not nav.blocks(floor, neighbor)
    # Even a displacement spell must collide with the outer tunnel wall.
    floor.x = -12
    nav.resolve(floor, .1, 20, z)
    assert floor.x > -5 and abs(floor.y-low) < 2


def test_landmarks_and_spawn_slots_are_on_walkable_surfaces():
    bg = emberfall.Battleground()
    for point in [*bg.stands.values(), *bg.pickups, *emberfall.GRAVES.values(), *emberfall.STARTS.values()]:
        assert nav.inside(point.x, point.z)
        assert abs(nav.surface(point.x, point.z, point.y) - point.y) < 1
    assert not nav.inside(1000, -1000)
    assert 620 < math.dist((bg.stands["blue"].x, bg.stands["blue"].z),
                           (bg.stands["red"].x, bg.stands["red"].z)) < 630


@pytest.mark.parametrize("side", ["blue", "red"])
def test_bot_traverses_both_tunnels_steals_enemy_flag_and_scores(side):
    game, players = match(["warrior"], ["warrior"])
    runner, watcher = sorted(players, key=lambda p: p.team != side)
    runner.is_bot, watcher.is_bot = True, False
    watcher.x, watcher.y, watcher.z = 126, 16.5, -110
    visited = set()
    with patch.object(pvp_game, "time", SimpleNamespace(monotonic=lambda: now)):
        for i in range(220*20):
            now = 100+i/20
            game._tick_player_locked(runner, now, .05)
            game.bg.tick(game, now)
            if abs(runner.z) > 200 and 32 < runner.y < 44 and abs(runner.x-20) < 16:
                visited.add("north" if runner.z > 0 else "south")
            if game.bg.carried(runner):
                visited.add("flag")
            if game.bg.scores[side]:
                break
    assert visited == {"north", "south", "flag"}
    assert any(p.kind == "speed" and p.ready_at for p in game.bg.pickups)
    assert game.bg.scores[side] == runner.flag_captures == 1
    assert 130 < now-100 < 220


def test_support_and_offense_bias_carriers_but_still_help_other_targets():
    game, (runner, escort, ally, thief, foe) = match(["warrior", "priest", "warrior"], ["hunter", "mage"])
    for i, p in enumerate((runner, escort, ally, thief, foe)):
        p.x, p.z = i, 0
        p.y = nav.surface(p.x, p.z, 7)
    for carrier, flag in ((runner, game.bg.flags["red"]), (thief, game.bg.flags["blue"])):
        flag.state = "carried"
        flag.carrier_id = carrier.id
        flag.follow(carrier)
    runner.hp *= .74
    ally.hp *= .58
    assert bots.patient(game, escort, True, 101) is runner
    ally.hp *= .25
    assert bots.patient(game, escort, True, 101) is ally
    bots.drive(game, ally, 101, True)
    assert ally.target_id == thief.id
    thief.stealth_until = 104
    bots.drive(game, ally, 102, True)
    assert ally.target_id == foe.id


@pytest.mark.parametrize("team", ["blue", "red"])
@pytest.mark.parametrize("offset", [-2, -1, 0, 1, 2])
def test_walk_straight_to_the_standard_and_back(team, offset):
    stand = emberfall.Battleground.stands[team]
    step = .35 if team == "blue" else -.35
    walker = emberfall.Point(stand.x+offset, stand.y, stand.z-40*step)
    start = walker.z
    for direction in (step, -step):
        for _ in range(40):
            before = walker.z
            walker.z += direction
            nav.resolve(walker, .05, walker.x, before)
            assert walker.z == pytest.approx(before + direction)
        assert not nav.blocks(walker, stand)
    assert walker.z == pytest.approx(start)


def test_south_tunnel_entrance_has_no_seam():
    for x in range(17, 22):
        actor = emberfall.Point(x, 15, -148)
        nav.resolve(actor, .1, x, -138)
        assert actor.z == pytest.approx(-148)
        assert 16 < actor.y < 17.5


@pytest.mark.parametrize("x,z", [(-33,74), (61,42), (-49,-54), (58,-66), (-19,18), (51,-27)])
def test_wagons_and_tree_trunks_are_solid_cover(x,z):
    west = emberfall.Point(x-5, nav.surface(x-5, z, 10), z)
    east = emberfall.Point(x+5, nav.surface(x+5, z, 10), z)
    assert not nav.inside(x,z)
    assert nav.blocks(west,east)
