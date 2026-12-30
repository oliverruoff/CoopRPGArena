"""Progression, gate authority and real combat in the ten-chamber expedition."""
import json
import math
import random
import time

import pytest

from app import bots, tactics
from app.encounters import in_danger
from app.game import Game
from app.raid import RaidGame
from app.raid_data import CHAMBERS, DRONE, GUARD, HOUND, SEER, WISP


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
    assert [i for i, row in enumerate(guide, 1) if row["seal"]] == [2, 5, 8]
    assert [(i, a["windup"]) for i, row in enumerate(guide, 1)
            for a in row["attacks"] if a["lethal"]] == [(4, 4), (8, 4), (10, 4)]
    assert len({attack["id"] for row in guide for attack in row["attacks"]}) == 21
    for room, row in zip(CHAMBERS, guide):
        assert row["name"] == room.name and row["boss"] == room.boss_name
        assert [unit["id"] for unit in row["guards"]] == list(dict.fromkeys(u for pack in room.packs for u in pack))
        assert all(unit["hint"] for unit in row["guards"])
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
        if number in (2, 5, 8):
            assert raid.ritual.locked
            await raid.handle_message(hero.id, dict(type="raid_quench", room=number))
            clock[0] += 2.1
            await raid.tick()
            assert raid.ritual.quenched
        await raid.handle_message(hero.id, {"type": "raid_advance"})
        assert raid._map_revision > snapshot["mapRevision"]
        assert hero.legacy.run.equipped == offer
    assert len(layouts) == 10 and hero.level == 40
    assert raid.match_state == raid.stage == "victory"
    assert raid._snapshot_locked()["raid"]["seals"] == {"count": 3, "total": 3}
    assert raid._snapshot_locked(hero.id)["raid"]["cleared"] == 10
    assert raid.match_stats[hero.id]["kills"] == hero.kills
    await raid.handle_message(hero.id, {"type": "raid_advance"})
    assert raid.match_state == "victory"
    await raid.handle_message(hero.id, {"type": "restart_match"})
    assert raid.match_state == "lobby" and raid._snapshot_locked()["raid"]["cleared"] == 0
    assert raid._snapshot_locked()["raid"]["seals"]["count"] == 0


@pytest.mark.asyncio
async def test_seal_cannot_be_skipped_and_requires_an_uninterrupted_channel(clock):
    raid, hero = party("hunter", "mage")
    bot = next(p for p in raid.players.values() if p.is_bot)
    spectator = raid.add_player_locked()
    await raid.debug_action("raid_room", dict(room=2, stage="gate"))
    quench = dict(type="raid_quench", room=2)
    for guest in (bot, spectator):
        await raid.handle_message(guest.id, quench)
    await raid.handle_message(hero.id, dict(type="raid_quench", room=5))
    await raid.handle_message(hero.id, dict(type="raid_advance"))
    hero.z = 22
    await raid.tick()
    assert raid.stage == "gate" and raid.ritual.locked and not raid.ritual.channeler
    await raid.handle_message(hero.id, quench)
    clock[0] += 1
    await raid.tick()
    assert raid._snapshot_locked()["raid"]["seals"]["progress"] == .5
    hero.z = 19
    clock[0] += 1.1
    await raid.tick()
    assert raid.ritual.locked and not raid.ritual.channeler
    hero.z = 17
    await raid.tick()
    assert raid.ritual.channeler == hero.id
    clock[0] += 2
    await raid.tick()
    assert raid.ritual.quenched and raid.stage == "gate"
    hero.z = 22
    await raid.tick()
    assert raid.wave["number"] == 3 and raid._snapshot_locked()["raid"]["seals"]["count"] == 1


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
    warrior = next(p for p in raid.players.values() if p.class_id == "warrior")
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
            assert not raid._stun_enemy_locked(warrior, boss, "warrior_concussive_slam", 1.4, now)
            assert boss.casting["abilityId"] == key and not boss.stun_until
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
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss, = raid.enemies.values()
    boss.target_id, boss.alerted = hero.id, True
    return raid, hero, boss


