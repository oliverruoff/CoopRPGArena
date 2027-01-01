import "./legacy.css";
import { announceArmor, armorJournal, armorShortcut, type ArmorHero, type ArmorHistory } from "./armor-journal";
import { isRaidMode } from "./raid-campaign";
import { browserData, guestArmor, rememberName, syncPreferences, useProfile, type ProfileData } from "./profile-data";

type Relic = { id: string; offer: string; name: string; label: string; color: string; tier: number };
export type LegacyState = {
  armor?: ArmorHistory;
  tag: string | null; error: string; waves: number; best: number; bosses: number; pvpWins: number;
  talents: string[]; points: number; runWaves: number; runPoints: number; runFeats: string[];
  equipped: Relic | null; offers: Relic[];
  feats?: string[]; classes?: string[]; collection?: string[]; thresholds?: number[];
  choices?: Record<string, { name: string; label: string }>; partySeats?: number;
};
type View = {
  classes: Record<string, unknown>;
  raid?: { cleared: number; total: number; stage: string };
  matchState: string; wave: { state: string; number: number }; you: string; legacy?: LegacyState;
  players: Record<string, ArmorHero & { name: string; pendingUpgrades: unknown[] }>;
};

const feats: Record<string, [string, string]> = {
  first: ["First light", "Clear your first wave"],
  party: ["Shield wall", "Clear a wave in a party of 3 or more"],
  boss: ["Giant killer", "Defeat a boss and clear its wave"],
  mender: ["Lifeline", "Restore 250 HP in one run"],
  slayer: ["Vanguard", "Land 25 killing blows in one run"],
  unbroken: ["Unbroken", "Clear a boss wave without dying this run"],
  collector: ["Curator", "Equip all five relics across your runs"],
  master: ["Eightfold", "Clear wave 3 with all eight classes"],
  depths: ["Into the depths", "Clear wave 15 in a single run"],
  century: ["Centurion", "Clear 100 waves across your runs"],
};

const glyphs: Record<string, string> = {
  book: "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20M5 8L9 9M15 9L19 8",
  heart: "M12 21L3 12Q-1 5 6 4Q10 3 12 8Q14 3 18 4Q25 5 21 12ZM6 12H10L12 10L14 14L16 12H18",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12",
  flow: "M12 2Q5 10 5 14A7 7 0 0 0 19 14Q19 10 12 2ZM8 14Q8 17 12 18",
  echo: "M4 10Q6 1 15 4Q25 8 19 17Q14 24 6 18M3 5L4 10L9 9M12 7V12L16 14",
  aegis: "M12 2L21 6Q21 17 12 22Q3 17 3 6ZM12 6V17M8 10H16",
  fang: "M3 21L8 16M5 13L11 19M7 15L17 4L22 2L20 7L9 17",
  prism: "M12 2L21 10L12 22L3 10ZM3 10H21M12 2L9 10L12 22L15 10Z",
  dial: "M12 2V5M12 19V22M2 12H5M19 12H22M6 6L4 4M18 18L20 20M6 18L4 20M18 6L20 4M7 12A5 5 0 1 0 17 12A5 5 0 1 0 7 12",
  quill: "M3 21L16 8M6 18Q4 5 21 3L19 10L14 12H18Q15 19 6 18Z",
  award: "M7 3H17V9Q17 15 12 15Q7 15 7 9ZM7 5H3Q3 12 8 12M17 5H21Q21 12 16 12M12 15V20M8 21H16",
};

function icon(id: string) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[id]}"/></svg>`;
}

const storage = "cooprpg.journal.v1";
let send: (msg: Record<string, unknown>) => void;
let arena = false;
let key = "";
let candidate = "";
let pendingCreation = "";
let tab = "mastery";
let showcase: ReturnType<typeof armorJournal> | undefined;
let updateArmorButton: ReturnType<typeof armorShortcut>;
let lastView: View | undefined;
let lastSignature = "";
let seenOffer = "";
let lootOpen = false;
let confirmLogout = false;
let signingOut = false;
let storageError = false;
let tabOnly = false;
const node = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// Generate the secret locally. The server only acknowledges its public tag.
// Keep bearer keys out of URLs, markup, debug snapshots and party data.
function newKey() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(28)), byte => byte.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8);
}

function remember(value: string) {
  const previous = key;
  key = value;
  try {
    const stored = localStorage.getItem(storage);
    tabOnly = Boolean(stored && value && value !== stored);
    if (tabOnly) {
      // Another tab may already be using the remembered profile. Preserve its key.
      sessionStorage.setItem(storage, value);
    } else {
      sessionStorage.removeItem(storage);
      if (value) localStorage.setItem(storage, value);
      else if (stored === previous) localStorage.removeItem(storage);
    }
    storageError = false;
  } catch {
    storageError = true;
  }
}

