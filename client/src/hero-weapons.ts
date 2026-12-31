import { crescentStaff } from "./druid";
import { glaive } from "./rogue";
import { greataxe, sunShield, warhammer } from "./illustrated-weapons";
import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point, type Row } from "./sculpt";

// Fists are the local origins of every prop. Weapon lengths are measured from
// the grip, so the blade, fuller, guard and pommel share the same swing.
const gold = "m#e9ad4a";
const glint = "m#ffe6a1";
const bronze = "m#a75a30";
const steel = "m#7895b6";
const silver = "m#dcebf7";
const iron = "m#293349";
const wood = "#693730";
const pearl = "m#fff5d5";
const sides = [-1, 1];

function diamond(s: Sculpt, color: string, [x, y, z]: Point, w: number, h: number, depth: number) {
  s.plate(
    color,
    [
      [x, y + h],
      [x + w, y],
      [x, y - h],
      [x - w, y],
    ],
    z,
    depth,
    Math.min(w * 0.47, depth * 0.46),
  );
}

function band(s: Sculpt, color: string, y: number, radius: number, h: number) {
  s.loft(
    color,
    [
      [y - h, radius * 0.77, radius * 0.77],
      [y - h * 0.56, radius, radius],
      [y + h * 0.56, radius, radius],
      [y + h, radius * 0.77, radius * 0.77],
    ],
    12,
  );
}

function grip(s: Sculpt, color: string, trim = gold) {
  s.tube(
    color,
    [
      [0, -0.157, 0],
      [0, 0.16, 0],
    ],
    0.03,
    10,
    1,
  );
  for (const sign of sides) {
    band(s, trim, sign * 0.144, 0.046, 0.022);
    band(s, bronze, sign * 0.112, 0.035, 0.006);
  }
}

function bulwark(hand: TransformNode) {
  const s=new Sculpt(hand,"shield");
  const z=(x:number)=>-.224+.74*x*x;
  // Closed sections across the width keep the inner face and rolled lip visible in profile.
  const sheet=(color:string,low:number,high:number,depth:number,thickness:number)=>{
    const section=[[low,0],[low+.009,-.008],[high-.009,-.008],[high,0],[high,thickness],[low,thickness]];
    s.surface(color,25,section.length,(i,j)=>{
      const x=(i-12)*.032;
      return [x,section[j][0],z(x)+depth+section[j][1]];
    });
  };
  sheet("m#93939d",-.642,.638,0,.043);
  for(const d of sides){
    const y=d*.6;
    sheet("m#62616c",y-.035,y+.035,-.013,.071);
    sheet("m#beb7ac",y-.024,y+.024,-.021,.08);
    s.tube("m#b3aea9",[[d*.382,-.631,z(.382)+.018],[d*.382,.63,z(.382)+.018]],.026,10,1);
    for(let i=-2;i<=2;i++){
      const x=i*.155;
      s.orb("m#d1c9bc",[x,d*.513,z(x)-.012],[.023,.024,.022],undefined,10);
    }
    s.tube(wood,[[0,d*.17,-.168],[0,d*.131,0],[0,0,0]],.027,10,1);
  }
  for(const x of [-.261,0,.261])for(const y of [-.336,0,.336]){
    const p=(length:number):Point=>[x+x*1.35*length,y,z(x)-length];
    s.tube(iron,[p(.002),p(.025)],.076,8,1);
    s.tube("m#d1c9bb",[p(.02),p(.062),p(.216)],[.073,.063,.001],6,1);
  }
  const shield=s.finish();
  shield.rotation.set(.025,.43,-.045);
}
function longsword(hand: TransformNode) {
  const s=new Sculpt(hand,"sword");
  grip(s,"#352637",steel);
  s.orb(steel,[0,-.185,0],[.052,.063,.052]);
  for(const d of sides){
    const blade:[number,number][]=[[.014,.256],[.118,.203],[.123,.402],[.08,.966],[0,1.158],[.026,.941],[.05,.417]];
    s.plate(steel,blade.map(([x,y])=>[d*x,y]),0,.064);
    s.tube(silver,[[d*.121,.263,0],[d*.117,.404,0],[d*.079,.961,0],[0,1.159,0]],[.024,.022,.014,.001],8,1);
    s.tube("g#249aff",[[d*.038,.297,0],[d*.051,.415,0],[d*.025,.94,0],[0,1.135,0]],[.017,.009,.005,.001],6,1);
    s.tube(iron,[[0,.163,0],[d*.149,.218,0],[d*.222,.376,0]],[.052,.052,.002],10,3);
    s.tube(silver,[[d*.104,.179,0],[d*.142,.302,0],[d*.193,.451,0]],[.031,.037,.001],10,3);
    s.tube(steel,[[0,.2,0],[d*.123,.16,0],[d*.188,.087,0]],[.051,.037,.001]);
  }
  s.orb(iron,[0,.269,0],[.127,.124,.082]);
  for(const d of sides){
    s.orb("g#066cff",[0,.27,d*.072],[.091,.093,.042]);
    s.orb("g#62ecff",[0,.27,d*.095],[.057,.059,.028]);
  }
  const blade=s.finish();
  blade.rotation.set(-.18,Math.PI/2,0);
  const arcs=new Sculpt(blade,"lightning");
  for(const d of sides){
    arcs.tube("g#65ebff",[[0,0,d*.124],[d*.134,.058,d*.086],[d*.094,.118,d*.097],[d*.232,.195,d*.051],[d*.204,.262,0]],[.013,.009,.009,.005,.001],6,1);
    arcs.tube("g#277dff",[[0,.046,d*.106],[-d*.065,.239,d*.067],[d*.029,.212,d*.06],[-d*.045,.465,d*.046],[0,.62,0]],[.013,.008,.009,.006,.001],6,1);
  }
  const lightning=arcs.finish();
  lightning.position.y=.27;
  lightning.isPickable=false;
  const scene=hand.getScene();
  const animate=scene.onBeforeRenderObservable.add(()=>{
    const t=performance.now()*.001;
    lightning.scaling.y=.86+.13*Math.sin(29*t)+.06*Math.sin(51*t);
    lightning.rotation.y=.29*Math.sin(33*t)+Math.floor(t*7)*Math.PI;
  });
  lightning.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(animate));
}

