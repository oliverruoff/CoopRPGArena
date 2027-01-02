import { buildCage } from "./pvp-cage";
import { installBattlegrounds, battlegroundSurface } from "./emberfall";
import { skyreachAir } from "./skyreach-air";
import { deathGrip, pullPosition, seal } from "./rune-effects";
import { cinnamonRoll } from "./cinnamon-roll";
import { spellEffects } from "./spell-effects";
import { battleMagic } from "./battle-magic";
import { ArcRotateCamera, Color3, Color4, DirectionalLight, Engine, HemisphericLight, Matrix, Mesh, MeshBuilder, Quaternion, Scene, ShaderMaterial, StandardMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import "./style.css";
import { renderSharedPartyFrame, updateSmoothCastBar } from "./shared-combat-ui";
import { adaptPvpSnapshot, installPvpLobby, interactableFlag, isPvpMode, pvpWsUrl, renderPvpLobby, renderPvpRound, type PvpState } from "./pvp-mode";
import { installOrbit } from "./orbit";
import { travelButtons, updateTravel } from "./travel";
import { createWarhorse, hoofBeat } from "./warhorse";
import { KillCallouts } from "./announcer";
import { failures as castFailures, installGroundAim } from "./ground-aim";
import { bindContact, bindCombatButton, bindTouchTap } from "./combat-input";
import { actionSlot, arenaKeys, coopKeys, installMatchStatsHold, keyHtml, matchStatsShortcut } from "./action-keys";
import { installPvpTerrain, resetPvpNames as resetNameplates, placePvpName as placeNameplate } from "./pvp-terrain";
import "./pvp-unified.css";
import { arenaField } from "./arena-field";
import { createWaveEvents } from "./wave-events";
import { strikeRGB, dangerField, insideZone, localWarning, type Danger } from "./danger";
import { sculptEnemy } from "./foes";
import { isRaidMode, installRaid, type RaidState, type RaidChapter } from "./raid-mode";
import { inSpire, inNaxx, raidTitle } from "./raid-campaign";
import { preloadRaidCinematic, startRaidCinematic } from "./raid-cinematic";
import { sculptSpireEnemy } from "./spire-foes";
import { createNaxxTerrain } from "./naxx-terrain";
import { createMoltenTerrain } from "./molten-terrain";
import { naxxSurface, type NaxxFloor } from "./naxx-layout";
import { sculptNaxxEnemy } from "./naxx-foes";
import "./spire.css";
import "./naxx.css";
import "./molten-map.css";
import { moltenSize, sculptRaidEnemy } from "./raid-foes";
import { createRaidTerrain } from "./raid-terrain";
import { createRaidLinks } from "./raid-links";
import { raidArrival } from "./raid-arrival";
import { installRaidWarnings } from "./raid-warnings";
import { createRaidSeal } from "./raid-seal";
import { attachRaidTornado } from "./raid-tornado";
import { createDruidFormModel, animateBeast } from "./beasts";
import { combatFx } from "./combat-fx";
import { combatLight } from "./combat-light";
import { techniques, smooth, type Action } from "./techniques";
import { createHero, poseHero } from "./heroes";
import { makePlinth } from "./hero-stage";
import { createSanctum, regions, type Region } from "./sanctum";
import { installLegacy, openProfile, receiveProfile, renderLegacy, resumeLegacy, updatePlayerName, type LegacyState } from "./legacy";
import { savedName, syncPreferences, type ProfileData } from "./profile-data";
import type { ArmorSet } from "./armor-sets";
import { companionMeshes, type Summon } from "./companions";
import { sigil, concealedFrom, frostNovaRemaining, silenceRemaining } from "./special-spells";
import { updateEncounter, type Wave } from "./battle-ui";
import { installDeathRecap, type DamageHit } from "./death-recap";
import { createWavePickups, showWaveBuffs, wavePower, type WaveBuff } from "./wave-pickups";
import { botRoleLabel, installBotPicker } from "./bot-picker";
import { installRejoin } from "./rejoin";
import { Soundtrack, gameMusic, type Sample } from "./soundtrack";
import { createBossEffects, type BossState } from "./boss-effects";
import { createPerformanceMeter } from "./performance-meter";
import { applyVisuals, visuals } from "./visuals";
import { settings, installSettings, mobileGraphics, type EndMatchVote } from "./settings";
import { installArcHud, type ArcTarget } from "./arc-hud";
import { allyBarHeight, toggleAllyHealthBars, updateAllyHealthBar } from "./ally-health";
import { FrameBudget } from "./frame-budget";
import { tree, rock, groundedShadows } from "./grove";
import { waveFighter } from "./foliage";
import { BridgeCutout, waveCutout } from "./arena-visibility";
import { createParticles } from "./particles";
import "./sunfall.css";
import "./combat-hud.css";
import "./target-hud.css";
import { showTarget, showResource, resourceLabel, sweep, remainingTime, numberKind, portraitNumbers } from "./target-hud";
import { slamFrame, leapFrame, jumpFrame, jumpStart, verticalOffset } from "./jump";
import { makeFooting, paintFooting, pickFooting } from "./footing";
import { fearSkull, finishFearFrame } from "./fear";
import { updateBond } from "./dark-heroes";
// import { updateSight } from "./sight";
import { prepareHero } from "./preparation";
import { armorReduction, combatRolePicker, renderCombatRole, roleLabel, type CombatRole } from "./combat-role";
import { installRaidBuild } from "./raid-build";
import { buildPanel, type BuildState } from "./pvp-mode";
import "./preparation.css";
import "./raid.css";
import "./ability-values.css";
import "./battleground-touch.css";
import { abilityCastTime, abilityCooldown, abilityCost, abilityMetrics, abilityValues, autoAttackPreview, formAbilityStats, hotbarStrip, updateHotbarValues } from "./ability-values";
import { createDamageMeter } from "./damage-meter";
import { mountPartyHud } from "./combat-hud";

type Vec = { x: number; z: number; y?: number };
type CastState = { name?: string; hint?: string; abilityId: string; targetId: string | null; duration: number; remaining: number; progress: number };
type AutoAttackState = { remaining: number; interval: number; progress: number };
type ActiveEffect = { id: string; abilityId: string; sourceId: string; kind: "buff" | "debuff"; duration: number | null; remaining: number | null; permanent: boolean; stacks: number };
type PlayerState = { armorSet?: ArmorSet; waveBuffs?: WaveBuff[]; combatRole?: CombatRole; build?: string[]; mounted?: boolean; mountHealth?: number; executeReady?: boolean; isBot?: boolean; randomClass?: boolean; botRole?: string; team?: string | null; summons?: Summon[]; occluded?: boolean; leapTime?:number; petPosition?:Vec; petFacing?:number; presence?:string; pet?:string; feared?:boolean; stunRemaining?: number; damageDealt?: number; waveDamage?: number; charging?: boolean; nextWaveReady?:boolean; relic?: string; pendingUpgradeCount?: number; id: string; name: string; classId: string | null; ready: boolean; spectator?: boolean; hp: number; maxHealth: number; resource: number; maxResource: number; resourceType: string | null; level: number; xp: number; xpToNextLevel?: number; dead: boolean; targetId: string | null; allyTargetId: string | null; position: Vec; facing: number; jumping: boolean; jumpProgress: number; jumpBase?: number; jumpTime?: number; jumpLift?: number; aiming?: boolean; abilities: string[]; abilitySlots?: Record<string, number>; cooldowns: Record<string, number>; globalCooldown: number; autoAttack: AutoAttackState; pendingUpgrades: Upgrade[]; stats: Record<string, number>; baseStats?: Record<string, number>; shield?: number; shieldRemaining?: number; casting: CastState | null; stealthed?: boolean; stealthRemaining?: number; iceBlocked?: boolean; sprinting?: boolean; activeBuffs?: Array<{ abilityId: string; remaining: number }>; activeEffects?: ActiveEffect[]; form?: string | null; formSkillReplaces?: string | null; lobbyUpgradePoints?: number; lobbyUpgrades?: Upgrade[] };
type EnemyState = BossState & { distant?: boolean; hitRadius?: number; modelSize?: number; feared?:boolean; stunRemaining?: number; elite?: boolean; phase?: number; targetId?: string; id: string; type: string; name: string; hp: number; maxHealth: number; position: Vec; boss: boolean; alerted?: boolean; facing?: number; activeEffects?: ActiveEffect[]; casting?: CastState | null };
type MapObject = { fullRadius?: number; id: string; type: string; x: number; z: number; radius?: number; width?: number; depth?: number; blocksSight?: boolean; variant?: number; rotation?: number };
type GroundEffect = Danger & { id: string; type: string; sourceId?: string; abilityId?: string; x: number; z: number; radius: number; remaining?: number; totemType?: string };
type Upgrade = { rank?: number; maxRank?: number; id: string; name: string; choiceType?: string; abilityId?: string; description?: string; stat?: string; mode?: string; value?: number };
type ClassData = { tankThreatMultiplier?: number; id: string; name: string; description: string; resourceType: string; startingResource: number; baseStats: Record<string, number>; statGrowth: Record<string, number>; startingAbilities: string[]; arenaDamageMultiplier?: number; damageMultipliers?: { auto: number; ability: number }; wand?: { school: string; pveScaling: number; pveMana: number } };
type Ability = { pveLevel?: number; formSkill?: boolean; id: string; name: string; classId: string; slot: number; targetType: string; cooldown: number; resourceCost?: { type: string; amount: number }; castTime?: number; range?: number; requiredForm?: string; description?: string; effects?: Array<{ type: string; amount?: number; percent?: number; school?: string; scaling?: { stat: string; coefficient: number }; duration?: number; tickInterval?: number; slowPercent?: number; angle?: number; radius?: number; multiplier?: number; add?: number; stat?: string; center?: string; behindDistance?: number; stopDistance?: number; stunDuration?: number; form?: string; damageMultiplier?: number; healingMultiplier?: number; statMultipliers?: Record<string, number>; statAdds?: Record<string, number> }> };
type CombatEvent = Partial<Danger> & { chainFromId?: string; chainIndex?: number; facing?: number; action?: string; team?: string; kind?:string; y?:number; firstBlood?:boolean; streak?:number; killerClass?:string; id: number; type: string; sourceId?: string; targetId?: string; abilityId?: string; castTime?: number; duration?: number; amount?: number; mana?: number; school?: string; status?: string; critical?: boolean; x?: number; z?: number; radius?: number };
type MatchStats = { name: string; classId: string | null; spectator: boolean; level: number; damageDealt: number; healingDone: number; healingReceived: number; damageTaken: number; kills: number; deaths: number; biggestHit: number };
type Snapshot = { deathRecap?: DamageHit[]; attributes?: BuildState["attributes"]; buildPoints?: number; moltenFloors?: NaxxFloor[]; naxxFloors?: NaxxFloor[]; endMatchVote?: EndMatchVote; raid?: RaidState; raidGuide?: RaidChapter[]; mode?: string; arenaRadius?: number; enemyVision?: {range: number; halfAngle: number}; legacy?: LegacyState; type: string; you: string; reconnectToken?: string; matchState: string; countdown: number | null; players: Record<string, PlayerState>; enemies: Record<string, EnemyState>; mapObjects: MapObject[]; mapRevision?: number; groundEffects?: GroundEffect[]; wave: Wave & { zone?: Region }; abilities: Record<string, Ability>; classes: Record<string, ClassData>; upgrades: Upgrade[]; events: CombatEvent[]; matchStats: Record<string, MatchStats> };
type IncomingSnapshot = Omit<Snapshot, "mapObjects" | "abilities" | "classes" | "upgrades" | "matchStats"> & { mapObjects?: MapObject[]; abilities?: Record<string, Ability>; classes?: Record<string, ClassData>; upgrades?: Upgrade[]; matchStats?: Record<string, MatchStats>; reconnectToken?: string; profileData?: ProfileData | null };

const classInfo: Record<string, { name: string; description: string }> = {
  deathknight: {name:"Death Knight",description:"Pull enemies into your runeblade. Blood heals, Plague poisons and Frost hardens your armor."},
  warlock: {name:"Warlock",description:"Terrify enemies, harvest curses and bind an imp or a void warden to your side."},
  warrior: { name: "Warrior", description: "Wield a two-handed axe for damage or a sword and shield to tank." },
  hunter: { name: "Hunter", description: "A mobile ranged damage dealer. Keeps pressure from afar with fast shots and strong uptime." },
  priest: { name: "Priest", description: "A holy support caster. Heals allies, deals holy damage, and can keep a group alive through pressure." },
  mage: { name: "Mage", description: "A fragile elemental nuker. Firebolt burns enemies over time. Frostbolt can be learned later to help the team kite." },
  rogue: { name: "Rogue", description: "A fast dual-dagger assassin. Backstep blinks behind a target for a brutal strike, while Vanish drops enemy attention for a short window." },
  druid: { name: "Druid", description: "Shift between four forms. Tank as a bear, hunt as a cat, heal as a treant or call down stars as an owl." },
  shaman: { name: "Shaman", description: "A spiritual caster bonded to the elements. Calls down lightning, heals allies with totems, and wades into melee with elemental strikes." },
  paladin: { name: "Paladin", description: "Wield a two-handed mace for damage or a hammer and shield to tank. Protect allies with holy magic." }
};
const classPresentation: Record<string, { role: string; fantasy: string; glyph: string; color: string; profile: [number, number, number, number] }> = {
  deathknight: {role:"Rune Knight",fantasy:"Command the grave",glyph:"D",color:"#da3858",profile:[88,75,38,33]},
  warlock: {role:"Demon Binder",fantasy:"Harvest their souls",glyph:"W",color:"#b990ed",profile:[42,89,51,35]},
  warrior: { role: "Damage / Tank", fantasy: "Break the line", glyph: "W", color: "#d48a4a", profile: [64, 86, 28, 48] },
  hunter: { role: "Ranged DPS", fantasy: "Never stop hunting", glyph: "H", color: "#8fc957", profile: [48, 78, 32, 82] },
  priest: { role: "Healer", fantasy: "Keep hope alive", glyph: "P", color: "#f2d77d", profile: [42, 48, 100, 45] },
  mage: { role: "Burst Caster", fantasy: "Command the elements", glyph: "M", color: "#56c8f2", profile: [28, 98, 45, 62] },
  rogue: { role: "Assassin", fantasy: "Strike from the shadows", glyph: "R", color: "#f0dc45", profile: [38, 92, 18, 100] },
  druid: { role: "Shapeshifter", fantasy: "Adapt and overcome", glyph: "D", color: "#f28a31", profile: [78, 64, 72, 72] },
  shaman: { role: "Elemental Support", fantasy: "Call the storm", glyph: "S", color: "#438cef", profile: [58, 76, 78, 54] },
  paladin: { role: "Damage / Tank", fantasy: "Stand in the light", glyph: "P", color: "#ee80b5", profile: [60, 82, 74, 36] }
};
const enemyAbilityNames: Record<string, string> = {
  spire_restore: "Soul Wick", spire_fuse: "Short Fuse", spire_jaws: "Venom Maw",
  spire_pollen: "Moon Dust", spire_decay: "Last Bloom", spire_blight: "Blight",
  mc_frenzy: "Frenzy", mc_rekindle: "Rekindle", mc_split: "Split", mc_banish: "Banish",
  mc_heat: "Core Heat",
  mc_reflection: "Magic Reflection", mc_reflected: "Reflected Spell", mc_pyro_burn: "Pyroblast",
  mc_mana_burn: "Mana Burn", mc_magma_bond: "Magma Bond", mc_inspire: "Inspire", mc_dampen: "Dampen Magic",
  enemy_swing: "Cleave", enemy_volley: "Piercing Shot", enemy_bolt: "Spellbolt",
  enemy_fire_seed: "Fireseed", enemy_kiln: "Cinder Ring", enemy_stone_fork: "Splintering Fault",
  enemy_charge: "Charge", enemy_pierce: "Impale", enemy_ice_ring: "Ice Ring",
  enemy_quake: "Earthshatter", enemy_mend: "Dark Mend", enemy_chime: "Mending Chime", enemy_bombs: "Powder Keg",
  enemy_reap: "Soul Dive", boss_tidal_cross: "Tidal Cross", boss_maelstrom: "Maelstrom",
  boss_triple_meteor: "Triple Meteor", boss_fault: "Sundering Fist", boss_fork: "Forked Lightning",
  boss_tempest: "Tempest", arena_lava: "Lava fissure", arena_tide: "Breaking wave",
  arena_vines: "Thorn rush", arena_eruption: "Volcanic vents", arena_fault: "Fault lines",
  arena_maelstrom: "Maelstrom", arena_tempest: "Stormcall",
  boss_geyser: "Geyser", boss_crash: "Riptide Crash", boss_cleave: "Crown Cleaver",
  boss_dive: "Thunderfall", boss_heartwood: "Heartwood Ward", boss_vortex: "Gravity Well",
  boss_eclipse: "Total Eclipse", boss_time_lock: "Time Lock", boss_paradox: "Paradox",
  enemy_small_meteor: "Meteor",
  enemy_withering_curse: "Withering Curse",
  enemy_flame_burst: "Flame Burst",
};
const SNAPSHOT_INTERVAL_MS = 1000 / 20;

// Binding, tooltip, keyboard handling and dragged slots must always agree.
const slotKeys = isPvpMode || isRaidMode ? arenaKeys : coopKeys;
const MAX_ABILITY_SLOTS = slotKeys.length - 1;
const skillButtons = slotKeys.slice(1).map(key => {
  const label = keyHtml(key);
  return `<button data-testid="ability-slot-${key}" data-slot="${key}" aria-keyshortcuts="${label}">
    <kbd class="abilityKey">${label}</kbd><span class="abilityName"></span>
    ${hotbarStrip}
    <span class="cooldownOverlay"></span><span class="cooldownText"></span></button>`;
}).join("");
const root = document.querySelector<HTMLDivElement>("#app")!;
root.innerHTML = `
  <div id="reconnecting" role="status" hidden>Connection lost · Rejoining the arena…</div>
  <div id="rejoin" hidden></div>
  <canvas id="renderCanvas" data-testid="arena"></canvas>
  <section id="lobby" data-testid="lobby">
    <header class="lobbyHeader">
      <div class="lobbyBrand"><span class="brandRune"><img src="/favicon.svg" alt="" /></span><div><h1>${isRaidMode ? raidTitle : "Coop RPG Arena"}</h1><p>${inNaxx ? "Four quarters and the Frostwyrm Lair" : inSpire ? "Fifteen-boss raid" : isRaidMode ? "Ten bosses · Seven runes" : "Sunfall Citadel"}</p></div></div>
      <nav class="modeNav" aria-label="Game mode">
        <a href="/" ${!isRaidMode && !isPvpMode ? 'aria-current="page"' : ""}><span class="modeLong">Endless </span>waves</a>
        <a href="/raid" title="Molten Core" data-testid="raid-mode" ${isRaidMode ? 'aria-current="page"' : ""}>${isRaidMode ? `<span>${raidTitle}&nbsp;·&nbsp;</span>Raid ▾` : "Raid"}</a>
        <a href="/pvp" ${isPvpMode ? 'aria-current="page"' : ""}>PvP</a>
      </nav>
      <div class="lobbyTools">
      <button id="manageBots" data-testid="manage-bots" aria-haspopup="dialog" aria-controls="botPicker" disabled>+ Bots</button>
      <button id="legacyButton" data-testid="legacy-button" type="button">Journal</button>
      <button type="button" class="settingsButton" aria-label="Settings"></button>
      </div>
    </header>
    <aside class="lobbyIdentity glassPanel">
      <button id="toggleParty" aria-expanded="false" aria-controls="lobbyPlayers">Party</button>
      <div class="connectionPill"><i></i><span id="connection">Connecting...</span></div>
      <div class="panelEyebrow">Your party</div>
      <div id="nameField">
        <label for="playerName">Display name</label>
        <input id="playerName" type="text" maxlength="18" placeholder="Enter name" data-testid="player-name-input" disabled />
        <button id="profileButton" data-testid="profile-button" aria-haspopup="dialog">Token</button>
      </div>
      <div id="lobbyPlayers"></div>
    </aside>
    <main class="heroStage" aria-live="polite">
      <div class="heroAura"></div>
      <div class="heroTitle" id="heroTitle">
        <span class="heroKicker">Choose your hero</span>
        <h2>Select your class</h2>
        <p>Select a class to reveal their strengths.</p>
      </div>
      <div class="stageHint"><span>Drag to rotate</span><button id="lobbyStatsToggle" class="lobbyStatsToggle" type="button" data-testid="lobby-stats-toggle" aria-expanded="false" aria-controls="lobbyStatsDrawer">Live Stats</button></div>
    </main>
    <section id="prepare" data-current="1" aria-labelledby="stepTitle">
      <nav class="setupSteps" aria-label="Battle preparation">
        <button data-step="1"><i>1</i> Class</button><button data-step="2" disabled><i>2</i> ${isRaidMode ? "Build" : "Blessings"}</button><button data-step="3" disabled><i>3</i> Ready</button>
      </nav>
      ${combatRolePicker}
      <div class="stepIntro" aria-live="polite">
        <h2 id="stepTitle">Choose your class</h2>
        <span class="pointsLeft"><b id="lobbyUpgradePoints" data-testid="lobby-upgrade-points">3</b> left</span>
        <p id="stepHint">Choose one hero for this run.</p>
      </div>
    <nav class="classes" aria-label="Choose a class">
      ${Object.entries(classPresentation).map(([id, item]) => `<button data-testid="class-${id}" data-class="${id}" style="--class-color:${item.color}" aria-label="${classInfo[id].name}, ${item.role}"><span class="classPortrait"><i>${item.glyph}</i></span><span class="classCardCopy"><b>${classInfo[id].name}</b><small>${item.role}</small></span></button>`).join("")}
    </nav>
      ${isRaidMode ? `<div id="raidBuild" class="pvpUnifiedGrid pvpBuild">${buildPanel}</div>` : `
      <section id="lobbyUpgrades" data-testid="lobby-upgrades">
        <div id="blessingSlots" aria-label="Your choices"></div>
        <div class="bonusTools"><span id="recommendLabel"></span><button id="moreBlessings" aria-controls="lobbyUpgradeChoices">All blessings</button></div>
        <div id="lobbyUpgradeChoices" data-testid="lobby-upgrade-choices"></div>
      </section>`}
      <footer class="lobbyActions">
        ${isRaidMode ? '<button id="raidStats">Live Stats</button><span id="raidBuildHint" role="status"></span>' : `
        <button id="resetLobbyUpgrades" hidden data-testid="reset-lobby-upgrades">Reset</button>
        <button id="quickBlessings">Use suggested 3</button>`}
        ${!isRaidMode && !isPvpMode ? '<button id="waveBots" data-testid="wave-ally-bots" aria-haspopup="dialog" aria-controls="botPicker" disabled>+ Ally bots</button>' : ""}
        <button id="ready" data-testid="ready-button" disabled>Ready for battle</button>
      </footer>
    </section>
    <div id="countdown" data-testid="countdown"></div>
  </section>
  <aside id="lobbyStatsDrawer" data-testid="lobby-stats-drawer" aria-label="Live character attributes">
    <button id="closeLobbyStats" type="button" aria-label="Close live stats">×</button>
    <div id="lobbyStatsContent"></div>
    <div id="classPreviewInfo" data-testid="class-preview-info"></div>
  </aside>
  <div id="statTooltip" data-testid="stat-tooltip"></div>
  <section id="hud">
    <div id="meterMount"></div>
    <button type="button" class="settingsButton" aria-label="Settings"></button>
    <button id="cameraReset" type="button" aria-label="Reset camera" aria-keyshortcuts="Home" title="Reset camera (Home)" hidden>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M3 18h4m22 0h4M8 8l2 2m16 16 2 2M8 28l2-2m16-16 2-2" stroke="#aad0d8" stroke-opacity=".7" stroke-width="1.5"/>
        <path d="M18 3l6 17-6-3-6 3z" fill="#ffda8b"/>
        <path d="M18 33l-5-12 5-2 5 2z" fill="#8db6cd"/>
      </svg>
    </button>
    <button id="nextWave" type="button" hidden>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="15" fill="currentColor"/>
        <path class="advance" d="M9 10l7 6-7 6zm8 0 7 6-7 6z"/>
        <path class="confirmed" d="M8 16l5 5 11-11" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span><strong></strong><small></small></span>
      <time></time>
    </button>
    <div id="bossFrame" hidden></div>
    <div id="dangerAlert" hidden></div>
    <div id="waveIntro" hidden></div>
    <div id="vignette"></div>
    <div id="party" data-testid="party"></div>
    <div id="target" data-testid="target-frame"><span class="targetPortrait" role="img"></span><div class="targetSummary">No target</div><div class="targetHealth"></div><div class="targetResource enemyResource" data-testid="target-resource-bar" hidden></div><div id="targetEffects"></div></div>
    <div id="wave" data-testid="wave-counter">Wave 0</div>
    <section id="liveMatch" aria-label="Live match statistics" hidden>
      <div><header>Live stats <small>${matchStatsShortcut}</small><button type="button" aria-label="Close match statistics">Close</button></header>
      <div id="liveMatchTable"></div></div>
    </section>
    <button id="endMatch" data-testid="end-match-button">End game…</button>
    <div id="bars">
      <div id="selfEffects" data-testid="self-effects"></div>
      <div id="waveBuffs" aria-label="Wave powers"></div>
      <div data-testid="player-level" id="level">Level 1</div>
      <div class="bar"><span id="hp" data-testid="player-health-bar"></span><b class="hpReadout"><span id="hpLabel" data-testid="hp-label">HP</span><span id="shieldAmount" data-testid="shield-amount" title="Damage absorption remaining" hidden></span></b></div>
      <div class="bar resource"><span id="res" data-testid="player-resource-bar"></span><b id="resLabel" data-testid="resource-label">Resource</b></div>
      <div class="xp" id="xp" role="progressbar" aria-label="Experience" data-testid="xp-bar"></div>
      <div class="bar swing" aria-label="Auto attack timer"><span id="swing" data-testid="auto-attack-bar"></span></div>
    </div>
    <aside id="statsPanel" data-testid="stats-panel">
      <button id="statsToggle" type="button" aria-expanded="false" aria-controls="statsContent"><span>Stats</span><b>‹</b></button>
      <div id="statsContent" hidden></div>
    </aside>
    <div id="action" data-testid="action-bar">
      ${skillButtons}
    </div>
    <div id="castFailure" role="status" hidden></div>
    ${travelButtons}
    <div id="mobileControls" data-testid="mobile-controls" aria-label="Touch controls">
      <div id="moveStick" data-testid="move-stick" aria-label="Move character">
        <span id="moveStickKnob"></span>
      </div>
      <div id="mobileActions">
        <button id="cycleAlly" data-testid="cycle-ally-button" aria-label="Select next ally">Ally</button>
        <button id="jump" data-testid="jump-button" aria-label="Jump">Jump</button>
        <button id="cycleEnemy" data-testid="cycle-enemy-button" aria-label="Select next enemy">Target</button>
      </div>
    </div>
    <div id="cast" data-testid="cast-bar"><span id="castFill"></span><b id="castName"></b></div>
    <div id="overhead"></div>
    <button id="learnLater" aria-controls="levelPanel" hidden></button>
    <div id="levelPanel" data-testid="level-up-panel"></div>
    <div id="abilityTooltip" data-testid="ability-tooltip"></div>
    <div id="effectTooltip" data-testid="effect-tooltip"></div>
    <div id="end" data-testid="end-screen">
      <div id="endTitle"></div>
      <div id="endScoreboard"></div>
      <button id="restart" data-testid="restart-button">Back to Lobby</button>
    </div>
  </section>
`;

const updateBotPicker = installBotPicker(isPvpMode, send);
const updateDeathRecap = installDeathRecap(document.getElementById("hud")!);
const updateDamage = createDamageMeter(document.getElementById("meterMount")!, classPresentation, isRaidMode);
if (isPvpMode) queueMicrotask(() => {
  installPvpLobby(send, targetPartyPlayer, seconds => soundtrack?.countdown(seconds));
  installLegacy(send, true);
});
else installLegacy(send);
const raidUI = isRaidMode ? installRaid(send, () => { orbit.cancel(); stopMovement(); }, enemyAbilityNames) : null;
const raidWarning = isRaidMode ? installRaidWarnings(enemyAbilityNames, first => {
  if (first) {
    noise(.32,.08,570);
    gliss(225,58,.38,"triangle",.155);
  }
  gliss(1480,750,.105,"sine",.08,first ? .06 : 0);
}) : null;
const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas")!;
const canvasSize = { width: canvas.clientWidth, height: canvas.clientHeight };
// A synchronous clientWidth read after health bar writes forces a layout on every frame.
new ResizeObserver(([entry]) => {
  canvasSize.width = entry.contentRect.width;
  canvasSize.height = entry.contentRect.height;
}).observe(canvas);
const hotbar = Array.from(document.querySelectorAll<HTMLButtonElement>("#action button[data-slot]"), button => ({
  button,
  name: button.querySelector<HTMLElement>(".abilityName")!,
  cooldown: button.querySelector<HTMLElement>(".cooldownText")!,
  overlay: button.querySelector<HTMLElement>(".cooldownOverlay")!,
}));
const urlParams = new URLSearchParams(window.location.search);
const qualityOverride = (urlParams.get("quality") || urlParams.get("q") || "").toLowerCase();
const lowSpecMode = qualityOverride === "low";
// Multisampling costs several passes per pixel on software WebGL. Check the
// browser's performance flag once without inspecting GPU vendor strings.
function useMultisampling() {
  if (lowSpecMode || window.devicePixelRatio >= 2) return false;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const context = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!context) return false;
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}
window.dispatchEvent(new Event("sunfall:engine"));
const engine = new Engine(canvas, useMultisampling(), {alpha:true});
const renderPixelRatio = lowSpecMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
let isShowingHero = false;
const budget = new FrameBudget();
const performanceMeter = createPerformanceMeter();
performanceMeter.show(settings.performanceMeter);
applyVisuals(settings, false);
function applyResolution() {
  // Supersample the small curved details on standard-density displays.
  const previewRatio = Math.min(2, Math.sqrt(4200000 / Math.max(1, innerWidth * innerHeight)));
  const pixelRatio = isShowingHero && settings.adaptive && !lowSpecMode
    ? Math.max(renderPixelRatio, previewRatio)
    : renderPixelRatio;
  const scale = 100 / (pixelRatio * Math.max(50, settings.scale * budget.scale));
  if (engine.getHardwareScalingLevel() !== scale) engine.setHardwareScalingLevel(scale);
}
function adaptResolution(running: boolean) {
  const scale = budget.scale, reduced = budget.reduced;
  if (!running || !settings.adaptive) budget.reset();
  else if (!document.hidden) budget.measure(engine.getDeltaTime());
  if (scale !== budget.scale) applyResolution();
  if (reduced !== budget.reduced) {
    lighting.setReduced(budget.reduced);
    applyVisuals(settings, budget.reduced);
  }
}
applyResolution();
const scene = new Scene(engine);
(canvas as any).engine = engine;
(canvas as any).scene = scene;
scene.clearColor = new Color4(0.13, 0.16, 0.17, 1);
const CAMERA_ALPHA = -Math.PI / 2;
const CAMERA_BETA = isPvpMode ? .62 : .9;
// The lobby and PvP spectators use a wider view than active fighters.
const DESKTOP_CAMERA_RADIUS = isPvpMode ? 60 : 34;
const PORTRAIT_CAMERA_RADIUS = isPvpMode ? 68 : 44;
const camera = new ArcRotateCamera("camera", CAMERA_ALPHA, CAMERA_BETA, DESKTOP_CAMERA_RADIUS, Vector3.Zero(), scene);
camera.inputs.clear();
scene.skipPointerDownPicking = true;
scene.skipPointerUpPicking = true;
scene.skipPointerMovePicking = true;
const LOBBY_LAYER = 0x10000000;
const hemiLight = new HemisphericLight("light", new Vector3(0.3, 1, 0.2), scene);
hemiLight.intensity = .75;
hemiLight.groundColor.set(.36,.34,.45);
const dirLight = new DirectionalLight("dirLight", new Vector3(.65, -1, .52), scene);
dirLight.position = new Vector3(18, 32, 18);
dirLight.intensity = .86;
dirLight.diffuse.set(1,.89,.76);
const rimLight = new DirectionalLight("rim", new Vector3(-.25, -.1, -1), scene);
rimLight.diffuse.set(.57,.84,1);
rimLight.intensity = .46;

const lighting = combatLight(scene,dirLight);
const palette = {
  void: new Color3(0.13, 0.16, 0.17),
  outerGround: new Color3(0.18, 0.22, 0.2),
  arenaBase: new Color3(0.61, 0.66, 0.54),
  arenaWarm: new Color3(0.74, 0.69, 0.52),
  arenaMoss: new Color3(0.32, 0.47, 0.29),
  stone: new Color3(0.44, 0.46, 0.45),
  stoneLight: new Color3(0.58, 0.59, 0.55),
  bark: new Color3(0.31, 0.19, 0.1),
  leaf: new Color3(0.13, 0.42, 0.2),
  leafDark: new Color3(0.07, 0.29, 0.18),
  leafGold: new Color3(0.37, 0.47, 0.18),
  shadow: new Color3(0.05, 0.07, 0.06),
  magic: new Color3(0.34, 0.9, 0.96)
};

const sanctum = isPvpMode || isRaidMode ? null : createSanctum(scene, lowSpecMode);
let raidTerrain: ReturnType<typeof createRaidTerrain> | undefined;
let moltenTerrain: ReturnType<typeof createMoltenTerrain> | undefined;
let raidLinks: ReturnType<typeof createRaidLinks> | undefined;
let raidSeal: ReturnType<typeof createRaidSeal> | undefined;
let sealName: string | undefined;
let raidTerrainKey = "";
if (isRaidMode) {
  scene.clearColor = new Color4(.075, .038, .064, 1);
  hemiLight.intensity = .8;
  dirLight.intensity = .9;
  rimLight.intensity = .5;
}
const cages = new Map<string,TransformNode>();
const battlegrounds = isPvpMode ? installBattlegrounds(scene,camera) : null;
let pvpGateAnimationStartedAt: number | null = null;
let updatePvpTerrain: ReturnType<typeof installPvpTerrain> | undefined;
if (isPvpMode) {
  const firstArenaMesh = scene.meshes.length;
  buildUnifiedPvpArena();
  updatePvpTerrain = installPvpTerrain(scene, firstArenaMesh, lowSpecMode || mobileGraphics);
}

function createPvpArenaBoundary(halfWidth=29,halfDepth=17):Vector3[]{
  const points:Vector3[]=[];
  for(let index=0;index<40;index++){
    const angle=index/40*Math.PI*2;
    const cosine=Math.cos(angle);const sine=Math.sin(angle);
    const xScale=Math.abs(cosine)>1e-9?halfWidth/Math.abs(cosine):Number.POSITIVE_INFINITY;
    const zScale=Math.abs(sine)>1e-9?halfDepth/Math.abs(sine):Number.POSITIVE_INFINITY;
    const rimScale=Math.min(xScale,zScale)*(index%2?.98:1);
    points.push(new Vector3(cosine*rimScale,0,sine*rimScale));
  }
  return points;
}

function createPvpArenaGround(name:string,boundary:Vector3[],height:number,groundMaterial:StandardMaterial):Mesh{
  const positions:number[]=[0,height,0];const indices:number[]=[];const uvs:number[]=[.5,.5];
  for(const point of boundary){positions.push(point.x,height,point.z);uvs.push(point.x/58+.5,point.z/34+.5);}
  for(let index=0;index<boundary.length;index++)indices.push(0,index+1,(index+1)%boundary.length+1);
  const normals:number[]=[];VertexData.ComputeNormals(positions,indices,normals);
  const data=new VertexData();data.positions=positions;data.indices=indices;data.normals=normals;data.uvs=uvs;
  const mesh=new Mesh(name,scene);data.applyToMesh(mesh);mesh.material=groundMaterial;return mesh;
}

function buildUnifiedPvpArena() {
  scene.clearColor=new Color4(.11,.065,.12,1);
  scene.ambientColor=new Color3(.18,.13,.16);
  hemiLight.intensity=.92;
  hemiLight.groundColor=new Color3(.22,.12,.1);
  dirLight.intensity=1.05;
  const dirt=mat("pvp-dirt",new Color3(.24,.18,.15));
  const darkDirt=mat("pvp-dark-dirt",new Color3(.31,.13,.075));
  const bridgeMat=mat("pvp-bridge",new Color3(.43,.33,.24));
  const rockMat=mat("pvp-rim-rock",new Color3(.13,.135,.18));
  const rockHighlight=mat("pvp-rim-rock-highlight",new Color3(.19,.185,.21));
  const metalMat=mat("pvp-dark-metal",new Color3(.16,.17,.2));
  const boneMat=mat("pvp-bone",new Color3(.72,.61,.43));

  const canyonFloor=MeshBuilder.CreateGround("pvp-canyon-floor",{width:88,height:58,subdivisions:2},scene);canyonFloor.position.y=-.42;canyonFloor.material=rockMat;
  const boundary=createPvpArenaBoundary();
  const floor=createPvpArenaGround("lower-arena",boundary,0,dirt);floor.receiveShadows=true;
  const floorInset=createPvpArenaGround("lower-arena-inset",createPvpArenaBoundary(27.8,15.8),.012,darkDirt);floorInset.receiveShadows=true;
  const bridge=MeshBuilder.CreateBox("high-bridge",{width:36,depth:8,height:.75},scene);bridge.position.y=4.65;bridge.material=bridgeMat;bridge.receiveShadows=true;
  for(let x=-16;x<=16;x+=4){const band=MeshBuilder.CreateBox(`bridge-band-${x}`,{width:.24,depth:8.3,height:.82},scene);band.position.set(x,4.66,0);band.material=metalMat;}
  for(const z of [-4.15,4.15]){const rim=MeshBuilder.CreateBox(`bridge-rim-${z}`,{width:36.5,depth:.22,height:.55},scene);rim.position.set(0,5.05,z);rim.material=metalMat;}
  const rampRun=6;
  const rampCenterZ=4+rampRun/2;
  for(const x of [-7,7])for(const z of [-rampCenterZ,rampCenterZ]){const ramp=MeshBuilder.CreateBox(`center-ramp-${x}-${z}`,{width:4.6,depth:Math.sqrt(rampRun*rampRun+25),height:.45},scene);ramp.position.set(x,2.35,z);ramp.rotation.x=z<0?-Math.atan2(5,rampRun):Math.atan2(5,rampRun);ramp.material=bridgeMat;}
  for(const x of [-8,8]){
    const pillar=MeshBuilder.CreateCylinder(`pillar-${x}`,{diameter:2.8,height:5.2,tessellation:8},scene);pillar.position.set(x,2.55,0);pillar.material=rockHighlight;
    const cap=MeshBuilder.CreateCylinder(`pillar-cap-${x}`,{diameter:3.5,height:.65,tessellation:8},scene);cap.position.set(x,5.15,0);cap.material=metalMat;
    for(let i=0;i<4;i++){const angle=i*Math.PI/2;const tusk=MeshBuilder.CreateCylinder(`pillar-tusk-${x}-${i}`,{diameterTop:0,diameterBottom:.34,height:1.55,tessellation:6},scene);tusk.position.set(x+Math.cos(angle)*1.55,4.85,Math.sin(angle)*1.55);tusk.rotation.z=Math.PI/2.7;tusk.rotation.y=-angle;tusk.material=boneMat;}
  }

  // The visible inner ledge uses the exact same forty-point contour as the
  // authoritative server collision. Rocks and teeth sit beyond that line, so
  // actors meet the visible rim instead of an invisible rectangle.
  const ledges = [rockHighlight,rockMat].map((material,i)=>{
    const piece=MeshBuilder.CreateBox(`rim-ledge-${i}`,{width:1,depth:1.15,height:.58},scene);
    piece.material=material;
    piece.receiveShadows=true;
    return piece;
  });
  const tooth=MeshBuilder.CreateCylinder("rim-spike-0",{diameterTop:0,diameterBottom:1,height:1,tessellation:5},scene);
  tooth.material=metalMat;
  for(let i=0;i<boundary.length;i++){
    const point=boundary[i];const next=boundary[(i+1)%boundary.length];
    const dx=next.x-point.x;const dz=next.z-point.z;
    const midpoint=new Vector3((point.x+next.x)/2,0,(point.z+next.z)/2);
    const outward=midpoint.normalizeToNew();
    const ledge=i<2?ledges[i]:ledges[i%2].createInstance(`rim-ledge-${i}`);
    ledge.scaling.x=Math.hypot(dx,dz)+.28;
    ledge.position.set(midpoint.x+outward.x*.5,.05,midpoint.z+outward.z*.5);
    ledge.rotation.y=-Math.atan2(dz,dx);
    const height=1.1+(i%3)*.21;
    const width=.58+(i%3)*.12;
    const spike=i?tooth.createInstance(`rim-spike-${i}`):tooth;
    spike.scaling.set(width,height,width);
    spike.position.set(point.x+outward.x*1.05,height/2-.05,point.z+outward.z*1.05);
    spike.rotation.set(outward.z*.34,Math.atan2(outward.x,outward.z),-outward.x*.34);
  }

  for(const [side,color] of [[-1,new Color3(.12,.38,.85)],[1,new Color3(.8,.12,.08)]] as const){
    const spawnMark=MeshBuilder.CreateTorus(`spawn-mark-${side}`,{diameter:5.3,thickness:.14,tessellation:32},scene);spawnMark.position.set(side*25,.08,0);const spawnMat=mat(`spawn-mark-${side}-mat`,color);spawnMat.emissiveColor=color.scale(.45);spawnMark.material=spawnMat;
  }

}

