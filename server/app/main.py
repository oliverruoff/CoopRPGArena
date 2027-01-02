import asyncio
import os
import time
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field

from anyio import CancelScope
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .game import Game, game
from .inputs import combat_events
from .legacy import profiles
from .pvp_game import PvPGame, pvp_game
from .molten import MoltenCore as RaidGame
from .spire import SpireGame
from .naxx import NaxxGame


SIMULATION_INTERVAL = 0.05
SEND_TIMEOUT = 1.0


@dataclass(slots=True)
class Connection:
    ws: WebSocket
    dirty: asyncio.Event = field(default_factory=asyncio.Event)
    closed: asyncio.Event = field(default_factory=asyncio.Event)
    workers: tuple[asyncio.Task, ...] = ()
    patches: bool = False
    probe: tuple[int, float] | None = None

    def stop(self) -> None:
        for task in self.workers:
            task.cancel()


class Broadcast:
    """One public world frame, with local controls restored only for the viewer."""

    def __init__(self, state: dict):
        self.state = state
        self.revision = state.get("mapRevision", state.get("selectedArena"))
        # Enemy threat tables are server AI diagnostics. Keep them on /debug/state.
        for enemy in state.get("enemies", {}).values():
            enemy.pop("threat", None)
        self.actors = {}
        for pid, actor in state["players"].items():
            # Keep combat, movement, buffs and score visible. Other people do not
            # render this player's level-up dialogs, loadout, stats or hotkeys.
            remote = dict(actor, stats={}, abilities=[], cooldowns={})
            for field_name in ("baseStats", "abilitySlots", "lobbyUpgrades", "build"):
                remote.pop(field_name, None)
            if "pendingUpgrades" in remote:
                remote["pendingUpgrades"] = []
            self.actors[pid] = remote

    def for_viewer(self, player_id: str, events: list[dict]) -> dict:
        players = self.actors.copy()
        if player_id in players:
            players[player_id] = self.state["players"][player_id]
        return dict(self.state, you=player_id, players=players, events=events)


def actor_delta(snapshot: dict, previous: dict) -> None:
    """Keep the complete roster and local controls, patch only remote fields.

    Compare personalized packets, never the public broadcast. Restoring sight
    can remove occluded/hiddenSummons even when neither actor moved this tick.
    """
    changes, removed = {}, {}
    for pid, actor in snapshot["players"].items():
        old = previous.get(pid)
        if pid == snapshot["you"] or old is None:
            changes[pid] = actor
        elif old == actor:
            changes[pid] = {}
        else:
            changes[pid] = {k: v for k, v in actor.items() if k not in old or v != old[k]}
            if cleared := old.keys() - actor.keys():
                removed[pid] = sorted(cleared)
    snapshot["players"] = changes
    snapshot["actorDelta"] = removed


