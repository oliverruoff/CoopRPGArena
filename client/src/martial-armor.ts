import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import type { ArmorTheme } from "./armor-sets";

type XY = [number, number];
const sides = [-1,1];
const { cos, sin, PI } = Math;
const tau = PI * 2;

// Use the same ornament shapes on the plate and the matching weapons.
export { blade, crest, flame, gem, hoop, horn, skull };

function gem(s: Sculpt, t: ArmorTheme, [x,y,z]: Point, r: number, color = t.glow) {
  const d = Math.sign(z);
  const cut = (k: number): XY[] => [[x,y+r*k*1.24],[x+r*k,y],[x,y-r*k*1.24],[x-r*k,y]];
  s.plate(t.trim, cut(1), z, .036);
  s.plate(t.dark, cut(.82), z+d*.018, .02);
  s.plate(color, cut(.66), z+d*.03, .014);
  s.orb(t.light,[x,y+r*.25,z+d*.036],[r*.14,r*.31,.009],undefined,8);
}

function hoop(s: Sculpt, color: string, [x,y,z]: Point, r: number, width: number, from=0, to=tau) {
  const steps = Math.ceil((to-from) * (s.detailed ? 5 : 3));
  const path = Array.from({length:steps+1},(_,i):Point => {
    const a=from+(to-from)*i/steps;
    return [x+r*cos(a),y+r*sin(a),z];
  });
  s.tube(color,path,width,6,1);
}

function horn(s: Sculpt, t: ArmorTheme, a: Point, b: Point, c: Point, width: number, color=t.trim) {
  const mid = (f: number): Point => a.map((v,i)=>v+(b[i]-v)*f) as Point;
  s.tube(color,[a,b,c],[width,width*.65,.001],12,4);
  s.tube(t.dark,[a,mid(.28),mid(.74)],[width*1.12,width*1.03,width*.87],12,1);
  s.tube(t.trim,[mid(.23),mid(.39)],[width*1.11,width*1.06],12,1);
  s.tube(t.glow,[mid(.67),mid(.78)],[width*.93,width*.9],10,1);
}

// A two-sided curved blade with a raised centre and a contrasting ridge.
function blade(s: Sculpt, paint: string, edge: string, a: Point, b: Point, width: number, sweep=.04) {
  const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], len=Math.hypot(dx,dy) || 1;
  const axis = (f: number, side: number, depth: number): Point => {
    const arch = 4*f*(1-f);
    const w=side*width*(.43+.75*sin(f*PI))*(1-f**3)+arch*sweep;
    return [a[0]+dx*f-dy*w/len,a[1]+dy*f+dx*w/len,a[2]+dz*f+depth*width*.45*(1-f**2)];
  };
  // Keep the tip ring open by a hair so the surface has a valid normal.
  s.surface(paint,6,6,(i,j)=>axis(Math.min(.9998,i/5),cos(j*PI/3),-sin(j*PI/3)));
  s.tube(edge,[axis(0,0,-1),axis(.36,0,-1),axis(.72,0,-1),b],[.011,.012,.008,.001],6,1);
}

function flame(s: Sculpt, t: ArmorTheme, x: number, y: number, z: number, height: number, d: number) {
  const path: Point[] = [[x,y,z],[x+.11*d*height,y+height*.31,z],[x-.03*d*height,y+height*.67,z+.021],
    [x+.21*d*height,y+height,z+.05]];
  s.tube(t.glow,path,[height*.13,height*.24,height*.115,.001],9,4);
  s.tube(t.light,path.map(([u,v,w]):Point=>[u,v,w-height*.132]),[height*.06,height*.108,.001,0],7,3);
}

function plume(s: Sculpt, t: ArmorTheme, x: number, y: number, size: number) {
  for (let i=0;i<10;i++) {
    const a=.31+i*.23;
    const tuft = (r:number):Point => [x,y+r*sin(a),.035-r*cos(a)];
    const base=tuft(size*.45), end=tuft(size);
    s.tube(i%3===0 ? t.plate : t.cloth,[base,tuft(size*.73),end],[.048,.065,.037],10,1);
    const f=i%3===0 ? t.trim : t.glow;
    s.tube(f,[[x-.032,end[1],end[2]],[x,end[1]+.014,end[2]],[x+.032,end[1],end[2]]],.009,6,1);
  }
}

function crest(s: Sculpt, t: ArmorTheme, [x,y,z]: Point, r: number, n: number) {
  for (let i=0;i<n;i++) {
    const a=tau*i/n;
    const p=(u:number,v:number):XY=>[x+r*(u*cos(a)+v*sin(a)),y+r*(v*cos(a)-u*sin(a))];
    s.plate(i%2?t.trim:t.light,[p(0,1),p(-.22,.32),p(0,.15),p(.22,.32)],z,.026);
  }
  gem(s,t,[x,y,z],r*.41);
}

function crown(s: Sculpt, t: ArmorTheme, x: number, y: number, r: number, h: number, dark=false) {
  const metal = dark ? t.plate : t.trim;
  s.loft(metal,[[y-.033,r,r,x],[y,r*1.06,r*1.05,x],[y+.044,r*.98,r,x]],18,.81);
  s.loft(t.glow,[[y+.01,r*1.063,r*1.06,x],[y+.02,r*1.045,r*1.059,x]],18,.81);
  for (let i=0;i<8;i++) {
    const a=i*PI/4, rise=h*(i%2?.62:1);
    const path=(distance:number,height:number):Point=>[x+r*distance*sin(a),y+height,-r*distance*cos(a)];
    s.tube(metal,[path(.86,0),path(1,.044),path(1.11,rise)],[r*.3,r*.265,.002],9,1);
    s.orb(i%2 ? t.light : t.glow,path(1.23,rise*.46),[.019,.032,.019],undefined,8);
  }
}

