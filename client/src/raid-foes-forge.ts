import type { Point, Sculpt } from "./sculpt";
import { Rig, basalt, bone, brass, cyan, eyes, gem, gold, hoop, iron, magma, mirror, night,
  sides, sparks, steel, step, sun, swing, tau } from "./raid-foes-rig";

const verdigris = "m#197176", shell = "m#25525f", lacquer = "m#953730";

function rivets(s: Sculpt, span: number, y: number, z: number, r = .031) {
  for (const d of sides) s.orb(gold, [d * span, y, z], [r, r, r], undefined, 8);
}

function axle(s: Sculpt, r: number, paint: string, light: string) {
  s.orb(night, [0, 0, 0], [r, r, r * .27]);
  hoop(s, paint, [0, 0, -.07], r * .88, r * .12);
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10;
    s.orb(paint, [Math.sin(a) * r, Math.cos(a) * r, -.05], [r * .15, r * .21, r * .22], [0, 0, -a], 8);
  }
  hoop(s, light, [0, 0, -.08], r * .61, .016);
  gem(s, light, [0, 0, -.1], r * .32);
}

export function beetle(rig: Rig, boss: boolean) {
  const y = boss ? .78 : .49;
  const cover = boss ? verdigris : rig.elite ? brass : iron;
  rig.part("body", [0, y, .06], b => {
    b.orb(night, [0, 0, 0], [.65, .49, .85]);
    b.orb(magma, [0, .13, .09], [.623, .459, .81]);
    b.tube(sun, [[0, .51, -.18], [0, .61, .07], [0, .55, .51], [0, .27, .87]], [.07, .047, .045, .012]);
    if (boss) for (let i = 0; i < 3; i++) {
      const z = .723 + i * .093, y = .479 - i * .152;
      b.tube(brass, [[-.239, y - .066, z - .061], [0, y, z], [.239, y - .066, z - .061]], [.038, .054, .038]);
    }
    for (const d of sides) {
      if (boss) {
        b.orb(shell, [d * .36, .12, .09], [.37, .44, .835], [-.08, .08 * d, -.19 * d], 24);
        for (let i = 0; i < 3; i++) {
          const z = i * .37 - .32;
          const r = .37 - Math.abs(i - 1) * .03;
          b.orb(i === 1 ? cover : shell, [d * .375, .21, z], [r, r * 1.03, .335], [.29, 0, -.13 * d]);
          b.tube(i === 0 ? gold : brass, mirror(d, [[.11, .38, z - .17], [.27, .56, z - .07],
            [.52, .51, z - .04], [.72, .29, z - .07], [.71, .06, z - .13]]), .033, 8);
          b.tube(steel, mirror(d, [[.47, .44, z], [.61, .64, z + .11], [.65, .72, z + .21]]), [.114, .064, .002]);
          b.orb(gold, [d * .677, .37, z - .17], [.052, .052, .052], undefined, 9);
        }
      } else {
        b.orb(cover, [d * .36, .08, .16], [.302, .38, .69], [0, .15 * d, -.1 * d]);
        b.tube(sun, mirror(d, [[.2, .47, -.11], [.39, .46, .06], [.45, .44, .24], [.62, .32, .35]]), .038);
        gem(b, rig.elite ? gold : magma, [d * .26, .48, .43], .096, .26, .08 * d);
      }
    }
    b.orb(cover, [0, .03, -.53], [.65, .39, .45]);
    b.orb(brass, [0, .16, -.59], [.59, .32, .35]);
  });
  rig.part("head", [0, y - .11, -.69], h => {
    h.orb(night, [0, -.01, -.08], [.45, .29, .38]);
    h.loft(cover, [[-.14, .26, .28, 0, -.13], [.08, .49, .4, 0, -.07], [.27, .36, .31], [.33, .18, .16]], 14, .69);
    eyes(h, boss ? sun : magma, .23, .008, -.397, .126);
    if (boss) {
      h.tube(iron, [[0, .18, -.19], [0, .32, -.58], [0, .61, -.86], [0, .87, -.9]], [.139, .146, .075, .001], 13);
      h.tube(gold, [[0, .07, -.5], [0, .34, -.7], [0, .58, -.92], [0, .85, -.91]], [.046, .044, .025, .001]);
      for (const d of sides) {
        h.tube(steel, mirror(d, [[0, .42, -.68], [.14, .56, -.8], [.21, .71, -.85]]), [.075, .056, .001]);
        h.orb(magma, [d * .4, .11, -.26], [.061, .041, .066]);
      }
    }
    for (const d of sides) h.tube(bone, mirror(d, [[.11, -.12, -.37], [.065, -.33, -.44]]), [.082, .001]);
  });
  for (const d of sides) {
    if (boss) rig.part(d + "-arm", [d * .41, y - .2, -.83], p => {
      p.orb(iron, [0, 0, 0], [.186, .154, .143]);
      p.tube(steel, mirror(d, [[0, 0, 0], [.13, -.09, -.26], [.096, -.045, -.52],
        [-.018, .06, -.69], [-.209, .24, -.82]]), [.139, .142, .099, .082, .002], 11);
      p.tube(magma, mirror(d, [[.072, .04, -.158], [.121, .05, -.396], [.079, .055, -.54], [-.021, .133, -.69]]), .028);
      for (let i = 0; i < 3; i++) p.tube(bone, mirror(d, [[.113 - i * .023, -.04, -.26 - i * .14],
        [-.108 - i * .037, .025, -.33 - i * .14]]), [.072, .001]);
    }, (p, {t, load, hit}) => {
      p.rotation.y = -d * (.16 + .14 * Math.sin(t * 3.2) + load * .55 - .69 * hit);
      p.rotation.x = .18 * Math.sin(t * 1.7) + .21 * load;
    });
    // Alternate tripods, including the opposite middle leg, on a single pivot.
    rig.part(d + "-legs", [0, y, 0], p => {
      for (let i = -1; i <= 1; i++) {
        const side = i === 0 ? -d : d;
        const span = (boss ? .93 : .81) - .105 * Math.abs(i);
        const knee: Point = [span * side, .04, .6 * i];
        p.tube(brass, [[.47 * side, -.12, .27 * i], knee], [.085, .121]);
        p.orb(cover, knee, [.136, .146, .156], undefined, 10);
        p.tube(iron, [knee, [side * (span + .19), -.32 * y, .7 * i], [side * (span + .15), -y, .94 * i]],
          [.137, .123, .005], 11);
        p.orb(sun, [side * (span + .08), .08, .6 * i - .09], [.045, .05, .047], undefined, 8);
      }
    }, (p, {cycle, stride, size}) => {
      p.rotation.y = d * Math.sin(cycle) * stride * .21;
      p.position.y = p.metadata.baseY + Math.max(0, d * Math.cos(cycle)) * .11 * stride * size;
    });
  }
  if (boss) rig.part("ratchet", [0, y + .49, .1], p => axle(p, .325, gold, magma),
    (p, {t, load}) => p.rotation.set(1.13, 0, -t - load * 2));
  if (boss) rig.reveal(2, "inner-jaws", [0, y, -.913], p => {
    for (const d of sides) {
      p.tube(iron, mirror(d, [[.355, .104, .138], [.575, .159, -.057], [.649, .223, -.337],
        [.48, .256, -.548], [.247, .319, -.693]]), [.111, .123, .107, .059, .001]);
      p.tube(magma, mirror(d, [[.494, .261, -.058], [.618, .319, -.295], [.503, .321, -.507],
        [.247, .317, -.704]]), [.044, .038, .034, .002]);
      for (let i = 0; i < 3; i++) p.tube(sun, mirror(d, [[.609 - i * .047, .217, -.181 - .134 * i],
        [.388 - i * .054, .15, -.292 - .138 * i]]), [.061, .001]);
    }
  }, (p, {t, load, hit}) => p.rotation.x = .169 * Math.sin(t * 3.2) + load * .316 - hit * .57);
}

