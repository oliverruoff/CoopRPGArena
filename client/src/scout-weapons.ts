import type { TransformNode } from "@babylonjs/core";
import type { ArmorTheme } from "./armor-sets";
import { Sculpt, type Point } from "./sculpt";

type Ridge = [x: number, y: number, width: number];
const sides = [-1, 1];
const turn = Math.PI * 2;

// Two nested, tapering diamond sections leave a sharpened edge visible on
// both faces. The narrow inlay follows the ridge, even around hooked tips.
function blade(s: Sculpt, t: ArmorTheme, z: number, path: Ridge[], edge = t.trim, face = t.plate, vein = t.glow) {
  const rows = path.map(([x, y, w], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    return { x, y, nx: -dy * w / length, ny: dx * w / length, h: Math.min(.035, .48 * w) };
  });
  const section = [[1, 0], [.52, -.75], [0, -1], [-.52, -.75], [-1, 0], [-.52, .75], [0, 1], [.52, .75]];
  const facet = (color: string, width: number, depth: number) => {
    s.surface(color, rows.length, section.length, (i, j) => {
      const {x, y, nx, ny, h} = rows[i], [u, v] = section[j];
      return [x + nx * width * u, y + ny * width * u, z + h * depth * v];
    });
  };
  facet(edge, 1, .78);
  facet(face, .79, 1);
  if (vein) facet(vein, .2, 1.28);
}

function grip(s: Sculpt, t: ArmorTheme) {
  s.tube(t.cloth, [[0, -.16, 0], [0, .16, 0]], .03, 10, 1);
  for (const d of sides) {
    s.tube(t.trim, [[0, d * .115, 0], [0, d * .138, 0], [0, d * .158, 0]], [.034, .047, .035], 10, 1);
    s.tube(t.glow, [[0, d * .106, 0], [0, d * .117, 0]], .034, 8, 1);
  }
}

function ring(s: Sculpt, color: string, [x, y, z]: Point, r: number, thickness: number, count = 16) {
  const path = Array.from({length: count + 1}, (_, i): Point =>
    [x + Math.sin(i * turn / count) * r, y + Math.cos(i * turn / count) * r, z]);
  s.tube(color, path, thickness, 8, 1);
}

function jewel(s: Sculpt, t: ArmorTheme, [x, y, z]: Point, w: number, h: number) {
  s.orb(t.trim, [x, y, z], [w, h, w * .62], undefined, 10);
  s.orb(t.glow, [x, y, z], [w * .72, h * .76, w * .85], undefined, 8);
}

