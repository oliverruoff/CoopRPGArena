import "./armor-journal.css";
import type { ArmorSet } from "./armor-sets";
import { armorStage } from "./hero-stage";

export type ArmorHistory = {
  unlocked: Record<string, ArmorSet[]>;
  selected: Record<string, ArmorSet>;
  wins: Record<string, number>;
  pvpGoal: number;
};
export type ArmorHero = { classId?: string | null; combatRole?: string; spectator?: boolean };

const sets: ArmorSet[] = ["default", "molten", "naxx", "pvp", "waves"];
const names: Record<string, string[]> = {
  warrior: ["Warrior", "Furnace Guard", "Grave Bastion", "Crimson Centurion", "Breaker of Tides"],
  paladin: ["Paladin", "Ember Seraph", "Keeper of Souls", "Crown of Valor", "Pearl Templar"],
  hunter: ["Hunter", "Firehawk", "Ghost Raven", "Royal Falconer", "Reef Stalker"],
  rogue: ["Rogue", "Cinder Fang", "Spider's Kiss", "Crimson Masque", "Silent Current"],
  deathknight: ["Death Knight", "Lord of Cinders", "Throne of Bones", "Black Regent", "Drowned Sovereign"],
  mage: ["Mage", "Cinder Prism", "Glacial Spire", "Ruby Arcanum", "Star Navigator"],
  priest: ["Priest", "Dawnsong", "Vigil of Souls", "Laurel of Valor", "Moontide"],
  druid: ["Druid", "Ashbloom", "Hollow Grove", "Sunhawk", "Reefkeeper"],
  shaman: ["Shaman", "Caldera", "Spirit Mask", "War Drum", "Maelstrom"],
  warlock: ["Warlock", "Hellmaw", "Gravewatch", "Tyrant", "Abyssal Pearl"],
};
const colors = {default:"#ffdb8d", molten:"#ff8d55", naxx:"#81e9ae", pvp:"#ff839b", waves:"#77d7ff"};
const glyphs = {
  default:"M4 13V9a8 7 0 0 1 16 0v4l-3 7-3 1v-8l5-3-7 1-7-1 5 3v8l-3-1zM12 2v5",
  molten:"M9 21C1 17 4 10 8 7l1 5c4-3 3-8 2-10 6 3 6 7 6 8l2-2q5 10-4 13c1-3 0-5-3-7q-4 4-3 7Z",
  naxx:"M8 16a7 7 0 1 1 8 0l-1 4H9ZM8 10l2 1m6-1-2 1m-2 6v3M3 4l3 2M21 4l-3 2",
  pvp:"m4 3 3 1 13 15-1 1L4 6zm10 15 4-4M7 14l4 4M4 20l5-5m6-6 5-6-3 1-3 3",
  waves:"m12 2 1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM2 16q3-2 6 0m8 0q3-2 6 0M2 20q3-2 6 0t7 0 7 0",
  lock:"M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  check:"M4 12l5 5L20 6",
};
function icon(id: keyof typeof glyphs) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[id]}"/></svg>`;
}

export function announceArmor(classId: string, before: ArmorHistory, after: ArmorHistory) {
  const earned = after.unlocked[classId]?.find(key => !before.unlocked[classId]?.includes(key));
  if (!earned || !names[classId] || !sets.includes(earned)) return;
  const notice = document.createElement("aside");
  notice.className = "armorAward";
  notice.dataset.testid = "armor-award";
  notice.setAttribute("role", "status");
  notice.style.setProperty("--metal", colors[earned]);
  notice.innerHTML = icon(earned) + `<div><small>${names[classId][0]} armor unlocked</small>
    <strong>${names[classId][sets.indexOf(earned)]}</strong><span>Equip in Journal · Armor</span></div>`;
  document.body.appendChild(notice);
  window.setTimeout(() => notice.remove(), 6000);
}

export function armorShortcut(host: Element, open: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.hidden = true;
  button.id = "armorShortcut";
  button.dataset.testid = "armor-selector";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-label", "Choose armor");
  button.innerHTML = icon("default") + "<b>Armor</b>";
  button.onclick = open;
  host.append(button);
  return (history: ArmorHistory | undefined, me: ArmorHero) => {
    const hero = me.classId;
    button.hidden = !history || !hero || !!me.spectator || !history.unlocked[hero]?.length;
    if (!history || !hero || button.hidden) return;
    const set = history.selected[hero] || "default";
    button.style.setProperty("--metal", colors[set]);
    button.title = "Armor · " + (set === "default" ? "Original" : names[hero][sets.indexOf(set)]);
  };
}

