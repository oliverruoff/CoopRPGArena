import { raidPortrait } from "./raid-portraits";
import { mountPreview } from "./raid-foes-preview";
import type { RaidLink } from "./raid-links";

import { inSpire, inNaxx, raidTitle, spireWings, wingOf } from "./raid-campaign";
import { clearedRoom, naxxAtlas, naxxWing } from "./naxx-atlas";
import type { NaxxLayout } from "./naxx-layout";
import { naxxMinimap, type NaxxView } from "./naxx-minimap";
import { naxxParty } from "./naxx-party";
export { isRaidMode } from "./raid-campaign";
export type SealStatus = {
  count: number; total: number; name?: string; locked?: boolean; actor?: string;
  duration?: number; x?: number; z?: number; progress?: number;
};
export type RaidState = {
  dungeon?: Omit<NaxxLayout,"floor">;
  phase?: number;
  pull?: { target: string; name: string; active: boolean };
  counter?: {kind: string; label: string; target: string; name: string; effect: string; remaining: number};
  seals?: SealStatus;
  links?: RaidLink[];
  room: number; total: number; roomName: string; bossId: string; bossName: string;
  stage: "trash" | "boss" | "gate" | "victory";
  pack: number; packs: number; objective: string; hint: string; cleared: number; reward?: string;
};
type Entry = { id: string; name: string };
export type RaidChapter = Entry & {
  packs?: Record<string, number>[];
  companions?: Record<string, number>;
  seal?: string; boss: string; hint: string; phaseHint: string;
  guards: (Entry & { hint: string })[];
  attacks: (Entry & { hint: string; lethal?: boolean; windup?: number })[];
};

// Boss pins from the supplied 1002 x 668 catalog map, including the two scripted encounters.
const locations = [[667.53,220.77], [704.81,125.52], [328.86,320.84], [291.28,484.9], [558.62,584.77],
  [506.51,570.07], [830.56,556.11], [687.27,403.87], [828.65,431.73], [555.11,368.2]];

function formation(room: RaidChapter) {
  if (!room.packs) return "";
  // The travelling raid can meet these guards in any order along the route.
  const packs = inNaxx ? [Object.fromEntries(room.packs.flatMap(group =>
    Object.keys(group).map(id => [id, 1])))] : room.packs;
  const rows = [...packs, room.companions ?? {}].map((group, i) => {
    const text = Object.entries(group).map(([id, count]) =>
      (count > 1 ? count + "× " : "") + room.guards.find(g => g.id === id)?.name).join(" · ");
    const label = i < packs.length ? (inNaxx ? "Patrols" : "Pull " + (i + 1)) : room.id === "mc_11502" ? "Dive" : "Boss";
    return text ? `<div><b>${label}</b><span>${text}</span></div>` : "";
  });
  return `<section class="raidFormation" aria-label="Enemy groups">${rows.join("")}</section>`;
}

const book = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 4Q8 3 12 6Q16 3 22 4V19Q16 18 12 21Q8 18 2 19ZM12 6V21M5 8L9 9M15 9L19 8M5 12L9 13M15 13L19 12"/></svg>`;
const num = (n: number) => String(n).padStart(2, "0");
const element = (id: string) => document.getElementById(id)!;
const moltenEffects: Record<string, string> = {
  mc_rekindle: "Finish the pack before the fallen return.",
  mc_split: "Kill this Lava Spawn before it splits in two.",
  mc_banish: "Immune to damage while banished. Switch targets.",
  mc_frenzy: "Faster attacks and movement. Hunters can use Tranquilizing Shot.",
  mc_dampen: "Incoming magic damage is halved. Use Purge.",
  mc_reflection: "Offensive spells are reflected. Hold your casts for 4 s.",
  mc_reflected: "Your spell was reflected back at you.",
  mc_pyro_burn: "Burning after a Pyroblast hit.",
  mc_mana_burn: "Stay more than 4 m from the Sons of Flame to avoid losing mana.",
  mc_inspire: "Pull the Priest more than 6 m from Sulfuron to stop the damage and speed boost.",
  mc_magma_bond: "Separate the Rager from Golemagg by more than 6 m to stop the damage and speed boost.",
  mc_fire_vulnerability: "Fire hits deal 50% more damage. Dispel the mark.",
  mc_melt_armor: "Armor is halved. Dispel or avoid physical hits.",
  mc_ignite: "Dispel the fire damage over time.",
  mc_dominate_mind: "Dispel to regain control.",
  mc_stomp: "Stunned by Ground Stomp.",
  mc_fist: "Stunned by Fist of Ragnaros.",
  mc_lava_blast: "Stunned by Lava Blast. Dispel the lingering burn.",
};

