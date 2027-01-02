# Coop RPG Arena balance

## Equipment and armor

[Combat stats](server/app/combat_stats.py) use `raw * 100 / (100 + max(0, armor))` for all schools, including periodic and environmental damage. Debuffs change effective armor before mitigation. With 100 armor a hit deals half damage. Shields absorb the remainder after any applicable PvE burst limits.

Warriors and Paladins start with two-handed weapons. Selecting Tank in the lobby equips a one-handed weapon and shield. Druids and Death Knights switch in combat with Bear Form and Frost Presence. Each active tank generates 4× threat per point of damage in PvE. Auto-attacks for these four classes use `autoAttackDamage + 0.35 * attackPower`.

The Paladin Tank Quick build includes Avenger's Shield and Consecration. Each shield hit and each Consecration tick generates an extra 2.5× threat while tanking. Including the spell and tank multipliers, that gives 18 threat per point of damage for Avenger's Shield and 16 for Consecration. Damage Paladins keep the normal 1.8× and 1.6× spell multipliers.

In waves, level growth includes the equipped shield or active stance. In raids and PvP, percentage attribute points scale the equipped values. For these four classes, `fixedBuildPowerShare` moves 60% of the flat part of power-scaling attacks into the coefficient at the mode's starting power. This preserves the starting two-handed hit while making weapon choice and power upgrades matter. The client receives the recalculated coefficients. See [class equipment](server/app/game_data/classes.json), [stance effects](server/app/game_data/abilities.json) and [arena overrides](server/app/game_data/pvp_balance.json).

Run comparisons from `server/` with the same maps, party members and seeds.

```sh
python simulate_pve.py --waves 10 --team warrior:tank,druid,paladin --team warrior,druid,paladin
python simulate_pvp.py --tanks all --rounds 1
python simulate_pvp.py --tanks all --size 3 --rounds 1
python simulate_pvp.py --tanks mirror --size 3 --rounds 3
python simulate_molten.py --roster trio --seed 44 --retries 8
python simulate_molten.py --roster trio --seed 43 --no-dodge --retries 0
python simulate_molten.py --roster trio-no-tank --seed 43 --retries 0
```

## Shaman and Paladin support

These [spell values](server/app/game_data/abilities.json) apply before mode-specific adjustments.

- Chain Heal costs 40 mana, takes 1.5 seconds to cast and has a six-second cooldown. It heals one ally within 18 m for 30 + 0.7 × spell power, then up to two more allies at 75% and 56.25% of the original amount. Each jump looks for the nearest injured ally within 8 m and line of sight of the previous recipient. A healthy ally can carry the chain onward. Each recipient, including the caster, can receive the spell once per cast.
- Holy Shock costs 42 mana compared with 34 for Flash of Light. It is instant with a 14 m range and a six-second cooldown. It heals an ally for 30 + 0.65 × spell power or hits an enemy for 28 + 0.6 × spell power as holy damage. With no target it heals the caster.
- Blessing of Kings grants 10% more attributes. Blessing of Might grants 12% more attack and spell power. Both last five minutes and use only the global cooldown. They can coexist. Recasting either refreshes its own duration.

Shaman healer bots use Chain Heal when a jump can reach another wounded ally. Paladin healers prioritize Holy Shock below 60% health and try Lay on Hands first below 30% when available. Paladin tank bots can open an ordered raid pull with Avenger's Shield and cast Consecration in melee.

## PvP tuning

[PvP overrides](server/app/game_data/pvp_balance.json) apply to the server's arena copies of class stats and spells, including the values sent to clients. Co-op progression stays separate. A ten-point build can include up to six spells. The opening eight seconds allow preparation, with movement and damage locked. A warrior gets 25 temporary rage for this window. Spending it costs a normal cooldown and any leftover reserve expires when the gates lift.

Arena damage uses a multiplier of 0.64 before shield absorption, a further 20% reduction from 0.80. This applies to attacks against players and summons. Plague Presence derives its damage from the reduced hit. Death Pact charges 12% of maximum health over eight seconds before armor in the arena. Mages start with 210 mana and Polymorph lasts up to six seconds. Lay on Hands is unavailable.

Frost Nova deals 16 base damage in co-op or 20 in PvP, plus 35% of spell power. It roots enemies within 6 m for three seconds. They can still attack, finish casts and start new spells. Blink and Hand of Freedom can break the root in PvP.

Mage Silence (16 m, 15 mana, 15s cooldown) interrupts casts and channels and blocks new casts for one second, even against an idle target. Rogue Kick (2.4 m, 10 energy, 10s cooldown) applies that same lockout only on a successful interrupt. Both are instant, deal no damage and leave player movement and auto-attacks available. A mistimed Kick still spends energy and starts its cooldown.

Chain Lightning takes 1.5 seconds to cast and Thunderstorm interrupts attacks on knockback.

Hunters and rogues apply these multipliers once to the full hit, including power scaling. Ability modifiers also apply to periodic damage. The arena-wide multiplier still applies in PvP.

| Class | [Co-op](server/app/game_data/constants.json) auto | Co-op abilities | [PvP](server/app/game_data/pvp_balance.json) auto | PvP abilities |
| --- | ---: | ---: | ---: | ---: |
| Hunter | 0.999 | 0.975 | 0.918 | 0.95 |
| Rogue | 0.925 | 0.975 | 0.85 | 0.95 |

Barrier absorbs 52 + 0.9 × spell power for six seconds. Frost Shield absorbs 35 + 0.6 × spell power for six seconds and slows melee attackers by 25% for 2.5 seconds, including the hit that breaks it. The two shields expire independently and Frost Shield absorbs first. Execute requires strictly less than 35% target health. Bear Bash stuns within 3 m for 1.5 seconds every 16 seconds. Maim stuns one target within 2.2 m for two seconds every 14 seconds. Both druid attacks cost 12 mana and come with the form.

Run the following from `server/` to compare all 45 class pairings across the four team maps with the standard Quick builds. Each pairing plays from both sides with the same supporting classes on both teams. The simulation uses the normal server tick and bot decisions. A draw at 90 seconds scores half a win for each side.

```sh
python simulate_pvp.py --rounds 6 --size 1
python simulate_pvp.py --rounds 3 --size 2
python simulate_pvp.py --rounds 3 --size 3
```

These are repeatable bot tests for damage, healing, pathfinding and cooldown changes. They do not predict player win rates with custom builds, manual preparation or coordinated focus fire.

The specialist comparison below uses one round on each team map with a side swap against each of the ten damage classes. The 3v3 teams both include a Mage and a healing Priest. DPS and survival compare the two specialists, excluding teammates.