function animatePvpStartGates() {
  if (!isPvpMode || !state) return;
  updatePvpTerrain?.(state as unknown as PvpState, budget.reduced);
  skyreachAir(audioContext,soundtrack,state as unknown as PvpState);
  if(state.mode==="battleground") {
    battlegrounds?.update(state as unknown as PvpState,meshes,budget.reduced || lowSpecMode || mobileGraphics);
    return;
  }
  const waiting = state.matchState==="running" && (state.wave.nextWaveIn ?? 0)>0;
  if (waiting) {
    for (const [id,p] of Object.entries(state.players)) {
      if(p.spectator || cages.has(id)) continue;
      const cage=buildCage(scene,(p as any).team==="red");
      cage.position.set(p.position.x,p.position.y??0,p.position.z);
      cages.set(id,cage);
    }
    return;
  }
  if (!cages.size) return;
  const t=state.matchState==="running" && pvpGateAnimationStartedAt!==null ?
    Math.min(1,(performance.now()-pvpGateAnimationStartedAt)/1120) : 1;
  for(const cage of cages.values()){
    cage.position.y=19*(.24*t+.76*t*t);
    cage.rotation.z=.034*Math.sin(10*t)*(1-t);
    if(t>=1)cage.dispose(false,true);
  }
  if(t>=1)cages.clear();
}

const burst = createParticles(scene,lowSpecMode || mobileGraphics);
const ribbons = combatFx(scene,lowSpecMode);
const spells = spellEffects(scene,lowSpecMode || mobileGraphics);
const configuredWsUrl = import.meta.env.VITE_WS_URL as string | undefined;
const defaultWsUrl = `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;
let ws: WebSocket;
const sendQueue: unknown[] = [];
// Class enemies share hero rigs, animations and visual effects. Keep them out
// of the player roster used for party frames, scoring and friendly targeting.
type RenderSnapshot = Snapshot & { heroes: Record<string, PlayerState> };
let state: RenderSnapshot | null = null;
let previousState: RenderSnapshot | null = null;
function dungeonOriginChanged() {
  if (!isRaidMode) return false;
  const before = previousState?.raid?.dungeon?.origin;
  const after = state?.raid?.dungeon?.origin;
  return before?.[0] !== after?.[0] || before?.[1] !== after?.[1];
}
let snapshotReceivedAt = 0;
const unfinishedMotion = new Map<string, Vec>();
let uiDirty = true;
let lastUiRenderAt = 0;
let staticWorldDirty = true;
let lastStaticWorldSignature = "";
const meshes = new Map<string, TransformNode>();
const wavePickups = createWavePickups(scene, meshes, lowSpecMode || mobileGraphics);
const renderWaveEvent = createWaveEvents(scene, lowSpecMode || mobileGraphics, cameraImpact, meshes);
const magic = battleMagic(scene,meshes,lowSpecMode);
const mapMeshes = new Map<string, TransformNode>();
const groundEffectMeshes = new Map<string, TransformNode>();
const enemyBars = new Map<string, HTMLElement>();
const playerNameLabels = new Map<string, HTMLElement>();
const input = { up: false, down: false, left: false, right: false };
const killCallouts = new KillCallouts();
let autoWalking = false;
const forwardHeld = () => input.up || autoWalking || orbit.running;
const movementHeld = () => forwardHeld() || input.down || input.left || input.right;
const autoSwings = new Map<string, number>();
const autoSwingHands = new Map<string, "left" | "right">();
const spinVisuals = new Map<string, number>();
let lastEventId = 0;
let lastUpgradeSignature = "";
let lastHotbarSignature = "";
let lastSpellBookSignature = "";
let deferUpgrade=false;
document.querySelector("#learnLater")!.addEventListener("click",()=>{
  deferUpgrade=!deferUpgrade;
  uiDirty=true;
});
let upgradeChoiceInFlight = false;
let selectedClassId: string | null = null;
let classPreview: TransformNode | null = null;
let previousMatchState: string | null = null;
let audioContext: AudioContext | null = null;
let audioUnlocked = false;
let soundtrack:Soundtrack | null=null;
let raidCinematic: ReturnType<typeof startRaidCinematic> | undefined;
let lastPlayerFootstepAt = 0;
let lastEnemyFoleyAt = 0;
let lastSpotCueAt = -Infinity;
let lastDangerCueAt = -Infinity;
let reconnectTimer: number | null = null;
let reconnectDelay = 1000;
let hoveredAbilityId: string | null = null;
let hoverRangeRing: Mesh | null = null;
let optimisticAllyTargetId: string | null = null;
let lastClassPreviewInfoSignature = "";
let lobbyStatsOpen = false;
let castBarVisualProgress = 0;
let visualCastAbilityId = "";
let autoAttackVisualProgress = 0;
let statsPanelExpanded = false;
let lastCanvasFilter = "";

function cachedChild(node: TransformNode, key: string, predicate: (mesh: Mesh) => boolean): Mesh | undefined {
  node.metadata ||= {};
  const cache = (node.metadata.visualCache ||= {}) as Record<string, Mesh | undefined>;
  const cached = cache[key];
  if (cached && !cached.isDisposed()) return cached;
  if (!cached && key in cache) return undefined;
  const found = (node.getChildMeshes() as Mesh[]).find(predicate);
  cache[key] = found;
  return found;
}

function cachedChildren(node: TransformNode, key: string, predicate: (mesh: Mesh) => boolean): Mesh[] {
  node.metadata ||= {};
  const cache = (node.metadata.visualCache ||= {}) as Record<string, Mesh[] | undefined>;
  const cached = cache[key];
  if (cached && cached.every((mesh) => !mesh.isDisposed())) return cached;
  const found = (node.getChildMeshes() as Mesh[]).filter(predicate);
  cache[key] = found;
  return found;
}
const groundAim = installGroundAim(scene, canvas, (slot, id) => {
  if (state?.matchState !== "running" || ws.readyState !== WebSocket.OPEN) return null;
  const me = state.players[state.you];
  if (!me || me.dead || me.spectator || !me.abilities.includes(id) || abilitySlot(me, id) !== slot) return null;
  const pvp = isPvpMode ? state as unknown as PvpState : undefined;
  const ability = state.abilities[id];
  const cooldown = me.cooldowns[id] || 0;
  const shortfall = abilityResourceShortfall(me, ability);
  let unavailable = "";
  if (pvp?.preparation && (ability.targetType === "hybrid" || id === "warrior_heroic_leap")) unavailable = castFailures.preparation;
  else if ((pvp?.players[state.you].stunned || me.stunRemaining) && (id !== "mage_blink" || me.iceBlocked)) unavailable = "Stunned";
  else if (silenceRemaining(me)) unavailable = castFailures.silenced;
  else if ((id === "warrior_heroic_leap" || id === "druid_wild_charge") && frostNovaRemaining(me)) unavailable = castFailures.rooted;
  else if (me.casting) unavailable = "Already casting";
  else if (cooldown > 0) unavailable = `On cooldown · ${cooldown.toFixed(1)} s`;
  else if (me.globalCooldown > 0) unavailable = `Global cooldown · ${me.globalCooldown.toFixed(1)} s`;
  else if (shortfall > 0) unavailable = `${formatResourceAmount(shortfall)} more ${resourceLabel(me.resourceType)} required`;
  return { origin: me.position, map: state.mapObjects, arenaRadius: state.arenaRadius, event: state.wave.event, pvp, unavailable,
    dungeon: naxxSurface(state.naxxFloors ?? state.moltenFloors, state.raid) };
}, (abilitySlot, groundPosition) => send({ type: "cast_ability", abilitySlot, groundPosition }));

const orbit = installOrbit(camera, canvas, () => !raidCinematic && state?.matchState === "running", () => !!groundAim.slot, pickTarget,
  () => send({ type: "input", movement: input }), isRaidMode && !inSpire ? .80 : undefined);

function isLocalhostOnlyUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const isLoopback = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
    return isLoopback(u.hostname) && !isLoopback(window.location.hostname);
  } catch {
    return false;
  }
}

const rejoin = installRejoin(isPvpMode, () => {
  ws.close();
}, isRaidMode);
function getWsUrl(): string {
  let base = configuredWsUrl && !isLocalhostOnlyUrl(configuredWsUrl) ? configuredWsUrl : defaultWsUrl;
  if (isRaidMode) base = base.replace(/\/ws(?=\?|$)/, "/ws/raid");
  if (inSpire || inNaxx) base += (base.includes("?") ? "&" : "?") + (inNaxx ? "raid=naxx" : "raid=spire");
  const token = rejoin.token();
  if (isPvpMode) return pvpWsUrl(base, token);
  if (!token) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}token=${encodeURIComponent(token)}`;
}

let stateBeforeDisconnect = false;
let away = false;

function finishRaidCinematic() {
  const intro = raidCinematic;
  if (!intro) return;
  raidCinematic = undefined;
  root.inert = false;
  document.body.classList.remove("raid-cinematic-active");
  uiDirty = true;
  lastUiRenderAt = 0;
  intro.dispose();
}

function updateRaidCinematic(snapshot: Snapshot, matchStarted: boolean) {
  const me = snapshot.players[snapshot.you];
  if (snapshot.matchState === "lobby" && previousState?.matchState !== "lobby") void preloadRaidCinematic();
  if (snapshot.matchState !== "running" || snapshot.raid?.room !== 1 || !me || me.spectator || me.dead) {
    finishRaidCinematic();
    return;
  }
  // Only a fresh lobby start plays the opening. The server and other clients
  // keep playing independently, so return control if this hero comes under fire.
  if (raidCinematic) {
    if (me.hp < (previousState?.players[me.id]?.hp ?? me.hp)
      || Object.values(snapshot.enemies).some(e => e.alerted && e.targetId === me.id)
      || snapshot.groundEffects?.some(e => e.telegraph && (e.markedPlayerId === me.id || insideZone(e, me.position)))) {
      finishRaidCinematic();
    }
  } else if (matchStarted && !stateBeforeDisconnect) {
    for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) dialog.close();
    try {
      raidCinematic = startRaidCinematic(engine, audioContext, finishRaidCinematic, lowSpecMode);
      root.inert = true;
      document.body.classList.add("raid-cinematic-active");
    } catch (error) {
      console.warn("Could not start the raid cinematic", error);
    }
  }
}

function connect() {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (ws && ws.readyState !== WebSocket.CLOSED) {
    return;
  }
  ws = new WebSocket(getWsUrl());
  ws.addEventListener("open", () => {
    text("connection", "Connected");
    reconnectDelay = 1000;
    const name = savedName();
    const signingIn = resumeLegacy();
    if (!signingIn && name && (!state || state.matchState === "lobby")) send({ type: "set_name", name });
    flushSendQueue();
  });
  ws.addEventListener("message", (event) => {
    if (!state || stateBeforeDisconnect) document.querySelector<HTMLElement>("#reconnecting")!.hidden = true;
    const received = performance.now();
    // A burst of packets can arrive between two paints. Resume at the visual
    // position rather than snapping through all the missed server samples.
    const phase = (received - snapshotReceivedAt) / SNAPSHOT_INTERVAL_MS;
    if (state && previousState && phase < .95 && state.matchState === "running" &&
        !stateBeforeDisconnect && !dungeonOriginChanged()) {
      for (const actors of [state.players, state.enemies]) {
        for (const actor of Object.values(actors)) {
          const point = unfinishedMotion.get(actor.id) ??
            (previousState.players[actor.id] ?? previousState.enemies[actor.id])?.position;
          if (point) unfinishedMotion.set(actor.id, blendPosition(point, actor.position, phase));
        }
      }
    } else unfinishedMotion.clear();
    previousState = state;
    const packet = JSON.parse(event.data);
    if (packet.pong) performanceMeter.receive(packet.pong, received);
    const incoming = adaptPvpSnapshot(packet, state) as IncomingSnapshot;
    rejoin.update(incoming);
    const incomingHasStatic = incoming.mapObjects !== undefined;
    state = mergeSnapshot(incoming);
    if (autoWalking && (state.matchState !== "running" || state.players[state.you]?.dead || state.players[state.you]?.spectator))
      setAutoWalk(false);
    battlegrounds?.prepare(state as unknown as PvpState);
    receiveProfile(state, incoming.profileData);
    if (!previousState) {
      window.dispatchEvent(new Event("sunfall:connected"));
      scene.onAfterRenderObservable.addOnce(() => window.dispatchEvent(new Event("sunfall:frame")));
    }
    const staticWorldSignature = incomingHasStatic ? worldStaticSignature(state) : lastStaticWorldSignature;
    snapshotReceivedAt = received;
    uiDirty = true;
    const matchStarted = previousState?.matchState === "lobby" && state.matchState === "running";
    if (matchStarted) killCallouts.reset();
    const preparationEnded = isPvpMode && (previousState?.wave.nextWaveIn || 0) > 0 && (state.wave.nextWaveIn || 0) <= 0;
    if (isPvpMode && state.matchState === "lobby") pvpGateAnimationStartedAt=null;
    if (preparationEnded) {
      pvpGateAnimationStartedAt=performance.now();
      // The server drops movement input during preparation. Resume a held
      // key or stick immediately without requiring a second press.
      if (state.matchState === "running" && !state.players[state.you]?.spectator)
        send({ type: "input", movement: input });
    }
    staticWorldDirty ||= matchStarted || staticWorldSignature !== lastStaticWorldSignature;
    if (matchStarted || state.matchState !== "running" || stateBeforeDisconnect) unfinishedMotion.clear();
    if (state.raid && (previousState?.raid?.room !== state.raid.room ||
        previousState?.raid?.dungeon?.choosing !== state.raid.dungeon?.choosing)) {
      unfinishedMotion.clear();
      if (inSpire || !previousState?.raid) orbit.reset(true);
    }
    lastStaticWorldSignature = staticWorldSignature;
    if (!previousState || stateBeforeDisconnect || state.matchState === "lobby") {
      lastEventId = state.events[state.events.length-1]?.id ?? 0;
      if (previousState?.matchState !== "lobby") soundtrack?.announcer?.clear();
    }
    if (!isPvpMode && !isRaidMode) soundtrack?.announcer?.observe(stateBeforeDisconnect ? null : previousState, state);
    if (isRaidMode) updateRaidCinematic(state, matchStarted);
    stateBeforeDisconnect = false;
    // Drop transient sounds and spell effects while watching. Resume from the
    // latest authoritative snapshot without replaying the party's earlier hits.
    if (raidCinematic) lastEventId = state.events.at(-1)?.id ?? lastEventId;
    else processEvents(state.events);
  });
  ws.addEventListener("close", (event) => {
    finishRaidCinematic();
    orbit.cancel();
    stopMovement();
    soundtrack?.announcer?.clear();
    stateBeforeDisconnect = true;
    if (away) return;
    if (!state) window.dispatchEvent(new CustomEvent("sunfall:disconnected", {detail: event.code}));
    document.querySelector<HTMLElement>("#reconnecting")!.hidden = false;
    if (event.code === 4001) {
      text("reconnecting", "This fighter is active in another tab.");
      return;
    }
    text("connection", "Disconnected — reconnecting...");
    reconnectTimer = window.setTimeout(() => {
      reconnectDelay = Math.min(8000, reconnectDelay * 1.5);
      connect();
    }, reconnectDelay);
  });
  ws.addEventListener("error", () => {
    text("connection", "Connection error");
  });
}

window.addEventListener("pagehide", () => {
  away = true;
  finishRaidCinematic();
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
  ws.close();
});
window.addEventListener("pageshow", event => {
  away = false;
  if (event.persisted) connect();
});
connect();

let abilityDragGesture: { pointerId: number; abilityId: string; x: number; y: number } | null = null;

function targetPartyPlayer(playerId: string) {
  if (!state?.players[playerId]) return;
  const me = state.players[state.you];
  const enemyPlayer = isPvpMode && Boolean((me as any)?.team) && (state.players[playerId] as any).team !== (me as any).team;
  optimisticAllyTargetId = enemyPlayer ? null : playerId;
  if (me) {
    me.allyTargetId = enemyPlayer ? null : playerId;
    if (me.targetId !== playerId) me.executeReady = false;
    me.targetId = enemyPlayer ? playerId : null;
  }
  markSelectedPartyFrame(playerId);
  unlockAudio();
  playUiClickSound();
  send({ type: "select_target", targetId: playerId });
}

// The arena replaces the lobby markup after startup. Bind both modes to its stable parent.
document.getElementById("lobby")!.addEventListener("click", event => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-combat-role]");
  if (!button || button.disabled || button.getAttribute("aria-pressed") === "true") return;
  unlockAudio();
  playUiClickSound();
  send({ type: "select_role", combatRole: button.dataset.combatRole });
});
document.getElementById("lobby")!.addEventListener("input", event => {
  const field = event.target as HTMLInputElement;
  if (field.id === "playerName") updatePlayerName(field.value);
});
document.getElementById("lobby")!.addEventListener("keydown", event => {
  const field = event.target as HTMLInputElement;
  if (field.id === "playerName" && event.key === "Enter") {
    event.preventDefault();
    field.blur();
  }
});

const raidBuild = isRaidMode ? installRaidBuild(send) : null;
const preparation = isRaidMode ? null : prepareHero(send, () => {unlockAudio(); playUiClickSound()});
const partyToggle = document.getElementById("toggleParty")!;
partyToggle.onclick = () => {
  const open = document.body.classList.toggle("rosterOpen");
  partyToggle.setAttribute("aria-expanded", String(open));
};
document.querySelectorAll<HTMLButtonElement>("[data-class]").forEach((button) => {
  button.addEventListener("click", () => {
    unlockAudio();
    playUiClickSound();
    selectedClassId = button.dataset.class || null;
    if (!selectedClassId || state?.players[state.you]?.ready) return;
    if (state?.players[state.you]?.classId === selectedClassId) {
      raidBuild?.resume();
      preparation?.resume();
      return;
    }
    // The preview and choices update once the server accepts the class.
    send({ type: "select_class", classId: selectedClassId });
  });
});
function selectAdjacentClass(direction: number) {
  if (state?.matchState !== "lobby" || document.querySelector("dialog[open]")) return;
  const ids = Object.keys(classPresentation);
  const current = selectedClassId ? ids.indexOf(selectedClassId) : -1;
  const next = current < 0 ? (direction > 0 ? 0 : ids.length - 1) : (current + direction + ids.length) % ids.length;
  const button = document.querySelector<HTMLButtonElement>(`[data-class="${ids[next]}"]`);
  button?.click();
  button?.focus({ preventScroll: true });
}
let previewSpin=0;
window.addEventListener("keydown",event=>{
  if(isPvpMode || state?.matchState!=="lobby" || isTypingInTextField() || document.querySelector("dialog[open]")) return;
  if(event.key!=="ArrowLeft" && event.key!=="ArrowRight") return;
  if (isRaidMode && document.getElementById("prepare")?.dataset.current !== "1") return;
  event.preventDefault();
  selectAdjacentClass(event.key==="ArrowRight"?1:-1);
});
const stage=document.querySelector<HTMLElement>(".heroStage")!;
// The stage also resizes when switching between classes and role equipment.
new ResizeObserver(() => {
  if (classPreview) classPreview.metadata.width = undefined;
}).observe(stage);
let dragX=0;
stage.addEventListener("pointerdown",e=>{if ((e.target as Element).closest("button")) return; dragX=e.clientX; stage.setPointerCapture(e.pointerId);});
stage.addEventListener("pointermove",e=>{
  if(!stage.hasPointerCapture(e.pointerId))return;
  previewSpin-=(e.clientX-dragX)*.013;
  dragX=e.clientX;
});
document.querySelector<HTMLButtonElement>("#ready")!.addEventListener("click", () => {
  if (!selectedClassId) return;
  unlockAudio();
  playUiClickSound();
  send({ type: "ready", ready: !state?.players[state.you]?.ready });
});
document.querySelector<HTMLButtonElement>("#restart")!.addEventListener("click", () => { unlockAudio(); playUiClickSound(); send({ type: "restart_match" }); });
document.querySelector<HTMLButtonElement>("#endMatch")!.addEventListener("click", () => {
  if (isPvpMode) {
    if (window.confirm("Concede this round? You cannot be revived after conceding.")) send({type:"surrender"});
    return;
  }
  openSettings();
});
const partyPanel = document.querySelector<HTMLElement>("#party")!;
bindTouchTap(partyPanel, ".effectIcon, .partyFrame", frame => {
  if (frame.matches(".partyFrame") && frame.dataset.id) targetPartyPlayer(frame.dataset.id);
});
partyPanel.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch" || (event.target as HTMLElement).closest(".effectIcon")) return;
  const frame = (event.target as HTMLElement).closest<HTMLElement>(".partyFrame");
  if (!frame?.dataset.id) return;
  event.preventDefault();
  event.stopPropagation();
  targetPartyPlayer(frame.dataset.id);
});

document.querySelector("#nextWave")!.addEventListener("click",()=>send({type:"next_wave_ready",ready:!state?.players[state.you]?.nextWaveReady}));
const hud = document.querySelector<HTMLElement>("#hud")!;
function ownBuff(icon: HTMLElement) {
  return state?.matchState === "running" && icon.dataset.kind === "buff" && icon.dataset.abilityId &&
    (icon.closest("#selfEffects") || icon.closest<HTMLElement>(".partyFrame")?.dataset.id === state.you);
}
function cancelOwnBuff(icon: HTMLElement) {
  if (!icon.isConnected || !ownBuff(icon)) return;
  hideEffectTooltip();
  send({type:"cancel_buff", abilityId:icon.dataset.abilityId});
}
hud.addEventListener("contextmenu", event => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (!icon) return;
  event.preventDefault();
  if ((event as PointerEvent).pointerType !== "touch" && event.button === 2) cancelOwnBuff(icon);
});
let hoveredEffect: HTMLElement | null = null;
const effectTooltip = document.querySelector<HTMLElement>("#effectTooltip")!;
bindTouchTap(hud, ".effectIcon, #effectTooltip button", item => {
  if (item.matches(".effectIcon")) showEffectTooltip(item, true);
  else item.click();
});
effectTooltip.onclick = event => {
  if ((event.target as Element).closest("[data-cancel]") && hoveredEffect) cancelOwnBuff(hoveredEffect);
  else hideEffectTooltip();
};
document.addEventListener("pointerdown", event => {
  if (hoveredEffect && !(event.target as Element).closest("#effectTooltip")) hideEffectTooltip();
}, true);
const arcHud = installArcHud(document.getElementById("overhead")!);
let arcTarget: ArcTarget | null = null;
hud.addEventListener("pointerover", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (icon && event.pointerType !== "touch") showEffectTooltip(icon);
});
hud.addEventListener("pointerout", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (icon && event.pointerType !== "touch" && !(event.relatedTarget as HTMLElement | null)?.closest?.(".effectIcon")) hideEffectTooltip();
});
hud.addEventListener("focusin", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (icon) showEffectTooltip(icon);
});
hud.addEventListener("focusout", (event) => {
  if ((event.target as HTMLElement).closest(".effectIcon")) hideEffectTooltip();
});
hud.addEventListener("pointerdown", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (!icon || event.pointerType === "touch") return;
  event.stopPropagation();
  showEffectTooltip(icon);
});
document.querySelector<HTMLElement>("#party")!.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const frame = (event.target as HTMLElement).closest<HTMLElement>(".partyFrame");
  if (!frame?.dataset.id) return;
  event.preventDefault();
  targetPartyPlayer(frame.dataset.id);
});
document.querySelector<HTMLElement>("#levelPanel")!.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-upgrade]");
  if (button?.dataset.upgrade && !upgradeChoiceInFlight) {
    unlockAudio();
    playUiClickSound();
    upgradeChoiceInFlight = true;
    document.querySelectorAll<HTMLButtonElement>("#levelPanel [data-upgrade]").forEach((upgradeButton) => {
      upgradeButton.disabled = true;
      upgradeButton.classList.add("selectedUpgrade");
    });
    send({ type: "choose_upgrade", upgradeId: button.dataset.upgrade });
  }
});
document.querySelector<HTMLElement>("#lobbyUpgradeChoices")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-lobby-upgrade]");
  if (button?.dataset.lobbyUpgrade) {
    unlockAudio();
    playUiClickSound();
    send({ type: "choose_lobby_upgrade", upgradeId: button.dataset.lobbyUpgrade });
  }
});

// Both live sheets are rebuilt as points are spent. Delegate to the stable app.
root.addEventListener("mouseover", event => {
  if (state?.matchState !== "lobby") return;
  const row = (event.target as Element).closest<HTMLElement>("[data-stat-tooltip]");
  if (row && !row.contains(event.relatedTarget as Node | null)) showStatTooltip(row, row.dataset.statTooltip!);
});
root.addEventListener("mouseout", event => {
  const row = (event.target as Element).closest("[data-stat-tooltip]");
  if (row && !row.contains(event.relatedTarget as Node | null)) hideStatTooltip();
});
document.querySelector<HTMLButtonElement>("#resetLobbyUpgrades")?.addEventListener("click", () => {
  unlockAudio();
  playUiClickSound();
  send({ type: "reset_lobby_upgrades" });
});
function setLobbyStatsOpen(open: boolean) {
  lobbyStatsOpen = open && Boolean(selectedClassId || (state && state.players[state.you]?.classId));
  document.body.classList.toggle("lobbyStatsOpen", lobbyStatsOpen);
  document.querySelector<HTMLButtonElement>("#lobbyStatsToggle")?.setAttribute("aria-expanded", lobbyStatsOpen ? "true" : "false");
}
document.querySelector<HTMLButtonElement>("#lobbyStatsToggle")!.addEventListener("click", () => {
  unlockAudio();
  playUiClickSound();
  setLobbyStatsOpen(!lobbyStatsOpen);
});
document.querySelector<HTMLButtonElement>("#closeLobbyStats")!.addEventListener("click", () => setLobbyStatsOpen(false));
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && lobbyStatsOpen) setLobbyStatsOpen(false);
});
document.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((button) => {
  button.draggable = window.matchMedia("(pointer: fine)").matches;
  bindCombatButton(button, () => {
    unlockAudio();
    hideAbilityTooltip();
    cast(slotNumber(button.dataset.slot));
  }, true);
  button.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const abilityId = button.draggable && button.dataset.abilityId;
    abilityDragGesture = abilityId ? {
      pointerId: event.pointerId, abilityId, x: event.clientX, y: event.clientY,
    } : null;
  });
  button.addEventListener("mouseenter", () => showAbilityTooltip(button));
  button.addEventListener("mouseleave", hideAbilityTooltip);
  button.addEventListener("dragstart", (event) => {
    const abilityId = button.dataset.abilityId;
    if (!button.draggable || !abilityId || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", abilityId);
    button.classList.add("dragSource");
    if (event.dataTransfer.setDragImage) {
      event.dataTransfer.setDragImage(button, 38, 29);
    }
  });
  button.addEventListener("dragend", () => {
    button.classList.remove("dragSource");
    document.querySelectorAll<HTMLButtonElement>("#action button").forEach((b) => b.classList.remove("dragOver"));
  });
  button.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    document.querySelectorAll<HTMLButtonElement>("#action button").forEach((b) => b.classList.remove("dragOver"));
    button.classList.add("dragOver");
  });
  button.addEventListener("dragleave", () => {
    button.classList.remove("dragOver");
  });
  button.addEventListener("drop", (event) => {
    if (!event.dataTransfer) return;
    event.preventDefault();
    button.classList.remove("dragOver");
    const sourceAbilityId = event.dataTransfer.getData("text/plain");
    const targetSlot = slotNumber(button.dataset.slot);
    if (!sourceAbilityId || !Number.isFinite(targetSlot)) return;
    send({ type: "set_ability_slot", abilityId: sourceAbilityId, slot: targetSlot });
  });
});
// Pointer fallback makes slot rearranging work in browsers and automation
// environments that show native drag-over feedback but omit a final drop.
window.addEventListener("pointerup", (event) => {
  const gesture = abilityDragGesture;
  if (gesture?.pointerId !== event.pointerId) return;
  abilityDragGesture = null;
  if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 12) return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>("#action button[data-slot]");
  const targetSlot = target ? slotNumber(target.dataset.slot) : NaN;
  if (!Number.isFinite(targetSlot)) return;
  send({ type: "set_ability_slot", abilityId: gesture.abilityId, slot: targetSlot });
});
window.addEventListener("pointercancel", e => {
  if (abilityDragGesture?.pointerId === e.pointerId) abilityDragGesture = null;
});

const moveStick = document.querySelector<HTMLElement>("#moveStick")!;
const moveStickKnob = document.querySelector<HTMLElement>("#moveStickKnob")!;
let stickDirection: { x: number; z: number } | null = null;
let stickUpdate = 0;
function cancelStickUpdate() {
  clearTimeout(stickUpdate);
  stickUpdate = 0;
}

function updateTouchMovement(event: { clientX: number; clientY: number }) {
  const rect = moveStick.getBoundingClientRect();
  const radius = rect.width * 0.34;
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(dx, dy);
  const scale = distance > radius ? radius / distance : 1;
  moveStickKnob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  const active = stickDirection !== null;
  stickDirection = distance > radius * .22 ? { x: dx / distance, z: -dy / distance } : null;
  const x = stickDirection?.x ?? 0, z = stickDirection?.z ?? 0;
  // Retain the nearest of eight directions for the keyboard-compatible input.
  const threshold = Math.sin(Math.PI / 8);
  input.left = x < -threshold;
  input.right = x > threshold;
  input.up = z > threshold;
  input.down = z < -threshold;
  // Send starts and stops immediately. Coalesce only intermediate joystick
  // directions, including the last sample before a finger holds still.
  const wait = 40 - (performance.now() - lastInputAt);
  if (!active || !stickDirection || wait <= 0) {
    cancelStickUpdate();
    if (active || stickDirection) send({ type: "input", movement: input });
  } else if (!stickUpdate) {
    stickUpdate = window.setTimeout(() => {
      stickUpdate = 0;
      if (stickDirection && state?.matchState === "running") send({ type: "input", movement: input });
    }, wait);
  }
}

const stopTouchMovement = bindContact(moveStick, {
  includeMouse: true,
  enabled: () => state?.matchState === "running" && !state.players[state.you]?.spectator,
  press(event) { unlockAudio(); setAutoWalk(false); updateTouchMovement(event); },
  move: updateTouchMovement,
  release() {
    cancelStickUpdate();
    stickDirection = null;
    input.up = input.down = input.left = input.right = false;
    moveStickKnob.style.transform = "translate(0, 0)";
    send({ type: "input", movement: input });
  },
});

function bindMobileAction(selector: string, action: () => void) {
  bindCombatButton(document.querySelector<HTMLButtonElement>(selector)!, () => {
    unlockAudio();
    action();
  });
}

bindMobileAction("#jump", () => send({ type: "jump" }));
function setAutoWalk(active: boolean) {
  if (active === autoWalking) return;
  autoWalking = active;
  uiDirty = true;
  send({ type: "input", movement: input });
}
function toggleAutoWalk() {
  if (settings.autoWalk && state?.matchState === "running" && !state.players[state.you]?.dead &&
      !state.players[state.you]?.spectator && !stickDirection && !input.down) setAutoWalk(!autoWalking);
}
function toggleMount() {
  if (state?.matchState !== "running" || state.mode !== "battleground") return;
  const me = state.players[state.you];
  if (!me || me.spectator || me.dead) return;
  if (!me.mounted) setAutoWalk(false);
  groundAim.cancel();
  send({type: "toggle_mount"});
}
bindMobileAction("#autoWalk", toggleAutoWalk);
bindMobileAction("#mount", toggleMount);
function cycleTarget(ally: boolean) {
  optimisticAllyTargetId = null;
  send({ type: "cycle_target", ally });
}
bindMobileAction("#cycleEnemy", () => cycleTarget(false));
bindMobileAction("#cycleAlly", () => cycleTarget(true));

function isTypingInTextField(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return (el as HTMLElement).isContentEditable === true;
}

const liveMatch = document.querySelector<HTMLElement>("#liveMatch")!;
let statsContent = "";
let statsRefresh = 0;
function refreshMatchStats() {
  if (!state || state.matchState !== "running" || state.mode === "battleground") liveMatch.hidden = true;
  if (liveMatch.hidden || !state || performance.now() < statsRefresh) return;
  const table = document.querySelector<HTMLElement>("#liveMatchTable")!;
  const html = renderScoreboard(state.matchStats, state.players, state.you);
  if (statsContent !== html) {
    table.innerHTML = html;
    statsContent = html;
  }
  statsRefresh = performance.now() + 330;
}
liveMatch.onclick = e => {
  if (e.target === liveMatch || (e.target as Element).closest("button")) liveMatch.hidden = true;
};
const holdMatchStats = installMatchStatsHold(visible => {
  liveMatch.hidden = !visible;
  if (visible) {
    statsRefresh = 0;
    refreshMatchStats();
  }
});
window.addEventListener("keydown", (event) => {
  if (raidCinematic) {
    if (event.key === "Escape" || event.code === "Escape") {
      event.preventDefault();
      if (!event.repeat) finishRaidCinematic();
    }
    return;
  }
  if (isTypingInTextField() || document.querySelector("dialog[open]")) return;
  if (state?.matchState !== "running") return;
  if (state.mode !== "battleground" && holdMatchStats(event)) return;
  if (event.code === "Escape" && !liveMatch.hidden) {
    event.preventDefault();
    liveMatch.hidden = true;
    return;
  }
  if (state.players[state.you]?.spectator) return;
  unlockAudio();
  if (!event.ctrlKey && !event.metaKey && !event.altKey &&
      ((event.code === "KeyJ" && settings.autoWalk) || (event.code === "KeyB" && state.mode === "battleground"))) {
    event.preventDefault();
    if (!event.repeat) event.code === "KeyJ" ? toggleAutoWalk() : toggleMount();
    return;
  }
  if (event.code === "KeyV" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) allyMeters.checked = toggleAllyHealthBars();
    return;
  }
  if (event.code === "KeyT" && state.mode === "battleground" && !event.ctrlKey && !event.metaKey) {
    const flag = interactableFlag(state as unknown as PvpState);
    if (flag && !event.repeat) send({type:"interact_flag",team:flag.team});
    return;
  }
  if (event.code === "Escape") {
    event.preventDefault();
    if (event.repeat) return;
    if (groundAim.slot) groundAim.cancel();
    else clearTarget();
    return;
  }
  let movementChanged = false;
  if (!event.repeat && (event.code === "KeyW" || event.code === "KeyS") && autoWalking) {
    autoWalking = false;
    uiDirty = true;
  }
  if (event.code === "KeyW") input.up = true;
  if (event.code === "KeyS") input.down = true;
  if (event.code === "KeyA") input.left = true;
  if (event.code === "KeyD") input.right = true;
  movementChanged = ["KeyW", "KeyS", "KeyA", "KeyD"].includes(event.code);
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) send({ type: "jump" });
  }
  const allyKey = event.key.toLowerCase() === "y";
  if ((event.code === "Tab" || allyKey) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) cycleTarget(event.shiftKey || allyKey);
  }
  const slot = actionSlot(event, slotKeys);
  if (slot > 0 && !event.altKey && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    // Holding a key must not repeatedly arm and cancel placement.
    if (!event.repeat) {
      hideAbilityTooltip();
      cast(slot);
      const {button} = hotbar[slot - 1];
      if (button?.dataset.abilityId) button.animate(
        [{ borderColor: "#fff", boxShadow: "0 0 16px #f4c55a, inset 0 0 14px #fff6cd" }, {}],
        { duration: 230 },
      );
    }
  }
  if (movementChanged && !event.repeat) send({ type: "input", movement: input });
});
window.addEventListener("keyup", (event) => {
  if (raidCinematic || state?.players[state.you]?.spectator) return;
  if (isTypingInTextField() || document.querySelector("dialog[open]")) return;
  if (state?.matchState !== "running") return;
  let movementChanged = false;
  if (event.code === "KeyW") input.up = false;
  if (event.code === "KeyS") input.down = false;
  if (event.code === "KeyA") input.left = false;
  if (event.code === "KeyD") input.right = false;
  movementChanged = ["KeyW", "KeyS", "KeyA", "KeyD"].includes(event.code);
  if (movementChanged) send({ type: "input", movement: input });
});
function stopMovement() {
  autoWalking = false;
  uiDirty = true;
  stopTouchMovement();
  input.up=input.down=input.left=input.right=false;
  if(!raidCinematic && state?.matchState==="running") send({type:"input",movement:input});
}
window.addEventListener("blur",stopMovement);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    orbit.cancel();
    stopMovement();
  }
});
const { dialog: settingsDialog, open: openSettings, updateVote } = installSettings({
  apply() {
    if (!settings.autoWalk) setAutoWalk(false);
    performanceMeter.show(settings.performanceMeter);
    applyVisuals(settings, budget.reduced);
    uiDirty = true;
    lighting.apply();
    soundtrack?.mix(settings.music, settings.effects, settings.voice, settings.master);
    if (!settings.adaptive) adaptResolution(false);
    applyResolution();
  },
  opened() {
    orbit.cancel();
    stopMovement();
    unlockAudio();
    playUiClickSound();
  },
  syncProfile: () => syncPreferences(send),
  openProfile,
  vote: vote => send({ type: "vote_end_match", vote }),
});
setInterval(() => {
  if (movementHeld() &&
      ws?.readyState === WebSocket.OPEN && state?.matchState === "running" &&
      !state.players[state.you]?.spectator && performance.now() - lastInputAt >= 150) {
    send({ type: "input", movement: input });
  }
}, 200);

