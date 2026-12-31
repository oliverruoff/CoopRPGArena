import { type Scenery, type Point } from "./scenery";
import { type RaidObstacle } from "./raid-terrain-floor";
import { chamber } from "./naxx-terrain-floor";

const { cos, sin, PI } = Math, tau = PI * 2;
const iron = 0x303044, soot = 0x151524, bone = 0xc3b9a2;
const metal = 1, lit = 2, glass = 3, fluid = 4, cloth = 5, silk = 6, arc = 7;

// Coordinates in the local frame of a bay or obstacle. Negative depth faces
// the centre of the room. One copy of the geometry serves every camera angle.
export function frame([x,y,z]: Point, angle: number, scale = 1) {
  const c = cos(angle) * scale, s = sin(angle) * scale;
  return (u: number, v: number, depth = 0): Point => [x + c*u + s*depth, y + v*scale, z - s*u + c*depth];
}
type Local = ReturnType<typeof frame>;

export function fixtures(scene: Scenery, motes: Scenery, room: number, low: boolean) {
  const { jewel, light, metal: trim, banner, stone } = chamber(room);
  const s = scene;
  function lantern(p: Point, size: number, color = jewel) {
    const [x,y,z] = p;
    s.cone(iron,x,y-size,z,size*.27,size*.51,size*.66,6,metal);
    s.cone(color,x,y-size*.5,z,size*.32,size*1.25,size*.2,6,lit);
    s.cone(trim,x,y+size*.7,z,size*.59,size*.62,.02,6,metal);
    motes.billboard(color,p,Math.min(4.96,size*3.86));
  }
  function crystal(p: Point, r: number, h: number, color = jewel, lean = 0) {
    const [x,y,z] = p;
    const ring: Point[] = [];
    for (let i=0;i<6;i++) {
      const a=i*tau/6;
      ring.push([x+r*cos(a)+lean*.68,y+h*(.62+.095*sin(a)),z+r*sin(a)]);
    }
    for (let i=0;i<6;i++) {
      const j=(i+1)%6;
      const foot=(k:number):Point => [x+r*.69*cos(k*tau/6),y,z+r*.69*sin(k*tau/6)];
      s.face(color,[foot(i),ring[i],ring[j],foot(j)],glass);
      s.face(i===2 ? light : color,[ring[i],ring[j],[x+lean,y+h,z]],glass);
    }
  }
  function skull(o: Local, r: number) {
    const p=(u:number,v:number,d=0)=>o(u*r,v*r,d*r);
    s.cone(bone,...p(0,-.52),r*.64,r*.84,r,8);
    s.cone(bone,...p(0,.32),r,r*.68,r*.61,8);
    for (const sign of [-1,1]) {
      s.face(soot,[p(.05*sign,.14,-1),p(.72*sign,.36,-.75),p(.57*sign,-.22,-.81),p(.17*sign,-.27,-.955)]);
      s.face(jewel,[p(.17*sign,.035,-1.02),p(.52*sign,.136,-.872),p(.34*sign,-.11,-.975)],lit);
      s.beam(bone,p(.71*sign,.04,-.48),p(.46*sign,-.63,-.44),.31*r);
      for (let i=0;i<2;i++) {
        const x=sign*(.115+i*.207);
        s.beam(bone,p(x,-.38,-.57),p(x,-.915+i*.166,-.623),.154*r);
      }
    }
    s.face(soot,[p(-.158,-.484,-.77),p(.158,-.484,-.77),p(0,-.172,-.862)]);
  }
  function web(o: Local, radius: number) {
    const point=(a:number,r:number) => o(cos(a)*r*radius, sin(a)*r*radius, r*.28);
    const n=low ? 7 : 9;
    for(let i=0;i<n;i++) {
      const a=tau*i/n, d=tau/n;
      s.beam(0xb9c9e6,o(0,0),point(a,1.14),.036,.028,silk);
      for(const r of low ? [.42,.87] : [.21,.43,.65,.89]){
        if(i===2 && r<.6) continue;
        const start=point(a,r), mid=point(a+d*.5,r*.84), end=point(a+d,r);
        s.face(0xcfdfff,[start,mid,point(a+d*.5,r*.84-.019),point(a,r-.019)],silk);
        s.face(0xd2dbff,[mid,end,point(a+d,r-.019),point(a+d*.5,r*.84-.019)],silk);
      }
    }
  }
  function egg([x,y,z]: Point, r: number) {
    s.cone(0x756783,x,y,z,r*.38,.59*r,r*.85,8,silk);
    s.cone(0xa6a7bd,x,y+.59*r,z,r*.85,.63*r,r,8,silk);
    s.cone(0xcbc4db,x,y+1.22*r,z,r,.61*r,r*.777,8,silk);
    s.cone(0xd6ced5,x,y+1.83*r,z,r*.777,.57*r,r*.24,8,silk);
    for (let i=0;i<5;i++){
      const a=tau*i/5;
      const p:Point=[x+cos(a)*r*.98,y+1.21*r,z+sin(a)*r*.98];
      const q:Point=[x+cos(a+.23)*r*.814,y+1.81*r,z+sin(a+.23)*r*.814];
      const foot:Point=[x+.86*r*cos(a-.39),y+.59*r,z+.86*r*sin(a-.39)];
      const tip:Point=[x+.22*r*cos(a+.62),y+2.41*r,z+.22*r*sin(a+.62)];
      s.beam(0x736179,foot,p,.113*r,.078*r,silk);
      s.beam(jewel,p,q,.092*r,.083*r,lit);
      s.beam(0x766586,q,tip,.129*r,.086*r,silk);
      if(!low) s.cone(light,...q,.108*r,.13*r,.027*r,5,lit);
    }
  }
  function candles(o:Local, r:number) {
    // Warm votives sit on the plinth lip, inside the collision radius.
    for(let i=0;i<3;i++){
      const x=.38-i*.187, z=-.793-i*.036, h=[.53,.271,.396][i];
      s.cone(bone,...o(x,.31,z),.084*r,h*r,.079*r,6);
      s.cone(0xff9a34,...o(x,.31+h,z),.062*r,.19*r,0,5,lit);
      if(!i) motes.billboard(0xff9c4a,o(x,.41+h,z),.86*r);
    }
  }
  function standard(o: Local, color: number) {
    s.beam(soot,o(0,0),o(0,3.8),.16,.19,metal);
    s.beam(trim,o(-1.04,3.21),o(1.04,3.21),.114,.114,metal);
    const p=(u:number,v:number)=>o(u,v,-.13-.054*cos(u*10));
    for(let j=0;j<8;j++){
      const x=-.821+j*.205, x2=x+.205;
      const hem=(u:number)=>1.09+Math.abs(u)*.93;
      s.face(color,[p(x,3.18),p(x2,3.18),p(x2,hem(x2)),p(x,hem(x))],cloth);
      s.beam(trim,p(x,hem(x)),p(x2,hem(x2)),.045,.04,metal);
    }
    for(const d of [-1,1]){
      s.face(trim,[o(0,2.77,-.204),o(.63*d,2.89,-.206),o(.27*d,2.52,-.213),
        o(.077*d,1.66,-.202)],metal);
    }
    s.face(jewel,[o(0,2.92,-.218),o(-.137,2.46,-.22),o(0,2.02,-.22),o(.137,2.46,-.22)],lit);
    crystal(o(0,3.42),.182,.67);
  }
  function tank([x,y,z]:Point, r: number) {
    const o=frame([x,y,z],0,r);
    s.cone(jewel,...o(0,.36),r*.71,2.56*r,.71*r,10,fluid);
    for (const h of [.31,.63,2.29,2.77]) s.cone(h>.5 && h<2.6 ? trim : iron,...o(0,h),.88*r,.13*r,.88*r,10,metal);
    s.cone(iron,...o(0,2.89),.81*r,.35*r,.34*r,10,metal);
    s.cone(trim,...o(0,3.21),.39*r,.22*r,.39*r,8,metal);
    for(let i=0;i<6;i++) {
      const a=tau*i/6;
      s.beam(iron,o(.76*cos(a),.32,.76*sin(a)),o(.76*cos(a),2.88,.76*sin(a)),r*.127,r*.127,metal);
      s.cone(light,...o(.713*cos(a),.86+i*.23,.713*sin(a)),.067*r,.093*r,.037*r,5,lit);
    }
    motes.billboard(jewel,o(0,2.08),Math.min(4.8,r*2.7));
  }
  function coil(p: Point, r: number) {
    const o=frame(p,0,r);
    s.cone(iron,...o(0,.3),r*.68,2.54*r,r*.25,8,metal);
    for(let i=0;i<6;i++) {
      const w=(.87-.061*i)*r;
      s.cone(trim,...o(0,.48+.41*i),w,.16*r,w*.91,10,metal);
      s.cone(jewel,...o(0,.64+.41*i),w*.73,.078*r,w*.71,10,lit);
    }
    crystal(o(0,2.69),.38*r,1.18*r);
    for(const d of [-1,1]) {
      s.beam(iron,o(d*.47,.52),o(d*.89,1.23),.16*r,.16*r,metal);
      s.beam(trim,o(d*.89,1.23),o(d*.89,3.27),.118*r,.119*r,metal);
      s.beam(light,o(d*.89,3.27),o(d*.42,3.53),.046*r,.045*r,arc);
      s.beam(light,o(d*.42,3.53),o(0,3.35),.052*r,.048*r,arc);
    }
    motes.billboard(jewel,o(0,3.32),Math.min(4.8,r*1.89));
  }
  function bones(p: Point, r: number, angle: number) {
    const o=frame(p,angle,r);
    s.cone(iron,...p,.82*r,1.41*r,.46*r,7);
    for(let i=0;i<6;i++) {
      const a=tau*i/6, h=1.74+.34*cos(a*3);
      const joint=o(.89*cos(a),1.16,.89*sin(a));
      s.beam(bone,o(.24*cos(a),.32,.24*sin(a)),joint,r*.18);
      s.beam(bone,joint,o(.48*cos(a),h,.48*sin(a)),r*.139);
    }
    skull(frame(o(0,1.85),angle),.704*r);
  }
  function blocker({id,type,x,z,radius:r=1.2}:RaidObstacle) {
    const origin:Point=[x,0,z], a=Math.atan2(x,z);
    const o=frame(origin,a,r);
    s.cone(soot,x,0,z,r,.19*r,r*.936,10);
    s.cone(stone,x,.18*r,z,.96*r,.23*r,r*.821,10);
    switch(type){
      case "spire":
        s.cone(iron,...o(0,.35),.86*r,1.21*r,.6*r,8,0,a);
        s.cone(stone,...o(0,1.56),.59*r,2.52*r,.39*r,8,0,a);
        for(const [h,w] of [[.46,.92],[1.39,.72],[1.62,.68],[3.82,.51],[4.12,.62]]){
          s.cone(trim,...o(0,h),w*r,.11*r,w*r,8,metal,a);
        }
        for(const d of [-1,1]){
          s.beam(trim,o(d*.71,.59,-.49),o(d*.43,3.98,-.31),.156*r,.154*r,metal);
          s.beam(jewel,o(d*.71,.59,-.55),o(d*.43,3.98,-.396),.051*r,.07*r,lit);
          s.beam(iron,o(d*.51,3.88),o(d*.86,4.91),.216*r,.18*r,metal);
          s.beam(trim,o(d*.86,4.91),o(d*.61,5.67),.181*r,.137*r,metal);
          s.face(bone,[o(d*.76,5.32),o(d*.41,6.11),o(d*.56,5.54)]);
          candles(frame(o(d*.52,.14,-.28),a,r*.77),r*.77);
        }
        skull(frame(o(0,2.56,-.52),a),r*.54);
        lantern(o(0,1.14,-.81),r*.33);
        crystal(o(0,4.21),r*.45,1.75*r);
        motes.billboard(jewel,o(0,4.92),r*1.54);
        break;
      case "web":
        s.cone(iron,...o(0,.33),.74*r,2.55*r,.563*r,7);
        for(const y of [.46,.62,2.58,2.73]){
          const w=y<1 ? .768 : .636;
          s.cone(y===.62 || y===2.58 ? jewel : trim,...o(0,y),w*r,.071*r,w*r,7,metal);
        }
        s.cone(trim,...o(0,2.84),.72*r,.17*r,.77*r,7,metal);
        for(const d of [-1,1]){
          s.beam(bone,o(.52*d,1.12,-.36),o(.81*d,2.59,-.34),.13*r);
          s.beam(bone,o(.81*d,2.59,-.34),o(.45*d,3.35,-.3),.115*r);
        }
        web(frame(o(0,1.85,-.71),a),r*.89);
        crystal(o(0,1.47,-.739),.196*r,.692*r,jewel);
        motes.billboard(jewel,o(0,1.82,-.79),r*.67);
        egg(o(0,2.95),.39*r);
        candles(o,r);
        break;
      case "egg":
        egg(o(-.218,.29),.714*r); egg(o(.381,.31,-.34),.495*r); egg(o(.407,.25,.362),.411*r);
        break;
      case "tank": tank(origin,r); break;
      case "ice": case "crystal":
        crystal(o(0,.26),.65*r,r*(type==="ice"?3.44:2.84),jewel,-.122*r);
        if(id.startsWith("nx_frozen_")){
          motes.billboard(0x9efdff,o(0,1.56),2.02*r);
          for(let i=0;i<20;i++){
            motes.billboard(light,o(.85*cos(i*2.39),.28,.85*sin(i*2.39)),-.061);
          }
        }
        for(let i=0;i<5;i++) {
          const a=tau*i/5;
          crystal(o(.56*cos(a),.29,.56*sin(a)),.32*r,(1.51+.7*cos(a*2))*r,light,r*.28*cos(a));
        }
        break;
      case "standard":
        s.cone(iron,...o(0,.35),.76*r,.72*r,.43*r,8);
        for(const y of [.55,.95]) s.cone(trim,...o(0,y),r*(y<.7 ? .716 : .55),.08*r,r*(y<.7 ? .712 : .54),8,metal);
        standard(o,banner);
        candles(o,r);
        break;
      case "coil": coil(origin,r); break;
      case "bones": bones(origin,r,a); break;
      case "obelisk":
        s.cone(iron,...o(0,.3),.88*r,2.69*r,.61*r,4,0,a+PI/4);
        s.cone(trim,...o(0,2.97),.613*r,.87*r,0,4,metal,a+PI/4);
        s.cone(trim,...o(0,.51),.94*r,.091*r,.923*r,4,metal,a+PI/4);
        s.cone(trim,...o(0,2.74),.71*r,.091*r,.711*r,4,metal,a+PI/4);
        candles(o,r);
        for(let i=0;i<4;i++){
          const axis=frame(origin,a+i*PI*.5,r);
          s.face(jewel,[axis(-.109,2.25,-.53),axis(0,2.71,-.489),axis(.109,2.25,-.53),axis(0,.5,-.658)],lit);
        }
        break;
      default:
        s.cone(stone,...o(0,.26),.688*r,3.1*r,.54*r,8);
        for(const h of [.5,2.98,3.27]) s.cone(trim,...o(0,h),.8*r,.13*r,.81*r,8,metal);
        for(const d of [-1,1]) crystal(o(.55*d,.26),.31*r,r*1.5,light,.24*r*d);
        lantern(o(0,3.86),.51*r);
    }
  }
  return { lantern, crystal, skull, web, egg, standard, tank, coil, bones, blocker };
}
