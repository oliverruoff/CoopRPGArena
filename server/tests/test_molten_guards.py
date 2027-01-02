"""Use the live raid damage, targeting, death and progression paths for guard mechanics."""
import time

import pytest

from app import molten_guards as mc, tactics
from app.raid import RaidGame


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def party(*heroes):
    raid = RaidGame()
    for hero in heroes:
        raid._equip_bot_locked(raid.add_player_locked(), hero)
    raid._start_match_locked()
    return raid, *raid.players.values()


def units(raid, kind):
    return [e for e in raid.enemies.values() if e.type == kind]


def test_catalog_is_complete_without_extra_trash_or_random_boss_adds():
    patrols = {unit for room in mc.PACKS for pack in room for unit in pack}
    adds = {unit for group in mc.COMPANIONS.values() for unit in group}
    assert len(patrols) == 12 and len(adds) == 8 and patrols.isdisjoint(adds)
    assert set(mc.GUARDS) == set(mc.GUARD_HINTS) == patrols | adds | {mc.SPAWN}
    assert tuple(mc.COMPANIONS) == tuple(room.boss for room in RaidGame.rooms)
    assert [len(group) for group in mc.COMPANIONS.values()] == [2, 0, 2, 8, 0, 0, 4, 2, 8, 8]
    assert all(unit.startswith("mc_") and unit[3:].isdigit() for unit in mc.GUARDS)


def test_five_hounds_share_one_ten_second_window_in_multiplayer(clock):
    raid, hero, _ = party("warrior", "priest")
    raid._enter_locked(2)
    pack = units(raid, mc.HOUND)
    assert len(pack) == len(raid.enemies) == 5
    raid._kill_enemy_locked(pack[0].id, hero.id)
    assert raid._broadcast_locked()["raid"]["objective"] == "Rekindle in 10s · 4 left"
    clock[0] += 9.9
    raid._kill_enemy_locked(pack[1].id, hero.id)
    raid._tick_enemies_locked(clock[0], .05)
    assert len(raid.enemies) == 3
    assert raid._broadcast_locked()["raid"]["objective"] == "Rekindle in 1s · 3 left"
    clock[0] += .2
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.HOUND)) == 5
    assert sum(e.hp < e.max_health for e in raid.enemies.values()) == 2
    assert raid._broadcast_locked()["raid"]["objective"] == "Clear pack 1 of 2"
    assert raid.pack == 1
    for eid in list(raid.enemies):
        raid._kill_enemy_locked(eid)
    assert raid.pack == 2
    clock[0] += 11
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.HOUND)) == 5


def test_resurrection_countdown_pauses_and_clears_on_retry(clock):
    raid, hero = party("hunter")
    raid._enter_locked(2)
    raid._kill_enemy_locked(next(iter(raid.enemies)))
    clock[0] += 16
    raid._resume_party_locked(10)
    raid._tick_enemies_locked(clock[0], .05)
    assert len(raid.enemies) == 4
    guard = next(iter(raid.enemies.values()))
    assert tactics.active(guard, "mc_rekindle", clock[0])["endAt"] - clock[0] == 4
    raid._enter_locked(2, retry=True)
    clock[0] += 5
    raid._tick_enemies_locked(clock[0], .05)
    assert len(raid.enemies) == 5 and hero.level == 1


def test_imps_return_only_once_and_only_if_the_swarm_survives(clock):
    raid, _ = party("priest")
    for eid in list(raid.enemies):
        raid._kill_enemy_locked(eid)
    initial = units(raid, mc.IMP)
    raid._kill_enemy_locked(initial[0].id)
    clock[0] += 7.1
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.IMP)) == len(initial)
    raid._kill_enemy_locked(initial[1].id)
    clock[0] += 7.1
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.IMP)) == len(initial) - 1
    raid._enter_locked(1, retry=True)
    for eid in list(raid.enemies):
        raid._kill_enemy_locked(eid)
    for imp in units(raid, mc.IMP):
        raid._kill_enemy_locked(imp.id)
    clock[0] += 7.1
    raid._tick_enemies_locked(clock[0], .05)
    assert [e.type for e in raid.enemies.values()] == [mc.SURGER]