function clearTarget() {
  const me = state?.players[state.you];
  if (!me || me.spectator) return;
  me.targetId = me.allyTargetId = optimisticAllyTargetId = null;
  markSelectedPartyFrame(null);
  uiDirty = true;
  send({ type: "clear_target" });
}

// Share the range checks and the flag mesh raycast for a click and a hover.
// Picking is skipped entirely away from a usable objective.
function flagAt(x:number,y:number) {
  if(state?.mode!=="battleground" || groundAim.slot) return;
  const flag=interactableFlag(state as unknown as PvpState);
  if(!flag) return;
  const me=state.players[state.you];
  if(me.iceBlocked || (me.shield??0)>10000 || me.stunRemaining || me.feared) return;
  if("base" in flag && (me.casting || me.jumping || me.charging || movementHeld())) return;
  if(flag.team!==me.team && (me.stealthed || (me.form && me.form!=="none") ||
    me.activeEffects?.some(e=>e.abilityId==="emberfall_recent_drop"))) return;
  return scene.pick(x,y,m=>m.metadata?.flag===flag.team && m.isEnabled() && m.isVisible && m.isPickable)
    ?.pickedMesh ? flag.team : undefined;
}

if(isPvpMode) {
  let pointer:{x:number;y:number}|undefined, last=0;
  canvas.addEventListener("pointermove",e=>{
    if(e.pointerType!=="mouse") return;
    pointer={x:e.offsetX,y:e.offsetY};
    last=0;
  });
  canvas.addEventListener("pointerleave",()=>{
    pointer=undefined;
    canvas.classList.remove("flagReady");
  });
  scene.onAfterRenderObservable.add(()=>{
    // The camera, banner and player can move beneath a stationary pointer.
    if(!pointer || performance.now()-last<65) return;
    last=performance.now();
    canvas.classList.toggle("flagReady",!!flagAt(pointer.x,pointer.y));
  });
}

function pickTarget(x: number, y: number, secondary: boolean, plateId?: string) {
  if (state?.players[state.you]?.spectator) return;
  if (secondary && state?.mode !== "battleground") return;
  unlockAudio();
  if (plateId && !secondary) {
    if (playerNameLabels.has(plateId) || enemyBars.has(plateId)) selectUnit(plateId);
    return;
  }
  const flag=flagAt(x,y);
  if (flag) {
    send({type:"interact_flag",team:flag});
    return;
  }
  if (secondary) return;
  const me = state?.players[state.you];
  const hostile = new Set<string>();
  if (state && isPvpMode && me) {
    for (const owner of Object.values(state.players)) {
      if ((owner as any).team === (me as any).team) continue;
      for (const pet of owner.summons ?? []) if (pet.kind !== "circle" && pet.hp > 0) hostile.add(pet.id);
    }
  }
  const pick = scene.pick(x, y, mesh => (mesh.metadata?.summonId ? hostile.has(mesh.metadata.summonId)
    : !!mesh.metadata?.entityId) && mesh.isEnabled() && mesh.isPickable && mesh.isVisible);
  const id = pick?.pickedMesh?.metadata?.summonId ?? pick?.pickedMesh?.metadata?.entityId
    ?? (isRaidMode && !inSpire ? pickFooting(scene, x, y, meshes.values()) : undefined);
  if (!id) return clearTarget();
  selectUnit(id);
}

function selectUnit(id: string) {
  if (state?.players[id]) {
    targetPartyPlayer(id);
    return;
  }
  optimisticAllyTargetId = null;
  send({ type: "select_target", targetId: id });
}

const bossEffects = !isRaidMode && !isPvpMode ? createBossEffects(scene, meshes) : null;
engine.runRenderLoop(() => {
  if (settings.performanceMeter) performanceMeter.frame(ws);
  const currentState = state;
  const previewing = !isPvpMode && currentState?.matchState === "lobby";
  if (previewing !== isShowingHero) {
    isShowingHero = previewing;
    applyResolution();
  }
  adaptResolution(currentState?.matchState === "running");
  if (raidCinematic) {
    try {
      if (raidCinematic.render()) return;
    } catch (error) {
      console.warn("Could not render the raid cinematic", error);
    }
    finishRaidCinematic();
  }
  const me = currentState?.players[currentState.you];
  if (me && !me.spectator) {
    const position = interpolatedPosition(currentState.you, me.position, "player");
    camera.target.set(position.x, camera.target.y, position.z);
  } else if (me?.spectator && currentState?.matchState === "running") {
    const active = Object.values(currentState.players).filter((p) => !p.spectator);
    if (active.length) {
      const avgX = active.reduce((sum, p) => sum + p.position.x, 0) / active.length;
      const avgZ = active.reduce((sum, p) => sum + p.position.z, 0) / active.length;
      camera.target.set(avgX, camera.target.y, avgZ);
    }
  }
  updateCamera();
  const canvasFilter = me?.dead ? "grayscale(1) contrast(0.9) brightness(0.72)" : "";
  if (canvasFilter !== lastCanvasFilter) {
    canvas.style.filter = canvasFilter;
    lastCanvasFilter = canvasFilter;
  }
  renderPendingUi();
  magic.restore();
  renderWorld();
  if (!isRaidMode && !isPvpMode) {
    const battle = currentState?.matchState === "running" ? currentState : null;
    wavePickups.render(battle);
    bossEffects?.(battle?.wave.boss ? battle.enemies : undefined);
    renderWaveEvent(battle?.wave, snapshotReceivedAt, soundtrack);
  }
  animateFallen();
  updateLobbyPreviewPlacement();
  if (currentState?.matchState==="lobby") {magic.render(null);scene.render();return;}
  animateWorld();
  magic.render(currentState ?? null, budget.reduced);
  animatePvpStartGates();
  groundAim.update();
  updateHoverRangeIndicator();
  updateCastBar();
  updateAutoAttackBar();
  updateOverheadUi();
  finishFearFrame();
  scene.render();
});
document.querySelector("#classPreviewInfo")!.innerHTML = `<h2>Choose a class</h2><p>Select a class to preview it and enable Ready.</p>`;
// The minimap follows the camera. Movement follows the last steering angle.
function movementDirection() {
  const x = stickDirection?.x ?? Number(input.right) - Number(input.left);
  const z = stickDirection?.z ?? Number(forwardHeld()) - Number(input.down);
  const norm = Math.hypot(x, z) || 1;
  const cos = Math.cos(orbit.movementYaw) / norm, sin = Math.sin(orbit.movementYaw) / norm;
  return { x: x * cos - z * sin, z: x * sin + z * cos };
}
let lastInputYaw = 0, lastInputAt = 0;
function updateCamera(immediate = false) {
  const portrait = document.body.classList.contains("mobilePortrait");
  const me = state?.players[state.you];
  const playing = state?.matchState === "running";
  // Keep the fighter centered at the same zoom before and after the gates lift.
  const close = isPvpMode && playing && !me?.spectator;
  const vale = playing && state?.mode === "battleground";
  orbit.battleground(vale,me?.team==="blue");
  camera.minZ = vale ? .09 : 1;
  camera.maxZ = vale ? (state as unknown as PvpState).arenaChoice==="suncrest" ? 525 : 350 : 10000;
  camera.fov = vale ? .95 : .8;
  // Keep the player's chosen orbit unchanged from the first pull to the boss.
  const spireBoss = inSpire && playing && state?.raid?.stage === "boss" ? state.raid : null;
  // Give Ragnaros and the returning ring enough headroom above the raid.
  // Orbit eases this distance and still applies the player's own zoom.
  const fireLord = playing && state?.moltenFloors && state.raid?.dungeon
    && state.raid.room === 10 && state.raid.stage === "boss";
  // Reserve space above the drake as it banks, keeping its ground
  // shadow and the hero in frame at the closest setting on either axis.
  const waveBoss = playing && !isRaidMode && !isPvpMode && state?.wave.boss && state.wave.state === "active";
  let height = 0;
  if (waveBoss) for (const id in state!.enemies) height = Math.max(height, state!.enemies[id].airborne ?? 0);
  const radius = vale ? (portrait ? 34 : 26) : close ? (portrait ? 54 : 42)
    : waveBoss ? (portrait ? 62 : 46) + 20*height
    : spireBoss ? (spireBoss.room >= 9 ? 59 : 48) + (portrait ? 10 : 0)
    : fireLord ? (portrait ? 64 : 60)
    : playing && state?.wave.event?.kind === "skyfire" ? (portrait ? 76 : 64)
    : playing && state?.wave.event?.kind === "rift" ? (portrait ? 79 : 53)
    : playing && state?.wave.event?.kind === "flood" ? (portrait ? 65 : 47)
    : playing && state?.wave.event?.kind === "glacier" ? (portrait ? 66 : 46)
    : playing && state?.wave.event?.kind === "grove" ? (portrait ? 67 : 47)
    : playing && state?.wave.event ? (portrait ? 51 : 42)
    : portrait ? PORTRAIT_CAMERA_RADIUS : DESKTOP_CAMERA_RADIUS;
  const ground = playing && !me?.spectator ? me?.position.y ?? 0 : 0;
  // Follow the airborne body over a ledge, without bobbing the camera for a normal jump.
  const elapsed = (me?.jumpTime ?? 0) + Math.min(.09,(performance.now()-snapshotReceivedAt)/1000);
  const floor = me?.jumping && me.jumpBase !== undefined
    ? Math.max(ground,me.jumpBase + Math.min(0,verticalOffset(elapsed, me.jumpLift))) : ground;
  const lift = playing && me && !me.dead && me.leapTime !== undefined
    ? leapFrame(leapElapsed(me))?.height : 0;
  orbit.update(engine.getDeltaTime(), radius, vale ? floor + (me?.spectator ? 21 : me?.mounted ? 2.25 : 1.62) : floor + height * 1.65, immediate || !playing, lift);
  if(vale) battlegrounds?.camera(engine.getDeltaTime());
  // The same forward framing on every pull. Boss spawns never change zoom or aim.
  if (isRaidMode && !inSpire) camera.targetScreenOffset.y = playing ? -camera.radius * .112 : 0;
  // Refresh projection before the world-space HUD, ground reticle and terrain update.
  camera.getViewMatrix();
  if (playing && !me?.spectator && (movementHeld() || orbit.steering)
      && Math.abs(orbit.movementYaw - lastInputYaw) > .003
      && performance.now() - lastInputAt >= (orbit.steering ? 25 : 45)) {
    send({ type: "input", movement: input });
  }
}

function syncResponsiveMode() {
  const viewportWidth = window.visualViewport?.width || window.innerWidth;
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  const touchDevice = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
  const mobilePortrait = (viewportWidth <= 900 || touchDevice) && viewportHeight >= viewportWidth;
  document.body.classList.toggle("mobilePortrait", mobilePortrait);
  return mobilePortrait;
}

function syncPvpViewport() {
  if (!isPvpMode) return;
  const view = window.visualViewport;
  hud.style.setProperty("--view-top", (view?.offsetTop ?? 0) + "px");
  hud.style.setProperty("--view-height", (view?.height || window.innerHeight) + "px");
}

function resizeGame() {
  hideEffectTooltip();
  syncPvpViewport();
  applyResolution();
  engine.resize();
  syncResponsiveMode();
  updateCamera(true);
}
window.addEventListener("resize", resizeGame);
window.addEventListener("orientationchange", resizeGame);
window.visualViewport?.addEventListener("resize", resizeGame);
window.visualViewport?.addEventListener("scroll", syncPvpViewport);
window.addEventListener("pageshow", syncPvpViewport);
resizeGame();

// Touch casts immediately. Offer the same current details on mobile without
// intercepting taps or delaying spells for a long-press gesture.
const spellBook = settingsDialog.querySelector<HTMLDetailsElement>(".spellBook")!;
spellBook.insertAdjacentHTML("beforebegin", `
  <details id="bgDisplay" hidden>
    <summary>Battlefield display &amp; stats</summary>
    <label><input id="bgNames" type="checkbox"> Show all ally names</label>
    <label><input id="bgAllyMeters" type="checkbox"> Show ally names and health bars</label>
    <label><input id="bgCombatLabels" type="checkbox"> Full enemy bars and all healing numbers</label>
    <p>Tap Allies or Foes to select a fighter. Tap a flag at the top to target its carrier. Tap the map for distances.</p>
    <p>Tap your buffs to inspect or remove them. Choose Drop flag to pass it to another runner.</p>
    <div id="bgPlayerStats"></div>
  </details>`);
const bgDisplay = settingsDialog.querySelector<HTMLDetailsElement>("#bgDisplay")!;
const allyMeters = bgDisplay.querySelector<HTMLInputElement>("#bgAllyMeters")!;
const allyNames = bgDisplay.querySelector<HTMLInputElement>("#bgNames")!;
const combatLabels = bgDisplay.querySelector<HTMLInputElement>("#bgCombatLabels")!;
// These switches affect this tab only. Don't persist them as profile settings.
bgDisplay.addEventListener("input", event => {
  event.stopPropagation();
  if (event.target === allyMeters) toggleAllyHealthBars();
  allyNames.disabled = allyMeters.checked;
});
const learnedAbilities = settingsDialog.querySelector<HTMLElement>("#learnedAbilities")!;
function updateSpellBook(me?: PlayerState) {
  spellBook.hidden = !me?.abilities.length || me.spectator || state?.matchState !== "running";
  if (spellBook.hidden || !spellBook.open || !me || !state) return;
  const abilities = state.abilities;
  const signature = JSON.stringify([me.classId, me.stats, me.form, me.iceBlocked, me.abilities, me.abilitySlots]);
  if (signature === lastSpellBookSignature) return;
  lastSpellBookSignature = signature;
  const content = me.abilities.filter(id => abilitySlot(me, id)).map(id => {
    const ability = abilities[id];
    const cancel = returnsToDruid(me, ability) || releasesIceBlock(me, id);
    const title = cancel ? (me.iceBlocked ? "Cancel Ice Block" : "Druid Form") : ability.name;
    return `<article><b>${title}</b>${previewMetrics(ability, cancel)}${cancel ? "" : `<p>${abilityDescription(id)}</p>`}</article>`;
  }).join("");
  learnedAbilities.innerHTML = content;
}

function renderUi() {
  if (!state) return;
  const mobilePortrait = syncResponsiveMode();
  const touchControls = mobilePortrait || window.matchMedia("(pointer: coarse)").matches;
  const me = state.players[state.you];
  updateDeathRecap(state.matchState === "running" && me?.dead && !me.spectator ? state.deathRecap : undefined);
  updateVote(state.endMatchVote);
  if (settingsDialog.open) {
    updateSpellBook(me);
    bgDisplay.hidden = !touchControls || state.mode !== "battleground" || state.matchState !== "running" || !!me?.spectator;
    allyNames.disabled = allyMeters.checked;
  }
  const you = state.you;
  const isSpectator = me?.spectator === true;
  if (!isPvpMode) updateDamage(state.players, touchControls || (isRaidMode && innerWidth <= 900), state.matchState === "running", state.matchStats);
  const wasLobby = document.body.dataset.mode === "lobby";
  if (wasLobby && state.matchState === "running") syncPvpViewport();
  if (document.body.dataset.mode !== state.matchState) document.body.dataset.mode = state.matchState;
  if (document.body.dataset.spectator !== String(isSpectator)) document.body.dataset.spectator = String(isSpectator);
  document.querySelector<HTMLElement>("#lobby")!.style.display = state.matchState === "lobby" ? "block" : "none";
  document.querySelector<HTMLElement>("#hud")!.style.display = state.matchState === "lobby" ? "none" : "block";
  document.querySelector<HTMLElement>("#classPreviewInfo")!.style.display = !isPvpMode && state.matchState === "lobby" ? "block" : "none";
  const inLobby = state.matchState === "lobby";
  camera.layerMask = inLobby ? LOBBY_LAYER : 0x0fffffff;
  scene.clearColor.a = inLobby ? 0 : 1;
  sanctum?.(!inLobby, state.wave.zone);
  renderLegacy(state);
  if (!isPvpMode) {
    if (state.raid) raidUI?.update(state.raid, state.raidGuide, state.matchState, !!isSpectator, !!me?.dead, state, orbit.yaw);
    if (inLobby && me && !isSpectator) {
      selectedClassId = me.classId;
      const preview = me.classId || (isRaidMode ? "paladin" : "warrior");
      if (classPreview?.metadata?.classId !== preview || classPreview.metadata.combatRole !== me.combatRole
          || classPreview.metadata.armorSet !== (me.armorSet ?? "default")
          || (!me.classId && !document.body.classList.contains("choosing"))) updateClassPreview(preview);
      document.body.classList.toggle("choosing", !me.classId);
    }
    raidWarning?.(state.groundEffects || [], me, state.matchState === "running");
    const warnings: Danger[] = [];
    if (me && !me.dead && !me.spectator) for (const effect of state.groundEffects || []) {
      if (!effect.telegraph || effect.markedPlayerId === me.id || !insideZone(effect,me.position)) continue;
      const warning = localWarning(effect,me.position);
      if (warning) warnings.push(warning);
    }
    if (warnings.length && !warnings.some(w => w.lethal) && !document.body.classList.contains("inDanger") && performance.now() - lastDangerCueAt > 900) {
      // Only the endangered player hears the rising cue, once per entry.
      lastDangerCueAt = performance.now();
      gliss(510, 940, 0.125, "triangle", 0.046);
      tone(1230, 0.09, "sine", 0.021, 0.10);
    }
    updateEncounter(state, enemyAbilityNames, warnings, state.raid ? raidTitle : regions[state.wave.zone || "grove"]);
  }
  if (wasLobby && state.matchState !== "lobby") {
    setLobbyStatsOpen(false);
    document.querySelector<HTMLElement>("#statTooltip")!.style.display = "none";
    hideStatTooltip();
  }
  if (classPreview) classPreview.setEnabled(state.matchState === "lobby" && !isSpectator);
  text("countdown", state.countdown ? `Starting in ${Math.ceil(state.countdown)}` : "");
  if (isPvpMode) renderPvpLobby(state as any, send);
  raidBuild?.render(state as unknown as BuildState);
  if (inLobby && me) renderCombatRole(me, state.classes[me.classId ?? ""]?.tankThreatMultiplier);
  updateBotPicker(state);
  if (!isPvpMode && inLobby) {
    const currentState = state;
    const lobbyPlayerList=document.querySelector<HTMLElement>("#lobbyPlayers")!;
    const roster=Object.values(currentState.players).map(p=>[p.id,p.name,p.classId,p.combatRole,p.randomClass,p.botRole,p.ready,p.spectator]);
    const rosterKey=JSON.stringify(roster);
    if(lobbyPlayerList.dataset.roster!==rosterKey) {
      lobbyPlayerList.dataset.roster = rosterKey;
      document.body.classList.toggle("groupLobby", roster.length > 1);
      lobbyPlayerList.innerHTML = `<h3 data-testid="lobby-player-count">Players connected: ${Object.keys(currentState.players).length}</h3>` + Object.values(currentState.players).map((p) => {
      const isYou = p.id === you;
      const classes = currentState.classes;
      const className = p.randomClass ? "Random" : p.spectator ? "spectator" : p.classId ? classes[p.classId]?.name || p.classId : "choosing class";
      const classLabel = p.randomClass ? "random" : p.spectator ? "spectator" : p.classId || "none";
      const role = !p.isBot && !p.spectator && roleLabel(p);
      const status = p.spectator ? "Spectator" : p.isBot ? botRoleLabel(p.botRole) : p.ready ? "Ready" : p.classId ? "Preparing" : "";
      return `<div class="lobbyPlayer${p.ready ? " ready" : ""}${isYou ? " you" : ""}${p.spectator ? " spectator" : ""}" data-testid="lobby-player" data-id="${p.id}">
        <b>${p.randomClass ? "Training Bot" : escapeHtml(p.name)}${isYou ? " (you)" : ""}</b>
        <span data-class-label="${classLabel}">${className}${role ? " · " + role : ""}</span>
        <span class="lobbyStatus">${status}</span>
      </div>`;
      }).join("");
    }
    document.querySelectorAll<HTMLButtonElement>("[data-class]").forEach((btn) => {
      btn.classList.toggle("selectedClass", Boolean(me?.classId) && btn.dataset.class === me?.classId);
      btn.disabled = isSpectator || !!me?.ready;
    });
    partyToggle.textContent = `Party · ${roster.length}`;
    const hasClass = Boolean(me?.classId);
    if(me) preparation?.render({me, members:Object.values(currentState.players), choices:me.classId === "rogue" ? currentState.upgrades.filter(u => u.id !== "max_resource") : currentState.upgrades,
      heroName:classInfo[me.classId || "warrior"]?.name || ""});
    document.body.style.setProperty("--selected-class-color", classPresentation[me?.classId || ""]?.color || "#d6b66b");
    if (hasClass && me?.classId) {
      const previewInfoSignature = classPreviewSignature(me.classId);
      if (previewInfoSignature !== lastClassPreviewInfoSignature) {
        renderClassPreviewInfo(me.classId);
        lastClassPreviewInfoSignature = previewInfoSignature;
      }
    }
    const nameInput = document.querySelector<HTMLInputElement>("#playerName")!;
    nameInput.disabled = isSpectator && state.matchState === "lobby";
    const isEditingName = document.activeElement === nameInput;
    if (me && !isEditingName && nameInput.value !== me.name) nameInput.value = me.name;
    if (ws.readyState === WebSocket.OPEN) {
      text("connection", isSpectator ? "Spectator mode — waiting for the next match" : "Connected");
    }
  }
  if (!me) return;
  if (inLobby) {
    if (!wasLobby) {
      groundAim.cancel();
      stopMovement();
      actions.clear(); releases.length=0;
      deferUpgrade = false;
      orbit.reset(true);
      lastUpgradeSignature = "";
      if (!isRaidMode) text("wave", "Wave 0");
      document.querySelector<HTMLElement>("#end")!.style.display = "none";
    }
    playMatchStateSound(state.matchState);
    return;
  }
  const bars = document.querySelector<HTMLElement>("#bars")!;
  const action = document.querySelector<HTMLElement>("#action")!;
  const cast = document.querySelector<HTMLElement>("#cast")!;
  const statsPanel = document.querySelector<HTMLElement>("#statsPanel")!;
  const mobileControls = document.querySelector<HTMLElement>("#mobileControls")!;
  const levelPanel = document.querySelector<HTMLElement>("#levelPanel")!;
  const targetFrame = document.querySelector<HTMLElement>("#target")!;
  const party = document.querySelector<HTMLElement>("#party")!;
  if (isSpectator) {
    bars.style.display = "none";
    action.style.display = "none";
    cast.style.display = "none";
    statsPanel.style.display = "none";
    levelPanel.style.display = "none";
    targetFrame.style.display = "none";
    mobileControls.style.display = "none";
    party.style.pointerEvents = "none";
  } else {
    bars.style.display = "grid";
    action.style.display = touchControls ? "grid" : "flex";
    statsPanel.style.display = touchControls ? "none" : "block";
    targetFrame.style.display = "block";
    mobileControls.style.display = touchControls ? "block" : "none";
    party.style.pointerEvents = "auto";
  }
  text("level", `Level ${me.level}`);
  width("hp", me.hp / me.maxHealth);
  width("res", me.resource / me.maxResource);
  const xpToNextLevel = me.xpToNextLevel;
  const xpRing = document.getElementById("xp")!;
  const percent = xpToNextLevel ? Math.min(100, 100 * me.xp / xpToNextLevel) : 100;
  xpRing.style.setProperty("--progress", percent + "%");
  xpRing.setAttribute("aria-valuenow", String(Math.round(percent)));
  xpRing.setAttribute("aria-valuetext", xpToNextLevel ? me.xp + " / " + xpToNextLevel + " XP" : "Max level");
  text("hpLabel", `HP ${Math.round(me.hp)}/${Math.round(me.maxHealth)}`);
  const shield = document.getElementById("shieldAmount")!;
  const amount = me.shield ?? 0;
  shield.hidden = !amount || amount > 10000;
  if (!shield.hidden) setLabel(shield, String(amount));
  text("resLabel", `${resourceLabel(me.resourceType)} ${Math.round(me.resource)}/${Math.round(me.maxResource)}`);
  syncEffectGroups(document.querySelector<HTMLElement>("#selfEffects")!, me.activeEffects || [], "self");
  showWaveBuffs(me.waveBuffs);
  renderStatsPanel(me);
  if (isPvpMode) renderPvpRound(state as unknown as PvpState, orbit.yaw);
  updateTravel(me, state.mode === "battleground", state.matchState === "running" && !me.spectator, settings.autoWalk, autoWalking);
  const selectedAllyId = me.allyTargetId || (!me.targetId ? optimisticAllyTargetId : null);
  syncPartyFrames(Object.values(state.players).filter((p) => !p.spectator && (!isPvpMode || (p as any).team === (me as any).team)), selectedAllyId);
  const petOwner = isPvpMode && me.targetId && !state.players[me.targetId]
    ? Object.values(state.players).find(p => p.summons?.some(s => s.id === me.targetId)) : undefined;
  const pet = petOwner?.summons?.find(s => s.id === me.targetId);
  const opponent = me.targetId ? state.heroes[me.targetId] : undefined;
  const visibleOpponent = opponent && !concealedFrom(opponent, me.id) ? opponent : undefined;
  const target = pet ? { ...pet, name: state.abilities[pet.abilityId]?.name ?? pet.kind, activeEffects: [] }
    : opponent ? visibleOpponent : me.targetId ? state.enemies[me.targetId] : me.allyTargetId ? state.players[me.allyTargetId] : null;
  for (const [id, node] of companionMeshes) {
    if (node.metadata?.footing) paintFooting(node, id === pet?.id ? "enemy" : "none");
  }
  const friendly = !!target && target.id === selectedAllyId;
  arcTarget = target ? {hp:target.hp, maxHealth:target.maxHealth, friendly} : null;
  if (!groundAim.slot) {
    const mobileBg = touchControls && state.mode === "battleground";
    // Mirror images show the same mana as their caster above the model and in the portrait.
    const pool = pet?.kind === "image" ? petOwner : target ? state.heroes[target.id] : undefined;
    showTarget(targetFrame, target, friendly, pool);
    const portrait = targetFrame.querySelector<HTMLElement>(".targetPortrait")!;
    if (mobileBg && target) {
      const {x,z} = target.position;
      portrait.dataset.distance = Math.round(Math.hypot(me.position.x - x, me.position.z - z)) + " m";
    } else delete portrait.dataset.distance;
  }
  syncEffectGroups(document.querySelector<HTMLElement>("#targetEffects")!, groundAim.slot ? [] : target?.activeEffects || [], "target");
  const hotbarSignature = JSON.stringify([me.classId, me.stats, me.form, me.iceBlocked, me.abilities, me.abilitySlots, me.formSkillReplaces]);
  const refreshValues = hotbarSignature !== lastHotbarSignature;
  lastHotbarSignature = hotbarSignature;
  const silence = silenceRemaining(me);
  for (let slot = 1; slot <= MAX_ABILITY_SLOTS; slot++) {
    const abilityId = me.abilities.find((id) => abilitySlot(me, id) === slot);
    const {button: btn, name, cooldown: cooldownLabel, overlay} = hotbar[slot - 1];
    // The active block turns its own slot into a free exit after the GCD.
    // Preserve the spell's real cooldown for when the block ends.
    const releaseIce = releasesIceBlock(me, abilityId);
    const cooldown = abilityId && !releaseIce ? me.cooldowns[abilityId] || 0 : 0;
    const globalCooldown = abilityId ? Math.max(me.globalCooldown || 0, silence) : 0;
    const shownCooldown = Math.max(cooldown, globalCooldown);
    const ability = abilityId ? state.abilities[abilityId] : undefined;
    const resourceShortfall = ability ? abilityResourceShortfall(me, ability) : 0;
    const lacksResource = resourceShortfall > 0;
    const execute = abilityId === "warrior_execute";
    // The server checks exact HP and rage before rounding the HUD values.
    const executeReady = execute && !!me.targetId && !!me.executeReady;
    btn.classList.toggle("executeReady", executeReady);
    btn.classList.toggle("executeLocked", execute && !executeReady);
    if (execute) btn.setAttribute("aria-disabled", String(!executeReady));
    else if (btn.hasAttribute("aria-disabled")) btn.removeAttribute("aria-disabled");
    const revert = !!ability && returnsToDruid(me, ability);
    if (refreshValues) {
      // A bonus on an unused key has no persistent binding to move.
      btn.draggable = window.matchMedia("(pointer: fine)").matches && (!ability?.formSkill || !!me.formSkillReplaces);
      const values = ability ? abilityValues(ability, formAbilityStats(ability, me.stats, state.abilities, me.form),
        state.classes[ability.classId], releaseIce || revert) : undefined;
      updateHotbarValues(btn, values);
    }
    const iconId = revert ? "druid_return" : abilityId || "";
    if (btn.dataset.icon !== iconId) {
      btn.style.setProperty("--sigil", sigil(iconId));
      btn.dataset.icon = iconId;
      btn.dataset.abilityId = abilityId || "";
    }
    btn.classList.toggle("onCooldown", shownCooldown > 0);
    btn.classList.toggle("globalCooldown", globalCooldown > 0 && cooldown <= globalCooldown);
    btn.classList.toggle("releaseIce", releaseIce);
    btn.classList.toggle("insufficientResource", lacksResource);
    const summoned = me.summons?.filter(s => s.abilityId === abilityId);
    const returning = abilityId === "warlock_demonic_circle" && summoned?.length;
    btn.classList.toggle("bondActive", Boolean(summoned?.length || (me.presence && abilityId === `deathknight_${me.presence}_presence`) ||
      (me.pet && abilityId === `warlock_summon_${me.pet}`)));
    let hint = lacksResource ? `${formatResourceAmount(resourceShortfall)} more ${resourceLabel(ability?.resourceCost?.type || me.resourceType)} required` : "";
    if (execute) {
      if (executeReady) hint = "Execute ready";
      else if (!me.targetId || !target || target.hp / target.maxHealth >= .35) hint = castFailures.execute;
      else if (!hint && !shownCooldown) hint = "Execute unavailable";
    }

    const label = releaseIce ? "Cancel" : revert ? "Druid Form" : returning ? "Return" : ability?.name || "Empty";
    if (btn.title !== hint) btn.title = hint;
    if (name.textContent !== label) {
      name.textContent = label;
      name.classList.toggle("condensed", /\S{9}/.test(label));
      btn.setAttribute("aria-label", releaseIce ? "Cancel Ice Block" : label);
    }
    const count = summoned?.length ? String(summoned.length) : undefined;
    if (btn.dataset.summoned !== count) {
      if (count) btn.dataset.summoned = count;
      else delete btn.dataset.summoned;
    }
    overlay.style.display = shownCooldown > 0 ? "block" : "none";
    const clock = shownCooldown > 59;
    cooldownLabel.toggleAttribute("data-clock", clock);
    setLabel(cooldownLabel, shownCooldown > 0 ? remainingTime(shownCooldown) : "");
    if (ability && shownCooldown > 0) {
      const duration = cooldown > globalCooldown ? abilityCooldown(ability, me.stats) : silence ? 1 : 1 - (me.stats.cooldownReduction || 0);
      sweep(overlay, shownCooldown, duration);
    }
  }
  // Keep an open tooltip in sync when an upgrade changes the player's CDR.
  if (hoveredAbilityId) {
    const hoveredButton = document.querySelector<HTMLButtonElement>(`#action [data-ability-id="${CSS.escape(hoveredAbilityId)}"]`);
    if (hoveredButton) showAbilityTooltip(hoveredButton);
    else hideAbilityTooltip();
  }
  const panel = document.querySelector<HTMLElement>("#levelPanel")!;
  const upgradeSignature = me.pendingUpgrades.length
    ? JSON.stringify([me.level, me.pendingUpgradeCount, me.pendingUpgrades.map(u => u.id), me.stats, me.form])
    : "";
  if (upgradeSignature !== lastUpgradeSignature) {
    // Don't cover the player with a full-width menu mid-fight.
    if (me.pendingUpgrades.length && !panel.querySelector("[data-upgrade]")) deferUpgrade = true;
    panel.innerHTML = me.pendingUpgrades.length ? (() => {
      const stats = me.pendingUpgrades.filter((u) => u.choiceType !== "spell");
      const spells = me.pendingUpgrades.filter((u) => u.choiceType === "spell");
      const locked = Object.values(state!.abilities)
        .filter(a => a.classId === me.classId && a.pveLevel && me.level < a.pveLevel)
        .map(a => `<div class="lockedSkill"><i class="spellMini" style="background:${sigil(a.id)} center/cover"></i>${a.name} · Lv. ${a.pveLevel}${previewMetrics(a)}</div>`).join("");
      return `<h2>Level ${me.level} · Choose Upgrade</h2><p>${(me.pendingUpgradeCount || 0) > 1 ? me.pendingUpgradeCount+" choices left" : "Improve a stat or learn an ability."}</p>` +
        `<div class="upgradeColumns">` +
        `<div class="upgradeCol"><div class="upgradeColTitle">Stats</div>${stats.map((u) => renderLevelChoice(u)).join("")}</div>` +
        `<div class="upgradeCol"><div class="upgradeColTitle">Abilities</div>${spells.map((u) => renderLevelChoice(u)).join("")}${locked}</div>` +
        `</div>`;
    })() : "";
    lastUpgradeSignature = upgradeSignature;
    upgradeChoiceInFlight = false;
  }
  const upgradeToggle=document.querySelector<HTMLButtonElement>("#learnLater")!;
  if(!me.pendingUpgrades.length || state.matchState!=="running") deferUpgrade=false;
  upgradeToggle.hidden=!me.pendingUpgrades.length || state.matchState!=="running" || !!me.spectator;
  if (state.raid) upgradeToggle.dataset.points = String(me.pendingUpgradeCount || 1);
  upgradeToggle.setAttribute("aria-label", deferUpgrade ? "Spend upgrade" : "Close upgrades");
  upgradeToggle.setAttribute("aria-expanded", String(!deferUpgrade && !upgradeToggle.hidden));
  panel.style.display = !upgradeToggle.hidden && !deferUpgrade ? "block" : "none";
  const end = document.querySelector<HTMLElement>("#end")!;
  const endTitle = document.querySelector<HTMLElement>("#endTitle")!;
  const restartButton = document.querySelector<HTMLButtonElement>("#restart")!;
  const endMatchButton = document.querySelector<HTMLButtonElement>("#endMatch")!;
  if (!isPvpMode || state.matchState !== "victory")
    endTitle.textContent = state.matchState === "victory" ? (isRaidMode ? raidTitle + " cleared" : "Victory") : state.matchState === "defeat" ? "Wipe" : "";
  restartButton.style.display = "inline-block";
  endMatchButton.style.display = state.matchState === "running" && !isSpectator && !(isPvpMode && me.dead) ? "inline-block" : "none";
  end.style.display = endTitle.textContent ? "grid" : "none";
  const scoreboard = document.querySelector<HTMLElement>("#endScoreboard")!;
  refreshMatchStats();
  if (state.mode !== "battleground") scoreboard.innerHTML = endTitle.textContent ? renderScoreboard(state.matchStats, state.players, state.you) : "";
  if (isPvpMode && state.matchState === "victory") {
    const pvp = state as unknown as PvpState;
    playMatchStateSound(pvp.winner === "draw" || isSpectator ? "draw" : pvp.winner === pvp.players[you].team ? "victory" : "defeat");
  } else playMatchStateSound(state.matchState);
}

function isChallenger(enemy: EnemyState): enemy is EnemyState & PlayerState {
  return enemy.type === "challenger";
}

function mergeSnapshot(incoming: IncomingSnapshot): RenderSnapshot {
  if ("raidSpells" in incoming) Object.assign(enemyAbilityNames, incoming.raidSpells);
  let heroes = incoming.players;
  for (const id in incoming.enemies) {
    const enemy = incoming.enemies[id];
    if (!isChallenger(enemy)) continue;
    if (heroes === incoming.players) heroes = { ...heroes };
    heroes[id] = enemy;
  }
  const floor = incoming.wave.event;
  let mapObjects = incoming.mapObjects ?? state?.mapObjects ?? [];
  if (floor && (floor.kind === "glacier" || floor.kind === "grove") &&
      (incoming.mapObjects || state?.wave.event?.kind !== floor.kind || state.wave.event.strength !== floor.strength)) {
    mapObjects = mapObjects.map(prop => {
      const fullRadius = prop.fullRadius ?? prop.radius ?? 0;
      return {...prop, fullRadius, radius: fullRadius * floor.strength, blocksSight: floor.strength > .01};
    });
  }
  return {
    ...incoming,
    heroes,
    raidGuide: incoming.raidGuide ?? state?.raidGuide,
    // Cover changes (e.g. Icebolt) refresh the static packet. Reuse the
    // immutable floor and its wall index throughout this run.
    naxxFloors: stateBeforeDisconnect ? incoming.naxxFloors : state?.naxxFloors ?? incoming.naxxFloors,
    moltenFloors: stateBeforeDisconnect ? incoming.moltenFloors : state?.moltenFloors ?? incoming.moltenFloors,
    arenaRadius: incoming.arenaRadius ?? state?.arenaRadius,
    enemyVision: incoming.enemyVision ?? state?.enemyVision,
    mapObjects,
    abilities: incoming.abilities ?? state?.abilities ?? {},
    classes: incoming.classes ?? state?.classes ?? {},
    attributes: incoming.attributes ?? state?.attributes,
    upgrades: incoming.upgrades ?? state?.upgrades ?? [],
    matchStats: incoming.matchStats ?? state?.matchStats ?? {},
  };
}

function renderPendingUi() {
  if (!uiDirty) return;
  const now = performance.now();
  const interval = state?.matchState === "running" ? 75 : 65;
  if (now - lastUiRenderAt < interval) return;
  renderUi();
  uiDirty = false;
  lastUiRenderAt = now;
}

function blendPosition(previous: Vec, current: Vec, alpha: number) {
  if (alpha >= 1 || (previous.x === current.x && previous.z === current.z && previous.y === current.y)) return current;
  return {
    x: previous.x + (current.x - previous.x) * alpha,
    y: previous.y !== undefined && current.y !== undefined ? lerpValue(previous.y, current.y, alpha) : current.y,
    z: previous.z + (current.z - previous.z) * alpha
  };
}
function interpolatedPosition(id: string, current: Vec, kind: "player" | "enemy"): Vec {
  // Changing halls rebases positions into the next boss's frame of reference.
  if (dungeonOriginChanged()) return current;
  const dash=magic.travelPosition(id,current);
  if(dash)return dash;
  const pull = pullPosition(id,current);
  if(pull)return pull;
  const previous = unfinishedMotion.get(id) ??
    (kind === "player" ? previousState?.players[id]?.position : previousState?.enemies[id]?.position);
  if (!previous || !snapshotReceivedAt) return current;
  const alpha = Math.min(1, Math.max(0, (performance.now() - snapshotReceivedAt) / SNAPSHOT_INTERVAL_MS));
  return blendPosition(previous, current, alpha);
}

function lerpValue(current: number, target: number, amount: number) {
  return current + (target - current) * amount;
}

function angleDelta(current: number, target: number) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

function lerpAngle(current: number, target: number, amount: number) {
  return current + angleDelta(current, target) * amount;
}

function worldStaticSignature(snapshot: Snapshot) {
  const map = snapshot.mapObjects.map((object) => mapObjectSignature(object)).join("|");
  return map;
}

