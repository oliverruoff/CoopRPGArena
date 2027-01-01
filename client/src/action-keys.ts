// Saved builds use one-based slot numbers, independent of the keyboard layout.
export const arenaKeys = ["", "1", "2", "3", "4", "5", "6", "7", "q", "e", "f", "r", "<"];
export const coopKeys = [...arenaKeys, "g", "c", "x", "t", "b", "h", "n", "k"];

export const targetingHelp = "Tab cycles enemies. Shift+Tab cycles allies. Ctrl+Tab or L toggles live stats.";

export function isMatchStatsKey(event: KeyboardEvent) {
  // Browsers can reserve Ctrl+Tab for switching tabs, so L also works in every mode.
  if (event.shiftKey || event.metaKey || event.altKey) return false;
  return event.ctrlKey ? event.code === "Tab" : event.code === "KeyL";
}

export function keyHtml(key: string) {
  return key === "<" ? "&lt;" : key.toUpperCase();
}

export function actionSlot(event: KeyboardEvent, keys: string[]) {
  // The ISO key next to Shift produces < on German keyboards. Other layouts
  // can produce the same character with Shift and a punctuation key.
  if (event.key === "<" || (event.code === "IntlBackslash" && !event.key)) return keys.indexOf("<");
  if (event.code.startsWith("Key")) return keys.indexOf(event.code.slice(3).toLowerCase());
  if (event.code.startsWith("Digit")) return keys.indexOf(event.code.slice(5));
  return -1;
}
