import { Scenery, type Point } from "./scenery";
import { randomStream, vaults, type RaidObstacle } from "./raid-terrain-floor";

const { sin, cos, PI } = Math, tau = 2*PI;
const iron = 0x3e3542, coal = 0x211e2c, flame = 0xff7623;
const metal = 1, lit = 2, glass = 3, flow = 4, lock = 5, pulse = 6;
const radial = (a: number, r: number, y: number): Point => [cos(a)*r,y,sin(a)*r];
const move = ([x,y,z]: Point, dx: number, dy: number, dz: number): Point => [x+dx,y+dy,z+dz];
const shade = (color:number, scale:number) => (Math.min(255,(color>>16)*scale)<<16) |
  (Math.min(255,((color>>8)&255)*scale)<<8) | Math.min(255,(color&255)*scale);

function column(s:Scenery, c:number, point:Point, r:number, h:number, top=r, tag=0, sides=8) {
  s.cone(c,...point,r,h,top,sides,tag,PI/sides);
}

function circle(o:Point, r:number, a:number, yaw=0, tilt=0):Point {
  const x=r*cos(a), depth=r*sin(a)*sin(tilt);
  return move(o,x*cos(yaw)-depth*sin(yaw),r*sin(a)*cos(tilt),x*sin(yaw)+depth*cos(yaw));
}

function hoop(s:Scenery, c:number, o:Point, r:number, thick:number, yaw=0, tilt=0, tag=metal, n=24) {
  for(let i=0;i<n;i++) {
    const a=tau*i/n, b=tau*(i+1)/n;
    s.beam(c,circle(o,r,a,yaw,tilt),circle(o,r,b,yaw,tilt),thick,thick,tag);
  }
}

// Pack the moving mechanisms into a single draw. Each face carries the centre
// and bearing of its axle, so no scene nodes have to turn individually.
class Wheels extends Scenery {
  private hub: Point = [0,0,0];
  private bearing = 0;
  readonly pivots: number[] = [];

  axle(hub: Point, bearing: number) {
    this.hub = hub;
    this.bearing = bearing;
    return this;
  }
  override face(c: number, points: Point[], motion: number | number[] = 0, normal?: Point) {
    super.face(c, points, motion, normal);
    for (let i=0; i<points.length; i++) this.pivots.push(...this.hub, this.bearing);
  }
}

// An irregular polygonal shaft with light-catching facets and a chipped cap.
function rock(s: Scenery, c:number, [x,y,z]:Point, r:number, h:number, seed:number, lean=0) {
  const rand=randomStream(seed*178371+37), n=6;
  const foot: Point[]=[], top: Point[]=[], cap: Point[]=[];
  const angle=rand()*.65;
  for(let i=0;i<n;i++){
    const a=tau*i/n+angle;
    const dx=r*cos(a)*(.79+rand()*.36),dz=r*sin(a)*(.79+rand()*.36);
    const height=y+h*(.84+rand()*.11);
    foot.push([x+dx,y,z+dz]);
    top.push([x+dx*.84+lean,height,z+dz*.84]);
    cap.push([x+dx*.61+lean,height+r*.24,z+dz*.61]);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    s.face(shade(c,.63+rand()*.56),[foot[i],foot[j],top[j],top[i]]);
    s.face(shade(c,1+rand()*.54),[top[i],top[j],cap[j],cap[i]]);
  }
  s.face(shade(c,1.14),cap,0,[0,1,0]);
}

function shard(s:Scenery,c:number, p:Point, r:number,h:number, dx:number,dz:number) {
  const tip=move(p,dx,h,dz), n=5;
  const foot:Point[]=[],top:Point[]=[];
  for(let i=0;i<n;i++) {
    const a=tau*i/n;
    foot.push(move(p,r*cos(a),0,r*sin(a)));
    top.push(move(p,dx*.69+r*.72*cos(a),h*.69,dz*.69+r*.72*sin(a)));
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    s.face(shade(c,.48+.1*i),[foot[i],foot[j],top[j],top[i]],glass);
    s.face(shade(c,.82+.075*i),[top[i],top[j],tip],glass);
  }
}