function authenticate(value: string, create = false) {
  candidate = value;
  if (create && lastView) send({ type: "create_profile", key: value, preferences: browserData(lastView.classes) });
  else send({ type: "load_profile", key: value });
}

export function resumeLegacy() {
  try {
    key ||= sessionStorage.getItem(storage) || localStorage.getItem(storage) || "";
  } catch {
    storageError = true;
  }
  const guest = guestArmor();
  if (pendingCreation || key) authenticate(pendingCreation || key);
  else send(guest);
  return Boolean(pendingCreation || key);
}

export function updatePlayerName(value: string) {
  const name = value.trim().slice(0, 18);
  if (!tabOnly) rememberName(name);
  if (name) send({ type: "set_name", name });
}

// The server sends these private fields only on login or reconnect. Process
// them before the renderer coalesces multiple snapshots into the next paint.
export function receiveProfile(view: View, data: ProfileData | null | undefined) {
  const j = view.legacy;
  if (!j || !view.players[view.you]) return;
  if (j.tag && data !== undefined) {
    const verified = [pendingCreation, candidate].find(k => k.startsWith(j.tag + "-"));
    const migrate = key === verified && !j.error;
    if (verified) remember(verified);
    candidate = pendingCreation = "";
    if (!tabOnly) rememberName(view.players[view.you].name);
    // For an older journal, only import private builds from the browser that
    // already remembered the key. A manual restore must not import a guest's library.
    useProfile(data ?? (migrate ? browserData(view.classes) : { builds: {}, settings: {} }));
    if (!data && !j.error) syncPreferences(send);
  } else if (!j.tag && signingOut && view.matchState === "lobby" && !j.error) {
    if (!tabOnly) rememberName("");
    remember("");
    useProfile(null);
    send(guestArmor());
    signingOut = confirmLogout = false;
  } else if (!j.tag && j.error) {
    // A reconnect may have lost its seat and failed to sign back in.
    useProfile(null);
  }
}

export function openProfile() {
  openJournal("profile");
}

function openJournal(section: "mastery" | "profile" | "armor") {
  if (!lastView?.legacy) return;
  tab = lastView.legacy.error ? "profile" : section;
  confirmLogout = false;
  const dialog = node<HTMLDialogElement>("legacyDialog");
  const profileOnly = lastView.matchState !== "lobby";
  node("legacyTitle").textContent = profileOnly ? "Player profile" : "Hero journal";
  dialog.querySelector("nav")!.hidden = profileOnly;
  drawJournal(lastView.legacy);
  dialog.showModal();
  dialog.scrollTop = 0;
}

