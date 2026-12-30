import type { Point } from "./sculpt";
import { Rig, basalt, cyan, eyes, gem, gold, hoop, mirror, night,
  sides, sparks, steel, swing, tau } from "./raid-foes-rig";

const violet = "m#8240c8", glass = "m#34bcde", pearl = "m#cedffd", amethyst = "#351f68";
const acid = "g#abff43", ivy = "#235143", leaf = "#76ac37";

export function witch(rig: Rig) {
  const trim = rig.elite ? gold : steel;
  rig.part("body", [0, .98, 0], b => {
    b.loft(amethyst, [[-.695, .41, .368], [-.36, .3, .252], [-.017, .14, .136],
      [.195, .271, .194], [.31, .23, .153], [.44, .093, .091]]);
    for (let i = 0; i < 10; i++) {
      const a = i * tau / 10, x = Math.sin(a), z = -Math.cos(a);
      b.tube(i % 2 ? violet : glass, [[x * .124, .027, z * .102], [x * .241, -.33, z * .221],
        [x * .434, -.56, z * .387], [x * .485, i % 2 ? -.74 : -.87, z * .45]], [.044, .111, .123, .001], 9, 1);
    }
    b.loft(trim, [[-.132, .212, .203], [-.022, .172, .166], [.037, .186, .169]], 16, .6);
    for (const d of sides) {
      b.tube(trim, mirror(d, [[0, .021, -.183], [.166, .173, -.139], [.23, .287, 0], [.18, .417, .073]]), [.043, .048, .064, .002]);
      b.tube(glass, mirror(d, [[.165, .216, 0], [.279, .274, .034], [.434, .53, .124]]), [.115, .112, .002]);
      b.tube(cyan, mirror(d, [[0, -.06, -.183], [.136, -.27, -.248], [.192, -.57, -.454]]), .017);
    }
    gem(b, cyan, [0, .175, -.178], .071, .164);
  });
  rig.part("head", [0, 1.53, -.049], h => {
    h.orb(night, [0, 0, -.036], [.203, .241, .191]);
    h.orb(violet, [0, .058, .047], [.24, .24, .234]);
    eyes(h, cyan, .088, .018, -.203, .074);
    gem(h, trim, [0, .139, -.234], .044, .103);
    gem(h, trim, [0, .064, .272], .076, .144);
    gem(h, cyan, [0, .068, .314], .036, .081);
    for (const d of sides) {
      h.tube(pearl, mirror(d, [[0, .092, -.227], [.16, .179, -.137], [.228, .122, 0], [.23, -.147, .072],
        [.34, -.292, .161], [.235, -.486, .26]]), [.022, .069, .084, .073, .056, .005]);
      h.tube(trim, mirror(d, [[.117, -.191, -.11], [.195, -.031, -.098], [.236, .136, -.032], [.298, .27, .053]]), [.004, .028, .041, .003]);
    }
    gem(h, glass, [0, .288, .017], .101, .19);
  });
  for (const d of sides) rig.part(d + "-arm", [d * .244, 1.23, .007], a => {
    a.tube(amethyst, mirror(d, [[0, 0, 0], [.092, -.263, -.026], [.261, -.12, -.323]]), [.108, .085, .044], 12);
    a.tube(pearl, mirror(d, [[.129, -.216, -.11], [.23, -.14, -.286]]), [.092, .053]);
    a.tube(trim, mirror(d, [[.206, -.164, -.232], [.243, -.141, -.281]]), .076);
    a.orb(basalt, [.254 * d, -.11, -.322], [.067, .056, .074]);
    if (d < 0) {
      a.tube(trim, [[-.147, -.916, -.215], [-.26, -.113, -.321], [-.339, .337, -.347]], [.012, .032, .046]);
      hoop(a, trim, [-.342, .478, -.347], .175, .025, false, .62, tau - .62);
      gem(a, cyan, [-.342, .488, -.346], .083, .176);
      gem(a, violet, [-.152, -.861, -.237], .057, .141);
    } else {
      for (let i = -1; i <= 1; i++) a.tube(pearl, [[.24 + i * .026, -.109, -.326],
        [.26 + i * .036, -.071, -.395], [.26 + i * .049, -.026, -.433]], [.021, .015, .001]);
      gem(a, cyan, [.276, .074, -.364], .071, .119);
    }
  }, swing(d, d < 0 ? .51 : .85));
}

export function wisp(rig: Rig) {
  rig.part("body", [0, .88, 0], b => {
    b.tube(ivy, [[0, .355, 0], [0, .037, 0], [.101, -.278, .059], [-.144, -.489, .132], [0, -.782, .376]],
      [.013, .318, .207, .093, .004], 13, 3);
    for (const d of sides) {
      b.tube(leaf, mirror(d, [[.11, .073, 0], [.312, .085, 0], [.435, .344, .043], [.372, .523, .064]]), [.096, .116, .081, .006]);
      b.orb(acid, [d * .388, .282, -.077], [.058, .096, .044]);
    }
  });
  rig.part("head", [0, .989, -.179], h => {
    h.orb(basalt, [0, 0, 0], [.265, .252, .204]);
    eyes(h, acid, .117, 0, -.161, .09);
    gem(h, rig.elite ? gold : acid, [0, .169, -.151], .047);
  });
  rig.part("vapour-glow", [0, .6, 0], p => {
    for (const d of sides) {
      const trail: Point[] = [];
      for (let i = 0; i <= 8; i++) {
        const r = d * (.147 + i * .041);
        trail.push([r * Math.sin(i * .593), -.34 + .104 * i, r * Math.cos(i * .593)]);
      }
      p.tube(leaf, trail, [.004, .031, .039, .05, .039, .022, .017, .013, .001], 7, 1);
      for (const j of [3, 5]) p.orb(acid, trail[j], [.04, .047, .041], undefined, 8);
    }
  }, (p, {t, size, load}) => {
    p.rotation.y = -1.533 * t;
    p.scaling.y = size * (1 + .132 * Math.sin(2.42 * t) + .55 * load);
  });
  sparks(rig, .911, .487, acid, 8);
}
