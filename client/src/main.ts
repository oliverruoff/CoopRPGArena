import { ArcRotateCamera, Color3, Color4, DirectionalLight, Engine, HemisphericLight, Matrix, Mesh, MeshBuilder, Quaternion, Scene, ShaderMaterial, StandardMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import "./style.css";
import { renderSharedPartyFrame, updateSmoothCastBar } from "./shared-combat-ui";
import { adaptPvpSnapshot, installPvpLobby, isPvpMode, pvpWsUrl, renderPvpLobby, renderPvpRound, type PvpState } from "./pvp-mode";
import { installOrbit } from "./orbit";
import { failures as castFailures, installGroundAim } from "./ground-aim";
import { bindContact, bindCombatButton } from "./combat-input";
import { installPvpTerrain, resetPvpNames as resetNameplates, placePvpName as placeNameplate } from "./pvp-terrain";
import "./pvp-unified.css";
import { dangerField, insideZone, type Danger } from "./danger";
import { sculptEnemy } from "./foes";
import { createDruidFormModel, animateBeast } from "./beasts";
import { createHero, poseHero } from "./heroes";
import { makePlinth } from "./hero-stage";
import { createSanctum, regions, type Region } from "./sanctum";
import { installLegacy, renderLegacy, resumeLegacy, type LegacyState } from "./legacy";
import { abilityIcon, updateEncounter } from "./battle-ui";
import { Soundtrack, type Sample } from "./soundtrack";
import { settings, installSettings } from "./settings";
import { tree, rock, groundedShadows } from "./grove";
import { createParticles } from "./particles";
import "./sunfall.css";
import "./combat-hud.css";
import { makeFooting, paintFooting } from "./footing";
import { updateSight } from "./sight";
import { prepareHero } from "./preparation";
import "./preparation.css";
import { mountPartyHud } from "./combat-hud";

type Vec = { x: number; z: number; y?: number };
type CastState = { name?: string; hint?: string; abilityId: string; targetId: string | null; duration: number; remaining: number; progress: number };
type AutoAttackState = { remaining: number; interval: number; progress: number };
type ActiveEffect = { id: string; abilityId: string; sourceId: string; kind: "buff" | "debuff"; duration: number | null; remaining: number | null; permanent: boolean; stacks: number };
type PlayerState = { nextWaveReady?:boolean; relic?: string; pendingUpgradeCount?: number; id: string; name: string; classId: string | null; ready: boolean; spectator?: boolean; hp: number; maxHealth: number; resource: number; maxResource: number; resourceType: string | null; level: number; xp: number; dead: boolean; targetId: string | null; allyTargetId: string | null; position: Vec; facing: number; jumping: boolean; jumpProgress: number; abilities: string[]; abilitySlots?: Record<string, number>; cooldowns: Record<string, number>; globalCooldown: number; autoAttack: AutoAttackState; pendingUpgrades: Upgrade[]; stats: Record<string, number>; baseStats?: Record<string, number>; shield?: number; shieldRemaining?: number; casting: CastState | null; stealthed?: boolean; stealthRemaining?: number; iceBlocked?: boolean; sprinting?: boolean; activeBuffs?: Array<{ abilityId: string; remaining: number }>; activeEffects?: ActiveEffect[]; form?: string | null; lobbyUpgradePoints?: number; lobbyUpgrades?: Upgrade[] };
type EnemyState = { elite?: boolean; phase?: number; targetId?: string; id: string; type: string; name: string; hp: number; maxHealth: number; position: Vec; boss: boolean; alerted?: boolean; facing?: number; activeEffects?: ActiveEffect[]; casting?: CastState | null };
type MapObject = { id: string; type: string; x: number; z: number; radius?: number; width?: number; depth?: number; blocksSight?: boolean; variant?: number; rotation?: number };
type GroundEffect = Danger & { id: string; type: string; sourceId?: string; abilityId?: string; x: number; z: number; radius: number; remaining?: number; totemType?: string };
type Upgrade = { id: string; name: string; choiceType?: string; abilityId?: string; description?: string; stat?: string; mode?: string; value?: number };
type ClassData = { id: string; name: string; description: string; resourceType: string; startingResource: number; baseStats: Record<string, number>; statGrowth: Record<string, number>; startingAbilities: string[] };
type Ability = { id: string; name: string; classId: string; slot: number; targetType: string; cooldown: number; resourceCost?: { type: string; amount: number }; castTime?: number; range?: number; requiredForm?: string; description?: string; effects?: Array<{ type: string; amount?: number; percent?: number; school?: string; scaling?: { stat: string; coefficient: number }; duration?: number; tickInterval?: number; slowPercent?: number; radius?: number; multiplier?: number; add?: number; stat?: string; center?: string; behindDistance?: number; stopDistance?: number; stunDuration?: number; form?: string; statMultipliers?: Record<string, number>; statAdds?: Record<string, number> }> };
type CombatEvent = Partial<Danger> & { id: number; type: string; sourceId?: string; targetId?: string; abilityId?: string; castTime?: number; duration?: number; amount?: number; school?: string; status?: string; critical?: boolean; x?: number; z?: number; radius?: number };
type MatchStats = { name: string; classId: string | null; spectator: boolean; level: number; damageDealt: number; healingDone: number; damageTaken: number; kills: number; deaths: number; biggestHit: number };
type Snapshot = { arenaRadius?: number; enemyVision?: {range: number; halfAngle: number}; legacy?: LegacyState; type: string; you: string; reconnectToken?: string; matchState: string; countdown: number | null; players: Record<string, PlayerState>; enemies: Record<string, EnemyState>; mapObjects: MapObject[]; mapRevision?: number; groundEffects?: GroundEffect[]; wave: { hint?:string; canSkip?:boolean; readyCount?:number; voteCount?:number; name?: string; boss?: boolean; zone?: Region; number: number; state: string; aliveEnemies: number; nextWaveIn?: number }; abilities: Record<string, Ability>; classes: Record<string, ClassData>; upgrades: Upgrade[]; events: CombatEvent[]; matchStats: Record<string, MatchStats> };
type IncomingSnapshot = Omit<Snapshot, "mapObjects" | "abilities" | "classes" | "upgrades" | "matchStats"> & { mapObjects?: MapObject[]; abilities?: Record<string, Ability>; classes?: Record<string, ClassData>; upgrades?: Upgrade[]; matchStats?: Record<string, MatchStats>; reconnectToken?: string };

const classInfo: Record<string, { name: string; description: string; stats: string[] }> = {
  warrior: { name: "Warrior", description: "A durable frontliner. Great at surviving, holding enemy attention, and smashing threats up close.", stats: ["HP 162", "Rage", "Armor 32", "Melee bruiser / tank"] },
  hunter: { name: "Hunter", description: "A mobile ranged damage dealer. Keeps pressure from afar with fast shots and strong uptime.", stats: ["HP 112", "Focus", "Attack Power 20", "Ranged sustained DPS"] },
  priest: { name: "Priest", description: "A holy support caster. Heals allies, deals holy damage, and can keep a group alive through pressure.", stats: ["HP 103", "Mana 120", "Spell Power 18", "Healer / holy caster"] },
  mage: { name: "Mage", description: "A fragile elemental nuker. Firebolt burns enemies over time; Frostbolt can be learned later to help the team kite.", stats: ["HP 94", "Mana 130", "Spell Power 23", "Burst / control caster"] },
  rogue: { name: "Rogue", description: "A fast dual-dagger assassin. Backstep blinks behind a target for a brutal strike, while Vanish drops enemy attention for a short window.", stats: ["HP 106", "Energy", "Attack Power 22", "Dual-dagger assassin"] },
  druid: { name: "Druid", description: "A shapeshifting hybrid. Bear Form turns the druid into a durable bruiser, while Cat Form becomes a fast melee predator.", stats: ["HP 118", "Mana 115", "Hybrid scaling", "Bear / Cat shapeshifter"] },
  shaman: { name: "Shaman", description: "A spiritual caster bonded to the elements. Calls down lightning, heals allies with totems, and wades into melee with elemental strikes.", stats: ["HP 108", "Mana 120", "Spell Power 19 / Attack Power 9", "Lightning + Totem caster"] },
  paladin: { name: "Paladin", description: "A heavily armored holy bruiser with a two-handed mace. Calls down judgement, protects allies with blessings, and survives through divine miracles.", stats: ["HP 132", "Mana 110", "Attack Power 18 / Spell Power 14", "Two-handed holy bruiser"] }
};
const classPresentation: Record<string, { role: string; fantasy: string; glyph: string; color: string; profile: [number, number, number, number] }> = {
  warrior: { role: "Frontline", fantasy: "Break the line", glyph: "W", color: "#d48a4a", profile: [95, 72, 28, 48] },
  hunter: { role: "Ranged DPS", fantasy: "Never stop hunting", glyph: "H", color: "#8fc957", profile: [48, 78, 32, 82] },
  priest: { role: "Healer", fantasy: "Keep hope alive", glyph: "P", color: "#f2d77d", profile: [42, 48, 100, 45] },
  mage: { role: "Burst Caster", fantasy: "Command the elements", glyph: "M", color: "#56c8f2", profile: [28, 98, 45, 62] },
  rogue: { role: "Assassin", fantasy: "Strike from the shadows", glyph: "R", color: "#f0dc45", profile: [38, 92, 18, 100] },
  druid: { role: "Shapeshifter", fantasy: "Adapt and overcome", glyph: "D", color: "#f28a31", profile: [78, 64, 72, 72] },
  shaman: { role: "Elemental Support", fantasy: "Call the storm", glyph: "S", color: "#438cef", profile: [58, 76, 78, 54] },
  paladin: { role: "Holy Bruiser", fantasy: "Stand in the light", glyph: "P", color: "#ee80b5", profile: [88, 68, 74, 36] }
};
const enemyAbilityNames: Record<string, string> = {
  enemy_swing: "Cleave", enemy_volley: "Piercing Shot", enemy_bolt: "Spellbolt",
  enemy_charge: "Charge", enemy_pierce: "Impale", enemy_ice_ring: "Ice Ring",
  enemy_quake: "Earthshatter", enemy_mend: "Dark Mend", enemy_bombs: "Powder Keg",
  enemy_reap: "Soul Dive", boss_tidal_cross: "Tidal Cross", boss_maelstrom: "Maelstrom",
  boss_triple_meteor: "Triple Meteor", boss_fault: "Sundering Fist", boss_fork: "Forked Lightning",
  boss_tempest: "Tempest", arena_lava: "Lava surge", arena_tide: "Rising tide",
  enemy_small_meteor: "Meteor",
  enemy_withering_curse: "Withering Curse",
  enemy_flame_burst: "Flame Burst",
};
const SNAPSHOT_INTERVAL_MS = 1000 / 20;
const JUMP_DURATION_SECONDS = 0.36;

// Binding, tooltip, keyboard handling and dragged slots must always agree.
const slotKeys = ["", "1", "2", "3", "4", "q", "e", "r", "f", "g", "c", "v"];
const MAX_ABILITY_SLOTS = slotKeys.length - 1;
const keySlots: Record<string, number> = {};
const skillButtons = slotKeys.slice(1).map((key, index) => {
  const slot = index + 1;
  const keys = [key.toUpperCase()];
  if (slot > 4) keySlots["Key" + keys[0]] = slot;
  if (slot <= 10) {
    const digit = String(slot % 10);
    keySlots["Digit" + digit] = keySlots["Numpad" + digit] = slot;
    if (slot > 4) keys.unshift(digit);
  }
  return `<button data-testid="ability-slot-${key}" data-slot="${key}" aria-keyshortcuts="${keys.join(" ")}">
    <kbd class="abilityKey">${keys.join("·")}</kbd><span class="abilityName"></span>
    <span class="cooldownOverlay"></span><span class="cooldownText"></span></button>`;
}).join("");
const root = document.querySelector<HTMLDivElement>("#app")!;
root.innerHTML = `
  <div id="reconnecting" role="status" hidden>Connection lost · Rejoining the arena…</div>
  <canvas id="renderCanvas" data-testid="arena"></canvas>
  <section id="lobby" data-testid="lobby">
    <header class="lobbyHeader">
      <div class="lobbyBrand"><span class="brandRune"><img src="/favicon.svg" alt="" /></span><div><h1>Coop RPG Arena</h1><p>Sunfall Citadel</p></div></div>
      <nav class="modeNav" aria-label="Game mode"><a href="/" aria-current="page">Endless waves</a><a href="/pvp">PvP Arena</a></nav>
      <div class="lobbyTools">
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
        <input id="playerName" type="text" maxlength="18" placeholder="Enter name" data-testid="player-name-input" />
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
        <button data-step="1"><i>1</i> Class</button><button data-step="2" disabled><i>2</i> Blessings</button><button data-step="3" disabled><i>3</i> Ready</button>
      </nav>
      <div class="stepIntro" aria-live="polite">
        <h2 id="stepTitle">Choose your class</h2>
        <span class="pointsLeft"><b id="lobbyUpgradePoints" data-testid="lobby-upgrade-points">3</b> left</span>
        <p id="stepHint">Choose one hero for this run.</p>
      </div>
    <nav class="classes" aria-label="Choose a class">
      ${Object.entries(classPresentation).map(([id, item]) => `<button data-testid="class-${id}" data-class="${id}" style="--class-color:${item.color}" aria-label="${classInfo[id].name}, ${item.role}"><span class="classPortrait"><i>${item.glyph}</i></span><span class="classCardCopy"><b>${classInfo[id].name}</b><small>${item.role}</small></span></button>`).join("")}
    </nav>
      <section id="lobbyUpgrades" data-testid="lobby-upgrades">
        <div id="blessingSlots" aria-label="Your choices"></div>
        <div class="bonusTools"><span id="recommendLabel"></span><button id="moreBlessings" aria-controls="lobbyUpgradeChoices">All blessings</button></div>
        <div id="lobbyUpgradeChoices" data-testid="lobby-upgrade-choices"></div>
      </section>
      <footer class="lobbyActions">
        <button id="resetLobbyUpgrades" hidden data-testid="reset-lobby-upgrades">Reset</button>
        <button id="quickBlessings">Use suggested 3</button>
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
    <button type="button" class="settingsButton" aria-label="Settings"></button>
    <button id="cameraReset" type="button" aria-label="Reset camera" aria-keyshortcuts="Home" title="Reset camera (Home)" hidden>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M3 18h4m22 0h4M8 8l2 2m16 16 2 2M8 28l2-2m16-16 2-2" stroke="#aad0d8" stroke-opacity=".7" stroke-width="1.5"/>
        <path d="M18 3l6 17-6-3-6 3z" fill="#ffda8b"/>
        <path d="M18 33l-5-12 5-2 5 2z" fill="#8db6cd"/>
      </svg>
    </button>
    <button id="nextWave" hidden>Next wave</button>
    <div id="bossFrame" hidden></div>
    <div id="dangerAlert" hidden></div>
    <div id="waveIntro" hidden></div>
    <div id="vignette"></div>
    <div id="party" data-testid="party"></div>
    <div id="target" data-testid="target-frame"><div class="targetSummary">No target</div><div id="targetEffects"></div></div>
    <div id="wave" data-testid="wave-counter">Wave 0</div>
    <button id="endMatch" data-testid="end-match-button">End Game</button>
    <div id="bars">
      <div id="selfEffects" data-testid="self-effects"></div>
      <div data-testid="player-level" id="level">Level 1</div>
      <div class="bar"><span id="hp" data-testid="player-health-bar"></span><b id="hpLabel" data-testid="hp-label">HP</b></div>
      <div class="bar resource"><span id="res" data-testid="player-resource-bar"></span><b id="resLabel" data-testid="resource-label">Resource</b></div>
      <div class="bar xp" aria-label="Experience"><span id="xp" data-testid="xp-bar"></span></div>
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
    <button id="learnLater" hidden>Upgrades</button>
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

if (isPvpMode) queueMicrotask(() => installPvpLobby(send));
else installLegacy(send);
const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas")!;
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
const engine = new Engine(canvas, useMultisampling(), {alpha:true});
const renderPixelRatio = lowSpecMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
let isShowingHero = false;
let adaptiveScale = 1;
let nextScaleCheck = 0;
function applyResolution() {
  // Supersample the small curved details on standard-density displays.
  const previewRatio = Math.min(2, Math.sqrt(4200000 / Math.max(1, innerWidth * innerHeight)));
  const pixelRatio = isShowingHero && settings.adaptive && !lowSpecMode
    ? Math.max(renderPixelRatio, previewRatio)
    : renderPixelRatio;
  const scale = 100 / (pixelRatio * settings.scale * adaptiveScale);
  if (engine.getHardwareScalingLevel() !== scale) engine.setHardwareScalingLevel(scale);
}
function adaptResolution(running: boolean) {
  // Change only the 3D framebuffer after a sustained deficit, with headroom before going up.
  if (!running || !settings.adaptive) {
    if (adaptiveScale !== 1) {
      adaptiveScale = 1;
      applyResolution();
    }
    nextScaleCheck = 0;
    return;
  }
  const now = performance.now();
  if (!nextScaleCheck) nextScaleCheck = now + 2400;
  if (now < nextScaleCheck || document.hidden) return;
  nextScaleCheck = now + 2500;
  const fps = engine.getFps();
  if (fps < 45 && adaptiveScale > .65) {
    adaptiveScale = Math.max(.65, adaptiveScale - .18);
    applyResolution();
  } else if (fps > 56 && adaptiveScale < 1) {
    adaptiveScale = Math.min(1, adaptiveScale + .09);
    applyResolution();
  }
}
applyResolution();
const scene = new Scene(engine);
(canvas as any).engine = engine;
(canvas as any).scene = scene;
scene.clearColor = new Color4(0.13, 0.16, 0.17, 1);
const CAMERA_ALPHA = -Math.PI / 2;
const CAMERA_BETA = isPvpMode ? .62 : .9;
// PvP's rectangular Blade Gorge is substantially wider than the co-op arena.
// Keep its full playable bounds visible instead of inheriting the closer hero camera.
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

const sanctum = isPvpMode ? null : createSanctum(scene, lowSpecMode);
const pvpStartGates: Mesh[] = [];
let pvpGateAnimationStartedAt: number | null = null;
let updatePvpTerrain: ReturnType<typeof installPvpTerrain> | undefined;
if (isPvpMode) {
  const firstArenaMesh = scene.meshes.length;
  buildUnifiedPvpArena();
  updatePvpTerrain = installPvpTerrain(scene, firstArenaMesh);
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
  const dirt=mat("pvp-dirt",new Color3(.47,.23,.13));
  const darkDirt=mat("pvp-dark-dirt",new Color3(.31,.13,.075));
  const bridgeMat=mat("pvp-bridge",new Color3(.43,.33,.24));
  const rockMat=mat("pvp-rim-rock",new Color3(.27,.19,.22));
  const rockHighlight=mat("pvp-rim-rock-highlight",new Color3(.4,.27,.28));
  const metalMat=mat("pvp-dark-metal",new Color3(.16,.17,.2));
  const boneMat=mat("pvp-bone",new Color3(.72,.61,.43));

  const canyonFloor=MeshBuilder.CreateGround("pvp-canyon-floor",{width:88,height:58,subdivisions:2},scene);canyonFloor.position.y=-.42;canyonFloor.material=rockMat;
  const boundary=createPvpArenaBoundary();
  const floor=createPvpArenaGround("lower-arena",boundary,0,dirt);floor.receiveShadows=true;
  const floorInset=createPvpArenaGround("lower-arena-inset",createPvpArenaBoundary(27.8,15.8),.012,darkDirt);floorInset.receiveShadows=true;
  for(let index=0;index<14;index++){
    const side=index%2?-1:1;const lane=Math.floor(index/2);
    const scar=MeshBuilder.CreateBox(`ground-scar-${index}`,{width:2.3+(index%3)*.7,depth:.09,height:.025},scene);
    scar.position.set(side*(4.5+lane*2.7),.035,(index%4-1.5)*5.1);scar.rotation.y=(index%5-.8)*.31;scar.material=rockMat;scar.isPickable=false;
  }
  const bridge=MeshBuilder.CreateBox("high-bridge",{width:36,depth:8,height:.75},scene);bridge.position.y=4.65;bridge.material=bridgeMat;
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
  for(let i=0;i<boundary.length;i++){
    const point=boundary[i];const next=boundary[(i+1)%boundary.length];
    const dx=next.x-point.x;const dz=next.z-point.z;
    const midpoint=new Vector3((point.x+next.x)/2,0,(point.z+next.z)/2);
    const outward=midpoint.normalizeToNew();
    const ledge=MeshBuilder.CreateBox(`rim-ledge-${i}`,{width:Math.hypot(dx,dz)+.28,depth:1.15,height:.58},scene);
    ledge.position.set(midpoint.x+outward.x*.5,.05,midpoint.z+outward.z*.5);ledge.rotation.y=-Math.atan2(dz,dx);ledge.material=i%2?rockMat:rockHighlight;ledge.receiveShadows=true;
    const rock=MeshBuilder.CreatePolyhedron(`rim-rock-${i}`,{type:i%2,size:1.15+(i%5)*.19},scene);
    rock.position.set(point.x+outward.x*.62,.38,point.z+outward.z*.62);rock.scaling.y=1.15+(i%3)*.2;rock.rotation.y=Math.atan2(outward.x,outward.z);rock.material=i%4===0?rockHighlight:rockMat;
    const height=3.1+(i%6)*.58;
    const spike=MeshBuilder.CreateCylinder(`rim-spike-${i}`,{diameterTop:0,diameterBottom:.58+(i%3)*.12,height,tessellation:5},scene);
    spike.position.set(point.x+outward.x*1.05,height/2-.05,point.z+outward.z*1.05);
    spike.rotation.z=-outward.x*.34;spike.rotation.x=outward.z*.34;spike.rotation.y=Math.atan2(outward.x,outward.z);spike.material=i%5===0?boneMat:rockHighlight;
    if(i%4===0){const ridge=MeshBuilder.CreatePolyhedron(`outer-ridge-${i}`,{type:(i/4)%2,size:1.65+(i%3)*.18},scene);ridge.position.set(point.x+outward.x*3.4,-.2,point.z+outward.z*3.4);ridge.scaling.set(1.2,1.35+(i%3)*.16,1.05);ridge.rotation.y=i*.73;ridge.material=rockMat;}
  }

  for(const [side,color] of [[-1,new Color3(.12,.38,.85)],[1,new Color3(.8,.12,.08)]] as const){
    const spawnMark=MeshBuilder.CreateTorus(`spawn-mark-${side}`,{diameter:5.3,thickness:.14,tessellation:32},scene);spawnMark.position.set(side*25,.08,0);const spawnMat=mat(`spawn-mark-${side}-mat`,color);spawnMat.emissiveColor=color.scale(.45);spawnMark.material=spawnMat;
  }

  const flames:Array<{mesh:Mesh;phase:number}>=[];
  const smoke:Array<{mesh:Mesh;phase:number;baseX:number;baseZ:number;size:number;drift:number}>=[];
  const brazierPositions:Array<[number,number,number]>=[[-27,0,-11],[-27,0,11],[27,0,-11],[27,0,11],[-15,5.35,-4.8],[-15,5.35,4.8],[15,5.35,-4.8],[15,5.35,4.8]];
  for(const [index,[x,y,z]] of brazierPositions.entries()){
    const root=new TransformNode(`brazier-${index}`,scene);root.position.set(x,y,z);
    const post=MeshBuilder.CreateCylinder(`brazier-post-${x}-${z}`,{diameterTop:.18,diameterBottom:.26,height:2.35,tessellation:7},scene);post.parent=root;post.position.y=1.12;post.material=mat(`brazier-post-${x}-${z}-mat`,new Color3(.21,.12,.06));post.isPickable=false;
    const bowl=MeshBuilder.CreateCylinder(`brazier-bowl-${x}-${z}`,{diameterTop:.72,diameterBottom:.38,height:.28,tessellation:8},scene);bowl.parent=root;bowl.position.y=2.3;bowl.material=mat(`brazier-bowl-${x}-${z}-mat`,new Color3(.22,.23,.23));bowl.isPickable=false;
    const ember=MeshBuilder.CreateSphere(`brazier-ember-${x}-${z}`,{diameter:.48,segments:6},scene);ember.parent=root;ember.position.y=2.5;const emberMat=mat(`brazier-ember-${x}-${z}-mat`,new Color3(1,.78,.08));emberMat.emissiveColor=new Color3(1,.2,.015);ember.material=emberMat;ember.isPickable=false;
    for(let layer=0;layer<2;layer++){const flame=MeshBuilder.CreatePolyhedron(`brazier-flame-${x}-${z}-${layer}`,{type:layer?1:2,size:layer?.3:.42},scene);flame.parent=root;flame.position.set(layer?.08:-.05,2.72+layer*.16,layer?-.03:.04);const flameMat=transparentMat(`brazier-flame-${x}-${z}-${layer}-mat`,layer?new Color3(1,.78,.08):new Color3(1,.2,.015),.94);flameMat.emissiveColor=layer?new Color3(1,.78,.08):new Color3(1,.2,.015);flame.material=flameMat;flame.isPickable=false;flames.push({mesh:flame,phase:index*.71+layer*1.9});}
    const smokeCount=lowSpecMode?2:4;
    for(let puff=0;puff<smokeCount;puff++){const size=.26+(puff%3)*.07;const cloud=MeshBuilder.CreateBox(`brazier-smoke-${x}-${z}-${puff}`,{size:1},scene);const baseX=(puff%2?1:-1)*(.035+(puff%3)*.025);const baseZ=((puff+1)%3-1)*.055;cloud.parent=root;cloud.position.set(baseX,3.02,baseZ);cloud.scaling.set(size,size*.78,size);const shade=.13+(puff%3)*.025;cloud.material=transparentMat(`brazier-smoke-${x}-${z}-${puff}-mat`,new Color3(shade,shade*.94,shade*.88),0);cloud.isPickable=false;smoke.push({mesh:cloud,phase:(index*.137+puff/smokeCount)%1,baseX,baseZ,size,drift:(puff%2?1:-1)*(.22+(puff%3)*.07)});}
  }
  scene.onBeforeRenderObservable.add(()=>{const time=performance.now()/1000;for(const entry of flames){const flicker=.9+Math.sin(time*8.5+entry.phase)*.12+Math.sin(time*13+entry.phase*1.7)*.06;entry.mesh.scaling.set(.88+flicker*.08,flicker,.88+flicker*.08);entry.mesh.rotation.y+=.025;}for(const entry of smoke){const cycle=(time*.19+entry.phase)%1;const billow=Math.sin(cycle*Math.PI);entry.mesh.position.y=3.02+cycle*2.65;entry.mesh.position.x=entry.baseX+entry.drift*cycle+Math.sin(time*1.15+entry.phase*17)*(.035+cycle*.11);entry.mesh.position.z=entry.baseZ+Math.cos(time*.82+entry.phase*13)*(.025+cycle*.08);const spread=entry.size*(.82+cycle*1.85);entry.mesh.scaling.set(spread*(1+Math.sin(entry.phase*31)*.12),spread*(.72+cycle*.38),spread);entry.mesh.rotation.x=cycle*.7+entry.phase;(entry.mesh.material as StandardMaterial).alpha=billow*(1-cycle)*.22;}});

  for(const side of [-1,1]){
    const gate=MeshBuilder.CreateBox(`gate-${side}`,{width:.8,height:6.5,depth:10},scene);
    gate.position.set(side*24.7,3.25,0);
    gate.rotation.set(0,0,0);
    gate.rotationQuaternion=null;
    gate.material=mat(`gate-${side}-mat`,side<0?new Color3(.08,.2,.42):new Color3(.48,.08,.06));
    pvpStartGates.push(gate);
  }
}

function animatePvpStartGates() {
  if (!isPvpMode || !pvpStartGates.length) return;
  if (state) updatePvpTerrain?.(state as unknown as PvpState);
  if (state?.matchState === "lobby") {
    for (const gate of pvpStartGates) {
      gate.setEnabled(true);
      gate.position.y=3.25;
      gate.visibility=1;
    }
    return;
  }
  if (pvpGateAnimationStartedAt===null) {
    if (state?.matchState === "running" && !state.wave.nextWaveIn)
      for (const gate of pvpStartGates) gate.setEnabled(false);
    return;
  }
  const progress=Math.min(1,(performance.now()-pvpGateAnimationStartedAt)/1400);
  const eased=1-Math.pow(1-progress,3);
  for (const gate of pvpStartGates) {
    gate.position.y=3.25+eased*8;
    gate.visibility=1-eased;
    if(progress>=1)gate.setEnabled(false);
  }
}

const burst = createParticles(scene,lowSpecMode);
const configuredWsUrl = import.meta.env.VITE_WS_URL as string | undefined;
const defaultWsUrl = `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;
let ws: WebSocket;
const sendQueue: unknown[] = [];
let state: Snapshot | null = null;
let previousState: Snapshot | null = null;
let snapshotReceivedAt = 0;
let uiDirty = true;
let lastUiRenderAt = 0;
let staticWorldDirty = true;
let lastStaticWorldSignature = "";
const meshes = new Map<string, TransformNode>();
const mapMeshes = new Map<string, TransformNode>();
const groundEffectMeshes = new Map<string, TransformNode>();
const enemyBars = new Map<string, HTMLElement>();
const playerNameLabels = new Map<string, HTMLElement>();
const input = { up: false, down: false, left: false, right: false };
const autoSwings = new Map<string, number>();
const autoSwingHands = new Map<string, "left" | "right">();
const spinVisuals = new Map<string, number>();
let lastEventId = 0;
let lastUpgradeSignature = "";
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
let lastPlayerFootstepAt = 0;
let lastEnemyFoleyAt = 0;
let lastSpotCueAt = -Infinity;
let lastDangerCueAt = -Infinity;
let reconnectTimer: number | null = null;
let reconnectDelay = 1000;
let hoveredAbilityId: string | null = null;
let hoverRangeRing: Mesh | null = null;
let localPlayerName: string | null = null;
let optimisticAllyTargetId: string | null = null;
let lastClassPreviewInfoSignature = "";
let lobbyStatsOpen = false;
let castBarVisualProgress = 0;
let visualCastAbilityId = "";
let autoAttackVisualProgress = 0;
let statsPanelExpanded = false;
let lastCanvasFilter = "";
const LEVEL_XP_THRESHOLDS = [100, 180, 280, 420, 600, 820, 1080, 1380, 1720, 2100, 2520];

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
  if (pvp?.preparation) unavailable = "Wait for the gates to open";
  else if (pvp?.players[state.you].stunned) unavailable = "Stunned";
  else if (me.casting) unavailable = "Already casting";
  else if (cooldown > 0) unavailable = `On cooldown · ${cooldown.toFixed(1)} s`;
  else if (me.globalCooldown > 0) unavailable = `Global cooldown · ${me.globalCooldown.toFixed(1)} s`;
  else if (shortfall > 0) unavailable = `${formatResourceAmount(shortfall)} more ${resourceLabel(me.resourceType)} required`;
  return { origin: me.position, map: state.mapObjects, arenaRadius: state.arenaRadius, pvp, unavailable };
}, (abilitySlot, groundPosition) => send({ type: "cast_ability", abilitySlot, groundPosition }));

