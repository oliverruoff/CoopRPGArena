"""Gameplay invariants shared by the rendered terrain and the authoritative server."""
import math
from types import SimpleNamespace

import pytest

from app import bots, motion
from app.encounters import wave_plan, wave_roster
from app.game import Game
from app.wave_events import Volley


@pytest.fixture
def run(monkeypatch):
    clock = SimpleNamespace(now=500.)
    monkeypatch.setattr("app.game.time", SimpleNamespace(monotonic=lambda: clock.now))
    game = Game()
    hero = game.add_player_locked()
    hero.class_id = "mage"
    game._start_match_locked()
    game.enemies.clear()
    return game, hero, clock


@pytest.mark.asyncio
async def test_skyfire_has_one_deadline_and_awards_reference_pack_once(run):
    game, hero, clock = run
    cover = game.map_objects
    revision = game._map_revision
    game._start_wave_locked(7)
    assert not game.enemies and not game.map_objects and not game.wave["hazard"]
    assert game._map_revision == revision + 1
    roster = wave_roster(wave_plan(game.waves_data, 7), 7, 1)
    expected = game._wave_xp_locked(roster)
    clock.now += 59.99
    await game.tick()
    assert game.wave["state"] == "active" and not hero.xp and not hero.legacy.run.waves
    hero.x, hero.z = cover[0]["x"], cover[0]["z"]
    clock.now = 560.
    await game.tick()
    assert game.wave["state"] == "break" and game.wave["nextWaveAt"] == 580
    assert game.map_objects is cover and game._map_revision == revision + 2
    assert math.hypot(hero.x - cover[0]["x"], hero.z - cover[0]["z"]) >= cover[0]["radius"]
    assert not game.wave_event and "event" not in game._snapshot_locked(hero.id)["wave"]
    await game.tick()
    assert hero.legacy.run.waves == 1 and not hero.kills and not hero.legacy.journal.bosses
    assert sum(game._level_xp(i) for i in range(1, hero.level)) + hero.xp == expected
    await game.handle_message(hero.id, {"type": "next_wave_ready", "ready": True})
    await game.tick()
    assert game.wave["number"] == 8 and game.enemies and game.wave_event.kind == "volcano"


@pytest.mark.asyncio
async def test_skyfire_rejoin_freezes_pattern_and_retains_bullets(run):
    game, hero, clock = run
    game._start_wave_locked(27)
    clock.now += 4
    await game.tick()
    shot = game._snapshot_locked(hero.id)["wave"]["event"]
    assert shot["duration"] == 60 and shot["elapsed"] == 4 and len(shot["volleys"]) == 1
    await game.remove_player(hero.id)
    clock.now += 17
    await game.tick()
    assert game._snapshot_locked()["wave"]["event"] == shot
    assert game.add_player_locked(hero.reconnect_token) is hero
    await game.tick()
    assert game._snapshot_locked(hero.id)["wave"]["event"] == shot


def test_projectile_sweeps_only_after_arming_and_each_target_once():
    shot = Volley(0, 0, 0, 10, [0, math.pi / 2])
    hero = SimpleNamespace(id="first", x=5, z=0)
    assert not shot.intersects(hero, .51, .46)
    assert not shot.intersects(hero, .71, .51)
    hero.x, hero.z = 8, .681
    assert not shot.intersects(hero, .95, .7)
    hero.z = .679
    assert shot.intersects(hero, .95, .7)
    assert not shot.intersects(hero, .95, .7)
    other = SimpleNamespace(id="second", x=0, z=8)
    assert shot.intersects(other, .95, .7)


@pytest.mark.asyncio
async def test_dragon_grace_shields_and_defeat_without_xp(run):
    game, hero, clock = run
    game._start_wave_locked(7)
    event = game.wave_event
    event.next_volley = math.inf
    hero.x, hero.z, hero.shield = 0, 0, 50
    hero.shield_until = 600
    for i, t in enumerate([1., 1.1, 2.1]):
        clock.now = 500 + t
        event.volleys.append(Volley(t - 1, -8, 0, 8, [0]))
        if i == 2:
            hero.hp, hero.shield = 1, 0
        await game.tick()
        if i == 0:
            shield = hero.shield
            assert 0 < shield < 50 and not hero.damage_taken
        if i == 1:
            assert hero.shield == shield
    assert game.match_state == "defeat" and not game.wave_event and game.map_objects
    assert not hero.legacy.run.waves and not hero.xp
    assert game._snapshot_locked(hero.id)["deathRecap"][0]["sourceName"] == "Veyra"


