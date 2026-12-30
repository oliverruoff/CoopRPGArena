import { Scene, ShaderMaterial, TransformNode, Vector3 as V } from "@babylonjs/core";
import { companion, companionMeshes, disposeCompanion, sheep, type Summon } from "./companions";
import { bindWings, crown, cyclone, flyingLinks, glyph, reflector } from "./sigils";
import { spriteBatch, Stamp as S } from "./spell-atlas";
import { smooth } from "./techniques";
import { setBattleDetail } from "./sculpt";
import { frostShield, sculptIce } from "./ice";

type Event = {
  sourceId?: string;
  targetId?: string;
  abilityId?: string;
  type: string;
  status?: string;
  x?: number;
  y?: number;
  z?: number;
  fromX?: number;
  fromZ?: number;
  summonId?: string;
};
type Status = { abilityId: string; sourceId: string; kind: "buff" | "debuff"; remaining: number | null; duration: number | null };
type Entity = {
  id: string;
  dead?: boolean;
  hp: number;
  shield?: number;
  iceBlocked?: boolean;
  activeEffects?: Status[];
  casting?: { abilityId: string; targetId: string | null } | null;
  summons?: Summon[];
  hiddenSummons?: string[];
};
type Snapshot = { players: Record<string, Entity>; enemies: Record<string, Entity>; matchState: string };
type Animation = { start: number; duration: number; draw: (u: number) => void; dispose?: () => void };
type Aura = {
  actor: TransformNode;
  update: (t: number, fx: Status) => void;
  finish: () => void;
  seen: number;
};
const { sin, cos, PI, floor, min, max } = Math,
  tau = 2 * PI;
const color = {
  wolf: 0xffcb71,
  spirit: 0x50ffef,
  ghoul: 0x64ceff,
  grounding: 0x66ccff,
  succubus: 0xff2581,
  circle: 0x7aff28,
  image: 0x87ceff,
};
const rnd = (i: number) => {
  const a = sin(i * 37.153) * 15632.117;
  return a - floor(a);
};
const raised = (p: V, y: number) => new V(p.x, p.y + y, p.z);
const point = (p: V, angle: number, r: number, y: number) => new V(p.x + sin(angle) * r, p.y + y, p.z + cos(angle) * r);
const clamp = (x: number) => max(0, min(1, x));

