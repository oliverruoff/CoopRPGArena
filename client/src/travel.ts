import "./travel.css";

export const travelButtons = `<div id="travel">
  <button id="mount" data-testid="mount-button" type="button" aria-keyshortcuts="B" hidden>
    <kbd>B</kbd>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path fill="#d5974d" d="M4 28 7 15l4-7 7-4-1 5-5 12 3 7z"/>
      <path fill="#fff0bd" d="M8 28c6-11 0-15 9-21l-1-6 5 4 5-2-2 6 6 10-4 4-9-5 5 10z"/>
      <path fill="#5b3524" d="m18 10 5 1-3 2zM13 14l14 7-1 2-13-7z"/>
      <path stroke="#f4b85c" stroke-width="2" d="M5 29h20"/>
    </svg>
    <span>Mount</span><i></i>
  </button>
  <button id="autoWalk" data-testid="auto-walk-button" type="button" aria-keyshortcuts="J"
          title="Toggle auto-walk (J)" aria-label="Auto-walk" hidden>
    <kbd>J</kbd>
    <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="19" cy="5" r="3" fill="currentColor" stroke="none"/>
      <path d="m7 16 3-5 7-1 6 6h4m-10-6-3 9 6 4 2 6m-8-10-4 7-6 2"/>
    </svg>
    <span>Walk</span>
  </button>
</div>`;

type Rider = {
  dead: boolean;
  mounted?: boolean;
  mountHealth?: number;
  maxHealth: number;
  casting: {abilityId: string} | null;
  activeEffects?: {abilityId: string}[];
};

function updateButton(button: HTMLButtonElement, active: boolean, text: string) {
  const label = button.querySelector("span")!;
  if (label.textContent !== text) label.textContent = text;
  button.setAttribute("aria-pressed", String(active));
}

export function updateTravel(me: Rider, battleground: boolean, playing: boolean, enabled: boolean, walking: boolean) {
  const mount = document.querySelector<HTMLButtonElement>("#mount")!;
  const walk = document.querySelector<HTMLButtonElement>("#autoWalk")!;
  walk.hidden = !playing || !enabled;
  mount.hidden = !playing || !battleground;
  if (!walk.hidden) {
    walk.disabled = me.dead;
    updateButton(walk, walking, walking ? "Stop" : "Walk");
  }
  if (mount.hidden) return;
  const carrying = me.activeEffects?.some(effect => effect.abilityId.startsWith("emberfall_flag_"));
  const casting = me.casting?.abilityId === "emberfall_warhorse";
  mount.disabled = me.dead || !!carrying;
  updateButton(mount, !!me.mounted, me.mounted ? "Dismount" : casting ? "Cancel" : "Mount");
  mount.title = carrying ? "Flag carriers cannot mount" : me.mounted
    ? `Dismount (B) · ${Math.ceil(me.mountHealth ?? 0)} more damage will unseat you`
    : casting ? "Cancel mounting (B)" : "Warhorse (B) · Stand still for 2 s · +100% speed";
  const damageLimit = .2 * me.maxHealth;
  const remaining = Math.min(1, (me.mountHealth ?? 0) / Math.max(1, damageLimit));
  mount.style.setProperty("--stamina", remaining * 100 + "%");
}
