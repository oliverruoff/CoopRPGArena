import "./bot-picker.css";

type Member = {
  id: string; classId: string | null; isBot?: boolean; randomClass?: boolean;
  team?: string | null; spectator?: boolean; botRole?: string;
};
type Lobby = {
  you: string; matchState: string; mode?: string;
  players: Record<string, Member>;
  classes: Record<string, { name: string }>;
};

const roles = {
  balanced: { name: "Balanced", icon: '<path d="M12 2l3.2 6.8L22 12l-6.8 3.2L12 22l-3.2-6.8L2 12l6.8-3.2Z"/><circle cx="12" cy="12" r="2"/>' },
  tank: { name: "Tank", icon: '<path d="M12 2 3.8 5v6q0 6 8.2 11 8.2-5 8.2-11V5Z"/><path d="M12 6v11"/>' },
  damage: { name: "Damage", icon: '<path d="M7 17 20 4l-1 5L9 19M4 14l6 6M3 21l4-4M9 10 4 5l5 1 3 3m4 5 5 6m-2-7-5 6"/>' },
  healer: { name: "Healer", icon: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>' },
};
type Role = keyof typeof roles;
const choices = Object.keys(roles) as Role[];
const roleOf = (id?: string) => choices.find(role => role === id) ?? "balanced";
export const botRoleLabel = (id?: string) => roles[roleOf(id)].name;
const icon = (role: Role) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${roles[role].icon}</svg>`;

function supports(hero: string, role: Role) {
  if (hero === "random") return true;
  if (role === "healer") return ["priest", "paladin", "druid", "shaman"].includes(hero);
  if (role === "tank") return ["warrior", "paladin", "druid", "deathknight"].includes(hero);
  return true;
}

export function installBotPicker(pvp: boolean, send: (msg: unknown) => void) {
  const panel = document.createElement("dialog");
  panel.id = "botPicker";
  panel.setAttribute("aria-labelledby", "botTitle");
  panel.innerHTML = `
    <header><h2 id="botTitle">Build your party</h2>
      <div class="botSides" role="group" aria-label="Add bots to">
        <button data-side="ally">Allies</button><button data-side="enemy">Opponents</button>
      </div>
      <button data-done aria-label="Close bot selection">×</button>
    </header>
    <div class="botSetup">
      <div class="botRoles" role="group" aria-label="Role for new bots">
        ${choices.map(role => `<button data-role="${role}" data-testid="bot-role-${role}">${icon(role)}${roles[role].name}</button>`).join("")}
      </div>
      <div class="botPrompt">
        <p></p>
        <button data-random data-testid="add-random">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <g transform="rotate(-15 12 12)">
              <rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>
              <circle cx="8" cy="8" r="1.6"/><circle cx="16" cy="8" r="1.6"/>
              <circle cx="12" cy="12" r="1.6"/>
              <circle cx="8" cy="16" r="1.6"/><circle cx="16" cy="16" r="1.6"/>
            </g>
          </svg>Random
        </button>
      </div>
      <div class="botClasses"></div>
    </div>
    <div class="botList" role="group" aria-label="Bot lineup" aria-live="polite"></div>
    <footer><button data-clear>Clear bots</button><button data-done data-testid="bots-done">Done</button></footer>`;
  document.body.append(panel);
  const roster = panel.querySelector<HTMLElement>(".botList")!;
  const cards = panel.querySelector<HTMLElement>(".botClasses")!;
  const teams = panel.querySelector<HTMLElement>(".botSides")!;
  let side = pvp ? "enemy" : "ally";
  let newRole: Role = "balanced";
  let signature = "";
  let latest: Lobby;
  function chooseRole(role: Role) {
    newRole = role;
    for (const button of panel.querySelectorAll<HTMLButtonElement>(".botRoles button")) {
      button.setAttribute("aria-pressed", String(button.dataset.role === role));
    }
    for (const button of cards.querySelectorAll("button")) {
      button.disabled = !supports(button.dataset.hero!, role);
    }
    const pick = { balanced: "a class", tank: "a tank", damage: "a damage dealer", healer: "a healer" };
    panel.querySelector("p")!.textContent = `Pick ${pick[role]} or roll one each match.`;
  }
  function showRoster(selected: Member[]) {
    // Keep an open role picker and keyboard focus intact on incoming snapshots.
    const ids = selected.map(p => p.id).join("|");
    const replaced = roster.dataset.ids !== ids;
    if (replaced) {
      roster.dataset.ids = ids;
      roster.innerHTML = selected.map(p => {
        const hero = p.randomClass ? "random" : p.classId!;
        const name = p.randomClass ? "Random" : latest.classes[hero].name;
        const options = choices.filter(role => supports(hero, role)).map(role =>
          `<option value="${role}">${roles[role].name}</option>`).join("");
        return `<div class="botRow">
          <strong>${name}</strong>
          <label class="botJob"><span></span>
            <select data-assign="${p.id}" aria-label="Role for ${name}">${options}</select>
          </label>
          <button data-remove="${p.id}" aria-label="Remove ${name}">×</button>
        </div>`;
      }).join("");
    }
    roster.querySelectorAll("select").forEach((select, i) => {
      const role = roleOf(selected[i].botRole);
      select.value = role;
      const label = select.parentElement!;
      if (label.dataset.role === role) return;
      label.dataset.role = role;
      label.querySelector("span")!.innerHTML = icon(role);
    });
    if (replaced) roster.scrollTop = roster.scrollHeight;
  }
  const refresh = () => {
    const me = latest.players[latest.you];
    const ffa = latest.mode === "ffa";
    const selectable = pvp && !ffa;
    if (!selectable) side = pvp ? "enemy" : "ally";
    teams.hidden = !selectable;
    panel.dataset.side = side;
    const bots = Object.values(latest.players).filter(p => p.isBot);
    const allies = bots.filter(p => !pvp || (!ffa && p.team === me.team));
    const opponents = bots.filter(p => !allies.includes(p));
    const lists = {ally: allies, enemy: opponents};
    panel.querySelector("h2")!.textContent = selectable ? "Build the teams" : ffa ? "Add opponents" : "Add party members";
    for (const key of ["ally", "enemy"] as const) {
      const button = teams.querySelector("button[data-side=" + key + "]")!;
      button.textContent = (key === "ally" ? "Allies" : "Opponents") + " · " + lists[key].length;
      button.setAttribute("aria-pressed", String(key === side));
    }
    if (!cards.childElementCount) {
      cards.innerHTML = Object.entries(latest.classes).map(([id, hero]) =>
        `<button data-hero="${id}" data-testid="add-${id}"><img src="/art/${id}.svg" alt=""><b>${hero.name}</b></button>`
      ).join("");
    }
    showRoster(side === "ally" ? allies : opponents);
    panel.querySelector<HTMLButtonElement>("[data-clear]")!.disabled = !bots.length;
  };
  panel.onchange = event => {
    const select = event.target as HTMLSelectElement;
    if (select.dataset.assign) send({type: "set_bot_role", botId: select.dataset.assign, botRole: select.value});
  };
  panel.onclick = event => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    if (button.hasAttribute("data-done")) panel.close();
    if (button.dataset.side) {
      side = button.dataset.side;
      refresh();
    }
    if (button.dataset.role) chooseRole(roleOf(button.dataset.role));
    const classId = button.hasAttribute("data-random") ? "random" : button.dataset.hero;
    if (classId) send({type: "add_training_bot", classId, side, botRole: newRole});
    if (button.dataset.remove) send({type: "remove_training_bot", botId: button.dataset.remove});
    if (button.hasAttribute("data-clear")) send({type: "remove_training_bot"});
  };
  function openPicker() {
    refresh();
    chooseRole("balanced");
    panel.showModal();
    roster.scrollTop = 0;
  }
  return (view: Lobby) => {
    latest = view;
    const me = view.players[view.you];
    if (view.matchState !== "lobby" || !me) {
      if (panel.open) panel.close();
      return;
    }
    const bots = Object.values(view.players).filter(p => p.isBot);
    const key = [view.mode, me.team, me.spectator, ...bots.map(p => p.id + ":" + p.team + ":" + p.botRole)].join("|");
    if (key === signature) return;
    signature = key;
    for (const trigger of document.querySelectorAll<HTMLButtonElement>('button[aria-controls="botPicker"]')) {
      const label = trigger.id === "waveBots" ? "Ally bots" : "Bots";
      trigger.textContent = bots.length ? label + " · " + bots.length : "+ " + label;
      trigger.disabled = !!me.spectator;
      trigger.onclick = openPicker;
    }
    if (me.spectator && panel.open) panel.close();
    if (panel.open) refresh();
  };
}
