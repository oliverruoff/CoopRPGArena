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
async def test_pvp_tab_closes_during_snapshot_delivery():
    class ClosedTab(Socket):
        async def send_json(self, snapshot):
            raise RuntimeError("Unexpected ASGI message 'websocket.send', after sending 'websocket.close' or response already completed.")

    hub = main.Connections(PvPGame())
    ws = ClosedTab()
    await asyncio.wait_for(hub.serve(ws), 1)
    assert not hub.clients and not hub.world.players and ws.closed is None


@pytest.mark.asyncio
async def test_unrelated_snapshot_errors_still_propagate():
    class BrokenWriter(Socket):
        async def send_json(self, snapshot):
            raise RuntimeError("snapshot encoding failed")

    hub = main.Connections(PvPGame())
    with pytest.raises(RuntimeError, match="snapshot encoding failed"):
        await asyncio.wait_for(hub.serve(BrokenWriter()), 1)
    assert not hub.clients and not hub.world.players


@pytest.mark.asyncio
async def test_seats_survive_until_thirty_seconds_after_the_last_participant_leaves(monkeypatch):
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
    assert game.players[hero.id] is hero and game.players[friend.id] is friend
    now = 600
    await game.remove_player(friend.id)
    now = 629.99
    await game.tick()
    assert await game.add_player(hero.reconnect_token) is hero
    await game.remove_player(hero.id)
    now += 30
    # Expiry also applies to a transport arriving before the next tick.
    assert await game.add_player(hero.reconnect_token) is not hero
    assert game.match_state == "lobby" and friend.id not in game.players


@pytest.mark.asyncio
async def test_rejoin_ticket_is_private_and_only_redeemable_once_for_a_disconnected_fighter():
    game = Game()
    hero = await game.add_player()
    hero.class_id = "mage"
    game._start_match_locked()
    hero.input = {"right": True}
    hero.casting = {"abilityId": "mage_fireball"}
    hero.hp = 41
    token, ticket = hero.reconnect_token, hero.rejoin_ticket
    spectator = await game.add_player(ticket)
    assert spectator.spectator and hero.reconnect_token == token
    await game.remove_player(hero.id)
    snapshot = await game.snapshot(spectator.id)
    assert ticket not in str(snapshot) and token not in str(snapshot)
    assert ticket.startswith(snapshot["players"][hero.id]["rejoinId"] + ".")
    assert await game.add_player(ticket) is hero
    assert not hero.input and not hero.casting and hero.hp == 41
    await game.remove_player(hero.id)
    assert (await game.add_player(ticket)).spectator
    assert (await game.add_player(token)).spectator
    assert await game.add_player(hero.reconnect_token) is hero


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_live_events_deliver_once_and_survive_busy_writer(kind, monkeypatch):
    stamp = [100.]
    monkeypatch.setattr(main, "time", SimpleNamespace(monotonic=lambda: stamp[0]))
    hub = main.Connections(kind())
    ws = Socket()
    handler = asyncio.create_task(hub.serve(ws))
    try:
        initial = await ws.next_frame()
        assert initial["classes"] and initial["abilities"] and initial["reconnectToken"]
        player_id = initial["you"]
        stamp[0] += 10  # longer than the old periodic static refresh
        ws.writable.clear()
        hub.world._emit_locked({"type": "cast", "sourceId": player_id})
        hub.notify()
        await asyncio.wait_for(ws.sending.wait(), 1)
        # One blocked delivery followed by a coalesced burst longer than the
        # debug history window, but shorter than the world's bounded event ring.
        for _ in range(35):
            hub.world._emit_locked({"type": "damage", "sourceId": player_id})
            hub.notify()
        ws.writable.set()
        first, catchup = await ws.next_frame(), await ws.next_frame()
        assert [e["id"] for e in first["events"]] == [1]
        assert [e["id"] for e in catchup["events"]] == list(range(2, 37))
        hub.notify()
        idle = await ws.next_frame()
        assert idle["events"] == []
        for delta in [first, catchup, idle]:
            assert not {"reconnectToken", "classes", "abilities", "mapObjects", "arena"}.intersection(delta)
        debug = await hub.world.snapshot(player_id)
        assert debug["classes"] and debug["events"][-1]["id"] == 36
        if kind is Game:
            hub.world._generate_map_locked()
        else:
            hub.world.selected_arena = "skyreach"
        hub.notify()
        changed = await ws.next_frame()
        assert changed["events"] == [] and changed["abilities"] and changed["reconnectToken"] == initial["reconnectToken"]
        assert ("mapObjects" if kind is Game else "arena") in changed
    finally:
        await hub.shutdown()
        await handler


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_broadcast_shares_work_but_not_private_controls_or_errors(kind, monkeypatch):
    world = kind()
    hub = main.Connections(world)
    sockets = [Socket(), Socket()]
    tasks = [asyncio.create_task(hub.serve(s)) for s in sockets]
    try:
        ids = [(await ws.next_frame())["you"] for ws in sockets]
        for pid in ids:
            p = world.players[pid]
            p.stats = {"maxHealth": 120}
            p.abilities = ["mage_fireball"]
            p.cooldowns = {"mage_fireball": 1e10}
            if kind is Game:
                p.pending_upgrades = [{"id": "test_upgrade"}]
            world._emit_locked({"type": "cast_rejected", "sourceId": pid})
        calls = 0
        original = world._broadcast_locked

        def counted():
            nonlocal calls
            calls += 1
            return original()

        monkeypatch.setattr(world, "_broadcast_locked", counted)
        hub.notify()
        frames = [await ws.next_frame() for ws in sockets]
        assert calls == 1
        for frame in frames:
            me = frame["you"]
            other = next(pid for pid in ids if pid != me)
            assert [event["sourceId"] for event in frame["events"]] == [me]
            assert frame["players"][me]["abilities"] == ["mage_fireball"]
            assert frame["players"][me]["cooldowns"]["mage_fireball"] > 0
            assert not frame["players"][other]["abilities"]
            assert not frame["players"][other]["cooldowns"]
            if kind is Game:
                assert frame["players"][me]["pendingUpgrades"]
                assert not frame["players"][other]["pendingUpgrades"]
        debug = await world.snapshot()
        assert all(debug["players"][pid]["abilities"] for pid in ids)
    finally:
        await hub.shutdown()
        await asyncio.gather(*tasks)


