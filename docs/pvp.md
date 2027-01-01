# PvP arena and battleground

Open `/pvp` on the same server as your friends. Everyone shares one PvP lobby. Co-op matches continue independently. The PvP server ignores journal talents and co-op gear.

## Battleground controls

Select **Battleground** and open the map picker by clicking the current map name. In either battleground, **M** toggles the map and **Ctrl+Tab** toggles the live scoreboard. Use **L** if your browser switches tabs. On touch, tap the minimap or score. Cycle enemies with **Tab** and allies with **Shift+Tab** or **Y**. Press **B** to mount or dismount and **T** to interact with the nearby objective.

In battlegrounds, ranged spells for mages, priests, warlocks, shamans and druids and friendly paladin spells gain 12% reach. Melee attacks, bows, area radii and movement abilities keep their regular ranges.

## Suncrest Basin

Join a team, choose a class and use **Quick build**. **15 vs 15** fills open slots with bots. Smaller presets and custom lineups also work. Click **Ready for battle**. Run at 7 m/s or ride at 14 m/s. Deep water forces riders to swim. Take the bridges or the shallow ford to keep your mount. Buildings provide solid cover. The banners are outdoors.

* Stand still at a banner for ten seconds to assault it. Moving or taking direct damage interrupts the attempt. Hold the contested base for 60 seconds to secure it. The previous owner can defend it with a ten-second interaction during that window.
* Only secured bases generate resources. One, two, three or four bases give a total of 10 resources every 12, 9, 6 or 3 seconds respectively. All five give 30 per second. The first team to reach 2,000 wins.
* At each 30-second wave, fallen players revive at their nearest secured graveyard or back at the keep if none are available. Each base has a random power-up that respawns after three minutes.

Run `python scripts/bake_suncrest.py` from the repository root with NumPy, SciPy and Pillow to rebuild the shared terrain. Commit the client files in `client/public/suncrest/` and both `server/app/game_data/suncrest.*` files together.

## Emberfall Vale

Select **Battleground** and join Team Blue (north) or Team Red (south). Pick a class and use **Quick build** or spend all ten points. **5 vs 5** and **10 vs 10** count humans, replace bots, and roll classes within roles. **Custom** lets you add and remove individual bots for uneven matches. Click **Ready for battle**. The first client load of the valley transfers about 15 MB.

The map faces north. Click it to enlarge it. The dotted path leads through the lower tunnels. The upper entrances, ramps and balconies are separate levels. Press **Space** or tap **Jump** while moving to leap sideways off a ramp or down a hillside. Steep slopes are one-way descents. The camera follows your character, zooms in near walls and returns to your preferred distance outside. Press **Home** to face the opposing base.

* Press **B** or tap **Mount** and stand still for two seconds to saddle your warhorse. Ride at double speed. Press again to cancel or dismount. While mounted, automatic attacks pause. Using a class ability or taking the enemy flag dismounts you. Flag carriers travel on foot.
* The bar on **Dismount** shows how much damage you can take before falling off. The limit is 20% of your maximum health per ride, after mitigation and shields. Healing does not reset it.
* Click the enemy flag, tap the prompt or press **T** within five units. Leave animal form, stealth or immunity first. Run to your stand while your own flag is there. Three captures win. Both flags reset 12 seconds after a point.
* Right-click the flag buff to hand it off. Death, disconnect, stealth and immunity also drop it. A teammate can pick it up, an opponent can return it. The previous runner has a three-second lockout. Unclaimed flags return after 15 seconds.
* Dead players revive at their team's graveyard in 30-second waves. **Speed** doubles movement speed for 10 seconds. **Restoration** restores up to 10% health and mana each second for 10 seconds and breaks on damage. **Berserking** increases damage dealt by 30% and damage received by 10% for a minute.
* The scoreboard sorts by column. Killing blows count last hits. Kills include nearby team kills within 45 units. Match honor awards 2 per credited kill, 5 per return, 35 per team capture and 50 for a win. Only wins persist on profiles.

Right-click a positive effect on your own frame to cancel it in any mode. Debuffs and other players' effects stay active.

### Touch controls

