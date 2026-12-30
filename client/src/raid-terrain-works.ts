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
export class Wheels extends Scenery {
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

// An irregular shaft with deep fractures between the cooling strata.
function rock(s: Scenery, c:number, [x,y,z]:Point, r:number, h:number, seed:number, lean=0) {
  const rand=randomStream(seed*178371+37), n=6;
  const foot: Point[]=[], knuckle: Point[]=[], top: Point[]=[], cap: Point[]=[];
  const angle=rand()*.65;
  const shoulder=.4+rand()*.33;
  const rise=h*(.84+rand()*.11);
  for(let i=0;i<n;i++){
    const a=tau*i/n+angle;
    const dx=r*cos(a)*(.81+rand()*.31),dz=r*sin(a)*(.81+rand()*.31);
    const height=y+rise+Math.min(r*.5,h*.21)*(rand()-.5);
    foot.push([x+dx,y,z+dz]);
    const bulge=.62+rand()*.43;
    knuckle.push([x+dx*bulge+lean*shoulder,y+rise*(shoulder+rand()*.14),z+dz*bulge]);
    top.push([x+dx*.74+lean,height,z+dz*.74]);
    cap.push([x+dx*.43+lean,height+r*.18,z+dz*.43]);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    s.face(shade(c,.51+rand()*.55),[foot[i],foot[j],knuckle[j],knuckle[i]]);
    s.face(shade(c,.74+rand()*.5),[knuckle[i],knuckle[j],top[j],top[i]]);
    s.face(shade(c,.96+rand()*.48),[top[i],top[j],cap[j],cap[i]]);
  }
  s.face(shade(c,1.14),cap,0,[0,1,0]);
}

// A folded cone, used in clusters both above and below the lava cliffs.
function tooth(s:Scenery,c:number,p:Point,r:number,h:number,dx:number,dz:number,tag=0) {
  const tip=move(p,dx,h,dz), n=5;
  const root:Point[]=[],bend:Point[]=[];
  for(let i=0;i<n;i++){
    const a=tau*i/n;
    root.push(move(p,r*cos(a),0,r*sin(a)));
    bend.push(move(p,dx*.32+r*.54*cos(a),h*(.34+.096*cos(a)),dz*.32+r*.54*sin(a)));
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    s.face(shade(c,.66+.087*i),[root[i],root[j],bend[j],bend[i]],tag);
    s.face(shade(c,.76+.074*i),[bend[i],bend[j],tip],tag);
  }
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

  function candle(s: Scenery,p:Point,r:number,h:number){
    column(s,0xe6b670,p,r,h,r*.91,0,6);
    column(s,0x76281d,move(p,0,h*.91,0),r*1.03,h*.106,r*.91,0,6);
    const wick=move(p,0,h,0);
    tooth(s,light,wick,r*.52,r*2.67,r*.31,r*.21,lit);
    glow(0xff731d,move(wick,0,r,0),Math.min(3.2,r*5.31));
  }

  // Twin broken tusks frame the boulders in the Cinder Den.
  function tusks(s:Scenery,o:Point,r:number,h:number,angle:number){
    for(const side of [-1,1]){
      const a=angle+side*1.24;
      const root=move(o,r*.69*cos(a),h*.16,r*.69*sin(a));
      const size=r*(.16+rand()*.078);
      tooth(s,0xc79962,root,size,h*(.88+rand()*.18),-.31*r*cos(a),-.31*r*sin(a));
    }
  }

  function runestone(s:Scenery,p:Point,r:number,h:number,yaw:number) {
    // A rough stone monolith strapped into the cliff and cut with firelit grooves.
    const at=(u:number,v:number,t=0)=>move(p,r*(u*cos(yaw)-t*sin(yaw)),h*v,r*(u*sin(yaw)+t*cos(yaw)));
    const shape=[[-.61,0],[-.5,.87],[-.17,1],[.5,.9],[.67,0]];
    const slab=(d:number)=>shape.map(([u,v])=>at(u,v,d));
    const a=slab(-.41), b=slab(.41);
    s.face(stone,a); s.face(stone,b);
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      s.face(shade(stone,1.32),[a[i],a[j],b[j],b[i]]);
    }
    const rune=[[-.31,.33],[.27,.33],[.27,.72],[-.26,.72],[-.26,.48],[.08,.48],[.08,.61]];
    for(let i=1;i<rune.length;i++) {
      const [x,y]=rune[i-1],[u,v]=rune[i];
      s.beam(jewel,at(x,y,-.433),at(u,v,-.433),r*.062,r*.049,lit);
    }
    for (const y of [.23,.78]) s.beam(brass,at(-.59,y),at(.59,y),r*.12,r*.88,metal);
  }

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

