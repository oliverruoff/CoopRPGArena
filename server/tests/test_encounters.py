"""Gameplay invariants shared by solo play and larger PvE parties."""

import math
import random
import time

import pytest

from app.encounters import MAX_ENEMIES, TWIN_DAMAGE, TWIN_HEALTH, in_danger
from app.game import Game, Player


def party(*classes: str) -> tuple[Game, list[Player]]:
    game = Game()
    players = []
    for kind in classes:
        player = game.add_player_locked()
        player.class_id = kind
        player.stats = dict(game.classes[kind]["baseStats"])
        player.hp = player.stats["maxHealth"]
        player.stats["critChance"] = 0
        players.append(player)
    game.match_state = "running"
    game.wave.update(number=1, state="active")
    return game, players


def test_sight_cone_matches_snapshot_and_respects_cover_and_stealth():
    game, (rogue,) = party("rogue")
    enemy = game.spawn_enemy_locked("goblin", {"x": 0, "z": 0})
    snapshot = game._snapshot_locked(rogue.id)
    vision = snapshot["enemyVision"]
    assert vision == {"range": 11, "halfAngle": 55}
    assert "enemyVision" not in game._snapshot_locked(rogue.id, include_static=False)
    enemy.facing = math.pi
    for angle, distance, visible in [
        (0, 11, True), (0, 11.01, False), (54.9, 8, True), (-54.9, 8, True),
        (55.1, 8, False), (-55.1, 8, False), (180, .25, False),
    ]:
        bearing = enemy.facing + math.radians(angle)
        rogue.x, rogue.z = distance * math.sin(bearing), distance * math.cos(bearing)
        assert game._enemy_can_see_locked(enemy, rogue) is visible
    rogue.x, rogue.z = 0, -6
    game.map_objects = [{"x": 0, "z": -4, "blocksSight": True, "radius": .8}]
    now = time.monotonic()
    assert game._enemy_target_locked(enemy, now) is None
    game.map_objects.clear()
    rogue.stealth_until = now + 5
    assert game._enemy_target_locked(enemy, now + 4) is None
    assert not game._enemy_dict(enemy)["alerted"]
    assert game._enemy_target_locked(enemy, now + 5) == rogue
    assert game._enemy_dict(enemy)["alerted"]


def test_wave_timers_only_start_patrol_and_never_see_through_cover():
    game, (player,) = party("warrior")
    game._start_wave_locked(1)
    start = {e.id: (e.x, e.z) for e in game.enemies.values()}
    now = time.monotonic() + 10
    game._tick_enemies_locked(now, .05)
    for enemy in game.enemies.values():
        assert not enemy.alerted and not enemy.target_id
        assert (enemy.x, enemy.z) != start[enemy.id]
    sentry = next(iter(game.enemies.values()))
    sentry.x, sentry.z, sentry.facing = 0, -6, 0
    game.map_objects = [{"x": 0, "z": -4, "blocksSight": True, "radius": .8}]
    assert game._enemy_target_locked(sentry, now + 600) is None
    game.map_objects.clear()
    game._tick_enemies_locked(now + 600, .05)
    assert sentry.alerted and sentry.target_id == player.id
    assert sum(e.alerted for e in game.enemies.values()) == 1
    assert [event["sourceId"] for event in game.events if event["type"] == "enemy_alert"] == [sentry.id]


def test_unaware_enemy_can_be_flanked_and_only_reacts_to_landed_attack():
    game, (warrior,) = party("warrior")
    enemy = game.spawn_enemy_locked("goblin", {"x": 0, "z": 1.5})
    enemy.facing = 0
    now = time.monotonic()
    game._tick_players_locked(now, .05)
    assert warrior.target_id is None and enemy.hp == enemy.max_health
    assert game._enemy_target_locked(enemy, now) is None
    warrior.target_id = enemy.id
    game._tick_players_locked(now + .1, .05)
    assert enemy.alerted and enemy.target_id == warrior.id and enemy.hp < enemy.max_health


@pytest.mark.parametrize("exit_reason", ["death", "disconnect", "vanish"])
def test_healing_or_losing_another_target_cannot_pull_an_unseen_player(exit_reason):
    game, (tank, priest) = party("warrior", "priest")
    near = game.spawn_enemy_locked("brute", {"x": 0, "z": -6})
    far = game.spawn_enemy_locked("goblin", {"x": 0, "z": 20})
    priest.z = -18
    now = time.monotonic()
    assert game._enemy_target_locked(near, now) == tank
    game._healing_threat_locked(priest, 100)
    assert not near.threat and not far.threat
    if exit_reason == "death":
        tank.dead = True
    elif exit_reason == "disconnect":
        tank.disconnected_at = now
    else:
        tank.stealth_until = now + 5
    assert game._enemy_target_locked(near, now + 1) is None
    assert not near.alerted and not near.target_id
    assert game._enemy_target_locked(far, now + 1) is None


def test_reaper_cannot_pick_an_unseen_backline_player_on_a_special():
    game, (tank, mage) = party("warrior", "mage")
    enemy = game.spawn_enemy_locked("reaper", {"x": 0, "z": -5})
    mage.z = -15  # Behind the Reaper, inside skill range and farther than the tank.
    now = time.monotonic() + 3
    game._tick_enemies_locked(now, .05)
    assert enemy.casting["abilityId"] == "enemy_reap"
    assert enemy.casting["targetId"] == tank.id