export function installRaid(send: (message: unknown) => void, stop: () => void, names: Record<string, string>) {
  document.body.classList.add("raidMode");
  document.body.classList.toggle("spireMode", inSpire);
  document.body.classList.toggle("naxxMode", inNaxx);
  const sealsUsed = inSpire || inNaxx;
  document.title = raidTitle + " · Coop RPG Arena";
  const switcher = document.createElement("dialog");
  switcher.id = "raidSelect";
  switcher.setAttribute("aria-label", "Choose a raid");
  switcher.innerHTML = `<header>Choose a raid<button aria-label="Close">×</button></header>
    <div><a href="/raid" data-testid="select-core"><small>10 bosses · 7 runes</small><b>Molten Core</b>
      <span>From Lucifron to Ragnaros</span></a>
    <a href="/raid?raid=naxx" data-testid="select-naxx"><small>15 encounters · 4 seals</small><b>Naxxramas</b>
      <span>Enter the floating necropolis</span></a>
    <a href="/raid?raid=spire" data-testid="select-spire"><small>15 bosses · 4 seals</small><b>Hollow Spire</b>
      <span>Ascend the haunted city</span></a></div>
    <p>Each raid has its own party. Choose before building your team.</p>`;
  document.body.append(switcher);
  const links = switcher.querySelectorAll("a");
  for (const link of links) {
    const dest = new URL(link.href);
    const quality = new URLSearchParams(location.search).get("q");
    if (quality) dest.searchParams.set("q", quality);
    link.href = dest.href;
  }
  const current = links[inSpire ? 2 : inNaxx ? 1 : 0];
  current.setAttribute("aria-current", "page");
  current.onclick = e => { e.preventDefault(); switcher.close(); };
  switcher.querySelector("button")!.onclick = () => switcher.close();
  switcher.onclick = e => { if (e.target === switcher) switcher.close(); };
  const button = document.querySelector<HTMLAnchorElement>(".modeNav [data-testid=raid-mode]")!;
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-label", "Choose a raid");
  button.title = "Choose a raid";
  button.onclick = event => { event.preventDefault(); switcher.showModal(); };
  const guideButton = element("legacyButton");
  guideButton.setAttribute("disabled", "");
  guideButton.innerHTML = book + "Raid guide";
  guideButton.dataset.testid = "raid-guide";
  element("lobby").insertAdjacentHTML("afterbegin", `<div class="raidSparks" aria-hidden="true">${
    Array.from({length: 24}, (_, i) => `<i style="left:${(i * 43) % 100}%;animation-delay:-${i * 1.77}s;animation-duration:${6 + i % 8}s"></i>`).join("")
  }</div>`);
  element("wave").innerHTML = `<button type="button" id="raidStatus" aria-label="Open raid guide">
    <i></i><span><b></b><small></small></span>${book}</button>`;
  element("hud").insertAdjacentHTML("beforeend", `
    <button id="raidPull" data-testid="raid-pull" type="button" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 2 3.5 5.5V11c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5.5Z"/>
        <path d="M12 6v11l-2.6-2V7.2Z" fill="currentColor" stroke="none"/>
        <path d="M6.5 10 12 7l5.5 3"/>
      </svg><span>Pull</span>
    </button>
    <div id="raidGate" hidden>
    <small></small><div><button type="button" id="raidLoot">Choose relic</button>
    <button type="button" id="raidQuench" data-testid="raid-quench" hidden></button>
    <button type="button" data-testid="raid-advance"></button></div></div>`);
  element("restart").insertAdjacentHTML("beforebegin", `<button type="button" id="raidRetry" data-testid="raid-retry" hidden></button>`);
  document.body.insertAdjacentHTML("beforeend", `<dialog id="raidGuide" aria-labelledby="raidGuideHeading">
    <header><div><small>Raid guide</small><h2 id="raidGuideHeading">${raidTitle}</h2></div>
      <span></span><button aria-label="Close raid guide">×</button></header>
    <nav aria-label="Chambers"></nav>
    <article aria-live="polite"></article>
    <footer>${inNaxx ? "Explore the wings in any order. Clear every boss in a wing and channel its seal for 2 s. Four seals open the Frostwyrm Lair. Press M for the live map." : (inSpire ? "Quench the seals in chambers 3, 6, 10 and 13." : "Douse the seven runes from Magmadar through Golemagg to reach Executus.") + " Stand still while channeling."}
      <br>Red stripes kill on impact. Move out or interrupt the cast. Bosses are immune to stuns.</footer>
  </dialog>`);
  const dialog = element("raidGuide") as HTMLDialogElement;
  const route = dialog.querySelector("nav")!;
  const article = dialog.querySelector("article")!;
  const counter = document.createElement("button");
  counter.id = "raidCounter";
  counter.hidden = true;
  counter.dataset.testid = "raid-counter";
  element("hud").append(counter);
  let action: RaidState["counter"];
  counter.onclick = () => {
    if (action) send({type: "raid_counter", kind: action.kind, effect: action.effect, target: action.target});
  };
  const map = document.createElement("section");
  let atlas: ReturnType<typeof naxxAtlas> | undefined;
  const toggle = document.createElement("button");
  if (!inSpire) {
    map.id = "raidMap";
    map.hidden = true;
    map.setAttribute("aria-label", "Boss locations");
    route.after(map);
    toggle.textContent = "Map";
    toggle.id = "raidMapToggle";
    toggle.setAttribute("aria-controls", "raidMap");
    toggle.setAttribute("aria-expanded", "false");
    dialog.querySelector("header span")!.after(toggle);
    toggle.onclick = () => {
      map.hidden = !map.hidden;
      article.hidden = !map.hidden;
      if (!map.hidden && atlas) atlas.choose(progress.dungeon?.choosing ? 0 : naxxWing(chapter+1));
      toggle.textContent = map.hidden ? "Map" : "Tactics";
      toggle.setAttribute("aria-expanded", String(!map.hidden));
      preview();
    };
  }
  const gate = element("raidGate");
  const pull = element("raidPull") as HTMLButtonElement;
  const pullLabel = pull.querySelector("span")!;
  let pullTarget = "";
  pull.onclick = () => {
    if (!pullTarget || pull.disabled) return;
    pull.disabled = true;
    send({type: "raid_pull", target: pullTarget});
  };
  const advance = gate.querySelector<HTMLButtonElement>("[data-testid=raid-advance]")!;
  const loot = element("raidLoot");
  const quench = element("raidQuench") as HTMLButtonElement;
  const retry = element("raidRetry");
  const status = element("raidStatus");
  const compass = document.createElement("div");
  compass.id = "raidCompass";
  compass.hidden = true;
  compass.setAttribute("aria-hidden", "true");
  if (inSpire) element("hud").append(compass);
  const swap = document.createElement("button");
  swap.className = "chooseRaid";
  swap.textContent = "Change raid";
  swap.onclick = () => { dialog.close(); switcher.showModal(); };
  dialog.querySelector("footer")!.append(swap);
  let chapter = 0;
  let guide: RaidChapter[] = [];
  let progress: RaidState;
  let signature = "";
  let match = "";
  let watching = false;
  let disposeModel: (() => void) | undefined;
  let subject = "";
  function preview(id = subject) {
    disposeModel?.();
    disposeModel = undefined;
    subject = id;
    const host = article.querySelector<HTMLElement>(".raidModel");
    if (!host) return;
    host.style.background = raidPortrait(id);
    if (dialog.open && match === "lobby" && map.hidden) {
      disposeModel = mountPreview(host, id);
    }
  }
  dialog.addEventListener("close", () => {
    disposeModel?.();
    disposeModel = undefined;
    if (!map.hidden && !inSpire) toggle.click();
  });

  // Live progress changes must not replace the reader's selection or focus.
  function refreshGuideProgress() {
    route.querySelectorAll("button").forEach((el, i) => {
      el.setAttribute("aria-pressed", String(i === chapter));
      el.classList.toggle("cleared", clearedRoom(progress, i+1));
      el.classList.toggle("current", i + 1 === progress.room && match === "running" && !progress.dungeon?.choosing);
    });
    if (atlas) atlas.refresh(chapter,progress);
    else map.querySelectorAll("button").forEach((el, i) => {
      el.setAttribute("aria-pressed", String(i === chapter));
      el.classList.toggle("cleared", i < progress.cleared);
    });
    swap.hidden = match !== "lobby" && !watching;
    const seals = progress.seals?.total ?? 0;
    const label = sealsUsed ? "seals" : "runes";
    const unit = inNaxx ? "encounters" : "bosses";
    dialog.querySelector("header span")!.textContent = match === "lobby"
      ? `${guide.length} ${unit} · ${seals} ${label}` : `${progress.cleared} / ${guide.length} ${unit}  ·  ${progress.seals?.count ?? 0} / ${seals} ${label}`;
  }

  function showChapter(index: number) {
    const room = guide[index];
    if (!room) return;
    chapter = index;
    if (inSpire) route.dataset.wing = spireWings[wingOf(index+1)].name;
    refreshGuideProgress();
    // Only the static, server-defined bestiary supplies the markup. No player strings.
    article.innerHTML = `
      ${inSpire ? `<figure><div style='background:${raidPortrait(room.id)}'></div></figure>` :
        `<div class="raidRoster"><figure><div class="raidModel"></div></figure>${formation(room)}</div>`}
      <div class="raidBrief">
        <small>${num(index + 1)} &nbsp;·&nbsp; ${room.name}${room.seal ? "  ·  " + room.seal + (sealsUsed ? " seal" : " rune") : ""}</small>
        <h3 tabindex="-1">${room.boss}</h3>
        <p>${room.hint}</p>
        <dl>${room.attacks.map(a => `<div class="${a.lethal ? "lethalStrike" : ""}">
          <dt>${a.name}${a.lethal ? `<em>Lethal · ${a.windup}s</em>` : ""}</dt>
          <dd>${a.hint.replace(/^Lethal! /, "")}</dd></div>`).join("")}</dl>
        <p class="raidPhase">${room.phaseHint}</p>
        <div class="raidGuards" role="group" aria-label="Enemy tactics">${room.guards.map(g =>
          `<button type="button" data-guard="${g.id}" aria-expanded="false" aria-controls="raidGuardInfo">
            <i aria-hidden="true" style='background:${raidPortrait(g.id)}'></i>${g.name}</button>`).join("")}</div>
        <section id="raidGuardInfo" aria-labelledby="raidGuardName" hidden>
          <i aria-hidden="true"></i>
          <div><h4 id="raidGuardName"></h4><button type="button">Back to boss</button></div>
          <p></p>
        </section>
      </div>`;
    preview(room.id);
    const guards = article.querySelectorAll<HTMLButtonElement>(".raidGuards button");
    const info = element("raidGuardInfo");
    function selectGuard(index: number) {
      guards.forEach((button, i) => button.setAttribute("aria-expanded", String(i === index)));
      const guard = room.guards[index];
      info.hidden = !guard;
      preview(guard?.id ?? room.id);
      if (!guard) return;
      info.querySelector("i")!.style.background = raidPortrait(guard.id);
      element("raidGuardName").textContent = guard.name;
      info.querySelector("p")!.textContent = guard.hint;
      info.scrollIntoView({block: "nearest"});
    }
    guards.forEach((button, i) => {
      button.onclick = () => selectGuard(button.getAttribute("aria-expanded") === "true" ? -1 : i);
    });
    info.querySelector("button")!.onclick = () => {
      selectGuard(-1);
      article.querySelector("h3")!.focus();
    };
  }
  guideButton.onclick = status.onclick = () => {
    if (!guide.length || dialog.open) return;
    stop();
    showChapter(progress.room - 1);
    dialog.showModal();
    preview();
    dialog.scrollTop = 0;
  };
  const roles = inNaxx ? naxxParty() : undefined;
  function showMap() {
    if (match !== "running" || !atlas || document.body.classList.contains("raid-cinematic-active")) return;
    if (!dialog.open) {
      if (document.querySelector("dialog[open]")) return;
      status.click();
    }
    if (map.hidden) toggle.click();
    else dialog.close();
  }
  const minimap = inNaxx ? naxxMinimap(showMap) : undefined;
  if (inNaxx) window.addEventListener("keydown",event=>{
    if (event.code !== "KeyM" || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        event.defaultPrevented || (event.target as Element)?.closest?.("input,textarea,select,[contenteditable]")) return;
    showMap();
  });
  dialog.querySelector<HTMLButtonElement>("header button[aria-label]")!.onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  route.onclick = event => {
    const node = (event.target as Element).closest("button");
    if (node) {
      showChapter(Number(node.dataset.index));
      if (!inSpire && !map.hidden) toggle.click();
    }
  };
  map.onclick = route.onclick;
  advance.onclick = () => send({type: "raid_advance"});
  quench.onclick = () => {
    stop();
    send({type: "raid_quench", room: progress.room});
  };
  loot.onclick = () => element("legacyRelicToggle").click();
  retry.onclick = () => send({type: "raid_retry"});

  function update(raid: RaidState, chapters: RaidChapter[] | undefined, state: string, spectator: boolean, dead: boolean,
                  view: NaxxView, yaw: number) {
    if (chapters && !guide.length) {
      guide = chapters;
      guideButton.removeAttribute("disabled");
      for (const room of guide) for (const a of room.attacks) names[a.id] = a.name;
      route.innerHTML = guide.map((room, i) =>
        `<button data-index="${i}" aria-label="${room.boss}" title="${room.name} · ${room.boss}">
          <i style='background:${raidPortrait(room.id)}'></i><b>${num(i + 1)}</b></button>`).join("");
      if (!inNaxx && !inSpire) map.innerHTML = guide.map((room, i) => {
        const [x, y] = locations[i];
        return `<button title="${room.boss}" aria-label="${room.boss}" data-index="${i}"
          style="left:${x / 10.02}%;top:${y / 6.68}%">${i + 1}</button>`;
      }).join("");
    }
    if (inNaxx) {
      if (!atlas && guide.length && view.naxxFloors) atlas = naxxAtlas(map,guide,view.naxxFloors);
      if (state === "lobby") roles?.(view.players, view.you);
      const active = state === "running" ? view : undefined;
      minimap?.(active,yaw);
      atlas?.track(active,yaw);
    }
    // Targets can change within one pack without changing the guide.
    const order = state === "running" && !spectator && !dead ? raid.pull : undefined;
    pullTarget = order?.target ?? "";
    pull.hidden = !order;
    if (order) {
      pull.disabled = order.active;
      const label = order.active ? "Pulling…" : "Pull";
      const hint = order.active ? "Tanks approaching " + order.name : "Send tank bots to pull " + order.name;
      if (pullLabel.textContent !== label) pullLabel.textContent = label;
      if (pull.title !== hint) {
        pull.title = hint;
        pull.setAttribute("aria-label", hint);
      }
    }
    action = raid.counter;
    counter.hidden = !action || state !== "running" || spectator || dead;
    if (action) {
      counter.disabled = action.remaining > 0;
      const effect = names[action.effect];
      let label = action.label + " · " + action.name;
      if (action.kind === "dispel" && effect) label += " · " + effect;
      if (counter.disabled) label += " · " + action.remaining.toFixed(1) + "s";
      if (counter.textContent !== label) counter.textContent = label;
      const title = description(action.effect) || label;
      if (counter.title !== title) counter.title = title;
    }
    const tooltip = raid.stage === "boss" ? "Open raid guide" : raid.hint;
    if (status.title !== tooltip) status.title = tooltip;
    const seal = raid.seals;
    if (seal?.locked && !spectator && !dead) {
      const remaining = (seal.duration || 0) * (1 - (seal.progress || 0));
      const pos = view.players[view.you]?.position;
      const distance = inNaxx && pos && seal.x!=null && seal.z!=null ? Math.hypot(pos.x-seal.x,pos.z-seal.z) : 0;
      const label = seal.actor ? `Hold still · ${remaining.toFixed(1)}s` : distance > 5
        ? `Reach the ${seal.name} seal · ${Math.ceil(distance)} m`
        : sealsUsed ? `Quench ${seal.name} seal` : `Douse ${seal.name} rune`;
      if (quench.textContent !== label) quench.textContent = label;
      quench.disabled = !!seal.actor || distance > 5;
      quench.style.setProperty("--quenched", (seal.progress || 0) * 100 + "%");
    }
    const key = [state, raid.room, raid.stage, raid.pack, raid.objective, spectator, dead, seal?.count, seal?.actor,
                 raid.dungeon?.choosing, raid.dungeon?.seals, raid.dungeon?.defeated].join("/");
    if (key === signature) return;
    signature = key;
    // The local picker is usable while the first socket snapshot is in flight.
    if (match && match !== state) { dialog.close(); switcher.close(); }
    match = state;
    watching = spectator;
    progress = raid;
    if (dialog.open) refreshGuideProgress();
    status.classList.toggle("atrium",!!raid.dungeon?.choosing);
    status.querySelector("i")!.style.background = raid.dungeon?.choosing ? "" : raidPortrait(raid.bossId);
    status.querySelector("b")!.textContent = raid.dungeon?.choosing ? "Central Atrium" : `${num(raid.room)} · ${raid.roomName}`;
    status.querySelector("small")!.textContent = raid.objective;
    gate.hidden = state !== "running" || raid.stage !== "gate";
    if (!gate.hidden) {
      advance.hidden = spectator || dead || !!seal?.locked || (inNaxx && !seal?.name);
      quench.hidden = spectator || dead || !seal?.locked;
      gate.querySelector("small")!.textContent = seal?.locked
        ? `${raid.bossName} defeated · ${sealsUsed ? "Seal" : "Rune"} ${seal.count + 1} of ${seal.total}`
        : seal?.name ? `${seal.name} ${sealsUsed ? "seal quenched" : "rune doused"} · ${seal.count} / ${seal.total}`
        : inNaxx ? `${raid.bossName} defeated · Keep exploring`
        : raid.bossName + (raid.bossId === "mc_12018" ? " surrendered" : " defeated") + (spectator ? "" : "  ·  +1 level");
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
  function description(id: string) {
    return moltenEffects[id] ?? guide[progress?.room - 1]?.attacks.find(a => a.id === id)?.hint
      ?? guide[progress?.room - 1]?.phaseHint;
  }
  return { update, navigate, description };
}
