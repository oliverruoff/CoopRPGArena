import { visuals } from "./visuals";
import { TransformNode, type Mesh } from "@babylonjs/core";
import { armorTheme } from "./armor-sets";
import { Sculpt, type Point } from "./sculpt";
import { smooth } from "./techniques";
import type { JumpFrame } from "./jump";

type Spirit = "tree" | "owl";
type Colors = {
  shade: string; base: string; mid: string; bright: string;
  trim: string; light: string; glow: string; accent: string;
};
type Arm = { side: number; shoulder: Mesh; elbow: Mesh; hand: Mesh; focus: Mesh };
type Leg = { side: number; upper: Mesh; lower: Mesh; paw: Mesh; length: number };
export type SpiritRig = {
  form: Spirit;
  spine: TransformNode;
  head: Mesh;
  eyes: Mesh;
  tail: Mesh;
  halo: Mesh;
  wisps: Mesh;
  arms: Arm[];
  legs: Leg[];
};

const { sin, cos, PI } = Math;
const tau = PI * 2;
const sides = [-1, 1];
const ink = "#161126", cream = "#fff1c8", white = "g#fffbe3";
const leaf = "#63ba38", jade = "#167045", lime = "#b3e955";
const dusk = "#292352", violet = "#734fab", sky = "#51bdcd";

function colors(root: TransformNode, owl: boolean): Colors {
  const theme = armorTheme("druid", root.metadata.armorSet ?? "default");
  const trim = theme?.trim ?? "m#e5ac4e";
  // Change the inset stones and ceremonial bands with the equipped collection.
  // Keep the foliage and the plumage recognizable at arena camera distance.
  return owl ? {
    shade: "#171934", base: "#292952", mid: "#38527e", bright: "#5584a3",
    trim, light: "g#d6ffff", glow: theme?.glow ?? "g#46e1ff", accent: theme?.plate ?? "m#483681",
  } : {
    shade: "#3d2226", base: "#75402d", mid: "#a65c31", bright: "#da9446",
    trim, light: "g#fff677", glow: theme?.glow ?? "g#87ff69", accent: theme?.plate ?? "m#267754",
  };
}

// A closed, bent vane. The raised spine and tapered shoulders catch the light
// from above and leave a readable edge even on a silhouette of folded wings.
function vane(s: Sculpt, color: string, a: Point, b: Point, size: number, curl=0, vein?: string) {
  const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
  const len=Math.hypot(x,y) || 1;
  const path = (f: number, w: number, h: number):Point => {
    const bend = 4*f*(1-f);
    return [a[0]+x*f-y*w/len,a[1]+y*f+x*w/len,a[2]+z*f+curl*bend+h];
  };
  const widths=[.08,.72,1,.82,.39,.002];
  s.surface(color,6,6,(i,j)=>{
    const r=widths[i]*size;
    return path(i/5,r*cos(j*PI/3),-.43*r*sin(j*PI/3));
  });
  if(vein) s.tube(vein,[path(.06,0,-.17*size),path(.39,0,-.43*size),path(.64,0,-.341*size),b],
    [size*.051,size*.086,size*.04,.001],5,1);
}

function arc(s:Sculpt, ink:string, [x,y,z]:Point, r:number, thickness:number, start=0, end=tau) {
  const n = Math.ceil((end-start)*(s.detailed?5:3));
  s.tube(ink,Array.from({length:n+1},(_,i):Point=>{
    const a=start+(end-start)*i/n;
    return [x+r*cos(a),y+r*sin(a),z];
  }),thickness,7,1);
}

function star(s:Sculpt,c:Colors,[x,y,z]:Point,r:number) {
  const pts=Array.from({length:8},(_,i):[number,number]=>{
    const a=i*PI/4, v=i%2?.28*r:r;
    return [x+v*sin(a)*.78,y+v*cos(a)];
  });
  s.plate(c.trim,pts,z,r*.21);
  s.orb(c.light,[x,y,z],[r*.24,r*.34,r*.19],undefined,8);
}

function moon(s:Sculpt,c:Colors,[x,y,z]:Point,r:number) {
  const path:Point[]=[], radii:number[]=[];
  for(let i=0;i<=14;i++){
    const a=PI*(-.5+(i-7)*.095);
    path.push([x+r*cos(a),y+r*sin(a),z]);
    radii.push(r*(.014+.251*sin(i*PI/14)));
  }
  s.tube(c.trim,path,radii,9,1);
  s.tube(c.glow,path.map(([u,v,w],i):Point=>[u,v+.031*r,w-Math.sign(-w)*radii[i]*.91]),
    radii.map(v=>v*.24),6,1);
  star(s,c,[x,y+r*.168,z],r*.518);
}

// A small cup of petals, with a bright heart visible from the overhead camera.
function blossom(s:Sculpt,c:Colors,[x,y,z]:Point,r:number,side=-1) {
  for(let i=0;i<5;i++){
    const a=i*tau/5;
    const dx=r*cos(a),dy=r*sin(a);
    s.orb(i%2?"#ff8b79":"#ffd9a1",[x+.54*dx,y+.41*dy,z+.31*side*dy],
      [.56*r,.371*r,.267*r],[side*.54,0,a],8);
  }
  s.orb(c.light,[x,y+.12*r,z+.146*r*side],[r*.421,r*.376,r*.39],undefined,8);
}

