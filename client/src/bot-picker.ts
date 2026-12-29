import "./bot-picker.css";

type Member = { id: string; classId: string | null; isBot?: boolean; randomClass?: boolean; team?: string | null; spectator?: boolean };
type Lobby = {
  you: string; matchState: string; mode?: string;
  players: Record<string, Member>;
  classes: Record<string, { name: string }>;
};

const roles: Record<string, string> = {
  warrior: "Front line", rogue: "Assassin", deathknight: "Front line", hunter: "Marksman",
  mage: "Burst", warlock: "Summoner", priest: "Healer", shaman: "Support",
  druid: "Support", paladin: "Battle healer",
};

export function installBotPicker(pvp: boolean, send: (msg: unknown) => void) {
  const panel = document.createElement("dialog");
  panel.id = "botPicker";
  panel.setAttribute("aria-labelledby", "botTitle");
  panel.innerHTML = `
    <header><h2 id="botTitle">Build your party</h2><button data-done aria-label="Close bot selection">×</button></header>
    <div class="botSides">
      <button data-side="ally">Allies</button><button data-side="enemy">Opponents</button>
    </div>
    <div class="botPrompt">
      <p>Pick a class or let Random choose one at the start of each match.</p>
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
    <div class="botList" aria-live="polite"></div>
    <footer><button data-clear>Clear bots</button><button data-done data-testid="bots-done">Done</button></footer>`;
  document.body.append(panel);
  const roster = panel.querySelector<HTMLElement>(".botList")!;
  const cards = panel.querySelector<HTMLElement>(".botClasses")!;
  const teams = panel.querySelector<HTMLElement>(".botSides")!;
  let side = pvp ? "enemy" : "ally";
  let signature = "";
  let latest: Lobby;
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
        `<button data-hero="${id}" data-testid="add-${id}"><img src="/art/${id}.svg" alt=""><b>${hero.name}</b><small>${roles[id]}</small></button>`
      ).join("");
    }
    const selected = side === "ally" ? allies : opponents;
    roster.innerHTML = selected.map(p => {
      const name = p.randomClass ? "Random" : latest.classes[p.classId!].name;
      return `<button data-remove="${p.id}" aria-label="Remove ${name}">${name} ×</button>`;
    }).join("");
    panel.querySelector<HTMLButtonElement>("[data-clear]")!.disabled = !bots.length;
  };
  panel.onclick = event => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    if (button.hasAttribute("data-done")) panel.close();
    if (button.dataset.side) {
      side = button.dataset.side;
      refresh();
    }
    const classId = button.hasAttribute("data-random") ? "random" : button.dataset.hero;
    if (classId) send({type: "add_training_bot", classId, side});
    if (button.dataset.remove) send({type: "remove_training_bot", botId: button.dataset.remove});
    if (button.hasAttribute("data-clear")) send({type: "remove_training_bot"});
  };
  return (view: Lobby) => {
    latest = view;
    if (view.matchState !== "lobby" || !view.players[view.you]) {
      if (panel.open) panel.close();
      return;
    }
    const trigger = document.querySelector<HTMLButtonElement>("#manageBots")!;
    if (!trigger.onclick) trigger.onclick = () => { refresh(); panel.showModal(); };
    trigger.disabled = !!view.players[view.you].spectator;
    const bots = Object.values(view.players).filter(p => p.isBot);
    const key = [view.mode, view.players[view.you].team, ...bots.map(p => p.id)].join("|");
    if (key === signature) return;
    signature = key;
    trigger.textContent = bots.length ? "Bots · " + bots.length : "+ Bots";
    if (panel.open) refresh();
  };
}
