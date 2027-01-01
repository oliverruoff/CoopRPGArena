import { concealedFrom, frostNovaRemaining, silenceRemaining, sigil, type Visibility } from "./special-spells";
import { botRoleLabel } from "./bot-picker";
import { armorReduction, combatRolePicker, roleLabel, type CombatRole } from "./combat-role";
import { installLoadout } from "./pvp-loadout";
import { availableAttribute } from "./pvp-builds";
import { arenaKeys, keyHtml, matchStatsShortcut, targetingHelp } from "./action-keys";
import { abilityCastTime, abilityCooldown, abilityMetrics, autoAttackPreview, formAbilityStats } from "./ability-values";
import { wardZ, type Terraces } from "./pvp-moonwake-surface";
import { installBattlegroundHud, type Battleground } from "./battleground-hud";
import { bindTouchTap } from "./combat-input";
import "./battleground-lobby-mobile.css";
export { interactableFlag, type Battleground, type BattlegroundFlag, type BattlegroundPickup, type BattlegroundTeam } from "./battleground-hud";
export const isPvpMode = location.pathname.startsWith("/pvp");

type Send = (message: Record<string, unknown>) => void;
type Stats = Record<string, number>;
type Fighter = Visibility & {
  combatRole?: CombatRole; baseStats?: Stats;
  id: string; name: string; classId: string; team: string | null; build: string[];
  hp: number; maxHealth: number;
  abilities: string[]; abilitySlots: Record<string, number>;
  targetId: string | null; occluded?: boolean; stealthed: boolean; stunned: boolean; iceBlocked: boolean;
  wins: number; ready: boolean; isBot: boolean; randomClass?: boolean; botRole?: string; disconnected: boolean;
  spectator: boolean; dead: boolean; stats: Stats; position: {x:number; y:number; z:number};
  surrendered?: boolean; form?: string | null; shield?: number;
  casting?: {abilityId:string} | null;
  statsSummary: {
    damage: number; healing: number; healingReceived: number; taken: number; kills: number; deaths: number; biggestHit: number;
    flagCaptures?: number; flagReturns?: number; honor?: number; honorableKills?: number;
  };
};
type Attribute = { name: string; stat: string; mode: string; value: number };
type Spell = {
  formSkill?: boolean; requiredForm?: string;
  effects?: { type: string; form?: string }[];
  id: string; classId: string; name: string; description: string;
  range: number; cooldown: number; castTime: number; resourceCost: { amount: number; type: string };
};
export type PvpState = {
  legacy?: { tag: string | null; error: string };
  arenaChoice: keyof typeof arenaNames;
  arena?: { id: Exclude<keyof typeof arenaNames, "random">; radius:number; terraces?: Terraces; boundary?: {x:number; z:number}[]; pillars:{x:number; z:number; radius:number}[] };
  players: Record<string,Fighter>; you: string; mode: "teams" | "ffa" | "battleground";
  battleground?: Battleground;
  classes: Record<string, {
    id: string; name: string; baseStats: Stats; resourceType: string;
    damageMultipliers?: { auto: number; ability: number }; arenaDamageMultiplier?: number;
  }>;
  abilities: Record<string, Spell>; attributes: Record<string,Attribute>;
  matchState: string; winner: string | null; countdown: number | null;
  preparation: number; maxTeamSize: number; buildPoints: number; maxSpells: number;
  roundNumber: number; rematchVotes: string[];
  elapsed: number;
};

let latest: PvpState;
let renderBuild: ReturnType<typeof installBuildEditor>;
let renderBattleground: ReturnType<typeof installBattlegroundHud>;
let playCountdown: (seconds: number) => void;
const arenaNames = {
  random: "Random arena", blade_ridge: "Blade Gorge", tidevault: "Tidevault", skyreach: "Skyreach Highlands",
  duskveil: "Duskveil Abbey", moonwake: "Moonwake Temple", emberfall: "Emberfall Vale", suncrest: "Suncrest Basin",
};
const statLabels: Record<string,string> = {
  maxHealth:"Health", maxResource:"Resource", attackPower:"Attack Power", spellPower:"Spell Power",
  armor:"Armor", critChance:"Critical Chance", moveSpeed:"Move Speed",
  autoAttackDamage:"Auto Damage", cooldownReduction:"Cooldown Reduction", castSpeed:"Cast Speed",
  resourceCostMultiplier:"Resource Costs", resourceRegen:"Resource Regen"
};
const classRoles: Record<string,string> = {
  warrior:"Damage / Tank", hunter:"Marksman", priest:"Healer", mage:"Burst caster",
  deathknight:"Rune knight", warlock:"Demon binder", rogue:"Assassin", druid:"Shapeshifter", shaman:"Stormcaller", paladin:"Damage / Tank"
};
const asPercent = new Set(["critChance", "cooldownReduction"]);
const el = (id: string) => document.getElementById(id)!;
const btn = (id: string) => el(id) as HTMLButtonElement;
function escapeHtml(value: string) {
  return String(value ?? "").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));
}
const priorMarkup = new WeakMap<HTMLElement, string>();
function markup(id: string, value: string) {
  const node = el(id);
  if (priorMarkup.get(node) !== value) {
    node.innerHTML = value;
    priorMarkup.set(node, value);
  }
}
function number(stat: string, value: number) {
  return asPercent.has(stat) ? `${+(value*100).toFixed(2)}%` : String(+value.toFixed(2));
}
function statDescription(a: Attribute) {
  const label = statLabels[a.stat] || a.name;
  if (a.mode === "mult") return `${a.value >= 1 ? "+" : "−"}${Math.round(Math.abs(a.value-1)*100)}% ${label} per point`;
  return `+${number(a.stat, a.value)} ${label} per point`;
}

