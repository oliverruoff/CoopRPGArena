"""Hollow Spire combat geometry, ritual checkpoints and end-to-end expeditions."""
import json
import math
import random
import time

import pytest

from app import bots
from app.encounters import in_danger
from app.game import MAX_PARTY_SIZE
from app.spire import SpireGame
from app.spire_data import LAMP, POD, ROOMS


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    state = random.getstate()
    random.seed(1)
    yield now
    random.setstate(state)


def room_start(number, size=1):
    raid = SpireGame()
    heroes = [raid.add_player_locked() for _ in range(size)]
    for hero in heroes:
        raid._equip_bot_locked(hero, "warrior")
    raid._start_match_locked()
    raid._enter_locked(number)
    return raid, heroes


def encounter(number, size=1):
    raid, heroes = room_start(number, size)
    while raid.stage == "trash":
        for eid in list(raid.enemies):
            raid._kill_enemy_locked(eid)
    boss, = raid.enemies.values()
    boss.x, boss.z = 0, 0
    boss.target_id, boss.alerted = heroes[0].id, True
    for i, hero in enumerate(heroes):
        hero.x, hero.z = 0, -5 - 2 * i
    return raid, boss, *heroes


def test_guide_lists_every_wing_seal_and_lethal_attack():
    raid = SpireGame()
    snapshot = raid._snapshot_locked()
    guide = snapshot["raidGuide"]
    assert snapshot["raid"]["total"] == len({row["id"] for row in guide}) == 15
    assert {i: row["seal"] for i, row in enumerate(guide, 1) if row["seal"]} == {
        3: "Silk", 6: "Thorn", 10: "Brass", 13: "Oath"}
    attacks = [a for row in guide for a in row["attacks"]]
    assert len({a["id"] for a in attacks}) == 31
    assert [(a["name"], a["windup"]) for a in attacks if a["lethal"]] == [
        ("Canopy Fall", 4), ("Sun Divide", 4), ("Last Decree", 4), ("Whiteout", 4), ("Moonfall", 4)]
    assert "raidGuide" not in raid._snapshot_locked(include_static=False)


def test_full_party_and_every_pack_spawn_clear_of_pillars_and_walls(clock):
    raid, heroes = room_start(1, MAX_PARTY_SIZE)
    for number in range(1, 16):
        raid._enter_locked(number)
        while raid.enemies:
            for actor in [*heroes, *raid.enemies.values()]:
                assert math.hypot(actor.x, actor.z) < raid.constants["arenaRadius"] - 1
                assert all(math.hypot(actor.x - o["x"], actor.z - o["z"]) >= o["radius"] + .55 - 1e-8
                           for o in raid.map_objects)
            for eid in list(raid.enemies):
                raid._kill_enemy_locked(eid)


@pytest.mark.parametrize("number", range(1, 16))
def test_every_phase_warns_for_each_attack_and_cancels_the_whole_pattern(number, clock):
    raid, boss, hero = encounter(number)
    snapshot = raid._snapshot_locked(hero.id)
    assert snapshot["wave"]["zone"] == "spire"
    guide = snapshot["raidGuide"][number - 1]
    assert guide["id"] == boss.type and guide["name"] == raid.wave["name"]
    for phase in (1, 2, 3) if number == 15 else (1, 2):
        boss.hp = boss.max_health * (1., .49, .24)[phase - 1]
        raid._tick_enemies_locked(clock[0], 0)
        assert boss.phase == phase
        for attack in guide["attacks"]:
            raid._start_enemy_cast_locked(boss, hero, attack["id"], clock[0])
            snap = raid._snapshot_locked(hero.id, include_static=False)
            json.dumps(snap, allow_nan=False)
            assert snap["raid"]["hint"] == attack["hint"]
            warnings = snap["groundEffects"]
            assert len({w["group"] for w in warnings}) == 1
            assert min(w["duration"] for w in warnings) == attack["windup"]
            for w in warnings:
                assert w["telegraph"] and w["abilityId"] == attack["id"]
                assert w["radius"] > w["innerRadius"] >= 0
                assert w.get("lethal", False) == attack["lethal"]
                assert w["remaining"] == pytest.approx(w["duration"] + w.get("travel", 0))
                assert w["impactAt"] == pytest.approx(clock[0] + w["duration"])
            raid._interrupt_enemy_locked(boss, "interrupted")
            assert not boss.casting and not raid.ground_effects


