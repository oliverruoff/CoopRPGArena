import type { Forge, V } from "./molten-forge";

// The lower coils use the root and tail joints, the breastplate rides on the
// chest, and the wrist pivots at the grasp of each weapon.
type Heraldry = {
  office: "oracle" | "pyre" | "seer" | "marshal" | "regent" | "warden" | "blade" | "priest" | "lotus" | "reaver";
  hide: string; scale: string; plate: string; edge: string; inlay: string; light: string;
  boss: boolean;
};

const houses: Record<string, Heraldry> = {
  mc_12118: {office: "oracle", boss: true, hide: "#55437a", scale: "#a18cc1", plate: "#282237", edge: "#c69769", inlay: "#642774", light: "!#ff72e9"},
  mc_12259: {office: "pyre", boss: true, hide: "#ae3933", scale: "#ef925c", plate: "#451b2b", edge: "#f49b4e", inlay: "#9e3211", light: "!#ff6c11"},
  mc_12264: {office: "seer", boss: true, hide: "#23517e", scale: "#57c1c4", plate: "#212957", edge: "#b1d5e0", inlay: "#3d53b1", light: "!#51f4ff"},
  mc_12098: {office: "marshal", boss: true, hide: "#9a3420", scale: "#f38750", plate: "#563028", edge: "#f9c95b", inlay: "#941735", light: "!#ffda58"},
  mc_12018: {office: "regent", boss: true, hide: "#473443", scale: "#ad745a", plate: "#251e31", edge: "#edb856", inlay: "#9a1532", light: "!#ff4521"},
  mc_12119: {office: "warden", boss: false, hide: "#4b5a81", scale: "#8e97b5", plate: "#283348", edge: "#d7a262", inlay: "#365a91", light: "!#94c6ff"},
  mc_11661: {office: "blade", boss: false, hide: "#a4492c", scale: "#eda154", plate: "#472336", edge: "#c98659", inlay: "#b83721", light: "!#ff9927"},
  mc_11662: {office: "priest", boss: false, hide: "#8c4343", scale: "#e49f75", plate: "#733726", edge: "#ffcb81", inlay: "#bb5b31", light: "!#ffde68"},
  mc_11663: {office: "lotus", boss: false, hide: "#356763", scale: "#85c7a6", plate: "#224645", edge: "#e5bd72", inlay: "#217563", light: "!#70ffb3"},
  mc_11664: {office: "reaver", boss: false, hide: "#773447", scale: "#c37760", plate: "#3a2637", edge: "#da8855", inlay: "#762537", light: "!#ff5034"},
};

const soot = "#1b1424", black = "#100d19", bronze = "#7a442e", ivory = "#ffdab2";
const sides = [-1, 1];
type XY = [number, number];

// A ridged metal plate with a bevel, extruded along Z. Also used for the
// smaller shards of enamel set into the armour, and axe and sword edges.
function relief(f: Forge, joint: number, face: string, trim: string, z: number, depth: number, path: XY[]) {
  const x = path.reduce((s,p) => s + p[0], 0) / path.length;
  const y = path.reduce((s,p) => s + p[1], 0) / path.length;
  const tip: V = [x, y, z - depth];
  const back: V = [x, y, z + depth * .78];
  const front = ([u,v]: XY): V => [x * .16 + .84 * u, y * .16 + .84 * v, z - .48 * depth];
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i+1) % path.length];
    const p: V = [a[0], a[1], z], q: V = [b[0], b[1], z];
    f.tri(joint, face, front(a), tip, front(b));
    f.quad(joint, trim, p, front(a), front(b), q);
    f.tri(joint, face, p, back, q);
  }
}

function jewel(f: Forge, b: number, h: Heraldry, x: number, y: number, z: number, w: number, r: number) {
  relief(f, b, h.light, h.edge, z, .62 * w, [[x-w,y],[x,y+r],[x+w,y],[x,y-r]]);
  f.tri(b, "!#fff6c1", [x,y+r*.62,z-.49*w], [x-.38*w,y,z-.56*w], [x+.07*w,y-.1*r,z-.66*w]);
}

