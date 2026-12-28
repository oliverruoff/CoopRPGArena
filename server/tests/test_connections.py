"""In-process transport tests. Nothing binds a port or touches a running game."""

import asyncio
from types import SimpleNamespace

import pytest
from anyio import CancelScope
from fastapi import WebSocketDisconnect

from app import main
from app.game import Game
from app.pvp_game import PvPGame


class Socket:
    def __init__(self, token=None):
        self.query_params = {"token": token}
        self.incoming = asyncio.Queue()
        self.outgoing = asyncio.Queue()
        self.writable = asyncio.Event()
        self.writable.set()
        self.sending = asyncio.Event()
        self.attempts = 0
        self.max_concurrent = self.concurrent = 0
        self.closed = None

    async def accept(self):
        pass

    async def close(self, code):
        self.closed = code

    async def receive_json(self):
        msg = await self.incoming.get()
        if msg is None:
            raise WebSocketDisconnect()
        return msg

    async def send_json(self, snapshot):
        self.attempts += 1
        self.concurrent += 1
        self.max_concurrent = max(self.max_concurrent, self.concurrent)
        self.sending.set()
        try:
            await self.writable.wait()
            self.outgoing.put_nowait(snapshot)
        finally:
            self.concurrent -= 1
            self.sending.clear()

    async def next_frame(self):
        async with asyncio.timeout(1):
            return await self.outgoing.get()


@pytest.mark.asyncio
async def test_blocked_socket_does_not_stop_simulation_or_other_clients(monkeypatch):
    for name, sessions, world in (("game", "cooperative", Game()), ("pvp_game", "competitive", PvPGame())):
        monkeypatch.setattr(main, name, world)
        monkeypatch.setattr(main, sessions, main.Connections(world))
    monkeypatch.setattr(main, "SIMULATION_INTERVAL", .002)
    slow, fast, duel = Socket(), Socket(), Socket()
    slow.writable.clear()
    async with main.lifespan(main.app):
        handlers = [asyncio.create_task(main.websocket_endpoint(slow)), asyncio.create_task(main.websocket_endpoint(fast)),
                    asyncio.create_task(main.pvp_websocket_endpoint(duel))]
        await asyncio.wait_for(slow.sending.wait(), 1)
        before = main.game._last_tick
        for _ in range(6):
            await fast.next_frame()
            await duel.next_frame()
        assert main.game._last_tick > before
        assert slow.attempts == slow.concurrent == 1
    await asyncio.gather(*handlers)
    assert not main.cooperative.clients and not main.competitive.clients
    assert not slow.concurrent and all(ws.closed is not None for ws in (slow, fast, duel))


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_busy_writer_coalesces_to_latest_and_refreshes_new_map(kind):
    hub = main.Connections(kind())
    ws = Socket()
    handler = asyncio.create_task(hub.serve(ws))
    try:
        initial = await ws.next_frame()
        assert "classes" in initial
        player_id = initial["you"]
        ws.writable.clear()
        hub.notify()
        await asyncio.wait_for(ws.sending.wait(), 1)
        for i in range(100):
            hub.world.players[player_id].name = f"Name {i}"
            hub.notify()
            await asyncio.sleep(0)
        assert ws.attempts == 2 and ws.max_concurrent == 1
        ws.writable.set()
        assert "classes" not in await ws.next_frame()
        latest = await ws.next_frame()
        assert latest["players"][player_id]["name"] == "Name 99"
        assert ws.attempts == 3 and ws.outgoing.empty()
        if kind is Game:
            hub.world._generate_map_locked()
        else:
            hub.world.selected_arena = "tidevault"
        hub.notify()
        changed = await ws.next_frame()
        assert ("mapObjects" if kind is Game else "arena") in changed
    finally:
        ws.incoming.put_nowait(None)
        await asyncio.wait_for(handler, 1)
    assert not hub.clients and not hub.world.players


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_reconnect_cancels_stalled_sender_and_cannot_remove_new_owner(kind):
    hub = main.Connections(kind())
    first = Socket()
    old_handler = asyncio.create_task(hub.serve(first))
    initial = await first.next_frame()
    first.writable.clear()
    hub.notify()
    await asyncio.wait_for(first.sending.wait(), 1)
    second = Socket(initial["reconnectToken"])
    handler = asyncio.create_task(hub.serve(second))
    try:
        replacement = await second.next_frame()
        assert replacement["you"] == initial["you"] and "classes" in replacement
        await asyncio.wait_for(old_handler, 1)
        assert first.closed is not None and not first.concurrent and first.outgoing.empty()
        assert hub.clients[initial["you"]].ws is second
        second.incoming.put_nowait({"type": "set_name", "name": "Returned"})
        await asyncio.sleep(0)
        hub.notify()
        assert (await second.next_frame())["players"][initial["you"]]["name"] == "Returned"
    finally:
        await hub.shutdown()
        await handler
    assert not hub.clients


@pytest.mark.asyncio
async def test_write_timeout_removes_only_the_stalled_client(monkeypatch):
    monkeypatch.setattr(main, "SEND_TIMEOUT", .025)
    hub = main.Connections(Game())
    slow, fast = Socket(), Socket()
    slow.writable.clear()
    stalled = asyncio.create_task(hub.serve(slow))
    healthy = asyncio.create_task(hub.serve(fast))
    initial = await fast.next_frame()
    await asyncio.wait_for(stalled, 1)
    assert slow.closed == 1011 and not slow.concurrent
    assert list(hub.clients) == [initial["you"]]
    assert list(hub.world.players) == [initial["you"]]
    await hub.shutdown()
    await healthy


@pytest.mark.asyncio
async def test_request_scope_cancellation_releases_the_player_and_both_workers():
    hub = main.Connections(Game())
    scope = CancelScope()

    class DisconnectDuringSend(Socket):
        async def receive_json(self):
            await self.sending.wait()
            scope.cancel()
            raise WebSocketDisconnect()

    ws = DisconnectDuringSend()
    ws.writable.clear()
    with scope:
        await hub.serve(ws)
    assert scope.cancel_called
    assert not hub.clients and not hub.world.players and not ws.concurrent


@pytest.mark.asyncio
async def test_second_disconnect_gets_a_fresh_thirty_seconds(monkeypatch):
    now = 100.0
    monkeypatch.setattr("app.game.time", SimpleNamespace(monotonic=lambda: now))
    game = Game()
    hero = await game.add_player()
    friend = await game.add_player()
    for player in (hero, friend):
        await game.handle_message(player.id, {"type": "select_class", "classId": "mage"})
    game._start_match_locked()
    await game.remove_player(hero.id)
    now = 117
    assert await game.add_player(hero.reconnect_token) is hero
    now = 120
    await game.remove_player(hero.id)
    for now in (130, 149.99):
        await game.tick()
        assert game.players[hero.id] is hero
    now = 150
    await game.tick()
    assert hero.id not in game.players and game.players[friend.id] is friend
