import {
  Color3,
  Constants,
  Mesh,
  Scene,
  ShaderMaterial,
  TransformNode,
  Vector3 as V,
  VertexBuffer,
} from "@babylonjs/core";
import { settings, mobileGraphics } from "./settings";
import type { Action, Technique } from "./techniques";

const tau = Math.PI * 2;
const up = V.Up();
const ring = (o: V, a: number, r: number, h: number) => new V(o.x + Math.sin(a) * r, o.y + h, o.z + Math.cos(a) * r);
type Stroke = { start: number; life: number; paint: (t: number) => void };

// A single additive triangle batch for all blade trails, glyphs and glints.
// Fixed budgets also cap work during large pulls and simultaneous party casts.
export function combatFx(scene: Scene, low: boolean) {
  const small = low || mobileGraphics;
  const max = small ? 3600 : 10800;
  const positions = new Float32Array(max * 3),
    colors = new Float32Array(max * 4);
  const mesh = new Mesh("combat-ribbons", scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, true, 4);
  mesh.setIndices(Array.from({ length: max }, (_, i) => i));
  // A partial draw range makes this a non-global submesh. Transparent
  // sorting still needs a bounding sphere even with culling disabled.
  mesh.subMeshes[0].setBoundingInfo(mesh.getBoundingInfo());
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.setEnabled(false);
  const mat = new ShaderMaterial(
    "combat-radiance",
    scene,
    {
      vertexSource: `precision highp float; attribute vec3 position; attribute vec4 color;
      uniform mat4 worldViewProjection; varying vec4 tint;
      void main(){ tint=color; gl_Position=worldViewProjection*vec4(position,1.); }`,
      fragmentSource: `precision highp float; varying vec4 tint;
      void main(){ gl_FragColor=tint; }`,
    },
    { attributes: ["position", "color"], uniforms: ["worldViewProjection"], needAlphaBlending: true },
  );
  mat.backFaceCulling = false;
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  let count = 0,
    eye = V.Zero();
  const strokes: Stroke[] = [];
  function add(life: number, paint: Stroke["paint"]) {
    if (strokes.length >= (small ? 32 : 85)) strokes.shift();
    strokes.push({ start: performance.now(), life, paint });
  }
  function vertex(v: V, c: Color3, a: number) {
    if (count >= max) return;
    v.toArray(positions, count * 3);
    c.toArray(colors, count * 4);
    colors[4 * count + 3] = a;
    count++;
  }
  function quad(a: V, b: V, c: V, d: V, tint: Color3, alpha: number, end = alpha) {
    vertex(a, tint, alpha);
    vertex(b, tint, alpha);
    vertex(c, tint, end);
    vertex(a, tint, alpha);
    vertex(c, tint, end);
    vertex(d, tint, end);
  }
  function line(a: V, b: V, w: number, c: Color3, alpha: number, tip = w) {
    const normal = V.Cross(eye.subtract(a), b.subtract(a)).normalize();
    const u = normal.scale(w),
      v = normal.scale(tip);
    quad(a.add(u), a.subtract(u), b.subtract(v), b.add(v), c, alpha);
  }
  function glow(at: V, c: Color3, r: number, power: number) {
    if (!settings.lighting) return;
    const axis = eye.subtract(at).normalize();
    const x = V.Cross(axis, up).normalize().scale(r);
    const y = V.Cross(axis, x);
    let last = at.add(x);
    for (let i = 1; i <= 16; i++) {
      const next = at.add(x.scale(Math.cos((i * tau) / 16))).add(y.scale(Math.sin((i * tau) / 16)));
      vertex(at, c, power);
      vertex(last, c, 0);
      vertex(next, c, 0);
      last = next;
    }
  }
  const casting = new Map<TransformNode, Color3>();
  function gather(actor: TransformNode, tint: Color3) {
    casting.set(actor, tint);
  }
  function focus(actor: TransformNode, tint: Color3, now: number) {
    const banner = actor.metadata.banner;
    const mounting = actor.metadata.castId === "emberfall_warhorse";
    const mage = actor.metadata.classId === "mage" && !mounting && !banner;
    const p = actor.metadata.castProgress;
    const intensity = Math.min(1, p * 6) * (0.44 + 0.56 * p);
    if(mounting) {
      // The hoof circle also signals a druid calling a horse in animal form.
      const o=actor.position, r=.85+.27*Math.sin(p*Math.PI);
      const steps=small?18:32;
      for(let i=0;i<steps;i++) {
        const a=tau*(p+i/steps);
        line(ring(o,a,r,.08),ring(o,a+tau/steps,r,.08),.032,tint,.64*intensity);
        if(i%3===0) {
          const h=.12+(1.46*p)*(.5+.5*Math.cos(a*4));
          line(ring(o,a,r,h),ring(o,a,r,h+.23),.038,tint,intensity,0);
        }
      }
    }
    const arms = actor.metadata.rig?.arms;
    if(!arms) return;
    const hand = (index: number, x: number, y: number) =>
      V.TransformCoordinates(new V(x, y, 0), arms[index].hand.computeWorldMatrix(true));
    const a = hand(0, 0, banner || mounting ? 0 : .2),
      b = mage ? hand(1, 0.14, 0.92) : hand(1, 0, banner || mounting ? 0 : .22);
    if(banner) {
      // A pair of bright strands links the pulling wrists to the mast.
      const anchor=new V(banner.x,banner.y+1.6+p*4.6,banner.z);
      for(const grip of [a,b]) {
        let last=grip;
        for(let i=1;i<=9;i++) {
          const u=i/9;
          const point=V.Lerp(grip,anchor,u);
          point.y+=Math.sin(u*Math.PI)*(.26+.13*Math.cos(u*6-now*.006));
          line(last,point,.019,tint,.72);
          last=point;
        }
      }
      glow(anchor,tint,.85,.86);
    }
    const axis = b.subtract(a).normalize();
    const side = V.Cross(axis, up).normalize(),
      normal = V.Cross(side, axis);
    const spin = now * 0.006 + p * p * 4;
    const width = 0.09 + 0.12 * p;
    glow(a, tint, 0.39, intensity);
    glow(b, tint, 0.42 + 0.37 * p, intensity);
    glow(b, Color3.White(), width, intensity);
    const steps = small ? 9 : 16;
    for (let strand = 0; strand < (small ? 2 : 3); strand++) {
      let last = a;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const angle = spin + (strand * tau) / (small ? 2 : 3) - f * 5;
        const r = Math.sin(f * Math.PI) * (0.17 + width);
        const point = V.Lerp(a, b, f)
          .add(side.scale(Math.cos(angle) * r))
          .add(normal.scale(Math.sin(angle) * r));
        point.y += 0.26 * Math.sin(f * Math.PI);
        line(last, point, 0.008 + 0.009 * f, tint, intensity * (0.55 + 0.4 * Math.cos(angle)));
        last = point;
      }
    }
    for (let i = 0; i < (small ? 6 : 13); i++) {
      const t = (i * 0.618 + now * 0.0014) % 1;
      const angle = spin + i * 2.4;
      const point = ring(b, angle, 0.48 * (1 - t), (1 - t) * Math.sin(i * 4) * 0.48);
      line(point, V.Lerp(point, b, 0.34), 0.021, tint, intensity, 0);
    }
  }
  const nextRipple=new WeakMap<TransformNode,number>();
  const foam=new Color3(.64,.94,1);
  function wake(actor:TransformNode,time:number,move:number,depth:number) {
    if(time<(nextRipple.get(actor)??0) || V.DistanceSquared(actor.position,eye)>60*60) return;
    nextRipple.set(actor,time+(move>.3?.18:.47));
    const o=new V(actor.position.x,.039,actor.position.z);
    const n=small?12:20;
    add(690,t=>{
      const radius=.23+t*(.84+.24*move);
      for(let i=0;i<n;i++) {
        if((i%5)===0) continue;
        const a=i*tau/n+time*2;
        line(ring(o,a,radius,0),ring(o,a+tau/n,radius,0),.044*(1-t),foam,depth*(1-t)*.67);
      }
    });
  }
  scene.onBeforeRenderObservable.add(() => {
    count = 0;
    const now = performance.now();
    eye = scene.activeCamera!.globalPosition;
    for (const [actor, tint] of casting) {
      if (count >= max) break;
      if (!actor.isDisposed() && actor.isEnabled() && actor.metadata.castId && V.DistanceSquared(actor.position,eye)<90*90) {
        focus(actor, tint, now);
      }
    }
    casting.clear();
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i],
        t = (now - s.start) / s.life;
      if (t >= 1) strokes.splice(i, 1);
      else if (count < max) s.paint(t);
    }
    mesh.setEnabled(count > 0);
    if (!count) return;
    mesh.subMeshes[0].indexCount = count;
    mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
  });
  const trails = new WeakMap<TransformNode, { a: V; b: V; action: Action; time: number }>();
  function trail(node: TransformNode, action: Action, p: number) {
    const { motion, contact, tint } = action.skill;
    if (
      action.skill.effect === "shield" ||
      !node.metadata.rig ||
      !["spin", "jab", "chop", "cross", "cut", "claw"].includes(motion)
    )
      return;
    if (motion !== "spin" && (p < contact*.57 || p > contact + (1-contact)*.48)) return;
    const twoHands = node.metadata.classId==="deathknight" || (node.metadata.combatRole!=="tank" &&
      (node.metadata.classId==="paladin" || node.metadata.classId==="warrior"));
    for (const arm of node.metadata.rig.arms) {
      if (arm.d !== (twoHands ? 1 : action.side) && motion !== "cross" && !(motion === "spin" && node.metadata.classId === "rogue"))
        continue;
      const grip = arm.hand as TransformNode;
      const world = grip.computeWorldMatrix(true);
      const tip: V = grip.metadata?.bladeTip ?? new V(0,.52,0);
      const a = V.TransformCoordinates(tip.scale(.31), world);
      const b = V.TransformCoordinates(tip, world);
      const last = trails.get(grip),
        time = performance.now();
      trails.set(grip, { a, b, action, time });
      if (!last || last.action !== action || time - last.time > 160) continue;
      // A quick cutting edge leaves a hot, narrow rim. Fade it as the
      // weapon brakes, independent of frame rate. Discard teleport gaps.
      const distance=V.Distance(last.b,b);
      const speed=Math.min(1,distance*110/Math.max(1,time-last.time));
      if (speed<.12 || distance>2.65) continue;
      const color = Color3.FromHexString(tint);
      const white = Color3.Lerp(color, Color3.White(), .54);
      add(motion === "spin" ? 156 : twoHands ? 116 : 87, (t) => {
        const alpha = (1-t)*(1-t)*speed;
        quad(last.a, a, b, last.b, color, 0, alpha*.51);
        line(last.b, b, .009+speed*.01, white, alpha*.93);
      });
    }
  }
  function impact(skill: Technique, origin: V, facing: number, id: string) {
    const { effect, radius: r } = skill;
    const c = Color3.FromHexString(skill.tint);
    const center = origin.clone();
    const auto = id.endsWith("_auto");
    const count = small ? 8 : 14;
    const floor = /quake|seal|trap|wind|knives/.test(effect) || r >= 3;
    const height = floor ? 0.12 : 1;
    const life = auto
      ? 285
      : effect === "wind" && skill.motion === "spin"
        ? skill.ms * 0.88
        : Math.min(1150, 480 + r * 105);
    add(life, (t) => {
      const fade = 1 - t,
        swell = 1 - fade ** 3;
      const hot = center.add(new V(0, height, 0));
      glow(hot, c, Math.min(2.4, r) * (0.56 + swell), fade * 0.68);
      if (id === "warrior_heroic_leap" || id === "warrior_concussive_slam") {
        for(let i=0;i<32;i++){
          const a=tau*i/32, d=r*(1-fade**5);
          line(ring(center,a,d,.15),ring(center,a+tau/32,d,.15),.13*fade,core,fade);
          if(i%2)continue;
          const reach=r*(.58+.39*Math.sin(i*7)**2)*swell;
          const fork=ring(center,a+.17,reach*.56,.11);
          line(hot,fork,.083*fade,c,fade,.043);
          line(fork,ring(center,a,reach,.09),.043*fade,core,fade,.001);
          const ember=ring(center,a,reach,.14+4*t*fade*(.65+1.6*Math.cos(9*i)**2));
          line(ember,ember.add(up.scale(.24*fade)),.05*fade,c,fade,.002);
        }
      }
      if (effect === "shield" || effect === "seal" || effect === "trap") {
        const radius = r * (0.42 + 0.58 * swell);
        for (let i = 0; i < 32; i++) {
          const a = (i * tau) / 32 + t,
            b = a + tau / 32;
          const h = height;
          line(ring(center, a, radius, h), ring(center, b, radius, h), 0.033, c, fade);
          if (i % 4 === 0) {
            const tip = ring(center, a, radius * 0.64, h);
            line(ring(center, a - 0.18, radius, h), tip, 0.052, c, fade, 0.014);
            line(ring(center, a + 0.18, radius, h), tip, 0.052, c, fade, 0.014);
          }
        }
      }
      if (effect === "talon" || effect === "steel" || effect === "venom") {
        const axis = new V(Math.cos(facing), 0, -Math.sin(facing));
        const cuts = effect === "talon" ? 3 : skill.motion === "cross" ? 2 : 1;
        for (let j = 0; j < cuts; j++) {
          const offset = hot.add(axis.scale((j - (cuts - 1) * 0.5) * 0.24));
          const v = axis.scale((j === 1 && cuts === 2 ? -0.68 : 0.68) * r).add(up.scale(0.58 * r));
          line(offset.subtract(v.scale(0.8)), offset.add(v.scale(swell)), 0.012, c, fade, 0.086 * fade);
        }
      }
      for (let i = 0; i < (auto ? 6 : count); i++) {
        const a = (tau * i) / count;
        const f = 0.58 + 0.42 * Math.sin(13 * i) ** 2;
        const distance = r * f * swell;
        const h = height + Math.sin(i * 17) * 0.37 * swell;
        if (effect === "wind") {
          const theta = a + t * (skill.motion === "spin" ? -14 : 3);
          const rr = r * (0.5 + 0.5 * swell) * f;
          line(ring(center, theta, rr, 0.31 + f), ring(center, theta + 0.54, rr, 0.16 + f), 0.066, c, fade, 0.004);
        } else if (effect === "knives") {
          const tip = ring(center, a, distance, 0.95 + 0.24 * Math.sin(a * 4));
          const heel = ring(center, a, distance - 0.52, tip.y - center.y);
          const edge = new V(Math.cos(a) * 0.1, 0.07, -Math.sin(a) * 0.1);
          quad(heel.add(edge), heel.subtract(edge), tip, tip, c, fade, 1);
          line(heel, ring(center, a, distance - 0.95, tip.y - center.y), 0.035, c, 0.86 * fade, 0.008);
        } else if (effect === "storm" || effect === "quake") {
          let last = ring(center, a, 0.13, height);
          for (let j = 1; j <= 5; j++) {
            const next = ring(
              center,
              a + 0.12 * Math.sin(i + 7 * j),
              (distance * j) / 5,
              height + (effect === "storm" ? Math.abs(Math.sin(j * 4 + i)) * 0.64 : 0.04),
            );
            line(last, next, 0.04, c, fade, 0.018);
            last = next;
          }
        } else {
          line(ring(center, a, distance * 0.53, height), ring(center, a, distance, h), 0.048, c, fade, 0.002);
        }
      }
    });
  }
  function shield(start: V, target: V, color: Color3, duration: number) {
    const end = target.add(up);
    const along = end.subtract(start).normalize();
    const side = V.Cross(up, along).normalize();
    const tilt = side.scale(0.77).add(up.scale(0.64));
    add(duration, (t) => {
      const center = V.Lerp(start, end, t).add(up.scale(Math.sin(Math.PI * t) * 0.58));
      const rim = (a: number, r: number) => center.add(tilt.scale(r * Math.cos(a))).add(along.scale(r * Math.sin(a)));
      for (let i = 0; i < 24; i++) {
        const a = t * 10 + (tau * i) / 24;
        const b = a + tau / 24;
        quad(center, center, rim(a, 0.48), rim(b, 0.48), color, 0.74, 0.15);
        line(rim(a, 0.48), rim(b, 0.48), 0.045, color, 0.98);
        if (i % 6 === 0) line(center, rim(a, 0.44), 0.06, color, 0.96, 0.024);
      }
      glow(center, color, 0.85, 0.67);
    });
  }
  // Sample the rendered actor, so the wake bends with a moving target and
  // follows the actual elevation on ramps. Each warrior uses one batch entry.
  const wakes = new WeakMap<TransformNode, { point: V; time: number }[]>();
  const red = new Color3(1, 0.018, 0.035),
    core = new Color3(1, 0.125, 0.045);
  function charge(actor: TransformNode) {
    const now = performance.now();
    let path = wakes.get(actor);
    if (!path) {
      const points: { point: V; time: number }[] = [];
      path = points;
      wakes.set(actor, points);
      add(1400, () => {
        if (!actor.isEnabled() || actor.isDisposed()) return;
        const now = performance.now();
        while (points.length && now - points[0].time > 325) points.shift();
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i];
          const fade = Math.max(0, 1 - (now - b.time) / 310);
          if (!fade) continue;
          const normal = V.Cross(up, b.point.subtract(a.point)).normalize();
          const wing = normal.scale(0.26);
          line(a.point, b.point, 0.21 * fade, red, 0.65 * fade, 0.28 * fade);
          line(a.point, b.point, 0.048 * fade, core, 0.96 * fade, 0.067 * fade);
          for (const sign of [-1, 1]) {
            const edge = wing.scale(sign).add(up.scale(sign * 0.24));
            line(a.point.add(edge), b.point.add(edge), 0.067 * fade, red, 0.87 * fade, 0.095 * fade);
          }
          if (!small && i % 3 === 0) glow(b.point, red, 0.54, fade * 0.23);
        }
      });
      setTimeout(() => wakes.delete(actor), 1400);
    }
    const point = actor.position.add(up.scale(0.87));
    if (path.length && V.DistanceSquared(point, path[path.length - 1].point) < 0.012) return;
    path.push({ point, time: now });
  }
  function levelUp(actor: TransformNode) {
    const gold = Color3.FromHexString("#ffbf18");
    const sun = Color3.FromHexString("#fff58a");
    const steps = small ? 16 : 32;
    add(1550, (t) => {
      if (actor.isDisposed() || !actor.isEnabled()) return;
      const o = actor.position;
      const flare = Math.min(1, t * 10) * (1 - t) ** 1.5;
      const rise = 1 - (1 - t) ** 2;
      glow(o.add(up.scale(0.85)), gold, 1.9, flare * 0.68);
      for (let i = 0; i < steps; i++) {
        const a = (i * tau) / steps,
          b = ((i + 1) * tau) / steps;
        const radius = 0.43 + 0.46 * Math.sin(Math.PI * rise);
        const h = 0.07 + 2.7 * rise;
        const left = ring(o, a, radius, h),
          right = ring(o, b, radius, h);
        quad(left, right, ring(o, b, radius, h - 0.05), ring(o, a, radius, h - 0.05), sun, flare);
        const r = 0.55 + 1.34 * rise;
        quad(
          ring(o, a, r, 0.055),
          ring(o, b, r, 0.055),
          ring(o, b, r - 0.16, 0.055),
          ring(o, a, r - 0.16, 0.055),
          gold,
          flare,
          0,
        );
        const angle = a + t * 1.45;
        const height = 2.5 + 1.6 * Math.sin(i * 2.3);
        const base = ring(o, angle, 0.68, 0.06);
        const edge = ring(o, angle + 0.13, 0.68, 0.06);
        quad(base, edge, edge.add(up.scale(height)), base.add(up.scale(height)), gold, flare * 0.53, 0);
        const spark = ring(o, angle, 0.57 + 0.65 * ((i * 0.618) % 1), 0.16 + t * (height + 1.6));
        const size = 0.024 + 0.07 * Math.sin(14 * t + i) ** 4;
        line(spark, spark.add(up.scale(size * 2)), size * 0.29, sun, 1 - t, 0);
        glow(spark, gold, size * 1.55, flare * 0.65);
      }
    });
  }
  return { trail, impact, shield, charge, levelUp, gather, wake };
}
