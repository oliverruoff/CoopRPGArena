import type { Point, Sculpt } from "./sculpt";
import { Rig, basalt, bone, brass, cyan, eyes, gem, gold, hoop, mirror, night,
  sides, sparks, steel, swing, tau, vane, white } from "./raid-foes-rig";

const violet = "m#8240c8", glass = "m#34bcde", pearl = "m#cedffd", amethyst = "#351f68";
const rose = "#cc3658", silk = "#ecd799", wine = "#731d51", ruby = "g#ff4479";
const acid = "g#abff43", ivy = "#235143", leaf = "#76ac37";

export function witch(rig: Rig, boss: boolean) {
  const trim = boss || rig.elite ? gold : steel;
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
      if (boss) gem(h, glass, [.136 * d, .231, -.079], .076, .203, .171 * d);
    }
    gem(h, boss ? cyan : glass, [0, .288, .017], .101, .19);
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
  if (!boss) return;
  rig.part("shattered-halo", [0, 1.21, .29], p => {
    hoop(p, gold, [0, 0, 0], .566, .021);
    for (let i = 0; i < 12; i++) {
      const a = tau * i / 12;
      const xy = (r: number, x: number): [number, number] =>
        [r * Math.sin(a) + x * Math.cos(a), r * Math.cos(a) - x * Math.sin(a)];
      const r = i % 2 ? .788 : 1.025;
      p.plate(i % 2 ? violet : glass, [xy(.36, 0), xy(.628, .114), xy(r, .03), xy(.715, -.108)], 0, .098);
      p.plate(i % 2 ? pearl : cyan, [xy(.502, 0), xy(.65, .041), xy(r - .021, .029)], -.052, .019);
      p.orb(gold, [...xy(.554, 0), -.057], [.051, .051, .057], undefined, 9);
    }
  }, (p, {t, load, size}) => {
    p.rotation.z = t * .168 + load * .456;
    p.scaling.setAll(size * (.931 + load * .135 + Math.sin(t * 2) * .026));
  });
  sparks(rig, .546, .65, cyan, 7);
  rig.reveal(2, "crown-shards", [0, 1.052, .194], b => {
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9;
      const x = .921 * Math.cos(a), z = .742 * Math.sin(a);
      gem(b, glass, [x, 0, z], .089, .274, x * .104);
      gem(b, cyan, [x, .237, z], .053, .121, x * .054);
    }
  }, (p, {t, load}) => p.rotation.set(.311 * Math.cos(t), -1.037 * t, .432 + .357 * load));
}

function fan(s: Sculpt, side: number, upper: boolean) {
  const corner: Point = upper ? [1.223 * side, .637, .184] : [.592 * side, -.821, .31];
  const edges = upper
    ? [[.27, .41], [.584, .655], [.937, .765], [1.223, .637], [1.045, .265], [.755, .011], [.429, -.074]]
    : [[.52, -.015], [.895, -.123], [.87, -.425], [.592, -.821], [.269, -.571], [.106, -.173]];
  const outline: [number, number][] = [[0, 0], ...edges.map(([x, y]): [number, number] => [x * side, y])];
  s.plate(wine, outline, .14, .066);
  s.plate(upper ? silk : rose, outline.map(([x, y]) => [x * .91, y * .92]), .106, .044);
  s.plate(upper ? rose : silk, outline.map(([x, y]) => [x * .886, y * .899]), .18, .032);
  for (const [x, y] of outline.slice(1)) {
    s.tube(brass, [[0, 0, .06], [x * .625, y * .692, .067], [x, y, .125]], [.021, .018, .003], 7);
    s.tube(wine, [[0, 0, .207], [x * .625, y * .692, .208], [x, y, .153]], [.019, .015, .003], 7);
    s.orb(bone, [x * .956, y * .93, .089], [.026, .026, .031], undefined, 8);
  }
  const [x, y] = corner;
  const r = upper ? .208 : .128;
  for (const [color, f] of [[wine, 1.11], [gold, .857], [night, .726], [ruby, .412]] as const) {
    s.orb(color, [x * .644, y * .607, .049 + .055 * (f - 1)], [r * f, r * f * .92, .043],
      [0, 0, side * .47], 15);
  }
  gem(s, white, [x * .644, y * .607, -.021], .018, r * .38);
  s.orb(wine, [x * .644, y * .607, .198], [r, r, .031], undefined, 12);
  s.orb(ruby, [x * .644, y * .607, .215], [r * .609, r * .609, .025], undefined, 12);
  gem(s, bone, [x * .644, y * .607, .24], .027, r * .467);
}

