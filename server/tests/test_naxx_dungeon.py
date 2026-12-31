"""Continuous traversal, visibility and a persistent population in Naxxramas."""
import math
import time

import pytest

from app.naxx import NaxxGame
from app.naxx_data import OPENING, ROOMS, npc
from app.naxx_nav import CROSSINGS, FLOORS, HALLS, MESHES, PATROLS, POSTS


@pytest.fixture
def raid():
    game = NaxxGame()
    hero = game.add_player_locked()
    game._equip_bot_locked(hero, "hunter")
    game._start_match_locked()
    return game, hero


def test_all_formations_exist_and_patrol_before_the_wing_choice(raid):
    game, hero = raid
    actors = [actor for group in game.residents.values() for actor in group.members]
    assert len({actor.id for actor in actors}) == len(actors)
    assert sum(actor.boss for actor in actors) == 18
    for number, group in game.residents.items():
        boss = ROOMS[number-1].boss
        assert tuple(e.type for e in group.members) == (boss, *OPENING.get(boss, ()))
    before = game._snapshot_locked(hero.id)["raid"]["dungeon"]["bosses"]
    assert set(before) == set(range(1, 16))
    for tick in range(10):
        game._tick_enemies_locked(time.monotonic()+tick*.1, .1)
    after = game._snapshot_locked(hero.id)["raid"]["dungeon"]["bosses"]
    assert {room for room in before if before[room] != after[room]} == {7, 10, 11}
    assert game.choosing and not game.enemies


def test_walk_between_idle_formations_preserves_actors_and_world_coordinates(raid):
    game, hero = raid
    now = time.monotonic()
    hero.x, hero.z = 36, 36
    game._tick_players_locked(now, 0)
    original = game.residents.copy()
    for number in (2, 1, 2):
        pos = HALLS[number]["spawn"]
        hero.x, hero.z = game._local(pos)
        game._populate(now)
        assert game._world(hero.x, hero.z) == pytest.approx(pos)
        assert game._boss() is original[number].members[0]
        assert all(game.enemies[e.id] is e for e in original[number].members)
    game._boss().alerted = True
    hero.x, hero.z = game._local(HALLS[1]["spawn"])
    game._populate(now)
    assert game._boss() is original[2].members[0]
    view = game._snapshot_locked(hero.id)
    visible = view["enemies"][original[1].members[0].id]
    assert visible["distant"] and visible["position"]["x"] == pytest.approx(hero.x, abs=.01)
    game._enter_locked(2, retry=True)
    assert game.residents[2] is not original[2]
    assert all(game.residents[i] is group for i, group in original.items() if i != 2)


@pytest.mark.parametrize("number", range(1, 16))
def test_every_approach_is_walkable_in_normal_steps(number):
    mesh = MESHES[int(number >= 14)]
    pos = (0, 0) if number in (1, 4, 7, 10, 14) else HALLS[number-1]["spawn"]
    end = HALLS[number]["spawn"]
    for _ in range(6000):
        if math.dist(pos, end) < .7:
            return
        target = mesh.toward(pos, end)
        scale = .48 / max(.48, math.dist(pos, target))
        new = mesh.clamp(tuple(x + (y-x)*scale for x, y in zip(pos, target)))
        assert not mesh.blocked(pos, new), (number, pos, new)
        assert .00001 < math.dist(pos, new) < .8
        pos = new
    pytest.fail(f"Stopped short of room {number} at {pos}")


@pytest.mark.parametrize("room,x,z", [(1, 36, 36), (4, 36, -36), (7, -36, -36), (10, -36, 36)])
def test_choose_by_walking_without_moving_the_party_or_repeating_geometry(raid, room, x, z):
    game, hero = raid
    assert game.choosing and not game.enemies
    assert game._snapshot_locked(hero.id)["naxxFloors"] == FLOORS
    hero.x, hero.z = x, z
    game._tick_players_locked(time.monotonic(), 0)
    assert game._world(hero.x, hero.z) == pytest.approx((x, z))
    assert game.wave["rank"] == 1 and game.wave["number"] == room
    assert not game.choosing
    view = game._snapshot_locked(hero.id, include_static=False)
    assert "naxxFloors" not in view
    marker = view["raid"]["dungeon"]
    assert marker["origin"] == HALLS[room]["center"]
    assert "goal" not in marker
    assert "goal" not in game._snapshot_locked(hero.id)["raid"]["dungeon"]


