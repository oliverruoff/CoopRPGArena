import asyncio
import time

import pytest

from app.pvp_game import BUILD_POINTS, PvPGame


def configured_player(game: PvPGame, team: str, class_id: str = "priest"):
    player = game.add_player_locked()
    player.team = team
    player.class_id = class_id
    player.build = ["stat:max_health"] * BUILD_POINTS
    game._preview_stats_locked(player)
    return player


def start_duel(game: PvPGame, blue_class: str = "priest", red_class: str = "warrior"):
    blue = configured_player(game, "blue", blue_class)
    red = configured_player(game, "red", red_class)
    message(game, blue, "select_arena", arena="blade_ridge")
    blue.ready = red.ready = True
    assert game._all_ready_locked()
    game._start_match_locked()
    game.gates_open_at = 0
    return blue, red


@pytest.mark.parametrize("hero,coop,arena", [
    ("priest", 170, 170), ("mage", 180, 210), ("druid", 165, 165),
    ("shaman", 170, 170), ("paladin", 160, 175), ("warlock", 180, 180),
])
def test_full_starting_mana_in_both_modes_and_during_preparation(hero, coop, arena):
    from app.game import Game

    party = Game()
    caster = party.add_player_locked()
    caster.class_id = hero
    party._start_match_locked()
    assert caster.resource == caster.stats["maxResource"] == party.classes[hero]["startingResource"] == coop
    game = PvPGame()
    caster, _ = start_duel(game, hero)
    assert caster.resource == caster.stats["maxResource"] == arena
    game.gates_open_at = time.monotonic() + 5
    game._tick_player_locked(caster, time.monotonic(), .05)
    assert caster.resource == game.classes[hero]["startingResource"] == arena


@pytest.mark.parametrize("cancel", [True, False])
def test_pvp_ice_block_recast_after_gcd_or_natural_expiry(monkeypatch, cancel):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game = PvPGame()
    mage, foe = start_duel(game, "mage")
    key = "mage_ice_block"
    mage.abilities, mage.ability_slots = [key], {key: 3}
    game._cast_locked(mage, 3, None)
    gcd = mage.global_cooldown_until
    assert now < gcd < 104 and mage.cooldowns[key] == 124
    now = gcd - .001
    game._cast_locked(mage, 3, None)
    if not cancel:
        now = 103.999
    x, hp = mage.x, mage.hp
    mage.input = {"right": True}
    game._tick_player_locked(mage, now, .05)
    game._damage_locked(foe, mage, 10, "physical", "auto_attack")
    assert mage.x == x and mage.hp == hp
    assert game._player_dict_locked(mage, now)["iceBlocked"] and any(e["abilityId"] == key for e in mage.active_effects)
    now = gcd if cancel else 104.
    if cancel:
        mage.resource = 0
        game._cast_locked(mage, 3, None)
        assert mage.resource == 0
    mage.input = {"right": True}
    game._tick_player_locked(mage, now, .05)
    game._damage_locked(foe, mage, 10, "physical", "auto_attack")
    assert mage.cooldowns[key] == 124 and mage.global_cooldown_until <= now
    assert not game._player_dict_locked(mage, now)["iceBlocked"] and not any(e["abilityId"] == key for e in mage.active_effects)
    assert mage.x > x and not mage.shield and mage.hp < hp


def test_druid_can_return_from_cat_without_mana():
    game = PvPGame()
    druid, _ = start_duel(game, "druid")
    druid.ability_slots = {"druid_cat_form": 1}
    speed = druid.stats["moveSpeed"]
    druid.resource = 12
    game._cast_locked(druid, 1, None)
    assert druid.resource == 0 and druid.stats["moveSpeed"] == speed * 1.30
    druid.cooldowns.clear()
    druid.global_cooldown_until = 0
    game._cast_locked(druid, 1, None)
    assert druid.shapeshift_form is None and druid.stats["moveSpeed"] == speed


def test_bot_cannot_keep_abandoned_duel_running():
    from app.reconnect import RECONNECT_SECONDS

    game = PvPGame()
    human, bot = start_duel(game)
    bot.is_bot = True
    asyncio.run(game.remove_player(human.id))
    asyncio.run(game.tick())
    assert game.match_state == "running"
    human.disconnected_at -= RECONNECT_SECONDS + 1
    asyncio.run(game.tick())
    assert game.match_state == "lobby" and not game.players


