import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

type XY = [number, number];
const sides = [-1, 1];
const brass = "m#b3692e", gold = "m#f7b13e", light = "m#ffe6a1";
const ivory = "m#fff1d2", wine = "m#9d1c2a", enamel = "m#332436";
const iron = "m#3a343d", steel = "m#7c8aa0", edge = "m#e0f5ff";

function collar(s: Sculpt, color: string, y: number, radius: number, height: number) {
  s.loft(color, [
    [y-height, radius*.77, radius*.77], [y-height*.59, radius, radius],
    [y+height*.59, radius, radius], [y+height, radius*.77, radius*.77],
  ], 12);
}

// Both pieces of the paladin set carry a four-point star in a raised setting.
function star(s: Sculpt, y: number, z: number, size: number) {
  const at = (out: number) => z + Math.sign(z)*out*size;
  const ray = (radius: number, color: string, out: number) => {
    const r = size*radius;
    s.plate(color, Array.from({length: 8}, (_, i): XY => {
      const a = i * Math.PI / 4, reach = r * (i % 2 ? .42 : 1);
      return [Math.sin(a)*reach, y+1.24*Math.cos(a)*reach];
    }), at(out), .2*size);
  };
  s.orb(brass, [0,y,z], [size,size,.28*size], undefined, 20);
  s.orb(gold, [0,y,at(.12)], [.91*size,.91*size,.26*size], undefined, 20);
  s.orb(enamel, [0,y,at(.26)], [.76*size,.76*size,.17*size]);
  ray(1, light, .43);
  ray(.78, "g#ffc437", .57);
  s.orb("g#fffac9", [0,y,at(.68)], [.33*size,.39*size,.2*size]);
}

export function sunShield(hand: TransformNode) {
  const s = new Sculpt(hand, "sun-shield");
  const kite: XY[] = [
    [0,.55], [.13,.45], [.36,.44], [.39,.23], [.32,-.15], [.22,-.37],
    [0,-.624], [-.22,-.37], [-.32,-.15], [-.39,.23], [-.36,.44], [-.13,.45],
  ];
  const panel = (color: string, factor: number, z: number, depth: number) =>
    s.plate(color, kite.map(([x,y]) => [x*factor,y*factor]), z, depth, .015);
  panel(brass, 1, -.185, .091);
  panel(gold, .99, -.211, .061);
  panel(enamel, .89, -.239, .038);
  panel("#52212c", .86, -.141, .019);
  // Two leather straps, their rivets and the shoulders of the shield are
  // visible from behind, where the co-op camera spends most of its time.
  for (const d of sides) {
    s.tube("#6e3c2a", [[0,0,0], [0,d*.12,0], [0,d*.18,-.143]], .031, 10);
    s.tube(brass, [[d*.24,.34,-.142],[d*.14,.12,-.134],[d*.06,-.34,-.14]], .024);
    for (const y of [-.23, .12, .32])
      s.orb(light, [d*(y < 0 ? .25 : .334), y, -.245], [.017,.017,.013], undefined, 10);
    // Overlapping quills flare upwards around the central sun.
    for (let i=0; i<3; i++) {
      const x = .274 + .044*i, y = -.13 + .15*i;
      const quill: XY[] = [
        [d*.058,y+.025], [d*x,y+.135], [d*(x+.062),y+.219],
        [d*x,y+.026], [d*.108,y-.066],
      ];
      s.plate(brass, quill, -.265-i*.013, .04);
      s.plate(ivory, quill.map(([u,v]) => [u*.9, v+.012]), -.286-i*.013, .023);
    }
    s.tube(gold, [[0,-.538,-.26],[d*.169,-.272,-.26],[d*.189,-.151,-.26]],
      [.017,.032,.006], 8);
  }
  s.plate(wine, [[0,.468],[.12,.24],[.084,-.254],[0,-.466],[-.084,-.254],[-.12,.24]], -.265, .032);
  s.plate(gold, [[0,.524],[.06,.32],[0,-.408],[-.06,.32]], -.302, .033);
  star(s, .093, -.324, .148);
  const shield = s.finish();
  shield.position.x = -.03;
  shield.rotation.set(.03, .44, -.045);
}

