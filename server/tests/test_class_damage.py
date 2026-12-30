import time
from types import SimpleNamespace

import pytest

from app import tactics
from app.game import Game
from app.pvp_game import PvPGame


@pytest.fixture(params=[Game, PvPGame], ids=["pve", "pvp"])
def fight(request, hero):
    game = request.param()
    attacker = game.add_player_locked()
    attacker.class_id = hero
    if isinstance(game, PvPGame):
        target = game.add_player_locked()
        attacker.team, target.team = "blue", "red"
        target.class_id = "warrior"
        game.match_state, game.selected_arena = "running", "skyreach"
        for player in (attacker, target):
            player.spectator = False
            game._preview_stats_locked(player)
        target.stats.update(armor=0, resistance=0)
    else:
        game._start_match_locked()
        game.map_objects.clear()
        target = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
        target.armor = target.resistance = 0
    target.hp, target.x, target.z = 1000, 1, 0
    attacker.x = attacker.z = attacker.auto_attack_at = 0
    attacker.hp = attacker.resource = 100
    attacker.target_id = target.id
    attacker.stats.update(attackPower=40, critChance=0)
    return game, attacker, target


@pytest.mark.parametrize("hero,coop_factor,arena_factor", [
    ("hunter", .925 * 1.08, .85 * 1.08),
    ("rogue", .925, .85),
    ("warrior", 1, 1),
])
@pytest.mark.parametrize("critical", [False, True])
def test_auto_scales_base_and_power_once_including_crits(fight, hero, coop_factor, arena_factor, critical):
    game, actor, target = fight
    actor.stats.update(critChance=int(critical), critMultiplier=2)
    pvp = isinstance(game, PvPGame)
    if pvp:
        game._tick_player_locked(actor, time.monotonic(), .05)
    else:
        game._tick_players_locked(time.monotonic(), .05)
    factor = arena_factor * .64 if pvp else coop_factor
    raw = actor.stats["autoAttackDamage"] + 40 * .35
    assert 1000 - target.hp == pytest.approx(raw * (2 if critical else 1) * factor)


@pytest.mark.parametrize("hero,key", [
    ("hunter", "hunter_power_shot"), ("rogue", "rogue_backstep"),
    ("hunter", "hunter_explosive_shot"), ("rogue", "rogue_poisoned_blades"),
])
def test_direct_and_periodic_damage_use_one_class_modifier_each(fight, hero, key):
    game, actor, target = fight
    pvp = isinstance(game, PvPGame)
    if pvp:
        game._finish_cast_locked(actor, key, target.id, None, False)
    else:
        game._finish_cast_locked(actor, key, target.id)

    def damage(effect):
        return (effect["amount"] + 40 * effect["scaling"]["coefficient"]) * (.95 * .64 if pvp else .975)

    effects = game.abilities[key]["effects"]
    assert 1000 - target.hp == pytest.approx(damage(effects[0]))
    if len(effects) == 2:
        before = target.hp
        tick = game._tick_periodics_locked if pvp else game._tick_dots_locked
        tick(target, time.monotonic() + 1.1)
        assert before - target.hp == pytest.approx(damage(effects[1]))


def test_blade_flurry_keeps_ability_id_for_class_damage():
    game = Game()
    actor = game.add_player_locked()
    actor.class_id = "rogue"
    game._start_match_locked()
    game.map_objects.clear()
    actor.x = actor.z = 0
    actor.stats.update(critChance=0, attackPower=40)
    enemy = game.spawn_enemy_locked("brute", {"x": 1, "z": 0})
    enemy.armor = 0
    before = enemy.hp
    game._finish_cast_locked(actor, "rogue_blade_flurry", actor.id)
    game._tick_player_auras_locked(actor, time.monotonic())
    assert before - enemy.hp == pytest.approx((6 + 40 * .16) * .975)


@pytest.mark.parametrize("key,factor", [("auto_attack", .918), ("hunter_power_shot", .95)])
def test_pvp_attacks_on_summons_use_same_damage_factors(key, factor):
    game = PvPGame()
    actor = game.add_player_locked()
    actor.class_id = "hunter"
    pet = SimpleNamespace(hp=100, id="enemy:pet:1", x=1, z=0)
    tactics.hit_pet(game, actor.id, pet, 100 * game.damage_multiplier, key)
    assert pet.hp == pytest.approx(100 - 64 * factor)