export function pvpWsUrl(defaultUrl: string, token: string) {
  const base = defaultUrl.replace(/\/ws(?:\?.*)?$/, "/ws/pvp");
  return base + "?actors=delta1" + (token ? "&token=" + encodeURIComponent(token) : "");
}

// Project the PvP state onto the common combat renderer without inventing
// enemies or sharing co-op talents, levels or account bonuses.
export function adaptPvpSnapshot(raw: any, previous: any) {
  if (!isPvpMode) return raw;
  const classes = raw.classes ?? previous?.classes ?? {};
  const abilities = raw.abilities ?? previous?.abilities ?? {};
  const attributes = raw.attributes ?? previous?.attributes ?? {};
  const players = Object.fromEntries(Object.entries<any>(raw.players).map(([id, patch]) => {
    // The ordered socket always starts with a full roster. Every subsequent
    // patch lists all current IDs, including unchanged players and new arrivals.
    const prior = raw.actorDelta && id !== raw.you && previous?.players[id];
    if (prior && !raw.actorDelta[id] && Object.keys(patch).length === 0) return [id, prior];
    const p = prior ? {...prior, ...patch} : patch;
    if (prior) for (const key of raw.actorDelta[id] ?? []) delete p[key];
    const activeEffects = p.activeEffects.map((effect: any) => ({
      ...effect, id: `${id}:${effect.sourceId}:${effect.abilityId}`, permanent: effect.permanent || effect.remaining > 3600, stacks: 1
    }));
    return [id, {...p, activeEffects, level:1, xp:0, pendingUpgrades:[], baseStats:p.baseStats ?? classes[p.classId]?.baseStats ?? {}}];
  }));
  const matchStats = Object.fromEntries(Object.entries<Fighter>(players).map(([id, p]) => {
    const stats = p.statsSummary;
    return [id, { name:p.name, classId:p.classId, spectator:p.spectator, level:1,
      damageDealt:stats.damage, healingDone:stats.healing, healingReceived:stats.healingReceived, damageTaken:stats.taken,
      kills:stats.kills, deaths:stats.deaths, biggestHit:stats.biggestHit }];
  }));
  return {...raw, arena:raw.arena ?? previous?.arena, players, enemies:{}, mapObjects:[], mapRevision:1, abilities, classes, attributes, upgrades:[], matchStats,
    wave:{ number:raw.roundNumber, state:"active", aliveEnemies:0, nextWaveIn:raw.preparation } };
}

type BuildHero = Pick<Fighter, "classId" | "build" | "abilities" | "abilitySlots" | "stats" | "ready" | "spectator">;
export type BuildState = Pick<PvpState, "legacy" | "you" | "classes" | "abilities" | "attributes" | "matchState" | "buildPoints" | "maxSpells">
  & {players: Record<string, BuildHero>; mode?: string};

export const buildPanel = `
        <div class="pvpBuildTop">
          <h2>Battle talents</h2>
          <span class="pvpCounter"><b id="pvpPointsUsed">0</b> / 10</span>
          <div class="pvpProgress"><i></i></div>
          <button id="pvpQuick" data-testid="pvp-quick-build">Quick build</button>
        </div>
        <div class="pvpBuildControls">
          <div class="pvpTabs">
            <button data-tab="spells">Spells <span id="pvpSpellCount"></span></button>
            <button data-tab="stats">Attributes</button>
            <button id="pvpBuilds" data-testid="pvp-builds" aria-haspopup="dialog" disabled>My builds</button>
            <button id="pvpReset">Reset</button>
          </div>
          <div class="pvpLoadout" hidden>
            <div class="pvpLoadoutHeading"><span class="pvpEyebrow">Action bar</span><span id="pvpSlotHint" role="status"></span></div>
            <div id="pvpSlots" role="group" aria-label="Action bar" aria-describedby="pvpSlotHint"></div>
          </div>
        </div>
        <div id="pvpChoices"></div>`;

export function installBuildEditor(lobby: HTMLElement, send: Send) {
  const renderLoadout = installLoadout(lobby, send);
  lobby.dataset.pvpTab = "spells";
  let current: BuildState;
  lobby.addEventListener("click", event => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button || !current) return;
    const {choice, tab, refund} = button.dataset;
    if (button.id === "pvpQuick") send({type:"quick_build"});
    if (button.id === "pvpReset") send({type:"reset_build"});
    if (choice) send({type:"toggle_build", choice});
    if (refund) send({type:"refund_stat", choice:refund});
    if (tab) {
      lobby.dataset.pvpTab = tab;
      renderChoices(current, current.players[current.you]);
      const choices = el("pvpChoices");
      choices.scrollTop = 0;
      if (!isPvpMode) return;
      // On phones the lobby scrolls instead of the list. Keep the pinned
      // controls in place and reveal the new tab's first row.
      const controls = lobby.querySelector<HTMLElement>(".pvpBuildControls")!;
      const top = choices.getBoundingClientRect().top - controls.offsetHeight;
      if (top < 0 || (current.mode === "battleground" && getComputedStyle(controls).position === "sticky")) lobby.scrollTop += top;
    }
  });
  return (state: BuildState) => {
    current = state;
    renderLoadout(state);
    const me = state.players[state.you];
    if (state.matchState !== "lobby" || !me) return;
    renderChoices(state, me);
    el("pvpPointsUsed").textContent = String(me.build.length);
    lobby.querySelector<HTMLElement>(".pvpProgress i")!.style.width = `${100*me.build.length/state.buildPoints}%`;
    btn("pvpQuick").disabled = !me.classId;
    btn("pvpReset").disabled = !me.build.length;
  };
}