function sprig(s:Sculpt,[x,y,z]:Point,r:number,d:number,back=false) {
  for(let i=0;i<5;i++){
    const a=.192+i*.69;
    const color=i===0||i===4?jade:i===2?lime:leaf;
    vane(s,color,[x,y,z],[x+d*r*cos(a),y+r*sin(a),z+(back?1:-1)*r*(.18+i*.052)],
      r*.25,d*.027,i===2?"#edffad":undefined);
  }
}

function treeBody(spine:TransformNode,c:Colors) {
  const s=new Sculpt(spine,"bark");
  s.loft(c.base,[[-.128,.223,.181],[-.046,.316,.231],[.103,.274,.197],[.25,.236,.2],
    [.409,.34,.241],[.564,.431,.273],[.668,.392,.25],[.781,.249,.206],[.923,.21,.157]],18,.81);
  // Braided roots cross the trunk and sprout two living knots on the hips.
  for(let i=0;i<12;i++){
    const a=i*tau/12;
    const p=(y:number,r:number,w:number):Point=>[sin(a+w)*r,y,cos(a+w)*r*.72];
    s.tube(i%3===0?c.mid:c.base,[p(-.092,.27,.12),p(.056,.311,.24),p(.253,.239,.04),
      p(.493,.399,-.14),p(.624,.45,-.03),p(.834,.204,.137)],[.035,.069,.056,.091,.088,.048],8,3);
    s.tube(i%2?c.shade:c.bright,[p(.028,.37,.229),p(.234,.313,.068),p(.485,.493,-.099),p(.663,.462,.03)],
      [.01,.017,.024,.002],6,2);
  }
  for(const d of sides) {
    for(let i=0;i<3;i++) {
      const h=.358+.096*i;
      s.tube(i===1?c.glow:c.bright,[[.048*d,h,-.285],[.2*d,h+.063,-.273],[.349*d,h+.211,-.187]],
        [.005,.028,.004],6,2);
      vane(s,i%2?leaf:jade,[d*.189,.151,-.123],[d*(.311+i*.071),-.191+.051*i,.059],.084,.033*d,lime);
    }
    sprig(s,[d*.185,.587,-.247],.238,d);
    blossom(s,c,[d*.275,.658,-.33],.069);
    s.tube(c.accent,[[0,.127,-.244],[d*.231,.048,-.211],[d*.325,.051,.041],[d*.261,.121,.189],[0,.144,.247]],
      [.05,.043,.051,.056,.048],9,3);
    for(let i=0;i<4;i++) {
      const h=.411+.054*i;
      vane(s,i===1?lime:i%2?leaf:jade,[d*.132,h,.22],[d*(.207+i*.096),h-.321,.283],
        .097,.056);
    }
  }
  for(const d of sides) {
    // A hollow heartwood chamber with a luminous seed on both faces.
    s.orb(c.shade,[0,.466,d*.286],[.186,.218,.088],undefined,12);
    arc(s,c.mid,[0,.466,d*.358],.153,.038);
    arc(s,c.trim,[0,.466,d*.379],.115,.012);
    s.orb(c.accent,[0,.466,d*.374],[.096,.109,.052]);
    s.orb(c.glow,[0,.465,d*.411],[.069,.093,.037],undefined,12);
    s.orb(c.light,[0,.485,d*.438],[.031,.057,.019],undefined,8);
    blossom(s,c,[0,.116,d*.249],.097,d);
  }
  s.finish();
  const tail = new Sculpt(spine,"fronds");
  for(let i=-3;i<=3;i++) {
    vane(tail,i%2?jade:leaf,[i*.054,.073,.021],[i*.134,-.343+.054*Math.abs(i),.173],
      .11,.077,i%3?lime:c.glow);
  }
  return tail.finish();
}

