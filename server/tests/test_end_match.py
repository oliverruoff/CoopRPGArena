import pytest

from app.game import Game
from app.naxx import NaxxGame
from app.pvp_game import PvPGame
from app.raid import RaidGame
from app.spire import SpireGame


pytestmark = pytest.mark.asyncio


async def start(game, players, mode="teams", *, bot=False):
    if isinstance(game, PvPGame):
        await game.handle_message(players[0].id, dict(type="select_mode", mode=mode))
    for index, player in enumerate(players):
        await game.handle_message(player.id, dict(type="select_class", classId="mage"))
        if isinstance(game, PvPGame):
            join = dict(type="join_ffa") if mode == "ffa" else dict(type="select_team", team="red" if index else "blue")
            await game.handle_message(player.id, join)
        if isinstance(game, (PvPGame, RaidGame, SpireGame, NaxxGame)):
            await game.handle_message(player.id, dict(type="quick_build"))
        else:
            for _ in range(3):
                await game.handle_message(player.id, dict(type="choose_lobby_upgrade", upgradeId="armor"))
        await game.handle_message(player.id, dict(type="ready", ready=True))
    if bot:
        await game.handle_message(players[0].id, dict(type="add_training_bot", classId="warrior"))
    assert game.countdown_until
    game._start_match_locked()
    assert game.match_state == "running"


async def vote(game, player, value=True):
    await game.handle_message(player.id, dict(type="vote_end_match", vote=value))


@pytest.mark.parametrize("kind,mode", [
    (Game, None), (RaidGame, None), (SpireGame, None), (NaxxGame, None),
    (PvPGame, "teams"), (PvPGame, "ffa"), (PvPGame, "battleground"),
])
async def test_unanimous_end_is_personalized_and_returns_the_party_without_a_winner(kind, mode):
    game = kind()
    first, second = game.add_player_locked(), game.add_player_locked()
    await vote(game, first)  # No votes can be queued in the lobby.
    await start(game, [first, second], mode, bot=True)
    bot = next(p for p in game.players.values() if p.is_bot)
    watcher = await game.add_player()
    for invalid in ("true", 1, None):
        await vote(game, first, invalid)
    await vote(game, watcher)
    await vote(game, bot)
    assert (await game.snapshot(first.id))["endMatchVote"] == dict(count=0, required=2, voted=False, canVote=True)
    await vote(game, first)
    await vote(game, first)
    assert (await game.snapshot(first.id, False))["endMatchVote"] == dict(count=1, required=2, voted=True, canVote=True)
    assert (await game.snapshot(second.id))["endMatchVote"] == dict(count=1, required=2, voted=False, canVote=True)
    assert (await game.snapshot(watcher.id))["endMatchVote"] == dict(count=1, required=2, voted=False, canVote=False)
    await vote(game, first, False)
    second.dead = True
    await vote(game, second)
    assert game.match_state == "running"
    await vote(game, first)
    state = await game.snapshot(first.id)
    assert state["matchState"] == "lobby" and "endMatchVote" not in state
    assert not game.countdown_until and not game.ground_effects
    assert all(not p.ready and not p.rejoin_ticket and not p.end_match_vote for p in (first, second))
    if mode:
        assert not game.winner and not game.bg and not game.gates_open_at
        assert all(p.wins == 0 and p.build for p in (first, second))
    else:
        assert not game.enemies and not game.match_stats and game.wave["number"] == 0


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_alone_with_bots_one_vote_is_enough(kind):
    game = kind()
    player = game.add_player_locked()
    await game.debug_action("add_bot", dict(team="red", ready=True))
    await start(game, [player], bot=True)
    await vote(game, player)
    assert game.match_state == "lobby"


@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_disconnect_removes_the_vote_and_rechecks_remaining_players(kind):
    game = kind()
    first, second = game.add_player_locked(), game.add_player_locked()
    await start(game, [first, second])
    await vote(game, first)
    await game.remove_player(first.id)
    await vote(game, first)
    assert (await game.snapshot(second.id))["endMatchVote"] == dict(count=0, required=1, voted=False, canVote=True)
    assert await game.add_player(first.rejoin_ticket) is first
    await vote(game, second)
    assert game.match_state == "running"
    await game.remove_player(first.id)
    assert game.match_state == "lobby" and first.id not in game.players


async def test_old_restart_is_one_vote_and_a_raid_retry_starts_with_none():
    game = RaidGame()
    first, second = game.add_player_locked(), game.add_player_locked()
    await start(game, [first, second])
    await game.handle_message(first.id, dict(type="restart_match"))
    assert (await game.snapshot(first.id))["endMatchVote"]["count"] == 1
    first.dead = second.dead = True
    game._check_end_states_locked()
    await vote(game, second)
    assert game.match_state == "defeat"
    await game.handle_message(second.id, dict(type="raid_retry"))
    assert (await game.snapshot(first.id))["endMatchVote"]["count"] == 0
