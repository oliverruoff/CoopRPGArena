import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import type { ArmorTheme } from "./armor-sets";

const sides = [-1,1];
const gold = "m#e9b568", steel = "m#bdd8ea", iron = "m#292039";

// Kept on the original skull mesh. The prestige sets have their own helmets.
export function coronet(s: Sculpt, kind: string) {
  if (s.enchanted && kind !== "rogue") return;
  for (const d of sides) {
    const p = (x:number,y:number,z:number): Point => [x*d,y,z];
    if (kind === "warrior") {
      // Scarlet horsehair crest in a brass channel.
      s.tube(gold,[p(.03,.111,-.18),p(.03,.255,-.065),p(.03,.26,.086),p(.03,.124,.2)],[.016,.03,.027,.014],8,3);
      for (let i=0;i<6;i++) {
        const f=i/5, top=.385-.12*f*f;
        s.tube(i%2?"#af152d":"#dc3336", [p(.019,.206,-.125+.26*f),p(.035,top-.037,-.108+.37*f),
          p(.042,top,-.072+.438*f),p(.036,top-.043-.108*f,.06+.373*f)], [.025,.065,.044,.001],8,3);
      }
      s.tube("m#90452c",[p(.21,.046,-.06),p(.232,-.073,-.123),p(.167,-.198,-.169)],[.024,.039,.005],8,2);
    } else if (kind === "deathknight") {
      for (let i=0;i<3;i++) {
        s.tube(i===0?steel:"m#4c6789",[p(.154,.02-i*.05,-.088),p(.219,.093-i*.065,-.028),p(.267,.127-i*.079,.091),
          p(.248,.265-i*.118,.21)],[.016,.052,.043,.001],8,2);
      }
      s.tube("g#74ebff",[p(.198,.071,-.065),p(.24,.122,.025),p(.269,.217,.166)],[.005,.014,0],6,2);
    } else if (kind === "rogue") {
      // These lights must sit proud of the mask at every quality level.
      s.tube("g#ff2007",[p(.016,-.009,-.269),p(.064,.009,-.266),p(.111,.032,-.257)],[.004,.018,.001],8,2);
      s.tube("g#ffd194",[p(.045,.002,-.282),p(.079,.014,-.28)],.005,6,1);
      s.tube("m#a43131",[p(.023,-.067,-.26),p(.134,-.126,-.251),p(.222,-.112,-.232)],[.002,.014,.002],7,2);
      s.tube("m#827483",[p(0,-.209,-.248),p(.094,-.177,-.249),p(.165,-.106,-.248)],[.004,.009,.001],7,2);
    } else if (kind === "druid" || kind === "hunter") {
      const leaf = kind === "druid";
      for (let i=0;i<3;i++) {
        const hair = leaf?i%2?"#58a137":"#32581d":i%2?"#7c6989":"#332c50";
        const lock:Point[]=[];
        for (let j=0;j<=10;j++) {
          const a=j*1.41+i*2.094;
          lock.push(p(.182+j*.005+.019*Math.cos(a),.04-j*.039,-.118-j*.011+.019*Math.sin(a)));
        }
        s.tube(hair,lock,.019,7,1);
      }
      s.tube(gold,[p(.224,-.287,-.216),p(.229,-.342,-.224)],[.039,.044],9,1);
      s.tube(leaf?"#80b441":"#594159",[p(.23,-.33,-.223),p(.246,-.39,-.242),p(.209,-.495,-.257)],[.029,.056,.001],8,2);
      for(let i=0;i<3;i++){
        const a=p(.189,.033+i*.045,-.089), b=p(.275,.089+i*.061,-.031), c=p(.415-i*.061,.165+i*.086,.109);
        s.tube(leaf?"#84b932":"#b9abc7",[a,b,c],[.015,.043,.002],7,3);
        s.tube(leaf?gold:"m#775689",[p(.186,.047+i*.045,-.113),p(.276,.1+i*.061,-.074),c],[.012,.011,0],6,2);
      }
    } else if (kind === "priest" || kind === "paladin") {
      const priest = kind === "priest";
      if (priest) {
        const arc:Point[]=[];
        for(let i=0;i<=16;i++) arc.push(p(.34*Math.sin(i*.133),.046+.34*Math.cos(i*.133),.127));
        s.tube(gold,arc,.014,7,1);
        for(let i=0;i<5;i++){
          const a=i*.319, point=(r:number)=>p(Math.sin(a)*r,.046+Math.cos(a)*r,.129);
          s.tube(i%2?"g#ffffd3":gold,[point(.315),point(.34),point(i%2?.392:.45)],[.006,.028,.001],7,1);
        }
      }
      for(let i=0;i<3;i++){
        const x=.22-i*.015;
        const tuft=[p(x,.034-i*.057,-.083),p(x+.055,.118-i*.065,-.048),p(x+.091,.221-i*.078,.017),p(x+.106,.342-i*.103,.102)];
        s.tube(priest?steel:gold,tuft,[.014,.055,.04,.001],9,2);
        s.tube(priest?gold:"m#ffdf95",tuft.map(([x,y,z],i)=>[x,y,z-[.017,.053,.036,0][i]]),[.007,.014,.012,0],6,2);
      }
    } else if (kind === "mage") {
      for(let i=0;i<3;i++){
        const x=.194+i*.049, y=.09-i*.01;
        s.tube(i===1?"g#82faff":"m#8958b9",[p(.156,.012,-.056),p(x,y+.068,.06),p(x+.021,y+.277-i*.064,.106)],[.021,.052,.001],5,1);
      }
      s.tube(gold,[p(.011,-.14,-.27),p(.148,-.202,-.221),p(.217,-.122,-.153)],[.006,.012,.002]);
    } else if (kind === "warlock") {
      s.tube("m#9d4342",[p(.025,.192,-.158),p(.097,.255,-.085),p(.158,.328,-.036),p(.122,.409,.084)],
        [.025,.06,.034,.001],9,3);
      for(let i=0;i<3;i++) {
        const q=i*.044;
        s.orb(i===1?"g#ff5933":gold,p(.243+q,.167+.027*i,0),[.021,.098-i*.008,.102-i*.005],[0,0,d*.31],10);
      }
      s.tube("m#dbc5a2",[p(.039,-.071,-.204),p(.106,-.118,-.192),p(.115,-.224,-.23)],[.017,.032,.001],9,2);
    } else if (kind === "shaman") {
      for(let i=0;i<4;i++) {
        const a=p(.158,.051,-.026), b=p(.228+i*.028,.157-i*.041,.091), c=p(.32+i*.054,.38-i*.082,.198);
        s.tube(i%2?"#2687ab":"#ddd3b1",[a,b,c],[.018,.056,.001],7,2);
        s.tube(i%2?"g#78e6ff":iron,[p(.172,.069,-.066),p(.231+i*.028,.182-i*.041,.034),c],[.008,.015,0],6,2);
      }
    }
  }
}