function skull(s: Sculpt, t: ArmorTheme, [x,y,z]:Point, r: number, bone=t.trim) {
  s.orb(t.dark,[x,y,z],[r*1.16,r*1.15,r*.66]);
  s.orb(bone,[x,y+.16*r,z-.2*r],[r,r*.94,r*.66]);
  for (const d of sides) {
    s.orb(t.dark,[x+d*.4*r,y,z-.77*r],[r*.44,r*.36,r*.166],[0,0,.37*d],10);
    s.orb(t.glow,[x+d*.4*r,y,z-.87*r],[r*.262,r*.125,r*.105],[0,0,.37*d],10);
    for (let i=0;i<2;i++) {
      const u=x+d*(.18+i*.31)*r;
      s.tube(bone,[[u,y-r*.38,z-r*.6],[u,y-r*(.98+i*.32),z-r*.51]],[r*.22,.002],8,1);
    }
  }
  s.orb(t.dark,[x,y-r*.33,z-r*.8],[r*.12,r*.22,r*.071],undefined,8);
}

function shell(s: Sculpt, t: ArmorTheme, d: number, heavy: boolean) {
  const x = d * (heavy ? .096 : .068);
  const w = heavy ? .275 : .202, b = heavy ? .268 : .188;
  s.loft(t.dark, [[-.177,w*.64,b*.67,x],[-.117,w*.97,b*.85,x],[-.055,w,b,x],[.09,w*.84,b*.81,x],[.166,w*.37,b*.4,x]],18,.72);
  s.loft(t.plate, [[-.078,w,b,x],[-.026,w*1.01,b*1.02,x],[.1,w*.94,b*.96,x],[.18,w*.62,b*.69,x],[.19,w*.2,b*.2,x]],18,.74);
  for (const [y,k] of [[-.132,.91],[-.07,1.03],[.108,.96]]) {
    s.loft(t.trim, [[y-.013,k*w*.93,k*b*.93,x],[y,k*w,k*b,x],[y+.021,k*w*.97,k*b*.97,x]],18,.74);
  }
  for (let i=0;i<7;i++) {
    const a=PI*i/6;
    s.orb(t.trim,[x+d*w*sin(a)*1.025,-.012,b*cos(a)*1.03],[.018,.018,.018],undefined,7);
  }
}

function bastion(s: Sculpt, t: ArmorTheme, d: number) {
  const x = .114*d;
  if (t.set === "molten") {
    // Smelting vent, closed iron grate and a row of refractory teeth.
    s.loft(t.dark,[[.09,.176,.198,x],[.205,.132,.138,x],[.255,.16,.173,x]],10,.74);
    s.loft(t.trim,[[.206,.145,.163,x],[.224,.156,.168,x]],10,.74);
    s.orb(t.glow,[x,.255,0],[.14,.027,.161]);
    flame(s,t,x,.236,0,.258,d);
    for(const f of sides) {
      flame(s,t,x+f*.092,.226,.03,.146,f);
      horn(s,t,[.29*d,.047,.128*f],[.405*d,.147,.152*f],[.49*d,.301,.171*f],.079);
      for (let i=-2;i<=2;i++) {
        const u=x+i*.058;
        s.tube(t.dark,[[u,-.091,f*.246],[u,.018,f*.273],[u,.124,f*.249]],.032,8,1);
        s.tube(i%2?t.glow:t.light,[[u,-.06,f*.279],[u,.019,f*.306],[u,.096,f*.28]],[.007,.016,.008],7,1);
      }
    }
  } else if (t.set === "naxx") {
    // Vaulted carapace with an exposed spirit between the ribs.
    s.orb(t.glow,[x,.182,0],[.156,.22,.186],undefined,10);
    s.orb(t.light,[x,.211,-.109],[.061,.132,.089],undefined,8);
    for (const f of sides) {
      for (let i=0;i<3;i++) {
        const u=d*(-.012+i*.123);
        s.tube(t.trim,[[u,-.086,.242*f],[u,.135,.234*f],[u,.31,.141*f],
          [u-.028*d,.395,.039*f]],[.021,.038,.03,.005],8,3);
      }
      horn(s,t,[.3*d,.055,.092*f],[.392*d,.19,.111*f],[.37*d,.433,.15*f],.059);
    }
    skull(s,t,[x,.035,-.26],.104);
  } else if (t.set === "pvp") {
    plume(s,t,x,.083,.237);
    for (const f of sides) {
      const shield:XY[] = [[x-.178,.112],[x,.183],[x+.18,.112],[x+.161,-.074],[x,-.184],[x-.16,-.074]];
      s.plate(t.trim,shield,f*.257,.054);
      s.plate(t.plate,shield.map(([u,v]):XY=>[x+(u-x)*.86,v*.88]),f*.286,.026);
      crest(s,t,[x,.017,f*.312],.122,6);
      for (let i=0;i<3;i++) {
        const y=-.114+i*.071;
        blade(s,t.trim,t.light,[x+d*.114,y,f*.253],[x+d*.314,y+.129,f*.123],.048,d*.013);
      }
    }
  } else {
    // Three overlapping breakers sweep backwards over the shoulder.
    for (let i=0;i<3;i++) {
      const u=(.038+i*.123)*d;
      s.tube(t.plate,[[u,.046,-.2],[u,.19,-.12],[u,.28,.036],[u,.25,.208],[u,.33,.31]],
        [.054,.086,.092,.057,.003],12,4);
      s.tube(t.light,[[u,.063,-.26],[u,.218,-.192],[u,.369,.025],[u,.313,.203],[u,.33,.31]],
        [.006,.018,.026,.015,.001],8,4);
    }
    hoop(s,t.trim,[x,.026,-.283],.114,.024,-.8,PI*1.53);
    s.orb(t.glow,[x,.026,-.287],[.077,.077,.071]);
    for (const f of sides) horn(s,t,[d*.293,-.032,.137*f],[d*.413,.045,.147*f],[d*.439,.174,.198*f],.06);
  }
}