export function forgeVault(room: number, low: boolean, objects: RaidObstacle[]) {
  const skin=vaults[room-1];
  const rand=randomStream(room*183233+39);
  const {stone,metal:brass,jewel,light}=skin;
  const cliff=new Scenery(), outer=new Scenery(), hall=new Scenery();
  const trim=new Scenery(), sparks=new Scenery(), gate=new Scenery(), portal=new Scenery();
  const wheels=new Wheels();
  const moving=(o:Point, bearing:number) => low ? outer : wheels.axle(o,bearing);
  const glow=(c:number,p:Point,r:number)=>sparks.billboard(c,p,r);
  const ember=(p:Point, c=0xff9744)=>sparks.billboard(c,p,-(.034+rand()*.065));
  const ringCount=low ? 12 : 18;

  function crystals(s:Scenery, o:Point,r:number,h:number,n:number) {
    for(let i=0;i<n;i++) {
      const a=i*2.399+rand()*.25;
      const t=i===0 ? 0 : .36+rand()*.29;
      const b=move(o,r*t*cos(a),0,r*t*sin(a));
      const height=h*(i===0?1:.27+rand()*.53);
      shard(s,i%3===2?light:jewel,b,r*(i===0?.37:.16+rand()*.15),height,r*t*.73*cos(a),r*t*.73*sin(a));
    }
    if (s!==wheels) glow(jewel,move(o,0,h*.53,0),Math.min(4.5,h*.47));
  }

  function spore(s: Scenery,p:Point,r:number,h:number){
    const c=rand()<.52 ? jewel : light;
    column(s,0x897259,p,r*.23,h,r*.13);
    const crown=move(p,0,h,0);
    column(s,c,move(crown,0,-r*.21,0),r*.44,r*.15,r*.97,glass,10);
    column(s,shade(c,.74),move(crown,0,-r*.065,0),r,.09*r,r*.98,lit,10);
    column(s,shade(c,.47),crown,r,r*.49,r*.36,glass,10);
    column(s,c,move(crown,0,r*.49,0),r*.35,r*.11,r*.18,pulse);
    for(let i=0;i<7;i++){
      const a=2.4*i;
      column(s,c,move(crown,.7*r*cos(a),.18*r,.7*r*sin(a)),r*.078,r*.081,.032,lit,5);
    }
    glow(shade(c,.64),crown,Math.min(4.,r*1.41));
  }

  // Brass sleeves, flared heels and scrollwork repeat on the great gate and
  // the smaller cover in the arena. All in-play bases match server radii.
  function pier(s: Scenery,p:Point,r:number,h:number,furnace=false){
    const n=low?8:12;
    const band=(y:number,a:number,b:number,height:number,color:number,style:number)=>
      column(s,color,move(p,0,y,0),r*a,height,r*b,style,n);
    band(0,1,.98,.18,stone,0);
    band(.18,1,.81,.21,brass,metal);
    band(.39,.84,.83,h-.71,stone,0);
    band(.45,.87,.87,.08,iron,metal);
    band(h-.61,.91,1,.18,brass,metal);
    band(h-.43,.99,.99,.12,coal,metal);
    band(h-.31,.96,.96,.073,furnace?flame:jewel,lit);
    band(h-.237,1,.89,.24,brass,metal);
    band(h,.82,.62,.22,iron,metal);
    for(let i=0;i<n;i++){
      const a=tau*i/n;
      const foot=move(p,cos(a)*r*.83,.52,sin(a)*r*.83);
      const top=move(foot,0,h-1.11,0);
      if(furnace){
        s.beam(flame,foot,top,r*.191,.098,lit);
        s.beam(0xffcb64,move(foot,0,.03,0),move(foot,0,h*.25,0),r*.084,.11,lit);
      }else if(i%2===0) {
        s.beam(iron,foot,top,r*.19,r*.18,metal);
        const mid=move(p,cos(a)*r*.94,h*.6,sin(a)*r*.94);
        s.beam(jewel,move(mid,0,-h*.13,0),move(mid,0,h*.13,0),.067,.067,lit);
      }
    }
    if(furnace){
      band(h+.217,.59,.56,.14,flame,lit);
      glow(0xff6a16,move(p,0,h+.46,0),Math.min(2.,r*1.3));
      for(let i=0;i<(low ? 3 : 8);i++) ember(move(p,(rand()-.5)*r,h-.23,(rand()-.5)*r));
    }else{
      band(h+.213,.49,.38,.09,brass,metal);
      band(h+.301,.27,.25,.04,jewel,glass);
    }
  }

  function gear(s:Scenery,o:Point,r:number,yaw:number,teeth:number,tag=metal){
    hoop(s,brass,o,r*.81,r*.21,yaw,0,tag,teeth*2);
    hoop(s,iron,o,r*.59,r*.097,yaw,0,metal,teeth);
    for(let i=0;i<teeth;i++){
      const a=tau*i/teeth;
      s.beam(brass,circle(o,r*.87,a,yaw),circle(o,r*1.064,a,yaw),r*.165,r*.21,tag);
      if(i%2===0) s.beam(iron,o,circle(o,r*.77,a,yaw),r*.17,r*.16,metal);
    }
    const axle=(d:number)=>move(o,-sin(yaw)*d,0,cos(yaw)*d);
    s.beam(brass,axle(-r*.219),axle(r*.219),r*.38,r*.38,metal);
    s.beam(jewel,axle(-r*.224),axle(r*.224),r*.18,r*.18,glass);
  }

  function bell(o:Point,r:number) {
    const layer=(height:number,a:number,b:number,len:number,c:number,tag=metal)=>
      column(outer,c,move(o,0,height*r,0),a*r,len*r,b*r,tag,low?10:16);
    layer(0,1,.95,.12,brass);
    layer(.12,.95,.92,.05,light,lit);
    layer(.17,.92,.62,.41,brass);
    layer(.58,.62,.52,.71,brass);
    layer(1.29,.52,.28,.21,brass);
    for(const y of [.5,.65,1.15]) layer(y,.73-y*.145,.73-y*.145,.052,iron);
    layer(1.5,.24,.22,.21,brass);
    layer(-.52,.087,.07,.53,iron);
    layer(-.59,.18,.18,.22,jewel,lit);
    glow(flame,move(o,0,-.17*r,0),r*.91);
  }

  function chain(s:Scenery,from:Point,to:Point,dip:number,r:number) {
    const count=Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2])/(r*1.74));
    const yaw=Math.atan2(to[2]-from[2],to[0]-from[0]);
    const knot=(t:number):Point=>[
      from[0]+t*(to[0]-from[0]), from[1]+t*(to[1]-from[1])-dip*4*t*(1-t), from[2]+t*(to[2]-from[2]),
    ];
    if(low){
      for(let i=0;i<count;i++) s.beam(iron,knot(i/count),knot((i+1)/count),r*.61,r*.59,metal);
    }else{
      for(let i=0;i<=count;i++) hoop(s,i%4===0 ? brass:iron,knot(i/count),r,r*.28,yaw,i%2*1.13,metal,7);
    }
  }

  // A deliberately uneven horizon. The last room opens the cavern out into
  // a vast lake with basalt needles breaking through the molten surface.
  const far=room===10?69:room===9?58:44;
  const cliffs=low ? 65 : 106;
  for(let i=0;i<cliffs;i++){
    const a=i*tau/cliffs;
    const h=(room===9?6:14)+rand()*17+4*Math.sin(a*6);
    rock(cliff,shade(stone,.6+rand()*.61),radial(a,far+rand()*5,-3.6),3.7+rand()*3.4,h,i*7,rand()*3-1.5);
    if(i%3!==0){
      const o=radial(a,far*.79+rand()*4,-3.4);
      rock(cliff,shade(stone,.73),o,1.5+rand()*1.9,3+rand()*9,i+990,rand()*2);
    }
    if(i%4===1) {
      const o=radial(a,30+rand()*4,-3.2);
      rock(cliff,stone,o,1.4+rand()*.75,3+rand()*2,i+246);
      if(room===2 || room===8) crystals(cliff,move(o,0,2,0),1.2,2+rand()*3,5);
      if(room===7) spore(cliff,move(o,0,3,0),.8+rand(),1+rand()*2);
    }
  }
  const falls=room===10 ? 13 : room===3 ? 9 : 6;
  for(let i=0;i<falls;i++){
    const a=(i+.28)*tau/falls;
    const h=7+rand()*12, r=room===10?49:33.9;
    const w=room===10?2.51:1.55;
    const at=(d:number,y:number,offset=0)=>move(radial(a,r+offset,y),-d*sin(a),0,d*cos(a));
    for (const sign of [-1,1]) {
      const o=at(sign*(w+.76),-3.54,.4);
      rock(cliff,stone,o,1.37,h+5.4,i*2+sign+20);
      column(cliff,brass,at(sign*(w+.76),h-.23,.4),1.31,.45,1.28,metal);
    }
    outer.beam(iron,at(-w-1.5,h-.53,.52),at(w+1.5,h-.53,.52),1.25,1.17,metal);
    const streams=low ? 4 : 7;
    for(let j=0;j<streams;j++){
      const left=w*(2*j/streams-1), right=left+2.03*w/streams;
      const offset=rand()*.12;
      const path=(d:number)=>[at(d,h+.12,2),at(d,h+.09,0),at(d,h-.3,-.48),
        at(d,h-1.1,-.82),at(d,-2.36,-1.15-offset)];
      const l=path(left),b=path(right);
      for(let k=1;k<l.length;k++) outer.face(flame,[l[k-1],b[k-1],b[k],l[k]],flow);
      if(!low || j%2===0) glow(0xff5d10,at(left,-1.58,-1.2),1.8);
      ember(at(left,-1.83,-1.26));
    }
  }

  // Sawn basal courses with bolted segments and a drop into the lake.
  for(let i=0;i<96;i++){
    const a=tau*i/96,b=tau*(i+1)/96;
    const segment=(r:number,lowY:number,highY:number,color:number,style=0)=>
      trim.face(color,[radial(a,r,lowY),radial(b,r,lowY),radial(b,r,highY),radial(a,r,highY)],style);
    segment(28,-3.5,-.05,shade(stone,.74+rand()*.41));
    segment(28.02,-.26,.007,brass,metal);
    segment(28.03,-.39,-.27,jewel,lit);
    if(i%3===0){
      column(trim,iron,radial(a,28.28,-2.41),.41,2.52,.41,metal);
      column(trim,brass,radial(a,28.28,.11),.41,.115,.34,metal);
    }
  }

  for(const sign of [-1,1]) {
    const z=sign*28;
    for(const u of [-1,1]) {
      for(let j=0;j<4;j++) {
        const p:Point=[u*3.48,-1.8,z+sign*j*3];
        column(outer,stone,p,.68,2.47);
        column(outer,brass,move(p,0,2.47,0),.73,.19,.53,metal);
        if(j<3) {
          const d=sign*3;
          outer.beam(iron,move(p,0,2.23,0),move(p,0,2.23,d),.23,.23,metal);
          outer.beam(brass,move(p,0,1.71,0),move(p,0,2.25,d),.131,.131,metal);
        }
      }
    }
    for(let j=0;j<10;j++) {
      const o:Point=[-3.35,-.3,z+sign*(.39+j*.91)];
      outer.beam(iron,o,move(o,6.7,0,0),.86,.59,metal);
    }
  }

  for(const [index,obstacle] of objects.entries()){
    const {x,z,type,radius=1.2}=obstacle;
    const o:Point=[x,-.011,z], h=1.55+radius*1.22;
    if(type==="crystal") {
      rock(hall,stone,o,radius,radius*.68,index+765);
      crystals(hall,move(o,0,.21,0),radius,h*1.21,low?6:10);
    } else if(type==="furnace" || type==="column") {
      const furnace=type==="furnace";
      pier(hall,o,radius,h,furnace);
      const at=(a:number,r:number,y:number)=>move(o,cos(a)*r*radius,y,sin(a)*r*radius);
      const count=low?8:12;
      const cap=move(o,0,h+.33,0);
      for (let i=0;i<count;i++) {
        const a=tau*i/count;
        const rivet=at(a,.78,h+.09);
        column(hall,brass,rivet,.066*radius,.11,.056*radius,metal,5);
        if(furnace) {
          hall.beam(iron,at(a,.15,h+.39),at(a,.68,h+.33),.13,.14,metal);
        }else if(i%2===0){
          const anchor=at(a,.928,h*.48);
          const diamond=move(anchor,0,h*.14,0);
          for (const sign of [-1,1]){
            const corner=at(a+sign*.146,.947,h*.62);
            hall.beam(brass,anchor,corner,.083,.061,metal);
            hall.beam(brass,corner,move(diamond,0,h*.14,0),.083,.061,metal);
          }
        }
      }
      if (furnace) {
        column(hall,iron,cap,radius*.19,.12,radius*.15,metal);
        column(hall,flame,move(cap,0,.117,0),radius*.107,.06,radius*.095,lit);
      } else if(room===1 || room===6) {
        const wheel=low ? hall : wheels.axle(cap,-10);
        column(wheel,iron,cap,radius*.64,.12,radius*.61,metal,12);
        for(let i=0;i<10;i++) {
          const a=tau*i/10;
          wheel.beam(brass,at(a,.5,h+.4),at(a,.77,h+.4),radius*.187,.16,metal);
          if(!low) wheel.beam(brass,at(a,.29,h+.46),at(a,.56,h+.46),.08,.06,metal);
        }
        column(hall,brass,cap,radius*.32,.23,radius*.31,metal);
        column(hall,jewel,move(cap,0,.23,0),radius*.27,.06,radius*.23,lit);
      }else if(room===3){
        column(hall,iron,cap,radius*.24,.34,radius*.19,metal);
        column(hall,jewel,move(cap,0,.34,0),radius*.21,.48,.06,glass);
        hoop(hall,brass,move(cap,0,.54,0),radius*.44,.114,0,.12,metal,12);
      }else if(room===5 || room===10){
        for(let j=-2;j<=2;j++) {
          const pipe=move(cap,radius*j*.245,-.19,.21);
          const height=.55+Math.abs(j)*.41;
          column(hall,brass,pipe,radius*.109,height,radius*.074,metal);
          column(hall,jewel,move(pipe,0,height,0),radius*.074,.27,0,glass);
        }
        shard(hall,jewel,move(cap,0,0,-.17),radius*.21,1.14,0,0);
        glow(shade(jewel,.57),move(cap,0,.7,0),1.12);
      }else if(room===9){
        rock(hall,stone,cap,radius*.55,1.34,index,radius*.18);
        rock(hall,shade(stone,.76),at(PI,.47,h+.17),radius*.27,.98,index+31);
      }
    } else {
      rock(hall,stone,o,radius*.8,h*.92,index+45);
      if(room===7) spore(hall,move(o,0,h*.76,0),radius*.66,radius*.92);
      for(let i=0;i<6;i++) {
        const point=move(o,cos(i*tau/6)*radius*.67,0,sin(i*tau/6)*radius*.67);
        rock(hall,shade(stone,.63+rand()*.51),point,radius*.37,h*(.35+.44*rand()),i+index*6);
        if(room===7 && i%2) spore(hall,move(point,0,h*.41,0),radius*.28,h*.37);
        if(i%2===0) shard(hall,jewel,point,radius*.16,h*(.49+.32*rand()),cos(i)*.27,sin(i)*.27);
      }
    }
  }

  // The travelling circle is a magical threshold, not a blocking wall.
  const center:Point=[0,2.91,22.58];
  const rim:Point[]=[];
  for(let i=0;i<48;i++){
    const a=tau*i/48;
    rim.push(move(center,2.66*cos(a),3.13*sin(a),-.14));
  }
  portal.face(0xffffff,rim);
  for(const sign of [-1,1]){
    const pillar:Point=[sign*4.8,-2.8,28.8];
    pier(outer,pillar,1.71,11.4,true);
    outer.beam(brass,move(pillar,0,10.1,-.32),[sign*1.2,6.57,23.41],.47,.53,metal);
    outer.beam(iron,move(pillar,0,8.5,-.48),[sign*3,3.8,23.13],.77,.67,metal);
    shard(outer,jewel,move(pillar,0,11.76,0),.6,2.1,sign*.46,0);
    for(let i=0;i<5;i++){
      const o:Point=[sign*(1.09+i*.65),7.3-i*.41,24.75];
      outer.beam(brass,o,move(o,sign*.64,2.21+i*.23,.84),.41,.35,metal);
    }
  }
  for (let i=0;i<36;i++){
    const a=tau*i/36,b=tau*(i+1)/36;
    const at=(v:number,r:number,depth:number)=>move(center,r*cos(v),r*sin(v)*1.13,depth);
    gate.beam(iron,at(a,2.94,0),at(b,2.94,0),.51,.59,metal);
    gate.beam(brass,at(a,3.19,-.22),at(b,3.19,-.22),.143,.17,metal);
    gate.beam(light,at(a,2.65,-.16),at(b,2.65,-.16),.097,.16,lock);
    if(i%2===0){
      const d=(a+b)*.5;
      gate.beam(jewel,at(d,2.8,-.34),at(d,3.05,-.34),.091,.10,lock);
    }
  }
  for(const sign of [-1,1]){
    const point:Point=[0,6.99,22.03];
    gate.beam(brass,point,move(point,sign*.73,-.84,0),.21,.22,metal);
    gate.beam(brass,move(point,sign*.73,-.84,0),move(point,0,-1.67,0),.21,.22,metal);
  }
  shard(gate,jewel,[0,5.47,22.01],.47,1.28,0,0);
  glow(0x25ffcf,[0,3,22.18],9.23);
  glow(0x48ffd4,[0,.25,22],7.45);

  function spire(p:Point,h:number,r:number,broken=false){
    column(outer,stone,p,r*1.24,h,r);
    for(let k=0;k<4;k++){
      const a=k*PI*.5+PI*.25;
      const foot=move(p,cos(a)*r,0,sin(a)*r);
      outer.beam(iron,foot,move(foot,0,h,0),r*.29,r*.23,metal);
      outer.beam(jewel,move(foot,0,h*.37,0),move(foot,0,h*.82,0),r*.32,r*.24,lit);
    }
    for(const y of [.26,.89,1]) column(outer,brass,move(p,0,h*y,0),1.31*r,.32,1.23*r,metal);
    if(!broken) column(outer,stone,move(p,0,h+.32,0),r*1.19,h*.53,0);
    else for(let j=0;j<6;j++){
      const a=j*tau/6;
      rock(outer,stone,move(p,r*.72*cos(a),h,r*.72*sin(a)),.52*r,h*(.05+rand()*.42),j*345);
    }
  }

  function hammer(o:Point,sign:number){
    const end=move(o,sign*5.2,9.5,0);
    outer.beam(iron,o,end,.69,.66,metal);
    const point=(d:number)=>move(end,d*.87,-d*.48*sign,0);
    outer.beam(iron,point(-2.2),point(2.2),1.7,2.16,metal);
    for(const u of [-1,1]){
      outer.beam(brass,point(u*1.6),point(u*2.1),1.83,2.29,metal);
      outer.beam(jewel,point(u*1.17),point(u*1.28),1.74,2.21,lit);
    }
  }

  function spindle(o: Point,r:number) {
    const rim=moving(o,-10);
    for(let i=0;i<3;i++) {
      const a=i*2.01;
      hoop(rim,brass,o,r,.18,a,.27+i*.32,metal,low?16:32);
      const b=circle(o,r,a+.22,a,.27+i*.32);
      crystals(rim,b,r*.17,r*.27,3);
    }
    const tip=move(o,0,-r*.36,0);
    shard(outer,jewel,tip,r*.22,r*.77,0,0);
    glow(jewel,o,Math.min(4.5,r*.71));
  }

  // Architecture rises beyond the playable disc. Keep a recognisable motif
  // both behind the portal and on the flanks, even with a rotated camera.
  const stations=room===10?12:room===9?10:8;
  for(let i=0;i<stations;i++){
    const a=PI/2+i*tau/stations;
    const face=a+PI/2;
    const o=radial(a,room===10 ? 35 : 32,-2.52);
    const high=i===0;
    const near=move(o,0,high?13.9:7+rand()*3,0);
    switch(room){
      case 1: {
        spire(o,high ? 12 : 9.1,1.8,true);
        gear(moving(near,face),near,high ? 5.2 : 3.2,face,low?10:14);
        if(i%2===0) {
          const second=move(near,cos(face)*4.2,3.9,sin(face)*4.2);
          outer.beam(iron,near,second,.61,.8,metal);
          gear(moving(second,face+PI),second,1.87,face,10);
        }
        if(!low || i%2===0) chain(outer,move(o,0,11,0),radial(a+tau/stations,32,8.48),4.4,.51);
        break;
      }
      case 2: {
        crystals(outer,o,4.2,high?25:10+rand()*9,low?7:15);
        for(let j=0;j<6;j++){
          const b=a+j*tau/6;
          shard(outer,light,move(o,0,3,0),.79,4.9,cos(b)*4.4,sin(b)*4.4);
        }
        if(high) spindle(move(near,0,2.4,-3.6),4.45);
        break;
      }
      case 3: {
        for(const sign of [-1,1]){
          const pipe=move(o,sign*cos(face)*3.54,0,sign*sin(face)*3.54);
          pier(outer,pipe,1.2,13.2);
          outer.beam(brass,move(pipe,0,12.76,0),move(o,0,12.76,0),1.4,1.4,metal);
        }
        const wheel=move(o,-cos(a)*1.6,7.36,-sin(a)*1.6);
        const paddles=moving(wheel,face);
        hoop(paddles,brass,wheel,3.05,.37,face);
        for(let k=0;k<10;k++){
          const b=tau*k/10;
          const end=circle(wheel,3.82,b,face);
          paddles.beam(iron,wheel,end,.24,.24,metal);
          paddles.beam(brass,move(end,-cos(a)*1.3,0,-sin(a)*1.3),move(end,cos(a)*1.3,0,sin(a)*1.3),.82,.33,metal);
        }
        break;
      }
      case 4: {
        outer.beam(iron,move(near,-cos(face)*4,4.6,-sin(face)*4),move(near,cos(face)*4,4.6,sin(face)*4),.84,.89,metal);
        for(const sign of [-1,1]){
          const b=move(o,sign*cos(face)*3.59,0,sign*sin(face)*3.59);
          pier(outer,b,1.08,near[1]+7.2,true);
        }
        bell(move(near,0,-2.14,0),high?3.7:2.86);
        break;
      }
      case 5: {
        for(let j=-3;j<=3;j++){
          const pos=move(o,cos(face)*j*1.13,0,sin(face)*j*1.13);
          const height=10+Math.abs(j)*1.88;
          column(outer,brass,pos,.57,height,.43,metal);
          column(outer,jewel,move(pos,0,height-.41,0),.53,.1,.53,lit);
          column(outer,coal,move(pos,0,height,0),.44,2,0);
        }
        const rose=move(near,-cos(a)*1.43,2.18,-sin(a)*1.43);
        hoop(outer,brass,rose,3.36,.27,face);
        for(let j=0;j<8;j++){
          const b=tau*j/8;
          const point=(d:number,r:number)=>circle(rose,r,b+d,face);
          outer.face(j%2?jewel:light,[rose,point(-.24,2.36),point(0,3.17),point(.24,2.36)],glass);
          outer.beam(brass,rose,point(PI/8,3.36),.105,.105,metal);
        }
        glow(light,rose,2.43);
        break;
      }
      case 6: {
        spire(o,10.1,1.88,true);
        if(i%2===0){
          hammer(move(o,-2.6,4.5,-2.4),1);
          hammer(move(o,2.6,4.5,-1.49),-1);
        } else {
          const point=move(o,-cos(a)*5.5,13,-sin(a)*5.5);
          outer.beam(iron,o,point,.6,.62,metal);
          outer.beam(brass,move(o,0,12.45,0),point,.72,.72,metal);
          outer.beam(iron,point,move(point,0,-5,0),.17,.17,metal);
          gear(outer,move(point,0,-5.7,0),1.18,face,8);
        }
        break;
      }
      case 7: {
        spore(outer,o,4.2,high ? 17 : 10.77);
        for(let j=0;j<(low?3:7);j++){
          const b=j*2.399;
          spore(outer,move(o,3*cos(b),0,3*sin(b)),.79+rand()*1.47,3+rand()*5);
        }
        break;
      }
      case 8: {
        column(outer,brass,o,2.5,5,.88,metal);
        spindle(move(near,0,1.17,0),high ? 6.32 : 3.54);
        break;
      }
      case 9: {
        spire(o,7.1+rand()*13,2.27,true);
        for (let j=0;j<3;j++){
          const b=move(o,cos(face)*(j-1)*3,0,sin(face)*(j-1)*3);
          rock(outer,stone,b,1.81,4+rand()*6,j+i*32,(j-1)*2.21);
        }
        if(i%2===0) chain(outer,move(o,0,12,0),radial(a+tau/stations,32,5),4,.42);
        break;
      }
      case 10: {
        const h=high ? 25 : i%2===0 ? 18 : 10;
        rock(outer,stone,o,3.45,h*.55,481+i);
        const point=(d:number,y:number,back:number)=>move(o,cos(face)*d+cos(a)*back,y,sin(face)*d+sin(a)*back);
        for(const sign of [-1,1]){
          const foot=point(sign*3.91,h*.28,0);
          outer.beam(brass,foot,point(0,h,1.31),1.04,1.08,metal);
          outer.beam(iron,point(sign*4.64,h*.18,.67),point(0,h+.64,1.9),1.18,1.6,metal);
        }
        shard(outer,jewel,point(0,h*.32,.32),1.28,h*.61,0,0);
        glow(jewel,point(0,h*.69,0),2.64);
        if(high) {
          const sun=point(0,14.2,-4.89);
          hoop(outer,brass,sun,5.4,.51,face,0,metal,36);
          hoop(outer,jewel,sun,4.89,.116,face,0,lit,36);
          for(let k=0;k<18;k++){
            const t=tau*k/18;
            outer.beam(brass,circle(sun,5.33,t,face),circle(sun,k%2 ? 6.3 : 7.45,t,face),.31,.41,metal);
          }
          glow(jewel,sun,4.84);
        }
        break;
      }
    }
    glow(flame,move(o,-cos(a)*1.56,2,-sin(a)*1.56),3.91);
  }
  for(let i=0;i<(low?104:297);i++){
    const a=rand()*tau, r=rand()>.21 ? 23+rand()*11 : 4+rand()*19;
    ember(radial(a,r,r>28 ? -1.65:0),i%4?0xff923a:jewel);
  }
  for(let i=0;i<ringCount;i++){
    const a=tau*i/ringCount;
    const p=radial(a,28.83,-2.22);
    if(Math.abs(p[0])<4.2) continue;
    pier(trim,p,.66,3.91,true);
  }
  return {cliff,outer,hall,trim,sparks,gate,portal,wheels};
}
