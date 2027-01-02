import time

import pytest

from app import bots
from app.game import Game
from app.pvp_game import PvPGame

pytestmark = pytest.mark.asyncio


async def recruit(game, human, hero, side):
    await game.handle_message(human.id, {"type": "add_training_bot", "classId": hero, "side": side})
    return list(game.players.values())[-1]


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_all_classes_beyond_human_limit_and_individual_removal(kind):
    game = kind()
    human = game.add_player_locked()
    human.class_id = "mage"
    if kind == PvPGame:
        game._equip_kit_locked(human)
    for side in (["ally", "enemy"] if kind == PvPGame else ["ally"]):
        for hero in game.classes:
            bot = await recruit(game, human, hero, side)
            assert bot.class_id == hero and bot.is_bot and bot.ready
            if kind == PvPGame:
                assert game._is_enemy_locked(human, bot) == (side == "enemy")
    count = len(game.players)
    for key in (human.id, bot.id):
        await game.handle_message(human.id, {"type": "remove_training_bot", "botId": key})
    assert len(game.players) == count - 1 and human.id in game.players and bot.id not in game.players
    human.ready = True
    assert game._all_ready_locked()
    game._start_match_locked()
    assert game.match_state == "running"
    if kind == PvPGame:
        game.gates_open_at = 0
    now = time.monotonic()
    for i in range(25):
        if kind == PvPGame:
            for fighter in game.players.values():
                game._tick_player_locked(fighter, now + i / 20, .05)
        else:
            game._tick_players_locked(now + i / 20, .05)
    await game.remove_player(human.id)
    if kind == Game:
        assert game.no_active_players_since is not None
        game.no_active_players_since -= 31
    else:
        human.disconnected_at -= 31
    await game.tick()
    assert game.match_state == "lobby" and not game.players


@pytest.mark.parametrize("kind,side", [(Game, "ally"), (PvPGame, "enemy"), (PvPGame, "ally")])
@pytest.mark.parametrize("self_heal", [True, False])
async def test_healer_prioritizes_the_most_injured_friendly_target(kind, side, self_heal):
    game = kind()
    human = game.add_player_locked()
    human.class_id = "mage"
    priest = await recruit(game, human, "priest", side)
    tank = await recruit(game, human, "warrior", side)
    if kind == PvPGame:
        game._equip_kit_locked(human)
        await recruit(game, human, "rogue", "enemy")
    human.ready = True
    game._start_match_locked()
    assert game.match_state == "running"
    if kind == PvPGame:
        game.gates_open_at = 0
        if side == "enemy":
            human.hp = 1  # Never assist the opposing team.
    else:
        game.map_objects.clear()
    hurt, other = (priest, tank) if self_heal else (tank, priest)
    hurt.hp *= .46
    other.hp *= .75
    before, untouched = hurt.hp, other.hp
    bots.drive(game, priest, time.monotonic(), kind == PvPGame)
    assert priest.casting["targetId"] == hurt.id and priest.casting["abilityId"] == "priest_heal"
    if kind == PvPGame:
        game._tick_player_locked(priest, priest.casting["endAt"], .05)
    else:
        game._tick_players_locked(priest.casting["endAt"], .05)
    assert hurt.hp > before and other.hp == untouched


async def test_coop_bot_levels_up_dodges_and_does_not_vote():
    game = Game()
    human = game.add_player_locked()
    human.class_id = "mage"
    bot = await recruit(game, human, "mage", "ally")
    human.ready = True
    game._start_match_locked()
    game._give_xp_locked(bot, 100)
    now = time.monotonic()
    game._warn_locked("arena", "arena_eruption", [{"x": bot.x, "z": bot.z}], 10, now - 2)
    game._tick_players_locked(now, .05)
    assert not bot.pending_upgrades and "mage_frostbolt" in bot.abilities
    assert bot.input and not bot.casting
    assert game._break_votes_locked() == (0, 1)


async def test_mending_chime_targets_an_ally_with_short_cast_and_fixed_cooldown():
    game = Game()
    p = game.add_player_locked()
    p.class_id = "mage"
    game._start_match_locked()
    game.map_objects.clear()
    for n in (1, 4, 5, 8, 13, 33, 48, 53, 88):
        game.enemies.clear()
        game._start_wave_locked(n)
        assert sum(e.type == "bellwing" for e in game.enemies.values()) == int(n >= 5)
    wing = next(e for e in game.enemies.values() if e.type == "bellwing")
    ally = next(e for e in game.enemies.values() if e.type != "bellwing")
    ally.x, ally.z = wing.x + 1, wing.z
    ally.hp = ally.max_health - 180
    before = ally.hp
    now = time.monotonic() + 5
    game._tick_enemy_special_locked(wing, now)
    assert wing.casting["targetId"] == ally.id and wing.casting["endAt"] == now + 2.4
    assert wing.special_attack_at == now + 5.5
    game._tick_enemies_locked(now + 2.39, .05)
    assert ally.hp == before
    game._tick_enemies_locked(now + 2.4, .05)
    assert ally.hp == before + 110
    game._tick_enemy_special_locked(wing, now + 5.49)
    assert not wing.casting
    game._tick_enemy_special_locked(wing, now + 5.5)
    assert wing.casting
    game._interrupt_enemy_locked(wing)
    game._tick_enemies_locked(now + 7.9, .05)
    assert ally.hp == before + 110
