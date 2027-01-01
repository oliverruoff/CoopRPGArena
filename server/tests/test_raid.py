"""Progression, gate authority and real combat in the ten-chamber expedition."""
import json
import math
import random
import time

import pytest

from app import bots, tactics
from app.game import Game
from app.raid import RaidGame
from app.raid_data import CHAMBERS, RAGNAROS
from app.molten_guards import COMPANIONS, GUARDS, SON, FIRELORD, SPAWN, IMP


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


def test_lobby_guide_is_static():
    raid = RaidGame()
    hero = raid.add_player_locked()
    snapshot = raid._snapshot_locked(hero.id)
    assert snapshot["raid"]["room"] == 1 and not snapshot["raid"]["cleared"]
    guide = snapshot["raidGuide"]
    assert len(guide) == len({row["id"] for row in guide}) == 10
    assert [i for i, row in enumerate(guide, 1) if row["seal"]] == list(range(2, 9))
    assert [(i, a["windup"]) for i, row in enumerate(guide, 1)
            for a in row["attacks"] if a["lethal"]] == [(10, 4)]
    assert {attack["id"] for row in guide for attack in row["attacks"]} == set(raid.boss_attacks)
    assert {g["id"] for row in guide for g in row["guards"]} == set(GUARDS)
    assert len(raid.bosses) == 10 and len(raid.enemies_data) == 21
    for room, row in zip(CHAMBERS, guide):
        assert row["name"] == room.name and row["boss"] == room.boss_name
        guards = [u for pack in room.packs for u in pack] + list(COMPANIONS[room.boss])
        if FIRELORD in guards:
            guards.append(SPAWN)
        assert [unit["id"] for unit in row["guards"]] == list(dict.fromkeys(guards))
        assert all(unit["hint"] for unit in row["guards"])
        assert all(attack["name"] and attack["hint"] for attack in row["attacks"])
    incremental = raid._snapshot_locked(hero.id, include_static=False)
    assert "raidGuide" not in incremental and incremental["raid"] == snapshot["raid"]
    assert raid.profiles._db is None


@pytest.mark.asyncio
async def test_all_chambers_require_every_pack_then_boss_and_finish_once(clock):
    raid, hero = party("hunter")
    assert (hero.x, hero.z, hero.level, hero.pending_upgrade_count) == (0, -20, 1, 0)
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
        boss = raid._boss()
        assert tuple(e.type for e in raid.enemies.values() if not e.boss) == (
            () if room.boss == RAGNAROS else COMPANIONS[room.boss])
        assert raid.stage == "boss" and boss.boss and boss.type == room.boss
        defeat_pack(raid, hero)
        if room.boss == RAGNAROS:
            raid._tick_enemies_locked(clock[0], 0)
            assert tuple(e.type for e in raid.enemies.values()) == (SON,) * 8
            defeat_pack(raid, hero)
            assert raid._boss().phase == 3 and raid.match_state == "running"
            defeat_pack(raid, hero)
        assert not raid.enemies and hero.legacy.run.waves == number
        assert not hero.legacy.run.offers and hero.legacy.run.equipped is None
        if number == 10:
            break
        assert raid.stage == "gate"
        clock[0] += 300
        await raid.tick()
        assert raid.stage == "gate" and raid.wave["nextWaveAt"] is None
        if 2 <= number <= 8:
            assert raid.ritual.locked
            await raid.handle_message(hero.id, dict(type="raid_quench", room=number))
            clock[0] += 2.1
            await raid.tick()
            assert raid.ritual.quenched
        await raid.handle_message(hero.id, {"type": "raid_advance"})
        assert raid._map_revision > snapshot["mapRevision"]
    assert len(layouts) == 10 and hero.level == 1 and hero.xp == 0 and not hero.pending_upgrades
    assert raid.match_state == raid.stage == "victory"
    assert raid._snapshot_locked()["raid"]["seals"] == {"count": 7, "total": 7}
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
async def test_damage_carries_through_a_boss_kill_and_the_next_gate(clock):
    raid, hero = party("warrior", "mage")
    bot = next(p for p in raid.players.values() if p.is_bot)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    hero.hp = hero.stats["maxHealth"] - 90
    bot.hp = bot.stats["maxHealth"] - 50
    defeat_pack(raid, hero)
    assert raid.stage == "gate"
    assert hero.stats["maxHealth"] - hero.hp == pytest.approx(90)
    assert bot.stats["maxHealth"] - bot.hp == pytest.approx(50)
    hero.hp += 20  # a heal while waiting at the gate
    before = hero.hp, bot.hp
    await raid.handle_message(hero.id, {"type": "raid_advance"})
    assert raid.wave["number"] == 2 and (hero.hp, bot.hp) == before


