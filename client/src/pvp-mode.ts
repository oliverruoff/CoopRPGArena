export const isPvpMode = location.pathname.startsWith("/pvp");

type Send = (message: Record<string, unknown>) => void;
type Stats = Record<string, number>;
type Fighter = {
  id: string; name: string; classId: string; team: string | null; build: string[];
  targetId: string | null; stealthed: boolean; stunned: boolean;
  wins: number; ready: boolean; isBot: boolean; disconnected: boolean;
  spectator: boolean; dead: boolean; stats: Stats; position: {x:number; y:number; z:number};
  statsSummary: { damage: number; healing: number; taken: number; kills: number; deaths: number; biggestHit: number };
};
type Attribute = { name: string; stat: string; mode: string; value: number };
type Spell = {
  id: string; classId: string; name: string; description: string;
  range: number; cooldown: number; castTime: number; resourceCost: { amount: number; type: string };
};
export type PvpState = {
  arena?: { id: string; radius:number; boundary?: {x:number; z:number}[]; pillars:{x:number; z:number; radius:number}[] };
  players: Record<string,Fighter>; you: string; mode: "teams" | "ffa";
  classes: Record<string, { id: string; name: string; baseStats: Stats }>;
  abilities: Record<string, Spell>; attributes: Record<string,Attribute>;
  matchState: string; winner: string | null; countdown: number | null;
  preparation: number; maxTeamSize: number; buildPoints: number;
  roundNumber: number; rematchVotes: string[];
  tide?: { elapsed: number; radius: number; x: number; z: number; warning: boolean; startsIn: number; collapseIn: number };
};

