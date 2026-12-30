import type { TransformNode } from "@babylonjs/core";
import type { Point, Sculpt } from "./sculpt";
import { beetle, drone, gladiator, kiln } from "./raid-foes-forge";
import { witch, wisp } from "./raid-foes-garden";
import { cinderfang, wildfire, pyra, torvok } from "./raid-foes-embers";
import { Rig, basalt, bone, brass, cyan, eyes, gem, gold, hoop, iron, magma, mirror, night,
  sides, sparks, step, sun, tau, vane, white } from "./raid-foes-rig";

const obsidian = "m#272136", ember = "#952820", scale = "m#582339";
const jade = "m#14888e", sea = "#194760", mint = "g#88ffcc";

function hound(rig: Rig) {
  const trim = rig.elite ? gold : iron;
  rig.part("body", [0, .704, 0], b => {
    b.tube(basalt, [[0, 0, .469], [0, -.048, .156], [0, .049, -.283], [0, .217, -.488]],
      [.247, .208, .331, .213], 16);
    for (let i = 0; i < 4; i++) {
      const z = i * .203 - .402;
      b.orb(trim, [0, .127 - i * .032, z], [.296 - .013 * i, .223, .159], [.38, 0, 0]);
      b.tube(i % 2 ? sun : magma, [[0, .22 - i * .031, z], [0, .427 - i * .042, z + .057],
        [0, .497 - i * .05, z + .218]], [.092, .066, .001]);
    }
    b.tube(brass, [[0, .136, -.421], [0, .203, -.468]], .323, 15);
  });
  rig.part("head", [0, .936, -.586], h => {
    h.orb(basalt, [0, 0, 0], [.279, .25, .284]);
    h.orb(night, [0, -.139, -.183], [.166, .128, .284]);
    h.orb(magma, [0, -.156, -.235], [.166, .034, .22]);
    h.orb(obsidian, [0, -.089, -.222], [.177, .082, .255]);
    eyes(h, sun, .13, .036, -.223, .095);
    for (const d of sides) {
      h.tube(trim, mirror(d, [[.135, .12, 0], [.218, .237, .017], [.287, .39, .142]]), [.111, .078, .001]);
      h.tube(bone, mirror(d, [[.126, -.125, -.321], [.129, -.269, -.31]]), [.046, .001]);
      h.tube(magma, mirror(d, [[.026, .254, -.036], [.035, .159, -.215], [.066, .122, -.237], [.077, .081, -.25]]), .017);
    }
  });
  for (const d of sides) rig.part(d + "-leg", [0, .625, 0], l => {
    for (const z of [-.322, .365]) {
      const x = z > 0 ? .184 * d : -.184 * d;
      l.tube(basalt, [[x, .158, z], [x, -.133, z - .044], [x, -.295, z + .088], [x, -.529, z + .016]],
        [.151, .131, .086, .071], 11);
      l.tube(magma, [[x, -.323, z + .08], [x, -.39, z + .061]], .092);
      l.orb(iron, [x, -.535, z - .03], [.116, .086, .162]);
      for (const i of sides) l.tube(bone, [[x + .057 * i, -.52, z - .134], [x + .061 * i, -.586, z - .24]], [.039, .001]);
    }
  }, step(d, .48));
  rig.part("tail", [0, .794, .485], a => {
    a.tube(basalt, [[0, 0, -.022], [0, .227, .231], [0, .462, .259]], [.115, .082, .052]);
    a.tube(magma, [[0, .324, .262], [0, .568, .273], [0, .68, .388], [0, .809, .336]], [.049, .134, .071, .001]);
  }, (p, {t}) => p.rotation.z = .377 * Math.sin(t * 3.5));
}

