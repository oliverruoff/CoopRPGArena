"""Encounter behavior through the raid's real cast, hit, counter and death paths."""
import time

import pytest

from app import tactics
from app.molten_guards import FIRESWORN, RAGER, SON
from app.raid import RaidGame


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def encounter(number, *heroes):
    raid = RaidGame()
    for hero in heroes:
        raid._equip_bot_locked(raid.add_player_locked(), hero)
    raid._start_match_locked()
    raid._enter_locked(number)
    raid.enemies.clear()
    raid._spawn_boss_locked(time.monotonic())
    boss = raid._boss()
    party = list(raid.players.values())
    boss.alerted, boss.target_id = True, party[0].id
    for player in party:
        player.x, player.z = 0, boss.z - 6
        player.stats["critChance"] = 0
    return raid, boss, *party


def impact(raid, boss, key, clock):
    raid._start_enemy_cast_locked(boss, raid.players[boss.target_id], key, clock[0])
    clock[0] = boss.casting["endAt"] + .001
    raid._resolve_warnings_locked(clock[0])


async def counter(raid, actor, kind, target, key):
    action = raid._snapshot_locked(actor.id)["raid"]["counter"]
    assert (action["kind"], action["target"], action["effect"]) == (kind, target.id, key)
    await raid.handle_message(actor.id, dict(type="raid_counter", **action))


@pytest.mark.asyncio
async def test_lucifron_doubles_cost_only_for_cursed_heroes_and_rejects_stale_dispels(clock):
    raid, boss, mage, priest = encounter(1, "mage", "priest")
    priest.z = boss.z - 19
    cost = raid._ability_cost_locked(mage, raid.abilities["mage_fireball"])
    impact(raid, boss, "boss_lucifron_curse", clock)
    assert not tactics.active(priest, "boss_lucifron_curse", clock[0])
    visible = raid._snapshot_locked(mage.id)["players"][mage.id]["stats"]
    assert visible["resourceCostMultiplier"] == 2 * mage.stats["resourceCostMultiplier"]
    before = mage.resource
    raid._finish_cast_locked(mage, "mage_fireball", boss.id)
    assert before - mage.resource == pytest.approx(cost * 2)
    # An obsolete counter from a different target must neither cleanse nor spend cooldown.
    await raid.handle_message(priest.id, dict(type="raid_counter", kind="dispel",
                                             target=priest.id, effect="boss_lucifron_curse"))
    assert "mc_counter" not in priest.cooldowns
    await counter(raid, priest, "dispel", mage, "boss_lucifron_curse")
    assert raid._ability_cost_locked(mage, raid.abilities["mage_fireball"]) == cost


@pytest.mark.asyncio
async def test_lucifron_dispel_prioritizes_doom_during_curse_overlap(clock):
    raid, boss, mage = encounter(1, "mage")
    impact(raid, boss, "boss_lucifron_curse", clock)
    clock[0] += 4
    impact(raid, boss, "boss_doom", clock)
    await counter(raid, mage, "dispel", mage, "boss_doom")
    assert tactics.active(mage, "boss_lucifron_curse", clock[0])
    assert not mage.dots
    clock[0] += 11
    raid._resume_party_locked(10)
    assert raid._snapshot_locked(mage.id)["raid"]["counter"]["remaining"] == 4


def test_sulfuron_priests_stagger_from_pull_even_after_a_long_wait(clock):
    raid, boss, _ = encounter(7, "warrior")
    clock[0] += 45
    raid._tick_enemies_locked(clock[0], 0)
    times = [e.special_attack_at for e in raid.enemies.values() if e != boss]
    assert len(set(times)) == 4 and min(times) > clock[0]
    clock[0] += 1
    raid._tick_enemies_locked(clock[0], 0)
    assert [e.special_attack_at for e in raid.enemies.values() if e != boss] == times


