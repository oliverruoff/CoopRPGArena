import asyncio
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


@pytest.mark.parametrize("cx", [-17, 57])
@pytest.mark.parametrize("cz,side,base", [(298, 1, 52.08), (-286, -1, 45.68)])
@pytest.mark.parametrize("direction", [-1, 1])
def test_jump_sideways_off_fort_ramps(cx, cz, side, base, direction):
    game, (runner, _) = match(["warrior"], ["warrior"])
    runner.input = {"right" if direction > 0 else "left": True}
    for offset in (-12, -8, 0, 5):
        runner.x, runner.z = cx+3*direction, cz+side*offset
        runner.y = nav.surface(runner.x, runner.z, base+12)
        edge = runner.x
        with patch.object(pvp_game, "time", SimpleNamespace(monotonic=lambda: 101)):
            asyncio.run(game.handle_message(runner.id, {"type": "jump"}))
        assert runner.jump_until > 101
        for i in range(1, 5):
            height = runner.y
            game._tick_player_locked(runner, 101+i*.05, .05)
            assert runner.x == pytest.approx(edge + direction*i*.05*runner.stats["moveSpeed"])
            assert height-1.01 <= runner.y <= height
        # Releasing the key in midair must still complete the descent.
        for _ in range(12):
            nav.resolve(runner, .05)
        assert runner.y == pytest.approx(base)


@pytest.mark.parametrize("x, start, end", [(-67, 184, 158), (92, -178, -157)])
def test_graveyard_hills_allow_continuous_descent_but_no_wall_climb(x, start, end):
    actor = emberfall.Point(x, nav.surface(x, start, 42), start)
    step = math.copysign(.25, end-start)
    for _ in range(4*abs(end-start)):
        z, height = actor.z, actor.y
        actor.z += step
        nav.resolve(actor, .05, x, z)
        assert actor.z == pytest.approx(z+step)
        assert height-1 <= actor.y <= height+.01
    assert actor.y < 25
    actor.z = start
    nav.resolve(actor, .05, x, end)
    assert actor.y < 32 and abs(actor.z-start) > 10


@pytest.mark.parametrize("side", [-1, 1])
@pytest.mark.parametrize("z", [-250, 250])
def test_drop_from_high_road_onto_open_tunnel_ramp(side, z):
    x = 20 + 14*side
    start = nav.surface(x, z, 50)
    actor = emberfall.Point(20 + 6*side, start, z)
    nav.resolve(actor, .05, x, z)
    assert actor.x == pytest.approx(20 + 6*side) and start-1 <= actor.y < start
    for _ in range(10):
        nav.resolve(actor, .05)
    assert actor.y == pytest.approx(nav.surface(20, z, 40)) and actor.y < start-7


@pytest.mark.parametrize("jump", [False, True])
@pytest.mark.parametrize("z", [298, 290, 286])
def test_fort_ledge_damage_uses_the_actual_drop_once_at_landing(z, jump):
    game, (runner, _) = match(["warrior"], ["warrior"])
    runner.x, runner.z = -14, z
    runner.y = nav.surface(runner.x, runner.z, 60)
    height, hp = runner.y, runner.hp
    runner.input = {"right": True}
    if jump:
        with patch.object(pvp_game, "time", SimpleNamespace(monotonic=lambda: 101)):
            asyncio.run(game.handle_message(runner.id, {"type": "jump"}))
    for frame in range(1, 41):
        game._tick_player_locked(runner, 101+frame*.05, .05)
        if runner.jump:
            assert runner.hp == hp
        if frame == 6:
            runner.input = {}
    assert not runner.jump and runner.y == pytest.approx(52.08)
    expected = hp * .045 * max(0, height - runner.y - 6) / (1 + runner.stats["armor"]/100)
    assert runner.hp == pytest.approx(hp - expected)
    assert runner.damage_taken == pytest.approx(expected)
    assert runner.damage_dealt == 0
    hits = [e for e in game.events if e.get("abilityId") == "fall_damage"]
    assert len(hits) == int(expected > 0)
    if hits:
        assert hits[0]["targetId"] == runner.id and hits[0]["sourceId"] == "arena"


def test_fear_off_a_ledge_does_not_skip_the_fall_while_stunned():
    game, (runner, _) = match(["warrior"], ["warrior"])
    runner.x, runner.y, runner.z = -14, 62.68, 286
    runner.fear_until = runner.stun_until = 104
    runner.fear_angle = math.pi / 2
    for frame in range(1, 36):
        game._tick_player_locked(runner, 101+frame*.05, .05)
    assert runner.damage_taken == pytest.approx(runner.stats["maxHealth"] * .045 * (62.68 - 52.08 - 6) / (1 + runner.stats["armor"]/100))
    assert not runner.jump


def test_fatal_drop_ends_flight_and_awards_no_kill():
    game, (runner, foe) = match(["warrior"], ["warrior"])
    runner.hp = 1
    runner.x, runner.y, runner.z = -14, 62.68, 286
    runner.input = {"right": True}
    for frame in range(1, 31):
        game._tick_player_locked(runner, 101+frame*.05, .05)
    assert runner.dead and runner.hp == 0 and not runner.jump and runner.deaths == 1
    assert runner.damage_taken == 1 and runner.kills == foe.kills == 0


def test_every_one_way_slope_has_an_exit_and_is_outside_the_reversible_graph():
    g = nav.grid()
    for i, cost in enumerate(g.north_cost):
        if cost == nav.DOWNHILL:
            j = g.downhill_step(i)
            assert g.floor[j] < g.floor[i]
            assert g.step(j, i, True) == -1
            assert g.step(i, j) == -1


def test_heroic_leap_can_only_land_downhill_on_steep_terrain_but_aoe_can_target_it():
    game, (warrior, mage) = match(["warrior"], ["mage"])
    target = {"x": -67, "z": 173}
    assert nav.downhill_only(**target)
    for player, skill in ((warrior, "warrior_heroic_leap"), (mage, "mage_flamestrike")):
        player.abilities, player.ability_slots = [skill], {skill: 1}
        player.resource = player.stats["maxResource"]
        player.x, player.z = -67, 168
        player.y = nav.surface(player.x, player.z, 29)
        game._cast_locked(player, 1, target)
    assert not warrior.charge and not warrior.cooldowns
    assert warrior.resource == warrior.stats["maxResource"]
    assert game.ground_effects[0]["abilityId"] == "mage_flamestrike"

    warrior.z = 178
    warrior.y = nav.surface(warrior.x, warrior.z, 41)
    game._cast_locked(warrior, 1, target)
    assert warrior.charge
    game._tick_player_locked(warrior, 102, .8)
    assert warrior.z == target["z"] and warrior.y == pytest.approx(nav.surface(**target, current_y=35))


@pytest.mark.parametrize("x,z", [(-33,74), (61,42), (-49,-54), (58,-66), (-19,18), (51,-27)])
def test_wagons_and_tree_trunks_are_solid_cover(x,z):
    west = emberfall.Point(x-5, nav.surface(x-5, z, 10), z)
    east = emberfall.Point(x+5, nav.surface(x+5, z, 10), z)
    assert not nav.inside(x,z)
    assert nav.blocks(west,east)