export function battleMagic(scene: Scene, actors: Map<string, TransformNode>, lowPower: boolean) {
  let small = lowPower;
  setBattleDetail(scene, small);
  // Share the atlas with the existing spell renderer. Separate budgets keep channels
  // and dispel cues readable even if a large pack fills the impact batch.
  const fx = spriteBatch(scene, small),
    { draw, ray } = fx;
  const transient: Animation[] = [];
  const statuses = new Map<string, Aura>();
  const pets = new Map<string, { node: TransformNode; seen: number; move: ReturnType<typeof companion> }>();
  const concealed = new Set<string>();
  const travel = new Map<string, { from: V; start: number; duration: number; height: number }>();
  let frame = 0,
    now = 0;
  const count = (n: number) => (small ? Math.ceil(n * 0.55) : n);
  const animate = (duration: number, draw: Animation["draw"], dispose?: () => void) => {
    if (transient.length >= (small ? 32 : 90)) transient.shift()?.dispose?.();
    transient.push({ start: performance.now() / 1000, duration, draw, dispose });
  };
  const stamp = (tile: S, p: V, r: number, c: number, a: number, angle = 0, floor = false, h = r) => {
    draw(tile, p.x, p.y, p.z, r, h, c, a, angle, floor);
  };
  const disk = (p: V, r: number, c: number, a: number, angle: number) => {
    draw(S.Rune, p.x, p.y + 0.069, p.z, r, r, c, a, angle, true);
    draw(S.Wave, p.x, p.y + 0.081, p.z, r * 1.163, r * 1.163, c, a * 0.56, -angle, true);
  };
  const visible = (id?: string) => {
    if (!id) return;
    const node = actors.get(id) ?? companionMeshes.get(id);
    return node && !node.isDisposed() && node.isEnabled() ? node : undefined;
  };
  // The atlas spark fades at both ends. Extend neighbouring segments into each
  // other for connected strands instead of a dotted beam on long casts.
  const strand = (tile: S, a: V, b: V, width: number, c: number, alpha: number) => {
    ray(tile, V.Lerp(a, b, -0.55), V.Lerp(a, b, 1.55), width, c, alpha);
  };
  // Keep the tell legible in a short landscape viewport without inflating
  // nearby effects when players zoom in to inspect the models.
  function readableScale(p: V, pixels: number) {
    const camera = scene.activeCamera!;
    const units = 2 * Math.tan(camera.fov * 0.5) * V.Distance(camera.globalPosition, p);
    return max(1, min(1.86, (units * pixels) / max(1, window.innerHeight)));
  }

  function scatter(at: V, c: number, tile: S = S.Spark, n = 19, r = 1.35) {
    const p = at.clone();
    animate(0.75, (u) => {
      const f = 1 - u,
        d = (1 - f ** 3) * r;
      for (let i = 0; i < count(n); i++) {
        const a = i * 2.39,
          b = d * (0.37 + 0.63 * rnd(i + 78)),
          h = rnd(i + 62);
        const size = (tile === S.Smoke ? 0.76 : tile === S.Star ? 0.35 : 0.118) * (0.39 + 0.61 * rnd(i + 21));
        draw(
          tile,
          p.x + sin(a) * b,
          p.y + h * sin(0.91 * PI * u) * r,
          p.z + cos(a) * b,
          size,
          size * (tile === S.Spark ? 2.45 : 1),
          c,
          f * 1.24,
          a + u * 2,
        );
      }
    });
  }

  function discharge(a: V, b: V, c: number, branches: boolean) {
    animate(0.359, (u) => {
      const f = 1 - u,
        seed = 13 * floor(8 * u),
        n = small ? 7 : 12;
      let last = a;
      for (let i = 1; i <= n; i++) {
        const v = i / n,
          d = sin(PI * v);
        const next = V.Lerp(a, b, v);
        next.x += d * (rnd(i + seed) - 0.5) * 0.81;
        next.z += d * (rnd(i + seed + 8) - 0.5) * 0.79;
        next.y += d * (rnd(i + seed + 27) - 0.38) * 0.96;
        strand(S.Spark, last, next, 0.166, c, f * 2.09);
        if (!small) strand(S.Shaft, last, next, 0.049, 0xccfaff, f * 1.95);
        stamp(S.Halo, next, 0.53, c, f * 0.95);
        if (branches && i % 4 === 2) {
          const tip = point(next, i, 0.72, 0.56 * rnd(i + seed));
          ray(S.Spark, next, tip, 0.084, c, f * 1.66);
          ray(S.Spark, tip, point(tip, i + 1, 0.31, -0.34), 0.048, c, f);
        }
        last = next;
      }
      stamp(S.Star, b, 1.4, c, f * 1.36, u);
    });
  }

  function soul(a: V, dest: TransformNode, c: number, life: number, sway = 1) {
    animate(life, (u) => {
      if (dest.isDisposed() || !dest.isEnabled()) return;
      const end = raised(dest.position, 1.17);
      const n = count(18);
      for (let j = 0; j < n; j++) {
        const f = j / n,
          v = u * 1.3 - f * 0.32;
        if (v < 0 || v > 1) continue;
        const p = V.Lerp(a, end, v),
          arch = sin(v * PI);
        p.y += arch * (0.65 + 0.65 * sway);
        p.x += sin(v * tau) * arch * sway * 0.58;
        p.z += cos(v * tau) * arch * sway * 0.58;
        stamp(j === 0 ? S.Star : S.Mist, p, 0.35 - 0.21 * f, c, (1 - f) * 1.12, u * 6);
        if (!j) stamp(S.Halo, p, 0.93, c, 1.1);
      }
    });
  }

  function portal(p: V, exit: boolean) {
    animate(0.88, (v) => {
      const u = exit ? v : 1 - v,
        w = sin(v * PI) ** 0.53;
      const center = raised(p, 0.98);
      stamp(S.Smoke, center, 1.38 * w, 0x0d1523, 1.1, 0, false, 1.925 * w);
      stamp(S.Vortex, center, 1.038 * w, 0x72ff14, w, v * 7, false, 1.56 * w);
      stamp(S.Rune, center, 1.164 * w, 0x94ff58, w, -v * 4, false, 1.751 * w);
      disk(p, 1.31 + w * 0.45, 0xa7fb3b, w, v * 3);
      for (let i = 0; i < count(26); i++) {
        const a = i * 2.399 + u * 6,
          r = 0.14 + 1.238 * u;
        stamp(i % 3 === 0 ? S.Fire : S.Smoke, point(p, a, r, rnd(i + 10) * 2.12), 0.44, 0x91ff12, w * 0.83, a);
      }
    });
  }

  function royal(target: TransformNode) {
    const emblem = new TransformNode(target.name + "-crown", scene);
    crown(emblem);
    target.metadata.crownUntil = performance.now() + 1510;
    animate(
      1.51,
      (u) => {
        if (target.isDisposed() || !target.isEnabled()) {
          emblem.setEnabled(false);
          return;
        }
        const p = target.position;
        const fade = 1 - smooth((u - 0.74) / 0.26);
        emblem.position.copyFrom(p);
        const size = readableScale(p, 24);
        emblem.position.y += 1.82 + (1.265 + 0.33 * (size - 1)) * (1 - (1 - u) ** 1.92);
        emblem.rotation.set(-0.178, 2.14 * u + 0.31, 0.042 * sin(tau * u));
        emblem.scaling.setAll(smooth(u * 4) * fade * (1.17 + 0.12 * sin(PI * u)) * size);
        stamp(S.Halo, raised(emblem.position, 0.21), 1.358, 0xffb514, fade * 0.84);
        if (u > 0.39)
          for (let i = 0; i < count(21); i++) {
            const f = clamp((u - 0.39 - rnd(i + 21) * 0.219) * 2.48);
            stamp(
              S.Star,
              point(emblem.position, 2.39 * i, 0.32 + f * 0.654, rnd(i + 8) * 0.527 + f * 0.54),
              0.226,
              0xffdd66,
              sin(f * PI) * 1.136,
              u * 3 + i,
            );
          }
      },
      () => emblem.dispose(false, true),
    );
  }

  function removeChains(at: V) {
    for (let d = -1; d <= 1; d += 2) {
      const links = new TransformNode("broken-chain", scene);
      flyingLinks(links);
      animate(
        0.58,
        (u) => {
          links.position.set(at.x + d * (0.312 + u * 1.062), at.y + 0.263 + sin(u * PI) * 0.851, at.z + 0.126);
          links.rotation.set(u * 4, d * u * 6, u * 3);
          links.scaling.setAll(1 - u ** 3);
        },
        () => links.dispose(false, true),
      );
    }
  }

  function event(e: Event) {
    const source = visible(e.sourceId),
      victim = visible(e.targetId);
    const id = e.abilityId;
    if (e.status === "summon_attack" || e.status === "summon_fear") {
      const pet = visible(e.summonId);
      if (!pet || !victim) return;
      const kind = pet.metadata.kind as Summon["kind"];
      pet.metadata.attackAt = performance.now() / 1000;
      const fear = e.status === "summon_fear";
      if (kind === "image" || fear) soul(raised(pet.position, 1.36), victim, color[kind], 0.51, 0.34);
      else {
        const at = pet.position.clone(),
          c = color[kind];
        animate(0.331, (u) => {
          if (victim.isDisposed() || !victim.isEnabled()) return;
          const p = V.Lerp(at, victim.position, clamp(0.27 + 0.94 * u));
          const size = kind === "ghoul" ? 0.31 : 0.61;
          stamp(S.Cut, raised(p, 0.874), size, c, sin(u * PI), 0.71 + u * 1.171);
          if (kind === "succubus") ray(S.Spark, raised(at, 1.061), raised(p, 0.926), 0.095, c, sin(u * PI));
        });
        if (kind === "spirit" && source) soul(raised(pet.position, 0.713), source, 0x77ffd8, 0.56, 0.45);
      }
      return;
    }
    if (!source) return;
    if (e.status === "reflected" && victim) {
      discharge(raised(source.position, 1.03), raised(victim.position, 1.19), 0x92dbff, true);
      scatter(raised(source.position, 1.14), 0xcbefff, S.Ice);
    }
    if (e.status === "grounded" && victim) {
      const p = visible(e.summonId)?.position ?? new V(e.x ?? 0, source.position.y, e.z ?? 0);
      discharge(raised(victim.position, 1.13), raised(p, 1.067), 0x60dcff, true);
      scatter(raised(p, 0.67), 0xffb25d, S.Spark, 26);
    }
    if (e.type === "damage" && victim) {
      if (id === "priest_mind_flay") {
        stampPulse(victim, 0xdc65ff);
        victim.metadata.flayHit = performance.now() / 1000;
      }
      if (id === "deathknight_death_pact") stampPulse(source, 0xfd1336);
      if (
        (id === "priest_mind_flay" || id === "priest_shadow_word_pain") &&
        statuses.has(source.name + "|priest_vampiric_embrace")
      )
        soul(raised(victim.position, 1.035), source, 0xcc69ff, 0.64);
    }
    if (e.type === "heal" && id === "priest_vampiric_embrace" && victim && victim !== source)
      soul(raised(source.position, 1.174), victim, 0xd183ff, 0.432);
    if (e.type !== "cast_complete") return;

    if (id === "paladin_blessing_of_kings") royal(victim ?? source);
    if (id === "paladin_hand_of_freedom") removeChains((victim ?? source).position.clone());
    if (id === "rogue_blind" && victim) {
      const end = raised(victim.position, 1.42),
        from = raised(source.position, 1.031);
      scatter(end, 0xffbc47, S.Smoke, 25, 1.086);
      animate(0.427, (u) => {
        for (let i = 0; i < count(21); i++) {
          const f = clamp(u * 2 - rnd(i + 17) * 0.564);
          const p = point(V.Lerp(from, end, f), i * 2.39, 0.51 * f, 0.115 * sin(PI * f));
          stamp(S.Mist, p, 0.172, 0xffcb69, 1 - u);
        }
      });
    }
    if (id === "rogue_dismantle" && victim) scatter(raised(victim.position, 0.939), 0xffad48);
    if (id === "deathknight_death_pact") {
      const p = source.position.clone();
      for (let i = 0; i < 3; i++) soul(point(p, i * 2.09, 1.495, 1.2), source, 0xf9154c, 0.652 + i * 0.109);
    }
    if (e.fromX === undefined || e.fromZ === undefined || e.x === undefined || e.z === undefined) return;
    const from = new V(e.fromX, source.position.y, e.fromZ),
      dest = new V(e.x, e.y ?? source.position.y, e.z);
    if (id === "warlock_demonic_circle") {
      portal(from, false);
      portal(dest, true);
    }
    if (id === "druid_wild_charge" || id === "warrior_intervene") {
      // Form changes replace the character node while the leaf trail is still alive.
      const wild = id === "druid_wild_charge",
        form = source.metadata.form;
      const height = wild && form !== "bear" ? (form === "cat" ? 1.043 : 1.393) : 0;
      travel.set(source.name, { from, start: performance.now() / 1000, duration: wild ? 0.454 : 0.347, height });
      const c = wild ? (form === "cat" ? 0xffcc66 : form === "bear" ? 0xe29143 : 0x9dfa4b) : 0xffcf78;
      animate(0.661, (u) => {
        for (let i = 0; i < count(18); i++) {
          const q = clamp(u * 1.53 - i * 0.029);
          const p = V.Lerp(from, dest, q);
          p.y += 0.31 + sin(q * PI) * height;
          const r = 0.374 * rnd(i + 14);
          stamp(wild ? S.Leaf : S.Mist, point(p, i * 2.4, r, 0), wild ? 0.15 : 0.34, c, (1 - u) * 0.77, i + u * 3);
        }
      });
      scatter(dest, c, wild ? S.Leaf : S.Smoke, 14);
    }
  }
  function stampPulse(target: TransformNode, c: number) {
    animate(0.381, (u) => {
      if (target.isDisposed() || !target.isEnabled()) return;
      stamp(S.Vortex, raised(target.position, 1.24), 0.426 + 0.423 * u, c, 1 - u, u * PI);
      stamp(S.Halo, raised(target.position, 1.193), 0.935, c, 1.14 * (1 - u));
    });
  }

  // Authoritative effects determine all persistent graphics, including CC that ends
  // early (damage, a target dying, a hero changing form or leaving the arena).
  function aura(actor: TransformNode, id: string): Aura {
    const node = new TransformNode(actor.name + "-" + id, scene);
    const p = actor.position;
    const body = actor.metadata.rig;
    const height = actor.metadata.modelHeight ?? (actor.metadata.size * 1.585 || (actor.metadata.classId === "rogue" ? 1.53 : 2.08));
    let release = () => {};
    let update: Aura["update"] = () => {};
    switch (id) {
      case "warrior_spell_reflection": {
        reflector(node);
        update = (t) => {
          node.position.copyFrom(p);
          node.rotation.y = actor.rotation.y;
          node.scaling.setAll(1 + 0.049 * sin(6 * t));
          const center = point(p, node.rotation.y, -0.92, 1.08);
          stamp(S.Halo, center, 1.42, 0x91deff, 0.74);
          for (let i = 0; i < 5; i++) {
            const angle = t * 3 + i * 1.257;
            const v = point(center, node.rotation.y + PI * 0.5, 0.92 * sin(angle), 0.92 * cos(angle));
            stamp(S.Star, v, 0.234, 0xdaffff, 1.19, t);
          }
          if (body && !actor.metadata.action) {
            const shield = body.arms[0];
            shield.arm.rotation.set(0.99, -0.191, -0.222);
            shield.elbow.rotation.x = 0.15;
            shield.hand.rotation.set(-0.55, 0.29, 0.097);
          }
        };
        break;
      }
      case "warrior_intervene": {
        update = (t, status) => {
          const guard = visible(status.sourceId);
          if (!guard) return;
          const a = raised(guard.position, 1),
            b = raised(p, 0.78);
          ray(S.Shaft, a, b, 0.189, 0xffcb58, 0.87);
          stamp(S.Halo, V.Lerp(a, b, (t * 1.4) % 1), 0.581, 0xffcc66, 0.98);
          stamp(S.Shield, raised(p, 1.01), 0.934, 0xffbb33, 0.4 + 0.087 * sin(t * 6));
        };
        break;
      }
      case "hunter_hunters_mark":
      case "rogue_dismantle": {
        const disarm = id === "rogue_dismantle";
        glyph(node, disarm);
        if (disarm) {
          const weapons = actor
            .getChildMeshes()
            .filter(
              (mesh) =>
                mesh.isEnabled(false) &&
                !mesh.name.endsWith("-grip") &&
                (body?.arms.some(({ hand }: { hand: TransformNode }) => mesh.isDescendantOf(hand)) ||
                  mesh.name.includes("-archer-bow-rig") ||
                  /-weapon$|-axe$|-blade$/.test(mesh.name)),
            );
          for (const weapon of weapons) weapon.setEnabled(false);
          release = () => {
            for (const weapon of weapons) if (!weapon.isDisposed()) weapon.setEnabled(true);
            if (!actor.isDisposed() && actor.isEnabled()) scatter(raised(p, 0.935), 0xffbd61, S.Star, 8, 0.785);
          };
        }
        update = (t) => {
          const size = readableScale(p, disarm ? 21 : 24);
          const offset = disarm && statuses.has(actor.name + "|hunter_hunters_mark") ? 1 : 0;
          node.position.set(p.x, p.y + height + 0.176 + 0.092 * sin(t * 5.2), p.z);
          node.position.addInPlace(scene.activeCamera!.getDirection(V.Up()).scale((0.562 + offset) * size));
          node.scaling.setAll(size);
          node.lookAt(scene.activeCamera!.globalPosition);
          const glow = 0.626 + 0.115 * sin(t * 7);
          stamp(S.Halo, node.position, glow, disarm ? 0xff8a1f : 0xfe1708, 0.76);
        };
        break;
      }
      case "priest_vampiric_embrace": {
        // A faint rune lasts through the healing window. The full form is
        // shared with Mind Flay, so overlapping casts don't fight over the shader.
        update = (t) => {
          disk(p, 0.916, 0x7d1fff, 0.61, -t * 0.47);
        };
        break;
      }
      case "mage_frost_shield": {
        const shell = frostShield(node);
        const start = now;
        update = (t) => {
          const age = t - start;
          const scale = .68 + .32 * smooth(age / .21) + .016 * sin(age * 4);
          node.position.set(p.x, p.y + 1.15, p.z);
          node.scaling.setAll(scale);
          node.rotation.y = age * .28;
          shell.renderingGroupId = actor.metadata.behindDeck ? 2 : 0;
          if (age < .67) stamp(S.Shield, node.position, .94, 0x7ceeff, 1 - age / .67);
          for (let i = 0; i < count(9); i++) {
            const u = (rnd(i) + age * .52) % 1;
            const angle = i * 2.4 + age * .78;
            const height = 1.7 * (u - .5);
            const radius = Math.sqrt(1.3 ** 2 - height ** 2);
            const q = point(node.position, angle, scale * radius, scale * height);
            stamp(S.Ice, q, .085, 0x77ddff, sin(PI * u), sin(angle) * .5, false, .18);
            stamp(S.Star, q, .19, 0xe7ffff, sin(PI * u) ** 6, angle);
          }
        };
        break;
      }
      case "mage_frost_nova":
      case "mage_ice_block": {
        const block = id === "mage_ice_block";
        const ice = sculptIce(node, block);
        const size = actor.metadata.size ?? (actor.metadata.form === "bear" ? 1.25 : 1);
        const start = now;
        node.rotation.y = block ? .41 : 0;
        update = (t) => {
          node.position.copyFrom(p);
          node.position.y = actor.metadata.floorY ?? p.y;
          node.scaling.set(size, size * (.08 + .92 * smooth((t - start) / .18)), size);
          ice.renderingGroupId = actor.metadata.behindDeck ? 2 : 0;
          stamp(S.Halo, raised(node.position, .064), size * 1.36, 0x37baff, .74, 0, true);
          for (let i = 0; i < count(5); i++) {
            const u = (rnd(i) + t * .72) % 1;
            const a = i * 2.4 + u * .34;
            const h = size * (block ? 2.55 : 1.04) * u;
            stamp(S.Star, point(node.position, a, size * (block ? 1.13 : .85), h), .16, 0xcaffff, sin(PI * u), a);
          }
        };
        release = () => {
          if (!actor.isDisposed() && actor.isEnabled()) scatter(raised(p, block ? 1.25 : .38), 0x81edff, S.Ice, block ? 22 : 10, size);
        };
        break;
      }
      case "mage_polymorph": {
        const parts = actor.getChildren((n) => n !== actor.metadata.footingMesh && n.isEnabled(false));
        for (const item of parts) item.setEnabled(false);
        const bob = sheep(node);
        for (const mesh of node.getChildMeshes()) mesh.metadata = { entityId: actor.name };
        scatter(raised(p, 0.628), 0xeecaff, S.Smoke, 26, 1.218);
        release = () => {
          for (const item of parts) if (!item.isDisposed()) item.setEnabled(true);
          if (!actor.isDisposed() && actor.isEnabled()) scatter(raised(p, 0.72), 0xd8aeff, S.Mist);
        };
        update = (t) => {
          node.position.copyFrom(p);
          node.rotation.y = actor.rotation.y + 0.25 * sin(t * 4);
          bob(t);
          for (let i = 0; i < 3; i++)
            stamp(S.Star, point(p, t * 3 + i * 2.094, 0.55, 1.35 + 0.133 * sin(t * 5 + i)), 0.196, 0xb67aff, 0.93, t);
        };
        break;
      }
      case "rogue_blind": {
        update = (t) => {
          if (body) {
            body.chest.rotation.z = 0.257 * sin(t * 7.7);
            body.neck.rotation.x = 0.175 + 0.107 * sin(t * 8.3);
            body.neck.rotation.y = 0.27 * sin(t * 7.2);
            for (const { arm, elbow, d } of body.arms) {
              arm.rotationQuaternion = null;
              elbow.rotationQuaternion = null;
              arm.rotation.set(0.723, -0.3 * d, 0.178 * d);
              elbow.rotation.set(2.24, 0, -0.266 * d);
            }
          }
          for (let i = 0; i < 6; i++) {
            const a = t * 3.88 + (i * PI) / 3;
            const q = point(p, a, 0.541, height - 0.058 + 0.139 * cos(a));
            stamp(i % 2 ? S.Mist : S.Star, q, i % 2 ? 0.303 : 0.247, 0xffd238, 1.053, a);
          }
        };
        release = () => {
          if (body) for (const { elbow } of body.arms) elbow.rotation.z = 0;
        };
        break;
      }
      case "druid_cyclone": {
        cyclone(node);
        update = (t, status) => {
          const u = min(status.remaining ?? 1, (status.duration ?? 2.5) - (status.remaining ?? 1));
          const k = 0.253 + 0.747 * smooth(u * 3.5);
          node.position.copyFrom(p);
          node.rotation.y = t * 6.8;
          node.scaling.setAll(k);
          const lift = k * (0.92 + 0.19 * sin(t * 5.33));
          actor.position.y += lift;
          actor.rotation.y += t * 3.87;
          actor.metadata.footingMesh.position.y -= lift;
          actor.metadata.cycloneOffset = lift;
          for (let i = 0; i < count(25); i++) {
            const f = (t * 0.54 + i / 25) % 1,
              a = t * 7.45 - f * 2.95 + i * 2.37;
            const q = point(node.position, a, 0.37 + f * 0.835, 0.18 + f * 2.39);
            stamp(
              i % 4 === 0 ? S.Leaf : S.Mist,
              q,
              i % 4 === 0 ? 0.124 : 0.39,
              i % 4 === 0 ? 0x97ff36 : 0x98eee9,
              sin(f * PI) * 0.724,
              a,
            );
          }
          stamp(S.Vortex, raised(node.position, 0.133), 1.08, 0xa0ffe4, 0.89, -t * 4.93, true);
        };
        break;
      }
      case "paladin_hand_of_freedom": {
        bindWings(node);
        update = (t) => {
          node.position.copyFrom(p);
          node.rotation.y = actor.rotation.y;
          node.rotation.x = sin(t * 12) * 0.115;
          node.scaling.y = 1 + 0.168 * sin(t * 9.126);
          // Amber ribbons and white-hot sparks remain visible from a top-down camera.
          for (const d of [-1, 1]) {
            const n = count(18);
            let prev: V | undefined;
            for (let i = 0; i < n; i++) {
              const f = i / n,
                a = t * 7.82 + PI * d * 0.5 - f * 2.98;
              const q = point(p, a, 0.677 + 0.15 * f, 0.23 + 0.674 * f + 0.092 * cos(t * 5));
              stamp(S.Mist, q, 0.24 - 0.115 * f, 0xff6314, (1 - f) * 0.881, a);
              if (prev) ray(S.Spark, prev, q, 0.119, 0xffc33e, 1 - f);
              else stamp(S.Star, q, 0.396, 0xffe055, 1.29, t);
              prev = q;
            }
          }
          disk(p, 0.883, 0xfea012, 0.872, t * 1.208);
          for (let i = 0; i < 5; i++) {
            const u = (t * 1.158 + i * 0.199) % 1;
            const v = point(p, i * 1.256, 0.412 + 0.295 * u, 0.136 + u);
            stamp(S.Spark, v, 0.055, 0xffd146, sin(PI * u), 0.097, false, 0.248);
          }
        };
        break;
      }
      case "deathknight_death_pact": {
        update = (t) => {
          const beat = (t * 1.201) % 1;
          const chest = raised(p, 1.13);
          stamp(S.Vortex, chest, 0.569, 0xfa0026, 0.627 * (1 - beat), t * 2.56);
          stamp(S.Rune, raised(p, 0.079), 0.738, 0xdc1538, 0.935 - 0.375 * beat, t * 0.735, true);
          for (let i = 0; i < 6; i++) {
            const u = (beat + i * 0.167) % 1;
            const q = point(p, i * 1.05, 0.32 + u * 0.284, 1.336 - u);
            stamp(S.Ember, q, 0.124, 0xff0030, 1 - u);
          }
        };
        break;
      }
    }
    return {
      actor,
      update,
      seen: -1,
      finish() {
        release();
        node.dispose(false, true);
      },
    };
  }

  function channel(actor: TransformNode, cast: NonNullable<Entity["casting"]>) {
    const p = actor.position;
    if (cast.abilityId === "priest_mind_flay") {
      const victim = visible(cast.targetId ?? "");
      if (!victim) return;
      const end = raised(victim.position, victim.metadata.size * 1.12 || 1.546);
      const n = small ? 11 : 21;
      const pulse = (now * 2) % 1;
      for (const d of [-1, 0, 1]) {
        const arm = actor.metadata.rig?.arms[d < 0 ? 0 : 1]?.hand as TransformNode | undefined;
        const start = arm ? arm.computeWorldMatrix(true).getTranslation() : raised(p, 1.204);
        let last = start;
        for (let i = 1; i <= n; i++) {
          const f = i / n,
            u = sin(PI * f),
            a = f * 9.618 - now * 6.047 + d * 2.094;
          const q = V.Lerp(start, end, f);
          q.y += u * (cos(a) * 0.249 + 0.174);
          q.x += sin(a) * 0.273 * u;
          q.z += cos(a) * 0.305 * u;
          const hit = max(0, 1 - Math.abs(f - pulse) * 8);
          strand(S.Shaft, last, q, 0.161, 0x8e1dfc, 0.935 + hit);
          if (!small || !d) strand(S.Spark, last, q, 0.048, 0xf5c4ff, 0.831 + hit);
          stamp(S.Mist, q, 0.166 + hit * 0.155, d ? 0x8f12eb : 0xd54bff, 0.556 + hit * 0.759);
          last = q;
        }
      }
      stamp(S.Vortex, end, 0.586, 0xb63aff, 0.93, -now * 4.86);
      stamp(S.Halo, end, 0.952, 0xdc62ff, 0.882 - 0.35 * pulse);
    }
    if (cast.abilityId === "deathknight_army_of_the_dead") {
      const pulse = (now * 2) % 1;
      disk(p, 2.088 + 0.164 * pulse, 0x4ab3ff, 0.973, -now * 0.612);
      disk(p, 1.45, 0x9063ff, 0.691, now * 0.932);
      stamp(S.Smoke, raised(p, 0.328), 2.402, 0x231045, 0.792, now * 0.604, true);
      const sword = point(p, actor.rotation.y, -0.603, 0.151);
      stamp(S.Halo, sword, 1.258, 0x1de4ff, 1.279 - pulse * 0.49);
      for (let i = 0; i < count(27); i++) {
        const f = (now * 0.862 + rnd(i)) % 1,
          a = i * 2.39 + f;
        const v = point(p, a, 1.957 - f * 1.23, 0.135 + f * 1.647);
        stamp(
          i % 3 === 0 ? S.Smoke : S.Spark,
          v,
          i % 3 === 0 ? 0.85 : 0.071,
          i % 3 === 0 ? 0x211159 : 0x50caff,
          0.853 * sin(PI * f),
          0.089,
          false,
          i % 3 === 0 ? 0.74 : 0.337,
        );
      }
    }
  }

  function spawn(owner: TransformNode | undefined, s: Summon) {
    const node = new TransformNode(s.id, scene);
    const move = companion(node, s, small);
    companionMeshes.set(s.id, node);
    if (!owner || concealed.has(s.id)) return { node, move, seen: frame };
    const at = node.position.clone(),
      c = color[s.kind];
    if (s.kind === "ghoul") {
      const start = point(owner.position, owner.rotation.y, -0.562, 0.815);
      discharge(start, raised(at, 0.159), c, true);
      scatter(at, 0x92644a, S.Smoke, 10, 0.63);
      scatter(at, c, S.Ice, 7, 0.712);
    } else if (s.kind === "image") {
      const center = owner.position.clone();
      animate(0.431, (u) => {
        for (let i = 0; i < count(9); i++) {
          const d = clamp(u * 1.816 - i * 0.057),
            q = V.Lerp(center, at, d);
          stamp(S.Mist, raised(q, 0.894), 0.451, c, 1 - u, 0, false, 1.119);
        }
      });
      scatter(at, c, S.Ice, 14);
    } else scatter(at, c, s.kind === "wolf" ? S.Smoke : S.Star);
    return { node, move, seen: frame };
  }
  function dismiss(node: TransformNode) {
    const p = node.position.clone(),
      kind = node.metadata.kind as Summon["kind"];
    const c = color[kind];
    if (kind === "ghoul") {
      scatter(p, 0x795536, S.Smoke, 15, 0.942);
      scatter(p, 0xc0ad9a, S.Ice, 9, 0.68);
    } else if (kind === "wolf") {
      for (const mesh of node.getChildMeshes()) mesh.isPickable = false;
      animate(
        0.671,
        (u) => {
          node.rotation.z = smooth(u * 2.14) * 1.48;
          node.position.y = p.y + 0.306 * smooth(u * 2.16) - 0.648 * smooth((u - 0.654) * 2.89);
        },
        () => node.dispose(false, true),
      );
      return;
    } else if (kind !== "circle") scatter(raised(p, 0.768), c, kind === "image" ? S.Ice : S.Mist, 16);
    disposeCompanion(node);
  }

  function petAura(p: V, kind: Summon["kind"], angle: number) {
    const t = now,
      c = color[kind];
    if (kind === "grounding") {
      const center = raised(p, 1.385 + 0.078 * sin(t * 4));
      stamp(S.Halo, center, 0.678, c, 0.981);
      disk(p, 1.123, c, 0.768, -t * 0.613);
      for (let i = 0; i < 3; i++) {
        const q = point(p, t * 3.391 + i * 2.094, 0.496, 0.915 + 0.303 * sin(t * 7 + i));
        ray(S.Spark, center, q, 0.096, c, 1.472);
        stamp(S.Spark, q, 0.096, c, 1.012, 0.03, false, 0.276);
      }
    }
    if (kind === "spirit") {
      const tail = point(p, angle, 1.019, 0.594);
      stamp(S.Halo, raised(p, 0.737), 1.36, c, 0.463);
      for (let i = 0; i < 5; i++) {
        const u = (t * 1.778 + i * 0.197) % 1;
        stamp(S.Mist, point(tail, angle, u * 0.683, u * 0.749), 0.272, c, 1 - u);
      }
    }
    if (kind === "circle") {
      const center = raised(p, 0.054);
      stamp(S.Halo, center, 1.946, c, 0.593, 0, true);
      stamp(S.Vortex, center, 0.745, c, 0.815, t * 0.826, true);
      stamp(S.Rune, raised(p, 0.082), 1.224, c, 0.612, -t * 0.397, true);
      for (let i = 0; i < count(19); i++) {
        const a = i * 2.39 + t * 0.32,
          u = (rnd(i) * 2 + t * 0.956) % 1;
        stamp(
          i % 3 ? S.Spark : S.Fire,
          point(p, a, 0.893 + 0.053 * sin(t * 5 + i), 0.109 + u * 0.823),
          i % 3 ? 0.046 : 0.147,
          0x7dff18,
          sin(PI * u),
          0.112 * sin(i + t),
          false,
          i % 3 ? 0.123 : 0.296,
        );
      }
    }
  }

  const persistent = new Set([
    "mage_frost_nova",
    "mage_frost_shield",
    "mage_ice_block",
    "warrior_spell_reflection",
    "warrior_intervene",
    "hunter_hunters_mark",
    "priest_vampiric_embrace",
    "mage_polymorph",
    "rogue_dismantle",
    "rogue_blind",
    "druid_cyclone",
    "paladin_hand_of_freedom",
    "deathknight_death_pact",
  ]);
  function shadowForm(actor: TransformNode, info: Entity) {
    const meta = actor.metadata;
    const active = !info.dead && info.hp > 0 && (info.casting?.abilityId === "priest_mind_flay" ||
      info.activeEffects?.some(s => s.abilityId === "priest_vampiric_embrace" && (s.remaining ?? 0) > 7.8));
    if (!active && !meta.umbra) return;
    if (active) {
      meta.umbra ??= { begin: now, last: now };
      meta.umbra.last = now;
    }
    const { begin, last } = meta.umbra;
    const amount = info.dead ? 0 : smooth((now - begin) / .16) * (1 - smooth((now - last) / .44));
    const mats: ShaderMaterial[] = meta.shadowMaterials ??= actor.getChildMeshes()
      .map(m => m.material)
      .filter((m): m is ShaderMaterial => m instanceof ShaderMaterial && m.name.endsWith("-paint"));
    for (const mat of mats) mat.setFloat("shadowForm", amount);
    if (!active && amount <= 0) {
      meta.umbra = undefined;
      return;
    }
    const p = actor.position;
    for (const d of [-1, 1]) {
      const eye = point(point(p, actor.rotation.y, -.201, 1.621), actor.rotation.y + PI * .5, d * .078, 0);
      stamp(S.Halo, eye, .208, 0xe687ff, 1.91 * amount);
    }
    for (let i = 0; i < count(15); i++) {
      const f = (now * .71 + rnd(i)) % 1, angle = i * 2.39 + now * 2;
      const q = point(p, angle, .329 + .398 * f, f * 1.92);
      stamp(S.Smoke, q, .62, 0x7613db, sin(PI * f) * .816 * amount, angle);
      if (i % 3 === 0) stamp(S.Spark, q, .091, 0xd079ff, sin(PI * f) * amount, angle, false, .291);
    }
  }

  function track(info: Entity) {
    const actor = visible(info.id);
    if (actor?.metadata?.classId === "priest") shadowForm(actor, info);
    if (info.dead || info.hp <= 0) return;
    const t = now;
    for (const s of info.summons ?? []) {
      let pet = pets.get(s.id);
      if (!pet) {
        pet = spawn(actor, s);
        pets.set(s.id, pet);
      }
      if (!pet.node.isEnabled()) {
        pet.node.position.set(s.position.x, s.position.y ?? 0, s.position.z);
        pet.node.setEnabled(true);
      }
      pet.seen = frame;
      pet.move(t, s);
      petAura(pet.node.position, s.kind, pet.node.rotation.y);
    }
    if (!actor) return;
    const dash = travel.get(info.id);
    if (dash) {
      const v = clamp((t - dash.start) / dash.duration);
      const q = actor.position;
      if (dash.height) {
        const lift = sin(PI * v) * dash.height;
        q.y += lift;
        actor.metadata.footingMesh.position.y -= lift;
      }
    }
    for (const status of info.activeEffects ?? []) {
      const id = status.abilityId;
      if (!persistent.has(id)) continue;
      if (id === "mage_frost_shield" && (status.kind !== "buff" || (info.shield ?? 0) <= 0 ||
          info.iceBlocked || (status.remaining ?? 0) <= 0)) continue;
      const key = info.id + "|" + id;
      let slot = statuses.get(key);
      if (slot?.actor !== actor) {
        slot?.finish();
        slot = aura(actor, id);
        statuses.set(key, slot);
      }
      if (slot.seen === frame) continue;
      slot.seen = frame;
      slot.update(t, status);
    }
    if (info.casting) channel(actor, info.casting);
    const hit = now - (actor.metadata.flayHit ?? -2);
    if (hit < 0.147) {
      const shake = sin((hit * PI) / 0.147);
      if (actor.metadata.rig) actor.metadata.rig.neck.rotation.x += 0.216 * shake;
      else actor.rotation.x += 0.045 * shake;
    }
  }

  function travelPosition(id: string, current: { x: number; z: number }) {
    const dash = travel.get(id);
    if (!dash) return;
    const f = smooth((performance.now() / 1000 - dash.start) / dash.duration);
    return { x: dash.from.x + (current.x - dash.from.x) * f, z: dash.from.z + (current.z - dash.from.z) * f };
  }

  function nameHeight(info: Entity, node: TransformNode, base: number) {
    let height = base;
    const mark = info.activeEffects?.some((s) => s.abilityId === "hunter_hunters_mark");
    const disarmed = info.activeEffects?.some((s) => s.abilityId === "rogue_dismantle");
    if (mark || disarmed) {
      const up = scene.activeCamera!.getDirection(V.Up());
      const size = readableScale(node.position, mark ? 24 : 21);
      height += (size * (mark && disarmed ? 2.24 : 1.23)) / max(0.4, up.y);
    }
    if (node.metadata.crownUntil > performance.now()) height = max(height, 3.126 + readableScale(node.position, 24));
    return height;
  }

  function restore() {
    // Undo visual displacement before visibility, terrain, controls and lerps run.
    for (const { actor } of statuses.values()) {
      if (actor.isDisposed()) continue;
      const lift = actor.metadata.cycloneOffset;
      if (lift) {
        actor.position.y -= lift;
        actor.rotation.y -= now * 3.87;
        actor.metadata.footingMesh.position.y += lift;
        actor.metadata.cycloneOffset = 0;
      }
    }
  }
  function render(snapshot: Snapshot | null, reduceDetail = false) {
    small = lowPower || reduceDetail;
    setBattleDetail(scene, small);
    frame++;
    now = performance.now() / 1000;
    fx.begin();
    const enabled = snapshot && snapshot.matchState !== "lobby";
    if (enabled) {
      for (const p of Object.values(snapshot.players)) track(p);
      for (const e of Object.values(snapshot.enemies)) track(e);
    }
    concealed.clear();
    if (enabled)
      for (const p of Object.values(snapshot.players)) {
        for (const id of p.hiddenSummons ?? []) {
          concealed.add(id);
          const pet = pets.get(id);
          if (!pet) continue;
          pet.node.setEnabled(false);
          pet.seen = frame;
        }
      }
    for (const [key, slot] of statuses) {
      if (slot.seen === frame) continue;
      slot.finish();
      statuses.delete(key);
    }
    for (const [id, dash] of travel) if (!enabled || now - dash.start >= dash.duration) travel.delete(id);
    for (const [id, pet] of pets) {
      if (pet.seen === frame) continue;
      if (enabled && pet.node.isEnabled()) dismiss(pet.node);
      else disposeCompanion(pet.node);
      pets.delete(id);
      companionMeshes.delete(id);
    }
    for (let i = transient.length - 1; i >= 0; i--) {
      const seq = transient[i],
        u = (now - seq.start) / seq.duration;
      if (!enabled || u >= 1) {
        seq.dispose?.();
        transient.splice(i, 1);
      } else seq.draw(max(0, u));
    }
    fx.finish();
  }
  return { event, restore, render, travelPosition, nameHeight };
}