const orbit = installOrbit(camera, canvas, () => state?.matchState === "running", () => !!groundAim.slot, pickTarget);

function isLocalhostOnlyUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const isLoopback = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
    return isLoopback(u.hostname) && !isLoopback(window.location.hostname);
  } catch {
    return false;
  }
}

function getWsUrl(): string {
  const base = configuredWsUrl && !isLocalhostOnlyUrl(configuredWsUrl) ? configuredWsUrl : defaultWsUrl;
  // A reconnect identity belongs to one tab. localStorage is shared between
  // tabs and caused two lobby tabs to repeatedly take over the same player.
  if (isPvpMode) return pvpWsUrl(base);
  const token = sessionStorage.getItem("cooprpg_reconnect_token");
  if (!token) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}token=${encodeURIComponent(token)}`;
}

let stateBeforeDisconnect = false;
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
    if (!isPvpMode) resumeLegacy();
    flushSendQueue();
  });
  ws.addEventListener("message", (event) => {
    document.querySelector<HTMLElement>("#reconnecting")!.hidden = true;
    previousState = state;
    const incoming = adaptPvpSnapshot(JSON.parse(event.data), state) as IncomingSnapshot;
    if (incoming.reconnectToken) {
      sessionStorage.setItem(isPvpMode ? "cooprpg_pvp_reconnect_token" : "cooprpg_reconnect_token", incoming.reconnectToken);
    }
    const incomingHasStatic = incoming.mapObjects !== undefined;
    state = mergeSnapshot(incoming);
    const staticWorldSignature = incomingHasStatic ? worldStaticSignature(state) : lastStaticWorldSignature;
    snapshotReceivedAt = performance.now();
    uiDirty = true;
    const matchStarted = previousState?.matchState === "lobby" && state.matchState === "running";
    const preparationEnded = isPvpMode && (previousState?.wave.nextWaveIn || 0) > 0 && (state.wave.nextWaveIn || 0) <= 0;
    if (isPvpMode && state.matchState === "lobby") pvpGateAnimationStartedAt=null;
    if (preparationEnded) pvpGateAnimationStartedAt=performance.now();
    staticWorldDirty ||= matchStarted || staticWorldSignature !== lastStaticWorldSignature;
    if (matchStarted) lastStaticWorldSignature = "";
    else lastStaticWorldSignature = staticWorldSignature;
    soundtrack?.announcer?.observe(stateBeforeDisconnect ? null : previousState, state);
    stateBeforeDisconnect = false;
    processEvents(state.events);
  });
  ws.addEventListener("close", () => {
    soundtrack?.announcer?.clear();
    stateBeforeDisconnect = true;
    document.querySelector<HTMLElement>("#reconnecting")!.hidden = false;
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

connect();

let abilityDragGesture: { pointerId: number; abilityId: string; x: number; y: number } | null = null;
function setPlayerName(name: string) {
  const input = document.querySelector<HTMLInputElement>("#playerName")!;
  localPlayerName = name.trim().slice(0, 18);
  input.value = localPlayerName;
  send({ type: "set_name", name: localPlayerName });
}

function targetPartyPlayer(playerId: string) {
  if (!state?.players[playerId]) return;
  const me = state.players[state.you];
  const enemyPlayer = isPvpMode && Boolean((me as any)?.team) && (state.players[playerId] as any).team !== (me as any).team;
  optimisticAllyTargetId = enemyPlayer ? null : playerId;
  if (me) {
    me.allyTargetId = enemyPlayer ? null : playerId;
    me.targetId = enemyPlayer ? playerId : null;
  }
  markSelectedPartyFrame(playerId);
  unlockAudio();
  playUiClickSound();
  send({ type: "select_target", targetId: playerId });
}

document.querySelector<HTMLInputElement>("#playerName")!.addEventListener("input", () => {
  setPlayerName(document.querySelector<HTMLInputElement>("#playerName")!.value);
});
document.querySelector<HTMLInputElement>("#playerName")!.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    setPlayerName(document.querySelector<HTMLInputElement>("#playerName")!.value);
    document.querySelector<HTMLInputElement>("#playerName")!.blur();
  }
});

const preparation = prepareHero(send, () => {unlockAudio(); playUiClickSound()});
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
      preparation.resume();
      return;
    }
    // Preview and blessings are applied together once the server accepts the class.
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
  event.preventDefault();
  selectAdjacentClass(event.key==="ArrowRight"?1:-1);
});
const stage=document.querySelector<HTMLElement>(".heroStage")!;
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
  if (!window.confirm("End the current game and return everyone to the lobby?")) return;
  unlockAudio();
  playUiClickSound();
  send({ type: "restart_match" });
});
document.querySelector<HTMLElement>("#party")!.addEventListener("pointerdown", (event) => {
  if ((event.target as HTMLElement).closest(".effectIcon")) return;
  const frame = (event.target as HTMLElement).closest<HTMLElement>(".partyFrame");
  if (!frame?.dataset.id) return;
  event.preventDefault();
  event.stopPropagation();
  targetPartyPlayer(frame.dataset.id);
});

document.querySelector("#nextWave")!.addEventListener("click",()=>send({type:"next_wave_ready",ready:!state?.players[state.you]?.nextWaveReady}));
const hud = document.querySelector<HTMLElement>("#hud")!;
hud.addEventListener("pointerover", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (icon && event.pointerType !== "touch") showEffectTooltip(icon);
});
hud.addEventListener("pointerout", (event) => {
  const icon = (event.target as HTMLElement).closest<HTMLElement>(".effectIcon");
  if (icon && !(event.relatedTarget as HTMLElement | null)?.closest?.(".effectIcon")) hideEffectTooltip();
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
  if (!icon) { hideEffectTooltip(); return; }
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
document.querySelector<HTMLElement>("#lobbyUpgradeChoices")!.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-lobby-upgrade]");
  if (button?.dataset.lobbyUpgrade) {
    unlockAudio();
    playUiClickSound();
    send({ type: "choose_lobby_upgrade", upgradeId: button.dataset.lobbyUpgrade });
  }
});

(function bindClassPreviewStatTooltips() {
  const container = document.querySelector<HTMLElement>("#classPreviewInfo");
  if (!container) return;
  const attach = () => {
    container.querySelectorAll<HTMLElement>("[data-stat-tooltip]").forEach((el) => {
      if (el.dataset.statTooltipBound) return;
      el.dataset.statTooltipBound = "1";
      el.addEventListener("mouseenter", () => {
        if (state?.matchState !== "lobby") return;
        showStatTooltip(el, el.dataset.statTooltip!);
      });
      el.addEventListener("mouseleave", () => {
        if (state?.matchState !== "lobby") return;
        hideStatTooltip();
      });
    });
  };
  attach();
  const observer = new MutationObserver(attach);
  observer.observe(container, { childList: true, subtree: true });
})();
document.querySelector<HTMLButtonElement>("#resetLobbyUpgrades")!.addEventListener("click", () => {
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
    const abilityId = button.dataset.abilityId;
    abilityDragGesture = abilityId ? {
      pointerId: event.pointerId, abilityId, x: event.clientX, y: event.clientY,
    } : null;
  });
  button.addEventListener("mouseenter", () => showAbilityTooltip(button));
  button.addEventListener("mouseleave", hideAbilityTooltip);
  button.addEventListener("dragstart", (event) => {
    const abilityId = button.dataset.abilityId;
    if (!abilityId || !event.dataTransfer) {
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

function updateTouchMovement(event: { clientX: number; clientY: number }) {
  const rect = moveStick.getBoundingClientRect();
  const radius = rect.width * 0.34;
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(dx, dy);
  const scale = distance > radius ? radius / distance : 1;
  moveStickKnob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  stickDirection = distance > radius * .22 ? { x: dx / distance, z: -dy / distance } : null;
  const x = stickDirection?.x ?? 0, z = stickDirection?.z ?? 0;
  // Retain the nearest of eight directions for the keyboard-compatible input.
  const threshold = Math.sin(Math.PI / 8);
  input.left = x < -threshold;
  input.right = x > threshold;
  input.up = z > threshold;
  input.down = z < -threshold;
  send({ type: "input", movement: input });
}

const stopTouchMovement = bindContact(moveStick, {
  includeMouse: true,
  enabled: () => state?.matchState === "running" && !state.players[state.you]?.spectator,
  press(event) { unlockAudio(); updateTouchMovement(event); },
  move: updateTouchMovement,
  release() {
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
bindMobileAction("#cycleEnemy", () => send({ type: "cycle_target", ally: false }));
bindMobileAction("#cycleAlly", () => send({ type: "cycle_target", ally: true }));

function isTypingInTextField(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return (el as HTMLElement).isContentEditable === true;
}

window.addEventListener("keydown", (event) => {
  if (state?.players[state.you]?.spectator) return;
  if (isTypingInTextField() || document.querySelector("dialog[open]")) return;
  if (state?.matchState !== "running") return;
  unlockAudio();
  if (event.code === "Escape" && groundAim.slot) {
    event.preventDefault();
    groundAim.cancel();
    return;
  }
  let movementChanged = false;
  if (event.code === "KeyW") input.up = true;
  if (event.code === "KeyS") input.down = true;
  if (event.code === "KeyA") input.left = true;
  if (event.code === "KeyD") input.right = true;
  movementChanged = ["KeyW", "KeyS", "KeyA", "KeyD"].includes(event.code);
  if (event.code === "Space") send({ type: "jump" });
  if (event.code === "Tab") { event.preventDefault(); send({ type: "cycle_target", ally: event.shiftKey }); }
  const slot = keySlots[event.code];
  if (slot && !event.altKey && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    // Holding a key must not repeatedly arm and cancel placement.
    if (!event.repeat) {
      hideAbilityTooltip();
      cast(slot);
      const button = document.querySelector<HTMLElement>(`#action [data-slot="${slotKeys[slot]}"]`);
      if (button?.dataset.abilityId) button.animate(
        [{ borderColor: "#fff", boxShadow: "0 0 16px #f4c55a, inset 0 0 14px #fff6cd" }, {}],
        { duration: 230 },
      );
    }
  }
  if (movementChanged) send({ type: "input", movement: input });
});
window.addEventListener("keyup", (event) => {
  if (state?.players[state.you]?.spectator) return;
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
  stopTouchMovement();
  input.up=input.down=input.left=input.right=false;
  if(state?.matchState==="running") send({type:"input",movement:input});
}
window.addEventListener("blur",stopMovement);
installSettings(()=>{
  soundtrack?.mix(settings.music,settings.effects,settings.voice);
  if (!settings.adaptive) adaptiveScale = 1;
  applyResolution();
},()=>{orbit.cancel();stopMovement();unlockAudio();playUiClickSound();}, !isPvpMode);
setInterval(() => { if (ws?.readyState === WebSocket.OPEN && state?.matchState === "running" && !state?.players[state.you]?.spectator) send({ type: "input", movement: input }); }, 200);

function pickTarget(x: number, y: number) {
  if (state?.players[state.you]?.spectator) return;
  unlockAudio();
  const pick = scene.pick(x, y, mesh => !!mesh.metadata?.entityId && mesh.isEnabled() && mesh.isPickable && mesh.isVisible);
  const id = pick?.pickedMesh?.metadata?.entityId;
  if (!id) return;
  if (state?.players[id]) {
    targetPartyPlayer(id);
    return;
  }
  optimisticAllyTargetId = null;
  send({ type: "select_target", targetId: id });
}

engine.runRenderLoop(() => {
  const currentState = state;
  const previewing = !isPvpMode && currentState?.matchState === "lobby";
  if (previewing !== isShowingHero) {
    isShowingHero = previewing;
    applyResolution();
  }
  adaptResolution(currentState?.matchState === "running");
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
  renderWorld();
  updateLobbyPreviewPlacement();
  if (currentState?.matchState==="lobby") {scene.render();return;}
  animateWorld();
  animatePvpStartGates();
  groundAim.update();
  updateHoverRangeIndicator();
  updateCastBar();
  updateAutoAttackBar();
  updateOverheadUi();
  scene.render();
});
document.querySelector("#classPreviewInfo")!.innerHTML = `<h2>Choose a class</h2><p>Select a class to preview it and enable Ready.</p>`;
// Keyboard, stick, local facing and network updates use the same camera basis.
function movementDirection() {
  const x = stickDirection?.x ?? Number(input.right) - Number(input.left);
  const z = stickDirection?.z ?? Number(input.up) - Number(input.down);
  const norm = Math.hypot(x, z) || 1;
  const cos = Math.cos(orbit.yaw) / norm, sin = Math.sin(orbit.yaw) / norm;
  return { x: x * cos - z * sin, z: x * sin + z * cos };
}
let lastInputYaw = 0, lastInputAt = 0;
function updateCamera(immediate = false) {
  const portrait = document.body.classList.contains("mobilePortrait");
  const me = state?.players[state.you];
  const playing = state?.matchState === "running";
  const close = isPvpMode && playing && !state?.wave.nextWaveIn && !me?.spectator;
  const radius = close ? (portrait ? 54 : 42) : (portrait ? PORTRAIT_CAMERA_RADIUS : DESKTOP_CAMERA_RADIUS);
  const floor = playing && !me?.spectator ? me?.position.y ?? 0 : 0;
  orbit.update(engine.getDeltaTime(), radius, floor, immediate || !playing);
  // Refresh projection before the world-space HUD, ground reticle and terrain update.
  camera.getViewMatrix();
  if (playing && !me?.spectator && (input.up || input.down || input.left || input.right)
      && Math.abs(orbit.yaw - lastInputYaw) > .003 && performance.now() - lastInputAt >= 45) {
    send({ type: "input", movement: input });
  }
}

function syncResponsiveMode() {
  const viewportWidth = window.visualViewport?.width || window.innerWidth;
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  const touchDevice = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
  const physicalPortrait = window.screen.height >= window.screen.width;
  const mobilePortrait = (viewportWidth <= 900 && viewportHeight >= viewportWidth) || (touchDevice && physicalPortrait);
  document.body.classList.toggle("mobilePortrait", mobilePortrait);
  return mobilePortrait;
}

function resizeGame() {
  applyResolution();
  engine.resize();
  syncResponsiveMode();
  updateCamera(true);
}
window.addEventListener("resize", resizeGame);
window.addEventListener("orientationchange", resizeGame);
window.visualViewport?.addEventListener("resize", resizeGame);
resizeGame();

function renderUi() {
  if (!state) return;
  const mobilePortrait = syncResponsiveMode();
  const touchControls = mobilePortrait || window.matchMedia("(pointer: coarse) and (max-width: 1100px)").matches;
  const me = state.players[state.you];
  const you = state.you;
  const isSpectator = me?.spectator === true;
  const wasLobby = document.body.dataset.mode === "lobby";
  document.body.dataset.mode = state.matchState;
  document.body.dataset.spectator = isSpectator ? "true" : "false";
  document.querySelector<HTMLElement>("#lobby")!.style.display = state.matchState === "lobby" ? "block" : "none";
  document.querySelector<HTMLElement>("#hud")!.style.display = state.matchState === "lobby" ? "none" : "block";
  document.querySelector<HTMLElement>("#classPreviewInfo")!.style.display = !isPvpMode && state.matchState === "lobby" ? "block" : "none";
  const inLobby = state.matchState === "lobby";
  camera.layerMask = inLobby ? LOBBY_LAYER : 0x0fffffff;
  scene.clearColor.a = inLobby ? 0 : 1;
  sanctum?.(!inLobby, state.wave.zone);
  if (!isPvpMode) {
    renderLegacy(state);
    if (inLobby && me && !isSpectator) {
      selectedClassId = me.classId;
      if (classPreview?.metadata?.classId !== (me.classId || "warrior") || (!me.classId && !document.body.classList.contains("choosing"))) updateClassPreview(me.classId || "warrior");
      document.body.classList.toggle("choosing", !me.classId);
    }
    const warnings = (state.groundEffects || []).filter(effect => effect.telegraph && me && !me.dead && !me.spectator && insideZone(effect,me.position));
    if (warnings.length && !document.body.classList.contains("inDanger") && performance.now() - lastDangerCueAt > 900) {
      // Only the endangered player hears the rising cue, once per entry.
      lastDangerCueAt = performance.now();
      gliss(510, 940, 0.125, "triangle", 0.046);
      tone(1230, 0.09, "sine", 0.021, 0.10);
    }
    updateEncounter(state, enemyAbilityNames, warnings, regions[state.wave.zone || "grove"]);
  }
  if (wasLobby && state.matchState !== "lobby") {
    setLobbyStatsOpen(false);
    document.querySelector<HTMLElement>("#statTooltip")!.style.display = "none";
    hideStatTooltip();
  }
  if (classPreview) classPreview.setEnabled(state.matchState === "lobby" && !isSpectator);
  text("countdown", state.countdown ? `Starting in ${Math.ceil(state.countdown)}` : "");
  if (isPvpMode) renderPvpLobby(state as any, send);
  if (!isPvpMode && inLobby) {
    const currentState = state;
    const lobbyPlayerList=document.querySelector<HTMLElement>("#lobbyPlayers")!;
    const roster=Object.values(currentState.players).map(p=>[p.id,p.name,p.classId,p.ready,p.spectator]);
    const rosterKey=JSON.stringify(roster);
    if(lobbyPlayerList.dataset.roster!==rosterKey) {
      lobbyPlayerList.dataset.roster = rosterKey;
      document.body.classList.toggle("groupLobby", roster.length > 1);
      lobbyPlayerList.innerHTML = `<h3 data-testid="lobby-player-count">Players connected: ${Object.keys(currentState.players).length}</h3>` + Object.values(currentState.players).map((p) => {
      const isYou = p.id === you;
      const classes = currentState.classes;
      const className = p.spectator ? "spectator" : p.classId ? classes[p.classId]?.name || p.classId : "choosing class";
      const classLabel = p.spectator ? "spectator" : p.classId || "none";
      const status = p.spectator ? "Spectator" : p.ready ? "Ready" : p.classId ? "Preparing" : "";
      return `<div class="lobbyPlayer${p.ready ? " ready" : ""}${isYou ? " you" : ""}${p.spectator ? " spectator" : ""}" data-testid="lobby-player" data-id="${p.id}">
        <b>${escapeHtml(p.name)}${isYou ? " (you)" : ""}</b>
        <span data-class-label="${classLabel}">${className}</span>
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
    if(me) preparation.render({me, members:Object.values(currentState.players), choices:currentState.upgrades,
      heroName:classInfo[me.classId || "warrior"]?.name || ""});
    document.body.style.setProperty("--selected-class-color", classPresentation[me?.classId || ""]?.color || "#d6b66b");
    if (hasClass && me?.classId) {
      const previewInfoSignature = `${me.classId}|${JSON.stringify(me.stats)}|${Object.keys(state.abilities).length}`;
      if (previewInfoSignature !== lastClassPreviewInfoSignature) {
        renderClassPreviewInfo(me.classId);
        lastClassPreviewInfoSignature = previewInfoSignature;
      }
    }
    const nameInput = document.querySelector<HTMLInputElement>("#playerName")!;
    nameInput.disabled = isSpectator && state.matchState === "lobby";
    const isEditingName = document.activeElement === nameInput;
    if (me && !isEditingName && localPlayerName === null && nameInput.value !== me.name) nameInput.value = me.name;
    if (ws.readyState === WebSocket.OPEN) {
      text("connection", isSpectator ? "Spectator mode — waiting for the next match" : "Connected");
    }
  }
  if (!me) return;
  if (inLobby) {
    if (!wasLobby) {
      groundAim.cancel();
      stopMovement();
      deferUpgrade = false;
      orbit.reset(true);
      lastUpgradeSignature = "";
      text("wave", "Wave 0");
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
  const xpToNextLevel = LEVEL_XP_THRESHOLDS[me.level - 1];
  width("xp", xpToNextLevel ? me.xp / xpToNextLevel : 1);
  text("hpLabel", `HP ${Math.round(me.hp)}/${Math.round(me.maxHealth)}`);
  text("resLabel", `${resourceLabel(me.resourceType)} ${Math.round(me.resource)}/${Math.round(me.maxResource)}`);
  syncEffectGroups(document.querySelector<HTMLElement>("#selfEffects")!, me.activeEffects || [], "self");
  renderStatsPanel(me);
  const nextWaveIn = state.wave.nextWaveIn;
  const enemyCount = `${state.wave.aliveEnemies} ${state.wave.aliveEnemies === 1 ? "enemy" : "enemies"}`;
  if (isPvpMode) {
    renderPvpRound(state as unknown as PvpState, orbit.yaw);
  } else if (state.wave.state === "break" && nextWaveIn != null) {
    text("wave", `Wave ${state.wave.number} cleared • Prepare: ${nextWaveIn.toFixed(1)}s`);
  } else {
    text("wave", `Wave ${state.wave.number} • ${enemyCount}`);
  }
  const selectedAllyId = me.allyTargetId || optimisticAllyTargetId;
  syncPartyFrames(Object.values(state.players).filter((p) => !p.spectator && (!isPvpMode || (p as any).team === (me as any).team)), selectedAllyId);
  const target = me.targetId ? state.enemies[me.targetId] || state.players[me.targetId] : me.allyTargetId ? state.players[me.allyTargetId] : null;
  targetFrame.classList.toggle("bossSelected", !!target && "boss" in target && target.boss && !target.activeEffects?.length);
  if (!groundAim.slot) {
    targetFrame.classList.toggle("idle", !target);
    targetFrame.querySelector<HTMLElement>(".targetSummary")!.textContent = target
      ? `${target.name} ${Math.round(target.hp)}/${Math.round(target.maxHealth)}` : "No target";
  }
  syncEffectGroups(document.querySelector<HTMLElement>("#targetEffects")!, groundAim.slot ? [] : target?.activeEffects || [], "target");
  for (let slot = 1; slot <= MAX_ABILITY_SLOTS; slot++) {
    const abilityId = me.abilities.find((id) => abilitySlot(me, id) === slot);
    const key = slotKeys[slot];
    const btn = document.querySelector<HTMLButtonElement>(`[data-testid="ability-slot-${key}"]`)!;
    const cooldown = abilityId ? me.cooldowns[abilityId] || 0 : 0;
    const globalCooldown = abilityId ? me.globalCooldown || 0 : 0;
    const shownCooldown = Math.max(cooldown, globalCooldown);
    const ability = abilityId ? state.abilities[abilityId] : undefined;
    const resourceShortfall = ability ? abilityResourceShortfall(me, ability) : 0;
    const lacksResource = resourceShortfall > 0;
    if (btn.dataset.abilityId !== (abilityId || "")) {
      btn.style.setProperty("--icon", abilityIcon(abilityId || ""));
      btn.dataset.abilityId = abilityId || "";
    }
    btn.classList.toggle("onCooldown", shownCooldown > 0);
    btn.classList.toggle("globalCooldown", globalCooldown > 0 && cooldown <= globalCooldown);
    btn.classList.toggle("insufficientResource", lacksResource);
    btn.title = lacksResource ? `${formatResourceAmount(resourceShortfall)} more ${resourceLabel(ability?.resourceCost?.type || me.resourceType)} required` : "";
    btn.querySelector<HTMLElement>(".abilityName")!.textContent = ability?.name || "Empty";
    btn.querySelector<HTMLElement>(".cooldownText")!.textContent = shownCooldown > 0 ? formatCooldown(shownCooldown, globalCooldown > 0 && cooldown <= globalCooldown) : "";
    btn.querySelector<HTMLElement>(".cooldownOverlay")!.style.display = shownCooldown > 0 ? "block" : "none";
  }
  // Keep an open tooltip in sync when an upgrade changes the player's CDR.
  if (hoveredAbilityId) {
    const hoveredButton = document.querySelector<HTMLButtonElement>(`#action [data-ability-id="${CSS.escape(hoveredAbilityId)}"]`);
    if (hoveredButton) showAbilityTooltip(hoveredButton);
  }
  const panel = document.querySelector<HTMLElement>("#levelPanel")!;
  const upgradeSignature = `${me.level}-${me.pendingUpgradeCount || 0}-` + me.pendingUpgrades.map((u) => u.id).join(",");
  if (upgradeSignature !== lastUpgradeSignature) {
    // Don't cover the player with a full-width menu mid-fight.
    if (touchControls && state.wave.state === "active" && me.pendingUpgrades.length) deferUpgrade = true;
    panel.innerHTML = me.pendingUpgrades.length ? (() => {
      const stats = me.pendingUpgrades.filter((u) => u.choiceType !== "spell");
      const spells = me.pendingUpgrades.filter((u) => u.choiceType === "spell");
      return `<h2>Level ${me.level} · Choose Upgrade</h2><p>${(me.pendingUpgradeCount || 0) > 1 ? me.pendingUpgradeCount+" choices left" : "Improve a stat or learn an ability."}</p>` +
        `<div class="upgradeColumns">` +
        `<div class="upgradeCol"><div class="upgradeColTitle">Stats</div>${stats.map((u) => renderLevelChoice(u)).join("")}</div>` +
        `<div class="upgradeCol"><div class="upgradeColTitle">Abilities</div>${spells.map((u) => renderLevelChoice(u)).join("")}</div>` +
        `</div>`;
    })() : "";
    lastUpgradeSignature = upgradeSignature;
    upgradeChoiceInFlight = false;
  }
  const upgradeToggle=document.querySelector<HTMLButtonElement>("#learnLater")!;
  if(!me.pendingUpgrades.length || state.matchState!=="running") deferUpgrade=false;
  upgradeToggle.hidden=!me.pendingUpgrades.length || state.matchState!=="running" || !!me.spectator;
  upgradeToggle.textContent=deferUpgrade ? "Spend upgrade" : "Choose later";
  panel.style.display = !upgradeToggle.hidden && !deferUpgrade ? "block" : "none";
  const end = document.querySelector<HTMLElement>("#end")!;
  const endTitle = document.querySelector<HTMLElement>("#endTitle")!;
  const restartButton = document.querySelector<HTMLButtonElement>("#restart")!;
  const endMatchButton = document.querySelector<HTMLButtonElement>("#endMatch")!;
  if (!isPvpMode || state.matchState !== "victory")
    endTitle.textContent = state.matchState === "victory" ? "Victory" : state.matchState === "defeat" ? "Wipe" : "";
  restartButton.style.display = "inline-block";
  endMatchButton.style.display = state.matchState === "running" && !isSpectator && !(isPvpMode && me.dead) ? "inline-block" : "none";
  end.style.display = endTitle.textContent ? "grid" : "none";
  const scoreboard = document.querySelector<HTMLElement>("#endScoreboard")!;
  scoreboard.innerHTML = endTitle.textContent ? renderScoreboard(state.matchStats, state.players, state.you) : "";
  if (isPvpMode && state.matchState === "victory") {
    const pvp = state as unknown as PvpState;
    playMatchStateSound(pvp.winner === "draw" || isSpectator ? "draw" : pvp.winner === pvp.players[you].team ? "victory" : "defeat");
  } else playMatchStateSound(state.matchState);
}

function mergeSnapshot(incoming: IncomingSnapshot): Snapshot {
  return {
    ...incoming,
    arenaRadius: incoming.arenaRadius ?? state?.arenaRadius,
    enemyVision: incoming.enemyVision ?? state?.enemyVision,
    mapObjects: incoming.mapObjects ?? state?.mapObjects ?? [],
    abilities: incoming.abilities ?? state?.abilities ?? {},
    classes: incoming.classes ?? state?.classes ?? {},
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

function interpolatedPosition(id: string, current: Vec, kind: "player" | "enemy"): Vec {
  const previous = kind === "player" ? previousState?.players[id]?.position : previousState?.enemies[id]?.position;
  if (!previous || !snapshotReceivedAt) return current;
  const alpha = Math.min(1, Math.max(0, (performance.now() - snapshotReceivedAt) / SNAPSHOT_INTERVAL_MS));
  return {
    x: previous.x + (current.x - previous.x) * alpha,
    z: previous.z + (current.z - previous.z) * alpha
  };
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

function renderStatsPanel(me: PlayerState) {
  const panel = document.querySelector<HTMLElement>("#statsPanel")!;
  const toggle = document.querySelector<HTMLButtonElement>("#statsToggle")!;
  const content = document.querySelector<HTMLElement>("#statsContent")!;
  const orderedStats = ["maxHealth", "maxResource", "attackPower", "spellPower", "armor", "resistance", "critChance", "critMultiplier", "moveSpeed", "resourceRegen", "resourceCostMultiplier", "autoAttackDamage", "autoAttackInterval", "autoAttackRange", "cooldownReduction", "castSpeed"];
  panel.classList.toggle("expanded", statsPanelExpanded);
  toggle.setAttribute("aria-expanded", String(statsPanelExpanded));
  toggle.querySelector("b")!.textContent = statsPanelExpanded ? "›" : "‹";
  content.hidden = !statsPanelExpanded;
  content.innerHTML = orderedStats.map((stat) => {
    const value = me.stats?.[stat];
    if (value === undefined) return "";
    const base = me.baseStats?.[stat];
    const improvement = base !== undefined && value !== base ? formatStatImprovement(stat, value, base) : "";
    return `<div class="statRow"><span>${statLabel(stat)}</span><b>${formatStat(stat, value)}${improvement ? ` <em class="statImprovement">${improvement}</em>` : ""}</b></div>`;
  }).join("");
}

document.querySelector<HTMLElement>("#statsPanel")!.addEventListener("click", (event) => {
  if (!(event.target as HTMLElement).closest("#statsToggle")) return;
  statsPanelExpanded = !statsPanelExpanded;
  const me = state?.players[state.you];
  if (me) renderStatsPanel(me);
});

function renderScoreboard(matchStats: Record<string, MatchStats>, players: Record<string, PlayerState>, you: string) {
  const rows = Object.entries(matchStats).sort(([, a], [, b]) => b.damageDealt - a.damageDealt || b.healingDone - a.healingDone);
  return `<table class="scoreboardTable">
    <thead>
      <tr>
        <th>Player</th>
        <th>Role</th>
        <th class="num">Level</th>
        <th class="num">Kills</th>
        <th class="num">Deaths</th>
        <th class="num">Damage</th>
        <th class="num">Healing</th>
        <th class="num">Taken</th>
        <th class="num">Biggest Hit</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(([id, s]) => {
        const isYou = id === you;
        const role = s.spectator ? "Spectator" : s.classId ? (state?.classes[s.classId]?.name || s.classId) : "—";
        return `<tr class="${s.spectator ? "spectatorRow" : ""}${isYou ? " youRow" : ""}">
          <td><b>${escapeHtml(s.name)}</b>${isYou ? " (you)" : ""}</td>
          <td>${role}</td>
          <td class="num">${s.level}</td>
          <td class="num">${s.kills}</td>
          <td class="num">${s.deaths}</td>
          <td class="num damage">${formatScoreboardNumber(s.damageDealt)}</td>
          <td class="num heal">${formatScoreboardNumber(s.healingDone)}</td>
          <td class="num taken">${formatScoreboardNumber(s.damageTaken)}</td>
          <td class="num crit">${formatScoreboardNumber(s.biggestHit)}</td>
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

function renderLevelChoice(choice: Upgrade) {
  if (choice.choiceType === "spell" && choice.abilityId && state?.abilities[choice.abilityId]) {
    const ability = state.abilities[choice.abilityId];
    return `<button class="spellChoice" data-upgrade="${choice.id}"><b>${choice.name}</b><span>${ability.description || choice.description || abilityDescription(choice.abilityId)}</span></button>`;
  }
  return `<button data-upgrade="${choice.id}">${choice.name}</button>`;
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
    frame.querySelector<HTMLElement>(".partyName")!.textContent = player.name;
    frame.querySelector<HTMLElement>(".partyClass")!.textContent = player.classId || "No class";
    frame.querySelector<HTMLElement>(".partyHealth > span")!.style.width = `${Math.max(0, player.hp / player.maxHealth * 100)}%`;
    frame.querySelector<HTMLElement>(".partyHealth .partyMeterLabel")!.textContent = `HP ${Math.round(player.hp)}/${Math.round(player.maxHealth)}`;
    const resource = frame.querySelector<HTMLElement>(".partyResource")!;
    const resourcePercent = player.maxResource > 0 ? Math.max(0, Math.min(100, player.resource / player.maxResource * 100)) : 0;
    resource.querySelector<HTMLElement>(":scope > span")!.style.width = `${resourcePercent}%`;
    resource.querySelector<HTMLElement>(".partyMeterLabel")!.textContent = `${resourceLabel(player.resourceType)} ${Math.round(player.resource)}/${Math.round(player.maxResource)}`;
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
    container.innerHTML = renderEffectGroups(active, context);
    container.dataset.effectSignature = signature;
  }
  const byId = new Map(active.map((effect) => [effect.id, effect]));
  container.querySelectorAll<HTMLElement>(".effectIcon").forEach((icon) => {
    const effect = byId.get(icon.dataset.effectId || "");
    if (!effect) return;
    icon.dataset.remaining = String(effect.remaining ?? "");
    icon.querySelector<HTMLElement>(".effectTimer")!.textContent = effect.permanent ? "∞" : formatEffectTime(effect.remaining || 0);
  });
}

function renderEffectIcon(effect: ActiveEffect) {
  const ability = state?.abilities[effect.abilityId];
  const name = ability?.name || effect.abilityId.replaceAll("_", " ");
  const timer = effect.permanent ? "∞" : formatEffectTime(effect.remaining || 0);
  const icon = effectIcon(effect.abilityId);
  return `<span class="effectIcon effectIcon--${effect.kind}" tabindex="0" role="img" data-testid="effect-icon" data-effect-id="${escapeHtml(effect.id)}" data-ability-id="${escapeHtml(effect.abilityId)}" data-source-id="${escapeHtml(effect.sourceId)}" data-kind="${effect.kind}" data-remaining="${effect.remaining ?? ""}" data-permanent="${effect.permanent}" aria-label="${escapeHtml(name)}, ${effect.kind}">
    <span class="effectArt" style="--effect-hue:${icon.hue}">${icon.symbol}</span>
    <b class="effectTimer">${timer}</b>${effect.stacks > 1 ? `<i class="effectStacks">${effect.stacks}</i>` : ""}
  </span>`;
}

function formatEffectTime(seconds: number) {
  if (seconds < 10) return seconds.toFixed(1);
  if (seconds < 60) return String(Math.ceil(seconds));
  return `${Math.floor(seconds / 60)}m`;
}

function effectIcon(id: string) {
  const rules: Array<[RegExp, string, number]> = [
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

function markSelectedPartyFrame(playerId: string) {
  document.querySelectorAll<HTMLElement>("#party .partyFrame").forEach((frame) => {
    const selected = frame.dataset.id === playerId;
    frame.classList.toggle("selectedTarget", selected);
    frame.setAttribute("aria-pressed", String(selected));
  });
}

function abilitySlot(player: PlayerState, abilityId: string) {
  return player.abilitySlots?.[abilityId] ?? state?.abilities[abilityId]?.slot;
}

function slotNumber(slot: string | undefined) {
  const index = slotKeys.indexOf(slot || "");
  return index > 0 ? index : NaN;
}

function resourceLabel(resourceType: string | null) {
  if (!resourceType) return "Resource";
  return resourceType.charAt(0).toUpperCase() + resourceType.slice(1);
}

function statLabel(stat: string) {
  const labels: Record<string, string> = {
    maxHealth: "Max HP",
    maxResource: "Max Resource",
    attackPower: "Attack Power",
    spellPower: "Spell Power",
    armor: "Armor",
    resistance: "Resistance",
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
    body: "Boosts your auto attack and every physical ability that scales with it.",
    formula: "Auto attack: damage = autoAttackDamage + max(attackPower × 0.35, spellPower × 0.2).\nEach physical effect: final += attackPower × its coefficient.",
    usedBy: ["Strike", "Taunting Blow", "Whirlwind", "Concussive Slam", "Charge", "Thunder Clap", "Power Shot", "Quick Shot", "Multishot", "Snare Trap", "Explosive Shot", "Arrow Barrage", "Backstep", "Poisoned Blades", "Kidney Shot", "Blade Flurry", "Eviscerate", "Maul", "Rake"]
  },
  spellPower: {
    title: "Spell Power",
    body: "Boosts spell damage, healing, HoTs, DoTs and shields that scale with it.",
    formula: "Each spell effect: final += spellPower × its coefficient.\nAuto attack: damage = autoAttackDamage + max(attackPower × 0.35, spellPower × 0.2).",
    usedBy: ["Heal", "Smite", "Renew", "Sanctify", "Barrier", "Resurrection", "Shadow Word: Pain", "Firebolt", "Frostbolt", "Frost Nova", "Meteor", "Arcane Blast", "Arcane Missiles", "Moonfire", "Rejuvenation"]
  },
  armor: {
    title: "Armor",
    body: "Reduces physical damage you take.",
    formula: "Physical damage taken = raw × 100 / (100 + armor).\nEach point of armor is worth more the lower your total is."
  },
  resistance: {
    title: "Resistance",
    body: "Reduces magical damage you take.",
    formula: "Magical damage taken = raw × 100 / (100 + resistance)."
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
    body: "Base damage of your auto attack before stat scaling.",
    formula: "Final auto damage = autoAttackDamage + max(attackPower × 0.35, spellPower × 0.2), then crit / mitigation."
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
  return STAT_DESCRIPTIONS[stat] || { title: statLabel(stat), body: "", formula: "" };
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

function formatCooldown(value: number, global: boolean) {
  if (global && value < 1) return value.toFixed(1);
  return `${Math.ceil(value)}`;
}

let failureTimer = 0;
function processEvents(events: CombatEvent[]) {
  if (!state) return;
  for (const event of events) {
    if (!event.id || event.id <= lastEventId) continue;
    lastEventId = event.id;
    if (event.sourceId === state.you) {
      groundAim.result(event);
      const alert = document.querySelector<HTMLElement>("#castFailure")!;
      const spell = state.abilities[event.abilityId || ""];
      if (spell && (event.type === "cast_cancelled" || (event.type === "cast_rejected" && spell.targetType !== "ground"))) {
        const reason = event.type === "cast_cancelled" ? "Interrupted by movement" : castFailures[event.status || ""] || "Cannot cast";
        alert.textContent = spell.name + " · " + reason;
        alert.hidden = false;
        window.clearTimeout(failureTimer);
        failureTimer = window.setTimeout(() => (alert.hidden = true), 1550);
      } else if (event.type === "cast_complete" || event.type === "cast") alert.hidden = true;
    }
    if(event.type==="enemy_alert" && event.targetId===state.you && performance.now()-lastSpotCueAt>1150) {
      lastSpotCueAt=performance.now();
      gliss(218,370,.155,"sine",.052);
      tone(445,.15,"triangle",.024,.08);
    }
    if (event.type === "ground_impact" && event.x !== undefined && event.z !== undefined && event.radius && event.abilityId?.match(/^(enemy|boss|arena)_/)) {
      dangerField(scene,"burst-"+event.id,event as Danger,true);
      if (event.sourceId) autoSwings.set(event.sourceId,performance.now()+360);
      playGroundSound(event);
    }
    if (event.type === "cast" && !event.abilityId?.match(/^enemy_(swing|volley|bolt)$/)) { playChargeEffect(event); playCastStartSound(event); }
    if (event.type === "auto_attack") {
      // The target may have died and left the scene in the same snapshot.
      if (sourceClassId(event.sourceId) === "hunter") looseArrow(event);
      playAutoAttackEffect(event);
    }
    if (event.type === "cast_complete") { playCastEffect(event); playSignatureSpellEffect(event); playCastReleaseSound(event); }
    if (event.type === "status") {
      if ((event.abilityId?.includes("whirlwind") || event.abilityId?.includes("blade_flurry")) && event.sourceId) spinVisuals.set(event.sourceId, performance.now() + (event.duration || 3) * 1000);
      playStatusEffect(event); playStatusSound(event);
    }
    if (event.type === "ground_impact" && event.abilityId?.includes("meteor") && event.x !== undefined && event.z !== undefined) {
      const bossMeteor = event.abilityId.includes("boss_triple_meteor");
      meteorStrike(new Vector3(event.x, 0, event.z), 850, bossMeteor ? 6 : 3);
      expandingDisc("enemy-meteor-impact", new Vector3(event.x, 0, event.z), event.radius || 3.5, new Color3(1, 0.16, 0.02), 700, 0.34);
    }
    if (event.type === "ground_impact" && event.abilityId === "enemy_charge" && event.x !== undefined && event.z !== undefined) {
      expandingDisc("enemy-charge-impact", new Vector3(event.x, 0, event.z), event.radius || 2.15, new Color3(1, 0.68, 0.04), 520, 0.3);
    }
    if (event.type === "ground_impact" && event.abilityId === "warrior_heroic_leap" && event.x !== undefined && event.z !== undefined) {
      expandingDisc("heroic-leap-impact", new Vector3(event.x, 0, event.z), event.radius || 3.5, new Color3(1, 0.36, 0.04), 650, 0.38);
    }
    if (event.type === "damage") { if (event.abilityId?.includes("arcane_missiles")) playArcaneMissileTick(event); playImpactEffect(event, false); playHitSound(event); }
    if (event.type === "heal") { playImpactEffect(event, true); playHealSound(event); }
  }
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
  const cost = currentAbilityCost(me, ability);
  const cooldown = effectiveAbilityCooldown(ability, me.stats);
  const effectText = (ability.effects || []).map((effect) => {
    const amount = effect.amount || 0;
    const scaling = effect.scaling;
    const scaled = scaling ? me.stats[scaling.stat] * scaling.coefficient : 0;
    const total = Math.round((amount + scaled) * 10) / 10;
    if (effect.type === "damage") return `Damage: ${total} ${effect.school || ""}${effect.radius ? ` in ${effect.radius}m` : ""}`;
    if (effect.type === "aura_damage") return `Aura damage: ${total} every ${effect.tickInterval || 0}s for ${effect.duration || 0}s`;
    if (effect.type === "dot") return `DoT: ${total} ${effect.school || ""} over ${effect.duration || 0}s${effect.radius ? ` in ${effect.radius}m` : ""}`;
    if (effect.type === "channel_damage") return `Channel: ${total} ${effect.school || ""} every ${effect.tickInterval || 0}s while casting`;
    if (effect.type === "heal") return `Heal: ${total}${effect.radius ? ` in ${effect.radius}m` : ""}`;
    if (effect.type === "heal_percent") return `Heal: ${(effect.percent || 0) * 100}% of max health`;
    if (effect.type === "heal_percent") return `Heal: ${Math.round((effect.percent || 1) * 100)}% max HP`;
    if (effect.type === "hot") return `Heal over time: ${total}/tick for ${effect.duration || 0}s`;
    if (effect.type === "shield") return `Shield: ${total}`;
    if (effect.type === "stun") return `Freeze/Stun: ${effect.duration || 0}s${effect.radius ? ` in ${effect.radius}m` : ""}`;
    if (effect.type === "resource") return `Restore: ${total} resource`;
    if (effect.type === "auto_haste") return `Auto-shot speed x${(effect as any).multiplier || 1} for ${effect.duration || 0}s`;
    if (effect.type === "stat_buff") return `${statLabel(effect.stat || "stat")} x${effect.multiplier || 1} for ${effect.duration || 0}s`;
    if (effect.type === "immobilize") return `Immobilized for ${effect.duration || 0}s`;
    if (effect.type === "trap") return `Trap: ${total} damage, triggers in ${effect.radius || 0}m`;
    if (effect.type === "backstep") return `Backstep: ${total} ${effect.school || "physical"} damage behind the target`;
    if (effect.type === "charge") return `Charge: ${total} ${effect.school || "physical"} damage${effect.stunDuration ? `, stun ${effect.stunDuration}s` : ""}`;
    if (effect.type === "revive") return `Revive: ${total} health`;
    if (effect.type === "stealth") return `Vanish: undetectable for ${effect.duration || 0}s`;
    if (effect.type === "shapeshift") return effect.form ? `Shapeshift: ${effect.form}` : "Return to humanoid form";
    if (effect.type === "slow") return `Slow: ${Math.round((effect.slowPercent || 0) * 100)}% for ${effect.duration || 0}s`;
    return effect.type;
  }).join(" • ");
  const resourceShortfall = abilityResourceShortfall(me, ability);
  const resourceWarning = resourceShortfall > 0
    ? `<div class="resourceWarning">Unavailable: <b>${formatResourceAmount(resourceShortfall)} more ${resourceLabel(ability.resourceCost?.type || me.resourceType)} required</b></div>`
    : "";
  tooltip.innerHTML = `<h3>${ability.name} <kbd>${button.getAttribute("aria-keyshortcuts")?.split(" ").join(" / ")}</kbd></h3><p>${abilityDescription(abilityId)}</p><div>Cost: <b>${cost} ${resourceLabel(ability.resourceCost?.type || "resource")}</b></div><div>Cooldown: <b>${formatAbilityCooldown(cooldown)}</b> • Cast: <b>${ability.castTime || 0}s</b> • Range: <b>${ability.range || "-"}</b></div>${resourceWarning}${effectText ? `<div>${effectText}</div>` : ""}`;
  const rect = button.getBoundingClientRect();
  tooltip.style.left = `${rect.left + rect.width / 2}px`;
  tooltip.style.top = `${rect.top - 12}px`;
  tooltip.style.display = "block";
}

function hideAbilityTooltip() {
  hoveredAbilityId = null;
  hoverRangeRing?.dispose(false,true);
  hoverRangeRing = null;
  document.querySelector<HTMLElement>("#abilityTooltip")!.style.display = "none";
}

function showEffectTooltip(icon: HTMLElement) {
  if (!state) return;
  const abilityId = icon.dataset.abilityId || "";
  const ability = state.abilities[abilityId];
  const kind = icon.dataset.kind === "debuff" ? "Debuff" : "Buff";
  const source = state.players[icon.dataset.sourceId || ""]?.name || "Unknown source";
  const permanent = icon.dataset.permanent === "true";
  const remaining = Number(icon.dataset.remaining || 0);
  const tooltip = document.querySelector<HTMLElement>("#effectTooltip")!;
  tooltip.innerHTML = `<h3>${escapeHtml(ability?.name || abilityId.replaceAll("_", " "))}</h3><b class="effectTooltipKind effectTooltipKind--${kind.toLowerCase()}">${kind}</b><p>${escapeHtml(ability?.description || "Active combat effect.")}</p><div>Source: <b>${escapeHtml(source)}</b></div><div>Remaining: <b>${permanent ? "Permanent" : formatEffectTime(remaining)}</b></div>`;
  const rect = icon.getBoundingClientRect();
  const width = 290;
  tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2))}px`;
  tooltip.style.top = `${Math.min(window.innerHeight - 170, rect.bottom + 8)}px`;
  tooltip.style.display = "block";
}

function hideEffectTooltip() {
  document.querySelector<HTMLElement>("#effectTooltip")!.style.display = "none";
}

function updateHoverRangeIndicator() {
  const me = state ? state.players[state.you] : null;
  const ability = hoveredAbilityId && state ? state.abilities[hoveredAbilityId] : null;
  if (!me || me.spectator || !ability || groundAim.slot || state?.matchState !== "running") {
    hoverRangeRing?.dispose(false,true);
    hoverRangeRing = null;
    return;
  }
  const radius = abilityIndicatorRadius(ability);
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

function abilityIndicatorRadius(ability: Ability) {
  if ((ability.range || 0) > 0) return ability.range || 0;
  return Math.max(0, ...(ability.effects || []).map((effect) => effect.radius || 0));
}

function currentAbilityCost(player: PlayerState, ability: Ability) {
  const cost = ability.resourceCost;
  if (!cost) return 0;
  const multiplier = player.stats.resourceCostMultiplier || 1;
  return Math.round(cost.amount * multiplier * 10) / 10;
}

function abilityResourceShortfall(player: PlayerState, ability: Ability) {
  return Math.max(0, Math.round((currentAbilityCost(player, ability) - player.resource) * 10) / 10);
}

function formatResourceAmount(amount: number) {
  return Number.isInteger(amount) ? `${amount}` : amount.toFixed(1);
}

function effectiveAbilityCooldown(ability: Ability, stats?: Record<string, number>) {
  return Math.max(0, (ability.cooldown || 0) * (1 - (stats?.cooldownReduction || 0)));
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
    mage_blink: "Teleport forward in your facing direction, stopping at the arena edge if you would leave the play area.",
    mage_frostbolt: "Fires an icy bolt that damages and slows the enemy for 3 seconds.",
    mage_frost_nova: "Freeze nearby enemies to the ground for 2 seconds.",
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
    druid_bear_form: "Shift into a bear: much tougher, slower, and better at brawling in melee.",
    druid_cat_form: "Shift into a cat: faster movement, faster claws, and much higher crit pressure.",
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
    paladin_blessing_of_might: "Bless an ally for 1 minute, increasing Attack Power and Spell Power by 12%.",
    warrior_charge: "Rush into melee, slam the enemy, and briefly stun them.",
    warrior_thunder_clap: "Stomp the ground with a thunderous shockwave, damaging and slowing nearby enemies.",
    hunter_arrow_barrage: "Rain a hail of arrows over the target area.",
    hunter_explosive_shot: "Fire an explosive arrow that bursts and burns enemies.",
    priest_resurrection: "Call a fallen ally back to life with holy light.",
    priest_shadow_word_pain: "Brand an enemy with shadow pain over time.",
    mage_ice_block: "Encase yourself in solid ice and absorb huge damage.",
    mage_arcane_missiles: "Channel a volley of arcane bolts into one enemy.",
    rogue_sprint: "Massively increase movement speed for a short time.",
    rogue_eviscerate: "A brutal finishing strike for heavy physical damage."
  };
  return descriptions[abilityId] || "A class ability.";
}

function updateClassPreview(classId: string) {
  previewSpin=0;
  classPreview?.dispose(false, true);
  classPreview = createPreviewModel(classId);
  classPreview.scaling.setAll(0.01);
  classPreview.metadata = { ...(classPreview.metadata || {}), previewStartedAt: performance.now(), classId };
  renderClassPreviewInfo(classId);
  lastClassPreviewInfoSignature = `${classId}|${JSON.stringify(state?.players[state.you]?.stats || {})}|${Object.keys(state?.abilities || {}).length}`;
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
  const presentation = classPresentation[classId];
  const abilitiesHtml = abilities.length
    ? `<div class="classAbilities"><div class="detailSectionTitle"><h3>Signature abilities</h3><span>${abilities.length} total</span></div>${abilities.slice(0, 3).map((a) => renderClassAbility(a)).join("")}${abilities.length > 3 ? `<details><summary>View all ${abilities.length} abilities</summary>${abilities.slice(3).map((a) => renderClassAbility(a)).join("")}</details>` : ""}</div>`
    : "";
  const profileLabels = ["Toughness", "Damage", "Support", "Mobility"];
  const profile = presentation.profile.map((value, index) => `<div class="powerRow"><span>${profileLabels[index]}</span><i><b style="width:${value}%"></b></i><strong>${powerLabel(value)}</strong></div>`).join("");
  document.querySelector("#classPreviewInfo")!.innerHTML = `<div class="classInfoHeader"><span class="classRole">${presentation.role}</span><span class="classFantasy">${presentation.fantasy}</span><h2>${name}</h2><p>${description}</p></div><div class="classPowerProfile"><div class="detailSectionTitle"><h3>Combat profile</h3><span>Level 1</span></div>${profile}</div><details class="statDetails"><summary>Detailed attributes</summary><div class="classStats">${statRows}</div></details>${abilitiesHtml}`;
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
    { label: "Resistance", stat: "resistance" },
    { label: "Crit Chance", stat: "critChance" },
    { label: "Move Speed", stat: "moveSpeed" },
    { label: "Auto Damage", stat: "autoAttackDamage" },
    { label: "Cooldown Reduction", stat: "cooldownReduction" },
    { label: "Cast Speed", stat: "castSpeed" }
  ].filter((row) => currentStats[row.stat] !== undefined).map((row) => {
    const value = currentStats[row.stat];
    const base = baseStats[row.stat];
    const improvement = base !== undefined && value !== base ? formatStatImprovement(row.stat, value, base) : "";
    return `<div data-stat-tooltip="${row.stat}"><span>${row.label}</span><b>${formatStat(row.stat, value)}${improvement ? ` <em class="statImprovement">${improvement}</em>` : ""}</b></div>`;
  }).join("");
}

function renderClassAbility(ability: Ability) {
  const me = state?.players[state.you];
  const key = slotKeys[ability.slot] || String(ability.slot);
  const cost = ability.resourceCost ? `${ability.resourceCost.amount} ${resourceLabel(ability.resourceCost.type)}` : "None";
  const effects = (ability.effects || []).map((effect) => formatAbilityEffectSummary(effect)).filter(Boolean).join(" • ");
  const school = ability.effects?.find((effect) => effect.school)?.school || ability.targetType;
  return `<div class="classAbility"><span class="abilitySigil" style="--icon:${abilityIcon(ability.id)}"></span><div class="abilityCopy">
    <div class="classAbilityHeader"><b>${ability.name}</b><span class="classAbilityKey">${key.toUpperCase()}</span></div>
    <div class="classAbilityTags"><span>${ability.targetType}</span><span>${ability.range || "-"}m</span><span>${formatAbilityCooldown(effectiveAbilityCooldown(ability, me?.stats))} CD</span><span>${ability.castTime || 0}s cast</span><span>${cost}</span></div>
    <p>${ability.description || abilityDescription(ability.id)}</p>
    ${effects ? `<div class="classAbilityEffects"><b>${school}</b> · ${effects}</div>` : ""}</div>
  </div>`;
}

function formatAbilityEffectSummary(effect: NonNullable<Ability["effects"]>[number]) {
  if (effect.type === "damage") return `${effect.amount || 0} ${effect.school || ""} damage${effect.radius ? ` in ${effect.radius}m` : ""}`;
  if (effect.type === "dot") return `${effect.amount || 0} ${effect.school || ""} DoT over ${effect.duration || 0}s`;
  if (effect.type === "channel_damage") return `${effect.amount || 0} ${effect.school || ""} every ${effect.tickInterval || 0}s while casting`;
  if (effect.type === "heal") return `${effect.amount || 0} heal${effect.radius ? ` in ${effect.radius}m` : ""}`;
  if (effect.type === "heal_percent") return `${(effect.percent || 0) * 100}% max-health heal`;
  if (effect.type === "heal_percent") return `${Math.round((effect.percent || 1) * 100)}% max HP heal`;
  if (effect.type === "hot") return `${effect.amount || 0} HoT over ${effect.duration || 0}s`;
  if (effect.type === "shield") return `${effect.amount || 0} shield for ${effect.duration || 0}s`;
  if (effect.type === "stun") return `stun ${effect.duration || 0}s${effect.radius ? ` in ${effect.radius}m` : ""}`;
  if (effect.type === "slow") return `slow ${Math.round((effect.slowPercent || 0) * 100)}% for ${effect.duration || 0}s`;
  if (effect.type === "aura_damage") return `aura ${effect.amount || 0} damage for ${effect.duration || 0}s`;
  if (effect.type === "auto_haste") return `auto attack haste x${effect.multiplier || 1} for ${effect.duration || 0}s`;
  if (effect.type === "stat_buff") return `${effect.stat || "stat"} x${effect.multiplier || 1} for ${effect.duration || 0}s`;
  if (effect.type === "immobilize") return `immobile for ${effect.duration || 0}s`;
  if (effect.type === "trap") return `trap ${effect.radius || 0}m for ${effect.duration || 0}s`;
  if (effect.type === "backstep") return `${effect.amount || 0} backstep damage`;
  if (effect.type === "charge") return `${effect.amount || 0} charge damage${effect.stunDuration ? ` + ${effect.stunDuration}s stun` : ""}`;
  if (effect.type === "revive") return `revive for ${effect.amount || 0} health`;
  if (effect.type === "stealth") return `vanish ${effect.duration || 0}s`;
  if (effect.type === "shapeshift") return effect.form ? `shift into ${effect.form}` : "return to humanoid form";
  return "";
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
    info.scale = Math.min(Math.max(80,bottom-top) / 2.70, space / 2.32) / pixels;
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
  poseHero(classPreview,performance.now()/1000,0,0,0,false,false,"right",true);
}

function createPreviewModel(classId: string) {
  const cls = state?.classes?.[classId];
  const fallback = classInfo[classId];
  const fake: PlayerState = { id: `preview-${classId}`, name: cls?.name || fallback.name, classId, ready: false, hp: 1, maxHealth: 1, resource: 0, maxResource: 1, resourceType: null, level: 1, xp: 0, dead: false, targetId: null, allyTargetId: null, position: { x: 0, z: 0 }, facing: 0, jumping: false, jumpProgress: 0, abilities: [], cooldowns: {}, globalCooldown: 0, autoAttack: { remaining: 0, interval: 1, progress: 0 }, pendingUpgrades: [], stats: {}, casting: null };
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
  const visual = updateSmoothCastBar({ container: cast, fill, label: document.querySelector<HTMLElement>("#castName")!, casting, snapshotReceivedAt, previousProgress: castBarVisualProgress, previousAbilityId: visualCastAbilityId, abilityName: casting ? state?.abilities[casting.abilityId]?.name || "Casting" : "" });
  castBarVisualProgress = visual.progress; visualCastAbilityId = visual.abilityId;
}

function updateAutoAttackBar() {
  const fill = document.querySelector<HTMLElement>("#swing")!;
  const me = state?.players[state.you];
  const canAuto = Boolean(me?.classId);
  if (!me || !canAuto) {
    fill.style.width = "0%";
    autoAttackVisualProgress = 0;
    return;
  }
  const elapsed = Math.max(0, (performance.now() - snapshotReceivedAt) / 1000);
  const interval = Math.max(0.01, me.autoAttack?.interval || 0.01);
  const remaining = Math.max(0, (me.autoAttack?.remaining || 0) - elapsed);
  const progress = Math.max(0, Math.min(1, 1 - remaining / interval));
  autoAttackVisualProgress = progress < autoAttackVisualProgress - 0.2 ? progress : Math.max(autoAttackVisualProgress, progress);
  fill.style.width = `${autoAttackVisualProgress * 100}%`;
}

let groundSnapshot:Snapshot|null = null;
function renderWorld() {
  if (!state) return;
  if (staticWorldDirty) {
    renderMapObjects();
    staticWorldDirty = false;
  }
  if (state !== groundSnapshot) {
    renderGroundEffects();
    groundSnapshot = state;
  }
  if(state.matchState==="lobby"){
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
  const live = new Set([...Object.keys(state.players), ...Object.keys(state.enemies)]);
  for (const [id, node] of meshes) if (!live.has(id)) { node.dispose(false,true); meshes.delete(id); autoSwings.delete(id); autoSwingHands.delete(id); spinVisuals.delete(id); removeEnemyBar(id); }
  const { x: inputDx, z: inputDz } = movementDirection();
  for (const p of Object.values(state.players)) {
    if (p.spectator) {
      const existing = meshes.get(p.id);
      if (existing) { existing.dispose(false,true); meshes.delete(p.id); removePlayerNameLabel(p.id); }
      continue;
    }
    let node = meshes.get(p.id);
    if (node && (node.metadata?.classId !== p.classId || node.metadata?.relic !== p.relic || node.metadata?.form !== (p.form || null))) {
      node.dispose(false,true);
      meshes.delete(p.id);
      node = undefined;
    }
    node ||= createPlayer(p);
    const position = interpolatedPosition(p.id, p.position, "player");
    node.position.x = position.x;
    node.position.z = position.z;
    const jumpElapsed = Math.max(0, (performance.now() - snapshotReceivedAt) / 1000);
    const jumpProgress = p.jumping ? Math.min(1, Math.max(0, p.jumpProgress) + jumpElapsed / JUMP_DURATION_SECONDS) : 1;
    const jumpY = p.jumping ? 4 * jumpProgress * (1 - jumpProgress) * 0.9 : 0;
    const terrainY = Number((p.position as any).y || 0);
    const targetY = p.dead ? terrainY + 0.45 : terrainY + jumpY;
    node.position.y = lerpValue(node.position.y, targetY, p.jumping ? 0.42 : 0.3);
    const concealed = isPvpMode && p.stealthed && (p as any).team !== (state.players[state.you] as any)?.team;
    node.setEnabled(state.matchState !== "lobby" && !concealed);
    const previous = previousState?.players[p.id]?.position;
    const serverDx = previous ? p.position.x - previous.x : 0;
    const serverDz = previous ? p.position.z - previous.z : 0;
    const inputMoving = !p.dead && p.id === state.you && Math.hypot(inputDx, inputDz) > 0;
    const serverMoving = Math.hypot(serverDx, serverDz) > 0.025;
    const moving = !p.dead && (inputMoving || serverMoving);
    let targetFacing = Number(node.metadata?.visualFacing ?? node.rotation.y);
    if (inputMoving) {
      targetFacing = Math.atan2(inputDx, inputDz);
    } else if (serverMoving) {
      targetFacing = Math.atan2(serverDx, serverDz);
    } else {
      targetFacing = p.facing;
    }
    const visualFacing = lerpAngle(Number(node.metadata?.visualFacing ?? node.rotation.y), targetFacing, moving ? 0.28 : 0.16);
    node.rotation.y = visualFacing + Math.PI;
    node.rotation.x = lerpValue(node.rotation.x, p.dead ? Math.PI / 2 : 0, 0.22);
    node.metadata = { ...(node.metadata || {}), x: position.x, z: position.z, moving, visualFacing, entityId: p.id, classId: p.classId, form: p.form || null };
    const targetKind = meTargetKind(p.id);
    updateSelectionRing(node, targetKind === "enemy" ? "enemy" : targetKind === "ally" ? "ally" : p.id === state.you ? "self" : "none");
    updateActiveShield(node, p);
    updateIceBlockVisual(node, p);
    updateSprintTrail(node, p, moving);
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
  // Thin just the fill in large packs. Preserve the edge indicating visual range.
  const sightStrength = Math.max(.38, Math.min(1, Math.sqrt(4 / Math.max(1, enemies.length))));
  for (const e of enemies) {
    const node = meshes.get(e.id) || createEnemy(e);
    const position = interpolatedPosition(e.id, e.position, "enemy");
    node.position.x = position.x;
    node.position.z = position.z;
    node.rotation.y = lerpAngle(node.rotation.y,(e.facing || 0)+Math.PI,.3);
    updateSelectionRing(node, meTargetKind(e.id));
    updateSight(node, e, state.mapObjects, sightStrength, state.mapRevision, state.enemyVision);
  }
  updateCoverHighlights();
}

let lastCoverHighlightAt = 0;
const fadedCoverMaterials = new Map<StandardMaterial, { alpha: number; transparencyMode: number | null }>();

function updateCoverHighlights(force = false) {
  const now = performance.now();
  if (!state || (!force && now - lastCoverHighlightAt < 90)) return;
  lastCoverHighlightAt = now;
  for (const [material, original] of fadedCoverMaterials) {
    material.unfreeze();
    material.alpha = original.alpha;
    material.transparencyMode = original.transparencyMode;
  }
  fadedCoverMaterials.clear();
  for (const node of meshes.values()) {
    for (const mesh of (node.metadata?.coverMeshes || []) as Mesh[]) mesh.renderOutline = false;
  }
  if (state.matchState !== "running") return;
  const occluderIds = new Set<string>();
  for (const [id, node] of meshes) {
    const actor = state.players[id] || state.enemies[id];
    if (!actor || ("spectator" in actor && actor.spectator)) continue;
    const blockers = coverObjectsBetween(node.position);
    if (!blockers.length) continue;
    blockers.forEach((object) => occluderIds.add(object.id));
    for (const mesh of (node.metadata?.coverMeshes || []) as Mesh[]) {
      if (mesh.isDisposed() || !mesh.isVisible) continue;
      mesh.renderOutline = true;
      mesh.outlineColor = new Color3(0.75, 0.92, 1);
      mesh.outlineWidth = 0.055;
    }
  }
  for (const id of occluderIds) {
    const cover = mapMeshes.get(id);
    if (!cover) continue;
    for (const mesh of cover.getChildMeshes() as Mesh[]) {
      if (mesh.name.endsWith("-shadow")) continue;
      const material = mesh.material as StandardMaterial | null;
      if (!material) continue;
      if (!fadedCoverMaterials.has(material)) fadedCoverMaterials.set(material, { alpha: material.alpha, transparencyMode: material.transparencyMode });
      material.unfreeze();
      material.alpha = 0.28;
      material.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
    }
  }
}

function coverObjectsBetween(position: Vector3) {
  const ax = camera.position.x;
  const az = camera.position.z;
  const dx = position.x - ax;
  const dz = position.z - az;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 0.01) return [];
  return (state?.mapObjects || []).filter((object) => {
    if (object.type !== "tree" && object.type !== "rock") return false;
    const t = ((object.x - ax) * dx + (object.z - az) * dz) / lengthSq;
    // A distant tree along the xz projection can be far below the camera ray.
    if (t <= 0 || t >= 1 || (1-t)*Math.sqrt(lengthSq) > (object.type==="tree" ? 5.1 * (object.radius || 1) : 1.65)) return false;
    const closestX = ax + dx * t;
    const closestZ = az + dz * t;
    return Math.hypot(object.x - closestX, object.z - closestZ) < (object.radius || 1) * (object.type === "tree" ? 1.48 : 0.95);
  });
}
(canvas as any).updateCoverHighlights = updateCoverHighlights;

function updateActiveShield(node: TransformNode, player: PlayerState) {
  const existing = cachedChild(node, "activeShield", (mesh) => mesh.name.endsWith("-active-shield"));
  const shieldActive = !player.iceBlocked && (player.shield || 0) > 0 && (player.shieldRemaining || 0) > 0;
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

function updateIceBlockVisual(node: TransformNode, player: PlayerState) {
  const existing = cachedChild(node, "iceBlock", (mesh) => mesh.name.endsWith("-ice-block"));
  if (!player.iceBlocked) {
    existing?.dispose(false,true);
    return;
  }
  if (existing) return;
  const block = MeshBuilder.CreateBox(`${player.id}-ice-block`, { width: 1.45, height: 2.15, depth: 1.45 }, scene);
  block.parent = node;
  block.position.y = 1.02;
  block.rotation.y = Math.PI / 4;
  const material = transparentMat(`${player.id}-ice-block-mat`, new Color3(0.28, 0.9, 1), 0.48);
  material.emissiveColor = new Color3(0.08, 0.45, 0.72);
  block.material = material;
  block.isPickable = false;
  node.metadata.visualCache.iceBlock = block;
}

function updateSprintTrail(node: TransformNode, player: PlayerState, moving: boolean) {
  if (!player.sprinting || !moving) return;
  const now = performance.now();
  if (now - Number(node.metadata?.lastSprintTrailAt || 0) < 70) return;
  node.metadata = { ...(node.metadata || {}), lastSprintTrailAt: now };
  const facing = Number(node.metadata?.visualFacing ?? node.rotation.y);
  const trail = MeshBuilder.CreateBox("rogue-sprint-trail", { width: 0.72, height: 0.035, depth: 1.55 }, scene);
  trail.position.set(node.position.x - Math.sin(facing) * 0.62, 0.12, node.position.z - Math.cos(facing) * 0.62);
  trail.rotation.y = facing;
  const material = transparentMat("rogue-sprint-trail-mat", new Color3(1, 0.05, 0.02), 0.34);
  material.emissiveColor = new Color3(0.72, 0.02, 0.01);
  trail.material = material;
  trail.isPickable = false;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / 420;
    trail.scaling.z = 1 + progress * 0.45;
    material.alpha = Math.max(0, 0.34 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      trail.dispose(false,true);
    }
  });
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
      node = effect.telegraph ? dangerField(scene,effect.id,effect) : createGroundEffect(effect);
      groundEffectMeshes.set(effect.id, node);
    }
    node.position.x = effect.x;
    node.position.y = Number((effect as any).y || 0);
    node.position.z = effect.z;
    node.metadata = { ...(node.metadata || {}), remaining: effect.remaining, sampleTime:snapshotReceivedAt/1000, effectType: effect.type, sourceId: effect.sourceId };
  }
}

function createFivePointStar(name: string, radius: number, color: Color3) {
  const positions = [0, 0, 0];
  const indices: number[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const pointRadius = i % 2 === 0 ? radius : radius * 0.43;
    positions.push(Math.cos(angle) * pointRadius, Math.sin(angle) * pointRadius, 0);
    indices.push(0, i + 1, (i + 1) % 10 + 1);
  }
  const star = new Mesh(name, scene);
  const vertexData = new VertexData();
  vertexData.positions = positions;
  vertexData.indices = indices;
  vertexData.applyToMesh(star);
  const starMat = mat(`${name}-mat`, color);
  starMat.emissiveColor = color;
  starMat.backFaceCulling = false;
  star.material = starMat;
  star.isPickable = false;
  return star;
}

function createGroundEffect(effect: GroundEffect) {
  const root = new TransformNode(effect.id, scene);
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
  } else if (effect.type === "consecration") {
    const lavaGold = new Color3(1, 0.62, 0.05);
    const hotCore = new Color3(1, 0.88, 0.18);
    const ember = new Color3(1, 0.18, 0.02);
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.035, tessellation: 72 }, scene);
    disc.parent = root;
    disc.position.y = 0.045;
    const discMat = transparentMat(`${effect.id}-disc-mat`, lavaGold, 0.34);
    discMat.emissiveColor = lavaGold.scale(0.85);
    disc.material = discMat;
    const core = MeshBuilder.CreateCylinder(`${effect.id}-core`, { diameter: effect.radius * 1.45, height: 0.04, tessellation: 48 }, scene);
    core.parent = root;
    core.position.y = 0.06;
    const coreMat = transparentMat(`${effect.id}-core-mat`, hotCore, 0.24);
    coreMat.emissiveColor = hotCore.scale(0.95);
    core.material = coreMat;
    const cracks: Mesh[] = [];
    for (let i = 0; i < 11; i++) {
      const angle = (Math.PI * 2 * i) / 11 + Math.sin(i * 4.17) * 0.22;
      const length = effect.radius * (0.55 + (i % 4) * 0.1);
      const crack = box(`${effect.id}-crack-${i}`, { width: 0.08 + (i % 3) * 0.025, height: 0.028, depth: length }, ember);
      crack.parent = root;
      crack.position.set(Math.sin(angle) * effect.radius * 0.2, 0.085, Math.cos(angle) * effect.radius * 0.2);
      crack.rotation.y = angle;
      const crackMat = crack.material as StandardMaterial;
      crackMat.emissiveColor = ember.scale(0.9);
      cracks.push(crack);
    }
    const rim = MeshBuilder.CreateTorus(`${effect.id}-rim`, { diameter: effect.radius * 2, thickness: 0.08, tessellation: 72 }, scene);
    rim.parent = root;
    rim.position.y = 0.12;
    rim.rotation.x = Math.PI / 2;
    const rimMat = transparentMat(`${effect.id}-rim-mat`, hotCore, 0.58);
    rimMat.emissiveColor = hotCore;
    rim.material = rimMat;
    root.metadata = { ...(root.metadata || {}), consecration: { discMat, coreMat, rimMat, cracks } };
  } else if (effect.type === "blizzard") {
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.035, tessellation: 64 }, scene);
    disc.parent = root;
    disc.position.y = 0.05;
    const ice = new Color3(0.3, 0.72, 1);
    const discMat = transparentMat(`${effect.id}-disc-mat`, ice, 0.2);
    discMat.emissiveColor = ice.scale(0.55);
    disc.material = discMat;
    const ring = MeshBuilder.CreateTorus(`${effect.id}-ring`, { diameter: effect.radius * 2, thickness: 0.08, tessellation: 64 }, scene);
    ring.parent = root;
    ring.position.y = 0.12;
    ring.rotation.x = Math.PI / 2;
    ring.material = transparentMat(`${effect.id}-ring-mat`, new Color3(0.65, 0.9, 1), 0.65);
    const hail = Array.from({ length: 34 }, (_, i) => {
      const size = 0.18 + (i % 5) * 0.075;
      const block = MeshBuilder.CreatePolyhedron(`${effect.id}-hail-${i}`, { type: i % 2 ? 1 : 2, size }, scene);
      block.parent = root;
      const angle = i * 2.399;
      const distance = effect.radius * (0.15 + ((i * 37) % 80) / 100);
      block.position.set(Math.sin(angle) * distance, 2 + ((i * 53) % 100) / 100 * 8, Math.cos(angle) * distance);
      block.rotation.set(i * 0.41, i * 0.73, i * 0.29);
      const blockMat = transparentMat(`${effect.id}-hail-${i}-mat`, i % 3 ? ice : new Color3(0.72, 0.95, 1), 0.9);
      blockMat.emissiveColor = ice.scale(0.75);
      block.material = blockMat;
      return { block, speed: 7 + (i % 7) * 0.75, spin: 1.5 + (i % 5) * 0.45, seed: i };
    });
    const mist = Array.from({ length: 16 }, (_, i) => {
      const puff = MeshBuilder.CreateSphere(`${effect.id}-mist-${i}`, { diameter: 0.7 + (i % 4) * 0.25, segments: 6 }, scene);
      puff.parent = root;
      const angle = i * 2.17;
      const distance = effect.radius * (0.15 + (i % 5) * 0.17);
      puff.position.set(Math.sin(angle) * distance, 0.18 + (i % 3) * 0.13, Math.cos(angle) * distance);
      puff.material = transparentMat(`${effect.id}-mist-${i}-mat`, new Color3(0.72, 0.9, 1), 0.12);
      return puff;
    });
    const observer = scene.onBeforeRenderObservable.add(() => {
      if (!groundEffectMeshes.has(effect.id)) {
        scene.onBeforeRenderObservable.remove(observer);
        return;
      }
      const dt = scene.getEngine().getDeltaTime() / 1000;
      const now = performance.now() / 1000;
      for (const particle of hail) {
        particle.block.position.y -= particle.speed * dt;
        particle.block.rotation.x += particle.spin * dt;
        particle.block.rotation.z += particle.spin * 0.7 * dt;
        if (particle.block.position.y <= 0.12) {
          particle.block.position.y = 8 + (particle.seed % 5) * 0.55;
          particle.block.position.x += Math.sin(now + particle.seed) * 0.25;
          particle.block.position.z += Math.cos(now * 0.8 + particle.seed) * 0.25;
        }
      }
      mist.forEach((puff, i) => {
        const pulse = 0.82 + Math.sin(now * 2.4 + i) * 0.18;
        puff.scaling.setAll(pulse);
        puff.rotation.y += dt * (i % 2 ? 0.5 : -0.5);
      });
      ring.rotation.z += dt * 0.35;
      discMat.alpha = 0.16 + Math.sin(now * 4) * 0.05;
    });
  } else if (effect.type === "starfall") {
    const astralBlue = new Color3(0.34, 0.62, 1);
    const starlight = new Color3(1, 0.92, 0.48);
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.025, tessellation: 48 }, scene);
    disc.parent = root;
    disc.position.y = 0.045;
    const discMat = transparentMat(`${effect.id}-disc-mat`, astralBlue, 0.1);
    discMat.emissiveColor = astralBlue.scale(0.5);
    disc.material = discMat;
    const ring = MeshBuilder.CreateTorus(`${effect.id}-ring`, { diameter: effect.radius * 2, thickness: 0.07, tessellation: 48 }, scene);
    ring.parent = root;
    ring.position.y = 0.1;
    ring.rotation.x = Math.PI / 2;
    ring.material = transparentMat(`${effect.id}-ring-mat`, astralBlue, 0.45);

    const starCount = lowSpecMode ? 9 : 17;
    const stars = Array.from({ length: starCount }, (_, i) => {
      const star = createFivePointStar(`${effect.id}-star-${i}`, 0.34 + (i % 4) * 0.065, starlight.scale(0.92 + (i % 3) * 0.04));
      star.parent = root;
      const angle = i * 2.399;
      const distance = effect.radius * (0.12 + ((i * 47) % 82) / 100);
      const x = Math.sin(angle) * distance;
      const z = Math.cos(angle) * distance;
      star.position.set(x, 4 + (i % 6) * 1.35, z);
      star.rotation.x = Math.PI / 2.7;

      const trail = MeshBuilder.CreateCylinder(`${effect.id}-trail-${i}`, { diameterTop: 0.025, diameterBottom: 0.16, height: 2.8 + (i % 3) * 0.45, tessellation: 5 }, scene);
      trail.parent = root;
      trail.position.set(x + 0.34, star.position.y + 1.25, z + 0.22);
      trail.rotation.z = -0.2;
      const trailMat = transparentMat(`${effect.id}-trail-${i}-mat`, i % 3 ? astralBlue : starlight, 0.52);
      trailMat.emissiveColor = (i % 3 ? astralBlue : starlight).scale(0.9);
      trail.material = trailMat;

      const impact = MeshBuilder.CreateCylinder(`${effect.id}-impact-${i}`, { diameter: 1, height: 0.025, tessellation: 14 }, scene);
      impact.parent = root;
      impact.position.set(x, 0.07, z);
      const impactMat = transparentMat(`${effect.id}-impact-${i}-mat`, starlight, 0);
      impactMat.emissiveColor = starlight;
      impact.material = impactMat;
      impact.scaling.setAll(0.01);
      return { star, trail, impact, impactMat, speed: 8.5 + (i % 5) * 0.8, seed: i, impactAge: 1 };
    });

    const observer = scene.onBeforeRenderObservable.add(() => {
      if (!groundEffectMeshes.has(effect.id)) {
        scene.onBeforeRenderObservable.remove(observer);
        return;
      }
      const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
      const now = performance.now() / 1000;
      for (const particle of stars) {
        particle.star.position.y -= particle.speed * dt;
        particle.star.position.x -= 1.9 * dt;
        particle.star.position.z -= 1.2 * dt;
        particle.trail.position.y -= particle.speed * dt;
        particle.trail.position.x -= 1.9 * dt;
        particle.trail.position.z -= 1.2 * dt;
        particle.star.rotation.z += dt * (2.2 + particle.seed % 4);
        particle.impactAge += dt * 3.2;
        const impactPulse = Math.max(0, 1 - particle.impactAge);
        particle.impact.scaling.setAll(0.2 + (1 - impactPulse) * 2.4);
        particle.impactMat.alpha = impactPulse * 0.52;
        if (particle.star.position.y <= 0.18) {
          particle.impact.position.x = particle.star.position.x;
          particle.impact.position.z = particle.star.position.z;
          particle.impactAge = 0;
          const angle = particle.seed * 2.399 + now * 0.37;
          const distance = effect.radius * (0.16 + ((particle.seed * 31) % 76) / 100);
          particle.star.position.set(Math.sin(angle) * distance, 8 + (particle.seed % 5) * 1.05, Math.cos(angle) * distance);
          particle.trail.position.set(particle.star.position.x + 0.34, particle.star.position.y + 1.25, particle.star.position.z + 0.22);
        }
      }
      ring.rotation.z += dt * 0.22;
      discMat.alpha = 0.08 + Math.sin(now * 2.8) * 0.025;
    });
  } else if (effect.type === "volley" || effect.type === "flamestrike") {
    const isFire = effect.type === "flamestrike";
    const color = isFire ? new Color3(1, 0.22, 0.02) : new Color3(0.74, 0.54, 0.2);
    const disc = MeshBuilder.CreateCylinder(`${effect.id}-disc`, { diameter: effect.radius * 2, height: 0.035, tessellation: 64 }, scene);
    disc.parent = root;
    disc.position.y = 0.05;
    const discMat = transparentMat(`${effect.id}-disc-mat`, color, 0.2);
    discMat.emissiveColor = color.scale(0.6);
    disc.material = discMat;
    const ring = MeshBuilder.CreateTorus(`${effect.id}-ring`, { diameter: effect.radius * 2, thickness: 0.08, tessellation: 64 }, scene);
    ring.parent = root;
    ring.position.y = 0.12;
    ring.rotation.x = Math.PI / 2;
    ring.material = transparentMat(`${effect.id}-ring-mat`, color, 0.68);
    if (isFire) {
      for (let i = 0; i < 14; i++) {
        const streak = MeshBuilder.CreateCylinder(`${effect.id}-streak-${i}`, { diameter: 0.18, height: 0.8, tessellation: 7 }, scene);
        streak.parent = root;
        const angle = i * Math.PI * 2 / 14;
        const distance = effect.radius * (0.2 + (i % 4) * 0.19);
        streak.position.set(Math.sin(angle) * distance, 0.4, Math.cos(angle) * distance);
        streak.material = transparentMat(`${effect.id}-streak-${i}-mat`, color, 0.72);
      }
    } else {
      const arrowMat = mat(`${effect.id}-arrow-mat`, new Color3(0.48, 0.29, 0.09));
      arrowMat.emissiveColor = new Color3(0.12, 0.055, 0.01);
      const prototypeParts: Mesh[] = [];
      const shaft = MeshBuilder.CreateCylinder(`${effect.id}-shaft-source`, { diameter: 0.055, height: 1.35, tessellation: 6 }, scene);
      shaft.material = arrowMat;
      prototypeParts.push(shaft);
      const head = MeshBuilder.CreateCylinder(`${effect.id}-head-source`, { diameterTop: 0, diameterBottom: 0.17, height: 0.3, tessellation: 4 }, scene);
      head.position.y = -0.82;
      head.rotation.z = Math.PI;
      head.material = arrowMat;
      prototypeParts.push(head);
      for (let f = 0; f < 2; f++) {
        const feather = box(`${effect.id}-feather-source-${f}`, { width: f ? 0.035 : 0.2, height: 0.28, depth: f ? 0.2 : 0.035 }, new Color3(0.48, 0.29, 0.09));
        feather.position.y = 0.58;
        feather.material?.dispose();
        feather.material = arrowMat;
        prototypeParts.push(feather);
      }
      const arrowPrototype = Mesh.MergeMeshes(prototypeParts, true, true, undefined, false, true);
      if (!arrowPrototype) return root;
      arrowPrototype.name = `${effect.id}-arrow-0`;
      arrowPrototype.parent = root;
      arrowPrototype.isPickable = false;
      const impacts = Array.from({ length: 10 }, (_, i) => {
        const impact = MeshBuilder.CreateTorus(`${effect.id}-impact-${i}`, { diameter: 0.34, thickness: 0.035, tessellation: 16 }, scene);
        impact.parent = root;
        impact.rotation.x = Math.PI / 2;
        impact.position.y = 0.09;
        impact.isPickable = false;
        const impactMat = transparentMat(`${effect.id}-impact-${i}-mat`, new Color3(1, 0.68, 0.18), 0);
        impactMat.emissiveColor = new Color3(0.75, 0.32, 0.03);
        impact.material = impactMat;
        return { impact, impactMat, age: 2 };
      });
      let nextImpact = 0;
      const arrows = Array.from({ length: 11 }, (_, i) => {
        const arrow = i === 0 ? arrowPrototype : arrowPrototype.clone(`${effect.id}-arrow-${i}`)!;
        arrow.parent = root;
        arrow.isPickable = false;
        const angle = i * 2.399;
        const distance = effect.radius * (0.12 + ((i * 47) % 84) / 100);
        arrow.position.set(Math.sin(angle) * distance, 3 + ((i * 61) % 100) / 100 * 8, Math.cos(angle) * distance);
        arrow.rotation.z = 0.12 + (i % 4) * 0.035;
        arrow.rotation.x = -0.08 + (i % 3) * 0.055;
        return { arrow, speed: 12 + (i % 7) * 1.1, seed: i };
      });
      const observer = scene.onBeforeRenderObservable.add(() => {
        if (!groundEffectMeshes.has(effect.id)) {
          scene.onBeforeRenderObservable.remove(observer);
          return;
        }
        const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
        const now = performance.now() / 1000;
        for (const particle of arrows) {
          particle.arrow.position.y -= particle.speed * dt;
          particle.arrow.position.x += 0.8 * dt;
          particle.arrow.position.z += 0.35 * dt;
          if (particle.arrow.position.y <= 0.9) {
            const flash = impacts[nextImpact++ % impacts.length];
            flash.impact.position.x = particle.arrow.position.x;
            flash.impact.position.z = particle.arrow.position.z;
            flash.age = 0;
            const angle = particle.seed * 2.399 + now * 0.31;
            const distance = effect.radius * (0.1 + ((particle.seed * 47 + Math.floor(now * 7) * 13) % 86) / 100);
            particle.arrow.position.set(Math.sin(angle) * distance - 0.65, 8 + (particle.seed % 6) * 0.75, Math.cos(angle) * distance - 0.28);
          }
        }
        for (const flash of impacts) {
          flash.age += dt * 5.5;
          const impactLife = Math.max(0, 1 - flash.age);
          flash.impact.scaling.setAll(0.35 + flash.age * 0.9);
          flash.impactMat.alpha = impactLife * 0.85;
        }
        ring.rotation.z -= dt * 0.45;
        discMat.alpha = 0.14 + Math.sin(now * 5.5) * 0.055;
      });
    }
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
  arrow.position.y = Number(arrow.metadata?.baseY || 2.55) + pulse * 0.16;
  arrow.rotation.y += 0.075;
  arrow.scaling.setAll(.52 + pulse * 0.04);
}

function animateWorld() {
  const t = performance.now() / 1000;
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  const poseBlend = Math.min(1, dt * 18);
  let playerIsMoving = false;
  for (const [id, node] of meshes) {
    if (!state?.players[id]) continue;
    const player = state.players[id];
    const moving = Boolean(node.metadata?.moving);
    if (id === state.you && moving && state.matchState === "running") playerIsMoving = true;
    const spinning = (spinVisuals.get(id) || 0) > performance.now();
    if (spinning) node.rotation.y += 0.34;
    const casting = Boolean(player.casting);
    const autoSwing = Math.max(0, (autoSwings.get(id) || 0) - performance.now()) / 320;
    const moveBlend = Number(node.metadata?.moveBlend || 0) + ((moving ? 1 : 0) - Number(node.metadata?.moveBlend || 0)) * Math.min(1, dt * 12);
    const gaitPhase = Number(node.metadata?.gaitPhase || 0) + dt * (3.5 + moveBlend * 6.5);
    node.metadata = { ...(node.metadata || {}), moveBlend, gaitPhase };
    if (node.metadata.beastRig) animateBeast(node,t,gaitPhase,moveBlend,autoSwing);
    else poseHero(node,t,gaitPhase,moveBlend,autoSwing,casting,spinning,
      player.classId==="rogue" ? autoSwingHands.get(id)||"right" : "right",false);
    const shield = cachedChild(node, "activeShield", (mesh) => mesh.name.endsWith("-active-shield"));
    if (shield) {
      const pulse = 1 + Math.sin(t * 8) * 0.045;
      shield.scaling.setAll(pulse);
    }
    const iceBlockMesh = cachedChild(node, "iceBlock", (mesh) => mesh.name.endsWith("-ice-block"));
    if (iceBlockMesh) {
      const pulse = 1 + Math.sin(t * 6) * 0.025;
      iceBlockMesh.scaling.setAll(pulse);
      iceBlockMesh.rotation.y += dt * 0.25;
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
  for (const [id, node] of meshes) {
    const enemy = state?.enemies[id];
    if (!enemy) continue;
    const body = cachedChild(node, "body", (mesh) => mesh.name.endsWith("-body"));
    const head = cachedChild(node, "head", (mesh) => mesh.name.endsWith("-head"));
    const leftFist = cachedChild(node, "leftFist", (mesh) => mesh.name.endsWith("-left-fist") || mesh.name.endsWith("-left-claw"));
    const rightFist = cachedChild(node, "rightFist", (mesh) => mesh.name.endsWith("-right-fist") || mesh.name.endsWith("-right-claw"));
    const speedBob = enemy.casting ? 2 : enemy.alerted ? 8.5 : 3.5;
    const windup=enemy.casting ? Math.sin(Math.PI*.5*enemy.casting.progress) : 0;
    const slam=Math.max(0,((autoSwings.get(id)||0)-performance.now())/360);
    node.rotation.x=lerpValue(node.rotation.x,windup*.19-slam*.29,poseBlend);
    const wings=node.metadata.wings as Mesh[]|undefined;
    wings?.forEach((w,i)=>w.rotation.z=(i?1:-1)*(.18+.35*Math.sin(t*4.5)+windup*.4));
    const bob = Math.abs(Math.sin(t * speedBob + id.length)) * (enemy.alerted ? 0.13 : 0.055);
    if (body) {
      body.position.y = Number(body.metadata?.baseY || body.position.y) + bob;
      body.rotation.z = Math.sin(t * speedBob + id.length) * (enemy.alerted ? 0.08 : 0.03);
    }
    if (head) head.position.y = Number(head.metadata?.baseY || head.position.y) + bob * 0.8;
    if (leftFist) leftFist.rotation.x = Math.sin(t * speedBob) * 0.55;
    if (rightFist) rightFist.rotation.x = -Math.sin(t * speedBob) * 0.55;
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

function createPlayer(p: PlayerState) {
  const root = new TransformNode(p.id, scene);
  root.metadata = { entityId: p.id, classId: p.classId, form: p.form || null, relic:p.relic, modelSource: "shared-class-model" };
  if (p.classId === "druid" && p.form) createDruidFormModel(root, p.id, p.form);
  else createHero(root, p.classId || "warrior", p.relic);
  if (!p.id.startsWith("preview-")) makeFooting(root, p.form === "bear" ? 1.12 : p.form ? .95 : .82);
  meshes.set(p.id, root);
  markEntityMeshes(root, p.id);
  rememberCoverMeshes(root);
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
  const size = e.boss ? 2.4 : (e.elite ? 1.18 : 1) * (["brute","warden"].includes(e.type) ? 1.42 : ["runner","goblin"].includes(e.type) ? .98 : 1.15);
  root.metadata = { entityId: e.id, size };
  sculptEnemy(root, e.type, size, !!e.elite);
  makeFooting(root, size * .86);
  meshes.set(e.id, root);
  markEntityMeshes(root, e.id);
  rememberCoverMeshes(root);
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
  if (!state) return;
  resetNameplates();
  const me = state.players[state.you];
  const hero = meshes.get(state.you);
  if (hero && me && !me.dead && !me.spectator) {
    // Reserve the local hero's projected body before stacking nearby health bars.
    const bottom = projectToScreen(hero.position);
    const top = projectToScreen(hero.position.add(new Vector3(0,playerNameHeight(me),0)));
    bottom.y += me.form ? 28 : 15;
    placeNameplate(bottom,bottom.y-top.y+7);
  }
  const isPvpOpponent = (player: PlayerState | undefined) => Boolean(isPvpMode && player && me && (player as any).team && (player as any).team !== (me as any).team);
  for (const id of enemyBars.keys()) {
    if (!state.enemies[id] && !isPvpOpponent(state.players[id])) removeEnemyBar(id);
  }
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
    const opponent = isPvpOpponent(player);
    const enemyTargeted = opponent && me?.targetId === player.id;
    if (opponent && player.stealthed) {
      removePlayerNameLabel(player.id);
      removeEnemyBar(player.id);
      continue;
    }
    if (opponent && !player.dead) {
      removePlayerNameLabel(player.id);
      updateActorHealthBar(player, node, enemyTargeted, playerNameHeight(player));
      continue;
    }
    if (opponent) removeEnemyBar(player.id);
    const element = playerNameLabels.get(player.id) || createPlayerNameLabel(player);
    const allyTargeted = state.players[state.you]?.allyTargetId === player.id;
    const displayName = allyTargeted ? `◆ ${player.name}` : player.name;
    if (element.textContent !== displayName) element.textContent = displayName;
    element.classList.toggle("targetedAlly", allyTargeted);
    const screen = projectToScreen(node.position.add(new Vector3(0, playerNameHeight(player), 0)));
    // Keep a screen-space gap even when the camera is zoomed out. The druid's
    // snout and ears can reach beyond the projected centre of the model.
    // Reserve from the bottom edge like enemy health bars. This keeps the
    // label clear even when a turn lines up two fighters under the bridge.
    screen.y -= player.form ? 10 : 2;
    placeNameplate(screen, 26);
    element.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0) translate(-50%, -100%)`;
    element.style.display = screen.visible ? "block" : "none";
  }
  for (const enemy of Object.values(state.enemies)) {
    const targeted = state.players[state.you]?.targetId === enemy.id;
    const damaged = enemy.hp < enemy.maxHealth;
    if (!damaged && !targeted && !enemy.casting) {
      removeEnemyBar(enemy.id);
      continue;
    }
    const node = meshes.get(enemy.id);
    if (!node) continue;
    updateActorHealthBar(enemy, node, targeted, node.metadata.size * (enemy.boss ? 1.94 : 1.7));
  }
}

function updateActorHealthBar(actor: EnemyState | PlayerState, node: TransformNode, targeted: boolean, height: number) {
    const element = enemyBars.get(actor.id) || createEnemyBar(actor);
    const screen = projectToScreen(node.position.add(new Vector3(0, height, 0)));
    placeNameplate(screen, actor.casting ? 43 : 32);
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
    element.classList.toggle("pvpEnemyPlayer", isPvpMode && Boolean(state?.players[actor.id]));
    const label = element.querySelector<HTMLElement>(".enemyHpName")!;
    const displayName = targeted ? `▼ TARGET: ${actor.name}` : actor.name;
    if (label.textContent !== displayName) label.textContent = displayName;
    const casting = "casting" in actor ? actor.casting || null : null;
    element.classList.toggle("castingOnly", Boolean(casting && !targeted && currentPercent >= 100));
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

function createEnemyBar(enemy: EnemyState | PlayerState) {
  const element = document.createElement("div");
  element.className = "enemyHpBar";
  element.dataset.testid = "enemy-hp-bar";
  element.dataset.enemyId = enemy.id;
  element.innerHTML = `<div class="enemyHpName"></div><div class="enemyCastBar" data-testid="enemy-cast-bar"><span class="enemyCastFill"></span><b class="enemyCastName"></b></div><div class="enemyHpTrack"><span class="enemyHpLoss"></span><span class="enemyHpFill"></span></div>`;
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
  element.textContent = player.name;
  document.querySelector("#overhead")!.appendChild(element);
  playerNameLabels.set(player.id, element);
  return element;
}

function removePlayerNameLabel(id: string) {
  playerNameLabels.get(id)?.remove();
  playerNameLabels.delete(id);
}

function playerNameHeight(player: PlayerState) {
  if (player.classId === "druid" && player.form === "bear") return 2.85;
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
    screenSpace.width = canvas.clientWidth;
    screenSpace.height = canvas.clientHeight;
    screenSpace.viewport = camera.viewport.toGlobal(screenSpace.width, screenSpace.height);
    scene.updateTransformMatrix();
  }
  const {x,y,z} = Vector3.Project(position, worldOrigin, scene.getTransformMatrix(), screenSpace.viewport);
  return {x,y,visible:z >= 0 && z <= 1 && x >= 0 && x <= screenSpace.width && y >= 0 && y <= screenSpace.height};
}

function playCastEffect(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) : null;
  if (!source || source.isDisposed()) return;
  const ability = event.abilityId ? state?.abilities[event.abilityId] : null;
  if (!target || target.isDisposed()) {
    if (ability?.targetType === "self") {
      if (event.abilityId?.includes("frost_nova")) frostRing(source.position.clone(), 4.2, 900);
      else if (event.abilityId?.includes("arcane_blast")) expandingDisc("arcane-blast", source.position.clone(), 4, new Color3(.78,.22,1), 900, .34);
    }
    return;
  }
  const color = effectColor(event.abilityId || "", event.school || "");
  if (event.abilityId?.includes("mage_cone_of_cold")) {
    coneOfColdVisual(source.position, state?.players[event.sourceId || ""]?.facing || 0);
  } else if (event.abilityId?.includes("frost_nova")) {
    frostRing(source.position, 4.2, 900);
  } else if (event.abilityId?.includes("warrior_charge")) {
    slashRing(target.position, 520);
    expandingDisc("charge-impact", target.position, 2.0, new Color3(1, 0.22, 0.05), 520, 0.3);
  } else if (event.abilityId?.includes("thunder_clap")) {
    expandingDisc("thunder-clap", source.position, 4.0, new Color3(1, 0.48, 0.12), 760, 0.36);
  } else if (event.abilityId?.includes("arrow_barrage")) {
    arrowBarrage(target.position, 5.2, 900);
  } else if (event.abilityId?.includes("explosive_shot")) {
    bigArrow(source.position, target.position, new Color3(1, 0.36, 0.04), 320);
    fireBurst(target.position, 760);
  } else if (event.abilityId?.includes("resurrection")) {
    holyRing(target.position, 2.1, 1200);
    beam(source.position, target.position, new Color3(1, 0.9, 0.34), 700);
  } else if (event.abilityId?.includes("shadow_word_pain")) {
    shadowRing(target.position, 1.4, 800);
  } else if (event.abilityId?.includes("ice_block")) {
    frostSpikes(target.position, 700);
  } else if (event.abilityId?.includes("arcane_missiles")) {
    expandingDisc("arcane-channel", source.position, 1.1, new Color3(0.8, 0.28, 1), 420, 0.22);
  } else if (event.abilityId?.includes("sprint")) {
    shadowRing(source.position, 2.1, 650);
  } else if (event.abilityId?.includes("eviscerate")) {
    slashArc(target.position, 420);
    shadowRing(target.position, 1.2, 480);
  } else if (event.abilityId?.includes("rejuvenation")) {
    natureRing(target.position, 1.4, 850);
  } else if (event.abilityId?.includes("druid_bear_form")) {
    expandingDisc("bear-form", source.position, 1.9, new Color3(0.62, 0.36, 0.12), 650, 0.34);
  } else if (event.abilityId?.includes("druid_cat_form")) {
    expandingDisc("cat-form", source.position, 1.45, new Color3(0.34, 0.92, 0.2), 520, 0.28);
  } else if (event.abilityId?.includes("whirlwind")) {
    slashRing(source.position, 760);
  } else if (event.abilityId?.includes("snare_trap")) {
    trapBurst(source.position, 4.0, 850);
  } else if (event.abilityId?.includes("shaman_lightning_bolt")) {
    lightningBolt(source.position, target.position, new Color3(0.55, 0.85, 1), 360);
  } else if (event.abilityId?.includes("shaman_chain_lightning")) {
    chainLightning(source.position, target.position, new Color3(0.55, 0.85, 1), 480);
  } else if (event.abilityId?.includes("shaman_frost_shock")) {
    frostRing(target.position, 1.6, 520);
    projectile(source.position, target.position, new Color3(0.2, 0.85, 1), 220, target);
  } else if (event.abilityId?.includes("shaman_healing_stream_totem") || event.abilityId?.includes("shaman_searing_totem") || event.abilityId?.includes("shaman_earthbind_totem")) {
    totemSummonEffect(source.position, event.abilityId || "");
  } else if (event.abilityId?.includes("shaman_healing_wave")) {
    beam(source.position, target.position, new Color3(0.32, 0.92, 0.78), 720);
  } else if (event.abilityId?.includes("shaman_primal_strike")) {
    slashRing(target.position, 420);
    expandingDisc("primal-strike", target.position, 1.3, new Color3(0.4, 0.95, 0.5), 460, 0.26);
  } else if (event.abilityId?.includes("paladin_judgement")) {
    holyHammerStrike(target.position, 760);
  } else if (event.abilityId?.includes("paladin_flash_of_light")) {
    flashOfLightBurst(target.position, 760);
    beam(source.position, target.position, new Color3(1, 0.86, 0.24), 460);
  } else if (event.abilityId?.includes("paladin_consecration")) {
    holyRing(source.position, 4.0, 1000);
  } else if (event.abilityId?.includes("paladin_hammer_of_justice")) {
    justiceStunVisual(target.position, 2100);
  } else if (event.abilityId?.includes("paladin_divine_shield")) {
    shieldBubble(target.position, new Color3(1, 0.82, 0.16), 1200);
    holyRing(target.position, 1.6, 900);
  } else if (event.abilityId?.includes("paladin_lay_on_hands")) {
    layOnHandsBurst(target.position, 1100);
    beam(source.position, target.position, new Color3(1, 0.88, 0.28), 650);
  } else if (event.abilityId?.includes("paladin_blessing_of_might")) {
    holyRing(target.position, 1.45, 850);
    blessingPulse(target.position, 900);
  } else if (event.abilityId?.includes("sanctify")) {
    holyRing(source.position, 5.0, 1000);
  } else if (event.abilityId?.includes("arcane_blast")) {
    expandingDisc("arcane-blast", source.position, 4.0, new Color3(0.78, 0.22, 1), 900, 0.34);
  } else if (event.abilityId?.includes("blade_flurry")) {
    bladeFlurryBurst(source.position, 2.7, 900);
  } else if (event.abilityId?.includes("shield_wall") || event.abilityId?.includes("barrier")) {
    shieldBubble(target.position, color, 900);
  } else if (event.abilityId?.includes("adrenaline")) {
    focusPulse(source.position, 700);
  } else if (ability?.targetType === "ally") {
    beam(source.position, target.position, color, 450);
  } else if (event.abilityId?.includes("smite")) {
    lightningStrike(target.position, 420);
  } else if (event.abilityId?.includes("meteor")) {
    meteorStrike(target.position, 850, 10);
  } else if (event.abilityId?.includes("moonfire")) {
    moonfireStrike(target.position, 1000);
  } else if (event.abilityId?.includes("multishot")) {
    multiArrow(source.position, target.position);
  } else if (event.abilityId?.includes("power_shot")) {
    bigArrow(source.position, target.position, new Color3(0.95, 0.12, 0.12), 380);
  } else if (event.abilityId?.includes("quick_shot")) {
    bigArrow(source.position, target.position, new Color3(0.62, 0.18, 0.95), 300);
  } else if (event.abilityId?.includes("raptor_strike")) {
    slashArc(target.position, 420);
    slashRing(target.position, 360);
  } else if (event.abilityId?.includes("fireball")) {
    fireballProjectile(source.position, target);
  } else if (event.abilityId?.includes("frostbolt")) {
    frostBolt(source.position, target);
  } else {
    projectile(source.position, target.position, color, 450, target);
    if (event.abilityId?.includes("fireball")) fireBurst(target.position, 650);
    if (event.abilityId?.includes("frostbolt")) frostSpikes(target.position, 700);
  }
}

function playStatusEffect(event: CombatEvent) {
  const target = event.targetId ? meshes.get(event.targetId) : null;
  if (!target) return;
  if (event.abilityId?.includes("fireball")) fireBurst(target.position, 900);
  if (event.abilityId?.includes("frost")) frostSpikes(target.position, 900);
  if (event.abilityId?.includes("renew") || event.abilityId?.includes("barrier") || event.abilityId?.includes("resurrection")) holyRing(target.position, 1.2, 700);
  if (event.abilityId?.includes("paladin_blessing_of_might")) blessingPulse(target.position, 900);
  if (event.abilityId?.includes("paladin_divine_shield")) holyRing(target.position, 1.6, 900);
  if (event.abilityId?.includes("rejuvenation")) natureRing(target.position, 1.25, 700);
  if (event.abilityId?.includes("sprint")) shadowRing(target.position, 1.7, 650);
  if (event.abilityId?.includes("vanish")) shadowRing(target.position, 1.7, 650);
}

function playAutoAttackEffect(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) : null;
  if (!source || !target) return;
  const sourcePlayer = event.sourceId ? state?.players[event.sourceId] : null;
  const sourceEnemy = event.sourceId ? state?.enemies[event.sourceId] : null;
  autoSwings.set(event.sourceId || "", performance.now() + (sourceEnemy?.type === "archer" ? 520 : 320));
  if (sourcePlayer?.classId === "rogue" && event.sourceId) {
    autoSwingHands.set(event.sourceId, autoSwingHands.get(event.sourceId) === "left" ? "right" : "left");
  }
  const isArrow = sourcePlayer?.classId === "hunter" || sourceEnemy?.type === "archer";
  const isSorcerer = sourceEnemy?.type === "sorcerer";
  if (sourcePlayer?.classId === "mage" || sourcePlayer?.classId === "priest") {
    const holy=sourcePlayer.classId === "priest";
    projectile(source.position,target.position,Color3.FromHexString(holy?"#ffdb79":"#89bcff"),220,target);
    gliss(holy ? 588 : 340,holy ? 880 : 688,.12,"sine",.028);
  } else if (isArrow) {
    arrow(source.position, target.position, new Color3(0.95, 0.75, 0.22), 180);
    if (sourceEnemy) looseArrow(event);
  } else if (isSorcerer) {
    purpleSpellBall(source.position, target, 420);
    shadowPulse(0.028);
  } else {
    slashArc(target.position, 260);
    if (sourcePlayer?.classId === "warrior") warriorClang(0.04);
    else if (sourcePlayer?.classId === "paladin") warriorClang(0.045);
    else if (sourcePlayer?.classId === "rogue") rogueSlice(0.04);
    else if (sourcePlayer?.classId === "druid") sourcePlayer.form === "bear" ? beastSwipe("bear", 0.05) : beastSwipe("cat", 0.04);
    else if (sourcePlayer?.classId === "shaman") { warriorClang(0.032); electricZap(0.018); }
    else if (sourceEnemy?.type === "brute") beastSwipe("bear", 0.045);
    else if (sourceEnemy) beastSwipe("cat", 0.032);
  }
}

function playImpactEffect(event: CombatEvent, healing: boolean) {
  const target = event.targetId ? meshes.get(event.targetId) : null;
  if (!target) return;
  const color = healing ? new Color3(1, 0.85, 0.25) : effectColor(event.abilityId || "", event.school || "");
  const critical = !healing && Boolean(event.critical);
  if (event.amount) spawnFloatingNumber(target, event, healing);
  if (critical) spawnCriticalBurst(target, event, color);
  impactFlash(target.position, color, critical ? 1.65 : healing ? 1.1 : 1.25, critical ? 520 : 360);
  voxelBurst(target.position.add(new Vector3(0, 0.85, 0)), color, critical ? 18 : healing ? 7 : 10, critical ? 1.45 : 0.9, healing ? "rise" : "burst");
  if (critical || (event.amount || 0) >= 50) cameraImpact(critical ? 0.22 : 0.1, critical ? 260 : 180);
}

function spawnCriticalBurst(target: TransformNode, event: CombatEvent, color: Color3) {
  const ring = MeshBuilder.CreateTorus(`crit-ring-${event.id}`, { diameter: 1.15, thickness: 0.055, tessellation: 48 }, scene);
  ring.position = target.position.add(new Vector3(0, 1.05, 0));
  ring.rotation.x = Math.PI / 2;
  const material = mat(`crit-ring-${event.id}-mat`, color);
  material.emissiveColor = new Color3(1, 0.82, 0.22);
  ring.material = material;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / 360;
    const scale = 1 + progress * 2.4;
    ring.scaling.set(scale, scale, scale);
    ring.position.y = target.position.y + 1.05 + progress * 0.18;
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      ring.dispose(false,true);
    }
  });
}

function playArcaneMissileTick(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) : null;
  if (!source || !target) return;
  projectile(source.position.add(new Vector3((Math.random() - 0.5) * 0.35, 0.15, (Math.random() - 0.5) * 0.35)), target.position, new Color3(0.8, 0.28, 1), 260, target);
}

function spawnFloatingNumber(target: TransformNode, event: CombatEvent, healing: boolean) {
  const element = document.createElement("div");
  element.className = healing ? "floatingNumber healNumber" : `floatingNumber damageNumber${event.critical ? " critNumber" : ""}`;
  element.dataset.testid = healing ? "floating-heal" : "floating-damage";
  element.textContent = `${event.critical ? "CRIT " : healing ? "+" : ""}${Math.round(event.amount || 0)}`;
  const color = playerCombatColor(event.sourceId || "");
  if (color) {
    element.style.color = event.critical ? "#fff3a3" : color;
    element.style.textShadow = event.critical ? `-2px -2px 0 #4b0a0a, 2px -2px 0 #4b0a0a, -2px 2px 0 #4b0a0a, 2px 2px 0 #4b0a0a, 0 0 10px ${color}, 0 0 22px #facc15` : `-1px -1px 0 rgba(0,0,0,0.85), 1px -1px 0 rgba(0,0,0,0.85), -1px 1px 0 rgba(0,0,0,0.85), 1px 1px 0 rgba(0,0,0,0.85), 0 0 8px ${color}`;
  }
  document.querySelector("#overhead")!.appendChild(element);
  const started = performance.now();
  const lastValidPosition = target.position.clone();
  const personal = target.name === state?.you;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / (event.critical ? 1180 : 950);
    const punch = event.critical ? 1 + Math.sin(Math.min(1, progress) * Math.PI) * 0.42 : 1;
    const sway = event.critical ? Math.sin(progress * Math.PI * 2.2) * 10 : 0;
    if (!target.isDisposed() && Number.isFinite(target.position.x) && Number.isFinite(target.position.y) && Number.isFinite(target.position.z)) lastValidPosition.copyFrom(target.position);
    const screen = projectToScreen(lastValidPosition.add(new Vector3(0, (event.critical ? 1.95 : 1.65) + progress * (event.critical ? 1.35 : 1.15), 0)));
    if (personal) screen.x += (healing ? -1 : 1) * ((event.critical ? 83 : 53) + 24 * progress);
    if (screen.visible) element.style.transform = `translate(${screen.x + sway}px, ${screen.y}px) translate(-50%, -50%) scale(${punch})`;
    element.style.opacity = `${Math.max(0, 1 - progress)}`;
    element.style.display = screen.visible ? "block" : "none";
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      element.remove();
    }
  });
}