@pytest.mark.asyncio
async def test_shared_frame_keeps_pillar_visibility_specific_to_each_viewer():
    from app import tactics

    game = PvPGame()
    hub = main.Connections(game)
    sockets = [Socket(), Socket(), Socket()]
    tasks = [asyncio.create_task(hub.serve(s)) for s in sockets]
    try:
        blocked, clear, owner = [game.players[(await ws.next_frame())["you"]] for ws in sockets]
        game.match_state = "running"
        game.selected_arena = "blade_ridge"
        for p in (blocked, clear, owner):
            p.team = "red" if p is owner else "blue"
            p.stats = {"maxHealth": 120}
            p.spectator = False
        blocked.x, blocked.z = 5, 0
        clear.x, clear.z = 11, 3
        owner.x, owner.z = 11, 0
        tactics.summon(game, owner, tactics.CIRCLE, main.time.monotonic(), True)
        game._emit_locked(dict(type="status", summonId=owner.battle.summons[0].id, sourceId=owner.id))
        hub.notify()
        behind, visible, own = [await ws.next_frame() for ws in sockets]
        assert behind["players"][owner.id]["occluded"]
        assert not behind["players"][owner.id]["summons"] and not behind["events"]
        for packet in visible, own:
            assert not packet["players"][owner.id].get("occluded")
            assert packet["players"][owner.id]["summons"] and packet["events"]
        # A previously hidden spell must not replay when line of sight opens.
        blocked.z = 5
        hub.notify()
        assert not (await sockets[0].next_frame())["events"]
    finally:
        await hub.shutdown()
        await asyncio.gather(*tasks)


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame, main.RaidGame, main.SpireGame, main.NaxxGame])
async def test_saved_builds_only_travel_to_owner_at_sign_in(kind, monkeypatch):
    monkeypatch.setenv("GAME_PROFILE_DB", ":memory:")
    world = kind()
    hub = main.Connections(world)
    owner, peer = Socket(), Socket()
    tasks = [asyncio.create_task(hub.serve(s)) for s in (owner, peer)]
    try:
        pid = (await owner.next_frame())["you"]
        await peer.next_frame()
        key = "1234abcd-" + "7a" * 24
        prefs = {"settings": {"music": 55}, "builds": {
            "mage": [{"name": "Private preset", "build": ["spell:mage_fireball"], "abilitySlots": {"mage_fireball": 4}}]
        }}
        await world.handle_message(pid, {"type": "create_profile", "key": key, "preferences": prefs})
        hub.notify()
        mine, theirs = await owner.next_frame(), await peer.next_frame()
        assert mine["profileData"] == prefs
        assert key not in str(mine)
        assert "Private preset" not in str(theirs) and key[:8] not in str(theirs)
        assert "Private preset" not in str(await world.snapshot())
        hub.notify()
        assert "profileData" not in await owner.next_frame()
    finally:
        await hub.shutdown()
        await asyncio.gather(*tasks)
        world.profiles.db().close()


