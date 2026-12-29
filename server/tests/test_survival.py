"""Use the authoritative clock without waiting for a real two-minute siege."""

from types import SimpleNamespace

import pytest

from app.encounters import MAX_ENEMIES
from app.game import Game


@pytest.fixture
def siege(monkeypatch):
    clock = SimpleNamespace(now=1000.)
    monkeypatch.setattr("app.game.time", SimpleNamespace(monotonic=lambda: clock.now))
    game = Game()
    hero = game.add_player_locked()
    hero.class_id = "warrior"
    game._start_match_locked()
    game.enemies.clear()
    game._start_wave_locked(4)
    return game, hero, clock


def clear_pack(game):
    xp = sum(enemy.xp for enemy in game.enemies.values())
    for key in list(game.enemies):
        game._kill_enemy_locked(key)
    return xp


@pytest.mark.asyncio
async def test_empty_arena_waits_for_reinforcements_then_awards_exactly_one_clear(siege):
    game, hero, clock = siege

    def wave():
        return game._snapshot_locked(hero.id, include_static=False)["wave"]

    assert wave()["survivalRemaining"] == wave()["survivalDuration"] == 120
    assert wave()["reinforcementsIn"] == wave()["reinforcementInterval"] == 10
    xp = clear_pack(game)
    bonus = 0
    for i in range(1, 12):
        clock.now = 1000 + 10 * i - .01
        await game.tick()
        assert not game.enemies and not hero.legacy.run.waves
        assert wave()["reinforcementsIn"] == 1
        clock.now = 1000 + 10 * i
        await game.tick()
        await game.tick()
        assert len(game.enemies) == 2
        assert wave()["survivalRemaining"] == 120 - 10 * i
        assert wave()["nextWaveIn"] is None
        assert all(not e.boss and game._distance(hero, e) > 11 for e in game.enemies.values())
        bonus += clear_pack(game)
    assert 0 < bonus <= xp / 2
    assert wave()["reinforcementsIn"] is None
    clock.now = 1119.95
    await game.tick()
    assert wave()["state"] == "active" and not game.enemies
    clock.now = 1120
    await game.tick()
    assert wave()["state"] == "break" and wave()["nextWaveIn"] == 20
    assert "survivalRemaining" not in wave()
    await game.handle_message(hero.id, {"type": "next_wave_ready", "ready": True})
    await game.tick()
    assert wave()["number"] == 5 and wave()["boss"] and hero.legacy.run.waves == 1


@pytest.mark.asyncio
async def test_capped_groups_do_not_accumulate_and_deadline_leaves_survivors(siege):
    game, hero, clock = siege
    for i in range(1, 10):
        clock.now = 1000 + i * 10
        await game.tick()
        assert len(game.enemies) <= MAX_ENEMIES
    assert len(game.enemies) == MAX_ENEMIES
    clear_pack(game)
    await game.tick()
    assert not game.enemies
    clock.now = 1110
    await game.tick()
    survivors = list(game.enemies)
    assert len(survivors) == 2
    for now in (1120, 1150):
        clock.now = now
        await game.tick()
        wave = game._snapshot_locked(hero.id)["wave"]
        assert wave["state"] == "active" and wave["survivalRemaining"] == 0
        assert not hero.legacy.run.waves and list(game.enemies) == survivors
    clear_pack(game)
    assert game.wave["state"] == "break" and hero.legacy.run.waves == 1


@pytest.mark.asyncio
async def test_last_player_reconnect_pauses_the_survival_clock(siege):
    game, hero, clock = siege
    clock.now += 3
    await game.remove_player(hero.id)
    clock.now += 20
    await game.tick()
    assert game._snapshot_locked()["wave"]["survivalRemaining"] == 117
    assert game.add_player_locked(hero.reconnect_token) is hero
    await game.tick()
    assert game._snapshot_locked()["wave"]["reinforcementsIn"] == 7


def test_survival_repeats_into_endless_chapters_without_replacing_bosses(siege):
    game, hero, _ = siege
    for n in (3, 4, 5, 6, 14, 24, 50, 54, 74, 1004):
        game.enemies.clear()
        game._start_wave_locked(n)
        wave = game._snapshot_locked(hero.id)["wave"]
        assert ("survivalRemaining" in wave) == (n % 10 == 4)
        assert wave["boss"] == (n % 5 == 0)


@pytest.mark.parametrize("size,batch", [(1, 2), (3, 3), (6, 5)])
def test_veteran_groups_scale_with_the_party_without_repeating_healers(size, batch):
    game = Game()
    for _ in range(size):
        hero = game.add_player_locked()
        hero.class_id = "warrior"
    game._start_match_locked()
    game.enemies.clear()
    game._start_wave_locked(14)
    roster = {enemy.type for enemy in game.enemies.values()}
    assert "oracle" in roster
    clear_pack(game)
    start = game.survival.start
    for i in range(1, 12):
        game._tick_survival_locked(start + i * 10)
        assert len(game.enemies) == batch
        assert {enemy.type for enemy in game.enemies.values()} <= roster - {"oracle"}
        clear_pack(game)