function treeHead(spine:TransformNode,c:Colors) {
  const s=new Sculpt(spine,"face");
  s.loft(c.mid,[[-.253,.074,.138,0,-.128],[-.174,.244,.241,0,-.04],[-.044,.327,.296],
    [.098,.347,.271],[.21,.294,.209],[.286,.243,.177]],18,.71);
  for(const d of sides) {
    s.tube(c.base,[[.172*d,-.196,-.158],[d*.268,-.018,-.179],[d*.295,.197,-.064],[.212*d,.326,.047]],
      [.084,.114,.095,.075],10,3);
    // Curving cheek ridges, deep sockets and a leafy moustache.
    s.orb(c.shade,[d*.128,.016,-.263],[.154,.115,.067],[0,0,.228*d],12);
    s.tube(c.bright,[[d*.022,.055,-.311],[d*.139,.107,-.315],[d*.301,.172,-.216]],
      [.03,.059,.013],9,2);
    s.tube(c.base,[[d*.044,-.139,-.313],[d*.166,-.092,-.286],[.269*d,-.051,-.211]],
      [.018,.037,.005],8,3);
    for(let i=0;i<3;i++){
      vane(s,i%2?leaf:jade,[.037*d,.072,-.321],[d*(.232+.075*i),.207-.065*i,-.247+.034*i],
        .054,-.032,i===1?lime:undefined);
      vane(s,i===1?lime:leaf,[d*.021,-.077,-.316],[d*(.214+i*.051),-.182+.068*i,-.297+.042*i],
        .054,-.044);
    }
    const root:Point=[d*.222,-.091,-.225];
    s.tube(c.base,[root,[d*.179,-.246,-.316],[d*.059,-.32,-.308],[d*.131,-.431,-.299]],
      [.065,.062,.047,.003],9,3);
    s.tube(c.bright,[[d*.207,-.112,-.273],[d*.165,-.227,-.357],[d*.083,-.329,-.35]],
      [.015,.027,.003],7,2);
    s.tube(c.shade,[[d*.093,-.064,-.311],[d*.066,-.114,-.328],[0,-.116,-.301]],
      [.007,.014,.013],6,1);
    for(let i=0;i<3;i++) {
      const x=d*(.049+i*.1),z=.283-i*.035;
      s.tube(c.base,[[x,.278,.133],[x,.114,z],[x+.022*d,-.056,z],[x*.65,-.224,.143]],
        [.048,.063,.041,.013],8,3);
      vane(s,i%2?leaf:jade,[x,.286,.19],[x*1.35,.034+.035*i,z+.072],.081,.065);
    }
  }
  s.tube(c.bright,[[0,.146,-.269],[0,.041,-.348],[0,-.052,-.394],[0,-.09,-.347]],
    [.021,.064,.076,.031],9,2);
  for(let i=-1;i<=1;i++)
    vane(s,i?jade:leaf,[i*.053,-.133,-.313],[i*.064,-.499+.141*Math.abs(i),-.357],.075,-.061,lime);
  blossom(s,c,[0,.154,-.292],.08);
  const head=s.finish();
  const eye=new Sculpt(head,"eyes");
  for(const d of sides) {
    eye.orb(c.glow,[d*.13,.007,-.318],[.083,.054,.03],[0,0,d*.216],12);
    eye.orb(c.light,[d*.123,0,-.339],[.043,.036,.014],undefined,10);
    eye.orb(ink,[d*.122,.004,-.354],[.016,.031,.007],undefined,8);
    eye.orb(white,[d*.112,.019,-.362],[.01,.012,.007],undefined,7);
  }
  return {head,eyes:eye.finish()};
}

function crown(head:Mesh,c:Colors) {
  const s=new Sculpt(head,"canopy");
  for(const d of sides){
    const limb:Point[]=[[d*.113,.148,.019],[d*.246,.243,.036],[d*.405,.283,.074],
      [d*.498,.495,.118],[d*.621,.642,.168]];
    s.tube(c.base,limb,[.14,.127,.097,.06,.008],11,3);
    s.tube(c.bright,limb.map(([x,y,z]):Point=>[x,y+.033,z-.069]),[.024,.033,.023,.014,.003],7,2);
    s.tube(c.mid,[limb[2],[d*.551,.316,.082],[d*.71,.465,.023],[d*.773,.514,-.009]],
      [.093,.061,.033,.003],9,2);
    s.tube(c.base,[limb[3],[d*.403,.597,.049],[d*.442,.779,.121]],[.053,.034,.002],8,2);
    // One low and one high fork frame the flowering crown, broken by sky.
    sprig(s,[d*.519,.384,.067],.224,d);
    sprig(s,[d*.491,.55,.09],.19,-d,true);
    blossom(s,c,[d*.541,.425,-.016],.082);
    blossom(s,c,[d*.436,.644,.058],.055);
    s.tube(c.base,[[d*.116,.219,.054],[d*.227,.387,-.047],[d*.174,.633,.032]],
      [.11,.082,.041],9,3);
    for(let i=0;i<3;i++){
      const y=.32+.109*i, x=d*(.176-.023*i);
      const color=i===1?leaf:jade;
      s.orb(color,[x,y,.092],[.261-.018*i,.143,.278-.026*i],undefined,12);
      sprig(s,[x,y-.041,-.12],.235-.012*i,d);
      sprig(s,[x,y-.027,.243],.27-.022*i,-d,true);
      if(i!==1) blossom(s,c,[x+.035*d,y+.038,-.185],.087-i*.01);
      blossom(s,c,[x-.014*d,y,.326],.069);
    }
    vane(s,lime,[d*.011,.491,.093],[d*.263,.835,.152],.085,-.073);
  }
  s.orb(leaf,[0,.633,.095],[.182,.143,.192],undefined,12);
  blossom(s,c,[0,.692,-.063],.112);
  s.detailOnly(()=>{
    for(const d of sides){
      const hanging:Point[]=[[.662*d,.432,.055],[.721*d,.285,.077],[.686*d,.137,.129]];
      s.tube(jade,hanging,[.012,.011,.002],6,2);
      blossom(s,c,hanging[2],.058);
      vane(s,lime,hanging[1],[.804*d,.217,.092],.047,-.021);
    }
  });
  return s.finish();
}

