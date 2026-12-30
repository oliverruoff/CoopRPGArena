import { raidPortrait } from "./raid-portraits";
import type { RaidLink } from "./raid-links";

export const isRaidMode = /^\/raid\/?$/.test(location.pathname);
export type RaidState = {
  links?: RaidLink[];
  room: number; roomName: string; bossId: string; bossName: string;
  stage: "trash" | "boss" | "gate" | "victory";
  pack: number; packs: number; objective: string; hint: string; cleared: number; reward?: string;
};
type Entry = { id: string; name: string };
export type RaidChapter = Entry & {
  boss: string; hint: string; phaseHint: string; guards: Entry[]; attacks: (Entry & { hint: string })[];
};


const book = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 4Q8 3 12 6Q16 3 22 4V19Q16 18 12 21Q8 18 2 19ZM12 6V21M5 8L9 9M15 9L19 8M5 12L9 13M15 13L19 12"/></svg>`;
const num = (n: number) => String(n).padStart(2, "0");
const element = (id: string) => document.getElementById(id)!;

export function installRaid(send: (message: unknown) => void, stop: () => void, names: Record<string, string>) {
  document.body.classList.add("raidMode");
  document.title = "Molten Core · Coop RPG Arena";
  const guideButton = element("legacyButton");
  guideButton.innerHTML = book + "Raid guide";
  guideButton.dataset.testid = "raid-guide";
  element("lobby").insertAdjacentHTML("afterbegin", `<div class="raidSparks" aria-hidden="true">${
    Array.from({length: 24}, (_, i) => `<i style="left:${(i * 43) % 100}%;animation-delay:-${i * 1.77}s;animation-duration:${6 + i % 8}s"></i>`).join("")
  }</div>`);
  element("wave").innerHTML = `<button type="button" id="raidStatus" aria-label="Open raid guide">
    <i></i><span><b></b><small></small></span>${book}</button>`;
  element("hud").insertAdjacentHTML("beforeend", `<div id="raidGate" hidden>
    <small></small><div><button type="button" id="raidLoot">Choose relic</button>
    <button type="button" data-testid="raid-advance"></button></div></div>`);
  element("restart").insertAdjacentHTML("beforebegin", `<button type="button" id="raidRetry" data-testid="raid-retry" hidden></button>`);
  document.body.insertAdjacentHTML("beforeend", `<dialog id="raidGuide" aria-labelledby="raidGuideHeading">
    <header><div><small>Raid guide</small><h2 id="raidGuideHeading">Molten Core</h2></div>
      <span></span><button aria-label="Close raid guide">×</button></header>
    <nav aria-label="Chambers"></nav>
    <article aria-live="polite"></article>
    <footer>Defeat the guards and their boss. Choose a relic, then take the north gate together.
      <br>After a wipe, retry the current chamber.</footer>
  </dialog>`);
  const dialog = element("raidGuide") as HTMLDialogElement;
  const route = dialog.querySelector("nav")!;
  const gate = element("raidGate");
  const advance = gate.querySelector<HTMLButtonElement>("[data-testid=raid-advance]")!;
  const loot = element("raidLoot");
  const retry = element("raidRetry");
  const status = element("raidStatus");
  const compass = document.createElement("div");
  compass.id = "raidCompass";
  compass.hidden = true;
  compass.setAttribute("aria-hidden", "true");
  element("hud").append(compass);
  let chapter = 0;
  let guide: RaidChapter[] = [];
  let progress: RaidState;
  let signature = "";
  let match = "";

  function showChapter(index: number) {
    const room = guide[index];
    if (!room) return;
    chapter = index;
    route.querySelectorAll("button").forEach((el, i) => {
      el.setAttribute("aria-pressed", String(i === chapter));
      el.classList.toggle("cleared", i < progress.cleared);
      el.classList.toggle("current", i + 1 === progress.room && match === "running");
    });
    dialog.querySelector("header span")!.textContent = match === "lobby"
      ? "10 bosses" : `${progress.cleared} / 10 cleared`;
    // Only the static, server-defined bestiary supplies the markup. No player strings.
    dialog.querySelector("article")!.innerHTML = `
      <figure><div style='background:${raidPortrait(room.id)}'></div></figure>
      <div class="raidBrief">
        <small>${num(index + 1)} &nbsp;·&nbsp; ${room.name}</small>
        <h3>${room.boss}</h3>
        <p>${room.hint}</p>
        <dl>${room.attacks.map(a => `<div><dt>${a.name}</dt><dd>${a.hint}</dd></div>`).join("")}</dl>
        <p class="raidPhase">${room.phaseHint}</p>
        <div class="raidGuards">${room.guards.map(g =>
          `<span><i style='background:${raidPortrait(g.id)}'></i>${g.name}</span>`).join("")}</div>
      </div>`;
  }
  guideButton.onclick = status.onclick = () => {
    if (!guide.length || dialog.open) return;
    stop();
    showChapter(progress.room - 1);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  dialog.querySelector<HTMLButtonElement>("header button")!.onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  route.onclick = event => {
    const node = (event.target as Element).closest("button");
    if (node) showChapter(Number(node.dataset.index));
  };
  advance.onclick = () => send({type: "raid_advance"});
  loot.onclick = () => element("legacyRelicToggle").click();
  retry.onclick = () => send({type: "raid_retry"});

  function update(raid: RaidState, chapters: RaidChapter[] | undefined, state: string, spectator: boolean, dead: boolean) {
    if (chapters && !guide.length) {
      guide = chapters;
      for (const room of guide) for (const a of room.attacks) names[a.id] = a.name;
      route.innerHTML = guide.map((room, i) =>
        `<button data-index="${i}" aria-label="${room.boss}" title="${room.name} · ${room.boss}">
          <i style='background:${raidPortrait(room.id)}'></i><b>${num(i + 1)}</b></button>`).join("");
    }
    if (status.title !== raid.hint) status.title = raid.hint;
    const key = [state, raid.room, raid.stage, raid.pack, spectator, dead].join("/");
    if (key === signature) return;
    signature = key;
    if (match !== state) dialog.close();
    match = state;
    progress = raid;
    if (dialog.open) showChapter(chapter);
    status.querySelector("i")!.style.background = raidPortrait(raid.bossId);
    status.querySelector("b")!.textContent = `${num(raid.room)} · ${raid.roomName}`;
    status.querySelector("small")!.textContent = raid.objective;
    gate.hidden = state !== "running" || raid.stage !== "gate";
    if (!gate.hidden) {
      advance.hidden = spectator || dead;
      gate.querySelector("small")!.textContent = raid.bossName + " defeated" + (spectator ? "" : "  ·  +1 level");
      advance.textContent = raid.objective + "  →";
    }
    retry.hidden = state !== "defeat" || spectator;
    if (!retry.hidden) retry.textContent = "Retry " + raid.roomName;
  }
  // Point toward the next pull when the group has moved out of view. Leave
  // the area around the player clear throughout the fight.
  type Point = { x: number; z: number };
  function navigate(origin: Point | undefined, enemies: {position: Point; targetId?: string}[], yaw: number) {
    let nearest = Infinity, angle = 0;
    if (origin && match === "running") {
      for (const enemy of enemies) {
        if (enemy.targetId) { nearest = 0; break; }
        const x = enemy.position.x - origin.x, z = enemy.position.z - origin.z;
        const distance = Math.hypot(x, z);
        if (distance < nearest) {
          nearest = distance;
          angle = Math.atan2(x, z) + yaw;
        }
      }
    }
    const hidden = !isFinite(nearest) || nearest < 8 || (nearest < 17 && Math.cos(angle) > .66);
    if (compass.hidden !== hidden) compass.hidden = hidden;
    if (!hidden) compass.style.transform = "translate(-50%,-50%) rotate(" + angle + "rad)";
  }
  return { update, navigate };
}
