import { spireNames } from './raid-campaign';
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
  if (/^nx_\d+$/.test(id)) return `url("/art/naxx-faces/${id.slice(3)}.webp") center / cover no-repeat, radial-gradient(ellipse at 50% 63%, #518c94, #1a3445 64%, #09121d)`;
  if (!/^mc_\d{5}$/.test(id)) return "";
  return `url("/art/molten-faces/${id.slice(3)}.webp") center / cover no-repeat, radial-gradient(ellipse at 50% 63%, #ac512b, #461812 64%, #251118)`;
}