def test_ranged_target_must_be_in_range_and_visible_for_a_deliberate_pull():
    game, (mage,) = party("mage")
    mage.stats["autoAttackRange"] = 14
    enemy = game.spawn_enemy_locked("goblin", {"x": 0, "z": 20})
    mage.target_id = enemy.id
    now = time.monotonic()
    game._tick_players_locked(now, .05)
    assert not enemy.alerted
    enemy.z = 13
    game.map_objects = [{"x": 0, "z": 5, "blocksSight": True, "radius": .8}]
    game._tick_players_locked(now + 1, .05)
    assert not enemy.alerted
    game.map_objects.clear()
    game._tick_players_locked(now + 2, .05)
    assert enemy.alerted and enemy.target_id == mage.id


@pytest.mark.parametrize("kind", list(Game().enemies_data))
def test_every_basic_attack_warns_with_locked_geometry_and_can_miss(kind):
    game, (player,) = party("warrior")
    enemy = game.spawn_enemy_locked(kind, {"x": 1, "z": 0})
    enemy.alerted = True
    now = time.monotonic()
    enemy.special_attack_at = now + 30
    game._tick_enemies_locked(now, 0.05)
    assert player.hp == player.stats["maxHealth"]
    cast = enemy.casting
    assert cast and cast["duration"] >= 0.9
    warning, = game._snapshot_locked(player.id, include_static=False)["groundEffects"]
    assert warning["telegraph"] and warning["duration"] == cast["duration"]
    assert warning["innerRadius"] == 0 and warning["remaining"] > 0.75
    assert in_danger(warning, player.x, player.z)
    player.input = {"up": True}
    game._tick_players_locked(now + 0.6, 0.6)
    assert not in_danger(warning, player.x, player.z)
    game._tick_enemies_locked(cast["endAt"], 0.05)
    game._tick_ground_effects_locked(cast["endAt"])
    assert player.hp == player.stats["maxHealth"]
    assert not game.ground_effects
    impact = next(event for event in game.events if event["type"] == "ground_impact")
    assert all(impact.get(key) == warning.get(key) for key in ("x", "z", "radius", "innerRadius", "fromX", "fromZ"))


def test_standing_in_a_warning_is_mitigated_once_and_not_before_impact():
    game, (tank, ally) = party("warrior", "priest")
    for player in (tank, ally):
        player.hp = player.stats["maxHealth"] = 1000
    enemy = game.spawn_enemy_locked("archer", {"x": 10, "z": 0})
    enemy.alerted = True
    # Shot is a capsule. The priest stands partway down the line.
    ally.x = 5
    enemy.threat[tank.id] = 100
    game._tick_enemies_locked(time.monotonic(), 0.05)
    warning, = game.ground_effects
    game._tick_ground_effects_locked(warning["impactAt"] - 0.01)
    assert tank.hp == tank.stats["maxHealth"]
    game._tick_ground_effects_locked(warning["impactAt"])
    game._tick_ground_effects_locked(warning["impactAt"] + 1)
    for player in (tank, ally):
        assert player.damage_taken == pytest.approx(game._mitigate(3 * enemy.damage, player.stats["armor"]))
    assert tank.damage_taken < ally.damage_taken and tank.resource > 0


def test_dodging_or_stunning_curse_prevents_the_entire_dot():
    game, (player,) = party("warrior")
    game.wave["number"] = 7
    enemy = game.spawn_enemy_locked("cultist", {"x": 1, "z": 0})
    now = time.monotonic()
    enemy.special_attack_at = now
    game._tick_enemies_locked(now, .05)
    warning, = game.ground_effects
    assert warning["abilityId"] == "enemy_withering_curse"
    player.z = 4
    game._tick_ground_effects_locked(warning["impactAt"])
    assert not player.dots
    game._tick_enemies_locked(warning["impactAt"], .05)
    game._tick_enemies_locked(now + 11, .05)
    assert game.ground_effects
    enemy.stun_until = now + 14
    game._tick_enemies_locked(now + 11.1, .05)
    assert not game.ground_effects and not enemy.casting
    game._tick_ground_effects_locked(now + 15)
    assert not player.dots and not player.damage_taken


