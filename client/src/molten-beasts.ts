import type { Forge, V } from "./molten-forge";

const sides = [-1, 1];
const soot = "#190f1e", iron = "#393244", bone = "#ffdaad";
const lava = "!#ff470e", sun = "!#ffae14", spark = "!#fff995";

// Each pack has its own hide, hard scales and metalwork. Keep the brightest
// values on eyes, teeth and embers so the faces survive a distant camera.
const coats: Record<string, string[]> = {
  mc_11982: ["#6a2027", "#b5391a", "#382335", "#ffa934", "#f7daa3", lava],
  mc_11671: ["#87312a", "#b74423", "#432432", "#c3733f", "#ffc889", lava],
  mc_11673: ["#423553", "#796076", "#244354", "#c5a268", "#fff1c1", "!#60e3f0"],
  mc_11672: ["#3c2540", "#982140", "#252236", "#9d9fbc", "#fb8461", "!#ff2445"],
};

// Faceted inlay with a raised keel. The contour follows the slope of the
// underlying muscle, unlike a flat decal.
function plate(f: Forge, b: number, c: string, peak: V, ...edge: V[]) {
  edge.forEach((v, i) => f.tri(b, c, peak, v, edge[(i + 1) % edge.length]));
}

function link(f: Forge, b: number, c: string, [x, y, z]: V, w: number, h: number, tilt = 0) {
  const loop: V[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = i * Math.PI / 4;
    loop.push([x + w * Math.sin(a) * Math.cos(tilt), y + h * Math.cos(a), z + w * Math.sin(a) * Math.sin(tilt)]);
  }
  f.pipe(b, c, loop, loop.map(() => w * .26), 4);
}

