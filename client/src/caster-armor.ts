import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import type { ArmorTheme } from "./armor-sets";

const both = [-1, 1];
const tau = Math.PI * 2;
export { arc, branch, crystal, flame, gem, quill };

// Keep the ornament and its socket in one vertex-painted mesh per joint.
function gem(s: Sculpt, t: ArmorTheme, x: number, y: number, z: number, r: number, color = t.glow) {
  s.orb(t.trim, [x, y, z], [r, r * 1.24, r * .48], undefined, 8);
  s.orb(t.dark, [x, y, z - r * .14], [r * .84, r * 1.06, r * .49], undefined, 8);
  s.orb(color, [x, y, z - r * .39], [r * .58, r * .8, r * .52], undefined, 8);
}

function arc(s: Sculpt, c: string, x: number, y: number, z: number, r: number, w: number,
             start = 0, end = tau, slope = 0) {
  const count = Math.ceil((end - start) * (s.detailed ? 5 : 3));
  const path = Array.from({ length: count + 1 }, (_, i): Point => {
    const a = start + (end - start) * i / count;
    return [x + r * Math.cos(a), y + r * Math.sin(a), z + r * Math.cos(a) * slope];
  });
  s.tube(c, path, w, 7, 1);
}

// Taper in both dimensions, with a bright edge on the spine of the feather.
function quill(s: Sculpt, color: string, line: string, a: Point, b: Point, radius: number, curl = .02) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const len = Math.hypot(x, y) || 1;
  const mid = (f: number, dz: number): Point =>
    [a[0] + x * f, a[1] + y * f, a[2] + z * f - 4 * f * (1-f) * curl - dz];
  const spine = [a, mid(.33, radius * .4), mid(.65, radius * .33), b];
  s.surface(color, 5, 6, (i, j) => {
    const [px, py, pz] = mid(i / 4, 0), size = radius * [.04, .85, 1, .62, .006][i];
    const v = size * Math.cos(j * tau / 6) / len;
    return [px + v*y, py - v*x, pz + Math.sin(j * tau / 6) * size * .42];
  });
  s.tube(line, spine, [.008, .011, .008, .001], 5, 1);
}

function shell(s: Sculpt, d: number, t: ArmorTheme, relic?: string) {
  const x = d * .057;
  s.loft(t.cloth, [[-.155,.144,.151,x],[-.093,.204,.188,x],[.05,.158,.17,x]], 14, .8);
  s.loft(t.dark, [[-.115,.201,.19,x],[-.069,.222,.21,x],[.069,.209,.204,x],[.166,.122,.128,x],[.173,.05,.05,x]], 12, .78);
  s.loft(t.plate, [[-.065,.229,.215,x],[.033,.222,.218,x],[.125,.177,.163,x],[.151,.146,.148,x]], 12, .78);
  for (const [y,r] of [[-.067,.234],[.111,.196]]) {
    s.loft(t.trim, [[y-.013,r,r*.94,x],[y+.008,r,r*.94,x],[y+.018,r-.012,r*.91,x]],12,.78);
  }
  gem(s, t, x, -.095, -.209, .044, relic ? "g" + relic : t.glow);
}

export function casterShoulder(s: Sculpt, d: number, t: ArmorTheme, relic?: string) {
  shell(s, d, t, relic);
  const forge: Record<string, typeof mage> = {mage, priest, shaman, druid, warlock};
  forge[t.kind](s, d, t);
}

