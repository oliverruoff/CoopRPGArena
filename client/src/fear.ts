import "./fear.css";

// A sibling of the overhead labels. Keeping it outside their clipped text
// boxes lets the open jaw stay visible even above long names on small screens.
const marks = new Map<string, HTMLElement>();
const seen = new Set<string>();
export function fearSkull(id:string, screen:{x:number;y:number;visible:boolean}, gap:number) {
  if (!screen.visible) return;
  seen.add(id);
  let mark = marks.get(id);
  if (!mark) {
    mark = document.createElement("div");
    mark.className = "fearSkull";
    mark.dataset.testid = "fear-skull";
    mark.dataset.actorId = id;
    mark.setAttribute("role","img");
    mark.setAttribute("aria-label","Fear");
    mark.innerHTML = `<svg viewBox="0 0 48 52" fill="#fff5ce" stroke="#1b0828" stroke-width="2.5" stroke-linejoin="round">
      <path fill="#943aff" d="M7 25Q0 21 5 8L10 15L13 3L22 8L30 1L32 10L45 6Q40 13 44 21L39 35L24 42L9 33Z"/>
      <path fill="#270b39" d="M12 22H36L33 40L24 45L15 40Z"/>
      <g class="fearJaw">
        <path d="M12 29L17 31L19 35L29 35L31 31L36 29L34 39L29 42L19 42L14 39Z"/>
        <path stroke-width="1.7" d="M22 35V38M26 35V38"/>
      </g>
      <path d="M9 21C4 0 44 0 39 21L37 24L39 29L33 31L31 35H17L15 31L9 29L11 24Z"/>
      <path fill="#ceb4ca" stroke="none" d="M12 18Q12 8 24 8L20 12L25 16L19 14L18 11ZM36 13L33 20L37 22Z"/>
      <path fill="#250c37" stroke-width="1.3" d="M13 18L22 21Q22 28 16 26Q11 25 13 18ZM35 18L26 21Q26 28 32 26Q37 25 35 18ZM22 29L24 25L26 29Z"/>
      <path stroke-width="1.7" d="M20 31V35M24 31V35M28 31V35"/>
      <path stroke="#ff4dde" stroke-linecap="round" d="M17 22L19 23M31 22L29 23"/>
    </svg>`;
    document.querySelector("#overhead")!.appendChild(mark);
    marks.set(id,mark);
  }
  mark.style.transform = `translate3d(${screen.x}px,${Math.max(46,screen.y-gap)}px,0) translate(-50%,-100%)`;
}

export function finishFearFrame() {
  for (const [id,mark] of marks) {
    if (!seen.has(id)) { mark.remove(); marks.delete(id); }
  }
  seen.clear();
}