let statsSignature = "";
function renderStatsPanel(me: PlayerState) {
  const signature = JSON.stringify([statsPanelExpanded, me.stats, me.baseStats, me.form]);
  if (statsSignature === signature) return;
  statsSignature = signature;
  const panel = document.querySelector<HTMLElement>("#statsPanel")!;
  const toggle = document.querySelector<HTMLButtonElement>("#statsToggle")!;
  const content = document.querySelector<HTMLElement>("#statsContent")!;
  const orderedStats = ["maxHealth", "maxResource", "attackPower", "spellPower", "armor", "critChance", "critMultiplier", "moveSpeed", "resourceRegen", "resourceCostMultiplier", "autoAttackDamage", "autoAttackInterval", "autoAttackRange", "cooldownReduction", "castSpeed"];
  panel.classList.toggle("expanded", statsPanelExpanded);
  toggle.setAttribute("aria-expanded", String(statsPanelExpanded));
  toggle.querySelector("b")!.textContent = statsPanelExpanded ? "›" : "‹";
  content.hidden = !statsPanelExpanded;
  content.innerHTML = orderedStats.map((stat) => {
    if (casterForm(me) && stat.startsWith("autoAttack")) return "";
    const hero = state?.classes[me.classId ?? ""];
    const auto = stat === "autoAttackDamage" && hero;
    const value = auto ? autoAttackPreview(me.stats, auto).damage : me.stats?.[stat];
    if (value === undefined) return "";
    const base = auto && me.baseStats ? autoAttackPreview(me.baseStats, auto).damage : me.baseStats?.[stat];
    const improvement = base !== undefined && value !== base ? formatStatImprovement(stat, value, base) : "";
    return `<div class="statRow"><span>${statLabel(stat)}</span><b>${formatStat(stat, value)}${improvement ? ` <em class="statImprovement">${improvement}</em>` : ""}</b></div>`;
  }).join("");
  if (isPvpMode) document.getElementById("bgPlayerStats")!.innerHTML = content.innerHTML;
}

document.querySelector<HTMLElement>("#statsPanel")!.addEventListener("click", (event) => {
  if (!(event.target as HTMLElement).closest("#statsToggle")) return;
  statsPanelExpanded = !statsPanelExpanded;
  const me = state?.players[state.you];
  if (me) renderStatsPanel(me);
});

const scoreboardColumns = [
  ["kills", "Last Hits", "finishes"], ["deaths", "Deaths", ""],
  ["damageDealt", "Damage Dealt", "damage"], ["damageTaken", "Damage Taken", "taken"],
  ["healingDone", "Healing Done", "heal"], ["healingReceived", "Healing Received", "received"],
  ["biggestHit", "Biggest Hit", "crit"],
] as const;

function renderScoreboard(matchStats: Record<string, MatchStats>, players: Record<string, PlayerState>, you: string) {
  const rows = Object.entries(matchStats).sort(([, a], [, b]) => b.damageDealt - a.damageDealt || b.healingDone - a.healingDone);
  const maxima = scoreboardColumns.map(([key]) => Math.max(1, ...rows.map(([,s]) => s[key] ?? 0)));
  return `<table class="scoreboardTable">
    <thead>
      <tr>
        <th scope="col">Player</th>
        <th scope="col">Role</th>
        <th scope="col" class="num">Level</th>
        ${scoreboardColumns.map(([key,label]) => `<th scope="col" class="num" data-key="${key}">${label}</th>`).join("")}
      </tr>
    </thead>
    <tbody>
      ${rows.map(([id, s]) => {
        const isYou = id === you;
        const job = players[id] && roleLabel(players[id]);
        const role = s.spectator ? "Spectator" : s.classId ? (state?.classes[s.classId]?.name || s.classId) + (job ? " · " + job : "") : "—";
        return `<tr class="${s.spectator ? "spectatorRow" : ""}${isYou ? " youRow" : ""}">
          <td class="player"><span>${s.classId ? `<img alt="" src="/art/${escapeHtml(s.classId)}.svg">` : ""}
            <b>${escapeHtml(s.name)}</b>${isYou ? "<em>You</em>" : ""}</span></td>
          <td class="role">${escapeHtml(role)}</td>
          <td class="num" data-label="Level">${s.level}</td>
          ${scoreboardColumns.map(([key,label,tone], i) => {
            const value = s[key] ?? 0;
            const width = Math.round(100 * value / maxima[i]);
            return `<td class="num ${tone}" data-label="${label}" data-key="${key}" style="--score:${width}%">${formatScoreboardNumber(value)}</td>`;
          }).join("")}
        </tr>`;
      }).join("")}
    </tbody>
  </table>`;
}

function formatScoreboardNumber(value: number) {
  return Math.round(value).toLocaleString();
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function formatStatImprovement(stat: string, current: number, base: number) {
  if (current === base) return "";
  const diff = current - base;
  if (stat === "critChance" || stat === "cooldownReduction") {
    const pct = Math.round(diff * 100);
    return `(${pct >= 0 ? "+" : ""}${pct}%)`;
  }
  if (stat === "resourceCostMultiplier" || stat === "castSpeed") {
    const sign = diff >= 0 ? "+" : "";
    return `(${sign}${diff.toFixed(2)})`;
  }
  if (stat === "critMultiplier") {
    const sign = diff >= 0 ? "+" : "";
    return `(${sign}${diff.toFixed(1)}x)`;
  }
  const pct = base !== 0 ? Math.round((diff / base) * 100) : 0;
  return `(${pct >= 0 ? "+" : ""}${pct}%)`;
}

function previewMetrics(ability: Ability, cancel = false) {
  if (!state) return "";
  const me = state.players[state.you];
  const hero = state.classes[ability.classId];
  const active = me?.classId === ability.classId;
  const stats = formAbilityStats(ability, active ? me.stats : hero.baseStats, state.abilities, active ? me.form : null);
  return abilityMetrics(ability, stats, hero, cancel);
}

function renderLevelChoice(choice: Upgrade) {
  if (choice.choiceType === "spell" && choice.abilityId && state?.abilities[choice.abilityId]) {
    const ability = state.abilities[choice.abilityId];
    const art = sigil(choice.abilityId);
    return `<button class="spellChoice" data-upgrade="${choice.id}"><b>${art ? `<i class="spellMini" style="background:${art} center/cover"></i>` : ""}${choice.name}</b>${previewMetrics(ability)}<span class="spellDescription">${ability.description || choice.description || abilityDescription(choice.abilityId)}</span></button>`;
  }
  const rank = choice.maxRank ? `<small>${choice.rank}/${choice.maxRank}</small>` : "";
  return `<button data-upgrade="${choice.id}">${rank}${choice.name}</button>`;
}

function renderPartyFrame(player: PlayerState, selectedAllyId: string | null) {
  return renderSharedPartyFrame(player, selectedAllyId === player.id, renderEffectGroups(player.activeEffects || [], "party"));
}

function syncPartyFrames(players: PlayerState[], selectedAllyId: string | null) {
  const party = document.querySelector<HTMLElement>("#party")!;
  const signature = [state!.you, ...players.map(p => p.id + ":" + p.classId)].join("|");
  if (party.dataset.playerSignature !== signature) {
    const bars = document.getElementById("bars")!;
    party.innerHTML = players.map((player) => renderPartyFrame(player, selectedAllyId)).join("");
    mountPartyHud(party, bars, players, state!.you);
    party.dataset.playerSignature = signature;
  }
  for (const player of players) {
    const frame = party.querySelector<HTMLElement>(`.partyFrame[data-id="${CSS.escape(player.id)}"]`);
    if (!frame) continue;
    const selected = selectedAllyId === player.id;
    frame.classList.toggle("selectedTarget", selected);
    frame.classList.toggle("dead", player.dead);
    frame.setAttribute("aria-pressed", String(selected));
    const short = mobileGraphics && state!.mode === "battleground" && player.isBot;
    setLabel(frame.querySelector<HTMLElement>(".partyName")!, short ? player.name.replace(/^Bot · /, "") : player.name);
    setLabel(frame.querySelector<HTMLElement>(".partyClass")!, player.classId || "No class");
    frame.querySelector<HTMLElement>(".partyHealth > span")!.style.width = `${Math.max(0, player.hp / player.maxHealth * 100)}%`;
    const absorb = player.shield && player.shield < 10000 ? ` +${player.shield}` : "";
    setLabel(frame.querySelector<HTMLElement>(".partyHealth .partyMeterLabel")!, `HP ${Math.round(player.hp)}/${Math.round(player.maxHealth)}${absorb}`);
    const resource = frame.querySelector<HTMLElement>(".partyResource")!;
    const resourcePercent = player.maxResource > 0 ? Math.max(0, Math.min(100, player.resource / player.maxResource * 100)) : 0;
    resource.querySelector<HTMLElement>(":scope > span")!.style.width = `${resourcePercent}%`;
    setLabel(resource.querySelector<HTMLElement>(".partyMeterLabel")!, `${resourceLabel(player.resourceType)} ${Math.round(player.resource)}/${Math.round(player.maxResource)}`);
    frame.querySelector<HTMLElement>(".partyState")!.hidden = !player.dead;
    syncEffectGroups(frame.querySelector<HTMLElement>(".partyEffects")!, player.activeEffects || [], "party");
  }
}

function renderEffectGroups(effects: ActiveEffect[], context: "self" | "target" | "party") {
  const active = effects.filter((effect) => effect.permanent || (effect.remaining ?? 0) > 0);
  if (!active.length) return `<div class="effectGroups effectGroups--${context}" data-testid="effect-groups"></div>`;
  const renderKind = (kind: "buff" | "debuff") => {
    const entries = active.filter((effect) => effect.kind === kind);
    if (!entries.length) return "";
    return `<div class="effectRow effectRow--${kind}" data-effect-kind="${kind}">${entries.map(renderEffectIcon).join("")}</div>`;
  };
  return `<div class="effectGroups effectGroups--${context}" data-testid="effect-groups">${renderKind("buff")}${renderKind("debuff")}</div>`;
}

function syncEffectGroups(container: HTMLElement, effects: ActiveEffect[], context: "self" | "target" | "party") {
  const active = effects.filter((effect) => effect.permanent || (effect.remaining ?? 0) > 0);
  const signature = active.map((effect) => `${effect.id}:${effect.kind}`).join("|");
  if (container.dataset.effectSignature !== signature) {
    if (hoveredEffect && container.contains(hoveredEffect)) hideEffectTooltip();
    container.innerHTML = renderEffectGroups(active, context);
    container.dataset.effectSignature = signature;
  }
  if (!active.length) return;
  const byId = new Map(active.map((effect) => [effect.id, effect]));
  container.querySelectorAll<HTMLElement>(".effectIcon").forEach((icon) => {
    const effect = byId.get(icon.dataset.effectId || "");
    if (!effect) return;
    icon.dataset.remaining = String(effect.remaining ?? "");
    const timer = icon.querySelector<HTMLElement>(".effectTimer")!;
    timer.toggleAttribute("data-clock", (effect.remaining || 0) > 59);
    setLabel(timer, effect.permanent ? "∞" : remainingTime(effect.remaining || 0));
    if (!effect.permanent) sweep(icon, effect.remaining || 0, effect.duration);
  });
}

const fieldBuffs: Record<string,{name:string;description:string}> = {
  emberfall_flag_blue: {name:"Team Blue flag",description:"Bring this to the red stand while your own flag is home."},
  emberfall_flag_red: {name:"Team Red flag",description:"Bring this to the blue stand while your own flag is home."},
  emberfall_speed: {name:"Speed",description:"Movement speed increased by 100%."},
  emberfall_restoration: {name:"Restoration",description:"Restores 10% health and mana each second. Damage interrupts the effect."},
  emberfall_berserk: {name:"Berserking",description:"Deal 30% more damage and take 10% more damage."},
  emberfall_recent_drop: {name:"Recently dropped flag",description:"You cannot pick up a flag yet."}
};
function renderEffectIcon(effect: ActiveEffect) {
  const ability = fieldBuffs[effect.abilityId] ?? state?.abilities[effect.abilityId];
  const name = ability?.name || enemyAbilityNames[effect.abilityId] || effect.abilityId.replaceAll("_", " ");
  const timer = effect.permanent ? "∞" : remainingTime(effect.remaining || 0);
  const icon = effectIcon(effect.abilityId);
  const art = fieldBuffs[effect.abilityId] ? `url(/art/${effect.abilityId}.svg)` : sigil(effect.abilityId);
  return `<span class="effectIcon effectIcon--${effect.kind}" tabindex="0" role="img" data-testid="effect-icon" data-effect-id="${escapeHtml(effect.id)}" data-ability-id="${escapeHtml(effect.abilityId)}" data-source-id="${escapeHtml(effect.sourceId)}" data-kind="${effect.kind}" data-remaining="${effect.remaining ?? ""}" data-permanent="${effect.permanent}" aria-label="${escapeHtml(name)}, ${effect.kind}">
    <span class="effectArt" style="--effect-hue:${icon.hue};${art ? 'background:' + art + ' center/cover' : ''}">${art ? '' : icon.symbol}</span>
    <b class="effectTimer">${timer}</b>${effect.stacks > 1 ? `<i class="effectStacks">${effect.stacks}</i>` : ""}
  </span>`;
}

function effectIcon(id: string) {
  const rules: Array<[RegExp, string, number]> = [
    [/blood_presence/, "♦", 351], [/plague_presence/, "☣", 101],
    [/renew|rejuvenation|wild_growth/, "✚", 115], [/riptide/, "≋", 195], [/shield|barrier|ice_block/, "◆", 205],
    [/fire|meteor|explosive/, "♨", 18], [/poison/, "☠", 95], [/pain|shadow/, "✦", 278], [/moon/, "☾", 235],
    [/frost|nova/, "❄", 190], [/stun|slam|justice/, "✹", 45], [/slow|judgement/, "⌛", 210], [/rake|bleed/, "爪", 350],
    [/sprint|haste|adrenaline/, "➤", 80], [/vanish|stealth/, "◉", 270], [/bear/, "熊", 28], [/cat/, "猫", 320],
    [/blessing|holy|paladin/, "✥", 48], [/whirlwind|aura/, "◌", 185]
  ];
  const match = rules.find(([pattern]) => pattern.test(id));
  if (match) return { symbol: match[1], hue: match[2] };
  const hash = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return { symbol: (state?.abilities[id]?.name || id).charAt(0).toUpperCase(), hue: hash % 360 };
}

function markSelectedPartyFrame(playerId: string | null) {
  document.querySelectorAll<HTMLElement>("#party .partyFrame").forEach((frame) => {
    const selected = frame.dataset.id === playerId;
    frame.classList.toggle("selectedTarget", selected);
    frame.setAttribute("aria-pressed", String(selected));
  });
}

function returnsToDruid(player: PlayerState, ability: Ability) {
  return !!player.form && ability.id === `druid_${player.form}_form`;
}

function releasesIceBlock(player: PlayerState, abilityId?: string) {
  return !!player.iceBlocked && abilityId === "mage_ice_block";
}

function casterForm(player: PlayerState) {
  return player.form === "tree" || player.form === "owl";
}

const casterSpells = {
  tree: new Set(["druid_bloom", "druid_rejuvenation", "druid_wild_growth"]),
  owl: new Set(["druid_starfire", "druid_moonfire", "druid_starfall"]),
};

function abilitySlot(player: PlayerState, abilityId: string) {
  const ability = state?.abilities[abilityId];
  if (!ability) return;
  // Every learned form remains on its original key, including the free
  // return to humanoid. The server assigns the temporary bonus skill.
  if (player.form === "tree" || player.form === "owl") {
    if (ability.effects?.[0]?.type !== "shapeshift" && !casterSpells[player.form].has(abilityId)) return;
  } else if (ability.requiredForm && ability.requiredForm !== (player.form || "none")) return;
  return player.abilitySlots?.[abilityId] ?? ability.slot;
}

function slotNumber(slot: string | undefined) {
  const index = slotKeys.indexOf(slot || "");
  return index > 0 ? index : NaN;
}

function statLabel(stat: string) {
  const labels: Record<string, string> = {
    maxHealth: "Max HP",
    maxResource: "Max Resource",
    attackPower: "Attack Power",
    spellPower: "Spell Power",
    armor: "Armor",
    critChance: "Crit Chance",
    critMultiplier: "Crit Multiplier",
    moveSpeed: "Move Speed",
    resourceRegen: "Resource Regen",
    resourceCostMultiplier: "Resource Costs",
    autoAttackDamage: "Auto Damage",
    autoAttackInterval: "Auto Speed",
    autoAttackRange: "Auto Range",
    cooldownReduction: "CD Reduction",
    castSpeed: "Cast Speed"
  };
  return labels[stat] || stat;
}

function formatStat(stat: string, value: number) {
  if (stat === "armor") return `${+value.toFixed(1)} · −${armorReduction(value)} DMG`;
  if (stat === "critChance" || stat === "cooldownReduction") return `${Math.round(value * 100)}%`;
  if (stat === "resourceCostMultiplier") return `${Math.round(value * 100)}%`;
  if (stat === "critMultiplier") return `${value.toFixed(1)}x`;
  if (stat === "castSpeed") return `${value.toFixed(2)}`;
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

const STAT_DESCRIPTIONS: Record<string, { title: string; body: string; formula: string; usedBy?: string[] }> = {
  maxHealth: {
    title: "Max Health",
    body: "The size of your health pool. You die when it reaches 0.",
    formula: "HP is clamped between 0 and maxHealth. Healing and HoTs cannot push HP past this cap."
  },
  maxResource: {
    title: "Max Resource",
    body: "The cap on your class resource (Mana, Rage, Energy or Focus).",
    formula: "Resource regen and Restore effects are clamped at maxResource. Higher cap = more spells before having to wait."
  },
  attackPower: {
    title: "Attack Power",
    body: "Boosts your auto attack and abilities that scale with Attack Power.",
    formula: "Each scaling effect gains Attack Power × its coefficient.",
    usedBy: ["Strike", "Taunting Blow", "Whirlwind", "Concussive Slam", "Charge", "Thunder Clap", "Power Shot", "Quick Shot", "Multishot", "Snare Trap", "Explosive Shot", "Arrow Barrage", "Backstep", "Poisoned Blades", "Kidney Shot", "Blade Flurry", "Eviscerate", "Maul", "Rake"]
  },
  spellPower: {
    title: "Spell Power",
    body: "Boosts spell damage, healing, HoTs, DoTs and shields that scale with it.",
    formula: "Each scaling effect gains Spell Power × its coefficient.",
    usedBy: ["Heal", "Smite", "Renew", "Sanctify", "Barrier", "Resurrection", "Shadow Word: Pain", "Firebolt", "Frostbolt", "Frost Nova", "Meteor", "Arcane Blast", "Arcane Missiles", "Moonfire", "Rejuvenation"]
  },
  armor: {
    title: "Armor",
    body: "Reduces all incoming damage, including spells and damage over time.",
    formula: "Damage taken = raw × 100 / (100 + armor).\n100 armor halves incoming damage."
  },
  critChance: {
    title: "Crit Chance",
    body: "Chance for any damage or heal to land as a critical strike.",
    formula: "On a crit the hit is multiplied by critMultiplier (default 1.5x). Cat Form adds +8%, Bear Form subtracts 2%."
  },
  critMultiplier: {
    title: "Crit Multiplier",
    body: "Damage multiplier applied on every critical strike.",
    formula: "Crit damage = base hit × critMultiplier."
  },
  moveSpeed: {
    title: "Move Speed",
    body: "How fast you move across the arena, in units per second.",
    formula: "Each tick the position advances by moveSpeed × dt. Sprint multiplies this by 1.75."
  },
  resourceRegen: {
    title: "Resource Regen",
    body: "Resource restored passively per second.",
    formula: "Resource += resourceRegen × dt every tick, capped at maxResource. Rage is generated by hitting and being hit instead."
  },
  resourceCostMultiplier: {
    title: "Resource Cost",
    body: "Multiplier applied to every ability's resource cost.",
    formula: "Effective cost = base cost × resourceCostMultiplier. Lower is cheaper (the upgrade applies ×0.85)."
  },
  autoAttackDamage: {
    title: "Auto Damage",
    body: "Damage per swing including power, before armor and critical hits.",
    formula: ""
  },
  autoAttackInterval: {
    title: "Auto Speed",
    body: "Seconds between two auto attacks.",
    formula: "Effective interval = autoAttackInterval / haste multiplier. Adrenaline (Hunter) sets the multiplier to 3 for 3 seconds."
  },
  autoAttackRange: {
    title: "Auto Range",
    body: "Maximum distance at which your auto attack can land.",
    formula: "Auto attack fires only when the target is within autoAttackRange and in line of sight."
  },
  cooldownReduction: {
    title: "Cooldown Reduction",
    body: "Percentage shaved off every ability cooldown.",
    formula: "Effective cooldown = base × (1 - cooldownReduction). Global cooldown uses the same factor."
  },
  castSpeed: {
    title: "Cast Speed",
    body: "How quickly casts finish.",
    formula: "Effective cast time = base / castSpeed. Higher is faster."
  }
};

function statTooltipInfo(stat: string) {
  const info = STAT_DESCRIPTIONS[stat] || { title: statLabel(stat), body: "", formula: "" };
  const me = state?.players[state.you];
  const hero = state?.classes[me?.classId ?? ""];
  if (me && hero && !casterForm(me) && ["autoAttackDamage", "attackPower", "spellPower"].includes(stat)) {
    const auto = autoAttackPreview(me.stats, hero);
    const lines = [info.formula, `Auto hit = ${auto.formula} = ${+auto.damage.toFixed(1)}`];
    if (hero.wand) {
      const mana = isPvpMode ? "" : ` Restore ${hero.wand.pveMana} Mana per hit.`;
      lines.push(`Wand · ${hero.baseStats.autoAttackRange} m · ${hero.wand.school} damage.${mana}`);
    }
    return {...info, formula: lines.filter(Boolean).join("\n")};
  }
  return info;
}

let statTooltipHideTimer: number | null = null;
function showStatTooltip(target: HTMLElement, stat: string) {
  const tooltip = document.querySelector<HTMLElement>("#statTooltip");
  if (!tooltip) return;
  const info = statTooltipInfo(stat);
  const usedBy = info.usedBy && info.usedBy.length
    ? `<div class="usedBy"><b>Used by</b><span>${info.usedBy.join(", ")}</span></div>`
    : "";
  tooltip.innerHTML = `<h3>${escapeHtml(info.title)}</h3>${info.body ? `<p>${escapeHtml(info.body)}</p>` : ""}${info.formula ? `<div class="formula">${escapeHtml(info.formula)}</div>` : ""}${usedBy}`;
  tooltip.style.visibility = "hidden";
  tooltip.style.display = "block";
  const targetRect = target.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const margin = 12;
  let top = targetRect.top - tooltipRect.height - margin;
  let placement: "above" | "below" = "above";
  if (top < 8) {
    top = targetRect.bottom + margin;
    placement = "below";
  }
  if (top + tooltipRect.height > window.innerHeight - 8) {
    top = Math.max(8, window.innerHeight - tooltipRect.height - 8);
  }
  let left = targetRect.left + targetRect.width / 2 - tooltipRect.width / 2;
  left = Math.max(8, Math.min(window.innerWidth - tooltipRect.width - 8, left));
  tooltip.style.top = `${top}px`;
  tooltip.style.left = `${left}px`;
  tooltip.dataset.placement = placement;
  tooltip.style.visibility = "visible";
  if (statTooltipHideTimer !== null) {
    clearTimeout(statTooltipHideTimer);
    statTooltipHideTimer = null;
  }
}

function hideStatTooltip() {
  if (statTooltipHideTimer !== null) clearTimeout(statTooltipHideTimer);
  statTooltipHideTimer = window.setTimeout(() => {
    const tooltip = document.querySelector<HTMLElement>("#statTooltip");
    if (tooltip) tooltip.style.display = "none";
    statTooltipHideTimer = null;
  }, 80);
}

let failureTimer = 0;
function showCastFailure(message: string) {
  const alert = document.getElementById("castFailure")!;
  alert.textContent = message;
  alert.hidden = false;
  window.clearTimeout(failureTimer);
  failureTimer = window.setTimeout(() => (alert.hidden = true), 1550);
}
const flightTimes: Record<string, number> = {
  hunter_auto: 180,
  hunter_arrow_barrage: 365,
  hunter_explosive_shot: 320,
  hunter_multishot: 210,
  hunter_quick_shot: 300,
  hunter_power_shot: 380,
  warlock_shadow_bolt:310, warlock_immolate:265, warlock_corruption:200, deathknight_chains_of_ice:195,
  mage_auto: 220,
  priest_auto: 220,
  warlock_auto: 220,
  mage_meteor: 690,
  mage_fireball: 320,
  mage_frostbolt: 340,
  shaman_frost_shock: 220,
  paladin_avengers_shield: 420,
};
const actions = new Map<string, Action>();
const releases: { action: Action; event: CombatEvent; at: number }[] = [];
function startTechnique(event: CombatEvent) {
  const who = event.sourceId!;
  const player = state?.heroes[who];
  const auto = event.type === "auto_attack";
  const id = auto ? player?.classId + "_auto" : event.abilityId!;
  const skill = techniques[id];
  if (!player || !skill) {
    if (auto) playAutoAttackEffect(event);
    else {
      playCastReleaseSound(event);
    }
    return;
  }
  const now = performance.now();
  const old = actions.get(who);
  const primary =
    player.classId === "shaman" || /taunting_blow|warrior_charge|raptor_strike|kidney_shot|avengers_shield/.test(id) ? -1 : 1;
  let side = primary;
  if (auto && player.classId === "rogue") {
    side = autoSwingHands.get(who) === "right" ? -1 : 1;
    autoSwingHands.set(who, side < 0 ? "left" : "right");
  }
  const charged = !!state?.abilities[id]?.castTime;
  const target = event.targetId ? meshes.get(event.targetId) ?? companionMeshes.get(event.targetId) : undefined;
  const point =
    event.x !== undefined && event.z !== undefined
      ? new Vector3(event.x, player.position.y ?? 0, event.z)
      : target?.position.clone();
  const action: Action = {
    id,
    skill,
    side,
    start: now - (charged ? skill.ms * skill.contact * 0.62 : 0),
    target: event.targetId,
    point,
  };
  // Automatic swings must not interrupt a channel or an ability wind-up.
  if (!auto || (!player.casting && (!old || old.id.endsWith("_auto") || now - old.start > old.skill.ms * 0.85)))
    actions.set(who, action);
  if(id==="warrior_heroic_leap"){
    const node=meshes.get(who);
    if(node){
      burst(node.position,new Color3(1,.52,.16),14,1.3,"burst");
      noise(.33,.085,540,0,"lowpass");
    }
    return;
  }
  releases.push({ action, event, at: action.start + skill.contact * skill.ms });
}
function afterFlight(delay: number, anchor: TransformNode, hit: () => void) {
  const launched = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    if (performance.now() - launched < delay) return;
    scene.onBeforeRenderObservable.remove(observer);
    if (!anchor.isDisposed() && state?.matchState === "running") hit();
  });
}
function releaseTechniques(now: number) {
  for (let i = releases.length - 1; i >= 0; i--) {
    const { action, event, at } = releases[i];
    if (now < at) continue;
    releases.splice(i, 1);
    const actor = meshes.get(event.sourceId!);
    if (!actor || !actor.isEnabled() || now - at > 900) continue;
    const { skill, id } = action;
    const target = meshes.get(action.target ?? "") ?? companionMeshes.get(action.target ?? "");
    const atFeet = target?.position ?? action.point ?? actor.position;
    const angle = Math.PI + actor.rotation.y;
    const color = Color3.FromHexString(skill.tint);
    if (event.type === "auto_attack") {
      if (id === "hunter_auto") looseArrow(event);
      playAutoAttackEffect(event);
    } else {
      playCastReleaseSound(event);
    }
    if (skill.motion === "loft") {
      const start = weaponOrigin(actor, 1.15);
      arrow(start, start.add(new Vector3(6 * Math.sin(angle), 10, 6 * Math.cos(angle))), color, 365);
    }
    const beast = actor.metadata.beastRig && id === "druid_auto";
    const cone = state?.abilities[id]?.effects?.find(e => e.type === "cone_damage");
    if (cone) {
      spells.breath(actor.position, event.facing ?? state?.heroes[event.sourceId!]?.facing ?? angle,
        id === "mage_dragons_breath", cone.radius ?? skill.radius, (cone.angle ?? 80) * Math.PI / 180);
      lighting.pulse(actor.position,color,2);
      continue;
    }
    const delay = flightTimes[id] ?? 0;
    const destination = atFeet.clone();
    if (id === "druid_tree_form" || id === "druid_owl_form") {
      spells.druidShift(actor, id === "druid_tree_form", !!actor.metadata.form);
      lighting.pulse(actor.position, color, skill.radius);
      continue;
    }
    if (id === "druid_bloom" || id === "druid_starfire") {
      if (id === "druid_bloom") spells.bloom(actor, target ?? actor);
      else spells.starfire(destination);
      lighting.pulse(destination, color, skill.radius);
      continue;
    }
    // The individual heal events carry the route, including a self-cast.
    if (id === "shaman_chain_heal") continue;
    if (id === "paladin_holy_shock") {
      spells.holyShock(destination, event.kind === "heal");
      lighting.pulse(destination, color, skill.radius);
      continue;
    }
    if(id==="warrior_concussive_slam"){
      const hit=actor.position.add(new Vector3(Math.sin(angle),0,Math.cos(angle)).scale(.98));
      hit.y=actor.metadata.floorY??0;
      expandingDisc("slam-shock",hit,skill.radius,color,410,.39);
      burst(hit,color,16,1.35,"burst");
      noise(.18,.12,164,0,"lowpass");
      gliss(124,34,.21,"triangle",.19);
      if(event.sourceId===state?.you)cameraImpact(.43,186);
    }
    const tint = parseInt(skill.tint.slice(1),16);
    if (id === "shaman_lightning_bolt" || id === "shaman_chain_lightning") {
      spells.bolt(weaponOrigin(actor,0),destination,tint);
      let previous = destination;
      for(const next of action.jumps ?? []){
        spells.bolt(previous.add(Vector3.Up()),next,tint);
        previous = next;
      }
    }
    if (target && target !== actor && (state?.abilities[id]?.targetType === "ally" || id === "shaman_riptide"))
      spells.bolt(weaponOrigin(actor,0),destination,tint,true);
    if (id === "warlock_soul_harvest"){
      spells.bolt(destination.add(Vector3.Up()),actor.position,tint,true);
      spells.flight(destination.add(Vector3.Up()),actor,actor.position,id,360);
    }
    if (id === "paladin_judgement") holyHammerStrike(destination,760);
    if (id === "paladin_hammer_of_justice" && !state?.enemies[action.target ?? ""]?.boss)
      justiceStunVisual(destination,2100);
    if (id === "priest_smite" || id === "druid_moonfire")
      spells.bolt(destination.add(new Vector3(0,7,0)),destination,tint,true);
    const hit = () => {
      const center = target && !target.isDisposed() ? target.position : destination;
      const style = beast ? { ...skill, effect: "talon" as const } : skill;
      spells.impact(center,style,id,angle);
      if (["steel","talon","venom","storm","quake","wind","knives","shield","trap","seal"].includes(style.effect))
        ribbons.impact(style,center,angle,id);
      lighting.pulse(center, color, skill.radius);
    };
    if (delay) {
      lighting.pulse(actor.position, color, 0.6);
      if (skill.effect === "shield") ribbons.shield(weaponOrigin(actor, 0, 0), destination, color, delay);
      else if (skill.motion !== "loft" && !id.endsWith("_auto")) {
        const start = id === "mage_meteor" ? destination.add(new Vector3(-3,10,1)) : weaponOrigin(actor,0);
        spells.flight(start,target ?? null,destination,id,delay);
        if (id === "hunter_multishot") {
          const side = new Vector3(Math.cos(angle)*1.8,0,-Math.sin(angle)*1.8);
          spells.flight(start,null,destination.add(side),id,delay);
          spells.flight(start,null,destination.subtract(side),id,delay);
        }
      }
      afterFlight(delay, actor, hit);
    } else hit();
  }
}
function weaponOrigin(actor: TransformNode, offset: number, arm = 1) {
  if (actor.metadata.form === "tree") return spells.druidFocus(actor, true);
  const rig = actor.metadata.rig;
  if (!rig) return actor.position.clone();
  const hand = rig.arms[arm].hand as TransformNode;
  const top = actor.metadata.classId === "mage" ? 0.85 : 0.08;
  return Vector3.TransformCoordinates(new Vector3(0, top, 0), hand.computeWorldMatrix(true)).subtract(
    new Vector3(0, offset, 0),
  );
}
const defeatedEnemies = new Set<string>();
function battlegroundCue(event:CombatEvent) {
  const spot=event.sourceId && meshes.get(event.sourceId)?.position;
  if(event.type==="pickup") {
    const boost=event.kind==="speed", leaf=event.kind==="restoration";
    const color=Color3.FromHexString(boost?"#74eaff":leaf?"#71ff86":"#ff4e21");
    foley(event,boost?"freedom":leaf?"radiance":"beast",.89,boost?1.26:leaf?1:.86);
    if(spot) {
      burst(spot.add(new Vector3(0,.64,0)),color,26,2,leaf?"rise":"burst");
      lighting.pulse(spot,color,4);
    }
    return;
  }
  const capture=event.action==="capture" || event.action==="secure",drop=event.action==="drop";
  if (spot && !drop) {
    const color=Color3.FromHexString(event.team==="blue"?"#357bff":"#ff2931");
    burst(spot.add(Vector3.Up()),color,capture?62:20,3,"burst");
    lighting.pulse(spot,color,3);
  }
  if(capture) soundtrack?.play("kings",.9,.8);
  else if(drop) soundtrack?.play("steel",.67,.67);
  else if(event.action==="return" || event.action==="defend") soundtrack?.play("guard",.85,1.08);
  else if(event.action==="pickup" || event.action==="assault") soundtrack?.play("mark",.82,event.team==="blue"?1.17:.86);
  else soundtrack?.play("circle",.56);
}
function hiddenHero(hero: PlayerState, snapshot: RenderSnapshot) {
  return concealedFrom(hero, snapshot.you) &&
    (!!snapshot.enemies[hero.id] || (isPvpMode && hero.team !== snapshot.players[snapshot.you]?.team));
}