def test_summon_visibility_is_independent_of_owner():
    from app import tactics

    game = PvPGame()
    viewer, hunter = start_duel(game, red_class="hunter")
    viewer.x, viewer.y, viewer.z = -13, 0, 0
    hunter.x, hunter.y, hunter.z = -3, 0, 0
    tactics.summon(game, hunter, "hunter_call_wolf", time.monotonic(), True)
    wolf = hunter.battle.summons[0]
    wolf.x, wolf.y, wolf.z = -11, 0, 0
    remote = game._snapshot_locked(viewer.id)["players"][hunter.id]
    assert remote["occluded"] and remote["summons"][0]["id"] == wolf.id
    hunter.x, wolf.x = wolf.x, hunter.x
    tactics.pet_event(game, hunter, wolf, viewer, "summon_attack")
    hidden = game._snapshot_locked(viewer.id)
    remote = hidden["players"][hunter.id]
    assert not remote.get("occluded") and not remote["summons"]
    assert remote["hiddenSummons"] == [wolf.id]
    assert not any(e.get("summonId") == wolf.id for e in hidden["events"])
    assert game._snapshot_locked(hunter.id)["players"][hunter.id]["summons"]


def test_pvp_requires_two_teams_and_exactly_ten_build_points():
    game = PvPGame()
    blue = configured_player(game, "blue")
    blue.ready = True
    assert not game._all_ready_locked()
    red = configured_player(game, "red")
    red.build.pop()
    red.ready = True
    assert not game._all_ready_locked()
    red.build.append("stat:armor")
    game._preview_stats_locked(red)
    assert game._all_ready_locked()


def test_unassigned_lobby_visitor_does_not_block_ready_teams():
    game = PvPGame()
    blue = configured_player(game, "blue")
    red = configured_player(game, "red", "warrior")
    game.add_player_locked()
    blue.ready = red.ready = True
    assert game._all_ready_locked()


def test_uneven_one_versus_three_is_valid():
    game = PvPGame()
    players = [configured_player(game, "blue")]
    players += [configured_player(game, "red", "warrior") for _ in range(3)]
    for player in players:
        player.ready = True
    assert game._all_ready_locked()


def test_damage_never_hits_a_friendly_player():
    game = PvPGame()
    source, enemy = start_duel(game, "mage", "warrior")
    ally = configured_player(game, "blue", "warrior")
    ally.stats = dict(game.classes["warrior"]["baseStats"])
    ally.hp = ally.stats["maxHealth"]
    source.hp = source.stats["maxHealth"]
    enemy.hp = enemy.stats["maxHealth"]
    ally_before = ally.hp
    game._damage_locked(source, ally, 100, "fire", "test")
    assert ally.hp == ally_before
    game._damage_locked(source, enemy, 100, "fire", "test")
    assert enemy.hp < enemy.stats["maxHealth"]


def test_resurrection_only_works_on_dead_allies():
    game = PvPGame()
    priest, enemy = start_duel(game, "priest", "warrior")
    ally = configured_player(game, "blue", "mage")
    ally.stats = dict(game.classes["mage"]["baseStats"])
    ally.hp = 0
    ally.dead = True
    priest.x = ally.x = 0
    priest.z = ally.z = 10
    ability = game.abilities["priest_resurrection"]
    effect = next(effect for effect in ability["effects"] if effect["type"] == "revive")
    game._apply_effect_locked(priest, ally, ability, effect, None)
    assert not ally.dead
    assert ally.hp > 0
    assert priest.revives == 1
    enemy.hp = 0
    enemy.dead = True
    game._apply_effect_locked(priest, enemy, ability, effect, None)
    assert enemy.dead


def test_bridge_deck_blocks_spells_between_levels_but_not_on_same_level():
    game = PvPGame()
    upper, lower = start_duel(game, "mage", "warrior")
    upper.x = lower.x = 0
    upper.z, lower.z = 0, 1
    upper.y, lower.y = 5, 0
    assert not game._has_los_locked(upper, lower)
    lower.y = 5
    assert game._has_los_locked(upper, lower)


def test_bridge_edge_and_ramps_stop_crossing_shots_in_either_direction():
    game = PvPGame()
    a, b = start_duel(game, "mage", "hunter")
    for start, end, clear in [
        ((0, 5, 0), (0, 0, 0), False),       # vertical
        ((0, 5, 3.99), (0, 0, -3), False),   # from the edge through the deck
        ((0, 0, -3.99), (0, 5, -4), False),
        ((0, 5, 3.99), (0, 0, 8), True),     # out over the open side
        ((0, 0, -6), (0, 0, 6), True),       # along the lower floor
        ((7, 0, -6), (7, 0, -10), False),    # through the underside of a ramp
        ((7, 0, 10), (7, 5, 4), True),       # up the slope
        ((7, 2.5, 7), (7, 0, 5), False),
    ]:
        a.x, a.y, a.z = start
        b.x, b.y, b.z = end
        assert game._has_los_locked(a, b) is clear
        assert game._has_los_locked(b, a) is clear


