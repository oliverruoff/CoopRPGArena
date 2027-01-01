"""Arena classes in the wave map, with the original party and progression."""
import time

import pytest

from app import combat_stats, tactics
from app.encounters import wave_plan, wave_roster
from app.game import Game


@pytest.fixture
def clock(monkeypatch):
    tick = [1234.]
    monkeypatch.setattr(time, "monotonic", lambda: tick[0])
    return tick


def party(*heroes):
    game = Game()
    for hero in heroes:
        p = game.add_player_locked()
        combat_stats.equip(p, hero, "tank" if hero == "paladin" else "damage")
    game._start_match_locked()
    game.map_objects.clear()
    game.enemies.clear()
    return game


def test_mirror_preserves_gear_upgrades_and_spells_without_sharing_state(clock):
    game = party("paladin", "hunter", "shaman", "mage")
    tank, hunter, healer, absent = game.players.values()
    healer.is_bot, healer.bot_role = True, "healer"
    absent.disconnected_at = clock[0]
    game.add_player_locked()  # Late spectator.
    game._give_xp_locked(hunter, 300)
    game._choose_upgrade_locked(hunter, "attack_power")
    game._choose_upgrade_locked(hunter, "learn:hunter_quick_shot")
    game._set_ability_slot_locked(hunter, "hunter_quick_shot", 5)
    tank.dead, tank.hp = True, 0
    game._start_wave_locked(6)
    assert not tank.dead
    mirrors = list(game.enemies.values())
    assert len(mirrors) == 3
    assert mirrors[0].combat_role == mirrors[0].bot_role == "tank"
    assert mirrors[2].bot_role == "healer"
    for hero, clone in zip((tank, hunter, healer), mirrors):
        assert clone.is_bot and clone.class_id == hero.class_id
        assert clone.stats == hero.stats and clone.stats is not hero.stats
        assert clone.level == hero.level and clone.stat_ranks == hero.stat_ranks
        assert clone.abilities == hero.abilities and clone.ability_slots == hero.ability_slots
        assert clone.hp == hero.stats["maxHealth"]
        assert clone.id not in game.players and clone.legacy is not hero.legacy
    hunter.stats["attackPower"] += 9
    assert mirrors[1].stats["attackPower"] != hunter.stats["attackPower"]
    state = game._snapshot_locked(tank.id)
    assert state["wave"]["special"] == "mirror" and not state["wave"]["hazard"]
    assert set(state["matchStats"]) == set(game.players)
    assert state["enemies"][mirrors[0].id]["combatRole"] == "tank"
    assert state["enemies"][mirrors[1].id]["abilitySlots"]["hunter_quick_shot"] == 5


@pytest.mark.parametrize("wave", [9, 19, 59, 109])
def test_random_class_draw_has_one_comparable_build_per_party_member(monkeypatch, wave):
    game = party("hunter", "hunter")
    for player in game.players.values():
        game._give_xp_locked(player, 6000)
    monkeypatch.setattr("app.wave_duel.random.shuffle", lambda deck: deck.sort())
    game._start_wave_locked(wave)
    assert game.wave["special"] == "challengers"
    assert [bot.class_id for bot in game.enemies.values()] == sorted(game.classes)[:2]
    for bot, player in zip(game.enemies.values(), game.players.values()):
        assert bot.level == player.level and len(bot.ability_slots) > 1
        assert all(game.abilities[key]["classId"] == bot.class_id for key in bot.abilities)
        assert bot.hp == bot.stats["maxHealth"] and not bot.pending_upgrades


@pytest.mark.parametrize("hero", ["warrior", "paladin", "hunter", "druid", "priest",
                                  "mage", "shaman", "rogue", "warlock", "deathknight"])
def test_solo_mirror_engages_and_damages_with_real_arena_attacks(clock, hero):
    game = party(hero)
    player, = game.players.values()
    game._start_wave_locked(56)
    clone, = game.enemies.values()
    assert clone.class_id == player.class_id
    for _ in range(300):
        clock[0] += .05
        game._tick_enemies_locked(clock[0], .05)
        game._tick_ground_effects_locked(clock[0])
        if player.damage_taken:
            break
    assert player.damage_taken > 0
    assert any(e.get("targetId") == player.id and e.get("sourceId") == clone.id
               and e["type"] == "damage" and (e["abilityId"] == "auto_attack" or e["abilityId"].startswith(hero + "_"))
               for e in game.events)
    assert not any(e.get("telegraph") for e in game.ground_effects)