@pytest.mark.parametrize("number,boss,first,second", [
    (5, "tidecaller", "boss_tidal_cross", "boss_maelstrom"),
    (10, "arena_overlord", "boss_triple_meteor", "boss_fault"),
    (15, "storm_drake", "boss_fork", "boss_tempest"),
    (20, "thorn_king", "boss_briar_wall", "boss_bloom"),
    (25, "tidecaller", "boss_tidal_cross", "boss_maelstrom"),
    (30, "sun_empress", "boss_corona", "boss_sunburst"),
    (40, "void_hydra", "boss_breaths", "boss_abyss"),
    (50, "hourglass", "boss_clock", "boss_rewind"),
])
def test_each_boss_rotates_locked_patterns_and_enters_phase_two(number, boss, first, second):
    game, (player,) = party("warrior")
    game._start_wave_locked(number)
    assert game._snapshot_locked(player.id)["wave"]["bossType"] == boss
    enemy = next(iter(game.enemies.values()))
    if number == 5:
        support = next(e for e in game.enemies.values() if not e.boss)
        assert support.type == "bellwing"
        game._kill_enemy_locked(support.id)
    assert enemy.type == boss and enemy.boss and game.wave["nextWaveAt"] is None
    now = time.monotonic() + 4
    # The special timer alone cannot acquire a target on the far side of the arena.
    game._tick_enemies_locked(now, .05)
    assert not enemy.alerted and not enemy.casting and not game.ground_effects
    enemy.x, enemy.z, enemy.facing = 0, -8, 0
    game._tick_enemies_locked(now, .05)
    assert not game._stun_enemy_locked(player, enemy, "warrior_charge", .9, now)
    assert enemy.casting["abilityId"] == first
    assert len(game.ground_effects) > 1
    assert all(zone["abilityId"] == first and zone["duration"] >= 1.8 for zone in game.ground_effects)
    # Intersections and overlapping bombs must never multiply the damage of one cast.
    enemy.hp = enemy.max_health * .45
    impact = enemy.casting["endAt"]
    game._tick_enemies_locked(impact, .05)
    game._tick_ground_effects_locked(impact)
    assert enemy.phase == 2 and game._enemy_dict(enemy)["phase"] == 2
    assert len([e for e in game.events if e["type"] == "damage"]) == 1
    game._tick_enemies_locked(now + 4, .05)
    assert enemy.casting["abilityId"] == second
    game._kill_enemy_locked(enemy.id)
    if number % 15 == 0:
        partner, = game.enemies.values()
        assert partner.boss and game.wave["state"] == "active"
        game._kill_enemy_locked(partner.id)
    assert not game.ground_effects and game.wave["state"] == "break"
    assert player.legacy.journal.bosses == 1


def test_rings_have_a_safe_center_but_catch_players_crossing_the_band():
    game, (center, band, outside) = party("warrior", "hunter", "priest")
    enemy = game.spawn_enemy_locked("frostweaver", {"x": 8, "z": 0})
    outside.z, band.z = 9, 3.5
    game._start_enemy_cast_locked(enemy, center, "enemy_ice_ring", time.monotonic())
    warning, = game.ground_effects
    assert 0 < warning["innerRadius"] < warning["radius"]
    game._tick_ground_effects_locked(warning["impactAt"])
    assert not center.damage_taken and not outside.damage_taken and band.damage_taken > 0


@pytest.mark.parametrize("number,ability", [(30, "arena_lava"), (5, "arena_tide")])
def test_lanes_warn_the_full_length_then_expire_and_cancel_on_clear(number, ability):
    game, (player,) = party("warrior")
    game._start_wave_locked(number)
    game._tick_arena_surge_locked(game._surge_at)
    warning, = game.ground_effects
    assert warning["abilityId"] == ability and warning["duration"] == 2.6
    assert in_danger(warning, -24, 0) and in_danger(warning, 24, 0)
    player.z = 4
    game._tick_ground_effects_locked(warning["expiresAt"])
    assert not player.damage_taken and not game.ground_effects
    game._tick_arena_surge_locked(game._surge_at)
    assert game.ground_effects[0]["abilityId"] == ability
    assert any(in_danger(zone, player.x, player.z) for zone in game.ground_effects)
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert not game.ground_effects


def test_oracle_mend_can_be_interrupted_and_is_capped():
    game, (player,) = party("mage")
    oracle = game.spawn_enemy_locked("oracle", {"x": 2, "z": 0})
    ally = game.spawn_enemy_locked("warden", {"x": 3, "z": 0})
    ally.hp = ally.max_health * .5
    now = time.monotonic() + 5
    game._tick_enemy_special_locked(oracle, now)
    assert oracle.casting["targetId"] == ally.id
    oracle.stun_until = now + 2
    game._tick_enemies_locked(now + 1, .05)
    assert not oracle.casting and ally.hp == ally.max_health * .5
    game._tick_enemy_special_locked(oracle, now + 10)
    game._tick_enemies_locked(now + 13, .05)
    assert ally.hp == pytest.approx(ally.max_health * .82)
    game._tick_enemy_special_locked(oracle, now + 15.19)
    assert not oracle.casting
    game._tick_enemy_special_locked(oracle, now + 15.2)
    assert oracle.casting["duration"] == 1.65
    game._tick_enemies_locked(now + 17, .05)
    assert ally.hp == ally.max_health


def test_taunt_can_recover_aggro_and_healing_threat_is_shared():
    game, (tank, damage, priest) = party("warrior", "mage", "priest")
    tank.combat_role = "tank"
    enemy = game.spawn_enemy_locked("brute", {"x": 4, "z": 0})
    game.spawn_enemy_locked("goblin", {"x": -4, "z": 0})
    for foe in game.enemies.values():
        assert game._enemy_target_locked(foe, time.monotonic()) == tank
    game._healing_threat_locked(priest, 40)
    assert sum(e.threat[priest.id] for e in game.enemies.values()) == 20
    game._damage_enemy_locked(damage, enemy, 100, "physical", 1)
    game._damage_enemy_locked(tank, enemy, 10, "physical", 1)
    assert enemy.target_id == damage.id
    assert enemy.threat[tank.id] == pytest.approx(game._mitigate(10, enemy.armor) * game.constants["tankThreatMultiplier"])
    game._damage_enemy_locked(tank, enemy, 10, "physical", 3, "warrior_taunting_blow")
    assert enemy.target_id == tank.id
    tank.stealth_until = time.monotonic() + 10
    assert game._enemy_target_locked(enemy, time.monotonic()) == damage