// Layer the cuirass over the class-specific body. The back is the dominant
// view in combat, so every cut has its own rear silhouette as well.
function cuirass(s: Sculpt, t: ArmorTheme) {
  const narrow = t.kind === "mage" || t.kind === "priest";
  const r = narrow ? .224 : .256;
  const z = narrow ? -.232 : -.253;
  for (const d of both) {
    const side = r*d;
    if (t.set === "molten") {
      // Separate ceramic scales rising out of the belt.
      for (let i=0; i<3; i++) {
        const x = side*(.32+i*.26);
        quill(s,i===1?t.dark:t.plate,t.trim,[.39*x,.803,z+.032],[x,1.158+i*.049,z+.038*i],.068);
      }
      s.tube(t.glow, [[side*.16,.875,z-.01],[side*.49,1.032,z-.013],[side*.51,1.091,z+.01]], [.002,.012,.002]);
      quill(s,t.plate,t.glow,[d*.021,.934,.203],[d*.413,1.396,.282],.123,-.042);
      flame(s,t,d*.109,1.135,.268,.067,d);
    } else if (t.set === "naxx") {
      // Three rib-like arches meet the suspended stone in the middle.
      for (let i=0; i<3; i++) {
        const y = .906+i*.085;
        s.tube(t.trim,[[side*.981,y+.091,.094],[side*1.08,y+.022,-.038],[side*.63,y,z+.014],[d*.024,y+.067,z-.035]],
          [.009,.028,.034,.002],9,3);
        s.tube(t.plate,[[side,y+.051,.024],[side*.737,y+.038,.212],[0,y+.016,.264]], [.017,.043,.023]);
      }
      crystal(s,t,d*.081,1.157,.266,.073,.254,d*.071);
    } else if(t.set === "pvp") {
      // Crossover sash, raised gorget and long trailing banners.
      s.tube(t.plate,[[side,1.317,-.084],[side*.65,1.189,z-.007],[-side*.48,.942,z-.014],[-side,.826,-.048]],
        [.047,.062,.047,.021],9,3);
      s.tube(t.trim,[[side,1.276,-.094],[side*.71,1.143,z-.046],[-side*.38,.901,z-.042],[-side,.786,-.096]],
        [.021,.012,.016,.005]);
      const x=d*.105;
      s.plate(t.cloth,[[.019*d,1.28],[x*2,1.3],[d*.33,.654],[d*.177,.484],[d*.124,.706]],.29,.032);
      s.tube(t.trim,[[x*2,1.285,.31],[d*.33,.654,.31],[d*.177,.484,.31]],.014,6,1);
      quill(s,t.trim,t.glow,[d*.144,.773,.306],[d*.19,1.108,.313],.029,-.011);
    } else {
      // Pearl-studded shell lamellae and swept fins.
      for(let i=0;i<4;i++) {
        const a=i/3;
        quill(s,i%2?t.trim:t.plate,t.light,[d*.018,.858,z-.012],[d*(.059+.207*a),1.121-.124*a,z+.088*a],.047);
      }
      for(let i=0;i<3;i++) {
        const x=d*(.024+.05*i);
        s.orb(t.glow,[x,.891+.031*i,z-.036],[.014,.016,.014],undefined,8);
        quill(s,i%2?t.plate:t.trim,t.glow,[x,.961,.209],[d*(.23+.065*i),1.28-.154*i,.368],.064,-.048);
      }
    }
  }
  s.loft(t.dark,[[.746,r+.009,.205],[.811,r+.037,.233],[.848,r+.029,.216]],14,.78);
  s.loft(t.trim,[[.813,r+.043,.238],[.831,r+.037,.231]],14,.78);
  gem(s,t,0,.808,-.255,.064);
  const stone = t.set==="naxx" ? t.glow : t.plate;
  s.orb(t.trim,[0,1.135,.281],[.118,.164,.038]);
  s.orb(t.dark,[0,1.135,.309],[.095,.139,.032]);
  s.orb(stone,[0,1.135,.335],[.071,.112,.026],undefined,8);
  s.orb(t.light,[0,1.135,.351],[.019,.063,.017],undefined,8);
}