def test_firelord_summons_on_pull_and_lava_spawn_splits_independently(clock):
    raid, hero = party("hunter")
    raid._enter_locked(7)
    lord, = units(raid, mc.FIRELORD)
    clock[0] += 15
    raid._tick_enemies_locked(clock[0], .05)
    assert not units(raid, mc.SPAWN)
    raid._damage_enemy_locked(hero, lord, 1, "physical", 1)
    raid._tick_enemies_locked(clock[0], .05)
    spawn, = units(raid, mc.SPAWN)
    assert spawn.target_id == hero.id and spawn.alerted
    raid._kill_enemy_locked(lord.id)
    clock[0] += 8.9
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.SPAWN)) == 1
    clock[0] += .2
    raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.SPAWN)) == 2
    for _ in range(10):
        clock[0] += 10
        raid._tick_enemies_locked(clock[0], .05)
    assert len(units(raid, mc.SPAWN)) == 6


def test_firesworn_death_explodes_only_on_party(clock):
    raid, hero = party("warrior")
    raid._enter_locked(4)
    raid.enemies.clear()
    raid._spawn_boss_locked(clock[0])
    boss = next(e for e in raid.enemies.values() if e.boss)
    guard = units(raid, mc.FIRESWORN)[0]
    guard.x, guard.z = hero.x, hero.z = boss.x, boss.z
    before = hero.hp, boss.hp
    raid._kill_enemy_locked(guard.id)
    assert any(e["abilityId"] == "mc_eruption" for e in raid.ground_effects)
    clock[0] += 2.1
    raid._resolve_warnings_locked(clock[0])
    assert hero.hp < before[0] and boss.hp == before[1]


@pytest.mark.parametrize("number,kind", [(7, mc.PRIEST), (8, mc.RAGER)])
def test_boss_proximity_bonus_does_not_stack_and_is_reversible(number, kind, clock):
    raid, _ = party("warrior")
    raid._enter_locked(number)
    raid.enemies.clear()
    raid._spawn_boss_locked(clock[0])
    boss = next(e for e in raid.enemies.values() if e.boss)
    guard = units(raid, kind)[0]
    guard.x, guard.z = boss.x, boss.z - 10
    raid._tick_enemies_locked(clock[0], .05)
    base = guard.damage, guard.attack_interval
    guard.z = boss.z - 4
    raid._tick_enemies_locked(clock[0], .05)
    boosted = guard.damage, guard.attack_interval
    assert boosted[0] > base[0] and boosted[1] < base[1]
    raid._tick_enemies_locked(clock[0], .05)
    assert (guard.damage, guard.attack_interval) == boosted
    guard.z = boss.z - 10
    raid._tick_enemies_locked(clock[0], .05)
    assert (guard.damage, guard.attack_interval) == base


def test_priests_can_heal_each_other_unless_interrupted_or_separated(clock):
    raid, hero = party("warrior")
    raid._enter_locked(7)
    raid.enemies.clear()
    priest = raid._spawn_locked(mc.PRIEST, 0, 0, clock[0])
    ally = raid._spawn_locked(mc.PRIEST, 0, 3, clock[0])
    priest.alerted, priest.target_id = True, hero.id
    ally.hp -= 120
    before = ally.hp
    priest.special_attack_at = 0
    raid._tick_enemies_locked(clock[0], .05)
    assert priest.casting["abilityId"] == "mc_dark_mending"
    raid._stun_enemy_locked(hero, priest, "warrior_charge", 1, clock[0])
    clock[0] += 12
    raid._tick_enemies_locked(clock[0], .05)
    assert ally.hp == before and priest.casting["abilityId"] == "mc_dark_mending"
    ally.z = 12
    clock[0] += 4
    raid._tick_enemies_locked(clock[0], .05)
    assert ally.hp == before
    ally.z = 3
    clock[0] += 8
    raid._tick_enemies_locked(clock[0], .05)
    clock[0] += 4
    raid._tick_enemies_locked(clock[0], .05)
    assert ally.hp == before + 90