| Tank | Duel wins / 80 | 3v3 wins / draws / losses | 3v3 DPS, tank / opponent | Seconds alive, tank / opponent |
|---|---:|---:|---:|---:|
| Warrior | 23 | 31 / 6 / 43 | 5.5 / 9.8 | 29.2 / 23.7 |
| Paladin | 41 | 30 / 3 / 47 | 5.4 / 10.1 | 32.1 / 24.6 |
| Death Knight | 36 | 36 / 0 / 44 | 5.9 / 11.1 | 20.2 / 17.8 |
| Druid | 43 | 42 / 0 / 38 | 7.5 / 11.8 | 23.8 / 18.5 |

## Raid difficulty

Molten Core, Naxxramas and Hollow Spire share the PvP spell pool, twelve action slots and saved builds. A raid requires six spells and four attribute points. Raid characters use PvE values with 16 increments of class stat growth and raid-specific starting armor. Builds lock at the start. There are no XP, levels or mastery bonuses. Relic drops and bonuses apply only in Endless Waves.

| Class | Base armor | Tank armor before attributes |
|---|---:|---:|
| Mage | 10 | — |
| Priest | 12 | — |
| Warlock | 13 | — |
| Rogue | 17 | — |
| Hunter | 23 | — |
| Shaman | 30 | — |
| Druid | 17 | 102 in Bear Form |
| Paladin | 22 | 137 with shield |
| Death Knight | 24 | 122 in Frost Presence |
| Warrior | 24 | 104 with shield |

Most avoidable heavy attacks deal at least 327.75 raw damage in Molten Core and 241.5 in the other raids. Before shields, a 327.75-point hit costs a Paladin about 269 HP with a two-handed mace or 138 HP with a shield and hammer. The first Molten Giants have 42 base damage. Their basic strikes track a single target. Keep the tank in front and move the party out of ground effects and cones.

Raid specials cap at 84% per hit and 86% in 750 ms to limit overlapping warnings. Lethal attacks, forced control, shared damage and marked targets retain separate mechanics. Boss auto-attacks between casts deal 75% of the damage stat in Molten Core and 35% in Naxxramas and Hollow Spire. Tracked basic strikes in Molten Core and Naxxramas multiply the normal boss swing by 1.8 and 1.2 respectively.

The server applies [raidScaling](server/app/game_data/constants.json) to each encounter. Room progression uses 25% of the shared health growth and 25% of the [raid damage growth](server/app/raid.py), which tapers off after room 11. Each ally, including companions, adds 28% health for regular enemies and 86% for bosses. Solo reductions start at zero and reach 40% health and 65% damage reduction at the sixth encounter.

Enemy damage scales by 2.07× at spawn, a 15% increase from 1.80×. Fixed hits, damage floors and health-based damage use a separate 1.15× multiplier. Attacks derived from the enemy's damage stat already include the increase. Decimate still sets a health threshold.

| Enemy | Health multiplier | Damage multiplier |
|---|---:|---:|
| Regular enemies and most adds | ×2.50 | ×2.07 |
| Recurring Naxxramas adds | ×1.25 | ×2.07 |
| Bosses | ×1.25 | ×2.07 |

For two heroes, each opening Molten Giant has 380 HP. In Naxxramas, the party chooses its own wing order. Encounter scaling and elite spawns use the group's progress. Defeated posts persist through retries. Dense flocks have lower individual health and damage. Use [the offline playthrough](server/simulate_naxx.py) to compare a two-tank, two-healer party against groups missing a role.

## Current endless PvE rules

The server reads the roster, attack shapes and encounter schedule from [the game data](server/app/game_data/). Numbers in the original MVP notes below describe an earlier design.

