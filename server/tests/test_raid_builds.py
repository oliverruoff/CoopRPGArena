"""Raids share the PvP spell and preset format while retaining PvE combat."""
import pytest

from app.game import Game
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


pytestmark = pytest.mark.asyncio


@pytest.mark.parametrize("kind", [RaidGame, NaxxGame, SpireGame])
async def test_every_quick_build_is_portable_between_raids_and_pvp(kind):
    raid, arena = kind(), PvPGame()
    a, b = raid.add_player_locked(), arena.add_player_locked()
    b.team = "blue"
    assert raid.abilities.keys() == arena.abilities.keys()
    for hero in arena.classes:
        for game, player in ((raid, a), (arena, b)):
            await game.handle_message(player.id, dict(type="select_class", classId=hero))
            await game.handle_message(player.id, dict(type="quick_build"))
            assert game._valid_build_locked(player)
        assert len(a.abilities) == 6 and len(a.build) == 10
        assert a.build == b.build and a.ability_slots == b.ability_slots
        assert not a.lobby_upgrades and a.lobby_upgrade_points == 0
    assert "paladin_lay_on_hands" in Game().abilities


@pytest.mark.parametrize("kind", [RaidGame, NaxxGame, SpireGame])
async def test_presets_and_hotkeys_survive_pulls_wipes_and_reconnect_without_leveling(kind):
    game = kind()
    hero = game.add_player_locked()
    bot_id = (await game.debug_action("add_bot", {"classId": "warrior"}))["playerId"]

    async def send(action, **data):
        await game.handle_message(hero.id, dict(type=action, **data))

    await send("select_class", classId="mage")
    await send("choose_lobby_upgrade", upgradeId="armor")
    await send("ready", ready=True)
    assert not hero.ready and not game.countdown_until
    await send("load_build", classId="mage", build=["stat:armor"] * 10, abilitySlots={})
    await send("ready", ready=True)
    assert not hero.ready and not game.countdown_until
    await send("quick_build")
    await send("set_ability_slot", abilityId="mage_fireball", slot=12)
    await send("ready", ready=True)
    assert game.countdown_until
    await send("refund_stat", choice="stat:max_health")
    assert not hero.ready and not game.countdown_until
    await send("toggle_build", choice="stat:spell_power")
    build, slots = hero.build.copy(), hero.ability_slots.copy()
    await send("reset_build")
    await send("load_build", classId="mage", build=build, abilitySlots=slots)
    await send("ready", ready=True)
    for invalid in [dict(slots, mage_fireball=13), dict(slots, mage_fireball=2)]:
        await send("load_build", classId="mage", build=build, abilitySlots=invalid)
    assert hero.ready and game.countdown_until and hero.ability_slots["mage_fireball"] == 12
    preview = hero.stats.copy()
    assert preview["spellPower"] == pytest.approx(hero.base_stats["spellPower"] * 1.16)
    game._start_match_locked()
    assert game.match_state == "running"
    await game.debug_action("raid_room", {"room": 1})
    await game.debug_action("raid_clear", {})
    await game.debug_action("give_xp", {"playerId": hero.id, "amount": 100000})
    await send("choose_upgrade", upgradeId="learn:mage_polymorph")
    await send("reset_build")
    await send("toggle_build", choice="spell:mage_blink")
    await send("load_build", classId="mage", build=["stat:armor"], abilitySlots={})
    await send("set_ability_slot", abilityId="mage_fireball", slot=15)
    for actor in (hero, game.players[bot_id]):
        assert actor.level == 1 and actor.xp == actor.pending_upgrade_count == 0
        assert not actor.pending_upgrades and len(actor.abilities) == 6
        await game.debug_action("kill_player", {"playerId": actor.id})
    assert game.match_state == "defeat"
    await send("raid_retry")
    await game.remove_player(hero.id)
    assert await game.add_player(hero.reconnect_token) is hero
    snapshot = game._snapshot_locked(hero.id)
    local = snapshot["players"][hero.id]
    assert snapshot["maxSpells"] == 6 and snapshot["buildPoints"] == 10
    assert local["build"] == build and local["abilitySlots"] == slots
    assert local["stats"] == preview and local["xpToNextLevel"] == 0
    await send("restart_match")
    assert game.match_state == "lobby" and not hero.build and not hero.ability_slots
