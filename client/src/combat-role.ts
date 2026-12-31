import "./combat-role.css";

export type CombatRole = "damage" | "tank";
type Hero = {
  classId: string | null;
  combatRole?: CombatRole;
  stats: Record<string, number>;
  ready: boolean;
  spectator?: boolean;
};

export function roleLabel(hero: Pick<Hero, "classId" | "combatRole">) {
  if (hero.classId !== "warrior" && hero.classId !== "paladin") return "";
  return hero.combatRole === "tank" ? "Tank" : "Damage";
}

export function armorReduction(armor: number) {
  return (100 * armor / (100 + armor)).toFixed(1) + "%";
}

export const combatRolePicker = `
  <div id="combatRole" role="group" aria-label="Combat role" aria-describedby="roleStats" hidden>
    <button type="button" data-combat-role="damage" data-testid="role-damage">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14 16 4 21 3 20 8 10 17ZM4 12 12 20M8 16 3 21"/></svg>
      <span>Damage<small></small></span>
    </button>
    <button type="button" data-combat-role="tank" data-testid="role-tank">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5V11Q4 18 12 22Q20 18 20 11V5ZM12 6V17"/></svg>
      <span>Tank<small></small></span>
    </button>
    <div id="roleStats" data-testid="role-stats" aria-live="polite"></div>
  </div>`;

// Roles change the equipped items. Always use the accepted snapshot for both
// the selected button and the numbers, including after a reconnect.
export function renderCombatRole(me: Hero, tankThreat?: number) {
  const picker = document.getElementById("combatRole")!;
  const hidden = !roleLabel(me) || !!me.spectator;
  if (picker.hidden !== hidden) picker.hidden = hidden;
  if (picker.hidden) return;
  const { attackPower, armor } = me.stats;
  const key = [me.classId, me.combatRole, me.ready, attackPower, armor, tankThreat].join("|");
  if (picker.dataset.key === key) return;
  picker.dataset.key = key;
  const warrior = me.classId === "warrior";
  const damage = picker.querySelector<HTMLButtonElement>('[data-combat-role="damage"]')!;
  const tank = picker.querySelector<HTMLButtonElement>('[data-combat-role="tank"]')!;
  damage.querySelector("small")!.textContent = warrior ? "Two-handed axe" : "Two-handed mace";
  tank.querySelector("small")!.textContent = warrior ? "Sword & shield" : "Hammer & shield";
  damage.title = "Higher attack power and stronger hits, with less armor.";
  tank.title = "More armor at the cost of attack power and damage." + (tankThreat ? ` Generates ${tankThreat}× threat per point of damage.` : "");
  damage.disabled = tank.disabled = me.ready;
  const isTank = me.combatRole === "tank";
  damage.setAttribute("aria-pressed", String(!isTank));
  tank.setAttribute("aria-pressed", String(isTank));
  const threat = isTank && tankThreat ? ` · ${tankThreat}× threat` : "";
  picker.querySelector("#roleStats")!.textContent =
    `${+attackPower.toFixed(1)} AP · ${+armor.toFixed(1)} armor · ${armorReduction(armor)} reduction${threat}`;
}