def test_stacked_level_rewards_survive_the_previous_choice():
    game, (p,) = party("hunter")
    game._give_xp_locked(p, 300)
    assert p.level == 3 and game._player_dict(p, time.monotonic())["pendingUpgradeCount"] == 2
    game._choose_upgrade_locked(p, "learn:hunter_quick_shot")
    assert p.pending_upgrade_count == 1
    assert p.pending_upgrades and all(u["id"] != "learn:hunter_quick_shot" for u in p.pending_upgrades)
    game._choose_upgrade_locked(p, "max_health")
    assert not p.pending_upgrades and not p.pending_upgrade_count


def test_spectators_do_not_scale_waves_and_enemy_count_stays_bounded():
    game, (player,) = party("hunter")
    for _ in range(10):
        assert game.add_player_locked().spectator
    game._start_wave_locked(1)
    assert len(game.enemies) == 3 and all(enemy.max_health == 70 for enemy in game.enemies.values())
    larger, _ = party("warrior", "priest", "mage", "hunter", "shaman")
    larger._start_wave_locked(1)
    assert len(larger.enemies) == 6 and all(enemy.max_health > 70 for enemy in larger.enemies.values())
    for number in range(1, 105):
        larger.enemies.clear()
        larger._start_wave_locked(number)
        if number % 20 == 7:
            assert larger.wave["special"] == "skyfire" and not larger.enemies
        else:
            assert 1 <= len(larger.enemies) <= MAX_ENEMIES
        assert larger.wave["boss"] == (number % 5 == 0)


@pytest.mark.parametrize("wave", [1, 5, 23, 21, 48, 50, 51])
def test_each_extra_player_increases_enemy_health_even_in_full_packs(wave):
    previous = 0
    for size in range(1, 7):
        game, _ = party(*(["mage"] * size))
        game._start_wave_locked(wave)
        first = next(iter(game.enemies.values()))
        assert first.max_health > previous
        if first.boss:
            assert first.hp == pytest.approx(first.max_health)
            if size > 1:
                assert first.max_health == pytest.approx(previous * size / (size - 1), abs=.2)
        if wave == 1:
            assert first.max_health == pytest.approx(70 * (1 + .4 * (size - 1)))
        previous = first.max_health


@pytest.mark.parametrize("kind,ability,hp,damage", [
    ("brute", "enemy_charge", 210, 30), ("warden", "enemy_quake", 180, 26),
    ("tidecaller", "boss_tidal_cross", 620, 27), ("storm_drake", "boss_tempest", 1030, 41),
])
def test_heavy_attacks_use_the_new_damage_for_both_basic_and_special(kind, ability, hp, damage):
    game, (target,) = party("warrior")
    enemy = game.spawn_enemy_locked(kind)
    assert enemy.max_health == hp and enemy.damage == damage * 1.25
    game._start_enemy_cast_locked(enemy, target, ability, time.monotonic())
    assert game.ground_effects[0]["damage"] == pytest.approx(3 * enemy.damage * game.enemy_attacks[ability]["power"])


@pytest.mark.asyncio
async def test_jump_lands_on_rock_walks_off_and_cannot_walk_back_or_jump_through_tree():
    game, (hero,) = party("mage")
    game._generate_map_locked()
    rock = max((o for o in game.map_objects if o["type"] == "rock"), key=lambda o: o["radius"])
    rock.update(x=0, z=0)
    game.map_objects = [rock]
    edge = rock["radius"] + .55
    hero.x, hero.z = -edge, 0
    hero.input = {"right": True}
    hero.stats["moveSpeed"] = 5
    now = time.monotonic()
    game._tick_players_locked(now, .05)
    assert hero.x == pytest.approx(-edge)
    assert not game._line_of_sight_blocked_locked(-3, 0, 3, 0)
    await game.handle_message(hero.id, {"type": "jump"})
    land = hero.jump_until
    for i in range(7):
        game._tick_players_locked(land - .32 + i * .05, .05)
    hero.input = {}
    game._tick_players_locked(land + .2, .05)
    position = game._player_dict(hero, land + .2)["position"]
    assert abs(hero.x) < .3 and position["y"] > .5
    hero.input = {"right": True}
    for i in range(9):
        game._tick_players_locked(land + .3 + i * .05, .05)
    assert hero.x > edge and hero.on_rock is None
    hero.input = {"left": True}
    for i in range(5):
        game._tick_players_locked(land + 1 + i * .05, .05)
    assert hero.x == pytest.approx(edge)
    game.map_objects = [dict(rock, type="tree", blocksSight=True)]
    await game.handle_message(hero.id, {"type": "jump"})
    game._tick_players_locked(hero.jump_until - .1, .05)
    assert hero.x == pytest.approx(edge)
    assert game._line_of_sight_blocked_locked(-3, 0, 3, 0)


def test_standing_on_a_rock_still_allows_melee_attacks():
    game, (hero,) = party("warrior")
    game.map_objects = [{"type": "rock", "radius": 1.2, "blocksMovement": True, "x": 0, "z": 0}]
    game._push_out_of_map_objects_locked(hero, jumping=True)
    runner = game.spawn_enemy_locked("runner", {"x": -4, "z": 0})
    for i in range(25):
        game._tick_enemies_locked(100 + .05 * i, .05)
        if runner.casting:
            break
    assert runner.casting and runner.casting["abilityId"] == "enemy_swing"