@pytest.mark.asyncio
async def test_impending_doom_deals_one_delayed_hit_unless_dispelled(clock):
    raid, boss, saved, exposed = encounter(1, "priest", "mage")
    impact(raid, boss, "boss_doom", clock)
    assert saved.dots and exposed.dots
    await counter(raid, saved, "dispel", saved, "boss_doom")
    for elapsed in (4.99, 5.01, 5.4, 6):
        for player in (saved, exposed):
            raid._tick_player_dots_locked(player, clock[0] + elapsed)
        assert saved.hp == saved.stats["maxHealth"]
        if elapsed < 5:
            assert exposed.hp == exposed.stats["maxHealth"]
    hits = [e for e in raid.events if e["type"] == "damage" and e["abilityId"] == "boss_doom"
            and e["amount"] > 0]
    assert [hit["targetId"] for hit in hits] == [exposed.id]
    assert exposed.hp < exposed.stats["maxHealth"] and not exposed.dots


@pytest.mark.asyncio
async def test_only_hunter_can_reverse_magmadar_frenzy(clock):
    raid, boss, tank, hunter = encounter(2, "warrior", "hunter")
    initial = boss.attack_interval, boss.move_speed
    boss.hp *= .49
    raid._tick_enemies_locked(clock[0], 0)
    assert raid._counter(tank, clock[0]) is None
    await counter(raid, hunter, "tranquilize", boss, "mc_frenzy")
    raid._tick_enemies_locked(clock[0], 0)
    assert (boss.attack_interval, boss.move_speed) == pytest.approx(initial)
    assert raid._counter(hunter, clock[0]) is None


def test_panic_interrupts_cast_and_forces_retreat_until_it_expires(clock):
    raid, boss, mage = encounter(2, "mage")
    mage.target_id = boss.id
    raid._start_enemy_cast_locked(boss, mage, "boss_panic", clock[0])
    clock[0] = boss.casting["endAt"] - .5
    raid._cast_ability_locked(mage, 1)
    assert mage.casting
    clock[0] += .51
    raid._resolve_warnings_locked(clock[0])
    assert mage.casting is None
    assert raid._player_dict(mage, clock[0])["feared"]
    mage.input = {"up": True}
    start = mage.z
    raid._tick_players_locked(clock[0], .1)
    assert mage.z < start
    clock[0] += 2
    raid._tick_players_locked(clock[0], .1)
    assert not raid._player_dict(mage, clock[0])["feared"]
    assert mage.z > start


def test_lava_bomb_marks_the_nearest_visible_ally_and_preserves_aggro(clock):
    raid, boss, tank, far, close = encounter(2, "warrior", "priest", "paladin")
    far.z, close.z = boss.z - 12, boss.z - 4
    raid._start_enemy_cast_locked(boss, tank, "boss_lava_bomb", clock[0])
    assert boss.target_id == tank.id and boss.casting["targetId"] == close.id
    assert [warning["z"] for warning in raid.ground_effects] == [close.z, close.z]


@pytest.mark.asyncio
async def test_gehennas_reduces_direct_and_periodic_healing_received_by_three_quarters(clock):
    raid, boss, tank, priest = encounter(3, "warrior", "priest")
    tank.hp = 5
    impact(raid, boss, "boss_gehennas_curse", clock)
    raid._finish_cast_locked(priest, "priest_heal", tank.id)
    reduced = tank.hp - 5
    tank.hots.append(dict(abilityId="priest_renew", sourceId=priest.id, amount=20,
                          nextTick=clock[0], endAt=clock[0] + 5, tickInterval=1))
    raid._tick_hots_locked(tank, clock[0])
    assert tank.hp == pytest.approx(5 + reduced + 5)
    priest.ally_target_id = tank.id
    await counter(raid, priest, "dispel", tank, "boss_gehennas_curse")
    assert tactics.active(priest, "boss_gehennas_curse", clock[0])
    clock[0] += 3
    before = tank.hp
    raid._finish_cast_locked(priest, "priest_heal", tank.id)
    raid._tick_hots_locked(tank, clock[0])
    assert tank.hp - before == pytest.approx(reduced * 4 + 20)


