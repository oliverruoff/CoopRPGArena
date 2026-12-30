import { Matrix, TransformNode, Vector3 } from "@babylonjs/core";
import { bronze, dark, gold, pale, sides, steel } from "./hero-head";
import type { JumpFrame } from "./jump";
import { Sculpt, type Point } from "./sculpt";

const tack = "#46252a", hoof = "#201c29", mane = "#202033";
const blue = {
  coat: "#c5c6cf", nose: "#706675", legs: "#635c6b", hair: "#494764",
  silk: "#204cb0", edge: "#102354", enamel: "m#274986", gem: "g#53e4ff",
};
const red = {
  coat: "#a35032", nose: "#502d2b", legs: "#432634", hair: "#563341",
  silk: "#be2036", edge: "#570e26", enamel: "m#821c32", gem: "g#ff912a",
};
type Colors = typeof blue;

// One sculpt per moving part. The saddle, breastplate and embroidered caparison
// follow the same spine so the trim stays flush through the gallop.
function barrel(parent: TransformNode, c: Colors, short: boolean) {
  const s = new Sculpt(parent, "saddle");
  // Longitudinal sections from the point of the chest to the croup.
  const rows = [
    [-.95, .01, .01, .04], [-.91, .21, .22, .04], [-.78, .326, .352, .031],
    [-.59, .366, .425, .048], [-.38, .36, .409, .03], [-.08, .355, .387, .018],
    [.22, .342, .352, .043], [.45, .378, .378, .078], [.63, .397, .404, .068],
    [.80, .35, .368, .04], [.94, .236, .273, .033], [1.01, .012, .012, .09],
  ];
  s.surface(c.coat, rows.length, 20, (i, j) => {
    const [z, w, h, y] = rows[i], a = j * Math.PI / 10;
    return [w * Math.sin(a), y + h * Math.cos(a), z];
  });
  // Closed cloth sections drape over the rump, ending in two pointed panels.
  const cloth = [
    [-.14,.383,.442,-.13], [.08,.383,.44,-.19], [.27,.386,.455,-.307],
    [.51,.422,.501,-.45], [.76,.417,.499,-.341], [.89,.371,.435,-.211], [.982,.223,.341,-.09],
  ];
  const fold = (i: number, a: number, lift: number): Point => {
    const [z,w,h,hem] = cloth[i], drop = Math.abs(a) - Math.PI / 2;
    return [(w+lift)*Math.sin(Math.max(-Math.PI/2,Math.min(Math.PI/2,a))),
      drop > 0 ? hem * drop : (h+lift)*Math.cos(a), z];
  };
  s.surface(c.silk, cloth.length, 36, (i,j) => {
    const k = j < 18 ? j : 35-j;
    return fold(i, (k-8.5)*(Math.PI+2)/17, j < 18 ? 0 : -.028);
  });
  // The rear armour is particularly visible from the chase camera. Each
  // overlapping lame curls down from the centre ridge towards the flanks.
  for (const [front,back,w,h] of [[.155,.504,.426,.527],[.436,.779,.459,.555],[.685,.949,.427,.515]]) {
    const edge = (t: number, k: number, lift = 0): Point => {
      const a = (k-7)*.177;
      const rise = .042*(1-t);
      return [(w+lift-rise)*Math.sin(a),(h+lift-rise)*Math.cos(a),
        front+(back-front)*t-.064*Math.sin(a)**2+.049*Math.cos(4*a)*t];
    };
    s.surface(c.enamel,4,30,(i,j)=>edge(i/3,j<15 ? j : 29-j,j<15 ? 0 : -.079));
    for (const t of [.86,1]) {
      s.tube(t===1 ? gold : pale,Array.from({length:15},(_,k)=>edge(t,k,.003)),t===1 ? .018 : .009,8,1);
    }
    for (const k of [0,14]) s.tube(gold,[edge(0,k),edge(1,k)],.019);
  }
  for (const d of sides) {
    const p = (x: number,y: number,z: number): Point => [x*d,y,z];
    const seam = (offset: number) => cloth.map((_,i) => fold(i,d*(Math.PI/2+offset),.006));
    s.tube(c.edge,seam(.94),.034,8,1);
    s.tube(gold,seam(1),.015,8,1);
    s.tube(pale,seam(.78),.009,8,1);
    // A winged sun embroidered on the team colours.
    s.orb(gold, p(.43,-.083,.515), [.018,.094,.094]);
    s.orb(c.gem, p(.441,-.083,.515), [.014,.061,.061]);
    for (const f of sides) {
      s.tube(gold, [p(.438,-.07,.515), p(.439,-.03,.515+f*.102),p(.421,.057,.515+f*.181)], [.034,.031,.004]);
    }
    s.tube(gold,[p(.436,-.134,.515),p(.436,-.207,.515),p(.436,-.302,.515)],[.016,.031,.001]);
    s.tube(tack,[p(.1,.461,-.23),p(.347,.251,-.248),p(.37,-.068,-.253),p(.241,-.32,-.231),p(0,-.363,-.23)],.043);
    // Stirrup leathers and irons.
    const iron = (x: number,y: number) => p(x+(short ? .396 : .462),y+(short ? .187 : .014),short ? -.201 : -.264);
    s.tube(tack,[p(.171,.46,.02),p(.378,.369,-.102),iron(0,.204)],.026);
    s.tube(gold,[iron(0,.206),iron(.117,.109),iron(.116,0),iron(-.116,0),iron(-.115,.109),iron(0,.206)],.016,8,1);
    s.tube(dark,[p(.21,.334,-.72),p(.359,.179,-.681),p(.397,.066,-.561),p(.367,.011,-.37)], [.084,.098,.102,.018],12);
    s.tube(gold,[p(0,-.092,-.982),p(.248,.006,-.91),p(.392,.141,-.695),p(.331,.281,-.52)], [.046,.072,.054,.016],12);
    s.tube(c.enamel,[p(0,.026,-.99),p(.223,.092,-.922),p(.358,.203,-.734),p(.318,.31,-.54)], [.09,.087,.07,.009],12);
    s.tube(pale,[p(0,.116,-.993),p(.24,.172,-.917),p(.343,.274,-.728)], [.024,.018,.007]);
  }
  s.plate(gold,[[0,.184],[.142,.052],[0,-.222],[-.142,.052]],-1.046,.058);
  s.plate(c.gem,[[0,.104],[.08,.031],[0,-.123],[-.08,.031]],-1.08,.029);
  s.orb(tack,[0,.422,.02],[.325,.078,.344]);
  for (const d of sides) {
    s.orb("#69372b",[0,.48,d*.273],[.269,.107,.099]);
    s.tube(bronze,[[-.223,.488,d*.297],[0,.581,d*.297],[.223,.488,d*.297]],.016,8,4);
  }
  return s.finish();
}