* In the lobby, switch between **Roster** and your build. In battle, move with the left stick. Drag the world to turn, pinch to zoom and tap the compass to reset the camera. Tap a spell with your other thumb. For ground spells, drag over the ground and release to cast.
* Tap **Allies** or **Foes** to open a list and select a player. Swipe to scroll on short screens. Tap the same tab again to close it. The numbers show living fighters. Tap the top flag indicators to select a carrier.
* Tap **Take** or **Return** near a flag. Tap your flag buff, then **Drop flag** to hand it off. Other removable buffs have a **Cancel buff** action. Tap the minimap for carrier names, distances, pickup timers and the option to concede.
* Under **Settings → Battlefield display & stats**, turn on ally names, health bars, detailed enemy bars or healing numbers and inspect your attributes. **Ability details** shows the spells in your build. The match keeps running while these panels are open.
* On narrow screens the final results split flags, kills, and damage and healing into tabs. Swipe through the players and tap a column header to sort.

### Rebuilding the valley

The packaged visuals and collision data work without the art tools. To change the landscape, edit the shared terrain and fortress geometry in `scripts/bake_emberfall_nav.py`, the prop kit in `scripts/emberfall_scenery.py` or the procedural surface materials in `scripts/emberfall_materials.py`. From the repository root, use a separate Python environment with NumPy, SciPy, Pillow, Numba and embreex installed.

```sh
python scripts/bake_emberfall_nav.py
python scripts/bake_emberfall.py
```

Keep `server/app/game_data/emberfall.nav` and `client/public/emberfall/vale.bin` together when deploying geometry changes. The minimap is drawn in `client/src/battleground-map.ts`. Flags and power-ups are built at runtime in `client/src/emberfall-props.ts`. No external model or image archive is required.

## Starting an arena match

1. Choose **Teams** or **Free-for-all**. Tap **Random arena** to see the maps available for that mode. With the default random selection the server draws a map at the start of each round, including rematches. Select a map to keep it for every rematch. Both mode and map lock as soon as a human is ready. Changing modes clears teams and bots while retaining human talent builds.
2. Join Blue or Red, or select **Enter arena** for free-for-all. Up to three human players can join each team. Free-for-all supports up to six human players. Bots occupy separate slots. Unassigned visitors watch the match.
3. Pick one of ten classes. Spend all ten points on up to six spells and put the rest into attributes. **Quick build** equips six spells and spends four points on attributes. Click an equipped spell to remove it or use the minus button beside an attribute to refund one point. Percentage boosts use the base value, so two health upgrades add 16% in total.
4. Drag a selected spell icon to a slot in the lobby. Tap two slots in sequence to swap them. The arena and rematches use the same assignments. Open **My builds**, enter a name and choose **Save** to keep your spells, attributes and hotkeys. Return to that class and tap a saved build to load it. Save under the same name to update it. Raids share the same library and require six spells and four attribute points. Guest builds stay in this browser. Use **Token** beside your name to [save or restore a profile](hero-journal.md) across devices.
5. Ready up. Once all participants are ready and there are at least two opposing sides, the three-second countdown starts. You then have eight seconds to cast buffs, summon pets or place traps in your cage. Costs and cooldowns apply. Warriors can spend 25 temporary rage before the gates open. The announcer calls **Fight!** as the gates lift.

Spell cards and the action bar show damage (**DMG**) in orange and resource costs in blue. Both reflect your current stats. Damage includes class modifiers and the 0.64 arena multiplier before target defenses and critical hits.

The action bar rounds to whole numbers. For example, `34+6` means 34 on impact plus 6 per tick, while `6↻` means 6 per tick with no initial hit. Hover a skill or open **Game settings → Ability details** during a match to see the breakdown.

Movement, jumps, displacement and hostile channels unlock when the gates open. A direct attack can start winding up in the cage if it finishes at or after the opening. No one takes damage during preparation.

Before attribute upgrades, mages start with 210 mana, warlocks with 180, paladins with 175, priests and shamans with 170 and druids with 165. Once the global cooldown ends, tap Ice Block again or press its hotkey to leave the ice early. Cancelling costs no mana and leaves the original spell cooldown running. Paladins cannot equip Lay on Hands in the arena.

Select **+ Bots** and switch between **Allies** and **Opponents**. Pick a class or select **Random** to roll an independent class for that bot at the start of every match, including rematches. The same class can appear more than once. Remove individuals with **×** or remove all bots with **Clear bots**. In free-for-all each bot fights alone. Large groups increase rendering and server load.

Choose a role before adding a bot or change it in the roster. **Balanced** uses the usual class rotation. **Damage** invests in attack or spell damage and pressure. **Tank** advances and protects allies. **Healer** keeps distance and prioritizes wounded allies, switching to offense when alone. Tanks can be warriors, paladins, druids or death knights. Healers can be priests, shamans, paladins or druids. **Random** rolls a class that supports the chosen role. PvP bots spend their ten points on spells and attributes suited to their role.