function greaves(rig: Rig, y: number, spread: number, paint: string, large = false) {
  for (const d of sides) rig.part(d + "-leg", [d * spread, y, 0], l => {
    const r = large ? .23 : .152;
    l.tube(night, [[0, 0, 0], [d * .05, -y * .47, -.079], [.047 * d, -y * .89, 0]], [r, r * .75, r * .86], 12);
    l.loft(paint, [[-y, r * 1.21, r * 1.47, .053 * d, -.055], [-y * .82, r * 1.2, r * 1.55, .053 * d, -.055],
      [-y * .63, r * .95, r, .05 * d], [-y * .4, r * 1.1, r, .047 * d, -.06]], 14, .46);
    l.tube(brass, [[d * .05, -y * .52, -.042], [d * .05, -y * .41, -.062]], r * 1.17, 15);
    gem(l, sun, [.047 * d, -y * .46, -.086 - r], r * .25);
    rivets(l, r * .58, -y * .87, -.055 - r * 1.51);
  }, step(d, large ? .355 : .5));
}

export function kiln(rig: Rig) {
  greaves(rig, .64, .31, iron, true);
  rig.part("body", [0, 1, 0], b => {
    b.loft(iron, [[-.52, .52, .34], [-.4, .59, .4], [.18, .63, .42], [.41, .47, .36], [.49, .36, .3]], 16, .51);
    b.loft(brass, [[-.48, .585, .4], [-.39, .643, .445], [-.32, .594, .411]], 16, .45);
    // Recessed firebox and hot outer lip, framed by cast-iron bars.
    for (const [color, w, z] of [[brass, .403, -.394], [night, .347, -.432], [magma, .298, -.46]] as const) {
      b.plate(color, [[-w, -.31], [-w, .066], [-w * .72, .23], [0, .32], [w * .72, .23],
        [w, .066], [w, -.31]], z, .076, .02);
    }
    b.orb(sun, [0, -.16, -.5], [.283, .127, .043]);
    for (let i = -2; i <= 2; i++) {
      const r = .32 - .039 * Math.abs(i), h = .096 * i;
      b.tube(i === 0 ? sun : magma, [[-r, h, .391], [0, h, .441], [r, h, .391]], .023);
    }
    for (let i = -2; i <= 2; i++) b.tube(iron, [[i * .104, -.32, -.55], [i * .104, .24 - Math.abs(i) * .04, -.525]], .031);
    for (const d of sides) {
      b.tube(gold, mirror(d, [[.41, -.31, -.38], [.48, .15, -.385], [.35, .29, -.385], [0, .394, -.345]]), .038);
      b.tube(lacquer, mirror(d, [[.35, .12, .22], [.54, .38, .31], [.59, .78, .35]]), [.194, .195, .128], 16);
      b.tube(brass, mirror(d, [[.53, .412, .325], [.422, .294, .436], [.371, -.227, .43], [.247, -.354, .366]]), .074, 13);
      for (const h of [.59, .755]) b.tube(brass, mirror(d, [[.59, h, .35], [.59, h + .068, .35]]), .171, 14);
      b.orb(magma, [.59 * d, .82, .35], [.123, .059, .123]);
      for (let i = 0; i < 3; i++) b.orb(gold, [.52 * d, -.29 + i * .2, -.328], [.046, .046, .06]);
    }
  });
  rig.part("head", [0, 1.5, -.11], h => {
    h.loft(brass, [[-.136, .33, .315], [.01, .256, .25], [.22, .229, .21], [.298, .152, .155]], 18);
    h.orb(iron, [0, .056, -.19], [.247, .132, .119]);
    h.orb(sun, [0, .055, -.267], [.185, .046, .06]);
    h.tube(gold, [[0, .29, 0], [0, .37, 0]], [.051, .071]);
  });
  for (const d of sides) rig.part(d + "-arm", [d * .61, 1.29, 0], a => {
    a.orb(lacquer, [.059 * d, 0, 0], [.279, .25, .317]);
    a.orb(brass, [.127 * d, .085, 0], [.274, .19, .313]);
    a.tube(steel, mirror(d, [[.07, 0, 0], [.24, -.32, -.19], [.29, -.61, -.35]]), .121, 13);
    // Giant upturned bells serve as knuckle guards.
    a.loft(brass, [[-.84, .324, .303, d * .31, -.33], [-.76, .311, .29, d * .31, -.33],
      [-.62, .248, .242, d * .29, -.32], [-.38, .21, .2, d * .27, -.29], [-.31, .12, .117, d * .23, -.28]], 18);
    a.loft(iron, [[-.73, .296, .28, d * .305, -.33], [-.65, .273, .264, d * .29, -.33]], 18);
    a.orb(sun, [d * .31, -.84, -.32], [.191, .143, .182]);
    for (const y of [-.51, -.65]) gem(a, magma, [d * .289, y, -.572], .043);
  }, swing(d, 1.65));
  rig.part("smokestack-glow", [0, 1.8, .35], f => {
    for (const d of sides) for (let i = 0; i < 4; i++) {
      const x = .59 * d + (i - 1.5) * .049;
      f.tube(i % 2 ? sun : magma, [[x, -.054, 0], [x, .12, .045], [x + .057 * d, .235 + (i % 3) * .071, .109]],
        [.047, .057, .001], 7);
    }
  }, (p, {size, t, load, heat}) => p.scaling.y = size * (.75 + .2 * Math.sin(t * 11) + load + .61 * heat));
  rig.reveal(2, "boilover", [0, 1.727, .35], p => {
    for (const d of sides) for (let i = 0; i < 9; i++) {
      const x = .59 + Math.sin(i * 5.3) * .129, z = Math.cos(i * 5.3) * .117;
      const h = .231 + .22 * Math.sin(i * 2.71) ** 2;
      p.tube(i % 2 ? magma : sun, mirror(d, [[x, .069, z], [x, h, z], [x + .128, h + .19, z + .147]]),
        [.02, .031, .002], 7);
    }
  }, (p, {t, load}) => p.scaling.y *= .86 + .184 * Math.sin(7 * t) + load * .236);
}

