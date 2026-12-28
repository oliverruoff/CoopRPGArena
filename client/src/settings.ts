const key = "sunfall-settings";
const defaults = {
  music: 48,
  effects: 75,
  voice: 85,
  scale: 100,
  adaptive: true,
  shake: !matchMedia("(prefers-reduced-motion: reduce)").matches,
};
export const settings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(key) || "{}");
  for (const name of ["music", "effects", "voice", "scale"] as const) {
    if (typeof saved[name] === "number")
      settings[name] = Math.max(name === "scale" ? 55 : 0, Math.min(100, saved[name]));
  }
  if (typeof saved.adaptive === "boolean") settings.adaptive = saved.adaptive;
  if (typeof saved.shake === "boolean") settings.shake = saved.shake;
} catch {
  /* Ephemeral storage is fine for a guest. */
}

export function installSettings(apply: () => void, opened: () => void, pve: boolean) {
  const dialog = document.createElement("dialog");
  dialog.id = "gameSettings";
  const controls = { music: "Battle music", effects: "Sound effects", voice: "Arena announcer", scale: "Render resolution" };
  dialog.innerHTML = `<form method="dialog"><button aria-label="Close settings">×</button></form>
    <h2>Game settings</h2>
    ${(Object.keys(controls) as (keyof typeof controls)[])
      .filter(id => id !== "voice" || pve)
      .map(
        (id) => `<label>${controls[id]}<output>${settings[id]}%</output>
      <input id="setting-${id}" type="range" min="${id === "scale" ? 55 : 0}" max="100" value="${settings[id]}" data-setting="${id}"></label>`,
      )
      .join("")}
    <label><input id="setting-adaptive" type="checkbox" ${settings.adaptive ? "checked" : ""}> Adapt resolution in combat</label>
    <label><input id="setting-shake" type="checkbox" ${settings.shake ? "checked" : ""}> Camera shake</label>
    <h3>Controls</h3><p>WASD to move · Space to jump · Tab to target enemies · Shift + Tab for allies · 1–9, 0, V for skills. Q, E, R, F, G, C also trigger 5–0. Drag skills to swap slots.</p>
    <p>Drag the arena or use the arrow keys to turn and tilt. Pinch or scroll to zoom. Tap the compass or press Home to reset.</p>
    <p>Keep moving with the stick while you tap a skill. Casts started on the move slow you to 60% speed. Moving interrupts a cast started at rest.</p>
    <p>For ground spells, aim at green ground. Press Esc or tap the spell again to cancel. Avoid red stripes, including any inside a ring.</p>
    <small>Online matches continue while settings are open.</small>`;
  document.body.append(dialog);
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
    else settings.shake = el.checked;
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* Private browsing. */
    }
    apply();
  });
}
