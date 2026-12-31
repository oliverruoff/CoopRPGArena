import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Row } from "./sculpt";

type Pixel = [number, number];
type Section = [along: number, left: number, right: number, depth: number];
const metal = "m#ffffff";

// Work in the supplied artwork's pixel coordinates. The grip is the origin,
// the head points along local +Y, and both faces share the original painting.
function weapon(hand: TransformNode, name: string, width: number, height: number, [gx, gy]: Pixel, scale: number) {
  const mesh = new Sculpt(hand, name);
  const profile = (rows: Section[], power = 1) => mesh.loft(metal,
    rows.map(([u, l, r, depth]): Row => [gx-u, (r-l)/2, depth, (l+r)/2-gy]), 16, power);
  const plate = (points: Pixel[], depth: number, bevel: number) =>
    mesh.plate(metal, points.map(([u,v]) => [v-gy, gx-u]), 0, depth, bevel);
  const finish = () => {
    const model = mesh.finish({
      url: `/art/${name}.png`,
      uv: (x, y) => [(gx-y)/width, 1-(gy+x)/height],
    });
    model.scaling.setAll(scale);
    return model;
  };
  return { mesh, profile, plate, finish };
}

export function sunShield(hand: TransformNode) {
  const grip = new Sculpt(hand, "shield-straps");
  for (const d of [-1, 1])
    grip.tube("#6c3921", [[0,0,0],[0,d*.12,0],[0,d*.16,-.18]], .026, 10, 2);
  grip.finish();
  const s = weapon(hand, "sun-shield", 1920, 1000, [924,548], .00104);
  s.plate([
    [375,376],[455,468],[483,550],[525,677],[621,764],[690,843],[806,806],
    [938,796],[962,753],[1270,826],[1498,745],[1550,722],[1578,696],[1543,616],
    [1526,620],[1426,465],[1230,437],[1062,393],[1103,308],[944,171],[923,107],
    [821,181],[836,192],[766,236],[740,270],[670,228],[582,307],[568,272],
    [480,355],[478,373],
  ], 72, 15);
  // The boss stands proud of the gold rim even in a side view.
  s.mesh.orb(metal, [-30,109,-35], [151,151,72], undefined, 24);
  s.mesh.orb("g#ffffff", [-30,109,-88], [91,91,36], undefined, 20);
  const shield = s.finish();
  shield.position.set(-.073, 0, -.197);
  shield.rotation.set(.025, .4, -.292);
}

export function warhammer(hand: TransformNode) {
  const h = weapon(hand, "warhammer", 1456, 1456, [1020,728], .00084);
  h.profile([
    [1310,725,731,4],[1260,627,830,99],[1190,685,773,46],[975,690,768,39],
    [560,679,779,50],[529,641,816,82],[493,666,790,60],
  ]);
  h.profile([
    [541,542,914,112],[505,508,950,136],[485,484,972,152],
    [231,484,972,152],[194,505,950,128],
  ], .19);
  h.profile([[201,640,816,89],[168,706,750,22],[145,726,730,2]], .65);
  h.finish().rotation.y = .63;
}

export function greataxe(hand: TransformNode) {
  const a = weapon(hand, "greataxe", 3840, 2160, [2570,910], .00046);
  a.profile([
    [3710,905,915,4],[3658,797,1020,112],[3594,805,1014,105],[3540,730,1098,182],
    [3499,730,1098,182],[3443,798,1035,111],[3396,755,1057,147],
    [3160,816,1012,98],[2630,832,989,78],[2100,837,988,75],[1533,813,1019,101],
    [1507,795,1042,122],[1411,814,1000,85],
  ]);
  // The socket widens into a hooked beard. The cutting lip narrows down to
  // the edge while the back of the blade stays thick enough for the spikes.
  a.profile([
    [1495,708,713,6],[1416,692,1094,87],[1380,666,1114,104],[1270,679,1060,116],
    [1096,692,1025,122],[877,710,1055,125],[730,707,1167,133],[542,684,1202,150],
    [395,640,1167,161],[318,693,1136,141],[267,673,1120,123],[209,726,1010,103],
    [182,756,801,28],
  ], .42);
  for (const [left, tip, right] of [
    [[396,635],[586,466],[523,683]], [[558,690],[693,540],[687,706]],
    [[740,706],[824,581],[862,708]], [[924,703],[965,598],[1027,702]],
    [[1084,695],[1103,588],[1201,692]], [[1236,687],[1244,539],[1351,675]],
  ] as Pixel[][]) a.plate([left, tip, right], 118, 52);
  a.profile([
    [1888,1390,1393,2],[1657,1312,1503,31],[1571,1266,1451,38],
    [1454,1192,1571,48],[1364,1277,1615,58],[1250,1338,1646,69],[1130,1369,1676,75],
    [1021,1371,1686,82],[905,1329,1695,92],[854,1252,1698,104],
    [828,1054,1698,111],[600,994,1694,117],[422,1010,1647,108],
    [409,1000,1555,100],[338,1030,1607,74],[273,1328,1580,46],[166,1533,1536,2],
  ], .53);
  a.finish();
}
