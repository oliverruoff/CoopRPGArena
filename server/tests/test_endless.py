"""Replays, late-game damage limits and boss escape routes."""

import math
import random
import time

import pytest

from app.encounters import MAX_ENEMIES, in_danger, wave_multipliers, wave_plan, wave_roster
from app.game import Game


def party(count=1):
    game = Game()
    for _ in range(count):
        player = game.add_player_locked()
        player.class_id = "mage"
        player.stats = dict(game.classes["mage"]["baseStats"])
        player.hp = player.stats["maxHealth"]
    game.match_state = "running"
    return game, player


@pytest.mark.parametrize("number", [1, 17, 49, 51, 524, 10**6])
def test_same_wave_reproduces_cover_spawn_patrol_and_elites(number):
    def run(history):
        game, _ = party(3)
        game._generate_map_locked()
        for earlier in history:
            game._start_wave_locked(earlier)
            game.enemies.clear()
        game._start_wave_locked(number)
        roster = [(e.type, e.elite, e.x, e.z, e.facing, e.max_health, e.damage, e.wander_x, e.wander_z)
                  for e in game.enemies.values()]
        for e in game.enemies.values():
            game._choose_wander_target_locked(e)
        patrol = [(e.wander_x, e.wander_z) for e in game.enemies.values()]
        return game.map_objects, roster, patrol

    old_state = random.getstate()
    try:
        random.seed(317)
        first = run([])
        random.seed(7)
        assert run([1, 4, 5, 6, 12]) == first
    finally:
        random.setstate(old_state)


def test_handcrafted_rosters_and_all_six_guest_rotations():
    game = Game()
    assert [wave["number"] for wave in game.waves_data] == list(range(1, 51))
    guests = {kind: set() for kind in game.bosses}
    for number in range(1, 261):
        plan = wave_plan(game.waves_data, number)
        assert plan["number"] == number and bool(plan["composition"].get("boss")) == (number % 5 == 0)
        if number % 5 == 0:
            boss = plan["composition"]["boss"]
            assert boss in game.bosses
            if number > 50:
                guests[boss].add(plan["echoBoss"])
            continue
        for size in range(1, 6):
            roster = wave_roster(plan, number, size)
            assert set(roster) == set(plan["composition"]) <= set(game.enemies_data)
            assert len(roster) <= MAX_ENEMIES
            if number > 50:
                assert len(roster) >= 12
            assert roster.count("oracle") <= 1
    for kind, borrowed in guests.items():
        assert borrowed == set(game.bosses) - {kind}


def test_wave_17_waits_for_the_last_enemy_and_awards_both_clears():
    game, player = party(5)
    game._start_wave_locked(16)
    ids = list(game.enemies)
    assert game.wave["nextWaveAt"] is None
    for enemy_id in ids[:-1]:
        game._kill_enemy_locked(enemy_id)
    game._start_wave_locked(17)
    assert game.wave["number"] == 16 and list(game.enemies) == ids[-1:]
    assert player.legacy.run.waves == 0
    game._kill_enemy_locked(ids[-1])
    assert player.legacy.run.waves == 1
    game._start_wave_locked(17)
    assert len(game.enemies) == 18
    assert [e.type for e in game.enemies.values()] == [
        "thornling", "thornling", "reaper", "lancer", "archer", "archer", "warden", "oracle", "cultist",
        "thornling", "thornling", "reaper", "lancer", "archer", "archer", "warden", "cultist", "thornling",
    ]
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert player.legacy.run.waves == 2


@pytest.mark.parametrize("size", range(1, 6))
def test_pack_durability_has_no_heavy_roster_spikes(size):
    game, _ = party(size)
    durability = {}
    for n in range(6, 121):
        if n % 5 == 0:
            continue
        game.enemies.clear()
        game._start_wave_locked(n)
        assert game.wave["nextWaveAt"] is None
        durability[n] = sum(e.max_health * (1 + e.armor / 100) for e in game.enemies.values())
    assert 1 < durability[22] / durability[21] < 1.04
    for before, after in zip(durability, list(durability)[1:]):
        assert 1 < durability[after] / durability[before] < (1.12 if after > 15 else 1.28)


