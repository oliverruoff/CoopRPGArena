# Coop RPG Arena · Sunfall Citadel

[![Hero selection in Sunfall Citadel](media/sunfall.jpg)](media/sunfall.jpg)

Play endless co-op waves with one to five players in the browser, fight team battles on Blade Gorge, or be the last survivor in Tidevault. Both PvP modes also take place on Skyreach Highlands. Each server hosts one co-op party and one independent PvP lobby. Players only need a WebGL browser.

[Deutscher Schnellstart für den Spieleabend](docs/spielabend.md)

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

## Endless waves

1. **Class → Blessings → Ready**. Pick a hero and exactly three bonuses. Repeat a bonus, choose from **All blessings**, or take the suggested three. Use **×** to replace a single pick. Click **Ready for battle**. Everyone must ready up. A Warrior, Priest and Hunter make a straightforward first party.
2. Move with WASD. Press Space to jump, Tab to cycle enemies and Shift+Tab for allies. Click a unit or party frame to select it. Press the key on a skill's corner badge to cast. Keys 1–9 and 0 work on the number row and keypad. Q, E, R, F, G and C are alternatives for 5 through 0. V casts slot 11. In co-op, X, T, B and H cover slots 12–15. Drag skills to swap them. On a phone, use the stick and tap skills.
3. For spells such as Arrow Barrage, aim at green ground. The small central dot is the placement point and the bright ring shows the full area hit. The game explains invalid positions and lets you aim again without spending resources. Click or lift your finger on a valid spot to cast. Press Escape, right-click or tap the skill again to cancel.
4. Yellow cones show enemy sight. Cover blocks vision. A red cone means the enemy has engaged. An offensive single-target spell without a living enemy selected chooses the closest visible opponent in range. Step off striped attack zones before impact. Some bosses mark both the center and outer ring. Look for an unmarked band and follow the hint under the boss name.
5. Spend level-ups on abilities or stats. **Choose later** collapses the menu. Check for relics during the 20-second break. One relic can be equipped at a time. Vote **Next wave** to skip the rest of the break when everyone agrees.
6. Each wave waits for the previous one to clear. The first 50 waves introduce 17 regular enemies and seven bosses in a fixed order. Every fifth wave is a boss fight. At the same party size, wave 17 always brings the same formation. Critical hits and loot still vary. After wave 50 the veteran formations from 16–50 return with extra specialists, a changed marching order and bosses that borrow another boss's ability. The wave counter and difficulty continue to rise. See [balance and simulations](BALANCE.md).

Guests can save their progress in **Journal → Profile → Create profile**, even after a wipe. Copy the private recovery key before leaving. Total wave clears 1, 5 and 15 unlock one mastery point each. Redistribute up to three modest talents between runs. The journal tracks ten feats, your best wave and your relic collection. See [profiles and equipment](docs/hero-journal.md).

The settings gear controls music, sound effects, the PvE arena announcer, camera shake, resolution and automatic resolution scaling. The first click or keypress starts a quiet harp and flute theme in the lobby. Music crossfades into the orchestral score for combat, softens during breaks and switches to a separate boss theme. The announcer calls out waves, boss encounters, fallen allies and rescues. In active combat, a hero below 10% HP triggers a class-specific request for healing. A spoken request can be followed by a rescue call once that hero stays above 30% for 0.65 seconds. Multiple critical heroes share a single party alert. Warnings have an 8-second party cooldown and a 20-second cooldown per class. During quieter moments the announcer can also call out a boss reaching 15% HP or four quick kills within 3.5 seconds while the battle continues. The mix briefly lowers music and effects for speech. Set **Arena announcer** to zero to silence only the voice. All audio loads from the game server. Use `/?q=low` for lighter effects and scenery.

## Arena PvP

Use **Teams** for up to three players per side or **Free-for-all** for two to six individuals. Tap **Random arena** to choose a map or leave it on random to draw a map every round. Select **Quick build** for six skills and four attributes, or distribute ten points manually. Add training bots for practice. Co-op mastery and equipment confer no advantage. See [PvP rules, builds and rematches](docs/pvp.md).

## Classes

Drag the model in the co-op lobby to see each hero from any angle. In co-op and PvP, drag the playfield or use the arrow keys to rotate and tilt the camera. Pinch or scroll to zoom. Tap the compass or press Home to reset the view. Movement follows the camera.

Keep a thumb on the stick while tapping attacks, jumping or aiming with another finger. Stand still to cast or channel. Moving or jumping interrupts the spell. Instant abilities keep full speed.

