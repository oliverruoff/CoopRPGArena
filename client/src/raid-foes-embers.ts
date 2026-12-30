import type { Point, Sculpt } from "./sculpt";
import { Rig, basalt, bone, brass, cyan, gem, gold, hoop, magma, mirror,
  night, sides, sparks, step, sun, tau, white } from "./raid-foes-rig";

const charcoal = "#272336", slate = "#44394a", coal = "#171322", ruby = "g#ff0e09";
const copper = "m#e48641", red = "#b22418", crimson = "#701329", fire = "g#ff740a";

// Offset the ends so the same beveled facets can form a knuckle, a tilted
// slab or airborne slag.
function rock(s: Sculpt, c: string, [x, y, z]: Point, [w, h, d]: Point, lean = 0) {
  s.loft(c, [[y-h, w*.62, d*.71, x-lean*.55, z], [y-h*.6, w, d, x-lean*.43, z],
    [y+h*.58, w*.89, d*.95, x+lean*.42, z], [y+h, w*.62, d*.61, x+lean, z+d*.13]], 14, .44);
}

function flame(s: Sculpt, [x, y, z]: Point, r: number, height: number, dx = 0, dz = 0) {
  const at = (u: number, offset = 0): Point =>
    [x + dx * u + Math.sin(u * tau) * r * .42, y + height * u, z + dz * u + offset * r];
  s.tube(magma, [at(0), at(.31), at(.64), at(1)], [r*.37, r, r*.49, .002], 9, 3);
  s.tube(sun, [at(.06, -.36), at(.32, -.66), at(.64, -.6), at(.84, -.36)],
    [r*.24, r*.51, r*.24, .002], 7);
}

