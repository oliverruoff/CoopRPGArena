import { concealedFrom } from "./special-spells";
import type { PvpState } from "./pvp-mode";
import { drawBattlegroundMap, baseGlyph } from "./battleground-map";
import { bindCombatButton, bindTouchTap } from "./combat-input";
import { installMatchStatsHold, matchStatsShortcut } from "./action-keys";
import "./battleground.css";
import { installScoreboard } from "./battleground-results";

export type BattlegroundTeam = "blue" | "red";
type Position = {x:number; y:number; z:number};
export type BattlegroundFlag = Position & {
  team: BattlegroundTeam;
  state: "home" | "carried" | "dropped" | "resetting";
  remaining: number;
  carrierId: string | null;
};
export type BattlegroundPickup = Position & {
  kind: "speed" | "restoration" | "berserk";
  remaining: number;
};
export type BattlegroundBase = Position & {
  id: string;
  name: string;
  grave: [number, number];
  owner: BattlegroundTeam | null;
  attacker: BattlegroundTeam | null;
  remaining: number;
};
export type Battleground = {
  scores: Record<BattlegroundTeam,number>;
  flags: BattlegroundFlag[];
  bases?: BattlegroundBase[];
  pickups: BattlegroundPickup[];
  respawnIn: number;
};

const teams = {blue: "Team Blue", red: "Team Red"};
const battlefield = (bg: Battleground) => bg.bases ? "Suncrest Basin" : "Emberfall Vale";
const byId = (id: string) => document.getElementById(id)!;
const shortName = (name: string) => name.replace(/^Bot · /, "");
const time = (elapsed: number) => Math.floor(elapsed / 60) + ":" + String(Math.floor(elapsed % 60)).padStart(2, "0");
const label = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) node.textContent = value;
};

// The server performs its own range, status and line-of-sight checks. At
// overlapping dropped flags prioritize the return to unlock a friendly cap.
export function interactableFlag(state: PvpState) {
  const me = state.players[state.you];
  if (!me || !state.battleground || state.matchState !== "running" || state.preparation || me.dead || me.spectator) return;
  if (state.battleground.bases) {
    if (me.casting?.abilityId === "suncrest_capture") return;
    const base = state.battleground.bases.find(b => (b.attacker ?? b.owner) !== me.team &&
      Math.hypot(me.position.x - b.x, me.position.z - b.z, me.position.y - b.y) <= 5);
    if (base) return {team:base.id, base};
    return;
  }
  const near = state.battleground.flags.filter(f =>
    (f.state === "dropped" || f.state === "home" && f.team !== me.team) &&
    Math.hypot(me.position.x - f.x, me.position.z - f.z, me.position.y - f.y) <= 5);
  return near.find(f => f.team === me.team) ?? near[0];
}

const direction = `<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M8 1 15 15 8 11 1 15Z" fill="currentColor"/></svg>`;

function flagPanel(team: BattlegroundTeam) {
  return `<button class="bgFlag ${team}" data-testid="pvp-flag-${team}" data-team-flag="${team}">
    <img alt="" src="/art/emberfall_flag_${team}.svg">
    <span><b>${teams[team]}</b><small></small><small class="bgShort"></small></span>
    ${direction}
    <strong></strong>
  </button>`;
}

function resourcePanel(team: BattlegroundTeam) {
  return `<div class="bgResource ${team}" data-resources="${team}" aria-label="${teams[team]} resources">
    <strong></strong><span><b></b><small></small></span><i></i>
  </div>`;
}