function owlBody(spine:TransformNode,c:Colors) {
  const s=new Sculpt(spine,"plumage");
  s.loft(c.base,[[-.227,.133,.182],[-.15,.391,.324],[.039,.475,.379],[.364,.493,.431],
    [.593,.547,.376],[.721,.467,.298],[.825,.331,.24]],20,.93);
  s.orb("#deb98c",[0,.284,-.204],[.383,.464,.233],undefined,20);
  // Overlapping breast feathers. Indigo chevrons break up the warm belly.
  for(let i=0;i<4;i++) {
    for(let j=-2;j<=2;j++) {
      const x=j*.124, y=.087+i*.135-Math.abs(j)*.032, z=-.43+.094*j*j*.25;
      vane(s,(i+j)%3?cream:"#a1bbc4",[x,y+.129,z+.038],[x*1.14,y-.111,z+.005],.103,-.026);
      if((j+i)%2===0) vane(s,c.mid,[x,y+.052,z-.058],[x*1.12,y-.092,z-.026],.032,-.023);
    }
  }
  for(const d of sides) {
    for(let i=0;i<4;i++){
      const x=d*(.048+.101*i);
      vane(s,i%2?c.mid:c.bright,[x,.66,.209],[x*1.298,-.091+.046*i,.35-.064*i],.154,.093,sky);
      vane(s,i%2?dusk:c.mid,[x,.751,.151],[x*1.34,.194+.057*i,.381-.054*i],.124,.126);
      const h=.417+i*.08;
      vane(s,i%2?c.mid:dusk,[d*.139,h+.181,-.286],[d*.476,h-.141,-.192],.109,-.101,c.bright);
    }
    const collar:Point[]=[[0,.452,-.467],[d*.251,.552,-.41],[d*.436,.703,-.228],[d*.429,.707,.163],[d*.244,.555,.38],[0,.49,.438]];
    s.tube(c.accent,collar,[.048,.052,.059,.067,.066,.059],12,3);
    for(const f of sides) s.tube(c.trim,collar.map(([x,y,z]):Point=>[x,y+f*.045,z]),.015,7,3);
    s.orb(c.shade,[0,.466,d*.438],[.147,.165,.065]);
    arc(s,c.trim,[0,.467,d*.497],.13,.019);
    moon(s,c,[0,.478,d*.521],.086);
    star(s,c,[.249*d,.59,-.442],.05);
    for(let i=0;i<3;i++) star(s,c,[d*(.102+i*.086),.274+i*.049,.447-i*.022],.043-i*.004);
  }
  s.finish();
  const tail=new Sculpt(spine,"tail-fan");
  for(let i=-3;i<=3;i++){
    const x=i*.124, y=-.382+.052*Math.abs(i), z=.463-.049*Math.abs(i);
    vane(tail,i%2?c.base:c.mid,[x*.46,.146,0],[x,y,z],.121,.026,c.bright);
    vane(tail,i%2?sky:violet,[x*.87,y+.13,z-.042],[x,y,z+.012],.056,.018);
  }
  return tail.finish();
}