function longbow(hand: TransformNode) {
  const s = new Sculpt(hand, "bow");
  grip(s, "#361a35");
  const amethyst = "m#74416c";
  for (const d of sides) {
    const limb: Point[] = [
      [0, 0.11 * d, 0],
      [0.024, 0.23 * d, 0],
      [0.007, 0.373 * d, 0],
      [-0.076, 0.534 * d, 0],
      [-0.137, 0.638 * d, 0],
      [-0.15, 0.709 * d, 0],
      [-0.126, 0.815 * d, 0],
    ];
    s.tube("#361a35", limb, [0.037, 0.048, 0.047, 0.034, 0.029, 0.019, 0.002], 10, 3);
    s.tube(
      amethyst,
      limb.slice(0, 5).map(([x, y]) => [x + 0.014, y, -0.008]),
      [0.024, 0.045, 0.04, 0.027, 0.005],
      10,
      3,
    );
    s.tube(
      "m#cab8ce",
      limb.map(([x, y]) => [x + 0.009, y, -0.046 * (1 - Math.max(0, Math.abs(y) - 0.38) * 1.94)]),
      [0.019, 0.016, 0.012, 0.008, 0.01, 0.009, 0.001],
      6,
      3,
    );
    s.tube(
      "m#cab8ce",
      [
        [0.013, d * 0.173, 0],
        [0.085, d * 0.26, 0],
        [0.102, d * 0.355, 0],
      ],
      [0.025, 0.024, 0.001],
    );
    s.tube(
      glint,
      [
        [-0.116, d * 0.586, 0],
        [-0.151, d * 0.65, 0],
        [-0.152, d * 0.71, 0],
        [-0.122, d * 0.819, 0],
      ],
      [0.029, 0.029, 0.021, 0.001],
    );
    diamond(s, glint, [0.025, 0.226 * d, -0.057], 0.042, 0.059, 0.022);
    diamond(s, "g#ed2462", [0.025, 0.226 * d, -0.075], 0.021, 0.034, 0.014);
  }
  const arc = s.finish();
  arc.rotation.set(0, Math.PI / 2, 0);
  const string = new Sculpt(arc, "bow-string");
  string.tube(
    "#ffe4a3",
    [
      [0, -0.68, 0],
      [-.086, 0, 0],
      [0, 0.68, 0],
    ],
    0.0048,
    6,
    1,
  );
  const cord = string.finish();
  cord.position.x = -.151;
}