export function sculptBeasts(f: Forge, kind: string) {
  if (kind === "mc_11669") return flameImp(f);
  const king = kind === "mc_11982", elder = kind === "mc_11673", fury = kind === "mc_11672";
  const [hide, muscle, shell, trim, horn, fire] = coats[kind];
  const { gem, rod, pipe, band } = f;
  const n = king ? 11 : 8;
  gem(0, hide, [0, .51, .12], [.303, .284, .445], n, 6, [.14, 0, 0]);
  gem(0, hide, [0, .485, .416], [.246, .218, .259], n, 5);
  gem(0, muscle, [0, .563, -.119], [.341, .306, .303], n, 5);
  gem(0, shell, [0, .718, .045], [.245, .145, .337], n, 5, [.19, 0, 0]);

  // The mantle opens along the spine to expose a hot seam. The Rager has
  // a saw back, the elder a row of horn plates, the pack leader a sunburst.
  pipe(0, fire, [[0, .834, -.19], [0, .864, .02], [0, .789, .223], [0, .659, .462]],
    [.04, .058, .045, .008], 6);
  for (let i = 0; i < 5; i++) {
    const z = i * .135 - .121, y = .816 - (i * i * .0118);
    const h = (king ? .236 : fury ? .215 : .136) - .013 * i;
    pipe(0, elder ? horn : shell, [[0, y, z], [0, y + h * .58, z + .064], [0, y + h, z + .148]],
      [.077, .046, 0], 6);
    if (king || fury) rod(0, fire, [0, y + .048, z - .02], [0, y + h, z + .145], .026, 0, 5);
    if (king) {
      rod(0, trim, [0, y + h * .52, z + .057], [0, y + h * .61, z + .067], .056, .052, 6);
      rod(0, horn, [0, y + h * .7, z + .087], [0, y + h, z + .148], .04, 0, 6);
    }
  }

  for (const s of sides) {
    const front = s === -1 ? 2 : 3, rear = front + 2, b = front + 4;
    const at = (x: number, y: number, z: number): V => [x * s, y, z];
    // Digitigrade hind legs, elbows turned out and wrists staggered forward.
    gem(rear, muscle, at(.18, .403, .403), [.158, .226, .18], n, 4, [.28, 0, .12 * s]);
    pipe(rear, hide, [at(.202, .39, .359), at(.222, .27, .33), at(.22, .18, .506), at(.214, .059, .426)],
      [.121, .098, .066, .062], 7);
    rod(rear, horn, at(.22, .199, .495), at(.235, .253, .621), .042, 0, 6);
    gem(front, hide, at(.246, .444, -.123), [.154, .218, .189], n, 5);
    pipe(front, muscle, [at(.25, .48, -.139), at(.305, .319, -.065), at(.313, .212, -.154), at(.312, .06, -.183)],
      [.13, .112, .094, .074], 8);
    for (const leg of [front, rear]) {
      const fore = leg === front, x = fore ? .312 : .214, z = fore ? -.211 : .39;
      gem(leg, hide, at(x, .066, z), [.124, .073, .125], 7, 4);
      for (let i = -1; i <= 1; i++) {
        const dz = z - .094 + i * i * .022;
        const toe = x + i * .065;
        gem(leg, shell, at(toe, .056, dz), [.048, .047, .065], 5, 3);
        pipe(leg, horn, [at(toe, .058, dz - .018), at(toe, .043, dz - .067), at(toe + i * .014, .009, dz - .102)],
          [.027, .019, 0], 5);
      }
    }
    band(front, shell, at(.312, .168, -.161), [.098, .064, .101], 1.14, 8);
    for (const i of sides) {
      band(front, trim, at(.312, .168 + i * .054, -.161), [.114 + i * .008, .01, .118 + i * .008], 1, 8);
    }
    gem(front, fire, at(.312, .172, -.276), [.032, .046, .016], 4, 3);
    if (king || fury) {
      rod(front, horn, at(.393, .174, -.145), at(.52, .267, -.111), .042, 0, 6);
      band(rear, trim, at(.216, .139, .477), [.084, .021, .089], 1, 7);
      // Separate hinged tassets over the hindquarters. The Rager wears
      // serrated iron blades instead of the leader's gilded medallions.
      gem(rear, shell, at(.223, .501, .426), [.152, .136, .175], 8, 4);
      for (let j = 0; j < 3; j++) {
        const z = .339 + .075 * j, y = .635 - .021 * j;
        const a = at(.217, y, z - .064), tip = at(.351, y - .207, z + .087);
        const ridge = at(.38, y - .082, z + .016);
        plate(f, rear, j === 1 ? iron : shell, ridge, a, at(.298, y - .027, z + .07),
          tip, at(.352, y - .107, z - .061));
        pipe(rear, king ? trim : fire, [a, ridge, tip], [.007, .016, .003], 5);
        if (fury) rod(rear, horn, ridge, at(.431, y + .022, z + .115), .034, 0, 6);
      }
      if (king) {
        gem(rear, trim, at(.377, .524, .439), [.045, .077, .076], 8, 4);
        gem(rear, soot, at(.39, .524, .439), [.039, .063, .061], 8, 4);
        gem(rear, sun, at(.423, .524, .439), [.016, .048, .032], 6, 4);
        link(f, rear, trim, at(.361, .39, .444), .029, .054, s * 1.49);
      }
    }
    // Rib plates taper into the flanks, with bright veins between each scale.
    for (let i = 0; i < 4; i++) {
      const z = -.044 + i * .103, y = .724 - i * .041, x = .262 - i * .012;
      plate(f, 0, shell, at(x + .053, y - .02, z + .02), at(x - .08, y + .1, z - .094),
        at(x, y + .044, z + .09), at(x + .013, y - .114, z + .152), at(x + .024, y - .09, z - .059));
      pipe(0, fire, [at(x - .022, y + .077, z - .05), at(x + .057, y - .014, z + .023),
        at(x + .013, y - .114, z + .152)], [.005, .017, 0], 4);
    }
    gem(front, shell, at(.294, .587, -.096), [.169, .171, .187], n, 5);
    gem(front, trim, at(.425, .61, -.095), [.058, .133, .127], 7, 4);
    gem(front, iron, at(.452, .61, -.095), [.042, .111, .099], 7, 4);
    rod(front, king ? trim : horn, at(.454, .612, -.095), at(.577, .735, -.072), .068, 0, 7);
    if (king || elder) {
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * .4;
        gem(front, fire, at(.487, .61 + .078 * Math.sin(a), -.095 + .073 * Math.cos(a)), [.014, .017, .017], 5, 3);
      }
      link(f, front, trim, at(.428, .477, -.1), .04, .066, s * 1.32);
    }
    // A flared collar joins each independently animated head to the chest.
    pipe(b, hide, [at(.142, .544, -.122), at(.184, .65, -.33), at(.216, .647, -.477)],
      [.201, .195, .166], n);
    rod(b, shell, at(.173, .64, -.246), at(.194, .654, -.354), .229, .211, n);
    for (const z of [-.358, -.271]) {
      rod(b, trim, at(.19, .65, z), at(.19, .65, z + .019), .228, .228, n);
    }
    link(f, b, trim, at(.184, .394, -.355), .049, .066);
    if (king) {
      link(f, b, trim, at(.184, .313, -.355), .036, .052, s * 1.12);
      link(f, b, trim, at(.184, .244, -.355), .033, .045);
      for (let j = 0; j < 4; j++) {
        const a = j * .46;
        const point = (r: number, z: number) => at(.19 + r * Math.cos(a), .65 + r * Math.sin(a), z);
        rod(b, trim, point(.19, -.309), point(.261, -.297), .056, .04, 7);
        rod(b, horn, point(.256, -.298), point(.366, -.215), .04, 0, 7);
      }
    }

    // Two levels of jaw leave a real gap between the interlocking teeth.
    const head = (x: number, y: number, z: number) => at(.216 + x, y, z);
    gem(b, muscle, head(0, .665, -.466), [.19, .196, .204], n, 6);
    gem(b, soot, head(0, .524, -.546), [.146, .101, .152], 8, 4);
    gem(b, lava, head(0, .518, -.593), [.133, .079, .121], 7, 4);
    const jaw = s < 0 ? 9 : 10;
    gem(jaw, hide, head(0, .446, -.59), [.13, .065, .182], n, 4, [-.137, 0, 0]);
    gem(jaw, sun, head(0, .484, -.647), [.098, .025, .108], 7, 3, [-.113, 0, 0]);
    gem(b, muscle, head(0, .606, -.639), [.137, .083, .154], n, 5);
    gem(b, soot, head(0, .642, -.75), [.098, .055, .061], 8, 4);
    for (const d of sides) {
      const eye = (x: number, y: number, z: number) => head(x * d, y, z);
      const tilt: V = [.18, -d * s * .55, d * s * .39];
      gem(b, iron, eye(.047, .644, -.797), [.021, .013, .013], 5, 3);
      gem(b, soot, eye(.095, .696, -.616), [.082, .049, .039], 7, 4, tilt);
      gem(b, sun, eye(.108, .701, -.638), [.062, .026, .027], 7, 3, tilt);
      gem(b, spark, eye(.1, .7, -.662), [.009, .021, .01], 5, 3);
      pipe(b, soot, [eye(.038,.676,-.675),eye(.091,.718,-.659),eye(.177,.763,-.571)],
        [.013,.021,.028],5);
      for (let j=0;j<3;j++) {
        const y=.637-j*.042;
        pipe(b, shell, [eye(.116,y,-.65),eye(.171,y+.014,-.579),eye(.229,y-.029,-.436)],
          [.028,.039,.001],5);
        rod(jaw, bone, eye(.032+j*.024,.461,-.754), eye(.03+j*.023,.503,-.759),.012,0,4);
      }
      pipe(b, shell, [eye(.019, .704, -.659), eye(.098, .746, -.616), eye(.174, .782, -.549)],
        [.029, .054, .009], 6);
      pipe(b, bone, [eye(.091, .586, -.738), eye(.099, .518, -.753), eye(.096, .461, -.726)],
        [.031, .021, 0], 6);
      rod(jaw, bone, eye(.114, .452, -.669), eye(.143, .549, -.705), .026, 0, 6);
      for (let j = 0; j < (king ? 5 : 3); j++) {
        const x = j ? .117 + j * .002 : .034, z = j ? -.717 + j * .035 : -.76;
        rod(b, bone, eye(x, .576, z), eye(x, .513 - .014 * (j % 2), z + .004), .019, 0, 5);
      }
    }
    // Tattered fins, swept cheek blades and ridged cranial armour.
    plate(f, b, shell, head(.167, .772, -.426), head(.084, .746, -.539), head(.269, .889, -.297),
      head(.213, .733, -.371), head(.243, .709, -.342), head(.147, .668, -.489));
    f.tri(b, fire, head(.131, .756, -.499), head(.243, .867, -.329), head(.176, .74, -.453));
    for (let j = 0; j < 3; j++) {
      const y = .663 - j * .059;
      pipe(b, j === 1 ? trim : shell, [head(.126, y, -.573), head(.179, y - .014, -.485), head(.244, y + .048, -.389)],
        [.026, .049, 0], 5);
    }
    plate(f, b, shell, head(0, .815, -.568), head(-.133, .765, -.509), head(0, .694, -.682),
      head(.133, .765, -.509), head(0, .882, -.386));
    pipe(b, fire, [head(0, .719, -.678), head(0, .821, -.566), head(0, .886, -.387)],
      [.004, .022, 0], 4);
    if (elder) {
      pipe(b, horn, [head(.097, .769, -.454), head(.18, .914, -.411), head(.277, .866, -.387),
        head(.304, .727, -.444), head(.263, .659, -.55), head(.207, .744, -.59)], [.085, .072, .061, .044, .025, 0], 8);
    } else {
      const span = king ? .11 : fury ? .188 : .061;
      pipe(b, king ? horn : shell, [head(.04, .775, -.471), head(.102, .872, -.489),
        head(.117 + span, .96, -.379), head(.154 + span, king ? 1.079 : .979, -.225)], [.079, .067, .038, 0], 7);
    }
    if (king) {
      pipe(b, trim, [head(-.085, .777, -.46), head(-.136, .917, -.431), head(-.108, 1.034, -.473)],
        [.06, .038, 0], 7);
      gem(b, trim, head(0, .801, -.609), [.054, .079, .034], 6, 4, [.79, 0, 0]);
      gem(b, sun, head(0, .818, -.631), [.034, .053, .023], 5, 3, [.79, 0, 0]);
    }
  }

  pipe(8, shell, [[0, .557, .566], [0, .534, .687], [.063, .565, .788], [.12, .682, .788], [.1, .736, .728]],
    [.079, .066, .049, .035, .023], 7);
  gem(8, trim, [.1, .746, .723], [.072, .088, .065], 6, 4);
  pipe(8, fire, [[.1, .745, .72], [.061, .842, .706], [.071, .953, .758]], [.067, .045, 0], 7);
}

