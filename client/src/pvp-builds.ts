import { arenaKeys } from "./action-keys";
import { sigil } from "./spell-icons";
import type { BuildState } from "./pvp-mode";
import { readPresets, writePresets, type Preset } from "./profile-data";
import "./pvp-builds.css";

export function availableAttribute(state: BuildState, classId: string, id: string) {
  const stat = state.attributes[id];
  return Object.hasOwn(state.attributes, id) && !(classId === "rogue" && stat.stat === "maxResource") &&
    (stat.mode !== "mult" || !!state.classes[classId].baseStats[stat.stat]);
}

// Keep outdated builds visible for deletion, but never offer to load them.
function available({build, abilitySlots}: Preset, state: BuildState, classId: string) {
  const slots = Object.values(abilitySlots);
  const spells = build.filter(c => c.startsWith("spell:")).map(c => c.slice(6));
  return build.length > 0 && build.length <= state.buildPoints &&
    spells.length <= state.maxSpells && new Set(spells).size === spells.length &&
    slots.length === spells.length && new Set(slots).size === slots.length &&
    slots.every(n => Number.isInteger(n) && n > 0 && n < arenaKeys.length) &&
    spells.every(id => state.abilities[id]?.classId === classId && !state.abilities[id].formSkill && Object.hasOwn(abilitySlots, id)) &&
    build.every(c => c.startsWith("spell:") || (c.startsWith("stat:") && availableAttribute(state, classId, c.slice(5))));
}

export function installSavedBuilds(lobby: HTMLElement, send: (msg: Record<string, unknown>) => void) {
  const trigger = lobby.querySelector<HTMLButtonElement>("#pvpBuilds")!;
  const panel = document.createElement("dialog");
  panel.id = "pvpBuildPicker";
  panel.setAttribute("aria-labelledby", "pvpBuildTitle");
  panel.innerHTML = `
    <header><h2 id="pvpBuildTitle"></h2><button aria-label="Close saved builds">×</button></header>
    <p></p>
    <form>
      <input maxlength="32" autocomplete="off" placeholder="Build name" aria-label="Build name" data-testid="pvp-build-name">
      <button data-testid="pvp-save-build">Save</button>
    </form>
    <p role="status"></p>
    <div class="pvpSavedList"></div>`;
  lobby.querySelector(".pvpBuild")!.append(panel);
  const form = panel.querySelector("form")!;
  const input = form.querySelector("input")!;
  const save = form.querySelector("button")!;
  const list = panel.querySelector<HTMLElement>(".pvpSavedList")!;
  const status = panel.querySelector<HTMLElement>("[role=status]")!;
  panel.querySelector<HTMLButtonElement>("header button")!.onclick = () => panel.close();
  let state: BuildState;
  let classId = "";

  function write(presets: Preset[], message: string) {
    if (state.legacy?.tag && presets.length > 100) {
      status.textContent = "This class has 100 builds. Replace or delete a build first.";
      return;
    }
    try {
      writePresets(classId, presets, send);
    } catch {
      status.textContent = "Could not save changes. Check browser storage.";
      return;
    }
    input.value = "";
    refresh();
    status.textContent = message;
  }

  function refresh() {
    const presets = readPresets(classId);
    panel.querySelector("p")!.textContent = state.legacy?.tag
      ? "Your profile saves spells, attributes and hotkeys across devices."
      : "Builds stay in this browser. Create a profile under Token to take them with you.";
    list.replaceChildren();
    status.textContent = presets.length ? "" : "No saved builds for this class yet.";
    for (const preset of presets) {
      const row = document.createElement("div");
      row.innerHTML = `<button data-testid="pvp-load-build">
        <b></b><span>Load</span><span class="pvpSavedKeys"></span><small></small>
      </button><button data-testid="pvp-delete-build">×</button>`;
      const [load, remove] = row.querySelectorAll("button");
      const { name, abilitySlots } = preset;
      // Refund retired speed ranks in both browser and profile presets. Keep
      // the original saved build until the player chooses to replace it.
      const build = preset.build.filter(choice => choice !== "stat:move_speed")
        .map(choice => choice === "stat:resistance" ? "stat:armor" : choice);
      load.setAttribute("aria-label", "Load " + name);
      load.querySelector("b")!.textContent = name;
      const summary = load.querySelector("small")!;
      if (available({ ...preset, build }, state, classId)) {
        const keys = load.querySelector(".pvpSavedKeys")!;
        for (const [id, slot] of Object.entries(abilitySlots).sort((a, b) => a[1] - b[1])) {
          const icon = document.createElement("kbd");
          icon.style.backgroundImage = sigil(id);
          icon.title = state.abilities[id].name;
          icon.textContent = arenaKeys[slot].toUpperCase();
          keys.append(icon);
        }
        const stats = build.filter(c => c.startsWith("stat:")).map(c => state.attributes[c.slice(5)].name);
        const ranks = [...new Set(stats)].map(stat => {
          const count = stats.filter(s => s === stat).length;
          return count > 1 ? stat + " ×" + count : stat;
        });
        if (build.length < preset.build.length) ranks.push("Speed points refunded");
        summary.textContent = [`${build.length}/${state.buildPoints}`, ...ranks].join(" · ");
        load.onclick = () => {
          send({type: "load_build", classId, build, abilitySlots});
          panel.close();
        };
      } else {
        load.disabled = true;
        summary.textContent = "This build is no longer available.";
      }
      remove.setAttribute("aria-label", "Delete " + name);
      remove.onclick = () => {
        if (window.confirm(`Delete “${name}”?`)) write(presets.filter(p => p !== preset), "Build deleted.");
      };
      list.append(row);
    }
    updateSave();
  }

  function updateSave() {
    const empty = !state.players[state.you].build.length;
    input.disabled = empty;
    input.placeholder = empty ? "Pick talents to save" : "Build name";
    save.disabled = empty || !input.value.trim();
  }
  input.oninput = updateSave;
  form.onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    const {build, abilitySlots} = state.players[state.you];
    if (!name || !build.length) return;
    const presets = readPresets(classId);
    const others = presets.filter(p => p.name.toLowerCase() !== name.toLowerCase());
    if (others.length !== presets.length && !window.confirm(`Replace “${name}” with your current build?`)) return;
    write([{name, build, abilitySlots}, ...others], `Saved “${name}”.`);
  };
  trigger.onclick = () => {
    panel.querySelector("h2")!.textContent = state.classes[classId].name + " builds";
    input.value = "";
    refresh();
    panel.showModal();
  };
  window.addEventListener("storage", event => {
    if (panel.open && !state.legacy?.tag && (event.key?.endsWith("-" + classId) || event.key === null)) refresh();
  });
  return (view: BuildState) => {
    const profileChanged = state?.legacy?.tag !== view.legacy?.tag;
    const errorChanged = state?.legacy?.error !== view.legacy?.error;
    state = view;
    const me = view.players[view.you];
    const disabled = view.matchState !== "lobby" || !me?.classId || me.spectator;
    if (trigger.disabled !== disabled) trigger.disabled = disabled;
    if (panel.open && (trigger.disabled || me.classId !== classId || profileChanged)) panel.close();
    if (panel.open && errorChanged && state.legacy?.tag && state.legacy.error) {
      refresh();
      status.textContent = state.legacy.error;
    }
    classId = me?.classId;
    if (panel.open && input.disabled !== !me.build.length) updateSave();
  };
}