function owlHead(spine:TransformNode,c:Colors) {
  const s=new Sculpt(spine,"face");
  s.orb(c.base,[0,.041,.013],[.418,.374,.387],undefined,22);
  for(const d of sides) {
    // Radial cheek fans and a white facial disc. Broken rings keep the gaze
    // directed forward, so a slight tilt is legible even in a distant view.
    for(let i=0;i<8;i++){
      const a=i*.485-1.778,x=.15*d;
      vane(s,i%3===0?c.bright:c.mid,[x,.021,-.231],
        [x+d*.381*cos(a),.358*sin(a),.021],.104,-.043);
    }
    s.orb(cream,[d*.151,-.032,-.257],[.224,.255,.142],[0,-d*.185,.204*d],16);
    for(let i=0;i<3;i++){
      vane(s,i%2?c.bright:cream,[d*.159,-.037,-.274],
        [d*(.417-.068*i),-.157-.084*i,-.126],.089,-.082);
      vane(s,i%2?dusk:c.mid,[d*.236,.147-i*.064,.051],
        [d*(.383+i*.092),.577-i*.123,.247],.12,-.12,i===0?c.glow:c.bright);
    }
    s.orb(c.shade,[d*.173,.016,-.352],[.174,.171,.067],[0,0,.12*d],14);
    s.tube(c.trim,[[d*.023,.025,-.379],[d*.131,-.136,-.394],[d*.279,-.094,-.376],
      [d*.327,.048,-.346]],[.018,.021,.022,.005],8,3);
    s.tube(dusk,[[0,.133,-.419],[d*.109,.151,-.425],[d*.293,.218,-.301],
      [d*.438,.331,-.112]],[.032,.063,.071,.003],11,3);
    s.tube(c.bright,[[d*.052,.174,-.423],[d*.182,.242,-.362],[d*.319,.288,-.236],
      [d*.483,.44,-.049]],[.014,.042,.044,.002],9,2);
    vane(s,c.glow,[d*.079,.164,-.431],[d*.411,.333,-.174],.012,-.041);
    for(let i=0;i<3;i++) {
      const x=d*(.081+.088*i);
      vane(s,i%2?sky:violet,[x,.312,.063],[x*1.433,-.131+i*.063,.399-.04*i],.101,.073);
    }
    star(s,c,[d*.254,-.162,-.35],.039);
  }
  for(let i=-2;i<=2;i++) {
    const x=i*.108;
    vane(s,i%2?c.mid:dusk,[x*.541,.393,.011],[x,.013+.021*Math.abs(i),.426-.031*Math.abs(i)],
      .097,.101);
  }
  moon(s,c,[0,.293,-.346],.094);
  moon(s,c,[0,.134,.437],.11);
  // Two overlapping halves give the beak a hooked tip and a dark lip.
  s.tube("#6c2c32",[[0,-.11,-.428],[0,-.163,-.449],[0,-.209,-.471]],[.077,.059,.014],9,3);
  s.tube("m#f7ac39",[[0,.011,-.387],[0,-.055,-.478],[0,-.111,-.507],[0,-.207,-.481]],
    [.059,.095,.058,.004],11,3);
  s.tube("#fff89a",[[0,-.006,-.46],[0,-.067,-.564],[0,-.168,-.519]],[.009,.022,.002],7,2);
  const head=s.finish();
  const eye=new Sculpt(head,"eyes");
  for(const d of sides){
    eye.orb("g#ffaf26",[d*.165,.012,-.406],[.119,.12,.038],undefined,14);
    eye.orb("g#fff573",[d*.165,.012,-.425],[.096,.093,.027],undefined,12);
    eye.orb(ink,[d*.155,.018,-.443],[.064,.079,.023],undefined,12);
    eye.orb(white,[d*.131,.056,-.463],[.022,.025,.009],undefined,8);
    eye.orb(c.glow,[d*.178,-.013,-.465],[.011,.012,.007],undefined,8);
  }
  return {head,eyes:eye.finish()};
}

function moonHalo(head:Mesh,c:Colors) {
  const s=new Sculpt(head,"moon");
  // A floating astrolabe, readable from the chase camera and edge-on.
  arc(s,c.trim,[0,.038,.193],.487,.021,.083,PI-.083);
  arc(s,c.glow,[0,.038,.193],.451,.01,.198,PI-.198);
  s.detailOnly(()=>{
    for(let i=0;i<12;i++){
      const a=PI*.5+(i-5.5)*.24;
      const point=(r:number):Point=>[r*cos(a),.038+r*sin(a),.192];
      s.tube(i%3?c.trim:c.light,[point(.438),point(.492),point(i%3?.53:.568)],[.005,.014,0],6,1);
    }
  });
  for(let i=-2;i<=2;i++) {
    const a=PI*.5+i*.559;
    star(s,c,[.494*cos(a),.038+.494*sin(a),.192],i===0?.092:.046);
  }
  return s.finish();
}

function wing(spine:TransformNode,c:Colors,d:number) {
  const part = new Sculpt(spine,"wing-"+d);
  part.orb(c.shade,[d*.045,-.111,.013],[.243,.297,.309],undefined,16);
  for(let i=0;i<5;i++){
    const a=.624*i;
    const x=d*(.083+.207*sin(a)),z=-.277*cos(a);
    vane(part,i%2?c.mid:c.bright,[0,.178,.018],[x,-.319,z],.123,-.047,c.bright);
    part.orb(i%2?c.bright:c.mid,[x*.832,-.058,z*.794],[.113,.165,.124],undefined,10);
  }
  part.orb(c.accent,[d*.133,-.094,-.199],[.162,.168,.117]);
  arc(part,c.trim,[d*.135,-.051,-.288],.118,.019);
  star(part,c,[d*.135,-.051,-.318],.088);
  const shoulder=part.finish();
  const mid=new Sculpt(shoulder,"flight-feathers");
  mid.orb(c.base,[d*.059,-.065,.017],[.189,.206,.248]);
  for(let i=0;i<5;i++) {
    const x=d*(.047+i*.047);
    vane(mid,i%2?c.bright:c.mid,[x*.271,.125,-.028],[x,-.374+.049*i,.319-.118*i],.116,.01,sky);
  }
  const elbow=mid.finish();
  elbow.position.set(d*.083,-.265,.046);
  const fan=new Sculpt(elbow,"primaries");
  for(let i=0;i<7;i++){
    const h=-.607+.037*i;
    const x=d*(.276-.057*i), z=-.223+.121*i;
    vane(fan,i%2?c.base:dusk,[x*.19,.112,z*.381],[x,h,z],.114,-.049,i%2?violet:c.bright);
    vane(fan,i%2?violet:sky,[x*.77,h+.159,z*.817-.016],[x,h,z],.059,-.028);
    fan.orb(c.glow,[x*.877,h+.122,z*.862-.065],[.019,.043,.027],undefined,7);
    fan.orb(c.light,[x*.89,h+.115,z*.873+.027],[.012,.025,.023],undefined,7);
  }
  const hand=fan.finish();
  hand.position.set(.033*d,-.168,0);
  return {side:d,shoulder,elbow,hand};
}