function tidecoil(rig: Rig) {
  rig.part("body", [0, .92, .109], b => {
    const spine: Point[] = [[.476, -.506, .031], [.082, -.486, .045], [-.36, -.31, .224],
      [-.323, .021, .326], [.126, .198, .155], [.19, .422, -.075], [0, .493, -.33]];
    const radii = [.134, .158, .205, .218, .238, .232, .186];
    b.tube(jade, spine, radii, 19, 4);
    b.tube(magma, spine.map(([x, y, z], i) => [x, y, z - radii[i] * .87]), radii.map(r => r * .322), 10, 4);
    for (let i = 1; i < spine.length - 1; i++) {
      const [x, y, z] = spine[i], start = spine[i - 1], end = spine[i + 1];
      const delta = (d: number): Point => [x + d * (end[0] - start[0]), y + d * (end[1] - start[1]), z + d * (end[2] - start[2])];
      b.tube(gold, [delta(-.042), delta(.042)], radii[i] * 1.146, 19);
      b.tube(brass, [delta(-.08), delta(-.029)], radii[i] * 1.128, 19);
      b.tube(sea, [[x, y, z + .118], [x, y + .087, z + .37], [x, y + .031, z + .575]], [.111, .059, .001]);
      b.tube(magma, [[x, y + .142, z + .219], [x, y + .155, z + .361],
        [x, y + .126, z + .519], [x, y + .204, z + .623]], [.035, .063, .031, .002]);
    }
  });
  rig.part("head", [0, 1.429, -.308], h => {
    h.orb(jade, [0, .02, -.04], [.313, .287, .403]);
    h.orb(bone, [0, -.123, -.222], [.262, .131, .309]);
    h.orb(night, [0, -.071, -.257], [.259, .079, .314]);
    h.orb(sea, [0, .007, -.309], [.248, .093, .282]);
    eyes(h, mint, .202, .097, -.341, .104);
    for (const d of sides) {
      h.tube(gold, mirror(d, [[.117, .201, -.172], [.225, .371, -.017], [.177, .467, .198], [.299, .563, .333]]),
        [.093, .061, .043, .001], 11);
      h.tube(magma, mirror(d, [[.177, .467, .198], [.299, .563, .333], [.287, .697, .382]]),
        [.054, .069, .001]);
      h.tube(mint, mirror(d, [[.156, -.027, -.518], [.447, -.047, -.673], [.647, -.158, -.44], [.516, -.351, -.382],
        [.388, -.393, -.401]]), [.024, .023, .017, .011, .001], 8, 4);
      for (let i = 0; i < 3; i++) {
        h.tube(gold, mirror(d, [[.225, .075 - i * .073, -.032], [.407, .161 - i * .125, .124],
          [.585, .262 - i * .243, .287]]), [.105, .078, .002]);
        h.tube(bone, mirror(d, [[.075 + i * .061, -.038, -.552 + i * .044], [.095 + i * .061, -.162, -.547 + i * .044]]), [.042, .001]);
      }
    }
    gem(h, gold, [0, .219, -.302], .067, .163);
    gem(h, magma, [0, .223, -.348], .041, .11);
  });
  for (const d of sides) rig.part(d + "-fin", [0, 1.067, .193], a => {
    for (let i = 0; i < 5; i++) {
      const y = .889 - i * .235;
      const tip: Point = [d * (1.087 + Math.sin(i * 1.002) * .257), y, .233 + i * .054];
      const root: Point = [d * .052, -.126, 0];
      vane(a, i % 2 ? sea : jade, [[root, root], [[d * .374, y * .355, .066], [d * .425, y * .361 - .228, .015]],
        [[tip[0] * .79, y * .817, .158], [tip[0] * .737, y * .785 - .164, .101]], [tip, tip]], .049);
      a.tube(i % 2 ? magma : gold, [root, [d * .374, y * .355, .011], [tip[0] * .79, y * .817, .121], tip], [.036, .036, .025, .003]);
    }
  }, (p, {t, load}) => {
    p.rotation.z = d * (.154 * Math.sin(t * 3.14) + load * .243);
    p.rotation.y = -d * (.217 + .253 * Math.cos(t * 3.14));
  });
  rig.part("ribbon-tail", [.45, .419, .157], p => {
    p.tube(sea, [[-.031, 0, 0], [.298, .066, -.16], [.387, .205, -.365], [.22, .228, -.57]], [.139, .114, .078, .025]);
    for (const d of sides) p.tube(d > 0 ? jade : gold, [[.276, .213, -.517], [.091, .203 + d * .084, -.639],
      [-.115, .224 + d * .251, -.638]], [.037, .114, .002]);
  }, (p, {t}) => p.rotation.set(.25 * Math.sin(t * 3.7), .339 * Math.cos(t * 2.8), .167 * Math.sin(t * 2)));
  sparks(rig, .298, .832, mint, 10);
  rig.reveal(2, "currents", [0, .935, .06], p => {
    for (const d of sides) {
      const path: Point[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = i * .241;
        const r = d * (1.188 - .02 * i);
        path.push([r * Math.sin(a), .423 * Math.cos(a) + .133 * d, r * Math.cos(a)]);
      }
      p.tube(cyan, path, path.map((_, i) => .004 + i * .002), 7, 1);
      p.orb(mint, path[16], [.089, .067, .071]);
      for (let i = 9; i < 16; i += 2) {
        const [x, y, z] = path[i];
        p.orb(mint, [x, y + .083, z], [.034, .034, .034], undefined, 8);
      }
    }
  }, (p, {t, load}) => p.rotation.set(.272, t * 1.26 - load, .21 * Math.sin(2.1 * t)));
}