function coils(f: Forge, h: Heraldry) {
  // The tail sweeps back around the hips and turns sharply up at the tip.
  const path: V[] = [[0,.443,0],[-.016,.356,-.047],[.011,.252,-.117],[.003,.17,-.135],
    [-.083,.112,-.083],[-.146,.092,.032],[-.116,.081,.152],[-.02,.079,.218],[.054,.075,.224]];
  f.pipe(0,h.hide,path,[.113,.105,.112,.116,.108,.095,.082,.075,.066],h.boss ? 15 : 10);
  f.pipe(8,h.hide,[[-.016,.078,.22],[.1,.07,.217],[.212,.065,.148],[.266,.057,.044],[.247,.05,-.067],
    [.19,.055,-.132],[.16,.093,-.159],[.177,.16,-.167]],[.071,.068,.063,.052,.044,.035,.026,.004],10);
  f.pipe(8,h.edge,[[.193,.061,-.127],[.157,.101,-.162],[.174,.143,-.17],[.207,.182,-.159]],
    [.032,.035,.024,.001],6);
  // Overlapping ventral scales follow the changing tangent at the belly.
  for (let i=0;i<6;i++) {
    const k = i / 5, y = .365 - .041*i, x = -.019 + .03*Math.sin(2.6*k);
    const z = -.16 - .1*Math.sin(1.7*k);
    const w = .074 + .012*Math.sin(3*k);
    relief(f,0,i%2 ? h.scale : h.edge,h.hide,z,.013,
      [[x-w,y+.022],[x,y+.011],[x+w,y+.022],[x+w*.82,y-.009],[x,y-.04],[x-w*.82,y-.009]]);
  }
  for (let i=0;i<8;i++) {
    const a = 1.4 - i*.319;
    const r = .067 - .003*i;
    const x = .02 + .24*Math.cos(a), z = .22*Math.sin(a);
    f.gem(8,i%3 ? h.plate : h.edge,[x,r*1.72,z],[r*.72,r*.45,r*.89],6,3,[0,-a,0]);
    if (i%2 === 0) f.rod(8,i ? h.inlay : h.edge,[x,r*1.96,z],[x+.024,r*2.7,z+.023],r*.34,0,5);
  }
  // An enamel girdle covers the overlap of the two independently posed joints.
  f.band(1,soot,[0,.397,-.019],[.134,.043,.125],.96);
  for (const y of [.365,.425]) f.band(1,h.edge,[0,y,-.021],[.135,.009,.126],.98);
  relief(f,1,h.plate,h.edge,-.147,.027,[[-.055,.416],[0,.444],[.055,.416],[.04,.36],[0,.323],[-.04,.36]]);
  jewel(f,1,h,0,.387,-.176,.021,.036);
}

function cuirass(f: Forge, h: Heraldry) {
  const heavy = ["marshal","regent","warden","reaver"].includes(h.office);
  const w = heavy ? .204 : .178;
  f.pipe(1,h.hide,[[0,.373,0],[0,.444,-.002],[0,.525,.023],[0,.613,.023],[0,.68,.007],[0,.739,-.059]],
    [.112,.103,.119,.147,.079,.054],11);
  f.band(1,h.plate,[0,.537,-.003],[.114,.094,.111],w/.114,12);
  for (const s of sides) {
    // Layered breastplate flanges, leaving a dark channel between the ribs.
    for (let i=0;i<3;i++) {
      const y = .447+i*.052, z = -.125-i*.018;
      const x = w-.038+i*.013;
      relief(f,1,i===2?h.inlay:h.plate,h.edge,z,.024,
        [[0,y+.045],[s*x,y+.104],[s*(x-.018),y+.034],[s*.04,y-.019],[0,y-.012]]);
    }
    f.pipe(1,h.edge,[[s*.17,.653,.019],[s*.122,.661,-.084],[s*.069,.628,-.143],[0,.562,-.176]],
      [.015,.021,.012,.008],6);
    // The spine is armoured on the back too, visible when the tank turns a boss.
    for(let i=0;i<(h.boss?4:2);i++) {
      const y = .464 + i*.047, z = .105+i*.018;
      f.pipe(1,i%2?h.edge:h.plate,[[s*.042,y,z],[s*.085,y+.055,z+.044],[s*.136,y+.117,z+.076]],
        [.045,.031,.001],6);
    }
    if (h.boss) {
      // Split, tapered ceremonial banners with gold selvage and a burning hem.
      const cloth: V[] = [[s*.095,.637,.071],[s*.142,.476,.149],[s*.204,.354,.17],[s*.179,.224,.247]];
      const margin: V[] = cloth.map(([x,y,z],i) => [x+s*(.075-i*.012),y+.016*i,z-.017]);
      for(let i=0;i<3;i++) {
        f.quad(1,i===1?h.plate:h.inlay,cloth[i],margin[i],margin[i+1],cloth[i+1]);
      }
      f.pipe(1,h.edge,margin,[.007,.006,.005,.002],4);
      f.tri(1,h.light,cloth[3],margin[3],[s*.209,.196,.263]);
    }
  }
  // The pectoral ornament is deliberately deep enough to show in profile.
  const count = h.boss ? 7 : 4;
  for(let i=0;i<count;i++) {
    const a = i * Math.PI*2/count;
    const at = (r:number): V => [r*Math.cos(a),.542 + r*1.06*Math.sin(a),-.182];
    f.rod(1,h.edge,at(.044),at(.083),.013,.002,5);
  }
  relief(f,1,black,h.edge,-.187,.023,[[-.053,.545],[0,.614],[.053,.545],[0,.469]]);
  jewel(f,1,h,0,.544,-.213,.03,.048);
}