- The [50 encounter templates](server/app/game_data/waves.json) draw from 18 regular enemies and seven bosses. Earthsplit introduces two more elemental enemies. Every fifth wave has a boss. A Bellwing accompanies the first boss, then appears in waves 8, 13 and every fifth wave thereafter. Mending Chime restores up to 110 HP after 2.4 seconds, with a 5.5-second cooldown. The Hollow Oracle restores up to 32% of an ally’s maximum HP after 1.65 seconds, with a 5.2-second cooldown. Both casts can be interrupted, require range and sight at completion, and start their cooldown on cast.
- After wave 50 the schedule loops through templates 16–50. Each ascent changes the marching order, fills smaller veteran packs to 12 with specialists and rotates through all six guest bosses before repeating a pairing. A solo boss borrows the guest's opening pattern. In a twin fight the guest joins the battle.
- The map layout, regular formations, elite slots and patrol routes are independent of loot and critical-hit rolls. At a given party size, wave 17 always starts with the same Briar Guard formation. Spawns have fixed alternate positions if players or survivors occupy their normal spots on the rim.
- Each additional participant increases regular pack size by roughly 25% up to 20 living enemies and adds 40% of the solo health allocation. Boss health scales linearly with party size. Companions count toward these increases. Spectators and disconnected players do not count at wave start. The XP divisor stops increasing at six participants.
- **Hold the line** starts on wave 4 and repeats every ten waves. The normal opening pack is followed by 2–5 reinforcements every ten seconds from 0:10 to 1:50. Groups never exceed 20 living enemies and missed spawns do not accumulate. Reinforcements exclude healers and award at most half the opening pack's XP in total. With no connected fighters the countdown pauses during the reconnect window.
- A wave has no kill deadline. After the two-minute survival timer, or at any point in an ordinary wave, clearing the field awards exactly one clear and starts a 20-second break. Survivors recover 15% health. The break doubles resource regeneration and ends early on a unanimous vote. Fallen players return at 60% health as the next wave begins.
- Starting with wave 6, each regular formation shares a health budget measured in physical damage before armor. The budget grows smoothly with wave number and party size. One multiplier adjusts the whole pack, preserving the relative durability of each role and elite. For three players, waves 21 and 22 require approximately 11,430 and 11,774 raw physical damage, a 3% increase. These figures exclude healing and overkill.
- Enemy health starts at 1× and increases by 0.20× per wave through wave 11. Subsequent health gains are 25% larger than before. At wave 25, regular packs and bosses have about 18% more health than before.
- After wave 11, health grows logarithmically, with a gradual additional increase from wave 23 through 70 and a linear continuation of that increase thereafter. Movement speed and basic attack interval adjustments are capped at +22% and −18%. From wave 8 onward, each fifth regular enemy in a formation is empowered with 30% more health and 25% more damage.
- Enemy damage grows linearly without a plateau. The multiplier before elite and ability bonuses is `1.25 + 0.20 × (wave − 1)`. It starts at 1.25× on wave 1 and reaches 3.05× on wave 10, 6.05× on wave 25 and 11.05× on wave 50. The same increase continues when the encounter schedule loops.
- Ground warnings deal triple damage to the party, including the curse applied by a Plague Cultist. Arena surges apply a further 3x multiplier against the party. Direct impacts cap at 90% of maximum health per hit and 95% including other damage in the preceding 750 ms. Auto attacks and individual curse ticks retain their 40% single-hit and 56% rolling limits. These limits apply after armor and before shield absorption.
- The Warrior enters each fresh wave with at least 20 Rage, enough for Strike. Shield users, bears and Death Knights in Frost Presence generate four times the usual threat from damage. Taunting Blow takes the lead on a single target. Healing generates half the actual healing as threat, shared across engaged enemies.
- In all modes, Mages and Priests have 14 m wands and Warlocks have 13 m wands. These weak attacks cost no mana and restore two mana per hit in PvE.
- Divine Storm heals the Paladin for 10% of the health enemies lose to that cast. Other nearby allies keep the separate spell-power heal. Blood Presence heals the Death Knight for 2% of damage dealt while active, including attacks, spells and periodic damage. Absorbed and excess damage grant no healing.
- Between casts, enemies make direct single-target attacks for 25% of their damage stat before mitigation. Outside normal attack range, wave bosses can fire a bolt while pursuing a visible target up to 24 m away. The bolt deals 75% of the boss's damage stat and shares the normal attack timer. All attacks require line of sight.
- Patrols follow routes independent of player positions. Enemies spot visible players within 11 m in waves or 12.5 m in raids, up to 55° either side of their facing. Cover and stealth prevent detection. A hit can also start combat. Sight cones are hidden. Attack telegraphs remain visible.
- A level jump takes 584 ms and peaks at 1.07 m. The first 6 m of a drop are safe. Each additional metre costs 4.5% of maximum health, measured between takeoff and landing surfaces. Landing in deep water on Suncrest prevents fall damage.
- Arena surges hit players, regular enemies and bosses once per cast. Enemies take damage after armor and share the same impact geometry as players. They try to leave warnings at their normal movement speed once free to move. A timely Frost Nova can hold them in place. Environmental kills award party XP without adding player damage, threat or personal kills.
- PvE and PvP use the same movement rules on keyboard and touch. Instant skills preserve speed. Stand still to cast or channel. Moving or jumping interrupts the spell. Casting and channeling pause the auto-attack timer until completion or interruption. The server normalizes camera-relative input and applies slows separately.
- In co-op, trees block both sight and movement. Low rocks only block walking. Jump to land on one, then walk off either side. Standing on a rock still leaves you vulnerable to attacks.
- Cat Form grants 30% movement speed. Returning from either animal form costs no mana and uses the same slot as the original shift.
- Hostile single-target casts acquire the closest valid opponent within range and line of sight if there is no living enemy selected. They respect a manual target even when it moves out of range. The cast keeps its target through the windup.
- Backstep and Shadowstep let a Rogue pass behind a regular enemy. The enemy waits 450 ms before turning to pursue the Rogue. This does not interrupt an existing cast, slow a boss or prevent a response to a different target.
- [Enemy attacks](server/app/game_data/enemy_attacks.json) use a fixed windup, at least 0.95 seconds. The server checks the center of each player's feet against the displayed circle, ring or round-ended lane at impact. Overlapping shapes in the same cast hit once. Stuns and caster deaths cancel pending attacks. A Plague Cultist's curse only ticks after the initial marked area connects.
- Below half health, boss special cooldowns shorten by 26%. The four new bosses also add a move to their rotation. A short counterplay hint accompanies each special. Arena surges warn for 2.6 seconds in the Caldera and Tide arenas, cap at 1,080 raw damage against the party and 120 against enemies, and wait for boss specials to resolve. Caldera rotates lava fissures, volcanic vents and crossing faults. Tide rotates a breaking wave, a whirlpool with a safe eye and a lightning cluster. The wave travels for 2.4 seconds after the warning and can hit each player once. The existing 9 to 15 second schedule is unchanged.

### Wave boss mechanics

The [seven bosses](server/app/game_data/bosses.json) keep their regular attacks. Their [signature moves](server/app/wave_bosses.py) run on separate cooldowns. In twin fights each boss waits for the other's special to finish, including linked attacks, rewind, landing and the drake's flight. Tanks can redirect the next attack through threat. Direction and ground targets lock when a cast starts.

| First wave | Boss | Counterplay |
|---|---|---|
| 5 | Neris | Geysers erupt after 1.95 seconds. Step out of the jets or fly up to 8 m across the room. Keep clear of the 2.65 m landing circles. After 1.25 seconds each landing hits the thrown hero and nearby allies. Overlapping crashes deal a single hit. |
| 10 | Arena Overlord | Turn him away from the party. Crown Cleaver covers 112° out to 56 m. The marked target takes 35% of the usual hit. Everyone else should get behind him before the 1.55-second windup ends. The cleave has a 2.85-second cooldown. |
| 15 | Vael | At half health, the drake takes flight for nine seconds. Bows, wands, ranged spells and ranged companions can still hit him. Melee fighters can switch to the other boss. Clear the 5.5 m landing zone during Thunderfall. |
| 20 | Thorn King | At 70% health the king summons two Heartwood Guards, each with 14% of his maximum health. Both must die to break his immunity to party attacks and arena hazards. The guards award no additional XP. |
| 30 | Aurea | Total Eclipse leaves a single safe circle with a 7 m radius near the middle. Run into it before the 5.85-second cast ends. Its location changes with each eclipse. |
| 40 | Nyx | Gravity Well pulls heroes toward the hydra at 2.2 m/s. Run outward or jump to escape the current. The core hits within 6.8 m after 3.65 seconds. |
| 50 | Orin | Time Lock records the party's positions. Leave the marks within 2.4 seconds. The spell then rewinds each marked survivor to their original position. Move again before the larger Paradox circles detonate 2.2 seconds later. |

### Raid healing

| Enemy spell | Healing per cast | Cast time | Cooldown |
| --- | ---: | ---: | ---: |
| Flamewaker Priest · Dark Mending | 90 HP | 2.4 s | 6.5 s |
| Flamewaker Healer · Greater Heal | 85 HP | 2.5 s | 7 s |
| Naxxramas · Greater Heal | 108 HP | 2.2 s | 5 s |
| Ghostlight · Soul Wick | 115 HP | 2.25 s | 5.5 s |

### Special waves

The [schedule](server/app/encounters.py) uses the actual wave number across ascents. These four encounters split the original formation's total XP among the replacement enemies.