function dragonHead(h: Sculpt, monarch: boolean) {
  const hide = monarch ? obsidian : scale, glow = monarch ? cyan : sun;
  h.orb(hide, [0, .02, .014], [.376, .304, .395], undefined, 23);
  h.orb(night, [0, -.121, -.277], [.292, .139, .506]);
  h.orb(ember, [0, -.139, -.406], [.238, .104, .377]);
  h.orb(hide, [0, -.231, -.365], [.263, .114, .422], [-.129, 0, 0]);
  h.loft(hide, [[-.121, .244, .394, 0, -.411], [-.022, .298, .397, 0, -.433],
    [.065, .257, .357, 0, -.413], [.194, .192, .197, 0, -.192]], 16, .683);
  for (const d of sides) {
    h.orb(night, [d * .131, .036, -.736], [.053, .061, .082]);
    h.orb(magma, [d * .131, .036, -.791], [.039, .035, .046]);
    for (let i = 0; i < 5; i++) {
      const x = .089 + .16 * Math.sin(i * .497), z = -.787 + .108 * i;
      h.tube(bone, mirror(d, [[x, -.076, z], [x * .957, i === 2 ? -.296 : -.203, z - .014]]), [.047, .002]);
    }
    h.tube(bone, mirror(d, [[.228, -.22, -.541], [.239, -.137, -.598], [.267, -.043, -.657]]), [.054, .038, .001]);
    h.tube(monarch ? brass : magma, mirror(d, [[.123, .206, -.344], [.287, .174, -.273],
      [.418, .194, -.04], [.527, .208, .173]]), [.029, .067, .061, .002]);
    h.tube(hide, mirror(d, [[.244, -.163, -.126], [.399, -.041, -.036], [.578, -.066, .153]]), [.102, .139, .003]);
    h.tube(magma, mirror(d, [[.263, -.09, -.221], [.306, -.078, -.187], [.341, .014, -.192],
      [.463, .041, -.03]]), [.026, .019, .027, .003], 7, 1);
    if (monarch) {
      // Three swept volcanic horns on each side, split by seams of lava.
      for (let i = 0; i < 3; i++) {
        const x = .143 + i * .085, y = .206 - i * .104;
        const points = mirror(d, [[x, y, .02], [x + .18, y + .221, .137],
          [x + .19 + i * .104, y + .509, .316], [x + .111 + i * .204, y + .688, .418],
          [x + .092 + i * .29, y + .828, .33]]);
        h.tube(obsidian, points, [.134, .152, .092, .051, .001], 13, 3);
        const [a, b, c, e] = points;
        h.tube(brass, [a, b], [.139, .144], 12);
        h.tube(magma, [[b[0], b[1] - .026, b[2] - .156], [c[0] + .02, c[1] - .141, c[2] - .209],
          [c[0], c[1], c[2] - .104], [e[0], e[1], e[2] - .051]], [.035, .021, .03, .002], 7, 1);
      }
    } else {
      h.tube(bone, mirror(d, [[.227, .157, .044], [.391, .309, .206], [.487, .326, .544],
        [.532, .374, .817]]), [.141, .116, .068, .003], 12);
      h.tube(iron, mirror(d, [[.229, .157, .044], [.34, .277, .119]]), .146, 12);
    }
  }
  eyes(h, glow, .26, .091, -.334, .099);
  gem(h, monarch ? gold : iron, [0, .227, -.302], .105, .204);
  gem(h, glow, [0, .233, -.388], .051, .105);
}