@pytest.mark.parametrize("phase,delay", [(1, 1.2), (2, 0)])
def test_sun_divide_locks_perpendicular_lethal_beams_with_a_safe_diagonal(phase, delay, clock):
    raid, boss, tank, ally, safe = encounter(10, 3)
    boss.phase = phase
    raid._start_enemy_cast_locked(boss, tank, "boss_spire_zenith", clock[0])
    vertical, horizontal = raid._snapshot_locked()["groundEffects"]
    assert vertical["lethal"] and horizontal["lethal"]
    assert (vertical["remaining"], horizontal["remaining"]) == (4, 4 + delay)
    assert all(in_danger(w, 0, -5) for w in (vertical, horizontal))
    tank.z = -12
    ally.x, ally.z = 5, -5
    safe.x, safe.z = -4, 0
    for w, expected in ((vertical, [True, False, False]), (horizontal, [False, True, False])):
        assert [in_danger(w, p.x, p.z) for p in (tank, ally, safe)] == expected
    raid._resolve_warnings_locked(clock[0] + 3.999)
    assert not any(p.dead for p in raid.players.values())
    raid._resolve_warnings_locked(clock[0] + 4)
    assert tank.dead and ally.dead == (phase == 2) and not safe.dead
    raid._resolve_warnings_locked(clock[0] + 5.2)
    assert tank.deaths == ally.deaths == 1 and not safe.damage_taken
    raid._check_end_states_locked()
    assert raid.match_state == "running"


def test_whiteout_leaves_both_the_eye_and_beyond_the_rim_safe(clock):
    raid, boss, eye, ring, outside = encounter(14, 3)
    raid._start_enemy_cast_locked(boss, eye, "boss_spire_whiteout", clock[0])
    ring.z, outside.z = -10, -18
    raid._resolve_warnings_locked(clock[0] + 4)
    assert ring.dead and not eye.dead and not outside.dead


@pytest.mark.parametrize("number,key", [(1, "shear"), (11, "challenge")])
def test_frontal_attacks_are_sectors_locked_to_the_original_facing(number, key, clock):
    raid, boss, hero = encounter(number)
    raid._start_enemy_cast_locked(boss, hero, "boss_spire_" + key, clock[0])
    warning, = raid._snapshot_locked()["groundEffects"]
    assert (warning["x"], warning["z"]) == (boss.x, boss.z)
    assert in_danger(warning, 0, -5) and not in_danger(warning, 5, 0)
    hero.z = 3
    raid._resolve_warnings_locked(warning["impactAt"])
    assert not hero.damage_taken


@pytest.mark.parametrize("number,key,push", [(2, "rush", 4), (8, "swoop", 4), (11, "lance", 0)])
def test_charge_lands_at_locked_destination_and_only_pushes_on_contact(number, key, push, clock):
    raid, boss, tank, ally = encounter(number, 2)
    raid._start_enemy_cast_locked(boss, tank, "boss_spire_" + key, clock[0])
    warning, = raid._snapshot_locked()["groundEffects"]
    assert (warning["fromX"], warning["fromZ"], warning["x"], warning["z"]) == (0, 0, 0, -5)
    tank.x = 4
    ally.x, ally.z = 0, -5
    raid._resolve_warnings_locked(warning["impactAt"])
    assert (boss.x, boss.z) == (0, -5)
    assert ally.damage_taken > 0 and ally.z == pytest.approx(-5 - push)
    assert not tank.damage_taken and (tank.x, tank.z) == (4, -5)