export function casterArmor(upper: TransformNode, neck: TransformNode, t: ArmorTheme) {
  const h = new Sculpt(neck, t.set + "-diadem");
  const c = new Sculpt(upper, t.set + "-regalia");
  const royal = t.set === "pvp", fire = t.set === "molten", winter = t.set === "naxx";
  const deep = t.kind === "warlock" || t.kind === "shaman";
  const z = deep ? -.265 : -.233;
  cuirass(c,t);
  for (const d of both) {
    // Chased band around the temples and two strands at the collar.
    h.tube(t.trim,[[0,.133,z],[.116*d,.156,-.194],[.199*d,.098,-.095],[.166*d,.123,.119]], [.024,.025,.02,.012]);
    c.tube(t.trim, [[.233*d,1.291,-.128],[.158*d,1.183,z],[0,1.107,z-.041]], [.015,.012,.02]);
    c.tube(t.plate, [[.205*d,1.179,-.147],[.114*d,1.1,z+.02],[0,1.04,z-.025]], [.016,.03,.008]);
    if (t.kind === "priest") {
      if (royal) {
        for(let i=0;i<4;i++) quill(h,t.trim,t.light,[d*(.102+.033*i),.093+.044*i,-.133],[d*(.271-.019*i),.167+.071*i,-.086],.043);
      } else {
        const n = winter ? 4 : fire ? 7 : 3;
        for (let i=0; i<n; i++) {
          const a = i * 1.53 / n;
          const r = fire && i%2 ? .418 : .359;
          quill(h,winter ? t.plate : t.trim,t.glow,[d*.235*Math.cos(a),.017+.235*Math.sin(a),.126],
            [d*r*Math.cos(a),.017+r*Math.sin(a),.118], winter ? .034 : .023);
        }
      }
    } else if (t.kind === "mage") {
      if (winter) crystal(h,t,d*.148,.205,-.102,.058,.191,.078*d);
      else if (royal) quill(h,t.trim,t.glow,[.087*d,.136,-.212],[.256*d,.366,-.024],.065);
      else if (fire) h.tube(t.trim, [[d*.062,.119,-.229],[d*.167,.245,-.105],[d*.05,.391,.015]], [.019,.029,.003]);
      else h.orb(t.glow,[d*.213,.271,.068],[.029,.029,.029]);
    } else if (t.kind === "warlock") {
      if (fire) flame(h,t,d*.138,.22,-.098,.041,d);
      else if (winter) h.tube(t.trim, [[d*.068,.135,z],[d*.134,.276,-.128],[d*.1,.399,-.088]], [.044,.025,.002]);
      else if (royal) quill(h,t.trim,t.glow,[d*.042,.146,z],[d*.178,.371,.038],.071);
      else h.tube(t.plate,[[d*.016,.108,z],[d*.187,.073,z+.036],[d*.216,-.079,z+.093],[d*.191,-.283,z],[d*.321,-.337,z+.054]], [.023,.033,.039,.023,.001],9,4);
    } else if (t.kind === "shaman") {
      if (royal || winter) {
        for(let i=0;i<3;i++) quill(h,i%2?t.trim:t.plate,t.glow,[d*.035,.125,-.141],[d*(.046+.086*i),.451-i*.067,.078],.052);
      } else if (fire) {
        h.tube(t.trim, [[d*.137,.129,-.141],[d*.108,.23,-.047],[d*.164,.362,.094]], [.045,.029,.003]);
      } else arc(h,t.glow,d*.184,.041,-.131,.103,.015,0,tau,d*.55);
    } else {
      if (winter || t.set === "waves") branch(h,t,d,d*.128,.127,.057,.276);
      else for(let j=0;j<3;j++) quill(h,j%2 ? t.plate : t.trim,t.glow,[d*.073,.116,-.145],[d*(.074+.085*j),.375-.068*j,-.025],.057);
    }
  }
  if (t.kind === "priest" && !royal) {
    arc(h,t.trim,0,.012,.128,.3,.021);
    arc(h,t.glow,0,.012,.126,.335,.009);
    if (t.set === "waves") {
      arc(h,t.light,0,.049,.107,.302,.015,2.77,6.65);
      for (const d of both) quill(h,t.plate,t.glow,[d*.036,.139,-.223],[d*.271,.368,-.076],.056);
    }
  } else if (t.kind === "mage" && t.set === "waves") {
    arc(h,t.trim,0,.105,.087,.269,.012);
    arc(h,t.glow,0,.105,.088,.299,.008);
  } else if (t.kind === "shaman" && fire) flame(h,t,0,.231,0,.05,1);
  if (t.kind === "warlock" && winter) {
    h.orb(t.dark,[0,.212,-.204],[.126,.123,.068]);
    h.orb(t.glow,[0,.221,-.241],[.089,.061,.056]);
    h.orb(t.dark,[0,.221,-.286],[.023,.05,.021]);
  } else gem(h,t,0,.139,z-.007,.049);
  gem(c,t,0,1.104,z-.045,.072);
  h.finish();
  c.finish();
}