function sanctuary(s: Sculpt, t: ArmorTheme, d: number) {
  const x=.083*d;
  if (t.set === "molten") {
    for (let i=0;i<5;i++) {
      const a=i*.247;
      blade(s,i%2?t.glow:t.trim,t.light,[x,.052,i*.046-.08],
        [d*(.235+.258*sin(a)),.518-.073*i,.148+i*.044],.062,.025*d);
    }
    flame(s,t,x,.141,-.09,.26,d);
    crest(s,t,[x,.049,-.224],.15,10);
  } else if (t.set === "naxx") {
    for (const f of sides) {
      const z=.116*f;
      for (const dir of sides) {
        const u=x+.128*dir;
        s.tube(t.trim,[[u,.079,z],[u,.279,z],[x+dir*.071,.374,z],[x,.444,z]],
          [.041,.022,.028,.009],9,3);
        s.tube(t.plate,[[u,.261,z],[u,.393,z]],[.041,.001],8,1);
      }
      gem(s,t,[x,.239,z],.085);
      s.tube(t.light,[[x,.08,z],[x,.379,z]],.012);
    }
    hoop(s,t.trim,[x,.03,-.21],.101,.022);
    gem(s,t,[x,.03,-.223],.074);
    for(const f of sides) blade(s,t.trim,t.glow,[.193*d,.012,.04*f],[.435*d,.203,.193*f],.065,.047*d);
  } else if (t.set === "pvp") {
    crown(s,t,x,.156,.151,.208);
    for (const f of sides) {
      crest(s,t,[x,.027,f*.225],.137,8);
      for(let i=0;i<3;i++) blade(s,i%2?t.plate:t.trim,t.light,[x+.041*d,.048-.048*i,f*.184],
        [d*(.394-i*.045),.187-i*.084,f*.079],.05,.031*d);
      for(let i=-2;i<=2;i++) s.orb(t.trim,[x+.061*i,-.202+.019*i*i,.153*f],[.024,.024,.021],undefined,8);
    }
  } else {
    for (let i=-3;i<=3;i++) {
      const a=i*.277;
      const tip:Point=[x+d*(.145+.307*sin(a)),.008+.414*cos(a),.071];
      blade(s,i%2?t.trim:t.plate,t.light,[x,.022,-.107],tip,.079,.014);
      s.orb(t.glow,tip,[.027,.026,.031],undefined,8);
    }
    for(const f of sides) {
      hoop(s,t.trim,[x,.043,f*.202],.118,.023);
      s.orb(t.light,[x,.047,f*.209],[.098,.097,.097]);
    }
  }
}

function raptor(s: Sculpt, t: ArmorTheme, d: number) {
  const x = .102*d;
  const sea = t.set === "waves", raven = t.set === "naxx", fire = t.set === "molten";
  // Long hooked bill and two cheek plates. On the reef set the bill is a
  // wedge-shaped snout, with pale teeth below a single continuous jaw.
  const face = raven ? t.trim : sea ? t.plate : t.dark;
  s.orb(face,[x,.096,-.135],[.164,.164,.177]);
  for (const f of sides) {
    s.orb(t.dark,[x+.087*f,.123,-.27],[.067,.049,.043],[0,0,.39*f],12);
    s.orb(t.glow,[x+.087*f,.123,-.306],[.043,.021,.022],[0,0,.39*f],10);
    s.tube(sea ? t.trim : t.plate,[[x,.109,-.279],[x+.084*f,.174,-.285],[x+.15*f,.181,-.15]],
      [.021,.033,.014],8,3);
    if (sea) for(let j=0;j<3;j++) {
      const u=x+(.027+j*.033)*f,z=-.338+j*.022;
      s.tube(t.light,[[u,.039,z],[u,-.026+j*.01,z+.002]],[.018,.001],6,1);
    }
  }
  if (sea) {
    s.orb(t.plate,[x,.072,-.245],[.143,.085,.141]);
    blade(s,t.plate,t.light,[x,.202,-.081],[x+.133*d,.452,.209],.114,-.065*d);
    for(let i=0;i<3;i++) {
      s.tube(t.glow,[[d*.229,.086,-.118+i*.058],[d*.254,.027,-.143+i*.058]],[.009,.004]);
    }
  } else {
    s.tube(raven ? t.dark : t.trim,[[x,.108,-.239],[x,.061,-.335],[x,.006,-.383],[x,-.074,-.355]],
      [.061,.071,.033,.002],11,4);
    s.tube(t.light,[[x,.162,-.275],[x,.102,-.377],[x,.013,-.407]],[.01,.015,.001]);
  }
  const count=fire?6:raven?5:4;
  for(let i=0;i<count;i++) {
    const f=i/(count-1);
    const tint=fire ? i%2?t.glow:t.trim : raven ? i%2?t.dark:t.plate : sea ? i%2?t.plate:t.glow : i%2?t.cloth:t.trim;
    blade(s,tint,raven?t.glow:t.light,[x,.156-f*.12,-.07+f*.132],
      [x+d*(.147+f*.22),.49-.399*f,.228+f*.14],.077,d*(raven?-.045:.034));
  }
  if (fire) flame(s,t,x,.166,.021,.277,d);
  if (raven) horn(s,t,[x+.055*d,.085,-.143],[x+.144*d,.194,-.062],[x+.174*d,.396,.023],.054);
  if (t.set === "pvp") {
    s.loft(t.trim,[[.202,.116,.119,x,-.126],[.238,.103,.112,x,-.13],[.268,.038,.049,x,-.134]],16);
    blade(s,t.cloth,t.trim,[x,.244,-.137],[d*.155,.552,.172],.072,d*.025);
  }
}