function weapon(s: Sculpt, d: number, x: number, y: number, z: number, axe: boolean) {
  s.tube(brass, [[x, y - .33, z], [x, y + .61, z]], .045);
  for (let i = 0; i < 3; i++) s.tube(gold, [[x, y + .24 + i * .055, z], [x, y + .27 + i * .055, z]], .065);
  if (axe) {
    for (const side of sides) {
      const edge = side === d ? 1 : .6;
      const xy = (a: number, b: number): [number, number] => [x + side * a * edge, y + b];
      s.plate(steel, [xy(0, .36), xy(.176, .31), xy(.361, .11), xy(.426, .38), xy(.37, .674),
        xy(.29, .796), xy(.14, .593), xy(0, .57)], z, .139);
      s.plate(magma, [xy(.361, .11), xy(.456, .39), xy(.386, .698), xy(.29, .796),
        xy(.327, .62), xy(.369, .404)], z, .149);
      s.tube(gold, [[...xy(0, .42), z - .07], [...xy(.14, .427), z - .07], [...xy(.247, .51), z - .07]], [.046, .031, .002]);
      s.tube(brass, [[...xy(0, .42), z + .07], [...xy(.14, .427), z + .07], [...xy(.247, .51), z + .07]], [.042, .027, .002]);
    }
    gem(s, sun, [x, y + .48, z - .087], .078);
  } else {
    s.plate(steel, [[x, y + .33], [x - .119, y + .56], [x, y + 1.021], [x + .119, y + .56]], z, .094);
    gem(s, sun, [x, y + .591, z - .049], .036, .168);
  }
}