function crystal(s: Sculpt, t: ArmorTheme, x: number, y: number, z: number, r: number, h: number, lean: number) {
  s.loft(t.plate, [[y-h,.002,.002,x-lean,z],[y-h*.12,r,r,x,z],[y+h*.25,r*.92,r*.92,x+lean*.25,z],[y+h,.002,.002,x+lean,z]], 8);
  s.loft(t.glow, [[y-.83*h,.003,.003,x-lean*.7,z-r*.44],[y,r*.6,r*.67,x,z-r*.5],[y+.96*h,.001,.001,x+lean,z-r*.15]], 6);
  s.tube(t.light, [[x,y,z-r*1.14],[x+lean,y+h,z-r*.1]], [.008,.001], 5, 1);
}

function flame(s: Sculpt, t: ArmorTheme, x: number, y: number, z: number, r: number, d: number) {
  for (const k of [1,.51]) {
    const depth = z-r*(1-k);
    s.loft(k === 1 ? t.glow : t.light, [
      [y,r*.22,r*.21,x,depth],[y+r*.8,r*k,r*.84*k,x,depth],
      [y+r*1.75*k,r*.55*k,r*.5*k,x+r*.54*d*k,depth],
      [y+r*3.48*k,.001,.001,x-r*.34*d*k,depth+.025*k],
    ], 9);
  }
}

function mage(s: Sculpt, d: number, t: ArmorTheme) {
  const x = .13*d;
  if (t.set === "molten") {
    // Suspended core mounted between the prongs of a crucible.
    for (const side of both) {
      const a = side * d;
      s.tube(t.dark, [[x,.128,0],[x+a*.132,.22,.02],[x+a*.171,.34,.026],[x+a*.091,.462,0]], [.05,.042,.024,.004]);
      s.tube(t.trim, [[x,.115,-.09],[x+a*.12,.192,-.06],[x+a*.136,.31,-.02],[x+a*.084,.45,0]], [.018,.017,.013,.002]);
    }
    crystal(s,t,x,.303,0,.088,.154,0);
    for (const sign of both) {
      quill(s,t.trim,t.dark,[d*.057,.01,-.245],[d*(.057+sign*.173),.23,-.119],.038);
    }
  } else if (t.set === "naxx") {
    for (const [px,py,pz,r,h,k] of [[.23,.143,.073,.078,.264,.14],[.109,.206,.025,.092,.32,.052],[.076,.12,-.123,.067,.196,.026],[.216,.1,-.086,.071,.165,.097]]) {
      crystal(s,t,px*d,py,pz,r,h,k*d);
    }
    for (let i=0;i<3;i++) {
      const a = (.03+i*.076)*d;
      s.tube(t.trim,[[a,.1,-.181],[a,-.04,-.219],[a,-.22+.04*i,-.165]],[.015,.026,.002]);
    }
  } else if (t.set === "pvp") {
    // Enamel fan with three long rune vanes.
    for (let i=0;i<3;i++) {
      const a = (.07+i*.05)*d;
      const b = (.103+i*.146)*d;
      quill(s,t.trim,t.glow,[a,.04,-.126],[b,.498-.117*i,.078],.091);
      quill(s,t.cloth,t.light,[a,.06,-.157],[b,.438-.117*i,.024],.065);
    }
    for (const i of both) {
      s.tube(t.trim, [[d*.063,.165,-.17],[d*(.067+i*.132),.038,-.213],[d*.063,-.062,-.228]],.016,6,1);
    }
    gem(s,t,.066*d,.058,-.239,.071);
  } else {
    // Armillary sphere with inclined orbit and a pair of moons.
    const y = .304;
    arc(s,t.trim,x,y,.045,.171,.016,0,tau,d*.42);
    arc(s,t.glow,x,y,.05,.133,.008,0,tau,-d*.47);
    s.orb(t.plate,[x,y,.054],[.093,.093,.093]);
    s.orb(t.light,[x,y,-.021],[.055,.061,.035]);
    s.tube(t.trim,[[x-.22*d,y-.068,.047],[x-.1*d,y-.048,-.093],[x+.117*d,y+.021,-.085],[x+.227*d,y+.071,.03]],[.004,.012,.014,.002],7,4);
    for (const sign of both) s.orb(t.glow,[x+sign*d*.161,y+.056*sign,sign*.066+.03],[.031,.031,.031]);
  }
}