| Waves | Encounter | Rules |
|---|---|---|
| 3, 11, 21, 31, … | Horde | Wave 3 starts with 10 half-health Goblins for a solo player. Later hordes start with 14 enemies of a single type, rotating through eight types. Regular party scaling and the 20-enemy cap apply. |
| 6, 16, 26, … | Mirror Wave | One double per party member copies their class, level, equipment role, stats and learned abilities. |
| 9, 19, 29, … | Challengers | The party faces an equal number of bots with shuffled classes and co-op builds at the corresponding players' levels. |
| 15, 30, 45, … | Twin bosses | Each boss has 60% of its usual health and deals 65% of its usual damage. Both fight at once. Specials wait for the other boss's pattern to finish, including linked attacks. The second kill awards a single wave clear and boss reward. |

[Mirror Wave and Challengers](server/app/wave_duel.py) use arena targeting and combat on the current map. The party keeps its co-op builds. Arena surges pause for these encounters.

### Changing terrain and Veyra

[Wave events](server/app/wave_events.py) repeat every 20 waves. The terrain rotates by 2.4 radians on each repeat except for the horizontal expansion of Earthsplit. Lava and fissures take 2.5 seconds to arm. Jumping, Heroic Leap and standing on a high rock avoid contact damage. The flood carries airborne heroes too. Cover returns at the start of the break.

| First wave | Event | Rules |
|---|---|---|
| 2 | High tide | Over 4.2 seconds a breaker crosses 30 m, carrying heroes, summons, enemies and pickups onto land. The dry edge then moves between 2 and 6 m beyond the center. All units stay at least 0.75 m inland. The first flood has no damaging surges. Later floods use the Tide warnings. |
| 7 | Veyra, the Skyfire | Survive 60 seconds with no cover. Veyra scatters shots, then switches to spirals at 16 seconds, fans at 33 and alternating patterns at 48. A Renewal bloom appears 5 m from the center at 16 and 33 seconds. Each uses the usual ten-second healing effect. |
| 8 | Cinder peaks | Three lava pools pulse between 3.5 and 7 m in radius. Lava hits heroes for 7.5% of maximum health. Eruptions have separate warnings. |
| 12 | The Sundering | Six radial fissures start 4 m from the center and expand from 0.67 to 1.75 m on either side of their axes. Contact costs heroes 10.5% of maximum health. |
| 13 | Earthsplit | The halves separate by 8 m each over 3.2 seconds, exposing a 16 m strip of playable basalt. A fire elemental at (0, 8) and an earth elemental at (0, −8) rise at 3.2, 8 and 13 seconds. Each pair takes 0.8 seconds to emerge. These six enemies replace six pack slots and share the regular health and XP budgets. The wave waits for the last pair even if the opening group dies early. |
| 17 | Frost gates | Fourteen crystals split the arena into lanes. They block movement and sight. Once fully formed at 2.5 seconds, the 8 m wide central lane gives heroes 65% more movement speed. |
| 18 | Elderwood | Nine ancient trees grow over 2.5 seconds. A healing zone with a 3 m radius circles the center at 6 m distance and 0.36 radians per second. It restores 4.5% maximum health per second to each hero inside. |

Lava and fissures hit the same unit at most once every 1.15 seconds. Enemies take 11.5% of maximum health before armor. Environmental kills award the usual party XP. There are no additional arena surges during The Sundering or Veyra's flight.

Veyra replaces the regular pack. Volleys grow from 9 to 12 shots, with at least 0.35 seconds between volleys. Shots arm after 0.65 seconds and hit within 0.68 m of the player's feet. Aim locks on release. A hit grants one second of protection against other fireballs. Damage starts at 5.5% of maximum health before mitigation and rises by 0.5 percentage points per repeat up to 7.5%. The timer pauses when the last human disconnects. If anyone survives, the group receives the replaced pack's XP once, including fallen allies. The flight awards no boss kill or boss loot.

### Wave pickups

[Pickups](server/app/wave_pickups.py) can drop in regular packs, Horde and Hold the line. Eligible waves roll a one-in-three chance. A successful roll picks one of the first three deaths while another enemy remains. At most one random item drops per wave and the next wave skips the roll. Boss waves, class duels, raids and PvP do not roll for drops. Veyra's two guaranteed blooms are independent of these rolls.

The item stays on the ground for 25 seconds, including breaks. After 450 ms the nearest living human player within 1.4 m and line of sight collects it. Different effects stack. Picking up the same effect refreshes its duration. Active effects survive a wave transition and expire on death.

| Effect | Duration | Rules |
|---|---|---|
| 4× damage | 5 s | Multiplies outgoing damage by four. |
| Invulnerable | 10 s | Prevents incoming damage before shield absorption. |
| 5× speed | 10 s | Multiplies movement speed by five. |
| Regeneration | 10 s | Restores 6% of maximum health immediately and every second for ten pulses. |
| Frost nova | 10 s | Slows visible enemies within 7 m by 60% once per second. The pulses follow the player. |
| Chain lightning | 10 s | Damage triggers a bolt at most once every 650 ms. It jumps to up to two more enemies. Each jump needs line of sight within 8 m of the last target and retains 65% of the previous raw damage. |

### Learning the encounters

| Wave | Encounter | Counterplay |
|---|---|---|
| 5 | Neris, the Tidecaller | Cross the lanes diagonally. Hold the clear center of the Maelstrom. |
| 10 | Arena Overlord | Spread the meteors, then sidestep the marked charge. |
| 15 | Vael and the Arena Overlord | Slip between lightning bolts. Save room to dodge the Overlord's charge. |
| 16–20 | Thornlings and the Thorn King | Leave the Thornlings' circles. Stand between the King's hedges and petals. Leave the flower's center when Uproot appears. |
| 21–30 | Sunblades, veteran Neris and Aurea | Dodge the Sunblades' crossing cuts. Neris adds parallel waves at 25 and joins Aurea at 30. Stand in the clear band between Corona's center and outer ring. |
| 31–40 | Voidstalkers, veteran Overlord and Nyx | Dodge the hounds' split fangs. The Overlord adds Aftershock at 35. At 40 sidestep three aimed breaths, hold the eye of the Abyss and leave it before Devour. |
| 41–50 | Veteran Vael, Nyx and Orin | Vael fights alongside Nyx at 45. Leave the eye before Devour. At 50 the clock strikes twice at its original center, rotating the second cross by 45 degrees. |

### Reproducing the balance check

Run from the repository root with the server's Python environment. The script starts an isolated game with guest players and a simulated clock. It does not open a port or connect to a running game.

```sh
python3 server/simulate_pve.py --waves 75 --team warrior --team warrior,priest,hunter --team warrior,priest,hunter,mage,rogue --team hunter
python3 server/simulate_pve.py --team mage --team warrior,priest,hunter --waves 10 --seed 66 --reaction 0.7
```