@pytest.mark.asyncio
async def test_ally_can_dodge_full_minute_and_carry_fallen_player(run):
    game, hero, clock = run
    bot = game.add_player_locked(bot=True)
    game._equip_bot_locked(bot, "mage")
    bot.spectator = False
    game._start_wave_locked(7)
    event = game.wave_event
    event.rng.seed(814)
    stages = set()
    for i in range(1, 1201):
        clock.now = 500 + i / 20
        await game.tick()
        if game.wave_event:
            packet = game._snapshot_locked(bot.id, include_static=False)["wave"]["event"]
            assert packet == game._snapshot_locked(hero.id, include_static=False)["wave"]["event"]
            stages.add(packet["stage"])
            assert sum(len(v[4]) for v in packet["volleys"]) < 200
    assert stages == {0, 1, 2, 3} and 110 <= event.serial < 150
    assert hero.dead and not bot.dead and game.wave["state"] == "break"
    assert hero.level == bot.level > 1 and hero.legacy.run.waves == bot.legacy.run.waves == 1
    await game.handle_message(hero.id, {"type": "next_wave_ready", "ready": True})
    await game.tick()
    assert not hero.dead and hero.hp == pytest.approx(.6 * hero.stats["maxHealth"])


@pytest.mark.asyncio
async def test_tide_carries_party_enemies_pets_and_items_and_blocks_reentry(run):
    from app.dark_classes import Demon
    game, hero, clock = run
    ally = game.add_player_locked(bot=True)
    game._equip_bot_locked(ally, "warrior")
    ally.spectator = False
    game._start_wave_locked(2)
    event = game.wave_event
    floor = event.floor
    hero.bond.demon = Demon(-7, 0, 0, 0)
    hero.battle.summons.append(SimpleNamespace(x=-10, z=-10))
    game.pickups.spawn("renewal", -12, 0, clock.now)
    group = [hero, ally, *game.enemies.values(), *hero.battle.summons, hero.bond.demon, *game.pickups.drops]
    for i, unit in enumerate(group):
        unit.x, unit.z = -12, i - 4
    motion.begin(hero, clock.now, 0)
    for t in (0, 1, 2, 3, 4.2, 6, 8.82):
        floor.advance(game, t, *event.surface(t))
        for unit in group:
            assert event.distance(unit.x, unit.z) >= floor.value + .749
            assert math.hypot(unit.x, unit.z) <= 27.001
    assert {hero.id, ally.id, *game.enemies} <= set(event.snapshot(clock.now + 8.82)["washing"])
    hero.battle.summons.clear()
    hero.bond.demon = None
    clock.now += 8.82
    hero.input, hero.direction = {"up": True}, (-floor.dx, -floor.dz)
    hero.x, hero.z = -100, 100
    await game.tick()
    assert math.hypot(hero.x, hero.z) <= 27.001
    assert event.distance(hero.x, hero.z) == pytest.approx(floor.value + .75)
    assert not floor.accepts(0, 0, 28)
    assert floor.accepts(10, 0, 28)
    game._clear_wave_locked(clock.now)
    hero.x, hero.z = -12, 0
    game._clamp_actor_to_arena_locked(hero)
    assert hero.x == -12


@pytest.mark.asyncio
async def test_rift_carries_banks_opens_new_land_and_requires_every_pair(run):
    game, hero, clock = run
    hero.x, hero.z = -25, 0
    game._start_wave_locked(13)
    event = game.wave_event
    floor = event.floor
    assert len(event.reserves) == 6 and not floor.accepts(-33, 0, 28)
    assert any(e.type == "bellwing" for e in game.enemies.values())
    reference = game._wave_xp_locked(wave_roster(wave_plan(game.waves_data, 13), 13, 1))
    for key in list(game.enemies):
        game._kill_enemy_locked(key)
    assert game.wave["state"] == "active"
    clock.now += 1.6
    await game.tick()
    assert hero.x == pytest.approx(-29)
    for i, t in enumerate([3.21, 8., 13.]):
        clock.now = 500 + t
        await game.tick()
        assert hero.x == pytest.approx(-33)
        assert floor.accepts(-33, 0, 28) and not floor.accepts(-33, 17, 28)
        assert len(game.enemies) == 2 and len(event.reserves) == 4 - 2*i
        assert {(e.type, e.x, e.z) for e in game.enemies.values()} == {
            ("fire_elemental", 0., 8.), ("earth_elemental", 0., -8.)}
        for key in list(game.enemies):
            game._kill_enemy_locked(key)
        assert game.wave["state"] == ("active" if i < 2 else "break")
    assert game.wave_event is None and math.hypot(hero.x, hero.z) <= 27.001
    assert hero.xp + sum(game._level_xp(i) for i in range(1, hero.level)) == reference