function processEvents(events: CombatEvent[]) {
  if (!state) return;
  for (const event of events) {
    if (!event.id || event.id <= lastEventId) continue;
    lastEventId = event.id;
    if (event.type === "base" || event.type === "flag" || (event.type === "pickup" && event.abilityId?.startsWith("emberfall_"))) {
      battlegroundCue(event);
      continue;
    }
    if (!isPvpMode && event.type === "death" && event.targetId) defeatedEnemies.add(event.targetId);
    const source = event.sourceId && state.heroes[event.sourceId];
    // Keep global announcements and local effects. Distant battles should
    // not allocate particles, animate weapons or play sound at the camera.
    if (state.mode === "battleground" && source && source.id !== state.you &&
        event.type !== "death" && event.type !== "damage_leader" && event.targetId !== state.you) {
      const target = event.targetId && state.players[event.targetId];
      const far = (p: Vec) => (camera.position.x-p.x)**2 + (camera.position.z-p.z)**2 > 130**2;
      if (far(source.position) && (!target || far(target.position)) &&
          (event.x == null || event.z == null || far({x:event.x,z:event.z}))) continue;
    }
    const hidden = source && hiddenHero(source, state);
    if (!hidden || event.status==="summon_attack" || event.status==="summon_fear") magic.event(event);
    if (hidden && event.type !== "death" && event.targetId !== state.you) continue;
    if(event.type==="grip" && event.sourceId && event.targetId && event.x!==undefined && event.z!==undefined){
      const actor=meshes.get(event.sourceId), victim=meshes.get(event.targetId);
      if(actor && victim) deathGrip(actor,victim,event.targetId,event.x,event.z);
    }
    if(event.type==="cast_complete" && event.abilityId?.endsWith("_presence") && event.sourceId){
      const actor=meshes.get(event.sourceId);
      if(actor)seal(actor,event.abilityId.split("_")[1]);
    }
    if ((event.type === "death" || event.type === "damage_leader") && event.killerClass && event.streak) {
      const tier = isPvpMode || event.type === "damage_leader" ? event.streak : [0,1,3,5,8,12,16].indexOf(event.streak);
      const rank = ["", "", "is on a killing spree", "is dominating", "is unstoppable", "is godlike", "is legendary"][tier];
      if ((event.firstBlood || rank) && killCallouts.accept(!!event.firstBlood)) {
        const hero = classInfo[event.killerClass]?.name;
        const call = document.getElementById("killCall") ?? document.body.appendChild(document.createElement("div"));
        call.id = "killCall";
        call.textContent = event.firstBlood ? "First Blood!" : `The ${hero} ${rank}!`;
        call.style.color = classPresentation[event.killerClass]?.color ?? "#ffd670";
        call.getAnimations().forEach(a=>a.cancel());
        call.animate([{opacity:0,scale:"1.2"},{opacity:1,scale:"1",offset:.12},{opacity:1,offset:.77},{opacity:0}],2100);
        soundtrack?.announcer?.kill(event.killerClass,tier,!!event.firstBlood);
      }
    }
    if (event.type === "pickup" && event.abilityId === "mage_conjure_food") {
      const collector = meshes.get(event.targetId || "");
      if (collector) {
        spells.pickup(collector,event.x ?? collector.position.x,event.z ?? collector.position.z);
        lighting.pulse(collector.position,Color3.FromHexString("#ffba49"),1.55);
      }
    }
    if (event.type === "pickup" && event.kind && event.targetId) {
      const power = wavePower(event.kind);
      const actor = meshes.get(event.targetId);
      if (power && actor) {
        const {x,z} = actor.position;
        wavePickups.flash({x:event.x ?? x,z:event.z ?? z,actor,color:power.color});
        lighting.pulse(actor.position, Color3.FromInts(power.color >> 16, power.color >> 8 & 255, power.color & 255), 3.2);
        foley({...event,sourceId:event.targetId},power.sound,.78,1.15);
      }
    }
    if (event.type === "wave_bolt" && event.chainFromId && event.targetId) {
      const from = meshes.get(event.chainFromId), to = meshes.get(event.targetId);
      if (from && to) {
        spells.bolt(from.position.add(Vector3.Up()),to.position.clone(),0xc078ff);
        foley(event,"storm",.32,1.31);
      }
    }
    if (event.type === "wave_frost" && event.x != null && event.z != null && event.radius) {
      wavePickups.flash({x:event.x,z:event.z,radius:event.radius,color:0x5bc8ff});
      foley(event,"frost",.23,1.38);
    }
    if (event.type === "cast_cancelled" && event.sourceId) autoSwings.delete(event.sourceId);
    if (event.sourceId === state.you) {
      groundAim.result(event);
      const alert = document.querySelector<HTMLElement>("#castFailure")!;
      const spell = event.abilityId === "emberfall_warhorse" ? {name: "Warhorse", targetType: "self"}
        : event.abilityId === "suncrest_capture" ? {name: "Banner", targetType: "self"}
        : state.abilities[event.abilityId || ""];
      if (event.type === "dismount" && event.status === "damage") showCastFailure("Knocked off your warhorse");
      const immune = event.type === "status" && event.status === "stun_immune";
      if (spell && (immune || event.type === "cast_cancelled" || (event.type === "cast_rejected" && spell.targetType !== "ground"))) {
        const reason = immune ? "Boss immune to stun"
          : event.type === "cast_rejected" ? castFailures[event.status || ""] || "Cannot cast"
          : event.status === "damage" ? "Interrupted by damage"
          : event.status === "knockback" ? "Interrupted by knockback"
          : event.status === "silenced" ? "Interrupted · Silenced"
          : event.status === "stunned" ? "Interrupted by stun" : "Interrupted by movement";
        showCastFailure(spell.name + " · " + reason);
      } else if (event.type === "cast_complete" || event.type === "cast") alert.hidden = true;
    }
    if(event.type==="enemy_alert" && event.targetId===state.you && performance.now()-lastSpotCueAt>1150) {
      lastSpotCueAt=performance.now();
      gliss(218,370,.155,"sine",.052);
      tone(445,.15,"triangle",.024,.08);
    }
    if (event.type === "ground_impact" && event.x !== undefined && event.z !== undefined && event.radius && event.abilityId?.match(/^(enemy|boss|arena|raid|spire)_/)) {
      if(event.sourceId==="arena"){
        if(event.abilityId!=="arena_tide" && event.abilityId!=="arena_vines"){
          arenaField(scene,"burst-"+event.id,event as Danger,true,state.arenaRadius??28);
          spells.surge(event as Danger);
          const origin = new Vector3(event.x,0,event.z);
          const me = state.players[state.you]?.position;
          if (me && event.fromX != null && event.fromZ != null) {
            const axis = new Vector3(event.fromX-event.x,0,event.fromZ-event.z).normalize();
            origin.addInPlace(axis.scale((me.x-event.x)*axis.x + (me.z-event.z)*axis.z));
          }
          lighting.pulse(origin, event.school === "fire" || event.school === "physical"
            ? new Color3(1,.24,.035) : new Color3(.23,.66,1), 4);
        }
      } else {
        const [r, g, b] = strikeRGB(event.school);
        dangerField(scene,"burst-"+event.id,event as Danger,true);
        spells.strike(event as Danger, (r<<16) | (g<<8) | b);
        if (!event.innerRadius && event.fromX == null)
          lighting.pulse(new Vector3(event.x,0,event.z), Color3.FromInts(r,g,b), Math.min(4, event.radius));
      }
      if (event.sourceId) autoSwings.set(event.sourceId,performance.now()+360);
      playGroundSound(event);
    }
    if (event.type === "cast" && !event.abilityId?.match(/^enemy_(swing|volley|bolt)$/)) { playChargeEffect(event); playCastStartSound(event); }
    if (event.type === "auto_attack" || event.type === "cast_complete") startTechnique(event);
    if (event.type === "status") {
      if ((event.abilityId?.includes("whirlwind") || event.abilityId?.includes("blade_flurry")) && event.sourceId) spinVisuals.set(event.sourceId, performance.now() + (event.duration || 3) * 1000);
      playStatusSound(event);
    }
    if (event.type === "ground_impact" && event.abilityId === "warrior_heroic_leap" && event.x !== undefined && event.z !== undefined) {
      const center=new Vector3(event.x,event.y??0,event.z), color=new Color3(1,.36,.04);
      const skill=techniques[event.abilityId];
      const actor=meshes.get(event.sourceId??"");
      if(actor)actor.metadata.leapLanding=performance.now();
      expandingDisc("heroic-leap-impact", center, event.radius || 3.5, color, 650, .38);
      spells.impact(center,skill,event.abilityId,0);
      ribbons.impact(skill,center,0,event.abilityId);
      burst(center,color,lowSpecMode?12:30,2.1,"burst");
      lighting.pulse(center,color,4);
      playCastReleaseSound(event);
      if(event.sourceId===state.you)cameraImpact(.86,285);
    }
    if (event.type==="damage" && event.abilityId==="warlock_siphon_life") {
      const caster=meshes.get(event.sourceId || ""), prey=meshes.get(event.targetId || "");
      if(caster && prey) {
        const origin=prey.position.add(Vector3.Up());
        spells.bolt(origin,caster.position,0x78ff36,true);
        spells.flight(origin,caster,caster.position,event.abilityId,360);
      }
    }
    if (event.type==="damage" && event.abilityId?.match(/^warlock_summon_(imp|warden)$/)) {
      const pet = meshes.get(event.sourceId || "")?.metadata.bondNode;
      const victim = meshes.get(event.targetId || "");
      if (pet && victim) {
        pet.metadata.attackAt=performance.now()/1000;
        const origin=pet.getAbsolutePosition().clone();
        origin.y+=event.abilityId === "warlock_summon_imp" ? .72 : 1.15;
        spells.flight(origin,victim,victim.position,event.abilityId,270);
      }
    }
    if (event.type === "damage" && event.abilityId === "shaman_chain_lightning" && event.sourceId && event.targetId) {
      const chain = actions.get(event.sourceId);
      const next = meshes.get(event.targetId);
      if (chain?.id === event.abilityId && chain.target !== event.targetId && next)
        (chain.jumps ??= []).push(next.position.clone());
    }
    if (event.type === "damage") { if (event.abilityId?.includes("arcane_missiles")) playArcaneMissileTick(event); playImpactEffect(event, false); playHitSound(event); }
    if (event.type === "heal") {
      const target = event.abilityId === "shaman_chain_heal" && event.targetId && meshes.get(event.targetId);
      if (target && event.chainFromId && event.chainIndex !== undefined) {
        const delay = spells.chainHeal(meshes.get(event.chainFromId), target, event.chainIndex);
        afterFlight(delay, target, () => {
          const skill = techniques.shaman_chain_heal;
          lighting.pulse(target.position, Color3.FromHexString(skill.tint), skill.radius);
          playImpactEffect(event, true);
          playHealSound(event);
        });
      } else {
        playImpactEffect(event, true);
        playHealSound(event);
      }
    }
  }
}

function abilityEffectDetails(ability: Ability) {
  const effects = ability.effects ?? [];
  const radius = effects.find(e => e.radius)?.radius;
  const school = effects.find(e => e.school)?.school;
  const notes = effects.map(e => {
    if (e.stunDuration) return `Stun ${e.stunDuration}s`;
    switch (e.type) {
      case "root": return `Root ${e.duration}s`;
      case "stun": return `Stun ${e.duration}s`;
      case "slow": case "cone_slow": return `Slow ${Math.round((e.slowPercent ?? 0) * 100)}% for ${e.duration}s`;
      case "auto_haste": return `Auto speed ×${e.multiplier} for ${e.duration}s`;
      case "stat_buff": return `${statLabel(e.stat || "stat")} +${Math.round(((e.multiplier ?? 1) - 1) * 100)}% for ${e.duration}s`;
      case "stealth": return `Stealth ${e.duration}s`;
    }
  });
  return [school, radius && `${radius}m radius`, ...notes].filter(Boolean).join(" · ");
}

function showAbilityTooltip(button: HTMLButtonElement) {
  if (!state) return;
  const me = state.players[state.you];
  const slot = slotNumber(button.dataset.slot);
  const abilityId = me?.abilities.find((id) => abilitySlot(me, id) === slot);
  if (!abilityId) return;
  hoveredAbilityId = abilityId;
  const ability = state.abilities[abilityId];
  const tooltip = document.querySelector<HTMLElement>("#abilityTooltip")!;
  const revert = returnsToDruid(me, ability);
  const release = releasesIceBlock(me, abilityId);
  const cancel = revert || release;
  const cooldown = abilityCooldown(ability, me.stats);
  const shared = me.formSkillReplaces && state.abilities[me.formSkillReplaces];
  const binding = ability.formSkill ? shared ? "Shares a key with " + shared.name : "Temporary key · first free slot" : "";
  const effectText = cancel ? "" : [abilityEffectDetails(ability), binding].filter(Boolean).join(" · ");
  const metrics = previewMetrics(ability, cancel);
  const resourceShortfall = abilityResourceShortfall(me, ability);
  const resourceWarning = resourceShortfall > 0
    ? `<div class="resourceWarning">Unavailable: <b>${formatResourceAmount(resourceShortfall)} more ${resourceLabel(ability.resourceCost?.type || me.resourceType)} required</b></div>`
    : "";
  const description = release ? "Use again after the global cooldown to leave the ice. This costs no mana and keeps the original cooldown."
    : revert ? "Leave " + ability.name + " for free and regain your humanoid abilities. You can also switch directly to another learned form." : abilityDescription(abilityId);
  const shortcut = `<kbd>${keyHtml(slotKeys[slot])}</kbd>`;
  const title = release ? "Cancel Ice Block" : revert ? "Druid Form" : ability.name;
  const castTime = abilityCastTime(ability, me.stats);
  const timing = release ? "" : `<div class="abilityTiming">Cooldown: <b>${formatAbilityCooldown(cooldown)}</b> · ${castTime ? castTime + "s cast" : "Instant"}${ability.range ? " · " + ability.range + "m" : ""}</div>`;
  const content = `<h3>${title} ${shortcut}</h3>${metrics}<p>${description}</p>${timing}${resourceWarning}${effectText ? `<div class="abilityTraits">${effectText}</div>` : ""}`;
  if (tooltip.innerHTML !== content) tooltip.innerHTML = content;
  const rect = button.getBoundingClientRect();
  tooltip.style.display = "block";
  const pad = tooltip.offsetWidth / 2 + 8;
  const x = Math.max(pad, Math.min(innerWidth - pad, rect.left + rect.width / 2));
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${Math.max(tooltip.offsetHeight + 6, rect.top - 12)}px`;
}

function hideAbilityTooltip() {
  hoveredAbilityId = null;
  hoverRangeRing?.dispose(false,true);
  hoverRangeRing = null;
  document.querySelector<HTMLElement>("#abilityTooltip")!.style.display = "none";
}

function showEffectTooltip(icon: HTMLElement, touch = false) {
  if (!state) return;
  hoveredEffect=icon;
  const abilityId = icon.dataset.abilityId || "";
  const ability = fieldBuffs[abilityId] ?? state.abilities[abilityId] ?? (isRaidMode && enemyAbilityNames[abilityId]
    ? {name: enemyAbilityNames[abilityId], description: raidUI?.description(abilityId)} : undefined);
  const kind = icon.dataset.kind === "debuff" ? "Debuff" : "Buff";
  const source = state.players[icon.dataset.sourceId || ""]?.name || state.enemies[icon.dataset.sourceId || ""]?.name || "Unknown source";
  const permanent = icon.dataset.permanent === "true";
  const remaining = Number(icon.dataset.remaining || 0);
  const tooltip = document.querySelector<HTMLElement>("#effectTooltip")!;
  tooltip.innerHTML = `<h3>${escapeHtml(ability?.name || abilityId.replaceAll("_", " "))}</h3><b class="effectTooltipKind effectTooltipKind--${kind.toLowerCase()}">${kind}</b><p>${escapeHtml(ability?.description || "Active combat effect.")}</p><div>Source: <b>${escapeHtml(source)}</b></div><div>Remaining: <b>${permanent ? "Permanent" : remainingTime(remaining)}</b></div>`;
  const rect = icon.getBoundingClientRect();
  tooltip.classList.toggle("touchEffect",touch);
  const drop = abilityId.startsWith("emberfall_flag_");
  if (touch) {
    const action = ownBuff(icon) ? `<button data-cancel>${drop ? "Drop flag" : "Cancel buff"}</button>` : "";
    tooltip.insertAdjacentHTML("beforeend",`<footer>${action}<button>Close</button></footer>`);
  } else if (ownBuff(icon)) {
    tooltip.insertAdjacentHTML("beforeend", drop ? "<div>Right-click to drop it.</div>" : "<div>Right-click to cancel</div>");
  }
  tooltip.style.display = "block";
  const width = tooltip.offsetWidth;
  tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2))}px`;
  tooltip.style.top = `${Math.max(6, Math.min(window.innerHeight - tooltip.offsetHeight - 6, rect.bottom + 8))}px`;
}

function hideEffectTooltip() {
  hoveredEffect=null;
  effectTooltip.classList.remove("touchEffect");
  effectTooltip.style.display = "none";
}

function updateHoverRangeIndicator() {
  const me = state ? state.players[state.you] : null;
  const ability = hoveredAbilityId && state ? state.abilities[hoveredAbilityId] : null;
  if (!me || me.spectator || !ability || groundAim.slot || state?.matchState !== "running") {
    hoverRangeRing?.dispose(false,true);
    hoverRangeRing = null;
    return;
  }
  const radius = abilityIndicatorRadius(ability, me);
  if (radius <= 0) {
    hoverRangeRing?.dispose(false,true);
    hoverRangeRing = null;
    return;
  }
  if (!hoverRangeRing || hoverRangeRing.metadata?.radius !== radius) {
    hoverRangeRing?.dispose(false,true);
    hoverRangeRing = MeshBuilder.CreateTorus("hover-range-ring", { diameter: radius * 2, thickness: 0.08, tessellation: 96 }, scene);
    const material = transparentMat("hover-range-ring-mat", effectColor(ability.id, ability.effects?.[0]?.school || ""), 0.55);
    material.emissiveColor = material.diffuseColor.scale(0.8);
    hoverRangeRing.material = material;
    hoverRangeRing.isPickable = false;
    hoverRangeRing.metadata = { radius };
  }
  hoverRangeRing.position.set(me.position.x, 0.08, me.position.z);
}

function abilityIndicatorRadius(ability: Ability, me: PlayerState) {
  if (ability.range && ability.range > 0) {
    // The server measures targeted attacks to the nearest point of the
    // selected enemy. Ground placement and area sizes still use base reach.
    const hostile = ability.targetType === "enemy" || (ability.targetType === "unit" && !me.allyTargetId) ||
      (ability.id === "druid_wild_charge" && me.form && me.form !== "none");
    const target = isRaidMode && !inSpire && hostile && me.targetId ? state?.enemies[me.targetId] : null;
    return ability.range + (target?.hitRadius ?? 0);
  }
  return Math.max(0, ...(ability.effects || []).map((effect) => effect.radius || 0));
}

function currentAbilityCost(player: PlayerState, ability: Ability) {
  if (returnsToDruid(player, ability) || releasesIceBlock(player, ability.id)) return 0;
  return abilityCost(ability, player.stats);
}

function abilityResourceShortfall(player: PlayerState, ability: Ability) {
  return Math.max(0, Math.round((currentAbilityCost(player, ability) - player.resource) * 10) / 10);
}

function formatResourceAmount(amount: number) {
  return Number.isInteger(amount) ? `${amount}` : amount.toFixed(1);
}


function formatAbilityCooldown(seconds: number) {
  const rounded = Math.round((seconds + 1e-9) * 10) / 10;
  return `${rounded.toFixed(1)}s`;
}

function abilityDescription(abilityId: string) {
  const dataDescription = state?.abilities[abilityId]?.description;
  if (dataDescription) return dataDescription;
  const descriptions: Record<string, string> = {
    warrior_strike: "A direct melee strike that spends Rage for heavy physical damage.",
    warrior_taunting_blow: "A threatening melee blow that forces attention and creates massive threat.",
    hunter_power_shot: "A charged ranged shot with high physical damage.",
    hunter_quick_shot: "A fast cheap shot for steady pressure.",
    priest_heal: "A holy cast that restores an ally and creates healer threat.",
    priest_smite: "A holy bolt that damages one enemy.",
    mage_fireball: "Launches a fire bolt that bursts, then burns the enemy over time.",
    mage_blink: "Break stuns and teleport 8.5 metres forward, stopping at the arena edge.",
    mage_frostbolt: "Fires an icy bolt that damages and slows the enemy for 3 seconds.",
    mage_frost_nova: "Root enemies within 6 m for 3 seconds. They can still attack and cast spells.",
    mage_meteor: "Call down a fiery impact that damages and burns an area.",
    mage_arcane_blast: "Release a costly arcane shockwave that damages nearby enemies. Limited only by the global cooldown and its high mana cost.",
    mage_cone_of_cold: "Blast a wide cone in front of you, damaging and heavily slowing every enemy caught.",
    mage_blizzard: "Select a ground location for a persistent storm that repeatedly damages and slows enemies.",
    warrior_whirlwind: "Spin for 3 seconds, damaging nearby enemies every 0.5 seconds.",
    warrior_shield_wall: "Absorb incoming damage with a defensive wall.",
    warrior_concussive_slam: "Stun one enemy with a high-threat slam.",
    hunter_multishot: "Hit clustered enemies with a fan of arrows.",
    hunter_snare_trap: "Place a visible trap that snaps shut when an enemy steps in.",
    hunter_adrenaline: "Triple auto-shot speed for 3 seconds.",
    priest_renew: "Heal an ally over time.",
    priest_sanctify: "Heal allies and burn enemies around you.",
    priest_barrier: "Shield an ally from damage.",
    rogue_backstep: "Blink behind your target and strike from its back for heavy physical damage.",
    rogue_poisoned_blades: "Cut the target and poison it over time.",
    rogue_kidney_shot: "A precise dagger strike that briefly stuns one enemy.",
    rogue_blade_flurry: "Whirl with both daggers, cutting nearby enemies.",
    rogue_vanish: "Disappear for 5 seconds so enemies cannot discover or target you.",
    druid_bear_form: "Shift into a tough bear and gain Bear Bash to stun nearby enemies.",
    druid_cat_form: "Shift into a swift cat and gain Maim to stun one enemy.",
    druid_tree_form: "Gain Bloom and 15% stronger healing. Only healing spells and form changes are available.",
    druid_owl_form: "Gain Starfire, 5% more spell damage and 5% faster casting. Only damage spells and form changes are available.",
    druid_bloom: "Restore health to an ally or yourself. Included with Tree Form.",
    druid_starfire: "Strike one enemy with a falling star. Included with Owl Form.",
    druid_moonfire: "Call lunar nature magic onto an enemy, dealing instant damage and a short damage over time.",
    druid_maul: "A heavy bear swipe that hits hard and creates extra threat.",
    druid_rake: "A cat-form claw rake that cuts the enemy and leaves a bleed.",
    druid_rejuvenation: "A light nature HoT that steadily mends an ally.",
    shaman_lightning_bolt: "Hurl a crackling bolt of storm energy at an enemy, then watch the static eat at them.",
    shaman_healing_wave: "A slow but strong current of restorative water magic on one ally.",
    shaman_primal_strike: "Imbue your weapon with storm and strike an enemy up close. Cheap and instant.",
    shaman_chain_lightning: "Fork of lightning that strikes the target, then leaps to up to three more enemies.",
    shaman_healing_stream_totem: "Slam a totem that pulses healing water at the most injured nearby ally.",
    shaman_searing_totem: "Summon a fire totem that hurls flame at the nearest enemy every 1.2s.",
    shaman_earthbind_totem: "Drop a stone totem that pulses slowing earth magic, dragging down nearby enemies.",
    shaman_frost_shock: "A freezing instant strike that chills the target and slows their movement.",
    paladin_judgement: "Call down a massive holy hammer from above, crushing the enemy and briefly slowing it.",
    paladin_flash_of_light: "A quick but costly flash of holy light that lightly heals an ally.",
    paladin_consecration: "Consecrate the ground around you, dealing holy damage to nearby enemies over time.",
    paladin_hammer_of_justice: "Strike an enemy with holy force, dealing damage and stunning it for 2 seconds.",
    paladin_divine_shield: "Become protected by divine power, absorbing all incoming damage for 4 seconds.",
    paladin_lay_on_hands: "Instantly restore an ally to full health. Very long cooldown.",
    paladin_blessing_of_might: "Bless an ally for 5 minutes, increasing Attack Power and Spell Power by 12%.",
    warrior_charge: "Rush into melee, slam the enemy, and briefly stun them.",
    warrior_thunder_clap: "Stomp the ground with a thunderous shockwave, damaging and slowing nearby enemies.",
    hunter_arrow_barrage: "Rain a hail of arrows over the target area.",
    hunter_explosive_shot: "Fire an explosive arrow that bursts and burns enemies.",
    priest_resurrection: "Call a fallen ally back to life with holy light.",
    priest_shadow_word_pain: "Brand an enemy with shadow pain over time.",
    mage_ice_block: "Block incoming damage for 4 seconds. Use again after the global cooldown to leave the ice early.",
    mage_arcane_missiles: "Channel a volley of arcane bolts into one enemy.",
    rogue_sprint: "Massively increase movement speed for a short time.",
    rogue_eviscerate: "A brutal finishing strike for heavy physical damage."
  };
  return descriptions[abilityId] || "A class ability.";
}

function classPreviewSignature(classId: string) {
  const me = state?.players[state.you];
  return JSON.stringify([classId, me?.combatRole, me?.stats, isRaidMode ? me?.abilitySlots : null, Object.keys(state?.abilities ?? {}).length]);
}

function updateClassPreview(classId: string) {
  previewSpin=0;
  classPreview?.dispose(false, true);
  classPreview = createPreviewModel(classId);
  classPreview.scaling.setAll(0.01);
  classPreview.metadata = { ...(classPreview.metadata || {}), previewStartedAt: performance.now(), classId };
  renderClassPreviewInfo(classId);
  lastClassPreviewInfoSignature = classPreviewSignature(classId);
}

function renderClassPreviewInfo(classId: string) {
  const cls = state?.classes?.[classId];
  const fallback = classInfo[classId];
  const name = cls?.name || fallback.name;
  const description = cls?.description || fallback.description;
  const statRows = renderClassStatRows(classId);
  const abilities = Object.values(state?.abilities || {})
    .filter((a) => a.classId === classId)
    .sort((a, b) => a.slot - b.slot);
  const me = state?.players[state.you];
  const role = me && roleLabel(me);
  const presentation = { ...classPresentation[classId] };
  if (role) presentation.role = role;
  if (me?.combatRole === "tank") {
    presentation.profile = [95, 38, presentation.profile[2], presentation.profile[3]];
  }
  const abilitiesHtml = abilities.length
    ? `<div class="classAbilities"><div class="detailSectionTitle"><h3>Abilities</h3><span>${abilities.length} total</span></div>
        <p>Damage per target before defenses and critical hits.</p>
        ${abilities.map(renderClassAbility).join("")}</div>`
    : "";
  const profileLabels = ["Toughness", "Damage", "Support", "Mobility"];
  const profile = presentation.profile.map((value, index) => `<div class="powerRow"><span>${profileLabels[index]}</span><i><b style="width:${value}%"></b></i><strong>${powerLabel(value)}</strong></div>`).join("");
  document.querySelector("#classPreviewInfo")!.innerHTML = `<div class="classInfoHeader"><span class="classRole">${presentation.role}</span><span class="classFantasy">${presentation.fantasy}</span><h2>${name}</h2><p>${description}</p></div><div class="classPowerProfile"><div class="detailSectionTitle"><h3>Combat profile</h3><span>${isRaidMode ? "Raid" : "Level 1"}</span></div>${profile}</div><details class="statDetails"><summary>Detailed attributes</summary><div class="classStats">${statRows}</div></details>${abilitiesHtml}`;
  renderLobbyStatsDrawer(classId, name, statRows);
  const title = document.querySelector<HTMLElement>("#heroTitle")!;
  title.innerHTML = `<span class="heroKicker">${presentation.role}</span><h2>${name}</h2><p>${presentation.fantasy}</p>`;
  title.classList.remove("heroTitleEnter");
  requestAnimationFrame(() => title.classList.add("heroTitleEnter"));
}

function renderLobbyStatsDrawer(classId: string, name?: string, statRows?: string) {
  const me = state?.players[state.you];
  const className = name || state?.classes[classId]?.name || classInfo[classId]?.name || classId;
  const rows = statRows ?? renderClassStatRows(classId);
  if (isRaidMode) {
    document.getElementById("lobbyStatsContent")!.innerHTML = `<div class="liveStatsHeader"><span class="panelEyebrow">Raid build</span><h2>${escapeHtml(className)}</h2></div><div class="liveStatGrid classStats">${rows}</div>`;
    return;
  }
  const pointsLeft = me?.classId === classId ? me.lobbyUpgradePoints ?? 3 : 3;
  const spent = Math.max(0, 3 - pointsLeft);
  const blessings = me?.classId === classId ? me.lobbyUpgrades || [] : [];
  const blessingChips = blessings.length
    ? blessings.map((upgrade) => `<span>${escapeHtml(upgrade.name)}</span>`).join("")
    : `<em>No blessings chosen yet</em>`;
  document.querySelector<HTMLElement>("#lobbyStatsContent")!.innerHTML = `<div class="liveStatsHeader"><span class="panelEyebrow">Live character sheet</span><h2>${escapeHtml(className)}</h2><p>Values update instantly as you choose blessings.</p></div><div class="liveStatsProgress"><span>Build progress</span><b>${spent}/3</b><i><strong style="width:${spent / 3 * 100}%"></strong></i></div><div class="liveStatGrid classStats">${rows}</div><div class="liveBlessings"><h3>Active blessings</h3><div>${blessingChips}</div></div>`;
}

function powerLabel(value: number) {
  if (value >= 88) return "S";
  if (value >= 72) return "A";
  if (value >= 54) return "B";
  if (value >= 38) return "C";
  return "D";
}

function renderClassStatRows(classId: string) {
  const cls = state?.classes?.[classId];
  const me = state?.players[state.you];
  const currentStats = me?.classId === classId && me.stats ? me.stats : cls?.baseStats || {};
  const baseStats = me?.classId === classId && me.baseStats ? me.baseStats : cls?.baseStats || {};
  return [
    { label: "HP", stat: "maxHealth" },
    { label: "Resource", stat: "maxResource" },
    { label: "Attack Power", stat: "attackPower" },
    { label: "Spell Power", stat: "spellPower" },
    { label: "Armor", stat: "armor" },
    { label: "Crit Chance", stat: "critChance" },
    { label: "Move Speed", stat: "moveSpeed" },
    { label: "Auto Damage", stat: "autoAttackDamage" },
    { label: "Cooldown Reduction", stat: "cooldownReduction" },
    { label: "Cast Speed", stat: "castSpeed" }
  ].filter((row) => currentStats[row.stat] !== undefined).map((row) => {
    const auto = row.stat === "autoAttackDamage" && cls;
    const value = auto ? autoAttackPreview(currentStats, auto).damage : currentStats[row.stat];
    const base = auto ? autoAttackPreview(baseStats, auto).damage : baseStats[row.stat];
    const improvement = base !== undefined && value !== base ? formatStatImprovement(row.stat, value, base) : "";
    return `<div data-stat-tooltip="${row.stat}"><span>${row.label}</span><b>${formatStat(row.stat, value)}${improvement ? ` <em class="statImprovement">${improvement}</em>` : ""}</b></div>`;
  }).join("");
}

function renderClassAbility(ability: Ability) {
  const me = state?.players[state.you];
  const slot = me?.abilitySlots?.[ability.id] ?? (isRaidMode ? undefined : ability.slot);
  const key = ability.formSkill ? ability.requiredForm : slot ? slotKeys[slot] || String(slot) : "";
  const base = me?.classId === ability.classId ? me.stats : state?.classes[ability.classId]?.baseStats ?? {};
  const stats = formAbilityStats(ability, base, state?.abilities ?? {});
  const castTime = abilityCastTime(ability, stats);
  const effects = abilityEffectDetails(ability);
  return `<div class="classAbility"><span class="abilitySigil" data-ability-id="${ability.id}" style="--sigil:${sigil(ability.id)}"></span><div class="abilityCopy">
    <div class="classAbilityHeader"><b>${ability.name}</b>${key ? `<span class="classAbilityKey">${keyHtml(key)}</span>` : ""}</div>
    ${previewMetrics(ability)}
    <div class="classAbilityTags">${!isRaidMode && ability.pveLevel ? `<span>Lv. ${ability.pveLevel}</span>` : ""}<span>${ability.targetType === "unit" ? "Ally or enemy" : ability.targetType}</span>${ability.range ? `<span>${ability.range}m</span>` : ""}<span>${formatAbilityCooldown(abilityCooldown(ability, stats))} CD</span><span>${castTime ? castTime + "s cast" : "Instant"}</span></div>
    <p>${ability.description || abilityDescription(ability.id)}</p>
    ${effects ? `<div class="classAbilityEffects">${effects}</div>` : ""}</div>
  </div>`;
}

function updateLobbyPreviewPlacement() {
  if (!classPreview || state?.matchState !== "lobby") return;
  const forward = camera.getForwardRay(1).direction;
  const up = camera.getDirection(Vector3.Up());
  const previewDistance = 17.2;
  const info = classPreview.metadata;
  if (info.width !== innerWidth || info.height !== innerHeight || info.choosing !== !selectedClassId) {
    info.choosing = !selectedClassId;
    const title = document.querySelector<HTMLElement>("#heroTitle h2")!.getBoundingClientRect();

    const stageRect = stage.getBoundingClientRect();
    const hint = stage.querySelector<HTMLElement>(".stageHint")!.getBoundingClientRect();
    const top = title.bottom ? title.bottom + 10 : stageRect.top + 6;
    const bottom = (hint.width > stageRect.width * .6 ? hint.top : stageRect.bottom) - 5;
    const pixels = innerHeight / (2 * Math.tan(camera.fov * .5) * previewDistance);
    const space = stageRect.width;
    info.horizontal = ((stageRect.left+stageRect.right-innerWidth)*.5) / pixels;
    const modelWidth = info.classId === "deathknight" ? 2.91 : info.classId === "warrior" && info.combatRole !== "tank" ? 2.7 : 2.32;
    info.scale = Math.min(Math.max(80,bottom-top) / 2.70, space / modelWidth) / pixels;
    const vertical = (innerHeight*.5 - (top+bottom)*.5) / pixels;
    info.center = vertical - .75*info.scale;
    const yawOffset = Math.atan2(info.horizontal,previewDistance);
    const tiltOffset = Math.atan2(-vertical, Math.hypot(previewDistance, info.horizontal));
    info.tilt = Quaternion.RotationAxis(Vector3.Right(),Math.PI/2-CAMERA_BETA)
      .multiply(Quaternion.RotationAxis(Vector3.Up(),yawOffset))
      .multiply(Quaternion.RotationAxis(Vector3.Right(),tiltOffset-.16));
    info.width = innerWidth;
    info.height = innerHeight;
  }
  classPreview.position = camera.position.add(forward.scale(previewDistance)).add(up.scale(info.center)).add(camera.getDirection(Vector3.Right()).scale(info.horizontal));
  const elapsed = Math.min(1, (performance.now() - Number(classPreview.metadata?.previewStartedAt || 0)) / 780);
  const eased = 1 - Math.pow(1 - elapsed, 3);
  classPreview.scaling.setAll(info.scale * (.82 + .18 * eased));
  // Spin around the model's vertical axis before applying the stage tilt.
  const yaw = previewSpin - .34 + Math.sin(performance.now()/1830)*.085 + (1-eased)*.42;
  classPreview.rotationQuaternion = info.tilt
    .multiply(Quaternion.RotationAxis(Vector3.Up(),yaw));
  classPreview.position.y += (1 - eased) * -.5;
  poseHero(classPreview,performance.now()/1000,0,0,false,true);
}

function createPreviewModel(classId: string) {
  const cls = state?.classes?.[classId];
  const fallback = classInfo[classId];
  const fake: PlayerState = { combatRole: state?.players[state.you]?.combatRole, id: `preview-${classId}`, name: cls?.name || fallback.name, classId, ready: false, hp: 1, maxHealth: 1, resource: 0, maxResource: 1, resourceType: null, level: 1, xp: 0, dead: false, targetId: null, allyTargetId: null, position: { x: 0, z: 0 }, facing: 0, jumping: false, jumpProgress: 0, abilities: [], cooldowns: {}, globalCooldown: 0, autoAttack: { remaining: 0, interval: 1, progress: 0 }, pendingUpgrades: [], stats: {}, casting: null };
  fake.armorSet = state?.players[state.you]?.armorSet;
  const preview = createPlayer(fake);
  meshes.delete(fake.id);
  preview.getChildMeshes().forEach((mesh) => mesh.metadata = null);
  makePlinth(preview, classPresentation[classId]?.color || "#d6b66b");
  preview.getChildMeshes().forEach(mesh=>{
    mesh.layerMask=LOBBY_LAYER;
    if(mesh.name.endsWith("-ring")) mesh.isVisible=false;
  });
  return preview;
}

function updateCastBar() {
  const cast = document.querySelector<HTMLElement>("#cast")!;
  const fill = document.querySelector<HTMLElement>("#castFill")!;
  const me = state?.players[state.you];
  const casting = me?.spectator ? null : me?.casting || null;
  const visual = updateSmoothCastBar({ container: cast, fill, label: document.querySelector<HTMLElement>("#castName")!, casting, snapshotReceivedAt, previousProgress: castBarVisualProgress, previousAbilityId: visualCastAbilityId, abilityName: casting ? casting.name || state?.abilities[casting.abilityId]?.name || "Casting" : "" });
  castBarVisualProgress = visual.progress; visualCastAbilityId = visual.abilityId;
}

function updateAutoAttackBar() {
  const fill = document.querySelector<HTMLElement>("#swing")!;
  const me = state?.players[state.you];
  const canAuto = !!me?.classId && !casterForm(me);
  if (fill.parentElement!.hidden === canAuto) fill.parentElement!.hidden = !canAuto;
  if (!me || !canAuto) {
    fill.style.transform = "scaleX(0)";
    autoAttackVisualProgress = 0;
    return;
  }
  const elapsed = me.casting ? 0 : Math.max(0, (performance.now() - snapshotReceivedAt) / 1000);
  const interval = Math.max(0.01, me.autoAttack?.interval || 0.01);
  const remaining = Math.max(0, (me.autoAttack?.remaining || 0) - elapsed);
  const progress = Math.max(0, Math.min(1, 1 - remaining / interval));
  autoAttackVisualProgress = progress < autoAttackVisualProgress - 0.2 ? progress : Math.max(autoAttackVisualProgress, progress);
  fill.style.transform = `scaleX(${autoAttackVisualProgress})`;
}

let groundSnapshot:Snapshot|null = null;
const fallen = new Set<{node:TransformNode; start:number; pitch:number; wave:number; sink?:number; settled?:boolean}>();
function retireEnemy(node:TransformNode, submerge = false) {
  updateSelectionRing(node, "none");
  node.metadata.fallen = !submerge;
  node.metadata.submerging = submerge;
  node.metadata.sight?.mesh.dispose(false,true);
  node.metadata.footingMesh?.dispose(false,true);
  delete node.metadata.entityId;
  node.name += submerge ? "-submerging" : "-fallen";
  for (const mesh of node.getChildMeshes()) {
    mesh.isPickable=false;
    mesh.renderOutline=false;
    if(mesh.metadata) delete mesh.metadata.entityId;
    if(mesh.name.endsWith("-arm")) mesh.rotation.z *= .32;
  }
  fallen.add({node,start:performance.now(),pitch:node.rotation.x,wave:state!.wave.number});
}
function animateFallen() {
  const now=performance.now();
  for(const body of fallen){
    const {node,start,wave,pitch}=body;
    const age=now-start;
    if (node.metadata.submerging) {
      // The server already transferred combat to the Sons. Sink the unpickable
      // model upright and release it even if the group skips or retries this phase.
      const progress = Math.min(1, age / 840);
      node.position.y = -2.7 * node.metadata.size * progress * progress * (3 - 2 * progress);
      if (progress === 1 || state?.raid?.phase !== 2) {
        node.dispose(false, true);
        fallen.delete(body);
      }
      continue;
    }
    // Both sieges and Molten Core can keep summoning reinforcements on the same wave.
    if(state?.wave.state!=="active" || state.wave.number!==wave ||
        ((state.wave.survivalRemaining != null || (state.raid && !inSpire)) && age>4000))
      body.sink ??= Math.max(now,start+720) + (node.uniqueId%7)*43;
    const sink=body.sink ? Math.max(0,(now-body.sink)/1200) : 0;
    if(!state || state.matchState==="lobby" || sink>=1){
      node.dispose(false,true);
      fallen.delete(body);
      continue;
    }
    if(age>650 && !sink && body.settled) continue;
    const fall=Math.min(1,age/490);
    const impact=Math.sin(Math.min(1,Math.max(0,(age-490)/160))*Math.PI);
    node.rotation.x=lerpValue(pitch,-Math.PI*.5,fall*fall)-impact*.055;
    node.rotation.z=(node.uniqueId%2?1:-1)*.16*fall;
    node.position.y=node.metadata.size*(.21*fall+.039*impact-1.6*sink*sink*(3-2*sink));
    body.settled=age>=650;
  }
}
function leapElapsed(player: PlayerState) {
  // Use one clock for the camera and warrior throughout the render frame.
  return (player.leapTime ?? 0) * 1000 + Math.min(SNAPSHOT_INTERVAL_MS, performance.now() - snapshotReceivedAt);
}