function crest(parent: TransformNode, c: Colors) {
  const s = new Sculpt(parent, "crest");
  s.loft(c.coat, [
    [-.221,.243,.289], [.052,.317,.386], [.237,.29,.357,0,-.067],
    [.451,.218,.314,0,-.165], [.631,.164,.25,0,-.282],
    [.787,.132,.179,0,-.388], [.83,.071,.118,0,-.433],
  ],24);
  // Swept mane and segmented neck armour.
  for (let i=0;i<6;i++) {
    const z = -.461+i*.137, y = .816-i*.074;
    s.tube(i%2 ? mane : c.hair,[[0,y,z],[0,y+.021,z+.142],[0,y-.071,z+.283],[0,y-.216,z+.343]],
      [.09,.117,.088,.004],12);
  }
  for (const d of sides) {
    for (let i=0;i<3;i++) {
      const y = .624-.124*i, z = -.249+.125*i, x = d*(.142+i*.047);
      const curve: Point[] = [[0,y+.154,z+.104],[x,y+.046,z+.029],[x*1.1,y-.049,z-.118],[x*.87,y-.041,z-.236]];
      s.tube(i===1 ? c.enamel : steel,curve,[.043,.101,.063,.008],12);
      s.tube(gold,curve.map(([a,b,k]): Point=>[a,b-.058,k+.046]),[.018,.024,.016,.003]);
    }
  }
  const neck = s.finish();
  neck.position.set(0,.122,-.58);
  return neck;
}