def hit(raid, player, boss):
    # Clearing a pack rebuilds stats. Suppress crits after those level-ups.
    player.stats["critChance"] = 0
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
    assert len(guards) == {5: 1, 7: 2, 10: 2}[number]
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
        retries = 0
        for _ in range(24000):
            clock[0] += .05
            if raid.match_state == "defeat" and retries < 2:
                # The same checkpoint option that a human party has after a wipe.
                await raid.handle_message(hero.id, {"type": "raid_retry"})
                retries += 1
            if raid.match_state != "running":
                break
            if raid.stage == "gate":
                if raid.ritual.locked:
                    bots.steer(hero, 0, 0)
                    await raid.handle_message(hero.id, dict(type="raid_quench", room=raid.wave["number"]))
                    await raid.tick()
                    continue
                await raid.handle_message(hero.id, {"type": "raid_advance"})
            if not hero.dead:
                # Follow the guide and focus the healers or shield drones.
                if raid.stage == "boss" and raid._phase == 2:
                    guards = [e for e in raid.enemies.values() if e.type in (DRONE, SEER)]
                    if guards:
                        guard = min(guards, key=lambda e: raid._distance(hero, e))
                        await raid.handle_message(hero.id, dict(type="select_target", targetId=guard.id))
                # Drive the human slot with the same abilities and movement rules.
                raid._dodge_boss_locked(hero, clock[0])
                bots.drive(raid, hero, clock[0], False)
            await raid.tick()
        assert raid.match_state == "victory"
        assert all(p.legacy.run.waves == 10 for p in raid.players.values())
    finally:
        random.setstate(state)


def boss_party(number, *heroes):
    raid, hero = party(*heroes)
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss, = raid.enemies.values()
    boss.x = boss.z = 0
    boss.target_id, boss.alerted = hero.id, True
    for member in raid.players.values():
        member.x, member.z = 0, -6
    return raid, boss, list(raid.players.values())


def test_solkar_exposed_heart_has_a_safe_gap_and_delayed_lethal_echo(clock):
    raid, boss, (target, safe, late) = boss_party(10, "mage", "warrior", "paladin")
    now = clock[0]
    boss.phase = 3
    raid._start_enemy_cast_locked(boss, target, "boss_cyan_heart", now)
    heart, echo = raid._snapshot_locked(target.id)["groundEffects"]
    assert heart["lethal"] and echo["lethal"]
    assert heart["radius"] == 4.5 and echo["innerRadius"] == 8
    assert heart["remaining"] == 4 and echo["remaining"] == pytest.approx(5.6)
    safe.x = 6
    late.x = 12
    raid._resolve_warnings_locked(now + 4)
    assert target.dead and not safe.dead and not late.dead
    raid._resolve_warnings_locked(now + 5.61)
    assert late.dead and not safe.dead
    assert not raid.ground_effects


def test_bot_escapes_overlapping_rings_and_stays_clear_until_impact(clock):
    raid, boss, (tank, mage) = boss_party(3, "warrior", "mage")
    start = clock[0]
    raid._start_enemy_cast_locked(boss, tank, "boss_brass_bend", start)
    # Both start at the intersection. The bot must cross a deeper part of
    # one ring to get into the other ring's eye while the tank stands still.
    for step in range(1, 44):
        clock[0] = start + step * .05
        raid._tick_players_locked(clock[0], .05)
        raid._resolve_warnings_locked(clock[0])
    assert not raid.ground_effects and tank.damage_taken > 0
    assert mage.damage_taken == 0


