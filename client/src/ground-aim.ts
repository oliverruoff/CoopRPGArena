import { Matrix, Scene, Vector3 } from "@babylonjs/core";
import { battlegroundSurface } from "./emberfall";
import { createGroundField, type AimSurface, type Point } from "./ground-field";
import { bindContact } from "./combat-input";
import { pvpHeight } from "./pvp-terrain";
import { terraceHit } from "./pvp-moonwake-surface";
import { clipSightRay, type Obstacle } from "./sight";
import type { NaxxSurface } from "./naxx-layout";
import type { PvpState } from "./pvp-mode";
import type { WaveEvent } from "./wave-events";
import "./ground-aim.css";

type Spell = { id: string; name: string; range?: number; effects?: { radius?: number }[] };
type Context = {
  origin: Point;
  map: Obstacle[];
  arenaRadius?: number;
  event?: WaveEvent;
  dungeon?: NaxxSurface;
  pvp?: PvpState;
  unavailable: string;
};

export const failures: Record<string, string> = {
  target: "No visible target in range",
  immune: "Immune · Defeat the linked guards",
  airborne: "Airborne · Use ranged attacks",
  execute: "Target must be below 35% health",
  disarmed: "Disarmed · Weapon skills unavailable",
  silenced: "Silenced · Cannot cast",
  range: "Out of range · Move closer",
  sight: "Line of sight blocked · Move around cover",
  bounds: "Outside the arena",
  resource: "Not enough resources",
  cooldown: "Spell on cooldown",
  casting: "Already casting",
  moving: "Stand still to cast",
  flag: "Flag carriers cannot mount",
  water: "Leave deep water to mount",
  rooted: "Rooted · Movement skills unavailable",
  stunned: "Stunned",
  form: "Wrong form",
  preparation: "Movement unlocks when the gates rise",
  early_attack: "Attacks must land after the gates rise",
};

function outside(point: Point, surface: AimSurface) {
  if(surface.pvp?.mode==="battleground") return false;
  const edge = surface.pvp?.arena?.boundary;
  const { x, z } = point;
  if (!edge) {
    const event = surface.event;
    if (event?.kind === "flood" && x*Math.cos(event.angle)+z*Math.sin(event.angle) < event.value) return true;
    const halfSpan = event?.kind === "rift" ? event.value : 0;
    return Math.hypot(Math.max(0, Math.abs(x)-halfSpan), z) > surface.arenaRadius;
  }
  let inside = false;
  let a = edge.at(-1)!;
  for (const b of edge) {
    if ((b.z > z) !== (a.z > z) && x < (a.x-b.x)*(z-b.z)/(a.z-b.z)+b.x) inside = !inside;
    a = b;
  }
  return !inside;
}

// Recheck the exact pointer ray independently of the field's angular samples.
type Hit = Point & {y?: number};
function invalidPosition(point: Hit, surface: AimSurface, reach: number) {
  if (outside(point, surface)) return failures.bounds;
  const { origin, pvp, obstacles } = surface;
  const dx = point.x-origin.x, dz = point.z-origin.z;
  const distance = Math.hypot(dx, dz);
  if (distance > reach) return failures.range;
  const from = pvp?.players[pvp.you].position.y ?? 0;
  if(pvp?.mode==="battleground") {
    // Match the server's 1.35 m sight line across ramps and tunnel floors.
    const start = new Vector3(origin.x, from + 1.35, origin.z);
    const ray = new Vector3(dx, (point.y ?? from) - from, dz);
    const length = ray.length();
    return length > .05 && battlegroundSurface.trace(start,ray.normalize(),length) < length - .05 ? failures.sight : "";
  }
  const to = pvp ? pvpHeight(pvp, point.x, point.z) : 0;
  const terraces=pvp?.arena?.terraces;
  if(terraces && terraceHit(terraces,{...origin,y:from},{...point,y:to},1.15)<=1) return failures.sight;
  // Match PvPGame._has_los_locked where the deck separates the two floors.
  if ((from > 3.5) !== (to > 3.5)) {
    for (let i=1; i<20; i++) {
      const t = i/20, y = from+(to-from)*t;
      if (y >= 4.4 && y <= 5.2 && Math.abs(origin.x+dx*t) <= 18 && Math.abs(origin.z+dz*t) <= 4)
        return "Line of sight blocked by bridge";
    }
  }
  if (from < 4 && to < 4 && distance > 0) {
    const hit = clipSightRay(origin.x, origin.z, dx/distance, dz/distance, distance+1, obstacles);
    // The dungeon counts contact at a wall endpoint as blocked. Rebasing and
    // normalising the pointer ray can add a few ulps to that exact distance.
    if (pvp ? hit < distance : hit <= distance + (surface.dungeon ? 1e-8 : 0)) return failures.sight;
  }
  return "";
}

