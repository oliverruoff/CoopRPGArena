// Rows of the painted 4 × 4 portrait sheet, including the six chamber guards.
const faces = [
  "rivetmaw", "velka", "tidecoil", "kilnheart",
  "vesper", "azrak", "mycelia", "the_orrery",
  "brimwing", "solkar", "coal_tick", "ash_hound",
  "slag_guard", "glass_seer", "fume_wisp", "forge_drone",
];
export function raidPortrait(id: string) {
  const i = faces.indexOf(id);
  return i < 0 ? "" : `url("/art/embervault-faces.png") ${(i % 4) * 100 / 3}% ${Math.floor(i / 4) * 100 / 3}% / 400% 400%`;
}
