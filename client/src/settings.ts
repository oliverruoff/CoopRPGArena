import { visualDefaults } from "./visuals";
import { isRaidMode } from "./raid-campaign";
import { targetingHelp } from "./action-keys";

const key = "sunfall-settings";
export const mobileGraphics = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0 && innerWidth <= 1100;
const defaults = {
  ...visualDefaults,
  performanceMeter: false,
  shadows: !mobileGraphics,
  lighting: !mobileGraphics,
  master: 100,
  music: 48,
  effects: 75,
  voice: 85,
  scale: 100,
  adaptive: true,
  shake: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  arcHud: false,
  autoWalk: false,
};
export const settings = { ...defaults };
const toggles = ["shadows","lighting","world","runes","gear","motion","adaptive","shake","performanceMeter","arcHud","autoWalk"] as const;
let guestSettings: typeof settings | undefined;
let refreshControls: () => void;

export function useProfileSettings(saved: Partial<typeof settings> | null) {
  if (saved) {
    guestSettings ??= { ...settings };
    Object.assign(settings, defaults, saved);
  } else {
    if (!guestSettings) return;
    Object.assign(settings, guestSettings);
    guestSettings = undefined;
  }
  refreshControls();
}
try {
  const saved = JSON.parse(localStorage.getItem(key) || "{}");
  for (const name of ["master", "music", "effects", "voice", "scale"] as const) {
    if (typeof saved[name] === "number")
      settings[name] = Math.max(name === "scale" ? 55 : 0, Math.min(100, saved[name]));
  }
  for (const name of toggles) {
    if (typeof saved[name] === "boolean") settings[name] = saved[name];
  }
} catch {
  /* Ephemeral storage is fine for a guest. */
}

export type EndMatchVote = { count: number; required: number; voted: boolean; canVote: boolean };

type SettingsActions = {
  apply: () => void;
  opened: () => void;
  syncProfile: () => void;
  openProfile: () => void;
  vote: (value: boolean) => void;
};