export function installPvpLobby(send: Send, targetPlayer: (id: string) => void, cue: (seconds: number) => void) {
  playCountdown = cue;
  document.body.classList.add("pvpUnified");
  const lobby = el("lobby");
  const modeNav = lobby.querySelector(".modeNav")!;
  // The first snapshot supplies team membership and the bot button's action.
  // Don't accept a tap before those controls actually know what to send.
  lobby.inert = true;
  lobby.innerHTML = `
    <header class="pvpUnifiedHeader">
      <img src="/favicon.svg" alt="">
      <div class="pvpArenaTitle"><span class="pvpEyebrow" id="pvpCategory">Arena · PvP</span>
        <h1><button id="pvpArena" data-testid="pvp-choose-arena" aria-haspopup="dialog">Random arena</button></h1>
      </div>
      <div class="pvpBattleModes" role="group" aria-label="Battle mode">
        <button data-mode-choice="teams" data-testid="pvp-mode-teams">Teams</button>
        <button data-mode-choice="ffa" data-testid="pvp-mode-ffa">Free-for-all</button>
        <button data-mode-choice="battleground" data-testid="pvp-mode-battleground">Battleground</button>
      </div>
      <button type="button" class="settingsButton" aria-label="Settings"></button>
    </header>
    <dialog id="arenaPicker" aria-labelledby="arenaPickerTitle">
      <header><h2 id="arenaPickerTitle">Choose the arena</h2>
        <button id="closeArenaPicker" aria-label="Close arena selection">×</button></header>
      <div>
        <button data-arena="random" data-testid="pvp-arena-random"><b>Random arena</b><small>Draw again each round</small></button>
        <button data-arena="blade_ridge" data-testid="pvp-arena-blade_ridge"><b>Blade Gorge</b><small>Bridge · Two levels</small></button>
        <button data-arena="tidevault" data-testid="pvp-arena-tidevault"><b>Tidevault</b><small>Island · Six obelisks</small></button>
        <button data-arena="skyreach" data-testid="pvp-arena-skyreach"><b>Skyreach Highlands</b><small>Floating isle · Four pillars</small></button>
        <button data-arena="duskveil" data-testid="pvp-arena-duskveil"><b>Duskveil Abbey</b><small>Ruined cloister · Central crypt</small></button>
        <button data-arena="moonwake" data-testid="pvp-arena-moonwake"><b>Moonwake Temple</b><small>High paths · Shifting ward</small></button>
        <button data-arena="emberfall" data-testid="pvp-arena-emberfall"><b>Emberfall Vale</b><small>Capture the flag · First to 3</small></button>
        <button data-arena="suncrest" data-testid="pvp-arena-suncrest"><b>Suncrest Basin</b><small>5 bases · 2,000 resources · 15 vs 15</small></button>
      </div>
    </dialog>
    <main class="pvpUnifiedGrid">
      <section class="pvpTeamPanel blue">
        <header class="pvpTeamBanner">
          <span class="pvpEyebrow" id="pvpLeftBanner">Western gate</span>
          <h2><span id="pvpLeftTeam">Blue Team</span> <b id="pvpBlueCount"></b></h2>
        </header>
        <div id="pvpBlue"></div>
        <button data-team="blue" data-testid="team-blue">Join Blue</button>
        <button data-join-ffa data-testid="pvp-join-ffa">Enter arena</button>
        <button id="pvpBench">Sit out</button>
      </section>
      <section class="pvpBuild">
        <div class="pvpMobileTeams" aria-label="Choose your team">
          <button data-team="blue">Join Blue</button><button data-team="red">Join Red</button>
          <button data-join-ffa>Enter arena</button>
        </div>
        <div id="pvpQuickFill" role="group" aria-label="Quick fill" hidden>
          <div><strong>Quick fill</strong><small>Replaces bots with random classes</small></div>
          <button data-fill="5" data-testid="pvp-fill-5">5 vs 5</button>
          <button data-fill="10" data-testid="pvp-fill-10">10 vs 10</button>
          <button data-fill="15" data-testid="pvp-fill-15" hidden>15 vs 15</button>
          <button id="pvpManual" data-testid="pvp-fill-custom">Custom</button>
        </div>
        <div class="pvpBuildTop">
          <label class="pvpName"><span class="pvpEyebrow">Gladiator</span><input id="playerName" aria-label="Gladiator name" maxlength="18" data-testid="pvp-name" disabled></label>
          <button id="profileButton" type="button" data-testid="profile-button" aria-haspopup="dialog">Token</button>
          <button id="pvpStats" type="button" data-testid="pvp-live-stats">Live Stats</button>
        </div>
        <div id="pvpClasses" class="pvpClassGrid"></div>
        ${combatRolePicker}
        ${buildPanel}
        <footer>
          <button id="pvpRosters" data-testid="pvp-rosters" aria-controls="pvpBlue pvpRed" aria-expanded="false">Roster</button>
          <button id="manageBots" data-testid="pvp-add-bot" aria-haspopup="dialog" aria-controls="botPicker" disabled>+ Bots</button>
          <span id="pvpHint"></span><button id="pvpReady" data-testid="pvp-ready">Ready</button>
        </footer>
      </section>
      <section class="pvpTeamPanel red">
        <div id="pvpRedPanel">
          <header class="pvpTeamBanner">
            <span class="pvpEyebrow" id="pvpRightBanner">Eastern gate</span>
            <h2><span id="pvpRightTeam">Red Team</span> <b id="pvpRedCount"></b></h2>
          </header>
          <div id="pvpRed"></div><button data-team="red" data-testid="team-red">Join Red</button>
        </div>
        <div class="pvpRules">
          <span class="pvpEyebrow">Battle rules</span>
          <p id="pvpRulesText"></p>

          <p id="pvpControls">${targetingHelp}</p>
          <p id="pvpLock"></p>
        </div>
      </section>
    </main>
    <aside id="pvpLiveStats" aria-label="Live character stats">
      <button id="pvpStatsClose" aria-label="Close live stats">×</button><div id="pvpStatsContent"></div>
    </aside>
    <div id="pvpCountdown" role="status" data-testid="pvp-countdown"></div>`;
  lobby.querySelector(".pvpBattleModes")!.before(modeNav);
  renderBuild = installBuildEditor(lobby, send);
  el("hud").insertAdjacentHTML("beforeend", `
    <div id="arenaCountdown" role="status" data-testid="arena-countdown"></div><div id="pvpWarning" role="status"></div>
    <div id="pvpSidebar" hidden>
      <canvas id="pvpMap" width="360" height="270" aria-label="Arena map with allies and visible opponents"></canvas>
      <div id="pvpWard" hidden title="Stand in the glowing circle to take 25% less damage. It swaps terraces every 12 seconds."></div>
      <div id="pvpOpponents" role="group" aria-label="Target opponents"></div>
    </div>`);
  const opponents = el("pvpOpponents");
  const selectOpponent = (target: EventTarget | null) => {
    const button = (target as Element).closest<HTMLButtonElement>("button");
    if (button?.dataset.id && !button.disabled) targetPlayer(button.dataset.id);
  };
  opponents.onclick = event => selectOpponent(event.target);
  bindTouchTap(opponents, "button", selectOpponent);
  el("endTitle").insertAdjacentHTML("afterend", '<div id="pvpWinner"></div>');
  renderBattleground = installBattlegroundHud(send, targetPlayer);
  el("restart").insertAdjacentHTML("beforebegin", '<button id="pvpRematch" data-testid="pvp-rematch">Rematch</button>');
  btn("pvpRematch").onclick = () => send({type:"rematch"});
  el("endMatch").textContent = "Concede";
  const picker = el("arenaPicker") as HTMLDialogElement;
  lobby.onclick = event => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button || !latest) return;
    const {team, class: classId, modeChoice, arena, fill} = button.dataset;
    if (arena) {
      send({type:"select_arena", arena});
      picker.close();
    }
    const me = latest.players[latest.you];
    if (modeChoice) send({type:"select_mode", mode:modeChoice});
    if (team) send({type:"select_team", team});
    if (fill) send({type:"quick_fill", size:Number(fill)});
    if (button.hasAttribute("data-join-ffa")) send({type:"join_ffa"});
    if (classId) {
      send({type:"select_class", classId});
      lobby.dataset.pvpTab = "spells";
      el("pvpChoices").scrollTop = 0;
    }
    switch (button.id) {
      case "pvpArena": picker.showModal(); break;
      case "closeArenaPicker": picker.close(); break;
      case "pvpBench": send({type:"sit_out"}); break;
      case "pvpRosters": showRosters(lobby, !lobby.hasAttribute("data-rosters")); break;
      case "pvpManual": btn("manageBots").click(); break;
      case "pvpReady": send({type:"ready", ready:!me.ready}); break;
      case "pvpStats": document.body.classList.toggle("pvpStatsOpen"); break;
      case "pvpStatsClose": document.body.classList.remove("pvpStatsOpen"); break;
    }
  };
}