export function installLegacy(dispatch: typeof send, pvp = false) {
  send = dispatch;
  arena = pvp;
  document.body.insertAdjacentHTML("beforeend", `
    <dialog id="legacyDialog" aria-labelledby="legacyTitle">
      <header>
        <div id="legacyRank"></div>
        <div><small id="legacyStatus"></small><h2 id="legacyTitle">Hero journal</h2></div>
        <button data-close aria-label="Close journal">×</button>
      </header>
      <div id="legacyProgress"></div>
      <nav aria-label="Journal sections">
        ${arena || isRaidMode ? "" : `<button data-page="mastery">Mastery</button>
        <button data-page="feats">Feats</button>`}
        <button data-page="armor" data-testid="journal-armor">Armor</button>
        <button data-page="profile">Profile</button>
      </nav>
      <p role="status" id="legacyNotice" hidden></p>
      <div id="legacyBody"></div>
    </dialog>`);
  const dialog = node<HTMLDialogElement>("legacyDialog");
  if (!arena && !isRaidMode) node("legacyButton").onclick = () => openJournal("mastery");
  updateArmorButton = armorShortcut(document.querySelector(arena ? ".pvpBuildTop" : ".stageHint")!, () => openJournal("armor"));
  const token = node("profileButton");
  if (token) {
    if (arena || isRaidMode) token.textContent = "Journal";
    token.onclick = openProfile;
  }
  dialog.addEventListener("close", () => {
    showcase?.dispose();
    showcase = undefined;
    node("legacyBody").replaceChildren();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key === "Enter" && (event.target as HTMLElement).id === "legacyImport") {
      event.preventDefault();
      dialog.querySelector<HTMLButtonElement>("[data-restore]")?.click();
    }
  });
  dialog.addEventListener("click", event => {
    const button = (event.target as Element).closest("button");
    const j = lastView?.legacy;
    if (!j || !button) return;
    const action = button.dataset;
    if ("close" in action) return dialog.close();
    if (action.talent) return send({ type: "toggle_talent", talent: action.talent });
    if (action.page) {
      tab = action.page;
      confirmLogout = false;
      drawJournal(j);
    }
    if ("create" in action) {
      tab = "profile";
      // Reusing the pending key also makes a double tap idempotent.
      pendingCreation ||= newKey();
      authenticate(pendingCreation, true);
    }
    if ("retry" in action) authenticate(key);
    if ("restore" in action) authenticate(node<HTMLInputElement>("legacyImport").value.trim().toLowerCase());
    if ("reveal" in action) {
      const field = node<HTMLInputElement>("legacySecret");
      field.type = field.type === "password" ? "text" : "password";
      field.value = field.type === "text" ? key : "";
      button.textContent = field.type === "text" ? "Hide token" : "Show token";
      if (field.type === "text") field.select();
    }
    if ("copy" in action) {
      const manualCopy = () => {
        const field = node<HTMLInputElement>("legacySecret");
        if (!field) return;
        if (field.type !== "text") dialog.querySelector<HTMLButtonElement>("[data-reveal]")?.click();
        field.select();
        button.textContent = "Selected";
      };
      if (navigator.clipboard) navigator.clipboard.writeText(key).then(() => { button.textContent = "Copied"; }, manualCopy);
      else manualCopy();
    }
    if ("save" in action) send({ type: "save_profile" });
    if ("logout" in action) {
      if (confirmLogout) {
        signingOut = true;
        send({ type: "logout_profile" });
      }
      else {
        confirmLogout = true;
        drawJournal(j);
      }
    }
  });
  if (arena) return;
  node("ready").insertAdjacentHTML("beforebegin", '<button id="joinParty" data-testid="join-party" hidden>Join party</button>');
  node("joinParty").onclick = () => send({ type: "join_party" });
  node("restart").insertAdjacentHTML("beforebegin", '<div id="legacySummary" hidden></div>');
  if (isRaidMode) return;
  const level = node("level");
  level.insertAdjacentHTML("beforebegin", '<div id="legacyLevel"><button id="legacyRelicToggle" hidden></button></div>');
  node("legacyLevel").prepend(level);
  node("hud").insertAdjacentHTML("beforeend", '<aside id="legacyLoot" hidden aria-label="Relic chest"></aside>');
  node("legacyRelicToggle").onclick = () => {
    lootOpen = !lootOpen;
    node("legacyLoot").hidden = !lootOpen;
  };
  node("legacyLoot").onclick = event => {
    const action = (event.target as Element).closest("button")?.dataset;
    if (!action) return;
    if (action.offer) send({ type: "equip_relic", offer: action.offer });
    lootOpen = false;
    node("legacyLoot").hidden = true;
  };
}

function mastery(j: LegacyState) {
  const available = j.points - j.talents.length;
  const next = j.thresholds?.[j.points];
  const cards = Object.entries(j.choices ?? {}).map(([id, item]) => {
    const selected = j.talents.includes(id);
    return `<button data-talent="${id}" aria-pressed="${selected}" ${!selected && !available ? "disabled" : ""}>
      ${icon(id)}<span><b>${item.name}</b><small>${item.label}</small></span><i>${selected ? "✓" : "+"}</i>
    </button>`;
  }).join("");
  return `<div class="legacyHeading"><h3>Starting talents</h3><b>${available} available</b></div>
    <p>${next === 1 ? "Clear one wave for your first point." : next ? `Next point at ${next} wave clears.` : "All three points earned."} Reassign freely in the lobby. Co-op only.</p>
    <div class="legacyGrid">${cards}</div>
    ${!j.tag ? '<footer>Guest progress ends when you leave. <button data-page="profile">Save profile</button></footer>' : ""}`;
}

function achievements(j: LegacyState) {
  const earned = j.feats ?? [];
  const counts: Record<string, string> = {
    master: `${j.classes?.length ?? 0}/8`, collector: `${j.collection?.length ?? 0}/5`,
    century: `${j.waves}/100`, depths: `${j.best}/15`,
  };
  const cards = Object.entries(feats).map(([id, [name, hint]]) => {
    const unlocked = earned.includes(id);
    return `<article class="${unlocked ? "earned" : ""}">${icon("award")}<span><b>${name} ${unlocked ? "✓" : counts[id] ?? ""}</b><small>${hint}</small></span></article>`;
  }).join("");
  return `<div class="legacyHeading"><h3>Hall of feats</h3><b>${earned.length} / ${Object.keys(feats).length}</b></div>
    <p>${j.classes?.length ? "Wave 3 cleared as " + j.classes.join(", ") + "." : "Reach wave 3 and clear it to start your class collection."}</p>
    <div class="legacyGrid">${cards}</div>`;
}