let latest: PvpState;
const statLabels: Record<string,string> = {
  maxHealth:"Health", maxResource:"Resource", attackPower:"Attack Power", spellPower:"Spell Power",
  armor:"Armor", resistance:"Magic Resistance", critChance:"Critical Chance", moveSpeed:"Move Speed",
  autoAttackDamage:"Auto Damage", cooldownReduction:"Cooldown Reduction", castSpeed:"Cast Speed",
  resourceCostMultiplier:"Resource Costs", resourceRegen:"Resource Regen"
};
const classRoles: Record<string,string> = {
  warrior:"Vanguard", hunter:"Marksman", priest:"Healer", mage:"Burst caster",
  rogue:"Assassin", druid:"Shapeshifter", shaman:"Stormcaller", paladin:"Holy bruiser"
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

export function pvpWsUrl(defaultUrl: string) {
  const token = sessionStorage.getItem("cooprpg_pvp_reconnect_token");
  const base = defaultUrl.replace(/\/ws(?:\?.*)?$/, "/ws/pvp");
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

// Project the PvP state onto the common combat renderer without inventing
// enemies or sharing co-op talents, levels or account bonuses.
export function adaptPvpSnapshot(raw: any, previous: any) {
  if (!isPvpMode) return raw;
  const classes = raw.classes ?? previous?.classes ?? {};
  const abilities = raw.abilities ?? previous?.abilities ?? {};
  const attributes = raw.attributes ?? previous?.attributes ?? {};
  const players = Object.fromEntries(Object.entries<any>(raw.players).map(([id, p]) => {
    const activeEffects = p.activeEffects.map((effect: any) => ({
      ...effect, id: `${id}:${effect.sourceId}:${effect.abilityId}`, permanent: effect.remaining > 3600, stacks: 1
    }));
    return [id, {...p, activeEffects, level:1, xp:0, pendingUpgrades:[], baseStats:classes[p.classId]?.baseStats ?? {}}];
  }));
  const matchStats = Object.fromEntries(Object.entries<Fighter>(players).map(([id, p]) => {
    const stats = p.statsSummary;
    return [id, { name:p.name, classId:p.classId, spectator:p.spectator, level:1,
      damageDealt:stats.damage, healingDone:stats.healing, damageTaken:stats.taken,
      kills:stats.kills, deaths:stats.deaths, biggestHit:stats.biggestHit }];
  }));
  return {...raw, arena:raw.arena ?? previous?.arena, players, enemies:{}, mapObjects:[], mapRevision:1, abilities, classes, attributes, upgrades:[], matchStats,
    wave:{ number:raw.roundNumber, state:"active", aliveEnemies:0, nextWaveIn:raw.preparation } };
}

export function installPvpLobby(send: Send) {
  document.body.classList.add("pvpUnified");
  const lobby = el("lobby");
  // The first snapshot supplies team membership and the bot button's action.
  // Don't accept a tap before those controls actually know what to send.
  lobby.inert = true;
  lobby.innerHTML = `
    <header class="pvpUnifiedHeader">
      <img src="/favicon.svg" alt="">
      <div><span class="pvpEyebrow">Arena · PvP</span><h1 id="pvpArena">Blade Gorge</h1></div>
      <nav aria-label="Battle mode">
        <button data-mode-choice="teams" data-testid="pvp-mode-teams">Teams <small>1v1 – 3v3</small></button>
        <button data-mode-choice="ffa" data-testid="pvp-mode-ffa">Free-for-all <small>2 – 6 fighters</small></button>
      </nav>
      <a href="/">Co-op</a>
      <button type="button" class="settingsButton" aria-label="Settings"></button>
    </header>
    <main class="pvpUnifiedGrid">
      <section class="pvpTeamPanel blue">
        <span class="pvpEyebrow" id="pvpLeftBanner">Western gate</span>
        <h2><span id="pvpLeftTeam">Blue Team</span> <b id="pvpBlueCount"></b></h2>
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
        <div class="pvpBuildTop">
          <label class="pvpName"><span class="pvpEyebrow">Gladiator</span><input id="playerName" maxlength="18" data-testid="pvp-name"></label>
          <button id="pvpStats" type="button" data-testid="pvp-live-stats">Live Stats</button>
        </div>
        <div id="pvpClasses" class="pvpClassGrid"></div>
        <div class="pvpBuildTop">
          <h2>Battle talents</h2>
          <span class="pvpCounter"><b id="pvpPointsUsed">0</b> / 10</span>
          <div class="pvpProgress"><i></i></div>
          <button id="pvpQuick" data-testid="pvp-quick-build">Quick build</button>
        </div>
        <div class="pvpTabs"><button data-tab="spells">Spells</button><button data-tab="stats">Attributes</button><button id="pvpReset">Reset</button></div>
        <div id="pvpChoices"></div>
        <footer>
          <button id="pvpBot" data-testid="pvp-add-bot">+ Training Bot</button>
          <button id="pvpClear" data-testid="pvp-clear-bots">Clear bots</button>
          <span id="pvpHint"></span><button id="pvpReady" data-testid="pvp-ready">Ready</button>
        </footer>
      </section>
      <section class="pvpTeamPanel red">
        <div id="pvpRedPanel">
          <span class="pvpEyebrow">Eastern gate</span><h2>Red Team <b id="pvpRedCount"></b></h2>
          <div id="pvpRed"></div><button data-team="red" data-testid="team-red">Join Red</button>
        </div>
        <div class="pvpRules">
          <span class="pvpEyebrow">Battle rules</span>
          <p id="pvpRulesText"></p>
          <p>After 40 seconds, stay inside the shrinking ring. At 100 seconds the entire arena floods.</p>
          <p>Tab cycles enemies. Shift + Tab selects allies. Drag spells to move them.</p>
          <p id="pvpLock"></p>
        </div>
      </section>
    </main>
    <aside id="pvpLiveStats" aria-label="Live character stats">
      <button id="pvpStatsClose" aria-label="Close live stats">×</button><div id="pvpStatsContent"></div>
    </aside>
    <div id="pvpCountdown" role="status" data-testid="pvp-countdown"></div>`;
  lobby.dataset.pvpTab = "spells";
  el("hud").insertAdjacentHTML("beforeend", '<div id="pvpWarning" role="status"></div><canvas id="pvpMap" width="360" height="270" aria-label="Arena map with allies, visible opponents and the safe ring"></canvas>');
  el("endTitle").insertAdjacentHTML("afterend", '<div id="pvpWinner"></div>');
  el("restart").insertAdjacentHTML("beforebegin", '<button id="pvpRematch" data-testid="pvp-rematch">Rematch</button>');
  btn("pvpRematch").onclick = () => send({type:"rematch"});
  el("endMatch").textContent = "Concede";
  lobby.onclick = event => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button || !latest) return;
    const {team, class: classId, choice, tab, modeChoice, refund} = button.dataset;
    const me = latest.players[latest.you];
    if (modeChoice) send({type:"select_mode", mode:modeChoice});
    if (team) send({type:"select_team", team});
    if (button.hasAttribute("data-join-ffa")) send({type:"join_ffa"});
    if (classId) {
      send({type:"select_class", classId});
      lobby.dataset.pvpTab = "spells";
    }
    if (choice) send({type:"toggle_build", choice});
    if (refund) send({type:"refund_stat", choice:refund});
    if (tab) {
      lobby.dataset.pvpTab = tab;
      renderPvpLobby(latest, send);
      el("pvpChoices").scrollTop = 0;
    }
    switch (button.id) {
      case "pvpBench": send({type:"sit_out"}); break;
      case "pvpQuick": send({type:"quick_build"}); break;
      case "pvpReset": send({type:"reset_build"}); break;
      case "pvpReady": send({type:"ready", ready:!me.ready}); break;
      case "pvpStats": document.body.classList.toggle("pvpStatsOpen"); break;
      case "pvpStatsClose": document.body.classList.remove("pvpStatsOpen"); break;
      case "pvpBot": send({type:button.dataset.action}); break;
      case "pvpClear": send({type:"remove_training_bot"}); break;
    }
  };
  (el("playerName") as HTMLInputElement).onchange = event => send({type:"set_name", name:(event.target as HTMLInputElement).value});
}