function playerCombatColor(sourceId: string) {
  if (!state?.players[sourceId]) return null;
  const ids = Object.keys(state.players).sort();
  const palette = ["#60a5fa", "#f97316", "#a78bfa", "#22c55e", "#f43f5e"];
  return palette[Math.max(0, ids.indexOf(sourceId)) % palette.length];
}


function playChargeEffect(event: CombatEvent) {
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  if (!source) return;
  const color = effectColor(event.abilityId || "", event.school || "");
  const ring = MeshBuilder.CreateTorus(`charge-${event.id}`, { diameter: 1.3, thickness: 0.04 }, scene);
  ring.position = source.position.add(new Vector3(0, 0.08, 0));
  ring.rotation.x = Math.PI / 2;
  const material = mat(`charge-${event.id}-mat`, color);
  material.emissiveColor = color.scale(0.5);
  ring.material = material;
  voxelBurst(source.position.add(new Vector3(0, 0.35, 0)), color, 8, 0.45, "rise");
  const started = performance.now();
  const duration = Math.max(250, (event.castTime || 0.5) * 1000);
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    ring.position.x = source.position.x;
    ring.position.z = source.position.z;
    ring.scaling.setAll(1 + progress * 0.7);
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      ring.dispose(false,true);
    }
  });
}

