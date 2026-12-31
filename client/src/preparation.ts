import type { CombatRole } from "./combat-role";

type Bonus = { id: string; name: string };
type Member = {
  classId: string | null;
  combatRole?: CombatRole;
  ready: boolean;
  spectator?: boolean;
  lobbyUpgrades?: Bonus[];
  lobbyUpgradePoints?: number;
};
type Step = 1 | 2 | 3;
type View = { me: Member; members: Member[]; choices: Bonus[]; heroName: string };
const suggested: Record<string, string[]> = {
  deathknight: ["attack_power","armor","max_health"], warlock: ["spell_power","regen","max_health"],
  warrior: ["attack_power", "crit", "max_health"],
  hunter: ["attack_power", "max_health", "attack_speed"],
  priest: ["spell_power", "max_health", "regen"],
  mage: ["spell_power", "max_health", "cooldown_reduction"],
  rogue: ["attack_power", "crit", "max_health"],
  druid: ["max_health", "attack_power", "spell_power"],
  shaman: ["spell_power", "max_health", "regen"],
  paladin: ["attack_power", "spell_power", "max_health"],
};
function recommendedStats(classId: string, role?: CombatRole) {
  return role === "tank" ? ["armor", "max_health", "cooldown_reduction"] : suggested[classId];
}
const icons: Record<string, string> = {
  max_health: "M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z",
  armor: "M12 2 3 5Q3 18 12 22 21 18 21 5ZM12 6V17",
  attack_power: "M20 3 19 9 9 17 6 14 15 4ZM4 12 12 20M7 17 3 21",
  spell_power: "M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z",
  crit: "M4 12A8 8 0 1 0 12 4 8 8 0 0 0 4 12M12 12 21 3M17 3H21V7",
  regen: "M12 2Q5 10 5 15A7 7 0 0 0 19 15Q19 10 12 2ZM9 15Q9 18 12 18",
  cooldown_reduction: "M5 6A9 9 0 1 1 3 15M5 2V7H10M12 7V12L16 14",
  attack_speed: "M13 2 4 14H11L10 22 20 9H13Z",
};
function icon(id: string) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[id] || icons.spell_power}"/></svg>`;
}
const get = (id: string) => document.getElementById(id)!;
const shortName = (name: string) =>
  name
    .replace(/ [+-].*$/, "")
    .replace("Cooldown Reduction", "Cooldown")
    .replace("Auto Attack Speed", "Attack speed");