def test_bridge_rechecks_cast_at_release_and_blocks_auto_attacks_and_nova():
    game = PvPGame()
    mage, hunter = start_duel(game, "mage", "hunter")
    mage.x = mage.z = hunter.x = hunter.z = 0
    mage.y = hunter.y = 5
    mage.target_id = hunter.id
    mage.ability_slots = {"mage_fireball": 1, "mage_frost_nova": 2}
    game._cast_locked(mage, 1, None)
    assert mage.casting
    hunter.y = 0
    hp = hunter.hp
    game._tick_player_locked(mage, mage.casting["endAt"] + .01, .05)
    assert game.events[-1]["status"] == "sight"
    mage.auto_attack_at = mage.global_cooldown_until = 0
    game._tick_player_locked(mage, time.monotonic(), .05)
    game._cast_locked(mage, 2, None)
    assert "mage_frost_nova" in mage.cooldowns
    assert hunter.hp == hp and not hunter.stun_until
    assert not any(e["abilityId"] == "mage_frost_nova" for e in hunter.active_effects)


def test_outer_spawn_areas_are_flat_without_end_ramps():
    game = PvPGame()
    for x in (-26, -22, -18, 18, 22, 26):
        assert game._surface_height_locked(x, 0, 0) == 0
    assert len(game._arena_dict()["ramps"]) == 4


def test_central_ramps_allow_passing_under_and_climbing_from_bottom():
    game = PvPGame()
    player = configured_player(game, "blue", "warrior")

    player.x, player.z, player.y = -9.5, 7, 0
    player.x = -9.0
    game._resolve_arena_position_locked(player, 0.1, -9.5, 7)
    assert player.x == -9.0
    assert player.y == 0
    for i in range(1, 21):
        previous = player.x
        player.x += .25
        game._resolve_arena_position_locked(player, .05, previous, 7)
        assert player.y == 0
    assert player.x == -4
    player.x, player.z = -9.1, 8.9
    game._resolve_arena_position_locked(player, .05, -9.4, 9.1)
    assert player.x == -9.4 and player.z == 8.9 and player.y == 0

    player.x, player.z, player.y = -7, 10.2, 0
    player.z = 9.8
    game._resolve_arena_position_locked(player, 0.1, -7, 10.2)
    assert player.z == 9.8
    assert 0 < player.y < 0.25


def test_central_ramps_are_shorter_and_steeper_than_before():
    game = PvPGame()
    assert game._surface_height_locked(-7, 10.1, 0) == 0
    assert game._surface_height_locked(-7, 7, 0) == 2.5
    assert all(ramp["depth"] == 6 for ramp in game._arena_dict()["ramps"])


def test_arena_exposes_the_jagged_playable_boundary():
    game = PvPGame()
    boundary = game._arena_dict()["boundary"]

    assert len(boundary) == 40
    assert max(point["x"] for point in boundary) == 29
    assert max(point["z"] for point in boundary) == 17
    assert len({round(point["x"], 1) for point in boundary if 3 < point["z"] < 6}) > 1


def test_jagged_arena_boundary_blocks_straight_and_notched_edges():
    game = PvPGame()
    player = configured_player(game, "blue", "warrior")

    player.x, player.z = 35, 0
    game._resolve_arena_position_locked(player, 0.1, 28, 0)
    assert game._is_inside_arena_boundary_locked(player.x, player.z)
    assert 28.8 < player.x < 29

    player.x, player.z = 29, 4.6
    game._resolve_arena_position_locked(player, 0.1, 28, 4.6)
    assert game._is_inside_arena_boundary_locked(player.x, player.z)
    assert player.x < 28.9


def test_arena_boundary_leaves_the_regular_interior_untouched():
    game = PvPGame()
    player = configured_player(game, "blue", "warrior")
    player.x, player.z = 24, 12

    game._resolve_arena_position_locked(player, 0.1, 23.5, 12)

    assert (player.x, player.z) == (24, 12)


def test_all_team_spawns_have_clearance_from_the_jagged_boundary():
    game = PvPGame()
    players = [configured_player(game, team, "warrior") for team in ("blue", "red") for _ in range(3)]
    for player in players:
        player.ready = True

    game._start_match_locked()

    assert game.match_state == "running"
    assert all(game._is_inside_arena_boundary_locked(player.x, player.z, clearance=1.5) for player in players)


def test_all_dead_ends_round_but_a_living_priest_can_still_revive():
    game = PvPGame()
    priest, red = start_duel(game, "priest", "warrior")
    blue_ally = configured_player(game, "blue", "mage")
    blue_ally.dead = True
    blue_ally.hp = 0
    game._check_winner_locked()
    assert game.match_state == "running"
    priest.dead = True
    priest.hp = 0
    game._check_winner_locked()
    assert game.match_state == "victory"
    assert game.winner == "red"


def test_pvp_reset_does_not_touch_coop_singleton():
    from app.game import game as coop_game

    original_state = coop_game.match_state
    pvp = PvPGame()
    configured_player(pvp, "blue")
    asyncio.run(pvp.reset())
    assert coop_game.match_state == original_state


def test_dynamic_snapshot_reuses_static_catalogs():
    game = PvPGame()
    player = configured_player(game, "blue", "mage")
    full = asyncio.run(game.snapshot(player.id))
    dynamic = asyncio.run(game.snapshot(player.id, include_static=False))

    assert {"abilities", "attributes", "classes", "arena"} <= full.keys()
    assert not ({"abilities", "attributes", "classes", "arena"} & dynamic.keys())
    assert dynamic["players"][player.id]["classId"] == "mage"