function account(j: LegacyState) {
  const hasKey = j.tag && key.startsWith(j.tag + "-");
  const secret = hasKey ? `
    <p>Keep this token private. Anyone with it can access your profile. Use it in any mode on this server.</p>
    <div class="legacyField"><input id="legacySecret" aria-label="Profile token" type="password" placeholder="••••••••••••••••" readonly autocomplete="off" spellcheck="false"><button data-reveal>Show token</button><button data-copy>Copy</button></div>` : "";
  if (j.tag) return `
    <h3>Profile · ${j.tag}</h3>
    <p>Your profile updates automatically with your name, journal, builds, settings and PvP wins.${arena || isRaidMode ? "" : " Relics last one run."}</p>
    ${secret}
    ${storageError ? "<p>Browser storage unavailable. Copy your key now to return later.</p>" : tabOnly ? "<p>Only this tab remembers your key. Copy it before closing this tab.</p>" : ""}
    ${lastView?.matchState === "lobby" ? `<footer>${confirmLogout ? "Have you saved your token?" : "Playing on a shared device?"}
    <button data-logout>${confirmLogout ? "Confirm sign out" : "Sign out"}</button></footer>` : "<p>Return to the lobby to sign out or switch profiles.</p>"}
    ${j.error ? '<button data-save>Retry saving</button>' : ""}`;
  return `<div class="profileOptions">
    <section><h3>One token for all modes</h3>
    <p>Save your name, journal, PvP wins, builds, hotkeys and settings on this server. This browser will remember your token.</p>
    ${key ? '<p>This browser remembers another profile. A second key will only stay in this tab.</p><button data-retry>Retry sign in</button>' : ""}
    <button data-create>Create profile &amp; get token</button></section>
    <section><h3>Sign in with a token</h3>
    <p>Restoring replaces this guest session. Your existing recovery key works here.</p>
    <div class="legacyField"><input aria-label="Enter profile token" id="legacyImport" type="password" autocomplete="off" placeholder="Paste token" maxlength="64"><button data-restore>Restore</button></div>
    </section></div>`;
}

function drawJournal(j: LegacyState, hero = lastView?.players[lastView.you]) {
  const active = document.activeElement as HTMLElement | null;
  const focusedTalent = active?.dataset.talent;
  node("legacyRank").textContent = String(1 + Math.floor(j.waves / 5));
  node("legacyStatus").textContent = j.tag ? "Saved profile" : "Guest hero";
  node("legacyProgress").innerHTML = `
    <div>Rank ${1 + Math.floor(j.waves / 5)}<span>${5 - j.waves % 5} to rank up</span></div>
    <div>Waves <b>${j.waves}</b></div><div>Best <b>${j.best}</b></div>
    <div>${tab === "profile" ? "PvP wins" : "Bosses"} <b>${tab === "profile" ? j.pvpWins : j.bosses}</b></div>
    <progress max="5" value="${j.waves % 5}" aria-label="Rank progress"></progress>`;
  node("legacyDialog").querySelectorAll<HTMLButtonElement>("nav button").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.page === tab));
  });
  node("legacyNotice").hidden = !j.error;
  node("legacyNotice").textContent = j.error;
  node("legacyDialog").classList.toggle("showArmor", tab === "armor");
  if (tab === "armor" && j.armor && hero) {
    showcase ??= armorJournal(node("legacyBody"), send);
    showcase.update(j.armor, hero);
    return;
  }
  showcase?.dispose();
  showcase = undefined;
  node("legacyBody").innerHTML = tab === "mastery" ? mastery(j) : tab === "feats" ? achievements(j) : account(j);
  if (focusedTalent) node("legacyBody").querySelector<HTMLButtonElement>(`[data-talent="${focusedTalent}"]`)?.focus({ preventScroll: true });
}

function relic(item: Relic) {
  return `<span class="relicItem" style="--stone:${item.color}">${icon(item.id)}<span><b>${item.name} ${["", "I", "II", "III"][item.tier]}</b><small>${item.label}</small></span></span>`;
}