@pytest.mark.asyncio
async def test_banished_firesworn_is_protected_until_release_and_survivors_outlast_garr(clock):
    raid, boss, warlock = encounter(4, "warlock")
    guard = next(e for e in raid.enemies.values() if e.type == FIRESWORN)
    warlock.target_id = guard.id
    interval = boss.attack_interval
    await counter(raid, warlock, "banish", guard, "mc_banish")
    raid._damage_enemy_locked(warlock, guard, 100000, "fire", 1)
    assert guard.hp == guard.max_health and guard.stun_until > clock[0]
    clock[0] += 8.1
    raid._damage_enemy_locked(warlock, guard, 100000, "fire", 1)
    assert guard.id not in raid.enemies and boss.attack_interval < interval
    raid._damage_enemy_locked(warlock, boss, 100000, "fire", 1)
    assert raid.stage == "boss" and [e.type for e in raid.enemies.values()] == [FIRESWORN] * 7


def test_garr_strips_shields_in_the_ring_but_spares_the_eye(clock):
    raid, boss, exposed, safe = encounter(4, "mage", "mage")
    safe.z = boss.z - 2
    for player in (safe, exposed):
        player.shield, player.shield_until = 300, clock[0] + 12
        tactics.grant_frost_shield(raid, player, 200, 10, clock[0], False)
    impact(raid, boss, "boss_antimagic", clock)
    assert tactics.shield_snapshot(exposed, clock[0])["shield"] == 0
    assert tactics.shield_snapshot(safe, clock[0])["shield"] == 500


@pytest.mark.asyncio
async def test_ignite_mana_spares_focus_and_stops_immediately_on_dispel(clock):
    raid, boss, mage, hunter = encounter(5, "mage", "hunter")
    before = mage.resource
    impact(raid, boss, "boss_ignite_mana", clock)
    assert not hunter.dots and mage.resource == before
    clock[0] += 2.01
    raid._tick_player_dots_locked(mage, clock[0])
    assert mage.resource == pytest.approx(before * .93)
    await counter(raid, hunter, "dispel", mage, "boss_ignite_mana")
    remaining = mage.hp, mage.resource
    raid._tick_player_dots_locked(mage, clock[0] + 2.01)
    assert (mage.hp, mage.resource) == remaining


@pytest.mark.parametrize("number,key,delays", [
    (2, "boss_lava_bomb", [0, 1.65]),
    (3, "boss_rain_of_fire", [0, 1.65]),
    (5, "boss_inferno", [0, 1.15, 2.30]),
])
def test_pools_hit_once_per_pulse_even_when_overlapping(number, key, delays, clock):
    raid, boss, exposed, escapes = encounter(number, "mage", "warrior")
    for p in (exposed, escapes):
        p.hp = p.stats["maxHealth"] = 5000
    raid._start_enemy_cast_locked(boss, exposed, key, clock[0])
    for i, delay in enumerate(delays):
        now = boss.casting["endAt"] + delay + .001
        raid._resolve_warnings_locked(now)
        hits = [e["targetId"] for e in raid.events if e["type"] == "damage" and e["abilityId"] == key]
        assert hits.count(exposed.id) == i + 1 and hits.count(escapes.id) == 1
        escapes.z = boss.z - 12
    assert not raid.ground_effects


def test_shazzrah_blink_arrives_at_the_locked_position_and_drops_all_threat(clock):
    raid, boss, tank, ranged = encounter(6, "warrior", "hunter")
    boss.threat = {tank.id: 150, ranged.id: 40}
    ranged.z = boss.z - 11
    destination = ranged.x, ranged.z
    raid._start_enemy_cast_locked(boss, tank, "boss_blink", clock[0])
    ranged.x += 5
    assert boss.target_id == tank.id and boss.threat
    raid._resolve_warnings_locked(boss.casting["endAt"] + .01)
    assert (boss.x, boss.z) == destination and not boss.threat and boss.target_id is None
    assert ranged.hp == ranged.stats["maxHealth"]


@pytest.mark.asyncio
async def test_shazzrah_curse_and_dampen_magic_are_separate_dispels(clock):
    raid, boss, mage, priest = encounter(6, "mage", "priest")
    priest.z = boss.z - 19
    impact(raid, boss, "boss_shazzrah_curse", clock)
    bolt = dict(abilityId="enemy_bolt", sourceId=boss.id, damage=10, school="arcane")
    doubled = raid._warning_damage_locked(mage, bolt, boss, 1, clock[0])
    await counter(raid, priest, "dispel", mage, "boss_shazzrah_curse")
    assert doubled == pytest.approx(2 * raid._warning_damage_locked(mage, bolt, boss, 1, clock[0]))
    raid._damage_enemy_locked(mage, boss, 50, "fire", 1)
    dampened = boss.max_health - boss.hp
    await counter(raid, mage, "purge", boss, "mc_dampen")
    before = boss.hp
    raid._damage_enemy_locked(mage, boss, 50, "fire", 1)
    assert before - boss.hp == pytest.approx(2 * dampened)


