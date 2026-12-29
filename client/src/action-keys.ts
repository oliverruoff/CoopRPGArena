// Slot zero is unused. PvE extends this bar with four more bindings.
export const arenaKeys = ["", "1", "2", "3", "4", "q", "e", "r", "f", "g", "c", "v"];

export function slotShortcuts(slot: number, key: string) {
  const primary = key.toUpperCase();
  return slot > 4 && slot <= 10 ? [String(slot % 10), primary] : [primary];
}