def test_druid_abilities_use_the_same_form_requirements_as_coop():
    game = PvPGame()
    druid, enemy = start_duel(game, "druid", "warrior")
    assert game._ability_form_allowed_locked(druid, game.abilities["druid_moonfire"])
    assert not game._ability_form_allowed_locked(druid, game.abilities["druid_maul"])
    druid.shapeshift_form = "bear"
    assert game._ability_form_allowed_locked(druid, game.abilities["druid_maul"])
    assert not game._ability_form_allowed_locked(druid, game.abilities["druid_moonfire"])


def test_training_bot_completes_the_opposing_team_and_is_ready():
    game = PvPGame()
    human = configured_player(game, "blue", "mage")
    bot = game._add_bot_locked("red", "warrior", "Trainingsbot", True)
    assert bot.is_bot
    assert bot.team == "red"
    assert bot.ready
    assert len(bot.build) == BUILD_POINTS
    human.ready = True
    assert game._all_ready_locked()


def test_adding_training_bot_without_team_assigns_sides_and_ready_starts_countdown():
    game = PvPGame()
    human = game.add_player_locked()
    human.class_id = "mage"
    human.build = ["stat:max_health"] * BUILD_POINTS
    game._preview_stats_locked(human)

    asyncio.run(game.handle_message(human.id, {"type": "add_training_bot", "classId": "warrior"}))
    bots = [player for player in game.players.values() if player.is_bot]
    assert human.team == "blue"
    assert len(bots) == 1
    assert bots[0].team == "red"
    assert bots[0].ready

    asyncio.run(game.handle_message(human.id, {"type": "ready", "ready": True}))
    assert human.ready
    assert game._all_ready_locked()
    assert game.countdown_until is not None


def test_training_bot_can_be_removed_from_lobby():
    game = PvPGame()
    human = configured_player(game, "blue", "mage")
    game._add_bot_locked("red", "warrior", "Trainingsbot", True)
    asyncio.run(game.handle_message(human.id, {"type": "remove_training_bot"}))
    assert all(not player.is_bot for player in game.players.values())
    assert game.countdown_until is None


def test_training_bot_stays_ready_after_returning_to_lobby():
    game = PvPGame()
    human, bot = start_duel(game, "mage", "warrior")
    bot.is_bot = True
    game.match_state = "victory"
    game._restart_lobby_locked()
    assert not human.ready
    assert bot.ready


def test_pvp_jump_uses_the_coop_duration_and_snapshot_progress():
    game = PvPGame()
    human, _ = start_duel(game, "mage", "warrior")
    asyncio.run(game.handle_message(human.id, {"type": "jump"}))
    snapshot = asyncio.run(game.snapshot(human.id))
    assert snapshot["players"][human.id]["jumping"]
    assert 0 <= snapshot["players"][human.id]["jumpProgress"] <= 1


def test_pvp_ability_slots_can_be_swapped_like_coop():
    game = PvPGame()
    mage, _ = start_duel(game, "mage", "warrior")
    mage.abilities = ["mage_fireball", "mage_frostbolt", "mage_frost_nova"]
    mage.ability_slots = {ability_id: index for index, ability_id in enumerate(mage.abilities, start=1)}

    asyncio.run(game.handle_message(mage.id, {"type": "set_ability_slot", "abilityId": "mage_fireball", "slot": 3}))
    assert mage.ability_slots["mage_fireball"] == 3
    assert mage.ability_slots["mage_frost_nova"] == 1

    asyncio.run(game.handle_message(mage.id, {"type": "set_ability_slot", "abilityId": "mage_frostbolt", "slot": 6}))
    assert mage.ability_slots["mage_frostbolt"] == 6


def test_blink_breaks_stun_only_after_successful_cast():
    game = PvPGame()
    mage, warrior = start_duel(game, "mage", "warrior")
    mage.ability_slots = {"mage_blink": 6, "mage_frost_nova": 3}
    mage.x, mage.z, mage.facing = -22, 0, 0
    game._stun_locked(warrior, mage, "warrior_charge", 3)
    game._cast_locked(mage, 3, None)
    assert game.events[-1]["status"] == "stunned"
    mage.resource = 0
    game._cast_locked(mage, 6, None)
    assert mage.stun_until > time.monotonic() and mage.z == 0
    mage.resource = 100
    game._cast_locked(mage, 6, None)
    assert mage.stun_until == 0 and mage.z > 0 and mage.resource < 100
    assert not any(e.get("stun") for e in mage.active_effects)
    game._stun_locked(warrior, mage, "warrior_charge", 3)
    mage.global_cooldown_until = 0
    game._cast_locked(mage, 6, None)
    assert mage.stun_until > time.monotonic()


