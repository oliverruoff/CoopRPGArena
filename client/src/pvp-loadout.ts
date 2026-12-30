import { arenaKeys, slotShortcuts } from "./action-keys";
import { abilityValues, formAbilityStats, hotbarStrip, updateHotbarValues } from "./ability-values";
import { installSavedBuilds } from "./pvp-builds";
import { sigil } from "./spell-icons";
import type { PvpState } from "./pvp-mode";

type Gesture = {
  pointer: number; spell: string; x: number; y: number;
  source: HTMLButtonElement; ghost?: HTMLElement;
};

export function installLoadout(lobby: HTMLElement, send: (message: Record<string, unknown>) => void) {
  const savedBuilds = installSavedBuilds(lobby, send);
  const panel = lobby.querySelector<HTMLElement>(".pvpLoadout")!;
  const bar = lobby.querySelector<HTMLElement>("#pvpSlots")!;
  const hint = lobby.querySelector<HTMLElement>("#pvpSlotHint")!;
  const buttons = arenaKeys.slice(1).map((key, index) => {
    const button = document.createElement("button");
    const slot = index + 1;
    button.dataset.testid = "pvp-slot-" + key;
    button.dataset.pvpSlot = String(slot);
    button.innerHTML = `<kbd>${slotShortcuts(slot, key).join("·")}</kbd>
      ${hotbarStrip}`;
    bar.append(button);
    return button;
  });
  let gesture: Gesture | undefined;
  let selected = "";
  let spells: PvpState["abilities"] = {};
  let previewKey = "";
  let suppressClick: HTMLButtonElement | undefined;

  function select(spell = "") {
    selected = spell;
    for (const b of buttons) {
      b.setAttribute("aria-pressed", String(b.dataset.pvpSpell === spell));
      b.disabled = !spell && !b.dataset.pvpSpell;
    }
    hint.textContent = spell
      ? `${spells[spell].name} · Pick a slot`
      : "Drag an icon or tap two slots.";
  }
  function place(spell: string, button: HTMLButtonElement) {
    if (button.dataset.pvpSpell !== spell) {
      send({type: "set_ability_slot", abilityId: spell, slot: Number(button.dataset.pvpSlot)});
    }
    cancel();
  }
  function cancel() {
    gesture?.ghost?.remove();
    gesture = undefined;
    for (const b of buttons) b.classList.remove("dropTarget");
    select();
  }
  function slotAt(e: PointerEvent) {
    return document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>("[data-pvp-slot]");
  }

  // Capture on the source button so a tap still activates it. On touchscreens
  // the card text remains scrollable and its icon is the drag handle.
  lobby.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = undefined;
    const target = e.target as HTMLElement;
    const source = target.closest<HTMLButtonElement>("button[data-pvp-spell]");
    const spell = source?.dataset.pvpSpell;
    if (!source || !spell) return;
    if (e.pointerType === "touch" && !source.dataset.pvpSlot && !target.closest(".spellMini")) return;
    gesture = {pointer: e.pointerId, spell, x: e.clientX, y: e.clientY, source};
    source.setPointerCapture(e.pointerId);
  });
  lobby.addEventListener("pointermove", e => {
    if (gesture?.pointer !== e.pointerId) return;
    if (!gesture.ghost) {
      if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) < 7) return;
      select(gesture.spell);
      const ghost = document.createElement("i");
      ghost.className = "pvpSpellDrag";
      ghost.style.backgroundImage = sigil(gesture.spell);
      gesture.ghost = document.body.appendChild(ghost);
    }
    gesture.ghost.style.transform = `translate(${e.clientX-22}px, ${e.clientY-45}px)`;
    const target = slotAt(e);
    for (const b of buttons) b.classList.toggle("dropTarget", b === target);
  });
  lobby.addEventListener("pointerup", e => {
    if (gesture?.pointer !== e.pointerId) return;
    if (!gesture.ghost) { gesture = undefined; return; }
    suppressClick = gesture.source;
    const target = slotAt(e);
    if (target) place(gesture.spell, target);
    else cancel();
  });
  lobby.addEventListener("lostpointercapture", e => {
    if (gesture?.pointer === e.pointerId) cancel();
  });
  lobby.addEventListener("click", e => {
    const button = (e.target as HTMLElement).closest("button");
    if (button && button === suppressClick && e.detail > 0) {
      // The synthetic click after dropping a card must not refund the spell.
      suppressClick = undefined;
      e.stopImmediatePropagation();
    } else if (button?.dataset.pvpSlot) {
      if (selected) place(selected, button);
      else select(button.dataset.pvpSpell);
    } else if (selected) cancel();
  }, true);
  lobby.addEventListener("keydown", e => { if (e.key === "Escape") cancel(); });
  select();

  return (state: PvpState) => {
    savedBuilds(state);
    const me = state.players[state.you];
    if (state.matchState !== "lobby" || !me?.classId) {
      if (selected || gesture) cancel();
      if (!panel.hidden) panel.hidden = true;
      return;
    }
    if (panel.hidden) panel.hidden = false;
    spells = state.abilities;
    const hero = state.classes[me.classId];
    const key = JSON.stringify([me.classId, me.abilitySlots, me.stats, hero.damageMultipliers, hero.arenaDamageMultiplier]);
    if (previewKey === key) return;
    previewKey = key;
    const slots = Object.entries(me.abilitySlots);
    if (selected && !me.abilitySlots[selected]) cancel();
    buttons.forEach((b, i) => {
      const id = slots.find(([, slot]) => slot === i + 1)?.[0];
      const ability = spells[id ?? ""];
      updateHotbarValues(b, ability && abilityValues(ability, formAbilityStats(ability, me.stats, spells), hero));
      if (b.dataset.pvpSpell === id && b.title) return;
      if (id) b.dataset.pvpSpell = id;
      else delete b.dataset.pvpSpell;
      b.style.backgroundImage = id ? sigil(id) : "";
      b.title = `${b.querySelector("kbd")!.textContent} · ${id ? spells[id].name : "Empty"}`;
      b.setAttribute("aria-label", b.title);
      b.setAttribute("aria-pressed", String(id === selected));
      b.disabled = !selected && !id;
    });
  };
}
