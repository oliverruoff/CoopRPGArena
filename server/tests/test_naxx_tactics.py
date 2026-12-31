"""Position, threat and timing regressions for the Naxxramas encounters."""
import time

import pytest

from app import tactics
from app.encounters import in_danger
from app.naxx import NaxxGame
from app.naxx_data import npc


@pytest.fixture
def clock(monkeypatch):
    tick = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: tick[0])
    return tick


def fight(n):
    game = NaxxGame()
    party = [game.add_player_locked() for _ in range(3)]
    party[0].bot_role = party[1].bot_role = "tank"
    for hero, role in zip(party, ("warrior", "paladin", "priest")):
        game._equip_bot_locked(hero, role)
    game._start_match_locked()
    game._preview_locked(n)
    game.enemies.clear()
    boss = game._spawn_boss_locked(time.monotonic())
    boss.x, boss.z = 0, 10
    for actor in game.enemies.values():
        actor.alerted, actor.target_id = True, party[0].id
    for index, hero in enumerate(party):
        hero.x, hero.z = index, 7
        hero.hp = hero.stats["maxHealth"] = 1000
        hero.stats.update(armor=0, critChance=0)
    return game, boss, party


def land(game, boss, clock):
    clock[0] = boss.casting["endAt"]
    boss.casting = None
    game._resolve_warnings_locked(clock[0])


def test_tank_build_holds_aggro_and_moving_melee_strike_hits_only_one_player(clock):
    game, boss, (tank, _, priest) = fight(1)
    tank.ability_slots["warrior_taunting_blow"] = 2
    game._damage_enemy_locked(priest, boss, 65, "physical", 1)
    game._damage_enemy_locked(tank, boss, 20, "physical", 1)
    assert boss.target_id == tank.id
    game._start_enemy_cast_locked(boss, tank, "enemy_swing", clock[0])
    tank.x = priest.x = -3
    game._resolve_warnings_locked(clock[0] + .1)
    assert game.ground_effects[-1]["x"] == -3
    land(game, boss, clock)
    assert tank.hp < priest.hp == 1000
    assert not game.ground_effects


def test_patchwerk_hateful_strike_requires_off_tank_even_with_healthier_main_tank(clock):
    game, boss, (main, backup, healer) = fight(10)
    backup.hp = 900
    healer.z = -9
    boss.threat = {main.id: 900, backup.id: 700, healer.id: 800}
    game._start_enemy_cast_locked(boss, main, "boss_nx_hateful", clock[0])
    assert boss.casting["targetId"] == backup.id
    assert "Hateful" in game._snapshot_locked(backup.id)["raid"]["objective"]
    backup.x, backup.z = main.x, main.z
    land(game, boss, clock)
    assert backup.hp < 900 and main.hp == healer.hp == 1000
    backup.z = -11
    game._start_enemy_cast_locked(boss, main, "boss_nx_hateful", clock[0])
    assert boss.casting["targetId"] == main.id


def test_icebolt_builds_shared_cover_until_breath_even_if_no_target_is_visible(clock):
    game, dragon, (a, b, c) = fight(14)
    game.map_objects.clear()
    revision = game._map_revision
    a.x, a.z = 10, 0
    b.x, b.z = 0, 0
    c.x, c.z = -10, 0
    game._start_enemy_cast_locked(dragon, a, "boss_nx_icebolt", clock[0])
    frozen = game.players[dragon.casting["targetId"]]
    land(game, dragon, clock)
    assert game._map_revision == revision + 1 and len(game.map_objects) == 1
    block, = game.map_objects
    assert block["type"] == "ice" and block["blocksMovement"] and block["blocksSight"]
    assert tactics.active(frozen, "boss_nx_icebolt", clock[0])
    exposed, protected = [p for p in (a, b, c) if p != frozen]
    outside = exposed.x, exposed.z
    for player in (exposed, protected):
        player.x, player.z = frozen.x, frozen.z - 1
        assert game._line_of_sight_blocked_locked(dragon.x, dragon.z, player.x, player.z)
    dragon.last_special = "boss_nx_icebolt"
    game._tick_boss_special_locked(dragon, clock[0] + 3.6)
    assert dragon.casting["abilityId"] == "boss_nx_breath"
    exposed.x, exposed.z = outside
    land(game, dragon, clock)
    assert not protected.dead and not frozen.dead and exposed.dead
    assert not game.map_objects and game._map_revision == revision + 2
    assert not tactics.active(frozen, "boss_nx_icebolt", clock[0])