  // A deep rift, seen through successive walls of fractured basalt. Only the
  // final cave opens all the way out onto the subterranean lake.
  const far=room===10?64:room===9?51:46;
  const cliffs=low ? 43 : 69;
  for(let i=0;i<cliffs;i++){
    const a=tau*(i+rand()*.45)/cliffs;
    const h=21+rand()*12+4*sin(a*6);
    const r=far+4*sin(a*5+room)+rand()*3;
    const hue=shade(stone,.43+rand()*.71);
    rock(cliff,hue,radial(a,r,-3.6),5.4+rand()*2.9,h,i*7,rand()*4-2);
    // A projecting shelf with a dark underside and hanging columns of lava rock.
    const ledge=radial(a,Math.max(33,r-3.85),12+rand()*3.3+4*sin(a*3));
    rock(cliff,shade(hue,.71),ledge,5.6+rand()*2.6,11+rand()*9,177+i,-3*cos(a));
    for(let k=0;k<(low?2:4);k++){
      const radius=.56+rand()*1.64;
      const p=move(ledge,-cos(a)*3.54+(rand()-.5)*5,1.42,-sin(a)*3.54+(rand()-.5)*5);
      tooth(cliff,hue,p,radius,-(3.42+rand()*6.23),rand()-.5,rand()-.5);
    }
    const island=radial(a,Math.max(33,r*.81+rand()*3),-3.4);
    if(Math.abs(island[0])>5.7 && i%3!==0){
      rock(cliff,shade(hue,.78),island,1.7+rand()*2.7,3.8+rand()*11,i+990,1.9*sin(a));
      if(i%2) tooth(cliff,hue,island,1.96,9+rand()*7,2.52*cos(a),1.81*sin(a));
    }
  }

  // A river of molten stone cuts through the ribs of the cave. Streams of
  // different widths pour over broken shelves into its brighter inner bends.
  const falls=room===10 ? 13 : room===3 ? 9 : 7;
  for(let i=0;i<falls;i++){
    const a=i===1 ? 1.23 : i===2 ? 1.96 : (i+.28+rand()*.27)*tau/falls;
    const h=5+rand()*9, r=room===10 ? 46 : 34.66;
    const w=room===10 ? 1.7+rand()*2.61 : .98+rand()*1.45;
    const at=(d:number,y:number,offset=0)=>move(radial(a,r+offset,y),-d*sin(a),0,d*cos(a));
    rock(cliff,stone,at(0,-3.54,2.41),w+1.53,h+3.68,i+193);
    for(const sign of [-1,1]) {
      const o=at(sign*(w+1.26),-3.54,.4);
      rock(cliff,stone,o,1.77,h+4.4+rand()*3,i*2+sign+20);
      tooth(cliff,stone,at(sign*(w+.93),-2.94,-1.34),.92,4.7+rand()*5,-cos(a)*.95,-sin(a)*.95);
    }
    const streams=low?4:7;
    for(let j=0;j<streams;j++){
      const left=w*(2*j/streams-1), right=left+2.03*w/streams;
      const offset=rand()*.12;
      const path=(d:number)=>[at(d,h+.12,2),at(d,h+.09,0),at(d,h-.3,-.48),
        at(d,h-1.1,-.82),at(d*.86,h*.31,-1.23-offset),at(d*1.12,-2.36,-1.74-offset)];
      const l=path(left),b=path(right);
      for(let k=1;k<l.length;k++) outer.face(flame,[l[k-1],b[k-1],b[k],l[k]],flow);
      if(!low || j%2===0) glow(0xff5d10,at(left,-1.58,-1.74),1.8);
      ember(at(left,-1.83,-1.94));
    }
    glow(0xff6810,at(0,h,-.62),2.29+w);
  }

