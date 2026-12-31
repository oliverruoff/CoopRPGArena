"""Tank orders use the normal raid movement, detection and attack loop."""
import math
import time

import pytest

from app.naxx import NaxxGame
from app.raid import RaidGame
from app.spire import SpireGame


RAIDS = (RaidGame, SpireGame, NaxxGame)


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])

    def advance(game, ticks=1):
        for _ in range(ticks):
            now[0] += .05
            game._tick_players_locked(now[0], .05)
            game._tick_enemies_locked(now[0], .05)

    return advance


def party(mode, tank_class="warrior", *, coop=False, second_tank=False):
    game = mode()
    hero = game.add_player_locked()
    game._equip_bot_locked(hero, "warrior")
    if coop:
        game._equip_bot_locked(game.add_player_locked(), "paladin")
    roles = [("tank", tank_class), ("damage", "mage"), ("healer", "priest")]
    if second_tank:
        roles.append(("tank", "paladin"))
    for role, hero_class in roles:
        bot = game.add_player_locked(bot=True)
        bot.bot_role = role
        game._equip_bot_locked(bot, hero_class)
    game._start_match_locked()
    if isinstance(game, NaxxGame):
        game._preview_locked(1)
    return game, hero, *(p for p in game.players.values() if p.is_bot)


def order(game, hero):
    return game._snapshot_locked(hero.id, include_static=False)["raid"].get("pull")


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", RAIDS)
@pytest.mark.parametrize("tank_class", ["warrior", "paladin", "druid", "deathknight"])
async def test_tanks_start_the_pull_and_the_party_assists_after_contact(mode, tank_class, clock):
    game, hero, tank, mage, priest = party(mode, tank_class)
    target = list(game.enemies.values())[-1]
    await game.handle_message(hero.id, dict(type="select_target", targetId=target.id))
    clock(game, 50)
    assert not any(e.alerted for e in game.enemies.values())
    assert all(not bot.target_id and bot.z < hero.z for bot in (tank, mage, priest))
    assert order(game, hero) == dict(target=target.id, name=target.name, active=False)

    await game.handle_message(hero.id, dict(type="raid_pull", target=target.id))
    assert order(game, hero)["active"]
    before = game._distance(tank, target)
    clock(game)
    assert tank.target_id == target.id and game._distance(tank, target) < before
    assert not mage.target_id and not priest.target_id
    assert not any(e.alerted or e.threat for e in game.enemies.values())
    for _ in range(60):
        clock(game)
        if any(e.alerted for e in game.enemies.values()):
            break
    assert all(e.alerted and e.target_id == tank.id for e in game.enemies.values())
    assert order(game, hero) is None
    clock(game, 6)
    assert mage.target_id in game.enemies


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", RAIDS)
async def test_boss_order_defaults_to_boss_and_tank_can_attack_from_behind(mode, clock):
    game, hero, tank, *_ = party(mode)
    await game.debug_action("raid_room", {"room": len(game.rooms), "stage": "boss"})
    target = next(e for e in game.enemies.values() if e.boss)
    assert order(game, hero)["target"] == target.id
    # Isolate a rear approach. Vision cannot alert this boss, so a tank that
    # only walks forward without attacking would stall in melee range.
    game.enemies = {target.id: target}
    target.x, target.z, target.facing = 0, 0, 0
    hero.z, tank.x, tank.z = -20, 0, -17
    game.map_objects.clear()
    await game.handle_message(hero.id, dict(type="raid_pull", target=target.id))
    for _ in range(120):
        clock(game)
        if target.alerted:
            break
    assert target.alerted and target.target_id == tank.id
    assert target.hp < target.max_health
    assert order(game, hero) is None


