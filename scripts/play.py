#!/usr/bin/env python3
"""Serve the built browser client and all three game modes on one trusted host."""

import argparse
from contextlib import ExitStack
import ipaddress
import os
from pathlib import Path
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / "client"
BUILD = CLIENT / "dist"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    network = parser.add_mutually_exclusive_group()
    network.add_argument("--lan", action="store_true", help="Listen on all interfaces for a trusted LAN")
    network.add_argument("--lan-ip", type=ipaddress.IPv4Address, help="Listen on localhost and a specific private IPv4 address")
    parser.add_argument("--port", type=int, default=8088)
    parser.add_argument("--skip-build", action="store_true", help="Reuse an existing client/dist")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Choose a port between 1 and 65535")
    if args.lan_ip and not any(args.lan_ip in ipaddress.ip_network(net) for net in
                              ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        parser.error("--lan-ip requires the host's private LAN address")
    os.environ["GAME_TEST_MODE"] = "false"
    sys.path.insert(0, str(ROOT / "server"))
    try:
        import uvicorn
        from fastapi.responses import FileResponse
        from fastapi.staticfiles import StaticFiles
        from starlette.middleware.gzip import GZipMiddleware
        from app.main import app
    except ModuleNotFoundError as error:
        parser.error(f"{error}. Install the server dependencies with python3 -m pip install -e ./server")

    if not args.skip_build:
        if not (CLIENT / "node_modules" / ".bin" / "vite").exists():
            subprocess.run(["npm", "ci"], cwd=CLIENT, check=True)
        subprocess.run(["npm", "run", "build"], cwd=CLIENT, check=True)
    if not (BUILD / "index.html").is_file():
        parser.error("No client build. Run without --skip-build first.")

    app.add_middleware(GZipMiddleware, minimum_size=2048, compresslevel=4)

    @app.get("/raid", include_in_schema=False)
    @app.get("/raid/", include_in_schema=False)
    @app.get("/pvp", include_in_schema=False)
    @app.get("/pvp/", include_in_schema=False)
    async def arena():
        return FileResponse(BUILD / "index.html")

    app.mount("/", StaticFiles(directory=BUILD, html=True), name="game")
    print(f"Co-op   http://127.0.0.1:{args.port}/    Raid   http://127.0.0.1:{args.port}/raid    PvP   http://127.0.0.1:{args.port}/pvp", flush=True)
    if args.lan_ip:
        # Both listeners share one game loop, lobby and profile store.
        with ExitStack() as stack:
            hosts = ("127.0.0.1", str(args.lan_ip))
            try:
                sockets = [stack.enter_context(socket.create_server((host, args.port))) for host in hosts]
            except OSError as error:
                parser.error(f"Cannot bind game server on {hosts} port {args.port}. {error}")
            print(f"LAN     http://{args.lan_ip}:{args.port}/    PvP   http://{args.lan_ip}:{args.port}/pvp", flush=True)
            print("HTTP is unencrypted. Use only on a trusted LAN.", flush=True)
            uvicorn.Server(uvicorn.Config(app, access_log=False)).run(sockets=sockets)
        return
    if args.lan:
        try:
            addresses = socket.getaddrinfo(socket.gethostname(), args.port, socket.AF_INET)
            for ip in sorted({a[4][0] for a in addresses if not a[4][0].startswith("127.")}):
                print(f"LAN     http://{ip}:{args.port}/    PvP   http://{ip}:{args.port}/pvp", flush=True)
        except OSError:
            pass
        print("Listening on all interfaces. Use your host's private LAN address. HTTP is unencrypted.", flush=True)
    # Disable access logs to keep reconnect tokens out of terminal scrollback.
    uvicorn.run(app, host="0.0.0.0" if args.lan else "127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
