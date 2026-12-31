import type { CombatRole } from "./combat-role";
type Hero = {
  classId: string | null; spectator?: boolean; isBot?: boolean; botRole?: string; ready: boolean;
  combatRole?: CombatRole; tankStanceLearned?: boolean;
};
const jobs = [
  { role: "tank", name: "Tank", need: 2, shape: "M12 2 4 5V11Q4 18 12 22Q20 18 20 11V5ZM12 6V17" },
  { role: "healer", name: "Healer", need: 2, shape: "M9 3H15V9H21V15H15V21H9V15H3V9H9Z" },
  { role: "damage", name: "DPS", need: 2, shape: "M7 14 16 4 21 3 20 8 10 17ZM4 12 12 20M8 16 3 21" },
] as const;

// These are suggestions. A hybrid can cover either gap, never both at once.
// A Balanced bot attacks but does not commit to tanking or healing.
function coverage(players: Record<string, Hero>) {
  const count = { tank: 0, healer: 0, damage: 0 };
  let flexible = 0, tanks = 0, healers = 0;
  for (const hero of Object.values(players)) {
    if (hero.spectator) continue;
    if (hero.isBot) {
      const role = hero.botRole;
      count[role === "tank" || role === "healer" ? role : "damage"]++;
    } else if (hero.classId) {
      if (hero.combatRole === "tank") count.tank++;
      else if (hero.tankStanceLearned && hero.classId === "druid") flexible++;
      else if (hero.tankStanceLearned) tanks++;
      else if (["priest", "shaman", "druid"].includes(hero.classId)) healers++;
      else count.damage++;
    }
  }
  for (let i=1; i<=2; i++) {
    if (count.tank < i && tanks) { count.tank++; tanks--; }
    if (count.healer < i && healers) { count.healer++; healers--; }
    if (count.tank < i && flexible) { count.tank++; flexible--; }
    if (count.healer < i && flexible) { count.healer++; flexible--; }
  }
  count.damage += tanks + healers + flexible;
  return count;
}

export function raidParty(molten:boolean) {
  const line = document.createElement("div");
  line.id = "naxxRoles";
  line.dataset.testid = molten ? "molten-roles" : "naxx-roles";
  line.setAttribute("role", "group");
  line.setAttribute("aria-label", "Suggested raid party");
  line.innerHTML = `<span>Suggested party</span>` + jobs.map(job =>
    `<button type="button" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="${job.shape}"/></svg>${job.name} <b></b></button>`).join("");
  document.getElementById("stepHint")!.after(line);
  const buttons = Array.from(line.querySelectorAll("button"));
  buttons.forEach((button, i) => button.onclick = () => {
    document.getElementById("manageBots")!.click();
    document.querySelector<HTMLButtonElement>(`#botPicker[open] .botRoles [data-role="${jobs[i].role}"]`)?.click();
  });
  return (players: Record<string, Hero>, you: string) => {
    const count = coverage(players);
    const ready = !!players[you]?.ready;
    const key = [count.tank, count.healer, count.damage, ready].join("/");
    if (key === line.dataset.roster) return;
    line.dataset.roster = key;
    line.hidden = ready;
    buttons.forEach((button, i) => {
      const {role, name, need} = jobs[i];
      button.classList.toggle("filled", count[role] >= need);
      button.querySelector("b")!.textContent = count[role] + "/" + need;
      button.title = `${name} · ${count[role]} of ${need} suggested. Add a ${name} bot.`;
      button.setAttribute("aria-label", button.title);
    });
  };
}
