import { Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { lifebloom, warAxes, wingedBoots } from "./emberfall-props";
import { Sculpt, type Point } from "./sculpt";
import { spriteBatch, Stamp as S } from "./spell-atlas";

type XY = [number, number];
const { sin, cos, PI } = Math;
const tau = PI * 2;
const gold = "m#ffc963", silver = "m#cee5ff";

// Each floating model is a single mesh. Detail both faces so it stays
// recognizable throughout the rotation and from either side of the arena.
function aegis(root: TransformNode) {
  const s = new Sculpt(root, "sun-shield");
  const crest: XY[] = [[0, .93], [.71, .58], [.61, -.25], [.39, -.62], [0, -.93],
    [-.39, -.62], [-.61, -.25], [-.71, .58]];
  const plate = (scale: number) => crest.map(([x,y]): XY => [x * scale, 1 + y * scale]);
  s.plate(gold, plate(1), 0, .27, .065);
  s.plate("m#99491f", plate(.91), 0, .32);
  s.plate("g#ffe58f", plate(.83), 0, .35);
  s.plate("m#1c3559", plate(.76), 0, .38);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    const ray = (x: number, y: number): XY => [x * cos(a) + y * sin(a), 1 + y * cos(a) - x * sin(a)];
    s.plate(i % 2 ? gold : "g#fff2a1", [ray(-.105,.18), ray(0, i % 2 ? .45 : i % 4 ? .41 : .67),
      ray(.105,.18), ray(0,.1)], 0, .45);
  }
  s.orb(gold, [0,1,0], [.28,.28,.36]);
  s.orb("g#ffab25", [0,1,0], [.205,.205,.405]);
  for (const sign of [-1,1]) {
    for (const [x,y] of crest) s.orb("g#fffcad", [x*.88, 1+y*.88, sign*.153], [.044,.044,.044], undefined, 9);
  }
  return s.finish();
}

function storm(root: TransformNode) {
  const s = new Sculpt(root, "thunderbolt");
  for (const direction of [-1,1]) {
    const p = (x: number, y: number): XY => [x * direction, 1 + y * direction];
    s.plate("m#432572", [p(-.61,-.15),p(.21,1.05),p(.4,.99),p(.12,.22),p(.59,.16),p(.26,-.21)], 0, .31, .035);
    s.plate("g#ba60ff", [p(-.5,-.11),p(.27,.96),p(.042,.16),p(.49,.12),p(.23,-.16)], 0, .35);
    s.plate("g#ffedff", [p(-.29,-.06),p(.21,.76),p(-.07,.08),p(.28,.06),p(.18,-.07)], 0, .376);
    const arc = (u: number): Point => [.73 * cos(u) * direction, 1 + .68 * sin(u) * direction, sin(u) * .28];
    s.tube(silver, Array.from({length: 13}, (_, i) => arc(i * .123 - .44)), [.01,.03,.044,.052,.054,.06,.06,.06,.06,.058,.056,.055,.05]);
    s.orb("g#d591ff", arc(1.05), [.11,.11,.11]);
    s.orb("g#ba74ff", arc(-.7), [.064,.064,.064]);
  }
  return s.finish();
}

function frost(root: TransformNode) {
  const s = new Sculpt(root, "snow-crystal");
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    const arm = (h: number, x = 0): Point => [h * sin(a) + x * cos(a), 1 + h * cos(a) - x * sin(a), 0];
    s.tube("m#3988f0", [arm(.08), arm(.36), arm(.74), arm(1.03)], [.067,.15,.092,.002], 10, 1);
    s.tube("g#b3ffff", [arm(.19), arm(.43), arm(.78), arm(1.04)], [.045,.151,.076,.002], 7, 1);
    for (const side of [-1,1]) {
      s.tube("g#6ed8ff", [arm(.41), arm(.56,side*.14), arm(.75,side*.25)], [.08,.067,.002], 7, 1);
    }
    s.orb("g#deffff",arm(.36,.206),[.064,.064,.064],undefined,8);
  }
  s.orb(silver, [0,1,0], [.342,.342,.26], undefined, 12);
  s.orb("g#22b2ff", [0,1,0], [.285,.285,.35], undefined, 10);
  s.orb("g#efffff", [0,1,0], [.136,.136,.395], undefined, 8);
  return s.finish();
}

