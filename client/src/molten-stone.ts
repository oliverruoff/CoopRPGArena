import type { Forge, V } from "./molten-forge";

const garr = "mc_12057", sworn = "mc_12099", breaker = "mc_11665";
const elemental = "mc_12076", reaver = "mc_12100", surger = "mc_12101";
const golemagg = "mc_11988", giant = "mc_11658", destroyer = "mc_11659";
const coal = "#170f20", hot = "!#ffe689", brass = "#db8637", gold = "#ffc560";
const sides = [-1, 1], { cos, sin, PI } = Math;

// Obsidian, exposed stone, chipped edges, hot seams, crystal heart, bindings.
const colours: Record<string, string[]> = {
  [garr]:      ["#252038", "#4d435b", "#958293", "!#ff5612", "!#ffba29", "#995121"],
  [sworn]:     ["#481c21", "#9d3e2d", "#d66536", "!#ff5707", "!#ffcf47", "#52283a"],
  [breaker]:   ["#302535", "#594454", "#916564", "!#ff4519", "!#ff9828", "#97572e"],
  [elemental]: ["#673027", "#bb542b", "#e98636", "!#ff920f", "!#fff07b", "#613344"],
  [reaver]:    ["#38152e", "#6e2941", "#b25252", "!#ff392e", "!#ff9750", "#814434"],
  [surger]:    ["#202639", "#3b5064", "#6d96a6", "!#ff5715", "!#6eebef", "#986536"],
  [golemagg]:  ["#2c1924", "#562b30", "#a74d39", "!#ff3606", "!#ffab12", "#ac4e25"],
  [giant]:     ["#492026", "#99482d", "#d27b48", "!#ff6807", "!#ffd04b", "#583544"],
  [destroyer]: ["#271e2b", "#503244", "#825361", "!#fb2111", "!#ff7935", "#a84d31"],
};

