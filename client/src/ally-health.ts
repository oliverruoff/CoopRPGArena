import "./ally-health.css";

// Local to this game tab. The default name-only layout is preserved on load.
let enabled = false;
export function toggleAllyHealthBars(): boolean {
  enabled = !enabled;
  return enabled;
}

type Player = {
  id: string;
  name: string;
  team?: string | null;
  hp: number;
  maxHealth: number;
  dead: boolean;
  spectator?: boolean;
};

// The nameplate owns the meter so jumping, transformations, culling and
// removal all use the same projected position and lifetime as the name.
export const allyBarHeight = 10;
const bars = new WeakMap<HTMLElement, {meter: HTMLElement; fill: HTMLElement}>();

export function updateAllyHealthBar(label: HTMLElement, player: Player, me: Player | undefined, pvp: boolean) {
  let bar = bars.get(label);
  if (!enabled || !me || me.spectator || player.id === me.id || player.dead || player.hp <= 0 ||
      player.spectator || player.maxHealth <= 0 || (pvp && (!me.team || player.team !== me.team))) {
    if (bar) {
      bar.meter.remove();
      bars.delete(label);
      label.classList.remove("withAllyHealth");
    }
    return 0;
  }
  if (!bar) {
    const meter = document.createElement("span");
    meter.className = "allyHpTrack";
    meter.dataset.testid = "ally-hp-bar";
    meter.dataset.playerId = player.id;
    meter.setAttribute("role", "meter");
    meter.setAttribute("aria-label", player.name + " health");
    meter.setAttribute("aria-valuemin", "0");
    const fill = document.createElement("span");
    fill.className = "allyHpFill";
    meter.append(fill);
    label.append(meter);
    label.classList.add("withAllyHealth");
    bar = {meter, fill};
    bars.set(label, bar);
  }
  const hp = Math.min(player.hp, player.maxHealth);
  if (bar.meter.ariaValueNow !== String(hp) || bar.meter.ariaValueMax !== String(player.maxHealth)) {
    bar.meter.ariaValueMax = String(player.maxHealth);
    bar.meter.ariaValueNow = String(hp);
    bar.fill.style.width = `${100 * hp / player.maxHealth}%`;
  }
  return allyBarHeight;
}