@pytest.mark.parametrize("number,key", [(4, "boss_bell_toll"), (8, "boss_orbit"), (10, "boss_cyan_heart")])
def test_lethal_openers_give_four_seconds_to_dodge_or_immunize(number, key, clock):
    raid, boss, (tank, runner, mage, paladin) = boss_party(number, "warrior", "rogue", "mage", "paladin")
    now = clock[0]
    boss.special_attack_at = now
    raid._tick_enemies_locked(now, 0)
    snapshot = raid._snapshot_locked(tank.id)
    attack = snapshot["raidGuide"][number - 1]["attacks"][0]
    mark, = snapshot["groundEffects"]
    assert attack["lethal"] and mark["lethal"] and attack["id"] == mark["abilityId"] == key
    assert mark["remaining"] == mark["duration"] == 4 and boss.casting["endAt"] == now + 4
    runner.x = 12
    mage.stat_buffs.append(dict(abilityId=tactics.ICE_BLOCK, endAt=now + 5))
    paladin.shield, paladin.shield_until = 999999, now + 5
    raid._upsert_active_effect_locked(paladin, paladin.id, "paladin_divine_shield", "buff", 5, now)
    tank.shield = 5000
    tank.recent_hits = [(now + 3.8, tank.hp)]
    raid._resolve_warnings_locked(now + 3.99)
    assert tank.hp == tank.stats["maxHealth"]
    raid._resolve_warnings_locked(now + 4)
    raid._check_end_states_locked()
    assert tank.dead and tank.hp == 0 and tank.deaths == 1
    assert raid.match_state == "running" and not raid.ground_effects
    assert all(p.hp == p.stats["maxHealth"] for p in (runner, mage, paladin))


@pytest.mark.parametrize("ability,interrupted", [
    ("shaman_thunderstorm", True), ("paladin_hammer_of_justice", False),
])
def test_thunderstorm_interrupts_a_lethal_cast_but_stuns_do_not(ability, interrupted, clock):
    raid, boss, (hero,) = boss_party(10, ability.split("_")[0])
    hero.z = -2
    raid._start_enemy_cast_locked(boss, hero, "boss_cyan_heart", clock[0])
    assert raid.ground_effects[0]["lethal"]
    clock[0] += 3
    raid._finish_cast_locked(hero, ability, boss.id)
    assert boss.hp < boss.max_health and not boss.stun_until
    assert (boss.casting is None) == interrupted and (not raid.ground_effects) == interrupted
    raid._resolve_warnings_locked(clock[0] + 1)
    raid._check_end_states_locked()
    if interrupted:
        assert not hero.dead and raid.match_state == "running"
    else:
        assert hero.dead and raid.match_state == "defeat" and raid.wave["state"] == "failed"


def test_high_health_heroes_take_individual_boss_floor_before_armor_and_absorption(clock):
    raid, boss, (tank, caster) = boss_party(1, "warrior", "mage")
    tank.stats.update(maxHealth=10000, armor=50)
    caster.stats.update(maxHealth=3000, armor=0)
    tank.hp, caster.hp, tank.shield = 10000, 3000, 100
    raid._start_enemy_cast_locked(boss, tank, "boss_iron_jaws", clock[0])
    assert len(raid.ground_effects) == 2  # both lanes cross both players
    raid._resolve_warnings_locked(clock[0] + 2)
    assert tank.hp == pytest.approx(10000 - (10000 * .48 / 1.5 - 100))
    assert caster.hp == pytest.approx(3000 * .52)