/** Stone plates are cut around a single skeleton in its bind pose. */
export function sculptStone(f: Forge, kind: string) {
  const [shale, basalt, chip, lava, jewel, trim] = colours[kind];
  const boss = kind === garr || kind === golemagg;
  const tall = kind === giant || kind === destroyer || kind === golemagg;
  const king = kind === golemagg;
  const { gem, rod, pipe, tri, quad, band } = f;

  // An irregular, bevelled basalt block. A tilted seam splits into branching
  // slivers across the front facets. Each cut lies on the actual stone face.
  function crag(b: number, [x,y,z]: V, [w,h,d]: V, seed: number, split = false) {
    const n = boss ? 9 : 7;
    const base: V[] = [], waist: V[] = [], ridge: V[] = [], top: V[] = [];
    for(let i=0; i<n; i++) {
      const a = i*2*PI/n + .12*sin(seed) - PI/2;
      const radius = 1+.08*sin(i*7.8+seed);
      const u = w*cos(a)*radius, v = d*sin(a)*radius;
      const tilt = sin(a*2+seed);
      base.push([x+u*.64, y-h*(.81+.13*tilt), z+v*.63]);
      waist.push([x+u, y-h*(.34+.16*tilt), z+v]);
      ridge.push([x+u*.94, y+h*(.53+.15*tilt), z+v*.95]);
      top.push([x+u*.59+.12*w*cos(seed), y+h*(.86+.09*tilt), z+v*.57]);
    }
    for(let i=0; i<n; i++) {
      const j = (i+1)%n;
      const side = i%3===0 ? shale : basalt;
      tri(b, shale, base[j], base[i], [x, y-h, z]);
      quad(b, shale, base[i], base[j], waist[j], waist[i]);
      tri(b, side, waist[i], waist[j], ridge[j]);
      tri(b, i%3===2 ? shale : basalt, waist[i], ridge[j], ridge[i]);
      quad(b, i%3===1 ? basalt : chip, ridge[i], ridge[j], top[j], top[i]);
      tri(b, i%2 ? basalt : chip, top[i], top[j], [x, y+h, z]);
    }
    if(split) {
      const seam = [top[1], ridge[1], waist[0], base[0]];
      pipe(b, lava, seam, [0,w*.052,w*.072,0], 4);
      pipe(b, jewel, [ridge[1], ridge[0], waist[n-1]], [w*.027,w*.035,0], 4);
    }
  }

  // Raised armour with chamfered gold edges and a central ridge.
  function plate(b:number, s:number, outline:[number,number][], z:number, depth:number, hue:string, edge=trim) {
    const x = outline.reduce((a,p)=>a+p[0],0)/outline.length;
    const y = outline.reduce((a,p)=>a+p[1],0)/outline.length;
    const rim = outline.map(([u,v]):V=>[s*u,v,z]);
    const bevel = outline.map(([u,v]):V=>[s*(u*.87+x*.13),v*.87+y*.13,z-depth*.62]);
    for(let i=0;i<rim.length;i++) {
      const j=(i+1)%rim.length;
      quad(b,edge,rim[i],rim[j],bevel[j],bevel[i]);
      tri(b,hue,bevel[i],bevel[j],[x*s,y,z-depth]);
      tri(b,shale,rim[i],rim[j],[x*s,y,z+.024]);
    }
  }

  // Inset jewels are readable from the combat camera as well as head-on.
  function heart(b:number, [x,y,z]:V, r:number, colour=jewel) {
    const rim: V[] = [[x,y+r*1.35,z],[x+r,y,z],[x,y-r*1.35,z],[x-r,y,z]];
    const stone = rim.map(([u,v]):V=>[x+(u-x)*.76,y+(v-y)*.77,z-r*.24]);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(b, i===1 || i===2 ? trim : gold, rim[i],rim[j],stone[j],stone[i]);
      tri(b, [hot,colour,lava,colour][i], stone[i],stone[j],[x,y,z-r*.82]);
    }
  }

  function fang(b:number, p:V, bend:V, tip:V, radius:number, light=false) {
    pipe(b,light ? chip : shale,[p,bend,tip],[radius,radius*.61,0],6);
    if(boss || light) rod(b,light ? jewel : trim,p,bend,radius*1.06,radius*.67,6);
  }

  function mask() {
    const b=6, y=tall ? .809 : .718, z=tall ? -.148 : -.18;
    const w=kind===surger ? .118 : tall ? .137 : .148;
    crag(b,[0,y,z],[w,.142,.123],13);
    crag(b,[0,y-.078,z-.04],[w*.83,.066,.094],19);
    plate(b,1,[[-w*.92,y-.021],[-w*.62,y+.066],[0,y+.11],[w*.62,y+.066],
      [w*.92,y-.021],[0,y-.073]],z-.085,.047,coal,shale);
    if(kind===elemental || kind===breaker) {
      // The unbound elemental has a sun for a face. Its heavier counterpart
      // peers through a narrow aperture in a riveted iron visor.
      const bare=kind===elemental;
      const radius=bare ? .106 : .078;
      const center:V=[0,y,z-.139];
      gem(b,trim,center,[radius*1.25,radius*1.3,.049],8,4);
      gem(b,bare ? lava : coal,[0,y,z-.172],[radius,radius,.038],8,4);
      gem(b,jewel,[0,y,z-.205],[radius*.76,radius*.65,.024],9,4);
      gem(b,bare ? hot : lava,[0,y,z-.227],[radius*.17,radius*.46,.016],6,4);
      for(const s of sides) {
        if(bare) {
          fang(b,[s*.064,y+.061,z],[s*.142,y+.094,z],[s*.209,y+.173,z+.089],.051,true);
        }else{
          plate(b,s,[[.064,y+.093],[.161,y+.064],[.152,y-.062],[.062,y-.121]],
            z-.145,.031,shale,chip);
          for(const d of sides) gem(b,brass,[s*.119,y+d*.042,z-.169],[.012,.013,.012],5,3);
        }
      }
      return;
    }
    // The broken jaw holds a glowing furnace behind two rows of teeth.
    const jaw=z-.131;
    const grille=king || kind===sworn || kind===surger;
    if(grille) {
      plate(b,1,[[-.079,y-.031],[0,y-.052],[.079,y-.031],[.067,y-.108],
        [0,y-.161],[-.067,y-.108]],jaw,.039,coal,king ? gold : trim);
      for(let i=-2;i<=2;i++){
        const x=i*.021;
        rod(b,kind===surger ? jewel : lava,[x,y-.061,jaw-.039],[x*.86,y-.136+Math.abs(x),jaw-.039],.006,.002,5);
      }
    }else{
      plate(b,1,[[-.079,y-.041],[0,y-.067],[.079,y-.041],[.057,y-.088],
        [0,y-.103],[-.057,y-.088]],jaw,.014,lava,coal);
    }
    for(const s of sides) {
      const point=(x:number,v:number,t:number):V=>[x*s,y+v,z+t];
      gem(b,jewel,point(.05,.005,-.132),[.044,.018,.018],6,3,[0,s*.14,s*.34]);
      gem(b,hot,point(.034,0,-.146),[.012,.011,.008],5,3);
      plate(b,s,[[.005,y+.023],[.063,y+.078],[w*1.07,y+.066],[w*.7,y+.033],
        [.018,y+.01]],z-.133,.027,king ? trim : basalt,boss ? gold : chip);
      plate(b,s,[[.083,y-.007],[w,y+.021],[w*.87,y-.08],[.046,y-.134]],
        z-.093,.031,shale,boss ? brass : chip);
      if(!grille) for(const u of [.024,.051]) {
        rod(b,shale,point(u,-.055,-.146),point(u*.81,-.081,-.15),.012,0,4);
      }
      if(boss || kind===destroyer || kind===reaver) {
        fang(b,point(.083,-.104,-.116),point(.106,-.076,-.163),
          point(.119,-.02,-.165),.021,true);
      }
      if(kind===garr) {
        fang(b,point(.093,.069,0),point(.204,.143,.017),point(.179,.29,.069),.063);
        fang(b,point(.055,.105,.038),point(.095,.175,.064),point(.081,.24,.05),.038,true);
      }else if(king || kind===destroyer) {
        fang(b,point(.086,.042,0),point(.154,.089,-.012),point(.184,.207,.04),.048);
      }else if(kind===surger || kind===reaver) {
        fang(b,point(.081,.052,0),point(.13,.103,.119),point(.164,.127,.318),.068);
      }else if(kind===giant) {
        fang(b,point(.089,.015,.023),point(.17,.032,.011),point(.195,.126,-.035),.044,true);
      }else if(!tall) {
        fang(b,point(.064,.061,.022),point(.113,.145,.041),
          point(.132,kind===sworn ? .26 : .214,.097),.051,kind===elemental);
      }
    }
    plate(b,1,[[-.034,y+.084],[0,y+.146],[.034,y+.084],[0,y-.048]],
      z-.14,.031,boss ? trim : basalt,boss ? gold : chip);
    if(boss || kind===sworn) heart(b,[0,y+.081,z-.17],.025);
    if(kind===garr || king) {
      fang(b,[0,y+.114,z],[0,y+.191,z-.008],[0,y+.258,z+.055],.041,true);
    }
    if(kind===surger || kind===reaver) {
      const hue=kind===surger ? jewel : lava;
      pipe(b,hue,[[0,y+.115,z-.09],[0,y+.154,z+.018],[0,y+.188,z+.21]],[.015,.026,0],5);
    }
  }

  function torso() {
    const b=1;
    const shoulder=tall ? .258 : .31;
    const mid=tall ? .55 : .47;
    crag(b,[0,mid+.04,.03],[shoulder,.236,.192],3);
    crag(b,[0,mid-.094,.027],[shoulder*.77,.143,.149],7);
    for(const s of sides){
      crag(b,[s*.132,mid+.031,-.084],[shoulder*.51,.145,.103],s*2,true);
      // Staggered layers of basalt give the chest a split, ribbed profile.
      for(let i=0;i<3;i++) {
        const y=mid+.066-i*.065, x=shoulder*(.92-.094*i);
        plate(b,s,[[.029,y-.013],[x*.74,y+.034],[x,y+.078],[x*.91,y-.002],
          [x*.48,y-.054],[.053,y-.071]],-.156+i*.013,.053,
          i===0 ? basalt : shale, boss ? i===0 ? gold : trim : i===1 ? chip : trim);
        if(boss || i===0) pipe(b,lava,[[.067*s,y-.053,-.214+i*.012],
          [s*x*.59,y-.033,-.207+i*.012],[s*x*.86,y+.009,-.187+i*.012]],[.004,.008,0],4);
      }
      // Keep the rear silhouette as distinctive as the front.
      for(let i=0;i<(boss?3:2);i++) {
        const x=s*(.11+i*.057), z=.128-i*.041;
        const h=king ? 1.074 : kind===surger ? .73 : kind===giant ? .86 : .91;
        const end=kind===surger ? .49 : .24;
        fang(b,[x,mid+.085,z],[x*1.18,mid+.2,z+.045],[x*1.32,h-i*.045,end],
          .069-i*.009,boss && i===1);
      }
    }
    if(kind===giant || kind===elemental || kind===sworn || kind===reaver) {
      for(const s of sides) {
        const point=(u:number,v:number):V=>[s*u,mid+v,-.221];
        pipe(b,lava,[point(.13,.006),point(.048,-.002),point(.051,-.052),point(0,-.099)],[0,.015,.013,.006],5);
        pipe(b,jewel,[point(.027,.073),point(.054,.028),point(.011,-.031)],[0,.017,.005],5);
      }
    }else{
      const r=boss ? .082 : .066;
      gem(b,coal,[0,mid-.011,-.176],[r*1.5,r*1.65,.057],7,4);
      heart(b,[0,mid-.009,-.225],r);
    }
    if(boss) {
      for(const s of sides) for(let i=0;i<3;i++) {
        gem(b,gold,[s*(.116+.036*i),mid+.054+.022*i,-.202],[.012,.012,.012],5,3);
      }
    }
    crag(b,[0,mid+.078,.148],[.162,.18,.091],2,true);
    for(const s of sides) {
      const rune=(u:number,v:number,d:number):V=>[s*u,mid+v,d];
      pipe(b,lava,[rune(.089,.157,.197),rune(.034,.118,.24),rune(.067,.097,.238),
        rune(0,.01,.238),rune(.052,-.026,.218)],[.001,.009,.007,.006,0],4);
      if(boss) {
        pipe(b,brass,[rune(.131,.177,.16),rune(.101,.056,.222),rune(0,-.066,.221)],[.018,.011,.013],6);
      }
    }
  }

  function skirt() {
    // The floating elementals trail a tapered, fractured cone. The outer
    // fragments drift on the tail joint, independent of the shoulder swing.
    gem(0,lava,[0,.237,0],[.161,.142,.139],8,4);
    for(let i=0;i<7;i++){
      const a=i*PI*2/7, x=sin(a), z=cos(a);
      const bottom=.05+.08*(1+sin(a*2))*.5;
      pipe(8,i%2 ? shale : basalt,[[x*.137,.303,z*.125],[x*.139,.206,z*.127],
        [x*.083,bottom,z*.091]],[.086,.072,0],5);
      if(i%2 || boss) gem(8,i%3 ? chip : jewel,[x*.201,bottom+.048,z*.192],
        [.024,.041,.029],5,3,[.15,a,.47]);
    }
    rod(8,jewel,[0,.203,0],[0,.016,.051],.093,0,6);
    if(kind===garr || kind===sworn) {
      band(0,trim,[0,.285,0],[.204,.023,.174],1.09,10);
      band(0,brass,[0,.268,0],[.204,.007,.176],1.03,10);
      for(let i=-2;i<=2;i++) {
        const t=i*.62;
        gem(0,jewel,[.205*sin(t),.289,-.177*cos(t)],[.012,.018,.013],4,3);
      }
    }
  }

  function legs() {
    band(0,trim,[0,.371,0],[.184,.046,.16],1.14,10);
    for(const y of [.336,.409]) band(0,boss ? gold : chip,[0,y,0],[y*.29+.093,.008,.181],1,10);
    for(const s of sides) {
      const b=s<0 ? 4 : 5, x=s*.127;
      crag(b,[x,.285,.019],[.093,.138,.105],11,true);
      crag(b,[x*1.1,.145,.008],[.088,.131,.096],4);
      crag(b,[x*1.1,.072,-.046],[.116,.071,.149],7,true);
      for(let i=-1;i<=1;i++){
        const u=x*1.1+i*.054;
        rod(b,king ? brass : chip,[u,.054,-.138],[u,.028,-.216+.017*Math.abs(i)],.034,.009,5);
      }
      plate(b,s,[[.053,.218],[.139,.291],[.227,.219],[.197,.081],[.124,.049],[.071,.103]],
        -.084,.059,shale,king ? brass : chip);
      heart(b,[x*1.1,.192,-.142],king ? .039 : .027);
      if(king || kind===destroyer) {
        band(b,trim,[x*1.1,.103,0],[.111,.016,.118],1.06,9);
        fang(b,[x*1.56,.171,0],[x*1.99,.23,.012],[x*2.08,.296,.052],.037);
      }
    }
    plate(0,1,[[-.07,.425],[.07,.425],[.085,.319],[0,.245],[-.085,.319]],-.164,.036,
      king ? "#8f2224" : basalt,king ? gold : trim);
    heart(0,[0,.358,-.201],.039);
  }

  function pauldrons(b:number,s:number) {
    const y=tall ? .672 : .618, r=tall ? .14 : .156, x=tall ? .28 : .34;
    const p=(u:number,v:number,z:number):V=>[(x+u)*s,y+v,z];
    crag(b,p(0,0,.003),[r,r*.94,r*1.03],8,true);
    if(king || kind===sworn || kind===elemental){
      // Open chimneys vent heat from the shoulders of the Incinerator.
      const centre=p(.019,.087,0);
      band(b,shale,centre,[r*.89,.052,r*.91],.78,8);
      band(b,king ? brass : chip,p(.019,.141,0),[r*.73,.012,r*.74],1.06,8);
      band(b,lava,p(.019,.155,0),[r*.6,.009,r*.6],.97,8);
      for(let j=0;j<(king ? 7 : 4);j++){
        const a=j*2.399, u=.061*cos(a),z=.063*sin(a);
        const peak=(j%3===0 ? .297 : .232)+.043*sin(a);
        rod(b,j%2 ? chip : shale,p(u+.021,.145,z),p(u*1.41+.021,peak,z*1.36),.033,0,5);
      }
      rod(b,hot,p(.019,.156,0),p(.034,.252,.023),.052,0,6);
    }else if(kind===giant) {
      crag(b,p(.035,.107,.005),[.092,.074,.085],7);
    }else {
      const swept=kind===surger;
      const n=boss ? 5 : 3;
      for(let i=0;i<n;i++) {
        const t=i/(n-1), u=t*.154-.065;
        const d=swept ? .48-.13*t : .18-.15*t;
        const rise=swept ? .178-.061*t : .363-.159*t;
        fang(b,p(u,.065,.016),p(u+.051,.153,d*.36),
          p(.091+.166*t,rise,d),.053,boss ? i%2===1 : i===1);
      }
    }
    if(boss || kind===destroyer || kind===breaker) {
      plate(b,s,[[x-r*.83,y+.06],[x,y+.124],[x+r*.82,y+.048],[x+r*.97,y-.035],
        [x+.033,y-.122],[x-r*.62,y-.076]],-r*.74,.072,basalt,boss ? brass : trim);
      heart(b,p(.016,.01,-r*1.23),boss ? .047 : .031);
      if(boss) for(const d of sides) {
        pipe(b,gold,[p(d*.06,-.027,-.17),p(d*.074,.032,-.165),p(d*.043,.063,-.16)],[.004,.008,.002],4);
      }
    }
  }

  function arm(s:number) {
    const b=s<0?2:3;
    const wide=kind===breaker || kind===garr || king;
    const x=tall ? .397 : .447, y=tall ? .253 : .311;
    const r=wide ? .149 : kind===surger ? .108 : .129;
    const p=(u:number,v:number,z:number):V=>[(x+u)*s,y+v,z];
    pauldrons(b,s);
    const elbow=p(.004,.189,.009);
    rod(b,lava,[(tall ? .276 : .34)*s,tall ? .635 : .578,0],elbow,.089,.073,7);
    crag(b,p(-.034,tall ? .27 : .239,.022),[.101,.113,.099],-6,true);
    rod(b,basalt,elbow,p(0,.019,-.148),r*.81,r*.73,7);
    crag(b,p(-.017,0,-.172),[r,r*1.05,r*1.06],11,true);
    if(wide || kind===destroyer || kind===sworn) {
      const axis=(t:number)=>p(.002,.194-.174*t,.015-.19*t);
      rod(b,trim,axis(.11),axis(.67),r*.83,r*.98,8);
      rod(b,shale,axis(.18),axis(.57),r*.9,r*.993,8);
      for(const t of [.124,.593]) rod(b,boss ? gold : jewel,axis(t),axis(t+.054),r*(.94+.23*t),r*(.96+.23*t),8);
      if(boss) for(let i=-1;i<=1;i++){
        const a=i*.58;
        gem(b,gold,p(.124*sin(a),.128+.104*cos(a),-.063-.103*cos(a)),[.014,.016,.014],5,3);
      }
    }else{
      crag(b,p(.014,.122,-.079),[r*.94,r*.79,r*.89],5,true);
    }
    const claw=kind===reaver || kind===surger || kind===elemental;
    for(let i=-1;i<=1;i++){
      const d=i*r*.54-.017;
      const tip=p(d,-.079+Math.abs(i)*.011,-.273);
      rod(b,i===0 ? chip : basalt,p(d,.052,-.212),tip,r*.329,r*.288,6);
      if(claw) fang(b,tip,p(d,-.116,-.298),p(d,-.171,-.25),r*.24);
      else if(wide || kind===destroyer) rod(b,boss ? brass : chip,p(d,.019,-.254),
        p(d,-.023,kind===breaker ? -.389 : -.344),.033,.003,5);
    }
    gem(b,basalt,p(-r*.76,-.003,-.179),[.056,.067,.053],6,3,[.41,0,s*.56]);
    if(kind===reaver || kind===surger) {
      const blade=(u:number,v:number,z:number):V=>p(u+r*.76,v,z);
      const a=blade(0,.128,-.06), edge=blade(.091,.059,-.232);
      const tip=kind===reaver ? blade(.034,-.123,-.508) : blade(.102,.271,.173);
      tri(b,chip,a,edge,tip);
      const spine=blade(.026,-.05,-.235);
      tri(b,basalt,spine,edge,tip);
      tri(b,shale,spine,a,tip);
      rod(b,jewel,edge,tip,.017,0,4);
    }else if(boss || kind===destroyer) {
      plate(b,s,[[x-.128,y+.044],[x-.033,y+.151],[x+.094,y+.084],
        [x+.099,y-.026],[x-.103,y-.024]],-.257,.044,shale,king ? gold : trim);
      heart(b,p(-.02,.062,-.302),.044);
    }
  }

  if(tall) legs();
  else skirt();
  torso();
  for(const s of sides) arm(s);
  mask();
}
