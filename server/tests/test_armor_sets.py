"""Cosmetics are class-specific. Only the server grants and persists them."""

import hashlib
import json
import time

import pytest

from app.game import Game
from app.legacy import ARMOR_SETS, ProfileStore
from app.molten import MoltenCore
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.spire import SpireGame


GUEST = "9a" * 24
TOKEN = "1234abcd-" + "bc" * 24
EMPTY = {"unlocked": {}, "selected": {}, "wins": {}, "pvpGoal": 5}


@pytest.mark.parametrize("mode", ["teams", "ffa", "battleground"])
def test_pvp_bots_roll_class_armor_once_per_round_without_profile_unlocks(mode, monkeypatch):
    game = PvPGame()
    game.mode = mode
    player = game.add_player_locked()
    player.class_id = "hunter"
    choices = iter(ARMOR_SETS)
    monkeypatch.setattr("random.choice", lambda items: next(choices) if items is ARMOR_SETS else items[0])
    bot = game._add_bot_locked("red", "hunter", None, True)
    for _ in range(2):
        state = game._snapshot_locked(player.id)["players"]
        assert state[bot.id]["armorSet"] == ARMOR_SETS[0]
        assert state[player.id]["armorSet"] == "default"
    game._restart_lobby_locked()
    assert game._snapshot_locked(player.id)["players"][bot.id]["armorSet"] == ARMOR_SETS[1]
    assert not bot.legacy.journal.armor_unlocked and not bot.legacy.journal.armor_selected


@pytest.fixture
def store(tmp_path, monkeypatch):
    monkeypatch.setenv("GAME_PROFILE_DB", str(tmp_path / "profiles.sqlite3"))
    profiles = ProfileStore()
    yield profiles
    profiles.db().close()


async def send(game, player, action, **data):
    await game.handle_message(player.id, {"type": action, **data})


async def join(game, hero="mage"):
    player = await game.add_player()
    await send(game, player, "select_class", classId=hero)
    if type(game) is not Game:
        await send(game, player, "quick_build")
    return player


def armor(player):
    return player.legacy.snapshot(False)["armor"]


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, MoltenCore, NaxxGame, SpireGame, PvPGame])
async def test_lobby_choices_are_private_cosmetic_and_checked_for_each_class(kind, store):
    game = kind(store)
    hero = await join(game)
    peer = await join(game, "priest")
    await send(game, hero, "create_profile", key=TOKEN, armor={"unlocked": {"mage": ["waves"]}})
    assert armor(hero) == EMPTY
    hero.legacy.journal.unlock_armor("mage", "waves")
    hero.ready = True
    baseline = hero.stats.copy(), list(hero.abilities), hero.ability_slots.copy()
    for who, name in [("priest", "waves"), ("mage", "pvp"), ("mage", "fake"), ("mage", []),
                      (None, "default"), (["mage"], "waves"), ("wizard", "default")]:
        await send(game, hero, "select_armor", classId=who, armorSet=name)
    assert not armor(hero)["selected"]
    await send(game, hero, "select_armor", classId="mage", armorSet="waves")
    assert hero.ready and (hero.stats, hero.abilities, hero.ability_slots) == baseline
    private = await game.snapshot(hero.id)
    public = await game.snapshot()
    assert public["players"][hero.id]["armorSet"] == "waves"
    assert private["legacy"]["armor"]["selected"] == {"mage": "waves"}
    assert "legacy" not in public and (await game.snapshot(peer.id))["legacy"]["armor"] == EMPTY
    game.match_state = "running"
    await send(game, hero, "select_armor", classId="mage", armorSet="default")
    assert armor(hero)["selected"] == {"mage": "waves"}
    game.match_state = "lobby"
    await send(game, hero, "select_class", classId="priest")
    assert (await game.snapshot(hero.id))["players"][hero.id]["armorSet"] == "default"
    await send(game, hero, "select_armor", classId="mage", armorSet="default")
    assert armor(hero)["selected"] == {"mage": "default"}