  // The actual walkable limit stays circular. A broken lip backed by massive
  // spurs interrupts the silhouette without intruding on the walkable plane.
  const pieces=low?89:143;
  for(let i=0;i<pieces;i++){
    const a=tau*i/pieces,b=tau*(i+1)/pieces;
    const dark=shade(stone,.67+rand()*.48);
    const face=(angle:number,y:number)=>radial(angle,28.01,y);
    trim.face(dark,[face(a,-3.5),face(b,-3.5),face(b,.002),face(a,.002)]);
    const x=28*cos(a);
    if(Math.abs(x)<4.03)continue;
    const w=.76+rand();
    const h=2.49+rand()*.66;
    rock(trim,dark,radial(a,28+w*.61,-2.91),w,h,733+i);
    const gap=sin(a*5+room*.44)<-.43 || (sin(a)>0 && Math.abs(x)<14);
    if(!gap && (room===10 ? i%8===0 : rand()<.52)) {
      const r=1.38+rand()*1.66;
      const height=3.63+rand()**2*9.15;
      const foot=radial(a,28.19+r*1.1,-2.78);
      rock(trim,dark,foot,r,height,1041+i,rand()*1.39-.695);
      if(i%3)tooth(trim,dark,foot,r*.78,height+rand()*3.88,-1.14*cos(a),-1.12*sin(a));
      if(i%2===0)glow(0xf64606,move(foot,-cos(a)*r,1,-sin(a)*r),2.64);
    }
  }

  // The same old crossing leads from one cave mouth to the next. Hanging
  // chains and iron stitches remain where the walkway meets the stone.
  for (const sign of [-1,1]) {
    const z=sign*28;
    for(const side of [-1,1]) {
      for(let j=0;j<5;j++){
        const p:Point=[side*(5.32+rand()),-2.8,z+sign*j*3.1];
        const radius=1.78+rand()*.79;
        rock(outer,shade(stone,.61+rand()*.53),p,radius,9.3+rand()*7.2,118+j,-side*1.19);
        if(j===0 || j===3){
          const q=move(p,-side*1.75,1.12,0);
          rock(outer,stone,q,1.06,5.03,23+j);
          column(outer,iron,move(q,0,3.74,0),1.03,.39,.86,metal);
          column(outer,brass,move(q,0,4.16,0),.91,.094,.92,metal);
          tooth(outer,flame,move(q,0,4.78,0),.33,1.16,.16,0,lit);
          glow(flame,move(q,0,4.98,0),1.82);
        }
      }
      chain(outer,[side*3.91,2.14,z],[side*3.86,3,z+sign*9.3],1.61,.3);
    }
    for(let j=0;j<14;j++){
      const p:Point=[-3.4,-.37-j*.11,z+sign*(.39+j*.91)];
      outer.beam(j%3 ? stone : iron,p,move(p,6.8,rand()*.062,0),.91,.62);
    }
    rock(outer,shade(stone,.76),[0,6.1,z+sign*5.25],6.34,8.74,53+sign,1.8);
    for(let i=0;i<11;i++) {
      const p:Point=[i*.7-3.5,6.84,z+sign*2.35];
      tooth(outer,stone,p,.29+rand()*.47,-.81-rand()*1.87,.28,0);
    }
  }
  for(const a of [.28,2.91,4.06,5.57]){
    chain(outer,radial(a-.22,35,10.15),radial(a+.22,35,12.76),4.37,.43);
  }

