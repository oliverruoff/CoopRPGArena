from types import SimpleNamespace

import pytest

from app import bot_roles
from app.game import Game
from app.pvp_game import PREPARATION_RAGE, PVP_KITS, PvPGame


pytestmark = pytest.mark.asyncio


async def recruit(game, human, hero="random", side="enemy"):
    await game.handle_message(human.id, {"type": "add_training_bot", "classId": hero, "side": side})
    return list(game.players.values())[-1]


def set_rolls(monkeypatch, game, *heroes):
    rolls = iter(heroes)

    def choose(pool):
        assert set(pool) == set(game.classes)
        return next(rolls)

    monkeypatch.setattr(bot_roles, "random", SimpleNamespace(choice=choose))


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_random_is_a_bot_option_only_and_does_not_change_fixed_bots(kind):
    game = kind()
    human = game.add_player_locked()
    await game.handle_message(human.id, {"type": "select_class", "classId": "random"})
    assert human.class_id is None
    for bad in ("not-a-class", None, []):
        await recruit(game, human, bad)
    assert len(game.players) == 1
    fixed = await recruit(game, human, "mage")
    bot = await recruit(game, human)
    lobby = (await game.snapshot(human.id))["players"]
    assert lobby[bot.id]["randomClass"] and lobby[bot.id]["classId"] in game.classes
    assert bot.ready and bot.is_bot and not lobby[fixed.id].get("randomClass")
    await game.handle_message(human.id, {"type": "remove_training_bot", "botId": bot.id})
    assert bot.id not in game.players and fixed.class_id == "mage"


async def test_coop_rerolls_on_run_start_and_keeps_only_random_bots_on_restart(monkeypatch):
    game = Game()
    human = game.add_player_locked()
    fixed = await recruit(game, human, "druid")
    bot = await recruit(game, human)
    set_rolls(monkeypatch, game, "mage", "warrior")
    for hero, power in (("mage", "spell_power"), ("warrior", "attack_power")):
        human.class_id = "hunter"
        await game.handle_message(human.id, {"type": "ready", "ready": True})
        assert game.countdown_until
        game._start_match_locked()
        data = game.classes[hero]
        assert bot.class_id == hero and bot.name == "Bot · " + data["name"]
        assert bot.abilities == data["startingAbilities"] and bot.hp == bot.stats["maxHealth"]
        assert {u["id"] for u in bot.lobby_upgrades} == {"max_health", power, "armor"}
        stat = "attackPower" if hero == "warrior" else "spellPower"
        assert bot.stats[stat] == pytest.approx(data["baseStats"][stat] * 1.12)
        assert bot.resource == (data["startingResource"] if hero == "warrior" else bot.stats["maxResource"])
        assert not bot.cooldowns and bot.level == 1
        bot.cooldowns["old_spell"] = 999
        await game.handle_message(human.id, {"type": "restart_match"})
        assert game.players[bot.id].ready and bot.random_class and fixed.id not in game.players
    await game.remove_player(human.id)
    assert not game.players


@pytest.mark.parametrize("mode,side", [("teams", "ally"), ("teams", "enemy"), ("ffa", "enemy")])
async def test_arena_rerolls_loadout_at_each_start_without_changing_team(monkeypatch, mode, side):
    game = PvPGame()
    human = game.add_player_locked()
    human.class_id = "rogue"
    game._equip_kit_locked(human)
    await game.handle_message(human.id, {"type": "select_mode", "mode": mode})
    await game.handle_message(human.id, {"type": "select_arena", "arena": "skyreach"})
    bot = await recruit(game, human, side=side)
    fixed = await recruit(game, human, "priest")
    team = bot.id if mode == "ffa" else human.team if side == "ally" else "red"
    set_rolls(monkeypatch, game, "warrior", "mage")
    await game.handle_message(human.id, {"type": "ready", "ready": True})
    for hero in ("warrior", "mage"):
        assert game.countdown_until
        game._start_match_locked()
        view = (await game.snapshot(human.id))["players"][bot.id]
        assert view["randomClass"] and view["classId"] == hero and view["team"] == team
        assert view["name"] == "Bot · " + game.classes[hero]["name"]
        assert bot.abilities == [hero + "_" + spell for spell in PVP_KITS[hero][0].split()]
        assert set(bot.ability_slots) == set(bot.abilities) and game._valid_build_locked(bot)
        assert bot.preparation_rage == (PREPARATION_RAGE if hero == "warrior" else 0)
        assert bot.resource == (0 if hero == "warrior" else bot.stats["maxResource"])
        assert fixed.class_id == "priest" and human.class_id == "rogue"
        game.match_state = "victory"
        await game.handle_message(human.id, {"type": "rematch"})