def test_melee_pack_rounds_cover_and_reaches_player_under_20_seconds():
    state = random.getstate()
    try:
        for seed in range(4):
            random.seed(seed)
            game, (player,) = party("warrior")
            player.x = 4
            game._generate_map_locked()
            game._start_wave_locked(1)
            for enemy in game.enemies.values():
                for step in range(400):
                    if game._distance(enemy, player) <= enemy.attack_range and not game._line_of_sight_blocked_locked(
                        enemy.x, enemy.z, player.x, player.z
                    ):
                        break
                    game._pursue_locked(enemy, player, step / 20, .05)
                assert math.hypot(enemy.x - player.x, enemy.z - player.z) <= enemy.attack_range
    finally:
        random.setstate(state)


@pytest.mark.asyncio
async def test_break_vote_is_unanimous_reversible_and_excludes_spectators():
    game, (tank, priest) = party("warrior", "priest")
    spectator = game.add_player_locked()
    game._start_wave_locked(1)
    vote = {"type": "next_wave_ready", "ready": True}
    await game.handle_message(tank.id, vote)
    assert not tank.next_wave_ready
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    await game.handle_message(tank.id, vote)
    await game.handle_message(spectator.id, vote)
    await game.tick()
    assert game.wave["state"] == "break"
    assert not (await game.snapshot(spectator.id))["wave"]["canSkip"]
    wave = (await game.snapshot(tank.id))["wave"]
    assert wave["canSkip"] and wave["voteCount"] == 1 and wave["readyCount"] == 2
    await game.handle_message(tank.id, {**vote, "ready": False})
    await game.handle_message(priest.id, vote)
    await game.tick()
    assert game.wave["state"] == "break"
    await game.handle_message(tank.id, vote)
    await game.tick()
    assert game.wave["state"] == "active" and game.wave["number"] == 2
    assert not tank.next_wave_ready and not priest.next_wave_ready


@pytest.mark.asyncio
async def test_warrior_can_strike_on_first_contact_without_clicking():
    game = Game()
    player = game.add_player_locked()
    await game.handle_message(player.id, {"type": "select_class", "classId": "warrior"})
    game._start_match_locked()
    assert player.resource == game.abilities["warrior_strike"]["resourceCost"]["amount"]
    enemy = next(iter(game.enemies.values()))
    enemy.x, enemy.z = player.x + 1.8, player.z
    enemy.facing = -math.pi / 2
    game._tick_players_locked(time.monotonic(), .05)
    assert player.target_id == enemy.id
    await game.handle_message(player.id, {"type": "cast_ability", "abilitySlot": 1})
    assert 0 < player.resource < 20 and enemy.hp < enemy.max_health
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    await game.handle_message(player.id, {"type": "next_wave_ready", "ready": True})
    await game.tick()
    assert game.wave["number"] == 2 and player.resource == 20


def test_repeating_boss_rotations_never_reset_to_tutorial_health_or_damage():
    game, _ = party("warrior", "priest")
    previous_hp = previous_damage = 0
    for wave in range(5, 65, 5):
        game.enemies.clear()
        game._start_wave_locked(wave)
        boss = next(e for e in game.enemies.values() if e.boss)
        # Compare the chapter's main boss before sharing pressure with a partner.
        hp = boss.max_health / (TWIN_HEALTH if wave % 15 == 0 else 1)
        damage = boss.damage / (TWIN_DAMAGE if wave % 15 == 0 else 1)
        assert hp > previous_hp and damage > previous_damage
        previous_hp, previous_damage = hp, damage


def test_backstep_leaves_a_short_turn_window_without_cancelling_a_cast():
    game, (rogue,) = party("rogue")
    enemy = game.spawn_enemy_locked("brute", {"x": 4, "z": 0})
    enemy.alerted = True
    enemy.facing = -math.pi / 2
    rogue.resource = 100
    game._finish_cast_locked(rogue, "rogue_backstep", enemy.id)
    now = time.monotonic()
    assert rogue.x > enemy.x and enemy.hp < enemy.max_health
    game._tick_enemies_locked(now + 0.3, 0.05)
    assert enemy.facing == -math.pi / 2 and enemy.casting is None
    game._tick_enemies_locked(now + 0.5, 0.05)
    assert enemy.facing == pytest.approx(math.pi / 2)
    assert enemy.casting["abilityId"] == "enemy_swing"
    locked = dict(enemy.casting)
    game._backstep_locked(rogue, enemy, {})
    game._tick_enemies_locked(now + 0.65, 0.05)
    assert enemy.casting == locked


@pytest.mark.parametrize("number", range(1, 5))
def test_no_map_attacks_during_intro(number):
    game, _ = party("warrior")
    game._start_wave_locked(number)
    game._tick_arena_surge_locked(time.monotonic() + 300)
    assert not game.ground_effects and not game.wave["hazard"] and game.wave["zone"] == "grove"