The first command uses seed 22 for combat and a separate pickup roll sequence, a 20 Hz simulation and decisions every 200 ms. The first run for each party ignores warning zones. The second reacts to them after 450 ms. Both pursue visible enemies, cast abilities, choose upgrades and take the first relic offered. They wait through every break and collect pickups only when their paths cross them.

| Party | Reaction | Outcome | Clears | Seconds | Damage taken | Healing | Deaths |
|---|---|---|---:|---:|---:|---:|---:|
| warrior | ignore | wipe 3 | 2 | 79 | 299 | 0 | 1 |
| warrior | 0.45s | wipe 5 | 4 | 278 | 332 | 0 | 1 |
| warrior, priest, hunter | ignore | wipe 3 | 2 | 96 | 1298 | 491 | 5 |
| warrior, priest, hunter | 0.45s | wipe 10 | 9 | 542 | 4453 | 2554 | 5 |
| warrior, priest, hunter, mage, rogue | ignore | wipe 2 | 1 | 54 | 1274 | 328 | 6 |
| warrior, priest, hunter, mage, rogue | 0.45s | wipe 6 | 5 | 348 | 2467 | 953 | 6 |
| hunter | ignore | wipe 3 | 2 | 80 | 212 | 0 | 1 |
| hunter | 0.45s | wipe 5 | 4 | 271 | 384 | 0 | 1 |

These runs compare two scripted movement policies. They do not measure human completion rates, rendering performance or network delay. The bots have exact knowledge of visible danger geometry, make simple build choices and can lose time on cover.

---

## Original MVP design notes

## 1. Balance Goals

This document defines the first playable balancing values for the MVP.

The goal of this balance version is not perfect competitive balance. The goal is to provide concrete, playable, tunable defaults so the coding agent can implement the game without inventing missing numbers.

The MVP balance should achieve:

- A full run duration of approximately 20–30 minutes.
- A clear difference between classes.
- A readable difficulty curve from wave 1 to wave 10.
- Noticeable player power growth through levels and upgrades.
- Repeated enemy types that become easier as players grow stronger.
- A healer role that feels useful but not mandatory in every possible composition.
- A warrior that can function as a tank through threat and survivability.
- A mage that provides burst damage and crowd control.
- A hunter that provides consistent ranged damage.
- A priest that can specialize toward healing or damage through upgrades.

All values in this file are initial MVP defaults and should be easy to tune.

---

## 2. Global Combat Constants

```text
serverTickRate = 20 ticks per second
stateBroadcastRate = 10-20 snapshots per second

globalCooldown = 1.0 seconds
defaultCritMultiplier = 1.5
baseCritChance = 0.05

healingThreatMultiplier = 0.5
tankThreatMultiplier = 4.0

combatRegenEnabled = true
outOfCombatRegenMultiplier = 2.0

waveBreakDuration = 15 seconds
matchTargetDuration = 20-30 minutes

maxLevel = 60
startingLevel = 1

playerCollisionRadius = 0.45
enemyCollisionRadius = 0.45
arenaRadius = 28
enemySpawnRadius = 25
playerSpawnRadius = 3
```

### Damage Mitigation Formula

Use this formula for physical and magical mitigation:

```text
finalDamage = rawDamage * (100 / (100 + mitigationValue))
```

Where:

```text
mitigationValue = armor for all damage
```

---

## 3. Player Stat Definitions

Use direct stats instead of abstract attributes.

```text
maxHealth
maxResource
attackPower
spellPower
armor
critChance
critMultiplier
moveSpeed
resourceRegen
autoAttackDamage
autoAttackInterval
autoAttackRange
```

### Movement Scale

All heroes, including bots, run at **5 m/s** in co-op, raids, arena and battlegrounds. Class, level, upgrades, builds and mastery have no effect on base speed. Effects such as Sprint, Cat Form, slows and the Emberfall Speed pickup still modify movement.

---

## 4. Class Base Stats

### 4.1 Warrior

```text
classId = warrior
resource = rage

maxHealth = 180
maxResource = 100
attackPower = 18
spellPower = 0
armor = 35
critChance = 0.05
critMultiplier = 1.5
moveSpeed = 5.0
resourceRegen = 0

autoAttackDamage = 14
autoAttackInterval = 1.6 seconds
autoAttackRange = 2.0
```

Role:
- melee fighter
- strongest baseline survivability
- can build into tank or melee damage

### 4.2 Hunter

```text
classId = hunter
resource = focus

maxHealth = 125
maxResource = 100
attackPower = 22
spellPower = 0
armor = 15
critChance = 0.08
critMultiplier = 1.5
moveSpeed = 5.0
resourceRegen = 8 focus per second

autoAttackDamage = 12
autoAttackInterval = 1.4 seconds
autoAttackRange = 18.0
```

Role:
- consistent ranged physical damage
- mobile damage dealer
- strong auto-attack uptime

### 4.3 Priest

```text
classId = priest
resource = mana

maxHealth = 115
maxResource = 170
attackPower = 0
spellPower = 20
armor = 8
critChance = 0.05
critMultiplier = 1.5
moveSpeed = 5.0
resourceRegen = 5 mana per second

autoAttackDamage = 6
autoAttackInterval = 1.8 seconds
autoAttackRange = 16.0
```

Role:
- healer or holy/shadow caster
- low physical defense
- strong support value

### 4.4 Mage

```text
classId = mage
resource = mana

maxHealth = 105
maxResource = 180
attackPower = 0
spellPower = 26
armor = 6
critChance = 0.06
critMultiplier = 1.5
moveSpeed = 5.0
resourceRegen = 5 mana per second

autoAttackDamage = 5
autoAttackInterval = 1.8 seconds
autoAttackRange = 16.0
```

Role:
- burst magic damage
- crowd control
- lower durability

---

## 5. Resource Rules

### 5.1 Rage

Used by Warrior.

```text
startingRage = 0
maxRage = 100

rageFromDamageDealt = damageDealt * 0.25
rageFromDamageTaken = damageTaken * 0.35

rageDecayOutOfCombat = 5 rage per second after 5 seconds out of combat
```

Rage does not regenerate passively.

### 5.2 Focus

Used by Hunter.

```text
startingFocus = 100
maxFocus = 100
focusRegen = 8 per second
```

Focus regenerates during combat and out of combat.

### 5.3 Mana

All six mana classes enter the match at full capacity. These are the starting values before upgrades.

| Class | Co-op | PvP |
| --- | ---: | ---: |
| Priest | 170 | 170 |
| Mage | 180 | 210 |
| Druid | 165 | 165 |
| Shaman | 170 | 170 |
| Paladin | 160 | 175 |
| Warlock | 180 | 180 |