function renderStats(state: PvpState, me: Fighter) {
  if (!me.classId) {
    markup("pvpStatsContent", "<h2>Live Stats</h2><p>Pick a class to see its attributes.</p>");
    return;
  }
  const base = state.classes[me.classId].baseStats;
  const rows = Object.entries(me.stats).filter(([stat]) => statLabels[stat]).map(([stat, value]) => {
    const delta = value - base[stat];
    const change = Math.abs(delta) > 0.0001 ? ` <em>${delta > 0 ? "+" : ""}${number(stat,delta)}</em>` : "";
    return `<div class="pvpStatRow"><span>${statLabels[stat]}</span><b>${number(stat,value)}${change}</b></div>`;
  }).join("");
  markup("pvpStatsContent", `<span class="pvpEyebrow">Live stats</span><h2>${escapeHtml(state.classes[me.classId].name)}</h2>
    <p>${me.build.length}/${state.buildPoints} talents assigned</p>${rows}`);
}

function renderChoices(state: PvpState, me: Fighter) {
  const tab = el("lobby").dataset.pvpTab;
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach(b => b.classList.toggle("selected", b.dataset.tab === tab));
  if (!me.classId) {
    markup("pvpChoices", '<p class="pvpEmpty">Choose a class to see its spells and attributes.<br>Spend ten points or start with a quick build.</p>');
    return;
  }
  const spells = Object.values(state.abilities).filter(a => a.classId === me.classId).map(a => ({
    id: "spell:" + a.id, test:"pvp-spell-" + a.id, name:a.name, info:a.description,
    details:[a.range ? `${a.range} m` : "Self", `${a.cooldown}s cooldown`, a.castTime ? `${a.castTime}s cast` : "Instant", `${a.resourceCost?.amount || 0} ${a.resourceCost?.type || ""}`].join(" · ")
  }));
  const stats = Object.entries(state.attributes)
    .filter(([, a]) => a.mode !== "mult" || state.classes[me.classId].baseStats[a.stat])
    .map(([id, a]) => ({ id:"stat:"+id, test:"pvp-stat-"+id, name:a.name, info:statDescription(a), details:`Current · ${number(a.stat, me.stats[a.stat])}` }));
  markup("pvpChoices", (tab === "stats" ? stats : spells).map(entry => {
    const count = me.build.filter(item => item === entry.id).length;
    const full = me.build.length === state.buildPoints && !(tab === "spells" && count);
    return `<div class="pvpChoice${count ? " selected" : ""}">
      <button data-choice="${entry.id}" data-testid="${entry.test}" ${full ? "disabled" : ""}>
        <span><b>${escapeHtml(entry.name)}</b><small>${escapeHtml(entry.info)}</small><em>${escapeHtml(entry.details)}</em></span>
        <strong>${count ? (tab === "stats" ? count : "✓") : "+"}</strong>
      </button>
      ${tab === "stats" && count ? `<button data-refund="${entry.id}" aria-label="Refund ${entry.name}">−</button>` : ""}
    </div>`;
  }).join(""));
}

