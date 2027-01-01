import { sigil } from "./spell-icons";
import "./death-recap.css";

export type DamageHit = {
  sourceId: string;
  sourceName: string;
  abilityId: string;
  abilityName: string;
  school: string;
  amount: number;
  secondsAgo: number;
  killingBlow: boolean;
};

const damageNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const schoolIcons: Record<string, string> = {
  fire: "mage_fireball", frost: "mage_frostbolt", arcane: "mage_arcane_blast",
  holy: "paladin_holy_shock", shadow: "warlock_shadow_bolt", nature: "druid_rejuvenation",
  lightning: "shaman_lightning_bolt", poison: "warlock_corruption",
};

function damageRow(hit: DamageHit) {
  const row = document.createElement("li");
  row.dataset.testid = "recap-hit";
  row.dataset.abilityId = hit.abilityId;
  row.dataset.sourceId = hit.sourceId;
  row.dataset.killingBlow = String(hit.killingBlow);
  row.innerHTML = `
    <time></time>
    <i aria-hidden="true"></i>
    <div><strong></strong><span></span></div>
    <b></b>`;
  const time = row.querySelector("time")!;
  time.textContent = hit.killingBlow ? "Killing blow" : (hit.secondsAgo ? "−" : "") + hit.secondsAgo.toFixed(2) + "s";
  const icon = row.querySelector("i")!;
  icon.style.backgroundImage = sigil(hit.abilityId) || sigil(schoolIcons[hit.school] ?? "warrior_strike");
  icon.title = hit.school;
  row.querySelector("strong")!.textContent = hit.abilityName;
  row.querySelector("span")!.textContent = hit.sourceName;
  row.querySelector("b")!.textContent = "−" + damageNumber.format(hit.amount);
  return row;
}

export function installDeathRecap(hud: HTMLElement) {
  const panel = document.createElement("section");
  panel.id = "deathRecap";
  panel.dataset.testid = "death-recap";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Death recap");
  panel.innerHTML = `
    <header>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <path d="M26 2 50 26 26 50 2 26Z" fill="#351d25" stroke="#bc8852"/>
        <path d="M26 6 46 26 26 46 6 26Z" fill="#1e1522" stroke="#75483c"/>
        <path d="M19 32c-5-2-7-5-6-10 1-7 6-10 13-10s12 3 13 10c1 5-1 8-6 10l-1 5-3 1v-5l-2 1v5h-2v-5l-2-1v5l-3-1Z" fill="#fed494"/>
        <path fill="#5c1922" d="M17 22q2 1 7 2-1 6-5 4-3-1-2-6m18 0q-2 1-7 2 1 6 5 4 3-1 2-6M26 27l-2 4h4Z"/>
      </svg>
      <div><h2>Death recap</h2><span>Last 5 seconds</span></div>
      <div><strong></strong><span>Damage taken</span></div>
    </header>
    <ol class="fatalHit" aria-label="Killing blow"></ol>
    <ol class="priorHits" aria-label="Earlier hits, most recent first" tabindex="0"></ol>`;
  hud.append(panel);
  const total = panel.querySelector("header strong")!;
  const duration = panel.querySelector("header span")!;
  const fatal = panel.querySelector(".fatalHit")!;
  const prior = panel.querySelector<HTMLOListElement>(".priorHits")!;
  let last = "";
  return (hits?: DamageHit[]) => {
    if (!hits?.length) {
      if (!panel.hidden) {
        panel.hidden = true;
        last = "";
        fatal.replaceChildren();
        prior.replaceChildren();
      }
      return;
    }
    // Snapshots resend the same five seconds while dead. Preserve any scroll
    // position and keep the lethal hit pinned above the history.
    const signature = JSON.stringify(hits);
    if (signature === last) return;
    last = signature;
    const history = document.createDocumentFragment();
    let amount = 0;
    fatal.replaceChildren();
    for (let i = hits.length - 1; i >= 0; i--) {
      const hit = hits[i];
      amount += hit.amount;
      (hit.killingBlow ? fatal : history).append(damageRow(hit));
    }
    total.textContent = damageNumber.format(amount);
    duration.textContent = `Last 5 seconds · ${hits.length} ${hits.length === 1 ? "hit" : "hits"}`;
    prior.replaceChildren(history);
    prior.hidden = !prior.childElementCount;
    prior.scrollTop = 0;
    panel.hidden = false;
  };
}
