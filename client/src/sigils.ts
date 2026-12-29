import { ShaderMaterial, TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const gilt = "m#ffc247",
  pearl = "g#fff6b8",
  steel = "m#abcde8";

function polar(r: number, a: number, y: number): Point {
  return [r * sin(a), y, r * cos(a)];
}

export function crown(parent: TransformNode) {
  const ornate = new Sculpt(parent, "coronet");
  ornate.loft(
    "m#a45718",
    [
      [0, 0.337, 0.337],
      [0.073, 0.398, 0.398],
      [0.14, 0.42, 0.42],
    ],
    48,
  );
  ornate.loft(
    pearl,
    [
      [0.031, 0.382, 0.382],
      [0.055, 0.401, 0.401],
    ],
    48,
  );
  ornate.loft(
    gilt,
    [
      [0.095, 0.419, 0.419],
      [0.145, 0.432, 0.432],
    ],
    48,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      tip = i % 2 ? 0.395 : 0.515;
    // Concave fleurons taper into alternating points with ruby and garnet settings.
    ornate.surface(gilt, 7, 10, (u, k) => {
      const h = u / 6,
        v = ((k < 5 ? k : 9 - k) / 4 - 0.5) * 2;
      return polar(
        0.396 + h * 0.107 + (k < 5 ? 0.023 : -0.022),
        a + v * 0.399 * (1 - 0.98 * h),
        0.122 + (tip - 0.122) * h ** 1.41,
      );
    });
    ornate.tube(gilt, [polar(0.38, a, 0.113), polar(0.51, a, tip)], [0.081, 0.019]);
    ornate.orb(gilt, polar(0.517, a, tip), [0.055, 0.06, 0.055]);
    ornate.orb(i % 2 ? "g#ff873a" : "g#f62142", polar(0.473, a, 0.176), [0.062, 0.088, 0.062], [0, a, 0]);
    ornate.orb(pearl, polar(0.447, a + 0.38, 0.123), [0.032, 0.032, 0.032]);
  }
  ornate.finish().isPickable = false;
}

export function glyph(parent: TransformNode, disarm: boolean) {
  const s = new Sculpt(parent, disarm ? "disarmed" : "prey");
  for (const d of [-1, 1]) {
    if (disarm) {
      // The visible blade and guard cross above the target even when it turns.
      const tilt = (u: number, v: number): [number, number] => [0.707 * (u + d * v), 0.707 * (v - d * u)];
      const line = (u: number, v: number): Point => [...tilt(u, v), d * 0.055];
      s.plate(
        "g#ffe5ac",
        [tilt(-0.064, -0.196), tilt(-0.071, 0.366), tilt(0, 0.61), tilt(0.071, 0.366), tilt(0.064, -0.196)],
        d * 0.055,
        0.043,
      );
      s.tube(
        "g#ff5820",
        [line(-0.061, -0.19), line(-0.07, 0.364), line(0, 0.632), line(0.07, 0.364), line(0.06, -0.19)],
        0.024,
      );
      s.tube("m#49162d", [line(0, -0.539), line(0, -0.21)], 0.052);
      s.tube(
        gilt,
        [line(-0.213, -0.145), line(-0.14, -0.24), line(0.14, -0.24), line(0.213, -0.145)],
        [0.024, 0.06, 0.06, 0.024],
      );
      s.orb("g#ff4333", line(0, -0.543), [0.06, 0.062, 0.06]);
    } else {
      s.tube(
        "g#ff2115",
        [
          [d * 0.381, 0.158, 0],
          [d * 0.231, -0.124, 0],
          [0, -0.394, 0],
        ],
        [0.018, 0.081, 0.017],
      );
      s.tube(
        "g#ff4a19",
        [
          [d * 0.261, 0.174, 0],
          [d * 0.153, 0.07, 0],
          [0, -0.08, 0],
        ],
        [0.054, 0.062, 0.024],
      );
      s.tube(
        "m#6c1321",
        [
          [d * 0.397, 0.157, -0.046],
          [d * 0.235, -0.127, -0.046],
          [0, -0.421, -0.046],
        ],
        [0.05, 0.11, 0.053],
      );
    }
  }
  if (!disarm) {
    s.tube(
      "g#ff351c",
      [
        [0, -0.09, 0],
        [0, 0.346, 0],
      ],
      0.056,
    );
    s.orb("g#ffd970", [0, 0.367, 0], [0.063, 0.064, 0.064]);
  }
  s.finish().isPickable = false;
}

export function cyclone(parent: TransformNode) {
  const s = new Sculpt(parent, "gale");
  for (let j = 0; j < 3; j++) {
    const points: Point[] = [],
      radii = [];
    for (let i = 0; i < 48; i++) {
      const v = i / 47,
        a = v * tau * 1.35 + (j * tau) / 3;
      points.push(polar(0.293 + v * 0.945, a, 0.15 + 2.42 * v + 0.115 * sin(v * tau)));
      radii.push(0.038 * sin(v * PI));
    }
    s.tube(j === 1 ? "g#c2ffcd" : "g#b8e4ed", points, radii, 6, 1);
  }
  for (let i = 0; i < 11; i++) {
    const v = i / 11,
      a = v * tau * 2.7;
    s.orb(
      i % 2 ? "#84bd4a" : "#daca61",
      polar(0.458 + 0.82 * v, a, 0.147 + 2.45 * v),
      [0.145, 0.024, 0.061],
      [0.3, a, 0.63],
      9,
    );
  }
  const mesh = s.finish();
  mesh.isPickable = false;
  opacity(mesh.material as ShaderMaterial, 0.79);
}

export function bindWings(parent: TransformNode) {
  // Twin flares on the boots, with the flight feathers sweeping behind the character.
  for (const d of [-1, 1]) {
    const s = new Sculpt(parent, "sun-feather");
    for (let i = 0; i < 4; i++) {
      const base: Point = [0.255 * d, 0.235, -0.032];
      const tip: Point = [(0.79 - 0.052 * i) * d, 0.743 - 0.162 * i, 0.446 + 0.104 * i];
      s.tube(i % 2 ? "g#ffad18" : "g#fff169", [base, [0.493 * d, 0.381 - i * 0.051, 0.183], tip], [0.022, 0.059, 0.001]);
    }
    s.orb("g#ffffbc", [d * 0.31, 0.271, 0], [0.071, 0.102, 0.069]);
    s.finish().isPickable = false;
  }
}
export function flyingLinks(parent: TransformNode) {
  const chain = new Sculpt(parent, "links");
  for (let i = 0; i < 3; i++) {
    const path: Point[] = Array.from({ length: 15 }, (_, j) => {
      const v = (j / 14) * tau;
      return [cos(v) * 0.12 + (i - 1) * 0.178, i % 2 ? sin(v) * 0.07 : 0, i % 2 ? 0 : sin(v) * 0.07];
    });
    chain.tube(i % 2 ? gilt : "g#ffe67f", path, 0.024, 7, 1);
  }
  chain.finish().isPickable = false;
}

export function reflector(parent: TransformNode) {
  const s = new Sculpt(parent, "silver");
  const x = -0.203,
    y = 1.106,
    z = -0.855;
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    const arc = (r: number, da: number, depth: number): Point => [x + sin(a + da) * r, y + cos(a + da) * r, z + depth];
    s.tube("g#9eecff", [arc(0.96, -0.292, 0.12), arc(0.951, 0, 0.101), arc(0.96, 0.292, 0.12)], 0.022);
    s.tube("g#bdffff", [arc(0.92, -0.195, 0.089), arc(0.859, 0, 0.067), arc(0.92, 0.195, 0.089)], [0, 0.036, 0]);
    s.orb(steel, arc(0.985, 0, 0.103), [0.043, 0.044, 0.049]);
  }
  s.finish().isPickable = false;
  const disc = new Sculpt(parent, "mirror");
  disc.orb("m#72d7ff", [x, y, z], [0.941, 0.941, 0.16], undefined, 38);
  const lens = disc.finish();
  lens.isPickable = false;
  opacity(lens.material as ShaderMaterial, 0.37);
}

function opacity(mat: ShaderMaterial, value: number) {
  mat.alpha = value;
  mat.setFloat("opacity", value);
}
