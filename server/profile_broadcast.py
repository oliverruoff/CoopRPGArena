"""Measure server fan-out with real worlds and JSON encoding, no open ports."""
import asyncio
import json
import math
import random
import statistics
import time
from types import SimpleNamespace
from unittest.mock import patch

from app import main
from app.game import Game
from app.pvp_game import PvPGame

FRAMES = 240


class Sink:
    def __init__(self):
        self.payload = []
        self.ready = asyncio.Event()

    async def send_json(self, packet):
        # Starlette's send_json representation, before websocket transport compression.
        self.payload.append(len(json.dumps(packet, separators=(",", ":"), ensure_ascii=False).encode()))
        self.ready.set()


async def run(pvp):
    random.seed(41)
    now = 1000.
    clock = SimpleNamespace(monotonic=lambda: now)
    with patch("app.main.time", clock), patch("app.game.time", clock), patch("app.pvp_game.time", clock):
        world = PvPGame() if pvp else Game()
        classes = ["warrior", "priest", "hunter", "mage", "rogue"]
        if pvp:
            world.arena_choice = "skyreach"
            classes.append("shaman")
        for i, hero in enumerate(classes):
            p = world.add_player_locked()
            if pvp:
                p.class_id, p.team = hero, ("red" if i % 2 else "blue")
                world._equip_kit_locked(p)
            else:
                await world.handle_message(p.id, dict(type="select_class", classId=hero))
                for stat in ("max_health", "armor", "crit"):
                    world._choose_lobby_upgrade_locked(p, stat)
            p.ready = True
        world._start_match_locked()
        if pvp:
            world.gates_open_at = now
        else:
            world.enemies.clear()
            world._start_wave_locked(7)
        for i, p in enumerate(world.players.values()):
            p.x = math.sin(i) * 1.5
            p.z = math.cos(i) * 1.5
            p.auto_attack_at = now + .3 + .08 * i
            opponents = [t for t in world.players.values() if t.team != p.team] if pvp else list(world.enemies.values())
            p.target_id = opponents[i % len(opponents)].id
        if not pvp:
            for i, enemy in enumerate(world.enemies.values()):
                enemy.x, enemy.z = math.sin(i)*4, math.cos(i)*4
                enemy.hp = enemy.max_health = 1000
                enemy.alerted = True
        hub = main.Connections(world)
        for pid in world.players:
            client = main.Connection(Sink())
            hub.clients[pid] = client
            client.workers = (asyncio.create_task(hub._write(pid, client)),)
        times = []
        for tick in range(FRAMES):
            now = 1000 + tick * .05
            for i, p in enumerate(world.players.values()):
                p.hp = p.stats["maxHealth"]
                if tick % 40 == i:
                    p.resource = p.stats["maxResource"]
                    await world.handle_message(p.id, dict(type="cast_ability", abilitySlot=1))
            await world.tick()
            started = time.perf_counter()
            hub.notify()
            async with asyncio.timeout(1):
                for client in hub.clients.values():
                    await client.ws.ready.wait()
                    client.ws.ready.clear()
            times.append((time.perf_counter()-started) * 1000)
        sizes = [size for client in hub.clients.values() for size in client.ws.payload[1:]]
        for client in hub.clients.values():
            client.stop()
        await asyncio.gather(*(client.workers[0] for client in hub.clients.values()), return_exceptions=True)
        print(f"{'PvP' if pvp else 'PvE'}  {len(hub.clients)} clients | {world._event_seq} events | "
              f"{statistics.mean(sizes):,.0f} B/viewer/frame after handshake | "
              f"{statistics.median(times):.2f} ms median, {statistics.mean(times):.2f} ms mean, "
              f"{statistics.quantiles(times, n=20)[18]:.2f} ms p95 per broadcast")


if __name__ == "__main__":
    asyncio.run(run(False))
    asyncio.run(run(True))