function wingTips(d: number) {
  return mirror(d, [[1.61, .396, .274], [1.476, -.056, .535], [1.162, -.388, .632],
    [.784, -.572, .776], [.356, -.471, .574], [.032, -.338, .377]]);
}

function drakeWing(w: Sculpt, d: number) {
  const inner: Point = [0, 0, .064], knuckle: Point = [d * .677, .678, .109];
  const tips = wingTips(d);
  const toward = (p: Point, q: Point, f: number, inset = 0): Point =>
    [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f + inset, p[2] + (q[2] - p[2]) * f];
  for (let i = 0; i < 5; i++) {
    const a = tips[i], b = tips[i + 1];
    // The front and rear sheets meet along a scalloped edge. Both share
    // the same rib curve, so banking the wing cannot open a gap in the sail.
    w.surface(i % 2 ? "#ea4a28" : "#bb2730", 5, 12, (row, j) => {
      const t = row / 4, angle = tau * j / 12;
      const bulge = Math.sin(angle), arc = Math.sin(Math.PI * t);
      const edge = toward(a, b, .5 - .5 * Math.cos(angle));
      const point = toward(knuckle, edge, t * (1 - .126 * bulge * bulge), .052 * arc);
      point[2] += (.069 * bulge * bulge - .026 * bulge * d) * arc;
      return point;
    });
    const join = toward(knuckle, toward(a, b, .5), .874);
    w.tube(ember, [knuckle, toward(knuckle, join, .526), join], [.016, .011, .001]);
    w.tube(i === 0 ? scale : obsidian, [knuckle, toward(knuckle, a, .65, .05), a], [.062, .038, .005]);
    w.tube(magma, [[knuckle[0], knuckle[1], .016], toward(knuckle, a, .668), a], [.029, .012, .002]);
  }
  w.tube(scale, [inner, [.359 * d, .181, -.026], knuckle, [.972 * d, .693, .167], tips[0]], [.133, .107, .114, .092, .016], 13);
  w.tube(bone, [knuckle, [.728 * d, .83, .029], [.846 * d, .904, -.12]], [.086, .044, .003]);
  for (let i = 0; i < 3; i++) w.tube(bone, mirror(d, [[.34, .18, -.03], [.326 + .105 * i, .149, -.147],
    [.315 + .119 * i, .054, -.198]]), [.051, .032, .002]);
}