function showRosters(lobby: HTMLElement, open: boolean) {
  const returnTo = Number(lobby.dataset.rosters ?? 0);
  if (open) lobby.dataset.rosters = String(lobby.scrollTop);
  else delete lobby.dataset.rosters;
  const button = btn("pvpRosters");
  button.setAttribute("aria-expanded", String(open));
  button.textContent = open ? "Back" : "Roster";
  lobby.scrollTop = open ? 0 : returnTo;
}

function renderStats(state: PvpState, me: Fighter) {
  if (!me.classId) {
    markup("pvpStatsContent", "<h2>Live Stats</h2><p>Pick a class to see its attributes.</p>");
    return;
  }
  const hero = state.classes[me.classId];
  const base = me.baseStats ?? hero.baseStats;
  const rows = Object.entries(me.stats).filter(([stat]) => statLabels[stat]).map(([stat, raw]) => {
    const auto = stat === "autoAttackDamage";
    const value = auto ? autoAttackPreview(me.stats, hero).damage : raw;
    const delta = value - (auto ? autoAttackPreview(base, hero).damage : base[stat]);
    const change = Math.abs(delta) > 0.0001 ? ` <em>${delta > 0 ? "+" : ""}${number(stat,delta)}</em>` : "";
    const reduction = stat === "armor" ? ` · −${armorReduction(value)} DMG` : "";
    return `<div class="pvpStatRow" data-stat-tooltip="${stat}"><span>${statLabels[stat]}</span><b>${number(stat,value)}${reduction}${change}</b></div>`;
  }).join("");
  markup("pvpStatsContent", `<span class="pvpEyebrow">Live stats</span><h2>${escapeHtml(state.classes[me.classId].name)} ${roleLabel(me)}</h2>
    <p>${me.build.length}/${state.buildPoints} talents assigned</p>${rows}`);
}

