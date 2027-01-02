// The renderers only need the effective switches. Keep account preferences
// separate so a slow frame never becomes a permanent change on another device.
const query = new URLSearchParams(globalThis.location?.search);
const low = (query.get("quality") || query.get("q"))?.toLowerCase() === "low";
export const visualDefaults = {
  world: !low,
  gear: !low,
  runes: !low,
  motion: !low && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
};
export const visuals = { ...visualDefaults };
export function applyVisuals(prefs: typeof visuals, reduced: boolean) {
  visuals.world = prefs.world && !reduced;
  visuals.gear = prefs.gear && !reduced;
  visuals.runes = prefs.runes && !reduced;
  visuals.motion = prefs.motion && !reduced;
}