@pytest.mark.asyncio
async def test_battleground_actor_delta_is_opt_in_private_and_reset_on_rejoin():
    game = PvPGame()
    hub = main.Connections(game)
    fast, legacy = Socket(), Socket()
    fast.query_params["actors"] = "delta1"
    tasks = [asyncio.create_task(hub.serve(ws)) for ws in (fast, legacy)]
    try:
        initial = await fast.next_frame()
        assert "actorDelta" not in initial
        owner = game.players[initial["you"]]
        remote = game.players[(await legacy.next_frame())["you"]]
        game._select_mode_locked(owner, "battleground")
        game._choose_arena_locked("suncrest")
        for p, side in ((owner, "blue"), (remote, "red")):
            p.class_id, p.team, p.ready = "mage", side, True
            game._equip_kit_locked(p)
        game._start_match_locked()
        hub.notify()
        full = await fast.next_frame()
        await legacy.next_frame()
        assert "actorDelta" not in full and full["players"][remote.id]["occluded"]
        assert full["abilities"]["mage_fireball"]["range"] == 22.4
        remote.x, remote.y, remote.z = owner.x + 1, owner.y, owner.z
        remote.hp = 100
        hub.notify()
        delta = await fast.next_frame()
        plain = await legacy.next_frame()
        assert "actorDelta" not in plain and plain["players"][owner.id]["name"]
        assert "occluded" in delta["actorDelta"][remote.id]
        assert "name" not in delta["players"][remote.id]
        assert delta["players"][owner.id]["abilitySlots"]
        rebuilt = full["players"][remote.id] | delta["players"][remote.id]
        for k in delta["actorDelta"][remote.id]:
            del rebuilt[k]
        assert rebuilt["hp"] == remote.hp and "occluded" not in rebuilt
        # A coalesced packet is relative to the last delivered frame.
        fast.writable.clear()
        remote.hp -= 2
        hub.notify()
        await asyncio.wait_for(fast.sending.wait(), 1)
        remote.hp -= 5
        hub.notify()
        remote.hp -= 8
        hub.notify()
        fast.writable.set()
        first, catchup = await fast.next_frame(), await fast.next_frame()
        assert first["players"][remote.id]["hp"] == remote.hp + 13
        assert catchup["players"][remote.id]["hp"] == remote.hp
        await fast.incoming.put(None)
        await tasks[0]
        replacement = Socket(initial["reconnectToken"])
        replacement.query_params["actors"] = "delta1"
        tasks.append(asyncio.create_task(hub.serve(replacement)))
        restored = await replacement.next_frame()
        assert restored["you"] == owner.id and "actorDelta" not in restored
        assert restored["players"][remote.id]["hp"] == remote.hp
        assert restored["players"][remote.id]["name"] == remote.name
        assert "abilitySlots" not in restored["players"][remote.id]
        game._restart_lobby_locked()
        hub.notify()
        assert "actorDelta" not in await replacement.next_frame()
    finally:
        await hub.shutdown()
        await asyncio.gather(*tasks)


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", [Game, PvPGame])
async def test_latency_sample_private_one_shot_with_tick_wait(kind):
    hub = main.Connections(kind())
    first, second = Socket(), Socket()
    handlers = [asyncio.create_task(hub.serve(ws)) for ws in (first, second)]
    try:
        initial = await first.next_frame()
        assert "pong" not in initial and "pong" not in await second.next_frame()
        client = hub.clients[initial["you"]]
        first.incoming.put_nowait({"type": "ping", "id": 19})
        async with asyncio.timeout(1):
            while client.probe is None:
                await asyncio.sleep(0)
        await asyncio.sleep(.01)
        hub.notify()
        nonce, delay = (await first.next_frame())["pong"]
        assert nonce == 19 and delay >= 9
        assert "pong" not in await second.next_frame()
        hub.notify()
        assert "pong" not in await first.next_frame()
    finally:
        await hub.shutdown()
        await asyncio.gather(*handlers)
