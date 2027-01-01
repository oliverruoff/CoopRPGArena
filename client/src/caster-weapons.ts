import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import type { ArmorTheme } from "./armor-sets";
import { arc, branch, crystal, flame, gem, quill } from "./caster-armor";

const sides = [-1, 1];
const tau = Math.PI * 2;

function star(s: Sculpt, t: ArmorTheme, y: number, z: number, r: number, n = 8) {
  for (let i=0; i<n; i++) {
    const a = i*tau/n, h = r * (i%2 ? .72 : 1);
    quill(s,t.trim,t.light,[0,y,z],[h*Math.cos(a),y+h*Math.sin(a),z],r*.14,.009);
  }
  gem(s,t,0,y,z-.02,r*.31);
}

function haft(s: Sculpt, t: ArmorTheme, bottom: number, top: number) {
  s.loft(t.dark, [[bottom,.004,.004],[bottom+.085,.038,.038],[-.12,.025,.025],[.12,.028,.028],
    [top-.042,.039,.037],[top,.072,.062]],12);
  for (const y of [bottom+.083,-.119,.124,top-.084,top-.024]) {
    const r = y > .14 ? .058 : .046;
    s.loft(t.trim,[[y-.014,r,r],[y+.009,r,r],[y+.016,r*.81,r*.81]],10);
  }
  s.orb(t.glow,[0,bottom+.041,0],[.035,.051,.035]);
  const turns = t.set === "waves" ? 1 : 2;
  for (const d of sides) {
    const braid=Array.from({length: 21},(_,i):Point=>{
      const a=i/20*turns*tau;
      return [.037*Math.cos(a)*d,.135+i/20*(top-.141),.037*Math.sin(a)*d];
    });
    s.tube(d>0 ? t.plate : t.glow,braid,d>0?.015:.007,6,1);
  }
}

// Each offhand has its own profile, clasps, ornament and spine.
function grimoire(left: TransformNode, t: ArmorTheme) {
  const holy=t.kind==="priest", warlock=t.kind==="warlock";
  const s=new Sculpt(left,holy?"book":"spellbook");
  const w=warlock?.156:.141, h=holy?.226:.189, b=t.set==="pvp"?.049:.016;
  const panel=(c:string, x:number, y:number, z:number, depth:number) =>
    s.plate(c,[[-x+b,y],[x-b,y],[x,y-b],[x,-y+b],[x-b,-y],[-x+b,-y],[-x,-y+b],[-x,y-b]],z,depth);
  panel(t.plate,w,h,-.086,.034);
  panel(holy?"#fff0c1":"#d6a47d",w-.012,h-.006,-.145,.097);
  panel(t.dark,w,h,-.21,.036);
  s.loft(t.plate,[[-h,.036,.089,-w+.012,-.145],[h,.036,.089,-w+.012,-.145]],10);
  for(const d of sides){
    s.tube(t.trim,[[-w-.002,d*(h-.044),-.061],[-w-.015,d*(h-.044),-.218],[-w+.067,d*(h-.044),-.241]],.016,6,1);
    s.tube(t.trim,[[d*(w-.027),h-.058,-.239],[d*(w-.026),.019,-.239],[d*(w-.027),-h+.049,-.239]],.008,6,1);
  }
  const z = -.252;
  if (t.set==="molten") {
    for(const d of sides) {
      quill(s,t.plate,t.trim,[0,-.119,z],[d*.098,.099,z],.05);
      flame(s,t,d*.061,.012,z-.02,.022,d);
    }
    flame(s,t,0,-.061,z-.042,.046,1);
  } else if(t.set==="naxx") {
    for(const d of sides) {
      s.tube(t.trim,[[d*.068,.081,z],[d*.114,.187,z],[d*.075,.257,z+.039]],[.034,.021,.002]);
      s.tube(t.trim,[[d*.092,-.041,z],[d*.079,-.139,z],[d*.096,-.219,z]],[.021,.014,.001]);
    }
    arc(s,t.trim,0,.001,z,.094,.013);
    gem(s,t,0,0,z,.064);
  } else if(t.set==="pvp") {
    star(s,t,.03,z,.128,8);
    for(const d of sides) {
      const px=d*.049;
      s.plate(t.cloth,[[px-.027,-.093],[px+.027,-.093],[px+.031,-.276],[px,-.239],[px-.027,-.266]],z,.017);
    }
  } else {
    arc(s,t.glow,0,0,z,.103,.008);
    arc(s,t.trim,0,.008,z,.086,.011,1.14,5.63);
    for(let i=0;i<5;i++){
      const a=tau*i/5;
      s.orb(t.light,[.104*Math.cos(a),.103*Math.sin(a),z],[.017,.017,.017],undefined,8);
    }
    gem(s,t,.018,.02,z,.04);
  }
  if (warlock) {
    for(const d of sides) s.tube(t.trim,[[d*.096,.045,-.298],[d*.112,-.088,-.281],[d*.037,-.145,-.299]],[.029,.023,.002]);
  } else if (holy) {
    for(const d of sides) quill(s,t.trim,t.light,[.081*d,.113,-.188],[.163*d,.275,-.177],.037);
  }
  const book=s.finish();
  book.position.y=.044;
  book.rotation.set(.16,.29,.145);
}

