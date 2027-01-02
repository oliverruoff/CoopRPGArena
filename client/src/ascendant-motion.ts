import { TransformNode, type Mesh } from "@babylonjs/core";

// Wind up with the trunk first, uncurl the arm and let the hand trail it.
// The cast continues into the release frame even on a slow snapshot.
function ease(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

export class Beat {
  time = 0;
  load = 0;
  strike = 0;
  reach = 0;
  recover = 0;
  cast = 0;
  fire = 0;
  dazed = 0;
  side = 1;

  constructor(private root: TransformNode) {
    this.time = root.uniqueId % 43;
  }

  update(dt: number) {
    const cue = this.root.metadata.combat;
    this.dazed += ((cue?.stunned ? 1 : 0) - this.dazed) * Math.min(1, dt * 13);
    const active = 1 - this.dazed;
    this.time += dt * (0.21 + 0.79 * active);
    const u = cue?.swing ?? -1,
      r = cue?.release ?? -1;
    this.side = cue?.side || 1;
    this.load = ease(u / 0.245) * (1 - ease((u - 0.25) / 0.194)) * active;
    this.strike = ease((u - 0.19) / 0.231) * (1 - ease((u - 0.445) / 0.555)) * active;
    this.reach = ease((u - 0.261) / 0.146) * (1 - ease((u - 0.501) / 0.467)) * active;
    this.recover = ease((u - 0.435) / 0.198) * (1 - ease((u - 0.645) / 0.355)) * active;
    this.cast = (cue?.casting ? ease(cue.cast * 1.33) : r >= 0 ? 1 - ease(r * 4.7) : 0) * active;
    this.fire = ease(r * 5.2) * (1 - ease((r - 0.25) / 0.75)) * active;
  }
}

// Reparent a pre-scaled mesh without baking its parent's uniform scale twice.
export function attach(parent: TransformNode, mesh: Mesh) {
  mesh.position.subtractInPlace(parent.position).scaleInPlace(1 / parent.scaling.y);
  mesh.scaling.scaleInPlace(1 / parent.scaling.y);
  mesh.parent = parent;
  return mesh;
}

export function elbow(upper: Mesh, forearm: Mesh, x: number, y: number, z: number) {
  const hinge = new TransformNode(upper.name + "-elbow", upper.getScene());
  hinge.parent = upper;
  hinge.position.set(x, y, z);
  forearm.parent = hinge;
  forearm.position.set(-x, -y, -z);
  return hinge;
}

export type Limb = { side: number; shoulder: Mesh; joint: TransformNode };
export type Stance = "oak" | "briar" | "queen" | "sundial" | "vanguard" | "mage";

export function sovereign(
  root: TransformNode,
  kind: Stance,
  body: Mesh,
  head: Mesh,
  limbs: Limb[],
  disk?: Mesh,
  wings?: Mesh[],
) {
  const b = new Beat(root);
  const blade = kind === "vanguard",
    wood = kind === "oak" || kind === "briar";
  const hover = !blade && !wood;
  // Stretch the cuirass alone. Rotating a hand inside a scaled parent
  // would shear the blade and its guard as the wrist turns.
  const scale = body.scaling.y;
  const stretch = wood ? 1.14 : hover ? 1.22 : 1.15;
  const restingHeight = body.metadata.baseY + (stretch - 1) * (hover ? 0.66 : 0.256) * scale;
  const trunk = new TransformNode(root.name + "-spine", root.getScene());
  trunk.parent = root;
  trunk.position.copyFrom(body.position);
  trunk.scaling.setAll(scale);
  attach(trunk, body).scaling.y = stretch;
  const socket = (part: Mesh) => {
    attach(trunk, part).position.y *= stretch;
  };
  for (const { shoulder } of limbs) socket(shoulder);
  if (disk) socket(disk);
  if (wings) for (const wing of wings) socket(wing);
  socket(head);
  head.scaling.set(wood ? 0.81 : 0.68, wood ? 0.91 : 0.74, wood ? 0.8 : 0.74);
  head.position.y -= 0.04 * stretch;
  root.metadata.modelHeight = scale * (kind === "oak" || hover ? 2.01 : 1.639);

  return (dt: number, _windup: number, bob: number, step = 0, stride = 0) => {
    b.update(dt);
    const { time: t, load, strike, recover, reach, cast, fire, dazed } = b;
    const side = blade ? 1 : b.side;
    const wave = Math.sin(t * (kind === "briar" ? 3.64 : 2.44));
    const breathe = 0.018 * wave;
    const glide = hover ? stride * (1 - cast) : 0;
    const lift = hover ? 0.09 * glide + 0.066 + 0.062 * wave + 0.141 * cast - 0.098 * fire : 0.042 * cast + breathe;
    trunk.position.y =
      restingHeight + (hover ? 0 : bob) + scale * (lift - 0.055 * load - 0.043 * strike - 0.054 * dazed);
    trunk.position.z = scale * (0.084 * load - 0.157 * strike - 0.116 * fire + 0.034 * recover);
    trunk.position.x = scale * (side * (0.046 * load - 0.022 * reach) + 0.032 * step);
    trunk.rotation.set(
      (wood ? -0.12 : -0.03) -
        0.087 * stride -
        0.174 * glide +
        0.19 * load -
        0.35 * strike +
        0.15 * cast -
        0.27 * fire -
        0.35 * dazed,
      0.16 * step + side * (-0.55 * load + 0.61 * strike - 0.123 * recover) + 0.041 * wave,
      0.052 * step + side * (0.133 * load - 0.113 * reach) + 0.083 * dazed,
    );
    head.rotation.set(
      0.072 - 0.71 * trunk.rotation.x + 0.124 * cast - 0.11 * fire - 0.42 * dazed + breathe,
      -0.76 * trunk.rotation.y + 0.05 * Math.sin(t * 1.8),
      -0.46 * trunk.rotation.z + 0.041 * wave,
    );
    for (const { side: s, shoulder, joint } of limbs) {
      const leading = s === side,
        guard = blade && s < 0;
      const wind = leading ? load : -0.28 * load;
      const hit = leading ? strike : -0.28 * strike;
      const staff = hover && s > 0 && kind !== "queen";
      const high = staff ? 0.37 : hover ? 0.61 : wood ? 1.32 : 0.85;
      const jab = wood ? 1.24 : blade ? 0.54 : 0.65;
      const push = leading ? reach : -0.14 * reach;
      const swing = -0.139 * glide - s * step * (guard || hover ? 0.141 : 0.347);
      shoulder.rotation.set(
        swing +
          breathe +
          (guard ? 0.21 : 0.042) +
          high * cast +
          (wood ? 0.85 : 0.49) * fire +
          (wood ? -0.51 : 0.28) * wind +
          jab * hit -
          (leading ? 0.17 * recover : 0) -
          0.23 * dazed,
        s * ((hover ? -0.08 : 0.031) - 0.66 * wind + 0.24 * hit + 0.31 * push - 0.44 * cast + 0.21 * fire),
        s *
          (0.123 +
            0.055 * wave +
            0.184 * glide +
            0.51 * wind +
            (staff ? 0.308 : hover ? 0.98 : 0.52) * cast +
            0.15 * fire -
            0.111 * push),
      );
      joint.rotation.set(
        0.137 +
          (wood ? 0.59 : 0.43) * wind +
          (staff ? -0.38 : wood ? 0.29 : 0.103) * cast -
          (guard ? 0.16 : 0.49) * fire -
          (wood ? 0.225 : blade ? 1.68 : 0.67) * push -
          (leading ? 0.366 * recover : 0),
        s * (0.11 + (blade ? 0.95 : 0.49) * push - 0.23 * wind),
        s * (0.086 * step + 0.14 * wind - (blade ? 0.92 : 0.24) * push),
      );
    }
    if (disk) {
      disk.rotation.z += (kind === "queen" ? 0.33 : -0.49) * dt * (1 + cast * 4.8 + fire * 7.9);
      disk.rotation.y = -trunk.rotation.y * 0.38;
      disk.rotation.x = 0.069 * wave - 0.235 * cast;
    }
    if (wings)
      for (let i = 0; i < 2; i++) {
        const wing = wings[i],
          s = i ? 1 : -1;
        const beat = t * 3.41;
        wing.rotation.set(
          0.17 * Math.cos(beat - 0.34) + 0.12 * stride,
          s * (-0.68 + 0.346 * Math.sin(beat) + cast * 0.64 - 0.37 * fire - 0.29 * strike),
          s * (0.16 * Math.cos(beat) + 0.39 * cast - 0.29 * fire - 0.135 * stride),
        );
      }
  };
}
