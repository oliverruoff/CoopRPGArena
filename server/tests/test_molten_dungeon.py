"""Exercise the actual production raid controller, including non-linear clears."""
import math
import random
import time

import pytest

from app.molten import MoltenCore
from app.molten_guards import COMPANIONS, GIANT, HOUND, IMP, SON
from app.molten_population import FLOORS, HALLS, PACK, START, STATIONS, position
from app.raid_data import CHAMBERS
from app.raid_seals import SEALS
from simulate_molten import run


@pytest.fixture
def raid(monkeypatch):
    stamp = [1000.]
    monkeypatch.setattr(time, "monotonic", lambda: stamp[0])
    game = MoltenCore()
    hero = game.add_player_locked()
    game._equip_bot_locked(hero, "hunter")
    game._start_match_locked()
    return game, hero, stamp


def test_initial_raid_residents_and_map(raid):
    game, hero, clock = raid
    assert position(hero) == START
    snapshot = game._snapshot_locked(hero.id)
    assert snapshot["moltenFloors"] == FLOORS
    assert "moltenFloors" not in game._snapshot_locked(hero.id, include_static=False)
    assert len(game.sentries) == 206
    dungeon = snapshot["raid"]["dungeon"]
    assert dungeon["locked"] == [9, 10] and set(dungeon["bosses"]) == set(HALLS)
    assert "goal" not in dungeon
    assert "goal" not in game._snapshot_locked(hero.id, include_static=False)["raid"]["dungeon"]
    ids = {e.id for e in game.sentries.values()}
    for n, actors in game.residents.items():
        expected = CHAMBERS[n-1].boss
        guards = () if n == 10 else COMPANIONS[expected]
        assert tuple(u.type for u in actors) == (expected, *guards)
        for actor in actors:
            assert actor.id not in ids
            ids.add(actor.id)
    for i in range(10):
        clock[0] += .25
        game._tick_enemies_locked(clock[0], .25)
    moved = game._snapshot_locked(hero.id)["raid"]["dungeon"]["bosses"]
    assert {n for n in moved if moved[n] != dungeon["bosses"][n]} == {5, 6}
    assert not any(e.alerted for e in game.enemies.values())


@pytest.mark.parametrize("role", ("damage", "tank"))
def test_two_giants_force_a_paladin_to_use_a_shield_or_get_help(role):
    game = MoltenCore()
    hero = game.add_player_locked()
    hero.bot_role = role
    game._equip_bot_locked(hero, "paladin")
    game._start_match_locked()
    giants = [e for e in game.enemies.values() if e.type == GIANT][:2]
    assert len(giants) == 2
    hero.x, hero.z = position(giants[0])
    for enemy in giants:
        enemy.x, enemy.z = hero.x, hero.z + 1
    # Two linked melee enemies attacking the same target, without healing.
    # Basic strikes follow their target. A half-step cannot dodge them.
    for cycle in range(2):
        now = time.monotonic() + 2.8 * cycle
        for enemy in giants:
            game._start_enemy_cast_locked(enemy, hero, "enemy_swing", now)
        hero.x += 1.4 if cycle == 0 else -1.4
        game._resolve_warnings_locked(now + 1)
        for enemy in giants:
            enemy.casting = None
            if not hero.dead:
                game._enemy_auto_attack_locked(enemy, hero, now + 1.8)
    if role == "tank":
        assert hero.stats["maxHealth"] * .5 < hero.hp < hero.stats["maxHealth"] * .7
    else:
        assert hero.dead


@pytest.mark.asyncio
async def test_trio_needs_to_leave_geddons_inferno():
    # Identical party, abilities, pull and RNG. Only the leader's evasion
    # changes. The tank and healer bots remain on their usual rotations.
    state = random.getstate()
    try:
        assert await run(43, 0, 3, "trio", room=5)
        assert not await run(43, 0, 3, "trio", no_dodge=True, room=5)
    finally:
        random.setstate(state)


def approach(game, hero, n, now):
    hero.x, hero.z = position(game.residents[n][0])
    game._scout(now)
    assert game.wave["number"] == n
    assert game._boss() is game.residents[n][0]