@pytest.mark.parametrize("phase,direction", [(1, 1), (2, -1)])
def test_glass_waltz_delays_and_reverses_the_strip_order(phase, direction, clock):
    raid, boss, hero = encounter(5)
    boss.phase = phase
    raid._start_enemy_cast_locked(boss, hero, "boss_spire_dance", clock[0])
    strips = raid._snapshot_locked()["groundEffects"]
    assert [w["x"] for w in strips] == pytest.approx([direction * x for x in (-10, -5, 0, 5, 10)])
    assert [w["remaining"] for w in strips] == pytest.approx([2.2 + i * .72 for i in range(5)])
    raid._resolve_warnings_locked(strips[1]["impactAt"])
    assert not hero.damage_taken
    raid._resolve_warnings_locked(strips[2]["impactAt"])
    assert hero.damage_taken > 0


@pytest.mark.parametrize("number,key", [(3, "silk"), (12, "curse")])
def test_mark_moves_with_visible_ally_and_spares_the_carrier(number, key, clock):
    raid, boss, tank, ally = encounter(number, 2)
    raid._start_enemy_cast_locked(boss, tank, "boss_spire_" + key, clock[0])
    assert boss.casting["targetId"] == ally.id and boss.target_id == tank.id
    ally.x, ally.z = 2, -4
    raid._resolve_warnings_locked(clock[0] + 2)
    mark, = raid._snapshot_locked()["groundEffects"]
    assert (mark["markedPlayerId"], mark["x"], mark["z"]) == (ally.id, 2, -4)
    raid._resolve_warnings_locked(mark["impactAt"])
    assert tank.damage_taken > 0 and not ally.damage_taken


def test_iron_fist_aims_at_healthiest_visible_hero_without_stealing_threat(clock):
    raid, boss, tank, ally, hidden = encounter(7, 3)
    hidden.stealth_until = clock[0] + 5
    tank.hp, ally.hp = 80, 120
    interval = boss.attack_interval
    boss.hp = .48 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    raid._tick_enemies_locked(clock[0], 0)
    assert boss.attack_interval == pytest.approx(interval * .65)
    raid._start_enemy_cast_locked(boss, tank, "boss_spire_fist", clock[0])
    mark, = raid._snapshot_locked()["groundEffects"]
    assert boss.target_id == tank.id and boss.casting["targetId"] == ally.id
    assert (mark["x"], mark["z"]) == (ally.x, ally.z)


def test_eagle_resets_aggro_to_distant_visible_hero_and_can_be_reclaimed(clock):
    raid, boss, tank, near, far, hidden = encounter(8, 4)
    hidden.stealth_until = clock[0] + 5
    boss.threat[tank.id] = 100
    boss.hp = .49 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    assert boss.target_id == far.id and not boss.threat
    raid._damage_enemy_locked(tank, boss, 5, "physical", 1)
    raid._tick_enemies_locked(clock[0], 0)
    assert boss.target_id == tank.id


def test_shell_only_rewards_flanking_in_second_phase(clock):
    raid, boss, hero = encounter(9)
    hero.stats["critChance"] = 0
    boss.facing = 0

    def hit(z):
        hero.z = z
        before = boss.hp
        raid._damage_enemy_locked(hero, boss, 50, "physical", 1)
        return before - boss.hp

    basic = hit(-2)
    boss.hp = .49 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    assert hit(2) == pytest.approx(basic)
    assert hit(-2) == pytest.approx(1.3 * basic)


def test_last_bloom_warns_before_damaging_both_sides(clock):
    raid, (hero,) = room_start(4)
    bloom, near, far = raid.enemies.values()
    assert bloom.type == POD
    hero.x, hero.z = bloom.x, bloom.z
    raid._kill_enemy_locked(bloom.id)
    warning, = raid._snapshot_locked()["groundEffects"]
    assert (warning["sourceId"], warning["abilityId"], warning["remaining"]) == ("arena", "spire_decay", 2.4)
    raid._resolve_warnings_locked(clock[0] + 2.39)
    assert not hero.damage_taken and near.hp == near.max_health
    raid._resolve_warnings_locked(warning["impactAt"])
    assert hero.damage_taken > 0 and near.hp < near.max_health and far.hp == far.max_health