function ambush(s: Sculpt, t: ArmorTheme, d: number) {
  const x = d*.134;
  if (t.set === "molten") {
    // A flared serpent hood above the pauldron and a pair of white-hot fangs.
    s.tube(t.plate,[[d*.22,.009,.046],[d*.312,.13,.115],[d*.304,.287,.054],[d*.257,.288,-.092]],
      [.063,.104,.082,.058],12,4);
    s.orb(t.trim,[d*.255,.276,-.131],[.107,.058,.127],undefined,12);
    for(const f of sides) {
      const a=d*.255+f*.055;
      s.orb(t.glow,[a,.283,-.229],[.032,.019,.016],undefined,8);
      s.tube(t.light,[[a,.264,-.199],[a,.191,-.213],[a,.141,-.19]],[.025,.017,.001],7,2);
      blade(s,t.plate,t.glow,[a,.179,.058],[d*.297+.149*f,.382,.123],.074);
    }
    for(let i=0;i<3;i++) blade(s,t.glow,t.trim,[x,.06-i*.065,-.127],[d*(.425-i*.035),.127-i*.113,.125],.04,d*.034);
  } else if (t.set === "naxx") {
    s.orb(t.dark,[x,.104,-.098],[.141,.124,.148]);
    s.orb(t.glow,[x,.168,.061],[.09,.103,.105],undefined,9);
    for(const f of sides) {
      for (let i=0;i<3;i++) {
        s.orb(i===2 ? t.light : t.glow,[x+f*(.029+i*.027),.083+i*.032,-.242+i*.014],[.017,.02,.018],undefined,8);
        const leg:Point[]=[[x,.137,.063*i-.063],[.32*d,.316-i*.069,f*(.107+i*.038)],
          [d*(.434+i*.025),.257-i*.103,f*(.165+i*.046)],[d*(.47-i*.017),-.044-i*.096,f*.23]];
        s.tube(t.dark,leg,[.033,.029,.025,.002],8,1);
        s.tube(t.trim,leg.slice(1,3),[.032,.028],8,1);
        s.orb(t.glow,leg[1],[.033,.033,.033],undefined,8);
      }
    }
  } else if (t.set === "pvp") {
    for (let i=-1;i<=1;i++) {
      const p:Point=[x,.044,.077*i], q:Point=[d*(.451-.108*i),.328+.095*i,.177+i*.122];
      blade(s,i===0?t.cloth:t.trim,t.glow,p,q,.062,d*.031);
      s.tube(t.dark,[[x,.021,.077*i],[d*.243,.153,.089*i]],.021,8,1);
    }
    crest(s,t,[x,.054,-.193],.107,6);
    hoop(s,t.trim,[d*.205,-.102,-.163],.064,.01);
  } else {
    for (const f of sides) {
      for (const h of [0,.117]) {
        const arc:Point[]=[[x,-.088+h,f*.162],[d*.302,.012+h,f*.164],[d*.383,.152+h,f*.087],
          [d*.414,.242+h,-.049*f],[d*.405,.283+h,-.141*f]];
        s.tube(h?t.trim:t.plate,arc,[.035,.059,.051,.035,.002],9,4);
        s.tube(t.glow,arc.map(([u,v,z]):Point=>[u+.042*d,v-.022,z]),[.005,.014,.013,.006,.001]);
      }
      s.orb(t.light,[d*.177,.124,f*.119],[.051,.051,.051]);
    }
  }
}

function dread(s: Sculpt, t: ArmorTheme, d: number) {
  const x = d*.121;
  skull(s,t,[x,.041,-.267],.152,t.set==="pvp"?t.plate:t.trim);
  if(t.set === "molten") {
    for(const f of sides) {
      const a=x+.1*f;
      const ram:Point[]=[[a,.139,-.202],[a+f*.066,.211,-.074],[a+f*.107,.316,-.084],[a+f*.115,.312,-.206],
        [a+f*.114,.254,-.324],[a+f*.08,.137,-.334],[a+f*.047,.117,-.28]];
      s.tube(t.dark,ram,[.06,.076,.073,.06,.053,.038,.002],12,4);
      for(let i=1;i<5;i++) {
        const q=ram[i], next=ram[i+1];
        s.tube(i%2?t.trim:t.glow,[q,q.map((u,k)=>u+(next[k]-u)*.26) as Point],[.085-i*.006,.081-i*.006],10,1);
      }
    }
    flame(s,t,x,.163,.02,.411,d);
    flame(s,t,x+.134*d,.124,.072,.273,d);
  } else if(t.set === "naxx") {
    for(let i=0;i<4;i++) {
      const u=d*(-.035+i*.115);
      horn(s,t,[u,.123,.012],[u+.023*d,.33-i*.031,.102],[u+d*(.035+i*.041),.6-i*.075,.144+i*.034],.062);
      s.tube(t.trim,[[u,.111,-.125],[u,.221,-.01],[u,.213,.224],[u,-.065,.257]],[.023,.051,.035,.001],9,3);
    }
    for (const f of sides) horn(s,t,[x+f*.104,-.051,-.254],[x+f*.157,.013,-.36],[x+f*.202,.161,-.327],.044);
  } else if(t.set === "pvp") {
    crown(s,t,x,.162,.178,.218,true);
    for(const f of sides) {
      blade(s,t.dark,t.trim,[d*.17,.052,f*.121],[d*.48,.265,f*.152],.124,-d*.021);
      blade(s,t.plate,t.glow,[d*.196,.013,f*.122],[d*.501,.087,f*.176],.069,d*.015);
      for(let i=0;i<6;i++) hoop(s,t.trim,[d*(.108+.046*i),-.115-.098*sin(i*.628),.173*f],.031,.009);
    }
  } else {
    // Coral tines and spectral tentacles entwine the drowned skull.
    for(const f of sides) {
      const u=x+f*.103;
      const branch:Point[]=[[u,.102,.018],[u+.052*f,.17,.074],[u+.039*f,.319,.025],[u+.1*f,.479,.038]];
      s.tube(t.plate,branch,[.068,.058,.043,.005],10,3);
      for(let i=1;i<=2;i++) {
        const [h,k,z]=branch[i];
        s.tube(t.glow,[branch[i],[h+f*.084,k+.024,z],[h+.087*f,k+.138,z-.063]],[.032,.021,.003]);
      }
      s.tube(t.glow,[[u,.032,-.307],[u+.084*f,-.028,-.288],[u+.089*f,-.182,-.287],[u+.011*f,-.229,-.317],
        [u-.017*f,-.189,-.335]],[.035,.032,.026,.015,.002],8,4);
    }
  }
}

export function martialShoulder(s: Sculpt, d: number, t: ArmorTheme, relic?: string) {
  const heavy = t.kind === "warrior" || t.kind === "deathknight";
  shell(s,t,d,heavy);
  if (t.kind === "warrior") bastion(s,t,d);
  if (t.kind === "paladin") sanctuary(s,t,d);
  if (t.kind === "hunter") raptor(s,t,d);
  if (t.kind === "rogue") ambush(s,t,d);
  if (t.kind === "deathknight") dread(s,t,d);
  gem(s,t,[d*.077,-.093,heavy ? -.269 : -.19],.042,relic ? "g"+relic : t.glow);
}