export function prepareHero(send: (message: object) => void, click: () => void) {
  const panel = get("prepare"),
    choices = get("lobbyUpgradeChoices");
  const steps = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-step]"));
  let view: View | null = null,
    browsing = false,
    editing = false,
    expanded = false,
    lastKey = "";
  let classId: string | null = null;

  function render(next: View) {
    view = next;
    const { me, members, heroName } = next;
    const picks = me.lobbyUpgrades ?? [];
    const remaining = me.lobbyUpgradePoints ?? 3;
    if (classId !== me.classId) {
      browsing = editing = expanded = false;
      classId = me.classId;
    }
    if (remaining || me.ready) editing = false;
    const step: Step = !classId || browsing ? 1 : remaining || editing ? 2 : 3;

    const party = members.filter((p) => !p.spectator);
    const ready = party.filter((p) => p.ready).length;
    const key = [
      step,
      classId,
      me.combatRole,
      remaining,
      ...picks.map((b) => b.id),
      me.ready,
      me.spectator,
      party.length,
      ready,
      expanded,
    ].join("|");
    if (key === lastKey) return;
    lastKey = key;
    panel.classList.toggle("editing", editing);
    if (panel.dataset.current !== String(step)) {
      panel.dataset.current = String(step);
      panel.scrollTop = choices.scrollTop = 0;
      expanded = false;
    }
    for (const [i, button] of steps.entries()) {
      button.disabled = !!me.spectator || me.ready || (i > 0 && !classId) || (i === 2 && remaining > 0);
      button.classList.toggle("done", i + 1 < step);
      if (step === i + 1) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    get("stepTitle").textContent = me.spectator
      ? "Watching the party"
      : step === 1
        ? "Choose your class"
        : step === 2
          ? editing
            ? "Edit blessings"
            : "Pick 3 blessings"
          : me.ready
            ? "You’re ready"
            : heroName + " is ready";
    get("stepHint").textContent = me.spectator
      ? "Join the party to choose your hero."
      : step === 1
        ? classId && picks.length
          ? "Changing class resets your blessings."
          : "Choose one hero for this run."
        : step === 2
          ? editing
            ? "Remove one bonus to replace it."
            : "Choose any three. You can repeat a bonus."
          : me.ready
            ? ready === party.length
              ? "Everyone is ready."
              : `Waiting for your party · ${ready}/${party.length} ready`
            : party.length > 1
              ? "The battle starts when everyone is ready."
              : "Play solo, add bots or wait for friends.";
    get("lobbyUpgradePoints").textContent = String(remaining);
    get("moreBlessings").setAttribute("aria-expanded", String(expanded));
    get("moreBlessings").textContent = expanded ? "Recommended" : "All blessings";
    get("recommendLabel").textContent = expanded ? "All bonuses" : `For ${heroName}`;
    get("quickBlessings").textContent = editing ? "Keep these 3" : picks.length ? "Fill remaining" : "Use suggested 3";
    const readyButton = get("ready") as HTMLButtonElement;
    readyButton.disabled = step !== 3 || !!me.spectator;
    readyButton.textContent = me.ready ? "Cancel ready" : "Ready for battle";
    (get("lobbyStatsToggle") as HTMLButtonElement).disabled = !classId || !!me.spectator;
    get("resetLobbyUpgrades").hidden = !picks.length || me.ready;
    get("blessingSlots").innerHTML = [0, 1, 2]
      .map((i) => {
        const b = picks[i];
        if (!b) return `<span class="emptySlot" aria-label="Empty choice ${i + 1}">${i + 1}</span>`;
        return `<button data-remove="${i}" aria-label="${me.ready ? "" : "Remove "}${b.name}" ${me.ready ? "disabled" : ""}>${icon(b.id)}<span>${step === 3 ? b.name : shortName(b.name)}</span>${me.ready ? "" : '<b aria-hidden="true">×</b>'}</button>`;
      })
      .join("");
    if (step === 2 && classId && !editing) {
      const recommended = recommendedStats(classId, me.combatRole);
      const shown = expanded ? next.choices : recommended.map((id) => next.choices.find((b) => b.id === id)!);
      const html = shown
        .map(
          (b) =>
            `<button data-lobby-upgrade="${b.id}" data-testid="lobby-upgrade-${b.id}">${icon(b.id)}<span>${b.name}</span><b aria-hidden="true">+</b></button>`,
        )
        .join("");
      if (choices.dataset.options !== shown.map((b) => b.id).join(",")) {
        choices.dataset.options = shown.map((b) => b.id).join(",");
        choices.innerHTML = html;
      }
    } else {
      choices.replaceChildren();
      delete choices.dataset.options;
    }
  }

  panel.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (!button || button.disabled || !view || view.me.ready || view.me.spectator) return;
    if (button.dataset.step) {
      browsing = button.dataset.step === "1";
      editing = button.dataset.step === "2" && !view.me.lobbyUpgradePoints;
    } else if (button.id === "quickBlessings" && editing) {
      editing = false;
    } else if (button.id === "moreBlessings") {
      expanded = !expanded;
      choices.scrollTop = 0;
    } else if (button.id === "quickBlessings" && classId) {
      const chosen = view.me.lobbyUpgrades ?? [];
      for (const id of recommendedStats(classId, view.me.combatRole)
        .filter((id) => !chosen.some((b) => b.id === id))
        .slice(0, view.me.lobbyUpgradePoints))
        send({ type: "choose_lobby_upgrade", upgradeId: id });
    } else if (button.dataset.remove) {
      send({ type: "remove_lobby_upgrade", index: Number(button.dataset.remove) });
    } else return;
    click();
    lastKey = "";
    render(view);
  });
  return {
    render,
    resume() {
      browsing = false;
      if (view) render(view);
    },
  };
}