function renderWorld() {
  if (!state) return;
  if (staticWorldDirty) {
    if (!isRaidMode) renderMapObjects();
    staticWorldDirty = false;
  }
  if (state.raid) {
    const seal = state.matchState === "running" && state.raid.stage === "gate" ? state.raid.seals : undefined;
    if (seal?.name !== sealName) {
      raidSeal?.dispose();
      sealName = seal?.name;
      raidSeal = seal?.name ? createRaidSeal(scene, seal) : undefined;
    }
    raidSeal?.update(seal?.progress || 0);
    if (state.matchState === "lobby") {
      raidTerrain?.dispose();
      moltenTerrain?.dispose();
      moltenTerrain = undefined;
      raidLinks?.dispose();
      raidLinks = undefined;
      raidTerrain = undefined;
      raidTerrainKey = "";
    } else {
      const open = state.raid.stage === "gate" && !seal?.locked;
      if (state.raid.links?.length) raidLinks ??= createRaidLinks(scene);
      raidLinks?.update(state.raid.links ?? [], !inSpire && !inNaxx);
      const phase = state.raid.stage === "boss"
        ? Object.values(state.enemies).find(e => e.boss && !e.distant)?.phase ?? state.raid.phase ?? 1 : 0;
      const dungeon = state.raid.dungeon;
      const floor = state.naxxFloors?.[state.raid.room < 14 ? 0 : 1];
      const cavern = dungeon && state.moltenFloors?.[0];
      const key = [state.raid.room, state.mapRevision, open, phase, dungeon?.origin,
        dungeon?.choosing, dungeon?.seals, dungeon?.exit, !!cavern].join("/");
      if (key !== raidTerrainKey) {
        if (dungeon && cavern) {
          raidTerrain?.dispose();
          raidTerrain = undefined;
          moltenTerrain ??= createMoltenTerrain(scene, lowSpecMode || mobileGraphics);
          moltenTerrain.update(state.raid.room, open, state.mapObjects, phase, { ...dungeon, floor: cavern });
        } else {
          moltenTerrain?.dispose();
          moltenTerrain = undefined;
          raidTerrain ??= inNaxx ? createNaxxTerrain(scene, lowSpecMode) : createRaidTerrain(scene, lowSpecMode, inSpire);
          if (dungeon && floor && inNaxx) {
            (raidTerrain as ReturnType<typeof createNaxxTerrain>).update(
              state.raid.room, open, state.mapObjects, phase, { ...dungeon, floor });
          } else raidTerrain.update(state.raid.room, open, state.mapObjects, phase);
        }
        raidTerrainKey = key;
      }
    }
  }
  if (state !== groundSnapshot) {
    renderGroundEffects();
    groundSnapshot = state;
  }
  if(state.matchState==="lobby"){
    defeatedEnemies.clear();
    for (const id of enemyBars.keys()) removeEnemyBar(id);
    if(meshes.size) {
      for(const [id,node] of meshes) {
        node.dispose(false,true);
        removeEnemyBar(id);
        removePlayerNameLabel(id);
      }
      meshes.clear(); autoSwings.clear(); autoSwingHands.clear(); spinVisuals.clear();
    }
    return;
  }
  for (const [id, node] of meshes) if (!state.players[id] && !state.enemies[id]) {
    if (node.metadata?.lavaLord && state.raid?.phase === 2) retireEnemy(node, true);
    else if (!isPvpMode && node.metadata?.size && defeatedEnemies.has(id)) retireEnemy(node);
    else node.dispose(false,true);
    meshes.delete(id); actions.delete(id); autoSwings.delete(id); autoSwingHands.delete(id); spinVisuals.delete(id); removeEnemyBar(id);
  }
  defeatedEnemies.clear();
  const { x: inputDx, z: inputDz } = movementDirection();
  for (const p of Object.values(state.heroes)) {
    if (p.spectator) {
      const existing = meshes.get(p.id);
      if (existing) { existing.dispose(false,true); meshes.delete(p.id); removePlayerNameLabel(p.id); }
      continue;
    }
    let node = meshes.get(p.id);
    if (node && (node.metadata?.classId !== p.classId || node.metadata?.combatRole !== p.combatRole
        || node.metadata?.armorSet !== (p.armorSet ?? "default") || node.metadata?.relic !== waveRelic(p) || node.metadata?.form !== (p.form || null))) {
      node.dispose(false,true);
      meshes.delete(p.id);
      node = undefined;
    }
    const hostile = !!state.enemies[p.id];
    node ||= createPlayer(p, hostile);
    if (isPvpMode) node.scaling.setAll(p.activeEffects?.some(e=>e.abilityId==="emberfall_berserk") ? 1.3 : 1);
    updateBond(node,p.dead || p.pet === "succubus" ? undefined : p.pet ?? p.presence,performance.now()/1000,p.petPosition,p.petFacing);
    const position = interpolatedPosition(p.id, p.position, hostile ? "enemy" : "player");
    node.position.x = position.x;
    node.position.z = position.z;
    const meta = node.metadata;
    if (p.dead || p.iceBlocked || p.charging) meta.jumpStart = undefined;
    else if (p.jumping) {
      meta.jumpStart = jumpStart(snapshotReceivedAt, p.jumpProgress, meta.jumpStart, p.jumpTime);
      meta.landedAt = undefined;
    } else if (meta.jumpStart !== undefined) meta.landedAt ??= performance.now();
    const leapMs=p.leapTime!==undefined ? leapElapsed(p)
      : 720+performance.now()-(meta.leapLanding??-Infinity);
    const action=actions.get(p.id);
    const slam=action?.id==="warrior_concussive_slam" ? slamFrame(performance.now()-action.start) : undefined;
    const floor = state.mode==="battleground" ? battlegroundSurface.footing(position.x,position.z,position.y ?? p.position.y ?? 0) : null;
    const terrainY = floor?.height ?? p.position.y ?? 0;
    const floorBlend = floor ? 1 : .3;
    meta.floorY = lerpValue(meta.floorY ?? terrainY, terrainY + (p.dead ? .45 : 0), floorBlend);
    const jump = p.dead ? undefined : leapFrame(leapMs) ?? slam ?? (meta.jumpStart === undefined ? undefined
      : jumpFrame(performance.now() - meta.jumpStart, p.jumpBase ?? meta.floorY, meta.floorY,
          p.jumpLift, meta.landedAt === undefined ? undefined : performance.now()-meta.landedAt));
    if (!jump) meta.jumpStart = undefined;
    const landed = meta.jump?.height > 0 && jump?.height === 0;
    meta.jump = jump;
    const height = jump?.height ?? 0;
    node.position.y = meta.floorY + height;
    meta.footingMesh.position.y = .045 - height;
    const concealed = hiddenHero(p, state);
    const distant = state.mode==="battleground" && Vector3.DistanceSquared(camera.position,node.position)>125*125;
    node.setEnabled(state.matchState !== "lobby" && !concealed && !distant);
    if (p.mounted && node.isEnabled() && !meta.warhorse) {
      const horse = createWarhorse(node, p.team);
      markEntityMeshes(horse, p.id);
      rememberCoverMeshes(horse);
      lighting.track(horse);
    }
    meta.warhorse?.setEnabled(!!p.mounted);
    meta.bondNode?.setEnabled(node.isEnabled());
    if (state.matchState === "running" && !concealed && p.level > meta.lastLevel) {
      ribbons.levelUp(node);
      if (p.id === state.you) {
        spells.ascend(node);
        lighting.pulse(node.position, new Color3(1, .72, .12), 4);
        soundtrack?.play("level-up", .86);
      }
    }
    meta.lastLevel = p.level;
    if (landed && !concealed && state.matchState === "running") {
      const heavy = p.classId === "paladin" || p.classId === "warrior" || p.form === "bear";
      burst(node.position, new Color3(.7,.61,.48), heavy ? 8 : 4, .45, "burst");
      if (p.id === state.you) {
        lastPlayerFootstepAt = performance.now();
        noise(.085, heavy ? .044 : .024, 190, 0, "lowpass");
      }
    }
    const previous = previousState?.heroes[p.id]?.position;
    const serverDx = previous ? p.position.x - previous.x : 0;
    const serverDz = previous ? p.position.z - previous.z : 0;
    const inputMoving = p.id === state.you && !p.dead && !p.iceBlocked && !p.stunRemaining && !frostNovaRemaining(p) && !(isPvpMode && state.wave.nextWaveIn)
      && Math.hypot(inputDx, inputDz) > 0;
    const serverMoving = Math.hypot(serverDx, serverDz) > 0.025;
    const moving = !p.dead && (inputMoving || serverMoving);
    let targetFacing = Number(node.metadata?.visualFacing ?? node.rotation.y);
    meta.aiming = p.id === state.you ? orbit.steering : p.aiming;
    if (p.charging || p.leapTime!==undefined) {
      targetFacing = p.facing;
    } else if (inputMoving && !p.jumping) {
      targetFacing = Math.atan2(inputDx, inputDz);
    } else if (serverMoving) {
      targetFacing = Math.atan2(serverDx, serverDz);
    } else {
      targetFacing = p.id === state.you && orbit.steering ? -orbit.yaw : p.facing;
    }
    // Measure strafing against the actual travel vector, not the interpolated
    // model. A fast turn with W should never trigger a sideways head turn.
    meta.lookSide = meta.strideAngle = 0;
    if (meta.aiming && moving && !p.charging && p.leapTime === undefined) {
      const gaze = p.id === state.you ? -orbit.yaw : p.facing;
      const lateral = Math.sin(targetFacing - gaze);
      meta.lookSide = -lateral;
      if (!p.mounted && !meta.beastRig && !meta.swimming && !p.jumping) {
        // Hips open into the step. The chest and neck counter-rotate by the
        // same combined angle, keeping the head pointed along the camera.
        const hips = gaze + lateral * (.36 + .49);
        meta.strideAngle = targetFacing - hips;
        targetFacing = hips;
      }
    }
    const visualFacing = p.charging ? targetFacing : lerpAngle(Number(node.metadata?.visualFacing ?? node.rotation.y), targetFacing, moving ? 0.28 : 0.16);
    node.rotation.y = visualFacing + Math.PI;
    if(floor) {
      const cos=Math.cos(node.rotation.y), sin=Math.sin(node.rotation.y);
      meta.footingMesh.rotation.set(-Math.atan(sin*floor.dx+cos*floor.dz),0,Math.atan(cos*floor.dx-sin*floor.dz));
    } else meta.footingMesh.rotation.setAll(0);
    node.rotation.x = lerpValue(node.rotation.x, p.dead ? Math.PI / 2 : 0, 0.22);
    Object.assign(meta, { x: position.x, z: position.z, moving, visualFacing, entityId: p.id, classId: p.classId, form: p.form || null });
    if (distant) continue;
    const targetKind = meTargetKind(p.id);
    updateSelectionRing(node, targetKind === "enemy" ? "enemy" : targetKind === "ally" ? "ally" : p.id === state.you ? "self" : "none");
    updateActiveShield(node, p);
    if (!concealed && visuals.motion) updateSprintTrail(node, p, moving);
    updateBlessingVisual(node, p);
    updateStealthVisual(node, p);
  }
  // Starfall is a player-centered damage aura, so its visual follows the same
  // smoothly interpolated player node instead of staying at the cast point.
  for (const node of groundEffectMeshes.values()) {
    if (node.metadata?.effectType !== "starfall") continue;
    const source = node.metadata?.sourceId ? meshes.get(node.metadata.sourceId) : null;
    if (!source) continue;
    node.position.x = source.position.x;
    node.position.z = source.position.z;
  }
  const enemies = Object.values(state.enemies);
  /* Patrol sight overlays disabled. Attack telegraphs and server detection remain active.
  const players = state.players;
  const isPatrolling = (enemy: EnemyState) => {
    const target = enemy.targetId && players[enemy.targetId];
    return !target || target.dead || target.spectator || target.stealthed;
  };
  // Thin just the fill in large packs. Preserve the edge indicating visual range.
  const sightStrength = Math.max(.38, Math.min(1, Math.sqrt(4 / Math.max(1, enemies.filter(isPatrolling).length))));
  const dungeon = naxxSurface(state.naxxFloors ?? state.moltenFloors, state.raid);
  */
  for (const e of enemies) {
    if (isChallenger(e)) continue;
    const node = meshes.get(e.id) || createEnemy(e);
    if (isRaidMode) node.metadata.raidPhase = e.phase ?? 1;
    const position = interpolatedPosition(e.id, e.position, "enemy");
    node.position.x = position.x;
    node.position.z = position.z;
    node.rotation.y = lerpAngle(node.rotation.y,(e.facing || 0)+Math.PI,.3);
    updateSelectionRing(node, meTargetKind(e.id));
    /*
    const previousFacing = previousState?.enemies[e.id]?.facing ?? e.facing ?? 0;
    const facing = lerpAngle(previousFacing, e.facing ?? 0, Math.min(1, (performance.now()-snapshotReceivedAt)/SNAPSHOT_INTERVAL_MS));
    updateSight(node, isPatrolling(e) ? facing : null, state.mapObjects, sightStrength, state.mapRevision, state.enemyVision, dungeon);
    */
  }
  updateCoverHighlights();
}

function updateCoverHighlights() {
  if (isPvpMode || isRaidMode) return;
  const me = state?.players[state.you];
  const body = me && meshes.get(me.id);
  if (!body || me?.spectator || me?.dead || state?.matchState !== "running") {
    waveFighter.set(0,-100,0);
    return;
  }
  waveFighter.copyFrom(body.position);
  waveFighter.y += 1.2;
}
(canvas as any).updateCoverHighlights = updateCoverHighlights;

function updateActiveShield(node: TransformNode, player: PlayerState) {
  const existing = cachedChild(node, "activeShield", (mesh) => mesh.name.endsWith("-active-shield"));
  const frost = player.activeEffects?.some(e => e.abilityId === "mage_frost_shield" && e.kind === "buff");
  const shieldActive = !player.iceBlocked && !frost && (player.shield || 0) > 0 && (player.shieldRemaining || 0) > 0;
  if (!shieldActive) {
    existing?.dispose(false,true);
    return;
  }
  if (existing) return;
  const bubble = MeshBuilder.CreateSphere(`${player.id}-active-shield`, { diameter: 2.15, segments: 16 }, scene);
  bubble.parent = node;
  bubble.position.y = 0.96;
  const material = transparentMat(`${player.id}-active-shield-mat`, new Color3(1, 0.86, 0.18), 0.22);
  material.emissiveColor = new Color3(0.75, 0.48, 0.05);
  bubble.material = material;
  bubble.isPickable = false;
  node.metadata.visualCache.activeShield = bubble;
}

function updateSprintTrail(node: TransformNode, player: PlayerState, moving: boolean) {
  if (!moving || (!player.sprinting && !player.activeEffects?.some(e=>e.abilityId==="emberfall_speed"))) return;
  const now = performance.now();
  if (now - Number(node.metadata?.lastSprintTrailAt || 0) < 70) return;
  node.metadata = { ...(node.metadata || {}), lastSprintTrailAt: now };
  const facing = Number(node.metadata?.visualFacing ?? node.rotation.y);
  spells.step(node.position,facing);
}

function updateBlessingVisual(node: TransformNode, player: PlayerState) {
  const cached = node.metadata?.blessingRoot as TransformNode | undefined;
  const existing = cached && !cached.isDisposed() ? cached : undefined;
  const active = Boolean(player.activeBuffs?.some((buff) => buff.abilityId === "paladin_blessing_of_might" && buff.remaining > 0));
  if (!active) {
    existing?.dispose(false,true);
    return;
  }
  if (existing) return;
  const root = new TransformNode(`${player.id}-blessing-might`, scene);
  root.parent = node;
  node.metadata.blessingRoot = root;
  for (const key of ["blessingHalo","blessingRune","blessingAura","blessingSparks"]) delete node.metadata.visualCache[key];
  const halo = MeshBuilder.CreateTorus(`${player.id}-blessing-might-halo`, { diameter: 1.05, thickness: 0.055, tessellation: 48 }, scene);
  halo.parent = root;
  halo.position.y = 2.03;
  halo.rotation.x = Math.PI / 2;
  const haloMat = mat(`${player.id}-blessing-might-halo-mat`, new Color3(1, 0.82, 0.18));
  haloMat.emissiveColor = new Color3(0.85, 0.52, 0.05);
  halo.material = haloMat;
  const rune = MeshBuilder.CreateTorus(`${player.id}-blessing-might-rune`, { diameter: 1.55, thickness: 0.055, tessellation: 56 }, scene);
  rune.parent = root;
  rune.position.y = 0.08;
  rune.rotation.x = Math.PI / 2;
  const runeMat = transparentMat(`${player.id}-blessing-might-rune-mat`, new Color3(1, 0.78, 0.16), 0.5);
  runeMat.emissiveColor = new Color3(0.95, 0.55, 0.05);
  rune.material = runeMat;
  const aura = MeshBuilder.CreateSphere(`${player.id}-blessing-might-aura`, { diameter: 2.15, segments: 18 }, scene);
  aura.parent = root;
  aura.position.y = 1.02;
  const auraMat = transparentMat(`${player.id}-blessing-might-aura-mat`, new Color3(1, 0.62, 0.12), 0.14);
  auraMat.emissiveColor = new Color3(1, 0.42, 0.02);
  aura.material = auraMat;
  for (const side of [-1, 1]) {
    const spark = MeshBuilder.CreateSphere(`${player.id}-blessing-might-spark-${side}`, { diameter: 0.16, segments: 8 }, scene);
    spark.parent = root;
    spark.position.set(side * 0.7, 1.35, 0);
    const sparkMat = mat(`${player.id}-blessing-might-spark-${side}-mat`, new Color3(1, 0.86, 0.22));
    sparkMat.emissiveColor = new Color3(1, 0.62, 0.08);
    spark.material = sparkMat;
  }
  root.getChildMeshes().forEach((mesh) => mesh.isPickable = false);
}

function updateStealthVisual(node: TransformNode, player: PlayerState) {
  if(player.classId!=="rogue" || node.metadata.wasStealthed===!!player.stealthed) return;
  node.metadata.wasStealthed=!!player.stealthed;
  const multiplier = player.stealthed ? 0.32 : 1;
  for (const mesh of cachedChildren(node, "stealthMeshes", () => true)) {
    const material = mesh.material as StandardMaterial | null;
    if (!material) continue;
    const metadata = (material.metadata || {}) as { baseAlpha?: number };
    if (metadata.baseAlpha === undefined) {
      metadata.baseAlpha = material.alpha ?? 1;
      material.metadata = metadata;
    }
    material.alpha = metadata.baseAlpha * multiplier;
    if (mesh.material instanceof ShaderMaterial) mesh.material.setFloat("opacity", material.alpha);
  }
}

function renderGroundEffects() {
  if (!state) return;
  const live = new Set((state.groundEffects || []).map((effect) => effect.id));
  for (const [id, node] of groundEffectMeshes) {
    if (!live.has(id)) {
      node.dispose(false,true);
      groundEffectMeshes.delete(id);
    }
  }
  for (const effect of state.groundEffects || []) {
    let node = groundEffectMeshes.get(effect.id);
    if (!node) {
      if (effect.telegraph && effect.sourceId === "arena") {
        node = arenaField(scene,effect.id,effect,false,state.arenaRadius??28);
        if(effect.travel) spells.crest(node,effect);
      } else node = effect.telegraph ? dangerField(scene,effect.id,effect) : createGroundEffect(effect);
      if (effect.telegraph && !isRaidMode && !isPvpMode) spells.portent(node,effect);
      if (effect.markedPlayerId) attachRaidTornado(node, effect);
      if (effect.telegraph && effect.abilityId?.includes("meteor")) spells.fallingMeteor(node, effect);
      groundEffectMeshes.set(effect.id, node);
    }
    node.position.x = effect.x;
    node.position.y = Number((effect as any).y || 0);
    node.position.z = effect.z;
    node.metadata = { ...(node.metadata || {}), remaining: effect.remaining, sampleTime:snapshotReceivedAt/1000, effectType: effect.type, sourceId: effect.sourceId };
  }
}

function createGroundEffect(effect: GroundEffect) {
  const root = new TransformNode(effect.id, scene);
  if (effect.type === "cinnamon_roll") {
    cinnamonRoll(root);
    spells.ground(root, effect.type, effect.radius);
    return root;
  }
  if (effect.type === "trap") {
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.035, tessellation: 48 }, scene);
    disc.parent = root;
    disc.position.y = 0.035;
    disc.material = transparentMat(`${effect.id}-disc-mat`, new Color3(0.32, 0.95, 0.22), 0.22);
    const jawA = box(`${effect.id}-jaw-a`, { width: effect.radius * 1.2, height: 0.12, depth: 0.18 }, new Color3(0.12, 0.28, 0.08));
    jawA.parent = root;
    jawA.position.set(0, 0.12, effect.radius * 0.24);
    const jawB = box(`${effect.id}-jaw-b`, { width: effect.radius * 1.2, height: 0.12, depth: 0.18 }, new Color3(0.12, 0.28, 0.08));
    jawB.parent = root;
    jawB.position.set(0, 0.12, -effect.radius * 0.24);
    for (let i = 0; i < 6; i++) {
      const tooth = MeshBuilder.CreateCylinder(`${effect.id}-tooth-${i}`, { diameterTop: 0, diameterBottom: 0.12, height: 0.32, tessellation: 4 }, scene);
      tooth.parent = root;
      tooth.position.set(-effect.radius * 0.48 + i * effect.radius * 0.19, 0.26, effect.radius * 0.24);
      tooth.material = mat(`${effect.id}-tooth-${i}-mat`, new Color3(0.75, 0.86, 0.55));
    }
  } else if (effect.type === "totem") {
    buildTotemModel(root, effect.id, effect.totemType || "healing");
  } else if (["blizzard","starfall","volley","flamestrike","consecration"].includes(effect.type)) {
    spells.ground(root,effect.type,effect.radius);
  } else if (effect.type === "boss_meteor" || effect.type === "enemy_meteor" || effect.type === "enemy_charge") {
    const isCharge = effect.type === "enemy_charge";
    const warningColor = isCharge ? new Color3(1, 0.72, 0.04) : new Color3(1, 0.12, 0.02);
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.04, tessellation: 72 }, scene);
    disc.parent = root;
    disc.position.y = 0.055;
    const discMat = transparentMat(`${effect.id}-disc-mat`, new Color3(1, 0.12, 0.02), 0.22);
    discMat.emissiveColor = warningColor.scale(0.75);
    disc.material = discMat;
    const ring = MeshBuilder.CreateTorus(`${effect.id}-ring`, { diameter: effect.radius * 2, thickness: 0.08, tessellation: 72 }, scene);
    ring.parent = root;
    ring.position.y = 0.12;
    ring.rotation.x = Math.PI / 2;
    const ringMat = mat(`${effect.id}-ring-mat`, warningColor);
    ringMat.emissiveColor = warningColor;
    ring.material = ringMat;
    const started = performance.now();
    const observer = scene.onBeforeRenderObservable.add(() => {
      if (!groundEffectMeshes.has(effect.id)) {
        scene.onBeforeRenderObservable.remove(observer);
        return;
      }
      const elapsed = performance.now() - started;
      const pulse = 0.5 + Math.sin(elapsed * 0.014) * 0.5;
      const remaining = Number(root.metadata?.remaining ?? 0);
      const urgency = remaining <= 0 ? 1 : Math.max(0, Math.min(1, 1 - remaining / (isCharge ? 1.1 : 2)));
      discMat.alpha = 0.14 + pulse * 0.12 + urgency * 0.12;
      ringMat.alpha = 0.55 + pulse * 0.35;
      ring.scaling.setAll(1 + pulse * 0.04 + urgency * 0.08);
    });
  }
  return root;
}

function buildTotemModel(root: TransformNode, id: string, totemType: string) {
  // Shared wooden totem body
  const wood = new Color3(0.34, 0.2, 0.1);
  const darkWood = new Color3(0.18, 0.1, 0.05);
  const baseDisc = MeshBuilder.CreateCylinder(`${id}-base`, { diameterTop: 0.42, diameterBottom: 0.5, height: 0.06, tessellation: 12 }, scene);
  baseDisc.parent = root; baseDisc.position.y = 0.03;
  baseDisc.material = mat(`${id}-base-mat`, darkWood);
  const trunk = MeshBuilder.CreateCylinder(`${id}-trunk`, { diameterTop: 0.16, diameterBottom: 0.22, height: 0.6, tessellation: 6 }, scene);
  trunk.parent = root; trunk.position.y = 0.36;
  trunk.material = mat(`${id}-trunk-mat`, wood);
  // Wrapping cord
  const cord = MeshBuilder.CreateCylinder(`${id}-cord`, { diameterTop: 0.19, diameterBottom: 0.19, height: 0.08, tessellation: 8 }, scene);
  cord.parent = root; cord.position.y = 0.18;
  cord.material = mat(`${id}-cord-mat`, new Color3(0.9, 0.84, 0.55));
  // Carved skull on top
  const skullColor = new Color3(0.92, 0.86, 0.72);
  const skull = box(`${id}-skull`, { width: 0.2, height: 0.16, depth: 0.18 }, skullColor);
  skull.parent = root; skull.position.y = 0.74;
  const eyeL = box(`${id}-skull-eye-l`, { width: 0.05, height: 0.05, depth: 0.04 }, new Color3(0.05, 0.05, 0.06));
  eyeL.parent = root; eyeL.position.set(-0.04, 0.76, -0.085);
  const eyeR = box(`${id}-skull-eye-r`, { width: 0.05, height: 0.05, depth: 0.04 }, new Color3(0.05, 0.05, 0.06));
  eyeR.parent = root; eyeR.position.set(0.04, 0.76, -0.085);
  // Fetish feathers on the side
  for (let i = 0; i < 2; i++) {
    const feather = box(`${id}-feather-${i}`, { width: 0.05, height: 0.32, depth: 0.022 }, new Color3(0.92, 0.62, 0.18));
    feather.parent = root;
    feather.position.set(-0.1 + i * 0.2, 0.62, 0.04);
    feather.rotation.x = 0.8;
  }
  // Floating elemental orb above the skull + ground aura
  const aura = MeshBuilder.CreateCylinder(`${id}-aura`, { diameter: 0.95, height: 0.02, tessellation: 48 }, scene);
  aura.parent = root; aura.position.y = 0.04;
  let auraColor: Color3;
  let orbColor: Color3;
  let orbEmissive: Color3;
  if (totemType === "healing") {
    auraColor = new Color3(0.32, 0.78, 0.88);
    orbColor = new Color3(0.55, 0.95, 1);
    orbEmissive = new Color3(0.22, 0.62, 0.78);
  } else if (totemType === "searing") {
    auraColor = new Color3(1, 0.45, 0.1);
    orbColor = new Color3(1, 0.75, 0.18);
    orbEmissive = new Color3(0.85, 0.32, 0.02);
  } else {
    // earthbind
    auraColor = new Color3(0.62, 0.42, 0.22);
    orbColor = new Color3(0.85, 0.62, 0.28);
    orbEmissive = new Color3(0.45, 0.28, 0.08);
  }
  aura.material = transparentMat(`${id}-aura-mat`, auraColor, 0.22);
  const orb = MeshBuilder.CreateSphere(`${id}-orb`, { diameter: 0.18, segments: 12 }, scene);
  orb.parent = root; orb.position.y = 0.96;
  const orbMat = mat(`${id}-orb-mat`, orbColor);
  orbMat.emissiveColor = orbEmissive;
  orb.material = orbMat;
  // Save references for animation
  root.metadata = { ...(root.metadata || {}), orb, aura };
}

function addContactShadow(parent: TransformNode, name: string, diameter: number, alpha = 0.16, flatten = 1) {
  const shadow = MeshBuilder.CreateCylinder(name, { diameter, height: 0.018, tessellation: 28 }, scene);
  shadow.parent = parent;
  shadow.position.y = 0.018;
  shadow.scaling.z = flatten;
  shadow.material = transparentMat(`${name}-mat`, palette.shadow, alpha);
  shadow.isPickable = false;
  return shadow;
}

function renderMapObjects() {
  if (!state) return;
  const live = new Set((state.mapObjects || []).map((object) => object.id));
  for (const [id, node] of mapMeshes) {
    if (!live.has(id)) {
      node.dispose(false,true);
      mapMeshes.delete(id);
    }
  }
  for (const object of state.mapObjects || []) {
    if (object.type === "grove" || object.type === "glacier") continue;
    const signature = mapObjectSignature(object);
    const existing = mapMeshes.get(object.id);
    if (existing?.metadata?.signature === signature) continue;
    existing?.dispose(false,true);
    const node = createMapObject(object);
    node.position.x = object.x;
    node.position.z = object.z;
    node.metadata = { signature };
    mapMeshes.set(object.id, node);
    node.getChildMeshes().forEach((mesh) => {
      mesh.receiveShadows = false;
      if (mesh.material instanceof StandardMaterial && !mesh.name.endsWith("-shadow") &&
          !mesh.material.pluginManager?.getPlugin("BridgeCutout")) {
        new BridgeCutout(mesh.material, waveFighter, waveCutout);
      }
      const animated = mesh.name.endsWith("-crystal") || mesh.name.endsWith("-water") || mesh.name.endsWith("-rune");
      if (!animated) {
        mesh.freezeWorldMatrix();
        (mesh.material as StandardMaterial | null)?.freeze();
      }
    });
  }
}

function mapObjectSignature(object: MapObject) {
  return [object.type, object.x, object.z, object.radius, object.width, object.depth, object.variant, object.rotation, object.blocksSight].join(":");
}

function createMapObject(object: MapObject) {
  const root = new TransformNode(object.id, scene);
  root.rotation.y = object.type === "wall" ? 0 : object.rotation || 0;
  if (object.type === "wall") {
    const wallHeight = 2.15;
    const width = object.width || 1;
    const depth = object.depth || 1;
    const longAxis = width >= depth ? "x" : "z";
    const length = Math.max(width, depth);
    const thickness = Math.min(width, depth);
    addContactShadow(root, `${object.id}-shadow`, length * 1.15, 0.18, 0.72);
    const wall = box(`${object.id}-body`, { width, height: wallHeight, depth }, palette.stone);
    wall.parent = root;
    wall.position.y = wallHeight / 2;
    const cap = box(`${object.id}-cap`, { width: width + 0.22, height: 0.22, depth: depth + 0.22 }, palette.stoneLight);
    cap.parent = root;
    cap.position.y = wallHeight + 0.11;
    const band = box(`${object.id}-band`, { width: width + 0.06, height: 0.18, depth: depth + 0.06 }, palette.stone.scale(0.62));
    band.parent = root;
    band.position.y = wallHeight * 0.55;
    const merlonCount = Math.max(3, Math.floor(length / 1.2));
    const merlonStep = length / merlonCount;
    for (const edge of [-1, 1]) {
      for (let i = 0; i < merlonCount; i++) {
        if ((i + edge) % 3 === 1) continue;
        const offset = -length / 2 + merlonStep * (i + 0.5);
        const merlon = box(`${object.id}-merlon-${edge}-${i}`, longAxis === "x"
          ? { width: merlonStep * 0.56, height: 0.34 + (i % 2) * 0.12, depth: Math.min(0.34, thickness * 0.36) }
          : { width: Math.min(0.34, thickness * 0.36), height: 0.34 + (i % 2) * 0.12, depth: merlonStep * 0.56 }, palette.stoneLight.scale(0.88 + (i % 2) * 0.08));
        merlon.parent = root;
        merlon.position.y = wallHeight + 0.25;
        if (longAxis === "x") {
          merlon.position.x = offset;
          merlon.position.z = edge * (thickness / 2 - 0.08);
        } else {
          merlon.position.x = edge * (thickness / 2 - 0.08);
          merlon.position.z = offset;
        }
      }
    }
    const blockRows = 3;
    const blocksPerRow = Math.max(3, Math.floor(length / 1.45));
    const blockStep = length / blocksPerRow;
    for (const face of [-1, 1]) {
      for (let row = 0; row < blockRows; row++) {
        for (let i = 0; i < blocksPerRow; i++) {
          if ((i + row) % 3 === 1) continue;
          const offset = -length / 2 + blockStep * (i + 0.5) + (row % 2 ? blockStep * 0.18 : -blockStep * 0.08);
          const block = box(`${object.id}-face-stone-${face}-${row}-${i}`, longAxis === "x"
            ? { width: blockStep * 0.52, height: 0.09, depth: 0.08 }
            : { width: 0.08, height: 0.09, depth: blockStep * 0.52 }, palette.stoneLight.scale(row % 2 ? 0.82 : 0.72));
          block.parent = root;
          block.position.y = wallHeight * (0.23 + row * 0.2);
          if (longAxis === "x") {
            block.position.x = offset;
            block.position.z = face * (thickness / 2 + 0.045);
          } else {
            block.position.x = face * (thickness / 2 + 0.045);
            block.position.z = offset;
          }
        }
      }
    }
    for (const side of [-1, 1]) {
      const tower = box(`${object.id}-end-tower-${side}`, longAxis === "x"
        ? { width: 0.62, height: wallHeight + 0.22, depth: thickness + 0.3 }
        : { width: thickness + 0.3, height: wallHeight + 0.22, depth: 0.62 }, palette.stone.scale(1.04));
      tower.parent = root;
      tower.position.y = (wallHeight + 0.22) / 2;
      if (longAxis === "x") tower.position.x = side * length / 2;
      else tower.position.z = side * length / 2;
      const towerCap = box(`${object.id}-end-cap-${side}`, longAxis === "x"
        ? { width: 0.78, height: 0.16, depth: thickness + 0.44 }
        : { width: thickness + 0.44, height: 0.16, depth: 0.78 }, palette.stoneLight);
      towerCap.parent = root;
      towerCap.position.y = wallHeight + 0.5;
      if (longAxis === "x") towerCap.position.x = side * length / 2;
      else towerCap.position.z = side * length / 2;
    }
    const layerCount = 4;
    for (let i = 1; i <= layerCount; i++) {
      const layer = box(`${object.id}-stone-layer-${i}`, longAxis === "x"
        ? { width: length + 0.08, height: 0.055, depth: thickness + 0.08 }
        : { width: thickness + 0.08, height: 0.055, depth: length + 0.08 }, palette.stone.scale(i % 2 ? 0.78 : 0.9));
      layer.parent = root;
      layer.position.y = i * wallHeight / (layerCount + 1);
    }
  } else if (object.type === "tree") {
    const variant = (object.variant || 0) % 8;
    tree(root,variant,lowSpecMode);
    groundedShadows(root);
    root.scaling.setAll(object.radius || 1);
  } else if (object.type === "bush") {
    const variant = object.variant || 0;
    const radius = object.radius || 0.7;
    addContactShadow(root, `${object.id}-shadow`, radius * 1.9, 0.12);
    const bushColor = variant === 1 ? palette.leaf.scale(1.1) : variant === 2 ? palette.leafGold : palette.leafDark.scale(1.18);
    for (let i = 0; i < 3; i++) {
      const bush = MeshBuilder.CreateSphere(`${object.id}-bush-${i}`, { diameter: radius * (1.0 + i * 0.18), segments: 6 }, scene);
      bush.parent = root;
      bush.position.set((i - 1) * radius * 0.38, 0.38 + i * 0.08, i % 2 ? radius * 0.18 : -radius * 0.12);
      bush.scaling.y = 0.72;
      bush.material = mat(`${object.id}-bush-${i}-mat`, bushColor.scale(0.9 + i * 0.08));
    }
    const berries = variant === 2 ? MeshBuilder.CreateSphere(`${object.id}-berries`, { diameter: 0.16, segments: 5 }, scene) : null;
    if (berries) {
      berries.parent = root;
      berries.position.set(0.25, 0.7, 0.1);
      berries.material = mat(`${object.id}-berries-mat`, new Color3(0.85, 0.2, 0.25));
    }
  } else if (object.type === "crystal") {
    addContactShadow(root, `${object.id}-shadow`, 1.8, 0.14);
    const crystal = MeshBuilder.CreateCylinder(`${object.id}-crystal`, { diameterTop: 0.18, diameterBottom: 1.15, height: 2.65, tessellation: 5 }, scene);
    crystal.parent = root;
    crystal.position.y = 1.32;
    crystal.rotation.y = Math.PI / 5;
    const material = mat(`${object.id}-crystal-mat`, new Color3(0.3, 0.92, 1));
    material.emissiveColor = new Color3(0.08, 0.38, 0.48);
    crystal.material = material;
  } else if (object.type === "tube") {
    const variant = object.variant || 0;
    const radius = object.radius || 0.85;
    addContactShadow(root, `${object.id}-shadow`, radius * 2.0, 0.16);
    const tube = MeshBuilder.CreateCylinder(`${object.id}-tube`, { diameter: radius * 1.55, height: 2.4 + variant * 0.25, tessellation: 16 }, scene);
    tube.parent = root;
    tube.position.y = (2.4 + variant * 0.25) / 2;
    tube.material = mat(`${object.id}-tube-mat`, variant === 1 ? new Color3(0.38, 0.42, 0.46) : variant === 2 ? new Color3(0.28, 0.46, 0.5) : new Color3(0.44, 0.45, 0.48));
    const rimColor = new Color3(0.18, 0.2, 0.23);
    for (const y of [0.14, 2.26 + variant * 0.25]) {
      const rim = MeshBuilder.CreateTorus(`${object.id}-tube-rim-${y}`, { diameter: radius * 1.56, thickness: 0.16, tessellation: 16 }, scene);
      rim.parent = root;
      rim.position.y = y;
      rim.material = mat(`${object.id}-tube-rim-${y}-mat`, rimColor);
    }
  } else if (object.type === "well") {
    addContactShadow(root, `${object.id}-shadow`, 2.8, 0.18);
    const well = MeshBuilder.CreateCylinder(`${object.id}-well`, { diameter: 2.45, height: 1.0, tessellation: 18 }, scene);
    well.parent = root;
    well.position.y = 0.5;
    well.material = mat(`${object.id}-well-mat`, new Color3(0.48, 0.5, 0.55));
    const water = MeshBuilder.CreateCylinder(`${object.id}-water`, { diameter: 1.85, height: 0.04, tessellation: 18 }, scene);
    water.parent = root;
    water.position.y = 1.03;
    water.material = transparentMat(`${object.id}-water-mat`, new Color3(0.22, 0.62, 1), 0.58);
  } else if (object.type === "rock") {
    rock(root, object.variant || 0, object.radius || 0.8, lowSpecMode);
  } else if (object.type === "ruin") {
    const radius = object.radius || 1.5;
    addContactShadow(root, `${object.id}-shadow`, radius * 2.25, 0.17, 0.8);
    const base = box(`${object.id}-base`, { width: radius * 1.8, height: 0.28, depth: radius * 1.2 }, palette.stone.scale(0.86));
    base.parent = root; base.position.y = 0.14;
    const slab = box(`${object.id}-slab`, { width: radius * 1.25, height: 1.15, depth: 0.32 }, palette.stone);
    slab.parent = root; slab.position.set(-radius * 0.22, 0.78, 0); slab.rotation.z = 0.12;
    const broken = box(`${object.id}-broken`, { width: radius * 0.58, height: 0.72, depth: 0.3 }, palette.stoneLight.scale(0.9));
    broken.parent = root; broken.position.set(radius * 0.58, 0.5, radius * 0.16); broken.rotation.z = -0.22;
    const rune = MeshBuilder.CreateCylinder(`${object.id}-rune`, { diameter: radius * 0.55, height: 0.035, tessellation: 6 }, scene);
    rune.parent = root; rune.position.set(-radius * 0.22, 1.38, -0.18); rune.rotation.x = Math.PI / 2; rune.material = transparentMat(`${object.id}-rune-mat`, palette.magic, 0.46);
  } else {
    addContactShadow(root, `${object.id}-shadow`, (object.radius || 1) * 1.8, 0.15);
    const pillar = MeshBuilder.CreateCylinder(`${object.id}-pillar`, { diameter: (object.radius || 1) * 1.35, height: 2.9, tessellation: 10 }, scene);
    pillar.parent = root;
    pillar.position.y = 1.45;
    pillar.material = mat(`${object.id}-pillar-mat`, new Color3(0.58, 0.57, 0.52));
  }
  return root;
}

function meTargetKind(id: string): "enemy" | "ally" | "none" {
  const me = state?.players[state.you];
  if (!me) return "none";
  if (me.targetId === id) return "enemy";
  if (me.allyTargetId === id) return "ally";
  return "none";
}

function updateSelectionRing(node: TransformNode, kind: "self" | "enemy" | "ally" | "none") {
  paintFooting(node,kind);
  if (node.metadata.hitRadius) return;
  let arrow = node.metadata?.targetArrow as TransformNode | undefined;
  if (arrow?.isDisposed()) arrow = undefined;
  if (kind !== "enemy" && kind !== "ally") {
    arrow?.getChildMeshes().forEach((mesh) => mesh.dispose(false, true));
    arrow?.dispose();
    node.metadata.targetArrow = undefined;
    return;
  }
  if (!arrow) {
    arrow = new TransformNode(`${node.name}-target-arrow`, scene);
    arrow.parent = node;
    arrow.metadata = { baseY: node.metadata.size ? node.metadata.size*2.15+.72 : 2.8 };
    const blue = new Color3(.64,.36,.065);
    const yellow = new Color3(1, 0.84, 0.05);
    const blueMat = mat(`${node.name}-target-arrow-blue-mat`, blue);
    blueMat.emissiveColor = blue.scale(0.9);
    const yellowMat = mat(`${node.name}-target-arrow-yellow-mat`, yellow);
    yellowMat.emissiveColor = yellow;
    const shaft = MeshBuilder.CreateCylinder(`${node.name}-target-arrow-shaft`, { diameter: 0.22, height: 0.72, tessellation: 8 }, scene);
    shaft.parent = arrow; shaft.position.y = 0.42; shaft.material = blueMat; shaft.isPickable = false;
    const head = MeshBuilder.CreateCylinder(`${node.name}-target-arrow-head`, { diameterTop: 0.62, diameterBottom: 0, height: 0.72, tessellation: 8 }, scene);
    head.parent = arrow; head.position.y = -0.2; head.material = yellowMat; head.isPickable = false;
    const band = MeshBuilder.CreateTorus(`${node.name}-target-arrow-band`, { diameter: 0.5, thickness: 0.1, tessellation: 16 }, scene);
    band.parent = arrow; band.position.y = 0.1; band.rotation.x = Math.PI / 2; band.material = blueMat; band.isPickable = false;
    node.metadata.targetArrow = arrow;
  }
  const pulse = Math.sin(performance.now() / 130);
  arrow.position.y = Number(arrow.metadata?.baseY || 2.55) + pulse * 0.16 + (node.metadata.warhorse?.isEnabled() ? 1 : 0);
  arrow.rotation.y += 0.075;
  arrow.scaling.setAll(.52 + pulse * 0.04);
}