function warriorHelm(s: Sculpt, t: ArmorTheme) {
  if (t.set === "pvp") {
    plume(s,t,0,.052,.428);
    s.tube(t.trim,[[0,.127,-.19],[0,.263,-.114],[0,.288,.035],[0,.204,.167]],.041,12,4);
    crest(s,t,[0,.15,-.225],.078,6);
  } else if (t.set === "naxx") {
    skull(s,t,[0,.166,-.221],.084);
  } else {
    gem(s,t,[0,.147,-.231],.082);
  }
  for (const d of sides) {
    if(t.set === "molten") {
      horn(s,t,[.163*d,.102,.01],[.354*d,.218,.048],[.411*d,.45,-.082],.093);
      flame(s,t,.104*d,.185,.039,.194,d);
      s.tube(t.glow,[[.228*d,.018,-.043],[.196*d,.145,-.101],[.074*d,.222,-.128],[.015*d,.262,-.01]],.013,7,1);
    } else if (t.set === "naxx") {
      for (let i=0;i<3;i++) horn(s,t,[d*(.072+.068*i),.191-i*.043,.012],[d*(.089+.094*i),.33-i*.062,.023],
        [d*(.106+.114*i),.537-i*.119,-.027],.047);
      s.tube(t.glow,[[d*.022,.088,-.238],[d*.167,.16,-.192],[d*.252,.195,-.083]],.012);
    } else if(t.set === "pvp") {
      hoop(s,t.trim,[.182*d,.078,-.163],.064,.017);
      for(let i=0;i<3;i++) blade(s,t.trim,t.light,[d*.192,.043+i*.04,-.144],
        [d*(.303-i*.031),.109+i*.094,.118],.038,-.015*d);
    } else {
      for (let i=0;i<3;i++) blade(s,i%2?t.trim:t.plate,t.light,[d*(.042+i*.074),.201-i*.047,-.098],
        [d*(.086+i*.163),.486-i*.091,.194+i*.027],.078,.044*d);
      s.tube(t.glow,[[d*.04,.158,-.219],[d*.163,.2,-.12],[d*.213,.08,-.027]],.016);
    }
  }
}

function paladinHelm(s: Sculpt, t: ArmorTheme) {
  if (t.set === "molten") {
    hoop(s,t.trim,[0,.082,.141],.354,.022);
    hoop(s,t.glow,[0,.082,.141],.327,.012);
    for(let i=0;i<=8;i++) {
      const a=i*PI/8;
      s.tube(i%2?t.glow:t.trim,[[.332*cos(a),.082+.332*sin(a),.14],[.386*cos(a),.082+.386*sin(a),.144],
        [.466*cos(a),.082+.466*sin(a),.157]],[.015,.031,.001],8,1);
    }
    crest(s,t,[0,.177,-.243],.095,8);
  } else if (t.set==="pvp") {
    crown(s,t,0,.144,.226,.255);
    gem(s,t,[0,.207,-.272],.076);
  } else if (t.set === "naxx") {
    for (const d of sides) {
      const a = d>0 ? -.38 : PI*.55;
      hoop(s,t.trim,[0,.034,.127],.374,.024,a,a+1.79);
      hoop(s,t.glow,[0,.034,.127],.34,.011,a,a+1.79);
      s.tube(t.trim,[[.198*d,.121,-.151],[.302*d,.286,-.05],[.293*d,.409,.086]],[.061,.042,.001]);
    }
    gem(s,t,[0,.417,.093],.077);
    s.tube(t.light,[[0,.113,-.24],[0,.302,-.23]],.014);
    s.tube(t.light,[[-.067,.22,-.235],[.067,.22,-.235]],.014);
  } else {
    for(const d of sides) for(let i=0;i<3;i++) {
      blade(s,i%2?t.trim:t.plate,t.light,[d*.161,.126-i*.039,-.131],[d*(.203+.107*i),.467-i*.106,.133],.075,-.02*d);
      s.orb(t.trim,[d*.208,.081-i*.057,-.133],[.029,.029,.029],undefined,8);
    }
    hoop(s,t.trim,[0,.206,-.212],.106,.02);
    s.orb(t.light,[0,.206,-.235],[.076,.076,.059]);
  }
}

function hunterHelm(s: Sculpt, t: ArmorTheme) {
  const fire=t.set==="molten", raven=t.set==="naxx";
  if(t.set==="pvp") {
    s.loft(t.trim,[[.129,.237,.239],[.151,.231,.232],[.173,.22,.21]],20);
    for(let i=0;i<3;i++) blade(s,i===1?t.cloth:t.trim,t.light,[.04,.218,.024],[.27+.063*i,.511-.066*i,.167+i*.079],.067,-.076);
  }
  if (raven) {
    skull(s,t,[0,.198,-.224],.083);
    s.tube(t.trim,[[0,.147,-.254],[0,.058,-.303],[0,-.041,-.304]],[.037,.028,.002],9,4);
  } else gem(s,t,[0,.184,-.237],.063);
  for(const d of sides) {
    if(t.set==="pvp") {
      blade(s,t.trim,t.light,[.171*d,.016,-.174],[.264*d,.284,.041],.048,d*.034);
      hoop(s,t.trim,[.213*d,-.05,-.136],.053,.009);
    } else if(t.set==="waves") {
      for(let i=0;i<4;i++) blade(s,i%2?t.trim:t.plate,t.glow,[.148*d,.185-.044*i,-.126],
        [d*(.214+i*.066),.364-.112*i,.176],.069,.029*d);
    } else {
      for(let i=0;i<3;i++) blade(s,fire ? i%2?t.plate:t.glow : i%2?t.dark:t.trim,fire?t.light:t.glow,
        [.092*d,.185-.034*i,-.159],[d*(.185+i*.094),.441-.119*i,(raven?.2:.016)+.05*i],.068,(fire?.035:-.03)*d);
      if(fire) flame(s,t,.013*d,.221,.006,.173,d);
    }
    s.tube(t.trim,[[0,.121,-.226],[d*.125,.158,-.197],[d*.217,.084,-.127],[d*.234,-.048,-.052]],[.014,.028,.026,.004]);
  }
}

