import { Mesh, MeshBuilder, Quaternion, TransformNode, Vector3 } from "@babylonjs/core";
import { Sculpt } from "./sculpt";
import { visuals } from "./visuals";
import { chain, movement, ramp } from "./foe-stride";

const iron = "m#40485d",
  gold = "m#ce914f",
  steel = "m#a3b2be",
  ink = "#1e1522";
type Gear = (fist: Sculpt, side: number) => void;

// Separate socket, vambrace and fist. The plates overlap over the elbow
// throughout the fold, including the archer's very deep draw.
function arm(
  root: TransformNode,
  s: number,
  kind: string,
  base: string,
  dark: string,
  lit: string,
  heavy: boolean,
  gear: Gear,
) {
  const name = s < 0 ? "left" : "right",
    upper = new Sculpt(root, name + "-arm");
  const lower = new Sculpt(root, name + "-bracer"),
    fist = new Sculpt(root, name + "-grip");
  const r = heavy ? 0.12 : 0.079,
    l = heavy ? 0.389 : 0.357;
  const skin = kind === "goblin" || kind === "bombardier" || kind === "brute";
  const cloth = skin ? base : dark;
  upper.loft(
    cloth,
    [
      [-l - 0.01, r * 0.82, r * 0.87],
      [-l * 0.58, r * 1.1, r * 1.08],
      [-l * 0.31, r * 1.12, r * 1.22],
      [0.033, r, r],
    ],
    14,
  );
  upper.loft(
    heavy ? iron : base,
    [
      [-0.093, r * 1.38, r * 1.52, s * 0.027],
      [-0.031, r * 1.54, r * 1.68, s * 0.034],
      [0.081, r * 1.32, r * 1.47],
      [heavy ? 0.178 : 0.121, r * 0.65, r * 0.74],
    ],
    14,
    0.72,
  );
  upper.loft(
    gold,
    [
      [-0.069, r * 1.54, r * 1.65, s * 0.035],
      [-0.044, r * 1.59, r * 1.7, s * 0.033],
    ],
    14,
    0.71,
  );
  for (let i = 0; i < 3; i++) {
    const x = s * (0.02 + 0.049 * i);
    if (heavy || kind === "frostweaver" || kind === "tidecaller" || kind === "reaper") {
      upper.tube(
        kind === "frostweaver" ? "m#7fcaff" : kind === "tidecaller" ? "m#278999" : iron,
        [
          [x, 0.02, 0.02],
          [x + s * 0.08, 0.148 - i * 0.025, 0.065],
          [x + s * (0.1 + 0.051 * i), 0.327 - 0.063 * i, 0.171],
        ],
        [r * 0.75, r * 0.46, 0.002],
        7,
      );
      upper.tube(
        i === 0 ? lit : steel,
        [
          [x + s * 0.075, 0.13 - i * 0.025, 0.005],
          [x + s * (0.1 + 0.051 * i), 0.33 - 0.063 * i, 0.171],
        ],
        [0.031, 0.002],
        7,
      );
    }
    upper.detailOnly(() =>
      upper.orb(gold, [s * (0.071 - i * 0.049), 0.007, -r * 1.609], [0.015, 0.019, 0.012], undefined, 8),
    );
  }
  lower.loft(
    cloth,
    [
      [-l, r * 0.63, r * 0.66],
      [-0.61 * l, r, r],
      [-0.15 * l, r * 0.95, r * 0.91],
      [0.037, 0.77 * r, 0.74 * r],
    ],
    12,
  );
  for (let j = 0; j < 3; j++) {
    const y = -(0.55 + j * 0.16) * l,
      w = (1.03 - 0.078 * j) * r;
    lower.loft(
      j === 2 ? gold : heavy ? steel : iron,
      [
        [y, w, w],
        [y + 0.062, 1.22 * w, 1.18 * w],
      ],
      12,
      0.75,
    );
  }
  if (heavy)
    lower.tube(
      steel,
      [
        [0, -l * 0.38, -r],
        [0, 0.155, -0.15],
      ],
      [0.065, 0.002],
    );
  fist.enchanted = kind === "tidecaller" || kind === "arena_overlord";
  const glove = skin ? cloth : heavy ? iron : "#3d3034";
  fist.loft(
    glove,
    [
      [-0.78 * r, 0.65 * r, 0.8 * r],
      [0, r, 1.01 * r],
      [0.84 * r, 0.73 * r, 0.72 * r],
    ],
    10,
    0.72,
  );
  for (let i = -1; i <= 1; i++)
    fist.tube(
      glove,
      [
        [s * r * 0.7, i * r * 0.51, -0.47 * r],
        [0, i * r * 0.51, -0.95 * r],
        [-s * r * 0.64, i * r * 0.48, -0.64 * r],
      ],
      [r * 0.29, r * 0.32, r * 0.21],
      6,
      1,
    );
  fist.tube(
    glove,
    [
      [-s * r * 0.51, r * 0.61, -0.12 * r],
      [-s * r * 0.91, 0, -0.63 * r],
    ],
    r * 0.364,
  );
  gear(fist, s);
  const hand = fist.finish();
  return { s, hand, shoulder: new Vector3(), solve: chain(upper.finish(), lower.finish(), hand, l) };
}