  function whirlwind(o:Point,r:number,h:number){
    const swirls=moving(o,-10);
    for(let i=0;i<4;i++) {
      const wind=(t:number,d:number)=>{
        const angle=i*PI/2+t*4.44;
        const radius=r*(.22+.66*t+d);
        return move(o,radius*cos(angle),h*(t+.4*d),radius*sin(angle));
      };
      for(let j=0;j<12;j++){
        const a=j/12,b=(j+1)/12;
        const w=(t:number)=>.18*sin(PI*t);
        swirls.face(i%2 ? flame : light,[wind(a,0),wind(b,0),wind(b,w(b)),wind(a,w(a))],7);
      }
    }
    glow(0xff5d19,move(o,0,h*.45,0),Math.min(4.61,r*2.7));
  }

  // Every solid prop in the cave belongs to an actual server obstacle. The
  // outcrops and debris stay tight to its cylinder, with no freestanding props.
  for(const [index,obstacle] of objects.entries()){
    const {x,z,type,radius=1.2}=obstacle;
    const o:Point=[x,-.011,z], h=(1.61+radius*1.1)*(.92+rand()*.16);
    const at=(a:number,r:number,y:number)=>move(o,cos(a)*r*radius,y,sin(a)*r*radius);
    const cap=move(o,0,h,0);
    if(type==="furnace") {
      pier(hall,o,radius,h,true);
      for(let i=0;i<(low?8:12);i++){
        const a=tau*i/(low?8:12);
        hall.beam(iron,at(a,.15,h+.39),at(a,.68,h+.33),.13,.14,metal);
      }
      column(hall,iron,cap,radius*.19,.45,radius*.15,metal);
      column(hall,flame,move(cap,0,.447,0),radius*.107,.06,radius*.095,lit);
    }else if(room===2){
      rock(hall,stone,o,radius*.9,h*.76,index+525);
      tusks(hall,o,radius,h,-PI/2+rand()*.54);
      for(let i=0;i<5;i++){
        const a=tau*i/5;
        tooth(hall,coal,at(a,.42,.27),radius*.27,h*(.45+.53*rand()),.27*cos(a),.31*sin(a));
      }
      glow(0xff5b0d,at(-1.5,.57,.53),radius*.82);
    }else if(room===5) {
      rock(hall,stone,o,radius*.96,h*.82,index+81);
      for(let i=0;i<7;i++){
        const a=i*tau/7;
        tooth(hall,stone,at(a,.54,.22),radius*.37,h*(.52+rand()*.38),.39*cos(a),.32*sin(a));
      }
      // Reserve the moving tornado silhouette in the playable area for the
      // boss mechanic. The vents themselves emit only coals and sparks.
      for(let j=0;j<7;j++){
        const vent=at(tau*j/7,.32,h*.65);
        tooth(hall,flame,vent,.2,.39+rand()*.47,.11,.08,lit);
        ember(vent);
      }
      glow(0xff5110,move(o,0,h*.84,0),radius*1.41);
    }else if(room===8) {
      rock(hall,stone,o,radius*.94,h*.37,index+26);
      runestone(hall,o,radius,h*1.24,x*.047);
      glow(shade(jewel,.57),at(-PI/2,.67,h*.64),radius*.73);
    }else if(type==="column") {
      // The old mechanism has been partly swallowed by the rock.
      rock(hall,stone,o,radius*.85,h*.96,index+45);
      column(hall,iron,move(o,0,h*.74,0),radius*.78,.26,radius*.76,metal);
      column(hall,brass,move(o,0,h*.78,0),radius*.79,.083,radius*.79,metal);
      if(room===1 || room===6) {
        const wheel=low ? hall : wheels.axle(cap,-10);
        column(hall,iron,move(cap,0,-.54,0),radius*.41,.56,radius*.44,metal);
        column(wheel,iron,cap,radius*.64,.12,radius*.61,metal,12);
        for(let i=0;i<10;i++){
          const a=tau*i/10;
          wheel.beam(brass,at(a,.5,h+.07),at(a,.77,h+.07),radius*.187,.16,metal);
          if(!low) wheel.beam(brass,at(a,.29,h+.13),at(a,.56,h+.13),.08,.06,metal);
        }
        column(hall,brass,cap,radius*.32,.23,radius*.31,metal);
        column(hall,jewel,move(cap,0,.23,0),radius*.27,.06,radius*.23,lit);
        chain(hall,at(-1.54,.76,h*.83),at(-1.26,.77,.31),.19,.114);
      }else if(room===3){
        column(hall,iron,move(cap,0,-.36,0),radius*.24,.7,radius*.19,metal);
        column(hall,jewel,move(cap,0,.34,0),radius*.21,.48,.06,glass);
        hoop(hall,brass,move(cap,0,.54,0),radius*.44,.114,0,.12,metal,12);
      }else if(room===7) {
        const lantern=move(cap,0,.32,0);
        hoop(hall,brass,lantern,radius*.46,.098,0,0,metal,12);
        shard(hall,jewel,move(lantern,0,-radius*.38,0),radius*.19,radius*.78,0,0);
        glow(0xec2c37,lantern,1.21);
      }else if(room===10){
        shard(hall,jewel,move(cap,0,-.4,-.17),radius*.31,1.58,0,0);
        glow(shade(jewel,.57),move(cap,0,.51,0),1.12);
      }else {
        tooth(hall,shade(stone,.83),move(cap,0,-.89,0),radius*.61,1.81,-.22,.13);
      }
    }else if(type==="crystal") {
      rock(hall,stone,o,radius,radius*.74,index+765);
      crystals(hall,move(o,0,.21,0),radius,h*1.09,low?5:9);
    }else{
      rock(hall,stone,o,radius*.89,h*.94,index+45);
      tooth(hall,shade(stone,.81),move(o,0,h*.59,0),radius*.38,h*.61,.37,.09);
    }
    for(let i=0;i<7;i++){
      const a=i*tau/7;
      const p=at(a,.69,0);
      const size=type==="furnace"?.4:h*(.14+rand()*.52);
      const rise=room===7 ? h*.27 : size;
      rock(hall,shade(stone,.62+rand()*.55),p,radius*.31,rise,i+index*6);
      if(room===7) candle(hall,move(p,0,rise*.84,0),radius*.081,radius*(.27+rand()*.33));
      else if(type!=="furnace" && i%3===0) {
        tooth(hall,stone,p,radius*.31,size*1.54,.21*cos(a),.21*sin(a));
        ember(move(p,0,.13,0));
      }
    }
  }

