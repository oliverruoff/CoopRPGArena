import { Scene, TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

// A single non-pickable mesh per fighter, anchored to their spawn.
export function buildCage(scene: Scene, red: boolean) {
  const root = new TransformNode("starting-cage", scene);
  const s = new Sculpt(root, "iron");
  const iron = "m#303144",
    bronze = "m#bc8050",
    light = red ? "g#ff5d21" : "g#43cbff";
  const point = (i: number, r: number, y: number): Point => [
    r * Math.sin((i * Math.PI) / 6),
    y,
    r * Math.cos((i * Math.PI) / 6),
  ];
  for (const y of [0.11, 2.52, 2.72]) {
    const hoop = Array.from({ length: 25 }, (_, i) => point(i * 0.5, 1.28, y));
    s.tube(y === 2.72 ? bronze : iron, hoop, y === 2.72 ? 0.064 : 0.106, 8, 1);
    s.tube(
      light,
      hoop.map(([x, h, z]) => [x, h + 0.105, z]),
      0.018,
      5,
      1,
    );
  }
  for (let i = 0; i < 12; i++) {
    s.tube(iron, [point(i, 1.28, 0.09), point(i, 1.28, 2.65)], 0.052, 7, 1);
    for (const y of [0.25, 2.38])
      s.tube(bronze, [point(i, 1.28, y - 0.071), point(i, 1.28, y + 0.071)], [0.092, 0.078], 7, 1);
    if (i % 2 === 0) {
      s.tube(iron, [point(i, 1.28, 2.66), point(i, 0.77, 3.04), [0, 3.34, 0]], [0.09, 0.075, 0.097], 7, 1);
      s.tube(bronze, [point(i, 1.28, 2.69), point(i, 1.35, 3.15)], [0.129, 0.001], 6, 1);
      s.orb(light, point(i, 1.369, 2.51), [0.068, 0.104, 0.068], [0, 0, 0], 8);
    }
  }
  s.orb(bronze, [0, 3.31, 0], [0.24, 0.146, 0.24], [0, 0, 0], 10);
  for (let i = 0; i < 26; i++) {
    const path: Point[] = Array.from({ length: 13 }, (_, j) => {
      const angle = (j * Math.PI) / 6,
        r = 0.131 * Math.sin(angle);
      return [r * (i % 2 ? 0.94 : 0.34), 3.56 + i * 0.404 + 0.27 * Math.cos(angle), r * (i % 2 ? -0.34 : 0.94)];
    });
    s.tube("m#615669", path, 0.045, 6, 1);
  }
  s.finish().isPickable = false;
  return root;
}