function chamfron(parent: TransformNode, c: Colors) {
  const s = new Sculpt(parent, "bridle");
  s.loft(c.coat, [
    [-.491,.097,.083,0,-.426],[-.419,.149,.153,0,-.393],
    [-.278,.145,.165,0,-.303],[-.164,.164,.24,0,-.196],
    [-.072,.194,.267,0,-.127],[.075,.188,.214,0,-.103],
    [.171,.151,.167,0,-.067],[.205,.09,.11,0,-.062],
  ],24);
  s.orb(c.nose,[0,-.42,-.428],[.166,.126,.159],[-.59,0,0],20);
  s.orb(hoof,[0,-.488,-.417],[.133,.06,.139],[-.36,0,0]);
  s.orb(c.nose,[0,-.512,-.392],[.137,.072,.104],[-.42,0,0]);
  for (const d of sides) {
    const p = (x: number,y: number,z: number): Point => [x*d,y,z];
    s.loft(c.coat,[[.104,.056,.076,d*.103,-.063],[.242,.062,.054,d*.127,-.078],[.368,.008,.01,d*.158,-.104]],12);
    s.tube(c.nose,[p(.105,.171,-.125),p(.134,.234,-.113),p(.154,.329,-.116)],[.029,.03,.004]);
    s.orb(hoof,p(.091,-.406,-.544),[.038,.052,.014],[-.16,-d*.61,0],14);
    s.orb(hoof,p(.162,-.008,-.226),[.043,.051,.056],[.24,0,0],16);
    s.orb(c.gem,p(.18,.002,-.251),[.021,.021,.024],undefined,10);
    s.tube(tack,[p(.126,.161,-.029),p(.205,.033,-.124),p(.178,-.192,-.203),p(.157,-.405,-.327)],.021);
    s.tube(tack,[p(0,-.244,-.486),p(.132,-.286,-.442),p(.164,-.367,-.353),p(.06,-.464,-.274)],.025);
    s.orb(gold,p(.169,-.387,-.322),[.023,.054,.061]);
    s.orb(bronze,p(.207,.03,-.122),[.026,.061,.067]);
    s.orb(gold,p(.222,.03,-.122),[.023,.043,.043]);
    s.tube(gold,[p(.205,.034,-.112),p(.17,.067,-.259),p(.067,.029,-.355),p(.026,-.181,-.449)], [.026,.036,.023,.011]);
    s.tube(c.enamel,[p(.18,.082,-.108),p(.149,.141,-.207),p(.057,.122,-.28),p(0,.09,-.313)], [.051,.069,.083,.051]);
  }
  s.tube(steel,[[0,.186,-.208],[0,.081,-.315],[0,-.019,-.37],[0,-.223,-.48]],[.109,.108,.073,.014],12);
  s.orb(gold,[0,.111,-.364],[.063,.089,.03],[.56,0,0]);
  s.orb(c.gem,[0,.098,-.386],[.041,.062,.025],[.56,0,0]);
  // A fan of swept feathers rises through the crown between the ears.
  s.tube(gold,[[0,.165,-.175],[0,.265,-.145]],[.082,.054],12);
  for (let i=-1;i<=1;i++) {
    const h = Math.abs(i)*.068;
    s.tube(i ? c.edge : c.silk,[[0,.22,-.157],[i*.047,.367-h,-.094],
      [i*.064,.387-h,.087],[i*.052,.278-h,.273],[i*.035,.195-h,.439]],
      [.046,.071,.085,.057,.003],12,4);
  }
  const head = s.finish();
  head.position.set(0,.798,-.432);
  return head;
}

function plume(parent: TransformNode, c: Colors) {
  const s = new Sculpt(parent, "tail");
  for (let i=-2;i<=2;i++) {
    const x = .045*i, side = Math.abs(i);
    s.tube(i%2 ? c.hair : mane,[[0,0,0],[x,-.124,.203],[x,-.407,.28-side*.045],
      [x*1.5,-.759,.273-side*.033],[x*1.4,-1.207+side*.113,.437-side*.036]],
      [.058,.093,.119,.095,.006],12,4);
  }
  s.tube(gold, [[0,-.119,.177],[0,-.185,.198]],.182,16,1);
  s.tube(c.enamel, [[0,-.133,.181],[0,-.171,.194]],.189,16,1);
  const tail = s.finish();
  tail.position.set(0,.263,.842);
  return tail;
}