function priest(s: Sculpt, d: number, t: ArmorTheme) {
  const x = d*.081;
  if (t.set === "naxx") {
    // Votive lamps resting in a fluted reliquary.
    for (const [u,h,z] of [[.218,.239,.038],[.053,.357,.01],[.123,.217,-.113]]) {
      const k = d*u;
      s.loft(t.dark, [[.09,.056,.054,k,z],[h,.044,.042,k,z]],9);
      s.loft(t.trim, [[h-.036,.045,.045,k,z],[h-.016,.064,.064,k,z],[h,.058,.058,k,z]],10);
      s.tube(t.glow, [[k,.139,z-.054],[k,h-.033,z-.047]],.009);
      flame(s,t,k,h,z,.038,d);
    }
    for (const sign of both) {
      const a = x+sign*.105;
      s.tube(t.trim, [[a,.128,-.136],[a,-.05,-.2],[a,-.189,-.151]], [.017,.011,.006]);
      gem(s,t,a,-.175,-.159,.027);
    }
    return;
  }
  if (t.set === "pvp") {
    for (let i=0;i<5;i++) {
      const k = i*.077;
      const start: Point = [d*(.246-k*.27),.03+k,.078];
      quill(s,t.trim,t.light,start,[d*(.413-k*.55),.107+k,.05],.047);
      quill(s,t.plate,t.trim,start,[d*(.135-k*.22),.177+k,.024],.044);
    }
    s.tube(t.trim,[[d*.21,.074,.098],[d*.22,.254,.067],[d*.14,.47,.06]],[.022,.013,.002]);
  } else {
    const moon = t.set === "waves";
    for (let i=0;i<5;i++) {
      const j = i/4;
      const dst: Point = [d*(.49-.271*j),.126+.42*j,.12+.098*j];
      quill(s,i%2 ? t.plate : t.trim,moon ? t.glow : t.light,[d*.046,.064,-.048+i*.011],dst,moon ? .043 : .066,.089);
    }
    if (moon) {
      s.tube(t.glow, [[.39*d,.25,.13],[.364*d,.094,.06],[.391*d,-.052,.08],[.328*d,-.223,.188],[.375*d,-.325,.187]], [.006,.034,.02,.018,.001],8,5);
      arc(s,t.trim,x,.049,-.224,.117,.017,-3.6,.41);
    } else {
      for (let i=0;i<9;i++) {
        const a = tau*i/9;
        s.tube(t.trim,[[x,.046,-.216],[x+.151*Math.cos(a),.046+.151*Math.sin(a),-.212]],[.039,.002],7);
      }
    }
  }
  gem(s,t,x,.052,-.238,.078);
}


function branch(s: Sculpt, t: ArmorTheme, d: number, x: number, y: number, z: number, length: number) {
  const coral = t.set === "waves";
  const tip = coral ? .02 : .001;
  const wood = coral ? t.plate : t.dark;
  s.tube(wood,[[x,y,z],[x+.035*d,y+.11,z],[x+.143*d,y+length*.71,z+.047],[x+.117*d,y+length,z+.063]],[.071,.058,.032,tip],8,3);
  for (const sign of both) {
    const h = sign > 0 ? .55 : .32;
    const px=x+d*(.068+sign*.128), py=y+length*(h+.388);
    s.tube(coral ? t.trim : wood,[[x+.06*d,y+length*h,z+.03],[px,y+length*(h+.176),z],[px+.035*d,y+length*(h+.274),z-.014],[px,py,z-.04]],[.039,.028,.021,tip]);
    if (coral) s.orb(t.glow,[px,py,z-.04],[.026,.03,.026]);
  }
}

