"""Wave-only boss mechanics exercised through the normal warning and movement ticks."""
import math
from types import SimpleNamespace

import pytest

from app import bots, motion
from app.encounters import in_danger
from app.game import Game
from app.wave_bosses import FLIGHT, Toss


@pytest.fixture
def fight(monkeypatch):
    clock = SimpleNamespace(now=500.)
    monkeypatch.setattr("app.game.time", SimpleNamespace(monotonic=lambda: clock.now))

    def start(wave, *heroes):
        game = Game()
        group = [game.add_player_locked() for hero in heroes]
        for player, hero in zip(group, heroes):
            player.class_id = hero
        game._start_match_locked()
        game.enemies.clear()
        game.map_objects.clear()
        game._start_wave_locked(wave)
        for p in group:
            p.stats["critChance"] = 0
            p.hp = p.stats["maxHealth"] = 10000.
            p.x = p.z = 0
            p.auto_attack_at = math.inf
        king = next(iter(game.enemies.values()))
        for other in list(game.enemies.values())[1:]:
            game._kill_enemy_locked(other.id)
        king.x, king.z, king.facing = 0., -3., 0.
        king.alerted, king.target_id = True, group[0].id
        king.threat = {p.id: 50-i for i, p in enumerate(group)}
        king.attack_at = king.special_attack_at = king.auto_attack_at = math.inf
        king.signature.ready_at = clock.now
        return game, king, group, clock
    return start


def impact(game, boss, clock):
    clock.now = boss.casting["endAt"]
    game._tick_players_locked(clock.now, .05)
    game._tick_enemies_locked(clock.now, .05)
    game._tick_ground_effects_locked(clock.now)


def test_overlord_cone_spans_room_and_locks_highest_threat(fight):
    game, boss, (tank, front, rear), clock = fight(10, "warrior", "warrior", "warrior")
    tank.bot_role = "tank"
    boss.z, tank.z, front.z, rear.z = -18, -16.5, 26, -21
    game._tick_enemies_locked(clock.now, .05)
    zone, = game.ground_effects
    assert zone["abilityId"] == "boss_cleave"
    assert in_danger(zone, front.x, front.z) and not in_danger(zone, rear.x, rear.z)
    assert "_braced" not in game._ground_effects_dict(clock.now)[0]
    assert not bots.dodge(game, tank, clock.now)
    # A taunt after the windup begins cannot rotate the cone underneath the party.
    boss.threat[rear.id] = 1000
    impact(game, boss, clock)
    assert tank.damage_taken == pytest.approx(front.damage_taken * .35)
    assert front.damage_taken > 0 and not rear.damage_taken
    clock.now = boss.signature.ready_at
    game._tick_enemies_locked(clock.now, .05)
    assert boss.casting["targetId"] == rear.id
    assert not in_danger(game.ground_effects[0], front.x, front.z)


def test_bot_tank_turns_overlord_away_before_the_tell(fight):
    game, boss, (tank, hunter), clock = fight(10, "warrior", "hunter")
    tank.bot_role = "tank"
    tank.z = boss.z + 1
    hunter.z = 5
    tank.global_cooldown_until = clock.now + 5
    bots.drive(game, tank, clock.now, False)
    assert tank.direction[1] < -.95


def test_geysers_throw_separate_arcs_then_crash_once_per_player(fight):
    game, boss, (a, b, escaped, ally), clock = fight(5, "mage", "hunter", "priest", "warrior")
    game._tick_enemies_locked(clock.now, .05)
    assert boss.casting["abilityId"] == "boss_geyser"
    escaped.x, ally.x = -12, 12
    impact(game, boss, clock)
    assert not escaped.jump and not ally.jump
    assert isinstance(a.jump, Toss) and isinstance(b.jump, Toss)
    assert math.dist(a.jump.destination, b.jump.destination) >= 6
    assert len(game.ground_effects) == 2 and boss.casting["abilityId"] == "boss_crash"
    duration = boss.casting["duration"]
    landing = a.jump.destination
    clock.now += duration / 2
    game._tick_players_locked(clock.now, .05)
    snap = game._snapshot_locked(a.id)["players"][a.id]
    assert snap["jumping"] and snap["jumpLift"] > motion.LIFT
    assert snap["jumpTime"] == pytest.approx(duration / 2)
    assert math.hypot(a.x, a.z) == pytest.approx(4.)
    assert not a.damage_taken and not b.damage_taken
    ally.x, ally.z = landing
    impact(game, boss, clock)
    assert (a.x, a.z) == pytest.approx(landing)
    assert not a.jump and not b.jump and not game.ground_effects
    assert a.damage_taken and b.damage_taken and ally.damage_taken and not escaped.damage_taken
    assert len([e for e in game.events if e.get("abilityId") == "boss_crash" and e["type"] == "damage"]) == 3