@pytest.mark.asyncio
async def test_wave_reward_is_earned_on_entry_and_doubles_copy_the_look_only(store):
    game = Game(store)
    hero = await join(game)
    offline = await join(game)
    await send(game, hero, "create_profile", key=TOKEN)
    game._start_match_locked()
    offline.disconnected_at = time.monotonic()
    spectator = await game.add_player()
    spectator.class_id = "mage"
    await game.debug_action("force_wave_start", {"waveNumber": 29})
    assert armor(hero) == EMPTY
    await game.debug_action("force_wave_start", {"waveNumber": 30})
    assert game.wave["state"] == "active" and len(game.enemies) == 2
    assert armor(hero)["unlocked"] == {"mage": ["waves"]}
    assert armor(offline) == armor(spectator) == EMPTY
    saved, = store.db().execute("SELECT journal FROM profiles").fetchone()
    assert json.loads(saved)["armor_unlocked"] == {"mage": ["waves"]}
    await game.debug_action("force_wave_start", {"waveNumber": 30})
    assert armor(hero)["unlocked"] == {"mage": ["waves"]}
    await game.remove_player(spectator.id)
    await send(game, hero, "restart_match")
    await send(game, hero, "select_class", classId="mage")
    await send(game, hero, "select_armor", classId="mage", armorSet="waves")
    game._start_match_locked()
    await game.debug_action("force_wave_start", {"waveNumber": 6})
    mirror = next(iter(game.enemies.values()))
    assert (await game.snapshot(hero.id))["enemies"][mirror.id]["armorSet"] == "waves"
    assert armor(mirror) == EMPTY and not mirror.legacy.digest


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame, MoltenCore])
async def test_only_connected_human_players_can_equip(kind, store):
    game = kind(store)
    hero = await join(game)
    hero.legacy.journal.unlock_armor("mage", "waves")
    for field, value in [("is_bot", True), ("spectator", True), ("disconnected_at", time.monotonic())]:
        original = getattr(hero, field)
        setattr(hero, field, value)
        await send(game, hero, "select_armor", classId="mage", armorSet="waves")
        assert not armor(hero)["selected"]
        setattr(hero, field, original)


@pytest.mark.asyncio
async def test_old_profile_loads_without_assigning_past_totals_to_current_class(store):
    digest = hashlib.sha256(TOKEN.encode()).hexdigest()
    with store.db() as db:
        db.execute("INSERT INTO profiles VALUES (?,?)", (digest, json.dumps({"pvp_wins": 15, "best": 40})))
    game = PvPGame(store)
    player = await join(game)
    await send(game, player, "load_profile", key=TOKEN)
    assert player.wins == 15 and player.legacy.journal.best == 40
    assert armor(player) == EMPTY
    player.team, game.match_state = "blue", "running"
    game._check_winner_locked()
    saved, = store.db().execute("SELECT journal FROM profiles").fetchone()
    assert json.loads(saved)["armor_wins"] == {"mage": 1}


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,reward", [(MoltenCore, "molten"), (NaxxGame, "naxx"), (SpireGame, None)])
async def test_raid_final_boss_only_and_profile_saved_without_wave_progression(kind, reward, store):
    game = kind(store)
    hero = await join(game, "paladin")
    await send(game, hero, "create_profile", key=TOKEN)
    game._start_match_locked()
    viewer = await game.add_player()
    viewer.class_id = "mage"
    for room in (1, len(game.rooms)):
        await game.debug_action("raid_room", {"room": room, "stage": "boss"})
        assert armor(hero) == EMPTY
        await game.debug_action("raid_clear", {})
    assert game.match_state == "victory"
    assert armor(viewer) == EMPTY and not hero.legacy.journal.waves
    restarted = Game(ProfileStore())
    recovered = await join(restarted, "paladin")
    await send(restarted, recovered, "load_profile", key=TOKEN)
    expected = {"paladin": [reward]} if reward else {}
    assert armor(hero)["unlocked"] == armor(recovered)["unlocked"] == expected
    restarted.profiles.db().close()