function reinsAtBit(head: TransformNode) {
  const s = new Sculpt(head,"reins");
  for (const d of sides) {
    s.tube(tack,[[d*.164,0,0],[d*.289,-.126,.31],[d*.33,-.146,.619],[d*.231,0,1.027]],.016,8,4);
  }
  const reins = s.finish();
  reins.position.set(0,-.387,-.322);
  return reins;
}

// The bit moves with the muzzle, the grip with the rider. Stretch the pair
// along local Z between those anchors without rebuilding any geometry.
const inverseHead = Matrix.Identity(), grip = Vector3.Zero();
export function holdReins(horse: TransformNode, hand: TransformNode) {
  const {head,reins}: WarhorseRig = horse.metadata;
  hand.computeWorldMatrix(true).getTranslationToRef(grip);
  head.computeWorldMatrix(true).invertToRef(inverseHead);
  Vector3.TransformCoordinatesToRef(grip,inverseHead,grip);
  grip.subtractInPlace(reins.position);
  reins.rotation.x = -Math.atan2(grip.y,grip.z);
  reins.scaling.z = Math.hypot(grip.y,grip.z);
}

function leg(parent: TransformNode, c: Colors, d: number, front: boolean) {
  const a = front ? .558 : .598, b = .445;
  const s = new Sculpt(parent,(front ? "fore" : "hind")+d);
  s.loft(c.coat,[
    [-a-.046,.063,.071],[-a+.049,.078,.092],[-.324,.102,.103,0,front ? .032 : -.041],
    [-.193,.134,.161,0,front ? .057 : -.091],[-.035,.151,.214],
    [.104,.142,.165,0,.027],[.232,.089,.096,0,.042],
  ],16);
  const upper = s.finish();
  const l = new Sculpt(upper,"cannon");
  l.loft(c.legs,[[-b,.056,.064],[-.353,.052,.059],[-.23,.046,.054],[-.092,.056,.062],[0,.078,.084]],12);
  l.orb(c.coat,[0,-.011,0],[.083,.104,.09],undefined,12);
  l.loft(c.enamel,[[-.308,.061,.066],[-.137,.079,.087],[-.087,.076,.085]],12);
  for (const [y,r] of [[-.31,.069],[-.11,.088]]) l.tube(gold,[[0,y,0],[0,y+.027,0]],r,12,1);
  const lower = l.finish();
  lower.position.y = -a;
  const f = new Sculpt(lower,"hoof");
  f.orb(c.legs,[0,.003,0],[.072,.086,.079],undefined,12);
  f.loft(c.coat,[[-.107,.087,.105,0,-.044],[-.063,.083,.092,0,-.036],[.022,.051,.056]],12);
  f.loft(hoof,[[-.162,.094,.129,0,-.051],[-.134,.097,.128,0,-.051],[-.067,.078,.09,0,-.047]],14,.84);
  f.loft(dark,[[-.168,.098,.129,0,-.051],[-.148,.098,.13,0,-.051]],14,.84);
  const foot = f.finish();
  foot.position.y = -b;
  return {upper, lower, foot, front, d, a, b};
}

type WarhorseRig = {
  spine: TransformNode;
  neck: TransformNode;
  head: TransformNode;
  tail: TransformNode;
  reins: TransformNode;
  legs: ReturnType<typeof leg>[];
};

export function createWarhorse(root: TransformNode, team?: string | null) {
  const horse = new TransformNode(root.name+"-warhorse",root.getScene());
  horse.parent = root;
  const colors = team==="red" ? red : blue;
  const spine = barrel(horse, colors, root.metadata.classId==="rogue"), neck = crest(spine, colors);
  const head = chamfron(neck, colors), tail = plume(spine, colors);
  const legs = sides.flatMap(d => [leg(horse,colors,d,true),leg(horse,colors,d,false)]);
  horse.metadata = { spine, neck, head, tail, legs, reins: reinsAtBit(head) } satisfies WarhorseRig;
  root.metadata.warhorse = horse;
  return horse;
}