function arrow(hand: TransformNode) {
  const s = new Sculpt(hand, "arrow");
  s.tube(
    wood,
    [
      [0, -0.41, 0],
      [0, 0.49, 0],
    ],
    0.013,
    8,
    1,
  );
  for (const d of sides) {
    s.plate(
      "#c9d6e0",
      [
        [0, -0.361],
        [d * 0.059, -0.411],
        [d * 0.051, -0.274],
        [0, -0.19],
      ],
      0,
      0.016,
      0.006,
    );
    s.tube(
      glint,
      [
        [0, -0.227, -0.009],
        [d * 0.049, -0.299, -0.009],
      ],
      0.006,
      6,
      1,
    );
    s.tube(
      silver,
      [
        [0, 0.478, 0],
        [d * 0.046, 0.459, 0],
        [d * 0.07, 0.438, 0],
      ],
      [0.018, 0.014, 0.002],
      6,
    );
  }
  band(s, gold, 0.428, 0.023, 0.024);
  s.loft(
    silver,
    [
      [0.454, 0.013, 0.012],
      [0.483, 0.052, 0.026],
      [0.618, 0.002, 0.002],
    ],
    8,
    1.71,
  );
  diamond(s, "m#228c69", [0, 0.5, -0.025], 0.016, 0.047, 0.012);
  s.finish().rotation.set(-0.15, 0.15, 0.41);
}

function tome(hand: TransformNode, sacred: boolean) {
  const s = new Sculpt(hand, sacred ? "book" : "spellbook");
  const cover = sacred ? "m#345984" : "m#293564";
  const gem = sacred ? "g#35e2df" : "g#4ecafe";
  const panel = (color: string, width: number, height: number, z: number, depth: number) => {
    const x = width * 0.5,
      y = height * 0.5;
    s.plate(
      color,
      [
        [-x, y - 0.025],
        [-x + 0.024, y],
        [x - 0.024, y],
        [x, y - 0.025],
        [x, -y + 0.025],
        [x - 0.024, -y],
        [-x + 0.024, -y],
        [-x, -y + 0.025],
      ],
      z,
      depth,
      Math.min(0.009, depth * 0.4),
    );
  };
  panel(cover, 0.32, 0.425, -0.082, 0.031);
  panel("#edce92", 0.293, 0.4, -0.131, 0.077);
  panel(cover, 0.32, 0.425, -0.182, 0.031);
  panel(gold, 0.27, 0.374, -0.199, 0.015);
  panel(sacred ? "#fff0cb" : "#404488", 0.248, 0.352, -0.209, 0.013);
  s.tube(
    cover,
    [
      [-0.148, -0.202, -0.132],
      [-0.148, 0.202, -0.132],
    ],
    0.061,
    10,
    1,
  );
  for (const d of sides) {
    for (const y of [0.109, 0.186])
      s.tube(
        gold,
        [
          [-0.148, d * y - 0.011, -0.132],
          [-0.148, d * y + 0.011, -0.132],
        ],
        0.065,
        10,
        1,
      );
    for (const a of sides)
      s.plate(
        glint,
        [
          [a * 0.157, d * 0.186],
          [a * 0.128, d * 0.211],
          [a * 0.055, d * 0.211],
          [a * 0.157, d * 0.113],
        ],
        -0.207,
        0.026,
        0.008,
      );
  }
  if (sacred) {
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4;
      s.tube(
        gold,
        [
          [0.048 * Math.sin(t), 0.048 * Math.cos(t), -0.223],
          [0.1 * Math.sin(t), 0.14 * Math.cos(t), -0.223],
        ],
        [0.017, 0.001],
        6,
        1,
      );
    }
    s.orb(bronze, [0, 0, -0.224], [0.062, 0.062, 0.015], undefined, 12);
    s.orb(gem, [0, 0, -0.239], [0.042, 0.042, 0.016], undefined, 12);
  } else {
    diamond(s, gold, [0, 0, -0.22], 0.106, 0.151, 0.02);
    diamond(s, "#261b4b", [0, 0, -0.232], 0.077, 0.123, 0.016);
    diamond(s, gem, [0, 0, -0.244], 0.043, 0.089, 0.02);
    for (const d of sides) diamond(s, glint, [d * 0.092, 0, -0.248], 0.017, 0.025, 0.009);
  }
  s.tube(
    sacred ? "#1a7d8f" : "#3178b7",
    [
      [0.061, -0.19, -0.135],
      [0.065, -0.25, -0.159],
      [0.042, -0.303, -0.163],
    ],
    [0.021, 0.016, 0.005],
    8,
  );
  const book = s.finish();
  book.position.y = 0.044;
  book.rotation.set(0.16, 0.29, 0.145);
}

