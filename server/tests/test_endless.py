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


@pytest.mark.parametrize("number", [1, 3, 15, 17, 48, 51, 60, 524, 10**6])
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
        assert run([1, 4, 5, 7, 12]) == first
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


def test_special_wave_schedule_uses_real_number_across_template_wraps():
    game = Game()
    for number in range(1, 180):
        plan = wave_plan(game.waves_data, number)
        expected = {1: "horde", 6: "mirror", 9: "challengers"}.get(number % 10)
        if number == 1:
            expected = None
        elif number == 3:
            expected = "horde"
        elif number % 15 == 0:
            expected = "twinBoss"
        expected = {2: "flood", 7: "skyfire", 8: "volcano", 12: "sundering",
                    13: "rift", 17: "glacier", 18: "grove"}.get(number % 20, expected)
        assert plan.get("special") == expected
    assert all("special" not in template for template in game.waves_data)
    assert "goblin" in game.waves_data[2]["composition"] and "archer" in game.waves_data[2]["composition"]


@pytest.mark.parametrize("size", [1, 2, 6])
def test_horde_grows_with_party_rotates_one_type_and_preserves_xp(size):
    game, _ = party(size)
    kinds = []
    for number in (3, 11, 21, 31, 41, 51, 61, 71, 81):
        game.enemies.clear()
        game._start_wave_locked(number)
        plan = wave_plan(game.waves_data, number)
        kind, = {enemy.type for enemy in game.enemies.values()}
        kinds.append(kind)
        assert game.wave["special"] == "horde" and game.wave["hint"] and "Horde" in game.wave["name"]
        assert not game.wave["boss"] and not game.survival
        base_count = 10 if number == 3 else 14
        assert len(game.enemies) == min(MAX_ENEMIES, base_count + round(base_count * (size - 1) * .25))
        original = game.waves_data[number - 1] if number <= 50 else {"composition": plan["referenceComposition"]}
        roster = wave_roster(original, number, size)
        expected = sum(game._enemy_stats_locked(kind, i)["xp"] for i, kind in enumerate(roster))
        assert sum(enemy.xp for enemy in game.enemies.values()) == expected
    assert len(set(kinds[:-1])) == 8 and kinds[0] == kinds[-1]


@pytest.mark.parametrize("number", [15, 30, 45, 60, 75, 90])
@pytest.mark.parametrize("first", [0, 1])
def test_twin_boss_stats_and_single_wave_reward_after_both_die(number, first):
    game, player = party(2)
    game._start_wave_locked(number)
    bosses = list(game.enemies.values())
    assert len(bosses) == 2 and all(b.boss for b in bosses)
    assert bosses[0].type != bosses[1].type and game.wave["hint"]
    assert game.wave["special"] == "twinBoss" and game.wave["boss"] and "echoBoss" not in game.wave
    if number > 50:
        assert bosses[1].type == wave_plan(game.waves_data, number)["echoBoss"]
    for i, boss in enumerate(bosses):
        base = game._enemy_stats_locked(boss.type, i)
        assert boss.hp == boss.max_health == round(base["max_health"] * .6, 1)
        assert boss.damage == pytest.approx(base["damage"] * .65)
    assert sum(b.xp for b in bosses) == game._enemy_stats_locked(bosses[0].type, 0)["xp"]
    game._kill_enemy_locked(bosses[first].id)
    game._start_wave_locked(number + 1)
    assert game.wave["number"] == number and game.wave["state"] == "active" and game.wave["aliveEnemies"] == 1
    assert player.legacy.journal.bosses == 0 and not player.legacy.run.offers
    game._kill_enemy_locked(bosses[1 - first].id)
    assert game.wave["state"] == "break" and game.wave["aliveEnemies"] == 0
    assert player.legacy.journal.bosses == player.legacy.run.waves == 1
    assert len(player.legacy.run.offers) == 2