function arms(f: Forge, h: Heraldry) {
  for(const s of sides) {
    const b = s < 0 ? 2 : 3;
    const heavy = ["marshal","warden","reaver","regent"].includes(h.office);
    const thick = heavy ? .078 : .063;
    f.pipe(b,h.hide,[[.169*s,.622,0],[.22*s,.574,.011],[.237*s,.498,.017],
      [.26*s,.431,-.018],[.263*s,.341,-.062]],[.064,thick,.047,thick*.92,.038],9);
    f.rod(b,h.edge,[s*.233,.529,.015],[s*.236,.514,.017],thick*.95,thick*.91);
    f.rod(b,h.plate,[s*.25,.481,-.003],[s*.263,.341,-.061],thick+.013,.044,8);
    for(const i of [0,1]) {
      const y = .47-i*.111;
      f.rod(b,i?h.edge:bronze,[s*(.25+i*.013),y,-.006-i*.047],[s*(.25+i*.013),y-.015,-.012-i*.047],
        i?.054:thick+.016,i?.053:thick+.013,8);
    }
    // A fluted vambrace ends in a lit lozenge.
    relief(f,b,h.inlay,h.edge,-.091,.022,[[s*.205,.465],[s*.258,.499],[s*.305,.456],[s*.264,.349]]);
    jewel(f,b,h,s*.257,.436,-.116,.014,.032);
    f.gem(b,h.hide,[s*.263,.307,-.084],[.048,.053,.058],7,4);
    for(let i=0;i<3;i++) {
      const x = s*(.244+i*.023), y=.291-(i===1?.01:0);
      f.pipe(b,h.scale,[[x,.323,-.105],[x,y,-.142],[x-s*.01,y-.027,-.13],[x-s*.015,y-.046,-.108]],
        [.014,.013,.008,0],5);
    }
    f.gem(b,h.hide,[s*.225,.307,-.107],[.021,.031,.026],5,3);
    const wide = heavy?.132:.11;
    f.gem(b,h.plate,[s*.209,.63,0],[wide,.091,.119],8,5);
    f.band(b,h.edge,[s*.21,.615,-.003],[wide+.009,.012,.127],.99,9,[0,0,-s*.2]);
    // Different profiles for cloth, scale, heavy and ceremonial pauldrons.
    const layers = h.boss ? 3 : 2;
    for(let i=0;i<layers;i++) {
      const x = .189+i*.035, y = .692-i*.037, z = -.09-i*.012;
      const wing = (heavy?.12:.087) - .013*i;
      relief(f,b,i%2 ? h.plate : h.inlay,h.edge,z,.025,
        [[s*(x-.06),y-.029],[s*(x+.004),y+.022],[s*(x+wing),y+.034],
          [s*(x+wing-.028),y-.018],[s*(x+.017),y-.072]]);
    }
    const fan = h.office==="seer" || h.office==="lotus" || h.office==="pyre";
    for(let i=0;i<(h.boss?3:1);i++) {
      const x = .219+i*.035, y=.682-i*.016, z=.016+i*.032;
      const p: V = [s*x,y,z];
      const tip: V = [s*(x+.066+i*.024),y+(fan?.146:.111)-i*.029,z+(fan?.019:.066)];
      f.pipe(b,fan?h.inlay:h.edge,[p,[s*(x+.035),y+.055,z+.009],tip],[.041,.029,0],6);
      if (h.boss) f.rod(b,i===0?h.light:h.scale,[s*(x+.022),y+.039,z-.014],tip,.013,.001,5);
    }
    for (let j=0;j<3;j++) {
      const x=.205+j*.052;
      f.gem(b,h.edge,[s*x,.587+.022*j,-.124],[.009,.009,.009],5,3);
      f.pipe(b,h.plate,[[s*x,.655,-.12],[s*(x+.046),.712,-.057],[s*(x+.095),.778-j*.019,.041]],
        [.002,.023,.001],5);
    }
    if (h.boss || heavy) jewel(f,b,h,s*.243,.637,-.141,.017,.024);
  }
}

