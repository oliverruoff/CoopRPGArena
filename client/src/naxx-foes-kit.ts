import type { Forge, V } from "./molten-forge";

export type Form = "scarab" | "spider" | "wrap" | "ghoul" | "bat" | "gargoyle" | "hound" |
  "wyrm" | "brute" | "colossus" | "fungus" | "slime" | "grub" | "eye" | "spore" | "shade" |
  "knight" | "rider" | "steed" | "caster" | "lich" | "relic" | "totem" | "portal";
export const both = [-1, 1], tau = Math.PI * 2;
export const bone = "#dccbab", aged = "#a18a69", shadow = "#161425", voidBlack = "#090b16";
export const iron = "#394359", silver = "#96a9b8", gold = "#deab59", brass = "#856039";
export const white = "!#d6fbff", stitch = "#53243b";

const dyes = {
  frost: ["#263659","#5184ae","#a6dae9","!#49eaff"],
  mist: ["#304b5b","#549694","#b7e5d7","!#6affd7"],
  grave: ["#342843","#79518a","#cab592","!#ef72ff"],
  silk: ["#462441","#9b3356","#d7aac6","!#ff5b99"],
  blood: ["#402039","#a22e3c","#e4a866","!#ff4a26"],
  doom: ["#452b22","#8c4833","#f3bd71","!#ff8b22"],
  sun: ["#594727","#b39753","#f8efc7","!#ffe677"],
  rot: ["#333d2b","#81904c","#b7c38d","!#c8fa45"],
  moss: ["#244444","#41906a","#9acf85","!#64ff86"],
  dusk: ["#232449","#544da4","#9c9bde","!#8a99ff"],
  ash: ["#383543","#655665","#a7a5a9","!#ffa78d"],
  marrow: ["#414052","#90816b","#decb9e","!#86feff"],
};
type Dye = keyof typeof dyes;
export type Spec = {
  id: number; form: Form; boss: boolean; variant: number;
  dark: string; tone: string; trim: string; glow: string;
};

// The catalogue supplies the roster, but each body and all of the weapons are
// constructed here from local shapes. No texture, mesh or remote asset lookup.
export const roster = new Map<string,Spec>();
function add(form: Form, ...entries: [number,Dye][]) {
  entries.forEach(([id,palette],variant) => {
    const [dark,tone,trim,glow] = dyes[palette];
    roster.set("nx_"+id,{id,form,boss: bosses.has(id),variant,dark,tone,trim,glow});
  });
}

const bosses = new Set([15956,15953,15952,15954,15936,16011,16061,16060,16062,16063,16064,
  16065,16028,15931,15932,15928,15989,15990]);
add("scarab", [15956,"dusk"],[16573,"frost"],[16698,"rot"],[15978,"grave"],[15979,"blood"],[16441,"mist"]);
add("spider", [15952,"silk"],[17055,"grave"],[15974,"dusk"],[15975,"ash"],[15976,"moss"],
  [15977,"rot"],[16453,"frost"]);
add("wrap", [16486,"marrow"]);
add("caster", [15953,"silk"],[15954,"moss"],[15936,"rot"],[16060,"dusk"],[16505,"grave"],[16506,"blood"],
  [15980,"ash"],[15981,"mist"],[16368,"grave"],[16020,"moss"],[16022,"ash"]);
add("lich", [15990,"frost"]);
add("knight", [16061,"frost"],[16984,"rot"],[16983,"moss"],[16981,"marrow"],[16803,"ash"],
  [16124,"doom"],[16125,"grave"],[16127,"mist"],[16148,"frost"],[16427,"marrow"],
  [16145,"dusk"],[16146,"blood"],[16390,"frost"],[16154,"marrow"],[16165,"grave"],[16193,"doom"],
  [16156,"dusk"],[16157,"rot"],[16158,"silk"],[16452,"mist"]);
add("rider", [16062,"blood"],[16063,"sun"],[16064,"doom"],[16065,"grave"],[16126,"ash"],
  [16150,"mist"],[16163,"dusk"],[16861,"grave"],[16451,"frost"]);
add("steed",[16149,"mist"],[16067,"marrow"]);
add("shade",[16429,"dusk"],[16164,"grave"],[16449,"mist"]);
add("relic",[16194,"blood"],[16215,"grave"],[16216,"frost"]);
add("fungus",[16011,"moss"]);
add("ghoul",[16244,"rot"],[16360,"ash"],[16447,"moss"]);
add("brute",[16028,"blood"],[15931,"moss"],[16428,"frost"],[16017,"ash"],[16018,"rot"],
  [16029,"moss"],[16025,"doom"]);