def test_pvp_mage_blink_teleports_forward_and_stays_inside_arena():
    import math

    game = PvPGame()
    mage, enemy = start_duel(game, "mage", "warrior")
    ability = game.abilities["mage_blink"]
    effect = next(effect for effect in ability["effects"] if effect["type"] == "blink")
    distance = effect["distance"]
    mage.x, mage.z, mage.facing = -22, 0, math.pi / 2  # facing +x
    before = (mage.x, mage.z)
    game._apply_effect_locked(mage, mage, ability, effect, None)
    assert (mage.x, mage.z) != before
    assert math.isclose(mage.x, before[0] + distance, abs_tol=1e-6)
    assert math.isclose(mage.z, before[1], abs_tol=1e-6)

    # Blink near the boundary must not push the player outside the playable area.
    mage.x, mage.z, mage.facing = 26, 0, math.pi / 2
    game._apply_effect_locked(mage, mage, ability, effect, None)
    assert game._is_inside_arena_boundary_locked(mage.x, mage.z)


def message(game, player, action, **payload):
    asyncio.run(game.handle_message(player.id, {"type": action, **payload}))


def free_for_all(size=3, arena="tidevault"):
    game = PvPGame()
    fighters = [game.add_player_locked() for _ in range(size)]
    message(game, fighters[0], "select_mode", mode="ffa")
    message(game, fighters[0], "select_arena", arena=arena)
    for p in fighters:
        message(game, p, "join_ffa")
        message(game, p, "select_class", classId="mage")
        message(game, p, "quick_build")
        message(game, p, "ready", ready=True)
    game._start_match_locked()
    assert game.match_state == "running"
    return game, fighters


def test_cover_is_viewer_specific_and_clears_on_leaving_cover():
    game = PvPGame()
    a, b = start_duel(game)
    a.x, a.z, b.x, b.z = -11, 0, -5, 0
    assert game._snapshot_locked(a.id, False)["players"][b.id]["occluded"]
    assert game._snapshot_locked(b.id)["players"][a.id]["occluded"]
    assert not game._snapshot_locked(a.id)["players"][a.id].get("occluded")
    a.z = b.z = 8  # Still behind the ramp.
    assert game._snapshot_locked(a.id, False)["players"][b.id]["occluded"]
    a.z = b.z = 11
    assert not game._snapshot_locked(a.id, False)["players"][b.id].get("occluded")
    a.z = b.z = 0
    a.team = b.team
    assert not game._snapshot_locked(a.id)["players"][b.id].get("occluded")


def test_ffa_has_independent_enemies_and_one_winner():
    game, (a, b, c) = free_for_all()
    assert len({a.team, b.team, c.team}) == 3
    for p in (a, b, c):
        assert abs((p.x**2 + p.z**2) ** 0.5 - 17) < 0.01
        assert p.y == 0
    game._cycle_target_locked(a, False)
    first = a.target_id
    game._cycle_target_locked(a, False)
    assert {first, a.target_id} == {b.id, c.id}
    assert game._ally_effect_targets_locked(a, a, 50) == [a]
    game._damage_locked(b, c, 500, "fire", "test")
    game._check_winner_locked()
    assert game.match_state == "running"
    game._damage_locked(a, b, 500, "fire", "test")
    game._check_winner_locked()
    game._check_winner_locked()
    assert game.winner == a.id
    assert a.wins == 1
    assert b.deaths == c.deaths == 1
    assert a.damage_dealt == b.damage_taken == b.stats["maxHealth"]


def test_ffa_map_matches_cover_and_collision():
    from math import hypot

    game, (a, b) = free_for_all(2)
    arena = game._arena_dict()
    assert arena["id"] == "tidevault"
    assert len(arena["pillars"]) == 6
    assert game._surface_height_locked(7, 7, 5) == 0
    for pillar in arena["pillars"]:
        x, z = pillar["x"], pillar["z"]
        a.x, a.z = x - 3, z
        b.x, b.z = x + 3, z
        assert not game._has_los_locked(a, b)
        assert game._snapshot_locked(a.id)["players"][b.id]["occluded"]
        a.x = x
        game._resolve_arena_position_locked(a, 0.1)
        assert hypot(a.x - x, a.z - z) >= pillar["radius"]
    a.x, a.z = 33, 40
    game._resolve_arena_position_locked(a, 0.1)
    assert abs(hypot(a.x, a.z) - arena["radius"]) < 1e-6