function huntingBow(t: ArmorTheme, hand: TransformNode) {
  const s = new Sculpt(hand, t.set + "-bow");
  grip(s, t);
  for (const d of sides) {
    const limb = (path: Ridge[], edge = t.trim, face = t.plate, vein = t.glow) =>
      blade(s, t, 0, path.map(([x, y, w]) => [x, y * d, w]), edge, face, vein);
    if (t.set === "molten") {
      // Firehawk. The quills grow outward from the wing bone in pairs.
      limb([[0,.126,.025],[.047,.236,.065],[.019,.41,.062],[-.108,.556,.045],
        [-.151,.68,.028],[-.097,.795,.001]], t.plate, t.dark);
      for (let i = 0; i < 3; i++) {
        const x = .012 - .018 * i, y = .17 + .104 * i;
        limb([[x,y,.018],[x+.084,y+.084,.052],[x+.165-.018*i,y+.18,.034],
          [x+.202-.042*i,y+.27,.001]], t.trim, t.plate, t.light);
      }
      jewel(s, t, [.026, d*.218, 0], .059, .075);
    } else if (t.set === "naxx") {
      // Ghost Raven. Open ribs link the spirit tendon to a recurved spine.
      limb([[0,.135,.021],[.068,.252,.069],[.081,.41,.058],[.015,.519,.056],
        [-.133,.618,.032],[-.151,.68,.026],[-.089,.779,.001]], t.trim, t.dark);
      s.tube(t.glow, [[0,d*.15,0],[-.028,d*.306,0],[-.072,d*.48,0],[-.149,d*.67,0]],
        [.009,.014,.011,.005], 7);
      for (let i = 0; i < 4; i++) {
        const y = .238 + i*.079, x = .064 - .013*i;
        s.tube(t.trim, [[x+.091,d*(y+.107),0],[x,d*y,0],[-.035-.019*i,d*(y+.048),0]],
          [.001,.035,.01], 9);
        s.orb(t.plate, [x,d*y,0], [.046,.045,.054], undefined, 8);
      }
      jewel(s, t, [.066,d*.251,0], .055, .061);
    } else if (t.set === "pvp") {
      // Royal Falconer. A split limb holds a gilt cam at each nocking point.
      limb([[0,.131,.026],[.073,.245,.052],[.1,.38,.042],[.045,.503,.042],
        [-.123,.658,.014]]);
      limb([[0,.131,.025],[-.019,.27,.021],[-.096,.482,.017],[-.129,.66,.01]], t.trim, t.dark, "");
      limb([[.055,.23,.023],[.155,.346,.042],[.186,.495,.001]], t.glow, t.trim, "");
      ring(s, t.trim, [-.151,d*.68,0], .083, .016, 14);
      ring(s, t.plate, [-.151,d*.68,0], .063, .011, 14);
      for (const sign of sides) {
        s.tube(t.trim, [[-.21,d*(.68+sign*.057),0],[-.092,d*(.68-sign*.057),0]], .009, 6, 1);
      }
      jewel(s, t, [.088,d*.362,0], .057, .081);
    } else {
      // Reef Stalker. A fan of translucent-looking rays and a curled wave.
      limb([[0,.137,.027],[.098,.265,.067],[.084,.384,.063],[-.046,.458,.045],
        [-.159,.536,.057],[-.181,.618,.042],[-.151,.68,.034],[-.041,.742,.018],[.038,.71,.001]]);
      for (let i = 0; i < 3; i++) {
        limb([[.026,.336+.036*i,.014],[.115-.039*i,.407+.056*i,.048],
          [.192-.079*i,.464+.082*i,.021],[.222-.095*i,.562+.071*i,.001]], t.glow, t.plate, t.light);
      }
      ring(s, t.trim, [.018,d*.305,0], .069, .015);
      jewel(s, t, [.018,d*.305,0], .047, .047);
      s.orb(t.light, [-.127,d*.568,0], [.024,.024,.044], undefined, 9);
    }
    jewel(s, t, [-.151, d*.68, 0], .034, .036);
  }
  // poseBow stretches the cord on local X. The ends have to stay fixed
  // at x=-.151, and the loose arrow uses its own hand joint until drawn.
  const bow = s.finish();
  bow.rotation.y = Math.PI / 2;
  const string = new Sculpt(bow, "bow-string");
  string.tube(t.light, [[0,-.68,0],[-.086,0,0],[0,.68,0]], .0048, 6, 1);
  string.finish().position.x = -.151;
}

function huntingArrow(t: ArmorTheme, hand: TransformNode) {
  const s = new Sculpt(hand, t.set + "-arrow");
  s.tube(t.dark, [[0,-.41,0],[0,.485,0]], .013, 8, 1);
  for (const d of sides) {
    blade(s, t, 0, [[0,-.218,.009],[d*.039,-.294,.029],[d*.059,-.411,.001]]);
  }
  s.tube(t.trim, [[0,.381,0],[0,.43,0],[0,.467,0]], [.018,.03,.021], 8, 1);
  if (t.set === "molten") {
    blade(s,t,0,[[0,.44,.017],[0,.506,.063],[0,.643,.001]], t.glow, t.plate, t.light);
    for (const d of sides) blade(s,t,0,[[0,.541,.012],[d*.05,.498,.027],[d*.092,.434,.001]]);
  } else if (t.set === "naxx") {
    for (const d of sides) blade(s,t,0,[[0,.447,.014],[d*.044,.51,.027],[d*.03,.586,.018],[0,.632,.001]]);
    jewel(s,t,[0,.511,0],.024,.048);
  } else if (t.set === "pvp") {
    blade(s,t,0,[[0,.429,.016],[0,.527,.082],[0,.668,.001]], t.trim, t.glow, t.light);
    ring(s,t.trim,[0,.464,0],.047,.009,10);
  } else {
    blade(s,t,0,[[0,.43,.015],[0,.56,.035],[0,.662,.001]], t.trim, t.glow, t.light);
    for (const d of sides) blade(s,t,0,[[0,.45,.01],[d*.054,.49,.022],[d*.074,.578,.001]]);
  }
  s.finish().rotation.set(-.15,.15,.41);
}

