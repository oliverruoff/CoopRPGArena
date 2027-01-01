import { installBuildEditor, type BuildState } from "./pvp-mode";

export function installRaidBuild(send: (message: Record<string, unknown>) => void) {
  const panel = document.getElementById("prepare")!;
  const lobby = document.getElementById("lobby")!;
  const editor = installBuildEditor(lobby, send);
  const title = document.getElementById("stepTitle")!;
  const hint = document.getElementById("stepHint")!;
  const status = document.getElementById("raidBuildHint")!;
  const ready = document.querySelector<HTMLButtonElement>("#ready")!;
  const stats = document.querySelector<HTMLButtonElement>("#lobbyStatsToggle")!;
  const steps = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-step]"));
  document.getElementById("raidStats")!.onclick = () => stats.click();
  let state: BuildState;
  let classId = "";
  let browsing = false;
  let lastHeader = "";

  function render(next: BuildState) {
    state = next;
    const me = state.players[state.you];
    if (me?.classId !== classId) {
      browsing = false;
      classId = me?.classId;
      lobby.dataset.pvpTab = "spells";
      document.getElementById("pvpChoices")!.scrollTop = 0;
    }
    editor(state);
    if (!me || state.matchState !== "lobby") return;
    const spells = me.abilities.length;
    const statsLeft = state.buildPoints - state.maxSpells - (me.build.length - spells);
    const complete = spells === state.maxSpells && statsLeft === 0;
    const step = !classId || browsing ? 1 : complete ? 3 : 2;
    const header = JSON.stringify([classId, step, me.ready, me.spectator, spells, statsLeft]);
    if (header === lastHeader) return;
    lastHeader = header;
    panel.dataset.current = String(step);
    // On compact screens the build editor takes over the hero stage.
    const armor = document.getElementById("armorShortcut")!;
    const host = lobby.querySelector(step === 1 ? ".stageHint" : "#raidBuild .pvpBuildTop")!;
    if (armor.parentElement !== host) host.append(armor);
    stats.disabled = !classId || me.spectator;
    ready.disabled = !complete || me.spectator;
    ready.textContent = me.ready ? "Cancel ready" : "Ready for battle";
    title.textContent = me.spectator ? "Watching the party" : "Choose your class";
    hint.textContent = me.spectator ? "Join the party to choose your hero." :
      classId ? "Changing class resets your current build." : "Use a saved build or create a new one.";
    panel.querySelector(".pvpBuildTop h2")!.textContent = classId ? state.classes[classId].name : "";
    status.textContent = me.ready ? "Waiting for party…" : complete ? "Build complete" :
      statsLeft < 0 ? "Refund extra attributes to fit six spells." :
      `${state.maxSpells - spells} spells · ${statsLeft} attributes left`;
    for (const [i, button] of steps.entries()) {
      button.disabled = me.spectator || me.ready || (i > 0 && !classId) || (i === 2 && !complete);
      button.classList.toggle("done", i + 1 < step);
      if (step === i + 1) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
  }
  function resume() {
    browsing = false;
    if (state) render(state);
  }
  steps[0].onclick = () => { browsing = true; render(state); };
  steps[1].onclick = resume;
  steps[2].onclick = () => { resume(); ready.focus(); };
  return {render, resume};
}