function animateWorld() {
  const t = performance.now() / 1000;
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  const bases = state?.mode==="battleground" ? (state as unknown as PvpState).battleground?.bases : undefined;
  const poseBlend = Math.min(1, dt * 18);
  let playerIsMoving = false;
  for (const [id, node] of meshes) {
    if (!state?.heroes[id]) continue;
    const player = state.heroes[id];
    if (!node.isEnabled()) continue;
    const charging = !!player.charging && !player.dead;
    if (visuals.motion && (charging || player.leapTime!==undefined)) ribbons.charge(node);
    node.metadata.charging = charging;
    node.metadata.sprinting = !!player.sprinting;
    const moving = charging || Boolean(node.metadata?.moving);
    // The lake is at y=0. Use the rendered height so a jump, bridge or
    // drop into the water can cross the surface in between snapshots.
    const swimming = bases && !player.dead && !player.iceBlocked && !player.mounted
      ? smooth((-node.position.y-.8)/.35) : 0;
    node.metadata.swimming=swimming;
    if (id === state.you && moving && !swimming && !node.metadata.jump?.height && state.matchState === "running") playerIsMoving = true;
    const spinning = (spinVisuals.get(id) || 0) > performance.now();
    let action = actions.get(id);
    let progress = action ? (t * 1000 - action.start) / action.skill.ms : 1;
    if (action && (progress >= 1 || player.dead || charging || (player.stunRemaining && !player.iceBlocked))) {
      actions.delete(id);
      action = undefined;
    }
    // A slow frame can skip the entire contact pose. Show it once when
    // the weapon releases, without delaying the rest of the animation.
    if (
      action &&
      progress >= action.skill.contact &&
      (node.metadata.action !== action || node.metadata.actionProgress < action.skill.contact)
    ) {
      progress = action.skill.contact;
    }
    node.metadata.targetSize = action?.target ? meshes.get(action.target)?.metadata?.size ?? 1.2 : 1.2;
    node.metadata.actionProgress = progress;
    node.metadata.action = action;
    node.metadata.charged = action && !!state.abilities[action.id]?.castTime;
    const cast = player.casting;
    const windingUp = action && node.metadata.charged && progress < action.skill.contact;
    node.metadata.castId = cast?.abilityId ?? (windingUp ? action?.id : undefined);
    node.metadata.castProgress = cast
      ? Math.min(1, Math.max(0, 1 - (cast.remaining - (t * 1000 - snapshotReceivedAt) / 1000) / Math.max(.01, cast.duration)))
      : windingUp ? 1 : 0;
    const banner = cast?.abilityId==="suncrest_capture" ? bases?.find(b=>
      Math.hypot(player.position.x-b.x,player.position.z-b.z)<=5.01) : undefined;
    node.metadata.banner=banner;
    const aim = banner ?? meshes.get(action?.target ?? player.casting?.targetId ?? "")?.position ?? action?.point;
    const base = Number(node.metadata.visualFacing ?? player.facing) + Math.PI;
    node.rotation.y = base;
    if (!node.metadata.aiming && aim && Math.hypot(aim.x - node.position.x, aim.z - node.position.z) > .2) {
      const face = Math.atan2(aim.x - node.position.x, aim.z - node.position.z) + Math.PI;
      const weight = banner ? smooth(node.metadata.castProgress*25) : action
        ? smooth(progress / 0.18) * (1 - smooth((progress - 0.7) / 0.3))
        : smooth(node.metadata.castProgress * 5);
      node.rotation.y = lerpAngle(base, face, weight);
    }
    if (action?.skill.motion === "spin") {
      const turns = action.id === "paladin_divine_storm" ? 1 : 5;
      node.rotation.y += Math.PI * 2 * turns * progress;
    }
    const autoSwing = action ? Math.max(0, 1 - progress) : 0;
    const moveBlend =
      Number(node.metadata?.moveBlend || 0) +
      ((moving ? 1 : 0) - Number(node.metadata?.moveBlend || 0)) * Math.min(1, dt * 12);
    const previousPhase = Number(node.metadata?.gaitPhase || 0);
    const gaitPhase = previousPhase + dt * (charging ? 19 : 3.5 + moveBlend * (player.sprinting && !player.mounted ? 9.5 : 6.5));
    if (player.mounted && id === state.you && playerIsMoving) {
      const hoof = hoofBeat(gaitPhase);
      if (hoof !== hoofBeat(previousPhase)) {
        noise(.055, .029, hoof < 2 ? 540 : 750);
        gliss(165 + Math.random() * 18, 54, .09, "triangle", hoof % 2 ? .021 : .032);
      }
    }
    node.metadata.moveBlend = moveBlend;
    node.metadata.gaitPhase = gaitPhase;
    if (node.metadata.beastRig) animateBeast(node, t, gaitPhase, moveBlend, autoSwing);
    else {
      poseHero(node, t, gaitPhase, moveBlend, spinning, false);
      const rig=node.metadata.rig;
      if (rig && !player.dead && !player.iceBlocked && !spinning) {
        const ease = 1 - Math.exp(-dt * 17);
        const lean = node.metadata.lean = lerpValue(node.metadata.lean ?? 0, node.metadata.lookSide, ease);
        const hold = Math.abs(lean);
        rig.chest.rotation.y += lean * .36;
        rig.chest.rotation.z += lean * .085;
        rig.chest.rotation.x -= hold * .055;
        rig.neck.rotation.y += lean * .49;
        if (id === state.you) rig.neck.rotation.x -= hold * Math.max(-.17,Math.min(.18,(camera.beta-1.08)*.4));
      }
    }
    const focus = techniques[node.metadata.castId];
    if (banner || cast?.abilityId==="emberfall_warhorse") {
      ribbons.gather(node,Color3.FromHexString(!banner?"#ffbf57":player.team==="blue"?"#4ad2ff":"#ff663d"));
    } else if (focus && node.metadata.rig && player.classId !== "hunter") {
      ribbons.gather(node, Color3.FromHexString(focus.tint));
    }
    if(swimming>.15) ribbons.wake(node,t,moveBlend,swimming);
    if (action && visuals.motion) ribbons.trail(node, action, progress);
    const shield = cachedChild(node, "activeShield", (mesh) => mesh.name.endsWith("-active-shield"));
    if (shield) {
      const pulse = 1 + Math.sin(t * 8) * 0.045;
      shield.scaling.setAll(pulse);
    }
    const blessing = cachedChild(node, "blessingHalo", (mesh) => mesh.name.endsWith("-blessing-might-halo"));
    if (blessing) {
      blessing.rotation.z += dt * 1.15;
      const material = blessing.material as StandardMaterial;
      material.emissiveColor = new Color3(1, 0.62, 0.08).scale(0.72 + Math.sin(t * 4.5) * 0.24);
    }
    const blessingRune = cachedChild(node, "blessingRune", (mesh) => mesh.name.endsWith("-blessing-might-rune"));
    if (blessingRune) {
      blessingRune.rotation.z -= dt * 0.65;
      const material = blessingRune.material as StandardMaterial;
      material.alpha = 0.34 + Math.sin(t * 3.1) * 0.12;
    }
    const blessingAura = cachedChild(node, "blessingAura", (mesh) => mesh.name.endsWith("-blessing-might-aura"));
    if (blessingAura) {
      const material = blessingAura.material as StandardMaterial;
      const pulse = 0.5 + Math.sin(t * 4.8) * 0.5;
      material.alpha = 0.1 + pulse * 0.12;
      blessingAura.scaling.setAll(0.92 + pulse * 0.12);
    }
    for (const spark of cachedChildren(node, "blessingSparks", (mesh) => mesh.name.includes("-blessing-might-spark-"))) {
      const side = spark.name.includes("--1") ? -1 : 1;
      const phase = t * 2.6 + side * Math.PI;
      spark.position.x = Math.cos(phase) * 0.72;
      spark.position.z = Math.sin(phase) * 0.72;
      spark.position.y = 1.35 + Math.sin(t * 5.2) * 0.12;
    }
  }
  releaseTechniques(t*1000);
  for (const [id, node] of meshes) {
    const enemy = state?.enemies[id];
    if (!enemy || isChallenger(enemy)) continue;
    const body = cachedChild(node, "body", (mesh) => mesh.name.endsWith("-body"));
    const head = cachedChild(node, "head", (mesh) => mesh.name.endsWith("-head"));
    const leftFist = cachedChild(node, "leftFist", (mesh) => mesh.name.endsWith("-left-fist") || mesh.name.endsWith("-left-claw"));
    const rightFist = cachedChild(node, "rightFist", (mesh) => mesh.name.endsWith("-right-fist") || mesh.name.endsWith("-right-claw"));
    const stunned = (enemy.stunRemaining ?? 0) > 0;
    const speedBob = stunned ? 0 : enemy.casting ? 2 : enemy.alerted ? 8.5 : 3.5;
    const windup=enemy.casting ? Math.sin(Math.PI*.5*enemy.casting.progress) : 0;
    const slam=stunned ? 0 : Math.max(0,((autoSwings.get(id)||0)-t*1000)/360);
    // Swing the whole model so even single-mesh raid enemies visibly attack.
    const progress = (t*1000 - node.metadata.autoStrike) / 420;
    const strike = !stunned && progress >= 0 && progress < 1 ? Math.sin(Math.PI * Math.sqrt(progress)) : 0;
    node.rotation.x=lerpValue(node.rotation.x,stunned ? .24 : windup*.19-slam*.29-strike*.33,poseBlend);
    node.rotation.z = strike * (node.metadata.strikeSide || 0) * .14;
    const wings=node.metadata.wings as Mesh[]|undefined;
    if (wings) {
      const lift = enemy.airborne ?? 0;
      const beat = t * 5.85;
      const flap = .62*Math.sin(beat) + .13*Math.sin(beat*2.);
      const fold = .18 + (stunned ? 0 : .35*Math.sin(t*4.5)) + windup*.4;
      wings.forEach((w,i) => {
        w.rotation.z=(i?1:-1)*lerpValue(fold,flap+.09,lift);
        w.rotation.y=(i?1:-1)*lift*.21*Math.cos(beat);
      });
      if (enemy.type === "storm_drake") {
        const altitude = lerpValue(node.position.y, lift * (5.1 - .32*Math.cos(beat)), Math.min(1,dt*22));
        node.position.y = altitude < .01 ? 0 : altitude;
        node.rotation.x -= lift*.05*Math.cos(beat)*poseBlend;
        // The airborne model keeps its selection circle on the floor.
        const ring = node.metadata.footingMesh as Mesh;
        ring.rotation.x = -node.rotation.x;
        const h = .045 - node.position.y;
        ring.position.set(0,h*Math.cos(node.rotation.x),-h*Math.sin(node.rotation.x));
      }
    }
    const bob = stunned ? 0 : Math.abs(Math.sin(t * speedBob + id.length)) * (enemy.alerted ? 0.13 : 0.055);
    if (body) {
      body.position.y = Number(body.metadata?.baseY || body.position.y) + bob;
      body.rotation.z = Math.sin(t * speedBob + id.length) * (enemy.alerted ? 0.08 : 0.03);
    }
    if (head) head.position.y = Number(head.metadata?.baseY || head.position.y) + bob * 0.8;
    if (leftFist) leftFist.rotation.x = Math.sin(t * speedBob) * 0.55 + strike * .6;
    if (rightFist) rightFist.rotation.x = -Math.sin(t * speedBob) * 0.55 - strike * 1.3;
    if (enemy.type === "archer" && node.metadata?.archerBow) {
      const bowData = node.metadata.archerBow as { bowRig: TransformNode; bowString: any; bowStringPoints: Vector3[]; heldArrow: Mesh; size: number };
      const shotRemaining = Math.max(0, (autoSwings.get(id) || 0) - performance.now()) / 520;
      const pull = shotRemaining > 0 ? Math.min(1, shotRemaining * 1.7) : 0.18 + Math.sin(t * 2.2 + id.length) * 0.06;
      bowData.bowRig.rotation.x = -0.12 + pull * 0.22;
      bowData.bowRig.rotation.y = Math.sin(t * 1.7 + id.length) * 0.04;
      bowData.bowRig.position.y = bowData.size * 0.82 + bob * 0.55;
      bowData.bowStringPoints[1].z = bowData.size * (0.16 + pull * 0.56);
      MeshBuilder.CreateLines(bowData.bowString.name, {
        points: bowData.bowStringPoints,
        instance: bowData.bowString,
      });
      bowData.heldArrow.position.z = -bowData.size * (0.68 - pull * 0.52);
      bowData.heldArrow.isVisible = shotRemaining === 0 || shotRemaining > 0.42;
      const marker = cachedChild(node, "archerMarker", (mesh) => mesh.name.endsWith("-archer-marker"));
      if (marker) {
        const pulse = 1 + Math.sin(t * 4.2 + id.length) * 0.08;
        marker.scaling.setAll(pulse);
        (marker.material as StandardMaterial).alpha = 0.32 + (enemy.alerted ? 0.2 : 0.06) + Math.sin(t * 4.2) * 0.06;
      }
    }
  }
  for (const [, node] of mapMeshes) {
    const crystal = cachedChild(node, "crystal", (mesh) => mesh.name.endsWith("-crystal"));
    if (crystal) {
      crystal.rotation.y += dt * 0.35;
      const material = crystal.material as StandardMaterial;
      material.emissiveColor = palette.magic.scale(0.28 + Math.sin(t * 2.2) * 0.08);
    }
    const water = cachedChild(node, "water", (mesh) => mesh.name.endsWith("-water"));
    if (water) {
      water.rotation.y += dt * 0.18;
      const material = water.material as StandardMaterial;
      material.alpha = 0.48 + Math.sin(t * 1.7) * 0.08;
    }
    const rune = cachedChild(node, "rune", (mesh) => mesh.name.endsWith("-rune"));
    if (rune) {
      const material = rune.material as StandardMaterial;
      material.alpha = 0.32 + Math.sin(t * 2.4) * 0.12;
    }
  }
  playAmbientFoley(playerIsMoving);
  for (const [, node] of groundEffectMeshes) {
    const orb = node.metadata?.orb as Mesh | undefined;
    const aura = node.metadata?.aura as Mesh | undefined;
    if (orb) {
      const phase = t * 2.2 + node.position.x * 0.6 + node.position.z * 0.4;
      orb.position.y = 0.96 + Math.sin(phase) * 0.08;
      const orbMat = orb.material as StandardMaterial;
      if (orbMat?.emissiveColor) {
        const base = orbMat.diffuseColor;
        orbMat.emissiveColor = base.scale(0.55 + (Math.sin(phase * 1.4) * 0.5 + 0.5) * 0.55);
      }
    }
    if (aura) {
      const mat = aura.material as StandardMaterial;
      if (mat) {
        const base = (node.metadata?.auraBaseAlpha as number) ?? 0.22;
        mat.alpha = base + Math.sin(t * 1.8 + node.position.z) * 0.08;
      }
    }
    const consecration = node.metadata?.consecration as { discMat: StandardMaterial; coreMat: StandardMaterial; rimMat: StandardMaterial; cracks: Mesh[] } | undefined;
    if (consecration) {
      const pulse = 0.5 + Math.sin(t * 6.2 + node.position.x) * 0.5;
      consecration.discMat.alpha = 0.26 + pulse * 0.14;
      consecration.coreMat.alpha = 0.18 + pulse * 0.16;
      consecration.rimMat.alpha = 0.42 + pulse * 0.18;
      consecration.cracks.forEach((crack, index) => {
        const material = crack.material as StandardMaterial;
        material.alpha = 0.48 + Math.sin(t * 7.5 + index) * 0.22;
        material.emissiveColor = new Color3(1, 0.18, 0.02).scale(0.75 + pulse * 0.45);
      });
    }
  }
}

function waveRelic(p: PlayerState) {
  return isRaidMode || isPvpMode ? undefined : p.relic;
}

function createPlayer(p: PlayerState, hostile = false) {
  const root = new TransformNode(p.id, scene);
  const relic = waveRelic(p);
  root.metadata = { entityId: p.id, classId: p.classId, armorSet: p.armorSet ?? "default", combatRole: p.combatRole, form: p.form || null, relic, hostile, modelSource: "shared-class-model" };
  if (p.classId === "druid" && p.form) createDruidFormModel(root, p.id, p.form);
  else createHero(root, p.classId || "warrior", relic, p.armorSet);
  if (!p.id.startsWith("preview-")) makeFooting(root, p.form === "bear" ? 1.12 : p.form ? .95 : .82);
  meshes.set(p.id, root);
  markEntityMeshes(root, p.id);
  rememberCoverMeshes(root);
  if (!root.name.startsWith("preview-")) lighting.track(root);
  return root;
}

function markEntityMeshes(root: TransformNode, entityId: string) {
  root.metadata = { ...(root.metadata || {}), entityId };
  root.getChildMeshes().forEach((mesh) => {
    mesh.metadata = { ...(mesh.metadata || {}), entityId };
  });
}

function createEnemy(e: EnemyState) {
  const root = new TransformNode(e.id, scene);
  const size = isRaidMode
    ? !inSpire ? e.modelSize ?? moltenSize(e.type, !!e.boss, !!e.elite)
      : e.boss ? (e.type === "spire_stag" ? 3.6 : 2.4) : e.elite ? 1.4 : 1.15
    : e.boss ? 2.4 : (e.elite ? 1.18 : 1) * (["brute","warden"].includes(e.type) ? 1.42 : ["runner","goblin"].includes(e.type) ? .98 : 1.15);
  root.metadata = { entityId: e.id, size };
  if (isRaidMode) {
    if (inSpire) sculptSpireEnemy(root, e.type, size, !!e.elite);
    else {
      const body = (inNaxx ? sculptNaxxEnemy : sculptRaidEnemy)(root, e.type, size, !!e.elite);
      // The sculpts are normalized to one unit of height. A
      // hound's silhouette is much lower than a caster's at the same size.
      root.metadata.modelHeight = body.scaling.y + body.position.y;
    }
    if (e.boss && !e.distant && !matchMedia("(prefers-reduced-motion: reduce)").matches) raidArrival(root, e.type, size, lowSpecMode);
  } else sculptEnemy(root, e.type, size, !!e.elite);
  const hitRadius = isRaidMode && !inSpire ? e.hitRadius : undefined;
  makeFooting(root, hitRadius ?? size * .86, hitRadius != null);
  meshes.set(e.id, root);
  markEntityMeshes(root, e.id);
  rememberCoverMeshes(root);
  if (!root.name.startsWith("preview-")) lighting.track(root);
  return root;
}

function rememberCoverMeshes(root: TransformNode) {
  root.metadata ||= {};
  root.metadata.coverMeshes = (root.getChildMeshes() as Mesh[]).filter((mesh) => {
    const alpha = (mesh.material as StandardMaterial | null)?.alpha ?? 1;
    return alpha >= 0.95 && !/(?:ring|shadow|marker|aura|glow)$/.test(mesh.name);
  });
}

function updateOverheadUi() {
  if (!state) return arcHud.hide();
  resetNameplates();
  const me = state.players[state.you];
  const hero = meshes.get(state.you);
  if (hero && me && !me.dead && !me.spectator) {
    // Reserve the local hero's projected body before stacking nearby health bars.
    const bottom = projectToScreen(hero.position);
    const top = projectToScreen(hero.position.add(new Vector3(0,playerNameHeight(me),0)));
    if (settings.arcHud && state.matchState === "running") {
      arcHud.show(me, bottom, top, arcTarget, me.casting ? castBarVisualProgress : null);
    }
    else arcHud.hide();
    bottom.y += me.form ? 28 : 15;
    placeNameplate(bottom,bottom.y-top.y+7);
  } else arcHud.hide();
  const isPvpOpponent = (player: PlayerState | undefined) => Boolean(isPvpMode && player && me && (player as any).team && (player as any).team !== (me as any).team);
  const mirrors=new Set<string>();
  for (const id of playerNameLabels.keys()) {
    if (!state.players[id]) removePlayerNameLabel(id);
  }
  for (const player of Object.values(state.players)) {
    if (player.spectator) {
      removePlayerNameLabel(player.id);
      continue;
    }
    if (state.matchState === "lobby") {
      removePlayerNameLabel(player.id);
      continue;
    }
    const node = meshes.get(player.id);
    if (!node) continue;
    if (state.mode === "battleground" && !node.isEnabled()) {
      removePlayerNameLabel(player.id);
      removeEnemyBar(player.id);
      continue;
    }
    const opponent = isPvpOpponent(player);
    const enemyTargeted = opponent && me?.targetId === player.id;
    if(opponent&&!player.dead){
      for(const pet of player.summons??[]){
        if(pet.kind!=="image")continue;
        const image=companionMeshes.get(pet.id);
        if(!image?.isEnabled())continue;
        mirrors.add(pet.id);
        const copy:EnemyState={id:pet.id,name:player.name,type:"image",position:pet.position,boss:false,hp:pet.hp,maxHealth:pet.maxHealth};
        // A missing mana bar would give the real mage away.
        updateActorHealthBar(copy,image,me?.targetId===pet.id,playerNameHeight(player),player);
      }
    }
    if ((opponent && (concealedFrom(player, state.you) || (state.mode==="battleground" && player.occluded))) ||
        (state.mode==="battleground" && Vector3.DistanceSquared(camera.position,node.position)>65*65)) {
      removePlayerNameLabel(player.id);
      removeEnemyBar(player.id);
      continue;
    }
    if (opponent && !player.dead) {
      removePlayerNameLabel(player.id);
      updateActorHealthBar(player, node, enemyTargeted, playerNameHeight(player), player);
      continue;
    }
    if (opponent) removeEnemyBar(player.id);
    // Keep urgent names legible when both teams pile into the flag room.
    const carrying = player.activeEffects?.some(effect => effect.abilityId.startsWith("emberfall_flag_"));
    if (mobileGraphics && state.mode === "battleground" && !me?.spectator && !allyNames.checked && !allyMeters.checked &&
        player.id !== state.you && player.id !== me?.allyTargetId && !player.feared && !carrying &&
        (player.dead || player.hp > player.maxHealth * .35)) {
      removePlayerNameLabel(player.id);
      continue;
    }
    const element = playerNameLabels.get(player.id) || createPlayerNameLabel(player);
    const allyTargeted = state.players[state.you]?.allyTargetId === player.id;
    const playerName = mobileGraphics && state.mode === "battleground" && player.isBot ? player.name.replace(/^Bot · /, "") : player.name;
    const displayName = allyTargeted ? `◆ ${playerName}` : playerName;
    const name = element.firstChild!;
    if (name.nodeValue !== displayName) name.nodeValue = displayName;
    element.classList.toggle("targetedAlly", allyTargeted);
    const barHeight = updateAllyHealthBar(element, player, me, isPvpMode);
    const screen = projectToScreen(node.position.add(new Vector3(0, magic.nameHeight(player,node,playerNameHeight(player)), 0)));
    // Keep a screen-space gap even when the camera is zoomed out. The druid's
    // snout and ears can reach beyond the projected centre of the model.
    // Reserve from the bottom edge like enemy health bars. This keeps the
    // label clear even when a turn lines up two fighters under the bridge.
    screen.y -= player.form ? 10 : 2;
    const afraid = player.feared && !player.dead && player.hp > 0;
    placeNameplate(screen, (afraid ? 72 : 26) + barHeight);
    if (afraid) fearSkull(player.id, screen, 23 + barHeight);
    element.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0) translate(-50%, -100%)`;
    element.style.display = screen.visible ? "block" : "none";
  }
  for (const id of enemyBars.keys()) {
    if (!mirrors.has(id) && !state.enemies[id] && !isPvpOpponent(state.players[id])) removeEnemyBar(id);
  }
  for (const enemy of Object.values(state.enemies)) {
    const targeted = state.players[state.you]?.targetId === enemy.id;
    if (isChallenger(enemy)) {
      const node = meshes.get(enemy.id);
      if (node?.isEnabled() && !enemy.dead) updateActorHealthBar(enemy, node, targeted, playerNameHeight(enemy), enemy);
      else removeEnemyBar(enemy.id);
      continue;
    }
    const damaged = enemy.hp < enemy.maxHealth;
    if (!damaged && !targeted && !enemy.linkedTo && !enemy.casting && !enemy.feared && !enemy.stunRemaining && !frostNovaRemaining(enemy) && !silenceRemaining(enemy)) {
      removeEnemyBar(enemy.id);
      continue;
    }
    const node = meshes.get(enemy.id);
    if (!node) continue;
    const height = node.metadata.modelHeight ? node.metadata.modelHeight + .42
      : node.metadata.size * (enemy.boss ? 1.94 : 1.7);
    updateActorHealthBar(enemy, node, targeted, height);
  }
}

function updateActorHealthBar(actor: EnemyState | PlayerState, node: TransformNode, targeted: boolean, height: number, owner?: PlayerState) {
    const element = enemyBars.get(actor.id) || createEnemyBar(actor, !!owner);
    const screen = projectToScreen(node.position.add(new Vector3(0, magic.nameHeight(actor,node,height), 0)));
    const afraid = actor.feared && actor.hp > 0;
    const compact = mobileGraphics && state?.mode === "battleground";
    // Reserve full labels for units a player is following or can interrupt.
    const meterOnly = compact && !combatLabels.checked && !targeted && !afraid && !actor.casting &&
      !actor.stunRemaining && !frostNovaRemaining(actor) && !silenceRemaining(actor) &&
      !actor.activeEffects?.some(effect => effect.abilityId.startsWith("emberfall_flag_"));
    element.classList.toggle("bgMeterOnly",meterOnly);
    const gap = meterOnly ? 12 : (actor.casting ? 43 : 32) + (owner ? 7 : 0);
    placeNameplate(screen, gap + (afraid ? 46 : 0));
    if (afraid) fearSkull(actor.id, screen, gap);
    if (screen.visible) element.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0) translate(-50%, -100%)`;
    element.style.display = screen.visible ? "block" : "none";
    const currentPercent = Math.max(0, actor.hp / actor.maxHealth) * 100;
    const fill = element.querySelector<HTMLElement>(".enemyHpFill")!;
    const loss = element.querySelector<HTMLElement>(".enemyHpLoss")!;
    const previousPercent = Number(element.dataset.hpPercent || "100");
    fill.style.width = `${currentPercent}%`;
    if (currentPercent < previousPercent) {
      loss.style.transition = "none";
      loss.style.width = `${previousPercent}%`;
      window.setTimeout(() => {
        loss.style.transition = "width 620ms cubic-bezier(0.22, 0.8, 0.22, 1)";
        loss.style.width = `${currentPercent}%`;
      }, 80);
    } else if (currentPercent > previousPercent || !loss.style.width) {
      loss.style.width = `${currentPercent}%`;
    }
    if (previousPercent !== currentPercent) element.dataset.hpPercent = `${currentPercent}`;
    element.classList.toggle("targetedEnemy", targeted);
    if (owner) showResource(element.querySelector<HTMLElement>(".enemyResource")!, owner);
    const label = element.querySelector<HTMLElement>(".enemyHpName")!;
    const elapsed = (performance.now() - snapshotReceivedAt) / 1000;
    const stun = "iceBlocked" in actor && actor.iceBlocked ? 0 : (actor.stunRemaining ?? 0) - elapsed;
    const frozen = frostNovaRemaining(actor) - elapsed;
    const silence = silenceRemaining(actor) - elapsed;
    element.classList.toggle("stunnedEnemy", stun > 0);
    element.classList.toggle("frozenEnemy", frozen > 0 && stun <= 0);
    const control = actor.activeEffects?.some(e=>e.abilityId==="druid_cyclone") ? "CYCLONE"
      : actor.activeEffects?.some(e=>e.abilityId==="mage_polymorph") ? "SHEEP"
      : actor.activeEffects?.some(e=>e.abilityId==="rogue_blind") ? "BLINDED" : actor.feared ? "FEARED" : "STUNNED";
    const actorName = compact ? actor.name.replace(/^Bot · /, "") : actor.name;
    const displayName = "shielded" in actor && actor.shielded ? "IMMUNE · Heartwood Ward"
      : "airborne" in actor && actor.airborne ? "AIRBORNE · Ranged only"
      : stun > 0 ? `${control} ${stun.toFixed(1)}s`
      : silence > 0 ? `SILENCED ${silence.toFixed(1)}s`
      : frozen > 0 ? `FROZEN ${frozen.toFixed(1)}s` : targeted && !node.metadata.hitRadius
      ? (compact || node.metadata.hostile ? "▼ " : "▼ TARGET: ") + actorName : actorName;
    if (label.textContent !== displayName) label.textContent = displayName;
    const casting = "casting" in actor ? actor.casting || null : null;
    element.classList.toggle("castingOnly", Boolean(!owner && casting && !targeted && currentPercent >= 100 && frozen <= 0 && stun <= 0));
    const cast = element.querySelector<HTMLElement>(".enemyCastBar")!;
    if (!casting && cast.style.display === "none") return;
    const visual = updateSmoothCastBar({
      container: cast,
      fill: element.querySelector<HTMLElement>(".enemyCastFill")!,
      label: element.querySelector<HTMLElement>(".enemyCastName")!,
      casting,
      snapshotReceivedAt,
      previousProgress: Number(cast.dataset.progress || 0),
      previousAbilityId: cast.dataset.abilityId || "",
      abilityName: casting ? casting.name || enemyAbilityNames[casting.abilityId] || state?.abilities[casting.abilityId]?.name || "Casting" : "",
      visibleDisplay: "block",
    });
    cast.dataset.progress = String(visual.progress);
    cast.dataset.abilityId = visual.abilityId;
}

function createEnemyBar(enemy: EnemyState | PlayerState, pvpPlayer: boolean) {
  const element = document.createElement("div");
  element.className = "enemyHpBar";
  element.dataset.testid = "enemy-hp-bar";
  element.dataset.enemyId = enemy.id;
  if ("type" in enemy && isChallenger(enemy) && enemy.classId) {
    element.dataset.classId = enemy.classId;
    element.style.setProperty("--portrait", `url("/art/${enemy.classId}.svg")`);
  }
  element.innerHTML = `<div class="enemyHpName"></div><div class="enemyCastBar" data-testid="enemy-cast-bar"><span class="enemyCastFill"></span><b class="enemyCastName"></b></div><div class="enemyHpTrack"><span class="enemyHpLoss"></span><span class="enemyHpFill"></span></div>`;
  if (pvpPlayer) {
    element.classList.add("pvpEnemyPlayer");
    element.insertAdjacentHTML("beforeend", '<div class="enemyResource" data-testid="enemy-resource-bar"></div>');
  }
  element.dataset.hpPercent = `${Math.max(0, enemy.hp / enemy.maxHealth) * 100}`;
  document.querySelector("#overhead")!.appendChild(element);
  enemyBars.set(enemy.id, element);
  return element;
}

function removeEnemyBar(id: string) {
  enemyBars.get(id)?.remove();
  enemyBars.delete(id);
}

function createPlayerNameLabel(player: PlayerState) {
  const element = document.createElement("div");
  element.className = `playerNameLabel${player.id === state?.you ? " self" : ""}`;
  element.dataset.testid = "player-name-label";
  element.dataset.playerId = player.id;
  element.append(document.createTextNode(player.name));
  document.querySelector("#overhead")!.appendChild(element);
  playerNameLabels.set(player.id, element);
  return element;
}

function removePlayerNameLabel(id: string) {
  playerNameLabels.get(id)?.remove();
  playerNameLabels.delete(id);
}

function playerNameHeight(player: PlayerState) {
  if (player.activeEffects?.some(e=>e.abilityId.startsWith("emberfall_flag_"))) return 4.28;
  if (player.activeEffects?.some(e=>e.abilityId==="emberfall_berserk")) return player.mounted ? 4.45 : 3.2;
  if (player.mounted) return 3.38;
  if (player.iceBlocked) return 3.65;
  if (player.classId === "druid" && player.form === "tree") return 3.18;
  if (player.classId === "druid" && (player.form === "bear" || player.form === "owl")) return 2.85;
  if (player.classId === "druid" && player.form === "cat") return 2.4;
  return player.classId === "rogue" || player.classId === "hunter" ? 2.14 : 2.33;
}

// Update the view and read layout once per frame, even when many health bars,
// casts and damage numbers share the same screen.
const screenSpace = { frame: -1, width: 0, height: 0, viewport: camera.viewport.toGlobal(1,1) };
const worldOrigin = Matrix.Identity();
function projectToScreen(position: Vector3) {
  if (screenSpace.frame !== scene.getFrameId()) {
    screenSpace.frame = scene.getFrameId();
    screenSpace.width = canvasSize.width;
    screenSpace.height = canvasSize.height;
    screenSpace.viewport = camera.viewport.toGlobal(screenSpace.width, screenSpace.height);
    scene.updateTransformMatrix();
  }
  const {x,y,z} = Vector3.Project(position, worldOrigin, scene.getTransformMatrix(), screenSpace.viewport);
  return {x,y,visible:z >= 0 && z <= 1 && x >= 0 && x <= screenSpace.width && y >= 0 && y <= screenSpace.height};
}

const waveBossBolts: Record<string, string> = {
  arcane: "mage_arcane_missiles", fire: "warlock_immolate", frost: "mage_frostbolt",
  lightning: "shaman_lightning_bolt", nature: "druid_wild_growth", shadow: "warlock_auto",
};

function playAutoAttackEffect(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) ?? companionMeshes.get(event.targetId) : null;
  if (!source || !target) return;
  const sourcePlayer = event.sourceId ? state?.heroes[event.sourceId] : null;
  const sourceEnemy = event.sourceId ? state?.enemies[event.sourceId] : null;
  if (sourceEnemy && !sourcePlayer) {
    source.metadata.autoStrike = performance.now();
    source.metadata.strikeSide = event.id % 2 ? 1 : -1;
    if (sourceEnemy.type === "archer") autoSwings.set(sourceEnemy.id, performance.now() + 520);
    // Use the shared sprite batch even for a whole pack attacking at once.
    if (event.kind === "arrow" || event.kind === "bolt") {
      const height = source.metadata.modelHeight ?? source.metadata.size * 1.6;
      const start = source.position.add(new Vector3(0, height * .64, 0));
      const bolt = sourceEnemy.boss && !isRaidMode ? waveBossBolts[event.school ?? ""] : undefined;
      const id = event.kind === "arrow" ? "hunter_auto" : bolt ?? (event.school === "fire" ? "warlock_immolate" : "warlock_auto");
      spells.flight(start, target, target.position, id, 265);
      if (event.kind === "arrow") looseArrow(event);
      else shadowPulse(.028);
    } else {
      spells.impact(target.position, techniques.warrior_auto, "enemy_auto", sourceEnemy.facing ?? 0);
      if (sourceEnemy.boss || sourceEnemy.type === "brute") beastSwipe("bear", .045);
      else beastSwipe("cat", .032);
    }
    return;
  }
  if (sourcePlayer?.classId === "warlock" || sourcePlayer?.classId === "mage" || sourcePlayer?.classId === "priest") {
    const holy=sourcePlayer.classId === "priest";
    spells.flight(weaponOrigin(source,0),target,target.position,holy?"priest_auto":sourcePlayer.classId==="warlock"?"warlock_auto":"mage_auto",220);
    gliss(holy ? 588 : 340,holy ? 880 : 688,.12,"sine",.028);
  } else if (sourcePlayer?.classId === "hunter") {
    spells.flight(weaponOrigin(source,0),target,target.position,"hunter_auto",180);
  } else {
    if (sourcePlayer?.classId === "warrior" || sourcePlayer?.classId === "deathknight") warriorClang(0.04);
    else if (sourcePlayer?.classId === "paladin") warriorClang(0.045);
    else if (sourcePlayer?.classId === "rogue") rogueSlice(0.04);
    else if (sourcePlayer?.classId === "druid") sourcePlayer.form === "bear" ? beastSwipe("bear", 0.05) : beastSwipe("cat", 0.04);
    else if (sourcePlayer?.classId === "shaman") { warriorClang(0.032); electricZap(0.018); }
  }
}

// Merge small hits from mobs per victim so an army cannot obscure the
// battlefield with overlapping critical text, flashes and camera shakes.
const groupedHits = new WeakMap<TransformNode, { amount: number; end: number; element: HTMLElement; portraits: HTMLElement[] }>();
const activeNumbers = new Set<{x: number; y: number; width: number}>();
function playImpactEffect(event: CombatEvent, healing: boolean) {
  const target = event.targetId ? meshes.get(event.targetId) ?? companionMeshes.get(event.targetId) : null;
  if (!target) return;
  if (!healing && event.abilityId === "deathknight_army_of_the_dead") {
    if (event.sourceId !== state?.you && event.targetId !== state?.you) return;
    const previous = groupedHits.get(target);
    if (previous && performance.now() < previous.end) {
      previous.amount += event.amount ?? 0;
      previous.element.textContent = String(Math.round(previous.amount));
      for (const number of previous.portraits) number.textContent = "−" + previous.element.textContent;
      return;
    }
    event = { ...event, critical: false };
  }
  const color = healing ? new Color3(1, 0.85, 0.25) : effectColor(event.abilityId || "", event.school || "");
  const critical = !healing && Boolean(event.critical);
  if (event.amount || event.mana) spawnFloatingNumber(target, event, healing);
  const tint = techniques[event.abilityId || ""]?.tint || color.toHexString();
  spells.flash(target.position,parseInt(tint.slice(1),16),critical,healing);
  if (critical || (event.amount || 0) >= 50) cameraImpact(critical ? 0.22 : 0.1, critical ? 260 : 180);
}

function playArcaneMissileTick(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) ?? companionMeshes.get(event.targetId) : null;
  if (!source || !target) return;
  spells.flight(weaponOrigin(source,0),target,target.position,"mage_arcane_missiles",260);
}

