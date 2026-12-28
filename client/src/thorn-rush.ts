import { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import { mobileGraphics } from "./settings";

// Build a short braided crest once and advance it with the server's swept lane.
export function thornRush(root: TransformNode, dx: number, dz: number, arena: number) {
  const length = Math.hypot(dx, dz),
    ux = dx / length,
    uz = dz / length;
  const count = mobileGraphics ? 3 : 5;
  const strands = Array.from({ length: count }, (_, i) => {
    const node = new TransformNode("thorn-runner", root.getScene());
    node.parent = root;
    node.rotation.y = Math.atan2(ux, uz);
    const s = new Sculpt(node, "briar");
    const points: Point[] = Array.from({ length: 25 }, (_, j) => {
      const t = j / 24,
        angle = t * 10 + i * 2.39;
      return [0.34 * Math.sin(angle), 0.54 + 0.43 * Math.cos(angle) + t ** 5 * 1.2, -11 * (1 - t)];
    });
    const radii = points.map((_, j) => 0.018 + 0.25 * Math.sin((Math.PI * j) / 24) ** 0.6);
    s.tube(i % 2 ? "#22572e" : "#4d8326", points, radii, 7, 1);
    s.tube(
      "g#b3ff35",
      points.map(([x, y, z], j) => [x, y + radii[j], z]),
      0.025,
      5,
      1,
    );
    for (let j = 3; j < 24; j += 2) {
      const [x, y, z] = points[j],
        d = j % 4 === 1 ? 1 : -1;
      s.tube(
        "#ffcf66",
        [
          [x, y, z],
          [x + d * 0.23, y + 0.31, z],
          [x + d * 0.35, y + 0.5, z + 0.23],
        ],
        [0.129, 0.065, 0.001],
        6,
        1,
      );
      s.orb("#81c337", [x - d * 0.21, y + 0.19, z - 0.19], [0.12, 0.049, 0.46], [0.63, d * 0.66, 0], 7);
    }
    s.finish().isPickable = false;
    return node;
  });
  return (t: number) => {
    const along = (t - 1) * length;
    for (let i = 0; i < count; i++) {
      const node = strands[i],
        side = (i / (count - 1) - 0.5) * 3.2;
      const front = along - 0.55 * Math.sin(i + 14 * t) ** 2;
      const x = ux * front + uz * side,
        z = uz * front - ux * side;
      const edge = Math.hypot(root.position.x + x, root.position.z + z);
      node.setEnabled(t >= 0 && edge < arena + 1);
      node.position.set(x, 0.22 * Math.sin(26 * t + i) - Math.max(0, edge - arena + 1), z);
      node.scaling.z = Math.max(0.001, Math.min(1, (t * length) / 11));
      node.rotation.z = 0.38 * Math.sin(t * 23 + i);
    }
  };
}
