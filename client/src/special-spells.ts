export { sigil } from "./spell-icons";

export type Visibility = {stealthed?: boolean; activeEffects?: {abilityId:string; sourceId:string}[]};
export function concealedFrom(p: Visibility, viewer: string) {
  // Combat line of sight is measured from the fighter. The camera has its own view.
  return p.stealthed && !p.activeEffects?.some(e =>
    e.abilityId === "hunter_hunters_mark" && e.sourceId === viewer);
}
