"""Arena healers trade brief cover for opportunities to keep their team alive."""
import random
import time

import pytest

from app.pvp_game import PvPGame


@pytest.fixture
def advance(monkeypatch):
    tick = 0
    monkeypatch.setattr(time, "monotonic", lambda: 100 + tick / 20)
    monkeypatch.setattr(random, "uniform", lambda low, high: (low + high) / 2)
    monkeypatch.setattr(random, "random", lambda: .5)

    def run(game, healer, ticks):
        nonlocal tick
        for _ in range(ticks):
            game._tick_player_locked(healer, time.monotonic(), .05)
            tick += 1

    return run


def arena(hero="priest", map_id="skyreach", role="healer"):
    game = PvPGame()
    game._choose_arena_locked(map_id)
    hunter = game.add_player_locked()
    hunter.team, hunter.class_id = "blue", "hunter"
    game._equip_kit_locked(hunter)
    healer = game._add_bot_locked("red", hero, None, True, role)
    ally = game._add_bot_locked("red", "warrior", None, True, "tank")
    hunter.ready = True
    game._start_match_locked()
    assert game.match_state == "running"
    game.gates_open_at = 0
    x, z, _ = game.pillars[1 if map_id == "moonwake" else -1]
    hunter.x, hunter.z = x - 7, z
    healer.x, healer.z = x + 1, z - 3
    ally.x, ally.z = x + 4, z - 3
    hunter.target_id = healer.id
    assert game._has_los_locked(hunter, healer)
    return game, hunter, healer, ally


@pytest.mark.parametrize("hero,map_id", [
    ("paladin", "blade_ridge"), ("priest", "skyreach"), ("druid", "duskveil"), ("shaman", "moonwake"),
])
def test_focused_healer_reacts_late_breaks_sight_then_rejoins_fight(hero, map_id, advance):
    game, hunter, healer, ally = arena(hero, map_id)
    start = healer.x, healer.z
    advance(game, healer, 10)
    assert (healer.x, healer.z) == start
    advance(game, healer, 20)
    assert not game._has_los_locked(hunter, healer)
    assert game._has_los_locked(healer, ally)
    advance(game, healer, 60)
    assert game._has_los_locked(hunter, healer)


def test_healer_stops_on_the_way_to_cover_and_finishes_a_heal(advance):
    game, hunter, healer, ally = arena()
    healer.global_cooldown_until = 101
    healer.cooldowns["priest_barrier"] = 110
    advance(game, healer, 18)
    assert healer.input and game._has_los_locked(hunter, healer)
    ally.hp *= .5
    before = ally.hp
    advance(game, healer, 3)
    assert not healer.input and healer.casting["targetId"] == ally.id
    advance(game, healer, 30)
    assert ally.hp > before


def test_healer_leaves_cover_early_to_reach_a_wounded_ally(advance):
    game, hunter, healer, ally = arena()
    ally.x, ally.z = hunter.x, hunter.z
    advance(game, healer, 30)
    ally.hp *= .45
    assert not game._has_los_locked(healer, ally)
    advance(game, healer, 15)
    assert game._has_los_locked(healer, ally)
    assert healer.ally_target_id == ally.id and ally.shield > 0


def test_healer_drops_an_offensive_cast_for_an_injured_ally(advance):
    game, hunter, healer, ally = arena()
    healer.cooldowns["priest_shadow_word_pain"] = 105
    advance(game, healer, 1)
    assert healer.casting["targetId"] == hunter.id
    ally.hp *= .8
    advance(game, healer, 1)
    assert not healer.casting and healer.ally_target_id == ally.id
    advance(game, healer, 25)
    assert "priest_renew" in healer.cooldowns


def test_flanking_a_healer_does_not_trigger_perfect_counter_movement(advance):
    game, hunter, healer, _ = arena()
    advance(game, healer, 30)
    assert not game._has_los_locked(hunter, healer)
    start = healer.x, healer.z
    hunter.x, hunter.z = healer.x, healer.z - 5
    advance(game, healer, 20)
    assert game._has_los_locked(hunter, healer) and (healer.x, healer.z) == start


def test_a_missed_reaction_is_not_rerolled_every_tick(advance, monkeypatch):
    game, hunter, healer, _ = arena()
    monkeypatch.setattr(random, "random", lambda: .1)
    advance(game, healer, 18)
    monkeypatch.setattr(random, "random", lambda: .5)
    advance(game, healer, 40)
    assert game._has_los_locked(hunter, healer) and not healer.cover.spot
    advance(game, healer, 50)
    assert not game._has_los_locked(hunter, healer)


@pytest.mark.parametrize("role,focused", [("damage", True), ("balanced", True), ("healer", False)])
def test_cover_is_specific_to_focused_healers(role, focused, advance):
    game, hunter, healer, ally = arena(role=role)
    if not focused:
        hunter.target_id = ally.id
    advance(game, healer, 40)
    assert game._has_los_locked(hunter, healer) and not healer.cover.spot