@pytest.mark.parametrize("number,name", [
    (5, "tide"), (30, "lava"), (23, "tempest"), (8, "eruption"), (24, "maelstrom"), (10, "fault"),
])
def test_arena_rotation_preserves_timing_and_hits_once(number, name):
    game, (player,) = party("warrior")
    game._start_wave_locked(number)
    player.hp = player.stats["maxHealth"] = 2000
    for _ in range(3):
        now = game._surge_at
        game._tick_arena_surge_locked(now)
        zone = game.ground_effects[0]
        assert zone["abilityId"] == "arena_" + name
        base = (14 + min(24, number) * 1.5) * 2.4
        assert zone["_enemyDamage"] == pytest.approx(base)
        assert zone["damage"] == pytest.approx(base * 3 * 3)
        player.hp = player.stats["maxHealth"]
        assert game._surge_at - now == pytest.approx(max(9, 15 - number * .35))
        assert zone["impactAt"] - now == pytest.approx(2.6)
        hp = player.hp
        game._tick_ground_effects_locked(zone["impactAt"] - .01)
        assert player.hp == hp
        if name == "maelstrom":
            assert not in_danger(zone, zone["x"], zone["z"])
        game._tick_ground_effects_locked(zone["expiresAt"])
        assert hp - player.hp == pytest.approx(game._mitigate(zone["damage"], player.stats["armor"]))
        assert not game.ground_effects
    game._tick_arena_surge_locked(game._surge_at)
    assert all(z["abilityId"] == "arena_" + name for z in game.ground_effects)


@pytest.mark.parametrize("number", [20, 51])
def test_jungle_warns_before_sweeping_each_player_once(number):
    game, (player,) = party("warrior")
    game._start_wave_locked(number)
    game._tick_arena_surge_locked(game._surge_at)
    zone, = game.ground_effects
    assert zone["abilityId"] == "arena_vines"
    start = zone["impactAt"]
    game._tick_ground_effects_locked(start + .35)
    assert not player.damage_taken
    game._tick_ground_effects_locked(start + .94)
    hit = player.damage_taken
    assert hit > 0
    game._tick_ground_effects_locked(zone["expiresAt"])
    assert player.damage_taken == hit


def test_tide_hits_at_crest_only_once_and_cancels_on_clear():
    game, (player,) = party("mage")
    game._start_wave_locked(5)
    game._tick_arena_surge_locked(game._surge_at)
    zone, = game.ground_effects
    start = zone["impactAt"]
    game._tick_ground_effects_locked(start + .75)
    assert not player.damage_taken
    game._tick_ground_effects_locked(start + 1.2)
    hit = player.damage_taken
    assert hit > 0
    assert "_hit" not in game._ground_effects_dict(start + 1.2)[0]
    game._tick_ground_effects_locked(start + 1.25)
    assert player.damage_taken == hit
    for enemy_id in list(game.enemies):
        game._kill_enemy_locked(enemy_id)
    assert not game.ground_effects


@pytest.mark.parametrize("wave", [5, 30, 23, 8, 24, 10, 20])
def test_enemies_escape_each_arena_shape_and_do_not_walk_back_in(wave):
    game, (player,) = party("warrior")
    # Keep the stationary target alive through both arena and enemy hits.
    player.hp = player.stats["maxHealth"] = 3000
    game._start_wave_locked(wave)
    enemy = next(iter(game.enemies.values()))
    game.enemies = {enemy.id: enemy}
    enemy.x, enemy.z = 0, -.2
    enemy.alerted, enemy.target_id = True, player.id
    enemy.special_attack_at = math.inf
    now = game._surge_at
    game._tick_arena_surge_locked(now)
    zones = list(game.ground_effects)
    assert any(in_danger(zone, enemy.x, enemy.z) for zone in zones)
    for frame in range(1, 102):
        x, z = enemy.x, enemy.z
        stamp = now + frame * .05
        game._tick_enemies_locked(stamp, .05)
        assert math.hypot(enemy.x - x, enemy.z - z) <= enemy.move_speed * .05 + 1e-8
        if stamp <= zones[0]["impactAt"] and frame >= 45:
            assert not any(in_danger(zone, enemy.x, enemy.z) for zone in zones)
        game._tick_ground_effects_locked(stamp)
    assert enemy.hp == enemy.max_health and enemy.target_id == player.id


def test_charger_avoids_a_blocked_lane_then_resumes_pursuit():
    game, (player,) = party("warrior")
    player.x = 10
    game.wave["number"] = 7
    game.map_objects = [{"type": "tree", "x": 0, "z": 2, "radius": .8, "blocksMovement": True}]
    enemy = game.spawn_enemy_locked("brute", {"x": 0, "z": .4})
    enemy.alerted, enemy.target_id = True, player.id
    enemy.special_attack_at = 0
    now = time.monotonic()
    game._warn_locked("arena", "arena_lava", [{"fromX": -28, "fromZ": 0, "x": 28, "z": 0}], 60, now)
    for frame in range(1, 53):
        game._tick_enemies_locked(now + frame * .05, .05)
        assert not enemy.casting
        assert math.hypot(enemy.x, enemy.z - 2) >= 1.35 - 1e-8
    game._tick_ground_effects_locked(now + 2.6)
    assert enemy.hp == enemy.max_health and abs(enemy.z) > 2.2
    game._tick_enemies_locked(now + 2.65, .05)
    assert enemy.casting["abilityId"] == "enemy_charge"