const identity = Matrix.Identity();
function onGround(scene: Scene, x: number, y: number, pvp?: PvpState): Hit | null {
  // Analytic ray intersections keep aiming independent of the number of scene meshes.
  const { origin: o, direction: d } = scene.createPickingRay(x, y, identity, scene.activeCamera);
  if (pvp?.mode==="battleground") {
    const distance=battlegroundSurface.trace(o,d,84,true);
    return distance<84 ? {x:o.x+d.x*distance,y:o.y+d.y*distance,z:o.z+d.z*distance} : null;
  }
  if (d.y >= -1e-5) return null;
  const floor = -o.y/d.y;
  let t = floor;
  if (pvp?.arena?.terraces) {
    const end={x:o.x+floor*d.x,y:0,z:o.z+floor*d.z};
    t=floor*Math.min(1,terraceHit(pvp.arena.terraces,o,end));
  }
  if (pvp?.arena?.boundary) {
    const deck = (5-o.y)/d.y;
    if (pvp.players[pvp.you].position.y > 2.2 && Math.abs(o.x+deck*d.x) <= 18 && Math.abs(o.z+deck*d.z) <= 4)
      t = deck;
    for (const side of [-1, 1]) {
      const ramp = ((10-side*o.z)*5/6-o.y)/(d.y+side*d.z*5/6);
      if (ramp <= 0 || ramp >= t) continue;
      const z = (o.z+ramp*d.z)*side;
      if (z >= 4 && z <= 10 && Math.abs(Math.abs(o.x+ramp*d.x)-7) <= 2.3) t = ramp;
    }
    // A cast aimed at a hidden floor must not jump to the deck above it.
    if (t === floor && pvpHeight(pvp, o.x+t*d.x, o.z+t*d.z) > 0) return null;
  }
  return { x: o.x+t*d.x, z: o.z+t*d.z };
}