def test_walk_and_shots_stop_at_the_atrium_wall(raid):
    game, hero = raid
    hero.x, hero.z = 24, 0
    for _ in range(120):
        hero.x += .4
        game._push_out_of_map_objects_locked(hero)
    assert 40 < hero.x < 45
    assert not game._line_of_sight_blocked_locked(24, 0, hero.x, hero.z)
    assert game._line_of_sight_blocked_locked(24, 0, 70, 0)


def test_elite_scaling_follows_progress_even_if_construct_is_first(raid):
    game, hero = raid
    hero.x, hero.z = -36, 36
    game._tick_players_locked(time.monotonic(), 0)
    assert game.wave["number"] == 10 and game.wave["rank"] == 1
    early = game.spawn_enemy_locked(npc(16018), dict(x=0, z=0), slot=4)
    assert not early.elite
    game.cleared = set(range(1, 10))
    game._travel(10)
    late = game.spawn_enemy_locked(npc(16018), dict(x=0, z=0), slot=4)
    assert late.elite and late.max_health > early.max_health


@pytest.mark.parametrize("kind", [15975, 16244, 16146, 16368])
def test_crossing_guard_covers_both_approaches_and_walks_a_full_circuit(raid, kind):
    game, hero = raid
    now = time.monotonic()
    index = next(i for i in CROSSINGS if POSTS[i][0] == kind)
    home = POSTS[index][1:]
    path = PATROLS[index]
    hero.x, hero.z = (math.copysign(36, v) for v in home)
    game._tick_players_locked(now, 0)
    assert index not in game.posts.values()
    assert all(not game.mesh.blocked(a, b) for a, b in zip(path, path[1:] + path[:1]))

    # Approach from the far end, beyond the usual 38 m activation distance.
    end = max(path, key=lambda p: math.dist(home, p))
    assert math.dist(home, end) > 38
    hero.x, hero.z = game._local(end)
    game._populate(now)
    enemy = next(game.enemies[eid] for eid, post in game.posts.items() if post == index)
    assert not enemy.alerted
    seen = set()
    distance = 0.
    prev = game._world(enemy.x, enemy.z)
    for step in range(1200):
        seen.add(enemy.waypoint)
        game._wander_enemy_locked(enemy, now+step*.1, .1)
        pos = game._world(enemy.x, enemy.z)
        assert not game.mesh.blocked(prev, pos)
        assert math.dist(prev, pos) < .3
        distance += math.dist(prev, pos)
        prev = pos
        if len(seen) == len(path) and enemy.waypoint == 1 and distance > 0:
            break
    assert seen == set(range(len(path)))
    assert distance > 105 and math.dist(prev, home) < 1.5
    game._populate(now+step*.1)
    assert game.enemies[enemy.id] is enemy


@pytest.mark.asyncio
async def test_post_can_patrol_and_only_dies_once_even_after_wipe(raid):
    game, hero = raid
    now = time.monotonic()
    hero.x, hero.z = 36, 36
    game._tick_players_locked(now, 0)
    index = next(i for i in PATROLS if math.dist(POSTS[i][1:], (35, 152)) < 3)
    location = POSTS[index][1:]
    hero.x, hero.z = game._local(location)
    game._populate(now)
    enemy = next(game.enemies[eid] for eid, post in game.posts.items() if post == index)
    assert not enemy.alerted
    for i in range(6):
        game._wander_enemy_locked(enemy, now+i*.1, .1)
    assert math.dist(game._world(enemy.x, enemy.z), location) > .05
    level = hero.level
    game._damage_enemy_locked(hero, enemy, 1000000, "physical", 1)
    assert index in game.defeated and hero.level == level and not hero.pending_upgrades
    hero.hp, hero.dead = 0, True
    game._check_end_states_locked()
    assert game.match_state == "defeat"
    await game.handle_message(hero.id, {"type": "raid_retry"})
    assert game.match_state == "running" and not hero.dead
    assert game._world(hero.x, hero.z) == pytest.approx((0, 0))
    assert not game.choosing and hero.xp == 0
    hero.x, hero.z = game._local(location)
    game._populate(now+1)
    assert game.posts and index not in game.posts.values()
    assert hero.level == level and not hero.pending_upgrades