def hit(game, hero, victim):
    game._damage_enemy_locked(hero, victim, 10**8, "physical", 1, "auto_attack")


def test_last_son_releases_mana_once_without_refilling_other_resources(raid):
    game, hunter, clock = raid
    casters = [game.add_player_locked(bot=True) for _ in range(2)]
    for caster in casters:
        game._equip_bot_locked(caster, "druid")
        caster.was_active, caster.spectator = True, False
    game.sealed, game.cleared = set(SEALS), set(range(1, 10))
    approach(game, hunter, 10, clock[0])
    hit(game, hunter, game._boss())
    game._tick_enemies_locked(clock[0], 0)
    sons = [e for e in game.enemies.values() if e.type == SON]
    hunter.resource = casters[0].resource = 0
    casters[1].resource = casters[1].stats["maxResource"] / 2
    for son in sons[:-1]:
        hit(game, hunter, son)
    assert casters[0].resource == 0
    hit(game, hunter, sons[-1])
    assert game._boss().phase == 3 and hunter.resource == 0
    assert casters[0].resource == .75 * casters[0].stats["maxResource"]
    assert casters[1].resource == casters[1].stats["maxResource"]


@pytest.mark.asyncio
@pytest.mark.parametrize("order", [range(1, 11), (4, 2, 8, 3, 5, 7, 6, 1, 9, 10)])
async def test_progress_runes_surrender_and_submerge(raid, order):
    game, hero, clock = raid
    for rank, n in enumerate(order, 1):
        approach(game, hero, n, clock[0])
        assert game.wave["rank"] == rank
        group = game.residents[n]
        if n == 10:
            boss = game._boss()
            hit(game, hero, boss)
            game._tick_enemies_locked(clock[0], 0)
            assert game._submerged is boss and not game._boss()
            sons = [e for e in game.enemies.values() if e.type == SON]
            assert len(sons) == len(STATIONS[SON]) == 8
            for unit in sons:
                hit(game, hero, unit)
            assert game._boss() is boss and boss.phase == 3
        if n == 9:
            hit(game, hero, group[0])
            assert game._boss() is group[0]
        for actor in group:
            if actor.id in game.enemies:
                hit(game, hero, actor)
        assert n not in game.residents and game.cleared == set(order[:rank])
        assert hero.legacy.run.waves == rank
        assert not hero.legacy.run.offers and hero.legacy.run.equipped is None
        view = game._snapshot_locked(hero.id)["raid"]
        assert view["dungeon"]["defeated"] == sorted(order[:rank])
        assert set(view["dungeon"]["bosses"]) == set(order[rank:])
        if n == 10:
            break
        assert game.stage == "gate"
        await game.handle_message(hero.id, {"type": "raid_advance"})
        assert game.stage == "gate"
        if n in SEALS:
            hero.x, hero.z = START
            await game.handle_message(hero.id, {"type": "raid_quench", "room": n})
            assert not game.ritual.channeler
            hero.x, hero.z = game.ritual.site
            game._tick_players_locked(clock[0], 0)
            assert game.ritual.channeler == hero.id
            hero.x += 1
            game._tick_players_locked(clock[0], 0)
            assert not game.ritual.channeler
            hero.x, hero.z = game.ritual.site
            await game.handle_message(hero.id, {"type": "raid_quench", "room": n})
        before = position(hero)
        clock[0] += 2.2
        game._tick_players_locked(clock[0], 0)
        assert position(hero) == pytest.approx(before)
        assert game.sealed == set(order[:rank]).intersection(SEALS)
        assert game._locked() == ([9, 10] if rank < 8 else [10] if rank == 8 else [])
    assert game.stage == game.match_state == "victory"
    assert game._snapshot_locked(hero.id)["raid"]["seals"] == {"count": 7, "total": 7}


@pytest.mark.parametrize("room", [9, 10])
def test_visit_locked_arena_cannot_start_the_fight(raid, room):
    game, hero, clock = raid
    hero.x, hero.z = HALLS[room]["center"]
    game._scout(clock[0])
    leader = game.residents[room][0]
    assert leader.id not in game.enemies
    snapshot = game._snapshot_locked(hero.id)
    assert snapshot["enemies"][leader.id]["distant"]
    assert "Locked" in snapshot["raid"]["objective"]


