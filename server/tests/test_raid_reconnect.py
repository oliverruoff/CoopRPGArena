"""Paused raid warnings and companion pulls on room entry."""
import time

import pytest

from app import dark_classes
from app.game import Game
from app.raid import RaidGame
from app.spire import SpireGame


@pytest.fixture
def clock(monkeypatch):
    now = [100.]
    monkeypatch.setattr(time, "monotonic", lambda: now[0])
    return now


def party(mode, *, ally=False, warlock=False):
    game = mode()
    hero = game.add_player_locked()
    game._equip_bot_locked(hero, "warrior")
    if ally:
        game._equip_bot_locked(game.add_player_locked(), "priest")
    if warlock:
        bot = game.add_player_locked(bot=True)
        bot.bot_role = "damage"
        game._equip_bot_locked(bot, "warlock")
    game._start_match_locked()
    return game, hero


@pytest.mark.parametrize("mode", [RaidGame, SpireGame])
def test_companions_occupy_separate_ranks_before_pull_and_wait_at_gate(mode, clock):
    game = mode()
    hero = game.add_player_locked()
    game._equip_bot_locked(hero, "hunter")
    for role, hero_class in (("tank", "warrior"), ("damage", "mage"), ("healer", "priest")):
        bot = game.add_player_locked(bot=True)
        bot.bot_role = role
        game._equip_bot_locked(bot, hero_class)
    game._start_match_locked()
    tank, mage, priest = [p for p in game.players.values() if p.is_bot]
    for _ in range(60):
        clock[0] += .05
        game._tick_players_locked(clock[0], .05)
        game._tick_enemies_locked(clock[0], .05)
    assert not any(e.alerted for e in game.enemies.values())
    assert hero.z > tank.z > mage.z > priest.z
    assert abs(tank.x - mage.x) > 2.2
    game.stage = "gate"
    game._tick_players_locked(clock[0], .05)
    assert not any(p.direction for p in (tank, mage, priest))


@pytest.mark.asyncio
@pytest.mark.parametrize("mode,attack", [(RaidGame, "boss_cyan_heart"), (SpireGame, "boss_spire_moon")])
async def test_last_human_rejoins_with_original_warning_time_and_attack_cadence(mode, attack, clock):
    game, hero = party(mode)
    await game.debug_action("raid_room", dict(room=len(game.rooms), stage="boss"))
    boss, = game.enemies.values()
    hero.z = 5
    boss.target_id, boss.alerted = hero.id, True
    game._start_enemy_cast_locked(boss, hero, attack, clock[0])
    basic, special = boss.attack_at, boss.special_attack_at
    clock[0] += 1
    await game.remove_player(hero.id)
    clock[0] += 6
    assert (await game.add_player()).spectator
    await game.tick()
    assert await game.add_player(hero.rejoin_ticket) is hero
    snap = game._snapshot_locked(hero.id)
    warning, = snap["groundEffects"]
    assert warning["lethal"] and warning["remaining"] == snap["enemies"][boss.id]["casting"]["remaining"] == 3
    assert (boss.attack_at, boss.special_attack_at) == (basic + 6, special + 6)
    await game.tick()
    assert not hero.dead and game.match_state == "running"
    clock[0] += 3
    await game.tick()
    assert hero.dead and game.match_state == "defeat"


@pytest.mark.asyncio
async def test_only_the_empty_interval_pauses_both_parts_of_sun_divide(clock):
    game, hero = party(SpireGame, ally=True)
    ally = next(p for p in game.players.values() if p != hero)
    await game.debug_action("raid_room", dict(room=10, stage="boss"))
    boss, = game.enemies.values()
    game._start_enemy_cast_locked(boss, hero, "boss_spire_zenith", clock[0])
    await game.remove_player(hero.id)
    clock[0] += 2
    await game.tick()
    assert [w["remaining"] for w in game._snapshot_locked()["groundEffects"]] == [2, 3.2]
    await game.remove_player(ally.id)
    clock[0] += 8
    await game.add_player(hero.reconnect_token)
    clock[0] += 1
    await game.add_player(ally.reconnect_token)
    assert [w["remaining"] for w in game._snapshot_locked()["groundEffects"]] == [1, 2.2]


@pytest.mark.asyncio
async def test_rejoin_preserves_the_front_of_a_travelling_wave(clock):
    game, hero = party(RaidGame)
    await game.debug_action("raid_room", dict(room=3, stage="boss"))
    boss, = game.enemies.values()
    game._start_enemy_cast_locked(boss, hero, "boss_sluice_jet", clock[0])
    warning, = game.ground_effects
    clock[0] = warning["impactAt"] + .3
    game._resolve_warnings_locked(clock[0])
    assert warning["_front"] == pytest.approx(.2)
    await game.remove_player(hero.id)
    clock[0] += 10
    await game.add_player(hero.reconnect_token)
    clock[0] += .3
    game._resolve_warnings_locked(clock[0])
    assert warning["_front"] == pytest.approx(.4)
    assert not hero.damage_taken


@pytest.mark.asyncio
async def test_bot_cannot_finish_a_seal_while_the_only_human_is_absent(clock):
    game, hero = party(SpireGame, warlock=True)
    await game.debug_action("raid_room", dict(room=3, stage="gate"))
    await game.handle_message(hero.id, dict(type="raid_quench", room=3))
    clock[0] += 1
    await game.remove_player(hero.id)
    clock[0] += 5
    await game.tick()
    await game.add_player(hero.reconnect_token)
    await game.tick()
    assert game.ritual.locked and game._snapshot_locked()["raid"]["seals"]["progress"] == .5
    clock[0] += 1
    await game.tick()
    assert game.ritual.quenched


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", [RaidGame, SpireGame])
async def test_imp_waits_for_a_pull_on_room_entry_then_assists_automatically(mode, clock):
    game, hero = party(mode, warlock=True)
    bot = next(p for p in game.players.values() if p.is_bot)
    game._finish_cast_locked(bot, "warlock_summon_imp", bot.id)
    game._enter_locked(2)
    clock[0] += 3
    await game.tick()
    assert bot.bond.pet == "imp" and not bot.target_id and not hero.target_id
    assert not any(e.alerted or e.hp < e.max_health for e in game.enemies.values())
    target = min(game.enemies.values(), key=lambda e: game._distance(bot.bond.demon, e))
    target.alerted = True
    dark_classes.tick_demon(game, bot, clock[0], False)
    assert target.hp < target.max_health


@pytest.mark.parametrize("mode", [Game, SpireGame])
def test_imp_can_start_combat_with_a_selected_target_or_in_wave_mode(mode, clock):
    game, hero = party(mode, warlock=True)
    bot = next(p for p in game.players.values() if p.is_bot)
    game._finish_cast_locked(bot, "warlock_summon_imp", bot.id)
    target = next(iter(game.enemies.values()))
    target.x, target.z = bot.x, bot.z + 3
    if mode is SpireGame:
        bot.target_id = target.id
    dark_classes.tick_demon(game, bot, clock[0] + 3, False)
    assert target.hp < target.max_health