```text
startingMana = maxMana
manaRegenInCombat = class resourceRegen
manaRegenOutOfCombat = resourceRegen * 2
```

---

## 6. Starting Abilities

Each class starts with:
- auto-attack
- active ability slot 1
- active ability slot 2

Players cannot manually reorder abilities.

### 6.1 Warrior Abilities

#### Auto-Attack: Melee Swing

```text
type = physical
targetType = enemy
range = 2.0
damage = autoAttackDamage + attackPower * 0.4
interval = 1.6 seconds
resourceEffect = gain 4 rage on hit
threatMultiplier = 1.0
```

#### Slot 1: Strike

```text
id = warrior_strike
name = Strike
targetType = enemy
range = 2.2
cooldown = 3.0 seconds
globalCooldown = true
castTime = 0
resourceCost = 20 rage
damageType = physical
damage = 24 + attackPower * 0.9
threatMultiplier = 1.0
```

#### Slot 2: Taunting Blow

```text
id = warrior_taunting_blow
name = Taunting Blow
targetType = enemy
range = 2.2
cooldown = 8.0 seconds
globalCooldown = true
castTime = 0
resourceCost = 10 rage
damageType = physical
damage = 16 + attackPower * 0.5
threatMultiplier = 3.0
forcedTargetDuration = 2.0 seconds
```

### 6.2 Hunter Abilities

#### Auto-Attack: Bow Shot

```text
type = physical
targetType = enemy
range = 18.0
damage = autoAttackDamage + attackPower * 0.35
interval = 1.4 seconds
resourceEffect = none
threatMultiplier = 1.0
```

#### Slot 1: Power Shot

```text
id = hunter_power_shot
name = Power Shot
targetType = enemy
range = 20.0
cooldown = 4.0 seconds
globalCooldown = true
castTime = 0.6 seconds
resourceCost = 30 focus
damageType = physical
damage = 34 + attackPower * 1.0
threatMultiplier = 1.0
```

#### Slot 2: Quick Shot

```text
id = hunter_quick_shot
name = Quick Shot
targetType = enemy
range = 18.0
cooldown = 2.0 seconds
globalCooldown = true
castTime = 0
resourceCost = 10 focus
damageType = physical
damage = 16 + attackPower * 0.45
threatMultiplier = 1.0
```

### 6.3 Priest Abilities

#### Auto-Attack: Holy Spark

```text
type = magical
school = holy
targetType = enemy
range = 16.0
damage = autoAttackDamage + spellPower * 0.2
interval = 1.8 seconds
resourceEffect = none
threatMultiplier = 1.0
```

#### Slot 1: Heal

```text
id = priest_heal
name = Heal
targetType = ally
range = 18.0
cooldown = 0
globalCooldown = true
castTime = 1.5 seconds
resourceCost = 22 mana
healing = 36 + spellPower * 0.9
threatMultiplier = healingThreatMultiplier
```

#### Slot 2: Smite

```text
id = priest_smite
name = Smite
targetType = enemy
range = 18.0
cooldown = 2.5 seconds
globalCooldown = true
castTime = 1.2 seconds
resourceCost = 16 mana
damageType = magical
school = holy
damage = 24 + spellPower * 0.65
threatMultiplier = 1.0
```

### 6.4 Mage Abilities

#### Auto-Attack: Arcane Spark

```text
type = magical
school = arcane
targetType = enemy
range = 16.0
damage = autoAttackDamage + spellPower * 0.2
interval = 1.8 seconds
resourceEffect = none
threatMultiplier = 1.0
```

#### Slot 1: Fireball

```text
id = mage_fireball
name = Fireball
targetType = enemy
range = 20.0
cooldown = 3.0 seconds
globalCooldown = true
castTime = 1.5 seconds
resourceCost = 24 mana
damageType = magical
school = fire
damage = 40 + spellPower * 0.9
threatMultiplier = 1.0
```

#### Slot 2: Frostbolt

```text
id = mage_frostbolt
name = Frostbolt
targetType = enemy
range = 20.0
cooldown = 4.0 seconds
globalCooldown = true
castTime = 1.2 seconds
resourceCost = 20 mana
damageType = magical
school = frost
damage = 26 + spellPower * 0.6
slowPercent = 35%
slowDuration = 3.0 seconds
threatMultiplier = 1.0
```

---

## 7. XP and Level Curve

Endless Waves characters start each run at level 1 and can reach level 60. Each level awards one choice. Each attribute can take up to eight level-up ranks, independent of lobby blessings. The two tactical abilities for each class unlock at level 10. PvP and raids use ten-point builds.

XP is group-wide. When an enemy dies, every player receives the listed XP.

Dead players also receive XP if the group survives the wave.

### XP Required Per Level

```text
Level 1 -> 2: 100 XP
Level 2 -> 3: 180 XP
Level 3 -> 4: 280 XP
Level 4 -> 5: 420 XP
Level 5 -> 6: 600 XP
Level 6 -> 7: 820 XP
Level 7 -> 8: 1080 XP
Level 8 -> 9: 1380 XP
Level 9 -> 10: 1720 XP
Level 10 -> 11: 2100 XP
Level 11 -> 12: 2520 XP
```

From level 12 on, each step costs 60 more XP than the previous step. The final step costs 5,400 XP. Reaching level 60 takes 202,720 XP in total.

For a fixed party of one to six, clearing every encounter gives level 10 on wave 11, level 12 on wave 15, level 30 around waves 39–40 and level 60 around waves 70–76.

---

## 8. Level-Up Stat Growth

Each level automatically increases base stats.

### 8.1 Warrior Growth Per Level

```text
maxHealth +18
attackPower +3
armor +3
critChance +0.003
```

### 8.2 Hunter Growth Per Level

```text
maxHealth +12
attackPower +4
armor +1
critChance +0.004
```

### 8.3 Priest Growth Per Level

```text
maxHealth +10
spellPower +4
armor +1
maxResource +5
resourceRegen +0.25
critChance +0.003
```

### 8.4 Mage Growth Per Level

```text
maxHealth +9
spellPower +5
armor +1
maxResource +6
resourceRegen +0.25
critChance +0.003
```

---

## 9. Upgrade System

On every level-up, the player chooses 1 of 3 offered upgrades.

Upgrade selection should include:
- class-specific upgrades
- occasional generic upgrades
- ability unlocks
- ability improvements

### Generic Upgrade Pool

Generic upgrades may appear for all classes.

```text
+12% maxHealth
+5% critChance
+15 armor
+15% resourceRegen
+10% autoAttackDamage
```

Generic upgrades should appear less often than class-specific upgrades.

```text
classSpecificUpgradeWeight = 80%
genericUpgradeWeight = 20%
```

### 9.1 Warrior Upgrade Pool