function magus(right: TransformNode, t: ArmorTheme) {
  const s = new Sculpt(right,"staff");
  haft(s,t,-.736,.584);
  if(t.set==="molten"){
    // The open cradle splits around a burning prism.
    for(const d of sides) {
      s.tube(t.plate,[[0,.537,0],[d*.113,.696,0],[d*.219,.86,0],[d*.156,1.097,0]],[.074,.089,.057,.001],10,3);
      s.tube(t.trim,[[0,.512,-.04],[d*.128,.692,-.089],[d*.231,.854,-.046],[d*.145,1.112,0]],[.019,.026,.014,.001]);
      flame(s,t,d*.19,.865,0,.039,d);
    }
    crystal(s,t,0,.907,0,.118,.254,0);
    gem(s,t,0,.593,-.07,.062);
  } else if(t.set==="naxx"){
    for(const d of sides){
      crystal(s,t,d*.13,.773,0,.071,.241,d*.094);
      crystal(s,t,d*.066,.691,-.057,.05,.22,d*.038);
      s.tube(t.trim,[[d*.019,.566,0],[d*.169,.74,-.034],[d*.302,.856,.027]], [.029,.038,.002]);
    }
    crystal(s,t,0,.888,0,.113,.322,0);
    s.loft(t.trim,[[.571,.061,.061],[.666,.126,.118],[.695,.115,.115]],9);
    gem(s,t,0,.661,-.119,.044);
  } else if(t.set==="pvp"){
    for (const d of sides) {
      const path:Point[]=[[0,.501,0],[d*.215,.821,0],[0,1.124,0]];
      s.tube(t.dark,path,.051,8,1);
      s.tube(t.trim,path.map(([x,y]):Point=>[x,y,-.049]),.018,6,1);
      quill(s,t.plate,t.light,[d*.126,.714,-.023],[d*.293,1.019,.02],.068);
      quill(s,t.trim,t.glow,[d*.029,.524,-.046],[d*.308,.783,.011],.046);
    }
    star(s,t,.821,0,.191,8);
    gem(s,t,0,1.139,0,.05);
  } else {
    arc(s,t.trim,0,.846,0,.242,.023);
    arc(s,t.glow,0,.846,0,.20,.009);
    arc(s,t.plate,0,.846,.013,.144,.012,0,tau,.62);
    s.orb(t.glow,[0,.846,0],[.092,.092,.092]);
    s.tube(t.trim,[[-.298,.757,0],[-.112,.782,-.111],[.124,.88,-.146],[.304,.953,0]],[.001,.013,.017,.002],7,4);
    for(let i=0;i<6;i++) {
      const a=i*tau/6;
      gem(s,t,.239*Math.sin(a),.846+.239*Math.cos(a),-.021,.034);
    }
  }
  s.finish().rotation.set(-.047,-.18,-.21);
}

function oracle(right: TransformNode,t: ArmorTheme) {
  const s = new Sculpt(right,"censer");
  if (t.set==="naxx") {
    // Suspended sanctuary lantern with three candle flames.
    for(const d of sides){
      s.tube(t.trim,[[0,0,0],[d*.136,-.289,0],[d*.118,-.437,0],[0,-.577,0]], [.011,.019,.022,.005],7,1);
      gem(s,t,d*.12,-.416,0,.036);
    }
    s.loft(t.plate,[[-.548,.02,.02],[-.436,.139,.129],[-.394,.166,.152]],12);
    s.loft(t.trim,[[-.409,.17,.158],[-.386,.163,.152]],12);
    for (const i of [-1,0,1]) {
      const y=-.203-.076*Math.abs(i);
      s.tube(t.trim,[[i*.084,-.406,0],[i*.084,y,0]],.031);
      flame(s,t,i*.084,y,0,.029,i || 1);
    }
    s.tube(t.dark,[[0,-.076,0],[0,.14,0]],.025);
    star(s,t,.168,0,.095);
  } else {
    haft(s,t,-.276,.424);
    if(t.set==="molten") {
      arc(s,t.plate,0,.591,.02,.155,.029);
      star(s,t,.591,0,.25,12);
      for(const d of sides) quill(s,t.trim,t.glow,[d*.051,.364,0],[d*.314,.61,.039],.041);
      flame(s,t,0,.728,0,.041,1);
    } else if(t.set==="pvp") {
      s.loft(t.plate,[[.362,.045,.045],[.502,.127,.127],[.668,.126,.126],[.727,.009,.009]],10);
      for(let i=0;i<8;i++) {
        const a=i*tau/8;
        const p=(r:number,y:number):Point=>[r*Math.cos(a),y,r*Math.sin(a)];
        s.tube(t.trim,[p(.048,.385),p(.18,.495),p(.194,.641),p(.117,.766)], [.016,.048,.045,.002],7,1);
        s.orb(t.glow,p(.2,.589),[.034,.034,.034],undefined,9);
      }
      gem(s,t,0,.753,0,.061);
    } else {
      s.tube(t.trim,[[.113,.404,0],[-.066,.432,0],[-.162,.579,0],[-.092,.721,0],[.112,.81,0]], [.007,.053,.065,.044,.001],13,5);
      arc(s,t.glow,0,.592,0,.173,.013,1.38,4.981);
      star(s,t,.573,-.015,.116);
      for(const d of sides) s.orb(t.light,[d*.137,.72,.034],[.023,.024,.021]);
    }
  }
  s.finish().rotation.z = -.286;
}