  // The actual arch stands past the collision boundary. It frames the dark
  // passage to the next cave even before the travel spell has been lit.
  const arch=(a:number,r:number,d=0):Point=>[r*cos(a),2.02+1.16*r*sin(a),29.73+d];
  for(let i=0;i<14;i++){
    const a=PI*i/14,b=PI*(i+1)/14;
    outer.beam(shade(stone,.71+rand()*.45),arch(a,3.98),arch(b,3.98),1.32,1.58);
    outer.beam(iron,arch(a,3.91,-.77),arch(b,3.91,-.77),.31,.26,metal);
    outer.beam(brass,arch(a,3.72,-.83),arch(b,3.72,-.83),.09,.14,metal);
    if(i%2===0) {
      const hook=arch((a+b)*.5,3.91,-.93);
      outer.beam(brass,hook,move(hook,0,-.52,0),.18,.21,metal);
      tooth(outer,shade(stone,1.35),move(hook,0,-.41,0),.23,-.27-rand()*.55,0,.17);
    }
  }
  for(const sign of [-1,1]){
    const p:Point=[sign*3.85,-1.7,29.61];
    column(outer,stone,p,.78,4.21,.69);
    column(outer,iron,move(p,0,3.62,0),.83,.21,.78,metal);
    column(outer,brass,move(p,0,3.84,0),.79,.11,.73,metal);
    chain(outer,[sign*3.79,4.61,28.77],[sign*1.65,5.98,28.61],1.27,.18);
  }
  shard(outer,brass,[0,5.61,28.91],.61,1.87,0,0);