@pytest.mark.parametrize("interrupt", [False, True])
def test_ghostlight_mends_wounded_boss_only_after_uninterrupted_channel(interrupt, clock):
    raid, boss, hero = encounter(12)
    boss.hp = before = .49 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    light = next(e for e in raid.enemies.values() if e.type == LAMP)
    start = light.special_attack_at
    raid._tick_enemy_special_locked(light, start)
    assert light.casting["abilityId"] == "spire_restore" and light.casting["targetId"] == boss.id
    assert light.special_attack_at == pytest.approx(start + 5.5)
    raid._tick_enemies_locked(start + 2.24, 0)
    assert boss.hp == before
    if interrupt:
        raid._interrupt_enemy_locked(light)
    raid._tick_enemies_locked(start + 2.25, 0)
    assert boss.hp == before + (0 if interrupt else 115)


@pytest.mark.parametrize("number,lamps", [(6, 2), (12, 1), (15, 1)])
def test_ghostlights_spawn_on_clear_ground_and_halve_damage_until_last_kill(number, lamps, clock):
    raid, boss, hero = encounter(number)
    boss.hp = .48 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    adds = [e for e in raid.enemies.values() if not e.boss]
    assert len(adds) == 2
    for add in adds:
        assert add.target_id == hero.id and raid._distance(boss, add) > 2.5
        assert all(math.hypot(add.x - o["x"], add.z - o["z"]) > o["radius"] + .55 for o in raid.map_objects)
    lights = [e for e in adds if e.type == LAMP]
    assert len(lights) == lamps
    hero.stats["critChance"] = 0
    damage = []
    for i in range(lamps + 1):
        assert len(raid._snapshot_locked()["raid"]["links"]) == lamps - i
        before = boss.hp
        raid._damage_enemy_locked(hero, boss, 50, "physical", 1)
        damage.append(before - boss.hp)
        if lights:
            raid._kill_enemy_locked(lights.pop().id, hero.id)
    assert damage[:-1] == pytest.approx([damage[-1] / 2] * lamps)


def test_vael_drops_the_ward_at_quarter_health_and_restarts_moonfall(clock):
    raid, boss, hero = encounter(15)
    for ratio, phase in ((.49, 2), (.25, 3)):
        boss.hp = ratio * boss.max_health
        raid._tick_enemies_locked(clock[0], 0)
        assert boss.phase == phase
        assert bool(raid._snapshot_locked()["raid"]["links"]) == (phase == 2)
    assert any(e.type == LAMP for e in raid.enemies.values())
    assert boss.armor == 0
    raid._tick_boss_special_locked(boss, clock[0] + 1)
    assert boss.casting["abilityId"] == "boss_spire_moon"


@pytest.mark.asyncio
@pytest.mark.parametrize("number", [3, 6, 10, 13])
async def test_seal_channel_restarts_on_movement_then_opens_the_gate(number, clock):
    raid, boss, hero = encounter(number)
    raid._kill_enemy_locked(boss.id, hero.id)
    assert raid.stage == "gate" and raid.ritual.locked
    await raid.handle_message(hero.id, dict(type="raid_advance"))
    assert raid.wave["number"] == number
    await raid.handle_message(hero.id, dict(type="raid_quench", room=number))
    clock[0] += 1
    await raid.tick()
    seal = raid._snapshot_locked()["raid"]["seals"]
    assert seal["actor"] == hero.id and seal["progress"] == .5 and seal["duration"] == 2
    hero.z += 1
    clock[0] += 1
    await raid.tick()
    assert raid.ritual.locked and not raid.ritual.channeler
    hero.x, hero.z = seal["x"], seal["z"]
    await raid.tick()
    clock[0] += 1.99
    await raid.tick()
    assert raid.ritual.locked
    clock[0] += .01
    await raid.tick()
    assert raid.ritual.quenched
    hero.z = 22
    await raid.tick()
    assert raid.wave["number"] == number + 1 and hero.z == -20
    assert raid._snapshot_locked()["raid"]["seals"]["count"] == seal["count"] + 1