function grove(left:TransformNode, right:TransformNode, t:ArmorTheme) {
  const s=new Sculpt(right,"moon-sickle");
  const bulb=new Sculpt(left,"bloom");
  const path:Point[]=[[.042,-.729,0],[-.029,-.478,0],[0,0,0],[.022,.244,0],[-.04,.42,.012],[0,.612,0]];
  s.tube(t.plate,path,[.008,.041,.039,.037,.048,.083],11,4);
  s.tube(t.trim,path.map(([x,y,z]):Point=>[x-.021,y,z-.026]),[.002,.013,.008,.012,.014,.026],7,4);
  for(const d of sides){
    quill(s,t.cloth,t.trim,[.01,-.636,0],[.132*d,-.295,0],.039);
    quill(bulb,t.plate,t.trim,[0,0,0],[d*.148,.168,.026],.051);
  }
  if(t.set==="molten"){
    for(const i of [0,1,2,3,4,5,6,7]) {
      const a=i*tau/8;
      quill(s,i%2?t.cloth:t.plate,t.trim,[0,.796,.054],[.28*Math.cos(a),.806+.324*Math.sin(a),.056],.086);
      quill(bulb,t.plate,t.light,[0,.032,0],[.169*Math.cos(a),.183,.162*Math.sin(a)],.056);
    }
    arc(s,t.trim,0,.814,-.05,.136,.021);
    s.orb(t.glow,[0,.814,-.065],[.13,.13,.099]);
    flame(s,t,0,.823,-.134,.064,1);
    flame(bulb,t,0,.101,0,.081,-1);
  } else if(t.set==="pvp") {
    // Falcon in flight, with a matching feather fan at the wrist.
    for(const d of sides){
      for(let i=0;i<4;i++){
        quill(s,i%2?t.plate:t.cloth,t.trim,[0,.613,0],[d*(.326-.043*i),.812+.123*i,.041],.062);
        quill(bulb,i%2?t.trim:t.plate,t.glow,[0,.052,0],[d*(.206-.034*i),.142+.071*i,.04],.045);
      }
      s.tube(t.trim,[[0,.621,0],[.161*d,.776,-.021],[d*.217,.951,-.012]], [.05,.036,.004]);
    }
    s.orb(t.dark,[0,.82,-.012],[.099,.137,.084]);
    for(const d of sides) s.orb(t.glow,[d*.044,.86,-.091],[.036,.016,.017],[0,0,.5*d]);
    s.tube(t.trim,[[0,.818,-.024],[0,.788,-.166],[0,.721,-.136]],[.05,.042,.001]);
    gem(bulb,t,0,.159,-.029,.065);
  } else {
    const reef=t.set==="waves";
    for(const d of sides){
      branch(s,t,d,d*.049,.54,0,.505);
      if (reef){
        for(let i=0;i<3;i++) {
          const x=d*(.049+i*.038);
          quill(bulb,i%2?t.plate:t.trim,t.glow,[0,.051,.003],[x,.185,.04*i],.037);
        }
      } else {
        s.tube(t.trim,[[d*.126,.79,.03],[d*.202,.912,.016],[d*.311,.947,0]],[.021,.016,.001]);
        s.tube(t.dark,[[0,.034,0],[d*.108,.179,0],[d*.129,.288,.025],[d*.063,.389,.036]],[.033,.052,.025,.001]);
      }
    }
    if(reef){
      arc(s,t.trim,0,.806,0,.163,.016);
      s.orb(t.light,[0,.806,0],[.124,.124,.124]);
      s.orb(t.glow,[.053,.851,-.071],[.059,.059,.059]);
      bulb.orb(t.glow,[0,.241,0],[.114,.114,.114]);
      for(let i=0;i<5;i++){
        const a=i*tau/5;
        bulb.orb(t.light,[.14*Math.sin(a),.261+.072*Math.sin(a),.14*Math.cos(a)],[.018,.018,.018]);
      }
    } else {
      crystal(s,t,0,.83,-.072,.107,.194,0);
      crystal(bulb,t,0,.218,0,.071,.133,0);
      for(const d of sides) quill(s,t.plate,t.glow,[.119*d,.764,.036],[.311*d,.666,.048],.06);
    }
    gem(s,t,0,.577,-.073,.063);
  }
  bulb.finish();
  s.finish().rotation.z=-.242;
}