def test_sapphiron_bot_still_crossing_the_lair_prepares_on_icebolt(clock):
    game = NaxxGame()
    hero = game.add_player_locked()
    bot = game.add_player_locked(bot=True)
    game._equip_bot_locked(hero, "hunter")
    game._equip_bot_locked(bot, "mage")
    game._start_match_locked()
    game.choosing = False
    game.cleared = set(range(1, 14))
    game.sealed = {3, 6, 9, 13}
    game._travel(14)
    dragon = game._boss()
    assert game._distance(hero, dragon) > 65
    hero.x, hero.z = 0, -5
    bot.x, bot.z = 44, 0
    bot.hp = bot.stats["maxHealth"] = 1000
    dragon.alerted, dragon.target_id = True, hero.id
    dragon.last_special = "boss_nx_icebolt"
    dragon.special_attack_at = clock[0] + 2.1
    for _ in range(136):
        clock[0] = round(clock[0] + .05, 4)
        game._tick_players_locked(clock[0], .05)
        game._tick_enemies_locked(clock[0], .05)
        game._tick_ground_effects_locked(clock[0])
    assert not bot.dead and hero.dead
    assert game._line_of_sight_blocked_locked(dragon.x, dragon.z, bot.x, bot.z)


@pytest.mark.parametrize("dispel", [False, True])
def test_curse_explodes_near_its_current_carrier_unless_dispelled(clock, dispel):
    game, boss, (carrier, neighbour, healer) = fight(4)
    curse = dict(abilityId="boss_nx_plague", school="shadow")
    game._warning_damage_locked(carrier, curse, boss, 1, clock[0])
    carrier.x, neighbour.x, healer.x = -6, -5, 6
    if dispel:
        game._use_counter_locked(healer, clock[0], ("dispel", carrier, "boss_nx_plague"))
    clock[0] += 6
    game._tick_player_dots_locked(carrier, clock[0])
    game._resolve_warnings_locked(clock[0])
    assert (neighbour.hp == 1000) == dispel
    assert (carrier.hp == 1000) == dispel
    assert healer.hp == 1000
    assert not game.ground_effects


def test_platform_dance_cast_and_all_floor_lanes_accelerate_together(clock):
    game, boss, (tank, _, _) = fight(5)
    boss.phase, boss.special_attack_at = 2, 0
    game._tick_boss_special_locked(boss, clock[0])
    assert boss.casting["duration"] == 3
    assert len(game.ground_effects) == 3
    for lane in game.ground_effects:
        assert lane["impactAt"] == lane["expiresAt"] == boss.casting["endAt"]
        assert lane["duration"] == boss.casting["duration"]
    assert any(in_danger(lane, 36, 0) for lane in game.ground_effects)
    assert not any(in_danger(lane, -36, 0) for lane in game.ground_effects)
    assert 0 < boss.special_attack_at - boss.casting["endAt"] < 1


def test_clouds_remain_on_the_kite_path(clock):
    game, boss, _ = fight(11)
    game._tick_encounter(boss, clock[0])
    game._tick_encounter(boss, clock[0] + 6)
    boss.x = 8
    assert [w["radius"] for w in game.ground_effects] == [4, 4.5, 5, 5.5]
    assert all(w["x"] == 0 for w in game.ground_effects)


def test_gluth_tank_bot_moves_to_flank_during_mortal_wound(clock):
    game, boss, (tank, stationary, _) = fight(12)
    tank.is_bot, tank.bot_role = True, "tank"
    stationary.x, stationary.z = tank.x, tank.z
    game._start_enemy_cast_locked(boss, tank, "boss_nx_wound", clock[0])
    cone = game.ground_effects[-1]
    assert in_danger(cone, tank.x, tank.z)
    while clock[0] + .1 < cone["impactAt"]:
        clock[0] += .1
        game._tick_players_locked(clock[0], .1)
        if cone["impactAt"] - clock[0] <= 1:
            assert not in_danger(cone, tank.x, tank.z)
    assert game._target_distance(tank, boss) <= tank.stats["autoAttackRange"]
    land(game, boss, clock)
    assert not tactics.active(tank, "boss_nx_wound", clock[0])
    assert tactics.active(stationary, "boss_nx_wound", clock[0])