export function warhammer(hand: TransformNode) {
  const s = new Sculpt(hand, "warhammer");
  s.tube("#702024", [[0,-.191,0],[0,.46,0]], .037, 12, 1);
  for (let i=0; i<7; i++) collar(s, "#3b222b", -.117+i*.05, .039, .01);
  for (const y of [-.169,.216,.281]) collar(s, gold, y, .055, .022);
  s.orb(brass,[0,-.211,0],[.064,.061,.064]);
  s.orb("g#ffd15e",[0,-.249,0],[.038,.036,.038]);
  s.loft(gold, [[.269,.032,.032],[.304,.05,.05],[.405,.098,.076]], 8);
  // Two squared striking faces with stepped cornices, like a small citadel.
  const head = .525;
  s.plate(enamel, [[-.218,.39],[.218,.39],[.218,.661],[-.218,.661]], 0,.224,.022);
  for (const d of sides) {
    const block: XY[] = [[.115,.363],[.209,.347],[.261,.386],[.261,.664],[.209,.703],[.115,.687]];
    s.plate(ivory, block.map(([x,y]) => [d*x,y]), 0,.267,.026);
    s.plate(gold, block.map(([x,y]) => [d*(x-.033),y]), 0,.247,.02);
    for (const side of sides) {
      const z = .138*side;
      s.tube(brass, [[d*.185,.373,z],[d*.185,.677,z]], .023, 8, 1);
      s.tube(light, [[d*.185,.387,z],[d*.185,.663,z]], .014, 8, 1);
      for (const y of [.432,.618])
        s.orb(wine,[.186*d,y,z*1.1],[.019,.024,.014],undefined,8);
    }
    star(s, head, d*.117, .113);
  }
  collar(s, gold, .677, .063, .033);
  s.finish().rotation.y = .58;
}

// Sections through the axe cheek run from the socket to the sharpened lip.
// The cheek flares at the toe and heel, leaving the edge thin from all views.
function axeBlade(s: Sculpt) {
  const rows = [
    // height, inside edge, outside edge, half thickness
    [.221,.216,.217,.001], [.336,.244,.348,.022], [.451,.249,.431,.039],
    [.534,.203,.475,.052], [.603,.104,.501,.061], [.682,.041,.508,.077],
    [.793,.042,.502,.087], [.895,.084,.469,.074], [.948,.176,.436,.058],
    [1.01,.213,.385,.045], [1.104,.227,.294,.022], [1.162,.194,.195,.001],
  ];
  // Each strip is a closed wedge with its own bevel and metal finish.
  const strip = (color: string, from: number, to: number, thick: number, thin: number) => {
    const shape = [[from,-thick],[to,-thin],[to,thin],[from,thick]];
    s.surface(color, rows.length, shape.length, (i,j) => {
      const [y, a, b, depth] = rows[i], [t,z] = shape[j];
      return [a + (b-a)*t, y, depth*z];
    });
  };
  strip(iron, 0,.56,.58,1);
  strip(steel,.56,.79,1,.75);
  strip(edge,.79,1,.75,.014);
  for (const d of sides) {
    const line = rows.slice(1,-1).map(([y,a,b,z]): Point => [a+(b-a)*.49, y, d*z*.975]);
    s.tube("g#ff751b", line, [.002,.006,.009,.012,.014,.014,.011,.007,.004,.002], 7, 1);
  }
}

export function greataxe(hand: TransformNode) {
  const s = new Sculpt(hand, "greataxe");
  const copper = "m#aa5832", fire = "g#ff6a0d";
  s.loft(iron, [[-.475,.026,.026],[-.413,.054,.054],[.348,.041,.041],[.678,.073,.073],[.959,.047,.047]], 12);
  for (let i=0; i<12; i++) collar(s, "#713728", i*.056-.363, .051, .022);
  for (const y of [-.408,-.383,.312,.532,.594,.916]) collar(s, copper, y, .076, .023);
  collar(s, fire, .566, .067, .009);
  s.loft(steel, [[-.544,.002,.002],[-.443,.066,.066],[-.427,.053,.053]], 8);
  axeBlade(s);
  // A forked war pick balances the blade. A hot iron pin locks the two
  // prongs into the socket and echoes the warrior's breastplate.
  for (const d of sides) {
    const path: Point[] = [[-.014,.757,0],[-.113,.757+d*.047,0],[-.207,.757+d*.09,0],[-.314,.757+d*.175,0]];
    s.tube(iron, path, [.123,.095,.064,.002], 8);
    s.tube(steel, path.slice(1), [.084,.071,.003], 8);
    s.tube(copper, [path[1],[-.16,.757+d*.069,0]], [.103,.09], 8, 1);
    s.orb(iron, [.035,.757,d*.063],[.163,.188,.064],undefined,12);
    const pin = (color: string, z: number, r: number) =>
      s.tube(color, [[.035,.757,d*(z-.034)],[.035,.757,d*z]], r, 8, 1);
    pin(copper,.136,.131);
    pin(iron,.155,.106);
    pin(fire,.164,.081);
    pin("g#ffcf52",.169,.048);
  }
  s.finish();
}