function rogueHelm(s: Sculpt, t: ArmorTheme) {
  for(const d of sides) {
    if(t.set==="molten") {
      horn(s,t,[.149*d,.146,-.033],[.286*d,.217,-.004],[.241*d,.399,-.082],.058);
      s.tube(t.trim,[[.062*d,-.073,-.264],[.067*d,-.151,-.295],[.041*d,-.241,-.269]],[.026,.018,.002],9,4);
      s.tube(t.glow,[[.112*d,.071,-.208],[.063*d,.182,-.185],[.074*d,.28,-.056]],[.008,.014,.002]);
    } else if(t.set==="naxx") {
      for(let i=0;i<3;i++) {
        const x=d*(.041+i*.043), y=.183-i*.034;
        s.orb(t.dark,[x,y,-.211],[.039,.044,.036],undefined,9);
        s.orb(t.glow,[x,y,-.237],[.02,.024,.016],undefined,8);
        s.tube(t.plate,[[x,y,-.189],[d*(.114+.076*i),y+.123,-.129],[d*(.15+.094*i),y+.055,-.065],
          [d*(.184+.077*i),y-.09,-.092]],[.017,.026,.018,.001],8,1);
      }
    } else if(t.set==="pvp") {
      const mask = (h:number):Point => [d*(.107+.105*cos(h)),.049+.062*sin(h)+.041*cos(h),-.269+.012*cos(h)];
      s.tube(t.trim,Array.from({length:15},(_,i)=>mask(i*tau/14)),.016,8,1);
      for(let i=0;i<3;i++) blade(s,i===1?t.cloth:t.trim,t.light,[.162*d,.05,-.185],
        [d*(.211+.069*i),.322-.08*i,.026],.044,.032*d);
    } else {
      for(let i=0;i<3;i++) {
        const y=.111-i*.054;
        s.tube(i===1?t.glow:t.trim,[[0,y+.031,-.256],[.127*d,y+.06,-.231],[d*.197,y+.033,-.124],
          [d*.304,y+.136,.132]],[.007,.019,.027,.001],8,4);
      }
    }
  }
  if(t.set!=="naxx") gem(s,t,[0,.155,-.237],.042);
}

function deathHelm(s: Sculpt, t: ArmorTheme) {
  if(t.set==="pvp") crown(s,t,0,.204,.233,.279,true);
  if(t.set==="molten") flame(s,t,0,.217,.06,.312,1);
  for(const d of sides) {
    if(t.set==="molten") {
      const path:Point[]=[[.151*d,.131,.087],[.327*d,.292,.138],[.403*d,.344,-.018],
        [.405*d,.254,-.211],[.33*d,.161,-.242],[.305*d,.127,-.181]];
      s.tube(t.dark,path,[.107,.097,.079,.063,.029,.002],12,4);
      for(let i=1;i<4;i++) s.tube(i===2?t.glow:t.trim,[path[i],path[i].map((v,k)=>v+.18*(path[i+1][k]-v)) as Point],
        [.114-i*.013,.11-i*.013],10,1);
    } else if(t.set==="naxx") {
      horn(s,t,[d*.142,.119,.024],[d*.238,.304,.04],[d*.175,.579,-.047],.086);
      horn(s,t,[d*.214,.09,-.042],[d*.323,.173,-.062],[d*.376,.373,-.113],.053);
      skull(s,t,[d*.242,.07,-.102],.058);
    } else if(t.set==="pvp") {
      blade(s,t.dark,t.trim,[d*.142,.126,-.094],[d*.454,.357,.076],.076,d*.027);
      blade(s,t.plate,t.glow,[d*.205,.056,-.118],[d*.41,.189,.118],.065,d*.026);
    } else {
      const branch:Point[]=[[.161*d,.148,-.057],[.242*d,.251,-.037],[.213*d,.348,-.025],[.283*d,.518,.043]];
      s.tube(t.trim,branch,[.07,.041,.039,.002],10,4);
      for(let i=1;i<3;i++) s.tube(t.glow,[branch[i],[d*(.294+i*.027),.142+.1*i,.001],
        [d*(.412-i*.025),.286+.102*i,.048]],[.029,.021,.002]);
    }
  }
}

// The paladin's ceremonial mantle hangs from the skirt joint. The embroidered
// front and back follow the cloth through running, jumping and mounted poses.
export function martialRobe(root: TransformNode, t: ArmorTheme) {
  const s = new Sculpt(root, t.set + "-surcoat");
  for (const f of sides) {
    const z=.33*f;
    if(t.set==="molten") {
      for(let i=-1;i<=1;i++) {
        const x=i*.137;
        s.plate(t.trim,[[x-.069,.762],[x+.069,.762],[x+.083,.341],[x,.13+Math.abs(i)*.068],
          [x-.083,.341]],z,.039);
        s.plate(t.cloth,[[x-.052,.738],[x+.052,.738],[x+.064,.336],[x,.193+Math.abs(i)*.068],
          [x-.064,.336]],z+f*.02,.021);
        flame(s,t,x,.354,z+.03*f,i?.142:.244,i);
      }
    } else if(t.set==="naxx") {
      s.plate(t.dark,[[-.16,.769],[.16,.769],[.119,.439],[0,.211],[-.119,.439]],z,.049);
      for(const d of sides) {
        const line:Point[]=[[0,.185,z],[.145*d,.422,z+.024*f],[.168*d,.733,z+.018*f]];
        s.tube(t.trim,line,[.013,.028,.018],8,3);
        for(let i=0;i<4;i++) blade(s,i%2?t.trim:t.plate,t.light,[d*.147,.504+.065*i,z],
          [d*(.344-i*.018),.193+.105*i,.164*f],.079,-d*.05);
      }
      hoop(s,t.trim,[0,.494,z+f*.019],.099,.02);
      s.tube(t.glow,[[0,.289,z+f*.046],[0,.613,z+f*.046]],[.004,.022],7,1);
      s.tube(t.glow,[[-.078,.509,z+f*.046],[.078,.509,z+f*.046]],.016,7,1);
    } else if(t.set==="pvp") {
      s.plate(t.trim,[[-.15,.773],[.15,.773],[.144,.191],[0,.092],[-.144,.191]],z,.039);
      s.plate(t.cloth,[[-.124,.752],[.124,.752],[.122,.208],[0,.124],[-.122,.208]],z+f*.025,.022);
      for(const d of sides) {
        s.tube(t.trim,[[0,.24,.359*f],[d*.091,.317,.37*f],[d*.092,.732,.366*f]],
          [.019,.011,.008],7,1);
        for(let i=0;i<4;i++) {
          const y=.418+.087*i,x=d*(.208+.015*i);
          s.plate(i%2?t.plate:t.trim,[[x-.075,y],[x,y-.144],[x+.075,y],[x+.057,y+.053],
            [x-.057,y+.053]],f*(.225+i*.013),.052);
        }
      }
      crest(s,t,[0,.523,.379*f],.114,6);
      gem(s,t,[0,.276,.373*f],.033);
    } else {
      for(let i=-2;i<=2;i++) {
        const x=i*.125;
        const a=Math.abs(i);
        const p:Point=[x*.59,.728,(.27-a*.012)*f];
        const q:Point=[x*1.22,.119+.071*a,f*(.338-a*.087)];
        blade(s,i%2?t.plate:t.trim,t.glow,p,q,.099,.009*i);
        s.orb(t.light,[q[0],q[1]+.026,q[2]],[.026,.03,.021],undefined,8);
      }
      gem(s,t,[0,.586,z],.081);
    }
  }
  s.finish();
}