function spellChoices(state: BuildState, me: BuildHero) {
  const spells = Object.values(state.abilities).filter(a => a.classId === me.classId);
  const preview = (a: Spell) => {
    const stats = formAbilityStats(a, me.stats, state.abilities);
    const cast = abilityCastTime(a, stats);
    const cooldown = Math.round((abilityCooldown(a, stats) + 1e-9) * 10) / 10;
    return {
      metrics: abilityMetrics(a, stats, state.classes[me.classId]),
      details: [a.range ? `${a.range} m` : "Self", `${cooldown}s cooldown`, cast ? `${cast}s cast` : "Instant"].join(" · ")
    };
  };
  return spells.filter(a => !a.formSkill).map(a => {
    const form = a.effects?.find(e => e.type === "shapeshift")?.form;
    const skill = form && spells.find(s => s.formSkill && s.requiredForm === form);
    return {
      id: "spell:" + a.id, test: "pvp-spell-" + a.id, name: a.name, info: a.description,
      ...preview(a), included: skill ? {id: skill.id, name: skill.name, ...preview(skill)} : null
    };
  });
}

function renderChoices(state: BuildState, me: BuildHero) {
  const tab = el("lobby").dataset.pvpTab;
  const choices = el("pvpChoices");
  const hero = state.classes[me.classId];
  const key = JSON.stringify([tab, state.mode, me.classId, me.build, me.abilitySlots, me.stats, hero?.damageMultipliers,
    hero?.arenaDamageMultiplier, state.maxSpells, state.buildPoints]);
  if (choices.dataset.key === key) return;
  choices.dataset.key = key;
  const capped = me.abilities.length >= state.maxSpells;
  const attributesCapped = !isPvpMode && me.build.length - me.abilities.length >= state.buildPoints - state.maxSpells;
  el("pvpSpellCount").textContent = `${me.abilities.length}/${state.maxSpells}`;
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach(b => {
    b.classList.toggle("selected", b.dataset.tab === tab);
    b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    b.classList.toggle("suggested", b.dataset.tab === "stats" && tab === "spells" && capped && me.build.length < state.buildPoints);
  });
  if (!me.classId) {
    markup("pvpChoices", `<p class="pvpEmpty">Choose a class to unlock Quick build and custom talents.<br>Pick up to ${state.maxSpells} spells and spend the remaining points on attributes.</p>`);
    return;
  }
  const entries = tab === "spells" ? spellChoices(state, me) : Object.entries(state.attributes)
    .filter(([id]) => availableAttribute(state, me.classId, id))
    .map(([id, a]) => ({
      id: "stat:" + id, test: "pvp-stat-" + id, name: a.name, info: statDescription(a),
      details: `Current · ${number(a.stat, me.stats[a.stat])}`, metrics: "", included: null
    }));
  const focus = choices.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.testid : undefined;
  markup("pvpChoices", entries.map(entry => {
    const count = me.build.filter(item => item === entry.id).length;
    const spell = tab === "spells" ? entry.id.slice(6) : "";
    const slot = spell && me.abilitySlots[spell];
    const full = !slot && (me.build.length >= state.buildPoints || (spell ? capped : attributesCapped));
    const art = spell && sigil(spell);
    return `<div class="pvpChoice${count ? " selected" : ""}">
      <button data-choice="${entry.id}" data-testid="${entry.test}" ${full ? "disabled" : ""}
        ${slot ? `data-pvp-spell="${spell}"` : ""} ${spell ? `aria-pressed="${!!slot}"` : ""}>
        <b>${art ? `<i class="spellMini" style="background:${art} center/cover"></i>` : ""}${escapeHtml(entry.name)}</b>
        ${entry.metrics}
        <small>${escapeHtml(entry.info)}</small>
        <em>${escapeHtml(entry.details)}</em>
        ${entry.included ? `<span class="pvpFormSkill">
          <span><b><i class="spellMini" style="background:${sigil(entry.included.id)} center/cover"></i>${escapeHtml(entry.included.name)}</b><em>${escapeHtml(entry.included.details)}</em></span>
          ${entry.included.metrics}
        </span>` : ""}
        <strong>${slot ? `✓ <kbd>${keyHtml(arenaKeys[slot])}</kbd>` : count || "+"}</strong>
      </button>
      ${tab === "stats" && count ? `<button data-refund="${entry.id}" aria-label="Refund ${entry.name}">−</button>` : ""}
    </div>`;
  }).join(""));
  if (focus) choices.querySelector<HTMLButtonElement>(`[data-testid="${focus}"]`)?.focus({preventScroll:true});
}

