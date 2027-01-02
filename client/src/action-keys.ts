// Saved builds use one-based slot numbers, independent of the keyboard layout.
export const arenaKeys = ["", "1", "2", "3", "4", "5", "6", "7", "q", "e", "f", "r", "<"];
export const coopKeys = [...arenaKeys, "g", "c", "x", "t", "b", "h", "n", "k"];

export const matchStatsShortcut = "Hold Ctrl+Y or L";
export const targetingHelp = `Tab cycles enemies. Shift+Tab cycles allies. ${matchStatsShortcut} for live stats.`;

// Only keyboard-opened panels close on keyup, so a touch-opened scoreboard
// remains available for scrolling and sorting.
export function installMatchStatsHold(show: (visible: boolean) => void) {
  let held = "";
  let chord = false;
  function release() {
    if (!held) return;
    held = "";
    show(false);
  }
  window.addEventListener("keyup", event => {
    if (event.code === held || (chord && (event.key === "Control" ||
        event.code === "ControlLeft" || event.code === "ControlRight"))) release();
  }, true);
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", () => { if (document.hidden) release(); });
  return (event: KeyboardEvent) => {
    if (event.shiftKey || event.metaKey || event.altKey ||
        (event.ctrlKey ? event.key.toLowerCase() !== "y" : event.code !== "KeyL")) return false;
    event.preventDefault();
    if (!event.repeat) {
      // Y is KeyZ on a German keyboard. Remember the physical key for release.
      held = event.code;
      chord = event.ctrlKey;
      show(true);
    }
    return true;
  };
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