```text
Strike Damage +25%
Strike Rage Cost -5
Taunting Blow Cooldown -2s
Taunting Blow Threat +50%
Max Health +20%
Armor +25%
Rage From Damage Dealt +30%
Rage From Damage Taken +30%
Unlock Cleave
Unlock Shield Wall
Cleave Damage +20%
Shield Wall Cooldown -20%
```

#### Unlock: Cleave

```text
id = warrior_cleave
slot = 3
targetType = enemy
range = 2.5
cooldown = 6.0 seconds
resourceCost = 35 rage
damageType = physical
damage = 22 + attackPower * 0.7
effect = hits up to 3 enemies in front of the warrior
```

#### Unlock: Shield Wall

```text
id = warrior_shield_wall
slot = E
targetType = self
cooldown = 30.0 seconds
resourceCost = 0
effect = reduce incoming damage by 40% for 5 seconds
```

### 9.2 Hunter Upgrade Pool

```text
Power Shot Damage +25%
Power Shot Focus Cost -8
Power Shot Cast Time -0.2s
Quick Shot Damage +20%
Quick Shot Cooldown -0.5s
Focus Regeneration +20%
Auto-Attack Speed +15%
Crit Chance +6%
Unlock Piercing Shot
Unlock Trap
Piercing Shot Damage +20%
Trap Slow Duration +2s
```

#### Unlock: Piercing Shot

```text
id = hunter_piercing_shot
slot = 3
targetType = direction
range = 22.0
cooldown = 8.0 seconds
resourceCost = 35 focus
damageType = physical
damage = 28 + attackPower * 0.8
effect = damages enemies in a line
```

#### Unlock: Trap

```text
id = hunter_trap
slot = Q
targetType = ground_area
range = 12.0
cooldown = 18.0 seconds
resourceCost = 20 focus
effect = slows enemies in area by 45% for 5 seconds
```

### 9.3 Priest Upgrade Pool

```text
Heal Amount +25%
Heal Mana Cost -6
Heal Cast Time -0.25s
Smite Damage +25%
Smite Mana Cost -5
Mana Regeneration +20%
Healing Crit Chance +8%
Unlock Renew
Unlock Holy Nova
Unlock Shadow Word
Renew Duration +4s
Holy Nova Healing +20%
Shadow Word Damage +20%
```

#### Unlock: Renew

```text
id = priest_renew
slot = 3
targetType = ally
range = 18.0
cooldown = 4.0 seconds
resourceCost = 20 mana
effect = heal target for 12 + spellPower * 0.25 every second for 6 seconds
```

#### Unlock: Holy Nova

```text
id = priest_holy_nova
slot = Q
targetType = self
range = 8.0 radius
cooldown = 12.0 seconds
resourceCost = 35 mana
effect = heal allies and damage enemies around priest
healing = 22 + spellPower * 0.45
damage = 18 + spellPower * 0.35
```

#### Unlock: Shadow Word

```text
id = priest_shadow_word
slot = 3
targetType = enemy
range = 18.0
cooldown = 8.0 seconds
resourceCost = 24 mana
damageType = magical
school = shadow
effect = damage over time for 6 seconds
damagePerSecond = 10 + spellPower * 0.2
```

### 9.4 Mage Upgrade Pool

```text
Fireball Damage +25%
Fireball Mana Cost -6
Fireball Cast Time -0.25s
Frostbolt Damage +20%
Frostbolt Slow +15%
Frostbolt Slow Duration +2s
Mana Regeneration +20%
Spell Crit Chance +6%
Unlock Flame Wave
Unlock Frost Shield
Unlock Arcane Surge
Flame Wave Damage +20%
Arcane Surge Cooldown -20%
```

#### Unlock: Flame Wave

```text
id = mage_flame_wave
slot = 3
targetType = ground_area
range = 16.0
radius = 5.0
cooldown = 10.0 seconds
resourceCost = 40 mana
damageType = magical
school = fire
damage = 32 + spellPower * 0.75
effect = area damage
```

#### Unlock: Frost Shield

```text
id = mage_frost_shield
slot = first available
targetType = self
cooldown = 18.0 seconds
resourceCost = 24 mana
effect = absorb 35 + spellPower * 0.6 damage for 6 seconds
melee slow = 25% for 2.5 seconds
```

#### Unlock: Arcane Surge

```text
id = mage_arcane_surge
slot = Q
targetType = self
cooldown = 30.0 seconds
resourceCost = 0
effect = reduce mana costs by 40% and cast times by 20% for 6 seconds
```

---

## 10. Enemy Stats

Enemy values are base values before wave and player count scaling.

### 10.1 Goblin

```text
enemyId = goblin
role = basic_melee

maxHealth = 70
damage = 10
attackInterval = 1.5 seconds
attackRange = 1.6
moveSpeed = 3.8
armor = 5
xp = 35
budgetCost = 1
```

Behavior:
- chase highest threat target
- melee attack in range

### 10.2 Runner

```text
enemyId = runner
role = fast_pressure

maxHealth = 55
damage = 8
attackInterval = 1.2 seconds
attackRange = 1.5
moveSpeed = 5.8
armor = 2
xp = 45
budgetCost = 2
```

Behavior:
- prefers Priest/Mage/Hunter if no strong threat exists
- fast pressure enemy
- low durability

### 10.3 Archer

```text
enemyId = archer
role = ranged

maxHealth = 60
damage = 12
attackInterval = 2.0 seconds
attackRange = 14.0
moveSpeed = 3.2
armor = 2
xp = 60
budgetCost = 3
```

Behavior:
- keeps distance from target
- uses ranged attacks
- tries not to stand in melee range

### 10.4 Shaman

```text
enemyId = shaman
role = support

maxHealth = 75
damage = 6
attackInterval = 2.2 seconds
attackRange = 12.0
moveSpeed = 3.0
armor = 2
xp = 80
budgetCost = 4
```

Abilities:

```text
Enemy Heal:
- cooldown = 8 seconds
- range = 12
- healing = 30
- target = lowest-health nearby enemy

Enemy Buff:
- optional for MVP
- cooldown = 14 seconds
- effect = +20% damage to nearby enemies for 5 seconds
```

### 10.5 Brute

```text
enemyId = brute
role = heavy_melee

maxHealth = 180
damage = 24
attackInterval = 2.2 seconds
attackRange = 1.8
moveSpeed = 2.6
armor = 20
xp = 120
budgetCost = 5
```

Behavior:
- slow but dangerous
- high health
- high melee damage

---

## 11. Enemy Scaling

Enemy stats scale by wave number and player count.

### Wave Scaling

For normal enemies:

