import { spireNames } from './raid-campaign';
// Rows of the painted 4 × 4 portrait sheet, including the six chamber guards.
const faces = [
  "rivetmaw", "velka", "tidecoil", "kilnheart",
  "vesper", "azrak", "mycelia", "the_orrery",
  "brimwing", "solkar", "coal_tick", "ash_hound",
  "slag_guard", "glass_seer", "fume_wisp", "forge_drone",
];
export function raidPortrait(id: string) {
  const j = spireNames.indexOf(id);
  if (j >= 0) {
    // The painted sheet has three rows of five bosses and a row of six guards.
    const guard = j >= 15, col = guard ? (j - 15) : j % 5;
    const edge = guard ? 16.4 : 19.65;
    const x = (col + .5) * (guard ? 100 / 6 : 20);
    const y = guard ? 68.7 : Math.floor(j/5)*20 + 10;
    return `url("/art/hollow-spire.webp") ${(x-edge/2)*100/(100-edge)}% ${(y-edge/2)*100/(100-edge)}% / ${10000/edge}% auto`;
  }
  const i = faces.indexOf(id);
  return i < 0 ? "" : `url("/art/embervault-faces.png") ${(i % 4) * 100 / 3}% ${Math.floor(i / 4) * 100 / 3}% / 400% 400%`;
}
