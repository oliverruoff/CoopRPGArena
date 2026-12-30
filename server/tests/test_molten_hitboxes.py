"""The visible circle is the boundary for player attacks in Molten Core."""
import math
import time

import pytest

from app.game import Game
from app.molten_guards import FIRESWORN, GIANT, IMP
from app.raid import RaidGame
from app.raid_data import GARR, MAGMADAR, RAGNAROS


def fight(hero="warrior", kind=RAGNAROS):
    game = RaidGame()
    player = game.add_player_locked()
    game._equip_bot_locked(player, hero)
    game._start_match_locked()
    game.enemies.clear()
    enemy = game._spawn_locked(kind, 0, 0, time.monotonic())
    player.target_id = enemy.id
    player.x = 0
    return game, player, enemy


def test_combat_snapshot_pairs_each_model_with_its_actual_target_radius():
    game, _, _ = fight()
    for kind in game.bosses.keys() | game.guards.keys():
        enemy = game.spawn_enemy_locked(kind, {"x": 0, "z": 0}, slot=0)
        wire = game._enemy_dict(enemy)
        assert wire["hitRadius"] == enemy.hit_radius > 0
        assert wire["modelSize"] == enemy.model_size > 0
        if enemy.boss:
            assert enemy.model_size >= 3.7 and enemy.hit_radius >= 3
            assert enemy.attack_range > enemy.hit_radius
    game.wave["number"] = 9
    normal = game.spawn_enemy_locked(GIANT, slot=0)
    elite = game.spawn_enemy_locked(GIANT, slot=4)
    assert elite.hit_radius > normal.hit_radius and elite.model_size > normal.model_size
    assert game.spawn_enemy_locked(IMP).hit_radius < normal.hit_radius


@pytest.mark.parametrize("kind", [MAGMADAR, RAGNAROS, GIANT, IMP])
def test_auto_attack_and_strike_reach_only_to_the_near_edge(kind):
    game, hero, enemy = fight(kind=kind)
    now = time.monotonic()
    hero.auto_attack_at = 0
    hero.z = -(enemy.hit_radius + hero.stats["autoAttackRange"] + .01)
    game._tick_players_locked(now, 0)
    assert enemy.hp == enemy.max_health
    hero.z += .02
    game._tick_players_locked(now, 0)
    assert enemy.hp < enemy.max_health
    hp = enemy.hp
    hero.z = -(enemy.hit_radius + game.abilities["warrior_strike"]["range"] + .01)
    game._cast_ability_locked(hero, hero.ability_slots["warrior_strike"])
    assert enemy.hp == hp
    hero.z += .02
    game._cast_ability_locked(hero, hero.ability_slots["warrior_strike"])
    assert enemy.hp < hp


def test_ranged_cast_acquires_by_edge_and_checks_again_at_impact():
    game, hero, boss = fight("hunter")
    hero.target_id = None
    hero.z = -(boss.hit_radius + game.abilities["hunter_power_shot"]["range"] - .01)
    game._cast_ability_locked(hero, hero.ability_slots["hunter_power_shot"])
    assert hero.casting["targetId"] == boss.id
    hero.z -= .02
    game._tick_players_locked(hero.casting["endAt"] + .01, 0)
    assert boss.hp == boss.max_health and not hero.casting
    hero.z += .02
    game._finish_cast_locked(hero, "hunter_power_shot", boss.id, started_cast=True)
    assert boss.hp < boss.max_health


def test_charge_and_backstep_finish_outside_the_model():
    game, hero, boss = fight()
    charge = game.abilities["warrior_charge"]
    hero.z = -(boss.hit_radius + charge["range"] - .01)
    game._finish_cast_locked(hero, "warrior_charge", boss.id)
    assert hero.charge
    game._advance_charge_locked(hero, 1)
    assert not hero.charge and boss.hp < boss.max_health
    assert game._target_distance(hero, boss) == pytest.approx(charge["effects"][0]["stopDistance"])
    game, rogue, boss = fight("rogue")
    rogue.z = -boss.hit_radius - 3
    game._cast_ability_locked(rogue, rogue.ability_slots["rogue_backstep"])
    assert boss.hp < boss.max_health
    assert game._target_distance(rogue, boss) == pytest.approx(1.35)


def test_cone_checks_side_and_tip_and_does_not_fill_the_outer_corner():
    game, hero, boss = fight("mage")
    hero.facing = 0
    hero.z = 0
    cone = {"radius": 7, "angle": 80}

    def hits(distance, angle):
        boss.x = distance * math.sin(math.radians(angle))
        boss.z = distance * math.cos(math.radians(angle))
        return boss in game._cone_enemy_targets_locked(hero, cone)

    assert hits(7 + boss.hit_radius - .01, 0)
    assert not hits(7 + boss.hit_radius + .01, 0)
    assert hits(6, 65)
    assert not hits(7 + boss.hit_radius - .01, 65)
    assert not hits(6, 180)


def test_ground_damage_hits_on_overlap_without_extending_placement_range():
    game, hero, boss = fight("mage")
    ability = game.abilities["mage_blizzard"]
    radius = ability["effects"][0]["radius"]
    hero.z = -12
    hero.resource = hero.stats["maxResource"]
    game._cast_ground_ability_locked(hero, ability["id"], {"x": 0, "z": hero.z + ability["range"] + .1})
    assert not game.ground_effects
    game._cast_ground_ability_locked(hero, ability["id"], {"x": 0, "z": -radius - boss.hit_radius - .01})
    zone, = game.ground_effects
    game._tick_ground_effects_locked(zone["nextTick"])
    assert boss.hp == boss.max_health
    boss.z -= .02
    game._tick_ground_effects_locked(zone["nextTick"])
    assert boss.hp < boss.max_health


def test_outside_molten_core_range_and_snapshot_are_unchanged():
    game = Game()
    hero = game.add_player_locked()
    enemy = game.spawn_enemy_locked("goblin", {"x": 4, "z": 1})
    assert game._target_distance(hero, enemy) == game._distance(hero, enemy)
    assert not {"modelSize", "hitRadius"}.intersection(game._enemy_dict(enemy))


def test_garrs_guards_separate_without_displacing_a_cast_or_the_boss():
    game, hero, boss = fight(kind=GARR)
    now = time.monotonic()
    guard = game._spawn_locked(FIRESWORN, boss.x, boss.z, now)
    guard.alerted, guard.target_id = True, hero.id
    guard.casting = {"abilityId": "enemy_swing"}
    game._space_guards_locked(now, .05)
    assert game._distance(guard, boss) == 0
    guard.casting = None
    for _ in range(60):
        game._space_guards_locked(now, .05)
    assert game._distance(guard, boss) >= .78 * (guard.hit_radius + boss.hit_radius)
    assert (boss.x, boss.z) == (0, 0)