@pytest.mark.parametrize("number", [17, 18, 37, 38])
def test_growing_obstacles_match_layout_and_revert_on_clear(run, number):
    game, hero, clock = run
    original = game.map_objects
    game._start_wave_locked(number)
    event = game.wave_event
    floor = event.floor
    assert len(game.map_objects) == (14 if number % 20 == 17 else 9)
    first = game.map_objects[0]
    hero.x, hero.z = first["x"], first["z"]
    assert not first["blocksMovement"]
    for t in (1.25, 2.5):
        floor.advance(game, t, *event.surface(t))
        assert first["radius"] == pytest.approx(floor.props[0]["radius"] * (t/2.5))
        assert math.hypot(hero.x-first["x"],hero.z-first["z"]) >= first["radius"] + .549
        assert game._line_of_sight_blocked_locked(first["x"]-4,first["z"],first["x"]+4,first["z"])
    hero.x = hero.z = 0.
    if event.kind == "glacier":
        hero.input = {"up": True}
        game._tick_players_locked(clock.now + 3, .1)
        assert hero.z == pytest.approx(hero.move_speed * .165)
    else:
        angle = event.surface(3)[1]
        hero.x, hero.z = 6*math.cos(angle), 6*math.sin(angle)
        hero.hp = 5
        event.tick(game, clock.now + 3)
        assert hero.hp == pytest.approx(5 + .045*hero.stats["maxHealth"])
        health = hero.hp
        event.tick(game, clock.now + 3.2)
        event.tick(game, clock.now + 8)
        assert hero.hp == health
    game._clear_wave_locked(clock.now + 9)
    assert game.map_objects is original and not game.wave_event


@pytest.mark.parametrize("wave", [8, 12, 28, 72])
def test_terrain_warning_jump_damage_interval_and_last_kill(run, wave):
    game, hero, clock = run
    cover = game.map_objects
    game._start_wave_locked(wave)
    event = game.wave_event
    assert len(cover) > len(game.map_objects) and all(event.keep_cover(o) for o in game.map_objects)
    hero.x, hero.z = [12 * v for v in event.axes[0]]
    assert event.distance(hero.x, hero.z) == pytest.approx(0, abs=1e-6)
    assert event.distance(0, 0) >= 4
    event.tick(game, clock.now + 2.49)
    assert not hero.damage_taken
    motion.begin(hero, clock.now + 2.5, 0)
    event.tick(game, clock.now + 2.8)
    assert not hero.damage_taken
    clock.now += 3.2
    event.tick(game, clock.now)
    assert hero.damage_taken and game._snapshot_locked(hero.id)["wave"]["terrainContact"]
    hurt = hero.damage_taken
    event.tick(game, clock.now + .9)
    assert hero.damage_taken == hurt
    assert event.dodge(hero, clock.now, bots.DIRECTIONS)
    enemy = next(iter(game.enemies.values()))
    game.enemies = {enemy.id: enemy}
    enemy.x, enemy.z, enemy.hp = hero.x, hero.z, 1
    clock.now += 1.2
    event.tick(game, clock.now)
    assert hero.damage_taken > hurt and not hero.kills
    assert sum(game._level_xp(i) for i in range(1, hero.level)) + hero.xp == enemy.xp
    assert game.map_objects is cover and not game.wave_event and game.wave["state"] == "break"


@pytest.mark.asyncio
async def test_rift_wipe_takes_priority_over_environmental_kill(run):
    game, hero, clock = run
    game._start_wave_locked(12)
    enemy = next(iter(game.enemies.values()))
    game.enemies = {enemy.id: enemy}
    hero.x, hero.z = [12 * v for v in game.wave_event.axes[0]]
    enemy.x, enemy.z = hero.x, hero.z
    enemy.stun_until = math.inf
    hero.hp = enemy.hp = 1
    hero.auto_attack_at = math.inf
    clock.now += 3
    await game.tick()
    assert game.match_state == "defeat" and not hero.xp and not hero.legacy.run.waves


@pytest.mark.asyncio
async def test_volcanic_warning_keeps_remaining_windup_on_return(run):
    game, hero, clock = run
    game._start_wave_locked(8)
    clock.now = game._surge_at
    game._tick_arena_surge_locked(clock.now)
    clock.now += .5
    warning = game.ground_effects[0]
    await game.remove_player(hero.id)
    clock.now += 12
    assert game.add_player_locked(hero.reconnect_token) is hero
    await game.tick()
    assert warning["impactAt"] - clock.now == pytest.approx(2.1)
    assert warning["expiresAt"] == warning["impactAt"] and not hero.damage_taken


@pytest.mark.asyncio
async def test_blooms_are_collectible_once_per_middle_phase(run):
    game, hero, clock = run
    game._start_wave_locked(7)
    hero.hp = 25
    clock.now += 16
    await game.tick()
    bloom, = game.pickups.drops
    assert bloom.kind == "renewal"
    hero.x, hero.z = bloom.x, bloom.z
    clock.now += .5
    await game.tick()
    assert not game.pickups.drops and hero.hp > 25
    clock.now += 17
    await game.tick()
    other, = game.pickups.drops
    assert other.x == pytest.approx(-bloom.x) and other.z == pytest.approx(-bloom.z)
    game._clear_wave_locked(clock.now)
    assert not game.pickups.drops