function impactFlash(center: Vector3, color: Color3, size: number, duration: number) {
  const flash = MeshBuilder.CreateSphere("impact-flash", { diameter: size, segments: 6 }, scene);
  flash.position = center.add(new Vector3(0, 0.9, 0));
  const flashMat = transparentMat("impact-flash-mat", color.scale(1.35), 0.62);
  flashMat.emissiveColor = color.scale(1.6);
  flash.material = flashMat;
  const ring = MeshBuilder.CreateTorus("impact-ring", { diameter: size * 0.75, thickness: 0.075, tessellation: 20 }, scene);
  ring.position = center.add(new Vector3(0, 0.12, 0));
  ring.rotation.x = Math.PI / 2;
  const ringMat = mat("impact-ring-mat", color);
  ringMat.emissiveColor = color.scale(1.15);
  ring.material = ringMat;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = Math.min(1, (performance.now() - started) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    flash.scaling.setAll(0.35 + eased * 1.35);
    ring.scaling.setAll(0.4 + eased * 2.5);
    flashMat.alpha = Math.max(0, 0.62 * (1 - progress));
    ringMat.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      flash.dispose(false,true);
      ring.dispose(false,true);
    }
  });
}

function voxelBurst(center: Vector3, color: Color3, count: number, force: number, mode: "burst" | "rise" | "smoke" = "burst") {
  burst(center,color,count,force,mode);
}