@pytest.mark.asyncio
async def test_arena_and_battleground_wins_share_a_class_counter(store):
    game = PvPGame(store)
    hero = await join(game)
    rival = await join(game, "priest")
    hero.team, rival.team = "blue", "red"
    await send(game, hero, "guest_armor", key=GUEST)
    for i in range(5):
        hero.class_id = "shaman" if i == 0 else "mage"
        game.match_state, rival.dead = "running", True
        game._check_winner_locked()
        game._check_winner_locked()
    assert armor(hero)["wins"] == {"mage": 4, "shaman": 1}
    assert not armor(hero)["unlocked"]
    game._restart_lobby_locked()
    await send(game, hero, "select_mode", mode="battleground")
    for player, side in ((hero, "blue"), (rival, "red")):
        await send(game, player, "select_team", team=side)
        await send(game, player, "quick_build")
        await send(game, player, "ready", ready=True)
    game._start_match_locked()
    assert game.bg
    game.bg.scores["blue"] = game.bg.goal
    game._check_winner_locked()
    assert hero.wins == 6 and armor(rival) == EMPTY
    assert armor(hero)["wins"] == {"mage": 5, "shaman": 1}
    assert armor(hero)["unlocked"] == {"mage": ["pvp"]}
    restored_game = Game(ProfileStore())
    restored = await join(restored_game)
    await send(restored_game, restored, "guest_armor", key=GUEST)
    assert armor(restored) == armor(hero)
    assert not restored.legacy.journal.pvp_wins
    restored_game.profiles.db().close()


@pytest.mark.asyncio
async def test_no_class_wins_for_spectators_bots_surrenders_disconnects_or_draws(store):
    game = PvPGame(store)
    hero, spectator, bot, surrender, offline = [await join(game) for _ in range(5)]
    for player in game.players.values():
        player.team = "blue"
    spectator.spectator = bot.is_bot = surrender.surrendered = True
    offline.disconnected_at = time.monotonic()
    game.match_state = "running"
    game._check_winner_locked()
    assert armor(hero)["wins"] == {"mage": 1}
    assert all(armor(player) == EMPTY for player in (spectator, bot, surrender, offline))
    for player in game.players.values():
        player.dead = True
    game.match_state = "running"
    game._check_winner_locked()
    assert game.winner == "draw" and armor(hero)["wins"] == {"mage": 1}


@pytest.mark.asyncio
async def test_guest_armor_persists_only_cosmetics_and_separates_after_profile_creation(store):
    game = Game(store)
    hero = await join(game)
    for key in ("", None, [], GUEST.upper(), GUEST[:-1], TOKEN):
        await send(game, hero, "guest_armor", key=key)
    assert not hero.legacy.guest_digest
    await send(game, hero, "guest_armor", key=GUEST, selected={"mage": "waves"})
    assert armor(hero) == EMPTY and not hero.legacy.tag
    await send(game, hero, "set_name", name="Jade")
    assert store.db().execute("SELECT count(*) FROM guest_armor").fetchone()[0] == 0
    peer_game = PvPGame(store)
    peer = await join(peer_game)
    await send(peer_game, peer, "guest_armor", key=GUEST)
    game._award_armor_locked("waves")
    await send(peer_game, peer, "select_armor", classId="mage", armorSet="waves")
    assert armor(peer) == armor(hero)
    digest, data = store.db().execute("SELECT digest, armor FROM guest_armor").fetchone()
    assert digest == hashlib.sha256(GUEST.encode()).hexdigest()
    assert json.loads(data) == {"selected": {"mage": "waves"}, "wins": {}, "unlocked": {"mage": ["waves"]}}
    snapshot = json.dumps(await game.snapshot(hero.id))
    assert digest not in snapshot and GUEST not in snapshot
    await send(game, hero, "create_profile", key=TOKEN)
    assert not hero.legacy.guest_digest and hero.legacy.digest
    await send(peer_game, peer, "select_armor", classId="mage", armorSet="default")
    await send(game, hero, "guest_armor", key=GUEST)
    assert armor(hero)["selected"] == {"mage": "waves"}
    await send(game, hero, "logout_profile")
    assert armor(hero) == EMPTY
    await send(game, hero, "guest_armor", key=GUEST)
    assert armor(hero)["selected"] == {"mage": "default"}
    await send(game, hero, "load_profile", key=TOKEN)
    assert armor(hero)["selected"] == {"mage": "waves"}
    assert armor(peer)["selected"] == {"mage": "default"}
