export { sigil } from "./spell-icons";

export type Visibility = {stealthed?: boolean; activeEffects?: {abilityId:string; sourceId:string; remaining?:number|null}[]};

export function frostNovaRemaining(actor: Visibility) {
  // Two mages can root the same target at different times.
  let remaining = 0;
  for (const effect of actor.activeEffects ?? []) {
    if (effect.abilityId === "mage_frost_nova") remaining = Math.max(remaining, effect.remaining ?? 0);
  }
  return remaining;
}

export function concealedFrom(p: Visibility, viewer: string) {
  // Combat line of sight is measured from the fighter. The camera has its own view.
  return p.stealthed && !p.activeEffects?.some(e =>
    e.abilityId === "hunter_hunters_mark" && e.sourceId === viewer);
}
