import { Scenery, type Point } from "./scenery";
import { randomStream, type RaidObstacle } from "./raid-terrain-floor";
import { chamber } from "./naxx-terrain-floor";
import { fixtures, frame } from "./naxx-terrain-props";

const { cos, sin, PI } = Math, tau = PI * 2;
const coal = 0x171628, iron = 0x393852, slate = 0x565573, bone = 0xc6b498;
const metal = 1, lit = 2, glass = 3, arc = 7;
const sides = [-1,1];
const radial = (a: number, r: number, y=0):Point => [r*sin(a),y,r*cos(a)];
type Local = ReturnType<typeof frame>;

export function raiseCrypt(room: number, low: boolean, objects: RaidObstacle[]) {
  const { wing, stone, metal: trim, jewel, light, banner } = chamber(room);
  const rand = randomStream(23249 + room * 73);
  const wall = new Scenery(), hall = new Scenery(), gate = new Scenery(), portal = new Scenery();
  const sparks = new Scenery();
  const bay = fixtures(wall,sparks,room,low);
  const inside = fixtures(hall,sparks,room,low);
  const threshold = fixtures(gate,sparks,room,low);
  for (const object of objects) inside.blocker(object);

  function trace(s: Scenery, color: number, path: Point[], width: number, texture=metal) {
    for(let i=1;i<path.length;i++) s.beam(color,path[i-1],path[i],width,width,texture);
  }
  function arch(s: Scenery, p: Local, half: number, base: number, crown: number, w: number, color: number, tag=0) {
    const h = crown-base;
    for (const d of sides) {
      trace(s,color,[p(half*d,base), p(half*.886*d,base+h*.386), p(.57*half*d,base+h*.691), p(0,crown)],w,tag);
    }
  }
  function rosette(p: Local, y: number, r: number, color: number) {
    const cut = (i: number, d: number, depth=0) => p(cos(i*tau/12)*d*r, y+sin(i*tau/12)*d*r, depth);
    for (let j=0;j<12;j++) {
      wall.face(j%2 ? iron : color,[cut(j,.92),cut(j+1,.92),p(0,y,.031)],j%2 ? 0 : glass);
      wall.beam(trim,cut(j,.95),cut(j+1,.95),.12,.13,metal);
      if(!(j%2)) trace(wall,color,[cut(j,.87,-.065),cut(j+1,.39,-.06),cut(j+2,.87,-.065)],.093,lit);
    }
    bay.crystal(p(0,y-.48*r,-.168),.17*r,.97*r,light);
  }
  function spire(a: number, r: number, w: number, h: number, close: boolean) {
    const [x,,z] = radial(a,r);
    const p = frame([x,0,z],a);
    wall.cone(coal,x,-8,z,w*1.14,8+h*.31,w,8,0,a);
    wall.cone(stone,x,h*.31,z,w,h*.53,w*.78,8,0,a);
    wall.cone(trim,x,h*.82,z,w*.855,.35,w*.91,8,metal);
    wall.cone(iron,x,h*.82+.35,z,w*.88,h*.48,0,8,metal);
    if (!close) {
      if (h>11) wall.beam(jewel,p(0,2.4,-w),p(0,h*.72,-w*.892),.186,.099,lit);
      return;
    }
    for(const y of [0,.49,h*.32,h*.71,h*.766]) {
      wall.cone(y===.49 || y===h*.766 ? trim : slate,x,y,z,w*1.09,.278,w*1.053,8,metal);
    }
    for (const d of sides) {
      trace(wall,iron,[p(d*1.04,-3,-1.96),p(d*1.04,3,-1.87),
        p(d*.71,h*.36,-1.15),p(d*.68,h*.76,-1.02)],.49);
      trace(wall,trim,[p(d*1.04,.28,-2.14),p(d*1.04,3,-2.05),p(d*.71,h*.36,-1.36)],.11);
      wall.cone(iron,...p(w*.86*d,h*.61),w*.32,h*.48,0,5,metal);
    }
    wall.beam(jewel,p(0,h*.43,-1.65),p(0,h*.66,-1.51),.21,.2,lit);
    wall.beam(trim,p(-.49,h*.585,-1.598),p(.49,h*.585,-1.598),.16,.17,metal);
    bay.lantern(p(0,2.53,-1.963),.575);
    if (wing===4) {
      bay.crystal(p(.2,h*.75,-1.59),.74,h*.54,jewel,.78);
      bay.crystal(p(-.61,h*.75,-1.36),.47,h*.28,light,-.91);
    }
  }

  function chain(top: Point, end: Point) {
    wall.beam(iron,top,end,.117,.114,metal);
    if(low) return;
    for(let i=1;i<8;i++){
      const t=i/8;
      wall.cone(trim,top[0]*(1-t)+end[0]*t,top[1]*(1-t)+end[1]*t,top[2]*(1-t)+end[2]*t,.117,.18,.123,5,metal);
    }
  }
  function bannerBlade(p: Local, d: number, color: number) {
    const tip=p(d*2.7,7,-.6);
    wall.face(slate,[p(-d*1.6,1.3,-.48),p(-d*.97,1.32,-.48),tip],metal);
    wall.face(trim,[p(-d*.97,1.32,-.48),p(-d*.62,1.1,-.38),tip],metal);
    wall.beam(color,p(-d*1.1,1.28,-.515),tip,.112,.12,lit);
    wall.beam(trim,p(-d*2.43,2.38,-.72),p(d*.13,.47,-.72),.279,.23,metal);
    wall.beam(iron,p(-d*1.12,1.24,-.58),p(-d*2.29,-.19,-.58),.301,.28,metal);
  }
  function mushroom(p: Point, h: number, r: number) {
    const [x,y,z] = p;
    wall.cone(0x9ca08a,x,y,z,r*.21,h,r*.13,7);
    wall.cone(light,x,y+h-.36,z,r*.29,.37,r,9,lit);
    wall.cone(0x446550,x,y+h,z,r,r*.49,r*.39,9);
    for(let j=0;j<5;j++) wall.cone(jewel,x+r*.628*cos(j*tau/5),y+h+.197*r,z+r*.628*sin(j*tau/5),.091*r,.182*r,.073*r,5,lit);
    sparks.billboard(jewel,[x,y+h-.41,z],r*1.49);
  }
  function hook(p: Local, x: number, y: number) {
    chain(p(x,8.17),p(x,y+.9));
    trace(wall,0x966d63,[p(x,y+.92),p(x+.47,y+.37),p(x+.46,y-.3),p(x-.21,y-.64),p(x-.77,y-.23)],.29);
    wall.face(trim,[p(x-1.11,y-.46),p(x-.43,y-.1),p(x-1.19,y+.622)],metal);
  }

  // The bays are beyond the collision circle. Large silhouettes here stay
  // out of the way even in the wide dance lanes and during four-way pulls.
  function display(a: number, i: number) {
    const p = frame(radial(a,30.9),a);
    const side = i%4 ? 1 : -1;
    switch(room){
      case 1: case 2: case 3: {
        bay.web(frame(p(0,5.69,.99),a),4.77);
        const [x,y,z]=p(0,3.8,-.083);
        if (room===2) {
          chain(p(0,8.59),p(0,5.63));
          wall.cone(trim,x,y,z,1.76,1.56,.86,10,metal);
          wall.cone(iron,x,y+1.55,z,.9,.42,.49,10,metal);
          wall.cone(trim,x,y-.22,z,1.91,.28,1.78,10,metal);
          bay.lantern(p(0,3.16),.58);
          for(const d of sides) bay.standard(frame(p(d*3.13,.13),a,1.48),banner);
        } else {
          const h=room===3?4.7:3.26;
          chain(p(0,8.59),p(0,h+1.97));
          bay.egg(p(0,h-.84),1.26);
          for(const d of sides){
            bay.egg(p(d*2.64,.15),1.18);
            if(room===3){
              trace(wall,iron,[p(4.6*d,.01),p(4.46*d,4.44,-.84),p(2.84*d,6.12,-.93)],.502);
              wall.face(bone,[p(3.21*d,6.17,-.97),p(2.51*d,6.04,-.97),p(1.8*d,3.93,-1.22)]);
            }
          }
        }
        break;
      }
      case 4:
        for(let j=-1;j<=1;j++){
          const h=3.36+(j===0?1.52:0);
          wall.beam(iron,p(j*2.86,0),p(j*2.86,h),1.8,1.5);
          arch(wall,frame(p(j*2.86,0,-.789),a),.83,h,h+1.16,.246,trim,metal);
          bay.skull(frame(p(j*2.86,h-.93,-.785),a),.774);
          wall.beam(jewel,p(j*2.86,.24,-.81),p(j*2.86,h-1.72,-.81),.106,.108,lit);
        }
        break;
      case 5: case 11:
        for(const d of sides){
          const x=2.47*d;
          bay.tank(p(x,0),room===5?1.69:2.08);
          trace(wall,iron,[p(x,5.4),p(x,7.23),p(0,7.23),p(0,4.72)],.723);
          wall.cone(trim,...p(x,6.37),.68,.37,.65,8,metal);
        }
        wall.cone(iron,...p(0,4.01),.91,.79,.64,9,metal);
        wall.cone(jewel,...p(0,.11),.87,3.94,.571,9,4);
        wall.cone(jewel,...p(0,.08),1.63,.085,1.5,10,lit);
        break;
      case 6:
        mushroom(p(0,0),5.7,2.6);
        for(const d of sides) {
          mushroom(p(d*2.8,.02),3.7+.61*d,1.74);
          mushroom(p(d*1.58,0,-1.46),1.6-.42*d,.86);
        }
        break;
      case 7: case 8: case 9: {
        const color=room===8 ? sin(a)<0 ? 0xde8542 : 0x55dbd9
          : room===9 ? [0xe8a04a,0x9996fb,0x4abbd8,0xe56d88][(cos(a)>0?2:0)+(sin(a)>0?1:0)] : banner;
        if(room===7) for(const d of sides) bannerBlade(p,d,jewel);
        if(room===8) {
          for(let j=-4;j<=4;j++) wall.beam(iron,p(j,0),p(j,8.46-.23*j*j),.18,.19,metal);
          chain(p(0,9.21),p(0,6.14));
          bay.skull(frame(p(0,5.12,-1),a),1.28);
        } else bay.standard(frame(p(0,.02,room===7?1.17:0),a,2.12),color);
        for(const d of sides){
          wall.cone(iron,...p(3.64*d,0),.82,2.26,.45,8);
          bay.lantern(p(3.64*d,2.72),.69,color);
          if(room===9) bay.skull(frame(p(3.64*d,1.58,-.626),a),.674);
        }
        break;
      }
      case 10:
        hook(p,0,4.28);
        hook(p,-2.42,2.4+side*.4);
        hook(p,2.42,2.4-side*.4);
        wall.beam(iron,p(-4.3,.32),p(4.3,.32),.88,2.26,metal);
        break;
      case 12:
        for(const d of sides) bay.bones(p(2.57*d,0),1.68,a);
        for(let j=-3;j<=3;j++) wall.beam(iron,p(j*1.28,.2,.91),p(j*1.28,7.8+.54*cos(j),.91),.22,.21,metal);
        bay.skull(frame(p(0,4.83),a),1.68);
        break;
      case 13:
        for(const d of sides) bay.coil(p(2.72*d,0),1.61);
        trace(wall,light,[p(-2.72,5.8),p(-1.6,6.72),p(-.34,5.73),p(.42,6.31),p(1.46,5.01),p(2.72,5.8)],.095,arc);
        break;
      case 14:
        for(const d of sides){
          trace(wall,bone,[p(d*3.53,-.44),p(d*3.12,3.98),p(d*2.33,6.21),p(d*.84,7.65)],.576,0);
          bay.crystal(p(d*3.66,0,-.68),.98,5.48+1.89*d*side,jewel,d*.89);
          bay.crystal(p(d*1.22,0,-.68),.79,4.27-.94*d*side,light,-d*.59);
        }
        bay.skull(frame(p(0,7.51),a),1.537);
        break;
      case 15:
        for(let j=-3;j<=3;j++){
          const h=10-1.82*Math.abs(j);
          bay.crystal(p(j*1.18,0,.49),1.087,h,j%2 ? light : jewel,j*.31);
        }
        for(const d of sides) {
          wall.cone(iron,...p(d*2.22,0,-1.2),.73,3.7,.58,8,metal);
          bay.skull(frame(p(d*2.22,4.01,-1.28),a),.84);
        }
        wall.beam(coal,p(-2.12,1,-1.3),p(2.12,1,-1.3),1.95,2.154);
        break;
    }
  }

  // Cloister rhythm: an open lancet at every other bay, a rose window over
  // each shrine, and a skyline of broken, excavated towers behind them.
  for(let i=0;i<16;i++){
    const a=tau*i/16, mid=a+PI/16;
    const p=frame(radial(mid,31.72),mid);
    const h=13.7+3.1*(i%2)+rand()*3.05;
    spire(a,32.33,1.8,h,true);
    wall.beam(stone,p(-6.64,-2.89),p(6.64,-2.89),5.96,6.62);
    wall.beam(trim,p(-6.42,-.33,-3.23),p(6.42,-.33,-3.23),.21,.23,metal);
    arch(wall,p,5.61,4.77,12.41,.94,iron);
    arch(wall,frame(radial(mid,31.22),mid),5.47,4.79,12.19,.175,trim,metal);
    if(!(i%2)){
      display(mid,i);
      if(!low) rosette(frame(radial(mid,31.067),mid),9.16,1.763,jewel);
    }else{
      for(const d of sides){
        const aisle=frame(p(d*2.537,0),mid);
        arch(wall,aisle,2.51,3.11,7.73,.421,slate);
        if(!low) arch(wall,frame(p(d*2.537,0,-.24),mid),2.34,3.24,7.42,.129,jewel,lit);
        bay.crystal(p(3.32*d,0),.874,2.76+rand()*2.68,jewel,d*.49);
      }
      wall.cone(iron,...p(0,0),.59,6.85,.373,7);
      rosette(p,9,2.17,jewel);
      if(wing===0) bay.web(frame(p(0,5.7,.5),mid),3.956);
      if(wing===4) for(const d of sides) bay.crystal(p(d*1.247,0),.872,3.85+1.76*d,light);
    }
  }
  for(let i=0;i<(low?24:49);i++){
    const a=rand()*tau;
    spire(a,42+rand()*27,1.44+rand()*3.32,6.15+rand()*23,false);
  }
  for(let i=0;i<128;i++){
    const left=i*tau/128, right=(i+1)*tau/128;
    wall.face(i%2 ? slate : iron,[radial(left,27.99),radial(right,27.99),radial(right,26.8,-5.7),radial(left,26.8,-5.7)]);
    wall.beam(i%8 ? trim : jewel,radial(left,28,.067),radial(right,28,.067),.163,.144,i%8 ? metal : lit);
  }
  // The free-standing threshold only appears when the encounter seal opens.
  const door = frame([0,0,22],0);
  const ring=(a:number):Point => door(2.5*cos(a),2.94+3.08*sin(a));
  for(let i=0;i<48;i++){
    const a=tau*i/48, b=tau*(i+1)/48;
    portal.face(0xffffff,[door(0,2.94),ring(a),ring(b)]);
    gate.beam(0x57ffe8,ring(a),ring(b),.105,.096,lit);
  }
  for(const d of sides){
    const x=d*3.01;
    gate.cone(coal,...door(x,0),.757,4.86,.51,7);
    for(const y of [.15,.61,3.63,4.72]) gate.cone(trim,...door(x,y),.76,.23,.74,8,metal);
    threshold.crystal(door(x,4.81),.57,2.96,0x57ffe8,.53*d);
    gate.beam(0x72ffda,door(x,.65,-.63),door(x,3.59,-.583),.128,.14,lit);
    sparks.billboard(0x72ffda,door(x,4.92),7.42);
  }
  arch(gate,door,3.04,4.41,7.48,.415,slate);
  arch(gate,frame([0,0,21.73],0),3.03,4.58,7.54,.122,trim,metal);
  threshold.skull(frame([0,6.98,21.58],0),.93);
  for(let j=0;j<(low?103:279);j++){
    const a=tau*rand(),r=rand()>.21 ? 23+rand()*11 : 5+rand()*17;
    sparks.billboard(j%3 ? jewel : light,radial(a,r,rand()*1.7),-.026-rand()*.071);
  }
  return { wall, hall, sparks, gate, portal };
}