def test_guard_boss_basic_and_boss_special_multipliers_are_raid_only(clock):
    raid, boss, (hero,) = boss_party(1, "warrior")
    guard = raid._spawn_locked(WISP, -3, 0, clock[0])
    for source, key, factor in [(guard, "enemy_bolt", 1.3), (guard, "raid_cinders", 1.3),
                                (boss, "enemy_swing", 1.4), (boss, "boss_iron_jaws", 1.55)]:
        raid._start_enemy_cast_locked(source, hero, key, clock[0])
        expected = source.damage * raid.enemy_attacks[key].get("power", 1) * factor
        assert raid.ground_effects[-1]["damage"] == pytest.approx(expected)
        raid._interrupt_enemy_locked(source)
    coop = Game()
    player = coop.add_player_locked()
    coop._equip_bot_locked(player, "warrior")
    player.hp = player.stats["maxHealth"] = 10000
    player.stats["armor"] = 25
    effect = dict(abilityId="boss_iron_jaws", damage=50, sourceId="enemy_1", school="physical")
    assert coop._warning_damage_locked(player, effect, None, 1, clock[0]) == pytest.approx(40)


def test_cinderfang_breath_only_hits_in_front_and_frenzy_does_not_stack(clock):
    raid, boss, (tank, ally) = boss_party(2, "warrior", "priest")
    ally.z = 3
    interval, speed = boss.attack_interval, boss.move_speed
    boss.hp *= .49
    for _ in range(2):
        raid._tick_enemies_locked(clock[0], 0)
    assert boss.attack_interval == pytest.approx(interval * .6)
    assert boss.move_speed == pytest.approx(speed * 1.35)
    raid._start_enemy_cast_locked(boss, tank, "boss_prism_focus", clock[0])
    raid._resolve_warnings_locked(clock[0] + 2.3)
    assert tank.hp < tank.stats["maxHealth"] and ally.hp == ally.stats["maxHealth"]
    assert sum(e["type"] == "damage" and e["targetId"] == tank.id for e in raid.events) == 1


@pytest.mark.parametrize("solo", [True, False])
def test_flame_tornado_follows_carrier_and_only_hurts_nearby_allies(solo, clock):
    heroes = ("warrior",) if solo else ("warrior", "mage", "hunter")
    raid, boss, party_members = boss_party(5, *heroes)
    raid._start_enemy_cast_locked(boss, party_members[0], "boss_ash_chorus", clock[0])
    carrier = party_members[0 if solo else 1]
    carrier.x = 7
    if not solo:
        party_members[0].x = 6
    raid._resolve_warnings_locked(clock[0] + 2)
    mark, = raid._snapshot_locked()["groundEffects"]
    assert mark["markedPlayerId"] == carrier.id and mark["x"] == 7
    raid._resolve_warnings_locked(clock[0] + 3.2)
    assert not raid.ground_effects and carrier.hp == carrier.stats["maxHealth"]
    if not solo:
        assert party_members[0].hp < party_members[0].stats["maxHealth"]
        assert party_members[2].hp == party_members[2].stats["maxHealth"]


def test_pyra_summons_two_staggered_interruptible_healers(clock):
    raid, boss, _ = boss_party(7, "warrior")
    boss.hp *= .49
    before = boss.hp
    now = clock[0]
    raid._tick_enemies_locked(now, 0)
    first, second = [e for e in raid.enemies.values() if e.type == SEER]
    raid._tick_enemies_locked(now + 1, 0)
    assert first.casting["targetId"] == boss.id and not second.casting
    raid._interrupt_enemy_locked(first)
    raid._tick_enemies_locked(now + 5, 0)
    assert boss.hp == before and second.casting["abilityId"] == "raid_glass_stitch"
    raid._tick_enemies_locked(now + 8.5, 0)
    assert boss.hp == before + 58


def test_torvok_heat_is_personal_capped_and_lapses_after_seven_seconds(clock):
    raid, boss, (tank, ally) = boss_party(8, "warrior", "paladin")
    for hero in (tank, ally):
        hero.stats.update(maxHealth=5000, armor=0)
        hero.hp = 5000
    for i, multiplier in enumerate((1, 1.2, 1.4, 1.6, 1.6)):
        before = tank.hp
        raid._start_enemy_cast_locked(boss, tank, "enemy_swing", clock[0])
        clock[0] += 1
        raid._resolve_warnings_locked(clock[0])
        assert before - tank.hp == pytest.approx(boss.damage * 1.4 * multiplier)
        heat = {e["playerId"]: e for e in raid._snapshot_locked()["raid"]["heat"]}
        assert heat[tank.id]["stacks"] == min(i + 1, 3) and heat[tank.id]["remaining"] == 7
        if i < 4:
            assert heat[ally.id]["stacks"] == 1 and heat[ally.id]["remaining"] == 7 - 2 * i
        clock[0] += 1
        ally.x = 5
    assert set(heat) == {tank.id}
    clock[0] += 6
    assert not raid._snapshot_locked()["raid"].get("heat")