function branch(spine:TransformNode,c:Colors,d:number) {
  const part=new Sculpt(spine,"branch-"+d);
  part.tube(c.base,[[0,.046,.039],[d*.062,-.178,0],[0,-.378,.021]],[.189,.143,.123],13,3);
  part.orb(c.mid,[d*.017,.036,.009],[.216,.198,.232]);
  for(let i=0;i<4;i++){
    const a=i*PI/2;
    const p=(h:number,r:number,turn:number):Point=>[d*.043+r*sin(a+turn),h,r*cos(a+turn)];
    part.tube(i%2?c.mid:c.shade,[p(.03,.192,.27),p(-.175,.136,0),p(-.352,.097,-.32)],[.044,.034,.009]);
    const q:Point=[d*(.184+.059*i),.182+.046*i,.041];
    part.tube(c.base,[[0,.034,0],[d*.184,.113,.028],q],[.064,.041,.006],8,2);
    sprig(part,q,.173,d,i%2===1);
    vane(part,i%2?leaf:jade,[d*.058,.135,-.091],[d*(.373-i*.034),-.129-.063*i,-.182+.093*i],.106,-.04,lime);
  }
  blossom(part,c,[d*.257,.169,-.156],.092);
  blossom(part,c,[d*.184,.128,.187],.078,1);
  const shoulder=part.finish();
  const mid=new Sculpt(shoulder,"bough");
  mid.tube(c.base,[[0,0,.016],[d*.037,-.106,0],[0,-.321,0]],[.132,.173,.088],12,2);
  for(let i=0;i<5;i++){
    const a=i*tau/5,x=sin(a),z=cos(a);
    mid.tube(i%2?c.mid:c.bright,[[.154*x,.042,.154*z],[d*.037+.149*x,-.128,.146*z],[.068*x,-.312,.078*z]],
      [.003,.054,.013],8,3);
  }
  mid.loft(c.accent,[[-.319,.113,.117],[-.253,.134,.137],[-.22,.138,.143]],12);
  for(const y of [-.314,-.221]) arcBand(mid,c.trim,y,y<-.282?.124:.147);
  mid.orb(c.glow,[0,-.261,-.128],[.055,.046,.021],undefined,9);
  const elbow=mid.finish();
  elbow.position.y=-.354;
  const palm=new Sculpt(elbow,"fingers");
  palm.orb(c.mid,[0,-.062,0],[.124,.141,.095]);
  for(let i=-1;i<=1;i++) {
    const h=-.319+Math.abs(i)*.055;
    palm.tube(c.base,[[i*.084,-.116,0],[i*.103,h+.078,-.029],[i*.092,h,-.104]],
      [.052,.037,.006],8,3);
    palm.orb(c.bright,[i*.081,-.149,.028],[.038,.053,.044],undefined,8);
  }
  palm.tube(c.base,[[-.087*d,-.045,0],[-.159*d,-.132,-.016],[-.159*d,-.161,-.139]],[.057,.05,.016]);
  blossom(palm,c,[0,-.077,-.089],.057);
  const hand=palm.finish();
  hand.position.y=-.329;
  return {side:d,shoulder,elbow,hand};
}

function arcBand(s:Sculpt,color:string,y:number,r:number) {
  s.loft(color,[[y-.017,r*.92,r*.92],[y,r,r],[y+.017,r*.92,r*.92]],10);
}

function leg(root:TransformNode,c:Colors,d:number,owl:boolean):Leg {
  const length=owl?.291:.329;
  const thigh=new Sculpt(root,"thigh-"+d);
  thigh.tube(c.base,[[0,.054,0],[.023*d,-.151,0],[0,-length,0]],
    [owl?.184:.147,owl?.163:.135,.111],12,3);
  for(let i=0;i<3;i++){
    const x=(i-1)*.075;
    if(owl) vane(thigh,i%2?dusk:c.mid,[x,.063,-.097],[x*1.531,-.347,-.083],.084,-.085);
    else thigh.tube(i%2?c.mid:c.bright,[[x*1.63,.036,-.104],[x,-.146,-.103],[x*.45,-.279,-.089]],
      [.02,.042,.016],7,2);
  }
  const upper=thigh.finish();
  upper.position.x=d*(owl?.221:.199);
  const shin=new Sculpt(upper,"ankle");
  const footColor=owl?"#bd783f":c.base;
  shin.tube(footColor,[[0,.023,0],[.024*d,-.127,.026],[0,-length,0]],[.092,owl?.069:.118,owl?.074:.137],10,3);
  if(!owl) {
    for(let i=0;i<4;i++){
      const a=i*PI/2;
      shin.tube(c.mid,[[.078*sin(a),0,.085*cos(a)],[.124*sin(a-.53),-.197,.12*cos(a-.53)],
        [.142*sin(a-.92),-length,.139*cos(a-.92)]],[.014,.055,.006],8,3);
    }
    vane(shin,leaf,[d*.094,-.186,0],[d*.25,-.011,.052],.056);
  }
  const r=owl?.091:.134;
  arcBand(shin,c.accent,-.154,r);
  arcBand(shin,c.trim,-.123,r*1.05);
  shin.orb(c.glow,[0,-.139,-.086],[.036,.041,.022],undefined,8);
  const lower=shin.finish();
  lower.position.y=-length;
  const foot=new Sculpt(lower,owl?"talons":"roots");
  foot.orb(footColor,[0,0,-.025],[.149,.093,.173]);
  for(let i=-1;i<=1;i++) {
    const x=.096*i, z=-.316+.039*Math.abs(i);
    foot.tube(owl?"#d8954b":c.mid,[[x*.544,.032,-.023],[x,-.028,z*.69],[x*1.32,-.076,z]],
      [.071,.052,owl?.025:.007],9,3);
    if(owl) foot.tube(ink,[[x,-.014,z*.75],[x*1.27,-.031,z*.952],[x*1.483,-.083,z-.067]],[.045,.032,.002],8,2);
    else foot.tube(c.bright,[[x*.49,.047,.046],[x,-.031,.126],[x*1.411,-.084,.229]],[.054,.047,.004],7,2);
  }
  const paw=foot.finish();
  paw.position.y=-length;
  return {side:d,upper,lower,paw,length};
}