function pairedBlade(t: ArmorTheme, hand: TransformNode, d: number) {
  const s = new Sculpt(hand, t.set + "-glaive-" + d);
  const z = -.127;
  grip(s,t);
  s.tube(t.dark, [[0,0,0],[0,0,z]], .044, 10, 1);
  // X is distance towards the target. Mirror the reach, not the wrist,
  // so both cutting edges lead the swing on the short rogue skeleton.
  const cut = (path: Ridge[], edge = t.trim, face = t.plate, vein = t.glow) =>
    blade(s, t, z, path.map(([x, y, w]) => [-d*x,y,w]), edge, face, vein);
  if (t.set === "molten") {
    // Cinder Fang. Two unequal hooked fangs with hot barbs along the spine.
    cut([[.045,.012,.07],[.236,.024,.115],[.452,.094,.091],[.612,.23,.069],
      [.701,.411,.036],[.69,.559,.001]], t.glow, t.dark, t.light);
    cut([[-.036,0,.063],[-.219,-.024,.084],[-.381,.031,.067],[-.486,.163,.042],
      [-.483,.315,.001]], t.glow, t.dark, t.light);
    for (let i=0; i<3; i++) {
      const x = .15 + i*.12, y = .007 + i*i*.013;
      cut([[x,y,.035],[x+.029,y+.12,.059],[x+.12,y+.232,.001]]);
    }
    s.orb(t.plate,[0,0,z],[.169,.133,.071]);
    for (const sign of sides) {
      s.tube(t.trim, [[sign*.124,.063,z],[sign*.113,-.098,z-.058],[sign*.055,-.218,z-.018]],
        [.029,.038,.001], 9);
    }
    jewel(s,t,[0,0,z-.054],.092,.108);
  } else if (t.set === "naxx") {
    // Spider's Kiss. Three venom channels run from a six-eyed carapace.
    cut([[.076,0,.045],[.235,0,.084],[.497,0,.052],[.819,0,.001]], t.trim, t.dark);
    for (const sign of sides) {
      cut([[.014,sign*.044,.032],[.158,sign*.164,.076],[.352,sign*.221,.065],
        [.521,sign*.211,.045],[.672,sign*.121,.001]], t.glow, t.plate, t.light);
      for (let i=0; i<2; i++) {
        const x = -.035 - i*.103, y = .258 - i*.076;
        cut([[x,sign*.048,.026],[x-.072,sign*y,.047],[x-.216,sign*(y-.039),.023],
          [x-.252,sign*(y-.137),.001]], t.trim, t.plate, "");
      }
    }
    s.orb(t.dark,[-d*.021,0,z],[.208,.16,.085]);
    for (const sign of sides) {
      for (let i=0; i<3; i++) {
        const r = .044 - .008*i;
        jewel(s,t,[-d*(.111-.099*i),sign*(.052+.02*i),z-.066],r,r);
      }
    }
  } else if (t.set === "pvp") {
    // Crimson Masque. Long fencing sabres with gilded pierced basket guards.
    cut([[.077,.004,.046],[.284,0,.059],[.559,.041,.087],[.729,.118,.077],
      [.864,.226,.039],[.944,.398,.001]], t.trim, t.plate);
    cut([[.236,.016,.017],[.386,.122,.031],[.577,.212,.001]], t.trim, t.glow, "");
    for (const sign of sides) {
      const sweep: Point[] = [[-d*.135,0,z],[-d*.151,sign*.143,z-.022],
        [d*.071,sign*.193,z-.048],[d*.231,sign*.107,z],[d*.218,0,z]];
      s.tube(t.trim, sweep, [.034,.022,.017,.024,.018], 9, 3);
      cut([[-.019,sign*.015,.028],[.112,sign*.13,.041],[.224,sign*.203,.001]], t.trim,t.plate,"");
    }
    s.orb(t.dark,[0,0,z],[.146,.089,.073]);
    jewel(s,t,[0,0,z-.058],.066,.099);
    jewel(s,t,[d*.219,0,z],.05,.05);
  } else {
    // Silent Current. A pair of open chakrams with counter-rotating hooks.
    ring(s,t.dark,[0,0,z],.222,.034);
    for (const sign of sides) {
      cut([[-sign*.195,-sign*.066,.041],[-sign*.061,-sign*.207,.089],
        [sign*.197,-sign*.246,.092],[sign*.423,-sign*.162,.08],[sign*.554,sign*.015,.058],
        [sign*.545,sign*.212,.036],[sign*.431,sign*.337,.001]], t.glow, t.plate, t.light);
      cut([[0,0,.022],[sign*.13,sign*.079,.053],[sign*.268,sign*.071,.036],
        [sign*.354,-sign*.047,.001]]);
      for (let i=0;i<3;i++) {
        const r = .041-.009*i;
        s.orb(t.light,[sign*(.197+i*.058),sign*(.18+i*.033),z],[r,r,r],undefined,8);
      }
    }
    jewel(s,t,[0,0,z],.096,.096);
  }
  s.finish().rotation.y = -d*1.99;
}