function setupBases(bases: BattlegroundBase[]) {
  const strip = byId("bgBases");
  const details = byId("bgBaseDetails");
  const resources = (team: BattlegroundTeam) => {
    const panel = byId("bgScore").querySelector<HTMLElement>(`[data-resources="${team}"]`)!;
    const value = panel.querySelector("strong")!;
    const count = panel.querySelector("b")!;
    const rate = panel.querySelector("small")!;
    return (n:number, score:number) => {
      label(value, String(score));
      label(count, n + (n === 1 ? " base" : " bases"));
      label(rate, ["+0", "+10 / 12s", "+10 / 9s", "+10 / 6s", "+10 / 3s", "+30 / 1s"][n]);
      panel.style.setProperty("--progress", (score / 20) + "%");
      panel.classList.toggle("nearVictory", score >= 1800);
    };
  };
  const updateBlue = resources("blue"), updateRed = resources("red");
  strip.replaceChildren();
  details.replaceChildren();
  const badges = new Map<string, {mark:HTMLElement; row:HTMLElement}>();
  for (const base of bases) {
    const mark = document.createElement("span");
    mark.dataset.base = base.id;
    const path = baseGlyph(base.id);
    mark.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill-rule="evenodd"><path d="${path}" fill="currentColor"/><path class="bgNeutralHalf" d="${path}" fill="#e1e4ef"/></svg>`;
    const row = document.createElement("div");
    row.innerHTML = mark.innerHTML + `<b></b><span></span><small></small>` + direction;
    label(row.querySelector("b")!, base.name);
    strip.append(mark);
    details.append(row);
    badges.set(base.id, {mark, row});
  }
  return (state: PvpState, yaw: number, expanded: boolean) => {
    const bg = state.battleground!;
    const me = state.players[state.you];
    const control = {blue:0,red:0};
    for (const base of bg.bases!) {
      if (base.owner && !base.attacker) control[base.owner]++;
      const {mark, row} = badges.get(base.id)!;
      const team = base.attacker ?? base.owner;
      const status = (team ? (team === "blue" ? "Blue" : "Red") : "Neutral") +
        (base.attacker ? " · " + Math.ceil(base.remaining) + "s" : "");
      for (const node of [mark,row]) {
        if (node.dataset.team !== (team ?? "")) node.dataset.team = team ?? "";
        node.toggleAttribute("data-contested", !!base.attacker);
      }
      const summary = base.name + " · " + status;
      if (mark.title !== summary) {
        mark.title = summary;
        if (base.attacker) mark.style.setProperty("--claim", (60 - Math.ceil(base.remaining)) * 6 + "deg");
      }
      if (!expanded) continue;
      const dx = base.x - me.position.x, dz = base.z - me.position.z;
      const distance = Math.round(Math.hypot(dx,dz));
      label(row.querySelector("span")!, status);
      label(row.querySelector("small")!, me.spectator ? "" : distance + " m");
      const arrow = row.lastElementChild as SVGElement;
      arrow.style.visibility = me.spectator || distance <= 5 ? "hidden" : "visible";
      arrow.style.transform = "rotate(" + (Math.atan2(dx, dz) + yaw) + "rad)";
    }
    updateBlue(control.blue, bg.scores.blue);
    updateRed(control.red, bg.scores.red);
  };
}

function installFlagPanel(button: HTMLButtonElement, targetPlayer: (id: string) => void) {
  const score = button.querySelector("strong")!;
  const status = button.querySelector("small")!;
  const compact = button.querySelector<HTMLElement>(".bgShort")!;
  const detail = byId("bgDetail-" + button.dataset.teamFlag);
  const arrow = button.querySelector("svg")!;
  bindCombatButton(button, () => {
    if (!button.disabled && button.dataset.carrier) targetPlayer(button.dataset.carrier);
  });
  return (state: PvpState, flag: BattlegroundFlag, yaw: number) => {
    const me = state.players[state.you];
    const carrier = flag.carrierId && state.players[flag.carrierId] || undefined;
    const goal = carrier?.position ?? flag;
    const dx = goal.x - me.position.x, dz = goal.z - me.position.z;
    const seconds = Math.ceil(flag.remaining) + "s";
    const text = flag.state === "home" ? "At base" : flag.state === "resetting" ? "Reset · " + seconds
      : flag.state === "dropped" ? "Dropped · " + seconds
      : carrier?.id === me.id ? "You carry it" : "Held by " + shortName(carrier?.name ?? "enemy");
    label(status, text);
    label(compact, flag.state === "dropped" ? "Down " + seconds : carrier ?
      carrier.id === me.id ? "You" : shortName(carrier.name) : text);
    label(score, String(state.battleground!.scores[flag.team]));
    const distance = me.spectator || carrier === me || flag.state === "resetting" ? "" : " · " + Math.round(Math.hypot(dx,dz)) + " m";
    label(detail, text + distance);
    button.title = teams[flag.team] + " flag · " + text + distance +
      (carrier && carrier !== me ? " · Target carrier" : "");
    button.dataset.state = flag.state;
    button.dataset.carrier = carrier?.id ?? "";
    button.disabled = !carrier || me.spectator || me.dead || !!concealedFrom(carrier, me.id);
    arrow.style.visibility = me.spectator || flag.state === "resetting" || Math.hypot(dx,dz) < 5 ? "hidden" : "visible";
    arrow.style.transform = "rotate(" + (Math.atan2(dx, dz) + yaw) + "rad)";
  };
}

function updatePrompt(state: PvpState, prompt: HTMLButtonElement, hint: HTMLElement, notice: string) {
  const me = state.players[state.you];
  const bg = state.battleground!;
  const flag = interactableFlag(state);
  const recent = me.activeEffects?.find(effect => effect.abilityId === "emberfall_recent_drop");
  let text = "";
  if (me.dead && !me.spectator) {
    text = me.surrendered ? "You conceded" : "Resurrection in " + Math.ceil(bg.respawnIn) + "s";
  } else if (flag && me.iceBlocked) text = "End Ice Block to interact with the flag";
  else if (flag && (me.shield ?? 0) > 10000) text = "End Divine Shield to interact with the flag";
  else if (flag && flag.team !== me.team) {
    if (recent) text = "Pick up again in " + Math.ceil(recent.remaining ?? 0) + "s";
    else if (me.form && me.form !== "none") text = "Leave animal form to use the banner";
    else if (me.stealthed) text = "Leave stealth to use the banner";
  } else if (!flag && bg.flags.some(f => f.carrierId === me.id)) {
    text = bg.flags.some(f => f.team === me.team && f.state === "home")
      ? "Carry the flag to your stand" : "Your flag must be home to score";
  }
  prompt.hidden = !flag || !!text;
  if (flag) {
    prompt.dataset.flag = flag.team;
    label(prompt.querySelector("span")!, "base" in flag
      ? (flag.base.owner === me.team ? "Defend " : "Assault ") + flag.base.name + " · 10s"
      : (flag.team === me.team ? "Return " : "Take ") + teams[flag.team] + " flag");
  }
  label(hint, !flag && !me.dead && notice ? notice : text);
}

// Compare the previous objective state with the latest one. This still gives
// a clear callout if several network snapshots arrived during one slow frame.
function flagNotice(before: Battleground, bg: Battleground, state: PvpState) {
  if (bg.bases) {
    for (const team of ["blue","red"] as const) {
      if (before.scores[team] < 1800 && bg.scores[team] >= 1800) return teams[team] + " is near victory!";
    }
    for (const base of bg.bases) {
      const old = before.bases?.find(other => other.id === base.id);
      if (!old || old.owner === base.owner && old.attacker === base.attacker) continue;
      if (base.attacker) return teams[base.attacker] + " assaults " + base.name;
      if (base.owner) return teams[base.owner] + (base.owner === old.owner ? " defended " : " secured ") + base.name;
    }
  }
  for (const flag of bg.flags) {
    const previous = before.flags.find(f => f.team === flag.team);
    if (!previous || previous.state === flag.state && previous.carrierId === flag.carrierId) continue;
    const team = teams[flag.team];
    if (flag.state === "dropped") return team + " flag dropped";
    if (flag.state === "home" && previous.state === "dropped") return team + " flag returned";
    if (flag.state === "carried" && flag.carrierId) {
      const actor = state.players[flag.carrierId];
      if (actor) return shortName(actor.name) + " took the " + team + " flag";
    }
    if (flag.state === "resetting") {
      return (bg.scores.blue > before.scores.blue ? teams.blue : teams.red) + " captured the flag!";
    }
  }
}

export function installBattlegroundHud(send: (message: Record<string,unknown>) => void, targetPlayer: (id: string) => void) {
  const hud = byId("hud");
  hud.insertAdjacentHTML("beforeend", `
    <div id="bgScore" data-testid="pvp-score" hidden>
      ${flagPanel("blue")}${resourcePanel("blue")}
      <button id="bgStats" title="Match statistics · ${matchStatsShortcut}" aria-label="Match statistics" aria-controls="bgLive" aria-expanded="false">
        <span id="bgBases"></span>
        <span><time></time><small class="bgGoal">Goal 3</small><small>Stats</small></span>
      </button>
      ${flagPanel("red")}${resourcePanel("red")}
    </div>
    <section id="bgLive" aria-label="Live match statistics" hidden>
      <header><span>Live stats</span><strong></strong><time></time><button id="bgCloseStats">Close</button></header>
      <div id="bgLiveScoreboard"></div>
    </section>
    <div id="bgLists" hidden>
      <button data-list="allies" aria-controls="party" aria-expanded="false" data-testid="bg-allies">Allies <b></b></button>
      <button data-list="foes" aria-controls="pvpOpponents" aria-expanded="false" data-testid="bg-foes">Foes <b></b></button>
    </div>
    <button id="bgInteract" data-testid="pvp-flag-interact" hidden><kbd>T</kbd><span></span></button>
    <div id="bgHint" role="status" data-testid="pvp-flag-hint"></div>`);
  const lists = byId("bgLists");
  const filters = lists.querySelectorAll<HTMLButtonElement>("button");
  const aliveCounts = lists.querySelectorAll("b");
  function showList(which?: string) {
    hud.dataset.bgList = which || "";
    for (const button of filters) button.setAttribute("aria-expanded", String(button.dataset.list === which));
  }
  for (const button of filters) bindCombatButton(button, () => {
    showList(hud.dataset.bgList === button.dataset.list ? undefined : button.dataset.list);
  });
  const map = byId("pvpMap") as HTMLCanvasElement;
  map.insertAdjacentHTML("beforebegin", `<div id="bgTactics">
    <section>
      <h3>Emberfall Vale</h3>
      <p>First to 3 captures · Your flag must be home to score.</p>
      <div class="bgFlagDetail"><img src="/art/emberfall_flag_blue.svg" alt="Team Blue"><span id="bgDetail-blue"></span></div>
      <div class="bgFlagDetail"><img src="/art/emberfall_flag_red.svg" alt="Team Red"><span id="bgDetail-red"></span></div>
      <div id="bgBaseDetails"></div>
      <footer><button id="bgLeave">Concede</button><button id="bgMapStats">Stats</button><button id="bgCloseMap">Close map</button></footer>
    </section>
  </div>`);
  const tactics = byId("bgTactics");
  tactics.prepend(map);
  byId("bgLeave").onclick = () => byId("endMatch").click();
  byId("bgCloseMap").onclick = () => expandMap(false);
  tactics.addEventListener("click", e => { if (e.target === tactics) expandMap(false); });
  const scores = byId("bgScore");
  const live = byId("bgLive");
  const statsButton = byId("bgStats") as HTMLButtonElement;
  const liveTable = installScoreboard(byId("bgLiveScoreboard"), true);
  let running: PvpState | undefined;
  let updateBases: ReturnType<typeof setupBases> | undefined;
  const clock = scores.querySelector("time")!;
  const flags = {
    blue: installFlagPanel(scores.querySelector(".blue")!, targetPlayer),
    red: installFlagPanel(scores.querySelector(".red")!, targetPlayer)
  };
  const hint = byId("bgHint");
  const prompt = byId("bgInteract") as HTMLButtonElement;
  bindCombatButton(prompt, () => {
    if (!prompt.hidden) send({type:"interact_flag", team:prompt.dataset.flag});
  });
  // Measure actual wrapped spell rows, including builds with more than six spells.
  new ResizeObserver(([entry]) => {
    hud.style.setProperty("--bg-skills", entry.contentRect.height + "px");
  }).observe(byId("action"));
  function updateStats(state: PvpState, force = false) {
    const {blue,red} = state.battleground!.scores;
    label(live.querySelector("strong")!, `${blue} – ${red}`);
    label(live.querySelector("time")!, time(state.elapsed));
    liveTable(state, force);
  }
  function showStats(show: boolean) {
    if (show && running) {
      expandMap(false);
      updateStats(running, true);
    }
    statsButton.setAttribute("aria-expanded", String(show));
    live.hidden = !show;
  }
  bindCombatButton(statsButton, () => showStats(true));
  byId("bgMapStats").onclick = () => showStats(true);
  byId("bgCloseStats").onclick = () => showStats(false);
  live.addEventListener("click", e => { if (e.target === live) showStats(false); });
  function expandMap(expand: boolean) {
    if (expand) showStats(false);
    map.classList.toggle("expanded", expand);
    map.setAttribute("aria-expanded", String(expand));
    map.title = expand ? "Close map · M" : "Enlarge map · M · North is up";
  }
  map.onclick = () => {
    if (document.body.classList.contains("pvpBattleground")) expandMap(!map.classList.contains("expanded"));
  };
  bindTouchTap(map, "#pvpMap", () => map.click());
  const holdMatchStats = installMatchStatsHold(showStats);
  map.onkeydown = event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) map.click();
    }
  };
  window.addEventListener("keydown", event => {
    if (!running || document.body.dataset.mode !== "running" || event.metaKey || event.altKey || document.querySelector("dialog[open]") ||
        (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches("input,textarea,select")))) return;
    const expanded = map.classList.contains("expanded");
    const close = event.key === "Escape" && (expanded || !live.hidden);
    if (holdMatchStats(event)) return event.stopImmediatePropagation();
    if (event.ctrlKey || (!close && event.code !== "KeyM")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === "KeyM") expandMap(!expanded);
    else if (expanded) expandMap(false);
    else showStats(false);
  }, true);
  const scoreboard = installScoreboard(byId("endScoreboard"));
  let previous: Battleground | undefined;
  let notice = "", noticeUntil = 0;
  return (state: PvpState, yaw: number) => {
    const bg = state.battleground;
    const active = !!bg && state.matchState === "running";
    const changed = active !== !!running || (active && running?.arena?.id !== state.arena?.id);
    running = active ? state : undefined;
    if (changed) {
      scores.hidden = !active;
      lists.hidden = !active;
      showList();
      prompt.hidden = true;
      hint.textContent = "";
      previous = undefined;
      noticeUntil = 0;
      expandMap(false);
      showStats(false);
      byId("bgLiveScoreboard").replaceChildren();
      if (active) {
        byId("endScoreboard").replaceChildren();
        const name = battlefield(bg);
        const basin = !!bg.bases;
        const goal = basin ? "2,000 resources" : "3 captures";
        scores.setAttribute("aria-label", "First to " + goal);
        scores.classList.toggle("basin", basin);
        tactics.classList.toggle("basin", basin);
        label(scores.querySelector(".bgGoal")!, basin ? "Goal 2000" : "Goal 3");
        label(tactics.querySelector("h3")!, name);
        label(tactics.querySelector("p")!, basin
          ? "First to 2,000 · Stand still for 10s to open a banner. Hold for 60s to earn resources."
          : "First to 3 captures · Your flag must be home to score.");
        updateBases = bg.bases ? setupBases(bg.bases) : undefined;
        map.tabIndex = 0;
        map.setAttribute("role","button");
        map.setAttribute("aria-label",name + " map");
      } else {
        tactics.classList.remove("basin");
        for (const attr of ["tabindex","role","title","aria-expanded"]) map.removeAttribute(attr);
        map.setAttribute("aria-label","Arena map with allies and visible opponents");
      }
    }
    if (!bg) return;
    if (state.matchState === "victory") {
      const winner = state.winner === "blue" ? teams.blue : teams.red;
      const reason = Math.max(bg.scores.blue,bg.scores.red) >= (bg.bases ? 2000 : 3) ? "" : " by forfeit";
      const result = state.winner === "draw" ? "Draw" : winner + " wins" + reason;
      label(byId("pvpWinner"), `${result} · Team Blue ${bg.scores.blue} – ${bg.scores.red} Team Red · ${time(state.elapsed)}`);
      scoreboard(state);
      return;
    }
    if (!active) return;
    const me = state.players[state.you];
    lists.hidden = !!me.spectator;
    byId("bgLeave").hidden = !!me.spectator || me.dead;
    const living = Object.values(state.players).filter(p => !p.spectator && !p.dead);
    const allies = living.filter(p => p.team === me.team).length;
    label(aliveCounts[0], String(allies));
    label(aliveCounts[1], String(living.length - allies));
    label(clock, time(state.elapsed));
    label(byId("level"), me.team === "blue" ? teams.blue : teams.red);
    label(byId("wave"), (me.spectator ? "Watching" : battlefield(bg)) + " · " + time(state.elapsed));
    if (!live.hidden) updateStats(state);
    updateBases?.(state, yaw, map.classList.contains("expanded"));
    for (const flag of bg.flags) flags[flag.team](state, flag, yaw);
    const event = previous && flagNotice(previous,bg,state);
    if (event) {
      notice = event;
      noticeUntil = state.elapsed + 3;
    }
    previous = bg;
    updatePrompt(state, prompt, hint, state.elapsed < noticeUntil ? notice : "");
    drawBattlegroundMap(map, state, yaw);
  };
}