function druid(s: Sculpt, d: number, t: ArmorTheme) {
  const x = .088*d;
  if (t.set === "molten") {
    for (let i=0;i<8;i++) {
      const a=i*tau/8;
      quill(s,i%2 ? t.plate : t.cloth,t.trim,[x,.098,0],[x+.237*Math.cos(a),.25+.102*(i%2),.188*Math.sin(a)],.073);
    }
    flame(s,t,x,.17,0,.074,d);
  } else if (t.set === "pvp") {
    for (let i=0;i<6;i++) {
      quill(s,i%2 ? t.cloth : t.trim,t.glow,[d*.081,.083,.012],[d*(.425-i*.051),.118+i*.077,.147+i*.018],.067);
    }
    s.orb(t.plate,[x,.159,-.112],[.138,.122,.138]);
    for (const i of both) {
      s.tube(t.trim,[[x,.158,-.263],[x+.076*i,.197,-.239],[x+.162*i,.246,-.136]],[.014,.028,.002]);
      s.orb(t.glow,[x+.056*i,.159,-.226],[.033,.018,.024],[0,0,i*.43]);
    }
    s.tube(t.trim, [[x,.128,-.207],[x,.115,-.293],[x,.012,-.272]],[.063,.043,.002],7);
  } else {
    branch(s,t,d,x,.09,.04,.388);
    if (t.set === "waves") {
      for (let i=0;i<3;i++) {
        const a = i*tau/3;
        s.orb(i ? t.glow : t.light,[x+.063*Math.cos(a),.194+.061*Math.sin(a),-.122],[.051,.051,.051]);
      }
    } else {
      s.tube(t.trim,[[x-.098*d,.152,-.112],[x-.012*d,.216,-.17],[x+.095*d,.132,-.13]],.022);
      gem(s,t,x,.143,-.205,.061);
    }
  }
  for (let i=0;i<4;i++) {
    const k = d*(i-.86);
    quill(s,i%2 ? t.plate : t.dark,t.trim,[x+k*.032,.086,-.191],[x+k*.108,-.229+i*.016,-.195+i*.016],.073);
  }
  if (t.set !== "pvp") gem(s,t,x,.023,-.243,.056);
}

function shaman(s: Sculpt, d: number, t: ArmorTheme) {
  const x = .095*d;
  if (t.set === "molten") {
    for (const [q,y,z,r] of [[.031,.312,.074,.105],[.202,.212,-.065,.104],[.049,.177,-.101,.086]]) {
      const a=q*d;
      s.loft(t.dark,[[.061,r*1.2,r,a,z],[y-.033,r,r,a,z],[y,r*.72,r*.78,a,z]],7,.82);
      s.loft(t.glow,[[y-.047,r*1.04,r*1.04,a,z],[y-.021,r*1.019,r*.994,a,z]],7,.82);
      flame(s,t,a,y,z,.048,d);
    }
  } else if (t.set === "naxx") {
    for (const k of both) {
      quill(s,t.trim,t.plate,[x,.081,-.125],[x+k*.191,.423,.013],.083);
      s.tube(t.trim,[[x+k*.139,.145,-.232],[x+k*.14,-.097,-.219],[x+k*.096,-.205,-.253]],[.024,.016,.001]);
    }
    s.plate(t.dark,[[x-.127,.219],[x,.321],[x+.127,.219],[x+.108,-.027],[x,-.128],[x-.108,-.027]],-.231,.078);
    for(const k of both) {
      s.tube(t.trim,[[x,.124,-.267],[x+k*.122,.241,-.269]],[.02,.04]);
      s.orb(t.glow,[x+k*.064,.097,-.273],[.044,.021,.012],[0,0,.41*k]);
      s.tube(t.light,[[x+k*.041,.053,-.27],[x+k*.039,-.062,-.275]],[.018,.001]);
    }
    gem(s,t,x,.024,-.276,.033);
  } else if (t.set === "pvp") {
    s.loft(t.cloth,[[.074,.12,.138,x],[.279,.16,.154,x]],12);
    for (let i=0;i<10;i++) {
      const a=tau*i/10, b=a+tau/20, c=a+tau/10;
      s.tube(t.trim,[[x+.128*Math.cos(a),.103,.144*Math.sin(a)],[x+.163*Math.cos(b),.269,.161*Math.sin(b)],[x+.128*Math.cos(c),.103,.144*Math.sin(c)]],.008,5,1);
    }
    s.loft(t.trim,[[.261,.172,.165,x],[.296,.171,.165,x]],12);
    s.loft(t.plate,[[.294,.134,.133,x],[.299,.133,.132,x]],12);
    for (const q of both) {
      const u=x+.101*q;
      s.tube(t.glow,[[u,.3,0],[u+.034*q,.367,-.024],[u-.008*q,.385,-.02],[u+.069*q,.507,0]],[.012,.025,.02,.001],5,1);
    }
  } else {
    const spiral = (z: number) => Array.from({length: 25},(_,i):Point=>{
      const a=i*.336, r=.035+i*.0066;
      return [x+d*Math.cos(a)*r,.256+Math.sin(a)*r,z-.046*Math.cos(a)];
    });
    s.tube(t.plate,spiral(.024),Array.from({length:25},(_,i)=>.067*Math.sin(Math.PI*(i+1)/26)),10);
    s.tube(t.glow,spiral(-.021),.014);
    for (let i=0;i<3;i++) s.orb(t.light,[x+d*(.111+i*.055),.399-i*.048,.006],[.029,.038,.03]);
    gem(s,t,x,.242,-.059,.053);
  }
  if (t.set !== "naxx") {
    for (const k of both) s.tube(t.trim, [[x,.115,-.206],[x+.108*k,.044,-.211],[x+.166*k,-.106,-.193]],[.032,.021,.006]);
    gem(s,t,x,.038,-.243,.063);
  }
}

