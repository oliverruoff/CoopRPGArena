# Molten Core

Open **Raid** at `/raid` to play solo or with up to five friends. Add companions with **+ Bots** before everyone readies up. More fighters increase enemy health and bring extra guards. The raid has its own lobby, ten original boss encounters and a separate WebSocket at `/ws/raid`.

Use **Raid ▾** in the lobby to choose between this campaign and [Hollow Spire](hollow-spire.md). Each campaign tracks its own group and checkpoint.

## Through the vault

Choose a class and three blessings. You enter at level 4 with three upgrades to spend. Open **Raid guide** in the lobby or tap the chamber name during play to see the guards, boss attacks and phase changes. During a boss fight the HUD shows phase, target, health and attack timers. Open the guide for tactics.

Clear two packs in each of the first four chambers and three in each later chamber. Each pack fights together. Select an enemy portrait in the guide to see its tactics. Interrupt **Glass Stitch**, aim hounds away from the party and dodge the Slag Guard's knockback. A Fume Wisp killed before the pack falls leaves a blast that damages both heroes and enemies. Root enemies in the warning circle and get out. The boss appears after the final pack falls.

## Reading the floor

Raid and wave bosses are immune to stuns. Hammer of Justice, Charge and other stun attacks still deal their damage, but the boss keeps casting. Thunderstorm can interrupt the cast with its knockback. Frost Nova roots enemies without preventing attacks.

An ordinary boss special deals at least **48% of each target's maximum health** before armor, resistance, absorption and damage limits. Overlapping parts of the same cast count as one hit. Guard attacks deal 30% more, boss basic attacks 40% more and boss specials 55% more than their previous base values.

**Broad red stripes** mark a lethal attack. You have four seconds to leave the danger zone or interrupt the cast. The personal countdown turns green when you are clear. Stay clear until impact. Ordinary shields and the usual burst limit cannot save you from a lethal hit. Ice Block and Divine Shield can.

| Chamber | Boss | What to watch for |
| --- | --- | --- |
| 1 · Chainworks | Rivetmaw | Sidestep the drill and watch for a second pair of jaws. |
| 2 · Cinder Den | Cinderfang | Point the flame cone away from allies and step behind the wolf. The wolf moves and bites faster below half health. |
| 3 · Sluice of Brass | Tidecoil | Cross the jet and look for the open space inside either ring. |
| 4 · Bell Foundry | Kilnheart | Pull the boss more than 5 m from the furnaces to remove its 35% damage reduction. **Bell Toll** kills in the ring from 4 to 11 m. Move into the eye or past the rim. |
| 5 · Choir of Ash | Vesper, the Wildfire | Flame Tornado follows one player and spares its carrier. Stay more than 4 m apart until it bursts. |
| 6 · Rail Crucible | Azrak | Have the tank face Azrak away from the group. Attacks from behind deal 30% extra damage. |
| 7 · Ember Chapel | Sister Pyra | Dodge the fire waves. Interrupt the two healers she summons at half health. |
| 8 · Star Forge | Torvok | **Orbital Lock** kills in a 6 m wide lane. Step sideways. Each Rune Heat stack adds 20% to the next melee hit, up to three stacks. Switch tanks or avoid hits for 7 seconds. |
| 9 · Broken Spire | Brimwing | Dodge the landing knockback. Rebuild threat after the reset at half health. |
| 10 · Sunken Crown | Solkar, the Caldera | Leave the 4.5 m radius of **Cyan Heart**. At half health destroy both Forge Drones. Even one drone halves damage to Solkar until the final phase at 25% health. The last phase adds a lethal echo 1.6 seconds after the heart bursts. Stand between 4.5 and 8 m from the centre to avoid both. |

## Moving on

Each pack and boss grants one level on the first clear. Choose a relic after a boss. In chambers **2, 5 and 8**, one living player must quench a seal. Press **Quench** or walk into the glowing pool near the gate, then stand still for two seconds. Movement or disconnecting cancels the channel. Any living player can then lead the whole party through the north gate or press **Enter** beside the next chamber’s name. Bots cannot trigger the seal or gate. There is no time limit.

After a wipe, **Retry** restarts the current chamber with your build and relic intact. Replaying a pack grants no extra levels. Defeating Solkar wins the raid. Progress lasts for this run and leaves the co-op journal untouched.

## Local development

From the project root, run `docker compose up --build` and open [the raid lobby](http://localhost:5173/raid). For debugging, use the [separate local test server and Vite instructions](../DEVELOPMENT.md#inspect-babylonjs-through-mcp) with `GAME_TEST_MODE=true`. Keep debug access on localhost.

Start a raid in the browser, then inspect `GET /debug/raid/state` on port 8000. To jump to the eighth boss, run

```sh
curl -H 'Content-Type: application/json' -d '{"action":"raid_room","payload":{"room":8,"stage":"boss"}}' http://127.0.0.1:8000/debug/raid/action
```

`raid_room` accepts rooms 1–10 and stages `trash`, `boss` or `gate`. Posting `{"action":"raid_clear"}` to the same endpoint clears just the current fight.