function cameraImpact(strength: number, duration: number) {
  if (lowSpecMode || !settings.shake) return;
  orbit.impact(strength, duration);
}

function fireballProjectile(from: Vector3, target: TransformNode) {
  const root = new TransformNode("voxel-fireball", scene);
  const hot = new Color3(1, 0.82, 0.12);
  const flame = new Color3(1, 0.22, 0.015);
  const core = MeshBuilder.CreateSphere("fireball-core", { diameter: 0.62, segments: 6 }, scene);
  core.parent = root;
  const coreMat = mat("fireball-core-mat", hot);
  coreMat.emissiveColor = new Color3(1, 0.48, 0.04);
  core.material = coreMat;
  for (let i = 0; i < 7; i++) {
    const ember = MeshBuilder.CreateBox(`fireball-ember-${i}`, { size: 0.16 + (i % 3) * 0.045 }, scene);
    ember.parent = root;
    const angle = i * Math.PI * 2 / 7;
    ember.position.set(Math.cos(angle) * 0.39, (i % 2 - 0.5) * 0.26, Math.sin(angle) * 0.39);
    const emberMat = mat(`fireball-ember-${i}-mat`, i % 2 ? flame : hot);
    emberMat.emissiveColor = i % 2 ? flame : hot;
    ember.material = emberMat;
  }
  const start = from.add(new Vector3(0, 1.12, 0));
  let end = projectileEnd(target.position, target, 1.0);
  root.position = start;
  const started = performance.now();
  const duration = 760;
  let lastTrailAt = 0;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const now = performance.now();
    const progress = Math.min(1, (now - started) / duration);
    end = projectileEnd(target.position, target, 1.0);
    const arc = Math.sin(progress * Math.PI) * 0.65;
    root.position = Vector3.Lerp(start, end, progress).add(new Vector3(0, arc, 0));
    orientProjectile(root, root.position, end);
    root.rotation.z += 0.12;
    core.scaling.setAll(0.94 + Math.sin(now * 0.03) * 0.12);
    if (now - lastTrailAt > (lowSpecMode ? 100 : 55)) {
      lastTrailAt = now;
      voxelBurst(root.position.subtract(new Vector3(0, 0.04, 0)), flame, lowSpecMode ? 1 : 2, 0.3, Math.random() > 0.42 ? "smoke" : "rise");
    }
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
      impactFlash(end.subtract(new Vector3(0, 0.8, 0)), flame, 1.8, 520);
      voxelBurst(end, flame, 22, 1.5, "burst");
      voxelBurst(end, flame, 12, 0.8, "smoke");
      fireBurst(end, 820);
      cameraImpact(0.14, 220);
    }
  });
}