function wyvern(rig: Rig) {
  rig.part("body", [0, 1, 0], b => {
    b.tube(scale, [[0, -.162, .718], [0, -.063, .269], [0, .117, -.099], [0, .339, -.394]],
      [.184, .366, .398, .228], 17, 3);
    for (let i = 0; i < 4; i++) {
      b.orb(i % 2 ? brass : ember, [0, .15 - i * .108, -.331 + .063 * i],
        [.294 - i * .024, .116, .153], [.28, 0, 0]);
      b.tube(magma, [[0, .268 - i * .098, .095 + .17 * i],
        [0, .613 - i * .124, .37 + .179 * i]], [.137 - i * .014, .001]);
    }
  });
  rig.part("head", [0, 1.417, -.534], h => dragonHead(h, false));
  for (const d of sides) {
    const pivot: Point = [.225 * d, 1.122, 0];
    const wing = rig.part(d + "-arm", pivot, w => drakeWing(w, d), (p, {t, load, hit}) => {
      p.rotation.z = d * (Math.sin(t * 3.1) * .259 + .21 * load - .356 * hit);
      p.rotation.x = .129 * Math.cos(t * 3.1);
    });
    rig.reveal(2, d + "-burning-plumes", pivot, p => {
      for (const [x, y, z] of wingTips(d).slice(0, -1)) {
        p.tube(magma, [[x * .92, y + .091, z - .047], [x, y, z],
          [x * 1.034, y - .173, z + .18], [x * 1.096, y - .273, z + .316]], [.021, .049, .066, .002]);
        p.tube(sun, [[x, y, z - .058], [x * 1.034, y - .173, z + .123],
          [x * 1.069, y - .243, z + .24]], [.013, .033, .002]);
      }
    }, p => p.rotation.copyFrom(wing.rotation));
    rig.part(d + "-leg", [.204 * d, .935, .282], p => {
      p.tube(scale, mirror(d, [[0, 0, 0], [.127, -.297, -.128], [.213, -.476, .135], [.251, -.636, -.033]]),
        [.168, .17, .087, .069], 12);
      p.orb(iron, [.239 * d, -.656, -.051], [.145, .092, .171]);
      for (let i = -1; i <= 1; i++) p.tube(bone, [[.239 * d + i * .076, -.683, -.105],
        [.239 * d + i * .091, -.728, -.224], [.239 * d + i * .1, -.847, -.216]], [.048, .041, .002]);
    }, (p, {t, load}) => p.rotation.x = -.35 + .168 * Math.sin(t * 3.1 + d) + .64 * load);
  }
  rig.part("barbed-tail", [0, .838, .675], t => {
    t.tube(scale, [[0, 0, 0], [.021, -.19, .447], [-.175, -.114, .886], [-.13, .201, 1.16]], [.195, .116, .081, .044], 13, 3);
    for (const d of sides) t.tube(magma, [[-.14, .205, 1.149], [-.14 + d * .085, .267, 1.15], [-.14, .526, 1.243]], [.036, .061, .002]);
  }, (p, {t}) => p.rotation.y = .693 * Math.sin(t * 1.9));
}

