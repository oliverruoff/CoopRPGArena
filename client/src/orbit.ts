import type { ArcRotateCamera } from "@babylonjs/core";

type Contact = { x: number; y: number; dragged: boolean; pinch: boolean };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Only contacts that START on the playfield belong to the camera. The stick,
// action bar and ground-spell preview own their own pointer IDs.
export function installOrbit(
  camera: ArcRotateCamera,
  canvas: HTMLCanvasElement,
  playing: () => boolean,
  aiming: () => boolean,
  select: (x: number, y: number) => void,
) {
  const home = camera.alpha;
  const pitch = camera.beta;
  const compass = document.querySelector<HTMLButtonElement>("#cameraReset")!;
  const needle = compass.querySelector("svg")!;
  const contacts = new Map<number, Contact>();
  const arrows = new Set<string>();
  let heading = home, tilt = pitch, zoom = 1;
  let radius = camera.radius, impact = 0, impactStart = 0, impactDuration = 1;
  const cancel = () => {
    contacts.clear();
    arrows.clear();
    canvas.classList.remove("turning");
  };
  function reset(immediate = false) {
    cancel();
    // Take the short path home even after several full revolutions.
    heading = camera.alpha - wrap(camera.alpha - home);
    tilt = pitch;
    zoom = 1;
    if (immediate) {
      camera.alpha = heading = home;
      camera.beta = pitch;
      impact = 0;
      compass.hidden = true;
    }
  }
  function distance() {
    const [a, b] = contacts.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.addEventListener("pointerdown", e => {
    if (!playing() || aiming() || e.button === 1 || contacts.size >= 2) return;
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, dragged: false, pinch: false });
    if (contacts.size === 2) for (const point of contacts.values()) point.pinch = true;
  }, true);
  canvas.addEventListener("pointermove", e => {
    const point = contacts.get(e.pointerId);
    if (!point) return;
    if (!playing() || aiming()) return cancel();
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    if (point.pinch) {
      if (contacts.size === 1) return;
      const before = distance();
      point.x = e.clientX;
      point.y = e.clientY;
      const after = distance();
      if (before > 12 && after > 12) zoom = clamp(zoom * before / after, .54, 1.33);
      return;
    }
    if (!point.dragged && Math.hypot(dx, dy) < (e.pointerType === "touch" ? 8 : 4)) return;
    canvas.classList.add("turning");
    point.dragged = true;
    point.x = e.clientX;
    point.y = e.clientY;
    heading += dx * Math.PI / clamp(canvas.clientWidth * .65, 300, 610);
    tilt = clamp(tilt - dy * .0035, .42, 1.1);
  }, true);
  function finish(e: PointerEvent) {
    const point = contacts.get(e.pointerId);
    if (!point) return;
    contacts.delete(e.pointerId);
    if (!contacts.size) canvas.classList.remove("turning");
    if (e.type !== "pointerup" || point.pinch || point.dragged || e.button !== 0 || !playing() || aiming()) return;
    const rect = canvas.getBoundingClientRect();
    select(e.clientX - rect.left, e.clientY - rect.top);
  }
  canvas.addEventListener("pointerup", finish, true);
  canvas.addEventListener("pointercancel", finish, true);
  canvas.addEventListener("lostpointercapture", finish);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => {
    if (!playing() || e.ctrlKey) return;
    e.preventDefault();
    zoom = clamp(zoom * Math.exp(e.deltaY * (e.deltaMode ? .026 : .001)), .54, 1.33);
  }, { passive: false });
  window.addEventListener("keydown", e => {
    if (!playing() || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]") ||
        (e.target instanceof HTMLElement && e.target.matches("input,textarea,select,[contenteditable=true]"))) return;
    if (e.code === "Home") reset();
    else if (e.code.startsWith("Arrow")) arrows.add(e.code);
    else return;
    e.preventDefault();
  });
  window.addEventListener("keyup", e => arrows.delete(e.code));
  window.addEventListener("blur", cancel);
  compass.addEventListener("click", () => reset());
  compass.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse") {
      e.preventDefault();
      reset();
    }
  });
  return {
    reset, cancel,
    get yaw() { return camera.alpha - home; },
    impact(strength: number, duration: number) {
      impact = strength;
      impactDuration = duration;
      impactStart = performance.now();
    },
    update(deltaMs: number, baseRadius: number, floor: number, immediate = false) {
      const dt = clamp(deltaMs, 0, 64) / 1000;
      if (arrows.size) {
        heading += (Number(arrows.has("ArrowRight")) - Number(arrows.has("ArrowLeft"))) * 2.45 * dt;
        tilt = clamp(tilt + (Number(arrows.has("ArrowDown")) - Number(arrows.has("ArrowUp"))) * dt, .42, 1.1);
      }
      const ease = immediate ? 1 : 1 - Math.exp(-dt * 26);
      camera.alpha += (heading - camera.alpha) * ease;
      camera.beta += (tilt - camera.beta) * ease;
      if (Math.abs(heading - camera.alpha) < .0001) camera.alpha = heading;
      radius += (baseRadius * zoom - radius) * (immediate ? 1 : 1 - Math.exp(-dt * 10));
      const progress = (performance.now() - impactStart) / impactDuration;
      camera.radius = radius - (progress < 1 ? impact * Math.sin(progress * Math.PI) : 0);
      camera.target.y += (floor - camera.target.y) * (immediate ? 1 : 1 - Math.exp(-dt * 9));
      const yaw = wrap(camera.alpha - home);
      const hide = !playing() || (Math.abs(yaw) < .005 && Math.abs(camera.beta - pitch) < .005 && Math.abs(zoom - 1) < .005);
      if (compass.hidden !== hide) compass.hidden = hide;
      if (!hide) needle.style.transform = "rotate(" + yaw + "rad)";
    },
  };
}