def test_brimwing_resets_threat_once_and_knocks_back_only_on_landing(clock):
    raid, boss, (tank, ally) = boss_party(9, "warrior", "mage")
    boss.threat[tank.id] = 1200
    ally.z = -13
    boss.hp *= .49
    raid._tick_enemies_locked(clock[0], 0)
    assert boss.target_id == ally.id and not boss.threat
    raid._damage_enemy_locked(tank, boss, 50, "physical", 1)
    assert boss.target_id == tank.id
    raid._start_enemy_cast_locked(boss, tank, "boss_spire_dive", clock[0])
    tank.x = 1
    raid._resolve_warnings_locked(clock[0] + 2.2)
    assert tank.x == pytest.approx(5) and ally.z == -13


def test_fallen_wisp_warns_then_blasts_heroes_and_other_guards(clock):
    raid, hero = party("warrior")
    raid._enter_locked(2)
    wisp, guard = raid.enemies.values()
    assert wisp.type == WISP
    hero.x, hero.z = wisp.x, wisp.z
    raid._kill_enemy_locked(wisp.id, hero.id)
    danger, = raid.ground_effects
    assert danger["abilityId"] == "raid_flashover" and danger["sourceId"] == "arena"
    raid._resolve_warnings_locked(clock[0] + 2.35)
    assert hero.hp < hero.stats["maxHealth"] and guard.hp < guard.max_health


@pytest.mark.parametrize("angle", [0, math.pi / 4, math.pi, -math.pi / 2])
def test_ash_breath_marker_is_one_locked_cone_and_matches_impact(clock, angle):
    raid, hero = party("warrior")
    hound = raid._spawn_locked(HOUND, 0, 0, clock[0])
    hero.x, hero.z = math.cos(angle), math.sin(angle)
    raid._start_enemy_cast_locked(hound, hero, "raid_ash_breath", clock[0])
    mark, = raid._snapshot_locked(hero.id)["groundEffects"]
    assert len(mark["cone"]) == 4
    for offset, radius, hit in [(0, 5, True), (.61, 4, True), (-.61, 4, True), (.63, 3, False),
                                (-.63, 3, False), (math.pi, 1, False), (0, 6.1, False)]:
        assert in_danger(mark, radius * math.cos(angle + offset), radius * math.sin(angle + offset)) is hit
    hero.x, hero.z = -hero.x, -hero.z
    raid._resolve_warnings_locked(clock[0] + 1.4)
    impact = next(e for e in raid.events if e["type"] == "ground_impact")
    assert impact["cone"] == mark["cone"] and hero.hp == hero.stats["maxHealth"]


def test_slag_guard_only_pushes_heroes_caught_in_quake(clock):
    raid, hero = party("warrior", "priest")
    healer = next(p for p in raid.players.values() if p.is_bot)
    guard = raid._spawn_locked(GUARD, 0, 0, clock[0])
    hero.x, hero.z = 1, 0
    healer.x, healer.z = 0, 5
    raid._start_enemy_cast_locked(guard, hero, "enemy_quake", clock[0])
    raid._resolve_warnings_locked(clock[0] + 1.7)
    assert hero.x == pytest.approx(5) and hero.hp < hero.stats["maxHealth"]
    assert healer.z == 5 and healer.hp == healer.stats["maxHealth"]