Bots use the same ten-point kits, resources, cooldowns and line-of-sight rules as other fighters. Priests, shamans, druids and paladins can help injured teammates or heal themselves. A cast or channel pauses automatic attacks.

When focused, healer bots try to put a pillar between themselves and their attackers. They react after a short delay and can miss the opportunity. They commit to one position briefly, so moving around the pillar can expose them again. If a wounded ally needs help, the healer will leave cover to reach them.

## Combat and terrain

Turn on **ArcHUD** in the gear menu to see your own health on the left of your fighter and your resource on the right. The usual cast bar stays in place. This optional display starts off and your browser remembers the setting for both modes.

Bear Form grants Bear Bash, which stuns nearby enemies within 3 m for 1.5 seconds. Cat Form grants Maim, a 2-second stun on one target within 2.2 m. Both come with the form for free and use the Moonfire key or the first open slot if you skipped Moonfire. Changing forms keeps their cooldowns running.

Warriors can use Execute only below 35% target health. The action button glows gold when your selected enemy is in reach, you have enough rage and the strike is ready. A priest can cast Barrier on an ally or themselves. Frost Shield protects only the mage and slows melee attackers by 25% for 2.5 seconds. The blue shield icon next to your health shows how much damage you can still absorb.

Move with WASD, jump with Space and press Tab to cycle opponents. Press Shift+Tab or Y to cycle allies. Ctrl+Tab or L toggles the live scoreboard. Select a character directly by clicking or tapping the model, nameplate or health bar. The twelve action slots use 1–7, Q, E, F, R and `<`. Press V to show or hide health and resource bars above teammates. They start hidden. Drag abilities between slots to change the order. The minimap shows your position in gold, allies in blue and visible opponents in red. A white ring identifies your target.

Click or tap an enemy portrait below the minimap to target a fighter, even off-screen. A greyed-out portrait means the fighter is down or hidden from you. The target frame shows their current and maximum resource. A matching bar under their overhead health bar tracks mana, rage, energy or focus.

In Skyreach Highlands, Blade Gorge and Duskveil Abbey, scenery between you and the camera fades to a dotted pattern around your fighter. The terrain still blocks shots.

- **Duskveil Abbey** supports both modes. A raised crypt blocks the direct path between teams. Use the four burning pillars as cover while flanking the crypt or breaking a spell's line of sight.
- **Moonwake Temple** supports both modes. Use the ramps to take either of the two high terraces. The solid ground blocks shots across it. Stand inside the active ward to reduce incoming damage by 25%. Every 12 seconds the ward switches to the opposite terrace. The HUD shows the active side and time left.
- **Skyreach Highlands** supports both modes. Four pillars form a square around the sun emblem on this floating island. The path between the gates gives ranged fighters a clear shot. To evade a spell, keep a pillar between you and the caster.
- **Blade Gorge** is a team arena with four ramps, an elevated bridge and two support pillars. Take the ramps from the lower ends. The pillars, bridge deck and ramps block shots. Clear shots along or under the bridge still work. A living priest can resurrect fallen teammates unless they conceded.
- **Tidevault** is a circular free-for-all island with six obelisks. Use the obelisks to interrupt a rival's cast or turn the corner to avoid ranged attacks.

Polymorph lasts six seconds and breaks on damage. It shares diminishing returns with Blind, Cyclone and fear effects. The second effect within eight seconds lasts half as long. Further attempts fail until eight seconds have passed since the last successful one. Thunderstorm interrupts attacks and casts when it knocks enemies back.

Mages can use **Silence** to interrupt a cast or channel from up to 16 m away. It blocks all active skills for one second even if the target is idle. Rogues must land **Kick** during a cast or channel within 2.4 m to trigger the same lockout. A missed Kick still costs energy and starts its cooldown. Both skills deal zero damage. A silenced fighter can still move and auto-attack.

In arenas the last surviving side wins. In free-for-all, every fighter is a separate side.

## Another round

**Rematch** starts another countdown once all connected human fighters agree. Builds and hotkeys carry over. Damage, deaths, cooldowns and active effects reset. **Back to Lobby** returns everyone to the selection screen. Wins appear beside players in the lobby. Profiles keep wins across sessions.

If you lose the connection, reconnect in the same browser tab within ten seconds. Your character stays vulnerable in the arena. After the grace period the server eliminates disconnected fighters. Late joiners spectate until the lobby reopens.
