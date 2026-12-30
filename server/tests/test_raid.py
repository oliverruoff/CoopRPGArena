"""Progression, gate authority and real combat in the ten-chamber expedition."""
import json
import math
import random
import time

import pytest

from app import bots
from app.raid import RaidGame
from app.raid_data import CHAMBERS, DRONE


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def party(*heroes):
    raid = RaidGame()
    hero = raid.add_player_locked()
    raid._equip_bot_locked(hero, heroes[0])
    for follower in heroes[1:]:
        raid._equip_bot_locked(raid.add_player_locked(bot=True), follower)
    raid._start_match_locked()
    return raid, hero


def defeat_pack(raid, hero):
    for enemy in list(raid.enemies.values()):
        raid._damage_enemy_locked(hero, enemy, 100000, "physical", 1, "auto_attack")


@pytest.mark.asyncio
async def test_lobby_guide_is_static_and_profile_keys_never_access_coop():
    raid = RaidGame()
    hero = raid.add_player_locked()
    snapshot = raid._snapshot_locked(hero.id)
    assert snapshot["raid"]["room"] == 1 and not snapshot["raid"]["cleared"]
    guide = snapshot["raidGuide"]
    assert len(guide) == len({row["id"] for row in guide}) == 10
    assert len({attack["id"] for row in guide for attack in row["attacks"]}) == 21
    for room, row in zip(CHAMBERS, guide):
        assert row["name"] == room.name and row["boss"] == room.boss_name
        assert [unit["id"] for unit in row["guards"]] == list(dict.fromkeys(u for pack in room.packs for u in pack))
        assert all(attack["name"] and attack["hint"] for attack in row["attacks"])
    incremental = raid._snapshot_locked(hero.id, include_static=False)
    assert "raidGuide" not in incremental and incremental["raid"] == snapshot["raid"]
    for action in ("create_profile", "load_profile", "save_profile"):
        await raid.handle_message(hero.id, dict(type=action, key="deadbeef-" + "0" * 48))
    assert not hero.legacy.digest and raid.profiles._db is None


@pytest.mark.asyncio
async def test_all_chambers_require_every_pack_then_boss_and_finish_once(clock):
    raid, hero = party("hunter")
    assert (hero.x, hero.z, hero.level, hero.pending_upgrade_count) == (0, -20, 4, 3)
    layouts = set()
    for number, room in enumerate(CHAMBERS, 1):
        snapshot = raid._snapshot_locked(hero.id)
        assert snapshot["arenaRadius"] == 28
        assert snapshot["raid"]["room"] == snapshot["wave"]["number"] == number
        assert snapshot["raid"]["cleared"] == number - 1
        layouts.add(tuple((o["x"], o["z"]) for o in raid.map_objects))
        for obj in raid.map_objects:
            assert obj["blocksMovement"] and obj["blocksSight"]
            assert abs(obj["x"]) > obj["radius"] + .55
            assert math.hypot(obj["x"], obj["z"]) + obj["radius"] < 27
        for index, pack in enumerate(room.packs, 1):
            assert raid.stage == "trash" and raid.pack == index
            assert tuple(e.type for e in raid.enemies.values()) == pack
            assert all(not e.boss for e in raid.enemies.values())
            await raid.handle_message(hero.id, {"type": "raid_advance"})
            assert raid.wave["number"] == number
            defeat_pack(raid, hero)
        boss, = raid.enemies.values()
        assert raid.stage == "boss" and boss.boss and boss.type == room.boss
        defeat_pack(raid, hero)
        assert not raid.enemies and hero.legacy.run.waves == number
        if number == 10:
            break
        assert raid.stage == "gate" and len(hero.legacy.run.offers) == 2
        offer = hero.legacy.run.offers[0]
        await raid.handle_message(hero.id, dict(type="equip_relic", offer=offer["offer"]))
        clock[0] += 300
        await raid.tick()
        assert raid.stage == "gate" and raid.wave["nextWaveAt"] is None
        await raid.handle_message(hero.id, {"type": "raid_advance"})
        assert raid._map_revision > snapshot["mapRevision"]
        assert hero.legacy.run.equipped == offer
    assert len(layouts) == 10 and hero.level == 40
    assert raid.match_state == raid.stage == "victory"
    assert raid._snapshot_locked(hero.id)["raid"]["cleared"] == 10
    assert raid.match_stats[hero.id]["kills"] == hero.kills
    await raid.handle_message(hero.id, {"type": "raid_advance"})
    assert raid.match_state == "victory"
    await raid.handle_message(hero.id, {"type": "restart_match"})
    assert raid.match_state == "lobby" and raid._snapshot_locked()["raid"]["cleared"] == 0


