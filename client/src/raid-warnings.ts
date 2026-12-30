import { insideZone, type Danger } from "./danger";

type Fighter = { id: string; position: {x:number; z:number}; dead: boolean; spectator?: boolean };
type Zone = Danger & { id: string };

// The timer, individual escape verdict and floor shader all use the same
// server warning. Clearing an interrupted cast cancels the next sound as well.
export function installRaidWarnings(names: Record<string,string>, cue: (first: boolean) => void) {
  const panel = document.createElement("aside");
  panel.id = "raidWarning";
  panel.hidden = true;
  panel.innerHTML = `<div><b role="alert"></b><time></time></div><i></i>`;
  document.getElementById("hud")!.append(panel);
  const title = panel.querySelector("b")!;
  const timer = panel.querySelector("time")!;
  const bar = panel.querySelector("i")!;
  let last = "", lastSecond = 0;
  return (zones: Zone[], hero: Fighter | undefined, playing: boolean) => {
    const active = playing && hero && !hero.dead && !hero.spectator;
    // At a beam crossing the first line can already be safe while the second still kills.
    const lethal = active ? zones.filter(e => e.telegraph && e.lethal) : [];
    const zone = active && (lethal.find(e => insideZone(e, hero.position)) ?? lethal[0]
      ?? zones.find(e => e.telegraph && e.markedPlayerId === hero.id));
    if (!active || !zone) {
      panel.hidden = true;
      last = "";
      return;
    }
    const inside = insideZone(zone, hero.position);
    const risk = !zone.lethal ? "mark" : inside ? "lethal" : "clear";
    const remaining = Math.max(0,zone.remaining || 0);
    const next = Math.ceil(remaining);
    if (zone.id !== last) {
      cue(true);
    } else if (zone.lethal && inside && next < lastSecond && next > 0) {
      cue(false);
    }
    if (panel.dataset.risk !== risk || zone.id !== last) {
      panel.dataset.risk = risk;
      title.textContent = (risk === "clear" ? "Clear" : zone.lethal ? "Lethal" : "Marked") + " · " + names[zone.abilityId!];
    }
    last = zone.id;
    lastSecond = next;
    timer.textContent = remaining.toFixed(1) + "s";
    bar.style.transform = "scaleX(" + Math.min(1,remaining / (zone.duration || 4)) + ")";
    panel.hidden = false;
  };
}