add("colossus",[15928,"frost"],[15929,"blood"],[15930,"mist"],[16021,"dusk"],
  [16982,"rot"],[16167,"marrow"]);
add("hound",[15932,"doom"],[16034,"rot"],[16448,"moss"]);
add("gargoyle",[16168,"dusk"],[16446,"rot"]);
add("bat",[16036,"blood"],[16037,"moss"]);
add("wyrm",[15989,"frost"]);
add("spore",[16286,"rot"]);
add("eye",[16236,"moss"]);
add("slime",[16290,"moss"],[16243,"rot"],[16024,"grave"],[16375,"doom"],[16142,"ash"]);
add("grub",[16297,"moss"],[16056,"rot"],[16057,"ash"]);
add("totem",[16385,"frost"]);
add("portal",[16420,"grave"]);
add("shade",[16419,"frost"]);
add("slime",[16027,"sun"]);
add("rider",[16775,"blood"],[16777,"sun"],[16778,"doom"],[16776,"grave"]);

// Chased metal, slabs, teeth and wings all have distinct front and rear faces.
export function plate(f:Forge, b:number, base:string, edge:string, z:number, d:number, xy:[number,number][]) {
  const x = xy.reduce((n,p) => n+p[0],0)/xy.length, y = xy.reduce((n,p)=>n+p[1],0)/xy.length;
  const front:V = [x,y,z-d], back:V = [x,y,z+d*.7];
  const inset = ([u,v]:[number,number]):V => [x*.15+.85*u, y*.15+.85*v,z-.38*d];
  for(let i=0;i<xy.length;i++) {
    const a=xy[i], c=xy[(i+1)%xy.length], p:V=[...a,z], q:V=[...c,z];
    f.tri(b,base,inset(a),front,inset(c));
    f.quad(b,edge,p,inset(a),inset(c),q);
    f.tri(b,base,p,back,q);
  }
}

export function prism(f:Forge, b:number, color:string, [x,y,z]:V, w:number, h=w*1.6) {
  f.pipe(b,color,[[x,y-h,z],[x,y-.22*h,z],[x,y+.22*h,z],[x,y+h,z]],[0,w,w*.86,0],5);
}
export function ring(f:Forge,b:number,color:string,p:V,r:number,thickness:number,flat=false,
  from=0,to=tau,n=18) {
  const path:V[] = [];
  for (let i=0;i<=n;i++) {
    const a=from+(to-from)*i/n, d=r*Math.sin(a);
    path.push([p[0]+r*Math.cos(a),p[1]+(flat?0:d),p[2]+(flat?d:0)]);
  }
  f.pipe(b,color,path,path.map(()=>thickness),5);
}

export function eye(f:Forge,b:number,glow:string,p:V,r:number,roll=0) {
  f.gem(b,voidBlack,p,[1.34*r,r,.68*r],7,4,[0,0,roll]);
  f.gem(b,glow,[p[0],p[1],p[2]-.48*r],[r,.48*r,.38*r],6,3,[0,0,roll]);
  if(r>.018) f.gem(b,white,[p[0]-.12*r,p[1]+.09*r,p[2]-.83*r],[.18*r,.24*r,.09*r],5,3);
}

export function skull(f:Forge,b:number,p:V,r:number,glow:string,tint=bone) {
  const pt=(x:number,y:number,z:number):V => [p[0]+r*x,p[1]+r*y,p[2]+r*z];
  f.gem(b,tint,pt(0,.15,0),[r,.96*r,.86*r],9,5);
  f.band(b,shadow,pt(0,-.52,-.37),[.58*r,.37*r,.43*r],1.16,7);
  for(const s of both) {
    f.rod(b,tint,pt(.68*s,-.18,-.46),pt(.43*s,-.68,-.46),.28*r,.16*r,5);
    eye(f,b,glow,pt(.42*s,.02,-.702),r*.31,s*.32);
    f.rod(b,tint,pt(.14*s,.21,-.805),pt(.84*s,.42,-.45),.126*r,.16*r,5);
  }
  f.tri(b,voidBlack,pt(0,.07,-.883),pt(-.17,-.37,-.875),pt(.17,-.37,-.875));
  for(let i=-2;i<=2;i++) f.rod(b,tint,pt(i*.185,-.424,-.761),
    pt(i*.184,-.815+.053*(i%2),-.843),r*.118,r*.079,5);
  f.rod(b,tint,pt(-.54,-.84,-.454),pt(.54,-.84,-.454),.166*r,.163*r,5);
}

export function boneLimb(f:Forge,b:number,p:V,q:V,r:number,tone=bone) {
  f.rod(b,tone,p,q,r,r*.75,6);
  for(const v of [p,q]) f.gem(b,tone,v,[r*1.47,r*1.43,r*1.43],6,3);
}