def test_wave_health_growth_applies_to_bosses_and_normalized_packs():
    game, _ = party()
    assert wave_multipliers(1)[0] == 1
    assert wave_multipliers(10)[0] == pytest.approx(2.8)
    game._start_wave_locked(25)
    boss, = (enemy for enemy in game.enemies.values() if enemy.boss)
    base = max(b["maxHealth"] for b in game.bosses.values())
    expected = 3 + 1.25 * (.9 * math.log1p(14 / 6) + .002 * 3 ** 2)
    assert boss.max_health == pytest.approx(base * expected, abs=.06)
    game.enemies.clear()
    game._start_wave_locked(26)
    units = 5 + 2.25 * math.log1p(20 / 2.5)
    effective_hp = sum(e.max_health * (1 + e.armor / 100) for e in game.enemies.values())
    assert effective_hp == pytest.approx(units * 110 * wave_multipliers(26)[0], abs=1)


def test_wave_damage_starts_higher_and_grows_faster_without_changing_raids():
    from app.raid import RaidGame

    game, _ = party()
    raid = RaidGame()
    for kind, data in {**game.enemies_data, **game.bosses}.items():
        assert game._enemy_stats_locked(kind, 0)["damage"] == pytest.approx(data["damage"] * 1.25)
    for wave, multiplier, raid_growth in [(1, 1.25, 0), (2, 1.45, .085), (11, 3.25, .898), (25, 6.05, 1.388)]:
        game.wave["number"] = wave
        base = game.enemies_data["goblin"]["damage"]
        assert game._enemy_stats_locked("goblin", 0)["damage"] == pytest.approx(base * multiplier)
        assert raid._encounter_multipliers(wave, 1)[1] == pytest.approx(1 + raid_growth * .25)
    assert raid._encounter_multipliers(11, 1)[0] == pytest.approx(1.40)


def test_late_wave_health_grows_smoothly_and_damage_keeps_rising_across_ascents():
    previous_hp, previous_damage = wave_multipliers(11)
    for n in range(12, 10001):
        hp, damage = wave_multipliers(n)
        assert previous_hp < hp < previous_hp * 1.06
        assert damage - previous_damage == pytest.approx(.20)
        previous_hp, previous_damage = hp, damage


def test_burst_budget_includes_dot_lane_and_multiple_attackers_across_ticks():
    game, player = party()
    game._start_wave_locked(10**6)
    boss, = (e for e in game.enemies.values() if e.boss)
    maximum = player.hp
    now = time.monotonic()
    game._start_enemy_cast_locked(boss, player, "boss_sunburst", now)
    impact = boss.casting["endAt"]
    game._tick_ground_effects_locked(impact)
    assert player.hp == pytest.approx(maximum * .10)
    game._warn_locked("arena", "arena_lava", [{"x": 0, "z": 0}], 999, impact - 2.5)
    game._tick_ground_effects_locked(impact + .11)
    assert player.hp == pytest.approx(maximum * .05)
    player.dots.append({"sourceId": boss.id, "abilityId": "enemy_withering_curse", "school": "shadow",
                        "amount": 500, "nextTick": impact, "endAt": impact + 5, "tickInterval": 1.5})
    game._tick_player_dots_locked(player, impact + .72)
    assert player.hp == pytest.approx(maximum * .05)
    player.hp = maximum
    game._tick_player_dots_locked(player, impact + 2.25)
    assert player.hp == pytest.approx(maximum * .60)