function shamanWeapons(t: ArmorTheme, left: TransformNode, right: TransformNode) {
  const mace = new Sculpt(left, t.set + "-shaman-focus");
  const shield = new Sculpt(right, t.set + "-tide-guard");
  grip(mace,t);
  mace.tube(t.dark, [[0,.136,0],[0,.246,0],[0,.361,0]], [.03,.036,.051]);
  mace.tube(t.trim, [[0,.208,0],[0,.251,0],[0,.266,0]], [.036,.053,.041], 10, 1);
  jewel(mace,t,[0,-.17,0],.047,.062);
  grip(shield,t);
  shield.tube(t.dark, [[0,0,0],[0,0,-.162]], [.035,.047]);
  switch (t.set) {
    case "molten": caldera(t,mace,shield); break;
    case "naxx": spiritMask(t,mace,shield); break;
    case "pvp": warDrum(t,mace,shield); break;
    case "waves": maelstrom(t,mace,shield); break;
  }
  mace.finish().rotation.z = .145;
  shield.finish().rotation.y = -.77;
}

function caldera(t: ArmorTheme, mace: Sculpt, shield: Sculpt) {
  // A vented, split basalt hammer. Cracks in the kite shield radiate
  // from its molten heart into the two jagged upper rims.
  mace.loft(t.plate, [[.29,.072,.062],[.358,.18,.114],[.49,.222,.121],[.554,.144,.082]], 8,.58);
  mace.loft(t.glow, [[.365,.197,.119],[.402,.221,.124],[.464,.232,.124]], 8,.58);
  mace.loft(t.dark, [[.389,.224,.128],[.43,.234,.13],[.459,.205,.117]], 8,.58);
  mace.loft(t.glow, [[.514,.116,.077],[.562,.089,.059],[.637,.01,.008,.042]], 8);
  for (const d of sides) {
    mace.loft(t.dark, [[.321,.051,.08,d*.13],[.409,.068,.134,d*.164],
      [.534,.053,.103,d*.154],[.602,.019,.082,d*.197]], 8,.58);
    for (const side of sides) {
      mace.tube(t.glow, [[d*.194,.568,side*.084],[d*.151,.478,side*.122],
        [d*.202,.432,side*.133],[d*.122,.351,side*.118]], [.006,.017,.011,.002], 7,1);
    }
  }
  for (const side of sides) jewel(mace,t,[0,.424,side*.113],.079,.092);

  shield.plate(t.trim, [[0,.238],[.291,.189],[.249,-.088],[0,-.399],[-.249,-.088],[-.291,.189]], -.145,.093);
  shield.plate(t.dark, [[0,.205],[.267,.157],[.228,-.074],[0,-.357],[-.228,-.074],[-.267,.157]], -.186,.086);
  for (const d of sides) {
    blade(shield,t,-.208,[[d*.07,.04,.05],[d*.213,.12,.096],[d*.328,.295,.001]], t.glow,t.plate,"");
    blade(shield,t,-.219,[[d*.035,.066,.037],[d*.104,.206,.069],[d*.126,.361,.001]]);
    shield.tube(t.glow,[[0,.054,-.24],[d*.176,.051,-.241],[d*.134,-.067,-.239],
      [d*.183,-.088,-.235],[d*.057,-.236,-.23]], [.023,.019,.012,.009,.001], 7,1);
  }
  blade(shield,t,-.247,[[0,-.321,.001],[0,-.09,.064],[0,0,.056],[0,.196,.001]], t.trim,t.plate);
  jewel(shield,t,[0,.041,-.26],.094,.12);
  shield.orb(t.light,[0,.048,-.332],[.038,.052,.016],undefined,8);
}

