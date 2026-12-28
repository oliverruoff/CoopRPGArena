type PartyMember = { id: string; classId: string | null };

// Party snapshots replace the frame nodes. Keep the existing meter elements
// alive so the render loop can continue updating them without duplicating UI.
export function mountPartyHud(party: HTMLElement, bars: HTMLElement, players: PartyMember[], you: string) {
  const members = new Map(players.map((player) => [player.id, player]));
  for (const frame of party.querySelectorAll<HTMLElement>(".partyFrame")) {
    const player = members.get(frame.dataset.id || "");
    if (!player) continue;
    if (player.classId) {
      // The lobby and PvP already define positions on the same portrait atlas.
      frame.dataset.portrait = player.classId;
      const portrait = document.querySelector<HTMLElement>(`#lobby [data-class="${CSS.escape(player.classId)}"]`);
      if (portrait) frame.style.setProperty("--portrait", getComputedStyle(portrait).getPropertyValue("--portrait"));
    }
    if (player.id === you) frame.classList.add("self");
  }
  // Spectators have no frame but still need the meter nodes when they rejoin.
  (party.querySelector(".self") || party.parentElement!).append(bars);

  const dock = document.getElementById("action")!;
  const cast = document.getElementById("cast")!;
  if (cast.parentElement !== dock) {
    // Keep the relic button outside of the frame's ally-targeting handler.
    const relic = document.getElementById("legacyRelicToggle");
    if (relic) party.parentElement!.append(relic);
    // Anchor to the actual edge even when a large build wraps to two rows.
    dock.append(cast);
    const buttons = dock.querySelectorAll<HTMLElement>("[data-slot]");
    dock.style.setProperty("--slots", String(buttons.length));
    buttons.forEach((button, index) => button.style.setProperty("--slot", String(index)));
  }
}