function censer(hand: TransformNode) {
  const s = new Sculpt(hand, "censer");
  const light = "g#ffcd55";
  // A suspended brass vessel with an openwork cage around the light.
  const row: Row[] = [
    [-0.597, 0.004, 0.004],
    [-0.533, 0.049, 0.049],
    [-0.503, 0.043, 0.043],
    [-0.448, 0.114, 0.114],
    [-0.408, 0.125, 0.125],
    [-0.374, 0.107, 0.107],
  ];
  s.loft(gold, row, 18);
  band(s, bronze, -0.445, 0.121, 0.011);
  band(s, glint, -0.39, 0.128, 0.018);
  s.orb(light, [0, -0.35, 0], [0.105, 0.121, 0.105], undefined, 14);
  s.loft(
    gold,
    [
      [-0.3, 0.121, 0.121],
      [-0.272, 0.107, 0.107],
      [-0.248, 0.059, 0.059],
      [-0.185, 0.006, 0.006],
    ],
    16,
  );
  band(s, glint, -0.3, 0.129, 0.014);
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    const radial = (r: number, y: number): Point => [r * Math.cos(t), y, r * Math.sin(t)];
    s.tube(gold, [radial(0.108, -0.391), radial(0.122, -0.34), radial(0.112, -0.294)], 0.011, 6);
    if (i % 2 === 0) {
      s.tube(gold, [radial(0.115, -0.302), radial(0.028, -0.078), [0, 0, 0]], 0.007, 6, 1);
      s.orb(glint, radial(0.085, -0.224), [0.014, 0.016, 0.014], undefined, 8);
    }
  }
  band(s, gold, -0.074, 0.042, 0.028);
  s.tube(
    bronze,
    [
      [0, -0.064, 0],
      [0, 0.145, 0],
    ],
    0.018,
    8,
    1,
  );
  diamond(s, gold, [0, 0.143, 0], 0.062, 0.086, 0.055);
  diamond(s, light, [0, 0.143, -0.025], 0.035, 0.059, 0.037);
  s.finish().rotation.x = 0.075;
}

function astrolabe(hand: TransformNode) {
  const s = new Sculpt(hand, "staff");
  s.loft(
    "#39295a",
    [
      [-0.724, 0.012, 0.012],
      [-0.653, 0.034, 0.034],
      [-0.231, 0.025, 0.025],
      [0.077, 0.031, 0.031],
      [0.494, 0.036, 0.036],
      [0.62, 0.052, 0.052],
      [0.687, 0.025, 0.025],
    ],
    14,
  );
  for (const [y, r] of [
    [-0.67, 0.042],
    [-0.623, 0.035],
    [-0.14, 0.043],
    [0.132, 0.043],
    [0.478, 0.041],
    [0.525, 0.052],
    [0.624, 0.078],
  ])
    band(s, gold, y, r, 0.018);
  for (const d of sides) {
    const path: Point[] = [
      [0, -0.62, 0],
      [d * 0.023, -0.418, -0.018],
      [0, -0.153, d * 0.029],
    ];
    s.tube(gold, path, [0.008, 0.009, 0.006], 6, 4);
    s.tube(
      gold,
      [
        [0, 0.525, 0],
        [0.062 * d, 0.692, 0],
        [d * 0.166, 0.863, 0],
        [d * 0.147, 1.008, 0],
        [d * 0.088, 1.118, 0],
      ],
      [0.027, 0.042, 0.032, 0.016, 0.001],
      10,
      3,
    );
    s.tube(
      silver,
      [
        [0.024 * d, 0.616, 0],
        [0.117 * d, 0.709, 0],
        [0.216 * d, 0.807, 0],
        [d * 0.23, 0.947, 0],
      ],
      [0.025, 0.036, 0.026, 0.001],
      10,
      3,
    );
    diamond(s, glint, [0.166 * d, 0.858, -0.031], 0.031, 0.057, 0.024);
    diamond(s, "g#6df2ff", [0.166 * d, 0.858, -0.048], 0.016, 0.031, 0.016);
  }
  diamond(s, glint, [0, 0.673, -0.036], 0.062, 0.124, 0.043);
  diamond(s, "m#2663ad", [0, 0.673, -0.065], 0.039, 0.084, 0.025);
  const staff = s.finish();
  staff.rotation.set(-0.047, -0.18, -0.147);
  const gem = new Sculpt(staff, "staff-gem");
  gem.loft(
    "m#bd3dcc",
    [
      [0.745, 0.001, 0.001],
      [0.877, 0.098, 0.098],
      [0.933, 0.086, 0.086],
      [1.079, 0.001, 0.001],
    ],
    7,
    1.38,
  );
  diamond(gem, "g#ff74fb", [0, 0.9, -0.08], 0.043, 0.105, 0.05);
  diamond(gem, "g#e1ffff", [0, 0.91, -0.107], 0.012, 0.059, 0.014);
  for (const d of sides) diamond(gem, "g#65dcff", [d * 0.09, 1.063, -0.018], 0.015, 0.035, 0.021);
  gem.finish();
}