def test_decimate_allows_healers_to_react_before_gluth_attacks_again(clock):
    game, boss, party = fight(12)
    game._phase = boss.phase = 2
    game._reinforce_locked(boss, clock[0])
    clock[0] = next(e["impactAt"] for e in game.ground_effects if e["abilityId"] == "nx_decimate")
    game._resolve_warnings_locked(clock[0])
    assert all(hero.hp == 50 for hero in party)
    assert boss.attack_at == boss.auto_attack_at == boss.special_attack_at == clock[0] + 4
    game._tick_enemies_locked(clock[0] + 3.9, .1)
    assert not boss.casting and all(hero.hp == 50 for hero in party)
    game._tick_enemies_locked(clock[0] + 4, .1)
    assert boss.casting


def test_next_decimate_is_timed_from_first(clock):
    game, boss, _ = fight(12)
    boss.phase = 2
    game._reinforce_locked(boss, clock[0])
    game._tick_encounter(boss, clock[0] + 35)
    assert [w["abilityId"] for w in game.ground_effects].count("nx_decimate") == 2


def test_kel_off_tank_picks_up_nearby_guardians_while_group_finishes_boss(clock):
    game, boss, (main, backup, damage) = fight(15)
    game.enemies = {boss.id: boss}
    main.is_bot = backup.is_bot = damage.is_bot = True
    main.bot_role, backup.bot_role, damage.bot_role = "tank", "tank", "damage"
    main.ability_slots["warrior_taunting_blow"] = 4
    guard = game._summon(boss, npc(16441), clock[0], pos=(1, 6))
    guard.target_id = damage.id
    game._tick_players_locked(clock[0], .1)
    assert main.target_id == damage.target_id == boss.id
    assert backup.target_id == guard.id
    guard.target_id = backup.id
    assert game.raid_priority(backup, boss, clock[0]) > game.raid_priority(backup, guard, clock[0])


@pytest.mark.parametrize("has_mana", [True, False])
def test_kel_priest_spreads_and_shields_frost_blast_carrier_when_possible(clock, has_mana):
    game, boss, (_, carrier, priest) = fight(15)
    game.enemies = {boss.id: boss}
    priest.is_bot, priest.bot_role = True, "healer"
    game._equip_bot_locked(priest, "priest")
    priest.x = carrier.x + 3
    priest.resource = 100 if has_mana else 0
    game._start_enemy_cast_locked(boss, carrier, "boss_nx_blast", clock[0])
    blast = game.ground_effects[-1]
    assert blast["_carrier"] == carrier.id and in_danger(blast, priest.x, priest.z)
    game._tick_players_locked(clock[0], .1)
    assert (carrier.shield > 0) == has_mana
    while clock[0] + .1 < blast["impactAt"]:
        clock[0] += .1
        game._tick_players_locked(clock[0], .1)
    assert not in_danger(blast, priest.x, priest.z)
    land(game, boss, clock)
    assert not tactics.active(priest, "boss_nx_blast", clock[0])


def test_widows_embrace_consumes_one_worshipper_and_suppresses_venom(clock):
    game, boss, (tank, _, _) = fight(2)
    worshipper = next(e for e in game.enemies.values() if e.type == npc(16506))
    worshipper.x, worshipper.z = 0, 6
    game._status(boss, boss, "nx_frenzy", 16, clock[0], buff=True)
    game._use_counter_locked(tank, clock[0], game._counter(tank, clock[0]))
    assert sum(e.type == npc(16506) for e in game.enemies.values()) == 3
    for suppressed in (True, False):
        game._start_enemy_cast_locked(boss, tank, "boss_nx_venom", clock[0])
        land(game, boss, clock)
        assert (tank.hp == 1000) == suppressed
        clock[0] += 10


def test_enrage_clock_starts_on_pull_and_survives_pause(clock):
    game, boss, _ = fight(10)
    assert "berserk" not in game._timers
    game._tick_encounter(boss, clock[0])
    game._resume_party_locked(40)
    game._tick_encounter(boss, clock[0] + 100)
    assert not tactics.active(boss, "nx_berserk", clock[0] + 100)
    interval = boss.attack_interval
    game._tick_encounter(boss, clock[0] + 135)
    assert tactics.active(boss, "nx_berserk", clock[0] + 135)
    assert boss.attack_interval == interval / 2
