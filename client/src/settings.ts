import { isRaidMode } from "./raid-campaign";

const key = "sunfall-settings";
export const mobileGraphics = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0 && innerWidth <= 1100;
const defaults = {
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
};
export const settings = { ...defaults };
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
  if (typeof saved.shadows === "boolean") settings.shadows = saved.shadows;
  if (typeof saved.lighting === "boolean") settings.lighting = saved.lighting;
  if (typeof saved.adaptive === "boolean") settings.adaptive = saved.adaptive;
  if (typeof saved.shake === "boolean") settings.shake = saved.shake;
  if (typeof saved.arcHud === "boolean") settings.arcHud = saved.arcHud;
} catch {
  /* Ephemeral storage is fine for a guest. */
}

export function installSettings(apply: () => void, opened: () => void, syncProfile: () => void) {
  const dialog = document.createElement("dialog");
  dialog.id = "gameSettings";
  const controls = { master: "Master volume", music: isRaidMode ? "Raid music" : "Battle music", effects: "Sound effects", voice: isRaidMode ? "Raid narrator" : "Arena announcer", scale: "Render resolution" };
  dialog.innerHTML = `<form method="dialog"><button aria-label="Close settings">×</button></form>
    <h2>Game settings</h2>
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
    <label><input id="setting-shake" type="checkbox" ${settings.shake ? "checked" : ""}> Camera shake</label>
    <label><input id="setting-arcHud" type="checkbox" aria-label="ArcHUD" aria-describedby="arcHudDescription" ${settings.arcHud ? "checked" : ""}> ArcHUD<br>
      <small id="arcHudDescription">Show your health and resource as arcs around your hero.</small></label>
    <h3>Controls</h3><p>WASD to move · Space to jump · Tab to target enemies · Shift + Tab for allies · V to toggle green health bars above allies.</p>
    <p>Use 1–7, Q, E, F, R and &lt; for skills. Co-op adds G, C, X, T, B, H, N and M. Drag skills to swap slots.</p>
    <p>Drag the arena or use the arrow keys to turn and tilt. Pinch or scroll to zoom. Tap the compass or press Home to reset.</p>
    <p>Stand still to cast or channel. Moving or jumping interrupts the spell. Instant skills work while moving.</p>
    <p>For ground spells, aim at green ground. Press Esc or tap the spell again to cancel. Avoid red stripes, including any inside a ring.</p>
    <small>Online matches continue while settings are open.</small>`;
  document.body.append(dialog);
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
  document.addEventListener("click", (event) => {
    if ((event.target as Element).closest(".settingsButton")) {
      opened();
      dialog.showModal();
    }
  });
  dialog.addEventListener("input", (event) => {
    const el = event.target as HTMLInputElement;
    const id = el.dataset.setting as keyof typeof controls | undefined;
    if (id) {
      settings[id] = el.valueAsNumber;
      el.parentElement!.querySelector("output")!.value = el.value + "%";
    } else if (el.id === "setting-adaptive") settings.adaptive = el.checked;
    else if (el.id === "setting-shadows") settings.shadows = el.checked;
    else if (el.id === "setting-lighting") settings.lighting = el.checked;
    else if (el.id === "setting-arcHud") settings.arcHud = el.checked;
    else settings.shake = el.checked;
    try {
      if (!guestSettings) localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* Private browsing. */
    }
    apply();
  });
  return dialog;
}