export function renderPvpLobby(state: PvpState, send: Send) {
  latest = state;
  const me = state.players[state.you];
  const lobby = el("lobby");
  const inLobby = state.matchState === "lobby";
  lobby.style.display = inLobby ? "block" : "none";
  if (!inLobby) {
    document.body.classList.remove("pvpStatsOpen");
    return;
  }
  if (!me) return;
  if (lobby.inert) lobby.inert = false;
  const ffa = state.mode === "ffa";
  const players = Object.values(state.players).filter(p => !p.spectator && p.team);
  const locked = players.some(p => p.ready && !p.isBot);
  const full = players.length >= state.maxTeamSize * 2;
  const card = (p: Fighter) => `<div class="pvpPlayer${p.id === me.id ? " me" : ""}">
    <div><b>${escapeHtml(p.name)}</b><small>${escapeHtml(state.classes[p.classId]?.name || "No class")}${p.wins ? " · " + p.wins + " wins" : ""}</small></div>
    <em class="${p.ready ? "ready" : ""}">${p.ready ? "Ready" : "Picking"}</em></div>`;
  const blue = players.filter(p => p.team === "blue" || ffa);
  const red = players.filter(p => p.team === "red");
  el("pvpArena").textContent = ffa ? "Tidevault" : "Blade Gorge";
  el("pvpLeftTeam").textContent = ffa ? "Gladiators" : "Blue Team";
  el("pvpLeftBanner").textContent = ffa ? "Free-for-all" : "Western gate";
  el("pvpRulesText").textContent = ffa ? "Fight alone. Last fighter standing wins. Obelisks block spells." : "Eliminate the other team. Use the ramps and bridge to break line of sight.";
  el("pvpLock").textContent = locked ? "Mode locked while players are ready." : "Switching modes clears teams and bots. Builds carry over.";
  el("pvpRedPanel").hidden = ffa;
  el("pvpBench").hidden = !me.team;
  markup("pvpBlue", blue.map(card).join(""));
  markup("pvpRed", red.map(card).join(""));
  el("pvpBlueCount").textContent = `${blue.length}/${state.maxTeamSize * (ffa ? 2 : 1)}`;
  el("pvpRedCount").textContent = `${red.length}/${state.maxTeamSize}`;
  lobby.querySelectorAll<HTMLButtonElement>("[data-mode-choice]").forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.modeChoice === state.mode));
    b.disabled = locked && b.dataset.modeChoice !== state.mode;
  });
  lobby.querySelectorAll<HTMLButtonElement>("[data-team]").forEach(b => {
    const selected = b.dataset.team === me.team;
    b.hidden = ffa;
    b.classList.toggle("selected", selected);
    b.disabled = !selected && (b.dataset.team === "blue" ? blue : red).length >= state.maxTeamSize;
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
  renderChoices(state, me);
  renderStats(state, me);
  el("pvpPointsUsed").textContent = String(me.build.length);
  lobby.querySelector<HTMLElement>(".pvpProgress i")!.style.width = `${100*me.build.length/state.buildPoints}%`;
  const bot = players.some(p => p.isBot);
  btn("pvpBot").dataset.action = bot && !ffa ? "remove_training_bot" : "add_training_bot";
  btn("pvpBot").textContent = bot && !ffa ? "− Training Bot" : "+ Training Bot";
  btn("pvpBot").disabled = ffa ? full : !bot && (me.team === "red" ? blue : red).length >= state.maxTeamSize;
  el("pvpClear").hidden = !ffa || !bot;
  btn("pvpQuick").disabled = !me.classId;
  btn("pvpReset").disabled = !me.build.length;
  btn("pvpReady").disabled = !(me.team && me.classId && me.build.length === state.buildPoints);
  btn("pvpReady").textContent = me.ready ? "Not Ready" : "Ready for battle";
  el("pvpHint").textContent = !me.team ? (ffa ? "Enter the arena" : "Choose a team")
    : !me.classId ? "Choose a class" : me.build.length !== state.buildPoints
    ? `${state.buildPoints - me.build.length} points left` : me.ready ? "Waiting for rivals…" : "Ready to fight";
  el("pvpCountdown").textContent = state.countdown !== null ? `Battle begins in ${Math.ceil(state.countdown)}` : "";
  const input = el("playerName") as HTMLInputElement;
  if (document.activeElement !== input && input.value !== me.name) input.value = me.name;
}

export function renderPvpRound(state: PvpState, yaw = 0) {
  const me = state.players[state.you];
  const fighters = Object.values(state.players).filter(p => !p.spectator);
  const alive = fighters.filter(p => !p.dead);
  const ffa = state.mode === "ffa";
  const tide = state.tide;
  const warning = el("pvpWarning");
  el("endMatch").classList.toggle("canConcede", state.matchState === "running" && !me.spectator && !me.dead);
  let alert = "";
  let danger = false;
  el("pvpMap").hidden = state.matchState !== "running";
  if (state.matchState === "running" && tide) {
    drawMap(state, me, alive, yaw);
    if (state.preparation > 0) alert = `Battle starts in ${Math.ceil(state.preparation)}`;
    else if (tide.warning) {
      const distance = Math.hypot(me.position.x - tide.x, me.position.z - tide.z);
      danger = !me.dead && !me.spectator && distance > tide.radius;
      if (tide.startsIn > 0) alert = `Ring closes in ${Math.ceil(tide.startsIn)}s · Move inward`;
      else if (tide.collapseIn <= 0) alert = "Flood · No safe ground";
      else if (danger) {
        const bearing = Math.atan2(tide.x - me.position.x, tide.z - me.position.z) + yaw % (2 * Math.PI);
        const arrow = "↑↗→↘↓↙←↖"[(Math.round(bearing*4/Math.PI) + 8) % 8];
        alert = `Outside ring · ${arrow} ${Math.ceil(distance-tide.radius)} m`;
      }
      else if (tide.collapseIn <= 8) alert = `Final flood in ${Math.ceil(tide.collapseIn)}s`;
    }
    const count = ffa ? `${alive.length} standing` : `Blue ${alive.filter(p => p.team === "blue").length} · Red ${alive.filter(p => p.team === "red").length}`;
    if (!alert && me.stunned && !me.dead) alert = "Immobilized";
    const mode = me.spectator ? "Watching" : me.dead ? "Down" : "Round " + state.roundNumber;
    el("wave").textContent = `${mode} · ${count} · ${Math.floor(tide.elapsed)}s`;
    el("level").textContent = ffa ? "Free-for-all" : me.team === "blue" ? "Blue Team" : "Red Team";
  }
  warning.textContent = alert;
  warning.classList.toggle("danger", danger);
  if (state.matchState !== "victory") return;
  const draw = state.winner === "draw";
  const winner = ffa ? state.players[state.winner || ""]?.name : state.winner === "blue" ? "Blue Team" : "Red Team";
  el("endTitle").textContent = draw ? "Draw" : me.spectator ? "Round over" : state.winner === me.team ? "Victory" : "Defeat";
  el("pvpWinner").textContent = draw ? "No survivors" : `${winner} won round ${state.roundNumber}`;
  const voters = fighters.filter(p => !p.isBot && !p.disconnected);
  btn("pvpRematch").hidden = me.spectator;
  btn("pvpRematch").textContent = `${state.rematchVotes.includes(me.id) ? "Cancel rematch" : "Rematch"} · ${state.rematchVotes.length}/${voters.length}`;
}

function drawMap(state: PvpState, me: Fighter, alive: Fighter[], yaw: number) {
  const arena = state.arena;
  const canvas = el("pvpMap") as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!arena || !ctx) return;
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
  ctx.fillStyle = "#8197a6";
  for (const p of arena.pillars) {
    ctx.beginPath();
    ctx.arc(p.x,p.z,p.radius,0,Math.PI*2);
    ctx.fill();
  }
  const tide = state.tide;
  if (tide?.warning) {
    ctx.fillStyle = "#d0472788";
    ctx.beginPath();
    ctx.rect(-36,-26,72,52);
    ctx.arc(tide.x,tide.z,tide.collapseIn > 0 ? tide.radius : 0,0,Math.PI*2);
    ctx.fill("evenodd");
    ctx.beginPath();
    ctx.arc(tide.x,tide.z,tide.collapseIn > 0 ? tide.radius : 0,0,Math.PI*2);
    ctx.stroke();
  }
  ctx.restore();
  for (const p of alive) {
    const self = p.id === me.id;
    const ally = me.spectator ? p.team === "blue" : p.team === me.team;
    if (!ally && p.stealthed) continue;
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
