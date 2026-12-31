import { sigil } from "./spell-icons";
import { raidPortrait } from "./raid-portraits";

// Each cell is a headshot rendered from the corresponding Babylon rig in foes.ts.
const portraits = [
  "goblin", "runner", "archer", "sorcerer", "brute",
  "cultist", "pyromancer", "lancer", "frostweaver", "warden",
  "bellwing", "oracle", "bombardier", "reaper", "thornling",
  "sunblade", "voidstalker", "chronomancer", "tidecaller", "arena_overlord",
  "storm_drake", "thorn_king", "sun_empress", "void_hydra", "hourglass"
];

type Unit = {
  id: string; name: string; classId?: string | null; type?: string;
  abilityId?: string; maxHealth: number; hp: number;
};

type ResourcePool = { resourceType: string | null; resource: number; maxResource: number };

export function resourceLabel(resourceType: string | null) {
  if (!resourceType) return "Resource";
  return resourceType.charAt(0).toUpperCase() + resourceType.slice(1);
}

export function showResource(bar: HTMLElement, pool: ResourcePool, labeled = false) {
  const type = pool.resourceType || "resource";
  const percent = pool.maxResource > 0 ? Math.max(0, Math.min(100, 100 * pool.resource / pool.maxResource)) : 0;
  if (bar.dataset.resource !== type) bar.dataset.resource = type;
  const fill = percent + "%";
  if (bar.style.getPropertyValue("--resource-fill") !== fill) bar.style.setProperty("--resource-fill", fill);
  if (labeled) {
    const label = `${resourceLabel(type)} ${Math.round(pool.resource)}/${Math.round(pool.maxResource)}`;
    if (bar.textContent !== label) bar.textContent = label;
  }
}

export function showTarget(frame: HTMLElement, target: Unit | null | undefined, friendly: boolean, pool?: ResourcePool) {
  const title = frame.querySelector<HTMLElement>(".targetSummary")!;
  const resource = frame.querySelector<HTMLElement>(".targetResource")!;
  resource.toggleAttribute("hidden", !pool);
  if (pool) showResource(resource, pool, true);
  else if (resource.textContent) resource.textContent = "";
  frame.classList.toggle("idle", !target);
  frame.classList.toggle("friendly", friendly);
  if (!target) {
    if (title.textContent !== "No target") title.textContent = "No target";
    if (frame.dataset.unit) {
      delete frame.dataset.unit;
      title.removeAttribute("title");
      frame.querySelector(".targetHealth")!.textContent = "";
      frame.querySelector(".targetPortrait")!.removeAttribute("aria-label");
    }
    return;
  }
  if (title.textContent !== target.name) title.textContent = target.name;
  if (frame.dataset.unit !== target.id) {
    frame.querySelectorAll(".portraitNumber").forEach(n => n.remove());
    frame.dataset.unit = target.id;
    title.title = target.name;
    const portrait = frame.querySelector<HTMLElement>(".targetPortrait")!;
    const index = portraits.indexOf(target.type || "");
    portrait.style.background = raidPortrait(target.type || "") || (index >= 0
      ? 'url("/art/foes.webp") ' + (index % 5) * 25 + '% ' + Math.floor(index / 5) * 25 + '% / 500% 500%'
      : (target.classId ? 'url("/art/' + target.classId + '.svg")' : sigil(target.abilityId || "")) + ' center/cover');
    portrait.setAttribute("aria-label", target.name);
  }
  const health = frame.querySelector<HTMLElement>(".targetHealth")!;
  const label = Math.ceil(target.hp) + " / " + Math.ceil(target.maxHealth);
  if (health.textContent !== label) health.textContent = label;
  health.style.setProperty("--hp", Math.max(0, Math.min(100, 100 * target.hp / target.maxHealth)) + "%");
}

export function remainingTime(seconds: number) {
  const whole = Math.ceil(seconds);
  if (whole >= 60) return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  if (seconds < 10) return Math.max(.1, seconds).toFixed(1);
  return String(whole);
}

export function sweep(element: HTMLElement, remaining: number, duration: number | null) {
  const elapsed = duration ? Math.max(0, Math.min(1, 1 - remaining / duration)) : 1;
  element.style.setProperty("--elapsed", (100 * elapsed).toFixed(2) + "%");
}

export type NumberKind = "healing" | "incoming" | "attack" | "ability" | "mana";

export function numberKind(event: { sourceId?: string; targetId?: string; abilityId?: string; amount?: number },
                           healing: boolean, you: string): NumberKind | null {
  // Summon hits carry their owner's sourceId. Selected units get no exemption.
  if (event.sourceId !== you && event.targetId !== you) return null;
  if (healing) return event.amount ? "healing" : "mana";
  if (event.targetId === you) return "incoming";
  return event.abilityId === "auto_attack" ? "attack" : "ability";
}

export function portraitNumbers(id: string, kind: NumberKind, amount: number) {
  if (kind !== "healing" && kind !== "incoming") return [];
  const key = CSS.escape(id);
  const frames = document.querySelectorAll<HTMLElement>(
    '#party .partyFrame[data-id="' + key + '"], #target:not(.aiming)[data-unit="' + key + '"]'
  );
  return Array.from(frames, frame => {
    const number = document.createElement("b");
    number.className = "portraitNumber";
    number.setAttribute("aria-hidden", "true");
    number.dataset.kind = kind;
    number.textContent = (kind === "healing" ? "+" : "−") + amount;
    // Keep repeated hits readable without growing the frame or shifting its meters.
    const previous = frame.querySelectorAll(".portraitNumber");
    if (previous.length >= 3) previous[0].remove();
    const older = previous[previous.length - 1] as HTMLElement | undefined;
    if (older) older.style.setProperty("--lift", "-10px");
    number.style.setProperty("--offset", kind === "healing" ? "5px" : "1px");
    frame.append(number);
    setTimeout(() => number.remove(), 1080);
    return number;
  });
}