export function animateGuard(
  root: TransformNode,
  rig: TransformNode,
  size: number,
  kind: string,
  base: string,
  dark: string,
  lit: string,
  hip: number,
  width: number,
  heavy: boolean,
  small: boolean,
  body: Mesh,
  head: Mesh,
  gear: Gear,
) {
  const arms = [-1, 1].map((side) => arm(rig, side, kind, base, dark, lit, heavy, gear));
  const joint = Quaternion.Identity();
  const bow = root.metadata.archerBow;
  const thrust = kind === "lancer",
    hammer = kind === "warden",
    fists = kind === "brute",
    cleave = kind === "arena_overlord" || kind === "reaper";
  const magic = !hip && !cleave,
    thrower = kind === "bombardier";
  const fume = magic || cleave;
  const pulse = fume ? new Sculpt(rig, "rune-spark") : null;
  if (pulse) {
    pulse.enchanted = true;
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const x = Math.sin(a),
        z = Math.cos(a);
      pulse.tube(
        i % 3 ? lit : gold,
        [
          [0.25 * x, 0, 0.25 * z],
          [0.265 * x, 0.066, 0.265 * z],
          [0.27 * x, 0.16, 0.27 * z],
        ],
        [0.004, 0.022, 0.002],
        5,
        1,
      );
    }
    const arc = Array.from({ length: 25 }, (_, i): [number, number, number] => [
      Math.sin((i * Math.PI) / 12) * 0.215,
      0,
      Math.cos((i * Math.PI) / 12) * 0.215,
    ]);
    pulse.tube(lit, arc, 0.009, 5, 1);
  }
  const glyph = pulse?.finish();
  if (glyph) glyph.isPickable = false;

  const y = body.position.y,
    neck = head.position.y - y;
  root.metadata.articulated = true;
  movement(root, size, kind, hip, base, dark, (time, phase, run, bob, c) => {
    const breath = Math.sin(time * 2.7),
      step = run * Math.sin(phase);
    const strike = c.stunned || c.casting ? -1 : c.swing,
      lift = c.stunned || strike >= 0 ? -1 : c.release;
    // Anticipation, acceleration, recoil and recovery run on separate curves.
    // The enemy's cast can already have held the ready pose for several seconds.
    const build = c.casting && !c.stunned ? ramp(c.cast, 0, 0.81) : 0;
    const wind = build + ramp(strike, 0, 0.23) * (1 - ramp(strike, 0.235, 0.405)) + (lift < 0 ? 0 : 1 - ramp(lift, 0, 0.21));
    const hit =
      ramp(strike, 0.235, 0.435) * (1 - ramp(strike, 0.49, 1)) + ramp(lift, 0, 0.22) * (1 - ramp(lift, 0.29, 0.97));
    const blade =
      ramp(strike, 0.289, 0.443) * (1 - ramp(strike, 0.551, 1)) + ramp(lift, 0.046, 0.255) * (1 - ramp(lift, 0.352, 1));
    const force = Math.max(wind, hit),
      stun = +c.stunned;
    const channel = magic && c.casting ? Math.sin(c.cast * Math.PI) * 0.136 : 0;
    const side = fists ? c.side : 1;
    const bodyTwist = (step * 0.13 + (hit * 0.48 - wind * 0.57) * side) * (magic ? 0.65 : 1);
    root.rotation.z = strike >= 0 ? 0.068 * (wind - hit) * side : 0;
    if (root.metadata.footingMesh) root.metadata.footingMesh.rotation.z = -root.rotation.z;
    const yaw = bow ? 0.39 + 0.53 * wind + 0.28 * hit : bodyTwist;
    const press = hip ? 0.066 : 0;
    body.rotation.set(
      (small ? -0.16 : -0.06) + 0.16 * wind - 0.26 * hit - 0.18 * stun - 0.061 * run,
      yaw,
      0.044 * step + 0.069 * force * side,
    );
    body.position.set(
      0.03 * step + 0.061 * (wind - hit) * side,
      y + bob - press * (wind + 0.5 * hit + stun) + (!hip ? 0.128 * wind : 0),
      wind * 0.064 - hit * (magic ? 0.089 : 0.168),
    );
    Quaternion.FromEulerVectorToRef(body.rotation, joint);
    head.position
      .set(0, neck, heavy ? -0.146 : small ? -0.174 : -0.068)
      .applyRotationQuaternionInPlace(joint)
      .addInPlace(body.position);
    head.rotation.set(
      -0.057 + 0.027 * breath + 0.159 * wind - 0.12 * hit - 0.51 * stun + 0.028 * step,
      yaw * 0.26,
      -0.103 * wind + 0.049 * hit,
    );
    if (bow) {
      const draw = 0.19 + wind * 0.542;
      bow.bowRig.position.set(
        0.196 - 0.08 * wind,
        1.104 + bob + 0.228 * wind + 0.188 * hit,
        -0.469 - 0.322 * wind - 0.267 * hit,
      );
      bow.bowRig.rotation.set(-0.129 + 0.19 * wind, 0.142 * (1 - wind), -0.23 + 0.157 * wind);
      if (bow.bowStringPoints[1].z !== draw) {
        bow.bowStringPoints[1].z = draw;
        MeshBuilder.CreateLines(bow.bowString.name, { points: bow.bowStringPoints, instance: bow.bowString });
        bow.heldArrow.position.z = draw - 0.855;
      }
      bow.heldArrow.isVisible = hit < 0.36;
    }
    for (const { s, hand, shoulder, solve } of arms) {
      shoulder
        .set(s * width, 0.2, 0)
        .applyRotationQuaternionInPlace(joint)
        .addInPlace(body.position);
      const main = s === side,
        walking = (1 - force) * step * s;
      let x = s * (width + 0.112 + 0.026 * breath),
        py = -0.44 - 0.021 * breath,
        z = -0.281 + 0.231 * walking;
      let pitch = -0.238 - 0.197 * walking,
        turn = 0.042 * breath,
        roll = -s * 0.12;
      if (bow) {
        hand.position.set(0, 0, s === 1 ? 0 : bow.bowStringPoints[1].z);
        Quaternion.FromEulerVectorToRef(bow.bowRig.rotation, joint);
        hand.position.applyRotationQuaternionInPlace(joint).addInPlace(bow.bowRig.position);
        if (s < 0) {
          hand.position.x -= 0.081 + 0.28 * hit;
          hand.position.z += 0.16 * hit;
        }
        Quaternion.FromEulerVectorToRef(body.rotation, joint);
      } else {
        if (magic) {
          const rite = c.ability === "boss_geyser" || c.ability === "boss_maelstrom" || c.ability === "enemy_mend";
          // Both palms turn inward to gather power. The trident and
          // long staves tip down after the shoulder starts to descend.
          x += s * ((rite ? 0.367 : 0.189) * wind - hit * 0.22 - channel);
          roll += s * channel * 2.7;
          z -= channel;
          py += wind * (main ? 0.81 : 0.59) + hit * (rite ? 0.144 : 0.46);
          z -= hit * 0.36;
          pitch += 0.28 * wind - (rite ? 1.19 : 0.712) * blade;
          roll -= s * 0.29 * wind;
        } else if (main) {
          if (thrust) {
            x -= 0.26 * hit;
            py += 0.303 * wind + 0.32 * hit;
            z += 0.528 * wind - 0.367 * hit;
            pitch -= 0.55 + 0.736 * wind + 0.88 * hit;
            turn += 0.11 * hit;
          } else if (fists) {
            x += side * (0.142 * wind - 0.311 * hit);
            py += 0.52 * wind + 0.451 * hit;
            z += 0.374 * wind - 0.419 * hit;
          } else {
            x += 0.195 * wind - hit * (cleave ? 0.428 : 0.239);
            py += wind * (thrower ? 0.925 : 0.79) + hit * (hammer ? 0.169 : 0.346);
            z += 0.46 * wind - 0.331 * hit;
            pitch += wind * 0.71 - (hammer ? 1.78 : cleave ? 1.49 : 1.415) * blade;
            turn += -0.575 * wind + blade * (cleave ? 0.962 : 0.465);
            roll += -0.644 * wind + 0.404 * blade;
          }
        } else {
          x += s * (0.058 * wind + 0.153 * hit);
          py += 0.302 * wind + 0.187 * hit;
          z += -0.254 * wind + 0.219 * hit;
          pitch = thrust || hammer ? 0.023 : 0.072 + 0.303 * wind;
          turn -= 0.382 * hit;
        }
        hand.position.set(x, shoulder.y + py - 0.109 * stun, shoulder.z + z);
      }
      hand.rotation.set(pitch, turn, roll);
      solve(shoulder, s * 0.817, -1, 0.49);
      if (s === -1 && glyph) {
        const power = c.casting ? build : lift >= 0 ? 1 - ramp(lift, 0, 0.54) : 0;
        glyph.isVisible = power > 0.01 && visuals.gear;
        if (glyph.isVisible) {
          glyph.position.copyFrom(hand.position);
          glyph.position.y += 0.14;
          glyph.scaling.setAll(power);
          glyph.rotation.set(0.27, visuals.motion ? time * 4.67 : 0, 0.13);
        }
      }
    }
  });
}