export function martialGreave(s: Sculpt, d: number, t: ArmorTheme) {
  const heavy = t.kind === "warrior" || t.kind === "deathknight";
  if (t.set === "naxx" && heavy) {
    skull(s,t,[0,-.008,-.149],.069);
  } else if (t.set === "pvp") {
    crest(s,t,[0,0,-.15],.082,6);
  } else gem(s,t,[0,0,-.151],heavy?.061:.046);
  if(t.set === "molten") {
    for(let i=0;i<2;i++) {
      const y=-.05-.117*i;
      s.tube(t.glow,[[.022*d,y-.091,-.122],[.041*d,y-.04,-.136],[.085*d,y,-.089]],[.004,.012,.002]);
      horn(s,t,[d*.09,y,-.062],[d*.141,y+.031,-.052],[d*(heavy?.205:.171),y+.113,-.019],.031);
    }
  } else if(t.set === "naxx") {
    for (let i=0;i<3;i++) {
      const y=-.129-i*.05;
      s.tube(t.trim,[[d*.106,y,.018],[d*.076,y,-.089],[d*.016,y-.04,-.112]],[.014,.021,.003],7,1);
    }
  } else {
    for(let i=0;i<3;i++) blade(s,i===1?t.plate:t.trim,t.set==="waves"?t.glow:t.light,
      [.077*d,-.149+.047*i,-.069],[d*(.133+i*.029),-.066+i*.081,.034],.034,-.012*d);
  }
}