@pytest.mark.asyncio
async def test_wipe_restarts_current_room_preserving_build_without_repeat_xp(clock):
    raid, hero = party("warrior", "hunter")
    spectator = raid.add_player_locked()
    bot = next(p for p in raid.players.values() if p.is_bot)
    await raid.debug_action("raid_room", {"room": 6})
    assert "warrior_execute" in hero.abilities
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
    assert hero.level == before[0] == 1 and not hero.pending_upgrades


@pytest.mark.parametrize("number", range(1, 11))
def test_boss_patterns_have_visible_static_geometry_interrupts_and_two_phases(number, clock):
    raid, hero = party("priest", "warrior")
    warrior = next(p for p in raid.players.values() if p.class_id == "warrior")
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss = raid._boss()
    hero.x, hero.z = 0, 2
    boss.x, boss.z = 0, 0
    boss.target_id, boss.alerted = hero.id, True
    now = clock[0]
    for phase in (1, 3) if number == 10 else (1, 2):
        boss.phase = phase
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


@pytest.mark.asyncio
@pytest.mark.parametrize("team", [("hunter",), ("mage",), ("mage", "warrior", "priest"),
                                   ("warrior", "mage", "priest")])
async def test_full_expedition_with_real_bot_decisions_without_debug_shortcuts(team, clock):
    state = random.getstate()
    try:
        random.seed(1)
        if len(team) == 1:
            raid, hero = party(*team)
        else:
            raid = RaidGame()
            for index, job in enumerate(team):
                member = raid.add_player_locked(bot=index > 0)
                member.bot_role = {"warrior": "tank", "priest": "healer"}.get(job, "damage")
                raid._equip_bot_locked(member, job)
                if index == 0:
                    hero = member
            raid._start_match_locked()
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
                action = raid._counter(hero, clock[0])
                if action:
                    raid._use_counter_locked(hero, clock[0], action)
                # Drive the human slot with the same abilities and movement rules.
                raid._dodge_boss_locked(hero, clock[0])
                bots.drive(raid, hero, clock[0], False)
            await raid.tick()
        if len(team) == 1:
            # A solo ranged damage dealer can progress through early fights,
            # but cannot survive all ten encounters without support.
            assert raid.match_state == "defeat" and retries == 2
            assert 0 < hero.legacy.run.waves < 10
            return
        assert raid.match_state == "victory", (raid.chamber.name, raid.stage, raid.pack, [e.name for e in raid.enemies.values()])
        assert all(p.legacy.run.waves == 10 for p in raid.players.values())
    finally:
        random.setstate(state)


def boss_party(number, *heroes):
    raid, hero = party(*heroes)
    raid._enter_locked(number)
    while raid.stage == "trash":
        defeat_pack(raid, hero)
    boss = raid._boss()
    boss.x = boss.z = 0
    boss.target_id, boss.alerted = hero.id, True
    for member in raid.players.values():
        member.x, member.z = 0, -6
    return raid, boss, list(raid.players.values())


def test_ragnaros_magma_blast_has_a_safe_gap_and_delayed_lethal_echo(clock):
    raid, boss, (target, safe, late) = boss_party(10, "mage", "warrior", "paladin")
    now = clock[0]
    boss.phase = 3
    raid._start_enemy_cast_locked(boss, target, "boss_magma_blast", now)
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


