import "./damage-meter.css";

type Member = {
  name: string;
  classId: string | null;
  spectator?: boolean;
  waveDamage?: number;
  damageDealt?: number;
};

const thousands = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function createDamageMeter(hud: HTMLElement, classes: Record<string, { color: string }>, raid = false) {
  const meter = document.createElement("aside");
  meter.id = "damageMeter";
  meter.hidden = true;
  meter.setAttribute("aria-label", "Damage dealt");
  meter.innerHTML = `
    <header>
      <button type="button" aria-controls="damageRows">Current Wave</button>
      <button type="button" aria-controls="damageRows">All</button>
      <button type="button" aria-controls="damageRows" aria-label="Toggle damage meter" title="Damage dealt">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M2 10h4v8H2zm6-8h4v16H8zm6 5h4v11h-4z"/>
        </svg>
      </button>
    </header>
    <div id="damageRows"></div>`;
  hud.append(meter);
  const [wave, all, toggle] = meter.querySelectorAll("button");
  if (raid) wave.textContent = "This room";
  const rows = meter.querySelector<HTMLElement>("#damageRows")!;
  let members: Member[] = [];
  let touch: boolean | undefined;
  let expanded = false;
  let total = false;

  function draw() {
    if (!expanded) return;
    const value = (p: Member) => (total ? p.damageDealt : p.waveDamage) ?? 0;
    const ranked = members.filter(p => p.classId && !p.spectator).sort((a,b) => value(b) - value(a));
    const max = ranked.length ? value(ranked[0]) || 1 : 1;
    while (rows.childElementCount > ranked.length) rows.lastElementChild!.remove();
    ranked.forEach((p, index) => {
      let row = rows.children[index] as HTMLElement;
      if (!row) {
        row = document.createElement("div");
        row.innerHTML = "<span></span><b></b>";
        rows.append(row);
      }
      const amount = value(p);
      const key = JSON.stringify([p.name, p.classId, amount, max]);
      if (row.dataset.key === key) return;
      row.dataset.key = key;
      row.style.setProperty("--fill", String(amount / max));
      row.style.setProperty("--class", classes[p.classId!]?.color || "#aaa");
      row.firstElementChild!.textContent = p.name;
      row.lastElementChild!.textContent = thousands.format(amount / 1000) + "k";
      row.title = p.name + " · " + amount.toLocaleString("de-DE");
    });
  }

  function select(showAll: boolean) {
    total = showAll;
    wave.setAttribute("aria-pressed", String(!total));
    all.setAttribute("aria-pressed", String(total));
    draw();
  }
  function expand(open: boolean) {
    expanded = open;
    wave.hidden = all.hidden = rows.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    draw();
  }
  toggle.onclick = () => expand(!expanded);
  wave.onclick = () => select(false);
  all.onclick = () => select(true);

  return (players: Record<string, Member>, mobile: boolean, running: boolean) => {
    if (!running) {
      meter.hidden = true;
      return;
    }
    members = Object.values(players);
    if (touch !== mobile || meter.hidden) {
      touch = mobile;
      meter.classList.toggle("touch", mobile);
      if (meter.hidden) select(false);
      meter.hidden = false;
      expand(!mobile);
    } else draw();
  };
}