  // Only the travel spell itself occupies the playable threshold.
  const center:Point=[0,2.91,22.58];
  const rim:Point[]=[];
  for(let i=0;i<48;i++){
    const a=tau*i/48;
    rim.push(move(center,2.66*cos(a),3.13*sin(a),-.14));
  }
  portal.face(0xffffff,rim);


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

  // A few great relics punctuate the cavern walls. Leave long, uninterrupted
  // stretches of lava and basalt between them, especially in the final lake.
  const stations=room===10?5:3;
  for(let i=0;i<stations;i++){
    const a=PI/2+.43+i*tau/stations+rand()*.16;

    const face=a+PI/2;
    const o=radial(a,room===10 ? 37 : 34.8,-2.52);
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
        chain(outer,move(o,0,11,0),radial(a+.47,34.8,8.48),4.4,.51);
        break;
      }
      case 2: {
        rock(outer,shade(stone,.76),o,3.8,high ? 12.5 : 8.7,213+i);
        tusks(outer,o,4.42,high ? 16.7 : 12.1,a+PI);
        for(let j=0;j<6;j++){
          const point=move(o,cos(face)*(j-2.5)*.81,0,sin(face)*(j-2.5)*.81);
          tooth(outer,0xc89059,move(point,-cos(a)*3.62,0,-sin(a)*3.62),.44,6+j*.61,cos(a)*1.71,sin(a)*1.71);
        }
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
        whirlwind(o,high ? 5.32 : 4.3,high ? 21 : 15);
        for(let j=0;j<7;j++){
          const b=j*tau/7;
          tooth(outer,stone,move(o,cos(b)*3.27,0,sin(b)*3.27),1.25,4+rand()*7,cos(b)*1.12,sin(b)*1.12);
        }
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
        const rose=move(near,-cos(a)*1.43,1.52,-sin(a)*1.43);
        rock(outer,stone,o,3.21,near[1]+4,i+789);
        const center=move(rose,-cos(a)*1.41,0,-sin(a)*1.41);
        hoop(outer,brass,center,3.46,.28,face);
        for(let j=0;j<8;j++){
          const b=tau*j/8;
          const point=(d:number,r:number)=>circle(center,r,b+d,face);
          outer.face(j%2?jewel:flame,[center,point(-.24,2.36),point(0,3.17),point(.24,2.36)],glass);
          outer.beam(brass,center,point(PI/8,3.46),.107,.11,metal);
        }
        for(let j=-4;j<=4;j++){
          const p=move(o,cos(face)*j*.76-cos(a)*3.36,.1,sin(face)*j*.76-sin(a)*3.36);
          rock(outer,stone,p,.97,5,j+319);
          candle(outer,move(p,0,4.3,0),.34,1.46+rand()*1.14);
        }
        glow(flame,center,2.43);
        break;
      }

      case 8: {
        runestone(outer,o,4.61,12.41,face);
        if(high) spindle(move(near,0,1.67,0),4.61);
        break;
      }

      case 9: {
        spire(o,7.1+rand()*13,2.27,true);
        for (let j=0;j<3;j++){
          const b=move(o,cos(face)*(j-1)*3,0,sin(face)*(j-1)*3);
          rock(outer,stone,b,1.81,4+rand()*6,j+i*32,(j-1)*2.21);
        }
        if(i%2===0) chain(outer,move(o,0,12,0),radial(a+.55,34.8,5),4,.42);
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
  // Sparse cinders rising directly out of the cracks in the approach.
  for(let i=0;i<(low?22:47);i++){
    const z=rand()*50-25, side=i%2 ? 1 : -1;
    const x=side*(6.7+1.42*cos(z*.31-room*.42))-1.23*sin(z*.49+room*.42)-.98*sin(z*.21);
    ember([x,-.11,z],i%3 ? 0xf48832 : 0xffc763);
  }

  return {cliff,outer,hall,trim,sparks,gate,portal,wheels};
}