function spawnFloatingNumber(target: TransformNode, event: CombatEvent, healing: boolean) {
  const id = event.targetId!;
  const kind = numberKind(event, healing, state!.you);
  if (!kind) return;
  const amount = Math.max(1, Math.round(event.amount || 0));
  const portraits = portraitNumbers(id, kind, amount);
  const element = document.createElement("div");
  element.className = healing ? "floatingNumber healNumber" : `floatingNumber damageNumber${event.critical ? " critNumber" : ""}`;
  element.dataset.testid = healing ? "floating-heal" : "floating-damage";
  element.dataset.kind = kind;
  element.dataset.unit = id;
  element.textContent = (healing ? "+" : "") + amount;
  if (event.mana) element.textContent = (event.amount ? element.textContent + " HP  " : "") + "+" + Math.round(event.mana) + " Mana";
  document.querySelector("#overhead")!.appendChild(element);
  const started = performance.now();
  if (event.abilityId === "deathknight_army_of_the_dead") {
    groupedHits.set(target, { amount: event.amount ?? 0, end: started + 480, element, portraits });
    element.style.fontSize = "16px";
  }
  const actor = state!.heroes[id];
  const base = actor ? playerNameHeight(actor) : (target.metadata?.size || 1) * (state!.enemies[id]?.boss ? 1.94 : 1.7);
  const head = new Vector3(0, base, 0);
  // Reserve the name, health, resource and cast bars before the number rises.
  const friendly = actor && !state!.enemies[id] && (!isPvpMode || actor.team === state!.players[state!.you]?.team);
  const clearance = friendly ? 34 + (playerNameLabels.get(id)?.classList.contains("withAllyHealth") ? allyBarHeight : 0)
    : actor || isPvpMode ? 64 : 57;
  const lastPosition = target.position.clone();
  const position = { x: 0, y: 0, width: event.critical ? 68 : 40 };
  let shift: number | undefined;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / (event.critical ? 1220 : 1060);
    if (progress >= 1 || state?.matchState !== "running") {
      activeNumbers.delete(position);
      scene.onBeforeRenderObservable.remove(observer);
      element.remove();
      return;
    }
    if (!target.isDisposed() && !target.metadata?.fallen) lastPosition.copyFrom(target.position);
    const screen = projectToScreen(lastPosition.add(head));
    // Screen-space rise keeps the motion vertical at any camera angle and zoom.
    position.y = Math.max(16, screen.y - clearance - 80 * progress);
    if (screen.visible && shift === undefined) {
      // Assign a lane only once. Adjacent targets can overlap in projection.
      const crowded = [...activeNumbers].filter(n => Math.abs(n.y - position.y) < 27);
      shift = [0, -42, 42, -80, 80].find(dx => crowded.every(n =>
        Math.abs(n.x - screen.x - dx) > (n.width + position.width) / 2)) ?? 0;
      activeNumbers.add(position);
    }
    position.x = screen.x + (shift ?? 0);
    element.style.transform = `translate3d(${position.x}px, ${position.y}px, 0) translate(-50%, -50%)`;
    element.style.opacity = String(Math.min(1, (1 - progress) * 2.2));
    element.style.display = screen.visible ? "block" : "none";
  });
}

function playChargeEffect(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  if (!source) return;
  const casterId = event.sourceId && state?.heroes[event.sourceId] ? event.sourceId : null;
  const color = effectColor(event.abilityId || "", event.school || "");
  if(casterId && event.abilityId && techniques[event.abilityId]){
    spells.channel(source,event.abilityId,parseInt(techniques[event.abilityId].tint.slice(1),16),(event.castTime || .5)*1000);
    return;
  }
  const ring = MeshBuilder.CreateTorus(`charge-${event.id}`, { diameter: 1.3, thickness: 0.04 }, scene);
  ring.position = source.position.add(new Vector3(0, 0.08, 0));
  ring.rotation.x = Math.PI / 2;
  const material = mat(`charge-${event.id}-mat`, color);
  material.emissiveColor = color.scale(0.5);
  ring.material = material;
  spells.flash(source.position,parseInt(color.toHexString().slice(1),16),false,true);
  const started = performance.now();
  const duration = Math.max(250, (event.castTime || 0.5) * 1000);
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    ring.position.x = source.position.x;
    ring.position.z = source.position.z;
    ring.scaling.setAll(1 + progress * 0.7);
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1 || (casterId && state?.heroes[casterId]?.casting?.abilityId !== event.abilityId)) {
      scene.onBeforeRenderObservable.remove(observer);
      ring.dispose(false,true);
    }
  });
}

function cameraImpact(strength: number, duration: number) {
  if (lowSpecMode || !settings.shake) return;
  orbit.impact(strength, duration);
}

function arrow(from: Vector3, to: Vector3, color: Color3, duration: number) {
  const root = new TransformNode("arrow", scene);
  const shaft = MeshBuilder.CreateCylinder("arrow-shaft", { diameterTop: 0.045, diameterBottom: 0.06, height: 0.85, tessellation: 7 }, scene);
  shaft.parent = root;
  shaft.position.y = 0;
  shaft.rotation.x = Math.PI / 2;
  const tip = MeshBuilder.CreateCylinder("arrow-tip", { diameterTop: 0, diameterBottom: 0.14, height: 0.22, tessellation: 8 }, scene);
  tip.parent = root;
  tip.position.z = 0.52;
  tip.rotation.x = Math.PI / 2;
  const fletching1 = MeshBuilder.CreateBox("arrow-fletch-1", { width: 0.04, height: 0.22, depth: 0.01 }, scene);
  fletching1.parent = root;
  fletching1.position.set(0, 0.05, -0.42);
  const fletching2 = MeshBuilder.CreateBox("arrow-fletch-2", { width: 0.04, height: 0.01, depth: 0.22 }, scene);
  fletching2.parent = root;
  fletching2.position.set(0, -0.05, -0.42);
  const material = mat("arrow-mat", color);
  material.emissiveColor = color.scale(0.7);
  shaft.material = material;
  tip.material = material;
  const fletchMat = mat("arrow-fletch-mat", new Color3(0.85, 0.8, 0.65));
  fletching1.material = fletchMat;
  fletching2.material = fletchMat;
  const start = from.add(new Vector3(0, 1.15, 0));
  const end = to.add(new Vector3(0, 1.05, 0));
  const direction = end.subtract(start).normalize();
  root.position = start;
  root.rotation.y = Math.atan2(direction.x, direction.z);
  root.rotation.x = -Math.asin(Math.max(-1, Math.min(1, direction.y)));
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = Math.min(1, (performance.now() - started) / duration);
    root.position = Vector3.Lerp(start, end, p);
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
    }
  });
}

function expandingDisc(name: string, center: Vector3, radius: number, color: Color3, duration: number, alpha = 0.42) {
  const disc = MeshBuilder.CreateCylinder(name, { diameter: radius * 2, height: 0.035, tessellation: 64 }, scene);
  disc.position = center.add(new Vector3(0, 0.045, 0));
  const material = transparentMat(`${name}-mat`, color, alpha);
  material.emissiveColor = color.scale(0.55);
  disc.material = material;
  disc.scaling.setAll(0.08);
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    disc.scaling.setAll(0.08 + progress * 0.92);
    material.alpha = Math.max(0, alpha * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      disc.dispose(false,true);
    }
  });
}

function holyHammerStrike(center: Vector3, duration: number) {
  const root = new TransformNode("holy-hammer-strike", scene);
  const gold = new Color3(1, 0.78, 0.16);
  const steel = new Color3(0.95, 0.92, 0.74);
  const handle = box("holy-hammer-handle", { width: 0.16, height: 1.5, depth: 0.16 }, new Color3(0.32, 0.2, 0.08));
  handle.parent = root;
  const head = MeshBuilder.CreateCylinder("holy-hammer-head", { diameterTop: 0.72, diameterBottom: 0.54, height: 0.48, tessellation: 6 }, scene);
  head.parent = root;
  head.position.y = -0.52;
  head.rotation.y = Math.PI / 6;
  const headMat = mat("holy-hammer-head-mat", steel);
  headMat.emissiveColor = gold.scale(0.55);
  head.material = headMat;
  const glow = MeshBuilder.CreateSphere("holy-hammer-glow", { diameter: 1.25, segments: 14 }, scene);
  glow.parent = root;
  glow.position.y = -0.5;
  const glowMat = transparentMat("holy-hammer-glow-mat", gold, 0.28);
  glowMat.emissiveColor = gold;
  glow.material = glowMat;
  root.position = center.add(new Vector3(0, 7.2, 0));
  root.rotation.x = 0;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = Math.min(1, (performance.now() - started) / (duration * 0.62));
    const impact = center.add(new Vector3(0, 1.05, 0));
    root.position = Vector3.Lerp(center.add(new Vector3(0, 7.2, 0)), impact, progress * progress);
    root.rotation.y += 0.12;
    glowMat.alpha = Math.max(0, 0.28 * (1 - Math.max(0, progress - 0.72) / 0.28));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
      expandingDisc("judgement-impact", center, 2.0, gold, 700, 0.4);
      spells.flash(center,0xffdb59,true,true);
    }
  });
}

function justiceStunVisual(center: Vector3, duration: number) {
  const gold = new Color3(1, 0.82, 0.16);
  const white = new Color3(1, 0.96, 0.72);
  const ringA = MeshBuilder.CreateTorus("justice-stun-ring-a", { diameter: 1.35, thickness: 0.055, tessellation: 48 }, scene);
  ringA.position = center.add(new Vector3(0, 1.25, 0));
  ringA.rotation.x = Math.PI / 2;
  const ringAMat = mat("justice-stun-ring-a-mat", gold);
  ringAMat.emissiveColor = gold;
  ringA.material = ringAMat;
  const ringB = MeshBuilder.CreateTorus("justice-stun-ring-b", { diameter: 1.05, thickness: 0.045, tessellation: 40 }, scene);
  ringB.position = center.add(new Vector3(0, 1.72, 0));
  ringB.rotation.x = Math.PI / 2;
  const ringBMat = mat("justice-stun-ring-b-mat", white);
  ringBMat.emissiveColor = gold.scale(0.8);
  ringB.material = ringBMat;
  const mark = MeshBuilder.CreateBox("justice-stun-mark", { width: 0.26, height: 0.74, depth: 0.08 }, scene);
  mark.position = center.add(new Vector3(0, 2.25, 0));
  const markMat = mat("justice-stun-mark-mat", gold);
  markMat.emissiveColor = gold;
  mark.material = markMat;
  const dot = MeshBuilder.CreateBox("justice-stun-dot", { width: 0.22, height: 0.16, depth: 0.08 }, scene);
  dot.position = center.add(new Vector3(0, 1.78, 0));
  dot.material = markMat;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    const pulse = 0.5 + Math.sin(progress * Math.PI * 12) * 0.5;
    ringA.rotation.z += 0.12;
    ringB.rotation.z -= 0.16;
    ringAMat.alpha = 0.55 + pulse * 0.35;
    ringBMat.alpha = 0.45 + pulse * 0.35;
    mark.position.y = center.y + 2.25 + Math.sin(progress * Math.PI * 8) * 0.08;
    markMat.alpha = Math.max(0, 1 - Math.max(0, progress - 0.82) / 0.18);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      ringA.dispose(false,true);
      ringB.dispose(false,true);
      mark.dispose(false,true);
      dot.dispose(false,true);
    }
  });
}

function effectColor(abilityId: string, school: string) {
  if (abilityId.startsWith("druid_") && techniques[abilityId]) return Color3.FromHexString(techniques[abilityId].tint);
  if (abilityId.includes("fire") || school === "fire") return new Color3(1, 0.28, 0.02);
  if (abilityId.includes("frost") || school === "frost") return new Color3(0.2, 0.85, 1);
  if (abilityId.includes("shaman") || school === "shaman") return new Color3(0.42, 0.85, 1);
  if (abilityId.includes("druid") || school === "nature") return new Color3(0.38, 0.95, 0.28);
  if (school === "bleed") return new Color3(0.78, 0.02, 0.02);
  if (abilityId.includes("heal") || abilityId.includes("priest") || school === "holy") return new Color3(1, 0.84, 0.22);
  if (abilityId.includes("arcane") || school === "arcane") return new Color3(0.8, 0.28, 1);
  if (abilityId.includes("rogue") || abilityId.includes("vanish") || school === "poison") return new Color3(0.5, 0.12, 0.72);
  if (abilityId.includes("hunter") || abilityId.includes("trap")) return new Color3(0.36, 0.9, 0.22);
  if (school === "magical") return new Color3(0.55, 0.22, 1);
  return new Color3(1, 0.2, 0.08);
}

// Start menu music on the first permitted gesture, including a tap on the stage.
function activateMenuAudio(event: Event) {
  if (!event.isTrusted) return;
  unlockAudio();
  window.removeEventListener("click",activateMenuAudio,true);
  window.removeEventListener("keydown",activateMenuAudio,true);
}
window.addEventListener("click",activateMenuAudio,true);
window.addEventListener("keydown",activateMenuAudio,true);

let audioUnavailable = false;
function unlockAudio() {
  if (audioUnavailable) return;
  // Embedded WebKit can support the 3D canvas but have no Web Audio device.
  // Movement, ready, and cast handlers must still run after their first tap.
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== "running") void audioContext.resume().catch(() => {});
    if (soundtrack) return;
    soundtrack = new Soundtrack(audioContext, () =>
      !state || document.hidden || raidCinematic ? null : gameMusic(state, isPvpMode, isRaidMode),
      isPvpMode ? "pvp" : isRaidMode ? "raid" : "waves");
    soundtrack.mix(settings.music, settings.effects, settings.voice, settings.master);
    audioUnlocked = true;
  } catch (error) {
    audioUnavailable = true;
    console.warn("Web Audio unavailable. Continuing without sound.", error);
  }
}

function playMatchStateSound(matchState: string) {
  if (previousMatchState === matchState) return;
  const last = previousMatchState;
  previousMatchState = matchState;
  if (!last) return;
  if (matchState === "running" && !isPvpMode) playStartSound();
  if (matchState === "victory") playVictorySound();
  if (matchState === "defeat") playDefeatSound();
}

function playAmbientFoley(playerIsMoving: boolean) {
  if (!state?.players[state.you] || state.matchState !== "running") return;
  const me = state.players[state.you];
  const now = performance.now();
  if (playerIsMoving && !me.mounted && now - lastPlayerFootstepAt > 360) {
    lastPlayerFootstepAt = now;
    noise(0.055, 0.018, 170, 0, "lowpass");
    tone(58 + Math.random() * 18, 0.04, "triangle", 0.012);
  }
  const nearby = Object.values(state.enemies).filter((enemy) => {
    const distance = Math.hypot(enemy.position.x - me.position.x, enemy.position.z - me.position.z);
    return distance < 7 && enemy.alerted && !isChallenger(enemy);
  });
  if (nearby.length && now - lastEnemyFoleyAt > 4400) {
    lastEnemyFoleyAt = now;
    const closest = nearby.reduce((best, enemy) => {
      const distance = Math.hypot(enemy.position.x - me.position.x, enemy.position.z - me.position.z);
      return distance < best.distance ? { enemy, distance } : best;
    }, { enemy: nearby[0], distance: 999 });
    const volume = Math.max(0.012, 0.052 * (1 - closest.distance / 7));
    enemyGrowl(closest.enemy.type, volume);
  }
}

function foley(event: CombatEvent, sample: Sample, level: number, rate = 1, delay = 0, group: string = sample) {
  if (!state || !soundtrack) return false;
  const me = state.players[state.you];
  const id = event.sourceId || "";
  const caster = state.players[id] || state.enemies[id];
  const local = !me || me.spectator || id === state.you;
  const dx = !local && caster ? caster.position.x - me.position.x : 0;
  const dz = !local && caster ? caster.position.z - me.position.z : 0;
  const distance = Math.hypot(dx, dz);
  const gain = local ? 1 : (event.targetId === me.id ? .76 : .58) / (1 + distance * .07);
  // Pan relative to the camera's right vector, even in a rotated PvP view.
  const pan = Math.max(-.72, Math.min(.72, (-dx * Math.sin(camera.alpha) + dz * Math.cos(camera.alpha)) / 18));
  return soundtrack.play(sample, level * gain, rate, delay, pan, group + (local ? "-own" : "-world"));
}

function looseArrow(event: CombatEvent) {
  const id = event.abilityId || "";
  const heavy = id === "hunter_power_shot";
  const volley = id === "hunter_arrow_barrage" || id === "hunter_multishot";
  const pitch = heavy ? .74 : id === "hunter_quick_shot" ? 1.17 : .97;
  const aim = event.sourceId ? state?.heroes[event.sourceId] : null;
  const target = event.targetId ? state?.enemies[event.targetId] || state?.players[event.targetId] : null;
  const distance = aim && target ? Math.hypot(aim.position.x - target.position.x, aim.position.z - target.position.z) : 11;
  const flight = .07 + Math.min(.18, distance * .011);
  if (!foley(event, "release", heavy ? 1.02 : .81, pitch)) noise(.085, .08, 2500);
  // The second recording contains the feather pass and wooden impact 145 ms in.
  foley(event, "warbow", heavy ? .92 : .66, heavy ? .82 : 1, Math.max(.015, flight - .125));
  if (volley) {
    for (let i = 1; i <= 3; i++)
      foley(event, "warbow", .39, .87 + i * .095, .09 + i * (id === "hunter_multishot" ? .055 : .13), "arrow-" + i);
  }
  if (id === "hunter_explosive_shot") foley(event, "ember", .7, .93, flight);
}

const surgeSounds: Record<string,Sample> = {
  enemy_kiln:"caldera", enemy_stone_fork:"arena-fault",
  boss_geyser:"arena-tide", boss_crash:"frost", boss_cleave:"arena-fault",
  boss_eclipse:"caldera", boss_vortex:"arena-maelstrom", boss_dive:"arena-tempest",
  boss_time_lock:"circle", boss_paradox:"release",
  arena_lava:"arena-lava", arena_tide:"arena-tide", arena_fault:"arena-fault",
  arena_tempest:"arena-tempest", arena_eruption:"arena-eruption", arena_maelstrom:"arena-maelstrom"
};
const impactSounds: Record<string, Sample> = {
  frost: "frost", fire: "ember", arcane: "circle", physical: "steel",
  nature: "wild", shadow: "shade", lightning: "storm",
};
const lastGroundSound = new Map<string, number>();
function playGroundSound(event: CombatEvent) {
  // Merge overlapping arms of one cast without silencing a different spell.
  const key = event.abilityId ?? "";
  const now = performance.now();
  if (now - (lastGroundSound.get(key) ?? -Infinity) < 70) return;
  lastGroundSound.set(key, now);
  if(key==="arena_vines"){
    for(let i=0;i<7;i++){
      noise(.31,.06,670+290*i,i*.21);
      gliss(154+i*17,44,.18,"triangle",.085,i*.21);
      noise(.055,.058,3400,i*.21+.08);
    }
    return;
  }
  const cue = surgeSounds[event.abilityId ?? ""];
  if (cue) {
    // All simultaneous shapes in the pattern share one sound.
    soundtrack?.play(cue,.78,1,0,0,"arena-surge");
    if (cue === "arena-fault" || cue === "arena-lava" || cue === "caldera") cameraImpact(.13,310);
    return;
  }
  const heavy = key.startsWith("boss_") || key === "enemy_quake";
  const sample = key === "enemy_volley" ? "warbow" : key === "enemy_quake" || key === "boss_aftershock"
    ? "arena-fault" : impactSounds[event.school || ""] || "steel";
  const me = state?.players[state.you]?.position;
  const x = event.x!, z = event.z!;
  const dx = (event.fromX ?? x)-x, dz = (event.fromZ ?? z)-z;
  const along = me ? Math.max(0, Math.min(1, ((me.x-x)*dx+(me.z-z)*dz)/(dx*dx+dz*dz||1))) : 0;
  const rx = x + dx*along - (me?.x ?? x), rz = z + dz*along - (me?.z ?? z);
  const distance = Math.max(0, Math.hypot(rx,rz) - (event.radius ?? 0));
  const volume = (heavy ? .87 : .54) / (1 + distance*.058);
  const pan = Math.max(-.72, Math.min(.72, (-rx*Math.sin(camera.alpha)+rz*Math.cos(camera.alpha))/14));
  soundtrack?.play(sample, volume, heavy ? .81 : 1.06, 0, pan, "strike-" + key);
  // A short transient lands on the damage frame, even before samples finish loading.
  const pitch = event.school === "frost" ? 1850 : event.school === "arcane" ? 780 :
    event.school === "shadow" ? 208 : event.school === "nature" ? 470 : 137;
  gliss(pitch, pitch*.28, heavy ? .32 : .15, "triangle", .11*volume);
  noise(heavy ? .26 : .09, .12*volume, sample === "steel" ? 3100 : 920);
  if (heavy) gliss(127, 39, .36, "sine", .14*volume);
}

function bellChime(pitch: number, strength: number) {
  // A short clapper strike plus the inharmonic partials of a small bronze bell.
  noise(.052, .052 * strength, 3200);
  for (const [ratio, level, length] of [[1,.068,.92],[2.67,.024,.57],[4.13,.009,.31]])
    tone(pitch * ratio, length, "sine", level * strength);
}

function enemyGrowl(type: string, volume: number) {
  if (type === "bellwing") {
    bellChime(680, volume * 11);
    return;
  }
  if (/archer|sunblade|warden/.test(type)) soundtrack?.play("draw", volume * 3);
  else if (/brute|runner|hydra|drake|reaper|voidstalker|goblin/.test(type))
    soundtrack?.play("beast", volume * 2.8, type === "runner" ? 1.33 : .82);
  else soundtrack?.play("shade", volume * 1.8, .91);
}

function playUiClickSound() {
  tone(520, 0.04, "triangle", 0.035);
  tone(780, 0.05, "sine", 0.025, 0.015);
}

function playStartSound() {
  soundtrack?.play("steel", .35, .76);
  soundtrack?.play("radiance", .23, .86, .08);
}

function playVictorySound() {
  soundtrack?.play("radiance", .51);
}

function playDefeatSound() {
  soundtrack?.play("shade", .64, .62);
  gliss(110, 39, .62, "sine", .07);
}

const spellSample: Partial<Record<SoundFamily, Sample>> = {
  fire: "ember", lightning: "storm", frost: "frost", holy: "radiance", healing: "radiance",
  nature: "radiance", arcane: "shade", shadow: "shade", poison: "shade", physical: "steel",
};

// Gain and pitch are mixed before distance attenuation and the common SFX bus.
const specialReleases: Record<string, [Sample, number, number?, number?][]> = {
  warrior_spell_reflection: [["parry", .61, .93]],
  warrior_intervene: [["guard", .72, 1.17], ["steel", .22, .82, .18]],
  hunter_call_wolf: [["wolf", .47, .83]],
  hunter_hunters_mark: [["mark", .36, .96], ["draw", .4, 1.31]],
  priest_vampiric_embrace: [["shade", .43, .65], ["radiance", .17, .81, .16]],
  mage_polymorph: [["ember", .24, 1.7], ["beast", .32, 2.2, .14]],
  mage_mirror_image: [["frost", .34, 1.18], ["frost", .26, 1.47, .15], ["frost", .18, 1.75, .28]],
  mage_silence: [["shade", .42, 1.7], ["grounding", .36, 1.28, .06]],
  rogue_kick: [["release", .48, 1.45], ["guard", .42, .88, .04]],
  rogue_blind: [["release", .56, .8], ["draw", .31, 1.65]],
  rogue_dismantle: [["steel", .61, 1.21], ["steel", .45, .87, .1]],
  druid_cyclone: [["cyclone", .56, 1.2]],
  druid_wild_charge: [["wild", .41, .83], ["release", .32, 1.22]],
  druid_bear_bash: [["grounding", .6, .76], ["beast", .47, .77]],
  druid_maim: [["whip", .56, 1.28], ["beast", .29, 1.6]],
  druid_tree_form: [["grounding", .35, .76], ["wild", .41, 1.12, .07], ["radiance", .22, 1.33, .18]],
  druid_owl_form: [["cyclone", .34, 1.56], ["spirits", .32, 1.48, .06], ["frost", .19, 1.64, .16]],
  druid_bloom: [["wild", .22, 1.42], ["radiance", .39, 1.07, .08]],
  druid_starfire: [["shade", .27, 1.6], ["storm", .24, 1.38, .08], ["frost", .29, 1.52, .12]],
  shaman_grounding_totem: [["grounding", .69], ["storm", .24, 1.51, .12]],
  shaman_spirit_wolves: [["spirits", .49, .85], ["spirits", .25, 1.11, .13]],
  shaman_chain_heal: [["radiance", .32, .9]],
  paladin_holy_shock: [["radiance", .5, 1.3], ["storm", .2, 1.4]],
  paladin_hand_of_freedom: [["freedom", .44], ["steel", .24, 1.53]],
  paladin_blessing_of_kings: [["kings", .4, 1.07], ["radiance", .28, .9, .06]],
  deathknight_death_pact: [["pact", .49], ["beast", .16, .69]],
  warlock_demonic_circle: [["circle", .44, 1.16], ["ember", .26, .83]],
  warlock_summon_succubus: [["whip", .59], ["shade", .27, 1.36]],
};

function playCastStartSound(event: CombatEvent) {
  if (event.abilityId === "enemy_chime") {
    bellChime(531, .87);
    gliss(180, 640, 1.14, "sine", .032);
    return;
  }
  if (event.abilityId === "deathknight_army_of_the_dead") return foley(event, "army", .67, .81);
  if (event.abilityId === "priest_mind_flay") return foley(event, "shade", .35, .76);
  const id = event.abilityId || "";
  const family = soundFamily(event);
  if (family === "bow") {
    foley(event, "draw", .78, .85);
  } else if (id.startsWith("boss_")) {
    foley(event, /breaths|devour|fangs|fork/.test(id) ? "beast" : "shade", .48, .74);
  } else if (family === "holy" || family === "healing" || family === "nature") {
    foley(event, "radiance", .17, 1.26);
  } else {
    foley(event, "shade", .18, family === "arcane" ? 1.44 : .86);
  }
}

function playCastReleaseSound(event: CombatEvent) {
  const cue = specialReleases[event.abilityId || ""];
  if (cue) {
    cue.forEach(([sample, gain, rate, delay], i) => foley(event, sample, gain, rate, delay, event.abilityId + "-" + i));
    return;
  }
  const id = event.abilityId || "";
  const family = soundFamily(event);
  if (family === "bow") return looseArrow(event);
  if (id === "hunter_snare_trap") {
    foley(event, "draw", .87, 1.47);
  } else if (/bear_form|maul|cat_form/.test(id)) {
    foley(event, "beast", .39, id.includes("cat") ? 1.45 : .89);
  } else if (/adrenaline|sprint|disengage|blink/.test(id)) {
    foley(event, "shade", .32, 1.48);
  } else {
    const sample = spellSample[family] || "steel";
    const heavy = /slam|execute|leap|meteor|hammer|whirlwind/.test(id);
    const pitch = heavy ? .76 : family === "arcane" ? 1.36 : family === "nature" ? .78
      : sourceClassId(event.sourceId) === "rogue" ? 1.28 : 1;
    foley(event, sample, family === "physical" ? .58 : .49, pitch);
    if (/judgement|hammer|divine_storm/.test(id)) foley(event, "steel", .47, .92);
    if (family === "arcane") arcaneShimmer(.025);
  }
  playAbilityAccent(id);
}

function playAbilityAccent(id: string) {
  if (/whirlwind|blade_flurry|fan_of_knives|divine_storm/.test(id)) {
    noise(0.24, 0.038, 2100, 0, "highpass");
    gliss(720, 190, 0.2, "triangle", 0.025);
  } else if (/execute|eviscerate|concussive_slam|maul/.test(id)) {
    tone(68, 0.2, "sine", 0.06);
    noise(0.11, 0.055, 240, 0.015, "lowpass");
  } else if (/shield|barrier|ice_block/.test(id)) {
    tone(210, 0.28, "triangle", 0.038);
    tone(420, 0.22, "sine", 0.026, 0.025);
    noise(0.08, 0.025, 1500, 0.02, "bandpass");
  } else if (/trap/.test(id)) {
    tone(980, 0.035, "square", 0.035);
    tone(440, 0.06, "triangle", 0.045, 0.045);
    noise(0.055, 0.035, 1900, 0.04, "highpass");
  } else if (/bear_form/.test(id)) {
    beastSwipe("bear", 0.055);
  } else if (/cat_form/.test(id)) {
    beastSwipe("cat", 0.05);
  } else if (/vanish|shadowstep|backstep|disengage/.test(id)) {
    noise(0.14, 0.038, 2600, 0, "highpass");
    gliss(620, 95, 0.13, "sine", 0.032);
  } else if (/totem/.test(id)) {
    tone(112, 0.16, "triangle", 0.04);
    noise(0.09, 0.035, 310, 0.025, "lowpass");
    tone(448, 0.13, "sine", 0.025, 0.08);
  } else if (/resurrection|leap_of_faith/.test(id)) {
    [392, 523, 659, 784].forEach((frequency, index) => tone(frequency, 0.32, "sine", 0.022, index * 0.055));
  } else if (/charge|heroic_leap|thunder_clap/.test(id)) {
    noise(0.16, 0.055, 150, 0, "lowpass");
    tone(55, 0.24, "sine", 0.055);
  } else if (/adrenaline|sprint|blessing/.test(id)) {
    gliss(240, 720, 0.2, "triangle", 0.03);
  } else if (/moonfire|starfall/.test(id)) {
    [880, 1175, 1568].forEach((frequency, index) => tone(frequency, 0.22, "sine", 0.022, index * 0.06));
  }
}

function sourceClassId(sourceId: string | undefined) {
  if (!sourceId || !state) return null;
  return state.heroes[sourceId]?.classId || null;
}

function warriorClang(volume = 0.05) {
  soundtrack?.play("steel", volume * 7, .95);
}

function rogueSlice(volume = 0.035) {
  noise(0.05, volume, 1800, 0, "highpass");
  tone(260, 0.045, "triangle", volume * 0.75, 0.015);
}

type SoundFamily = "fire" | "lightning" | "frost" | "holy" | "healing" | "nature" | "shadow" | "poison" | "arcane" | "bow" | "physical";

function soundFamily(event: CombatEvent): SoundFamily {
  const id = event.abilityId || "";
  const school = event.school || state?.abilities[id]?.effects?.find((effect) => effect.school)?.school || "";
  if (/^hunter_(power_shot|quick_shot|explosive_shot|multishot|arrow_barrage)$|^enemy_volley$/.test(id)) return "bow";
  if (/^hunter_|kidney_shot/.test(id)) return "physical";
  if (/moonfire|starfall|starfire|owl_form/.test(id)) return "arcane";
  if (/lightning|thunder|storm/.test(id) && !/divine_storm/.test(id)) return "lightning";
  if (/fire|flame|meteor|searing|explosive/.test(id) || school === "fire") return "fire";
  if (/frost|ice|blizzard|cold/.test(id) || school === "frost") return "frost";
  if (/arcane/.test(id) || school === "arcane" || school === "magical") return "arcane";
  if (/shadow|vanish|shadowstep/.test(id) || school === "shadow") return "shadow";
  if (/poison/.test(id) || school === "poison") return "poison";
  if (/heal|renew|rejuvenation|riptide|wild_growth|lay_on_hands|druid_bloom/.test(id)) return "healing";
  if (/priest|paladin|holy|sanctify|consecration|blessing|divine|judgement/.test(id) || school === "holy") return "holy";
  if (/druid|moonfire|starfall/.test(id) || school === "nature") return "nature";
  return "physical";
}

function electricZap(volume = 0.055) {
  noise(0.045, volume, 4200, 0, "highpass");
  gliss(2800, 180, 0.085, "sawtooth", volume * 0.7, 0.006);
  noise(0.025, volume * 0.65, 6500, 0.055, "highpass");
  tone(72, 0.14, "sine", volume * 0.55, 0.025);
}

function shadowPulse(volume = 0.04) {
  gliss(145, 48, 0.3, "sawtooth", volume);
  noise(0.22, volume * 0.55, 380, 0.015, "lowpass");
  tone(740, 0.12, "sine", volume * 0.25, 0.03);
}

function arcaneShimmer(volume = 0.04) {
  [466, 698, 932, 1397].forEach((frequency, index) => tone(frequency, 0.13, index % 2 ? "triangle" : "sine", volume * (1 - index * 0.14), index * 0.025));
  gliss(360, 1440, 0.16, "sine", volume * 0.45);
}

function beastSwipe(kind: "bear" | "cat", volume: number) {
  noise(kind === "bear" ? 0.16 : 0.09, volume, kind === "bear" ? 260 : 1700, 0, kind === "bear" ? "lowpass" : "highpass");
  gliss(kind === "bear" ? 125 : 420, kind === "bear" ? 62 : 190, kind === "bear" ? 0.15 : 0.075, "sawtooth", volume * 0.7);
}

function playStatusSound(event: CombatEvent) {
  if (event.abilityId === "boss_heartwood") foley(event, "grove", .66, 1.24);
  if (event.status === "airborne") foley(event, "skyfire", .58, 1.15);
  if (event.status === "raise") {
    foley(event, "storm", .23, 1.34);
    foley(event, "grounding", .21, 1.52, .11);
  }
  if (event.status === "reflected") foley(event, "parry", .56, 1.4);
  if (event.status === "grounded") foley(event, "storm", .46, .74);
  if (event.status === "summon_fear") foley(event, "shade", .31, .68);
  if (event.status === "summon_attack") {
    const pet = event.abilityId;
    if (pet === "warlock_summon_succubus") foley(event, "release", .21, 1.38);
    else if (pet === "mage_mirror_image") foley(event, "frost", .12, 1.45);
    else if (pet !== "deathknight_army_of_the_dead" || Math.random() < .18)
      foley(event, "beast", .13, pet === "shaman_spirit_wolves" ? 1.54 : 1.06, 0, "bite");
  }
  if (event.status === "stunned") foley(event, "steel", .28, .77, .05);
  if (event.status === "slowed") foley(event, "frost", .23, 1.32);
}

let lastHitAt = 0;
function playHitSound(event: CombatEvent) {
  if (event.abilityId === "priest_mind_flay") foley(event, "flay", .68, 1.3);
  if (event.abilityId === "deathknight_death_pact") return;
  if (event.targetId === state?.you) {
    // A compact body impact remains audible even in a crowd.
    const now = performance.now();
    if (now - lastHitAt < 120) return;
    lastHitAt = now;
    noise(.15, .082, 560);
    gliss(102, 52, .12, "sine", .083);
  } else if (event.abilityId === "hunter_arrow_barrage") {
    foley(event, "warbow", .33, .9, .06, "rain");
  } else if (event.critical && event.sourceId === state?.you) {
    noise(.085, .068, 490, .17, "lowpass");
  }
}

let lastHealAt = 0;
function playHealSound(event: CombatEvent) {
  if (event.abilityId === "shaman_chain_heal") {
    foley(event, "radiance", .16, 1.1 + .1 * (event.chainIndex ?? 0), 0, "chain-heal");
    return;
  }
  if (event.abilityId === "enemy_chime" || event.abilityId === "enemy_mend") {
    const chime = event.abilityId === "enemy_chime";
    const source = meshes.get(event.sourceId || ""), target = meshes.get(event.targetId || "");
    if (source && target) {
      const color = chime ? 0x55ffb4 : 0xe993ff;
      spells.bolt(source.position.add(new Vector3(0, 1.45, 0)), target.position, color, true);
      spells.flash(target.position.add(Vector3.Up()), color, true, true);
    }
    if (chime) bellChime(882, 1);
    else foley(event, "shade", .46, 1.36);
    return;
  }
  if (event.targetId !== state?.you || performance.now() - lastHealAt < 1150) return;
  lastHealAt = performance.now();
  foley(event, "radiance", .24, 1.18, .04);
}

function tone(frequency: number, duration: number, type: OscillatorType, volume: number, delay = 0) {
  const ctx = soundContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(soundtrack!.effects);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function gliss(from: number, to: number, duration: number, type: OscillatorType, volume: number, delay = 0) {
  const ctx = soundContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(soundtrack!.effects);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function noise(duration: number, volume: number, frequency: number, delay = 0, filterType: BiquadFilterType = "bandpass") {
  const ctx = soundContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const buffer=soundtrack!.noise;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, start);
  filter.Q.setValueAtTime(1.7, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(soundtrack!.effects);
  source.start(start,Math.random()*.35);
  source.stop(start + duration + 0.02);
}

function soundContext() {
  if (!audioUnlocked || document.hidden || !settings.effects) return null;
  return audioContext?.state === "running" ? audioContext : null;
}

function enemyColor(type: string, boss: boolean) {
  if (boss) return new Color3(0.25, 0.05, 0.04);
  if (type === "goblin") return new Color3(0.15, 0.58, 0.18);
  if (type === "runner") return new Color3(0.85, 0.45, 0.08);
  if (type === "archer") return new Color3(0.12, 0.28, 0.14);
  if (type === "sorcerer") return new Color3(0.42, 0.12, 0.62);
  if (type === "brute") return new Color3(0.43, 0.25, 0.16);
  if (type === "cultist") return new Color3(0.16, 0.42, 0.22);
  if (type === "pyromancer") return new Color3(0.72, 0.16, 0.05);
  return new Color3(0.25, 0.25, 0.25);
}

function box(name: string, opts: { width: number; height: number; depth: number }, color: Color3): Mesh {
  const mesh = MeshBuilder.CreateBox(name, opts, scene);
  mesh.material = mat(`${name}-mat`, color);
  return mesh;
}

function mat(name: string, color: Color3) {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.specularColor = new Color3(0.025, 0.025, 0.025);
  material.specularPower = 8;
  material.alpha = 1;
  return material;
}

function transparentMat(name: string, color: Color3, alpha: number) {
  const material = mat(name, color);
  material.alpha = alpha;
  material.emissiveColor = color.scale(0.25);
  return material;
}

function cast(slot: number) {
  if (!Number.isFinite(slot)) return;
  const me = state?.players[state.you];
  const abilityId = me?.abilities.find((id) => abilitySlot(me, id) === slot);
  const ability = abilityId ? state?.abilities[abilityId] : undefined;
  if (!ability) return;
  if (groundAim.slot === slot) return groundAim.cancel();
  if (me && releasesIceBlock(me, ability.id) && me.globalCooldown > 0) return;
  if (me && ability && abilityResourceShortfall(me, ability) > 0) {
    if (window.matchMedia("(pointer: coarse)").matches) {
      const missing = formatResourceAmount(abilityResourceShortfall(me, ability));
      showCastFailure(ability.name + " · Need " + missing + " more " + resourceLabel(ability.resourceCost?.type || me.resourceType));
      return;
    }
    const button = document.querySelector<HTMLButtonElement>(`#action [data-ability-id="${CSS.escape(ability.id)}"]`);
    if (button) showAbilityTooltip(button);
    return;
  }
  const needsPoint = ability?.targetType === "hybrid" &&
    (ability.id !== "druid_wild_charge" || !me?.form || me.form === "none") &&
    (!me?.allyTargetId || me.allyTargetId === me.id);
  if (ability?.targetType === "ground" || needsPoint) {
    hideAbilityTooltip();
    groundAim.begin(ability, slot);
    return;
  }
  if (groundAim.slot) groundAim.cancel();
  send({ type: "cast_ability", abilitySlot: slot });
}

function flushSendQueue() {
  while (sendQueue.length && ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(sendQueue.shift()));
  }
}
function send(msg: unknown) {
  // A stale cast, move or vote should never replay after reconnection.
  if (state && ws.readyState !== WebSocket.OPEN) return;
  if (msg && typeof msg === "object" && "type" in msg && msg.type === "cast_ability" && orbit.steering) {
    // Include the pointer heading in the cast itself. A fast flick can land
    // between two regular movement packets.
    msg = {...msg, look:{x:-Math.sin(orbit.yaw), z:Math.cos(orbit.yaw)}};
  }
  if (msg && typeof msg === "object" && "type" in msg && msg.type === "input") {
    lastInputYaw = orbit.movementYaw;
    lastInputAt = performance.now();
    const {x, z} = movementDirection();
    msg = { ...msg, movement: { ...input, up: forwardHeld() },
      look: orbit.steering ? { x: -Math.sin(lastInputYaw), z: Math.cos(lastInputYaw) } : undefined,
      direction: { x: Math.round(x*10000)/10000, z: Math.round(z*10000)/10000 } };
  }
  sendQueue.push(msg);
  flushSendQueue();
}
function setLabel(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value;
}
function text(id: string, value: string) {
  const element = document.getElementById(id);
  if (element) setLabel(element, value);
}
function width(id: string, value: number) { (document.querySelector(`#${id}`) as HTMLElement).style.width = `${Math.max(0, Math.min(1, value)) * 100}%`; }