def test_healer_mirror_uses_arena_target_selection_and_heals_its_own_team(clock):
    game = party("priest", "warrior")
    priest, warrior = game.players.values()
    priest.is_bot, priest.bot_role = True, "healer"
    game._start_wave_locked(6)
    medic, patient = game.enemies.values()
    priest.x = warrior.x = 0
    medic.x = patient.x = 6
    medic.z = patient.z = 0
    patient.hp = warrior.hp = 5
    for _ in range(80):
        clock[0] += .05
        game._tick_enemies_locked(clock[0], .05)
        if medic.healing_done:
            break
    assert patient.hp > 5 and medic.healing_done > 0 and warrior.hp <= 5


@pytest.mark.parametrize("number", [6, 9])
def test_aoe_kills_award_exact_pack_xp_once_and_return_to_regular_combat(clock, number):
    game = party("paladin", "hunter")
    player, ally = game.players.values()
    player.abilities.append("paladin_divine_storm")
    player.ability_slots["paladin_divine_storm"] = 2
    game._start_wave_locked(number)
    roster = wave_roster(wave_plan(game.waves_data, number), number, 2)
    xp = game._wave_xp_locked(roster)
    assert sum(e.xp for e in game.enemies.values()) == xp
    for target in game.enemies.values():
        target.hp, target.x, target.z = 1, player.x, player.z
    game._cast_ability_locked(player, 2)
    assert game.wave["state"] == "break" and game.duel is None
    assert player.kills == 2 and not game.enemies
    assert player.legacy.run.waves == ally.legacy.run.waves == 1
    assert ally.xp + sum(game._level_xp(i) for i in range(1, ally.level)) == xp
    assert not player.team and not ally.team and not game.ground_effects
    game._start_wave_locked(number + 1)
    assert game.duel is None and all(e.type != "challenger" for e in game.enemies.values())
    game._tick_enemies_locked(clock[0], .05)


def test_mirror_buff_expiry_retains_permanent_power_and_form(clock):
    game = party("druid")
    player, = game.players.values()
    game._give_xp_locked(player, 100)
    game._choose_upgrade_locked(player, "attack_power")
    game._apply_shapeshift_locked(player, game.abilities["druid_bear_form"]["effects"][0])
    original = player.stats.copy()
    tactics.apply_stats(game, player, player, tactics.KINGS, tactics.KING_STATS, 2, clock[0], False)
    game._start_wave_locked(6)
    clone, = game.enemies.values()
    assert clone.bot_role == "tank" and clone.stats == player.stats
    for actor in (clone, player):
        game.duel._expire_buffs_locked(actor, clock[0] + 3)
        assert actor.stats == pytest.approx(original)
        assert actor.shapeshift_form == "bear"


def test_rejoin_can_cast_immediately_without_creating_an_extra_opponent(clock):
    game = party("warrior", "paladin")
    _, hero = game.players.values()
    hero.disconnected_at = clock[0]
    game._start_wave_locked(6)
    target, = game.enemies.values()
    assert hero.id not in game.duel.players
    assert game.add_player_locked(hero.reconnect_token) is hero
    assert game.duel.players[hero.id] is hero and hero.team == "blue"
    target.x, target.z = hero.x, hero.z + 1
    hero.target_id = target.id
    game._cast_ability_locked(hero, 1)
    assert target.hp < target.max_health and len(game.enemies) == 1


def test_ice_block_retains_original_expiry_across_mirror_wave(clock):
    game = party("mage")
    hero, = game.players.values()
    end = clock[0] + 4
    game._upsert_active_effect_locked(hero, hero.id, tactics.ICE_BLOCK, "buff", 4, clock[0])
    hero.stat_buffs.append({"abilityId": tactics.ICE_BLOCK, "endAt": end})
    game._start_wave_locked(6)
    assert hero.stun_until == hero.shield_until == end
    assert game._snapshot_locked(hero.id)["players"][hero.id]["iceBlocked"]
    game._kill_enemy_locked(next(iter(game.enemies)), hero.id)
    assert not hero.shield and not hero.stun_until
    assert game._is_ice_blocked_locked(hero, end - .1)
    assert not game._is_ice_blocked_locked(hero, end)
