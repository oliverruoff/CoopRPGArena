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
    raid._preview_locked(room)
    for unit in (*raid.guards, *raid.bosses):
        # Compare with the same room and roster passed directly to the shared
        # PvE spawner. Include special summons and multi-boss encounters.
        raid.enemies.clear()
        baseline = Game.spawn_enemy_locked(raid, unit, dict(x=0, z=0), slot=slot)
        tuned = raid.spawn_enemy_locked(unit, dict(x=0, z=0), slot=slot)
        assert tuned.boss == (unit in raid.bosses)
        assert tuned.elite == (slot == 4 and not tuned.boss)
        assert tuned.damage == pytest.approx(baseline.damage * 1.80)
        health_factor = 1.25 if tuned.boss or unit in raid.recurring_adds else 2.50
        assert tuned.hp == tuned.max_health == round(baseline.max_health * health_factor, 1)
        assert tuned.attack_interval == baseline.attack_interval


def test_two_damage_dealers_face_stronger_giants_and_level_up_before_next_pack():
    raid = RaidGame()
    hunter, mage = raid.add_player_locked(), raid.add_player_locked()
    raid._equip_bot_locked(hunter, "hunter")
    raid._equip_bot_locked(mage, "mage")
    raid._start_match_locked()
    giants = list(raid.enemies.values())
    assert len(giants) == 2 and hunter.level == mage.level == 4
    assert all(giant.hp == giant.max_health == 380 for giant in giants)
    mage.x, mage.z = giants[0].x, giants[0].z - 2
    now = time.monotonic()
    before = mage.hp
    raid._start_enemy_cast_locked(giants[0], mage, "enemy_swing", now)
    raid._resolve_warnings_locked(giants[0].casting["endAt"])
    assert before - mage.hp == pytest.approx(32.76 * 100 / (100 + mage.stats["armor"]))

    for giant in giants:
        raid._kill_enemy_locked(giant.id, hunter.id)
    assert raid.pack == 2 and hunter.level == mage.level == 5
    imp = next(iter(raid.enemies.values()))
    assert imp.max_health == 106
    assert imp.damage == pytest.approx(6 * 1.80 * 1.10)
    raid._enter_locked(1, retry=True)
    retried = next(iter(raid.enemies.values()))
    assert retried.max_health == 402.8
    assert retried.damage == pytest.approx(giants[0].damage * 1.10)


@pytest.mark.parametrize("raid_type", (RaidGame, NaxxGame, SpireGame))
def test_spawn_uses_mean_level_of_connected_party_including_bots(raid_type):
    raid = raid_type()
    hero = raid.add_player_locked()
    bot = raid.add_player_locked(bot=True)
    absent = raid.add_player_locked()
    for p in (hero, bot, absent):
        raid._equip_bot_locked(p, "hunter")
    raid._start_match_locked()
    absent.disconnected_at = time.monotonic()
    spectator = raid.add_player_locked()
    assert spectator.spectator
    spectator.level = absent.level = 60
    # Keep room, slot and party size fixed while only the levels change.
    for unit, hp_rate, damage_rate in ((raid.chamber.packs[0][0], .06, .10), (raid.chamber.boss, .02, .05)):
        hero.level = bot.level = 4
        first = raid.spawn_enemy_locked(unit, dict(x=0, z=0), slot=0)
        hp, damage = first.max_health, first.damage
        hero.level, bot.level = 20, 29
        later = raid.spawn_enemy_locked(unit, dict(x=0, z=0), slot=0)
        assert later.hp == later.max_health == pytest.approx(hp * (1 + 20.5 * hp_rate), abs=.1)
        assert later.damage == pytest.approx(damage * (1 + 20.5 * damage_rate))
        assert (first.hp, first.max_health, first.damage) == (hp, hp, damage)


def test_recurring_crypt_guards_gain_less_health_but_hit_as_hard_as_reavers():
    raid = NaxxGame()
    for hero in ("warrior", "mage", "priest"):
        raid._equip_bot_locked(raid.add_player_locked(), hero)
    raid._start_match_locked()
    raid._preview_locked(1)
    for _ in raid.chamber.packs:
        for eid in list(raid.enemies):
            raid._kill_enemy_locked(eid)
    # Crypt Guard and Crypt Reaver share the heavy profile. Only the guard
    # respawns every Locust Swarm and releases two scarabs on death.
    guard = next(e for e in raid.enemies.values() if e.type == npc(16573))
    reaver = raid.spawn_enemy_locked(npc(15978))
    assert guard.max_health == round(141 * 2.2 * 1.25 * 1.04, 1)
    assert guard.max_health < reaver.max_health / 2
    assert guard.damage == pytest.approx(reaver.damage)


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
    hero.level = 24
    if isinstance(raid, NaxxGame):
        raid._preview_locked(1)
    now = time.monotonic()
    for _ in range(2):
        raid._enter_locked(1, retry=True)
        guard = next(iter(raid.enemies.values()))
        boss = raid._spawn_boss_locked(now)
        for source, key, factor in ((guard, "enemy_swing", 1.30),
                                    (boss, "enemy_swing", 1.40), (boss, special, 1.55)):
            raid._start_enemy_cast_locked(source, hero, key, now)
            untuned = raid.chamber.damage if source.boss else raid.guards[source.type]["damage"]
            # Solo growth is a quarter of the group rate for the 20 earned levels.
            growth = 1.25 if source.boss else 1.50
            expected = untuned * 1.80 * growth * raid.enemy_attacks[key].get("power", 1) * factor
            assert raid.ground_effects[-1]["damage"] == pytest.approx(expected)
            raid._interrupt_enemy_locked(source)


def test_living_poison_keeps_fixed_hazard_damage():
    raid = NaxxGame()
    raid._preview_locked(11)
    poison = next(e for e in raid.enemies.values() if e.type == npc(16027))
    now = time.monotonic()
    raid._tick_guard(poison, None, now, 0)
    raid._tick_guard(poison, None, now + 1, 0)
    warning = raid.ground_effects[-1]
    assert warning["abilityId"] == "nx_flood"
    assert warning["damage"] == pytest.approx(44 * 1.30 * raid.guard_attacks["nx_flood"]["power"])