class Connections:
    """One reader and one serial writer per socket. Ticks only signal fresh state."""

    def __init__(self, world: Game | PvPGame):
        self.world = world
        self.clients: dict[str, Connection] = {}
        self.ownership = asyncio.Lock()
        self.frame: Broadcast | None = None

    def notify(self) -> None:
        self.frame = None
        # A single bit coalesces arbitrarily many ticks while a transport is busy.
        for client in self.clients.values():
            client.dirty.set()

    async def _write(self, player_id: str, client: Connection) -> None:
        revision = cursor = None
        last_ticket = None
        last_profile = None
        previous = None
        while self.clients.get(player_id) is client:
            await client.dirty.wait()
            client.dirty.clear()
            world = self.world
            async with world._lock:
                if self.frame is None:
                    self.frame = Broadcast(world._broadcast_locked())
                frame = self.frame
                newest = world._event_seq
                if cursor is not None and newest < cursor:
                    revision = cursor = None
                full = revision is None or revision != frame.revision
                events = combat_events(world.events, player_id, 20 if isinstance(world, Game) else 30, cursor)
                snapshot = world._personalize_locked(frame.for_viewer(player_id, events), player_id, full)
                viewer = world.players.get(player_id)
                profile = (viewer.legacy.digest, viewer.legacy.preference_revision) if viewer and viewer.legacy.digest else None
                if profile and profile != last_profile:
                    # Send presets only on sign-in, reconnect or rejection of an invalid edit.
                    snapshot["profileData"] = viewer.legacy.journal.preferences
                ticket = viewer.rejoin_ticket if viewer and world.match_state == "running" else None
                if ticket and ticket != last_ticket:
                    snapshot["rejoinTicket"] = ticket
                if not full:
                    snapshot.pop("reconnectToken", None)
            if self.clients.get(player_id) is not client:
                return
            current = None
            if client.patches and snapshot.get("battleground") and snapshot["matchState"] == "running":
                current = snapshot["players"]
                if not full and previous is not None:
                    actor_delta(snapshot, previous)
            # Reply only to this viewer, on the next normal snapshot. Return the
            # time waiting for the frame so that 20 Hz ticks do not inflate RTT.
            if client.probe is not None:
                nonce, received = client.probe
                client.probe = None
                snapshot["pong"] = [nonce, round((time.monotonic() - received) * 1000, 3)]
            async with asyncio.timeout(SEND_TIMEOUT):
                try:
                    await client.ws.send_json(snapshot)
                except RuntimeError as exc:
                    # Uvicorn may finish the close handshake before the reader
                    # reports a disconnect, while a final frame is in flight.
                    if not str(exc).startswith("Unexpected ASGI message 'websocket.send', after sending 'websocket.close'"):
                        raise
                    raise WebSocketDisconnect() from exc
            # Advance only after successful delivery. Never retain socket-specific
            # tokens, hidden enemies or event cursors in the common frame.
            revision, cursor, last_ticket = frame.revision, newest, ticket
            last_profile = profile
            previous = current

    async def _read(self, player_id: str, client: Connection) -> None:
        while self.clients.get(player_id) is client:
            msg = await client.ws.receive_json()
            if isinstance(msg, dict) and msg.get("type") == "ping":
                nonce = msg.get("id")
                if type(nonce) is int and 0 < nonce <= 2**53 - 1:
                    client.probe = nonce, time.monotonic()
                continue
            async with self.ownership:
                if self.clients.get(player_id) is not client:
                    return
                if isinstance(msg, dict):
                    await self.world.handle_message(player_id, msg)
                    self.frame = None

    async def serve(self, ws: WebSocket) -> None:
        await ws.accept()
        client = Connection(ws, patches=isinstance(self.world, PvPGame) and ws.query_params.get("actors") == "delta1")
        # Registration and removal share one lock. Never hold it over socket I/O.
        try:
            async with self.ownership:
                player = await self.world.add_player(ws.query_params.get("token"))
                self.frame = None
                old = self.clients.get(player.id)
                self.clients[player.id] = client
                if old:
                    old.stop()
                client.dirty.set()  # initial full snapshot travels through the same writer
                client.workers = (
                    asyncio.create_task(self._write(player.id, client)),
                    asyncio.create_task(self._read(player.id, client)),
                )
        except ValueError:
            await ws.close(code=1008)
            return
        close_code = 1000
        try:
            done, _ = await asyncio.wait(client.workers, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if not task.cancelled():
                    task.result()
        except WebSocketDisconnect:
            close_code = None
        except (OSError, TimeoutError):
            close_code = 1011
        finally:
            # Starlette may cancel the request scope immediately after a peer disconnects.
            # Finish canceling the other worker and release the player in that case too.
            client.stop()
            with CancelScope(shield=True):
                try:
                    await asyncio.gather(*client.workers, return_exceptions=True)
                    async with self.ownership:
                        if self.clients.get(player.id) is client:
                            del self.clients[player.id]
                            await self.world.remove_player(player.id)
                            self.frame = None
                        else:
                            close_code = 4001  # superseded, stop retrying in the old tab
                    if close_code is not None:
                        with suppress(WebSocketDisconnect, OSError, TimeoutError, RuntimeError):
                            async with asyncio.timeout(SEND_TIMEOUT):
                                await ws.close(code=close_code)
                finally:
                    client.closed.set()

    async def shutdown(self) -> None:
        active = list(self.clients.values())
        for client in active:
            client.stop()
        await asyncio.gather(*(client.closed.wait() for client in active))


cooperative = Connections(game)
competitive = Connections(pvp_game)
raid_game = RaidGame(profiles)
raiding = Connections(raid_game)
spire_game = SpireGame(profiles)
spire = Connections(spire_game)
naxx_game = NaxxGame(profiles)
naxx = Connections(naxx_game)
raid_worlds = {"spire": spire_game, "naxx": naxx_game}
raid_parties = {"spire": spire, "naxx": naxx}


async def game_loop() -> None:
    deadline = time.monotonic()
    while True:
        await game.tick()
        await pvp_game.tick()
        await raid_game.tick()
        await spire_game.tick()
        await naxx_game.tick()
        cooperative.notify()
        competitive.notify()
        raiding.notify()
        spire.notify()
        naxx.notify()
        # Skip missed deadlines instead of simulating a burst of ticks after a slow frame.
        deadline = max(deadline + SIMULATION_INTERVAL, time.monotonic())
        await asyncio.sleep(max(0, deadline - time.monotonic()))


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(game_loop())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task, cooperative.shutdown(), competitive.shutdown(), raiding.shutdown(),
                             spire.shutdown(), naxx.shutdown(), return_exceptions=True)


app = FastAPI(lifespan=lifespan)
origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


def test_mode() -> bool:
    return os.getenv("GAME_TEST_MODE", "false").lower() == "true"


@app.get("/debug/state")
async def debug_state():
    if not test_mode():
        raise HTTPException(status_code=404)
    return await game.snapshot()


@app.post("/debug/action")
async def debug_action(body: dict):
    if not test_mode():
        raise HTTPException(status_code=404)
    return await game.debug_action(body.get("action", ""), body.get("payload", {}))


@app.get("/debug/pvp/state")
async def debug_pvp_state():
    if not test_mode():
        raise HTTPException(status_code=404)
    return await pvp_game.snapshot()


@app.post("/debug/pvp/action")
async def debug_pvp_action(body: dict):
    if not test_mode():
        raise HTTPException(status_code=404)
    return await pvp_game.debug_action(body.get("action", ""), body.get("payload", {}))


@app.get("/debug/raid/state")
async def debug_raid_state(raid: str = ""):
    if not test_mode():
        raise HTTPException(status_code=404)
    return await raid_worlds.get(raid, raid_game).snapshot()


@app.post("/debug/raid/action")
async def debug_raid_action(body: dict, raid: str = ""):
    if not test_mode():
        raise HTTPException(status_code=404)
    world = raid_worlds.get(raid, raid_game)
    return await world.debug_action(body.get("action", ""), body.get("payload", {}))


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await cooperative.serve(ws)


@app.websocket("/ws/pvp")
async def pvp_websocket_endpoint(ws: WebSocket):
    await competitive.serve(ws)


@app.websocket("/ws/raid")
async def raid_websocket_endpoint(ws: WebSocket):
    await raid_parties.get(ws.query_params.get("raid", ""), raiding).serve(ws)
