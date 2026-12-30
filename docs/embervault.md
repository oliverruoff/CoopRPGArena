# Molten Core

Open **Raid** at `/raid` to play solo or with up to five friends. Add companions with **+ Bots** before everyone readies up. More fighters increase enemy health and bring extra guards. The raid has its own lobby, ten original boss encounters and a separate WebSocket at `/ws/raid`.

## Through the vault

Choose a class and three blessings. You enter at level 4 with three upgrades to spend. Open **Raid guide** in the lobby or tap the chamber name during play to see the guards, boss attacks and phase changes.

Clear two packs in each of the first four chambers and three in each later chamber. Each pack fights together. Interrupt **Glass Stitch** to stop a Glass Seer from healing its allies. The boss appears only after the final pack falls.

| Chamber | Boss | What to watch for |
| --- | --- | --- |
| 1 · Chainworks | Rivetmaw | Sidestep the drill and watch for a second pair of jaws. |
| 2 · Glass Gardens | Velka | Run away from the point where the crystal beams meet. |
| 3 · Sluice of Brass | Tidecoil | Cross the jet before the return currents arrive. |
| 4 · Bell Foundry | Kilnheart | Lure Kilnheart more than 5 m from the furnaces. A linked furnace reduces incoming damage by 35%. |
| 5 · Choir of Ash | Vesper | Spread out for Ash Chorus. Interrupt the Seer at half health. |
| 6 · Rail Crucible | Azrak | Have the tank face Azrak away from the group. Attacks from behind deal 30% extra damage. |
| 7 · Spore Cistern | Mycelia | Leave the spore trail and watch for the ticks. |
| 8 · Star Forge | The Orrery | Stand in the clear bands between orbits. |
| 9 · Broken Spire | Brimwing | Dodge the dive, then slip between the wing trails. |
| 10 · Sunken Crown | Solkar, the Caldera | Destroy both Forge Drones at half health. Even one drone halves damage to Solkar until the final phase at 25% health. |

Each pack and boss grants one level on the first clear. Choose a relic after a boss, then have one living player walk through the north gate or press **Enter** beside the next chamber’s name. The whole party travels together. Bots cannot trigger the gate and there is no countdown.

After a wipe, **Retry** restarts the current chamber with your build and relic intact. Replaying a pack grants no extra levels. Defeating Solkar wins the raid. Progress lasts for this run and leaves the co-op journal untouched.

## Local development

From the project root, run `docker compose up --build` and open [the raid lobby](http://localhost:5173/raid). For debugging, use the [separate local test server and Vite instructions](../DEVELOPMENT.md#inspect-babylonjs-through-mcp) with `GAME_TEST_MODE=true`. Keep debug access on localhost.

Start a raid in the browser, then inspect `GET /debug/raid/state` on port 8000. To jump to the eighth boss, run

```sh
curl -H 'Content-Type: application/json' -d '{"action":"raid_room","payload":{"room":8,"stage":"boss"}}' http://127.0.0.1:8000/debug/raid/action
```

`raid_room` accepts rooms 1–10 and stages `trash`, `boss` or `gate`. Posting `{"action":"raid_clear"}` to the same endpoint clears just the current fight.
