type View = {
  you: string;
  matchState: string;
  players: Record<string, { name: string; spectator?: boolean; rejoinId?: string }>;
  reconnectToken?: string;
  rejoinTicket?: string;
};

// Automatic retries use this tab's identity. A closed tab leaves only a
// match-specific ticket that can be redeemed for an offline fighter.
export function installRejoin(pvp: boolean, resume: () => void, raid = false) {
  const key = raid && new URLSearchParams(location.search).get("raid") === "naxx"
    ? "cooprpg_naxx_reconnect_token"
    : raid && new URLSearchParams(location.search).get("raid") === "spire"
    ? "cooprpg_spire_reconnect_token"
    : raid ? "cooprpg_raid_reconnect_token" : pvp ? "cooprpg_pvp_reconnect_token" : "cooprpg_reconnect_token";
  const storage = key + "_tickets";
  const panel = document.getElementById("rejoin")!;
  let token = "";
  let signature = "";
  try { token = sessionStorage.getItem(key) || ""; } catch { /* use in-memory retries */ }

  function remember(value: string) {
    token = value;
    try { sessionStorage.setItem(key, value); } catch { /* storage disabled */ }
  }

  function tickets(): string[] {
    try {
      const saved = JSON.parse(localStorage.getItem(storage) || "[]");
      if (Array.isArray(saved)) return saved.filter(t => typeof t === "string");
    } catch { /* storage disabled or invalid */ }
    return [];
  }

  function update(view: View) {
    if (view.reconnectToken) remember(view.reconnectToken);
    if (view.rejoinTicket) {
      const saved = [view.rejoinTicket, ...tickets().filter(t => t !== view.rejoinTicket)];
      try { localStorage.setItem(storage, JSON.stringify(saved.slice(0, 6))); } catch { /* tab only */ }
    }
    const seats = view.matchState === "running" && view.players[view.you]?.spectator
      ? Object.values(view.players).filter(p => p.rejoinId) : [];
    const next = seats.map(p => p.rejoinId).join(",");
    if (signature === next) return;
    signature = next;
    panel.replaceChildren();
    const saved = tickets();
    for (const seat of seats) {
      const ticket = saved.find(t => t.startsWith(seat.rejoinId + "."));
      if (!ticket) continue;
      const button = document.createElement("button");
      button.dataset.testid = "rejoin-match";
      button.textContent = "Rejoin as " + seat.name;
      button.onclick = () => {
        remember(ticket);
        panel.hidden = true;
        signature = "";
        resume();
      };
      panel.append(button);
    }
    panel.hidden = !panel.childElementCount;
  }
  return { update, token: () => token };
}