def test_freeze_holds_enemy_in_crossing_fault_for_one_mitigated_hit():
    game, (mage,) = party("mage")
    mage.x, mage.z, mage.resource = 3, 3, 100
    enemy = game.spawn_enemy_locked("brute", {"x": 0, "z": 0})
    now = time.monotonic()
    game._warn_locked("arena", "arena_fault", [
        {"fromX": -20, "fromZ": 0, "x": 20, "z": 0},
        {"fromX": 0, "fromZ": -20, "x": 0, "z": 20},
    ], 60, now)
    enemy.fear_until = now + 2
    game._finish_cast_locked(mage, "mage_frost_nova", None)
    hp, threat = enemy.hp, dict(enemy.threat)
    for frame in range(1, 53):
        game._tick_enemies_locked(now + frame * .05, .05)
        assert (enemy.x, enemy.z) == (0, 0)
    game._tick_ground_effects_locked(now + 2.59)
    assert enemy.hp == hp
    game._tick_ground_effects_locked(now + 2.6)
    assert enemy.hp == pytest.approx(hp - game._mitigate(60, enemy.armor))
    assert enemy.threat == threat and not enemy.stun_until
    assert [e["targetId"] for e in game.events if e["type"] == "damage" and e["sourceId"] == "arena"] == [enemy.id]


