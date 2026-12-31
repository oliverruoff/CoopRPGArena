"""Profile a crowded Suncrest match with real Uvicorn connections on loopback.

Run from server/ with python profile_suncrest.py. Use --full for legacy
snapshot clients. This includes JSON, WebSocket compression and delivery to
all clients, without the internet connection or the browser's rendering work.
"""
import argparse
import asyncio
import inspect
import math
import os
import random
import socket
import statistics
import time

import uvicorn
from websockets.asyncio.client import ClientConnection, connect


class Client(ClientConnection):
    received = 0

    def data_received(self, data):
        self.received += len(data)
        super().data_received(data)


def prepare(world):
    classes = ("mage", "warlock", "priest", "shaman", "rogue", "hunter")
    for i, player in enumerate(world.players.values()):
        player.team = "red" if i % 2 else "blue"
        player.class_id = classes[i % len(classes)]
        world._equip_kit_locked(player)
        player.ready = True
    world._quick_fill_locked(next(iter(world.players.values())), 15)
    world._start_match_locked()
    world.gates_open_at = time.monotonic() - 100
    # Keep both teams within sight near the Forge to exercise visibility
    # and combat updates, even when only one person connects to the game.
    for i, player in enumerate(world.players.values()):
        player.x, player.y, player.z = 10*math.sin(i), 4, 32*math.cos(i)
        opponents = [p for p in world.players.values() if p.team != player.team]
        player.target_id = opponents[i % 15].id


async def run(hub, url, viewers):
    random.seed(135)
    world = hub.world
    await world.reset()
    world.mode = "battleground"
    world._choose_arena_locked("suncrest")
    clients = []
    options = {"proxy": None} if "proxy" in inspect.signature(connect).parameters else {}
    try:
        for _ in range(viewers):
            ws = await connect(url, create_connection=Client, **options)
            clients.append(ws)
            await ws.recv()
        prepare(world)
        elapsed, cost, decoded = [], [], []
        for tick in range(125):
            start = time.perf_counter()
            if tick % 12 == 0:
                for i, player in enumerate(world.players.values()):
                    if not player.is_bot:
                        player.input = {"up" if (tick//12 + i) % 2 else "down": True}
                        world._cast_locked(player, 1, None)
                        player.hp = player.stats["maxHealth"]
            world._last_tick = time.monotonic() - .05
            await world.tick()
            sim = time.perf_counter()
            hub.notify()
            messages = await asyncio.wait_for(asyncio.gather(*(ws.recv() for ws in clients)), 3)
            delta = time.perf_counter() - start
            # Exclude first snapshots and initial compression warmup.
            if tick == 4:
                for ws in clients:
                    ws.received = 0
            if tick >= 5:
                cost.append((sim-start)*1000)
                elapsed.append(delta*1000)
                decoded.append(sum(len(m.encode()) for m in messages) / viewers)
            await asyncio.sleep(max(0, .05-delta))
        wire = sum(ws.received for ws in clients) / viewers / len(elapsed)
        print(f"{viewers} clients | simulation {statistics.mean(cost):.2f} ms mean | "
              f"tick through receipt {statistics.mean(elapsed):.2f} ms mean, "
              f"{statistics.quantiles(elapsed, n=20)[18]:.2f} ms p95, {max(elapsed):.2f} ms max | "
              f"{sum(v>50 for v in elapsed)} frames over 50 ms | "
              f"{statistics.mean(decoded):.0f} B JSON, {wire:.0f} B wire per viewer/frame")
    finally:
        await asyncio.gather(*(ws.close() for ws in clients))
        await hub.shutdown()


async def bench(full):
    os.environ["GAME_PROFILE_DB"] = ":memory:"
    from app import main

    # Start a separate server without the automatic tick loop. The benchmark
    # advances each frame and waits for every client before starting the next.
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        url = f"ws://127.0.0.1:{listener.getsockname()[1]}/ws/pvp"
        if not full:
            url += "?actors=delta1"
        engine = uvicorn.Server(uvicorn.Config(main.app, ws="websockets", log_level="error", lifespan="off"))
        service = asyncio.create_task(engine.serve(sockets=[listener]))
        try:
            while not engine.started and not service.done():
                await asyncio.sleep(.05)
            for viewers in (30, 1):
                await run(main.competitive, url, viewers)
        finally:
            engine.should_exit = True
            await service


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--full", action="store_true", help="Request full actor packets instead of patches")
    asyncio.run(bench(parser.parse_args().full))