function face(f: Forge, h: Heraldry) {
  f.gem(6,h.hide,[0,.749,-.065],[.107,.11,.094],10,6);
  f.gem(6,soot,[0,.731,-.118],[.079,.066,.059],9,5);
  f.gem(6,h.plate,[0,.814,-.05],[.117,.076,.111],10,5);
  f.band(6,h.edge,[0,.801,-.057],[.122,.013,.111],.99,11);
  for(const s of sides) {
    // Split cheek guards, bright slit eyes and projecting hooked fangs.
    relief(f,6,h.inlay,h.edge,-.141,.025,
      [[s*.065,.779],[s*.12,.805],[s*.105,.724],[s*.073,.659],[s*.059,.733]]);
    f.gem(6,black,[s*.042,.759,-.165],[.046,.026,.014],6,3,[0,0,s*.23]);
    f.gem(6,h.light,[s*.04,.76,-.178],[.032,.012,.008],6,3,[0,0,s*.23]);
    f.pipe(6,h.plate,[[s*.005,.761,-.193],[s*.078,.792,-.168],[s*.148,.823,-.105]],
      [.011,.026,.004],6);
    for(let i=0;i<3;i++){
      const y=.731-.019*i;
      f.pipe(6,i===0?h.edge:h.plate,[[s*.045,y,-.174],[s*.082,y+.011,-.164],
        [s*(.124-i*.007),y-.041,-.135]],[.004,.012,.001],5);
    }
    f.rod(6,"!#fffdd1",[s*.023,.756,-.184],[s*.054,.766,-.185],.002,.005,4);
    f.pipe(6,ivory,[[s*.051,.711,-.166],[s*.063,.684,-.176],[s*.053,.643,-.172]],
      [.012,.009,.001],6);
    f.pipe(6,h.scale,[[s*.083,.741,-.052],[s*.127,.759,.012],[s*.181,.82,.081]],[.039,.035,0],6);
  }
  relief(f,6,h.plate,h.edge,-.171,.036,[[0,.802],[.022,.76],[.031,.724],[0,.707],[-.031,.724],[-.022,.76]]);
  relief(f,6,h.inlay,h.edge,-.16,.021,[[-.045,.705],[.045,.705],[.026,.662],[0,.631],[-.031,.671]]);
  jewel(f,6,h,0,.82,-.174,.021,.036);
}

function arc(f: Forge, joint: number, color: string, c: V, rad: number, thick: number,
  start = 0, end = Math.PI * 2, segments = 20) {
  const path: V[] = [];
  for (let i=0;i<=segments;i++) {
    const a = start + i/segments * (end-start);
    path.push([c[0]+rad*Math.cos(a),c[1]+rad*Math.sin(a),c[2]]);
  }
  f.pipe(joint,color,path,path.map(() => thick),5);
}