function abyss(right: TransformNode,t: ArmorTheme) {
  const s=new Sculpt(right,"soul-lantern");
  haft(s,t,-.736,.541);
  if(t.set==="molten") {
    // Curved charred scythe with a serrated inner edge.
    const rib:Point[]=[[-.103,.517,0],[.016,.826,0],[.238,.948,0],[.436,.937,0],[.61,.812,0]];
    s.tube(t.plate,rib,[.019,.098,.107,.076,.002],10,5);
    s.tube(t.trim,rib.map(([x,y,z],i)=>[x,y+(i===4?0:.069),z]), [.008,.046,.039,.024,.002],9,5);
    s.tube(t.glow,rib.map(([x,y,z],i)=>[x,y-(i===4?0:.062),z-.041]), [.005,.031,.046,.029,.001],9,5);
    for(let i=0;i<3;i++){
      const x=.079+.126*i;
      s.tube(t.trim,[[x,.876,-.034],[x+.053,.726+.046*i,-.041]],[.041,.001],8);
    }
    flame(s,t,0,.916,0,.055,1);
    gem(s,t,.026,.841,-.124,.096);
  } else if(t.set==="naxx"){
    for(const d of sides) {
      s.tube(t.trim,[[0,.517,0],[.216*d,.758,0],[.168*d,.954,0],[.051*d,1.083,0]],[.06,.062,.032,.002],11,4);
      quill(s,t.dark,t.glow,[d*.133,.62,0],[d*.319,.937,0],.066);
    }
    s.orb(t.dark,[0,.789,0],[.198,.161,.128]);
    s.orb(t.glow,[0,.797,-.075],[.176,.108,.086]);
    s.orb(t.dark,[0,.797,-.15],[.046,.102,.018]);
    s.orb(t.light,[-.053,.86,-.146],[.024,.024,.021]);
    for(const d of sides) s.tube(t.trim,[[-.183,.79,-.116],[0,.79+.131*d,-.108],[.183,.79,-.116]],[.004,.024,.003],7,4);
  } else if(t.set==="pvp"){
    for(const d of sides) {
      s.tube(t.trim,[[0,.506,0],[.148*d,.654,0],[.209*d,.971,.03],[.303*d,1.058,0]],[.042,.05,.024,.001],9,2);
      quill(s,t.plate,t.glow,[d*.067,.537,0],[d*.336,.809,.048],.084);
      quill(s,t.dark,t.trim,[0,.624,-.014],[d*.19,1.059,.038],.062);
      gem(s,t,d*.156,.742,-.057,.04);
    }
    crystal(s,t,0,.904,0,.086,.286,0);
    s.tube(t.trim,[[0,.523,0],[0,.806,0]],[.047,.025]);
    gem(s,t,0,.614,-.067,.084);
  } else {
    // A black pearl carried by a curling, asymmetric cluster of tentacles.
    s.orb(t.dark,[0,.82,0],[.163,.169,.162]);
    arc(s,t.glow,0,.82,-.114,.114,.011);
    star(s,t,.82,-.168,.062,4);
    for(let i=0;i<6;i++) {
      const a=i*tau/6, d=Math.cos(a), z=Math.sin(a);
      const y=.932+.148*Math.sin(a*2+.48);
      s.tube(t.plate,[[0,.487,0],[.181*d,.693,.179*z],[.248*d,.814,.252*z],[.18*d,y,.163*z],[.241*d,y+.048,.191*z]],
        [.041,.071,.042,.017,.002],9,4);
      for(let j=0;j<3;j++) s.orb(t.glow,[d*(.235+j*.031),.713+.044*j,z*(.225+j*.029)],[.016,.019,.016],undefined,8);
    }
  }
  s.finish().rotation.z=t.set==="molten" ? -.154 : -.227;
}

export function casterWeapons(t: ArmorTheme, left: TransformNode, right: TransformNode) {
  if (t.kind==="druid") return grove(left,right,t);
  grimoire(left,t);
  if (t.kind==="mage") magus(right,t);
  else if (t.kind==="priest") oracle(right,t);
  else abyss(right,t);
}