// Match the centrepiece and tassets to the class. These plates follow the
// breastbone, with a split under the hip sockets for running animations.
function cuirass(s:Sculpt,t:ArmorTheme) {
  const {kind,set}=t;
  const knight=kind==="deathknight", fighter=kind==="warrior", saint=kind==="paladin";
  const hunter=kind==="hunter", plate=fighter || saint || knight;
  const w=hunter?.245:.288;
  const y=saint?.847:hunter?.776:.793;
  const depth=plate?.229:.219;
  s.loft(t.dark,[[y-.073,w*.94,depth*.94],[y-.047,w*1.04,depth],[y+.044,w*1.04,depth],[y+.067,w,depth*.96]],18,.68);
  for(const d of sides) {
    const row=(x:number,h:number,z:number):Point=>[d*x,h,-z];
    for(const f of sides) {
      const by=y+f*.051;
      s.tube(t.trim,[[0,by,-depth-.014],[d*w*.704,by,-depth*.827],[d*w*1.016,by,.013]],.015,7,3);
    }
    const tx=d*(hunter?.191:saint?.257:.264);
    if(fighter || knight) {
      // Split waist armour. Heavy iron lames, hooked bone, fluted leather
      // or shark-fin tassets each cast a different silhouette in profile.
      if(set==="molten") {
        for(let i=0;i<3;i++) {
          const h=.606+.108*i;
          const x=tx*(1.12-.057*i);
          s.plate(t.trim,[[x-.098,h],[x+.098,h],[x+.087,h-.084],[x+.036*d,h-.168],
            [x-.093,h-.089]],-.177-i*.013,.074);
          s.plate(t.plate,[[x-.073,h],[x+.073,h],[x+.064,h-.085],[x+.029*d,h-.142],
            [x-.077,h-.071]],-.216-i*.013,.029);
          s.tube(t.glow,[[x,h-.114,-.244-i*.012],[x,h-.066,-.245-i*.012]],[.003,.014],6,1);
        }
      } else if(set==="naxx") {
        for(let i=0;i<3;i++) {
          const x=tx*(.79+.237*i);
          horn(s,t,[x,.793,-.197],[x+.064*d,.673,-.225],[x-.025*d,.422+.049*i,-.192],.054);
        }
      } else if(set==="pvp") {
        for(let i=0;i<3;i++) {
          const x=tx*(.447+.339*i), h=.374+.056*i;
          s.plate(t.cloth,[[x-.041,.788],[x+.041,.788],[x+.044,h+.072],[x,h],[x-.044,h+.072]],-.237,.035);
          s.plate(t.trim,[[x-.044,h+.122],[x+.044,h+.122],[x+.044,h+.072],[x,h],[x-.044,h+.072]],-.256,.021);
          s.orb(t.glow,[x,h+.079,-.267],[.017,.018,.009],undefined,8);
        }
      } else {
        for(let i=0;i<3;i++) blade(s,i===1?t.plate:t.trim,t.glow,[tx,.805,-.174],
          [d*(.341+.029*i),.415+.113*i,-.102],.091,d*.053);
      }
    }
    if (knight) {
      for(let i=0;i<3;i++) {
        const h=.884+i*.121;
        const color=set==="naxx"?t.trim:i%2?t.dark:t.plate;
        s.tube(color,[row(.009,h,.243),row(.164,h+.063,.25),row(.282,h+.102,.113)],
          [.018,.062,.032],9,4);
        s.tube(t.glow,[row(.028,h,.263),row(.145,h+.042,.287),row(.214,h+.053,.214)],
          [.008,.013,.003],6,2);
      }
      if(set==="pvp") for(let i=0;i<5;i++)
        hoop(s,t.trim,[tx*(.13+.176*i),.745-.108*sin(i*PI/4),-.241],.031,.009);
    } else if (fighter) {
      const cover:XY[]=[[.026*d,1.151],[.233*d,1.302],[.293*d,1.144],
        [.221*d,.946],[.02*d,.871]];
      s.plate(t.plate,cover,-.233,.039);
      if(set==="molten") {
        for(let i=0;i<4;i++) {
          const x=.037+i*.049;
          s.tube(t.dark,[row(x,.956+x*.338,.26),row(x+.012,1.126+x*.56,.259)],.026,7,1);
          s.tube(t.glow,[row(x,.963+x*.338,.281),row(x+.012,1.116+x*.56,.281)],.013,7,1);
        }
      } else if(set==="naxx") {
        for(let i=0;i<3;i++) {
          const h=.9+i*.124;
          s.tube(t.trim,[row(.018,h,.259),row(.183,h+.056,.283),row(.302,h+.154,.159)],[.01,.04,.021],7,3);
        }
      } else for(let i=0;i<3;i++) {
        blade(s,i===1?t.plate:t.trim,set==="pvp"?t.light:t.glow,row(.021,.885+.09*i,.268),
          row(.287,1.042+.119*i,.203),.061,(set==="pvp"?-.045:.032)*d);
      }
    } else if(hunter || saint) {
      for(let i=0;i<3;i++) {
        const ix=.039+i*.057;
        const color=set==="molten" ? i===1?t.glow:t.trim : i===1?t.plate:t.trim;
        blade(s,color,set==="pvp"?t.light:t.glow,row(ix,1.054,.211-.015*i),
          row(.078+i*.106,.704+.027*i,.234-.03*i),.056,d*.016);
        if(hunter) {
          blade(s,color,t.glow,row(.133,.839,.23),row(.213+i*.045,.377+i*.077,.19-.054*i),.054,d*.023);
          s.tube(t.trim,[row(.036,1.173,.228),row(.115,1.236,.211),row(.202,1.301,.143)],
            [.039,.024,.002],7,2);
        }
      }
      if(saint) gem(s,t,[d*.151,1.222,-.209],.049);
    } else {
      // The rogue carries a pair of poison flasks or ceramic charges.
      const flask=tx*.919;
      s.orb(t.dark,[flask,.73,-.148],[.101,.144,.082]);
      s.orb(t.glow,[flask,.728,-.188],[.065,.104,.052],undefined,10);
      s.tube(t.trim,[[flask,.797,-.178],[flask,.851,-.178]],[.072,.053],7,1);
      s.tube(t.plate,[[flask-.063,.729,-.208],[flask,.711,-.241],[flask+.064,.729,-.208]],
        [.013,.024,.016],7,1);
      if(set==="naxx") {
        for(let i=0;i<4;i++) {
          const h=.904+i*.069;
          s.tube(t.trim,[row(.037,1.083,.277),row(.143,h+.027,.241),row(.259,h-.052,.143)],
            [.021,.013,.003],6,1);
        }
      } else for(let i=0;i<2;i++) {
        const h=.926+.116*i;
        blade(s,i?t.trim:t.plate,t.glow,row(.024,h,.228),row(.242,h+.126,.159),.046,d*.029);
      }
    }
  }
  const front=knight || fighter?-.292:-.264;
  if (set==="pvp") {
    crest(s,t,[0,y,-.274],plate?.111:.092,plate?8:6);
    crest(s,t,[0,1.189,front-.029],fighter?.143:.109,saint?8:6);
  } else if(set==="naxx") {
    if(saint) gem(s,t,[0,y,-.269],.084);
    else skull(s,t,[0,y,-.261],knight?.097:.074);
    if(knight || fighter) skull(s,t,[0,1.176,front-.029],.102);
    else gem(s,t,[0,1.112,front],.075);
  } else if(set==="waves") {
    hoop(s,t.trim,[0,y,-.275],.089,.018);
    s.orb(t.light,[0,y,-.264],[.067,.067,.071],undefined,14);
    for(let i=-1;i<=1;i++) blade(s,i?t.trim:t.plate,t.glow,[0,1.035,front],[i*.125,1.286-.023*Math.abs(i),front],.046,i*.013);
  } else {
    gem(s,t,[0,y,-.265],plate?.088:.067);
    flame(s,t,0,1.034,front-.019,.198,1);
  }
  if(hunter) {
    const z=-.283;
    if(set==="naxx") skull(s,t,[0,.582,z],.05);
    else if(set==="pvp") crest(s,t,[0,.582,z],.084,6);
    else gem(s,t,[0,.582,z],.058);
  }
}


export function martialArmor(upper: TransformNode, neck: TransformNode, t: ArmorTheme) {
  const helm = new Sculpt(neck, t.set + "-helm");
  if(t.kind==="warrior") warriorHelm(helm,t);
  if(t.kind==="paladin") paladinHelm(helm,t);
  if(t.kind==="hunter") hunterHelm(helm,t);
  if(t.kind==="rogue") rogueHelm(helm,t);
  if(t.kind==="deathknight") deathHelm(helm,t);
  helm.finish();
  // Carry the collection's crest onto the back, visible in the chase camera.
  const s = new Sculpt(upper,t.set+"-insignia");
  cuirass(s,t);
  const z = t.kind==="hunter" ? .343 : t.kind==="warrior" ? .365 : .294;
  for (const d of sides) {
    s.tube(t.trim,[[0,1.105,z],[d*.109,1.188,z-.017],[d*.212,1.264,.173],[d*.257,1.327,.037]],
      [.021,.037,.024,.016],9,3);
    s.tube(t.glow,[[0,1.092,z+.018],[d*.115,1.17,z+.008],[d*.18,1.225,.25]],
      [.011,.014,.002],7,2);
  }
  s.plate(t.dark,[[0,1.293],[.135,1.173],[0,.974],[-.135,1.173]],z,.041);
  if(t.set==="pvp") crest(s,t,[0,1.152,z+.033],.132,8);
  else if(t.set==="molten") {
    for(let i=-1;i<=1;i++) blade(s,t.glow,t.light,[i*.037,1.079,z+.033],[i*.075,1.294-.078*Math.abs(i),z+.039],.041,.02);
  } else {
    hoop(s,t.trim,[0,1.157,z+.027],.11,.014);
    if(t.set==="naxx") gem(s,t,[0,1.153,z+.032],.091);
    else s.orb(t.glow,[0,1.157,z+.021],[.079,.079,.063]);
  }
  s.finish();
}