function castingLight(hand:Mesh,c:Colors,owl:boolean) {
  const s=new Sculpt(hand,"cast-light");
  for(let i=0;i<5;i++){
    const a=i*tau/5,x=.178*cos(a),z=.178*sin(a);
    if(owl) star(s,c,[x,.046*sin(a*2),z],.052);
    else vane(s,i%2?c.light:c.glow,[.19*x,-.07,.19*z],[x,.128,z],.05);
  }
  s.orb(c.glow,[0,0,0],[.102,.107,.102],undefined,12);
  s.orb(c.light,[0,0,-.048],[.069,.082,.081],undefined,10);
  const core=s.finish();
  core.isPickable=false;
  core.position.set(0,owl?-.479:-.18,-.114);
  return core;
}

export function spiritModel(root:TransformNode,id:string,form:Spirit):SpiritRig {
  const owl=form==="owl";
  const c=colors(root,owl);
  const spine=new TransformNode(id+"-"+form+"-spine",root.getScene());
  spine.parent=root;
  const tail=owl?owlBody(spine,c):treeBody(spine,c);
  tail.position.set(0,owl?.013:.067,owl?.263:.196);
  const {head,eyes}=owl?owlHead(spine,c):treeHead(spine,c);
  head.position.set(0,owl?.976:.99,owl?-.132:-.043);
  const halo=owl?moonHalo(head,c):crown(head,c);
  const arms=sides.map(d=>{
    const arm=owl?wing(spine,c,d):branch(spine,c,d);
    arm.shoulder.position.set((owl?.398:.412)*d,.569,0);
    return {...arm,focus:castingLight(arm.hand,c,owl)};
  });
  const legs=sides.map(d=>leg(root,c,d,owl));
  const aura=new Sculpt(spine,"wisps");
  for(let i=0;i<9;i++){
    const a=i*tau/9,x=.786*cos(a),z=.673*sin(a);
    const y=.161*sin(4*a)+.098*i;
    if(owl) star(aura,c,[x,y,z],i%2?.054:.029);
    else vane(aura,i%2?leaf:lime,[x-.051,y-.044,z],[x+.037,y+.043,z+.044],.029,-.021);
    aura.orb(c.light,[x+.041,y+.083,z],[.011,.014,.011],undefined,6);
  }
  const wisps=aura.finish();
  wisps.isPickable=false;
  return {form,spine,head,eyes,tail,halo,wisps,arms,legs};
}