export function cinderfang(rig: Rig) {
  rig.part("body", [0, 1, .06], b => {
    b.tube(charcoal, [[0, .041, .945], [0, .041, .632], [0, .016, .234], [0, .04, -.343],
      [0, .153, -.582], [0, .215, -.817]], [.179, .381, .346, .518, .486, .322], 22, 4);
    for (let i = 0; i < 6; i++) {
      const z = i * .191 - .434, y = .477 - i * .028;
      b.tube(i % 2 ? basalt : charcoal, [[0, y - .169, z], [0, y + .083, z + .027], [0, y + .263, z + .181]],
        [.217, .122, .007], 11);
      b.tube(fire, [[0, y + .064, z - .061], [0, y + .211, z + .034],
        [0, y + .395 - .028 * i, z + .235]], [.059, .082, .002]);
      for (const d of sides) {
        const x = .46 - i * .028;
        b.tube(i % 2 ? slate : basalt, mirror(d, [[x * .66, .266, z], [x, .098, z],
          [x * .93, -.123, z + .093], [x * .81, -.206, z + .179]]), [.127, .099, .072, .001]);
        b.tube(magma, mirror(d, [[x * .74, .339, z], [x + .056, .147, z + .001],
          [x + .094, .118, z + .047], [x + .052, -.03, z + .13]]), [.013, .023, .017, .002], 7, 1);
      }
    }
    for (const d of sides) for (let i = 0; i < 3; i++) {
      const x = .409 + .095 * i;
      const origin: Point = [d * x, .239 - .14 * i, -.408];
      rock(b, i % 2 ? slate : charcoal, origin, [.179, .251, .281], d * .076);
      b.tube(magma, mirror(d, [[x, .447 - .14 * i, -.564], [x + .131, .315 - .14 * i, -.647],
        [x + .166, .154 - .14 * i, -.593]]), [.018, .029, .004]);
    }
  });
  rig.part("mane", [0, 1.15, -.524], f => {
    for (let i = -6; i <= 6; i++) {
      const a = i * .289, x = Math.sin(a), y = Math.cos(a);
      const h = .411 + .057 * Math.sin(i * Math.PI + 1.22);
      f.tube(red, [[x*.25, y*.31, -.074], [x*.512, y*.53, -.036], [x*.78, y*.722, .241]],
        [.131, .159, .003], 11);
      flame(f, [x*.462, y*.437, -.128], .101, h * (.91 + .29*y), x*.361, .188);
    }
  }, (p, {t, size, load, heat}) => {
    p.rotation.z = .048 * Math.sin(t * 4.12);
    p.scaling.y = size * (1 + .055 * Math.sin(t * 7.72) + load*.18 + heat*.21);
  });
  const face: Point = [0, 1.181, -.917];
  const head = rig.part("head", face, h => {
    h.loft(basalt, [[-.301, .126, .151], [-.137, .305, .319], [.123, .346, .335],
      [.308, .243, .22], [.381, .117, .109]], 21, .71);
    h.tube(slate, [[0, .012, -.166], [0, -.03, -.383], [0, -.098, -.614]], [.245, .167, .15], 17);
    h.orb(coal, [0, -.068, -.682], [.153, .091, .105], undefined, 15);
    h.tube(charcoal, [[0, .27, -.123], [0, .207, -.348], [0, .062, -.54]], [.129, .077, .011]);
    for (const d of sides) {
      h.plate(charcoal, [[d*.105, .202], [d*.204, .384], [d*.361, .609],
        [d*.404, .283], [d*.321, .122]], .03, .15);
      h.plate(red, [[d*.178, .239], [d*.335, .51], [d*.346, .236]], -.052, .042);
      h.tube(coal, mirror(d, [[.083, .098, -.357], [.25, .207, -.287], [.36, .262, -.083]]),
        [.045, .081, .012]);
      h.orb(coal, [.204*d, .073, -.302], [.152, .084, .054], [0, -.41*d, .374*d]);
      h.orb(ruby, [.204*d, .074, -.352], [.124, .053, .059], [0, -.41*d, .374*d]);
      h.orb(fire, [.187*d, .069, -.396], [.031, .034, .019], undefined, 9);
      h.orb(night, [.084*d, -.061, -.761], [.035, .031, .021], undefined, 8);
      h.tube(bone, mirror(d, [[.128, -.127, -.567], [.144, -.264, -.571], [.139, -.401, -.516]]),
        [.057, .046, .003]);
      for (let j = 0; j < 3; j++) {
        const y = .134 - j * .139;
        h.tube(j % 2 ? basalt : slate, mirror(d, [[.26, y, -.171], [.379, y - .034, -.078],
          [.569 - .046*j, y - .119, .091]]), [.134, .116, .003]);
        h.tube(magma, mirror(d, [[.277, y, -.209], [.346, y - .042, -.201],
          [.435, y - .058, -.14]]), [.021, .016, .002]);
      }
    }
  }, (p, {load, hit, t}) => p.rotation.x = .27 * load - .106 * hit + .029 * Math.sin(t * 2.73));
  rig.part("jaw", face, j => {
    j.tube(charcoal, [[0, -.118, -.069], [0, -.241, -.279], [0, -.237, -.59]], [.173, .121, .098], 14);
    j.tube(magma, [[0, -.154, -.213], [0, -.182, -.375], [0, -.167, -.56]], [.104, .108, .074], 11);
    for (const d of sides) for (let i = 0; i < 3; i++) {
      const z = -.337 - .084 * i;
      j.tube(bone, [[d*.104, -.224, z], [d*.113, -.127, z + .02]], [.035, .001]);
    }
  }, (p, {t, load, hit}) => p.rotation.x = head.rotation.x - .164 - .037 * Math.sin(t * 3) - .421 * load + .14 * hit);
  for (const d of sides) for (const front of [true, false]) {
    const side = front ? d : -d;
    rig.part(d + (front ? "-arm" : "-leg"), [d * (front ? .46 : .346), 1.012, front ? -.407 : .644], l => {
      const paw: Point = [d*.063, -.884, front ? -.203 : -.006];
      l.tube(charcoal, [[0, .041, 0], [d*.052, -.326, front ? .044 : -.11],
        [d*.075, -.552, front ? -.072 : .121], paw], [.243, .189, .102, .127], 14, 3);
      const z = front ? -.142 : .073;
      l.tube(magma, [[paw[0], -.713, z], [paw[0], -.746, z - .02]], .135, 14);
      rock(l, basalt, paw, [front ? .194 : .157, .131, .231]);
      for (let i = -1; i <= 1; i++) {
        const x = paw[0] + i * .093;
        l.tube(bone, [[x, -.873, paw[2] - .12], [x + i*.027, -.929, paw[2] - .224],
          [x + i*.046, -.994, paw[2] - .314]], [.056, .043, .002]);
      }
    }, (p, {t, stride, cycle, hit, load, size}) => {
      p.rotation.x = side * stride * .47 * Math.sin(cycle) + (front ? .38*hit - .136*load : 0);
      p.position.y += size * (.151 * stride * Math.max(0, side * Math.cos(cycle)) + .014 * Math.sin(t * 2));
    });
  }
  rig.part("brush", [0, 1.091, .864], t => {
    t.tube(charcoal, [[0, 0, 0], [.12, .028, .368], [.334, .248, .643], [.303, .592, .824],
      [.077, .796, .856]], [.139, .209, .231, .174, .061], 14, 4);
    for (const d of sides) {
      t.tube(basalt, [[.11, .047, .322], [.306 + .113*d, .244, .641],
        [.272 + .087*d, .543, .779], [.084, .789, .848]], [.122, .172, .138, .023]);
      t.tube(magma, [[.14*d, .02, .314], [.313 + .212*d, .268, .598],
        [.266 + .14*d, .587, .726], [.103, .789, .743]], [.041, .094, .093, .027]);
    }
    flame(t, [.244, .492, .774], .149, .456, -.274, .051);
  }, (p, {t, load}) => p.rotation.set(.185 - .226 * load, .43 + .418 * Math.sin(t * 2.58), -.146));
  rig.reveal(2, "hellfire", [0, .734, -.33], p => {
    for (const d of sides) for (let i = 0; i < 4; i++) {
      flame(p, [d*(.51+i*.05), i*.123, -.191 + i*.101], .083, .587, d*(.204 + .063*i), .176);
    }
  }, (p, {t, load}) => p.scaling.y *= .97 + .116 * Math.sin(t * 6.42) + .43 * load);
}