export function moth(rig: Rig) {
  rig.part("body", [0, 1.103, 0], b => {
    b.tube(wine, [[0, .284, -.083], [0, .071, 0], [0, -.257, .13], [0, -.61, .361]], [.186, .248, .169, .012], 18);
    for (let i = 0; i < 4; i++) {
      const r = .209 - .036 * i;
      b.orb(i % 2 ? gold : rose, [0, -.112 - .122 * i, .035 + i * .081], [r, r * .623, r]);
    }
    for (const d of sides) {
      for (let i = 0; i < 4; i++) b.orb(bone, [d * (.043 + i * .079), .261 - .012 * i, -.117 + i * .034],
        [.123, .146 - i * .011, .14], [0, 0, -d * .19]);
      for (let i = 0; i < 2; i++) b.tube(brass, mirror(d, [[.117, -.053 - i * .102, .035],
        [.28 + i * .083, -.226, -.197], [.152 + i * .161, -.411 - i * .061, -.274]]), [.063, .031, .002]);
    }
  });
  rig.part("head", [0, 1.507, -.14], h => {
    h.orb(wine, [0, 0, 0], [.224, .221, .183]);
    h.loft(bone, [[-.218, .022, .05, 0, -.151], [-.078, .145, .134, 0, -.112],
      [.096, .182, .113, 0, -.1], [.197, .085, .091, 0, -.081]]);
    eyes(h, ruby, .086, -.017, -.213, .07);
    gem(h, gold, [0, .081, -.212], .032, .135);
    for (const d of sides) {
      h.tube(brass, mirror(d, [[.091, .124, 0], [.182, .341, 0], [.353, .481, .038], [.471, .477, .073]]), [.036, .031, .021, .002]);
      for (let i = 0; i < 5; i++) gem(h, i % 2 ? ruby : gold, [d * (.162 + i * .047), .342 + i * .033, 0], .021, .079, -.031 * d);
    }
  });
  for (const d of sides) for (const upper of [true, false]) {
    rig.part(d + (upper ? "-sail" : "-train"), [.133 * d, upper ? 1.313 : 1.178, .004], s => fan(s, d, upper),
      (p, {t, load, hit}) => {
        p.rotation.y = -d * (.353 + (upper ? .371 : .266) * Math.sin(t * 4.65 + (upper ? 0 : -.574)) - .36 * load);
        p.rotation.z = d * (.122 * Math.sin(t * 4.65) + load * .305 - hit * .24);
      });
  }
  rig.part("censer", [0, 1.24, -.282], s => {
    s.tube(gold, [[0, 0, 0], [0, -.664, 0]], .019);
    for (let i = 1; i < 5; i++) gem(s, gold, [0, -.123 * i, 0], .043);
    s.loft(gold, [[-.896, .184, .184], [-.78, .116, .116], [-.647, .107, .107], [-.597, .042, .042]]);
    gem(s, ruby, [0, -.949, 0], .071, .125);
    gem(s, ruby, [0, -.784, -.127], .047, .076);
  }, (p, {t, load}) => p.rotation.z = Math.sin(t * 2.71) * (.227 + load * .417));
  rig.reveal(2, "chorus", [0, .404, 0], p => {
    for (let i = 0; i < 5; i++) {
      const x = .775 * Math.sin(i * tau / 5), z = .775 * Math.cos(i * tau / 5);
      p.loft(gold, [[-.111, .123, .123, x, z], [-.043, .079, .079, x, z],
        [.032, .071, .071, x, z], [.08, .01, .01, x, z]], 11);
      gem(p, ruby, [x, -.123, z], .032, .105);
      p.tube(rose, [[x, .078, z], [x, .203, z], [x * .941, .387, z * .941]], [.013, .022, .001]);
    }
  }, (p, {t, size, load}) => {
    p.rotation.set(0, .79 * t, .164 * Math.sin(t * 3.42));
    p.position.y += size * (.069 * Math.sin(t * 4.1) + load * .31);
  });
}