@pytest.mark.parametrize("number,key", [(10, "boss_magma_blast")])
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
    raid._start_enemy_cast_locked(boss, hero, "boss_magma_blast", clock[0])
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


def test_health_does_not_increase_incoming_damage_and_armor_precedes_absorption(clock):
    raid, boss, (tank, caster) = boss_party(8, "warrior", "mage")
    tank.stats.update(maxHealth=10000, armor=50)
    caster.stats.update(maxHealth=3000, armor=0)
    tank.hp, caster.hp, tank.shield = 10000, 3000, 100
    raid._start_enemy_cast_locked(boss, tank, "boss_earthquake", clock[0])
    assert len(raid.ground_effects) == 1
    raid._resolve_warnings_locked(clock[0] + 2.65)
    assert tank.hp == pytest.approx(10000 - (285 * 1.15 / 1.5 - 100))
    assert caster.hp == pytest.approx(3000 - 285 * 1.15)


def test_guard_boss_basic_and_boss_special_multipliers_are_raid_only(clock):
    raid, boss, (hero,) = boss_party(1, "warrior")
    guard = raid._spawn_locked(IMP, -3, 0, clock[0])
    for source, key, factor in [(guard, "enemy_bolt", 1.3), (guard, "mc_firebolt", 1.3),
                                (boss, "enemy_swing", 1.4), (boss, "boss_shadow_bolt", 1.55)]:
        raid._start_enemy_cast_locked(source, hero, key, clock[0])
        expected = source.damage * raid.enemy_attacks[key].get("power", 1) * factor
        assert raid.ground_effects[-1]["damage"] == pytest.approx(expected)
        raid._interrupt_enemy_locked(source)
    coop = Game()
    player = coop.add_player_locked()
    coop._equip_bot_locked(player, "warrior")
    player.hp = player.stats["maxHealth"] = 10000
    player.stats["armor"] = 25
    effect = dict(abilityId="boss_shadow_bolt", damage=50, sourceId="enemy_1", school="physical")
    assert coop._warning_damage_locked(player, effect, None, 1, clock[0]) == pytest.approx(40)


def test_magmadar_breath_only_hits_in_front_and_frenzy_does_not_stack(clock):
    raid, boss, (tank, ally) = boss_party(2, "warrior", "priest")
    ally.z = 3
    interval, speed = boss.attack_interval, boss.move_speed
    boss.hp *= .49
    for _ in range(2):
        raid._tick_enemies_locked(clock[0], 0)
    assert boss.attack_interval == pytest.approx(interval * .58)
    assert boss.move_speed == pytest.approx(speed * 1.35)
    raid._start_enemy_cast_locked(boss, tank, "boss_magma_breath", clock[0])
    raid._resolve_warnings_locked(clock[0] + 2.3)
    assert tank.hp < tank.stats["maxHealth"] and ally.hp == ally.stats["maxHealth"]
    assert sum(e["type"] == "damage" and e["targetId"] == tank.id for e in raid.events) == 1


@pytest.mark.parametrize("solo", [True, False])
def test_living_bomb_follows_carrier_and_only_hurts_nearby_allies(solo, clock):
    heroes = ("warrior",) if solo else ("warrior", "mage", "hunter")
    raid, boss, party_members = boss_party(5, *heroes)
    raid._start_enemy_cast_locked(boss, party_members[0], "boss_living_bomb", clock[0])
    carrier = party_members[0 if solo else 1]
    carrier.x = 7
    if not solo:
        party_members[0].x = 6
    raid._resolve_warnings_locked(clock[0] + 2)
    mark, = raid._snapshot_locked()["groundEffects"]
    assert mark["markedPlayerId"] == carrier.id and mark["x"] == 7
    raid._resolve_warnings_locked(clock[0] + 4)
    assert not raid.ground_effects and carrier.hp == carrier.stats["maxHealth"]
    if not solo:
        assert party_members[0].hp < party_members[0].stats["maxHealth"]
        assert party_members[2].hp == party_members[2].stats["maxHealth"]