def test_skyreach_cover_spawn_and_selection_lock():
    from math import hypot

    game = PvPGame()
    a = configured_player(game, "blue")
    b = configured_player(game, "red")
    for choice in ("tidevault", "invalid", [], None):
        message(game, a, "select_arena", arena=choice)
        assert game.arena_choice == "random"
    message(game, a, "select_arena", arena="skyreach")
    a.ready = True
    message(game, b, "select_arena", arena="blade_ridge")
    assert game.arena_choice == "skyreach"
    b.ready = True
    game._start_match_locked()
    assert a.x == -18 and b.x == 18
    assert game._has_los_locked(a, b)
    ffa, players = free_for_all(2, "skyreach")
    for match, (a, b) in ((game, (a, b)), (ffa, players)):
        message(match, a, "select_arena", arena="random")
        snapshot = match._snapshot_locked(a.id)
        assert snapshot["selectedArena"] == snapshot["arenaChoice"] == snapshot["arena"]["id"] == "skyreach"
        arena = snapshot["arena"]
        assert len(arena["pillars"]) == 4
        assert "bridge" not in arena and match._surface_height_locked(7, 6, 5) == 0
        for pillar in arena["pillars"]:
            x, z = pillar["x"], pillar["z"]
            a.x, a.z, b.x, b.z = x - 3, z, x + 3, z
            assert match._snapshot_locked(a.id)["players"][b.id]["occluded"]
            a.x = x
            match._resolve_arena_position_locked(a, .05)
            assert hypot(a.x - x, a.z - z) >= pillar["radius"]
        a.x, a.z = 24, 15
        match._resolve_arena_position_locked(a, .05)
        assert abs(hypot(a.x, a.z) - arena["radius"]) < 1e-6


def test_duskveil_cover_and_clear_lanes_in_both_modes():
    from math import hypot

    teams = PvPGame()
    blue, red = configured_player(teams, "blue"), configured_player(teams, "red")
    message(teams, blue, "select_arena", arena="duskveil")
    blue.ready = red.ready = True
    teams._start_match_locked()
    assert blue.x == -18 and red.x == 18
    assert not teams._has_los_locked(blue, red)
    ffa, fighters = free_for_all(6, "duskveil")
    for game, players in ((teams, [blue, red]), (ffa, fighters)):
        a, b = players[:2]
        arena = game._snapshot_locked(a.id)["arena"]
        assert arena["id"] == "duskveil" and len(arena["pillars"]) == 5
        assert arena["pillars"][0]["radius"] == 3.1
        for cover in arena["pillars"]:
            x, z, radius = cover["x"], cover["z"], cover["radius"]
            assert all(hypot(p.x - x, p.z - z) > radius + 1 for p in players)
        for cover in arena["pillars"]:
            x, z, radius = cover["x"], cover["z"], cover["radius"]
            a.x, b.x, a.z, b.z = x - 4, x + 4, z + radius - .01, z + radius - .01
            assert game._snapshot_locked(a.id)["players"][b.id]["occluded"]
            a.z = b.z = z + radius + .01
            assert game._has_los_locked(a, b)
            a.x, a.z = x, z
            game._resolve_arena_position_locked(a, .05)
            assert radius < hypot(a.x - x, a.z - z) < radius + .2
        a.x, b.x, a.z, b.z = -18, 18, 4, 4
        assert game._has_los_locked(a, b)


def test_random_arena_draws_again_on_rematch_and_scopes_pool_to_mode():
    from unittest.mock import patch

    game = PvPGame()
    a = configured_player(game, "blue")
    b = configured_player(game, "red")
    assert game._snapshot_locked(a.id)["arenaChoice"] == "random"
    with patch("app.pvp_game.random.choice", side_effect=["skyreach", "blade_ridge"]) as choose:
        a.ready = b.ready = True
        game._start_match_locked()
        assert game.selected_arena == "skyreach"
        message(game, b, "surrender")
        message(game, a, "rematch")
        message(game, b, "rematch")
        game._start_match_locked()
        assert game.selected_arena == "blade_ridge" and a.x == -26
        assert choose.call_count == 2 and choose.call_args.args[0] == ("blade_ridge", "skyreach", "duskveil", "moonwake")
    with patch("app.pvp_game.random.choice", return_value="skyreach") as choose:
        ffa, _ = free_for_all(3, "random")
        choose.assert_called_once_with(("tidevault", "skyreach", "duskveil", "moonwake"))
        assert ffa.selected_arena == "skyreach"


def test_ffa_six_fighter_limit_and_lock():
    game = PvPGame()
    humans = [game.add_player_locked() for _ in range(7)]
    message(game, humans[0], "select_mode", mode="ffa")
    for p in humans:
        message(game, p, "select_team", team="red")
        message(game, p, "join_ffa")
        message(game, p, "select_class", classId="rogue")
        message(game, p, "quick_build")
        message(game, p, "ready", ready=True)
    assert humans[-1].team is None
    message(game, humans[-1], "select_mode", mode="teams")
    message(game, humans[-1], "add_training_bot")
    assert game.mode == "ffa"
    assert len(game.players) == 7
    game._start_match_locked()
    assert humans[-1].spectator
    assert sum(not p.spectator for p in game.players.values()) == 6
    assert all(not game._is_enemy_locked(p, humans[-1]) for p in humans)