@pytest.mark.asyncio
async def test_personal_selection_shared_order_and_no_carryover_to_next_pack(clock):
    game, hero, tank, *_ = party(RaidGame, coop=True)
    second = next(p for p in game.players.values() if p is not hero and not p.is_bot)
    first, other = list(game.enemies)[:2]
    hero.target_id, second.target_id = first, other
    common = game._broadcast_locked()
    for viewer in (hero, second):
        snapshot = game._personalize_locked(common.copy(), viewer.id, False)
        assert snapshot["raid"]["pull"]["target"] == viewer.target_id
    assert "pull" not in common["raid"]
    await game.handle_message(hero.id, dict(type="raid_pull", target=first))
    await game.handle_message(second.id, dict(type="raid_pull", target=other))
    assert order(game, second)["target"] == first
    clock(game)
    assert tank.target_id == first
    await game.debug_action("raid_clear", {})
    assert game.pack == 2 and not order(game, hero)["active"]
    await game.handle_message(hero.id, dict(type="raid_pull", target=first))
    assert not order(game, hero)["active"]


@pytest.mark.asyncio
async def test_all_tanks_approach_the_same_living_foe_and_ignore_passive_naxx_hazards(clock):
    game, hero, tank, mage, _, second = party(NaxxGame, second_tank=True)
    await game.debug_action("raid_room", {"room": 11})
    hazard = next(e for e in game.enemies.values() if e.type == "nx_16027")
    hero.target_id = hazard.id
    target = order(game, hero)["target"]
    assert target != hazard.id
    await game.handle_message(hero.id, dict(type="raid_pull", target=hazard.id))
    assert not order(game, hero)["active"]
    await game.handle_message(hero.id, dict(type="raid_pull", target=target))
    clock(game)
    assert tank.target_id == second.target_id == target
    assert tank.z > hero.z and second.z > hero.z and not mage.target_id


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [
    "dead", "spectator", "disconnected", "bot", "no_tank", "dead_tank", "gate", "defeat", "engaged",
])
async def test_pull_not_available_outside_live_unengaged_party(state):
    game, hero, tank, mage, _ = party(RaidGame)
    target = next(iter(game.enemies.values()))
    if state == "dead":
        hero.dead = True
    elif state == "spectator":
        hero.spectator = True
    elif state == "disconnected":
        hero.disconnected_at = time.monotonic()
    elif state == "bot":
        hero = mage
    elif state == "no_tank":
        tank.bot_role = "damage"
    elif state == "dead_tank":
        tank.dead = True
    elif state == "gate":
        game.stage = "gate"
    elif state == "defeat":
        game.match_state = "defeat"
    else:
        target.alerted = True
    assert order(game, hero) is None
    await game.handle_message(hero.id, dict(type="raid_pull", target=target.id))
    assert game._tank_pull is None


@pytest.mark.parametrize("mode", RAIDS)
def test_extended_pull_range_preserves_direction_and_safe_spawn(mode):
    game, hero, *_ = party(mode)
    foe = next(iter(game.enemies.values()))
    assert not any(game._enemy_can_see_locked(e, hero) for e in game.enemies.values())
    foe.x, foe.z, foe.facing = 0, 0, math.pi
    hero.x, hero.z = 0, -12.5
    assert game._enemy_can_see_locked(foe, hero)
    hero.z = -12.51
    assert not game._enemy_can_see_locked(foe, hero)
    hero.z = 1
    assert not game._enemy_can_see_locked(foe, hero)


def test_idle_companions_do_not_body_pull_but_humans_still_can(clock):
    game, hero, tank, *_ = party(SpireGame)
    foe = next(iter(game.enemies.values()))
    foe.facing = math.pi
    tank.x, tank.z = foe.x, foe.z - 1
    clock(game, 4)
    assert not foe.alerted
    hero.x, hero.z = foe.x, foe.z - 3
    clock(game)
    assert foe.alerted and foe.target_id == hero.id
    assert order(game, hero) is None


def test_without_tank_target_selection_still_starts_companions(clock):
    game, hero, tank, mage, _ = party(NaxxGame)
    tank.bot_role = "damage"
    hero.target_id = next(iter(game.enemies))
    assert order(game, hero) is None
    clock(game, 6)
    assert mage.target_id in game.enemies