export function bloom(rig: Rig) {
  rig.part("body", [0, .686, .064], b => {
    b.tube(ivy, [[0, -.633, 0], [-.115, -.43, .123], [.139, -.095, .163], [0, .334, .024]], [.395, .344, .238, .349], 18, 3);
    for (let i = 0; i < 9; i++) {
      const a = tau * i / 9;
      const r = (k: number, y: number, a2 = 0): Point => [k * Math.sin(a + a2), y, k * Math.cos(a + a2)];
      b.tube(i % 2 ? ivy : leaf, [r(.127, -.391), r(.51, -.51, .261), r(.782, -.59), r(.936, -.646, -.227)], [.216, .14, .063, .004]);
      b.tube(acid, [r(.309, -.398, .171), r(.49, -.373, .26), r(.73, -.533)], [.013, .019, .002]);
      b.tube(ivy, [r(.224, -.368), r(.485, -.185), r(.556, .083, .243)], [.123, .104, .003]);
      b.orb(acid, r(.454, -.209), [.054, .047, .066]);
    }
  });
  for (const d of sides) rig.part(d + "-arm", [.34 * d, .396, 0], a => {
    a.tube(ivy, mirror(d, [[0, 0, 0], [.456, .102, -.231], [.687, .491, -.144], [.643, .787, .114], [.485, .813, .009]]),
      [.115, .101, .084, .059, .037], 11, 3);
    for (let i = 0; i < 3; i++) {
      const x = .565 + .076 * Math.sin(i);
      a.tube(leaf, mirror(d, [[x, .287 + .155 * i, -.164 + .07 * i], [x + .27, .424 + .162 * i, -.093 + .07 * i]]), [.089, .004]);
    }
    a.orb(acid, [.48 * d, .827, 0], [.147, .163, .139]);
    a.orb(wine, [.48 * d, .933, 0], [.237, .12, .219]);
    for (let i = -1; i <= 1; i++) a.orb(rose, [.48 * d + i * .117, .987, -.146], [.047, .029, .042], undefined, 8);
  }, (p, {t, load}) => {
    p.rotation.z = d * (.09 * Math.sin(t * 2.4 + d) - .206 * load);
    p.rotation.x = .162 * Math.cos(t * 1.7 + d) - .493 * load;
  });
  rig.part("head", [0, 1.188, -.127], h => {
    h.orb(ivy, [0, 0, 0], [.438, .46, .344]);
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7, x = Math.sin(a), y = Math.cos(a);
      h.tube(leaf, [[0, 0, .303], [.274 * x, .29 * y, .237], [.463 * x, .476 * y, .014]],
        [.093, .077, .001]);
      h.orb(acid, [.237 * x, .232 * y, .279], [.043, .043, .038], undefined, 8);
    }
    h.orb(night, [0, -.026, -.236], [.363, .342, .181]);
    hoop(h, wine, [0, -.03, -.312], .321, .073);
    for (let i = 0; i < 16; i++) {
      const ray = (r: number, z: number, a = tau * i / 16): Point => [r * Math.sin(a), r * Math.cos(a) - .03, z];
      h.tube(bone, [ray(.323, -.353), ray(.286, -.448), ray(i % 2 ? .162 : .215, -.474)], [.053, .041, .002]);
    }
    h.orb(acid, [0, -.03, -.39], [.177, .145, .082]);
    gem(h, night, [0, -.03, -.473], .042, .127);
  });
  rig.part("corolla", [0, 1.18, -.117], p => {
    for (let i = 0; i < 13; i++) {
      const a = tau * i / 13, r = i % 2 ? .729 : .914;
      const at = (u: number, v: number, w: number): Point =>
        [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a), w];
      const start = at(0, .273, -.082), tip = at(.09, r, -.136);
      vane(p, i % 2 ? "#fd8067" : rose, [[start, start], [at(-.16, .423, -.108), at(.154, .42, -.085)],
        [at(-.194, r * .782, .081), at(.193, r * .79, .062)], [tip, tip]], .063);
      p.tube(i % 2 ? gold : ruby, [start, at(.011, .472, -.168), at(.023, r * .786, -.006), tip], [.021, .027, .013, .002]);
      p.orb(acid, at(.073, r * .74, -.041), [.039, .039, .042], undefined, 8);
    }
  }, (p, {t, size, load}) => {
    p.scaling.setAll(size * (.921 + .055 * Math.sin(t * 2) + load * .157));
    p.rotation.z = .123 * t + .395 * load;
  });
  sparks(rig, .879, .765, acid, 17);
  rig.reveal(2, "spores", [0, .849, 0], p => {
    for (let i = 0; i < 17; i++) {
      const a = i * tau / 17, r = .929 + .125 * Math.sin(i * 5), h = Math.sin(i * 7.119) * .434;
      const size = i % 2 ? .076 : .046;
      p.orb(i % 3 ? acid : ruby, [r * Math.sin(a), h, r * Math.cos(a)], [size, size, size], undefined, 10);
    }
  }, (p, {t, size, load}) => {
    p.rotation.y = -t * .657;
    p.position.y += size * (.18 * Math.sin(t * 2.14) + load * .241);
  });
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