def test_quick_builds_are_legal_editable_and_non_compounding():
    from app.pvp_game import PVP_ATTRIBUTES

    game = PvPGame()
    for class_id in game.classes:
        p = game.add_player_locked()
        message(game, p, "select_class", classId=class_id)
        message(game, p, "quick_build")
        assert len(p.build) == BUILD_POINTS
        for choice in p.build:
            if choice.startswith("spell:"):
                assert game.abilities[choice[6:]]["classId"] == class_id
            else:
                assert choice[5:] in PVP_ATTRIBUTES
        message(game, p, "refund_stat", choice="stat:max_health")
        assert len(p.build) == BUILD_POINTS - 1
        message(game, p, "toggle_build", choice="stat:max_health")
        assert len(p.build) == BUILD_POINTS
        message(game, p, "reset_build")
        for _ in range(14):
            message(game, p, "toggle_build", choice="stat:max_health")
        assert len(p.build) == BUILD_POINTS
        assert abs(p.stats["maxHealth"] / game.classes[class_id]["baseStats"]["maxHealth"] - 1.8) < 1e-6


def test_edge_remains_safe_in_long_round():
    game, (a, b) = free_for_all(2)
    a.x = a.z = 0
    b.x, b.z = 19, 0
    game.gates_open_at = time.monotonic() - 150
    asyncio.run(game.tick())
    state = game._snapshot_locked(a.id)
    assert "tide" not in state and state["elapsed"] >= 150
    assert a.hp == a.stats["maxHealth"] and b.hp == b.stats["maxHealth"]


def test_rematch_votes_keep_hotkeys_and_clear_old_debuffs():
    game, (a, b) = free_for_all(2)
    game._set_ability_slot_locked(a, "mage_fireball", 7)
    a.stun_until = a.slow_until = 1e10
    message(game, b, "surrender")
    assert game.winner == a.id
    message(game, a, "rematch")
    assert game.match_state == "victory"
    message(game, b, "rematch")
    assert game.countdown_until
    game._start_match_locked()
    assert a.ability_slots["mage_fireball"] == 7
    assert a.wins == 1 and not b.surrendered
    assert a.stun_until == a.slow_until == 0
    assert game.round_number == 2


def test_disconnect_grace_and_late_spectator_rejoins_lobby():
    from app.pvp_game import RECONNECT_SECONDS

    game, (a, b) = free_for_all(2)
    visitor = game.add_player_locked()
    assert visitor.spectator
    asyncio.run(game.remove_player(b.id))
    asyncio.run(game.tick())
    assert game.match_state == "running"
    assert game.add_player_locked(b.reconnect_token) == b
    asyncio.run(game.remove_player(b.id))
    b.disconnected_at -= RECONNECT_SECONDS + 1
    asyncio.run(game.tick())
    assert game.match_state == "running" and not b.surrendered
    assert game.add_player_locked(b.reconnect_token) is b
    asyncio.run(game.remove_player(b.id))
    asyncio.run(game.remove_player(a.id))
    asyncio.run(game.tick())
    assert game.match_state == "running"
    a.disconnected_at -= RECONNECT_SECONDS + 1
    b.disconnected_at -= RECONNECT_SECONDS + 1
    asyncio.run(game.tick())
    assert game.match_state == "lobby"
    assert not visitor.spectator and b.id not in game.players


def test_stuns_stop_casts_and_last_the_full_duration():
    game = PvPGame()
    a, b = start_duel(game, "warrior", "mage")
    a.x = b.x = a.z = b.z = 0
    b.ability_slots = {"mage_fireball": 1}
    b.target_id = a.id
    game._cast_locked(b, 1, None)
    assert b.casting
    game._stun_locked(a, b, "test", 2)
    assert not b.casting
    b.global_cooldown_until = 0
    game._cast_locked(b, 1, None)
    assert not b.casting
    game._stun_locked(a, b, "test", 2)
    game._stun_locked(a, b, "test", 2)
    statuses = [e for e in game.events if e["type"] == "status"]
    assert [s["duration"] for s in statuses] == [2, 2, 2]


def test_cones_and_chains_use_angle_and_range():
    game, (a, b, c) = free_for_all()
    game.gates_open_at = 0
    a.x, a.z, a.facing = 0, 0, 0
    b.x, b.z = 0, 2
    c.x, c.z = 0, -2
    cone = game.abilities["mage_cone_of_cold"]
    game._apply_effect_locked(a, a, cone, cone["effects"][0], None)
    assert b.hp < c.hp == c.stats["maxHealth"]
    chain = game.abilities["shaman_chain_lightning"]
    game._apply_effect_locked(a, b, chain, chain["effects"][0], None)
    assert c.hp < c.stats["maxHealth"]


def test_heroic_leap_damages_only_on_landing():
    game = PvPGame()
    warrior, target = start_duel(game, "warrior", "mage")
    warrior.x, target.x = -4, 4
    warrior.z = target.z = 12
    warrior.resource = 100
    warrior.ability_slots = {"warrior_heroic_leap": 6}
    hp = target.hp
    game._cast_locked(warrior, 6, {"x": 4, "z": 12})
    for _ in range(7):
        game._tick_player_locked(warrior, time.monotonic(), .1)
    assert -4 < warrior.x < 4 and target.hp == hp
    game._tick_player_locked(warrior, time.monotonic(), .05)
    assert warrior.x == 4 and target.hp < hp and warrior.charge is None