Choose from **ten** classes. In co-op, spend a level-up to learn a skill. In PvP, pick skills before the match. The [German quick start](docs/spielabend.md#klassenfähigkeiten) lists two tactical options per class.

| Class | Role | Resource | HP | Range |
|-------|------|----------|----|----|
| [Warrior](#warrior) | Melee bruiser / tank | Rage | 162 | Melee |
| [Hunter](#hunter)  | Ranged sustained DPS | Focus | 112 | 18m |
| [Priest](#priest)  | Healer / holy caster | Mana | 103 | 18m |
| [Mage](#mage)      | Burst / control caster | Mana | 94 | 18–20m |
| [Rogue](#rogue)    | Dual-dagger assassin | Energy | 106 | Melee |
| [Druid](#druid)    | Bear / Cat shapeshifter | Mana | 118 | Hybrid |
| [Shaman](#shaman)  | Elemental caster / totems | Mana | 108 | 18m / melee |
| [Paladin](#paladin) | Two-handed holy bruiser | Mana | 132 | Melee / 14m |
| [Death Knight](#death-knight) | Frontline / disruption | Energy | 146 | Melee |
| [Warlock](#warlock) | Curses / demon control | Mana | 103 | Ranged |

### Warrior

<p align="left"><img src="media/classes/warrior.png" alt="Warrior 3D model" width="180" /></p>

A durable frontliner. Great at surviving, holding enemy attention, and smashing threats up close.

- **Starter ability:** *Strike* — direct melee hit that spends Rage for heavy physical damage.
- **Tools:** Taunting Blow, Whirlwind, Shield Wall, Concussive Slam, Charge, Thunder Clap.
- **Tactics:** Build Rage by being hit and hitting things, then unleash big melee attacks. Charge into clumps, Thunder Clap to slow them, and use Shield Wall to absorb spikes.

**Strengths**

- Highest base HP (162) and armor (32) in the game — by far the tankiest.
- Self-sufficient melee damage with built-in AoE (Whirlwind, Thunder Clap).
- Strongest single-target threat generation — pulls and holds boss aggro.
- Shield Wall gives a big absorb, letting you eat scripted bursts.

**Weaknesses**

- Slowest non-Druid-form move speed (5.0) and only melee range (2.0–2.4 m).
- No ranged pressure at all — kited by Hunter/Mage packs.
- Cooldowns are long; Whirlwind is the only sustained AoE and costs a lot of Rage.
- Damage scales purely with Attack Power, so against magic-resistant targets you fall off.

### Hunter

<p align="left"><img src="media/classes/hunter.png" alt="Hunter 3D model" width="180" /></p>

A mobile ranged damage dealer. Keeps pressure from afar with fast shots and strong uptime.

- **Starter ability:** *Power Shot* — charged ranged shot with high physical damage.
- **Tools:** Quick Shot, Multishot, Snare Trap, Adrenaline, Arrow Barrage, Explosive Shot.
- **Tactics:** Keep your distance, pop Adrenaline for burst windows, lay Snare Traps at chokepoints, and burn clumps with Multishot / Arrow Barrage / Explosive Shot.

**Strengths**

- Longest reliable range in the game (18–20 m) — can hit targets other classes can't reach.
- High sustained uptime: Quick Shot spam and Adrenaline windows melt bosses.
- Great map control with Snare Trap (AoE root on contact) and Multishot cleave.
- Crit-focused scaling (8% base) rewards Aim/Agility stat picks.

**Weaknesses**

- Squishy: only 112 HP and 14 armor — caught in melee and you're dead.
- All key shots have a cast time or cooldown; interrupted casts waste your window.
- Single-target sustained only — relies on positioning more than cooldowns.
- Resource (Focus) can starve if you spam without waiting for Power Shot payoffs.

### Priest

<p align="left"><img src="media/classes/priest.png" alt="Priest 3D model" width="180" /></p>

A holy support caster. Heals allies, deals holy damage, and can keep a group alive through pressure.

- **Starter ability:** *Heal* — holy cast that restores an ally.
- **Tools:** Smite, Renew, Sanctify, Barrier, Resurrection, Shadow Word: Pain.
- **Tactics:** Keep the party alive, peel off-healers with Barrier, drop Renew on tanks, and use Sanctify to convert incoming pressure into a group heal.

**Strengths**

- Strongest healer in the game: direct heal, HoT (Renew), AoE heal+damage (Sanctify), ally shield (Barrier), and the only *Resurrection* in the game.
- High magic resistance (18) makes you surprisingly durable against caster enemies.
- Hybrid damage toolkit: Smite, Shadow Word: Pain, and the damage half of Sanctify.
- Ranged (18 m) — you can play safely behind the frontline.

**Weaknesses**

- Lowest auto-attack damage in the game (5) and only 103 HP.
- Heal has a 1.5 s cast time — getting interrupted means a wasted GCD.
- No mobility, no escapes, no self-shield beyond ally-targeted Barrier.
- Healer threat generation is intentional (to keep enemies on you), but it makes you a permanent target.

### Mage

<p align="left"><img src="media/classes/mage.png" alt="Mage 3D model" width="180" /></p>

A fragile elemental nuker. Firebolt burns enemies over time; the full spellbook covers fire, frost, and arcane control.

- **Starter ability:** *Firebolt* — fire burst plus a 4 s burn DoT.
- **Tools:** Frostbolt, Frost Nova, Meteor, Arcane Blast, Ice Block, Arcane Missiles.
- **Tactics:** Stay at max range, layer DoTs, use Frost Nova to peel melees off you, drop Meteor on boss spawns, and panic-button Ice Block to skip lethal mechanics.

**Strengths**

- Highest spell power in the game (23) and biggest single-target nuke (Firebolt + DoT).
- Best crowd control: Frostbolt slow (3 s), Frost Nova AoE stun (2 s), and Meteor AoE damage in a huge radius (12 m).
- Ice Block is a hard 4 s immunity — the only true "I refuse to die" button in the game.
- Arcane Missiles gives a strong channeling burst window on a single target.

**Weaknesses**

- Glass cannon: lowest HP (94) and lowest armor (6) of any class.
- Almost every spell has a cast time (1.2–2.0 s) — interrupts delete your turn.
- Resource-hungry: Meteor (60 mana) and Arcane Blast (48 mana) drain your pool fast.
- Long cooldowns on the big payoffs — if you burn everything early, you have nothing left for the next wave.

### Rogue

<p align="left"><img src="media/classes/rogue.png" alt="Rogue 3D model" width="180" /></p>

A fast dual-dagger assassin. Backstep blinks behind a target for a brutal strike, while Vanish drops enemy attention for a short window.

- **Starter ability:** *Backstep* — blink behind your target and strike for heavy physical damage.
- **Tools:** Poisoned Blades, Kidney Shot, Blade Flurry, Vanish, Sprint.
- **Tactics:** Pick a priority target, Backstep behind it, layer Poisoned Blades + Kidney Shot to lock it down, then Vanish when you need to reset threat.

**Strengths**

- Highest base crit chance (12%) **and** crit multiplier (1.7×) — crits hit like a truck.
- Fastest move speed in the game (5.6) and the fastest auto-attack swing (0.8 s).
- Backstep teleports behind the target — perfect dodge plus a free positional advantage.
- Vanish (5 s) drops *all* enemy aggro, letting you reset and re-position.

**Weaknesses**

- Lowest HP of the melee classes (106) and only 10 armor.
- Backstep and Kidney Shot are short range (2.2 m) — you need to commit to melee.
- Energy regen is the only resource (12/s), so spam discipline matters.
- Squishy if you take a hit during Backstep or while waiting on cooldown; no shield, no heal, no immunity.

### Druid

<p align="left"><img src="media/classes/druid.png" alt="Druid 3D model" width="180" /></p>

A shapeshifting hybrid. Bear Form turns the druid into a durable bruiser, while Cat Form becomes a fast melee predator.

- **Starter abilities:** *Bear Form*, *Cat Form*, *Moonfire*, *Humanoid Form*.
- **Tools:** Maul (bear), Rake (cat), Rejuvenation.
- **Tactics:** Open in humanoid form with Moonfire and Rejuvenation, shift to Bear to soak or Cat to burst, then shift back when the form's window ends.

**Strengths**

- The only true hybrid: tanky in Bear (×1.35 HP, ×2.4 armor), critty in Cat (×1.45 AP, +8% crit, 0.62 s autos).
- Only class with a *free* resource — you can shift forms for almost no mana.
- Brings a ranged DoT (Moonfire) and a HoT (Rejuvenation) — the only class that can both heal *and* shapeshift.
- Scales with both Attack Power and Spell Power, so stat picks never feel wasted.

**Weaknesses**

- Master-of-none: a Warrior out-tanks you, a Rogue out-bursts you, a Priest out-heals you.
- Form change is on a 1 s GCD, so chaining Bear→Cat→Humanoid eats real time.
- Bear form reduces move speed (×0.92) and Cat form loses armor (-4 base) — both forms trade survivability for output.
- Heaviest "macro load" — you have to manage three modes, not one rotation.

### Shaman

<p align="left"><img src="media/classes/shaman.png" alt="Shaman 3D model" width="180" /></p>

A spiritual caster bonded to the elements. Calls down lightning, heals allies with totems, and wades into melee with elemental strikes.

- **Starter abilities:** *Lightning Bolt*, *Healing Wave*, *Primal Strike*.
- **Tools:** Chain Lightning, Healing Stream Totem, Searing Totem, Earthbind Totem, Frost Shock.
- **Tactics:** Stay in the backline and pelt enemies with Lightning Bolt, drop Healing Stream Totem before a wave hits, anchor a Searing Totem on the boss, and use Chain Lightning on clumps. Primal Strike covers the moments a mob gets into your face.

**Strengths**

- Hybrid damage: ranged Lightning Bolt (1.8 s cast), melee Primal Strike (instant), and the **Chain Lightning** AoE nuke (2.0 s cast, up to 3 jumps with 0.6 falloff per hop).
- **Totem toolkit** — three different summoned totems you can have up at the same time:
  - Healing Stream Totem (6 m, 15 s) — pulses heals onto the most-injured nearby ally.
  - Searing Totem (6 m, 15 s) — fire-pulses the closest enemy every 1.2 s.
  - Earthbind Totem (5 m, 12 s) — pulses a 40% slow on enemies that step inside.
- Best mobility of any caster: 5.1 move speed and an instant Primal Strike when something closes the gap.
- Frost Shock is a 0-cast-time 18 m range slow — great kiting tool.

**Weaknesses**

- Mana-hungry: Chain Lightning alone costs 55 mana and you have 120 max. Burn out and you're an auto-attack bot.
- Every meaningful ranged spell has a cast time (1.5–2.0 s). Interrupts delete your turn.
- 108 HP and 12 armor — squishier than Priest, no Resurrection, no Barrier.
- Totems die if you move away from the area, and each totem has a 16–18 s cooldown if it goes down or expires — bad positioning is punished.

### Paladin

<p align="left"><img src="media/classes/paladin.png" alt="Paladin 3D model" width="180" /></p>

A heavily armored holy bruiser with a two-handed mace. Calls down judgement, protects allies with blessings, and survives through divine miracles.

- **Starter ability:** *Judgement* — calls down a massive holy hammer from above, dealing holy damage and briefly slowing the target.
- **Tools:** Flash of Light, Consecration, Hammer of Justice, Divine Shield, Lay on Hands, Blessing of Might.
- **Tactics:** Open with Judgement, unlock Flash of Light for emergency support, use Consecration when enemies stack, save Divine Shield and Lay on Hands for lethal spikes, and keep Blessing of Might on the teammate who benefits most.

**Strengths**

- Durable melee hybrid: 132 HP, 22 armor, and 16 resistance.
- Flash of Light is a fast 0.7 s cast heal with a high 34 mana cost, giving the Paladin emergency support without replacing a real healer.
- Lay on Hands is a true full heal, including self-casts, but costs 60 mana and has a 90 second cooldown.
- Blessing of Might gives an ally +12% Attack Power and +12% Spell Power for 60 seconds with a strong visible golden buff effect.
- Judgement has a clear visual payoff: a massive holy hammer strikes down from above.
- Consecration leaves a molten holy ground effect visible for its full 4 second duration, damaging enemies in a 4 m radius.
- Hammer of Justice has a distinct stun visual and locks the target down for 2 seconds.

**Weaknesses**

- Slow movement and slow auto-attacks; the Paladin commits hard once in melee.
- Mana can run dry if you spam Flash of Light, Consecration, and Blessing together.
- Less raw tanking than Warrior and less healing throughput than Priest or Shaman.
- Long cooldowns punish panic usage.

### Death Knight

Pull an enemy into melee with Death Grip. Switch between Blood, Plague and Frost to drain life, spread poison or protect allies. Death Pact restores 25% of maximum health immediately and costs 15% over the next eight seconds. Find cover before channeling Army of the Dead. Each hit costs one of the ten possible ghouls.

### Warlock

Place a Demonic Circle before pushing forward. Cast it again within 20 m to retreat and clear slows. Choose one demon at a time. A Succubus interrupts nearby enemies with fear, giving you time to apply curses or finish a cast.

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

## Pull Published Containers

Every push builds and publishes the game containers to GitHub Container Registry:

```bash
docker pull ghcr.io/<owner>/cooprpgarena/backend:latest
docker pull ghcr.io/<owner>/cooprpgarena/client:latest
```

Replace `<owner>` with the lowercase GitHub user or organization that owns this repository.

## Verify

```bash
./scripts/verify.sh
```

Runs backend tests, frontend typecheck, frontend build, and Playwright E2E tests.

## Tech Stack

- **Server** — Python, FastAPI, WebSockets, Pydantic
- **Client** — TypeScript, Babylon.js, Vite
- **Infra** — Docker Compose
