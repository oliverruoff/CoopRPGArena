"""Resolve the telegraphs against real raid builds, not synthetic damage packets."""
import time

import pytest

from app.game import Game
from app.molten import MoltenCore
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.spire import SpireGame


def encounter(kind, room):
    raid = kind()
    mage, warrior = raid.add_player_locked(), raid.add_player_locked()
    mage.bot_role, warrior.bot_role = "damage", "tank"
    raid._equip_bot_locked(mage, "mage")
    raid._equip_bot_locked(warrior, "warrior")
    raid._start_match_locked()
    raid._preview_locked(room)
    raid.enemies.clear()
    boss = raid._spawn_boss_locked(time.monotonic())
    boss.target_id, boss.alerted = warrior.id, True
    mage.x, mage.z = warrior.x, warrior.z = boss.x, boss.z - 5
    return raid, boss, mage, warrior


def impact(game, boss, target, key, now):
    hp = target.hp
    game._start_enemy_cast_locked(boss, target, key, now)
    assert boss.casting["abilityId"] == key
    end = boss.casting["endAt"]
    game._resolve_warnings_locked(end - .01)
    assert target.hp == hp
    boss.casting = None
    game._resolve_warnings_locked(end)
    return end


@pytest.mark.parametrize("kind,room,key", [
    (MoltenCore, 2, "boss_magma_breath"),
    (MoltenCore, 6, "boss_arcane_explosion"),
    (NaxxGame, 1, "boss_nx_impale"),
    (NaxxGame, 13, "boss_nx_lightning"),
    (SpireGame, 1, "boss_spire_shear"),
    (SpireGame, 1, "boss_spire_ribbon"),
])
def test_two_separate_impacts_kill_unhealed_mage_but_tank_survives(kind, room, key):
    raid, boss, mage, tank = encounter(kind, room)
    end = impact(raid, boss, mage, key, time.monotonic())
    assert 0 < mage.hp < mage.stats["maxHealth"] / 2
    assert tank.stats["maxHealth"] / 2 < tank.hp < tank.stats["maxHealth"]
    first = tank.hp
    impact(raid, boss, mage, key, end + 1)
    assert mage.dead and mage.hp == 0 and mage.deaths == 1
    assert not tank.dead and 0 < tank.hp < first


@pytest.mark.parametrize("kind,room,key", [
    (NaxxGame, 1, "boss_nx_impale"),
    (NaxxGame, 13, "boss_nx_lightning"),
    (MoltenCore, 6, "boss_arcane_explosion"),
    (SpireGame, 1, "boss_spire_ribbon"),
])
def test_build_mitigation_and_shields_work_independently_of_role_label(kind, room, key):
    raid, boss, mage, tank = encounter(kind, room)
    end = impact(raid, boss, mage, key, time.monotonic())
    losses = [p.stats["maxHealth"] - p.hp for p in (mage, tank)]
    mage.bot_role, tank.bot_role = "tank", "damage"
    for p in (mage, tank):
        p.hp = p.stats["maxHealth"]
    end = impact(raid, boss, mage, key, end + 1)
    assert [p.stats["maxHealth"] - p.hp for p in (mage, tank)] == pytest.approx(losses)

    mage.stats["armor"] += 100
    tank.shield, tank.shield_until = 30, end + 20
    for p in (mage, tank):
        p.hp = p.stats["maxHealth"]
    impact(raid, boss, mage, key, end + 1)
    assert 0 < mage.stats["maxHealth"] - mage.hp < losses[0]
    assert tank.shield == 0
    assert tank.stats["maxHealth"] - tank.hp == pytest.approx(losses[1] - 30)


@pytest.mark.parametrize("kind,room", [(MoltenCore, 2), (NaxxGame, 1), (SpireGame, 1)])
def test_boss_auto_attack_is_separate_from_specials(kind, room):
    raid, boss, mage, tank = encounter(kind, room)
    raid._enemy_auto_attack_locked(boss, mage, time.monotonic())
    assert 0 < mage.damage_taken < mage.stats["maxHealth"] / 3
    assert not tank.damage_taken and not raid.ground_effects


@pytest.mark.parametrize("kind", [MoltenCore, NaxxGame, SpireGame])
def test_raid_boss_does_not_gain_wave_pursuit_shots(kind):
    raid, boss, mage, tank = encounter(kind, 1)
    raid.map_objects.clear()
    now = time.monotonic()
    mage.z = tank.z = boss.z - 18
    boss.auto_attack_at, boss.special_attack_at = now, now + 30
    raid._tick_enemies_locked(now, .05)
    assert boss.auto_attack_at == now
    assert not any(e["type"] == "auto_attack" and e["sourceId"] == boss.id for e in raid.events)


def test_wave_boss_warning_triples_damage_before_mitigation_and_caps_at_ninety_percent():
    game = Game()
    hero = game.add_player_locked()
    hero.class_id = "mage"
    game._start_match_locked()
    game.enemies.clear()
    game._start_wave_locked(10)
    boss = next(e for e in game.enemies.values() if e.boss)
    key = "boss_triple_meteor"
    # Keep the first strike below the level-one mage's health cap.
    boss.damage = 10
    end = impact(game, boss, hero, key, time.monotonic())
    raw = 3 * boss.damage * game.enemy_attacks[key]["power"]
    assert hero.damage_taken == pytest.approx(game._mitigate(raw, hero.stats["armor"]))
    boss.damage *= 100
    hp = hero.hp = hero.stats["maxHealth"]
    impact(game, boss, hero, key, end + 1)
    assert hp - hero.hp == pytest.approx(hp * .90)


@pytest.mark.parametrize("kind", [MoltenCore, NaxxGame, SpireGame])
def test_defensive_raid_builds_stay_distinct_without_hidden_role_mitigation(kind):
    game = kind()
    def effective_health(hero):
        return hero.stats["maxHealth"] * (1 + hero.stats["armor"] / 100)

    tanks = []
    for name in ("warrior", "paladin", "deathknight", "druid"):
        tank = game.add_player_locked(bot=True)
        tank.bot_role = "tank"
        game._equip_bot_locked(tank, name)
        if name == "druid":
            game._apply_shapeshift_locked(tank, game.abilities["druid_bear_form"]["effects"][0])
        if name == "deathknight":
            tank.resource = tank.stats["maxResource"]
            game._finish_cast_locked(tank, "deathknight_frost_presence", tank.id)
        tanks.append(tank)
    for name in ("mage", "priest", "warlock", "rogue", "warrior", "paladin", "deathknight", "druid"):
        hero = game.add_player_locked(bot=True)
        hero.bot_role = "damage"
        game._equip_bot_locked(hero, name)
        spells = [item for item in hero.build if item.startswith("spell:")]
        for health in range(5):
            hero.build = spells + ["stat:max_health"] * health + ["stat:armor"] * (4 - health)
            assert game._valid_build_locked(hero)
            game._preview_stats_locked(hero)
            assert hero.stats["armor"] < min(t.stats["armor"] for t in tanks)
            assert effective_health(hero) < min(effective_health(t) for t in tanks)


def test_raid_defenses_do_not_change_arena_or_wave_class_stats():
    arena, waves = PvPGame(), Game()
    raid = MoltenCore()
    for name, armor in [("mage", 6), ("warlock", 8), ("priest", 8), ("rogue", 10)]:
        for game in (arena, waves):
            assert game.classes[name]["baseStats"]["armor"] == armor
        assert raid.classes[name]["baseStats"]["armor"] < armor + 16
    assert arena.damage_multiplier == .64