// Each stream bends out of the narrow foot of the funnel and splits away
// into the air. Let the streams cross at different speeds, keeping the mask
// steady and readable while the molten interior rotates behind it.
function vortex(s: Sculpt, start: number, outer: boolean, color: string) {
  const path: Point[] = [], radii: number[] = [];
  for (let i = 0; i <= 21; i++) {
    const u = i/21, a = start + u * (outer ? 9.84 : 8.44);
    const r = (.122 + .377*u + .163*u*u) * (outer ? 1.05 : .73) + .052 * Math.sin(3*a);
    const y = -.887 + u * (1.879 + .179 * Math.sin(3.21*start));
    path.push([Math.sin(a)*r, y, Math.cos(a)*r]);
    radii.push(.001 + Math.sin(u*Math.PI)**.62 * (outer ? .063 : .226) * (.63 + .64*u));
  }
  s.tube(color, path, radii, 12, 1);
}

export function wildfire(rig: Rig) {
  rig.part("body", [0, .987, 0], b => {
    b.loft(red, [[-.913, .064, .071], [-.732, .199, .162], [-.351, .213, .216],
      [.017, .329, .329], [.317, .45, .433], [.584, .376, .318], [.778, .078, .083]], 19);
    for (let i = 0; i < 5; i++) vortex(b, i*tau/5, false, i % 2 ? magma : "#bc240d");
    for (let i = 0; i < 7; i++) {
      const a = i*tau/7, x = Math.sin(a), z = Math.cos(a);
      flame(b, [x*.22, .358, z*.22], .163, .768 + .146*Math.cos(i*2.7), .389*x + .17*z, .361*z - .12*x);
    }
    flame(b, [0, .477, 0], .246, .88, .127, .116);
  }, (p, {t, load}) => p.rotation.y = 1.93*t + .891*load);
  rig.part("hot-draft-glow", [0, 1.015, 0], f => {
    for (let i = 0; i < 6; i++) vortex(f, i*tau/6, true, i % 2 ? sun : fire);
    for (let i = 0; i < 13; i++) {
      const a = i*2.398, x = Math.sin(a), z = Math.cos(a), y = i*.117 - .834;
      const r = .249 + i*.04;
      f.tube(sun, [[r*x, y, r*z], [(r+.083)*x, y+.113, (r+.083)*z],
        [(r+.103)*x+.157*z, y+.194, (r+.103)*z-.157*x]], [.013, .043, .001]);
    }
  }, (p, {t, load, hit, size}) => {
    p.rotation.y = -.917*t - .425*load;
    p.scaling.setAll(size * (1 + .051 * Math.sin(4.105*t) + .145*load + .259*hit));
  });
  rig.part("head", [0, 1.366, -.495], h => {
    h.plate(coal, [[0, .318], [.397, .272], [.367, -.012], [.249, -.251], [0, -.391],
      [-.249, -.251], [-.367, -.012], [-.397, .272]], -.021, .264);
    for (const d of sides) {
      h.plate(brass, [[0, .159], [.471*d, .356], [.394*d, .113], [.076*d, -.007]], -.174, .16);
      h.plate(copper, [[0, .069], [.373*d, .238], [.302*d, .132], [.062*d, .001]], -.255, .046);
      h.plate(sun, [[.052*d, -.025], [.327*d, .067], [.206*d, -.038], [.071*d, -.081]], -.205, .082);
      h.plate(white, [[.092*d, -.024], [.288*d, .045], [.174*d, -.038]], -.247, .018);
      h.plate(brass, [[.106*d, -.086], [.371*d, .036], [.318*d, -.213], [.161*d, -.396]], -.17, .116);
      h.tube(gold, mirror(d, [[.331, -.034, -.226], [.223, -.116, -.244], [.211, -.271, -.241]]),
        [.018, .029, .003]);
      h.tube(brass, mirror(d, [[.222, .149, .063], [.476, .186, -.016], [.724, .396, .025],
        [.737, .601, .093]]), [.121, .132, .066, .002], 12);
      h.tube(sun, mirror(d, [[.444, .166, -.146], [.677, .332, -.055], [.745, .517, .039]]),
        [.024, .031, .002]);
      for (let i = 0; i < 2; i++) {
        const x = .059 + i*.065;
        h.tube(fire, [[x*d, -.212, -.177], [x*d*.81, -.302 + .052*i, -.166]], [.027, .001]);
      }
    }
    gem(h, copper, [0, .045, -.231], .096, .307);
    gem(h, gold, [0, .168, -.306], .051, .193);
    gem(h, sun, [0, .189, -.353], .031, .09);
  }, (p, {t, load, hit, size}) => {
    p.rotation.set(.241 + .18*load, .113*Math.sin(t*2.68), .052*Math.cos(t*2.3));
    p.position.z = (-.559 - .19*hit)*size;
  });
  for (const d of sides) rig.part(d+"-arm", [d*.45, 1.278, .059], a => {
    const path = mirror(d, [[0, 0, 0], [.393, .097, .127], [.687, -.176, .037], [.688, -.407, -.273]]);
    a.tube(magma, path, [.091, .164, .095, .072], 12);
    a.tube(fire, path.map(([x, y, z]) => [x, y+.031, z-.087]), [.046, .107, .058, .009]);
    rock(a, charcoal, [d*.387, .077, .091], [.211, .181, .159], d*.095);
    rock(a, coal, [d*.694, -.214, .038], [.169, .224, .155], -.049*d);
    for (let i = -1; i <= 1; i++) {
      const x = .67 + .109*i;
      a.tube(basalt, mirror(d, [[.689, -.288, -.066], [x, -.416, -.232],
        [x, -.454, -.489], [x-.083, -.367, -.626]]), [.072, .092, .053, .002], 9);
      a.tube(sun, mirror(d, [[x, -.348, -.247], [x, -.393, -.457]]), [.026, .004]);
    }
  }, (p, {t, load, hit}) => {
    p.rotation.x = .171*Math.sin(t*2.63+d) + .74*load - .56*hit;
    p.rotation.z = d * (.067 + .099*Math.cos(t*2.14) + .231*load);
  });
  rig.part("cinders", [0, .931, 0], b => {
    for (let i = 0; i < 13; i++) {
      const a = 2.396*i, y = -.749 + i*.074, r = .647 + .261*y + .18*Math.sin(i*1.94);
      const x = r*Math.sin(a), z = r*Math.cos(a);
      const u = i%3 ? .076 : .119;
      rock(b, i%3 ? charcoal : coal, [x, y, z], [u, 1.23*u, u], u*.57);
      b.tube(magma, [[x-u, y+.027, z], [x-u*.43, y+u, z-u*.38], [x+.029, y+u, z-u*.47]],
        [.012, .023, .004], 6, 1);
    }
  }, (p, {t, load}) => p.rotation.set(.14*Math.sin(t*1.63), 1.45*t+load, .118));
  sparks(rig, .802, .921, sun, 19);
  rig.reveal(2, "firestorm", [0, .673, 0], p => {
    for (let i = 0; i < 3; i++) {
      const p1: Point[] = [], p2: Point[] = [];
      for (let j = 0; j < 11; j++) {
        const a = i*tau/3 + j*.192, r = .719+j*.058, y = -.52 + j*j*.01;
        p1.push([r*Math.sin(a), y, r*Math.cos(a)]);
        p2.push([r*Math.sin(a), y+.047, r*Math.cos(a)]);
      }
      p.tube(magma, p1, p1.map((_, j) => .003 + Math.sin(Math.PI * j/10)*.078), 9, 1);
      p.tube(sun, p2, p2.map((_, j) => .003 + Math.sin(Math.PI * j/10)*.051), 8, 1);
    }
  }, (p, {t, load}) => p.rotation.y = -2.626*t - load);
}