export function armorJournal(host: HTMLElement, send: (msg: Record<string, unknown>) => void) {
  const heroes = Object.keys(names);
  host.innerHTML = `<div class="armorShelf">
    <div class="armorClasses" role="group" aria-label="Preview class">
      ${heroes.map(id => `<button data-armor-hero="${id}" title="${names[id][0]}" aria-label="${names[id][0]}">
        <img src="/art/${id}.svg" alt=""><i></i></button>`).join("")}
    </div>
    <div class="armorStage">
      <div class="armorCaption"><small></small><h3></h3></div>
      <canvas data-testid="armor-preview" role="slider" aria-label="Rotate armor preview" aria-valuemin="0"
        aria-valuemax="360" tabindex="0"></canvas>
      <small class="armorHint">Drag to rotate</small>
    </div>
    <section class="armorChoices" aria-label="Armor sets">
      <div class="armorProgress"><strong></strong><span></span></div>
      ${sets.map(key => `<button data-armor="${key}" style="--metal:${colors[key]}">
        ${icon(key)}<span><b></b><small></small></span><i></i></button>`).join("")}
    </section>
    <div class="armorAction"><span role="status"></span><button data-testid="equip-armor">Equip</button></div>
  </div>`;
  const shelf = host.querySelector<HTMLElement>(".armorShelf")!;
  const equip = shelf.querySelector<HTMLButtonElement>(".armorAction button")!;
  const canvas = shelf.querySelector<HTMLCanvasElement>("canvas")!;
  let stage: ReturnType<typeof armorStage> | undefined;
  try { stage = armorStage(canvas); } catch {
    // Some mobile browsers cannot allocate another WebGL context.
    canvas.hidden = true;
    shelf.querySelector(".armorHint")!.textContent = "3D preview unavailable";
  }
  let history: ArmorHistory, me: ArmorHero;
  let hero = "", set: ArmorSet = "default";
  const selected = () => history.selected[hero] || "default";
  const available = (key: ArmorSet) => key === "default" || !!history.unlocked[hero]?.includes(key);
  function draw() {
    const count = history.unlocked[hero]?.length ?? 0;
    const title = names[hero][0];
    const label = (key: ArmorSet) => key === "default" ? "Original" : names[hero][sets.indexOf(key)];
    const goal = history.pvpGoal;
    const wins = Math.min(history.wins[hero] ?? 0, goal);
    const requirements = {
      default: "Starting armor",
      molten: "Defeat the final boss of Molten Core",
      naxx: "Defeat the final boss of Naxxramas",
      pvp: `Arena & battleground wins · ${wins}/${goal}`,
      waves: "Reach wave 30 in Endless Waves",
    };
    let total = 0;
    for (const button of shelf.querySelectorAll<HTMLButtonElement>("[data-armor-hero]")) {
      const id = button.dataset.armorHero!;
      const earned = history.unlocked[id]?.length ?? 0;
      total += earned;
      button.setAttribute("aria-pressed", String(hero === id));
      button.title = `${names[id][0]} · ${earned}/4`;
      button.querySelector("i")!.style.setProperty("--earned", earned * 25 + "%");
    }
    shelf.style.setProperty("--tint", colors[set]);
    shelf.querySelector(".armorCaption small")!.textContent = title;
    shelf.querySelector(".armorCaption h3")!.textContent = label(set);
    shelf.querySelector(".armorProgress strong")!.textContent = title + " · " + count + "/4";
    shelf.querySelector(".armorProgress span")!.textContent = "Collection · " + total + "/40";
    for (const button of shelf.querySelectorAll<HTMLButtonElement>("[data-armor]")) {
      const key = button.dataset.armor as ArmorSet;
      const worn = key === selected();
      const status = !available(key) ? "Locked" : worn ? "Equipped" : "Unlocked";
      button.setAttribute("aria-pressed", String(key === set));
      button.dataset.status = status;
      button.querySelector("b")!.textContent = label(key);
      button.querySelector("small")!.textContent = requirements[key];
      button.querySelector("i")!.innerHTML = icon(available(key) ? "check" : "lock");
      button.querySelector("i")!.setAttribute("aria-label", status);
    }
    equip.hidden = !count || !available(set) || set === selected() || !!me.spectator;
    shelf.querySelector(".armorAction span")!.textContent = !available(set) ? "Locked · Complete the goal as " + title
      : set === selected() ? "Equipped · " + label(set) : me.spectator ? "Preview only" : "Changes appearance only";
    stage?.show(hero, set, colors[set], hero === me.classId ? me.combatRole : undefined);
  }
  shelf.onclick = event => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    if (button === equip) {
      if (!equip.hidden && available(set)) send({type: "select_armor", classId: hero, armorSet: set});
      return;
    }
    if (button.dataset.armorHero) {
      hero = button.dataset.armorHero;
      set = selected();
    } else if (button.dataset.armor) set = button.dataset.armor as ArmorSet;
    draw();
  };
  return {
    update(data: ArmorHistory, player: ArmorHero) {
      history = data;
      me = player;
      if (!hero) {
        hero = player.classId || "warrior";
        set = selected();
      }
      draw();
    },
    dispose: () => stage?.dispose(),
  };
}