function crown(f: Forge, h: Heraldry) {
  switch (h.office) {
    case "oracle": {
      // A black eclipse with a sliver of light between the curving tines.
      const pivot: V = [0,.931,-.081];
      arc(f,6,h.edge,pivot,.067,.008);
      f.gem(6,black,pivot,[.053,.053,.032],9,4);
      jewel(f,6,h,0,.931,-.119,.012,.032);
      for(const s of sides) {
        const horn: V[] = [[s*.072,.818,-.027],[s*.131,.863,-.01],[s*.147,.941,.025],
          [s*.115,1.006,.026],[s*.069,1.034,.008]];
        f.pipe(6,h.inlay,horn,[.041,.033,.026,.016,.001],8);
        f.pipe(6,h.edge,horn.map(([x,y,z],i) => [x,y,z-.027+i*.007]),[.022,.013,.008,.004,.001],6);
        for(let i=0;i<3;i++) {
          const x = .081+i*.024, y = .828+i*.014;
          f.rod(6,h.edge,[s*x,y,-.021],[s*(x+.024),y+.016,-.013],.041-i*.005,.037-i*.005,7);
        }
        // Long, forked temple fins keep the face readable at arena scale.
        relief(f,6,h.plate,h.edge,-.081,.024,[[s*.094,.798],[s*.221,.919],[s*.184,.803],[s*.106,.757]]);
        f.rod(6,h.light,[s*.116,.813,-.104],[s*.195,.882,-.092],.006,.002,4);
      }
      break;
    }
    case "pyre": {
      // Split ascending flames framing a line of incandescent glass.
      for(let i=-2;i<=2;i++) {
        const x = .043*i, s = i<0 ? -1 : 1;
        const y = 1.052 - Math.abs(i)*.041;
        const ridge: V[] = [[x,.814,-.064],[x+.013*s,.884,-.04],
          [x+.057*s,y-.049,.018],[x+.036*s,y,.052]];
        f.pipe(6,h.edge,ridge,[.036,.031,.018,.001],7);
        f.pipe(6,h.light,ridge.map(([u,v,z],k) => [u,v,z-.039+k*.01]),[.008,.014,.008,0],5);
      }
      for(const s of sides) {
        f.pipe(6,h.plate,[[s*.08,.79,-.036],[s*.166,.846,-.023],[s*.217,.908,.027]],[.038,.029,0],7);
        f.rod(6,h.light,[s*.135,.828,-.053],[s*.207,.898,.016],.009,0,5);
      }
      break;
    }
    case "seer": {
      // A broken astrolabe. The dark interstices set off the crystal blades.
      for(const s of sides) {
        const a = s===1 ? 0 : Math.PI;
        arc(f,6,h.edge,[0,.82,.057],.191,.011,a-.25,a+1.23,11);
        arc(f,6,h.light,[0,.82,.06],.176,.0035,a-.12,a+1.14,10);
        for(let i=0;i<3;i++) {
          const x = .068+i*.042, y = .992 - .052*i;
          relief(f,6,h.inlay,h.edge,-.061,.038,
            [[s*(x-.059),y-.143],[s*x,y],[s*(x+.021),y-.09],[s*(x-.011),y-.151]]);
          f.rod(6,h.light,[s*(x-.014),y-.099,-.101],[s*x,y-.008,-.064],.011,.001,4);
        }
      }
      jewel(f,6,h,0,.923,-.083,.037,.113);
      break;
    }
    case "marshal": {
      // Bronze war mask, a transverse crest of clipped scarlet feathers.
      for(let i=-5;i<=5;i++) {
        const a = i*.227;
        const y = .75+.266*Math.cos(a), x = .262*Math.sin(a);
        const p: V = [.129*Math.sin(a),.75+.124*Math.cos(a),.016];
        f.rod(6,i%2?h.hide:h.inlay,p,[x,y,.081],.014,.034,5);
        f.rod(6,h.edge,[x*.94,.75+(y-.75)*.94,.075],[x,y,.081],.033,.036,5);
      }
      arc(f,6,h.edge,[0,.749,.003],.135,.018,.38,Math.PI-.38,14);
      relief(f,6,h.edge,bronze,-.152,.025,[[0,.95],[.041,.84],[0,.78],[-.041,.84]]);
      break;
    }
    case "regent": {
      // Different planes of the crown read as a set of small vaulted arches.
      f.band(6,h.plate,[0,.853,-.036],[.104,.056,.091],1.22,8);
      for(const y of [.86,.9]) f.band(6,h.edge,[0,y,-.035],[.127,.009,.104],1.04,8);
      for(let i=0;i<8;i++) {
        const a = Math.PI*i/4, x=.104*Math.sin(a), z=-.036-.091*Math.cos(a);
        const high = i===0 ? 1.064 : i%2 ? .975 : 1.008;
        f.pipe(6,h.edge,[[x,.875,z],[x*1.22,.93,z],[x*1.44,high,z-.011]],[.032,.024,0],5);
        if (i%2===0) f.gem(6,h.light,[x*1.27,.935,z-.025],[.013,.028,.013],5,3);
      }
      for(const s of sides) {
        f.rod(6,h.edge,[s*.102,.782,-.113],[s*.126,.71,-.152],.005,.004,5);
        jewel(f,6,h,s*.13,.68,-.152,.015,.043);
      }
      break;
    }
    case "priest":
      arc(f,6,h.edge,[0,.826,.046],.152,.011,0,Math.PI,12);
      for(let i=0;i<5;i++) {
        const a = Math.PI*(i+1)/6;
        f.rod(6,h.light,[.149*Math.cos(a),.826+.149*Math.sin(a),.046],
          [.197*Math.cos(a),.826+.197*Math.sin(a),.046],.013,0,5);
      }
      break;
    case "lotus":
      for(let i=-2;i<=2;i++) {
        f.gem(6,i%2?h.scale:h.inlay,[.049*i,.876-.021*Math.abs(i),-.045],[.038,.12,.028],5,4,[.18,0,-.38*i]);
      }
      jewel(f,6,h,0,.89,-.102,.021,.068);
      break;
    case "blade":
      for(const s of sides) f.pipe(6,h.inlay,[[0,.815,.014],[s*.064,.868,.092],[s*.088,.879,.194],
        [s*.14,.807,.277]],[.033,.042,.034,0],5);
      f.band(6,h.inlay,[0,.807,-.052],[.125,.022,.111],.97,9);
      break;
    case "warden":
      for(const s of sides) f.pipe(6,h.edge,[[s*.077,.811,-.031],[s*.132,.858,-.008],[s*.171,.889,-.05],
        [s*.155,.84,-.121],[s*.117,.849,-.153]],[.032,.037,.026,.017,0],6);
      break;
    case "reaver":
      for(const s of sides) f.pipe(6,ivory,[[s*.069,.815,-.007],[s*.129,.862,.002],[s*.166,.919,.024],
        [s*.147,.991,.024]],[.041,.029,.021,0],6);
      f.rod(6,h.edge,[0,.854,-.045],[0,.975,-.052],.041,.004,5);
      break;
  }
}