function drawLoot(view: View, j: LegacyState) {
  const me = view.players[view.you];
  const running = view.matchState === "running" && me && !me.spectator;
  const toggle = node("legacyRelicToggle");
  const panel = node("legacyLoot");
  const item = j.equipped;
  const offer = j.offers[0]?.offer ?? "";
  toggle.hidden = !running || (!item && !offer);
  if (toggle.hidden || me.pendingUpgrades.length) {
    panel.hidden = toggle.hidden = true;
    lootOpen = false;
    if (!running) seenOffer = "";
    return;
  }
  if (offer !== seenOffer || view.wave.state !== lastView?.wave.state) {
    lootOpen = Boolean(offer && view.wave.state === "break");
    seenOffer = offer;
  }
  toggle.innerHTML = offer ? `${icon("prism")} New relic` : `${icon(item!.id)} ${item!.name}`;
  toggle.toggleAttribute("data-new", Boolean(offer));
  toggle.style.color = offer ? "#ffda8b" : item!.color;
  panel.innerHTML = `<header><small>${offer ? "Choose one relic" : "Your relic"}</small><button aria-label="Close relics">×</button></header>
    ${j.offers.map(o => `<button data-offer="${o.offer}">${relic(o)}</button>`).join("")}
    ${item ? `<div class="legacyEquipped">${offer ? "<small>Equipped</small>" : ""}${relic(item)}</div>` : ""}
    <p>One slot · ${item && offer ? "Replaces current relic" : "Lasts this run"}</p>`;
  panel.hidden = !lootOpen;
}

export function renderLegacy(view: View) {
  const j = view.legacy;
  const me = view.players[view.you];
  if (!j || !me) return;
  const signature = JSON.stringify([j, view.matchState, view.wave.state, view.raid?.stage, me.pendingUpgrades.length, me.spectator, me.classId, me.combatRole]);
  if (signature === lastSignature) return;
  lastSignature = signature;
  if (view.matchState === "lobby" && lastView && lastView.matchState !== "lobby" && !j.tag && key) resumeLegacy();

  const dialog = node<HTMLDialogElement>("legacyDialog");
  if (lastView?.matchState !== view.matchState) dialog.close();
  const prior = lastView?.legacy;
  if (lastView?.matchState === "running" && view.matchState !== "lobby" && prior?.armor && j.armor
      && prior.tag === j.tag && me.classId && !me.spectator) announceArmor(me.classId, prior.armor, j.armor);
  if (view.matchState === "lobby") updateArmorButton(j.armor, me);
  // Party changes and combat updates must not erase a partially entered token.
  if (dialog.open && (tab !== "profile" || j.tag !== lastView?.legacy?.tag || j.error !== lastView?.legacy?.error)) {
    drawJournal(j, me);
  }
  for (const token of document.querySelectorAll<HTMLElement>("#profileButton, #settingsProfile")) {
    token.dataset.status = j.error ? "error" : j.tag ? "saved" : "guest";
    token.title = j.error || (j.tag ? "Manage saved profile" : "Get a token or sign in");
  }
  node("settingsProfileStatus").textContent = j.error ? "Check profile" : j.tag ? "Saved profile" : "Create or restore";
  if (arena) {
    lastView = view;
    return;
  }
  if (view.matchState === "lobby") {
    const join = node<HTMLButtonElement>("joinParty");
    join.hidden = !me.spectator;
    join.disabled = !j.partySeats;
    join.textContent = j.partySeats ? `Join party · ${j.partySeats} open seat${j.partySeats === 1 ? "" : "s"}` : "Party full · Spectating";
    if (!view.raid) {
      node("legacyButton").innerHTML = `${icon("book")} Journal${j.points > j.talents.length ? `<b>${j.points - j.talents.length}</b>` : j.error ? "<b>!</b>" : ""}`;
    }
  }
  if (!isRaidMode && !view.raid) drawLoot(view, j);
  const summary = node("legacySummary");
  summary.hidden = !["victory", "defeat"].includes(view.matchState);
  if (!summary.hidden && view.raid) {
    summary.textContent = view.raid.cleared + " / " + view.raid.total + " bosses defeated";
  } else if (!summary.hidden && me.spectator) {
    summary.textContent = "Waiting for the party to return to the lobby.";
  } else if (!summary.hidden) {
    const earned = j.runFeats.map(id => feats[id]?.[0]).filter(Boolean);
    summary.innerHTML = `<b>${j.runWaves} cleared · Best wave ${j.best}${j.runPoints ? ` · +${j.runPoints} mastery` : ""}</b>
      ${earned.length ? `<span>${earned.join(" · ")}</span>` : ""}
      <small>${j.error || (j.tag ? "Journal saved" : "Open Journal in the lobby to save your progress.")}</small>`;
  }
  lastView = view;
}
