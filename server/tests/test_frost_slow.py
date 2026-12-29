import math
import time

import pytest

from app import tactics
from app.game import Game
from app.pvp_game import PvPGame


@pytest.fixture
def arena(monkeypatch):
    clock = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: clock[0])
    game = PvPGame()
    attacker, mage = game.add_player_locked(), game.add_player_locked()
    game.match_state, game.selected_arena = "running", "skyreach"
    for player, hero, team in [(attacker, "warrior", "red"), (mage, "mage", "blue")]:
        player.team, player.class_id = team, hero
        game._preview_stats_locked(player)
        player.stats["critChance"] = 0
        player.resource, player.hp = 100, player.stats["maxHealth"]
    attacker.x = 1
    tactics.grant_frost_shield(game, mage, 50, 6, clock[0], True)
    return game, attacker, mage, clock


def test_absorbed_and_shield_breaking_hits_slow_but_later_hits_do_not(arena):
    game, warrior, mage, clock = arena
    hp = mage.hp
    game._damage_locked(warrior, mage, 20, "physical", "auto_attack")
    assert mage.hp == hp and warrior.slow_percent == .25 and warrior.slow_until == 102.5
    clock[0] += 1
    game._damage_locked(warrior, mage, 90, "physical", "warrior_strike")
    assert mage.hp < hp and not tactics.frost_shield_active(mage, clock[0])
    assert warrior.slow_until == 103.5
    clock[0] += 1
    game._damage_locked(warrior, mage, 10, "physical", "auto_attack")
    assert warrior.slow_until == 103.5
    warrior.input = {"right": True}
    for stamp, factor in [(103.49, .75), (103.5, 1)]:
        clock[0] = stamp
        x = warrior.x
        game._tick_player_locked(warrior, clock[0], .1)
        assert warrior.x - x == pytest.approx(warrior.stats["moveSpeed"] * .1 * factor)
    assert not tactics.active(warrior, tactics.FROST_SHIELD, clock[0])


def test_frost_slow_does_not_extend_a_stronger_root(arena):
    game, warrior, mage, clock = arena
    tactics.slow(game, mage, warrior, tactics.WILD, 1, 1.2, clock[0], True)
    game._damage_locked(warrior, mage, 10, "physical", "auto_attack")
    assert warrior.slow_percent == 1 and warrior.slow_until == 101.2
    game._expire_buffs_locked(warrior, 101.2)
    assert warrior.slow_percent == .25 and warrior.slow_until == 102.5
    game._expire_buffs_locked(warrior, 102.5)
    assert not warrior.slow_percent


@pytest.mark.parametrize("hero,skill", [
    ("rogue", "rogue_backstep"), ("hunter", "hunter_raptor_strike"), ("deathknight", "deathknight_rune_strike"),
])
def test_direct_melee_skills_trigger_slow(arena, hero, skill):
    game, attacker, mage, clock = arena
    attacker.class_id = hero
    game._preview_stats_locked(attacker)
    attacker.x = 5 if skill == "rogue_backstep" else 1
    game._finish_cast_locked(attacker, skill, mage.id, None, False)
    debuff = tactics.active(attacker, tactics.FROST_SHIELD, clock[0], mage.id)
    assert debuff["kind"] == "debuff" and attacker.slow_until == 102.5
    assert not tactics.frost_shield_active(attacker, clock[0])
    tactics.clear_slows(game, attacker, clock[0], True)
    assert not attacker.slow_percent and not tactics.active(attacker, tactics.FROST_SHIELD, clock[0])


@pytest.mark.parametrize("skill", ["auto_attack", "hunter_quick_shot", "mage_frostbolt", "warrior_thunder_clap",
                                    "rogue_poisoned_blades", "warlock_summon_imp"])
def test_point_blank_ranged_spells_area_and_periodic_hits_do_not_chill(arena, skill):
    game, attacker, mage, _ = arena
    attacker.class_id = "hunter" if skill == "auto_attack" else game.abilities[skill]["classId"]
    game._preview_stats_locked(attacker)
    game._damage_locked(attacker, mage, 10, "physical", skill, periodic=skill == "rogue_poisoned_blades")
    assert not attacker.slow_until


def test_immunity_and_expired_shields_do_not_chill(arena):
    game, attacker, mage, clock = arena
    mage.shield = 999999
    game._damage_locked(attacker, mage, 10, "physical", "auto_attack")
    assert not attacker.slow_until
    mage.shield = 0
    clock[0] += 6
    game._damage_locked(attacker, mage, 10, "physical", "auto_attack")
    assert not attacker.slow_until


@pytest.mark.parametrize("skill", ["hunter_call_wolf", "shaman_spirit_wolves", tactics.ARMY,
                                    tactics.SUCCUBUS, "mage_mirror_image"])
def test_only_melee_companions_are_slowed_never_the_owner(arena, skill):
    game, owner, mage, clock = arena
    owner.class_id = game.abilities[skill]["classId"]
    game._preview_stats_locked(owner)
    tactics.summon(game, owner, skill, clock[0], True)
    pet = owner.battle.summons[0]
    pet.attack_at, pet.x, pet.z = 0, 1, 0
    tactics.tick_summons(game, owner, clock[0], 0, True)
    assert not owner.slow_until
    if skill == "mage_mirror_image":
        assert not pet.slow_until
        return
    assert pet.slow_percent == .25 and pet.slow_until == 102.5
    owner.target_id = None
    mage.x, owner.x = 20, -10
    for stamp, speed in [(101., .75), (102.5, 1.)]:
        x, z = pet.x, pet.z
        tactics.tick_summons(game, owner, stamp, .05, True)
        distance = math.hypot(pet.x - x, pet.z - z)
        assert distance == pytest.approx((5.2 if pet.kind == "ghoul" else 7) * .05 * speed)
    assert not pet.slow_percent


@pytest.mark.parametrize("hero,attack,melee", [
    ("goblin", "enemy_swing", True), ("lancer", "enemy_pierce", True), ("archer", "enemy_volley", False),
    ("sorcerer", "enemy_bolt", False), ("warden", "enemy_quake", False),
])
def test_coop_melee_slow_follows_the_actual_impact(hero, attack, melee):
    game = Game()
    mage = game.add_player_locked()
    mage.class_id = "mage"
    game._start_match_locked()
    game.map_objects.clear()
    mage.x = mage.z = 0
    source = game.spawn_enemy_locked(hero, {"x": 1, "z": 0})
    now = time.monotonic()
    tactics.grant_frost_shield(game, mage, 1, 6, now, False)
    game._start_enemy_cast_locked(source, mage, attack, now)
    impact = source.casting["endAt"]
    assert not source.slow_until
    game._resolve_warnings_locked(impact)
    assert not tactics.frost_shield_active(mage, impact)
    assert source.slow_until == (impact + 2.5 if melee else 0)
    assert source.slow_percent == (.25 if melee else 0)
    if melee:
        for stamp, factor in [(impact + 2.49, .75), (impact + 2.5, 1.)]:
            x = source.x
            game._advance_enemy_locked(source, 10, 0, stamp, .1)
            assert source.x - x == pytest.approx(source.move_speed * .1 * factor)