function projectile(from: Vector3, to: Vector3, color: Color3, duration: number, target?: TransformNode | null) {
  const root = new TransformNode("projectile", scene);
  const orb = MeshBuilder.CreateSphere("projectile", { diameter: 0.35, segments: 10 }, scene);
  orb.parent = root;
  const material = mat("projectile-mat", color);
  material.emissiveColor = color;
  orb.material = material;
  const glow = MeshBuilder.CreateSphere("projectile-glow", { diameter: 0.68, segments: 12 }, scene);
  glow.parent = root;
  const glowMat = transparentMat("projectile-glow-mat", color, 0.22);
  glowMat.emissiveColor = color.scale(0.8);
  glow.material = glowMat;
  const trail = MeshBuilder.CreateCylinder("projectile-trail", { diameterTop: 0.08, diameterBottom: 0.34, height: 1.35, tessellation: 14 }, scene);
  trail.parent = root;
  trail.position.z = -0.72;
  trail.rotation.x = Math.PI / 2;
  const trailMat = transparentMat("projectile-trail-mat", color, 0.34);
  trailMat.emissiveColor = color.scale(0.7);
  trail.material = trailMat;
  const start = from.add(new Vector3(0, 1.1, 0));
  let end = projectileEnd(to, target, 1.0);
  const direction = end.subtract(start).normalize();
  root.position = start;
  root.rotation.y = Math.atan2(direction.x, direction.z);
  root.rotation.x = -Math.asin(Math.max(-1, Math.min(1, direction.y)));
  const started = performance.now();
  const flightDuration = duration * 2;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = Math.min(1, (performance.now() - started) / flightDuration);
    end = projectileEnd(to, target, 1.0);
    root.position = Vector3.Lerp(start, end, p);
    orientProjectile(root, root.position, end);
    glow.scaling.setAll(1 + Math.sin(performance.now() * 0.022) * 0.12);
    trailMat.alpha = Math.max(0, 0.34 * (1 - p * 0.25));
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
    }
  });
}

function purpleSpellBall(from: Vector3, to: Vector3 | TransformNode, duration: number) {
  const root = new TransformNode("sorcerer-spell-ball", scene);
  const color = new Color3(0.72, 0.16, 1);
  const orb = MeshBuilder.CreateSphere("sorcerer-spell-core", { diameter: 0.62, segments: 18 }, scene);
  orb.parent = root;
  const orbMat = mat("sorcerer-spell-core-mat", color);
  orbMat.emissiveColor = color;
  orb.material = orbMat;
  const glow = MeshBuilder.CreateSphere("sorcerer-spell-glow", { diameter: 1.05, segments: 18 }, scene);
  glow.parent = root;
  const glowMat = transparentMat("sorcerer-spell-glow-mat", color, 0.32);
  glowMat.emissiveColor = color.scale(0.9);
  glow.material = glowMat;
  const trail = MeshBuilder.CreateCylinder("sorcerer-spell-trail", { diameterTop: 0.2, diameterBottom: 0.56, height: 1.1, tessellation: 16 }, scene);
  trail.parent = root;
  trail.rotation.x = Math.PI / 2;
  trail.position.z = -0.62;
  const trailMat = transparentMat("sorcerer-spell-trail-mat", color, 0.38);
  trailMat.emissiveColor = color.scale(0.75);
  trail.material = trailMat;
  const start = from.add(new Vector3(0, 1.2, 0));
  const target = to instanceof TransformNode ? to : null;
  const fallback: Vector3 = target ? target.position : to as Vector3;
  let end = projectileEnd(fallback, target, 1.05);
  const direction = end.subtract(start).normalize();
  root.position = start;
  root.rotation.y = Math.atan2(direction.x, direction.z);
  root.rotation.x = -Math.asin(Math.max(-1, Math.min(1, direction.y)));
  const started = performance.now();
  const flightDuration = duration * 2;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = Math.min(1, (performance.now() - started) / flightDuration);
    end = projectileEnd(fallback, target, 1.05);
    root.position = Vector3.Lerp(start, end, p);
    orientProjectile(root, root.position, end);
    glow.scaling.setAll(1 + Math.sin(performance.now() * 0.025) * 0.16);
    root.rotation.z += 0.18;
    trailMat.alpha = Math.max(0, 0.38 * (1 - p * 0.35));
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
      shadowRing(end, 1.25, 520);
    }
  });
}

function projectileEnd(fallback: Vector3, target: TransformNode | null | undefined, height: number) {
  return (target && !target.isDisposed() ? target.position : fallback).add(new Vector3(0, height, 0));
}

