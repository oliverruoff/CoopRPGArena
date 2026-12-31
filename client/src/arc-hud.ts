import "./arc-hud.css";

type Vitals = {
  hp: number; maxHealth: number; resource: number; maxResource: number; resourceType: string | null;
};
type Projection = { x: number; y: number; visible: boolean };
export type ArcTarget = { hp:number; maxHealth:number; friendly:boolean };
type Meter = "health" | "resource" | "target" | "cast";

// Draw a tapered crescent once and mirror it for the resource meter. The path
// starts at the lower tip, so both meters drain downwards.
const rim = "M-45 72 C-116 50 -118 -45 -54 -78 C-112 -40 -110 45 -45 72Z";
const line = "M-45 72 C-113 47.5 -115 -42.5 -54 -78";
function crescent(id: Meter) {
  const outer = id === "target" || id === "cast";
  const side = id === "health" || id === "target" ? 1 : -1;
  const radius = outer ? 1.095 : 1;
  return `<g class="${id}" transform="scale(${side * radius} ${radius})"${outer ? ' style="display:none"' : ""}>
    <path d="${rim}" stroke="#030d16" stroke-opacity=".62" stroke-width="2" fill="#071223" fill-opacity=".44"/>
    <g clip-path="url(#arcHudClip)">
      <path d="${line}" data-meter="${id}" pathLength="100" stroke-dasharray="100 100"
        fill="none" stroke="currentColor" stroke-width="8" />
    </g>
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
      <defs><clipPath id="arcHudClip"><path d="${rim}"/></clipPath></defs>
      ${crescent("health")}${crescent("target")}${crescent("resource")}${crescent("cast")}
    </svg>`;
  layer.prepend(root);

  function meter(id: Meter) {
    const path = root.querySelector<SVGPathElement>(`[data-meter="${id}"]`)!;
    let last = -1, max = -1;
    return (value: number, capacity: number) => {
      if (value === last && capacity === max) return;
      last = value;
      max = capacity;
      const ratio = capacity > 0 ? Math.max(0, Math.min(1, value / capacity)) : 0;
      path.setAttribute("stroke-dashoffset", String(100 - ratio * 100));
    };
  }
  const health = meter("health"), resource = meter("resource");
  const targetHealth = meter("target"), cast = meter("cast");
  const targetArc = root.querySelector<SVGGElement>("g.target")!;
  const castArc = root.querySelector<SVGGElement>("g.cast")!;
  let lastPosition = "";
  return {
    hide() { if (!root.hidden) root.hidden = true; },
    show(player: Vitals, feet: Projection, head: Projection, target: ArcTarget | null, castProgress: number | null) {
      if (!feet.visible && !head.visible) return this.hide();
      if (root.hidden) root.hidden = false;
      const type = player.resourceType || "mana";
      if (root.dataset.resource !== type) root.dataset.resource = type;
      // Use the interpolated model's screen position, including jumps, ramps
      // and changes of camera angle.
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
      if (target) {
        targetArc.style.display = "";
        targetArc.classList.toggle("friendly", target.friendly);
        targetHealth(target.hp, target.maxHealth);
      } else targetArc.style.display = "none";
      if (castProgress !== null) {
        castArc.style.display = "";
        cast(castProgress, 1);
      } else castArc.style.display = "none";
    },
  };
}