export function renderPvpLobby(state: PvpState, send: Send) {
  latest = state;
  const me = state.players[state.you];
  const lobby = el("lobby");
  const inLobby = state.matchState === "lobby";
  const battleground = state.mode === "battleground";
  if ((!inLobby || !battleground) && lobby.hasAttribute("data-rosters")) showRosters(lobby, false);
  document.body.classList.toggle("pvpBattleground", battleground);
  const picker = el("arenaPicker") as HTMLDialogElement;
  lobby.style.display = inLobby ? "block" : "none";
  renderBuild(state);
  if (!inLobby) {
    if (picker.open) picker.close();
    document.body.classList.remove("pvpStatsOpen");
    return;
  }
  if (!me) return;
  if (lobby.inert) lobby.inert = false;
  const ffa = state.mode === "ffa";
  const players = Object.values(state.players).filter(p => !p.spectator && p.team);
  const locked = players.some(p => p.ready && !p.isBot);
  const full = players.filter(p => !p.isBot).length >= state.maxTeamSize * 2;
  const randomName = battleground ? "Random bot" : "Training Bot";
  const randomClass = battleground ? "Rolls on start" : "Random";
  const card = (p: Fighter) => {
    const name = p.randomClass ? randomName : escapeHtml(p.name);
    const hero = p.randomClass ? randomClass : escapeHtml(state.classes[p.classId]?.name || "No class");
    const equipment = !p.isBot && roleLabel(p);
    const role = p.isBot ? botRoleLabel(p.botRole) : p.ready ? "Ready" : "Picking";
    return `<div class="pvpPlayer${p.id === me.id ? " me" : ""}${p.randomClass ? " pvpRandomBot" : ""}">
      <div><b>${name}</b><small>${hero}${equipment ? " · " + equipment : ""}${p.wins ? " · " + p.wins + " wins" : ""}</small></div>
      <em class="${p.ready ? "ready" : ""}">${role}</em></div>`;
  };
  const blue = players.filter(p => p.team === "blue" || ffa);
  const red = players.filter(p => p.team === "red");
  const choice = state.arenaChoice || (battleground ? "emberfall" : "random");
  const basin = choice === "suncrest";
  lobby.classList.toggle("suncrest", basin);
  if (locked && picker.open) picker.close();
  btn("pvpArena").disabled = locked;
  el("arenaPickerTitle").textContent = battleground ? "Choose a battleground" : "Choose the arena";
  el("pvpCategory").textContent = basin ? "Resource race" : battleground ? "Capture the flag" : "Arena · PvP";
  el("pvpArena").textContent = arenaNames[choice];
  picker.querySelectorAll<HTMLButtonElement>("[data-arena]").forEach(b => {
    const bg = b.dataset.arena === "suncrest" || b.dataset.arena === "emberfall";
    b.hidden = battleground !== bg || b.dataset.arena === (ffa ? "blade_ridge" : "tidevault");
    b.disabled = b.dataset.arena === "suncrest" && Math.max(blue.length,red.length)>15;
    b.title = b.disabled ? "Reduce each team to 15 players or fewer first." : "";
    b.setAttribute("aria-pressed", String(b.dataset.arena === choice));
  });
  picker.dataset.mode = state.mode;
  el("pvpLeftTeam").textContent = battleground ? "Team Blue" : ffa ? "Gladiators" : "Blue Team";
  el("pvpLeftBanner").textContent = battleground ? "Northern keep" : ffa ? "Free-for-all" : "Western gate";
  el("pvpRightTeam").textContent = battleground ? "Team Red" : "Red Team";
  el("pvpRightBanner").textContent = battleground ? "Southern keep" : "Eastern gate";
  el("pvpQuickFill").hidden = !battleground;
  lobby.querySelector<HTMLButtonElement>("[data-fill='15']")!.hidden = !basin;
  if (battleground) {
    const largestSide = Math.max(...[blue,red].map(side => side.filter(p => !p.isBot).length));
    for (const b of lobby.querySelectorAll<HTMLButtonElement>("[data-fill]")) {
      b.disabled = !!state.countdown || largestSide > Number(b.dataset.fill);
      b.title = !me.team ? "Join the first open side and fill both teams" : "Fill both teams, including human players";
    }
  }
  const rule = ffa ? "Last fighter standing wins." : "Eliminate the other team.";
  el("pvpRulesText").textContent = basin
    ? "First to 2,000 resources. Open a banner for 10s, then hold for 60s. More bases earn points faster. Defend before the timer expires to reclaim a base immediately."
    : battleground
    ? "First to three captures wins. Bring their flag to your stand while your own flag is home."
    : rule + (choice === "random"
    ? ` Each round draws from ${ffa ? "Tidevault" : "Blade Gorge"}, Skyreach Highlands, Duskveil Abbey and Moonwake Temple.`
    : choice === "moonwake" ? " Stand in the glowing ward for 25% less damage. It swaps high paths every 12s."
    : choice === "duskveil" ? " Circle the crypt to break sight or flank through the ruins."
    : choice === "blade_ridge" ? " Use the ramps and bridge to break line of sight." : " Take cover behind pillars to block spells.");
  el("pvpControls").textContent = battleground
    ? matchMedia("(pointer:coarse)").matches
      ? "Tap a nearby banner to interact. Tap the map for tactics or the score for live stats."
      : `T · Interact    B · Mount    M · Map    Tab · Enemy    Shift+Tab · Ally    ${matchStatsShortcut} · Stats`
    : targetingHelp;
  el("pvpLock").textContent = locked ? "Mode and map locked while players are ready." : "Switching modes clears teams and bots. Builds carry over.";
  el("pvpRedPanel").hidden = ffa;
  el("pvpBench").hidden = !me.team;
  markup("pvpBlue", blue.map(card).join(""));
  markup("pvpRed", red.map(card).join(""));
  el("pvpBlueCount").textContent = String(blue.length);
  el("pvpRedCount").textContent = String(red.length);
  lobby.querySelectorAll<HTMLButtonElement>("[data-mode-choice]").forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.modeChoice === state.mode));
    b.disabled = locked && b.dataset.modeChoice !== state.mode;
  });
  lobby.querySelectorAll<HTMLButtonElement>("[data-team]").forEach(b => {
    const selected = b.dataset.team === me.team;
    const side = b.dataset.team === "blue" ? blue : red;
    const teamName = b.dataset.team === "blue" ? "Team Blue" : "Team Red";
    b.textContent = battleground ? b.closest(".pvpMobileTeams")
      ? `${selected ? "✓ " : ""}${teamName} · ${side.length}`
      : `${selected ? "Joined" : "Join"} ${teamName}`
      : b.dataset.team === "blue" ? "Join Blue" : "Join Red";
    b.hidden = ffa;
    b.classList.toggle("selected", selected);
    b.disabled = !selected && side.filter(p => !p.isBot).length >= state.maxTeamSize;
    b.setAttribute("aria-pressed", String(selected));
  });
  lobby.querySelectorAll<HTMLButtonElement>("[data-join-ffa]").forEach(b => {
    b.hidden = !ffa;
    b.disabled = Boolean(me.team || full);
    b.textContent = me.team ? "In the arena" : full ? "Arena full" : "Enter arena";
  });
  markup("pvpClasses", Object.values(state.classes).map(c =>
    `<button data-class="${c.id}" data-testid="pvp-class-${c.id}" aria-pressed="${me.classId === c.id}" class="${me.classId === c.id ? "selected" : ""}"><span></span><b>${escapeHtml(c.name)}</b><small>${classRoles[c.id]}</small></button>`
  ).join(""));
  renderStats(state, me);
  btn("pvpReady").disabled = !(me.team && me.classId && me.build.length === state.buildPoints);
  btn("pvpReady").textContent = me.ready ? "Not Ready" : "Ready for battle";
  el("pvpHint").textContent = !me.team ? (ffa ? "Enter the arena" : "Choose a team")
    : !me.classId ? "Choose a class" : me.build.length !== state.buildPoints
    ? `${state.buildPoints - me.build.length} points left${me.abilities.length >= state.maxSpells ? " · Choose attributes" : ""}`
    : me.ready ? "Waiting for rivals…" : "Ready to fight";
  showCountdown(el("pvpCountdown"), state.countdown, true);
  const input = el("playerName") as HTMLInputElement;
  input.disabled = false;
  if (document.activeElement !== input && input.value !== me.name) input.value = me.name;
}

