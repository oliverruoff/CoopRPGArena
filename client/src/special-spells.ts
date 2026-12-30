export { sigil } from "./spell-icons";

export type Visibility = {stealthed?: boolean; activeEffects?: {abilityId:string; sourceId:string; remaining?:number|null}[]};

function longestEffect(actor: Visibility, first: string, second?: string) {
  // Multiple casters can apply the same control effect at different times.
  let remaining = 0;
  for (const effect of actor.activeEffects ?? []) {
    if (effect.abilityId === first || effect.abilityId === second) remaining = Math.max(remaining, effect.remaining ?? 0);
  }
  return remaining;
}

export const frostNovaRemaining = (actor: Visibility) => longestEffect(actor, "mage_frost_nova");
export const silenceRemaining = (actor: Visibility) => longestEffect(actor, "mage_silence", "rogue_kick");

export function concealedFrom(p: Visibility, viewer: string) {
  // Combat line of sight is measured from the fighter. The camera has its own view.
  return p.stealthed && !p.activeEffects?.some(e =>
    e.abilityId === "hunter_hunters_mark" && e.sourceId === viewer);
}