function warlock(s: Sculpt, d: number, t: ArmorTheme) {
  const x=d*.089;
  if (t.set === "waves") {
    s.orb(t.dark,[x,.231,0],[.143,.151,.142]);
    arc(s,t.trim,x,.233,-.084,.124,.012);
    s.orb(t.glow,[x,.237,-.143],[.047,.048,.016]);
    for(let i=0;i<5;i++) {
      const px=x+(i-1.6)*d*.08;
      s.tube(i%2?t.plate:t.cloth,[[x,.115,0],[px,.196,-.076],[px+.053*d,.057,-.199],[px,-.143,-.203],[px+d*.048,-.26-.063*(i%2),-.169],[px+d*.102,-.191,-.133]], [.036,.063,.044,.031,.015,.001],9,4);
      s.orb(t.glow,[px+.041*d,.024,-.239],[.021,.028,.013]);
    }
    return;
  }
  for(const k of both) {
    const pvp = t.set==="pvp";
    const tip = pvp ? .53 : .407;
    const path: Point[] = [[x+k*.093,.056,.067],[x+k*.157,.201,0],[x+k*(pvp?.195:.147),.326,-.035],[x+k*(pvp?.121:.058),tip,-.087]];
    s.tube(pvp?t.trim:t.dark,path,[.082,.071,.036,.001],11,4);
    s.tube(pvp?t.dark:t.trim,path.slice(0,2),[.088,.074],10,1);
    s.tube(t.glow,[[x+k*.144,.166,-.077],[x+k*.154,.218,-.068]], [.019,.011]);
  }
  if (t.set === "naxx") {
    s.orb(t.dark,[x,.221,-.08],[.174,.135,.099]);
    s.orb(t.glow,[x,.225,-.139],[.135,.098,.064]);
    s.orb(t.dark,[x,.227,-.197],[.028,.092,.012]);
    s.orb(t.light,[x-.034,.279,-.197],[.018,.018,.01]);
    for(const i of both) s.tube(t.trim, [[x-.161,.211,-.157],[x,.225+i*.116,-.151],[x+.16,.215,-.157]],[.008,.021,.005],7,5);
  } else if (t.set === "molten") {
    flame(s,t,x,.116,-.087,.067,d);
    s.orb(t.dark,[x,.055,-.211],[.174,.124,.049]);
    s.orb(t.glow,[x,.062,-.242],[.148,.063,.028]);
    for (let i=-2;i<=2;i++) for (const sign of both) {
      const a=x+i*.055;
      s.tube(t.trim,[[a,.062+.087*sign,-.251],[a,.062+(.014-(i%2)*.021)*sign,-.284]], [.032,.001],6);
    }
  } else {
    for (let i=0;i<3;i++) {
      const a=x+(i-1)*.063;
      s.tube(t.plate, [[a,.081,-.16],[a,.192,-.133],[x+(i-1)*.134,.348-.062*(i%2),-.07]], [.042,.051,.001]);
    }
    gem(s,t,x,.089,-.24,.099);
    for(const i of both) s.tube(t.trim,[[x+.116*i,.099,-.22],[x+.143*i,-.028,-.22],[x+.089*i,-.199,-.214]],[.049,.029,.001]);
  }
}