@pytest.mark.parametrize("number", [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 80, 85])
def test_full_boss_rotation_has_hints_and_walkable_gaps(number):
    game, player = party()
    game._start_wave_locked(number)
    boss, = (e for e in game.enemies.values() if e.boss)
    boss.x, boss.z, boss.facing, boss.phase = 0, -6, 0, 2
    data = game.bosses[boss.type]
    expected = list(data["rotation"])
    if number > 15 and "veteran" in data:
        expected.append(data["veteran"])
    if "phaseTwo" in data:
        expected.append(data["phaseTwo"])
    if number > 50:
        guest = game.bosses[game.wave["echoBoss"]]["rotation"]
        expected += guest[:2] if guest[0] == "boss_clock" else guest[:1]
    now = time.monotonic() + 4
    for ability in expected + expected[:1]:
        game._tick_boss_special_locked(boss, now)
        snap = game._snapshot_locked(player.id, include_static=False)
        cast = snap["enemies"][boss.id]["casting"]
        assert cast["abilityId"] == ability
        assert cast["hint"] and cast["name"] and snap["wave"]["hint"]
        marks = snap["groundEffects"]
        assert marks and all(mark["telegraph"] for mark in marks)
        # 0.6s for recognition and input. Even the slowest class can run to safety.
        speed = min(c["baseStats"]["moveSpeed"] for c in game.classes.values())
        reach = speed * (cast["duration"] - .6)
        assert any(not any(in_danger(mark, r * math.cos(angle), r * math.sin(angle)) for mark in marks)
                   for angle in (i * math.tau / 32 for i in range(32))
                   for r in (j * .25 for j in range(int(reach * 4) + 1)))
        game._remove_warnings_locked(boss.id)
        boss.casting = None
        now = boss.special_attack_at + .1


def test_corona_safe_band_and_clock_replay_use_advertised_locations():
    game, player = party()
    boss = game.spawn_enemy_locked("sun_empress", {"x": 0, "z": -5})
    now = time.monotonic()
    game._start_enemy_cast_locked(boss, player, "boss_corona", now)
    zones = game._snapshot_locked(player.id)["groundEffects"]
    assert [any(in_danger(zone, x, 0) for zone in zones) for x in (0, 4, 8, 12)] == [True, False, True, False]
    game._remove_warnings_locked(boss.id)
    game._start_enemy_cast_locked(boss, player, "boss_clock", now)
    first, _ = game.ground_effects
    assert in_danger(first, 5, 0)
    game._remove_warnings_locked(boss.id)
    player.x = 5
    game._start_enemy_cast_locked(boss, player, "enemy_bolt", now)
    game._remove_warnings_locked(boss.id)
    game._start_enemy_cast_locked(boss, player, "boss_rewind", now)
    assert all(in_danger(zone, 0, 0) for zone in game.ground_effects)
    assert not any(in_danger(zone, 5, 0) for zone in game.ground_effects)


def test_arena_surge_waits_for_boss_special_and_linked_bite():
    game, player = party()
    game._start_wave_locked(40)
    boss, = (e for e in game.enemies.values() if e.boss)
    boss.x, boss.z, boss.facing = 0, -5, 0
    now = game._surge_at
    game._tick_boss_special_locked(boss, now)
    game._tick_arena_surge_locked(now)
    assert all(e["sourceId"] == boss.id for e in game.ground_effects)
    boss.casting = None
    game._remove_warnings_locked(boss.id)
    game._tick_boss_special_locked(boss, boss.special_attack_at)
    assert boss.casting["abilityId"] == "boss_abyss"
    boss.casting = None
    game._remove_warnings_locked(boss.id)
    game._tick_arena_surge_locked(boss.special_attack_at)
    assert not game.ground_effects
    game._tick_boss_special_locked(boss, boss.special_attack_at)
    assert boss.casting["abilityId"] == "boss_devour"
    boss.casting = None
    game._remove_warnings_locked(boss.id)
    game._tick_arena_surge_locked(boss.special_attack_at)
    assert game.ground_effects[0]["sourceId"] == "arena"