def test_frost_nova_stops_pursuit_for_exactly_three_seconds(monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game, (mage,) = party("mage")
    mage.x, mage.z, mage.resource = 5, 0, 100
    enemy = game.spawn_enemy_locked("goblin", {"x": 0, "z": 0})
    game._finish_cast_locked(mage, "mage_frost_nova", None)
    now = 102.999
    game._tick_enemies_locked(now, .05)
    assert (enemy.x, enemy.z) == (0, 0)
    assert enemy.target_id == mage.id and not enemy.stun_until
    now = 103.
    game._tick_enemies_locked(now, .05)
    assert enemy.x > 0
    assert not game._enemy_dict(enemy)["activeEffects"]


def test_frost_nova_prevents_an_enemy_charge_even_after_the_warning_appears(monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game, (mage,) = party("mage")
    game.wave["number"] = 7
    mage.x, mage.z, mage.resource = 5, 0, 100
    brute = game.spawn_enemy_locked("brute", {"x": 0, "z": 0})
    brute.alerted, brute.target_id, brute.special_attack_at = True, mage.id, 0
    game._tick_enemies_locked(now, .05)
    assert brute.casting["abilityId"] == "enemy_charge"
    impact = brute.casting["endAt"]
    game._finish_cast_locked(mage, "mage_frost_nova", None)
    now = impact
    game._tick_enemies_locked(now, .05)
    game._tick_ground_effects_locked(now)
    assert (brute.x, brute.z) == (0, 0) and mage.hp == mage.stats["maxHealth"]
    brute.special_attack_at = 0
    game._tick_enemies_locked(now, .05)
    assert not brute.casting
    now = 103.
    game._tick_enemies_locked(now, .05)
    assert brute.casting["abilityId"] == "enemy_charge"


@pytest.mark.parametrize("kind,attack,distance", [("goblin", "enemy_swing", 1), ("sorcerer", "enemy_bolt", 5)])
@pytest.mark.parametrize("already_casting", [False, True])
def test_frost_nova_allows_new_and_pending_enemy_attacks(monkeypatch, kind, attack, distance, already_casting):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game, (mage,) = party("mage")
    mage.x, mage.z, mage.resource = distance, 0, 100
    enemy = game.spawn_enemy_locked(kind, {"x": 0, "z": 0})
    enemy.attack_at, enemy.special_attack_at = 0, now + 10
    enemy.alerted = True
    enemy.threat[mage.id] = 1
    if already_casting:
        game._tick_enemies_locked(now, .05)
        assert enemy.casting["abilityId"] == attack
        deadline = enemy.casting["endAt"]
        now += .25
    game._finish_cast_locked(mage, "mage_frost_nova", None)
    game._tick_enemies_locked(now, .05)
    assert enemy.hp < enemy.max_health and not enemy.stun_until
    assert enemy.casting["abilityId"] == attack
    if already_casting:
        assert enemy.casting["endAt"] == deadline
    now = enemy.casting["endAt"]
    game._tick_enemies_locked(now, .05)
    game._tick_ground_effects_locked(now)
    assert mage.hp < mage.stats["maxHealth"]
    assert (enemy.x, enemy.z) == (0, 0)


def test_moving_arena_wave_hits_each_enemy_only_at_the_crest_and_only_once():
    game, (player,) = party("mage")
    player.z = 10
    enemy = game.spawn_enemy_locked("brute", {"x": 0, "z": 0})
    now = time.monotonic()
    game._warn_locked("arena", "arena_tide", [{"fromX": -28, "fromZ": 0, "x": 28, "z": 0}], 42, now)
    start = game.ground_effects[0]["impactAt"]
    game._tick_ground_effects_locked(start + .8)
    assert enemy.hp == enemy.max_health
    for offset in (1.2, 1.21, 1.25, 2.4):
        game._tick_ground_effects_locked(start + offset)
        assert enemy.hp == pytest.approx(enemy.max_health - game._mitigate(42, enemy.armor))
    assert not enemy.threat and not enemy.alerted


def test_only_arena_damage_can_kill_enemy_for_shared_xp_and_wave_clear():
    game, (player,) = party("mage")
    enemy = game.spawn_enemy_locked("goblin", {"x": 12, "z": 0})
    player.target_id = enemy.id
    now = time.monotonic()
    center = {"x": enemy.x, "z": enemy.z}
    game._warn_locked(enemy.id, "enemy_small_meteor", [center], 999, now)
    game._tick_ground_effects_locked(now + 4)
    assert enemy.hp == enemy.max_health
    game._warn_locked("arena", "arena_eruption", [center, {"x": 0, "z": 0}], 80, now + 4)
    game._tick_ground_effects_locked(now + 7)
    assert player.damage_taken > 0 and player.xp == enemy.xp
    assert not player.kills and not player.damage_dealt and not player.target_id
    assert not game.enemies and not game.ground_effects and game.wave["state"] == "break"


def test_stun_cancels_regular_meteor_and_blocks_attacks_until_expiry():
    game, (player,) = party("paladin")
    enemy = game.spawn_enemy_locked("sorcerer", {"x": 1, "z": 0})
    player.resource = 100
    enemy.alerted = True
    enemy.threat[player.id] = 10
    now = time.monotonic()
    game._start_enemy_cast_locked(enemy, player, "enemy_small_meteor", now)
    assert enemy.casting and game.ground_effects
    game._finish_cast_locked(player, "paladin_hammer_of_justice", enemy.id)
    assert not enemy.casting and not game.ground_effects
    assert any(e["type"] == "cast_cancelled" and e["sourceId"] == enemy.id for e in game.events)
    assert enemy.stun_until >= now + 2
    assert game._enemy_dict(enemy)["stunRemaining"] > 1.9
    game._stun_enemy_locked(player, enemy, "warrior_charge", .5, now + .1)
    assert enemy.stun_until >= now + 2
    enemy.attack_at = enemy.special_attack_at = 0
    game._tick_enemies_locked(enemy.stun_until - .001, .01)
    assert not enemy.casting and (enemy.x, enemy.z) == (1, 0)
    game._resolve_warnings_locked(now + 10)
    assert player.hp == player.stats["maxHealth"]
    game._tick_enemies_locked(enemy.stun_until + .001, .01)
    assert enemy.casting


@pytest.mark.parametrize("ability", [
    "paladin_hammer_of_justice", "rogue_kidney_shot", "warrior_concussive_slam", "warrior_charge",
    "hunter_snare_trap", "druid_maim", "druid_bear_bash", "mage_frost_nova",
])
def test_wave_boss_takes_damage_without_stun_or_losing_meteors(ability, monkeypatch):
    now = 100.
    monkeypatch.setattr(time, "monotonic", lambda: now)
    game, (player,) = party(ability.split("_")[0])
    game.wave["number"] = 10
    player.resource = 100
    player.shapeshift_form = game.abilities[ability].get("requiredForm")
    boss = game.spawn_enemy_locked("arena_overlord", {"x": 8 if ability == "warrior_charge" else 2, "z": 0})
    game._start_enemy_cast_locked(boss, player, "boss_triple_meteor", now)
    deadline = boss.casting["endAt"]
    warnings = [e["id"] for e in game.ground_effects]
    assert len(warnings) == 3
    if ability == "druid_bear_bash":
        guard = game.spawn_enemy_locked("brute", {"x": -2, "z": 0})
    game._finish_cast_locked(player, ability, boss.id)
    if ability == "warrior_charge":
        game._advance_charge_locked(player, .4)
        assert not player.charge and game._distance(player, boss) == pytest.approx(1.45)
    elif ability == "hunter_snare_trap":
        game._tick_ground_effects_locked(now)
    elif ability == "druid_bear_bash":
        assert guard.hp < guard.max_health and guard.stun_until == now + 1.5
    elif ability == "mage_frost_nova":
        assert any(e["abilityId"] == ability and e["endAt"] == now + 3 for e in boss.active_effects)
    assert boss.hp < boss.max_health and not boss.stun_until and not game._enemy_dict(boss)["stunRemaining"]
    assert not any(e.get("stun") for e in boss.active_effects)
    control = [e["status"] for e in game.events if e["type"] == "status" and e["targetId"] == boss.id
               and e["status"] in ("stunned", "stun_immune")]
    assert control == ([] if ability == "mage_frost_nova" else ["stun_immune"])
    assert boss.casting and boss.casting["endAt"] == deadline
    assert [e["id"] for e in game.ground_effects] == warnings
    game._tick_enemies_locked(deadline, .05)
    game._tick_ground_effects_locked(deadline)
    assert len([e for e in game.events if e["type"] == "ground_impact" and e["sourceId"] == boss.id]) == 3
    if ability != "warrior_charge":  # Charge moves the player away from the original impact.
        assert player.hp < player.stats["maxHealth"]


def test_boss_resists_fear_and_grip_stun_but_still_gets_pulled_and_damaged():
    game, (warlock, knight) = party("warlock", "deathknight")
    warlock.resource = knight.resource = 100
    boss = game.spawn_enemy_locked("tidecaller", {"x": 8, "z": 0})
    game._start_enemy_cast_locked(boss, knight, "boss_tidal_cross", time.monotonic())
    game._finish_cast_locked(warlock, "warlock_fear", boss.id)
    assert boss.casting and not boss.fear_until and not boss.stun_until
    game._finish_cast_locked(knight, "deathknight_death_grip", boss.id)
    assert game._distance(knight, boss) == pytest.approx(1.45)
    assert boss.hp < boss.max_health and not boss.stun_until
    assert boss.casting and game.ground_effects
    assert [e["abilityId"] for e in game.events if e.get("status") == "stun_immune"] == [
        "warlock_fear", "deathknight_death_grip"]