def test_twin_boss_waits_for_linked_attack_then_casts_independently():
    game, _ = party()
    game._start_wave_locked(45)
    drake, hydra = game.enemies.values()
    now = game._surge_at
    for boss in (drake, hydra):
        boss.x, boss.z, boss.facing = 0, -6, 0
    hydra.last_special = "boss_breaths"
    for expected in ("boss_abyss", "boss_devour"):
        game._tick_boss_special_locked(hydra, now)
        assert hydra.casting["abilityId"] == expected
        game._tick_boss_special_locked(drake, now)
        assert not drake.casting
        game._remove_warnings_locked(hydra.id)
        hydra.casting = None
        now = hydra.special_attack_at
        if expected == "boss_abyss":
            game._tick_boss_special_locked(drake, now)
            game._tick_arena_surge_locked(now)
            assert not drake.casting and not game.ground_effects
    game._tick_boss_special_locked(drake, now)
    assert drake.casting["abilityId"] == "boss_fork"
    game._kill_enemy_locked(drake.id)
    assert not game.ground_effects
    game._tick_boss_special_locked(hydra, now)
    assert hydra.casting["abilityId"] == "boss_breaths"


def test_wave_18_waits_for_the_last_enemy_and_awards_both_clears():
    game, player = party(5)
    game._start_wave_locked(17)
    assert len(game.enemies) == 18
    assert [e.type for e in game.enemies.values()] == [
        "thornling", "thornling", "reaper", "lancer", "archer", "archer", "warden", "oracle", "cultist",
        "thornling", "thornling", "reaper", "lancer", "archer", "archer", "warden", "cultist", "thornling",
    ]
    ids = list(game.enemies)
    assert game.wave["nextWaveAt"] is None
    for enemy_id in ids[:-1]:
        game._kill_enemy_locked(enemy_id)
    game._start_wave_locked(18)
    assert game.wave["number"] == 17 and list(game.enemies) == ids[-1:]
    assert player.legacy.run.waves == 0
    game._kill_enemy_locked(ids[-1])
    assert player.legacy.run.waves == 1
    game._start_wave_locked(18)
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert player.legacy.run.waves == 2


@pytest.mark.parametrize("size", range(1, 6))
def test_pack_durability_has_no_heavy_roster_spikes(size):
    game, _ = party(size)
    durability = {}
    for n in range(6, 121):
        if n % 5 == 0 or n % 10 in (6, 9) or n % 20 == 7:
            continue
        game.enemies.clear()
        game._start_wave_locked(n)
        assert game.wave["nextWaveAt"] is None
        reserve = game.wave_event.reserves if game.wave_event else []
        durability[n] = sum(e.max_health * (1 + e.armor / 100) for e in [*game.enemies.values(), *reserve])
    assert 1 < durability[22] / durability[21] < 1.04
    for before, after in zip(durability, list(durability)[1:]):
        # Two skipped class waves can surround the same boss.
        steps = after - before - int(after // 5 != before // 5)
        assert 1 < durability[after] / durability[before] < (1.12 if after > 15 else 1.28) ** steps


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
    game._start_wave_locked(28)
    units = 5 + 2.25 * math.log1p(22 / 2.5)
    effective_hp = sum(e.max_health * (1 + e.armor / 100) for e in game.enemies.values())
    assert effective_hp == pytest.approx(units * 110 * wave_multipliers(28)[0], abs=1)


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


@pytest.mark.parametrize("number", [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 80, 85])
def test_full_boss_rotation_has_hints_and_walkable_gaps(number):
    game, player = party()
    game._start_wave_locked(number)
    boss = next(e for e in game.enemies.values() if e.boss)
    boss.x, boss.z, boss.facing, boss.phase = 0, -6, 0, 2
    data = game.bosses[boss.type]
    expected = list(data["rotation"])
    if number > 15 and "veteran" in data:
        expected.append(data["veteran"])
    if "phaseTwo" in data:
        expected.append(data["phaseTwo"])
    if number > 50 and number % 15:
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