function shield(f: Forge, h: Heraldry) {
  const x = .282, y = .356;
  const broad = h.office==="warden" ? .148 : .125;
  const crest = (r: number): XY[] => [[x,y+.201*r],[x+broad*r,y+.114*r],[x+.78*broad*r,y-.062*r],
    [x,y-.206*r],[x-.78*broad*r,y-.062*r],[x-broad*r,y+.114*r]];
  relief(f,3,h.plate,h.edge,-.149,.054,crest(1));
  relief(f,3,h.inlay,h.edge,-.206,.026,crest(.73));
  f.rod(3,bronze,[x,y,-.225],[x,y,-.255],.077,.069,9);
  f.rod(3,h.edge,[x,y,-.255],[x,y,-.268],.071,.063,9);
  jewel(f,3,h,x,y,-.276,.033,.053);
  for(const s of sides) {
    f.rod(3,h.light,[x+.052*s,y-.049,-.229],[x,y-.126,-.229],.007,.003,5);
    f.gem(3,ivory,[x+.109*s,y+.105,-.18],[.012,.012,.012],5,3);
  }
}

// The grip passes through the right palm, including when the arm swings.
// Its angle keeps the head clear of the shoulder in the three-quarter view.
function staff(f: Forge, h: Heraldry) {
  const at = (y:number): V => [-.267-.398*(y-.309),y,-.098-.214*(y-.309)];
  f.rod(9,soot,at(.045),at(.774),.017,.02,8);
  f.rod(9,h.edge,at(.038),at(.135),.003,.024,7);
  f.rod(9,h.inlay,at(.158),at(.259),.019,.018,7);
  f.rod(9,h.inlay,at(.354),at(.597),.018,.021,7);
  for(const y of [.14,.244,.348,.574,.649]) f.rod(9,h.edge,at(y),at(y+.017),.026,.023,7);
  const [x,y,z] = at(.74);
  const local = (u:number,v:number,depth=0): V => [x+u,y+v,z+depth];
  if (h.boss) {
    // Spiral engraving climbs the shaft.
    for(const s of sides) {
      const path: V[] = [];
      for(let i=0;i<13;i++) {
        const p = at(.376+i*.016);
        path.push([p[0]+s*.02*Math.cos(i*.83),p[1],p[2]+s*.02*Math.sin(i*.83)]);
      }
      f.pipe(9,s<0?h.edge:h.light,path,path.map(() => .0035),4);
    }
  }
  switch(h.office) {
    case "oracle": {
      // Crescent blade made from individually bevelled facets.
      const spine: V[] = [], edge: V[] = [], line: V[] = [];
      for(let i=0;i<=9;i++) {
        const a = -.984+i*.359;
        const u=-.187*Math.cos(a), v=.191*Math.sin(a);
        const k = .98-.38*Math.sin(i*Math.PI/9);
        spine.push(local(u+.042,v,-.014));
        edge.push(local(k*u+.042,k*v,-.014));
        line.push(local((.22+.78*k)*u+.042,(.22+.78*k)*v,-.047));
      }
      for(let i=0;i<9;i++) {
        for(const s of sides) {
          const ridge = (j:number): V => [line[j][0],line[j][1],z+.029*s];
          f.quad(9,h.edge,edge[i],ridge(i),ridge(i+1),edge[i+1]);
          f.quad(9,h.plate,ridge(i),spine[i],spine[i+1],ridge(i+1));
        }
      }
      f.pipe(9,h.light,line,line.map(() => .006),4);
      f.rod(9,h.edge,local(-.14,0),local(.043,0),.021,.031,6);
      f.rod(9,h.edge,local(-.117,.102),local(.051,.008),.013,.022,6);
      jewel(f,9,h,x,y,z-.04,.042,.078);
      break;
    }
    case "pyre": {
      // An open censer with a striped cast-iron bowl and flame tongues.
      f.band(9,h.plate,local(0,.01),[.051,.053,.051],2.08,8);
      f.band(9,h.edge,local(0,.057),[.115,.011,.115],1.02,8);
      for(let i=0;i<7;i++) {
        const a=i*Math.PI*2/7, px=Math.cos(a), pz=Math.sin(a);
        f.pipe(9,h.edge,[local(.04*px,-.043,.04*pz),local(.11*px,.056,.11*pz),
          local(.122*px,.116,.122*pz)],[.009,.014,0],5);
        f.pipe(9,i%2?h.light:h.scale,[local(.062*px,.064,.06*pz),local(.036*px,.117,.05*pz),
          local(.067*px,.168+.048*Math.sin(5*a),.066*pz)],[.032,.025,0],6);
      }
      f.pipe(9,"!#ffdd70",[local(0,.063),local(.012,.148),local(-.041,.225)],[.055,.031,0],7);
      break;
    }
    case "seer": {
      const core = local(-.018,.06);
      arc(f,9,h.edge,core,.129,.012);
      arc(f,9,h.light,core,.106,.005);
      for(let i=0;i<4;i++) {
        const a = i*Math.PI*.5 + .37;
        const dot = (r:number) => local(-.018+Math.cos(a)*r,.06+Math.sin(a)*r);
        f.rod(9,h.inlay,dot(.101),dot(.177),.03,0,5);
        f.gem(9,h.light,dot(.146),[.017,.017,.017],6,3);
      }
      jewel(f,9,h,core[0],core[1],core[2],.062,.085);
      break;
    }
    case "marshal": {
      relief(f,9,h.edge,ivory,z,.039,[[x+.06,y],[x-.078,y+.264],[x-.092,y+.097],[x-.052,y+.024],[x,y-.035]]);
      for(const s of sides) {
        f.pipe(9,h.edge,[local(.036,-.052),local(.089*s,.004),local(.113*s-.032,.113)],[.019,.026,0],6);
      }
      f.rod(9,h.light,local(.013,.001,-.043),local(-.065,.211,-.014),.012,.001,5);
      break;
    }
    case "regent": {
      // An imperial mace, six blade flanges and a crown of fire opals.
      f.rod(9,h.edge,local(.049,-.116),local(0,.132),.045,.042,8);
      for(let i=0;i<6;i++) {
        const a = Math.PI*i/3;
        const rim = (r:number,q:number) => local(.016+r*Math.cos(a),q,r*Math.sin(a));
        f.pipe(9,h.plate,[rim(.012,-.091),rim(.091,-.025),rim(.117,.056),rim(.073,.159)],
          [.021,.035,.038,.002],6);
        f.pipe(9,h.edge,[rim(.026,-.09),rim(.117,-.026),rim(.152,.065),rim(.073,.159)],
          [.015,.014,.019,.001],5);
        f.gem(9,h.light,rim(.15,.061),[.016,.025,.016],5,4);
      }
      f.gem(9,h.light,local(0,.158),[.041,.067,.041],6,4);
      break;
    }
    case "lotus":
      for(let i=-2;i<=2;i++) {
        f.gem(9,i%2?h.scale:h.inlay,local(i*.039,.043-i*i*.012),[.028,.084,.026],5,4,[0,.28,-.48*i]);
      }
      jewel(f,9,h,x,y+.066,z-.043,.03,.067);
      break;
    case "priest":
      arc(f,9,h.edge,local(0,.057),.094,.013,0,Math.PI*2,14);
      jewel(f,9,h,x,y+.057,z-.028,.036,.076);
      for(const s of sides) f.rod(9,h.edge,local(s*.084,.054),local(s*.123,.128),.022,0,5);
      break;
  }
}

