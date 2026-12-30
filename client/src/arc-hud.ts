import "./arc-hud.css";

type Vitals = {
  hp: number; maxHealth: number; resource: number; maxResource: number; resourceType: string | null;
};
type Projection = { x: number; y: number; visible: boolean };

// Draw a tapered crescent once and mirror it for the resource meter. The path
// starts at the lower tip, so both meters drain downwards.
const rim = "M-45 72 C-119 52 -121 -46 -54 -78 C-109 -39 -107 43 -45 72Z";
const line = "M-45 72 C-113 47.5 -115 -42.5 -54 -78";
function crescent(id: "health" | "resource") {
  return `<g class="${id}" transform="scale(${id === "health" ? 1 : -1} 1)">
    <path d="${rim}" stroke="#030d16" stroke-opacity=".85" stroke-width="3" fill="#071223" fill-opacity=".72"/>
    <g clip-path="url(#arcHudClip)">
      <path d="${line}" data-meter="${id}" pathLength="100" stroke-dasharray="100 100"
        fill="none" stroke="currentColor" stroke-width="14" />
      <path d="${line}" fill="none" stroke="url(#arcHudLight)" stroke-width="14"/>
      <path d="M-45 72 C-117 51 -119 -45 -54 -78" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.25"/>
    </g>
    <path d="${rim}" fill="none" stroke="#f6edd1" stroke-width=".8" stroke-opacity=".43"/>
  </g>`;
}

export function installArcHud(layer: HTMLElement) {
  const root = document.createElement("div");
  root.id = "arcHud";
  root.dataset.testid = "arc-hud";
  root.hidden = true;
  // The regular HUD already supplies accessible health and resource labels.
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `
    <svg viewBox="-110 -85 220 170" focusable="false">
      <defs>
        <clipPath id="arcHudClip"><path d="${rim}"/></clipPath>
        <linearGradient id="arcHudLight" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-78" y2="72">
          <stop stop-color="#fff" stop-opacity=".48"/>
          <stop offset=".45" stop-color="#fff" stop-opacity="0"/>
          <stop offset="1" stop-color="#00142b" stop-opacity=".35"/>
        </linearGradient>
      </defs>
      ${crescent("health")}${crescent("resource")}
    </svg>
    <span class="health" data-testid="arc-hud-health"></span>
    <span class="resource" data-testid="arc-hud-resource"></span>`;
  layer.prepend(root);

  function meter(id: "health" | "resource") {
    const path = root.querySelector<SVGPathElement>(`[data-meter="${id}"]`)!;
    const label = root.querySelector<HTMLElement>("span." + id)!;
    let last = -1, max = -1;
    return (value: number, capacity: number) => {
      if (value === last && capacity === max) return;
      last = value;
      max = capacity;
      const ratio = capacity > 0 ? Math.max(0, Math.min(1, value / capacity)) : 0;
      path.setAttribute("stroke-dashoffset", String(100 - ratio * 100));
      const text = Math.round(value) + "/" + Math.round(capacity);
      if (label.textContent !== text) label.textContent = text;
    };
  }
  const health = meter("health"), resource = meter("resource");
  let lastPosition = "";
  return {
    hide() { if (!root.hidden) root.hidden = true; },
    show(player: Vitals, feet: Projection, head: Projection) {
      if (!feet.visible && !head.visible) return this.hide();
      if (root.hidden) root.hidden = false;
      const type = player.resourceType || "mana";
      if (root.dataset.resource !== type) root.dataset.resource = type;
      // Use the interpolated model's screen position, including jumps, ramps
      // and changes of camera angle. CSS bounds keep the numbers readable.
      const height = Math.abs(feet.y - head.y);
      const width = Math.round(132 + height * .8) + "px";
      const position = `translate3d(${Math.round(feet.x)}px,${Math.round(feet.y - height * .46)}px,0) translate(-50%,-50%)`;
      if (root.style.width !== width) root.style.width = width;
      if (lastPosition !== position) {
        root.style.transform = position;
        lastPosition = position;
      }
      health(player.hp, player.maxHealth);
      resource(player.resource, player.maxResource);
    },
  };
}
