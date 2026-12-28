import asyncio
import os
import time
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass, field

from anyio import CancelScope
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .game import Game, game
from .pvp_game import PvPGame, pvp_game


SIMULATION_INTERVAL = 0.05
STATIC_REFRESH_INTERVAL = 2.0
SEND_TIMEOUT = 1.0


@dataclass(slots=True)
class Connection:
    ws: WebSocket
    dirty: asyncio.Event = field(default_factory=asyncio.Event)
    closed: asyncio.Event = field(default_factory=asyncio.Event)
    workers: tuple[asyncio.Task, ...] = ()

    def stop(self) -> None:
        for task in self.workers:
            task.cancel()


class Connections:
    """One reader and one serial writer per socket. Ticks only signal fresh state."""

    def __init__(self, world: Game | PvPGame):
        self.world = world
        self.clients: dict[str, Connection] = {}
        self.ownership = asyncio.Lock()

    def notify(self) -> None:
        # A single bit coalesces arbitrarily many ticks while a transport is busy.
        for client in self.clients.values():
            client.dirty.set()

    async def _write(self, player_id: str, client: Connection) -> None:
        static_sent_at = -float("inf")
        revision = None
        while self.clients.get(player_id) is client:
            await client.dirty.wait()
            client.dirty.clear()
            full = time.monotonic() - static_sent_at >= STATIC_REFRESH_INTERVAL
            snapshot = await self.world.snapshot(player_id, include_static=full)
            current = snapshot.get("mapRevision", snapshot.get("selectedArena"))
            if not full and current != revision:
                # A new map must arrive with its geometry even between periodic refreshes.
                full = True
                snapshot = await self.world.snapshot(player_id, include_static=True)
            if self.clients.get(player_id) is not client:
                return
            async with asyncio.timeout(SEND_TIMEOUT):
                await client.ws.send_json(snapshot)
            if full:
                revision = snapshot.get("mapRevision", snapshot.get("selectedArena"))
                static_sent_at = time.monotonic()

    async def _read(self, player_id: str, client: Connection) -> None:
        while self.clients.get(player_id) is client:
            msg = await client.ws.receive_json()
            async with self.ownership:
                if self.clients.get(player_id) is not client:
                    return
                if isinstance(msg, dict):
                    await self.world.handle_message(player_id, msg)

    async def serve(self, ws: WebSocket) -> None:
        await ws.accept()
        client = Connection(ws)
        # Registration and removal share one lock. Never hold it over socket I/O.
        try:
            async with self.ownership:
                player = await self.world.add_player(ws.query_params.get("token"))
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


async def game_loop() -> None:
    deadline = time.monotonic()
    while True:
        await game.tick()
        await pvp_game.tick()
        cooperative.notify()
        competitive.notify()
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
        await asyncio.gather(task, cooperative.shutdown(), competitive.shutdown(), return_exceptions=True)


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


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await cooperative.serve(ws)


@app.websocket("/ws/pvp")
async def pvp_websocket_endpoint(ws: WebSocket):
    await competitive.serve(ws)
