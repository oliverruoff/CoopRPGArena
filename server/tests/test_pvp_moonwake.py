import math
from unittest.mock import patch

import pytest

from app import pvp_moonwake as temple
from app.pvp_game import PvPGame


def duel(mode="teams", count=2, hero="warrior"):
    game = PvPGame()
    game.mode = mode
    game._choose_arena_locked("moonwake")
    players = []
    for i in range(count):
        player = game.add_player_locked()
        player.team = player.id if mode == "ffa" else ("blue", "red")[i % 2]
        player.class_id = hero
        game._equip_kit_locked(player)
        player.ready = True
        players.append(player)
    game._start_match_locked()
    game.gates_open_at = 100
    return game, players


def place(game, actor, x, z):
    actor.x, actor.z = x, z
    game._resolve_arena_position_locked(actor, .05)


@pytest.mark.parametrize("mode", ["teams", "ffa"])
def test_temple_selection_and_clear_spawns(mode):
    game, players = duel(mode, 6)
    arena = game._snapshot_locked()["arena"]
    assert arena["id"] == "moonwake" and arena["name"] == "Moonwake Temple"
    assert arena["terraces"]["period"] == 12 and len(arena["pillars"]) == 6
    for p in players:
        assert p.y == temple.height(p.x, p.z) == 0
        assert all(math.hypot(p.x-c["x"], p.z-c["z"]) > c["radius"] + 1 for c in arena["pillars"])


@pytest.mark.parametrize("sign", [1, -1])
def test_walk_both_sides_of_terrace_and_break_sight(sign):
    game, (a, b) = duel()
    for z, y in ((2, 0), (4.5, 1.2), (6.5, 2.4), (11.5, 1.2), (14, 0)):
        place(game, a, 0, sign * z)
        assert a.y == pytest.approx(y)
    place(game, b, 0, 0)
    assert not game._has_los_locked(a, b)
    assert not game._has_los_locked(b, a)
    assert game._snapshot_locked(a.id)["players"][b.id]["occluded"]
    place(game, a, 0, sign * 6)
    assert game._has_los_locked(a, b)
    place(game, a, 9, sign * 8)
    assert a.y == pytest.approx(1.2)
    place(game, a, 5.75, 0)
    assert math.hypot(a.x - 5.75, a.z) >= 1.49
    assert not game._has_los_locked(a, b)


def test_solid_slope_blocks_shots_and_barrage_but_allows_targeting_the_top():
    game, (a, b) = duel(hero="hunter")
    place(game, a, 0, 0)
    place(game, b, 0, 14)
    a.target_id = b.id
    hp, focus = b.hp, a.resource
    barrage = a.ability_slots["hunter_arrow_barrage"]
    game._cast_locked(a, a.ability_slots["hunter_quick_shot"], None)
    assert game.events[-1]["status"] == "sight"
    game._cast_locked(a, barrage, {"x": b.x, "z": b.z})
    assert not game.ground_effects and b.hp == hp and a.resource == focus
    place(game, b, 0, 8)
    game._cast_locked(a, barrage, {"x": b.x, "z": b.z})
    assert game.ground_effects[0]["y"] == pytest.approx(2.4)
    game._tick_ground_effects_locked(game.ground_effects[0]["nextTick"])
    assert b.hp < hp


def test_tide_swaps_at_gate_relative_time_and_applies_to_direct_and_periodic_hits():
    game, (a, b) = duel()
    place(game, a, 3, 8)
    a.stats["critChance"] = 0

    def hit(elapsed, z, periodic=False):
        place(game, b, 0, z)
        b.hp = b.stats["maxHealth"]
        with patch("app.pvp_game.time.monotonic", return_value=game.gates_open_at+elapsed):
            game._damage_locked(a, b, 20, "magic", "test", periodic=periodic)
        return b.stats["maxHealth"] - b.hp

    normal = hit(12, 8)
    assert normal > 0
    assert hit(11.99, 8) == pytest.approx(.75 * normal)
    assert hit(12, -8, True) == pytest.approx(.75 * normal)
    assert hit(24, -8) == pytest.approx(normal)
    assert hit(24, 10.1) == pytest.approx(normal)
    game.selected_arena = "skyreach"
    assert hit(25, 8) == pytest.approx(normal)


def test_temple_bots_cross_the_ward_and_reach_the_enemy():
    game, (a, b) = duel()
    place(game, a, -18, 0)
    place(game, b, 18, 0)
    crossed = False
    for i in range(260):
        with patch("app.pvp_game.time.monotonic", return_value=100+i*.05):
            game._route_bot_locked(a, b, game._has_los_locked(a, b))
        if a.direction:
            place(game, a, a.x + a.direction[0]*.25, a.z + a.direction[1]*.25)
        crossed |= temple.protected(a, i*.05)
        if game._distance(a, b) < 1.5:
            break
    assert crossed
    assert game._distance(a, b) < 1.5