@pytest.mark.asyncio
async def test_gate_requires_a_new_living_human_entry_and_moves_everyone(clock):
    raid, hero = party("hunter", "mage")
    bot = next(p for p in raid.players.values() if p.is_bot)
    spectator = raid.add_player_locked()
    for p in (hero, bot, spectator):
        p.x, p.z = 0, 22
    while raid.enemies:
        defeat_pack(raid, hero)
    assert raid.stage == "gate"
    for p in (spectator, bot):
        await raid.handle_message(p.id, {"type": "raid_advance"})
    await raid.tick()
    assert raid.stage == "gate"
    hero.z = 19.5
    await raid.tick()
    assert raid.stage == "gate"
    await raid.handle_message(hero.id, {"type": "input", "movement": {"up": True}})
    clock[0] += .05
    await raid.tick()
    assert raid.stage == "trash" and raid.wave["number"] == 2
    assert hero.z == bot.z == -20 and spectator.z == 22
    assert not hero.input and not hero.target_id and not bot.target_id


@pytest.mark.asyncio
async def test_wipe_restarts_current_room_preserving_build_without_repeat_xp(clock):
    raid, hero = party("warrior", "hunter")
    spectator = raid.add_player_locked()
    bot = next(p for p in raid.players.values() if p.is_bot)
    await raid.debug_action("raid_room", {"room": 6})
    await raid.handle_message(hero.id, dict(type="choose_upgrade", upgradeId="learn:warrior_execute"))
    await raid.handle_message(hero.id, dict(type="set_ability_slot", abilityId="warrior_execute", slot=8))
    defeat_pack(raid, hero)
    before = hero.level, hero.pending_upgrade_count
    hero.cooldowns["warrior_execute"] = clock[0] + 1
    for p in (hero, bot):
        await raid.debug_action("kill_player", {"playerId": p.id})
    assert raid.match_state == "defeat"
    for p in (spectator, bot):
        await raid.handle_message(p.id, {"type": "raid_retry"})
        assert raid.match_state == "defeat"
    await raid.handle_message(hero.id, {"type": "raid_retry"})
    assert raid.match_state == "running" and raid.wave["number"] == 6 and raid.pack == 1
    assert hero.ability_slots["warrior_execute"] == 8 and not hero.cooldowns
    assert hero.hp == hero.stats["maxHealth"] and not hero.dead and not bot.dead
    defeat_pack(raid, hero)
    assert (hero.level, hero.pending_upgrade_count) == before
    defeat_pack(raid, hero)
    assert hero.level == before[0] + 1


@pytest.mark.parametrize("number", range(1, 11))
def test_boss_patterns_have_visible_static_geometry_interrupts_and_two_phases(number, clock):
    raid, hero = party("priest", "warrior")
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss, = raid.enemies.values()
    hero.x, hero.z = 0, 2
    boss.x, boss.z = 0, 0
    boss.target_id, boss.alerted = hero.id, True
    now = clock[0]
    for phase in (1, 2, 3) if number == 10 else (1, 2):
        boss.hp = boss.max_health * (1, .49, .24)[phase - 1]
        boss.attack_at = boss.special_attack_at = now + 5
        raid._tick_enemies_locked(now, .05)
        assert boss.phase == phase
        for key in raid.chamber.rotation:
            raid._start_enemy_cast_locked(boss, hero, key, now)
            snapshot = raid._snapshot_locked(hero.id)
            json.dumps(snapshot, allow_nan=False)
            assert snapshot["raid"]["hint"] == raid.enemy_attacks[key]["hint"]
            warnings = snapshot["groundEffects"]
            assert warnings and all(e["abilityId"] == key and e["telegraph"] for e in warnings)
            assert all(e["radius"] > e["innerRadius"] and e["remaining"] >= 1.5 for e in warnings)
            hero.z += 1
            assert raid._snapshot_locked(hero.id)["groundEffects"] == warnings
            hero.z -= 1
            raid._interrupt_enemy_locked(boss)
            assert not raid.ground_effects
    if number in (5, 7):
        assert len(raid.enemies) > 1
    raid._kill_enemy_locked(boss.id, hero.id)
    assert not raid.enemies and raid.stage in ("gate", "victory")


def test_overlapping_boss_telegraphs_share_one_hit(clock):
    raid, hero = party("mage")
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss, = raid.enemies.values()
    boss.phase = 2
    hero.z = 12
    raid._start_enemy_cast_locked(boss, hero, "boss_iron_jaws", clock[0])
    assert len(raid.ground_effects) == 4
    for delay in (1.99, 2, 2.65):
        raid._resolve_warnings_locked(clock[0] + delay)
        hits = [e for e in raid.events if e["type"] == "damage" and e["targetId"] == hero.id]
        assert len(hits) == (0 if delay < 2 else 1)


def encounter(number):
    raid, hero = party("warrior")
    hero.stats["critChance"] = 0
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss, = raid.enemies.values()
    boss.target_id, boss.alerted = hero.id, True
    return raid, hero, boss


def hit(raid, player, boss):
    before = boss.hp
    raid._damage_enemy_locked(player, boss, 100, "physical", 1, "warrior_strike")
    return before - boss.hp