function showCountdown(host: HTMLElement, remaining: number | null, lobby = false, arena = "", warrior = false) {
  const value = remaining && remaining > 0 ? String(Math.ceil(remaining)) : "";
  if (host.dataset.seconds === value) return;
  const start = !lobby && remaining === 0 && !!host.dataset.seconds;
  host.dataset.seconds = value;
  host.replaceChildren();
  if (!value && !start) return;
  const beat = document.createElement("span");
  beat.className = "arenaBeat" + (start ? " arenaFight" : "");
  if (lobby || (arena && !start)) {
    const label = document.createElement("small");
    label.textContent = lobby ? "Battle begins in " : arena;
    beat.append(label);
  }
  const digit = document.createElement("b");
  digit.textContent = start ? "FIGHT!" : value;
  beat.append(digit);
  if (!lobby && !start) {
    const hint = document.createElement("em");
    hint.textContent = warrior ? "Temporary rage · Movement locked" : "Prepare spells · Movement locked";
    beat.append(hint);
  }
  if (start) beat.addEventListener("animationend", e => {
    if (e.target === beat) beat.remove();
  });
  host.append(beat);
  playCountdown(start ? 0 : Number(value));
}

function renderOpponents(me: Fighter, fighters: Fighter[], bg?: Battleground) {
  const opponents = me.spectator || (me.dead && !bg) ? [] : fighters.filter(p => p.team && p.team !== me.team);
  // Keep the buttons in roster order, including disabled slots for vanished
  // fighters, so a change of state cannot move a different enemy under a tap.
  markup("pvpOpponents", opponents.map(p => `
    <button type="button" data-testid="pvp-enemy-frame" data-id="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}">
      <img alt="" draggable="false" src="/art/${escapeHtml(p.classId)}.svg">
      <b>${escapeHtml(p.isBot ? p.name.replace(/^Bot · /, "") : p.name)}</b><span></span>
    </button>`).join(""));
  const frames = el("pvpOpponents").children;
  opponents.forEach((opponent, index) => {
    const frame = frames[index] as HTMLButtonElement;
    const status = opponent.dead ? "Down" : concealedFrom(opponent, me.id) ? "Hidden" : "";
    frame.toggleAttribute("disabled", me.dead || !!status);
    frame.classList.toggle("carrier", !!bg?.flags.some(flag => flag.carrierId === opponent.id));
    frame.setAttribute("aria-pressed", String(!status && me.targetId === opponent.id));
    const bar = frame.querySelector("span")!;
    if (bar.textContent !== status) bar.textContent = status;
    if (!status) bar.style.setProperty("--hp", Math.max(0, Math.min(100, 100 * opponent.hp / opponent.maxHealth)) + "%");
  });
}