export function poseSpirit(root:TransformNode,rig:SpiritRig,time:number,phase:number,blend:number,swing:number) {
  const {spine,head,eyes,halo,tail,wisps,arms,legs}=rig;
  const owl=rig.form==="owl";
  const {castId,action}=root.metadata;
  const casting=castId==="druid_bloom" || castId==="druid_starfire";
  const id=casting?castId:action?.id;
  const wide=id==="druid_starfall" || id==="druid_wild_growth" || id==="druid_owl_form" || id==="druid_tree_form";
  const point=id==="druid_moonfire" || id==="druid_rejuvenation";
  const progress=1-swing, contact=action?.skill?.contact ?? .45;
  // A held cast winds up before the action arrives. Preserve that pose until
  // the server's contact frame, then follow through and close the wings.
  const wind=casting?smooth((root.metadata.castProgress ?? 0)*3.7):0;
  const strike=action?smooth(progress/contact)*(1-smooth((progress-contact)/(1-contact))):0;
  const charged=action && (id==="druid_bloom" || id==="druid_starfire");
  const hold=charged?1-smooth(progress/contact):wind;
  const lift=Math.max(wind,Math.min(1,hold+strike));
  const burst=action?smooth((progress/contact-.59)/.41)*(1-smooth((progress-contact)/.29)):0;
  const jump:JumpFrame|undefined=root.metadata.jump;
  const tuck=jump?.tuck ?? 0, landing=jump?.compress ?? 0;
  const swim=root.metadata.swimming ?? 0;
  const run=blend*(1-tuck)*(1-swim);
  const sway=sin(phase)*run, idle=sin(time*(owl?2.16:1.75));
  const bob=.021*idle*(1-run)+.039*run*cos(phase*2)-.119*landing;
  const hip=(owl?.622:.693)+bob+.096*swim-.051*burst;
  spine.position.set(0,hip,.024*run);
  spine.rotation.set(-run*.165+(jump?.pitch ?? 0)*.59+.089*lift-.197*burst-.201*swim,
    .129*sway+.064*sin(time*.737)*(1-lift)-.174*(point?strike:0),sway*.078+.059*swim*sin(phase));
  const look=owl?.372:.193;
  head.rotation.x=(owl?.063:.091)+.04*cos(2*time)+.095*run+.148*lift-.193*burst+.176*swim;
  head.rotation.y=look*sin(time*1.079)*(.62+.38*cos(time*.7))*(1-lift)-.075*sway;
  head.rotation.z=(owl?.109:.051)*sin(time*1.53)*(1-lift)-.046*sway;
  const blink=Math.abs(sin(time*1.045+.413));
  eyes.scaling.y=1-.925*(1-smooth((blink-.028)/.169))*(1-lift);
  halo.rotation.set(.032*idle-.118*burst,owl?.117*sin(.93*time):.039*sway,.061*sin(time*.95)+sway*.054);
  if(owl) halo.position.y=.021*idle+.059*lift;
  else halo.scaling.setAll(1+.033*hold+.07*burst);
  tail.rotation.x=.106*idle-.265*run+.238*lift+.299*tuck;
  tail.rotation.y=.148*sin(time*1.903)+.243*sway;
  wisps.setEnabled(visuals.motion);
  wisps.rotation.y=time*(owl?-.724:.411);
  wisps.position.y=.219+.134*sin(time*1.92)+.164*lift;
  wisps.scaling.setAll(.862+.139*lift+.224*burst);
  for(const {side:d,shoulder,elbow,hand,focus} of arms) {
    const weight=point && d===-1?lift*.43:lift;
    const spread=wide?weight:0;
    const paddle=swim*sin(phase*.741+d*PI/2);
    if(owl) {
      const flap=tuck*Math.sin(time*16.8)*.162;
      const open=Math.max(weight,tuck*.814+flap,swim*.515);
      shoulder.rotation.set(-.252+.151*idle-.281*run+.482*weight+.381*burst+paddle*.307,
        d*(.151+.362*open),d*(.184+.043*idle+.196*run+.104*sway*d+1.151*open+.409*spread-.247*burst));
      elbow.rotation.set(-.149+.327*open+.205*burst,d*(-.159+.251*open),d*(.091+.327*open+.219*burst));
      // Rotate the fan of primaries from a folded vertical stack into the
      // viewer's plane as the shoulder lifts, then flick the tips on release.
      hand.rotation.set(-.254+.254*open,d*(-.371-.752*open),d*(-.214+.28*open-.251*burst+.11*tuck*Math.sin(time*16.8-.96)));
    } else {
      shoulder.rotation.set(.042-.536*sway*d*(1-weight)+.047*idle+1.061*weight-.309*spread+.239*burst+.212*tuck+paddle*.526,
        d*(.159-.086*weight),d*(.188+.033*idle+.103*run+.827*spread+.077*weight+.379*tuck));
      elbow.rotation.set(.304+.137*run+.447*weight+.233*burst,.039*d,d*(-.111-.273*weight+.277*spread));
      hand.rotation.set(-.168+.123*idle-.382*weight+.114*burst+.195*d*run*sin(phase-.86),.261*d*weight,d*.091);
    }
    const intensity=Math.max(.001,weight*(.891+.128*sin(time*8+d))+.391*burst);
    focus.scaling.setAll(intensity);
    focus.rotation.y=time*2.39*d;
    focus.setEnabled(intensity>.03);
  }
  for(const {side:d,upper,lower,paw,length} of legs) {
    // Solve the folded knee against a level talon/root target. Each planted
    // foot compensates for the vertical motion of the body and landing.
    const step=Math.max(0,d*cos(phase+.254))*run;
    const z=-d*sway*(owl?.244:.283)-tuck*(.097+d*.116)+swim*(.084+.117*d*sin(phase));
    const drop=Math.max(.163,hip-.095-.151*step-.181*tuck-.225*swim);
    const bend=Math.acos(Math.min(1,Math.hypot(z,drop)/(2*length)));
    upper.position.y=hip;
    upper.rotation.x=Math.atan2(-z,drop)+bend;
    lower.rotation.x=-2*bend;
    paw.rotation.set(bend-Math.atan2(-z,drop)-.121*step-.311*tuck-.432*swim,-.114*d,0);
  }
}
