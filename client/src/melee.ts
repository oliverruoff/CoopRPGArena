import { Quaternion, Vector3, type TransformNode } from "@babylonjs/core";
import { smooth, type Action } from "./techniques";

type Arm = {
  clavicle: TransformNode;
  arm: TransformNode;
  elbow: TransformNode;
  hand: TransformNode;
  d: number;
};

// Fractions before and after the authoritative contact pose are independent.
// The rear leg drives first. The torso arrives before the hands and the
// weapon head accelerates last. Heavier heads take longer to arrest.
export function stroke(action: Action, age: number, kind: string, both: boolean, size: number) {
  const { motion, contact, ms } = action.skill;
  const cross = motion === "cross",
    overhead = motion === "chop",
    jab = motion === "jab";
  if (!overhead && !cross && !jab && motion !== "cut" && motion !== "claw") return;
  const mass =
    kind === "rogue" ? 0.13 : jab ? 0.31 : !both ? 0.54 : kind === "paladin" ? 1 : kind === "deathknight" ? 0.74 : 0.91;
  const side = both ? 1 : action.side;
  const pre = Math.min(1, age / contact);
  const post = Math.max(0, (age - contact) / (1 - contact));
  const draw = smooth(pre / (0.52 + mass * 0.085));
  const drive = smooth((pre - 0.32) / 0.61);
  const turn = smooth((pre - 0.44) / 0.57);
  const reach = smooth((pre - 0.53) / 0.49);
  const lag = smooth((pre - 0.58) / 0.44);
  const yieldAt = Math.max(0, (age - contact) * ms - 7 - mass * 12);
  const through = smooth(yieldAt / ((1 - contact) * ms * (0.32 + 0.124 * mass)));
  const settle = Math.sin(Math.PI * smooth(post / 0.37));
  const retrieval = smooth((post - 0.29) / 0.48);
  const weight = draw * (1 - smooth((post - 0.26 - mass * 0.083) / (0.74 - mass * 0.083)));
  const attack = draw * (1 - smooth((post - 0.3) / 0.7));
  const depth = overhead ? 0.195 : jab ? 0.246 : 0.156;
  const shift = attack * (0.082 * (1 - drive) - depth * drive + 0.049 * settle);
  const yaw = cross
    ? -0.31 + 0.52 * turn + 0.18 * through
    : jab
      ? -0.48 + 1.05 * turn - 0.12 * settle
      : overhead
        ? -0.49 + 0.711 * turn + 0.205 * through
        : -0.91 + 1.235 * turn + 0.61 * through - 0.088 * settle;
  const pitch = overhead
    ? 0.24 - 0.56 * turn - 0.207 * through + 0.095 * settle
    : jab
      ? 0.028 - 0.32 * turn + 0.058 * settle
      : 0.061 - 0.25 * turn - 0.095 * through + 0.047 * settle;
  const dip =
    attack *
    (0.071 + mass * 0.026 + 0.049 * through - (overhead ? 0.059 : 0.026) * Math.sin(Math.PI * drive) + 0.045 * settle);
  return {
    weight,
    reach,
    lag,
    through,
    settle,
    retrieval,
    side,
    overhead,
    cross,
    jab,
    mass,
    shift,
    dip,
    turn: yaw * weight * side,
    pitch: pitch * weight,
    roll: (0.155 - 0.25 * turn - 0.052 * through) * side * weight,
    hips: side * attack * (-0.295 + 0.645 * drive + 0.082 * through),
    sway: side * attack * (0.073 - 0.132 * drive),
    step: smooth((pre - 0.21) / 0.52) * (1 - smooth((post - 0.46) / 0.54)),
    lift: Math.sin(Math.PI * smooth((pre - 0.14) / 0.54)) + 0.7 * Math.sin(Math.PI * smooth((post - 0.51) / 0.49)),
    low: Math.min(1, Math.max(-0.46, (1.36 - size) * 1.95)),
  };
}

export type Stroke = NonNullable<ReturnType<typeof stroke>>;