function bloom(hand: TransformNode) {
  const s = new Sculpt(hand, "bloom");
  for (let i = 0; i < 5; i++) {
    const a = (2 * i * Math.PI) / 5;
    const at = (d: number, y: number): Point => [d * Math.cos(a), y, d * Math.sin(a)];
    s.tube(
      i % 2 ? "#82b426" : "#327a37",
      [at(0.026, 0.054), at(0.106, 0.133), at(0.147, 0.22)],
      [0.012, 0.046, 0.002],
      8,
      3,
    );
    s.tube(glint, [at(0.068, 0.063), at(0.143, 0.114), at(0.163, 0.19)], [0.006, 0.012, 0.001]);
  }
  s.orb("g#79ec74", [0, 0.245, 0], [0.09, 0.098, 0.09]);
  s.orb("g#f7ffb1", [-0.019, 0.271, -0.061], [0.046, 0.048, 0.03], undefined, 10);
  for (const [x, y] of [
    [-0.092, 0.4],
    [0.093, 0.361],
    [0.074, 0.47],
  ])
    diamond(s, "g#ffeb6d", [x, y, 0], 0.014, 0.033, 0.018);
  s.finish();
}

function stormIdol(hand:TransformNode){
  const s=new Sculpt(hand,"shaman-focus");
  grip(s,iron,steel);
  const x=0,y=.378;
  s.tube(steel,[[0,.121,0],[0,y,0]],.03);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const point=(u:number,v:number):[number,number]=>[x+Math.sin(a)*v+Math.cos(a)*u,y+Math.cos(a)*v-Math.sin(a)*u];
    s.plate(silver,[point(-.094,.068),point(0,.274),point(.094,.068)],0,.044);
    s.plate("m#293d88",[point(-.073,.055),point(0,.232),point(.073,.055)],0,.054);
    s.plate("g#377cff",[point(-.053,.052),point(0,.164),point(.053,.052)],0,.061);
  }
  s.orb("m#3151b5",[0,y,0],[.117,.117,.091]);
  for(const d of sides){
    diamond(s,"g#327aff",[0,y,.077*d],.089,.12,.064);
    diamond(s,"g#52dfff",[0,y,.111*d],.056,.08,.033);
  }
  s.finish().rotation.z=-.12;
}

function tideGuard(hand:TransformNode){
  const s=new Sculpt(hand,"tide-guard");
  grip(s,iron);
  s.tube(iron,[[0,0,0],[0,0,-.139]],.045);
  s.orb(silver,[0,0,-.125],[.294,.317,.083],undefined,24);
  s.orb("m#273165",[0,0,-.166],[.26,.283,.081],undefined,24);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const p=(u:number,v:number):[number,number]=>[Math.sin(a)*v+Math.cos(a)*u,Math.cos(a)*v-Math.sin(a)*u];
    s.plate(steel,[p(-.066,.13),p(0,i%2?.28:.346),p(.066,.13)],-.203,.039);
    s.orb(silver,[.198*Math.sin(a),.198*Math.cos(a),-.226],[.018,.018,.014]);
  }
  s.orb(silver,[0,0,-.235],[.143,.147,.05]);
  diamond(s,"g#22baff",[0,0,-.285],.089,.122,.056);
  s.finish().rotation.y=-.77;
}

