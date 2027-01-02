import { visuals } from "./visuals";
import type { Danger } from "./danger";
import { Scene, TransformNode, Vector3 as V } from "@babylonjs/core";
import { spriteBatch, Stamp as S } from "./spell-atlas";
import { frostVortex } from "./frost-vortex";
import { techniques, type Technique } from "./techniques";

const tau = Math.PI * 2;
// Stable emission offsets for the lifetime of a particle.
const offsets = Float32Array.from({ length: 512 }, (_, i) => {
  const a = Math.sin(i * 17.167 + 3.4) * 1345.98;
  return a - Math.floor(a);
});
const rand = (i: number) => offsets[i & 511];
const sat = (x: number) => Math.min(1, Math.max(0, x));
type Sequence = { start: number; life: number; paint: (t: number) => void };

export function spellEffects(scene: Scene, small: boolean) {
  const batch = spriteBatch(scene, small);
  const vortex = frostVortex(scene,small);
  const { draw, ray } = batch;
  const live: Sequence[] = [];
  const portents = new Map<TransformNode, Danger>();
  const fields = new Map<TransformNode, { type: string; r: number }>();
  const limit = small ? 28 : 80;
  function add(life: number, paint: Sequence["paint"]) {
    if (live.length >= limit) live.shift();
    live.push({ life, paint, start: performance.now() });
  }
  let active = false;
  scene.onBeforeRenderObservable.add(() => {
    if (!active && !live.length && !fields.size && !portents.size) return;
    active = !!(live.length || fields.size || portents.size);
    const now = performance.now();
    batch.begin();
    // Draw the gameplay boundaries first, even during heavy burst damage.
    for (const [root, { type, r }] of fields) {
      const p = root.position;
      draw(
        type === "consecration" ? S.Rune : S.Wave,
        p.x,
        p.y + 0.055,
        p.z,
        r * 1.14,
        r * 1.14,
        fieldColor(type),
        0.68,
        now * 0.00031,
        true,
      );
    }
    if (visuals.runes) for (const [root,zone] of portents) crown(root,zone,now*.001);
    for (let i = live.length - 1; i >= 0; i--) {
      const t = (now - live[i].start) / live[i].life;
      if (t >= 1) live.splice(i, 1);
      else live[i].paint(t);
    }
    for (const [root, data] of fields) field(root.position, data.type, data.r, now * 0.001);
    batch.finish();
  });
  const num = (n: number) => (small ? Math.ceil(n * 0.48) : n);
  const glow = (p: V, size: number, c: number, a: number) => draw(S.Halo, p.x, p.y, p.z, size, size, c, a);
  function flight(start: V, target: TransformNode | null, end: V, id: string, ms: number) {
    const fire = id === "mage_fireball" || id === "mage_meteor" || id === "warlock_immolate" || id === "warlock_summon_imp",
      frost = id === "mage_frostbolt" || id === "shaman_frost_shock";
    const arrow = id.startsWith("hunter_"),
      meteor = id === "mage_meteor";
    const color = parseInt(techniques[id].tint.slice(1), 16);
    const scale = meteor ? 2 : fire ? 1 : frost ? 0.89 : arrow ? 0.4 : 0.62;
    const dest = end.clone();
    const point = (t: number) => {
      const p = V.Lerp(start, dest, sat(t));
      p.y += Math.sin(t * Math.PI) * (meteor ? 0 : arrow ? 0.34 : 0.53);
      if (id === "mage_arcane_missiles") p.x += Math.sin(t * Math.PI) * 0.72;
      return p;
    };
    add(ms + 180, (v) => {
      const t = (v * (ms + 180)) / ms;
      if (target && !target.isDisposed() && t <= 1) dest.copyFrom(target.position);
      dest.y = (target && !target.isDisposed() ? target.position.y : end.y) + (meteor ? 0.18 : 1.04);
      const head = point(Math.min(1, t));
      const n = num(arrow ? 9 : 26);
      for (let i = n; i >= 1; i--) {
        const f = i / n,
          u = t - f * Math.min(0.73, 490 / ms);
        if (u < 0 || u > 1) continue;
        const p = point(u),
          a = rand(i) * tau + t * 3;
        const drift = scale * f * (fire ? 0.49 : 0.27);
        p.x += Math.sin(a) * drift;
        p.z += Math.cos(a) * drift;
        p.y += drift * (fire ? 1.1 : Math.sin(2 * a));
        const size = scale * (0.52 - 0.31 * f) * (0.6 + rand(i + 8) * 0.65);
        if (fire) {
          draw(S.Smoke, p.x, p.y + 0.13, p.z, size * 2, size * 2, 0x632941, (1 - f) * 0.24, a);
          draw(S.Fire, p.x, p.y, p.z, size, size * 1.14, f > 0.36 ? 0xff2703 : 0xff720a, (1 - f) * 0.81, a);
          draw(S.Spark, p.x + drift, p.y + rand(i) * 0.45, p.z, 0.046, 0.16, 0xffac32, 1 - f, a);
        } else {
          draw(S.Mist, p.x, p.y, p.z, size, size, color, (1 - f) * 0.75, a);
          if (!arrow && i % 3 === 0) draw(frost ? S.Ice : S.Star, p.x, p.y, p.z, 0.058, 0.15, color, 1 - f, a);
        }
      }
      if (t > 1) return;
      glow(head, 1.48 * scale, color, 0.98);
      const tail = point(Math.max(0, t - 0.11));
      if (arrow) {
        const dir = head.subtract(tail).normalize();
        ray(S.Arrow, head.subtract(dir.scale(1.03)), head.add(dir.scale(0.16)), 0.095, 0xf2bc74, 1);
        ray(S.Spark, head.subtract(dir.scale(2.5)), head, 0.11, color, 1.38);
      } else if (frost) {
        const dir = head.subtract(tail).normalize();
        for (let i = -1; i <= 1; i++) {
          const base = head.subtract(dir.scale(i === 0 ? 1.5 : 1.13));
          base.y += i * 0.26;
          ray(S.Ice, base, head.add(dir.scale(0.41)), i === 0 ? 0.19 : 0.09, i === 0 ? 0x5cffff : 0x358aff, 1);
        }
        draw(S.Star, head.x, head.y, head.z, 0.5, 0.5, 0xbfffff, 1.15, t * 8);
      } else {
        const r = scale * (0.5 + 0.035 * Math.sin(t * 56));
        draw(S.Ember, head.x, head.y, head.z, r, r, fire ? 0xff800a : color, 1.35, t * 9);
        draw(S.Vortex, head.x, head.y, head.z, r * 1.28, r * 1.28, color, 1.35, -t * 11);
        glow(head, r, fire ? 0xffe256 : 0xffffff, 1.4);
      }
    });
  }
  function breath(origin: V, facing: number, fire: boolean, radius: number, angle: number) {
    const p = origin.clone();
    if (!fire) vortex(p,facing,radius,angle);
    const n = num(fire?96:74),
      duration = fire ? 910 : 925;
    add(duration, (t) => {
      for (let i = n - 1; i >= 0; i--) {
        const u = (t - (i / n) * 0.42) / 0.58;
        if (u < 0 || u > 1) continue;
        const spread = (((i * 0.618034) % 1) - 0.5) * angle;
        const a = facing + spread;
        const d = 0.34 + (radius - 0.34) * (1 - (1 - u) ** 1.37) * (0.91 + 0.09 * rand(i + 63));
        const x = p.x + Math.sin(a) * d,
          z = p.z + Math.cos(a) * d;
        const y = p.y + 1.23 - u * 0.85 + Math.sin(i * 31 + u * 5) * u * 0.59;
        const r = (0.34 + u * 1.09) * (0.86 + 0.24 * rand(i + 4)),
          f = sat((1 - u) * 3);
        if (fire) {
          if (i % 3 === 0) draw(S.Smoke, x, y + 0.48, z, r * 1.5, r * 1.5, 0x522138, 0.45 * f, i + u);
          draw(S.Fire, x, y, z, r, r * 1.29, u > 0.42 ? 0xff3005 : 0xff750e, 0.49 * f, i + u * 4);
          draw(S.Spark, x, y + u * 1.4, z, 0.043, 0.19, 0xffb52b, f, i + u * 5);
        } else {
          const swirl = i*2.39996 + u*6.7;
          const arc = facing + .5*angle*Math.cos(swirl) * (.5+.5*rand(i));
          const px = p.x + Math.sin(arc)*d, pz = p.z + Math.cos(arc)*d;
          const py = p.y + 1.17 + u*(Math.sin(swirl)*.96-.19);
          draw(S.Mist, x, y, z, r*.65, r*.52, 0x268bea, .16*f, i+u*3);
          draw(S.Ice, px,py,pz, .035 + u*.054, .095 + .22*u, 0xbaffff, f, swirl+u*4);
          if (i%5===0) draw(S.Star,px,py,pz,.16,.16,0xeaffff,f*1.3,swirl);
        }
      }
    });
  }
  function bolt(start: V, end: V, c: number, heal = false, storm = false) {
    const dest = end.add(V.Up());
    const steps = num(24);
    add(storm ? 810 : heal ? 690 : 395, (t) => {
      if (storm) t = .48*t+.32*(.5+.5*Math.sin(29*t));
      let p = start;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps,
          q = V.Lerp(start, dest, f);
        const s = Math.sin(f * Math.PI);
        if (heal) {
          q.y += s * (1.1 + 0.2 * Math.sin(f * 9 - t * 8));
          q.x += s * 0.25 * Math.cos(f * 9 - t * 8);
        } else {
          const k = i + Math.floor(t * 7) * 53;
          q.x += s * (rand(k) - 0.5) * 0.8;
          q.y += s * (rand(k + 12) - 0.5) * 0.9;
          if (i % 5 === 0) ray(S.Spark, p, p.add(new V(rand(k) * 1.5 - 0.75, rand(k + 2), 0.6)), 0.08, c, 1 - t);
        }
        const mid = V.Lerp(p, q, 0.5),
          d = q.subtract(p);
        const a = mid.subtract(d),
          b = mid.add(d);
        ray(S.Spark, a, b, 0.37, c, 0.56 * (1 - t));
        ray(S.Spark, a, b, 0.095, c, (heal ? 0.95 : 1.9) * (1 - t));
        if (heal) glow(q, 0.46, c, sat(1 - Math.abs(t - f) * 4));
        p = q;
      }
    });
  }
  // The server supplies one link per healed unit, including a self-cast.
  // A crest reaches the next chest just as the following link leaves it.
  function chainHeal(from: TransformNode | undefined, to: TransformNode, index: number) {
    const hop = 220, arrival = (index + 1) * hop, life = arrival + 570;
    const aqua = 0x11dfff, mint = 0x43ffac, pearl = 0xcaffef;
    const scale = 1 - index * .1;
    const previous = V.Zero(), point = V.Zero(), a = V.Zero(), b = V.Zero();
    add(life, t => {
      const age = t * life - arrival;
      if (age < -hop || to.isDisposed() || !to.isEnabled()) return;
      const p = to.position;
      if (from && from !== to && !from.isDisposed() && from.isEnabled() && age < hop) {
        // Follow both players while they move. Bend across the line of travel
        // so the water still has a visible arc when the camera is overhead.
        const q = from.position, dx = p.x - q.x, dz = p.z - q.z;
        const distance = Math.max(.1, Math.hypot(dx, dz));
        const bend = (index % 2 ? -1 : 1) * Math.min(.13, .85 / distance);
        const travel = 1 + age / hop, steps = num(22);
        for (let i = 0; i <= steps; i++) {
          const f = Math.min(i / steps, travel);
          const arch = Math.sin(Math.PI * f), phase = f * 11 - travel * 5;
          const side = bend * arch * (1 + .26 * Math.cos(phase));
          V.LerpToRef(q, p, f, point);
          point.x += dz * side;
          point.z -= dx * side;
          point.y += 1.15 + arch * (.61 + Math.min(.8, distance * .095) + .17 * Math.sin(phase));
          const strength = scale * sat(1 - (travel - f) * .78) * sat(2 - travel);
          if (i && strength > 0) {
            // Overlap the soft ends to make one continuous stream.
            V.LerpToRef(previous, point, -.72, a);
            V.LerpToRef(previous, point, 1.72, b);
            ray(S.Shaft, a, b, .43, aqua, .86 * strength);
            ray(S.Spark, a, b, .12, mint, 1.68 * strength);
            if (i % 2 === 0) {
              const spray = phase + i * 2.4;
              draw(S.Star, point.x + .21 * Math.cos(spray), point.y + .31 * Math.sin(spray),
                point.z + .2 * Math.sin(phase), .14, .21, pearl, strength, spray);
            }
          }
          if (f >= travel) break;
          previous.copyFrom(point);
        }
        if (age < 0) {
          glow(point, 1.15 * scale, mint, 1.12);
          draw(S.Vortex, point.x, point.y, point.z, .41, .41, aqua, 1.32, travel * 9);
          draw(S.Star, point.x, point.y, point.z, .6, .6, pearl, 1.7, travel * 3);
        }
      }
      if (age < 0) return;
      const u = age / 570, fade = (1 - u) * scale, r = scale * (.45 + 1.1 * (1 - (1 - u) ** 3));
      draw(S.Wave, p.x, p.y + .09, p.z, r, r, mint, fade, 0, true);
      draw(S.Vortex, p.x, p.y + .16, p.z, r * .8, r * .8, aqua, fade, -u * 4, true);
      for (let i = 0; i < num(12); i++) {
        const angle = i * 2.4 + u * 3, radius = r * (.4 + rand(i) * .38);
        const x = p.x + radius * Math.sin(angle), z = p.z + radius * Math.cos(angle);
        const y = p.y + .28 + (1.2 + rand(i + 8)) * Math.sin(u * 2.4);
        draw(S.Halo, x, y, z, .34, .34, mint, fade);
        draw(S.Star, x, y, z, .11, .26, pearl, fade, angle);
      }
    });
    return arrival;
  }
  // The transformed rigs have branches and wings instead of weapon joints.
  function druidFocus(actor: TransformNode, tree: boolean) {
    const local = tree ? new V(0, 1.35, -.73) : new V(0, 1.88, -.65);
    return V.TransformCoordinates(local, actor.computeWorldMatrix(true));
  }
  function druidShift(actor: TransformNode, tree: boolean, entering: boolean) {
    const color = tree ? 0x54f582 : 0x8288ff, tip = tree ? 0xffdb79 : 0x9feaff;
    const n = num(tree ? 30 : 24);
    add(entering ? 860 : 630, t => {
      if (actor.isDisposed() || !actor.isEnabled()) return;
      const {x,y,z} = actor.position;
      const u = entering ? t : 1 - t, spread = 1 - (1 - u) ** 3;
      const fade = Math.sin(Math.PI * t), radius = .64 + 1.12 * spread;
      draw(S.Rune, x,y+.08,z, radius,radius,color,.77*fade,u*1.7,true);
      draw(S.Wave, x,y+.11,z, radius*1.22,radius*1.22,tip,(1-t)*.89,-u,true);
      if (!tree) {
        // A fan of luminous feathers opens behind each real wing.
        const yaw = actor.rotation.y, dx = Math.cos(yaw), dz = -Math.sin(yaw);
        for (let i=0;i<7;i++) {
          const angle = .76 - i*.18 + .52*(1-spread);
          const reach = spread * (1.87 - i*.098);
          for (let side=-1;side<=1;side+=2) {
            const r = side*(.27 + reach*Math.cos(angle));
            const px = x+r*dx-.13*dz, pz = z+r*dz+.13*dx, py = y+1.37+reach*Math.sin(angle);
            draw(S.Leaf,px,py,pz,.106,.5*spread,color,.88*fade,side*(angle-1.6));
            draw(S.Star,px,py,pz,.23,.23,tip,fade,angle+u);
          }
        }
      }
      for (let i=0;i<n;i++) {
        const v = sat((u-.24*rand(i))/.76), a = i*2.4 + (tree ? 4.3 : -2.7)*v;
        const d = (.41 + .92*rand(i+9)) * (.3+.7*Math.sin(v*2.53));
        const px=x+d*Math.sin(a), pz=z+d*Math.cos(a), py=y+.08+v*(1.55+1.56*rand(i+24));
        const alpha = Math.sin(v*Math.PI);
        draw(tree ? S.Leaf : S.Star,px,py,pz,.095,.21,i%4 ? color : tip,alpha,a+v*3);
        draw(S.Halo,px,py,pz,.41,.42,color,.57*alpha);
      }
    });
  }
  function bloom(actor: TransformNode, target: TransformNode) {
    const mint = 0x62ffa4, pink = 0xff91b7, pollen = 0xffef89;
    if (actor !== target) bolt(druidFocus(actor,true), target.position, mint, true);
    add(880,t => {
      if (target.isDisposed() || !target.isEnabled()) return;
      const {x,y,z} = target.position;
      const open = 1-(1-sat(t*2.2))**3, fade = 1-t*t;
      // Two offset whorls unfold under the ally before the pollen rises.
      for (let i=0;i<12;i++) {
        const outer = i%2===0;
        const angle = i*tau/12 + (outer ? .32 : -.32)*t;
        const d = (.18 + .58*open)*(outer ? 1 : .68);
        draw(S.Leaf,x-d*Math.sin(angle),y+.08,z+d*Math.cos(angle),
          .32*open,d*.91,outer ? mint : pink,fade,angle,true);
      }
      draw(S.Wave,x,y+.1,z,.45+open,.45+open,mint,.8*fade,0,true);
      draw(S.Star,x,y+1.23,z,.84,1.08,pollen,1.22*(1-t)**3,.1);
      for (let i=0;i<num(22);i++) {
        const u=sat((t-rand(i+32)*.28)*1.38), a=i*2.4+u*1.83;
        const r=(.49+rand(i)*.59)*(1-.56*u);
        const px=x+Math.sin(a)*r, pz=z+Math.cos(a)*r, py=y+.21+u*(1.25+1.43*rand(i+6));
        const alpha=Math.sin(Math.PI*u);
        draw(i%3 ? S.Star : S.Leaf,px,py,pz,.105,.17,i%3 ? pollen : pink,alpha,a+u*2);
        draw(S.Halo,px,py,pz,.39,.39,mint,alpha*.67);
      }
    });
  }
  function starfire(center: V) {
    const p = center.add(new V(0,1.05,0)), sky = p.add(new V(1.34,6.65,-.87));
    const ice = 0x9fe7ff, violet = 0x855bff;
    add(720,t => {
      // A slanted pillar and two braided tails converge on the target.
      const fade = 1-t, flash = fade**4;
      const end = V.Lerp(sky,p,sat(t*8));
      ray(S.Shaft,sky,end,.79,violet,1.53*flash);
      ray(S.Spark,sky,end,.23,ice,1.7*flash);
      draw(S.Star,end.x,end.y,end.z,1.15,1.45,ice,1.6*flash,t*1.9);
      draw(S.Vortex,p.x,p.y,p.z,1.16,1.16,violet,fade**2,t*6);
      draw(S.Wave,p.x,p.y-.96,p.z,.48+1.22*(1-flash),.48+1.22*(1-flash),ice,fade,t,true);
      for (let i=0;i<num(24);i++) {
        const v = i/num(24), a = v*9-t*7+i*Math.PI, d = v*.73;
        const q = V.Lerp(end,sky,v);
        draw(S.Star,q.x+Math.sin(a)*d,q.y,q.z+Math.cos(a)*d,.13,.25,ice,flash*(1-v),a);
        const yaw = i*2.4, r = (.52+rand(i))*(1-fade**3);
        const px=p.x+r*Math.sin(yaw), pz=p.z+r*Math.cos(yaw), py=p.y+(rand(i+4)-.42)*2*r-t*t*.61;
        draw(S.Spark,px,py,pz,.058,.27,i%3 ? ice : violet,fade,yaw);
        if (i%2===0) draw(S.Star,px,py,pz,.22,.22,ice,fade,t*3);
      }
    });
  }
  function holyShock(center: V, healing: boolean) {
    const p = center.clone();
    const gold = healing ? 0xffec94 : 0xffa01b;
    add(610, t => {
      const fade = 1 - t, flare = fade ** 3, radius = .32 + 1.31 * (1 - flare);
      const y = p.y + 1.25;
      draw(S.Halo, p.x, y, p.z, 2.2, 2.2, gold, flare);
      draw(S.Star, p.x, y, p.z, 2.3, 2.3, gold, 1.7 * flare, healing ? 0 : Math.PI / 4);
      draw(healing ? S.Rune : S.Wave, p.x, p.y + .08, p.z, radius, radius, gold, fade, t, true);
      if (!healing) draw(S.Shaft, p.x, y + 2.4, p.z, .65, 5, gold, 2 * flare);
      for (let i = 0; i < num(14); i++) {
        const angle = i * 2.4 + (healing ? 2 * t : 0);
        const d = radius * (.45 + .62 * rand(i));
        const x = p.x + d * Math.cos(angle), z = p.z + d * Math.sin(angle);
        if (healing) {
          const h = p.y + t * (2 + 1.6 * rand(i + 12));
          draw(S.Shaft, x, h, z, .17, .85, gold, fade);
          draw(S.Star, x, h + .25, z, .26, .26, 0xfffce5, fade, angle);
        } else {
          draw(S.Spark, x, y + (rand(i + 24) - .5) * 2 * d, z, .085, .54, gold, fade, angle);
        }
      }
    });
  }
  function flash(center: V, c: number, crit: boolean, heal: boolean) {
    const p = center.add(V.Up());
    add(crit ? 490 : 315, (t) => {
      const fade = 1 - t,
        r = (crit ? 1.45 : 0.78) * (0.65 + t);
      glow(p, r, c, fade * 0.9);
      draw(S.Star, p.x, p.y, p.z, r, r * 0.68, c, fade, heal ? 0 : 0.65);
      for (let i = 0; i < num(crit ? 12 : 5); i++) {
        const a = i * 2.4,
          d = r * (1 - fade ** 3) * rand(i + 4);
        draw(
          heal ? S.Star : S.Spark,
          p.x + Math.sin(a) * d,
          p.y + (heal ? t : Math.cos(a) * d),
          p.z,
          0.06,
          0.19,
          c,
          fade,
          -a,
        );
      }
    });
  }
  function impact(center: V, skill: Technique, id: string, facing: number) {
    const p = center.clone(),
      { effect: e, radius: r } = skill;
    const c = parseInt(skill.tint.slice(1), 16),
      auto = id.endsWith("_auto");
    const fire = e === "flame" || id === "shaman_searing_totem",
      ice = e === "frost";
    const healing = ["mend", "tide", "leaf", "haste", "totem"].includes(e) && !fire;
    const holy = ["seal", "sun", "ward", "shield", "trap"].includes(e);
    const shadow = ["blink", "shade", "curse", "venom"].includes(e);
    const cut = ["steel", "shot", "talon", "knives"].includes(e);
    const persistent = [
      "mage_blizzard",
      "druid_starfall",
      "hunter_arrow_barrage",
      "mage_flamestrike",
      "paladin_consecration",
    ].includes(id);
    const n = num(auto ? 5 : persistent ? 15 : cut ? 12 : r > 3 ? 36 : 20);
    const h = r > 2.5 || e === "quake" ? 0.14 : 0.94;
    add(auto ? 310 : cut ? 445 : holy || healing ? 1180 : 870, (t) => {
      const fade = 1 - t,
        u = 1 - fade ** 3,
        alpha = fade ** 1.4 * (persistent ? 0.54 : 1);
      const x = p.x,
        y = p.y,
        z = p.z;
      const size = r * (0.2 + 0.8 * u);
      if (!auto && !cut && !persistent) {
        draw(
          e === "leaf" || e === "tide"
            ? S.Vortex
            : holy || healing
              ? S.Rune
              : shadow || e === "wind"
                ? S.Vortex
                : S.Wave,
          x,
          y + 0.087,
          z,
          size * 1.1,
          size * 1.1,
          c,
          alpha * 0.94,
          t * 1.6,
          true,
        );
        draw(S.Halo, x, y + 0.07, z, r * 1.48, r * 1.48, c, alpha * 0.72, 0, true);
      }
      if (id === "priest_resurrection" || id === "paladin_lay_on_hands") {
        // Light gathers at the ally, then unfurls to both sides.
        for (const sign of [-1, 1])
          for (let i = 0; i < num(10); i++) {
            const f = i / num(10);
            const dx = sign * u * (0.28 + f * 1.52);
            draw(
              S.Cut,
              x + dx,
              y + 1.16 + u * f * 1.06,
              z,
              0.23,
              0.8 - f * 0.36,
              c,
              alpha * 0.85,
              -sign * (0.36 + f * 0.79),
            );
          }
      }
      if (e === "leaf" || e === "tide") {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i * tau) / 3;
          draw(S.Cut, x + Math.sin(a) * r * 0.36, y + 0.68, z + Math.cos(a) * r * 0.36, r * 0.32, 1.21, c, alpha, a);
        }
      } else if (holy || e === "stars" || healing) {
        draw(S.Shaft, x, y + 2, z, r * 0.53, 3.8, c, alpha * 0.86);
        draw(S.Star, x, y + 1.5, z, 1.3, 1.3, c, alpha, t * 0.52);
        if (e === "ward") draw(S.Shield, x, y + 1, z, 1.16, 1.16, c, fade);
      }
      if (id === "paladin_divine_storm" || id === "warrior_whirlwind" || id === "rogue_blade_flurry") {
        for (let i = 0; i < 3; i++) {
          const a = t * tau * 2.35 + (i * tau) / 3;
          draw(S.Cut, x, y + 0.6 + i * 0.21, z, size, size, c, alpha, a, true);
        }
      }
      if (cut || e === "wind") {
        const angle = (id.length % 2 ? 1 : -1) * (0.75 - 0.39 * t);
        draw(S.Cut, x, y + h, z, size * 0.5, size, c, alpha, angle);
      }
      for (let i = 0; i < n; i++) {
        const f = rand(i + 5),
          a = 2.4 * i + facing + (healing || shadow || e === "wind" ? t * 3 : 0);
        const d = (0.22 + f * 0.78) * size;
        const px = x + d * Math.sin(a),
          pz = z + d * Math.cos(a);
        const py = y + h + (0.2 + rand(i) * 0.92) * Math.sin(t * Math.PI);
        if (fire || shadow) {
          const w = (0.32 + 0.54 * f) * (0.5 + u);
          draw(S.Smoke, px, py + 0.23, pz, w, w, shadow ? c : 0x5a1921, fade * 0.68, i + t * 2);
          draw(fire ? S.Fire : S.Vortex, px, py, pz, w * 0.81, w * 1.23, c, alpha, i + t * 5);
          draw(S.Spark, px, py + t * 1.56, pz, 0.04, 0.16, fire ? 0xffcb49 : c, fade, a);
        } else if (ice) {
          draw(S.Mist, px, y + h, pz, 0.82, 0.82, c, fade * 0.55, i + t);
          draw(S.Ice, px, py, pz, 0.06 + f * 0.12, 0.16 + f * 0.43, c, fade, i + t * 4);
          if (i % 3 === 0) draw(S.Star, px, py, pz, 0.36, 0.36, 0xcaffff, alpha, t);
        } else if (healing || holy || e === "stars") {
          const rise = (e === "stars" ? 1 - t : t) * (1.6 + f * 2.1);
          draw(e === "leaf" ? S.Leaf : S.Star, px, y + rise, pz, 0.14, 0.23, c, fade, i + t * 4);
          draw(S.Halo, px, y + rise, pz, 0.37, 0.37, c, alpha * 0.62);
        } else {
          draw(S.Spark, px, py, pz, 0.035 + 0.04 * f, 0.12 + 0.35 * f, c, fade, -a + t);
          if (!auto && i % 3 === 0) draw(S.Mist, px, y + h, pz, 0.65, 0.56, c, alpha * 0.42, i + t);
        }
      }
    });
  }
  function fieldColor(type: string) {
    if (type === "cinnamon_roll") return 0xffb640;
    return type === "flamestrike"
      ? 0xff4608
      : type === "starfall"
        ? 0x8980ff
        : type === "consecration"
          ? 0xffb329
          : type === "volley"
            ? 0xf9bd53
            : 0x65ceff;
  }
  function field(p: V, type: string, r: number, time: number) {
    if (type === "cinnamon_roll") {
      draw(S.Halo, p.x, p.y + 0.06, p.z, 1.8, 1.8, 0xff9a27, 0.62, 0, true);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + time, f = (time * 0.57 + i / 9) % 1;
        const x = p.x + 0.62 * Math.cos(a), z = p.z + 0.62 * Math.sin(a);
        draw(S.Star, x, p.y + 1.65 * f, z, 0.16, 0.21, 0xffdf83, Math.sin(Math.PI * f), a);
      }
      return;
    }
    const fire = type === "flamestrike",
      stars = type === "starfall",
      holy = type === "consecration",
      arrows = type === "volley";
    const c = fieldColor(type);

    if (visuals.runes) {
      draw(S.Rune, p.x, p.y+.069, p.z, r*.94, r*.94, c, .52, time*.37, true);
      for (let i=0; i<8; i++) {
        const a=i*tau/8+time*.37;
        draw(S.Star,p.x+Math.cos(a)*r*.9,p.y+.09,p.z+Math.sin(a)*r*.9,.27,.15,c,.88,-a,true);
      }
    }
    draw(S.Vortex, p.x, p.y + 0.066, p.z, r, r, c, 0.42, -time * 0.72, true);
    const n = num(stars ? 39 : 28);
    for (let i = 0; i < n; i++) {
      const t = (rand(i) + time * (holy ? 0.58 : fire ? 0.91 : 1.24)) % 1;
      const a = i * 2.4 + (arrows || holy || fire ? 0 : time * 0.26),
        d = r * Math.sqrt(rand(i + 38)) * 0.9;
      const x = p.x + Math.sin(a) * d,
        z = p.z + Math.cos(a) * d;
      const y = p.y + (fire || holy ? t * 1.3 : 4.7 * (1 - t));
      const f = Math.sin(t * Math.PI);
      if (fire || holy) {
        draw(fire ? S.Fire : S.Star, x, y, z, fire ? 0.65 : 0.17, fire ? 1 : 0.32, c, f * 0.84, i + t);
        draw(S.Halo, x, p.y + 0.14, z, 1.2, 1.2, c, 0.44 * f);
      } else {
        const tile = arrows ? S.Arrow : stars ? S.Star : S.Ice;
        draw(tile, x, y, z, arrows ? 0.11 : 0.14, arrows ? 0.71 : 0.38, c, f, arrows ? 3.14 : stars ? 0.25 : 0.41);
        draw(S.Spark, x, y + 0.32, z, 0.13, 0.86, c, f, stars ? 0.25 : 0);
        if (!arrows) draw(S.Mist, x, p.y + 0.24, z, 0.94, 0.58, c, f * 0.35, i + t);
      }
    }
  }
  // Keep the 3D parts of warnings in the existing sprite batch. Any
  // interrupted cast loses its particles along with the ground mesh.
  function portent(root: TransformNode, zone: Danger) {
    if (!/^boss_(geyser|crash|time_lock|paradox|eclipse|vortex|dive)$/.test(zone.abilityId || "")) return;
    portents.set(root,zone);
    root.onDisposeObservable.addOnce(() => portents.delete(root));
  }
  function crown(root: TransformNode, zone: Danger, time: number) {
    const {x,z}=root.position, key=zone.abilityId;
    const eclipse=key==="boss_eclipse", gravity=key==="boss_vortex";
    const clock=key==="boss_time_lock" || key==="boss_paradox";
    const tint=eclipse ? 0xffc457 : clock ? 0xf6a7ff : gravity ? 0xa53eff : 0x66efff;
    const rim=zone.innerRadius || zone.radius;
    const steps=num(eclipse ? 36 : 20);
    const p=sat(1-((root.metadata?.remaining ?? 0)-(time-(root.metadata?.sampleTime ?? time)))/(zone.duration||1));
    for(let i=0;i<steps;i++){
      const u=(rand(i)+time*(clock?.77:.95))%1;
      const a=i*tau/steps+(gravity ? u*3.1 : clock ? -time : time*.43);
      const r=gravity ? (1-u)*rim : eclipse ? rim+.17+rand(i+8)*.21 : rim*(.8+.16*rand(i+13));
      const height=(eclipse?1.5:gravity?1.9:.92)*u;
      const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
      const fade=Math.sin(u*Math.PI)*(.38+p*.52);
      draw(clock || gravity ? S.Star : S.Spark,px,.09+height,pz,.085,clock?.11:.32,tint,fade,gravity ? a : 0);
      if(eclipse || i%4===0) draw(S.Halo,px,.16,pz,.6,.54,tint,fade*.56);
    }
    if(gravity) draw(S.Vortex,x,.18,z,3.8,3.8,tint,.76,-time*2.7,true);
    if(clock) draw(S.Rune,x,.11,z,rim*.56,rim*.56,tint,.63,time*.52,true);
    if(key==="boss_crash" || key==="boss_dive") {
      const r=rim*(1-p)+.12;
      draw(S.Wave,x,3.2*(1-p)+.12,z,r,r,tint,.84,time,true);
    }
  }
  function ground(root: TransformNode, type: string, r: number) {
    fields.set(root, { type, r });
    root.onDisposeObservable.addOnce(() => fields.delete(root));
  }
  function step(pos: V, facing: number) {
    const p = pos.clone();
    add(360, (t) => {
      for (const d of [-1, 1]) {
        const x = p.x + Math.cos(facing) * d * 0.19,
          z = p.z - Math.sin(facing) * d * 0.19;
        draw(S.Mist, x, p.y + 0.21, z, 0.29, 0.45, 0x964eff, 0.62 * (1 - t), d * t);
        draw(S.Spark, x, p.y + 0.13, z, 0.096, 0.68, 0xbe89ff, 1 - t, -facing, true);
      }
    });
  }
  function channel(actor: TransformNode, ability: string, color: number, ms: number) {
    add(ms, (t) => {
      if (actor.isDisposed() || actor.metadata.castId !== ability) return;
      const p = actor.position;
      draw(
        S.Rune,
        p.x,
        p.y + 0.06,
        p.z,
        0.8 + 0.32 * t,
        0.8 + 0.32 * t,
        color,
        0.54 * Math.sin(t * Math.PI),
        t * 2,
        true,
      );
      draw(S.Vortex, p.x, p.y + 0.11, p.z, 1.1, 1.1, color, 0.38, -t * 5, true);
      if (ability === "druid_bloom" || ability === "druid_starfire") {
        const tree = ability === "druid_bloom", focus = druidFocus(actor,tree);
        const size = .19 + .51*t, tint = tree ? 0xffdd85 : 0xd7e6ff;
        glow(focus,1.6*size,color,1);
        draw(S.Star,focus.x,focus.y,focus.z,size,size,tint,1.15,t*2);
        for (let i=0;i<num(18);i++) {
          const u = (t*1.65+rand(i))%1, a = i*2.4+u*3.1, r = (1-u)*1.14;
          draw(tree ? S.Leaf : S.Star,focus.x+Math.sin(a)*r,focus.y+r*(tree ? -1 : 1),
            focus.z+Math.cos(a)*r,.08,.157,i%3 ? color : tint,Math.sin(Math.PI*u),a);
        }
      }
    });
  }
  // The main flash follows the brass accent. The trailing motes follow the
  // player, while the initial shockwave stays at the point of the level-up.
  function ascend(actor: TransformNode) {
    const origin = actor.position.clone();
    const gold = 0xffb120,
      lemon = 0xffed78;
    const n = num(38);
    add(2450, (t) => {
      if (actor.isDisposed() || !actor.isEnabled()) return;
      const { x, y, z } = actor.position;
      const peak = sat(t / 0.13) * (1 - sat((t - 0.13) / 0.48)) ** 2;
      const tail = sat((1 - t) * 2);
      const pulse = 1 - (1 - sat(t / 0.39)) ** 3;
      const radius = 0.6 + 2.85 * pulse;
      draw(S.Wave, origin.x, origin.y + 0.08, origin.z, radius, radius, gold, 1.35 * (1 - sat(t / 0.45)), 0, true);
      draw(S.Rune, x, y + 0.09, z, 1.65, 1.65, lemon, tail * 0.96, t * 1.35, true);
      draw(S.Halo, x, y + 0.12, z, 2.4, 2.4, gold, 0.78 * tail, 0, true);
      draw(S.Shaft, x, y + 2.48, z, 1.68, 4.6, lemon, peak * 1.25);
      draw(S.Star, x, y + 1.24, z, 3.8, 1.45, lemon, peak * 1.2);
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8 + t * 1.72;
        const h = 1.25 + 1.35 * rand(i);
        draw(S.Shaft, x + Math.cos(a) * 0.87, y + h, z + Math.sin(a) * 0.87, 0.18, h * 1.5, gold, peak + 0.19 * tail);
      }
      for (let i = 0; i < n; i++) {
        const f = rand(i + 8),
          u = sat((t - 0.22 * f) / (0.52 + 0.26 * rand(i)));
        if (u <= 0 || u >= 1) continue;
        const a = i * 2.4 + u * 3.5;
        const r = 0.54 + (0.68 + rand(i + 15)) * Math.sin(u * Math.PI);
        const px = x + r * Math.sin(a),
          pz = z + r * Math.cos(a),
          py = y + 0.18 + u * (2.6 + f * 2.3);
        const strength = Math.sin(u * Math.PI);
        const size = 0.1 + 0.26 * Math.sin(i + u * 8) ** 6;
        draw(S.Star, px, py, pz, size, size, lemon, strength * 1.4, u);
        draw(S.Spark, px, py - 0.12, pz, 0.042, 0.38, gold, strength, -0.4 * Math.cos(a));
      }
    });
  }
  // Paint from the server's frozen hit geometry, including the safe eye of a ring.
  function strike(zone: Danger, color: number) {
    const {x, z, radius, innerRadius = 0, school, abilityId = ""} = zone;
    const dx = (zone.fromX ?? x) - x, dz = (zone.fromZ ?? z) - z;
    const span = Math.hypot(dx, dz);
    const count = num(Math.min(56, Math.ceil(12 + 2.8 * radius + span * 1.4)));
    const big = abilityId.startsWith("boss_") || radius > 3;
    const life = big ? 750 : 490;
    const shard = school === "frost" ? S.Ice : school === "nature" ? S.Leaf :
      school === "arcane" ? S.Star : school === "fire" ? S.Fire :
      school === "shadow" ? S.Smoke : S.Spark;
    const height = big ? 2.35 : 1.24;
    // The negative sum of the two outward normals bisects the cone.
    // Keep flames inside its edges, including when it faces across ±π.
    const cone = zone.cone;
    const aim = cone ? Math.atan2(-cone[1]-cone[3], -cone[0]-cone[2]) : 0;
    const spread = cone ? Math.asin(sat(.5 * Math.hypot(cone[0]+cone[2], cone[1]+cone[3]))) : 0;
    if (school === "lightning") {
      const px = x + dx * .5 + innerRadius, pz = z + dz * .5;
      bolt(new V(px-.7, 9, pz+.5), new V(px, 0, pz), color, false, true);
    }
    add(life, t => {
      const fade = 1 - t, flash = sat(1 - t * 3);
      if (abilityId === "boss_geyser" && visuals.motion) {
        const crest=5.8*Math.sin(t**.76*Math.PI);
        for(let i=0;i<num(15);i++){
          const a=i*2.4+t*2.7;
          const h=crest*(.64+.48*rand(i));
          const r=.42+rand(i+12)*t*2.1;
          const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
          draw(S.Shaft,px,h*.5,pz,.36,h*.67,i%3 ? 0x1bbaff : 0xbaffff,.91*fade);
          draw(S.Mist,px,h,pz,.88,.53,0xafffff,.85*fade,a);
        }
      }
      if (span) {
        ray(S.Spark, new V(x,.32,z), new V(x+dx,.32,z+dz), .55*radius, color, flash*1.6);
        if (abilityId === "enemy_volley") {
          ray(S.Arrow, new V(x+dx*.32,.7,z+dz*.32), new V(x,.15,z), .19, 0xfff6b6, flash);
        }
      } else if (cone) {
        for (let i=-3; i<=3; i++) {
          const a = aim + i * spread * .3;
          const reach = radius * (.26 + .7 * sat(t * 3.2));
          ray(S.Fire, new V(x,1.12,z), new V(x+Math.cos(a)*reach,.25,z+Math.sin(a)*reach),
            .9, color, flash);
        }
      } else if (!innerRadius) {
        draw(S.Halo,x,.39,z,radius,1.35,color,flash*1.35);
        if (school === "physical") draw(S.Cut,x,.6,z,radius*.98,.71,color,fade*1.5,t*1.25-.8);
        if (school === "arcane" || school === "shadow")
          draw(S.Rune,x,.11,z,radius*.93,radius*.93,color,fade,t*1.3,true);
        draw(S.Wave,x,.14,z,radius*(.5+.54*t),radius*(.5+.54*t),color,fade*1.3,0,true);
      }
      for (let i=0; i<count; i++) {
        const a = cone ? aim + (rand(i + 73)*2 - 1)*spread
          : i * 2.4 + (school === "arcane" || school === "shadow" ? t*1.46 : 0);
        const along = (i+.5)/count;
        const u = sat((t - rand(i+23)*.1)*1.12);
        const r = innerRadius + (radius-innerRadius)*(.17+.78*rand(i+8))*
          (school === "shadow" ? 1-u*.72 : .54+.46*u);
        const px = x + dx*along + Math.cos(a)*r, pz = z + dz*along + Math.sin(a)*r;
        const h = height * (.48+.52*rand(i+41));
        const y = .17 + h * 4*u*(1-u);
        const w = (.115+rand(i+10)*.19)*(big ? 1.3 : 1);
        if (i%2 === 0) draw(S.Halo,px,.18,pz,.74,.62,color,flash*.81);
        if (school === "nature" || school === "frost") {
          ray(S.Ice,new V(px,.1,pz),new V(px+.28*Math.cos(a),y,pz+.28*Math.sin(a)),w,color,fade);
        }
        draw(shard,px,y,pz,shard === S.Spark ? .075 : w,w*1.84,color,fade*1.35,a+t*2);
      }
    });
  }

  function fallingMeteor(root: TransformNode, zone: Danger) {
    add(1000 * (zone.duration ?? 2), () => {
      if (root.isDisposed() || !root.metadata) return;
      const left = root.metadata.remaining - performance.now()/1000 + root.metadata.sampleTime;
      if (left <= 0 || left > .56) return;
      const t = left/.56;
      for (let i = 0; i < num(12); i++) {
        const k = t + i*.027;
        const size = zone.radius*.28*(1-i*.045);
        draw(i ? S.Fire : S.Ember,zone.x-4*k,.3+10*k,zone.z-3*k,size,size,
          i ? 0xff5d19 : 0xffd055, i ? .62 : 1.5, k*5);
      }
    });
  }

  function crest(root: TransformNode, zone: Danger) {
    const dx = zone.x - zone.fromX!,
      dz = zone.z - zone.fromZ!,
      span = Math.hypot(dx, dz);
    const travel = zone.travel!;
    add(1000 * ((zone.duration ?? 2.6) + travel + 0.2), () => {
      if (root.isDisposed() || !root.metadata) return;
      const now = performance.now() / 1000;
      const u = 1 - (root.metadata.remaining - now + root.metadata.sampleTime) / travel;
      if (u < 0 || u > 1) return;
      const x = zone.x - dx * (1 - u),
        z = zone.z - dz * (1 - u);
      for (let i = 0; i < num(54); i++) {
        const side = (rand(i) - 0.5) * zone.radius * 1.83;
        const t = (now * 2.35 + rand(i + 61)) % 1;
        const h = 1.65 * (1 - (side / zone.radius) ** 4) + Math.sin(Math.PI * t) * rand(i + 19) * 1.3;
        const along = 1.05 - 2.7 * t;
        const px = x + (dx * along - dz * side) / span,
          pz = z + (dz * along + dx * side) / span;
        if (zone.abilityId === "arena_vines") {
          draw(S.Leaf,px,h,pz,.28,.54,0x93ff4a,.95*(1-t),i+t*5);
          ray(S.Ice,new V(px,0,pz),new V(px+.28,h,pz),.19,0x4bdd57,.86*(1-t));
          continue;
        }
        draw(S.Mist, px, h, pz, 0.49, 0.58, 0x65dfff, 0.31 * (1 - t), i + t * 3);
        draw(S.Spark, px, h + 0.41, pz, 0.052, 0.23, 0xcbffff, 1 - t, i + t * 4);
      }
    });
  }
  function surge(zone: Danger) {
    const { x, z, abilityId: id, radius } = zone;
    const dx = (zone.fromX ?? x) - x,
      dz = (zone.fromZ ?? z) - z;
    const water = id === "arena_maelstrom",
      storm = id === "arena_tempest",
      vent = id === "arena_eruption";
    if (storm) {
      const center = new V(x, 0, z);
      bolt(center.add(new V(-0.8, 11, 0)), center, 0xadbaff, false, true);
      bolt(center.add(new V(1.7, 8, 0.45)), center, 0x478aff, false, true);
    }
    const n = num(dx || dz ? 96 : storm ? 14 : 40);
    add(1250, (t) => {
      for (let i = 0; i < n; i++) {
        const k = rand(i),
          a = i * 2.4 + t * (water ? 5 : 0.31);
        const u = (t - 0.23 * rand(i + 74)) / 0.77;
        if (u <= 0 || u >= 1) continue;
        const r = water ? (radius - 1) * (1 - 0.54 * u) : radius * (vent ? 0.68 : 0.92) * k;
        const px = x + dx * (i / n) + Math.sin(a) * r,
          pz = z + dz * (i / n) + Math.cos(a) * r;
        const py = 0.1 + (vent ? 5.8 : storm ? 1.25 : 2.1) * (0.35 + rand(i + 13) * 0.75) * Math.sin(u * Math.PI);
        const f = 1 - u;
        const c = water ? 0x27deff : storm ? 0xb7aeff : 0xff540c;
        if (vent || id === "arena_lava") {
          draw(S.Fire, px, py * 0.61, pz, 0.52, 0.99, c, f * 0.91, i + u * 2);
          if (i % 3 === 0) draw(S.Smoke, px, py + 0.5, pz, 0.9, 1, 0x632026, f * 0.78, a);
        } else draw(S.Mist, px, py * 0.48, pz, 0.85, 0.82, c, f * 0.65, i + u);
        draw(S.Spark, px, py, pz, 0.074, 0.4, water || storm ? 0xccffff : 0xffcc48, f, a * 0.2);
      }
    });
  }
  // Gold crumbs fly into the collector. Twin green and blue spirals follow
  // the moving character as the queued regeneration starts.
  function pickup(actor: TransformNode, x: number, z: number) {
    add(1270, (t) => {
      if (actor.isDisposed()) return;
      const p=actor.position;
      const u=sat(t*2.7), glow=Math.sin(Math.PI*t);
      draw(S.Wave,p.x,p.y+.09,p.z,.65+u,.65+u,0xffbc53,1-t,t*2,true);
      if (u<1) {
        for(let i=0;i<num(15);i++){
          const a=i*2.4+u*4, r=(1-u)*.62;
          draw(S.Star,x+(p.x-x)*u+Math.sin(a)*r,p.y+.85+Math.sin(u*Math.PI)*rand(i),
            z+(p.z-z)*u+Math.cos(a)*r,.12,.12,0xffcd68,1-u*u,a);
        }
      }
      for(let j=0;j<2;j++) for(let i=0;i<num(16);i++){
        const f=t-.012*i;
        if(f<0)continue;
        const a=j*Math.PI+f*8.4,r=.78-.34*f;
        const size=i===0?.37:.11;
        draw(S.Star,p.x+r*Math.cos(a),p.y+.15+f*2.53,p.z+r*Math.sin(a),size,size,
          j?0x43cfff:0x69ff96,glow*(1-i/19)*1.6,a);
      }
    });
  }
  return { flight, breath, bolt, chainHeal, holyShock, druidShift, druidFocus, bloom, starfire,
    impact, flash, ground, step, channel, ascend, crest, surge, pickup, strike, fallingMeteor, portent };
}