const tau = 2*Math.PI;
const lead = .127, fore = .319;

// Each hoof lands once per gallop, with a longer gap before the next stride.
export function hoofBeat(phase: number) {
  const cycle = phase * 1.24 / tau % 1;
  return cycle < lead ? 0 : cycle < fore ? 1 : cycle < fore + lead ? 2 : 3;
}

// Each hoof sweeps back along the ground during stance, then folds and swings
// forward. Solve the knee or hock from that track, bending in opposite directions.
function stride({upper,lower,foot,front,d,a,b}: ReturnType<typeof leg>, cycle: number,
  run: number, tuck: number, y: number, pitch: number, slope: number, bank: number) {
  const z = front ? -.593 : .607;
  upper.position.set(d*.214,y-z*Math.sin(pitch)+(front ? 0 : .028),z*Math.cos(pitch));
  const beat = (cycle+1-(front ? fore : 0)-(d>0 ? lead : 0))%1;
  const swing = Math.max(0,beat-.212)/.788;
  const fold = Math.sin(Math.PI*swing)**2;
  const sweep = beat<.212 ? beat/.212-.5 : .5*Math.cos(Math.PI*swing)+.23*Math.sin(tau*swing);
  const reach = (front ? -.039 : .055)+.036*d*(1-run)+sweep*run+(front ? .223 : -.31)*tuck;
  const ground = upper.position.x*Math.tan(bank)-(upper.position.z+reach)*Math.tan(slope);
  const drop = upper.position.y-ground-.168-(front ? .427 : .33)*(fold*run+tuck);
  const cosine = (reach*reach+drop*drop-a*a-b*b)/(2*a*b);
  const flex = (front ? 1 : -1)*Math.acos(Math.max(-1,Math.min(1,cosine)));
  upper.rotation.x = Math.atan2(-reach,drop)+Math.atan2(b*Math.sin(flex),a+b*Math.cos(flex));
  lower.rotation.x = -flex;
  foot.rotation.x = slope-upper.rotation.x+flex-(front ? 1.18 : .74)*(fold*run+tuck);
  foot.rotation.z = bank;
}

export function poseWarhorse(horse: TransformNode, time: number, phase: number, move: number, jump?: JumpFrame) {
  const {spine,neck,head,tail,legs}: WarhorseRig = horse.metadata;
  const tuck = jump?.tuck ?? 0, run = move*(1-tuck);
  const angle = phase*1.24, cycle = angle/tau%1;
  const breath = Math.sin(time*1.91), idle = 1-move;
  const floor = horse.parent?.metadata.footingMesh?.rotation;
  const slope = Math.max(-.35,Math.min(.35,floor?.x ?? 0))*(1-tuck);
  const bank = Math.max(-.25,Math.min(.25,floor?.z ?? 0))*(1-tuck);
  const pitch = slope+.106*Math.cos(angle-.34)*run+.31*(jump?.pitch ?? 0);
  const bounce = .009*breath*idle-(.023+.074*Math.cos(angle-2.01))*run-.109*(jump?.compress ?? 0);
  spine.position.y = 1.161+bounce;
  spine.rotation.x = pitch;
  neck.rotation.x = .032*breath*idle+(.091*Math.sin(angle)-.128)*run-.104*tuck;
  neck.rotation.y = Math.sin(time*.96)*.059*idle;
  head.rotation.x = .048*Math.sin(time*1.91-.58)*idle-.077*Math.cos(angle)*run+.16*tuck;
  tail.rotation.x = -.52*move-.09*Math.sin(angle-.52)*run-.225*tuck;
  tail.rotation.z = .118*Math.sin(time*2.35)+.051*Math.sin(time*4.38);
  for (const part of legs) stride(part,cycle,run,tuck,spine.position.y,pitch,slope,bank);
  return spine.position.y+.625+.025*Math.sin(angle)*run;
}