export function gladiator(rig: Rig, boss: boolean) {
  const skin = boss ? "#ac3d29" : basalt, trim = boss || rig.elite ? gold : brass;
  greaves(rig, .66, .206, boss ? lacquer : iron);
  rig.part("body", [0, 1, 0], b => {
    b.loft(skin, [[-.39, .264, .211], [-.06, .261, .189], [.298, .451, .232], [.417, .319, .182], [.49, .162, .154]]);
    b.loft(iron, [[-.498, .363, .267], [-.26, .293, .21], [-.15, .286, .19]], 16, .6);
    b.loft(trim, [[-.317, .343, .251], [-.197, .312, .22]], 16, .6);
    b.plate(boss ? "#7043a3" : lacquer, [[-.149, -.311], [.149, -.311], [.09, -.614], [0, -.75], [-.09, -.614]], -.27, .052);
    gem(b, magma, [0, -.245, -.25], .084);
    gem(b, trim, [0, .085, .245], .089, .14);
    gem(b, magma, [0, .085, .293], .057, .093);
    for (const d of sides) {
      b.tube(iron, mirror(d, [[.315, .339, .035], [.228, .278, .21], [0, .085, .213], [-.265, -.205, .139]]), .057);
      b.tube(trim, mirror(d, [[.316, .364, .036], [.217, .278, .256], [0, .085, .267], [-.265, -.205, .183]]), .019);
      b.orb(boss ? skin : iron, [.194 * d, .213, -.134], [.23, .158, .133], [0, 0, -.2 * d]);
      b.tube(trim, mirror(d, [[0, -.02, -.23], [.24, .056, -.229], [.379, .291, -.182], [.272, .432, 0]]), .038);
      b.tube(magma, mirror(d, [[.039, .366, -.219], [.096, .234, -.274], [.174, .211, -.279], [.215, .116, -.251]]), [.022, .018, .024, .002]);
      for (let i = 0; i < 3; i++) b.orb(iron, [d * .109, .039 - i * .082, -.13], [.127, .057, .083]);
    }
  });
  rig.part("head", [0, 1.494, -.081], h => {
    h.orb(night, [0, .033, -.047], [.242, .263, .242]);
    h.loft(boss ? iron : lacquer, [[.08, .285, .276, 0, -.026], [.199, .254, .239],
      [.286, .184, .185], [.32, .091, .124]], 17, .63);
    eyes(h, boss ? magma : sun, .105, .027, -.266, .08);
    for (const d of sides) {
      h.tube(trim, mirror(d, [[0, .084, -.322], [.14, .126, -.294], [.255, .114, -.184], [.262, .096, 0]]), .028);
      h.plate(iron, [[d * .16, .03], [d * .257, .1], [d * .22, -.125], [d * .096, -.214]], -.165, .165);
      if (boss) {
        h.tube(bone, mirror(d, [[.2, .16, 0], [.385, .169, 0], [.491, .269, -.052], [.56, .427, -.14]]),
          [.115, .085, .066, .002], 12);
        h.tube(trim, mirror(d, [[.212, .161, 0], [.3, .164, 0]]), .117);
      }
    }
    gem(h, trim, [0, .04, -.293], .057, .181);
    for (let i = -2; i <= 2; i++) h.tube(steel, [[i * .041, -.068, -.274], [i * .031, -.193, -.239]], .012);
    h.tube(boss ? "#ce3548" : magma, [[0, .226, -.175], [0, .389, -.057], [0, .41, .149], [0, .25, .353], [0, .03, .438]],
      [.056, .086, .11, .082, .003], 11);
  });
  for (const d of sides) for (let rank = 0; rank < (boss ? 2 : 1); rank++) {
    const pivot: Point = [d * (rank ? .36 : .397), rank ? 1.033 : 1.32, rank ? -.13 : .033];
    const arm = rig.part(d + "-" + rank + "-arm", pivot, a => {
      const x = (boss ? rank ? .22 : .54 : .185) * d;
      const y = boss ? rank ? -.323 : -.105 : -.5;
      const z = rank ? -.573 : -.325;
      const elbow: Point = [x * .91, y - .131, z * .33];
      a.tube(skin, [[0, 0, 0], elbow, [x, y, z]], [.136, .112, .09], 14);
      a.orb(iron, [x, y, z], [.117, .113, .132]);
      a.tube(iron, [elbow, [x, y, z + .075]], [.134, .092], 12);
      a.orb(trim, elbow, [.125, .132, .137]);
      a.orb(iron, [0, .023, 0], [.2, .185, .225]);
      a.orb(trim, [0, .072, 0], [.208, .153, .234]);
      if (boss && !rank) {
        for (const i of [1, 2]) a.tube(steel, mirror(d, [[.037 * i, .13, -.072 * i + .1],
          [.185 * i, .42 - .05 * i, .012]]), [.077, .001]);
      }
      if (rank) {
        a.plate(steel, [[x - .107, y], [x + .107, y], [x + .174 * d, y - .467], [x, y - .288]], z, .092);
        gem(a, magma, [x, y - .195, z - .056], .037, .15, -.042 * d);
      } else if (boss || d < 0) weapon(a, d, x, y, z, boss);
      else {
        a.plate(iron, [[x - .315, y + .349], [x, y + .475], [x + .315, y + .349], [x + .231, y - .168],
          [x, y - .441], [x - .231, y - .168]], z - .108, .117);
        for (const i of sides) a.tube(trim, [[x, y + .451, z - .16], [x + i * .296, y + .341, z - .16],
          [x + i * .21, y - .153, z - .16], [x, y - .413, z - .16]], .031, 8, 1);
        gem(a, magma, [x, y + .041, z - .19], .102, .204);
      }
    }, swing(rank ? -d : d, rank ? .73 : 1.02));
    if (boss && !rank) rig.reveal(2, d + "-axe-trail", pivot, s => {
      for (let i = 0; i < 8; i++) {
        const x = .54 + (i - 3.5) * .097, h = .681 - .202 * Math.cos(i * .91) ** 2;
        s.tube(i % 2 ? sun : magma, mirror(d, [[x, .31, -.312], [x, .52, -.299],
          [x + .033, h, -.282], [x + .127, h + .117, -.191]]), [.029, .059, .041, .002]);
      }
    }, p => p.rotation.copyFrom(arm.rotation));
  }
}