def test_heat_uses_armor_and_spacing_instead_of_role_or_loadout(raid):
    game, hero, clock = raid
    approach(game, hero, 1, clock[0])
    boss = game._boss()
    boss.target_id = hero.id
    game._tick_heat(boss, clock[0])
    assert not hero.dots
    hero.bot_role = "damage"
    hero.stats["armor"] = 0
    game._tick_heat(boss, clock[0]+6)
    baseline = hero.dots[0]["amount"]
    assert baseline == pytest.approx(20 * 1.15)
    before = hero.hp
    game._tick_player_dots_locked(hero, clock[0]+9)
    assert before - hero.hp == pytest.approx(baseline)
    hero.bot_role = "tank"
    hero.ability_slots["warrior_taunting_blow"] = 7
    game._tick_heat(boss, clock[0]+13)
    assert len(hero.dots) == 1 and hero.dots[0]["amount"] == baseline
    before = hero.hp
    game._tick_player_dots_locked(hero, clock[0]+16)
    assert before - hero.hp == pytest.approx(baseline)
    hero.stats["armor"] = 100
    before = hero.hp
    game._tick_player_dots_locked(hero, clock[0]+19)
    assert before - hero.hp == pytest.approx(baseline / 2)

    ally = game.add_player_locked(bot=True)
    game._equip_bot_locked(ally, "warrior")
    ally.was_active, ally.spectator = True, False
    ally.x, ally.z = hero.x+7, hero.z
    boss.target_id = ally.id
    game._tick_heat(boss, clock[0]+20)
    assert hero.dots[0]["amount"] == pytest.approx(baseline + 8 * 1.15)
    assert ally.dots[0]["amount"] == baseline
    ally.x = hero.x + 8
    game._tick_heat(boss, clock[0]+27)
    assert hero.dots[0]["amount"] == baseline


def test_teleport_and_warning_both_land_in_the_real_fire_pit(raid):
    game, hero, clock = raid
    game.sealed, game.cleared = set(SEALS), set(range(1, 9))
    approach(game, hero, 9, clock[0])
    hero.x += 9
    game._start_enemy_cast_locked(game._boss(), hero, "boss_teleport", clock[0])
    effect = game.ground_effects[-1]
    assert position(hero) == (effect["x"], effect["z"]) == tuple(HALLS[9]["center"])


@pytest.mark.parametrize("kind", [HOUND, IMP])
def test_rekindle_keeps_neighbouring_packs_separate(raid, kind):
    game, hero, clock = raid
    first = next(i for i, u in game.sentries.items() if u.type == kind)
    pack = PACK[first]
    hero.x, hero.z = position(game.sentries[first])
    game._scout(clock[0])
    hit(game, hero, game.sentries[first])
    assert set(game.rekindle) == {pack}
    clock[0] += 11
    game._revive_families(clock[0])
    assert game.sentries[first].hp == pytest.approx(game.sentries[first].max_health*.45)
    for i in pack:
        hit(game, hero, game.sentries[i])
    assert not game.rekindle
    assert all(i in game.defeated for i in pack)
    assert any(e.type == kind for e in game.sentries.values())


def test_retry_retains_world_progress_and_restarts_only_the_failed_formation(raid):
    game, hero, clock = raid
    sentry = next(iter(game.enemies.values()))
    post = game.posts[sentry.id]
    hit(game, hero, sentry)
    approach(game, hero, 1, clock[0])
    for unit in game.residents[1]:
        hit(game, hero, unit)
    clock[0] += 3
    game._tick_players_locked(clock[0], 0)
    approach(game, hero, 2, clock[0])
    old = game.residents.copy()
    game._enter_locked(2, retry=True)
    assert 1 not in game.residents and game.cleared == {1}
    assert post not in game.sentries
    assert game.residents[2] is not old[2] and game.residents[3] is old[3]
    assert math.dist(position(hero), game.checkpoint) < .1
    assert hero.hp == hero.stats["maxHealth"]