function caldera(rig: Rig) {
  rig.part("body", [0, .924, 0], b => {
    b.loft(ember, [[-.831, .745, .591], [-.497, .557, .423], [.071, .722, .458],
      [.346, .485, .416], [.581, .305, .301, 0, -.045]], 21, .768);
    for (let i = 0; i < 5; i++) {
      const y = .37 - i * .216, r = .37 + .026 * i;
      b.tube(obsidian, [[-.5, y, .122], [-.28, y - .038, r], [0, y - .145, r + .089],
        [.28, y - .038, r], [.5, y, .122]], [.076, .136, .152, .136, .076], 11);
      b.tube(magma, [[-.412, y - .056, r], [-.222, y - .191, r + .101], [0, y - .249, r + .182],
        [.222, y - .191, r + .101], [.412, y - .056, r]], [.008, .029, .019, .029, .008]);
      b.tube(iron, [[0, y - .061, r + .063], [0, y + .105, r + .31], [0, y + .271, r + .489]],
        [.168, .083, .001], 11);
    }
    for (const d of sides) {
      // Charred, overlapping scales expose the seam of molten rock between rows.
      for (let i = 0; i < 4; i++) {
        const y = .18 - i * .203, x = .329 + i * .071;
        b.tube(obsidian, mirror(d, [[.064, y - .11, -.384], [x, y, -.34], [.667, y + .099, -.146], [.539, y + .262, .257]]),
          [.173, .176, .131, .069], 14, 3);
        b.tube(magma, mirror(d, [[.08, y - .223, -.434], [.266, y - .154, -.467], [x, y - .133, -.442],
          [.472, y - .072, -.432], [.507, y - .103, -.413], [.652, y + .008, -.274]]), [.014, .024, .017, .028, .021, .004], 7, 1);
      }
      for (let i = 0; i < 4; i++) {
        const x = .368 + i * .129, y = .881 - i * .124;
        b.tube(obsidian, mirror(d, [[.342, .107, .077], [x, .323, .216], [x + .117, y - .167, .349],
          [x + .212, y, .464]]), [.18, .171, .074, .001], 12);
        b.tube(magma, mirror(d, [[x, .268, .021], [x + .088, .381, .093],
          [x + .122, y - .164, .269], [x + .211, y, .463]]), [.018, .031, .019, .001], 7, 1);
      }
      b.tube(brass, mirror(d, [[.062, -.489, -.526], [.354, -.269, -.49], [.532, -.043, -.441], [.579, .139, -.301]]), [.018, .052, .044, .004]);
    }
    b.orb(night, [0, -.125, -.468], [.374, .372, .139]);
    hoop(b, gold, [0, -.125, -.571], .338, .036);
    b.orb("g#0c86c6", [0, -.125, -.626], [.23, .228, .148]);
  });
  rig.part("head", [0, 1.417, -.273], h => dragonHead(h, true));
  rig.part("solar-glow", [0, .805, -.673], s => {
    hoop(s, cyan, [0, 0, 0], .26, .018);
    s.orb(cyan, [0, 0, -.071], [.147, .147, .093]);
    s.orb("g#c8ffff", [0, 0, -.142], [.087, .087, .056]);
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12;
      const at = (r: number): Point => [r * Math.sin(a), r * Math.cos(a), -.064];
      s.tube(i % 2 ? white : cyan, [at(.149), at(.223), at(i % 2 ? .301 : .39)], [.012, .033, .001]);
    }
  }, (p, {t, size, load, inferno}) => {
    p.rotation.z = t * .596 + load * 1.123;
    p.scaling.setAll(size * (1 + .048 * Math.sin(t * 4.31) + load * .277 + inferno * .147));
  });
  for (const d of sides) rig.part(d + "-arm", [.582 * d, 1.058, .018], a => {
    a.tube(basalt, mirror(d, [[0, 0, 0], [.31, -.202, .069], [.452, -.498, -.102], [.374, -.727, -.586]]),
      [.262, .235, .204, .183], 16);
    for (let i = 0; i < 3; i++) {
      const x = .046 + i * .158, y = -.183 * i;
      a.orb(obsidian, [x * d, y, 0], [.319, .269, .312], [0, 0, -.477 * d]);
      a.tube(iron, mirror(d, [[x + .127, y + .123, 0], [x + .247, y + .209, .044],
        [x + .463, y + .409, .075]]), [.141, .096, .002]);
      a.tube(magma, mirror(d, [[x - .118, y - .071, -.284], [x, y + .016, -.316], [x + .096, y - .028, -.306],
        [x + .232, y + .062, -.181], [x + .29, y + .205, -.035]]), [.023, .027, .015, .023, .004], 7, 1);
    }
    a.tube(brass, mirror(d, [[.429, -.598, -.286], [.423, -.656, -.4]]), [.236, .229], 17);
    a.orb(obsidian, [d * .377, -.731, -.578], [.312, .164, .233]);
    for (let i = -1; i <= 1; i++) {
      const x = .38 * d + i * .174, z = -.956 + Math.abs(i) * .087;
      a.tube(obsidian, [[x, -.719, -.618], [x + i * .019, -.791, z + .144]], [.12, .102]);
      a.tube(bone, [[x + i * .019, -.791, z + .144], [x, -.849, z], [x - d * .09, -.981, z - .07]], [.097, .063, .002]);
    }
  }, (p, {t, load, hit, size}) => {
    p.rotation.x = .048 * Math.sin(t * 2 + d) + .668 * load - .248 * hit;
    p.rotation.z = d * (.233 * load + .03 * Math.cos(t * 2.2));
    p.position.y -= .12 * size * hit;
  });
  rig.part("eruption", [0, .12, 0], lava => {
    lava.loft(magma, [[-.126, 1.136, .937], [-.056, 1.175, .956], [.027, .71, .683]], 31);
    for (let i = 0; i < 25; i++) {
      const a = i * tau / 25, r = .911 + .138 * Math.sin(i * 8);
      const at = (radius: number, y: number): Point => [radius * Math.sin(a), y, radius * Math.cos(a) * .834];
      const h = (.212 + .247 * Math.cos(i * 3.5) ** 2) * (1 + Math.cos(a) * .489);
      lava.tube(i % 3 ? obsidian : ember, [at(r, -.092), at(r * 1.059, .045), at(r * 1.12, h * .645)], [.179, .169, .004]);
      lava.tube(i % 2 ? sun : magma, [at(r * .82, -.064), at(r, h * .576), at(r * 1.094, h)], [.089, .064, .002]);
    }
  }, (p, {t, load, size}) => {
    p.position.y = p.metadata.baseY;
    p.scaling.y = size * (.874 + .132 * Math.sin(t * 5.11) + load * .328);
  });
  sparks(rig, .458, 1.065, sun, 23);
  rig.reveal(2, "crown-flames", [0, 1.38, .405], f => {
    for (const d of sides) for (let i = 0; i < 7; i++) {
      const x = .401 + .124 * i, h = .95 - i * .113;
      f.tube(i % 2 ? magma : sun, mirror(d, [[x * .83, -.255, -.018], [x, .131, 0],
        [x + .051, h - .127, .087], [x + .166, h + .146, .177]]), [.026, .093, .032, .002]);
    }
  }, (p, {load, t}) => p.scaling.y *= .98 + .059 * Math.sin(t * 8.196) + load * .19);
  rig.reveal(3, "cyan-eclipse", [0, 1.177, .418], s => {
    hoop(s, cyan, [0, 0, 0], 1.03, .025);
    for (let i = 0; i < 24; i++) {
      const a = tau * i / 24;
      const at = (r: number): Point => [r * Math.sin(a), r * Math.cos(a), 0];
      s.tube(i % 2 ? cyan : white, [at(.904), at(1.047), at(i % 2 ? 1.153 : 1.317)], [.002, .041, .002]);
    }
  }, (p, {t, load}) => p.rotation.set(.157, 0, -.393 * t - .841 * load));
}

export function sculptRaidEnemy(root: TransformNode, kind: string, size: number, elite: boolean): void {
  const rig = new Rig(root, size, elite);
  switch (kind) {
    case "rivetmaw": beetle(rig, true); break;
    case "velka": cinderfang(rig); break;
    case "tidecoil": tidecoil(rig); break;
    case "kilnheart": kiln(rig); break;
    case "vesper": wildfire(rig); break;
    case "azrak": gladiator(rig, true); break;
    case "mycelia": pyra(rig); break;
    case "the_orrery": torvok(rig); break;
    case "brimwing": wyvern(rig); break;
    case "solkar": caldera(rig); break;
    case "coal_tick": beetle(rig, false); break;
    case "ash_hound": hound(rig); break;
    case "slag_guard": gladiator(rig, false); break;
    case "glass_seer": witch(rig); break;
    case "fume_wisp": wisp(rig); break;
    case "forge_drone": drone(rig); break;
    default: throw new Error("Missing Embervault model for " + kind);
  }
  rig.animate();
}
