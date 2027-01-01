import type { PvpState } from "./pvp-mode";
import "./battleground-results-mobile.css";

type Fighter = PvpState["players"][string];
type StatKey = "name" | keyof Fighter["statsSummary"];
type Column = [string, StatKey, string, string];

function columns(basin: boolean): Column[] {
  return [
    ["Name", "name", "", "Name"],
    ["Last Hits", "kills", "combat", "Last Hits"],
    ["Kills", "honorableKills", "combat", "Kills"],
    ["Deaths", "deaths", "combat", "Deaths"],
    ["Damage Done", "damage", "output", "Dmg out"],
    ["Damage Taken", "taken", "output", "Dmg in"],
    ["Healing Done", "healing", "output", "Heal out"],
    ["Healing Received", "healingReceived", "output", "Heal in"],
    basin ? ["Bases Assaulted", "flagCaptures", "flags", "Assaults"] : ["Flag Captures", "flagCaptures", "flags", "Captures"],
    basin ? ["Bases Defended", "flagReturns", "flags", "Defenses"] : ["Flag Returns", "flagReturns", "flags", "Returns"],
    ["Honor Gained", "honor", "flags", "Honor"],
  ];
}

function compare(a: Fighter, b: Fighter, key: StatKey) {
  return key === "name" ? a.name.localeCompare(b.name) : (a.statsSummary[key] ?? 0) - (b.statsSummary[key] ?? 0);
}

// Use the same sortable table in the running match and on the victory screen.
// Retain the rows and touch scroll position when only a few values change.
export function installScoreboard(container: HTMLElement, live = false) {
  let latest: PvpState;
  let sortKey: StatKey = "kills", order = -1;
  let table: HTMLTableElement;
  let header: Column[];
  let lastRefresh = 0;
  const rows = new Map<string, HTMLTableRowElement>();

  function addPlayer(fighter: Fighter) {
    const row = table.tBodies[0].insertRow();
    rows.set(fighter.id, row);
    row.className = fighter.team === "blue" ? "blue" : "red";
    if (fighter.id === latest.you) row.classList.add("self");
    const name = row.insertCell();
    const icon = document.createElement("img");
    icon.src = "/art/" + fighter.classId + ".svg";
    icon.alt = latest.classes[fighter.classId]?.name ?? "";
    icon.title = icon.alt;
    name.append(icon, fighter.name.replace(/^Bot · /, ""));
    name.title = fighter.name + " · " + (fighter.team === "blue" ? "Team Blue" : "Team Red");
    for (const [,key,group] of header) {
      if (key !== "name") {
        const cell = row.insertCell();
        cell.dataset.group = group;
        cell.dataset.key = key;
      }
    }
    return row;
  }

  function renderRows() {
    const fighters = Object.values(latest.players).filter(p => !p.spectator && p.team);
    fighters.sort((a,b) => order * compare(a,b,sortKey) || compare(b,a,"honor"));
    const body = table.tBodies[0];
    for (const [id, row] of rows) {
      if (!latest.players[id]?.team || latest.players[id].spectator) {
        row.remove();
        rows.delete(id);
      }
    }
    fighters.forEach((fighter,index) => {
      const row = rows.get(fighter.id) ?? addPlayer(fighter);
      if (body.rows[index] !== row) body.insertBefore(row, body.rows[index]);
      for (let i = 1; i < header.length; i++) {
        const key = header[i][1];
        if (key === "name") continue;
        const value = Math.round(fighter.statsSummary[key] ?? 0);
        const cell = row.cells[i];
        if (cell.title === String(value)) continue;
        cell.title = String(value);
        if (!latest.battleground!.bases && (key === "flagCaptures" || key === "flagReturns")) {
          cell.replaceChildren();
          if (value) {
            const ownFlag = key === "flagReturns";
            const team = ownFlag === (fighter.team === "blue") ? "blue" : "red";
            const flag = document.createElement("img");
            flag.alt = (team === "blue" ? "Team Blue" : "Team Red") + " flag";
            flag.src = "/art/emberfall_flag_" + team + ".svg";
            cell.append(flag, " × " + value);
          }
        } else cell.textContent = value >= 1000 ? +(value / 1000).toFixed(1) + "K" : String(value);
      }
    });
    for (const th of table.tHead!.rows[0].cells) {
      th.setAttribute("aria-sort", th.dataset.key === sortKey ? (order === 1 ? "ascending" : "descending") : "none");
    }
    lastRefresh = performance.now();
  }

  return (state: PvpState, force = false) => {
    const reuse = table?.isConnected && latest.roundNumber === state.roundNumber && latest.arena?.id === state.arena?.id;
    latest = state;
    if (reuse) {
      if (live && (force || performance.now() - lastRefresh >= 350)) renderRows();
      return;
    }
    rows.clear();
    const basin = !!state.battleground!.bases;
    header = columns(basin);
    container.innerHTML = `
      <div class="bgResultViews" role="group" aria-label="Scoreboard columns">
        <button data-view="flags" aria-pressed="true">${basin ? "Bases" : "Flags"}</button>
        <button data-view="combat" aria-pressed="false">Kills</button>
        <button data-view="output" aria-pressed="false">Damage &amp; healing</button>
      </div>
      <table class="bgTable" data-testid="pvp-battleground-${live ? "live" : "results"}" data-view="flags">
      <caption><span>${basin ? "Suncrest Basin" : "Emberfall Vale"}</span></caption>
      <thead><tr>${header.map(([name,key,group,short]) => `<th scope="col" data-key="${key}" data-group="${group}">
        <button aria-label="${name}" data-short="${short}"><span>${name}</span></button></th>`).join("")}</tr></thead>
      <tbody></tbody></table>`;
    table = container.querySelector("table")!;
    const views = container.querySelectorAll<HTMLButtonElement>(".bgResultViews button");
    for (const view of views) {
      view.onclick = () => {
        table.dataset.view = view.dataset.view;
        views.forEach(button => button.setAttribute("aria-pressed", String(button === view)));
      };
    }
    for (const th of table.tHead!.rows[0].cells) {
      th.querySelector("button")!.onclick = () => {
        const key = th.dataset.key as StatKey;
        order = key === sortKey ? -order : key === "name" ? 1 : -1;
        sortKey = key;
        renderRows();
        container.scrollTop = 0;
      };
    }
    renderRows();
    container.scrollTop = 0;
    container.scrollLeft = 0;
  };
}