const powers = {
  fury: { model: warAxes, color: 0xff421f, label: "4× damage", sound: "beast",
    icon: "M5 4l14 16M19 4 5 20M3 3l7 3-5 5zM21 3l-7 3 5 5z" },
  aegis: { model: aegis, color: 0xffbd36, label: "Invulnerable", sound: "kings",
    icon: "M12 2 3 6l1 7q1 5 8 9 7-4 8-9l1-7zM12 7v9M8 11h8" },
  haste: { model: wingedBoots, color: 0x14efdd, label: "5× speed", sound: "freedom",
    icon: "M3 5l7 7-7 7m9-14 7 7-7 7" },
  renewal: { model: lifebloom, color: 0x60ff59, label: "Regeneration", sound: "radiance",
    icon: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" },
  storm: { model: storm, color: 0xb66aff, label: "Chain lightning", sound: "storm",
    icon: "M14 2 4 14h7l-1 8 10-13h-7z" },
  frost: { model: frost, color: 0x51baff, label: "Frost nova", sound: "frost",
    icon: "M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M5 6l1 3-3 1M21 14l-3 1 1 3" },
} as const;

export type WavePower = keyof typeof powers;
export type WavePickup = { id: string; kind: WavePower; x: number; z: number; remaining: number };
export type WaveBuff = { kind: WavePower; duration: number; remaining: number };
export function wavePower(kind?: string) {
  return kind && Object.hasOwn(powers, kind) ? powers[kind as WavePower] : undefined;
}

export function showWaveBuffs(buffs: WaveBuff[] = []) {
  const host = document.getElementById("waveBuffs")!;
  if (!buffs.length && !host.childElementCount) return;
  for (const child of host.querySelectorAll<HTMLElement>("[data-kind]")) {
    if (!buffs.some(buff => buff.kind === child.dataset.kind)) child.remove();
  }
  for (const {kind, remaining, duration} of buffs) {
    const power = wavePower(kind);
    if (!power) continue;
    let chip = host.querySelector<HTMLElement>(`[data-kind="${kind}"]`);
    if (!chip) {
      chip = document.createElement("span");
      chip.dataset.testid = "wave-buff";
      chip.dataset.kind = kind;
      chip.title = power.label;
      chip.style.setProperty("--tint", "#" + power.color.toString(16).padStart(6, "0"));
      chip.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"
        stroke-linecap="round" stroke-linejoin="round"><path d="${power.icon}"/></svg>
        <b>${power.label}</b><time></time><i></i>`;
      host.append(chip);
    }
    const time = chip.querySelector("time")!;
    const text = Math.ceil(remaining) + "s";
    if (time.textContent !== text) time.textContent = text;
    chip.querySelector("i")!.style.transform = "scaleX(" + Math.min(1, remaining / duration) + ")";
  }
}

// Different silhouettes and heights keep overlapping powers legible.
function makeHalo(root: TransformNode, kind: WavePower) {
  const s = new Sculpt(root, "halo");
  const count = kind === "frost" ? 8 : kind === "renewal" ? 5 : 3;
  for (let i = 0; i < count; i++) {
    const a = i * tau / count;
    const p = (r: number, y: number, u = 0): Point => [r * sin(a + u), y, r * cos(a + u)];
    switch (kind) {
      case "fury":
        for (const h of [0,.16]) {
          s.tube(h ? "g#ffae22" : "g#ff3a14", [p(.88,.52+h,-1),p(.99,.62+h,-.4),p(.95,.77+h),p(.83,1.14+h,.19)],
            [.002,.035,.075,.002]);
        }
        break;
      case "aegis":
        s.tube("g#ffe995", [p(1.11,.8),p(1.14,1.04,-.2),p(1.14,1.29,-.23),p(1.14,1.4),
          p(1.14,1.29,.23),p(1.14,1.04,.2),p(1.11,.8)], .031, 8, 1);
        s.tube(gold, [p(1.12,.85),p(1.14,1.16),p(1.14,1.36)], [.025,.195,.015]);
        s.orb("g#fffcc1", p(1.26,1.16), [.075,.088,.075]);
        break;
      case "haste":
        for (const h of [0,.135]) {
          const arc = Array.from({length: 9}, (_, j) => p(.75 + .15*cos(j*.4), .16+h+j*.04, j*.21));
          s.tube(h ? "g#3cffe2" : "g#d2ffff", arc, [.002,.007,.01,.015,.02,.025,.032,.046,.001], 7, 1);
        }
        break;
      case "renewal":
        s.tube("g#5dfa52", [p(.71,.32),p(.9,.53,.085),p(1,.82,.22)], [.01,.123,.002]);
        s.tube("g#d1ff80", [p(.71,.32),p(1.01,.53,.085),p(1,.82,.22)], [.025,.015,.002]);
        break;
      case "storm":
        s.orb("g#c270ff", p(1.04,1.47), [.106,.13,.106]);
        s.tube("g#efd2ff", [p(1.04,1.47),p(.99,1.33,-.26),p(1.09,1.47,-.22),p(.85,1.35,-.65)],
          [.038,.022,.03,.001], 7, 1);
        break;
      case "frost":
        s.tube(i % 2 ? "g#9dfbff" : "g#449dff", [p(.98,.15),p(1.1,.36),p(1.18,.67 + i%2*.22)],
          [.012,.117,.001], 9, 1);
        break;
    }
  }
  return s.finish();
}

type Snapshot = {
  wave: { pickups?: WavePickup[] };
  players: Record<string, { id: string; dead: boolean; waveBuffs?: WaveBuff[] }>;
};
type Display = { node: TransformNode; kind: WavePower; start: number; actor?: TransformNode; remaining: number };
type Flash = { start: number; x: number; z: number; color: number; radius?: number; actor?: TransformNode };

export function createWavePickups(scene: Scene, heroes: Map<string, TransformNode>, small: boolean) {
  const active = new Map<string, Display>();
  const flashes: Flash[] = [];
  let batch: ReturnType<typeof spriteBatch> | undefined;
  let previous: Snapshot | null = null;
  let painted = false;
  const point = new Vector3(), next = new Vector3();

  function sync(state: Snapshot | null, now: number) {
    previous = state;
    if (!active.size && !state?.wave.pickups?.length && !flashes.length &&
        (!state || !Object.values(state.players).some(p => p.waveBuffs?.length))) return;
    const keep = new Set<string>();
    for (const item of state?.wave.pickups ?? []) {
      const power = wavePower(item.kind);
      if (!power) continue;
      const name = "wave-pickup-" + item.id;
      keep.add(name);
      let slot = active.get(name);
      if (!slot) {
        const node = new TransformNode(name, scene);
        node.metadata = { kind: item.kind };
        const mesh = power.model(node);
        mesh.isPickable = false;
        mesh.position.y = -1;
        slot = {node, kind: item.kind, start: now, remaining: item.remaining};
        active.set(name, slot);
      }
      slot.node.position.set(item.x, 1, item.z);
      slot.remaining = item.remaining;
    }
    if (state) for (const player of Object.values(state.players)) {
      const actor = heroes.get(player.id);
      if (!actor) continue;
      const buffs = !player.dead && player.waveBuffs;
      if (!buffs || !buffs.length) {
        if (actor.metadata.waveBuffs) delete actor.metadata.waveBuffs;
        continue;
      }
      actor.metadata.waveBuffs = buffs.map(buff => buff.kind);
      for (const {kind, remaining} of buffs) {
        if (!wavePower(kind)) continue;
        const name = "wave-buff-" + player.id + "-" + kind;
        keep.add(name);
        const slot = active.get(name);
        if (slot) {
          slot.actor = actor;
          slot.remaining = remaining;
        } else {
          const node = new TransformNode(name, scene);
          node.metadata = { kind };
          makeHalo(node, kind).isPickable = false;
          active.set(name, { node, actor, kind, start: now, remaining });
        }
      }
    }
    for (const [name, slot] of active) if (!keep.has(name)) {
      slot.node.dispose(false,true);
      active.delete(name);
    }
    if (!state) flashes.length = 0;
  }

  function hover({node,kind,start,remaining}: Display, now: number) {
    const {draw} = batch!;
    const {x,z} = node.position, c = powers[kind].color;
    const t = now - start;
    const pulse = .5 + .5 * sin(t * (remaining < 4 ? 12 : 3.8));
    const rise = 1 - (1 - Math.min(1, t / .45)) ** 3;
    const y = node.position.y = .27 + rise * .89 + .12 * sin(t * 3);
    node.rotation.set(.16 * sin(t * 1.8), t * 1.58 + (1-rise) * PI, .12 * cos(t * 2));
    node.scaling.setAll((.32 + .44 * rise) * (remaining < 4 ? .8 + .2 * pulse : 1));
    draw(S.Halo,x,.05,z,2.1,2.1,c,.92,0,true);
    draw(S.Rune,x,.065,z,1.46,1.46,c,.65 + .33*pulse,t*.47,true);
    draw(S.Wave,x,.08,z,1.61,1.61,c,.65,-t,true);
    draw(S.Halo,x,y,z,1.65,1.65,c,.49 + .19*pulse);
    draw(S.Shaft,x,1.75,z,.75,2.11,c,.46);
    for (let i = 0; i < (small ? 8 : 15); i++) {
      const f = (t*.52 + i*.387) % 1, a = i*2.4 + t;
      const r = .65 + .3*sin(i) + .36*f;
      const s = i%3 ? .075 : .22;
      draw(i%3 ? S.Spark : S.Star,x+r*cos(a),.2+2.35*f,z+r*sin(a),s,.22,c,1.5*sin(f*PI),i%3 ? 0 : t);
    }
  }

  function highlight(slot: Display, now: number) {
    const {draw,ray} = batch!;
    const {kind,node,start,remaining} = slot, actor = slot.actor!;
    node.setEnabled(actor.isEnabled());
    if (!node.isEnabled()) return;
    const {x,y,z} = actor.position, t = now - start;
    const c = powers[kind].color, pulse = .5 + .5 * sin(5*t);
    const radius = actor.metadata.beastRig ? 1.23 : 1;
    const fade = Math.min(1, remaining*3);
    const strength = fade / Math.sqrt(actor.metadata.waveBuffs.length);
    const spin = node.rotation.y = t * (kind === "haste" ? 5.1 : kind === "storm" ? -3.1 : 1.86);
    node.scaling.set(radius,1,radius).scaleInPlace((.97 + .05*pulse) * fade);
    node.position.copyFrom(actor.position);
    node.position.y += .08 * sin(t*3);
    draw(S.Halo,x,y+.09,z,radius*1.95,radius*1.95,c,strength * (.52+.34*pulse),0,true);
    if (kind === "aegis") {
      draw(S.Shield,x,y+1,z,1.55*radius,1.55*radius,c,strength*(.55+.21*pulse));
      draw(S.Rune,x,y+.08,z,1.52*radius,1.52*radius,c,.68*strength,-spin*.38,true);
    }
    if (kind === "haste") {
      draw(S.Vortex,x,y+.09,z,1.42*radius,1.42*radius,c,.74*strength,spin,true);
      const facing = actor.metadata.visualFacing;
      for (const side of [-1,1]) {
        point.set(x + .37*side*cos(facing), y+.35, z - .37*side*sin(facing));
        next.set(point.x-sin(facing)*2.65,y+.06,point.z-cos(facing)*2.65);
        if (actor.metadata.moving) ray(S.Shaft,point,next,.31,c,1.2*strength);
      }
    }
    if (kind === "storm") {
      for (let i = 0; i < 3; i++) {
        const a = spin + i*tau/3;
        point.set(x+sin(a)*radius, y+1.47, z+cos(a)*radius);
        draw(S.Halo,point.x,point.y,point.z,.85,.85,c,strength*1.4);
        for (let k = 1; k <= 6; k++) {
          const h = 1.47 + .22*sin(k * 8 + Math.floor(t * 14) + i) * sin(PI*k/6);
          next.set(x+sin(a+k*tau/18)*radius,y+h,z+cos(a+k*tau/18)*radius);
          ray(S.Spark,point,next,.14,c,1.8*strength);
          point.copyFrom(next);
        }
      }
      return;
    }
    for (let i = 0; i < (small ? 7 : 12); i++) {
      const u = (t * (kind === "fury" ? 1.45 : .53) + i * .377) % 1;
      const a = spin + i*2.4, r = (.86 + .15*cos(9*u+i)) * radius;
      const px = x+r*sin(a), pz = z+r*cos(a), py = y+.13+u*1.85;
      const f = sin(PI*u)*strength;
      if (kind === "fury") {
        draw(S.Fire,px,y+.44+u,pz,.31,.59,c,f,-.2);
        draw(S.Ember,px,py+.18,pz,.079,.17,0xffbb39,f*1.4);
      } else if (kind === "renewal") {
        draw(S.Leaf,px,py,pz,.11,.2,c,f,a);
        if (i%3 === 0) {
          draw(S.Spark,px,py+.32,pz,.115,.31,c,f*2);
          draw(S.Spark,px,py+.32,pz,.115,.31,c,f*2,PI/2);
        }
      } else if (kind === "frost") {
        draw(S.Ice,px,y+2-1.6*u,pz,.055,.12,0xb7f6ff,f,a);
      } else {
        draw(kind === "haste" ? S.Spark : S.Star,px,py,pz,.12,.23,c,f,kind === "haste" ? -1.13 : a);
      }
    }
  }

  function flash({x,z,actor,color:c,radius}: Flash, u: number) {
    const {draw} = batch!;
    const f = 1-u, extent = (radius ?? 2.45) * (1-f*f*f);
    draw(S.Wave,x,.105,z,extent*1.19,extent*1.19,c,1.26*f,0,true);
    draw(S.Vortex,x,.08,z,extent,extent,c,.69*f,u*3,true);
    if (actor && !actor.isDisposed()) {
      const p = actor.position;
      draw(S.Shaft,p.x,p.y+1.32,p.z,1.17,2.89,c,1.18*f);
      draw(S.Star,p.x,p.y+1.16,p.z,2.23,1.44,c,f*f*1.64);
    }
    const count = small ? 14 : 27;
    for (let i = 0; i < count; i++) {
      const a = tau*i/count;
      const d = extent * (.83+.16*cos(i*27));
      const px=x+d*sin(a), pz=z+d*cos(a);
      const y = .16 + sin(u*PI) * (radius ? .41 : 1.15+.81*sin(i*7));
      draw(radius ? S.Ice : S.Star,px,y,pz,.16,.34,c,f*1.2,a+u*2);
      if (radius) draw(S.Mist,px,y*.5,pz,.84,.51,0xb6efff,f*.62,a);
    }
  }

  function render(state: Snapshot | null) {
    const now = performance.now()/1000;
    if (state !== previous) sync(state, now);
    if (!active.size && !flashes.length) {
      if (painted && batch) {
        batch.begin();
        batch.finish();
        painted = false;
      }
      return;
    }
    batch ??= spriteBatch(scene,small);
    painted = true;
    batch.begin();
    for (const slot of active.values()) slot.actor ? highlight(slot,now) : hover(slot,now);
    for (let i = flashes.length-1; i >= 0; i--) {
      const u = (now - flashes[i].start) / .77;
      if (u >= 1) flashes.splice(i,1);
      else flash(flashes[i],u);
    }
    batch.finish();
  }
  return {render, flash: (event: Omit<Flash,"start">) => flashes.push({...event,start:performance.now()/1000})};
}