export function pyra(rig: Rig) {
  rig.part("body", [0, .963, .021], b => {
    // Pleated scarlet silk sweeping into a longer train behind her.
    b.surface(red, 10, 48, (i, j) => {
      const a = j*tau/48, u = 1-i/9, pleat = .068*Math.cos(a*12);
      const r = .161 + .249*u + u*u*(.223+pleat);
      return [r*Math.sin(a), .055-u*.939 + .049*u*u*Math.cos(6*a), u*u*.175-r*Math.cos(a)];
    });
    b.loft(crimson, [[-.877, .524, .457, 0, .151], [-.454, .327, .262, 0, .069],
      [.01, .173, .16], [.234, .287, .201], [.391, .229, .147], [.475, .119, .108]]);
    b.loft(coal, [[-.101, .243, .219], [.023, .191, .189], [.21, .261, .204], [.314, .315, .184]], 21, .74);
    b.loft(gold, [[-.106, .248, .228], [-.075, .24, .224]], 16);
    b.loft(gold, [[.016, .207, .201], [.047, .201, .194]], 16);
    for (const d of sides) {
      b.tube(gold, mirror(d, [[.006, .041, -.195], [.092, .197, -.201],
        [.252, .342, -.116], [.279, .431, .073]]), [.021, .034, .047, .002]);
      b.tube(coal, mirror(d, [[.079, -.038, -.161], [.134, -.474, -.283], [.213, -.813, -.43],
        [.269, -.946, -.474]]), [.08, .121, .137, .003], 11);
      b.tube(gold, mirror(d, [[.066, -.076, -.235], [.11, -.453, -.41],
        [.225, -.8, -.556], [.268, -.93, -.491]]), [.019, .025, .019, .003]);
      gem(b, fire, [d*.177, -.639, -.503], .055, .125, -.031*d);
      b.tube(charcoal, mirror(d, [[.096, .479, .067], [.197, .108, .152], [.269, -.325, .39],
        [.357, -.747, .69], [.451, -.849, .891]]), [.139, .154, .161, .131, .004], 13);
      b.tube(gold, mirror(d, [[.104, .429, .191], [.216, .04, .345],
        [.296, -.349, .556], [.394, -.731, .819]]), [.021, .027, .026, .004]);
    }
    gem(b, gold, [0, .013, -.22], .104, .166);
    gem(b, magma, [0, .027, -.298], .053, .087);
  });
  rig.part("head", [0, 1.563, -.026], h => {
    h.loft(coal, [[-.231, .306, .221], [-.093, .284, .259], [.113, .255, .232],
      [.261, .167, .162], [.366, .011, .026, 0, .094]], 18);
    h.orb(crimson, [0, .061, .043], [.284, .284, .26]);
    h.loft(gold, [[-.367, .026, .047, 0, -.227], [-.163, .129, .087, 0, -.222],
      [.078, .206, .103, 0, -.207], [.171, .151, .076, 0, -.182]], 16, .55);
    for (const d of sides) {
      h.tube(gold, mirror(d, [[.008, .238, -.166], [.169, .139, -.194], [.209, -.012, -.196],
        [.251, -.289, -.083]]), [.017, .032, .027, .006]);
      h.plate(coal, [[.016*d,.026], [.182*d,.078], [.113*d, -.024], [.044*d,-.04]], -.312, .037);
      h.tube(white, mirror(d, [[.042, -.008, -.337], [.087, .007, -.338], [.152, .039, -.328]]),
        [.007, .019, .003]);
      h.tube(brass, mirror(d, [[.094, -.066, -.312], [.082, -.154, -.302],
        [.022, -.301, -.279]]), [.016, .013, .001]);
      h.tube(coal, mirror(d, [[.185, .031, -.089], [.226, -.176, -.139], [.247, -.483, -.061]]),
        [.078, .087, .007]);
      gem(h, gold, [d*.218, -.163, -.23], .046, .124);
      gem(h, fire, [d*.217, -.231, -.246], .027, .076);
    }
    gem(h, copper, [0, .031, -.314], .041, .234);
    gem(h, magma, [0, .16, -.318], .036, .081);
  }, p => p.rotation.x = .162);
  const crown: Point = [0, 1.483, .191];
  const halo = rig.part("censer-fan", crown, s => {
    hoop(s, gold, [0, 0, 0], .412, .026, false, -1.927, 1.927);
    hoop(s, brass, [0, 0, 0], .554, .026, false, -1.819, 1.819);
    for (let i = -6; i <= 6; i++) {
      const a = i*.291, r = i%2 ? .641 : .778;
      const at = (u: number, z = 0): Point => [u*Math.sin(a), u*Math.cos(a), z];
      s.tube(brass, [at(.239), at(.506), at(r+.047)], [.026, .061, .007], 9);
      s.tube(gold, [at(.331, -.05), at(.532, -.058), at(r-.041, -.039)], [.011, .027, .005]);
      s.orb(coal, at(r-.049), [.093, .094, .083], [0, 0, -a], 11);
      s.orb(i%2 ? magma : fire, at(r-.021), [.068, .088, .102], [0, 0, -a], 11);
      s.tube(sun, [at(r, -.091), at(r+.147)], [.037, .002]);
    }
  }, (p, {t, load, size}) => {
    p.rotation.z = .121*Math.sin(t*1.456);
    p.scaling.setAll(size * (1 + .132*load + .027*Math.cos(t*2.7)));
  });
  for (const d of sides) rig.part(d+"-arm", [d*.298, 1.258, 0], a => {
    const hand: Point = d>0 ? [.527, -.119, -.317] : [-.499, .13, -.356];
    const elbow: Point = [d*.251, -.234, .025];
    a.tube(crimson, [[0, 0, 0], elbow, hand], [.154, .139, .073], 14, 3);
    a.tube(red, [elbow, [d*.254, -.438, .091], [d*.417, -.701, .233]], [.154, .123, .002], 11);
    rock(a, charcoal, [0, .066, 0], [.189, .157, .223], d*.065);
    a.tube(gold, mirror(d, [[-.086, .113, -.168], [.094, .162, -.181], [.213, .237, -.074]]),
      [.012, .044, .008]);
    const cuff: Point = [d*.426, d>0 ? -.158 : .021, -.186];
    a.tube(gold, [cuff, hand], [.122, .078], 12);
    a.orb(coal, hand, [.102, .093, .087]);
    if (d>0) {
      a.tube(brass, [[.436, -1.137, -.317], hand, [.589, .411, -.317]], [.027, .042, .046], 11);
      for (const y of [-.81, -.402, .182, .283]) {
        const x = .539+y*.102;
        a.tube(gold, [[x, y, -.317], [x, y+.059, -.317]], [.067, .055]);
      }
      gem(a, gold, [.431, -1.076, -.317], .073, .154);
      gem(a, gold, [.591, .362, -.317], .104, .141);
      for (const side of sides) {
        const x = .59;
        a.tube(gold, [[x, .391, -.316], [x+.207*side, .538, -.316],
          [x+.191*side, .747, -.316], [x+.253*side, .927, -.316]], [.053, .059, .039, .003], 11);
        gem(a, fire, [x+.197*side, .665, -.332], .048, .101);
      }
      flame(a, [.585, .469, -.301], .113, .498, -.041);
    } else {
      for (let i = -1; i <= 1; i++) a.tube(gold, [[-.522+i*.036, .114, -.392],
        [-.544+i*.06, .16, -.463], [-.569+i*.084, .231, -.467]], [.029, .021, .003]);
      flame(a, [-.513, .206, -.344], .132, .433, -.058);
    }
  }, (p, {t, load, hit}) => {
    p.rotation.x = (d>0 ? -.524 : .461)*load + (d>0 ? .317 : -.312)*hit + .075*Math.sin(2.4*t+d);
    p.rotation.z = d * (.067 * Math.cos(t*1.674+d) + .21*load);
  });
  sparks(rig, .674, .74, fire, 13);
  rig.reveal(2, "crown-pyre", crown, b => {
    for (let i = -6; i <= 6; i++) {
      const a = i*.291, r = i%2 ? .641 : .778;
      flame(b, [r*Math.sin(a), r*Math.cos(a), .021], .065, .213+.125*Math.cos(a), .254*Math.sin(a), .088);
    }
  }, (p, {t}) => {
    p.rotation.copyFrom(halo.rotation);
    p.scaling.scaleInPlace((1 + .048*Math.sin(t*6.37))*halo.scaling.x/rig.size);
  });
}

