import type { ArcRotateCamera } from "@babylonjs/core";

type Contact = { x: number; y: number; dragged: boolean; pinch: boolean; plateId?: string };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const desktopMaxTilt = 1.48; // About 5 degrees above the ground.
const closestZoom = .54, farthestZoom = 1.33;

// Only contacts that START on the playfield belong to the camera. The stick,
// action bar and ground-spell preview own their own pointer IDs.
export function installOrbit(
  camera: ArcRotateCamera,
  canvas: HTMLCanvasElement,
  playing: () => boolean,
  aiming: () => boolean,
  select: (x: number, y: number, secondary: boolean, plateId?: string) => void,
  runChanged: () => void,
  homeZoom = closestZoom,
) {
  const home = camera.alpha, defaultPitch = camera.beta;
  let pitch = defaultPitch, start = home, touchMaxTilt = 1.1;
  const compass = document.querySelector<HTMLButtonElement>("#cameraReset")!;
  const needle = compass.querySelector("svg")!;
  const contacts = new Map<number, Contact>();
  const arrows = new Set<string>();
  let mouseContact: Contact | undefined;
  // Left drag can orbit indefinitely, including across key releases. Keep
  // travel in world space until the player deliberately steers again.
  let freeLookYaw: number | undefined;
  let steering = false;
  let running = false;
  function setRunning(next: boolean) {
    if (running === next) return;
    running = next;
    runChanged();
  }
  function releaseMouse() {
    const changed = steering || running;
    steering = running = false;
    if (changed) runChanged();
    mouseContact = undefined;
    canvas.classList.remove("turning");
  }
  let wasPlaying = false;
  let heading = home, tilt = pitch, zoom = homeZoom;
  let radius = camera.radius, impact = 0, impactStart = 0, impactDuration = 1;
  let terrainY = camera.target.y;
  const cancel = () => {
    contacts.clear();
    arrows.clear();
    releaseMouse();
  };
  function reset(immediate = false) {
    cancel();
    freeLookYaw = undefined;
    // Take the short path home even after several full revolutions.
    heading = camera.alpha - wrap(camera.alpha - start);
    tilt = pitch;
    zoom = homeZoom;
    if (immediate) {
      camera.alpha = heading = start;
      camera.beta = pitch;
      impact = 0;
      compass.hidden = true;
    }
  }
  function distance() {
    const [a, b] = contacts.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  // Capture on the canvas even if the gesture starts over a moving nameplate.
  // A tap selects the original unit, while dragging and pinching still orbit.
  const overhead = document.getElementById("overhead")!;
  function begin(e: PointerEvent) {
    if (!playing() || aiming() || e.button === 1 || contacts.size >= 2) return;
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    const plate = (e.target as Element).closest<HTMLElement>(".playerNameLabel, .enemyHpBar");
    const plateId = plate?.dataset.playerId ?? plate?.dataset.enemyId;
    const point = { x: e.clientX, y: e.clientY, dragged: false, pinch: false, plateId };
    contacts.set(e.pointerId, point);
    if (e.pointerType === "mouse") {
      mouseContact = point;
      if (e.button === 2) {
        freeLookYaw = undefined;
        steering = true;
        runChanged();
      }
    }
    if (contacts.size === 2) for (const point of contacts.values()) point.pinch = true;
  }
  canvas.addEventListener("pointerdown", begin, true);
  overhead.addEventListener("pointerdown", begin, true);
  // A moving label can receive the release before capture reaches the canvas.
  // Track only our own contacts, but finish them wherever the browser sends them.
  window.addEventListener("pointermove", e => {
    const point = contacts.get(e.pointerId);
    if (!point) return;
    // A missed release must never turn a subsequent hover into a drag.
    if (e.pointerType === "mouse" && !(e.buttons & 3)) return finish(e);
    if (!playing() || aiming()) return cancel();
    const dx = e.clientX - point.x;
    const dy = e.clientY - point.y;
    if (point.pinch) {
      if (contacts.size === 1) return;
      const before = distance();
      point.x = e.clientX;
      point.y = e.clientY;
      const after = distance();
      if (before > 12 && after > 12) zoom = clamp(zoom * before / after, closestZoom, farthestZoom);
      return;
    }
    const mouse = e.pointerType === "mouse";
    // A chord changes buttons via pointermove, without a second pointerdown.
    const right = mouse && (e.buttons & 2) !== 0;
    if (mouse) {
      steering = right;
      if (right) freeLookYaw = undefined;
      setRunning((e.buttons & 3) === 3);
    }
    const threshold = right ? 1 : e.pointerType === "touch" || point.plateId ? 8 : 4;
    if (!running && !point.dragged && Math.hypot(dx, dy) < threshold) return;
    if (mouse && !right) freeLookYaw ??= camera.alpha - home;
    else freeLookYaw = undefined;
    // Pointer capture plus CSS avoids repeated browser lock prompts in F11.
    if (mouse && !point.dragged) canvas.classList.add("turning");
    point.dragged = true;
    point.x = e.clientX;
    point.y = e.clientY;
    const halfTurn = mouse ? (right ? 440 : 610) : clamp(canvas.clientWidth * .65, 300, 610);
    heading += (e.pointerType === "pen" ? dx : -dx) * Math.PI / halfTurn;
    tilt = clamp(tilt - dy * (right ? .0049 : .0035), .42, mouse ? desktopMaxTilt : touchMaxTilt);
    if (mouse) {
      camera.alpha = heading;
      camera.beta = tilt;
    }
  }, true);
  function finish(e: PointerEvent) {
    const point = contacts.get(e.pointerId);
    if (!point) return;
    contacts.delete(e.pointerId);
    if (point === mouseContact) {
      if (steering && point.dragged && e.type === "pointerup") runChanged();
      releaseMouse();
    }
    if (e.type !== "pointerup" || point.pinch || point.dragged || (e.button !== 0 && e.button !== 2) || !playing() || aiming()) return;
    const rect = canvas.getBoundingClientRect();
    select(e.clientX - rect.left, e.clientY - rect.top, e.button === 2, point.plateId);
  }
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", finish, true);
  canvas.addEventListener("lostpointercapture", finish);
  function wheel(e: WheelEvent) {
    if (!playing() || e.ctrlKey) return;
    e.preventDefault();
    zoom = clamp(zoom * Math.exp(e.deltaY * (e.deltaMode ? .026 : .001)), closestZoom, farthestZoom);
  }
  for (const layer of [canvas, overhead]) {
    layer.addEventListener("contextmenu", e => e.preventDefault());
    layer.addEventListener("wheel", wheel, { passive: false });
  }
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
    battleground(active:boolean, south:boolean) {
      pitch = active ? 1.29 : defaultPitch;
      // The Vale starts below the usual touch horizon. A horizontal drag
      // must leave that starting angle unchanged.
      touchMaxTilt = active ? desktopMaxTilt : 1.1;
      start = active && south ? home + Math.PI : home;
    },
    get running() { return running; },
    get yaw() { return camera.alpha - home; },
    // Only left-drag keeps a separate travel basis. Right-drag steers even
    // when W or a strafe key was already held before the mouse went down.
    get movementYaw() { return freeLookYaw ?? camera.alpha - home; },
    get steering() { return steering; },
    impact(strength: number, duration: number) {
      impact = strength;
      impactDuration = duration;
      impactStart = performance.now();
    },
    update(deltaMs: number, baseRadius: number, floor: number, immediate = false, leapHeight = 0) {
      const dt = clamp(deltaMs, 0, 64) / 1000;
      const active = playing();
      // Start each round at the selected mode's home distance on the first frame.
      if (active && !wasPlaying) {
        reset(true);
        immediate = true;
      }
      wasPlaying = active;
      if (mouseContact && (!active || aiming())) cancel();
      if (arrows.size) {
        if (arrows.has("ArrowRight") || arrows.has("ArrowLeft")) freeLookYaw = undefined;
        heading += (Number(arrows.has("ArrowRight")) - Number(arrows.has("ArrowLeft"))) * 2.45 * dt;
        tilt = clamp(tilt + (Number(arrows.has("ArrowDown")) - Number(arrows.has("ArrowUp"))) * dt, .42, desktopMaxTilt);
      }
      const ease = immediate ? 1 : 1 - Math.exp(-dt * 26);
      camera.alpha += (heading - camera.alpha) * ease;
      camera.beta += (tilt - camera.beta) * ease;
      if (Math.abs(heading - camera.alpha) < .0001) camera.alpha = heading;
      radius += (baseRadius * (active ? zoom : 1) - radius) * (immediate ? 1 : 1 - Math.exp(-dt * 10));
      const progress = (performance.now() - impactStart) / impactDuration;
      camera.radius = radius - (progress < 1 ? impact * Math.sin(progress * Math.PI) : 0);
      // Keep ground and apex in frame without feeding the leap into terrain smoothing.
      terrainY += (floor - terrainY) * (immediate || Math.abs(floor-terrainY)>5 ? 1 : 1 - Math.exp(-dt * 9));
      const closeUp = clamp((28 - radius) / 10, 0, 1);
      camera.target.y = terrainY + leapHeight * (.39 + .16 * closeUp);
      camera.radius += leapHeight * .49 * closeUp;
      const yaw = wrap(camera.alpha - home);
      const hide = !active || (Math.abs(wrap(camera.alpha-start)) < .005 && Math.abs(camera.beta - pitch) < .005 && Math.abs(zoom - homeZoom) < .005);
      if (compass.hidden !== hide) compass.hidden = hide;
      if (!hide) needle.style.transform = "rotate(" + yaw + "rad)";
    },
  };
}