export function orrery(rig: Rig) {
  const azure = "g#578dff", enamel = "m#342774";
  rig.part("body", [0, 1, 0], b => {
    b.orb(azure, [0, 0, 0], [.399, .399, .399], undefined, 22);
    for (const d of sides) {
      b.tube(gold, [[0, d * .196, 0], [0, d * .372, 0], [0, d * .61, 0], [0, d * .746, 0]], [.39, .33, .081, .006], 20);
      b.tube(enamel, [[0, d * .223, 0], [0, d * .346, 0], [0, d * .576, 0]], [.404, .357, .157], 20);
      for (let i = 0; i < 7; i++) {
        const a = i * tau / 7;
        gem(b, cyan, [.362 * Math.sin(a), d * .33, .362 * Math.cos(a)], .037, .127);
      }
    }
  });
  rig.part("head", [0, 1, -.395], h => {
    h.orb(enamel, [0, 0, 0], [.302, .205, .142]);
    hoop(h, gold, [0, 0, -.09], .157, .032);
    h.orb(cyan, [0, 0, -.096], [.153, .147, .11]);
    gem(h, night, [0, 0, -.206], .047, .124);
  });
  for (let i = 0; i < 3; i++) {
    const r = .583 + i * .17;
    rig.part("orbit-" + i, [0, 1, 0], b => {
      hoop(b, i === 1 ? steel : gold, [0, 0, 0], r, .034);
      hoop(b, i === 1 ? cyan : azure, [0, 0, 0], r + .057, .008);
      for (let j = 0; j < 12; j++) {
        const a = j * tau / 12;
        const radial = (k: number): Point => [k * Math.sin(a), k * Math.cos(a), 0];
        if (j % 4) b.tube(gold, [radial(r - .031), radial(r + .079)], [.026, .009], 7, 1);
        else {
          b.orb(enamel, radial(r), [.092, .092, .092]);
          b.orb(i === 2 ? sun : cyan, radial(r + .026), [.073, .073, .1]);
          b.tube(gold, [radial(r + .036), radial(r + .234)], [.081, .002]);
        }
      }
    }, (p, {t, load}) => {
      const dir = i === 1 ? -1 : 1;
      p.rotation.set(.63 * Math.sin(t * .75 + i * 2), i * 1.047 + .34 * t, dir * (t * .82 + load * 1.85));
    });
  }
  sparks(rig, .873, 1.024, cyan);
  rig.reveal(2, "satellites", [0, 1, 0], p => {
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3;
      const point: Point = [Math.sin(a) * 1.175, 0, Math.cos(a) * 1.175];
      p.orb(azure, point, [.134, .134, .134]);
      hoop(p, gold, point, .162, .027, true);
      gem(p, cyan, point, .075, .213);
      hoop(p, azure, [0, 0, 0], 1.175, .012, true, a, a + .78);
    }
  }, (p, {t, load}) => p.rotation.set(.315 * Math.cos(t * 1.6), t * 1.2 + load * .9, .447));
}

export function drone(rig: Rig) {
  rig.part("body", [0, .96, 0], s => {
    s.orb(iron, [0, 0, 0], [.366, .365, .307]);
    s.loft(brass, [[.08, .372, .348], [.28, .253, .236], [.36, .124, .143]]);
    s.tube(steel, [[0, .31, 0], [0, .521, 0]], .056);
    for (const d of sides) {
      s.tube(iron, mirror(d, [[.24, 0, 0], [.422, -.142, 0], [.47, -.21, -.14]]), .076);
      s.tube(brass, mirror(d, [[.47, -.23, 0], [.47, -.23, -.394]]), [.107, .128], 12);
      s.orb(magma, [d * .47, -.23, -.396], [.08, .08, .024]);
    }
  });
  rig.part("head", [0, .96, -.272], h => axle(h, .263, rig.elite ? gold : brass, cyan));
  rig.part("rotor", [0, 1.47, 0], s => {
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3;
      s.orb(steel, [.34 * Math.sin(a), 0, .34 * Math.cos(a)], [.111, .024, .357], [.042, a, .18]);
    }
    s.orb(sun, [0, 0, 0], [.127, .094, .127]);
  }, (p, {t}) => p.rotation.y = t * 9.5);
}