function melee(f: Forge, h: Heraldry, s: number) {
  const b = s<0 ? 9 : 10;
  const pole = (y:number): V => [s*(.263+.52*(y-.309)),y,-.098-.14*(y-.309)];
  f.rod(b,soot,pole(.172),pole(.432),.018,.021,7);
  f.rod(b,h.edge,pole(.154),pole(.214),.008,.029,6);
  f.rod(b,h.edge,pole(.364),pole(.393),.032,.02,6);
  if(h.office==="blade") {
    const [x,y,z] = pole(.399);
    f.rod(b,h.edge,[x-s*.073,y+.031,z],[x+s*.083,y-.047,z],.024,.016,6);
    relief(f,b,soot,ivory,z,.029,[[x-.026*s,y+.016],[x+.053*s,y+.178],[x+.176*s,y+.28],
      [x+.139*s,y+.13],[x+.03*s,y-.021]]);
    f.rod(b,h.light,[x+.011*s,y+.013,z-.024],[x+.144*s,y+.236,z-.018],.009,0,4);
    return;
  }
  f.rod(b,h.plate,pole(.38),pole(.596),.017,.02,7);
  const [x,y,z] = pole(.535);
  if(h.office==="reaver") {
    relief(f,b,h.plate,h.edge,z,.041,[[x-.019*s,y+.041],[x+.061*s,y+.076],[x+.074*s,y+.14],
      [x+.168*s,y+.075],[x+.149*s,y-.065],[x+.066*s,y-.131],[x+.083*s,y-.047],[x-.03*s,y-.033]]);
    f.rod(b,h.light,[x+.137*s,y+.063,z-.029],[x+.124*s,y-.043,z-.029],.009,.005,5);
    f.rod(b,h.edge,[x,y,z],[x-.104*s,y+.037,z],.036,0,6);
  } else {
    f.rod(b,h.plate,[x-s*.078,y,z],[x+s*.079,y,z],.058,.064,6);
    f.rod(b,h.edge,[x+s*.067,y,z],[x+s*.101,y,z],.074,.06,6);
    f.rod(b,h.edge,[x-s*.072,y,z],[x-s*.148,y-.046,z],.051,0,5);
    f.rod(b,h.light,[x+s*.054,y,z],[x+s*.068,y,z],.068,.068,6);
  }
  jewel(f,b,h,x,y,z-.063,.017,.031);
}