function spiritMask(t: ArmorTheme, mace: Sculpt, shield: Sculpt) {
  mace.loft(t.plate, [[.26,.05,.05],[.298,.091,.073],[.333,.063,.068]], 10);
  ring(mace,t.trim,[0,.466,0],.116,.022);
  jewel(mace,t,[0,.466,0],.076,.105);
  for (const d of sides) {
    mace.tube(t.trim, [[0,.283,0],[d*.158,.361,0],[d*.195,.507,0],[d*.137,.673,0]],
      [.036,.049,.03,.001], 10,3);
    mace.tube(t.glow, [[d*.103,.33,-.031],[d*.178,.452,-.03],[d*.166,.578,-.019]],
      [.008,.015,.001]);
    jewel(mace,t,[d*.155,.365,0],.044,.045);
    mace.tube(t.plate, [[d*.155,.356,0],[d*.184,.264,0],[d*.169,.195,0]], [.013,.028,.001]);
  }

  shield.orb(t.dark,[0,0,-.14],[.254,.316,.083]);
  shield.plate(t.plate,[[-.223,.188],[0,.289],[.223,.188],[.187,-.109],[0,-.339],[-.187,-.109]],-.206,.07);
  for (const d of sides) {
    shield.tube(t.trim, [[d*.167,.149,-.167],[d*.305,.192,-.168],[d*.342,.294,-.153],
      [d*.291,.395,-.153]], [.064,.049,.029,.001], 10,3);
    shield.tube(t.dark, [[d*.13,.097,-.22],[d*.218,.16,-.201]], [.092,.081]);
    shield.plate(t.dark, [[d*.012,.065],[d*.219,.15],[d*.177,-.025],[d*.049,-.068]],-.249,.052);
    shield.plate(t.glow, [[d*.031,.023],[d*.194,.098],[d*.137,.003],[d*.061,-.023]],-.28,.028);
    shield.tube(t.trim, [[d*.048,-.178,-.24],[d*.171,-.154,-.289],
      [d*.271,-.023,-.271]], [.051,.037,.001], 10,3);
    for (let i=0;i<3;i++) {
      shield.tube(t.glow, [[d*(.05+.037*i),-.058,-.249],[d*(.031+.038*i),-.119,-.248]], [.012,.003], 6,1);
    }
  }
  blade(shield,t,-.268,[[0,-.184,.001],[0,.047,.049],[0,.184,.073],[0,.317,.001]]);
  jewel(shield,t,[0,.133,-.291],.043,.061);
}