const cloth: Record<string, [string,string,string,number]> = {
  warrior: ["#972235","#3e1521",gold,1.08],
  deathknight: ["#283965","#131329",steel,1.13],
  paladin: ["#a81828","#481023",gold,1.16],
  priest: ["#f1e5d1","#294475",gold,1.12],
  mage: ["#663393","#230d48","m#d5a861",.92],
  warlock: ["#792442","#2f0f27","m#d5974f",1.17],
  rogue: ["#9a1424","#210f1d","m#cd6160",.82],
  shaman: ["#22588a","#10213f",steel,1.07],
  druid: ["#607c28","#1b351a","m#d3ad56",1.11],
};

// Closed, fluted fabric. Each row wraps around both faces and the metallic
// border and embroidered heraldry bend with the same vertex deformation.
export function heraldry(root: TransformNode, kind: string, light: string, theme?: ArmorTheme) {
  const [outer,lining,thread,length]=cloth[kind];
  const s=new Sculpt(root,"heraldry");
  const width=kind==="rogue"?.21:kind==="warrior"||kind==="paladin"?.44:.382;
  const frayed=kind==="warlock"||kind==="deathknight"||kind==="druid";
  const point=(u:number,t:number,side:number):Point => {
    const x=u*(.239 + (width-.239)*t + .044*Math.sin(t*Math.PI));
    const pleat=Math.cos(u*Math.PI*4);
    const hem=t*t*(.16*u*u+(frayed?.16:.024)*Math.abs(Math.sin(u*7)));
    return [x,-t*length+hem,.029+.217*t+.041*Math.sin(Math.PI*t)+(.016+.026*t)*pleat-.088*u*u+.017*side];
  };
  const n=s.detailed?29:15;
  // Consecutive rows run upwards, from the hem to the shoulders.
  s.surface(outer,13,n*2,(i,j)=>point(j<n?1-2*j/(n-1):2*(j-n)/(n-1)-1,1-i/12,j<n?1:-1));
  for (const d of sides) {
    const edge=(u:number)=>Array.from({length:10},(_,i)=>point(d*u,.019+i*.106,1.32));
    s.tube(thread,edge(.985),.012,6,1);
    s.detailOnly(()=>{
    s.tube(lining,edge(.899),.024,6,1);
    s.tube(thread,edge(.821),.006,5,1);
    const line=(u:number,t:number)=>point(u*d,t,2.38);
    // Metallic split chevrons around a two-tone, elongated lozenge.
    s.tube(lining,[line(0,.22),line(.49,.339),line(.024,.621)],[.017,.024,.009],7,3);
    s.tube(thread,[line(.012,.217),line(.46,.336),line(.227,.46),line(.005,.612)],[.008,.013,.012,.003],6,2);
    const flared=kind==="mage"||kind==="warlock"||kind==="deathknight";
    for(let i=0;i<3;i++){
      const y=.326+.047*i;
      s.tube(i===1?(theme?.glow??light):thread,[line(.31-i*.061,y),line(.51,y+.053),line(.76-i*.041,flared?y-.181:y-.052)],[.006,.017,.001],6,2);
    }
    s.tube(theme?.glow??light,[line(0,.298),line(.089,.376),line(0,.483)],[.002,.02,.004],6,2);
    });
  }
  s.tube(thread,Array.from({length:n},(_,i)=>point(1-2*i/(n-1),.967,1.18)),.012,6,1);
  return s.finish();
}