```text
healthMultiplier = 1.0 + (waveNumber - 1) * 0.12
damageMultiplier = 1.0 + (waveNumber - 1) * 0.08
xpMultiplier = 1.0 + (waveNumber - 1) * 0.05
```

Example wave 5:

```text
healthMultiplier = 1.48
damageMultiplier = 1.32
xpMultiplier = 1.20
```

### Player Count Scaling

Use these multipliers:

```text
1 player: enemyHealth x 0.75, waveBudget x 0.55
2 players: enemyHealth x 0.90, waveBudget x 0.80
3 players: enemyHealth x 1.00, waveBudget x 1.00
4 players: enemyHealth x 1.12, waveBudget x 1.20
5 players: enemyHealth x 1.25, waveBudget x 1.40
```

Damage should not scale strongly with player count.

```text
enemyDamagePlayerCountMultiplier = 1.0
```

---

## 12. Wave Table

This table defines the first MVP wave plan.

The implementation may either use this exact table or use it as input to a budget-based generator.

### Wave 1

```text
budget = 8
allowedEnemies = goblin
composition = 8 goblins
goal = teach basic movement and attacks
```

### Wave 2

```text
budget = 12
allowedEnemies = goblin, runner
composition = 8 goblins, 2 runners
goal = introduce fast pressure enemies
```

### Wave 3

```text
budget = 16
allowedEnemies = goblin, runner, archer
composition = 8 goblins, 2 runners, 2 archers
goal = introduce ranged enemies
```

### Wave 4

```text
budget = 22
allowedEnemies = goblin, runner, archer, brute
composition = 8 goblins, 3 runners, 2 archers, 1 brute
goal = introduce heavy enemy
```

### Wave 5

```text
budget = 28
allowedEnemies = goblin, runner, archer, brute, shaman
composition = 10 goblins, 3 runners, 2 archers, 1 brute, 1 shaman
goal = introduce support enemy
```

### Wave 6

```text
budget = 34
allowedEnemies = goblin, runner, archer, brute, shaman
composition = 10 goblins, 4 runners, 3 archers, 2 brutes
goal = pressure and positioning
```

### Wave 7

```text
budget = 42
allowedEnemies = goblin, runner, archer, brute, shaman
composition = 12 goblins, 4 runners, 3 archers, 2 brutes, 1 shaman
goal = mixed tactical wave
```

### Wave 8

```text
budget = 52
allowedEnemies = goblin, runner, archer, brute, shaman
composition = 12 goblins, 5 runners, 4 archers, 3 brutes, 1 shaman
goal = high pressure wave
```

### Wave 9

```text
budget = 64
allowedEnemies = goblin, runner, archer, brute, shaman
composition = 14 goblins, 6 runners, 4 archers, 3 brutes, 2 shamans
goal = pre-boss challenge
```

### Wave 10

```text
budget = boss
composition = final boss + periodic adds
goal = final encounter
```

---

## 13. Final Boss

### 13.1 Boss Base Stats

These values are before player count scaling.

```text
enemyId = arena_overlord
name = Arena Overlord

maxHealth = 1800
damage = 32
attackInterval = 1.8 seconds
attackRange = 2.2
moveSpeed = 3.2
armor = 20
xp = 1000
```

### Player Count Scaling

```text
1 player: bossHealth x 0.45
2 players: bossHealth x 0.70
3 players: bossHealth x 1.00
4 players: bossHealth x 1.25
5 players: bossHealth x 1.50
```

Boss damage should not scale with player count in MVP.

### 13.2 Boss Abilities

#### Ground Slam

```text
cooldown = 10 seconds
telegraphDuration = 1.5 seconds
radius = 5.0
damage = 45 magical/physical hybrid
effect = damages players in marked area
```

#### Summon Adds

```text
cooldown = 18 seconds
summons = 3 goblins + 1 runner
spawnLocation = arena edge
```

Player count scaling:

```text
1-2 players: 2 goblins
3 players: 3 goblins + 1 runner
4-5 players: 4 goblins + 2 runners
```

#### Enrage

```text
trigger = boss below 30% HP
effect = boss damage +20%, attack speed +15%
```

---

## 14. Spawn Rules

Enemies spawn near the arena edge.

```text
arenaRadius = 28
enemySpawnRadius = 25
minimumDistanceToPlayer = 8
spawnTelegraphDuration = 1 second
```

Enemies should spawn in packs, not all at once.

```text
small waves = 2 packs
medium waves = 3 packs
large waves = 4 packs
timeBetweenPacks = 8-12 seconds
```

---

## 15. MVP Tuning Notes

The first implementation is expected to need tuning.

If the game feels too easy:
- increase wave budget
- increase enemy health scaling
- increase Runner count
- increase Archer pressure
- reduce wave break healing

If the game feels too hard:
- reduce enemy damage scaling
- reduce Brute count
- reduce Runner speed
- increase player health
- increase Priest healing
- increase wave break recovery

If runs are too short:
- increase enemy health
- increase spawn pack delay
- increase boss health
- add more enemies to waves 7-9

If runs are too long:
- reduce enemy health scaling
- reduce boss health
- increase player damage growth
- increase XP gain so players level faster

---

## 16. Known Balance Risks

### Healing Threat

Healing threat can easily make the Priest too vulnerable.

Initial value:

```text
1 healing = 0.5 threat
```

If Priest gets attacked too often:

```text
reduce healingThreatMultiplier to 0.3
```

If healing has no downside:

```text
increase healingThreatMultiplier to 0.7
```

### Mage Mana

Mage may run out of mana too quickly because both starting spells cost mana.

If Mage feels resource-starved:

```text
increase mage manaRegen from 5 to 6
reduce Fireball cost from 24 to 20
reduce Frostbolt cost from 20 to 16
```

### Warrior Rage

Warrior may feel boring if rage generation is too slow.

If Warrior cannot use abilities often enough:

```text
increase rageFromDamageDealt from 0.25 to 0.35
increase rage gained from auto-attack from 4 to 6
```

### Hunter Focus

Hunter should feel consistently active.

If Hunter spams too much:

```text
reduce focusRegen from 8 to 6
increase Quick Shot cost from 10 to 15
```

If Hunter feels too slow:

```text
increase focusRegen from 8 to 10
reduce Power Shot cost from 30 to 25
```

---

## 17. Implementation Guidance

The coding agent should implement these values as structured data wherever possible.

Recommended files:

```text
server/app/game_data/classes.json
server/app/game_data/abilities.json
server/app/game_data/upgrades.json
server/app/game_data/enemies.json
server/app/game_data/waves.json
server/app/game_data/bosses.json
server/app/game_data/constants.json
```

Avoid hardcoding numeric balance values directly into game logic.

All values in this document are MVP defaults and should be easy to change.