function warDrum(t: ArmorTheme, mace: Sculpt, shield: Sculpt) {
  // Lacing zigzags around the hollow drum, connecting both brass hoops.
  mace.loft(t.plate, [[.284,.072,.072],[.339,.137,.137],[.503,.139,.139],
    [.547,.091,.091],[.569,.044,.044]], 14);
  for (const y of [.336,.499]) mace.tube(t.trim,[[0,y-.018,0],[0,y+.018,0]],.146,14,1);
  const braid: Point[] = [];
  for (let i=0;i<=12;i++) {
    const a = i*turn/12;
    braid.push([.14*Math.sin(a), i%2 ? .486 : .347, .14*Math.cos(a)]);
  }
  mace.tube(t.trim,braid,.011,7,1);
  for (const d of sides) jewel(mace,t,[0,.42,d*.141],.056,.065);
  jewel(mace,t,[0,.567,0],.058,.061);

  shield.tube(t.plate, [[0,0,-.079],[0,0,-.217]], .28, 32,1);
  for (const z of [-.084,-.217]) ring(shield,t.trim,[0,0,z],.284,.021,24);
  const cords: Point[] = [];
  for (let i=0;i<=24;i++) {
    const a = i*turn/24;
    cords.push([.284*Math.sin(a), .284*Math.cos(a), i%2 ? -.098 : -.213]);
  }
  shield.tube(t.light,cords,.009,6,1);
  shield.orb(t.cloth,[0,0,-.209],[.265,.265,.035],undefined,28);
  ring(shield,t.glow,[0,0,-.236],.231,.009,20);
  for (let i=0;i<8;i++) {
    const a = i*turn/8, x = Math.sin(a), y = Math.cos(a);
    blade(shield,t,-.249, [[x*.029,y*.029,.017],[x*.122,y*.122,.044],
      [x*.219,y*.219,.001]],t.trim,t.plate,i%2 ? "" : t.glow);
    shield.orb(t.trim,[x*.263,y*.263,-.231],[.015,.015,.018],undefined,8);
  }
  jewel(shield,t,[0,0,-.258],.074,.095);
}

function maelstrom(t: ArmorTheme, mace: Sculpt, shield: Sculpt) {
  blade(mace,t,0,[[0,.27,.026],[0,.445,.038],[0,.579,.055],[0,.717,.001]],t.trim,t.glow,t.light);
  for (const d of sides) {
    blade(mace,t,0,[[0,.28,.018],[d*.135,.343,.053],[d*.188,.445,.043],
      [d*.167,.52,.039],[d*.194,.628,.001]]);
    mace.tube(t.glow,[[0,.396,0],[d*.107,.428,0],[d*.113,.527,0]], [.015,.027,.001]);
  }
  ring(mace,t.trim,[0,.391,0],.084,.014);
  jewel(mace,t,[0,.391,0],.065,.066);
  shield.orb(t.dark,[0,0,-.135],[.273,.273,.075]);
  ring(shield,t.trim,[0,0,-.153],.262,.022,22);
  for (let i=0;i<5;i++) {
    const a = i*turn/5;
    const spiral: Ridge[] = [[0,.052,.023],[.44,.144,.062],[.85,.223,.071],
      [1.32,.291,.049],[1.68,.316,.023],[1.94,.294,.001]];
    blade(shield,t,-.211,spiral.map(([angle,r,w])=>[r*Math.sin(a+angle),r*Math.cos(a+angle),w]),
      t.trim,t.plate,t.glow);
    const x = Math.sin(a+.3), y = Math.cos(a+.3);
    shield.orb(t.light,[x*.208,y*.208,-.193],[.024,.024,.024],undefined,8);
  }
  ring(shield,t.trim,[0,0,-.235],.102,.018);
  jewel(shield,t,[0,0,-.233],.091,.091);
  shield.orb(t.light,[-.021,.027,-.3],[.03,.024,.012],undefined,8);
}

export function scoutWeapons(t: ArmorTheme, left: TransformNode, right: TransformNode) {
  switch (t.kind) {
    case "hunter":
      huntingBow(t,right);
      huntingArrow(t,left);
      break;
    case "rogue":
      pairedBlade(t,left,-1);
      pairedBlade(t,right,1);
      break;
    case "shaman":
      shamanWeapons(t,left,right);
      break;
  }
}