def test_kilnheart_furnace_tether_breaks_and_reconnects_at_five_metres(clock):
    raid, hero, boss = encounter(4)
    state = raid._snapshot_locked(hero.id)
    assert "5 m" in state["raidGuide"][3]["hint"] and "linked" in state["raid"]["hint"]
    link, = state["raid"]["links"]
    assert (link["toX"], link["toZ"]) == (boss.x, boss.z)
    boss.x, boss.z = link["fromX"] - 5, link["fromZ"]
    normal = raid._mitigate(100, boss.armor)
    assert hit(raid, hero, boss) == pytest.approx(normal * .65)
    boss.x -= .01
    assert raid._snapshot_locked(hero.id, include_static=False)["raid"]["links"] == []
    assert hit(raid, hero, boss) == pytest.approx(normal)
    boss.x, boss.z = -7, -8
    assert hit(raid, hero, boss) == pytest.approx(normal * .65)
    raid._start_enemy_cast_locked(boss, hero, "boss_bell_toll", clock[0])
    assert raid._snapshot_locked()["raid"]["hint"] == boss.casting["hint"]


def test_azrak_bonus_tracks_his_facing_and_applies_only_to_the_rear(clock):
    raid, hero, boss = encounter(6)
    assert "behind" in raid._snapshot_locked()["raid"]["hint"]
    boss.facing = 0
    hero.z = boss.z + 2
    normal = hit(raid, hero, boss)
    hero.x, hero.z = boss.x + 2, boss.z
    assert hit(raid, hero, boss) == pytest.approx(normal)
    boss.facing = -math.pi / 2
    assert hit(raid, hero, boss) == pytest.approx(normal * 1.3)
    boss.facing = math.pi / 2
    assert hit(raid, hero, boss) == pytest.approx(normal)


@pytest.mark.parametrize("number", [5, 7, 10])
@pytest.mark.parametrize("position", [(26.8, 0), (0, -26.9), (8, 12)])
def test_reinforcements_stay_off_pillars_and_inside_arena(number, position, clock):
    raid, _, boss = encounter(number)
    boss.x, boss.z = position
    raid._push_out_of_map_objects_locked(boss)
    boss.hp *= .49
    raid._tick_enemies_locked(clock[0], 0)
    guards = [e for e in raid.enemies.values() if e != boss]
    assert len(guards) == {5: 1, 7: 3, 10: 2}[number]
    for guard in guards:
        assert math.hypot(guard.x, guard.z) < 27
        assert all(math.hypot(guard.x - o["x"], guard.z - o["z"]) > o["radius"] + .55 for o in raid.map_objects)
        assert all(raid._distance(guard, e) >= 2.5 for e in raid.enemies.values() if e != guard)


@pytest.mark.parametrize("kill_drones", [False, True])
def test_solkar_guard_is_flat_until_last_drone_dies_or_core_opens(kill_drones, clock):
    raid, hero, boss = encounter(10)
    normal = hit(raid, hero, boss)
    assert not raid._snapshot_locked()["raid"]["links"]
    boss.hp = boss.max_health * .49
    raid._tick_enemies_locked(clock[0], 0)
    raid._tick_enemies_locked(clock[0], 0)
    first, second = [e for e in raid.enemies.values() if e.type == DRONE]
    state = raid._snapshot_locked(hero.id, include_static=False)["raid"]
    assert "Forge Drones" in state["hint"] and len(state["links"]) == 2
    assert hit(raid, hero, boss) == pytest.approx(normal / 2)
    raid._damage_enemy_locked(hero, first, 10000, "physical", 1)
    assert len(raid._snapshot_locked()["raid"]["links"]) == 1
    assert hit(raid, hero, boss) == pytest.approx(normal / 2)
    if kill_drones:
        raid._damage_enemy_locked(hero, second, 10000, "physical", 1)
        assert boss.phase == 2
    else:
        boss.hp = boss.max_health * .25
        raid._tick_enemies_locked(clock[0], 0)
        assert boss.phase == 3 and second.id in raid.enemies
    assert not raid._snapshot_locked()["raid"]["links"]
    assert hit(raid, hero, boss) == pytest.approx(raid._mitigate(100, boss.armor))


@pytest.mark.asyncio
@pytest.mark.parametrize("team", [("hunter",), ("mage",), ("warrior", "mage", "priest")])
async def test_full_expedition_with_real_bot_decisions_without_debug_shortcuts(team, clock):
    state = random.getstate()
    try:
        random.seed(1)
        raid, hero = party(*team)
        for _ in range(24000):
            clock[0] += .05
            if raid.match_state != "running":
                break
            if raid.stage == "gate":
                await raid.handle_message(hero.id, {"type": "raid_advance"})
            if not hero.dead:
                # Follow the guide and focus the nearest drone when Solkar is protected.
                if raid.stage == "boss" and raid.chamber.boss == "solkar" and raid._phase == 2:
                    drones = [e for e in raid.enemies.values() if e.type == DRONE]
                    if drones:
                        drone = min(drones, key=lambda e: raid._distance(hero, e))
                        await raid.handle_message(hero.id, dict(type="select_target", targetId=drone.id))
                # Drive the human slot with the same abilities and movement rules.
                bots.drive(raid, hero, clock[0], False)
            await raid.tick()
        assert raid.match_state == "victory"
        assert all(p.legacy.run.waves == 10 for p in raid.players.values())
    finally:
        random.setstate(state)
