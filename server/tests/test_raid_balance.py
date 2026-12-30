"""Raid tuning applies to spawned combat stats, before the existing spell rules."""
import time

import pytest

from app.game import Game
from app.naxx import NaxxGame
from app.naxx_data import npc
from app.raid import RaidGame
from app.spire import SpireGame


@pytest.mark.parametrize("raid_type", (RaidGame, NaxxGame, SpireGame))
@pytest.mark.parametrize("room,party_size,slot", [(1, 1, 0), (8, 3, 4)])
def test_raid_tuning_after_party_and_elite_scaling(raid_type, room, party_size, slot):
    raid = raid_type()
    for i in range(party_size):
        raid._equip_bot_locked(raid.add_player_locked(bot=i > 0), "warrior")
    raid._start_match_locked()
    raid._enter_locked(room)
    for unit in (*raid.guards, *raid.bosses):
        # Compare with the same room and roster passed directly to the shared
        # PvE spawner. Include special summons and multi-boss encounters.
        raid.enemies.clear()
        baseline = Game.spawn_enemy_locked(raid, unit, dict(x=0, z=0), slot=slot)
        tuned = raid.spawn_enemy_locked(unit, dict(x=0, z=0), slot=slot)
        assert tuned.boss == (unit in raid.bosses)
        assert tuned.elite == (slot == 4 and not tuned.boss)
        assert tuned.damage == pytest.approx(baseline.damage * 1.10)
        expected = baseline.max_health if tuned.boss else round(baseline.max_health * 1.12, 1)
        assert tuned.hp == tuned.max_health == expected
        assert tuned.attack_interval == baseline.attack_interval


@pytest.mark.parametrize("raid_type,special", [
    (RaidGame, "boss_magma_breath"),
    (NaxxGame, "boss_nx_impale"),
    (SpireGame, "boss_spire_shear"),
])
def test_retry_and_real_casts_apply_damage_increase_once(raid_type, special):
    raid = raid_type()
    hero = raid.add_player_locked()
    raid._equip_bot_locked(hero, "warrior")
    raid._start_match_locked()
    now = time.monotonic()
    for _ in range(2):
        raid._enter_locked(1, retry=True)
        guard = next(iter(raid.enemies.values()))
        boss = raid._spawn_boss_locked(now)
        for source, key, factor in ((guard, "enemy_swing", 1.30),
                                    (boss, "enemy_swing", 1.40), (boss, special, 1.55)):
            raid._start_enemy_cast_locked(source, hero, key, now)
            untuned = raid.chamber.damage if source.boss else raid.guards[source.type]["damage"]
            expected = untuned * 1.10 * raid.enemy_attacks[key].get("power", 1) * factor
            assert raid.ground_effects[-1]["damage"] == pytest.approx(expected)
            raid._interrupt_enemy_locked(source)


def test_living_poison_keeps_fixed_hazard_damage():
    raid = NaxxGame()
    raid._enter_locked(11)
    poison = next(e for e in raid.enemies.values() if e.type == npc(16027))
    now = time.monotonic()
    raid._tick_guard(poison, None, now, 0)
    raid._tick_guard(poison, None, now + 1, 0)
    warning = raid.ground_effects[-1]
    assert warning["abilityId"] == "nx_flood"
    assert warning["damage"] == pytest.approx(44 * 1.30 * raid.guard_attacks["nx_flood"]["power"])