def test_a_field_summon_does_not_alert_the_entire_boss_room(raid):
    game, hero = raid
    now = time.monotonic()
    game.choosing = False
    game._travel(1)
    boss = game._spawn_boss_locked(now)
    guard = game._spawn_locked(npc(16164), 0, -8, now)
    game.posts[guard.id] = 0
    guard.alerted, guard.target_id = True, hero.id
    add = game._summon(guard, npc(16420), now, pos=(2, -8))
    friend = game._spawn_locked(npc(16165), -3, -8, now)
    game.posts[friend.id] = 1
    game._link_pull_locked()
    assert friend.alerted and add.alerted and not boss.alerted
    game._damage_enemy_locked(hero, guard, 1000000, "physical", 1)
    assert add.id not in game.enemies
    assert not game._field_adds


def test_idle_sentries_do_not_block_boss_summons_and_retreat_resets_the_fight(raid):
    game, hero = raid
    game.choosing = False
    game._travel(3)
    now = time.monotonic()
    boss = game._spawn_boss_locked(now)
    for i in range(12):
        unit = game._spawn_locked(npc(15977), i, -15, now)
        game.posts[unit.id] = i
    game._tick_encounter(boss, now)
    game._tick_encounter(boss, now+4)
    assert game._count(17055) == 3
    boss.alerted, boss.target_id = True, hero.id
    boss.hp *= .7
    game._tick_enemies_locked(now+5, 0)
    game._tick_enemies_locked(now+11, 0)
    assert game._boss() is not boss and game._boss().hp == game._boss().max_health
    assert game._count(17055) == 0 and len(game.posts) == 12


def test_gothik_divides_the_hall_until_the_living_side_falls(raid):
    game, hero = raid
    game.choosing = False
    game._travel(8)
    now = time.monotonic()
    boss = game._spawn_boss_locked(now)
    hero.x, hero.z = -7, 0
    assert not game._line_of_sight_blocked_locked(-7, 0, 7, 0)
    boss.alerted, boss.target_id = True, hero.id
    game._tick_enemies_locked(now, .1)
    assert game._line_of_sight_blocked_locked(-7, 0, 7, 0)
    assert not game._line_of_sight_blocked_locked(-7, 29, 7, 29)
    for living in list(game.enemies.values()):
        if not living.boss:
            game._damage_enemy_locked(hero, living, 1000000, "physical", 1)
    game._tick_enemies_locked(now+.1, .1)
    assert not game._line_of_sight_blocked_locked(-7, 0, 7, 0)
    assert len(game._protection_sources(boss)) == 4
    assert all(e.x > 0 for e in game.enemies.values() if not e.boss)


def test_kelthuzad_uses_all_seven_alcoves_and_stops_reinforcing(raid):
    game, hero = raid
    game.choosing = False
    game._travel(15)
    boss = game._boss()
    now = time.monotonic()
    boss.target_id, boss.alerted = hero.id, True
    for step in range(10):
        game._tick_defences(boss, now+step*6)
    soldiers = [(e.x, e.z) for e in game.enemies.values() if e.type == npc(16427)]
    assert len(set(soldiers)) == len(soldiers) == 7
    assert all(math.hypot(*p) > 30 for p in soldiers)
    assert game._count(16428) == game._count(16429) == 2