def test_sons_drain_nearby_mana_once_per_pulse(clock):
    raid, mage, hunter, priest = party("mage", "hunter", "priest")
    raid.enemies.clear()
    mage.x, mage.z = hunter.x, hunter.z = 0, 2
    priest.z = 12
    before = mage.resource, hunter.resource, priest.resource
    for _ in range(2):
        son = raid._spawn_locked(mc.SON, 0, 0, clock[0])
        son.alerted, son.target_id = True, hunter.id
    clock[0] += 3
    raid._tick_enemies_locked(clock[0], .05)
    assert mage.resource == pytest.approx(before[0] * .92)
    assert (hunter.resource, priest.resource) == before[1:]


def test_surger_charges_through_the_tank_towards_a_visible_ranged_target(clock):
    raid, tank, mage, rogue = party("warrior", "mage", "rogue")
    tank.z = 2
    mage.x, mage.z = 0, 10
    rogue.x, rogue.z, rogue.stealth_until = 0, 15, clock[0] + 8
    guard = raid._spawn_locked(mc.SURGER, 0, 0, clock[0])
    guard.target_id, guard.alerted = tank.id, True
    raid._start_enemy_cast_locked(guard, tank, "mc_surge", clock[0])
    assert guard.casting["targetId"] == mage.id
    mage.x = 5
    clock[0] += 2
    raid._resolve_warnings_locked(clock[0])
    assert tank.z == pytest.approx(6) and tank.hp < tank.stats["maxHealth"]
    assert guard.z == 10 and mage.hp == mage.stats["maxHealth"]


@pytest.mark.asyncio
async def test_dispelling_ignite_removes_the_pending_damage(clock):
    raid, hero = party("priest")
    hero.z = 2
    lord = raid._spawn_locked(mc.FIRELORD, 0, 0, clock[0])
    raid._start_enemy_cast_locked(lord, hero, "mc_ignite", clock[0])
    clock[0] += 1.5
    raid._resolve_warnings_locked(clock[0])
    remaining = hero.hp
    counter = raid._snapshot_locked(hero.id)["raid"]["counter"]
    assert counter["effect"] == "mc_ignite" and counter["kind"] == "dispel" and hero.dots
    await raid.handle_message(hero.id, dict(type="raid_counter", **counter))
    clock[0] += 2
    raid._tick_player_dots_locked(hero, clock[0])
    assert not hero.dots and not tactics.active(hero, "mc_ignite", clock[0])
    assert hero.hp == remaining


@pytest.mark.parametrize("kind,key", [
    (mc.GIANT, "mc_knockback"), (mc.SURGER, "mc_surge"),
    (mc.ANCIENT, "mc_stomp"), (mc.WALKER, "mc_fire_vulnerability"),
    (mc.FLAMEGUARD, "mc_melt_armor"), (mc.FIRELORD, "mc_ignite"),
    (mc.ELEMENTAL, "mc_lava_blast"), (mc.PROTECTOR, "mc_dominate_mind"),
    (mc.FLAMEWAKER, "mc_fist"),
])
def test_guard_effects_trigger_only_on_warning_impact(kind, key, clock):
    raid, hero = party("warrior")
    hero.z = 2
    guard = raid._spawn_locked(kind, 0, 0, clock[0])
    raid._start_enemy_cast_locked(guard, hero, key, clock[0])
    assert not hero.active_effects and hero.z == 2
    clock[0] += mc.GUARD_ATTACKS[key]["windup"] + .05
    raid._resolve_warnings_locked(clock[0])
    if kind in (mc.GIANT, mc.SURGER):
        assert hero.z == pytest.approx(6)
    else:
        assert tactics.active(hero, key, clock[0])
    if kind in (mc.ELEMENTAL, mc.FIRELORD):
        assert hero.dots[0]["abilityId"] == "mc_ignite"
    if kind in (mc.WALKER, mc.FLAMEGUARD):
        hero.stats["armor"] = 100
        # Fire Vulnerability only amplifies fire. Melt Armor affects both.
        amplified = (8, 8) if kind == mc.FLAMEGUARD else (9, 6)
        for elapsed, damage in ((1, amplified), (8, (6, 6))):
            for school, expected in zip(("fire", "physical"), damage):
                effect = dict(sourceId=guard.id, abilityId="auto_attack", damage=12, school=school)
                assert raid._warning_damage_locked(hero, effect, guard, 1, clock[0] + elapsed) == pytest.approx(expected)