// Rotate the two existing bones to a wrist target in chest space. The elbow
// pole stays outside the ribs. The grip receives the residual rotation only.
export function placeGrip(chain: Arm, wrist: Vector3, orientation: Quaternion, blend: number) {
  const { arm, elbow, hand, d, clavicle } = chain;
  const upper = elbow.position.length(),
    lower = hand.position.length();
  wrist.subtractInPlace(arm.position).subtractInPlace(clavicle.position);
  const reach = Math.max(0.001, wrist.length());
  const along = wrist.scale(1 / reach);
  const pole = new Vector3(d, -0.55, 0.28);
  const outward = pole.subtract(along.scale(Vector3.Dot(pole, along))).normalize();
  const offset = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const joint = along.scale(offset).add(outward.scale(Math.sqrt(Math.max(0, upper * upper - offset * offset))));
  const shoulderQ = Quaternion.Identity(),
    elbowQ = Quaternion.Identity();
  Quaternion.FromUnitVectorsToRef(elbow.position.clone().normalize(), joint.normalizeToNew(), shoulderQ);
  const forearm = wrist.subtract(joint).normalize().applyRotationQuaternion(shoulderQ.conjugate());
  Quaternion.FromUnitVectorsToRef(hand.position.clone().normalize(), forearm, elbowQ);
  const wristQ = shoulderQ.multiply(elbowQ).conjugate().multiply(orientation);
  if (blend === 1) {
    arm.rotationQuaternion = shoulderQ;
    elbow.rotationQuaternion = elbowQ;
    hand.rotationQuaternion = wristQ;
  } else {
    arm.rotationQuaternion = Quaternion.Slerp(Quaternion.FromEulerVector(arm.rotation), shoulderQ, blend);
    elbow.rotationQuaternion = Quaternion.Slerp(Quaternion.FromEulerVector(elbow.rotation), elbowQ, blend);
    hand.rotationQuaternion = Quaternion.Slerp(Quaternion.FromEulerVector(hand.rotation), wristQ, blend);
  }
}

// Move the haft as a rigid object. When one shoulder reaches its limit,
// draw BOTH grips back by the same amount instead of letting the shaft slip.
export function holdHaft(arms: Arm[], center: Vector3, orientation: Quaternion, blend: number) {
  const between = Vector3.Up().applyRotationQuaternion(orientation).scaleInPlace(0.126);
  // A transverse haft at the end of a cut can put the pommel beyond
  // the far shoulder. Slide the grip inwards before solving depth.
  for (const { arm, clavicle, elbow, hand, d } of arms) {
    const y = center.y + between.y * d - arm.position.y - clavicle.position.y;
    const length = elbow.position.length() + hand.position.length() - 0.002;
    const minDepth = Math.max(0.055, 0.175 - between.z * d + clavicle.position.z);
    const dx = Math.sqrt(Math.max(0, length * length - y * y - minDepth * minDepth));
    const axis = arm.position.x + clavicle.position.x - between.x * d;
    center.x = Math.min(axis + dx, Math.max(axis - dx, center.x));
  }
  for (const { arm, clavicle, elbow, hand, d } of arms) {
    const x = center.x + between.x * d - arm.position.x - clavicle.position.x;
    const y = center.y + between.y * d - arm.position.y - clavicle.position.y;
    const length = elbow.position.length() + hand.position.length() - 0.002;
    const dz = Math.sqrt(Math.max(0, length * length - x * x - y * y));
    center.z = Math.max(center.z, arm.position.z + clavicle.position.z - between.z * d - dz);
  }
  for (const chain of arms) placeGrip(chain, center.add(between.scale(chain.d)), orientation, blend);
}

export type HaftPose = { action: Action; orientation: Quaternion; center: Vector3; torso: Vector3; hip: Vector3 };