function orientProjectile(root: TransformNode, from: Vector3, to: Vector3) {
  const direction = to.subtract(from);
  const length = direction.length();
  if (length <= 0.001) return;
  const normalized = direction.scale(1 / length);
  root.rotation.y = Math.atan2(normalized.x, normalized.z);
  root.rotation.x = -Math.asin(Math.max(-1, Math.min(1, normalized.y)));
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

function bigArrow(from: Vector3, to: Vector3, color: Color3, duration: number) {
  const root = new TransformNode("big-arrow", scene);
  const shaft = MeshBuilder.CreateCylinder("big-arrow-shaft", { diameterTop: 0.11, diameterBottom: 0.14, height: 1.6, tessellation: 7 }, scene);
  shaft.parent = root;
  shaft.rotation.x = Math.PI / 2;
  const tip = MeshBuilder.CreateCylinder("big-arrow-tip", { diameterTop: 0, diameterBottom: 0.38, height: 0.5, tessellation: 8 }, scene);
  tip.parent = root;
  tip.position.z = 1.02;
  tip.rotation.x = Math.PI / 2;
  const fletching1 = MeshBuilder.CreateBox("big-arrow-fletch-1", { width: 0.1, height: 0.5, depth: 0.02 }, scene);
  fletching1.parent = root;
  fletching1.position.set(0, 0.1, -0.78);
  const fletching2 = MeshBuilder.CreateBox("big-arrow-fletch-2", { width: 0.1, height: 0.02, depth: 0.5 }, scene);
  fletching2.parent = root;
  fletching2.position.set(0, -0.1, -0.78);
  const material = mat("big-arrow-mat", color);
  material.emissiveColor = color;
  shaft.material = material;
  tip.material = material;
  const fletchMat = mat("big-arrow-fletch-mat", color.scale(0.6));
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

function beam(from: Vector3, to: Vector3, color: Color3, duration: number) {
  const points = [from.add(new Vector3(0, 1.1, 0)), to.add(new Vector3(0, 1.1, 0))];
  const line = MeshBuilder.CreateTube("beam", { path: points, radius: 0.075, tessellation: 8 }, scene);
  const material = mat("beam-mat", color);
  material.emissiveColor = color;
  line.material = material;
  const halo = MeshBuilder.CreateTube("beam-halo", { path: points, radius: 0.18, tessellation: 8 }, scene);
  const haloMat = transparentMat("beam-halo-mat", color, 0.18);
  haloMat.emissiveColor = color.scale(0.55);
  halo.material = haloMat;
  voxelBurst(points[1], color, 9, 0.7, "rise");
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = Math.min(1, (performance.now() - started) / duration);
    line.scaling.y = 0.82 + Math.sin(performance.now() * 0.035) * 0.16;
    haloMat.alpha = Math.max(0, 0.18 * (1 - progress));
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      line.dispose(false,true);
      halo.dispose(false,true);
    }
  });
}

function lightningStrike(center: Vector3, duration: number) {
  const top = center.add(new Vector3((Math.random() - 0.5) * 0.8, 7, (Math.random() - 0.5) * 0.8));
  const bottom = center.add(new Vector3(0, 1.0, 0));
  const points = [top];
  for (let i = 1; i < 6; i++) {
    const p = i / 6;
    points.push(Vector3.Lerp(top, bottom, p).add(new Vector3((Math.random() - 0.5) * 0.55, 0, (Math.random() - 0.5) * 0.55)));
  }
  points.push(bottom);
  const bolt = MeshBuilder.CreateTube("smite-lightning", { path: points, radius: 0.055 }, scene);
  const material = mat("smite-lightning-mat", new Color3(0.86, 0.92, 1));
  material.emissiveColor = new Color3(0.45, 0.72, 1);
  bolt.material = material;
  const flash = MeshBuilder.CreateCylinder("smite-flash", { diameter: 1.25, height: 0.04, tessellation: 32 }, scene);
  flash.position = center.add(new Vector3(0, 0.04, 0));
  flash.material = transparentMat("smite-flash-mat", new Color3(0.85, 0.95, 1), 0.55);
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    material.alpha = Math.max(0, 1 - progress);
    (flash.material as StandardMaterial).alpha = Math.max(0, 0.55 * (1 - progress));
    flash.scaling.setAll(1 + progress * 1.8);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      bolt.dispose(false,true);
      flash.dispose(false,true);
    }
  });
}

function slashArc(center: Vector3, duration: number) {
  const slash = MeshBuilder.CreateTorus("auto-slash", { diameter: 1.25, thickness: 0.035, tessellation: 36 }, scene);
  slash.position = center.add(new Vector3(0, 1.0, 0));
  slash.rotation.x = Math.PI / 2.8;
  slash.rotation.z = Math.random() * Math.PI;
  const material = mat("auto-slash-mat", new Color3(1, 0.92, 0.65));
  material.emissiveColor = new Color3(1, 0.55, 0.18);
  slash.material = material;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    slash.rotation.z += 0.18;
    slash.scaling.setAll(1 + progress * 0.45);
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      slash.dispose(false,true);
    }
  });
}

function fireBurst(center: Vector3, duration: number) {
  voxelBurst(center.add(new Vector3(0, 0.45, 0)), new Color3(1, 0.22, 0.02), 6, 0.55, "smoke");
  for (let i = 0; i < 12; i++) {
    const flame = MeshBuilder.CreateBox("fire-pixel", { size: 0.18 + Math.random() * 0.16 }, scene);
    flame.position = center.add(new Vector3((Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 1.2));
    const material = mat("fire-pixel-mat", new Color3(1, 0.25 + Math.random() * 0.35, 0.02));
    material.emissiveColor = material.diffuseColor;
    flame.material = material;
    const velocity = new Vector3((Math.random() - 0.5) * 1.6, 1 + Math.random() * 1.7, (Math.random() - 0.5) * 1.6);
    animateParticle(flame, material, velocity, duration);
  }
}

function frostBolt(from: Vector3, target: TransformNode) {
  const root = new TransformNode("frostbolt", scene);
  const tip = MeshBuilder.CreateCylinder("frostbolt-tip", { diameterTop: 0, diameterBottom: 0.48, height: 1.25, tessellation: 14 }, scene);
  tip.parent = root;
  tip.position.z = 0.46;
  tip.rotation.x = Math.PI / 2;
  const core = MeshBuilder.CreateSphere("frostbolt-core", { diameter: 0.48, segments: 14 }, scene);
  core.parent = root;
  core.position.z = -0.1;
  const trail = MeshBuilder.CreateCylinder("frostbolt-trail", { diameterTop: 0.16, diameterBottom: 0.54, height: 1.75, tessellation: 14 }, scene);
  trail.parent = root;
  trail.position.z = -0.86;
  trail.rotation.x = Math.PI / 2;
  const color = new Color3(0.22, 0.92, 1);
  const tipMat = mat("frostbolt-tip-mat", color);
  tipMat.emissiveColor = new Color3(0.1, 0.5, 0.8);
  tip.material = tipMat;
  const coreMat = mat("frostbolt-core-mat", new Color3(0.72, 0.98, 1));
  coreMat.emissiveColor = new Color3(0.2, 0.72, 0.95);
  core.material = coreMat;
  const trailMat = transparentMat("frostbolt-trail-mat", color, 0.5);
  trailMat.emissiveColor = new Color3(0.08, 0.5, 0.78);
  trail.material = trailMat;
  const start = from.add(new Vector3(0, 1.1, 0));
  let end = projectileEnd(target.position, target, 1.0);
  const direction = end.subtract(start).normalize();
  root.position = start;
  root.rotation.y = Math.atan2(direction.x, direction.z);
  root.rotation.x = -Math.asin(Math.max(-1, Math.min(1, direction.y)));
  const started = performance.now();
  const duration = 900;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = Math.min(1, (performance.now() - started) / duration);
    end = projectileEnd(target.position, target, 1.0);
    root.position = Vector3.Lerp(start, end, p);
    orientProjectile(root, root.position, end);
    core.scaling.setAll(1 + Math.sin(performance.now() * 0.024) * 0.08);
    trailMat.alpha = Math.max(0, 0.5 * (1 - p * 0.25));
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
      frostSpikes(end, 700);
    }
  });
}

function frostSpikes(center: Vector3, duration: number) {
  for (let i = 0; i < 9; i++) {
    const spike = MeshBuilder.CreateCylinder("frost-spike", { diameterTop: 0, diameterBottom: 0.18, height: 0.75, tessellation: 4 }, scene);
    const angle = Math.random() * Math.PI * 2;
    spike.position = center.add(new Vector3(Math.cos(angle) * (0.3 + Math.random() * 0.7), 0.35, Math.sin(angle) * (0.3 + Math.random() * 0.7)));
    spike.rotation.z = (Math.random() - 0.5) * 0.8;
    const material = mat("frost-spike-mat", new Color3(0.28, 0.9, 1));
    material.emissiveColor = new Color3(0.12, 0.5, 0.7);
    spike.material = material;
    animateParticle(spike, material, new Vector3(0, 0.15, 0), duration);
  }
}

function moonfireStrike(center: Vector3, duration: number) {
  const beam = MeshBuilder.CreateCylinder("moonfire-beam", { diameter: 0.52, height: 7.5, tessellation: 32 }, scene);
  beam.position = center.add(new Vector3(0, 4.0, 0));
  const beamMat = transparentMat("moonfire-beam-mat", new Color3(0.72, 0.95, 1), 0.42);
  beamMat.emissiveColor = new Color3(0.46, 0.85, 0.95);
  beam.material = beamMat;
  const core = MeshBuilder.CreateCylinder("moonfire-core", { diameter: 0.16, height: 7.8, tessellation: 24 }, scene);
  core.position = center.add(new Vector3(0, 4.0, 0));
  const coreMat = transparentMat("moonfire-core-mat", new Color3(0.88, 1, 0.78), 0.74);
  coreMat.emissiveColor = new Color3(0.65, 1, 0.45);
  core.material = coreMat;
  const ground = MeshBuilder.CreateTorus("moonfire-ground", { diameter: 1.35, thickness: 0.055, tessellation: 48 }, scene);
  ground.position = center.add(new Vector3(0, 0.08, 0));
  ground.rotation.x = Math.PI / 2;
  const groundMat = transparentMat("moonfire-ground-mat", new Color3(0.65, 1, 0.36), 0.58);
  groundMat.emissiveColor = new Color3(0.3, 0.8, 0.15);
  ground.material = groundMat;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    const pulse = 0.9 + Math.sin(progress * Math.PI * 7) * 0.08;
    beam.scaling.x = pulse;
    beam.scaling.z = pulse;
    core.rotation.y += 0.11;
    ground.rotation.z += 0.08;
    ground.scaling.setAll(1 + progress * 0.35);
    beamMat.alpha = Math.max(0, 0.42 * (1 - progress));
    coreMat.alpha = Math.max(0, 0.74 * (1 - progress));
    groundMat.alpha = Math.max(0, 0.58 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      beam.dispose(false,true);
      core.dispose(false,true);
      ground.dispose(false,true);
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

function frostRing(center: Vector3, radius: number, duration: number) {
  expandingDisc("frost-nova-disc", center, radius, new Color3(0.28, 0.9, 1), duration, 0.36);
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * 2 * i) / 18;
    const spike = MeshBuilder.CreateCylinder("frost-nova-spike", { diameterTop: 0, diameterBottom: 0.2, height: 0.9, tessellation: 4 }, scene);
    spike.position = center.add(new Vector3(Math.cos(angle) * radius * 0.72, 0.42, Math.sin(angle) * radius * 0.72));
    spike.rotation.z = 0.55;
    const material = mat("frost-nova-spike-mat", new Color3(0.22, 0.95, 1));
    material.emissiveColor = new Color3(0.08, 0.5, 0.75);
    spike.material = material;
    animateParticle(spike, material, new Vector3(0, 0.08, 0), duration);
  }
}

function lightningBolt(from: Vector3, to: Vector3, color: Color3, duration: number) {
  // A jagged, crackling beam made of small white-blue boxes that flash on/off.
  const start = from.add(new Vector3(0, 1.05, 0));
  const end = to.add(new Vector3(0, 1.0, 0));
  const segments = 7;
  const points: Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = Vector3.Lerp(start, end, t);
    if (i > 0 && i < segments) {
      p.x += (Math.random() - 0.5) * 0.55;
      p.y += (Math.random() - 0.5) * 0.55;
      p.z += (Math.random() - 0.5) * 0.55;
    }
    points.push(p);
  }
  const segmentMeshes: Mesh[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dir = b.subtract(a);
    const len = dir.length();
    const seg = MeshBuilder.CreateBox("lightning-bolt-seg", { width: 0.16, height: 0.16, depth: len }, scene);
    seg.position = a.add(dir.scale(0.5));
    const angleY = Math.atan2(dir.x, dir.z);
    const angleX = -Math.asin(dir.y / len);
    seg.rotation.set(angleX, angleY, (Math.random() - 0.5) * 0.6);
    const material = mat("lightning-bolt-seg-mat", color);
    material.emissiveColor = new Color3(0.6, 0.85, 1);
    seg.material = material;
    segmentMeshes.push(seg);
  }
  // Glowing tip orb
  const tip = MeshBuilder.CreateSphere("lightning-bolt-tip", { diameter: 0.42, segments: 10 }, scene);
  tip.position = end;
  const tipMat = mat("lightning-bolt-tip-mat", new Color3(0.85, 0.95, 1));
  tipMat.emissiveColor = new Color3(0.6, 0.85, 1);
  tip.material = tipMat;
  // Brief impact flash
  const flash = MeshBuilder.CreateSphere("lightning-bolt-flash", { diameter: 1.4, segments: 12 }, scene);
  flash.position = end;
  const flashMat = mat("lightning-bolt-flash-mat", color);
  flashMat.emissiveColor = new Color3(0.7, 0.9, 1);
  flash.material = flashMat;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = (performance.now() - started) / duration;
    // Flicker intensity
    const flicker = 0.7 + Math.sin(performance.now() * 0.04) * 0.3;
    for (const m of segmentMeshes) {
      const mm = m.material as StandardMaterial;
      if (mm) mm.alpha = Math.max(0, flicker * (1 - p));
    }
    if (flash) {
      flash.scaling.setAll(1 + p * 1.6);
      (flash.material as StandardMaterial).alpha = Math.max(0, (1 - p) * 0.85);
    }
    if (tip) {
      tip.scaling.setAll(1 + Math.sin(performance.now() * 0.02) * 0.2);
      (tip.material as StandardMaterial).alpha = Math.max(0, 1 - p);
    }
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      for (const m of segmentMeshes) m.dispose(false,true);
      tip.dispose(false,true);
      flash.dispose(false,true);
    }
  });
}

function chainLightning(from: Vector3, to: Vector3, color: Color3, duration: number) {
  // Initial bolt: lightningBolt
  lightningBolt(from, to, color, duration);
  // Side sparks arcing off the impact point
  for (let i = 0; i < 6; i++) {
    const dir = new Vector3(Math.cos((Math.PI * 2 * i) / 6), 0.2 + Math.random() * 0.4, Math.sin((Math.PI * 2 * i) / 6)).scale(1.2 + Math.random() * 0.8);
    const spark = MeshBuilder.CreateBox("chain-spark", { width: 0.08, height: 0.08, depth: 0.6 }, scene);
    spark.position = to.add(new Vector3(0, 1.0, 0));
    spark.lookAt(to.add(dir.add(new Vector3(0, 1.0, 0))));
    const m = mat("chain-spark-mat", color);
    m.emissiveColor = new Color3(0.65, 0.9, 1);
    spark.material = m;
    const start = performance.now();
    const sparkDur = 280 + Math.random() * 200;
    const observer = scene.onBeforeRenderObservable.add(() => {
      const p = (performance.now() - start) / sparkDur;
      spark.position = to.add(new Vector3(0, 1.0, 0)).add(dir.scale(p));
      m.alpha = Math.max(0, 1 - p);
      if (p >= 1) {
        scene.onBeforeRenderObservable.remove(observer);
        spark.dispose(false,true);
      }
    });
  }
  // Big flash on impact
  const flash = MeshBuilder.CreateSphere("chain-flash", { diameter: 2.0, segments: 12 }, scene);
  flash.position = to.add(new Vector3(0, 1.0, 0));
  const fm = mat("chain-flash-mat", color);
  fm.emissiveColor = new Color3(0.75, 0.95, 1);
  flash.material = fm;
  const start = performance.now();
  const obs = scene.onBeforeRenderObservable.add(() => {
    const p = (performance.now() - start) / 480;
    flash.scaling.setAll(1 + p * 2.4);
    fm.alpha = Math.max(0, (1 - p) * 0.9);
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(obs);
      flash.dispose(false,true);
    }
  });
}

function totemSummonEffect(center: Vector3, abilityId: string) {
  let orbColor: Color3;
  let auraColor: Color3;
  if (abilityId.includes("healing_stream")) {
    orbColor = new Color3(0.55, 0.95, 1);
    auraColor = new Color3(0.32, 0.78, 0.88);
  } else if (abilityId.includes("searing")) {
    orbColor = new Color3(1, 0.75, 0.18);
    auraColor = new Color3(1, 0.45, 0.1);
  } else {
    orbColor = new Color3(0.85, 0.62, 0.28);
    auraColor = new Color3(0.62, 0.42, 0.22);
  }
  // Vertical beam of light where the totem lands
  const beam = MeshBuilder.CreateCylinder("totem-summon-beam", { diameterTop: 0.18, diameterBottom: 0.6, height: 2.2, tessellation: 14 }, scene);
  beam.position = center.add(new Vector3(0, 1.1, 0));
  const bm = mat("totem-summon-beam-mat", orbColor);
  bm.emissiveColor = orbColor.scale(0.85);
  beam.material = bm;
  // Ground ring that pushes outward
  const ring = MeshBuilder.CreateTorus("totem-summon-ring", { diameter: 0.5, thickness: 0.08, tessellation: 36 }, scene);
  ring.position = center.add(new Vector3(0, 0.05, 0));
  ring.rotation.x = Math.PI / 2;
  const rm = mat("totem-summon-ring-mat", auraColor);
  rm.emissiveColor = auraColor.scale(0.7);
  ring.material = rm;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const p = (performance.now() - started) / 900;
    beam.scaling.y = 1 + Math.sin(p * Math.PI) * 0.3;
    bm.alpha = Math.max(0, 1 - p);
    const ringScale = 1 + p * 4.5;
    ring.scaling.set(ringScale, ringScale, ringScale);
    rm.alpha = Math.max(0, (1 - p) * 0.85);
    if (p >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      beam.dispose(false,true);
      ring.dispose(false,true);
    }
  });
}

function slashRing(center: Vector3, duration: number) {
  for (let i = 0; i < 3; i++) {
    const slash = MeshBuilder.CreateTorus(`whirlwind-${i}`, { diameter: 2.6 + i * 0.55, thickness: 0.045, tessellation: 48 }, scene);
    slash.position = center.add(new Vector3(0, 0.85 + i * 0.16, 0));
    slash.rotation.x = Math.PI / 2.4;
    const material = mat(`whirlwind-${i}-mat`, new Color3(1, 0.88, 0.48));
    material.emissiveColor = new Color3(1, 0.42, 0.08);
    slash.material = material;
    const started = performance.now();
    const observer = scene.onBeforeRenderObservable.add(() => {
      const progress = (performance.now() - started) / duration;
      slash.rotation.z += 0.36 + i * 0.08;
      material.alpha = Math.max(0, 1 - progress);
      if (progress >= 1) { scene.onBeforeRenderObservable.remove(observer); slash.dispose(false,true); }
    });
  }
}

function bladeFlurryBurst(center: Vector3, radius: number, duration: number) {
  expandingDisc("blade-flurry-disc", center, radius, new Color3(0.5, 0.12, 0.72), duration, 0.18);
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const blade = box(`blade-flurry-${i}`, { width: 0.08, height: 0.58, depth: 0.035 }, new Color3(0.82, 0.86, 0.9));
    const material = blade.material as StandardMaterial;
    material.emissiveColor = new Color3(0.45, 0.18, 0.72);
    material.alpha = 0;
    blade.position = center.add(new Vector3(Math.cos(angle) * 0.35, 0.7, Math.sin(angle) * 0.35));
    blade.rotation.y = -angle;
    blade.rotation.z = Math.PI / 2;
    const start = blade.position.clone();
    const end = center.add(new Vector3(Math.cos(angle) * radius, 0.9 + Math.sin(i) * 0.28, Math.sin(angle) * radius));
    const delay = (i % 6) * 35;
    const started = performance.now() + delay;
    const observer = scene.onBeforeRenderObservable.add(() => {
      const progress = Math.max(0, Math.min(1, (performance.now() - started) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      blade.position = Vector3.Lerp(start, end, eased);
      blade.rotation.y += 0.34;
      blade.rotation.x += 0.22;
      material.alpha = progress <= 0 ? 0 : Math.max(0, 1 - progress);
      if (progress >= 1) {
        scene.onBeforeRenderObservable.remove(observer);
        blade.dispose(false,true);
      }
    });
  }
}

function trapBurst(center: Vector3, radius: number, duration: number) {
  expandingDisc("trap-burst", center, radius, new Color3(0.34, 0.95, 0.24), duration, 0.3);
  for (let i = 0; i < 10; i++) {
    const tooth = MeshBuilder.CreateCylinder("trap-tooth", { diameterTop: 0.04, diameterBottom: 0.18, height: 0.5, tessellation: 5 }, scene);
    const angle = Math.random() * Math.PI * 2;
    tooth.position = center.add(new Vector3(Math.cos(angle) * Math.random() * radius, 0.25, Math.sin(angle) * Math.random() * radius));
    tooth.material = mat("trap-tooth-mat", new Color3(0.2, 0.45, 0.12));
    animateParticle(tooth, tooth.material as StandardMaterial, new Vector3(0, 0.05, 0), duration);
  }
}

function holyRing(center: Vector3, radius: number, duration: number) {
  expandingDisc("holy-ring", center, radius, new Color3(1, 0.86, 0.24), duration, 0.32);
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
      holyRing(center, 1.6, 620);
    }
  });
}

function layOnHandsBurst(center: Vector3, duration: number) {
  const gold = new Color3(1, 0.84, 0.22);
  const column = MeshBuilder.CreateCylinder("lay-on-hands-column", { diameterTop: 0.75, diameterBottom: 1.25, height: 7.5, tessellation: 32 }, scene);
  column.position = center.add(new Vector3(0, 3.8, 0));
  const columnMat = transparentMat("lay-on-hands-column-mat", gold, 0.42);
  columnMat.emissiveColor = gold;
  column.material = columnMat;
  holyRing(center, 1.75, duration);
  for (let i = 0; i < 14; i++) {
    const mote = MeshBuilder.CreateSphere("lay-on-hands-mote", { diameter: 0.12 + Math.random() * 0.12, segments: 8 }, scene);
    const angle = Math.random() * Math.PI * 2;
    mote.position = center.add(new Vector3(Math.cos(angle) * (0.4 + Math.random() * 0.8), 0.3 + Math.random() * 1.3, Math.sin(angle) * (0.4 + Math.random() * 0.8)));
    const material = mat("lay-on-hands-mote-mat", gold);
    material.emissiveColor = gold;
    mote.material = material;
    animateParticle(mote, material, new Vector3(0, 1.2 + Math.random() * 0.9, 0), duration);
  }
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    column.scaling.x = 1 + Math.sin(progress * Math.PI) * 0.12;
    column.scaling.z = column.scaling.x;
    columnMat.alpha = Math.max(0, 0.42 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      column.dispose(false,true);
    }
  });
}

function flashOfLightBurst(center: Vector3, duration: number) {
  const gold = new Color3(1, 0.88, 0.28);
  const flash = MeshBuilder.CreateSphere("flash-of-light-core", { diameter: 1.25, segments: 16 }, scene);
  flash.position = center.add(new Vector3(0, 1.1, 0));
  const flashMat = transparentMat("flash-of-light-core-mat", gold, 0.46);
  flashMat.emissiveColor = gold;
  flash.material = flashMat;
  holyRing(center, 1.1, duration);
  for (let i = 0; i < 10; i++) {
    const mote = MeshBuilder.CreateSphere("flash-of-light-mote", { diameter: 0.1 + Math.random() * 0.08, segments: 8 }, scene);
    const angle = Math.random() * Math.PI * 2;
    mote.position = center.add(new Vector3(Math.cos(angle) * 0.35, 0.7 + Math.random() * 0.8, Math.sin(angle) * 0.35));
    const material = mat("flash-of-light-mote-mat", gold);
    material.emissiveColor = gold;
    mote.material = material;
    animateParticle(mote, material, new Vector3(Math.cos(angle) * 0.35, 0.8, Math.sin(angle) * 0.35), duration);
  }
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    flash.scaling.setAll(1 + progress * 1.2);
    flashMat.alpha = Math.max(0, 0.46 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      flash.dispose(false,true);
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

function blessingPulse(center: Vector3, duration: number) {
  const gold = new Color3(1, 0.78, 0.16);
  expandingDisc("blessing-pulse", center, 1.55, gold, duration, 0.28);
  const rune = MeshBuilder.CreateTorus("blessing-rune-pop", { diameter: 0.9, thickness: 0.04, tessellation: 36 }, scene);
  rune.position = center.add(new Vector3(0, 1.85, 0));
  rune.rotation.x = Math.PI / 2;
  const material = transparentMat("blessing-rune-pop-mat", gold, 0.7);
  material.emissiveColor = gold;
  rune.material = material;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    rune.rotation.z += 0.08;
    rune.position.y = center.y + 1.85 + progress * 0.35;
    material.alpha = Math.max(0, 0.7 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      rune.dispose(false,true);
    }
  });
}