// A broken sun held between two basalt anvils. The two sides of the
// casting are finished alike so it reads in the lobby and from overhead.
function sunforgeHammer(hand: TransformNode) {
  const s = new Sculpt(hand, "mace-head");
  const basalt = "m#302435", copper = "m#c66530", lava = "g#ff5213", sun = "g#fff184";
  const height = .677;
  s.loft(basalt, [[-.48,.033,.033],[-.377,.046,.046],[.19,.039,.039],[.38,.053,.053],[.58,.075,.075]], 10);
  for (let i = 0; i < 10; i++) band(s, "#7b3126", i*.047-.31, .048, .026);
  for (const y of [-.4,-.352,-.15,.151,.32,.38,.438]) band(s, gold, y, y > .3 ? .076 : .054, .021);
  band(s, lava, .41, .067, .016);
  s.orb(copper,[0,-.45,0],[.075,.072,.075],undefined,10);
  s.orb(sun,[0,-.49,0],[.053,.048,.053],undefined,8);
  s.loft(copper, [[.44,.058,.055],[.49,.136,.083],[.565,.174,.123],[.68,.105,.127]], 8);
  s.orb(basalt, [0,height,0], [.23,.223,.171],undefined,14);
  for (const d of sides) {
    const p = (x: number): Point => [x * d, height, 0];
    s.tube(basalt, [p(.088),p(.18),p(.32),p(.421),p(.45)], [.155,.178,.207,.226,.183], 8, 1);
    s.tube(copper, [p(.166),p(.186),p(.24)], [.201,.214,.205], 8, 1);
    s.tube(glint, [p(.182),p(.198)], .218, 8, 1);
    s.tube(lava, [p(.254),p(.287)], [.201,.208], 8, 1);
    s.tube(gold, [p(.33),p(.36),p(.39)], [.219,.238,.225], 8, 1);
    s.tube(copper,[p(.445),p(.46)], [.181,.136],8,1);
    s.tube(lava, [p(.462),p(.467)], .111, 8, 1);
    s.tube(basalt,[p(.469),p(.476)], [.086,.067], 8, 1);
    // Swept gold ribs and a pair of white-hot inlaid crescents.
    for (const side of sides) {
      const curve: Point[] = [[.36,.18,.1],[.26,.205,.09],[.15,.185,.092],[.02,.244,.065]]
        .map(([x,y,z]) => [x*d, height+y*side, z*side]);
      s.tube(gold,curve,[.023,.043,.039,.012],7);
      const arc: Point[] = Array.from({length:13}, (_,j) => {
        const a = .16 + j * (Math.PI - .32)/12;
        return [Math.sin(a)*.14*d, height+Math.cos(a)*.14, side*.161];
      });
      s.tube(copper,arc,.032,8,1);
      s.tube(sun,arc.map(([x,y,z]) => [x,y,z+side*.028]), .008,6,1);
    }
    diamond(s, gold, [0,height+.197,.102*d], .058,.085,.044);
    diamond(s, lava, [0,height+.199,.125*d], .029,.051,.021);
  }
  const head = s.finish();
  head.rotation.y = Math.PI / 2;
  const core = new Sculpt(head,"sunforge-core");
  for (const d of sides) {
    core.orb(lava,[0,0,d*.166],[.119,.119,.047],undefined,12);
    diamond(core, "g#ffb223", [0,0,d*.21],.093,.102,.018);
    diamond(core, sun, [0,0,d*.222],.046,.078,.018);
  }
  const fire = core.finish();
  fire.position.y = height;
  const frames = head.getScene().onBeforeRenderObservable;
  const pulse = frames.add(() => {
    const t = performance.now() * .003;
    fire.scaling.x = fire.scaling.y = .95 + .075 * Math.sin(t);
    fire.rotation.z = t * .35;
  });
  head.onDisposeObservable.addOnce(() => frames.remove(pulse));
}

import { runeBlade, demonFocus } from "./dark-heroes";
export function equip(classId: string, left: TransformNode, right: TransformNode, tank: boolean): void {
  switch (classId) {
    case "deathknight":
      runeBlade(right);
      break;
    case "warlock":
      demonFocus(right);
      tome(left,false);
      break;
    case "warrior":
      if (tank) {
        bulwark(left);
        longsword(right);
      } else greataxe(right);
      break;
    case "hunter":
      arrow(left);
      longbow(right);
      break;
    case "priest":
      tome(left, true);
      censer(right);
      break;
    case "mage":
      tome(left, false);
      astrolabe(right);
      break;
    case "rogue":
      glaive(left, -1);
      glaive(right, 1);
      break;
    case "druid":
      bloom(left);
      crescentStaff(right);
      break;
    case "shaman":
      stormIdol(left);
      tideGuard(right);
      break;
    case "paladin":
      if (tank) {
        sunShield(left);
        warhammer(right);
      } else sunforgeHammer(right);
      break;
  }
}