@pytest.mark.asyncio
async def test_moonfall_wipe_keeps_all_seals_and_no_duplicate_pack_reward(clock):
    raid, boss, hero = encounter(15)
    earned = hero.level, hero.pending_upgrade_count
    raid._start_enemy_cast_locked(boss, hero, "boss_spire_moon", clock[0])
    clock[0] += 4
    await raid.tick()
    assert hero.dead and raid.match_state == "defeat"
    await raid.handle_message(hero.id, {"type": "raid_retry"})
    assert raid.match_state == "running" and raid.stage == "trash" and raid.wave["number"] == 15
    assert not raid.ground_effects and not hero.dead and hero.hp == hero.stats["maxHealth"]
    assert raid._snapshot_locked()["raid"]["seals"] == {"count": 4, "total": 4}
    for eid in list(raid.enemies):
        raid._kill_enemy_locked(eid)
    assert raid.stage == "boss" and earned == (hero.level, hero.pending_upgrade_count)


@pytest.mark.asyncio
@pytest.mark.parametrize("team", [(), (("warrior", "tank"), ("mage", "damage"), ("priest", "healer"))],
                         ids=["solo", "party"])
async def test_full_spire_from_lobby_with_normal_combat_and_no_skips(team, clock):
    raid = SpireGame()
    hero = raid.add_player_locked()
    await raid.handle_message(hero.id, dict(type="select_class", classId="hunter"))
    await raid.handle_message(hero.id, dict(type="quick_build"))
    for kind, role in team:
        await raid.handle_message(hero.id, dict(type="add_training_bot", classId=kind, botRole=role))
    assert [(p.class_id, p.bot_role) for p in raid.players.values() if p.is_bot] == list(team)
    await raid.handle_message(hero.id, dict(type="ready", ready=True))
    clock[0] += 3
    await raid.tick()
    assert raid.match_state == "running"
    packs, bosses, seals = set(), set(), set()
    retries = 0
    for _ in range(20 * 60 * 20):
        if raid.match_state == "defeat" and not team and retries < 2:
            await raid.handle_message(hero.id, {"type": "raid_retry"})
            retries += 1
        if raid.match_state != "running":
            break
        clock[0] += .05
        room = raid.wave["number"]
        if raid.stage == "gate":
            if raid.ritual.locked:
                seals.add(room)
                bots.steer(hero, 0, 0)
                await raid.handle_message(hero.id, dict(type="raid_quench", room=room))
                await raid.tick()
                continue
            await raid.handle_message(hero.id, {"type": "raid_advance"})
        if raid.stage == "trash":
            packs.add((raid.wave["number"], raid.pack))
        if raid.stage == "boss":
            bosses.add(raid.chamber.boss)
            lanterns = [e for e in raid.enemies.values() if e.type == LAMP]
            if lanterns and not hero.dead:
                closest = min(lanterns, key=lambda e: raid._distance(hero, e))
                await raid.handle_message(hero.id, dict(type="select_target", targetId=closest.id))
        # Drive only the human seat. Party bots act automatically during tick().
        if not hero.dead:
            raid._dodge_boss_locked(hero, clock[0])
            bots.drive(raid, hero, clock[0], False)
        await raid.tick()
    if not team:
        # Without a frontline even a kiting Hunter runs out of retries.
        assert raid.match_state == "defeat" and retries == 2
        assert 0 < hero.legacy.run.waves < len(ROOMS)
        return
    assert raid.match_state == "victory", (raid.wave["number"], raid.stage, raid.match_state)
    assert len(packs) == sum(len(r.packs) for r in ROOMS) == 21
    assert bosses == {r.boss for r in ROOMS} and seals == {3, 6, 10, 13}
    result = raid._snapshot_locked(hero.id)["raid"]
    assert result["cleared"] == hero.legacy.run.waves == 15
    assert all(not p.legacy.run.offers and p.legacy.run.equipped is None for p in raid.players.values())
    assert result["seals"] == {"count": 4, "total": 4}
    assert all(p.damage_dealt > 0 for p in raid.players.values())
    assert all(p.healing_done > 0 for p in raid.players.values() if p.bot_role == "healer")