// Attach to the skirt joint so the heraldry follows running, jumps and mounts.
// A tapered overskirt and matching rear panel keep each reward readable from
// the player's usual camera behind the character.
export function casterRobe(root: TransformNode, t: ArmorTheme) {
  const s = new Sculpt(root, t.set + "-tabard");
  const width = t.kind === "warlock" ? .19 : t.kind === "mage" ? .173 : .134;
  const depth = t.kind === "warlock" ? .393 : t.kind === "mage" ? .36 : t.kind === "druid" ? .316 : .333;
  const bottom = t.set === "pvp" ? .1 : .141;
  const silk = t.set === "pvp" ? t.cloth : t.dark;
  for (const f of both) {
    const z = f*depth;
    const p = (a:number, y:number, inset = 0):Point => [a*width, y, z + f*(inset - Math.max(0, y-.283)*.21)];
    const hem = t.set === "waves" ? .22 : t.set === "naxx" ? .31 : .236;
    // Grounding the seam under the buckle also hides the transition to the belt.
    s.loft(silk, [[bottom,.006,.003,0,z],[hem,width,.018,0,z],[.47,width*.86,.019,0,p(0,.47)[2]],
      [.66,width*.64,.015,0,p(0,.66)[2]]], 10, .53);
    for(const d of both) {
      s.tube(t.trim,[p(0,bottom),p(d,hem),p(d*.86,.47),p(d*.64,.66)],[.01,.016,.013,.01],7,1);
      const side = d*(t.kind === "warlock" ? .41 : .336);
      const a:Point=[side*.54,.64,f*.17], b:Point=[side*1.03,.181,f*.141];
      quill(s,t.plate,t.trim,a,b,.065,.016*f);
      if (t.set === "molten") {
        s.tube(t.glow, [p(0,.197,.028), p(d*.61,.331,.029), p(d*.42,.346,.028), p(d*.67,.477,.026)],
          [.003,.017,.007,.002], 6, 1);
      } else if (t.set === "naxx") {
        s.tube(t.plate,[p(d*.96,.316),p(d*.65,.223),p(d*.81,.095)], [.029,.031,.001]);
        s.tube(t.glow,[p(d*.68,.488,.025),p(d*.26,.381,.036),p(d*.46,.305,.029)], [.004,.011,.002]);
      } else if (t.set === "pvp") {
        for(let i=0;i<2;i++){
          const y = .188+.06*i;
          s.tube(t.trim,[p(0,y,.022),p(d*.79,y+.074,.023)],[.014,.009],6);
        }
        quill(s,t.trim,t.light,p(0,.333,.028),p(d*.76,.539,.027),.025,.006);
      } else {
        for(let i=0;i<3;i++) {
          const y=.223+i*.061;
          s.tube(i===1 ? t.glow : t.trim,[p(0,y,.024),p(d*.446,y+.064,.019),p(d*.831,y+.038,.02)], [.004,.01,.004],6,3);
        }
      }
    }
    const y = t.set==="pvp" ? .44 : .396;
    s.orb(t.trim,p(0,y,.026),[.046,.072,.021],undefined,8);
    s.orb(t.glow,p(0,y,.039),[.034,.052,.026],undefined,8);
  }
  s.finish();
}
