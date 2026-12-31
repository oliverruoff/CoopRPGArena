# Sunfall Citadel · Hosting and development

[Spiel und Klassen](README.md) · [Deutscher Schnellstart](docs/spielabend.md)

## Host a game night

The host needs Python 3.12+ and Node.js 22 with npm. From the project root, install the Python dependencies once in a virtual environment. The launcher installs missing client dependencies, builds the browser client and runs both modes on a single port.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -e ./server
python3 scripts/play.py
```

Open [co-op](http://127.0.0.1:8088/) or [PvP](http://127.0.0.1:8088/pvp). Stop the host with Ctrl+C. To invite friends on a trusted local network, start the host with the LAN option instead.

```sh
python3 scripts/play.py --lan
```

Share the host’s LAN address on port 8088, for example `http://192.168.1.23:8088/` or `http://192.168.1.23:8088/pvp`. Use the actual host IP. The terminal prints detected LAN addresses when available. `--lan` listens on all interfaces over plain HTTP. For remote play, use a private network or an HTTPS reverse proxy that supports WebSocket upgrades for `/ws` and `/ws/pvp`. Keep the game server private. Anyone able to reach it can join. There is no room password.

Use `--port 8089` to choose another port and `--skip-build` to reuse an up-to-date build. All players should keep using the same address for saved browser settings and sign-in. Direct launches store profiles in `server/var/profiles.sqlite3`. Preserve the database across updates. A restart ends active runs.

To listen only on localhost and one private address, use `python3 scripts/play.py --lan-ip 192.168.1.23` with the host's actual Wi-Fi address. Both addresses share the same lobbies.

## Start Development Stack

Docker Compose is an alternative to the single-port launcher. Both development and production Compose use separate persistent profile volumes. The development stack proxies sockets through Vite. Production uses nginx on port 80 via `docker compose -f docker-compose.prod.yml up --build`.

```bash
docker compose up --build
```

Open the game at:

```text
http://localhost:5173
```

Open Arena Mode at:

```text
http://localhost:5173/pvp
```

Backend health:

```text
http://localhost:8000/health
```

Stop the stack:

```bash
docker compose down
```

## Inspect Babylon.js through MCP

The development-only stdio server in [arena-mcp.mjs](client/scripts/arena-mcp.mjs) exposes `inspect_arena`. It opens an isolated Chromium page, selects an optional hero and returns a rendered frame, active meshes, frame rate and browser errors. It requires an empty, local test lobby. Keep test mode disabled for real games. Do not set `GAME_PROFILE_DB` for an inspection.

Start a separate local test server and Vite in two terminals from the project root.

```sh
cd server
GAME_TEST_MODE=true python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```sh
cd client
npm ci
npx playwright install chromium
npm run dev -- --host 127.0.0.1
```

From a third terminal, use the bundled MCP client to inspect wave one or omit `--play` for the lobby. Add `--portrait` for phone dimensions. The image is written to `client/test-results/arena.jpg`. Restart the test server between runs if the last character is still reserved.

```sh
cd client
npm run inspect -- warrior --play
```

To connect another stdio MCP client, use `node` as its executable and the absolute path to `client/scripts/arena-mcp.mjs` as the argument. Stop both test services before running Playwright. [Original artwork and prompts](media/art-direction.md) document the local image assets.

## Manual releases

Pushes do not build, publish or deploy containers. Run the checks below locally. To build a production stack from the current checkout on a new host, run the following command at the repository root.

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

For an existing deployment, keep its Compose file, project name, reverse proxy and profile volume. Update the server and client sources together from the same commit, build both images and restart the services. A restart ends active runs. Verify backend health and the public game modes after deployment.

## Verify

```bash
./scripts/verify.sh
```

Runs backend tests, frontend typecheck, frontend build, and Playwright E2E tests.

## Tech Stack

- **Server** — Python, FastAPI, WebSockets, Pydantic
- **Client** — TypeScript, Babylon.js, Vite
- **Infra** — Docker Compose