export function installGroundAim(
  scene: Scene, canvas: HTMLCanvasElement,
  getContext: (slot: number, id: string) => Context | null,
  commit: (slot: number, point: Point) => void,
) {
  const frame = document.querySelector<HTMLElement>("#target")!;
  const title = frame.querySelector<HTMLElement>(".targetSummary")!;
  const feedback = document.createElement("div");
  feedback.className = "aimFeedback";
  feedback.setAttribute("role", "status");
  frame.appendChild(feedback);
  let field: ReturnType<typeof createGroundField> | undefined;
  let active: { spell: Spell; slot: number; radius: number; button: HTMLElement | null } | null = null;
  let cursor: {x: number; y: number; touch: boolean} | null = null;
  let lastMap: Obstacle[] | undefined;
  let lastWalls: Obstacle[] | undefined;
  let blockers: Obstacle[] = [];
  let sent = 0, rejectedUntil = 0, rejection = "";

  function cancel() {
    active?.button?.classList.remove("placing");
    field?.hide();
    active = null;
    sent = rejectedUntil = 0;
    frame.classList.remove("aiming", "misplaced");
    if (cursor?.touch) cursor = null;
    cancelContact();
    delete canvas.dataset.aim;
    feedback.textContent = "";
    title.textContent = "";
  }

  function update(place = false) {
    if (!active) return;
    const { spell, slot, radius } = active;
    const ctx = getContext(slot, spell.id);
    if (!ctx) return cancel();
    const { origin, pvp, map, dungeon, unavailable } = ctx;
    const reach = (spell.range ?? 0) + (pvp ? .05 : 0);
    const walls = dungeon?.nearby(origin.x, origin.z, reach+1);
    if (!pvp && (map !== lastMap || walls !== lastWalls)) {
      lastMap = map;
      lastWalls = walls;
      blockers = map.filter(o => o.blocksSight);
      if (walls) blockers.push(...walls);
    }
    const surface: AimSurface = {
      pvp, origin, dungeon, event: ctx.event, obstacles: pvp?.arena?.pillars ?? blockers,
      arenaRadius: pvp?.arena?.radius ?? ctx.arenaRadius ?? 28,
    };
    const point = cursor && onGround(scene, cursor.x, cursor.y, pvp);
    const now = performance.now();
    if (sent && now-sent > 1400) sent = 0;
    const error = unavailable || (point ? invalidPosition(point, surface, reach) : cursor ? "Aim at the ground" : "");
    const reason = error || (!place && now < rejectedUntil ? rejection : "");
    field ??= createGroundField(scene);
    field.show(surface, reach, point, radius, !reason, !unavailable);
    const touch = cursor?.touch ?? window.matchMedia("(pointer: coarse)").matches;
    const prompt = touch ? "Tap green ground · Tap spell to cancel" : "Click green ground · Esc to cancel";
    const text = sent ? "Casting…" : reason || prompt;
    if (feedback.textContent !== text) feedback.textContent = text;
    frame.classList.toggle("misplaced", !!reason);
    const mode = reason ? "blocked" : "ready";
    if (canvas.dataset.aim !== mode) canvas.dataset.aim = mode;
    if (!place || sent || !point) return;
    if (error) {
      feedback.animate([{opacity:.42},{opacity:1}], {duration:230});
      return;
    }
    sent = now;
    commit(slot, {x:point.x,z:point.z});
  }

  function begin(spell: Spell, slot: number) {
    if (active) cancel();
    const radius = spell.effects?.find(e=>e.radius)?.radius ?? (spell.id === "warrior_intervene" || spell.id === "druid_wild_charge" ? 1 : 5.2);
    const button = document.querySelector<HTMLElement>(`#action [data-ability-id="${CSS.escape(spell.id)}"]`);
    active = { spell, slot, radius, button };
    button?.classList.add("placing");
    frame.classList.remove("idle");
    frame.classList.add("aiming");
    title.textContent = `${spell.name} · ${spell.range} m`;
    update();
  }

  function moveTouch(e: {clientX: number; clientY: number}) {
    const rect = canvas.getBoundingClientRect();
    cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top, touch: true };
    rejectedUntil = 0;
  }
  function moveMouse(e: PointerEvent) {
    cursor = { x: e.offsetX, y: e.offsetY, touch: false };
    rejectedUntil = 0;
  }
  const cancelContact = bindContact(canvas, {
    enabled: () => !!active && !sent,
    press(e) { moveTouch(e); update(); },
    move: moveTouch,
    release(e) {
      if (!e || document.elementFromPoint(e.clientX, e.clientY) !== canvas) {
        cursor = null;
        return;
      }
      moveTouch(e);
      update(true);
    },
  });
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType === "mouse") moveMouse(e);
  });
  canvas.addEventListener("pointerleave", e => {
    if (e.pointerType !== "touch") cursor = null;
  });
  canvas.addEventListener("pointerdown", e => {
    if (!active || e.pointerType !== "mouse") return;
    e.stopImmediatePropagation(); // Skip Babylon's actor selection while placing a spell.
    if (e.button === 2) return cancel();
    if (e.button !== 0) return;
    moveMouse(e);
    update(true);
  }, true);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  window.addEventListener("blur", () => { if (active) cancel(); cursor = null; });

  return {
    get slot() { return active?.slot; },
    begin, cancel, update,
    result(event: { type: string; abilityId?: string; status?: string }) {
      if (!active || active.spell.id !== event.abilityId || !sent) return;
      if (event.type === "cast_complete" || event.type === "cast") return cancel();
      if (event.type !== "cast_rejected") return;
      sent = 0;
      rejection = failures[event.status ?? ""] ?? "Cannot cast here";
      rejectedUntil = performance.now()+1500;
    },
  };
}