def test_geyser_respects_resume_and_releases_victims_on_caster_death(fight):
    game, boss, (p,), clock = fight(5, "warrior")
    game._tick_enemies_locked(clock.now, .05)
    impact(game, boss, clock)
    assert p.jump
    starts = p.jump.start
    before = p.jump_until
    game._resume_party_locked(20)
    clock.now += 20
    assert p.jump.start == starts + 20
    assert game.ground_effects[0]["impactAt"] == p.jump_until == before + 20
    game._kill_enemy_locked(boss.id)
    assert game.wave["state"] == "break" and not game.ground_effects and not p.jump


def test_airborne_drake_rejects_melee_charges_and_ground_hits_then_lands(fight):
    game, boss, (warrior, hunter), clock = fight(15, "warrior", "hunter")
    boss.hp *= .49
    boss.z = -1
    game._tick_enemies_locked(clock.now, .05)
    assert boss.phase == 2
    clock.now += 1
    assert game._enemy_dict(boss)["airborne"] == 1
    before = boss.hp
    warrior.target_id = boss.id
    warrior.resource = 100
    game._cast_ability_locked(warrior, 1)
    assert game.events[-1]["status"] == "airborne" and not warrior.cooldowns
    game._finish_cast_locked(warrior, "warrior_charge", boss.id)
    assert not warrior.charge
    for move in ("warrior_whirlwind", "warrior_heroic_leap", "auto_attack", "rogue_backstep", "hunter_call_wolf"):
        game._damage_enemy_locked(warrior, boss, 50, "physical", 1, move)
    game._arena_hit_locked(boss, 1200, "fire", "arena_lava", clock.now)
    assert boss.hp == before and not warrior.damage_dealt
    # A point-blank bow shot still connects.
    game._damage_enemy_locked(hunter, boss, 100, "physical", 1, "auto_attack")
    assert boss.hp < before and hunter.damage_dealt
    clock.now = boss.signature.takeoff + FLIGHT - 2
    game._tick_enemies_locked(clock.now, .05)
    assert boss.casting["abilityId"] == "boss_dive"
    assert boss.casting["duration"] == game.ground_effects[0]["duration"]
    hunter.z = 15
    impact(game, boss, clock)
    assert "airborne" not in game._enemy_dict(boss)
    assert warrior.damage_taken and not hunter.damage_taken
    game._cast_ability_locked(warrior, 1)
    assert warrior.damage_dealt


def test_heartwood_guards_block_every_hit_and_do_not_inflate_experience(fight):
    game, boss, (p,), clock = fight(20, "warrior")
    boss.hp *= .69
    before = boss.hp
    game._tick_enemies_locked(clock.now, .05)
    guards = [e for e in game.enemies.values() if e.linked_to]
    assert len(guards) == 2 and game._enemy_dict(boss)["shielded"]
    assert all(game._enemy_dict(e)["linkedTo"] == boss.id and e.elite and e.hp >= .13*boss.max_health for e in guards)
    p.bot_role = "tank"
    bots.drive(game, p, clock.now, False)
    assert p.target_id in boss.signature.links
    for guard in guards:
        game._damage_enemy_locked(p, boss, 1e6, "physical", 1, "auto_attack")
        game._arena_hit_locked(boss, 1e6, "fire", "arena_eruption", clock.now)
        assert boss.hp == before
        game._damage_enemy_locked(p, guard, 1e6, "physical", 1, "auto_attack")
        assert not p.xp and not p.legacy.run.waves
    assert "shielded" not in game._enemy_dict(boss)
    game._tick_enemies_locked(clock.now, .05)
    assert len(game.enemies) == 1
    game._damage_enemy_locked(p, boss, 1e6, "physical", 1, "auto_attack")
    assert game.wave["state"] == "break" and p.legacy.run.waves == 1


def test_total_eclipse_shifts_the_shelter_and_bots_run_early(fight):
    game, boss, (p, other), clock = fight(65, "warrior", "mage")
    game._tick_enemies_locked(clock.now, .05)
    zone, = game.ground_effects
    assert zone["abilityId"] == "boss_eclipse"
    p.x, p.z = zone["x"], zone["z"]
    other.x, other.z = 0, -26
    assert bots.dodge(game, other, clock.now) and other.direction[1] > .8
    impact(game, boss, clock)
    assert not p.damage_taken and other.damage_taken
    clock.now = boss.signature.ready_at
    game._tick_enemies_locked(clock.now, .05)
    assert (game.ground_effects[0]["x"], game.ground_effects[0]["z"]) != (p.x, p.z)