export function installSettings({ apply, opened, syncProfile, openProfile, vote }: SettingsActions) {
  const dialog = document.createElement("dialog");
  dialog.id = "gameSettings";
  dialog.setAttribute("aria-labelledby", "gameSettingsTitle");
  const controls = { master: "Master volume", music: isRaidMode ? "Raid music" : "Battle music", effects: "Sound effects", voice: isRaidMode ? "Raid narrator" : "Arena announcer", scale: "Render resolution" };
  dialog.innerHTML = `<form method="dialog"><button aria-label="Close settings">×</button></form>
    <h2 id="gameSettingsTitle">Game settings</h2>
    <button id="settingsProfile" data-testid="settings-profile" aria-haspopup="dialog">
      Token <span id="settingsProfileStatus"></span>
    </button>
    <section id="endVote" hidden>
      <button data-testid="vote-end-match" aria-describedby="voteHint"></button>
      <span data-testid="end-match-votes" role="status"></span>
      <p id="voteHint"></p>
    </section>
    <details class="spellBook" hidden>
      <summary>Ability details</summary>
      <p>Orange shows damage per target before defenses and critical hits. Blue shows resource cost. The action bar rounds both values. A plus separates the hit from damage per tick. ↻ means damage per tick only.</p>
      <div id="learnedAbilities"></div>
    </details>
    ${(Object.keys(controls) as (keyof typeof controls)[])
      .map(
        (id) => `<label>${controls[id]}<output>${settings[id]}%</output>
      <input id="setting-${id}" type="range" min="${id === "scale" ? 55 : 0}" max="100" value="${settings[id]}" data-setting="${id}"></label>`,
      )
      .join("")}
    <label><input id="setting-adaptive" type="checkbox" ${settings.adaptive ? "checked" : ""}> Adapt resolution and effects in combat</label>
    <label><input id="setting-shadows" type="checkbox" ${settings.shadows ? "checked" : ""}> Dynamic shadows</label>
    <label><input id="setting-lighting" type="checkbox" ${settings.lighting ? "checked" : ""}> Spell lighting & glow</label>
    <label><input id="setting-world" type="checkbox" ${settings.world ? "checked" : ""}> Scenery details</label>
    <label><input id="setting-gear" type="checkbox" ${settings.gear ? "checked" : ""}> Armor & weapon glow</label>
    <label><input id="setting-runes" type="checkbox" ${settings.runes ? "checked" : ""}> Ornate ground indicators</label>
    <label><input id="setting-motion" type="checkbox" ${settings.motion ? "checked" : ""}> Motion trails</label>
    <label><input id="setting-shake" type="checkbox" ${settings.shake ? "checked" : ""}> Camera shake</label>
    <h3>Interface</h3>
    <label><input id="setting-performanceMeter" type="checkbox" ${settings.performanceMeter ? "checked" : ""}> FPS & server latency</label>
    <label><input id="setting-arcHud" type="checkbox" aria-label="ArcHUD" aria-describedby="arcHudDescription" ${settings.arcHud ? "checked" : ""}> ArcHUD<br>
      <small id="arcHudDescription">Show your health and resource, target health and cast progress as arcs around your hero.</small></label>
    <h3>Controls</h3>
    <label><input id="setting-autoWalk" type="checkbox" aria-label="Auto-walk" ${settings.autoWalk ? "checked" : ""}> Auto-walk<br>
      <small>Press J or tap Walk to keep moving forward. Press again, use W or S, or move the stick to stop.</small></label>
    <p>WASD to move · Space to jump · V to toggle allied health and resource bars. ${targetingHelp}</p>
    <p>Use 1–7, Q, E, F, R and &lt; for skills. Co-op adds G, C, X, T, B, H, N and K. Drag skills to swap slots.</p>
    <p>Left-drag to look around. Hold the right button to steer with W or strafe with A/D. Hold both buttons to run and steer. On touch, drag to steer. Pinch or scroll to zoom. Tap the compass or press Home to reset.</p>
    <p>Battlegrounds · M opens the map. Tap the map or the score to see tactics or live stats on touch. Press T or tap the nearby banner to interact.</p>
    <p>Press B or tap Mount. Stand still for 2 seconds to ride at double speed. Interacting with a flag, deep water or taking 20% of your maximum health in damage dismounts you.</p>
    <p>Stand still to cast or channel. Moving or jumping interrupts the spell. Instant skills work while moving.</p>
    <p>For ground spells, aim at green ground. Press Esc or tap the spell again to cancel. Avoid red stripes, including any inside a ring.</p>
    <small>Online matches continue while settings are open.</small>`;
  document.body.append(dialog);
  dialog.querySelector<HTMLButtonElement>("#settingsProfile")!.onclick = openProfile;
  const endVote = dialog.querySelector<HTMLElement>("#endVote")!;
  const button = endVote.querySelector("button")!;
  const status = endVote.querySelector("span")!;
  const hint = endVote.querySelector("p")!;
  const gear = document.querySelector<HTMLButtonElement>("#hud .settingsButton")!;
  let lastVote: EndMatchVote | undefined;
  button.onclick = () => {
    if (lastVote?.canVote) vote(!lastVote.voted);
  };
  function updateVote(next?: EndMatchVote) {
    if (lastVote?.count === next?.count && lastVote?.required === next?.required &&
        lastVote?.voted === next?.voted && lastVote?.canVote === next?.canVote) return;
    if (lastVote && !next) dialog.close();
    lastVote = next;
    endVote.hidden = !next?.canVote;
    if (next?.canVote && next.count) {
      gear.dataset.votes = next.count + "/" + next.required;
      gear.title = "Vote to end game · " + gear.dataset.votes;
    } else {
      delete gear.dataset.votes;
      gear.removeAttribute("title");
    }
    if (!next?.canVote) return;
    button.textContent = next.voted ? "Withdraw vote" : "End game";
    status.textContent = next.count + "/" + next.required + " voted";
    hint.textContent = next.required === 1
      ? "End this game and return to the lobby immediately."
      : "Everyone returns to the lobby when all connected players agree.";
  }
  refreshControls = () => {
    for (const id of Object.keys(settings) as (keyof typeof settings)[]) {
      const el = dialog.querySelector<HTMLInputElement>("#setting-" + id)!;
      const value = settings[id];
      if (typeof value === "boolean") el.checked = value;
      else {
        el.valueAsNumber = value;
        el.parentElement!.querySelector("output")!.value = value + "%";
      }
    }
    apply();
  };
  dialog.addEventListener("change", () => { if (guestSettings) syncProfile(); });
  function open() {
    opened();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  document.addEventListener("click", (event) => {
    if ((event.target as Element).closest(".settingsButton")) open();
  });
  dialog.addEventListener("input", (event) => {
    const el = event.target as HTMLInputElement;
    const id = el.dataset.setting as keyof typeof controls | undefined;
    if (id) {
      settings[id] = el.valueAsNumber;
      el.parentElement!.querySelector("output")!.value = el.value + "%";
    } else {
      const toggle = toggles.find(name => el.id === "setting-" + name);
      if (!toggle) return;
      settings[toggle] = el.checked;
    }
    try {
      if (!guestSettings) localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* Private browsing. */
    }
    apply();
  });
  return { dialog, open, updateVote };
}
