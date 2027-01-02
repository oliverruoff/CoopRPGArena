import { type Mesh, TransformNode } from "@babylonjs/core";
import { RaidMotion } from "./raid-foes-motion";
import { Sculpt, type Point } from "./sculpt";

export const sides = [-1, 1], tau = 2 * Math.PI;
export const night = "#150f21", basalt = "#322b40", iron = "m#434359", steel = "m#96acc9";
export const brass = "m#ba692c", gold = "m#ffc064", bone = "#ffe4b2";
export const magma = "g#fa400d", sun = "g#ffb72a", white = "g#fff7b2", cyan = "g#38f7ff";

// Coordinates in the drawings are local metres for a unit-size actor. The
// feet remain siblings of the sternum so their position does not change
// as the torso winds into a strike. Hands and ornaments follow the chest.
type Pose = (part: Mesh, frame: Rig) => void;
export class Rig {
  private readonly joints: {part: Mesh; pose: Pose}[] = [];
  private readonly sternum: TransformNode;
  readonly motion: RaidMotion;
  readonly flying: boolean;
  readonly armored: boolean;
  readonly wingbeat: number;
  t = 0;
  stride = 0;
  cycle = 0;
  load = 0;
  hit = 0;
  bob = 0;
  heat = 0;
  inferno = 0;

  constructor(readonly root: TransformNode, readonly size: number, readonly elite: boolean,
              readonly kind:string) {
    this.motion = new RaidMotion(root);
    this.flying = ["spire_moth","spire_mothqueen","spire_owl","spire_eagle"].includes(kind);
    this.armored = ["spire_knight","spire_crown","spire_blade"].includes(kind);
    this.wingbeat = kind==="spire_moth" ? 9.8 : kind==="spire_mothqueen" ? 6.7 : kind==="spire_owl" ? 4.1 : 5.2;
    this.sternum = new TransformNode(root.name+"-sternum",root.getScene());
    this.sternum.parent = root;
    this.sternum.position.y = .79 * size;
    for (const char of root.name) this.t = (this.t * 37 + char.charCodeAt(0)) % 127;
  }

  part(name: string, [x, y, z]: Point, draw: (s: Sculpt) => void, pose?: Pose) {
    const sculpt = new Sculpt(this.root, name);
    draw(sculpt);
    const part = sculpt.finish();
    const leg = name.endsWith("-leg");
    if (!leg) part.parent = this.sternum;
    part.position.set(x * this.size, (leg ? y : y-.79) * this.size, z * this.size);
    part.scaling.setAll(this.size);
    part.metadata = {baseY: part.position.y};
    if (pose) this.joints.push({part, pose});
    if (name.endsWith("glow")) part.isPickable = false;
    return part;
  }

  // Pre-build the second-phase geometry outside combat. It adds no draws,
  // shadows or pick targets before the server announces a phase change.
  reveal(phase: 2 | 3, name: string, origin: Point, draw: (s: Sculpt) => void, pose?: Pose) {
    const part = this.part(name + "-glow", origin, draw, (p, frame) => {
      const progress = phase === 2 ? frame.heat : frame.inferno;
      p.isVisible = progress > .01;
      if (!p.isVisible) return;
      p.scaling.setAll(this.size * progress * (1 + .21 * Math.sin(progress * Math.PI)));
      pose?.(p, frame);
    });
    part.isVisible = false;
  }

  animate() {
    const {root, size, sternum, motion} = this;
    const scene = root.getScene();
    let x = root.position.x, z = root.position.z;
    const tick = scene.onBeforeRenderObservable.add(() => {
      if (root.metadata.fallen) return;
      const dt = Math.max(.001, Math.min(.08, scene.getEngine().getDeltaTime() / 1000));
      const distance = Math.min(7 * dt, Math.hypot(root.position.x - x, root.position.z - z));
      x = root.position.x;
      z = root.position.z;
      this.stride += (Math.min(1, distance / (dt * 2.4)) - this.stride) * Math.min(1, dt * 13);
      this.cycle += distance * 4.6 / size;
      const phase = root.metadata.raidPhase ?? 1;
      this.heat = Math.min(1, Math.max(0, this.heat + (phase >= 2 ? 1 : -1) * dt * 1.65));
      this.inferno = Math.min(1, Math.max(0, this.inferno + (phase >= 3 ? 1 : -1) * dt * 1.65));
      this.t += dt * (1 + this.heat * .28 + this.inferno * .32);
      motion.update(dt,this.armored && this.kind!=="spire_crown" ? 1 : undefined);
      const {side,cast,wind,drive,strike,recoil,stun} = motion;
      const gait = this.stride*Math.sin(this.cycle);
      this.load = cast+.868*wind;
      this.hit = strike;
      const float = this.flying
        ? .104-.098*Math.cos(this.t*this.wingbeat-.54)+.186*cast-.091*strike
        : .057*gait*gait+.023*Math.sin(this.t*2.36);
      this.bob = float+.046*wind-.061*drive-.099*stun;
      sternum.rotation.set(.133*this.load-.233*drive-.249*stun-.068*this.stride,
        .119*gait+side*(.43*drive-.386*wind-.127*cast-.073*recoil),
        -.051*gait+side*(.072*wind-.061*strike));
      sternum.position.set(.047*gait*size,(.79+this.bob)*size,
        (.062*this.load-(this.flying?.322:.142)*drive)*size);
      for (const {part, pose} of this.joints) {
        part.position.y = part.metadata.baseY;
        pose(part, this);
      }
    });
    root.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(tick));
  }
}