function flameImp(f: Forge) {
  const { gem, rod, pipe, band } = f;
  const skin = "#d64620", shadow = "#861e30", warm = "#ff852c", gold = "#ffc254";
  const b = 6;

  // A hunched little fire thief. The knees point out and the hands curl
  // around the two ember emitters on the hand bones.
  gem(0, shadow, [0, .299, .039], [.139, .094, .106], 9, 5);
  pipe(1, skin, [[0, .285, .021], [0, .367, .04], [0, .477, .03], [0, .545, .011], [0, .629, -.056]],
    [.106, .089, .127, .116, .072], 9);
  gem(1, warm, [0, .434, -.045], [.086, .126, .057], 8, 5, [-.184, 0, 0]);
  band(0, soot, [0, .318, .021], [.148, .034, .118], .87, 10);
  for (const s of sides) {
    band(0, gold, [0, .318 + .028 * s, .021], [.143 - s * .008, .008, .117 - s * .007], .97, 10);
  }
  plate(f, 0, "#58234b", [-.01, .247, -.112], [-.086, .311, -.076], [.078, .311, -.08],
    [.042, .216, -.096], [.061, .232, -.097], [-.031, .151, -.097]);
  pipe(0, gold, [[-.082, .311, -.079], [-.064, .235, -.096], [-.033, .155, -.098]], [.012, .008, .001], 4);
  gem(0, gold, [0, .318, -.104], [.049, .051, .022], 5, 4);
  gem(0, lava, [0, .318, -.128], [.026, .035, .012], 4, 3);

  gem(b, skin, [0, .693, -.091], [.173, .157, .139], 12, 7);
  gem(b, warm, [0, .625, -.168], [.137, .088, .102], 10, 5);
  gem(b, shadow, [0, .657, -.21], [.094, .041, .066], 8, 4);
  pipe(b, soot, [[-.121, .653, -.213], [-.056, .61, -.25], [.006, .602, -.255],
    [.086, .634, -.24], [.117, .668, -.212]], [.014, .03, .028, .023, .004], 6);
  pipe(b, iron, [[0, .56, -.181], [-.014, .523, -.21], [-.052, .5, -.242]], [.033, .023, 0], 6);
  for (let i = -1; i < 2; i++) {
    pipe(b, i ? lava : sun, [[i * .034, .804, -.139], [i * .047, .888, -.067],
      [i * .045, .918, .012], [i * .08, .995 - i * i * .048, -.02]], [.043, .033, .021, 0], 6);
  }
  for (const s of sides) {
    const arm = s === -1 ? 2 : 3, leg = arm + 2;
    const at = (x: number, y: number, z: number): V => [x * s, y, z];
    pipe(leg, skin, [at(.077, .321, .026), at(.14, .266, -.021), at(.176, .21, -.083),
      at(.133, .143, .024), at(.135, .12, .078), at(.141, .051, -.017)], [.068, .064, .049, .036, .038, .026], 7);
    gem(leg, shadow, at(.18, .211, -.08), [.052, .048, .058], 7, 4);
    rod(leg, iron, at(.154, .175, -.03), at(.128, .125, .056), .053, .049, 7);
    rod(leg, gold, at(.15, .16, -.01), at(.145, .15, .009), .054, .052, 7);
    rod(leg, soot, at(.133, .116, .075), at(.132, .144, .149), .024, 0, 5);
    gem(leg, shadow, at(.143, .046, -.052), [.077, .043, .094], 7, 4);
    for (let j = -1; j <= 1; j++) {
      pipe(leg, bone, [at(.145 + j * .038, .044, -.093), at(.146 + j * .046, .044, -.135),
        at(.152 + j * .061, .01, -.182 + j * j * .024)], [.024, .018, 0], 5);
    }

    pipe(arm, skin, [at(.089, .522, .015), at(.166, .491, .02), at(.233, .379, -.012),
      at(.256, .35, -.074), at(.281, .346, -.176)], [.06, .053, .038, .054, .036], 8);
    gem(arm, shadow, at(.16, .513, .006), [.074, .063, .065], 8, 4);
    rod(arm, soot, at(.178, .526, .021), at(.253, .579, .106), .042, 0, 6);
    rod(arm, iron, at(.249, .355, -.061), at(.272, .348, -.135), .064, .056, 8);
    rod(arm, gold, at(.266, .349, -.121), at(.271, .348, -.138), .062, .061, 8);
    gem(arm, shadow, at(.285, .346, -.198), [.072, .043, .065], 8, 4);
    gem(arm, sun, at(.285, .395, -.195), [.048, .059, .048], 7, 4);
    pipe(arm, lava, [at(.297, .399, -.185), at(.319, .466, -.181), at(.301, .546, -.168)], [.052, .032, 0], 6);
    for (let j = -1; j <= 1; j++) {
      const x = .285 + j * .047, z = -.264 + j * j * .013, y = .4 - j * .012;
      pipe(arm, skin, [at(x, .337, -.206), at(x + .012, .351, z), at(x + .013, y, z - .013)], [.022, .019, .013], 5);
      rod(arm, bone, at(x + .013, y, z - .013), at(x, y + .03, z + .009), .014, 0, 5);
    }
    pipe(arm, skin, [at(.251, .343, -.174), at(.213, .391, -.179), at(.231, .428, -.19)], [.03, .019, 0], 5);
    pipe(1, gold, [at(.107, .557, -.024), at(.058, .494, -.094), [0, .468, -.104]], [.01, .009, .008], 5);
    for (let i = 0; i < 3; i++) {
      const y = .44 - .031 * i;
      pipe(1, shadow, [at(.109, y + .037, -.024), at(.076, y, -.07), at(.023, y - .024, -.106)], [.006, .011, 0], 5);
    }

    // The wings are folded. High, scalloped leading edges keep them clear
    // of the elbows through the attack animation.
    const root = at(.059, .463, .107), tip = at(.368, .66, .258);
    const wrist = at(.23, .667, .185), knuckle = at(.376, .584, .309);
    const points = [knuckle, at(.407, .387, .383), at(.292, .304, .378), at(.162, .271, .289), root];
    for (let i = 0; i < points.length - 1; i++) {
      const p = points[i], q = points[i + 1];
      const notch: V = [(p[0] + q[0]) * .467, (p[1] + q[1]) / 2 + .049, (p[2] + q[2]) / 2];
      f.tri(1, "#84203a", wrist, p, notch);
      f.tri(1, "#b82e36", wrist, notch, q);
      pipe(1, iron, [wrist, p], [.016, .005], 5);
      if (i) rod(1, warm, p, at(Math.abs(p[0]) + .015, p[1] - .051, p[2] + .02), .012, 0, 5);
    }
    pipe(1, shadow, [root, at(.142, .502, .145), wrist, tip, knuckle], [.039, .026, .033, .019, .009], 6);
    f.tri(1, "#8d1e34", wrist, tip, knuckle);
    rod(1, bone, wrist, at(.241, .734, .191), .022, 0, 6);

    // Long split ears, a pair of crescent horns and a crooked grin.
    plate(f, b, shadow, at(.18, .712, -.076), at(.109, .754, -.091), at(.334, .819, -.035),
      at(.247, .707, -.052), at(.256, .717, -.053), at(.222, .666, -.071), at(.12, .645, -.084));
    f.tri(b, warm, at(.139, .706, -.101), at(.299, .792, -.058), at(.193, .68, -.09));
    pipe(b, skin, [at(.113, .733, -.108), at(.202, .756, -.079), at(.334, .819, -.035)], [.017, .013, 0], 6);
    if (s === 1) link(f, b, gold, at(.218, .627, -.079), .03, .049, .2);
    pipe(b, iron, [at(.082, .77, -.088), at(.15, .853, -.043), at(.186, .935, -.081), at(.171, .997, -.131)],
      [.067, .048, .026, 0], 8);
    rod(b, gold, at(.117, .814, -.068), at(.135, .835, -.057), .064, .06, 8);
    const rot: V = [.12, -s * .32, .44 * s];
    gem(b, soot, at(.071, .712, -.207), [.083, .048, .036], 8, 4, rot);
    gem(b, sun, at(.073, .712, -.228), [.063, .031, .028], 8, 4, rot);
    gem(b, soot, at(.061, .71, -.254), [.009, .024, .007], 5, 3);
    gem(b, spark, at(.053, .721, -.259), [.007, .007, .005], 5, 3);
    pipe(b, shadow, [at(.007, .735, -.231), at(.086, .766, -.199), at(.176, .811, -.131)], [.019, .032, 0], 7);
    gem(b, soot, at(.032, .656, -.27), [.013, .008, .009], 5, 3);
    rod(b, bone, at(.064, .639, -.263), at(.064, .587, -.273), .014, 0, 6);
    rod(b, bone, at(.088, .602, -.234), at(.101, .653, -.254), .014, 0, 5);
    rod(b, bone, at(.018, .626, -.275), at(.018, .604, -.278), .012, 0, 5);
  }
  // The tail curls to one side to leave the negative space below the wings.
  pipe(8, shadow, [[0, .28, .092], [0, .149, .181], [.048, .113, .275], [.204, .108, .345],
    [.36, .144, .373], [.448, .238, .356], [.472, .323, .297]], [.04, .033, .025, .02, .019, .016, .014], 7);
  pipe(8, lava, [[.457, .28, .337], [.473, .338, .286], [.454, .412, .212]], [.013, .054, 0], 5);
}