def test_sulfuron_shout_weakens_only_physical_attacks(clock):
    raid, boss, hunter = encounter(7, "hunter")

    def hit(school):
        before = boss.hp
        raid._damage_enemy_locked(hunter, boss, 50, school, 1)
        return before - boss.hp

    physical, fire = hit("physical"), hit("fire")
    impact(raid, boss, "boss_demoralizing_shout", clock)
    assert hit("physical") == pytest.approx(.75 * physical)
    assert hit("fire") == pytest.approx(fire)


def test_magma_splash_armor_loss_caps_and_expires_without_altering_base_stats(clock):
    raid, boss, tank = encounter(8, "warrior")
    tank.stats["armor"] = 100
    melee = dict(abilityId="enemy_swing", school="physical", damage=10, sourceId=boss.id)
    for stacks in range(7):
        taken = raid._warning_damage_locked(tank, melee, boss, 1, clock[0])
        assert taken == pytest.approx(10 / (2 - .18 * min(5, stacks)))
        clock[0] += 1
    assert tank.stats["armor"] == 100
    clock[0] += 8
    assert raid._warning_damage_locked(tank, melee, boss, 1, clock[0]) == pytest.approx(5)


def test_dodging_magma_splash_restores_armor_even_for_an_already_applied_burn(clock):
    raid, boss, stayed, moved = encounter(8, "warrior", "paladin")
    for hero in (stayed, moved):
        hero.stats["armor"] = 100
        hero.z = boss.z - 3
        raid._splash_locked(hero, boss, clock[0])
        raid._dot_locked(hero, boss, "mc_heat", 20, "fire", 3, 6.1, clock[0])
    raid._start_enemy_cast_locked(boss, stayed, "boss_magma_splash", clock[0])
    moved.z = boss.z - 6
    clock[0] += 2
    raid._resolve_warnings_locked(clock[0])
    assert raid._player_dict(stayed, clock[0])["stats"]["armor"] == pytest.approx(64)
    assert raid._player_dict(moved, clock[0])["stats"]["armor"] == 100
    for hero, expected in ((stayed, 20 / 1.64), (moved, 10)):
        before = hero.hp
        raid._tick_player_dots_locked(hero, clock[0] + 1)
        assert before - hero.hp == pytest.approx(expected)


def test_golemagg_enrages_once_at_ten_percent_and_ragers_die_only_with_him(clock):
    raid, boss, warrior = encounter(8, "warrior")
    ragers = [e for e in raid.enemies.values() if e.type == RAGER]
    assert len(ragers) == 2
    for rager in ragers:
        raid._damage_enemy_locked(warrior, rager, 100000, "physical", 1)
        assert rager.id in raid.enemies and rager.hp == rager.max_health
    interval = boss.attack_interval
    boss.hp = .11 * boss.max_health
    raid._tick_enemies_locked(clock[0], 0)
    assert boss.phase == 2 and boss.attack_interval == interval
    assert "boss_earthquake" not in raid.bosses[boss.type]["rotation"]
    boss.hp = .10 * boss.max_health
    for _ in range(2):
        raid._tick_enemies_locked(clock[0], 0)
    assert boss.phase == 3 and boss.attack_interval == pytest.approx(interval * .55)
    assert boss.casting["abilityId"] == "boss_earthquake"
    raid._damage_enemy_locked(warrior, boss, 100000, "physical", 1)
    assert not raid.enemies and raid.stage == "gate"
    raid._enter_locked(8, retry=True)
    raid.enemies.clear()
    raid._spawn_boss_locked(clock[0])
    assert "boss_earthquake" not in raid.bosses[boss.type]["rotation"]