const blue = "g#1379ff";
export function torvok(rig: Rig) {
  rig.part("body", [0, 1.091, 0], b => {
    b.loft(coal, [[-.597, .292, .281], [-.269, .431, .394], [.227, .647, .406],
      [.534, .466, .272, -.071, .036]], 17, .46);
    for (const d of sides) {
      for (let i = 0; i < 4; i++) {
        const x = .344+i*.046, y = -.326+i*.187;
        rock(b, i%2 ? basalt : charcoal, [x*d, y, .039], [.179, .173, .378], .117*d);
        b.tube(magma, mirror(d, [[x-.056, y-.092, -.305], [x+.11, y-.039, -.371],
          [x+.151, y+.024, -.311]]), [.023, .017, .002]);
        b.tube(i%2 ? charcoal : slate, mirror(d, [[0, y-.072, .359], [x-.166, y+.046, .411],
          [x+.096, y+.117, .26]]), [.12, .163, .067]);
      }
      b.tube(copper, mirror(d, [[.249, -.349, -.349], [.433, .103, -.34], [.483, .357, -.123],
        [.387, .385, .256]]), [.056, .093, .085, .071]);
    }
    for (let i = 0; i < 5; i++) {
      rock(b, i%2 ? basalt : charcoal, [0, -.301 + .217*i, .449], [.139, .144, .188], -.036);
      gem(b, magma, [0, -.301+.217*i, .635], .044, .079);
    }
    hoop(b, brass, [0, -.106, -.369], .351, .064);
    b.orb(night, [0, -.106, -.339], [.373, .373, .119]);
  });
  rig.part("head", [0, 1.631, -.303], h => {
    rock(h, charcoal, [0, 0, .051], [.381, .321, .26], -.089);
    for (const d of sides) {
      rock(h, basalt, [d*.223, -.08, -.043], [.128, .163, .184], .032*d);
      h.tube(copper, mirror(d, [[.103, -.231, -.166], [.164, -.167, -.237],
        [.258, -.092, -.247]]), [.027, .036, .005]);
    }
    h.orb(coal, [0, .023, -.183], [.289, .211, .131]);
    hoop(h, copper, [0, .017, -.284], .181, .023);
    h.orb(blue, [0, .019, -.302], [.171, .163, .093]);
    h.orb(cyan, [0, .021, -.353], [.122, .138, .071]);
    gem(h, night, [0, .014, -.423], .036, .105);
    h.orb("g#edffff", [-.038, .074, -.436], [.036, .041, .026], undefined, 9);
    h.tube(slate, [[-.363, .256, -.089], [-.177, .218, -.253],
      [.113, .192, -.283], [.367, .313, -.095]], [.069, .118, .068, .003], 11, 1);
    h.tube(blue, [[-.251, .261, -.213], [-.109, .211, -.358], [.061, .197, -.343]],
      [.013, .028, .003]);
  }, (p, {t, load}) => p.rotation.set(.201 - .193*load, .174*Math.sin(1.7*t), 0));
  // The rotating sky chart fits inside the copper rim. The marks and the
  // eccentric pointer travel together around a single stationary rivet.
  rig.part("astrolabe", [0, .985, -.486], b => {
    hoop(b, copper, [0, 0, 0], .294, .026);
    hoop(b, gold, [.069, .01, -.03], .177, .021);
    hoop(b, brass, [0, 0, -.019], .246, .014, false, .498, tau-.893);
    for (let i = 0; i < 16; i++) {
      const a = i*tau/16, at = (r: number): Point => [r*Math.sin(a), r*Math.cos(a), -.013];
      b.tube(i%4 ? copper : gold, [at(i%4 ? .243 : .174), at(.312)], [.008, .019], 6, 1);
    }
    b.tube(copper, [[0, -.211, -.059], [0, 0, -.059], [0, .323, -.059]], [.031, .054, .003]);
    b.orb(gold, [0, 0, -.092], [.061, .061, .044]);
    gem(b, sun, [0, -.218, -.067], .041, .077);
  }, (p, {t, load, hit}) => p.rotation.z = .723*t + 1.297*load + .766*hit);
  for (const d of sides) {
    rig.part(d+"-leg", [d*.295, .639, .056], l => {
      rock(l, basalt, [0, -.138, -.029], [.223, .238, .226], -.059*d);
      rock(l, charcoal, [d*.061, -.367, 0], [.189, .171, .19], -.033*d);
      rock(l, slate, [d*.096, -.511, -.062], [.248, .131, .312], -.031*d);
      rock(l, brass, [d*.043, -.302, -.036], [.218, .076, .217]);
      for (let i = -1; i <= 1; i++) rock(l, charcoal, [d*.099+i*.142, -.542, -.278], [.081, .101, .152]);
    }, step(d, .415));
    const shoulder: Point = [d*.641, 1.334, .006];
    const arm = rig.part(d+"-arm", shoulder, a => {
      a.tube(coal, mirror(d, [[0, 0, 0], [.316, -.321, .178], [.391, -.677, -.154],
        [.382, -.771, -.427]]), [.237, .184, .239, .216], 13);
      if (d<0) {
        // A broken volcanic chimney rises above just one shoulder.
        for (let i = 0; i < 4; i++) {
          const x = -.039 - .159*i, y = .304 - .112*i;
          rock(a, i%2 ? basalt : charcoal, [x, y, .037], [.169, .478-.027*i, .262], -.163);
          a.tube(magma, [[x+.046, y-.213, -.204], [x-.026, y+.054, -.225],
            [x-.091, y+.103, -.224], [x-.158, y+.369-.021*i, -.161]], [.014, .027, .022, .005], 7, 1);
          rock(a, magma, [x-.145, y+.465-.027*i, .083], [.091, .037, .106]);
          a.tube(magma, [[x+.146, y-.303, .284], [x+.057, y-.145, .307],
            [x+.084, y-.101, .302], [x-.044, y+.157, .308]], [.008, .016, .029, .003], 7, 1);
        }
      } else {
        rock(a, basalt, [.131, .043, 0], [.324, .303, .343], .075);
        rock(a, brass, [.174, .149, .012], [.348, .161, .369], -.056);
        rock(a, charcoal, [.123, .237, .021], [.301, .126, .327], -.079);
        for (let i = -1; i <= 1; i++) {
          gem(a, copper, [.159 + i*.116, .121, -.341], .063, .113, .036);
          gem(a, blue, [.159 + i*.116, .121, -.384], .037, .079, .02);
          rock(a, brass, [.088+i*.109, .352, .036], [.026, .035, .249]);
          gem(a, copper, [.157+i*.116, .127, .368], .057, .123, -.027);
        }
      }
      const x = .409*d, y = d<0 ? -.784 : -.655;
      rock(a, d<0 ? charcoal : basalt, [x, y, -.219], [.343, .342, .341], .079*d);
      a.tube(copper, [[x, y+.289, .027], [x, y+.217, -.026]], .302, 14);
      for (let i = -1; i <= 1; i++) {
        const u = x+i*.194;
        rock(a, charcoal, [u, y-.068, -.436], [.122, .257, .184], .026*d);
        rock(a, slate, [u, y+.139, -.416], [.116, .131, .176], .017*d);
        a.tube(magma, [[u-.049, y+.193, -.577], [u-.02, y+.082, -.602],
          [u+.046, y+.049, -.617], [u+.052, y-.133, -.623]], [.014, .021, .016, .003], 6, 1);
      }
      rock(a, basalt, [x-.296*d, y+.083, -.272], [.124, .148, .186], -.062*d);
    }, (p, {t, load, hit, stride, cycle}) => {
      p.rotation.x = .069*Math.cos(t*2.39+d) + d*stride*.241*Math.sin(cycle)
        + (d<0 ? 1.195 : .354)*load - (d<0 ? .233 : -.578)*hit;
      p.rotation.z = d * (.031 + .341*load + .041*Math.sin(2.51*t));
    });
    rig.reveal(2, d+"-starshards", shoulder, s => {
      const y = d<0 ? -.784 : -.655;
      for (let i = 0; i < 6; i++) {
        const a = i*tau/6, x = Math.sin(a), z = Math.cos(a);
        const at = (r: number, h: number): Point => [d*.409+x*r, y+h, -.254+z*r];
        s.tube(blue, [at(.302, -.134), at(.394, .049), at(.493, .294), at(.509, .446)],
          [.009, .063, .041, .003]);
        s.tube(cyan, [at(.436, .148), at(.521, .33)], [.034, .003]);
      }
    }, p => p.rotation.copyFrom(arm.rotation));
  }
}