export function twoHandStrike(
  arms: Arm[],
  s: Stroke,
  kind: string,
  stride: number,
  charge: number,
  chest: TransformNode,
  action: Action,
  previous: HaftPose | undefined,
  handover: number,
): HaftPose {
  const { weight: w, reach: r, lag: k, through: f, settle: b, retrieval: u, overhead, jab, low } = s;
  const axe = kind === "warrior",
    hammer = kind === "paladin";
  const rest = 1 - w;
  // Rotate the broad face of the hammer or the sharpened cheek into the blow.
  const roll = overhead ? (axe ? 1.57 : hammer ? 0 : -1.57) : jab ? 0 : axe ? 2.85 : -0.27;
  const swing = overhead
    ? 0.44 - (1.68 + 0.245 * low) * k - 0.29 * f + 0.095 * b + 0.18 * u
    : jab
      ? -0.73 - 0.89 * k
      : -0.69 - (0.715 + 0.26 * low) * k - 0.405 * f + 0.088 * b + 0.23 * u;
  const yaw = overhead
    ? -0.24 + 0.132 * k + 0.24 * f
    : jab
      ? -0.41 + 0.26 * k
      : -1.54 + 1.28 * k + 1.03 * f - 0.088 * b;
  const cant = overhead ? -0.45 + 0.406 * k + 0.25 * f : jab ? -0.54 + 0.46 * k : -0.34 + 0.37 * k + 0.1 * f;
  const orientation = Quaternion.FromEulerAngles(
    (hammer ? -0.15 : -0.48) * rest + swing * w + rest * (0.144 * stride + 0.24 * charge),
    yaw * w,
    (hammer ? -0.94 : -0.72) * rest + cant * w + rest * (0.083 * stride - 0.135 * charge),
  ).multiply(Quaternion.RotationAxis(Vector3.Up(), (axe ? 0.53 : hammer ? -0.83 : -0.37) * rest + roll * w));
  const x = overhead ? 0.11 - 0.085 * r - 0.14 * f : jab ? 0.047 : 0.147 - 0.115 * r - 0.126 * f;
  const y = overhead
    ? 1.574 - 0.307 * r - 0.106 * f + 0.04 * b
    : jab
      ? 1.044 + 0.226 * r
      : 1.317 - 0.074 * r - 0.174 * f + 0.044 * b;
  const z = overhead
    ? -0.348 - 0.116 * r + 0.094 * f
    : jab
      ? -0.244 - 0.282 * r + 0.097 * f
      : -0.25 - 0.192 * r + 0.158 * f;
  const center = new Vector3(
    0.026 * rest + w * x,
    ((hammer ? 1.055 : 1.073) + stride * 0.024) * rest + w * y,
    (hammer ? -0.401 : -0.343) * rest + w * z,
  );
  if (previous) {
    Vector3.LerpToRef(previous.center, center, handover, center);
    Quaternion.SlerpToRef(previous.orientation, orientation, handover, orientation);
  }
  holdHaft(arms, center, orientation, 1);
  return { action, center, orientation, torso: chest.rotation.clone(), hip: chest.position.clone() };
}

export function oneHandStrike(chain: Arm, s: Stroke, kind: string, shield: boolean) {
  const { d } = chain;
  const { weight, reach: r, lag: k, through: f, settle: b, overhead, cross, jab, low } = s;
  const rogue = kind === "rogue",
    staff = kind === "druid";
  const short = rogue || kind === "hunter";
  const off = cross ? d * 0.13 : 0;
  // Both blades pass on different planes. The off hand clears the main
  // wrist on the return so the two hilts never have to trade places.
  const x = shield
    ? 0.39 - 0.11 * r
    : jab
      ? 0.51 - 0.159 * r
      : overhead
        ? 0.493 - 0.244 * r - 0.12 * f
        : 0.672 - 0.386 * r - (cross ? 0.28 : 0.207) * f;
  const y = shield
    ? 1.16 + 0.124 * r
    : jab
      ? 1.04 + 0.205 * r
      : overhead
        ? 1.7 - 0.41 * r - 0.254 * f
        : 1.41 - 0.157 * r - 0.159 * f + off;
  const z =
    shield || jab
      ? -0.12 - 0.505 * r + 0.146 * f + 0.057 * b
      : overhead
        ? -0.204 - 0.349 * r + 0.178 * f
        : -0.073 - 0.462 * r + 0.122 * f + 0.056 * b;
  const pitch = shield
    ? -0.09
    : short
      ? 0.46 - 0.52 * k - 0.29 * f
      : overhead
        ? 0.62 - (1.85 + low * 0.235) * k - 0.29 * f + 0.06 * b
        : -0.694 - (0.716 + 0.31 * low) * k - 0.286 * f + 0.11 * b;
  const yaw = shield
    ? -0.16
    : jab
      ? -0.54 + 0.288 * k
      : overhead
        ? -0.36 + 0.277 * k + 0.2 * f
        : -1.26 + 1.181 * k + 0.7 * f;
  const roll = shield ? 0.13 : rogue ? -0.91 + 0.85 * k + 0.37 * f : staff ? -0.12 + 0.3 * k : -0.297 + 0.279 * k;
  const orientation = Quaternion.FromEulerAngles(pitch, yaw * d, roll * d);
  if (overhead && !shield)
    orientation.multiplyInPlace(Quaternion.RotationAxis(Vector3.Up(), kind === "paladin" ? 0.92 : 1.57 * d));
  placeGrip(chain, new Vector3(x * d, y, z), orientation, weight);
}