def test_executus_reflects_one_area_spell_then_surrenders_on_the_eighth_guard(clock):
    raid, boss, mage = encounter(9, "mage")
    guards = [e for e in raid.enemies.values() if not e.boss]
    assert len(guards) == 8
    impact(raid, boss, "boss_reflection", clock)
    for guard in guards:
        raid._damage_enemy_locked(mage, guard, 60, "fire", 1)
        assert guard.hp == guard.max_health
    assert len(mage.dots) == 1 and mage.dots[0]["abilityId"] == "mc_reflected"
    clock[0] += .6
    raid._tick_player_dots_locked(mage, clock[0])
    assert mage.hp < mage.stats["maxHealth"]
    clock[0] += 4
    raid._damage_enemy_locked(mage, boss, 100000, "physical", 1)
    assert boss.hp == boss.max_health
    mage.target_id = boss.id
    for guard in guards:
        assert raid.stage == "boss" and boss.id in raid.enemies
        raid._damage_enemy_locked(mage, guard, 100000, "fire", 1)
    assert raid.stage == "gate" and not raid.enemies and not mage.target_id
    assert any(e.get("status") == "surrendered" for e in raid.events)


def test_executus_teleports_one_ally_and_leaves_an_escape_window(clock):
    raid, boss, tank, ally = encounter(9, "warrior", "priest")
    raid._start_enemy_cast_locked(boss, tank, "boss_teleport", clock[0])
    assert (ally.x, ally.z) == (0, 0) and tank.z == boss.z - 6
    warning, = raid.ground_effects
    assert (warning["x"], warning["z"]) == (0, 0)
    ally.x = warning["radius"] + .5
    raid._resolve_warnings_locked(warning["impactAt"] + .01)
    assert ally.hp == ally.stats["maxHealth"]


def test_executus_uses_threat_generated_on_his_guards(clock):
    raid, boss, hero, healer = encounter(9, "warrior", "priest")
    boss.threat[healer.id] = 15
    guard = next(e for e in raid.enemies.values() if e is not boss)
    raid._damage_enemy_locked(hero, guard, 40, "physical", 1.5)
    assert boss.hp == boss.max_health
    assert boss.threat[hero.id] == guard.threat[hero.id]
    assert raid._enemy_target_locked(boss, clock[0]) is hero


def test_ragnaros_submerges_even_after_a_lethal_crit_and_cancels_the_blast(clock):
    raid, boss, hunter = encounter(10, "hunter")
    hunter.target_id = boss.id
    hunter.stats["critChance"] = 1
    raid._start_enemy_cast_locked(boss, hunter, "boss_magma_blast", clock[0])
    raid._damage_enemy_locked(hunter, boss, 100000, "physical", 1)
    raid._tick_enemies_locked(clock[0], 0)
    assert not hunter.target_id and not raid.ground_effects
    assert [e.type for e in raid.enemies.values()] == [SON] * 8
    raid._damage_enemy_locked(hunter, boss, 100000, "physical", 1)
    assert boss.hp == boss.max_health * .5
    level = hunter.level
    for son in list(raid.enemies.values()):
        raid._damage_enemy_locked(hunter, son, 100000, "physical", 1)
    assert raid._boss() is boss and boss.phase == 3 and not boss.threat
    assert hunter.level == level and raid.stage == "boss"


def test_wrath_drops_only_the_nearby_tanks_threat(clock):
    raid, boss, tank, backup = encounter(10, "warrior", "paladin")
    backup.z = boss.z - 9
    boss.threat = {tank.id: 100, backup.id: 80}
    before = tank.z
    impact(raid, boss, "boss_wrath", clock)
    assert tank.z < before and boss.threat == {backup.id: 80}
    assert raid._enemy_target_locked(boss, clock[0]) is backup
    assert backup.hp == backup.stats["maxHealth"]


def test_hand_of_ragnaros_allows_a_safe_gap_when_spread(clock):
    raid, boss, left, right = encounter(10, "mage", "priest")
    left.x, right.x = -5, 5
    raid._start_enemy_cast_locked(boss, left, "boss_hand", clock[0])
    assert sorted((e["x"], e["radius"]) for e in raid.ground_effects) == [(-5, 4), (5, 4)]
    left.x = 0
    right.x = -4
    raid._resolve_warnings_locked(boss.casting["endAt"] + .01)
    assert left.hp == left.stats["maxHealth"] and right.hp < right.stats["maxHealth"]