export function renderPvpRound(state: PvpState, yaw = 0) {
  const me = state.players[state.you];
  const fighters = Object.values(state.players).filter(p => !p.spectator);
  const alive = fighters.filter(p => !p.dead);
  const ffa = state.mode === "ffa";
  const warning = el("pvpWarning");
  el("endMatch").classList.toggle("canConcede", state.matchState === "running" && !me.spectator && !me.dead);
  let alert = "";
  el("pvpSidebar").hidden = state.matchState !== "running";
  if (state.matchState === "running") {
    if (!state.battleground) drawMap(state, me, alive, yaw);
    const ward=el("pvpWard");
    const t=state.arena?.terraces;
    ward.hidden=!t;
    if(t) {
      const z=wardZ(t,state.elapsed);
      const active=!me.dead && !me.spectator && Math.hypot(me.position.x,me.position.z-z)<=t.wardRadius;
      const until=Math.ceil(t.period-state.elapsed%t.period);
      ward.classList.toggle("protected",active);
      ward.classList.toggle("changing",until<=3);
      ward.textContent=`${active ? "−"+Math.round(t.protection*100)+"%" : z>0 ? "N ward" : "S ward"} · ${until}s`;
    }
    renderOpponents(me, fighters, state.battleground);
    const count = ffa ? `${alive.length} standing` : `Blue ${alive.filter(p => p.team === "blue").length} · Red ${alive.filter(p => p.team === "red").length}`;
    if (!state.preparation && !me.dead) {
      if (me.iceBlocked) alert = "Ice Block";
      else if (me.stunned) alert = "Immobilized";
      else if (silenceRemaining(me)) alert = "Silenced · Cannot cast";
      else if (frostNovaRemaining(me)) alert = "Frozen · You can still attack and cast";
    }
    const mode = me.spectator ? "Watching" : me.dead ? "Down" : "Round " + state.roundNumber;
    if (!state.battleground) {
      el("wave").textContent = `${mode} · ${count} · ${Math.floor(state.elapsed ?? 0)}s`;
      el("level").textContent = ffa ? "Free-for-all" : me.team === "blue" ? "Blue Team" : "Red Team";
    }
  }
  // Don't replay the gate call on a late reconnect to a fight already in progress.
  showCountdown(el("arenaCountdown"), state.matchState === "running" && state.elapsed < 1 ? state.preparation : null,
    false, state.arena ? arenaNames[state.arena.id] : "", me.classId === "warrior");
  warning.textContent = alert;
  renderBattleground(state, yaw);
  if (state.matchState !== "victory") return;
  const draw = state.winner === "draw";
  const winner = ffa ? state.players[state.winner || ""]?.name : state.winner === "blue" ? "Blue Team" : "Red Team";
  el("endTitle").textContent = draw ? "Draw" : me.spectator ? "Round over" : state.winner === me.team ? "Victory" : "Defeat";
  if (!state.battleground) el("pvpWinner").textContent = draw ? "No survivors" : `${winner} won round ${state.roundNumber}`;
  const voters = fighters.filter(p => !p.isBot && !p.disconnected);
  btn("pvpRematch").hidden = me.spectator;
  btn("pvpRematch").textContent = `${state.rematchVotes.includes(me.id) ? "Cancel rematch" : "Rematch"} · ${state.rematchVotes.length}/${voters.length}`;
}

function drawMap(state: PvpState, me: Fighter, alive: Fighter[], yaw: number) {
  const arena = state.arena;
  const canvas = el("pvpMap") as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!arena || !ctx) return;
  if (canvas.width !== 360) { canvas.width = 360; canvas.height = 270; }
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const extent = arena.boundary?.reduce((max, p) => Math.max(max, Math.abs(p.z * cos - p.x * sin)), 0);
  const scale = extent ? Math.min(5.6, 126 / extent) : 5.85;
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, -scale, 180, 135);
  ctx.rotate(-yaw);
  ctx.lineWidth = .4;
  ctx.fillStyle = "#071925dd";
  ctx.strokeStyle = "#d5b67b";
  ctx.beginPath();
  if (arena.boundary) arena.boundary.forEach(p => ctx.lineTo(p.x,p.z));
  else ctx.arc(0,0,arena.radius,0,Math.PI*2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#94adb843";
  if (arena.boundary) {
    ctx.fillRect(-18,-4,36,8);
    for (const x of [-7,7]) ctx.fillRect(x-2.3,-10,4.6,20);
  }
  if(arena.terraces) {
    const t=arena.terraces;
    for(const z of [-t.center,t.center]) {
      const active=z===wardZ(t,state.elapsed);
      ctx.fillStyle=active ? "#55c7c059" : "#8a9ecc44";
      ctx.fillRect(-t.halfWidth,z-t.halfDepth,t.halfWidth*2,t.halfDepth*2);
      ctx.strokeStyle=active ? "#6effde" : "#aba5ceaa";
      ctx.lineWidth=active ? .75 : .36;
      ctx.beginPath();
      ctx.arc(0,z,t.wardRadius,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth=.4;
  }
  ctx.fillStyle = "#8197a6";
  for (const p of arena.pillars) {
    if (arena.id === "duskveil") ctx.fillStyle = p.radius > 2 ? "#65daca" : "#b2a288";
    ctx.beginPath();
    ctx.arc(p.x,p.z,p.radius,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
  for (const p of alive) {
    const self = p.id === me.id;
    const ally = me.spectator ? p.team === "blue" : p.team === me.team;
    if (!ally && concealedFrom(p, me.id)) continue;
    ctx.beginPath();
    ctx.arc(p.position.x,p.position.z,self ? 1.65 : 1.25,0,Math.PI*2);
    ctx.fillStyle = self ? "#ffe39b" : ally ? "#56e2ff" : "#ff6451";
    ctx.strokeStyle = "#07141e";
    ctx.fill();
    ctx.stroke();
    if (p.id === me.targetId) {
      ctx.strokeStyle = "#fff2cc";
      ctx.beginPath();
      ctx.arc(p.position.x,p.position.z,2.1,0,Math.PI*2);
      ctx.stroke();
    }
  }
}