def test_warrior_sparring_priorities_respect_equipped_slots():
    for ability, distance, own_hp, target_hp in (
        ("charge", 9, 1, 1), ("shield_wall", 2, .4, 1),
        ("execute", 2, 1, .3), ("concussive_slam", 2, 1, 1),
        ("thunder_clap", 3, 1, 1), ("strike", 2, 1, 1),
    ):
        game = PvPGame()
        human = configured_player(game, "blue", "mage")
        bot = game._add_bot_locked("red", "warrior", "Training Bot", True)
        game._choose_arena_locked("blade_ridge")
        human.ready = True
        game._start_match_locked()
        game.gates_open_at = 0
        bot.x, human.x, bot.z, human.z = -distance/2, distance/2, 0, 0
        bot.hp *= own_hp
        human.hp *= target_hp
        bot.resource = 20 if ability == "strike" else 100
        game._drive_bot_locked(bot)
        assert "warrior_" + ability in bot.cooldowns
        assert len(bot.cooldowns) == 1


def test_training_bot_finds_a_path_around_pillars():
    game = PvPGame()
    human, bot = start_duel(game, "mage", "warrior")
    bot.is_bot = True
    game.gates_open_at = time.monotonic()
    for i in range(400):
        game._tick_player_locked(bot, game.gates_open_at + i * 0.05, 0.05)
        if game._distance(human, bot) < 2:
            break
    assert game._distance(human, bot) < 2


def test_overlapping_buffs_expire_without_permanent_boosts():
    game = PvPGame()
    paladin, _ = start_duel(game, "paladin", "mage")
    druid = configured_player(game, "blue", "druid")
    druid.hp = druid.stats["maxHealth"] * 0.6
    base = dict(druid.stats)
    blessing = game.abilities["paladin_blessing_of_might"]
    bear = game.abilities["druid_bear_form"]
    for _ in range(2):
        for effect in blessing["effects"]:
            game._apply_effect_locked(paladin, druid, blessing, effect, None)
    assert druid.stats["attackPower"] == base["attackPower"] * 1.12
    game._apply_effect_locked(druid, druid, bear, bear["effects"][0], None)
    game._expire_buffs_locked(druid, time.monotonic() + 61)
    assert druid.stats["attackPower"] == base["attackPower"] * 1.25 * 1.12
    game._expire_buffs_locked(druid, time.monotonic() + 301)
    assert druid.stats["attackPower"] == base["attackPower"] * 1.25
    game._apply_effect_locked(druid, druid, bear, bear["effects"][0], None)
    assert druid.stats == base
    assert abs(druid.hp / druid.stats["maxHealth"] - 0.6) < 1e-6


def test_weaker_barrier_does_not_extend_divine_shield():
    game = PvPGame()
    paladin, _ = start_duel(game, "paladin", "hunter")
    priest = configured_player(game, "blue", "priest")
    shield = game.abilities["paladin_divine_shield"]
    barrier = game.abilities["priest_barrier"]
    game._apply_effect_locked(paladin, paladin, shield, shield["effects"][0], None)
    before = paladin.shield_until
    game._apply_effect_locked(priest, paladin, barrier, barrier["effects"][0], None)
    assert paladin.shield_until == before


def test_charge_tracks_target_and_only_stuns_on_arrival():
    game = PvPGame()
    source, target = start_duel(game, "warrior", "mage")
    source.x, source.z = -5, 10
    target.x, target.z = 5, 10
    hp = target.hp
    game._finish_cast_locked(source, "warrior_charge", target.id, None, False)
    assert source.charge and source.x == -5
    game._tick_player_locked(source, time.monotonic(), .05)
    assert -5 < source.x < -3 and target.hp == hp and not target.stun_until
    target.z += 1
    for _ in range(12):
        game._tick_player_locked(source, time.monotonic(), .05)
        if not source.charge:
            break
    assert not source.charge and source.z > 10
    assert game._distance(source, target) <= 1.5
    assert target.hp < hp and target.stun_until > time.monotonic()


def test_pvp_first_blood_and_personal_streak_only_count_enemy_kills():
    game = PvPGame()
    a, b = start_duel(game, "mage", "warrior")
    game._eliminate_locked(b)
    assert not game.first_blood
    for i in range(1, 6):
        b.dead = False  # revived
        game._eliminate_locked(b, a)
        game._eliminate_locked(b, a)
        event = game.events[-1]
        assert event["firstBlood"] == (i == 1)
        assert event["killerClass"] == "mage" and event["streak"] == i
    b.dead = False
    game._eliminate_locked(a, b)
    assert a.kill_streak == 0 and b.kill_streak == 1
    assert not game.events[-1]["firstBlood"]