export function step(side: number, span = .5): Pose {
  return (part, rig) => {
    const lift = Math.max(0,side*Math.cos(rig.cycle))*rig.stride;
    const brace = side*rig.motion.side*(.107*rig.hit-.081*rig.load);
    part.rotation.x = side*Math.sin(rig.cycle)*rig.stride*span - .092*lift + brace;
    part.position.y = part.metadata.baseY + (.086*lift-.015*rig.stride)*rig.size;
  };
}

export function swing(side: number, reach = 1): Pose {
  return (part, {cycle, stride, t, motion, armored}) => {
    const {cast,wind,strike,drive,recoil} = motion;
    const action = side===motion.side
      ? .981*wind+(armored?.244:.548)*strike-.185*recoil
      : .337*wind-.236*strike;
    part.rotation.x = (.08*Math.sin(t*2.4+side)-side*Math.sin(cycle)*stride*.267
      + .703*cast + action)*reach;
    part.rotation.y = side*(.224*drive-.187*wind+.047*cast);
    part.rotation.z = side*(.075 + .362*cast + .291*wind + .058*Math.sin(t*2+side));
  };
}

export function mirror(side: number, points: Point[]): Point[] {
  return points.map(([x, y, z]) => [x * side, y, z]);
}

export function gem(s: Sculpt, color: string, [x, y, z]: Point, r: number, h = r * 1.5, lean = 0) {
  s.loft(color, [[y - h, .001, .001, x - lean * .4, z], [y - h * .12, r, r * .8, x, z],
    [y + h * .38, r * .82, r * .65, x + lean * .33, z], [y + h, .001, .001, x + lean, z]], 10, .78);
}

export function hoop(s: Sculpt, color: string, [x, y, z]: Point, radius: number, width: number,
  horizontal = false, start = 0, end = tau) {
  const n = Math.max(5, Math.ceil(26 * Math.abs(end - start) / tau));
  const path: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (end - start) * i / n;
    const d = radius * Math.cos(a);
    path.push([x + radius * Math.sin(a), y + (horizontal ? 0 : d), z + (horizontal ? d : 0)]);
  }
  s.tube(color, path, width, 8, 1);
}

export function eyes(s: Sculpt, glow: string, spread: number, y: number, z: number, r: number) {
  for (const d of sides) {
    const angle: Point = [0, -d * .26, d * .32];
    s.orb(night, [d * spread, y, z], [r * 1.43, r * .85, r * .66], angle, 13);
    s.orb(glow, [d * spread, y, z - r * .39], [r, r * .43, r * .52], angle, 13);
    s.orb(white, [d * (spread - r * .23), y, z - r * .85], [r * .34, r * .27, r * .16], angle, 9);
  }
}

// Loft a tapered membrane along a spine. Each rib is an ellipse spanning
// two contour points, so wings and petals have volume even seen from above.
export function vane(s: Sculpt, color: string, ribs: [Point, Point][], thickness = .025) {
  const [a, b] = ribs[Math.floor(ribs.length / 2)];
  const from = ribs[0][0], to = ribs[ribs.length - 1][0];
  if ((to[0] - from[0]) * (b[1] - a[1]) > (to[1] - from[1]) * (b[0] - a[0])) thickness *= -1;
  s.surface(color, ribs.length, 8, (i, j) => {
    const [a, b] = ribs[i], angle = tau * j / 8;
    const f = .5 + .5 * Math.cos(angle);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f + Math.sin(angle) * thickness];
  });
}

// A single rotating mesh carries staggered clinkers, sparks and trails.
export function sparks(rig: Rig, y: number, radius: number, color: string, n = 12) {
  rig.part("embers-glow", [0, y, 0], s => {
    for (let i = 0; i < n; i++) {
      const a = tau * i / n;
      const r = radius * (.86 + .15 * Math.cos(i * 5));
      const h = Math.sin(i * 2.1) * .19;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      const size = .016 + .012 * Math.sin(i * 7) ** 2;
      s.tube(i % 3 ? color : white, [[x, h + .08, z], [x, h, z], [x + .14 * Math.sin(a), h - .11, z - .14 * Math.cos(a)]],
        [.001, size, .001], 6, 1);
    }
  }, (p, {t, size, load}) => {
    p.rotation.y = -t * .81 - load * 1.2;
    p.position.y += size * (.09 * Math.sin(t * 2.1) + load * .4);
    p.scaling.setAll(size * (1 + .11 * Math.sin(t * 3.2)));
  });
}