def test_hydra_suction_can_be_outrun_or_jumped(fight):
    game, boss, (idle, runner, jumper), clock = fight(40, "warrior", "hunter", "priest")
    game._tick_enemies_locked(clock.now, .05)
    assert boss.casting["abilityId"] == "boss_vortex"
    motion.begin(jumper, clock.now, 0)
    bots.steer(runner, 0, 1)
    game._tick_players_locked(clock.now, .1)
    assert idle.z < 0 and runner.z > 0 and jumper.z == 0
    for _ in range(32):
        clock.now += .1
        game._tick_players_locked(clock.now, .1)
    impact(game, boss, clock)
    assert idle.damage_taken and not runner.damage_taken


def test_time_lock_rewinds_to_each_mark_then_hits_only_the_second_miss(fight):
    game, boss, (p, other), clock = fight(50, "rogue", "mage")
    p.x, other.x = -6., 6.
    game._tick_enemies_locked(clock.now, .05)
    assert boss.casting["abilityId"] == "boss_time_lock"
    p.z = other.z = 6.
    impact(game, boss, clock)
    assert (p.x, p.z, other.x, other.z) == (-6., 0., 6., 0.)
    assert not p.damage_taken and not other.damage_taken
    assert boss.casting["abilityId"] == "boss_paradox"
    assert game._boss_pattern_active_locked()
    p.x = -12
    impact(game, boss, clock)
    assert not p.damage_taken and other.damage_taken
    assert not game._boss_pattern_active_locked() and not game.ground_effects


def test_thunderfall_waits_for_hydra_pair_and_releases_the_next_arena_surge(fight):
    game, drake, (p,), clock = fight(45, "priest")
    hydra = game.spawn_enemy_locked("void_hydra", dict(x=0, z=-4))
    hydra.last_special = "boss_breaths"
    hydra.special_attack_at = 0
    hydra.attack_at = hydra.auto_attack_at = math.inf
    game._tick_boss_special_locked(hydra, clock.now)
    assert hydra.casting["abilityId"] == "boss_abyss"
    drake.hp *= .49
    impact(game, hydra, clock)
    assert drake.phase == 2 and drake.signature.takeoff is None
    clock.now = hydra.special_attack_at
    game._tick_enemies_locked(clock.now, .05)
    assert hydra.casting["abilityId"] == "boss_devour"
    impact(game, hydra, clock)
    assert drake.signature.takeoff is None
    clock.now += .05
    game._tick_enemies_locked(clock.now, .05)
    assert drake.signature.takeoff == clock.now
    game._surge_at = clock.now
    game._tick_arena_surge_locked(clock.now)
    assert not any(e["sourceId"] == "arena" for e in game.ground_effects)
    game._kill_enemy_locked(drake.id)
    game._tick_arena_surge_locked(clock.now)
    assert game.wave["state"] == "active" and all(e["sourceId"] == "arena" for e in game.ground_effects)
    assert game.ground_effects
    game._kill_enemy_locked(hydra.id)
    assert not game.ground_effects and p.legacy.run.waves == 1


@pytest.mark.parametrize("wave,expected", [
    (5, "boss_geyser"), (10, "boss_cleave"), (30, "boss_eclipse"),
    (40, "boss_vortex"), (50, "boss_time_lock"),
])
def test_new_special_fits_between_regular_attacks_without_skipping_linked_casts(fight, wave, expected):
    game, boss, (p,), clock = fight(wave, "hunter")
    boss.special_attack_at = boss.signature.ready_at = clock.now + 3
    for _ in range(500):
        clock.now += .05
        game._tick_players_locked(clock.now, .05)
        game._tick_enemies_locked(clock.now, .05)
        game._tick_ground_effects_locked(clock.now)
        game._tick_arena_surge_locked(clock.now)
        if boss.casting and boss.casting["abilityId"] == expected:
            assert boss.casting["name"] and boss.casting["hint"]
            assert boss.rotation_index >= (2 if wave == 50 else 1)
            assert not any(e["sourceId"] == "arena" for e in game.ground_effects)
            return
    pytest.fail(f"{expected} did not fire in the opening 25 seconds")