function focus(f: Forge, h: Heraldry) {
  const orb: V = [.321,.426,-.195];
  const r = h.boss ? .061 : .046;
  f.gem(3,h.light,orb,[r,r,r],8,5);
  f.gem(3,"!#fff5b4",[.301,.45,-.195-r*.87],[.019,.017,.018],6,3);
  for(const s of sides) {
    f.pipe(3,h.edge,[[.269,.309,-.114],[.317+s*r,.352,-.173],[.327+s*r*1.41,.424,-.202],
      [.325+s*r*1.15,.468,-.201]],[.018,.014,.009,0],6);
  }
  if(h.boss) {
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      f.gem(3,h.light,[orb[0]+.098*Math.cos(a),orb[1]+.105*Math.sin(a),orb[2]-.018],[.008,.016,.008],5,3);
    }
  }
}

export function sculptWakers(f: Forge, kind: string) {
  const h = houses[kind];
  if (!h) throw new Error("Missing serpent heraldry for " + kind);
  coils(f,h);
  cuirass(f,h);
  arms(f,h);
  face(f,h);
  crown(f,h);
  if (h.office==="warden" || h.office==="blade" || h.office==="reaver") melee(f,h,-1);
  else staff(f,h);
  if (h.office==="warden" || h.office==="marshal") shield(f,h);
  else if (h.office==="blade" || h.office==="reaver") melee(f,h,1);
  else focus(f,h);
}