function natureRing(center: Vector3, radius: number, duration: number) {
  expandingDisc("nature-ring", center, radius, new Color3(0.38, 0.95, 0.28), duration, 0.28);
  for (let i = 0; i < 7; i++) {
    const leaf = MeshBuilder.CreateBox("nature-leaf", { width: 0.12, height: 0.04, depth: 0.28 }, scene);
    const angle = (Math.PI * 2 * i) / 7;
    leaf.position = center.add(new Vector3(Math.cos(angle) * radius * 0.45, 0.45 + Math.random() * 0.35, Math.sin(angle) * radius * 0.45));
    leaf.rotation.y = angle;
    const material = mat("nature-leaf-mat", new Color3(0.26, 0.78, 0.16));
    material.emissiveColor = new Color3(0.08, 0.32, 0.06);
    leaf.material = material;
    animateParticle(leaf, material, new Vector3(Math.cos(angle) * 0.55, 0.55, Math.sin(angle) * 0.55), duration);
  }
}

function shadowRing(center: Vector3, radius: number, duration: number) {
  expandingDisc("shadow-ring", center, radius, new Color3(0.36, 0.08, 0.58), duration, 0.36);
}

function shieldBubble(center: Vector3, color: Color3, duration: number) {
  const bubble = MeshBuilder.CreateSphere("shield-bubble", { diameter: 2.0, segments: 16 }, scene);
  bubble.position = center.add(new Vector3(0, 0.95, 0));
  const material = transparentMat("shield-bubble-mat", color, 0.24);
  material.emissiveColor = color.scale(0.32);
  bubble.material = material;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    bubble.scaling.setAll(1 + Math.sin(progress * Math.PI) * 0.2);
    material.alpha = Math.max(0, 0.24 * (1 - progress));
    if (progress >= 1) { scene.onBeforeRenderObservable.remove(observer); bubble.dispose(false,true); }
  });
}

function focusPulse(center: Vector3, duration: number) {
  expandingDisc("focus-pulse", center, 2.2, new Color3(0.2, 1, 0.32), duration, 0.34);
}

function meteorStrike(center: Vector3, duration: number, scale = 1) {
  const start = center.add(new Vector3(-4 * scale, 8 * scale, -3 * scale));
  const rock = MeshBuilder.CreateSphere("meteor", { diameter: 0.7 * scale, segments: 14 }, scene);
  const material = mat("meteor-mat", new Color3(1, 0.24, 0.02));
  material.emissiveColor = new Color3(1, 0.18, 0.01);
  rock.material = material;
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = Math.min(1, (performance.now() - started) / (duration * 0.55));
    rock.position = Vector3.Lerp(start, center.add(new Vector3(0, 0.8 * scale, 0)), progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      rock.dispose(false,true);
      for (let i = 0; i < scale; i++) fireBurst(center.add(new Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9)), 1100);
      expandingDisc("meteor-scorch", center, 12.0, new Color3(1, 0.18, 0.02), 1200, 0.34);
    }
  });
}

function multiArrow(from: Vector3, to: Vector3) {
  for (let i = -1; i <= 1; i++) {
    arrow(from.add(new Vector3(i * 0.22, 0, 0)), to.add(new Vector3(i * 0.9, 0, 0)), new Color3(0.95, 0.75, 0.22), 210);
  }
}

function arrowBarrage(center: Vector3, radius: number, duration: number) {
  expandingDisc("arrow-barrage", center, radius, new Color3(0.95, 0.75, 0.22), duration, 0.18);
  for (let i = 0; i < 6; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.sqrt(Math.random()) * radius;
    const end = center.add(new Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance));
    const start = end.add(new Vector3((Math.random() - 0.5) * 2.4, 7 + Math.random() * 2.5, (Math.random() - 0.5) * 2.4));
    window.setTimeout(() => arrow(start, end, new Color3(0.95, 0.75, 0.22), 180), i * 35);
  }
}

function arcaneMissiles(from: Vector3, to: Vector3) {
  for (let i = 0; i < 5; i++) {
    const offset = new Vector3((i - 2) * 0.18, Math.sin(i) * 0.15, 0);
    window.setTimeout(() => projectile(from.add(offset), to.add(new Vector3((Math.random() - 0.5) * 0.4, 0.1, (Math.random() - 0.5) * 0.4)), new Color3(0.8, 0.28, 1), 280), i * 80);
  }
}

function iceBlock(center: Vector3, duration: number) {
  const block = MeshBuilder.CreateBox("ice-block", { width: 1.35, height: 2.05, depth: 1.35 }, scene);
  block.position = center.add(new Vector3(0, 1.02, 0));
  block.rotation.y = Math.PI / 4;
  const material = transparentMat("ice-block-mat", new Color3(0.28, 0.9, 1), 0.48);
  material.emissiveColor = new Color3(0.08, 0.45, 0.72);
  block.material = material;
  frostSpikes(center, duration);
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / duration;
    block.rotation.y += 0.015;
    block.scaling.setAll(1 + Math.sin(progress * Math.PI) * 0.08);
    material.alpha = Math.max(0, 0.48 * (1 - progress));
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      block.dispose(false,true);
    }
  });
}

function animateParticle(mesh: Mesh, material: StandardMaterial, velocity: Vector3, duration: number) {
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000;
    const progress = (performance.now() - started) / duration;
    mesh.position.addInPlace(velocity.scale(dt));
    material.alpha = Math.max(0, 1 - progress);
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      mesh.dispose(false,true);
    }
  });
}

function effectColor(abilityId: string, school: string) {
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

function unlockAudio() {
  audioContext ||= new AudioContext();
  if (audioContext.state === "suspended") void audioContext.resume();
  if(!soundtrack) {
    soundtrack=new Soundtrack(audioContext,()=>{
      if (state?.matchState!=="running" || document.hidden) return "silent";
      if (state.wave.state === "break" || (isPvpMode && state.wave.nextWaveIn)) return "rest";
      if (state.wave.boss || (isPvpMode && (state as unknown as PvpState).tide?.warning)) return "boss";
      return "battle";
    }, !isPvpMode);
    soundtrack.mix(settings.music,settings.effects,settings.voice);
  }
  audioUnlocked = true;
}

function playMatchStateSound(matchState: string) {
  if (previousMatchState === matchState) return;
  const last = previousMatchState;
  previousMatchState = matchState;
  if (!last) return;
  if (matchState === "running") playStartSound();
  if (matchState === "victory") playVictorySound();
  if (matchState === "defeat") playDefeatSound();
}

function playAmbientFoley(playerIsMoving: boolean) {
  if (!state?.players[state.you] || state.matchState !== "running") return;
  const now = performance.now();
  if (playerIsMoving && now - lastPlayerFootstepAt > 360) {
    lastPlayerFootstepAt = now;
    noise(0.055, 0.018, 170, 0, "lowpass");
    tone(58 + Math.random() * 18, 0.04, "triangle", 0.012);
  }
  const me = state.players[state.you];
  const nearby = Object.values(state.enemies).filter((enemy) => {
    const distance = Math.hypot(enemy.position.x - me.position.x, enemy.position.z - me.position.z);
    return distance < 7 && enemy.alerted;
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
  const aim = event.sourceId ? state?.players[event.sourceId] : null;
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

let lastGroundSound = 0;
function playGroundSound(event: CombatEvent) {
  const now = performance.now();
  if (now - lastGroundSound < 75) return;
  lastGroundSound = now;
  const heavy = event.abilityId?.startsWith("boss") || event.abilityId?.startsWith("arena");
  const school = event.school;
  const sound = school === "frost" ? "frost" : school === "fire" ? "ember"
    : school === "lightning" ? "storm" : school === "physical" ? "steel" : "shade";
  if (event.abilityId === "enemy_volley") return looseArrow(event);
  foley(event, sound, heavy ? .9 : .39, heavy ? .77 : .96, 0, "ground");
  if (heavy) gliss(150, 43, .36, "sine", .068);
}

function enemyGrowl(type: string, volume: number) {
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

function playCastStartSound(event: CombatEvent) {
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
  return state.players[sourceId]?.classId || null;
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
  if (/moonfire|starfall/.test(id)) return "arcane";
  if (/lightning|thunder|storm/.test(id) && !/divine_storm/.test(id)) return "lightning";
  if (/fire|flame|meteor|searing|explosive/.test(id) || school === "fire") return "fire";
  if (/frost|ice|blizzard|cold/.test(id) || school === "frost") return "frost";
  if (/arcane/.test(id) || school === "arcane" || school === "magical") return "arcane";
  if (/shadow|vanish|shadowstep/.test(id) || school === "shadow") return "shadow";
  if (/poison/.test(id) || school === "poison") return "poison";
  if (/heal|renew|rejuvenation|riptide|wild_growth|lay_on_hands/.test(id)) return "healing";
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
  if (event.status === "stunned") foley(event, "steel", .28, .77, .05);
  if (event.status === "slowed") foley(event, "frost", .23, 1.32);
}

let lastHitAt = 0;
function playHitSound(event: CombatEvent) {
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
  audioContext ||= new AudioContext();
  return audioContext.state === "running" ? audioContext : null;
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
  if (groundAim.slot === slot) return groundAim.cancel();
  if (me && ability && abilityResourceShortfall(me, ability) > 0) {
    const button = document.querySelector<HTMLButtonElement>(`#action [data-ability-id="${CSS.escape(ability.id)}"]`);
    if (button) showAbilityTooltip(button);
    return;
  }
  if (ability?.targetType === "ground") {
    hideAbilityTooltip();
    groundAim.begin(ability, slot);
    return;
  }
  if (groundAim.slot) groundAim.cancel();
  send({ type: "cast_ability", abilitySlot: slot });
}

function coneOfColdVisual(center: Vector3, facing: number) {
  const root = new TransformNode("cone-of-cold-vfx", scene);
  root.position = center.clone();
  root.rotation.y = facing;
  const radius = 7.5;
  const halfAngle = 75 * Math.PI / 360;
  const segments = 22;
  const positions: number[] = [0, 0.07, 0];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = -halfAngle + i / segments * halfAngle * 2;
    positions.push(Math.sin(angle) * radius, 0.07, Math.cos(angle) * radius);
    if (i > 0) indices.push(0, i, i + 1);
  }
  const wedge = new Mesh("cone-of-cold-ground", scene);
  const vertexData = new VertexData();
  vertexData.positions = positions;
  vertexData.indices = indices;
  vertexData.applyToMesh(wedge);
  wedge.parent = root;
  const wedgeMat = transparentMat("cone-of-cold-ground-mat", new Color3(0.25, 0.74, 1), 0.34);
  wedgeMat.emissiveColor = new Color3(0.2, 0.65, 1);
  wedgeMat.backFaceCulling = false;
  wedge.material = wedgeMat;
  const rimPoints = Array.from({ length: segments + 1 }, (_, i) => {
    const angle = -halfAngle + i / segments * halfAngle * 2;
    return new Vector3(Math.sin(angle) * radius, 0.14, Math.cos(angle) * radius);
  });
  const rim = MeshBuilder.CreateLines("cone-of-cold-rim", { points: [Vector3.Zero(), ...rimPoints, Vector3.Zero()] }, scene);
  rim.parent = root;
  rim.color = new Color3(0.75, 0.96, 1);
  rim.alpha = 0.95;
  const shards = Array.from({ length: 38 }, (_, i) => {
    const shard = MeshBuilder.CreatePolyhedron(`cone-ice-shard-${i}`, { type: i % 2 ? 1 : 2, size: 0.12 + (i % 5) * 0.055 }, scene);
    shard.parent = root;
    const shardMat = transparentMat(`cone-ice-shard-${i}-mat`, i % 3 ? new Color3(0.32, 0.82, 1) : new Color3(0.82, 0.98, 1), 0.92);
    shardMat.emissiveColor = new Color3(0.25, 0.72, 1);
    shard.material = shardMat;
    return { shard, material: shardMat, angle: -halfAngle + (i % 13) / 12 * halfAngle * 2, lane: 0.25 + ((i * 37) % 70) / 100, delay: (i % 9) / 18 };
  });
  const frostClouds = Array.from({ length: 18 }, (_, i) => {
    const cloud = MeshBuilder.CreateSphere(`cone-frost-cloud-${i}`, { diameter: 0.55 + (i % 4) * 0.18, segments: 6 }, scene);
    cloud.parent = root;
    const material = transparentMat(`cone-frost-cloud-${i}-mat`, new Color3(0.65, 0.9, 1), 0.22);
    cloud.material = material;
    return { cloud, material, angle: -halfAngle + (i % 9) / 8 * halfAngle * 2, delay: (i % 6) / 15 };
  });
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / 900;
    const wave = Math.min(1, progress * 2.1);
    wedge.scaling.z = wave;
    rim.scaling.z = wave;
    wedgeMat.alpha = Math.max(0, 0.42 * (1 - progress));
    rim.alpha = Math.max(0, 1 - progress);
    shards.forEach((entry) => {
      const p = Math.max(0, Math.min(1, (progress - entry.delay) / 0.68));
      const distance = radius * entry.lane * p;
      entry.shard.position.set(Math.sin(entry.angle) * distance, 0.18 + Math.sin(p * Math.PI) * 0.9, Math.cos(entry.angle) * distance);
      entry.shard.rotation.x += 0.16;
      entry.shard.rotation.y += 0.2;
      entry.material.alpha = Math.sin(p * Math.PI) * 0.95;
    });
    frostClouds.forEach((entry) => {
      const p = Math.max(0, Math.min(1, (progress - entry.delay) / 0.65));
      const distance = radius * p * (0.45 + entry.delay);
      entry.cloud.position.set(Math.sin(entry.angle) * distance, 0.35 + p * 0.45, Math.cos(entry.angle) * distance);
      entry.cloud.scaling.setAll(0.35 + p * 1.5);
      entry.material.alpha = Math.sin(p * Math.PI) * 0.24;
    });
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
    }
  });
}

function playSignatureSpellEffect(event: CombatEvent) {
  if (!event.abilityId) return;
  const source = event.sourceId ? meshes.get(event.sourceId) : null;
  const target = event.targetId ? meshes.get(event.targetId) : null;
  const sourcePos = source?.position;
  const targetPos = target?.position;
  const id = event.abilityId;
  const signatureStyle: Record<string, { color: Color3; radius: number }> = {
    warrior_execute: { color: new Color3(0.9, 0.04, 0.02), radius: 2.2 },
    hunter_disengage: { color: new Color3(0.75, 0.62, 0.35), radius: 2.8 },
    priest_holy_nova: { color: new Color3(1, 0.9, 0.3), radius: 5 },
    priest_leap_of_faith: { color: new Color3(1, 0.85, 0.58), radius: 2.2 },
    mage_dragons_breath: { color: new Color3(1, 0.16, 0.01), radius: 4.5 },
    rogue_fan_of_knives: { color: new Color3(0.6, 0.72, 0.78), radius: 5 },
    rogue_shadowstep: { color: new Color3(0.48, 0.1, 0.75), radius: 2 },
    druid_starfall: { color: new Color3(0.4, 0.7, 1), radius: 8 },
    druid_wild_growth: { color: new Color3(0.2, 0.9, 0.25), radius: 7 },
    shaman_thunderstorm: { color: new Color3(0.08, 0.62, 1), radius: 5.5 },
    shaman_riptide: { color: new Color3(0.08, 0.75, 1), radius: 2.2 },
    paladin_divine_storm: { color: new Color3(1, 0.72, 0.08), radius: 4.5 },
    paladin_avengers_shield: { color: new Color3(1, 0.68, 0.06), radius: 2.2 },
  };
  const style = signatureStyle[id];
  const burstCenter = targetPos || sourcePos;
  if (style && burstCenter) layeredSpellBurst(id, burstCenter, style.radius, style.color);
  if (id === "warrior_execute" && targetPos) expandingDisc("execute", targetPos, 2.2, new Color3(0.85, 0.03, 0.02), 420, 0.36);
  else if (id === "hunter_disengage" && sourcePos) expandingDisc("disengage", sourcePos, 2.6, new Color3(0.72, 0.62, 0.4), 480, 0.25);
  else if (id === "priest_holy_nova" && sourcePos) expandingDisc("holy-nova", sourcePos, 5, new Color3(1, 0.9, 0.35), 720, 0.38);
  else if (id === "priest_leap_of_faith" && sourcePos && targetPos) projectile(targetPos, sourcePos, new Color3(1, 0.9, 0.65), 360, source);
  else if (id === "mage_dragons_breath" && sourcePos) dragonBreathVisual(sourcePos, state?.players[event.sourceId || ""]?.facing || 0);
  else if (id === "rogue_fan_of_knives" && sourcePos) expandingDisc("fan-of-knives", sourcePos, 5, new Color3(0.62, 0.72, 0.76), 460, 0.28);
  else if (id === "rogue_shadowstep" && targetPos) expandingDisc("shadowstep", targetPos, 1.8, new Color3(0.48, 0.12, 0.72), 420, 0.34);
  else if (id === "druid_starfall" && sourcePos) expandingDisc("starfall", sourcePos, 8, new Color3(0.4, 0.7, 1), 700, 0.22);
  else if (id === "druid_wild_growth" && targetPos) expandingDisc("wild-growth", targetPos, 7, new Color3(0.25, 0.9, 0.25), 680, 0.26);
  else if (id === "shaman_thunderstorm" && sourcePos) expandingDisc("thunderstorm", sourcePos, 5.5, new Color3(0.15, 0.65, 1), 620, 0.42);
  else if (id === "shaman_riptide" && sourcePos && targetPos) projectile(sourcePos, targetPos, new Color3(0.1, 0.72, 1), 360, target);
  else if (id === "paladin_divine_storm" && sourcePos) expandingDisc("divine-storm", sourcePos, 4.5, new Color3(1, 0.75, 0.12), 650, 0.4);
  else if (id === "paladin_avengers_shield" && sourcePos && targetPos) projectile(sourcePos, targetPos, new Color3(1, 0.72, 0.08), 420, target);
}

function layeredSpellBurst(name: string, center: Vector3, radius: number, color: Color3) {
  expandingDisc(`${name}-outer`, center, radius, color, 760, 0.28);
  window.setTimeout(() => expandingDisc(`${name}-inner`, center, radius * 0.68, new Color3(Math.min(1, color.r + 0.28), Math.min(1, color.g + 0.2), Math.min(1, color.b + 0.16)), 560, 0.38), 70);
  const shards = Array.from({ length: 18 }, (_, i) => {
    const shard = MeshBuilder.CreatePolyhedron(`${name}-rune-shard-${i}`, { type: i % 2 ? 1 : 2, size: 0.11 + (i % 4) * 0.035 }, scene);
    const angle = i * Math.PI * 2 / 18;
    shard.position = center.add(new Vector3(Math.sin(angle) * radius * 0.28, 0.2 + (i % 3) * 0.15, Math.cos(angle) * radius * 0.28));
    const material = mat(`${name}-rune-shard-${i}-mat`, color);
    material.emissiveColor = color.scale(0.9);
    shard.material = material;
    return { shard, material, angle, speed: radius * (0.65 + (i % 4) * 0.1) };
  });
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = Math.min(1, (performance.now() - started) / 720);
    shards.forEach((entry, i) => {
      const distance = entry.speed * progress;
      entry.shard.position.x = center.x + Math.sin(entry.angle) * distance;
      entry.shard.position.z = center.z + Math.cos(entry.angle) * distance;
      entry.shard.position.y = 0.25 + Math.sin(progress * Math.PI) * (1.1 + (i % 3) * 0.25);
      entry.shard.rotation.x += 0.11;
      entry.shard.rotation.y += 0.15;
      entry.material.alpha = 1 - progress;
    });
    if (progress >= 1) {
      scene.onBeforeRenderObservable.remove(observer);
      shards.forEach(({ shard }) => shard.dispose());
    }
  });
}

function dragonBreathVisual(center: Vector3, facing: number) {
  const root = new TransformNode("dragon-breath-vfx", scene);
  root.position = center.clone();
  root.rotation.y = facing;
  const scale = 1.15;
  const crimson = new Color3(0.42, 0.035, 0.025);
  const bone = new Color3(0.72, 0.2, 0.08);
  const skull = MeshBuilder.CreatePolyhedron("dragon-head", { type: 1, size: 1.05 * scale }, scene);
  skull.parent = root; skull.position.set(0, 2.75, 0.35); skull.scaling.set(1.05, 0.72, 1.18); skull.material = mat("dragon-head-mat", crimson);
  const snout = box("dragon-snout", { width: 1.15, height: 0.5, depth: 1.45 }, bone); snout.parent = root; snout.position.set(0, 2.55, 1.25);
  const jaw = box("dragon-jaw", { width: 1.05, height: 0.22, depth: 1.25 }, crimson.scale(0.7)); jaw.parent = root; jaw.position.set(0, 2.18, 1.3); jaw.rotation.x = -0.18;
  for (const side of [-1, 1]) {
    const horn = MeshBuilder.CreateCylinder(`dragon-horn-${side}`, { diameterTop: 0, diameterBottom: 0.28, height: 1.25, tessellation: 5 }, scene);
    horn.parent = root; horn.position.set(side * 0.72, 3.45, 0); horn.rotation.z = side * -0.55; horn.rotation.x = -0.35; horn.material = mat(`dragon-horn-${side}-mat`, new Color3(0.16, 0.08, 0.04));
    const eye = MeshBuilder.CreateSphere(`dragon-eye-${side}`, { diameter: 0.2, segments: 6 }, scene);
    eye.parent = root; eye.position.set(side * 0.48, 2.88, 0.83); const eyeMat = mat(`dragon-eye-${side}-mat`, new Color3(1, 0.65, 0.04)); eyeMat.emissiveColor = new Color3(1, 0.12, 0); eye.material = eyeMat;
  }
  const flames = Array.from({ length: 34 }, (_, i) => {
    const flame = MeshBuilder.CreatePolyhedron(`dragon-flame-${i}`, { type: i % 2 ? 1 : 2, size: 0.18 + (i % 5) * 0.07 }, scene);
    flame.parent = root;
    const flameMat = transparentMat(`dragon-flame-${i}-mat`, i % 3 ? new Color3(1, 0.18, 0.01) : new Color3(1, 0.75, 0.08), 0.95);
    flameMat.emissiveColor = i % 3 ? new Color3(1, 0.08, 0) : new Color3(1, 0.55, 0.02);
    flame.material = flameMat;
    return { flame, material: flameMat, lane: (i % 7 - 3) / 3, delay: (i % 11) / 11 };
  });
  const smoke = Array.from({ length: 15 }, (_, i) => {
    const puff = MeshBuilder.CreateSphere(`dragon-smoke-${i}`, { diameter: 0.45 + (i % 4) * 0.16, segments: 6 }, scene);
    puff.parent = root; const smokeMat = transparentMat(`dragon-smoke-${i}-mat`, new Color3(0.16, 0.13, 0.12), 0.32); puff.material = smokeMat;
    return { puff, material: smokeMat, delay: i / 15, side: i % 2 ? 1 : -1 };
  });
  const started = performance.now();
  const observer = scene.onBeforeRenderObservable.add(() => {
    const progress = (performance.now() - started) / 1250;
    const headPulse = Math.min(1, progress * 7) * Math.min(1, (1.25 - progress) * 6);
    root.scaling.setAll(Math.max(0.01, headPulse));
    jaw.rotation.x = -0.18 - Math.sin(Math.min(1, progress * 4) * Math.PI) * 0.35;
    flames.forEach((entry, i) => {
      const p = Math.max(0, Math.min(1, (progress - entry.delay * 0.28) / 0.7));
      entry.flame.position.set(entry.lane * (0.18 + p * 1.4), 2.38 + Math.sin(i * 2.1 + p * 12) * 0.24, 1.75 + p * 8.5);
      entry.flame.scaling.setAll(0.45 + Math.sin(p * Math.PI) * 1.5);
      entry.material.alpha = Math.sin(p * Math.PI) * 0.95;
      entry.flame.rotation.x += 0.14; entry.flame.rotation.z += 0.18;
    });
    smoke.forEach((entry, i) => {
      const p = Math.max(0, Math.min(1, (progress - 0.28 - entry.delay * 0.22) / 0.7));
      entry.puff.position.set(entry.side * p * (0.5 + i % 3), 2.6 + p * 1.5, 2.2 + p * 7.2);
      entry.puff.scaling.setAll(0.2 + p * 2.1);
      entry.material.alpha = Math.sin(p * Math.PI) * 0.3;
    });
    if (progress >= 1.25) {
      scene.onBeforeRenderObservable.remove(observer);
      root.dispose(false,true);
    }
  });
}
function flushSendQueue() {
  while (sendQueue.length && ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(sendQueue.shift()));
  }
}
function send(msg: unknown) {
  // A stale cast, move or vote should never replay after reconnection.
  if (state && ws.readyState !== WebSocket.OPEN) return;
  if (msg && typeof msg === "object" && "type" in msg && msg.type === "input") {
    lastInputYaw = orbit.yaw;
    lastInputAt = performance.now();
    msg = { ...msg, direction: movementDirection() };
  }
  sendQueue.push(msg);
  flushSendQueue();
}
function text(id: string, value: string) { const element=document.querySelector(`#${id}`); if(element) element.textContent = value; }
function width(id: string, value: number) { (document.querySelector(`#${id}`) as HTMLElement).style.width = `${Math.max(0, Math.min(1, value)) * 100}%`; }
