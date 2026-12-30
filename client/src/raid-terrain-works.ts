import { Scenery, type Point } from "./scenery";
import { magmaPaths, randomStream, vaults, type RaidObstacle } from "./raid-terrain-floor";

const { sin, cos, PI } = Math, tau = 2*PI;
const iron = 0x3e3542, coal = 0x211e2c, flame = 0xff7623;
const metal = 1, lit = 2, glass = 3, flow = 4, lock = 5, cloth = 8;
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

  // Twin broken tusks frame the boulders in Magmadar's cavern.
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

  // A pair of forked standards marks the flamewakers' route. The silks share
  // a folded surface with their embroidered fire glyph so it turns with them.
  function standard(s:Scenery,o:Point,w:number,h:number,yaw:number) {
    const at=(u:number,v:number,t=0)=>move(o,w*(u*cos(yaw)-t*sin(yaw)),h*v,w*(u*sin(yaw)+t*cos(yaw)));
    const ironwood=0x291822, red=room===3 ? 0x68224a : 0x951b0c;
    s.beam(ironwood,at(0,0),at(0,1.04),w*.12,w*.13,metal);
    s.beam(ironwood,at(-1.06,1),at(1.06,1),w*.13,w*.16,metal);
    for(const side of [-1,1]){
      s.beam(brass,at(side*.78,1),at(side*.92,1),w*.16,w*.19,metal);
      tooth(s,iron,at(side*.94,.98),w*.12,.43*w,-side*.09*w,0,metal);
    }
    tooth(s,brass,at(0,1),w*.18,.68*w,.06*w,0,metal);
    const fold=(u:number,v:number,t=0)=>at(u,v,.16+.061*sin(u*6+v*1.72)+.11*(1-v)+t);
    const n=low?8:16;
    for(let i=0;i<n;i++){
      const a=i*1.58/n-.79,b=a+1.58/n;
      const hem=(u:number)=>.37-.14*Math.abs(u)+.045*sin(u*13+.2);
      const left=fold(a,hem(a)),right=fold(b,hem(b));
      const dye=shade(red,.73+.27*cos(a*7));
      s.face(dye,[fold(a,.993),fold(b,.993),right,left],cloth);
      s.face(dye,[left,right,fold((a+b)*.5,Math.min(hem(a),hem(b))-.05-.12*rand())],cloth);
      s.face(0xc15a1a,[fold(a,.94,.012),fold(b,.94,.012),fold(b,.91,.012),fold(a,.91,.012)],cloth);
    }
    for(const sign of [-1,1]) {
      const strip=(a:number,b:number,c:number,d:number,width:number)=>{
        s.face(0x2d0b10,[fold(sign*a,b,.039),fold(sign*c,d,.039),
          fold(sign*(c+width),d,.039),fold(sign*(a+width),b,.039)],cloth);
      };
      strip(0,.84,.21,.6,.128);
      strip(.21,.6,0,.42,.128);
      strip(.43,.57,.53,.78,.107);
      strip(.43,.57,.1,.39,.107);
    }
    shard(s,light,at(0,.54,.27),w*.082,h*.15,0,0);
  }

  function vent(s: Scenery,o:Point,r:number,h:number) {
    const count=low ? 7 : 10;
    column(s,stone,o,r,h*.61,r*.53,0,count);
    column(s,flame,move(o,0,h*.61,0),r*.48,h*.032,r*.48,lit,count);
    for(let i=0;i<count;i++){
      const a=i*tau/count;
      const foot=move(o,r*.68*cos(a),0,r*.68*sin(a));
      const height=h*(.73+.27*rand());
      tooth(s,i%2 ? stone : coal,foot,r*.31,height,-r*.21*cos(a),-r*.21*sin(a));
      const spit=move(o,r*.31*cos(a),h*.63,r*.31*sin(a));
      if(i%2) tooth(s,light,spit,.104*r,h*(.05+rand()*.16),.12*r,.1*r,lit);
      ember(spit);
    }
    glow(0xff5110,move(o,0,h*.73,0),r*1.32);
  }

  function facets(s: Scenery,o:Point,r:number,h:number) {
    rock(s,stone,o,r*.85,h*.58,room*11);
    for(let j=0;j<7;j++){
      const a=j*tau/7;
      const foot=move(o,r*.52*cos(a),0,r*.52*sin(a));
      const height=h*(.61+rand()*.46);
      const width=r*(.26+rand()*.19);
      const top=move(foot,0,height,0);
      column(s,shade(stone,.71+rand()*.4),foot,width,height,width*.76,0,6);
      if(j%2===0) {
        column(s,flame,top,width*.76,h*.023,width*.76,lit,6);
        column(s,stone,move(top,0,h*.023,0),width*.77,h*.13,width*.71,0,6);
      }
    }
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
    const h=(room===10 ? 32 : 21)+rand()*12+4*sin(a*6);
    const r=far+4*sin(a*5+room)+rand()*3;
    const hue=shade(stone,.43+rand()*.71);
    rock(cliff,hue,radial(a,r,-3.6),5.4+rand()*2.9,h,i*7,rand()*4-2);
    // A projecting shelf with a dark underside and hanging columns of lava rock.
    const ledge=radial(a,Math.max(33,r-3.85),12+rand()*3.3+4*sin(a*3));
    rock(cliff,shade(hue,.71),ledge,5.6+rand()*2.6,(room===10 ? 21 : 11)+rand()*9,177+i,-3*cos(a));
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
  const falls=room===10 ? 14 : room===3 ? 9 : 7;
  const [east,west]=[[1.23,1.96],[.82,2.1],[.64,1.87],[1.18,2.52],[.93,2.04],
    [1.22,2.43],[.75,1.96],[.92,2.36],[1.24,1.9],[0,0]][room-1];
  for(let i=0;i<falls;i++){
    // Let the falls frame the boss, with a dark silhouette at the north end.
    const a=room===10 ? PI/2+(i+.5+.076*sin(i*7))*tau/falls :
      i===1 ? east : i===2 ? west : (i+.28+rand()*.27)*tau/falls;
    const tall=room===10 && i%3===1;
    const h=room===10 ? (tall ? 17 : 7)+rand()*8 : 5+rand()*9;
    const r=room===10 ? (tall ? 47 : 36) : 34.66;
    const w=room===10 ? 1.7+rand()*2.61 : .98+rand()*1.45;
    const at=(d:number,y:number,offset=0)=>move(radial(a,r+offset,y),-d*sin(a),0,d*cos(a));
    rock(cliff,stone,at(0,-3.54,w+2.03),w+1.53,h+4.18,i+193);
    for(const sign of [-1,1]) {
      const o=at(sign*(w+1.26),-3.54,.4);
      rock(cliff,stone,o,1.77,h+4.4+rand()*3,i*2+sign+20);
      tooth(cliff,stone,at(sign*(w+.93),-2.94,-1.34),.92,4.7+rand()*5,-cos(a)*.95,-sin(a)*.95);
    }
    const streams=low?4:7, lean=sin(a*9)*w*.31;
    for(let j=0;j<streams;j++){
      const left=w*(2*j/streams-1), right=left+2.06*w/streams;
      const offset=rand()*.27;
      const path=(d:number)=>[at(d,h+.12,2),at(d,h+.09,0),at(d,h-.3,-.48),
        at(d,h-1.1,-.82),at(d*.91+lean*.34,h*.72,-1.03-offset),
        at(d*.79+lean,h*.35,-1.52-offset),at(d*1.13+lean,-2.36,-2.2-offset)];
      const l=path(left),b=path(right);
      for(let k=1;k<l.length;k++) outer.face(flame,[l[k-1],b[k-1],b[k],l[k]],flow);
      if(!low || j%2===0) glow(0xff5d10,at(left+lean,-1.58,-2.33),2.18);
      ember(at(left+lean,-1.83,-2.61));
    }
    glow(0xed5105,at(0,h-.6,-.62),Math.min(4.95,2.29+w));
    if(!low) for(let j=1;j<=4;j++){
      const d=(j%2?-1:1)*w*.82+lean*.53;
      glow(0x9b2903,at(d,h*j*.184,-1.92),2.54);
      ember(at(d,h*j*.153,-2.36));
    }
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
    if(room===10 && sign===1) continue;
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
  if([1,7,8,9].includes(room)) for(const a of [.28,2.91,4.06,5.57]){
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
    const yaw=PI+x*.021;
    const standardOnRock=(height:number)=>{
      rock(hall,stone,o,radius*.92,h*.54,index+51);
      standard(hall,move(o,0,h*.32,0),radius*.86,h*height,yaw);
    };
    switch(room){
      case 1:
        if(type==="column") standardOnRock(.85);
        else {
          rock(hall,stone,o,radius*.9,h*.75,index+525);
          tusks(hall,o,radius,h*.91,-PI/2+rand()*.54);
          if(z<0) standard(hall,move(o,0,h*.49,0),radius*.66,h*.72,yaw);
        }
        break;
      case 2:
        rock(hall,stone,o,radius*.9,h*.63,index+525);
        tusks(hall,o,radius,h*1.14,-PI/2+rand()*.54);
        for(let i=0;i<5;i++){
          const a=tau*i/5;
          tooth(hall,coal,at(a,.42,.27),radius*.27,h*(.45+.53*rand()),.27*cos(a),.31*sin(a));
        }
        glow(0xff5b0d,at(-1.5,.57,.53),radius*.82);
        break;
      case 3:
        if((z<0 && z>-10) || z>10) standardOnRock(.81);
        else {
          rock(hall,stone,o,radius*.94,h*.37,index+26);
          runestone(hall,o,radius,h*1.09,x*.047);
          glow(shade(jewel,.57),at(-PI/2,.67,h*.64),radius*.83);
        }
        break;
      case 4:
        facets(hall,o,radius,h*.83);
        break;
      case 5:
        vent(hall,o,radius,h);
        break;
      case 6:
        rock(hall,stone,o,radius*.94,h*.46,index+765);
        crystals(hall,move(o,0,h*.35,0),radius,h*.76,low?5:9);
        break;
      case 7:
        standardOnRock(.89);
        for(const side of [-1,1]){
          const spear=move(o,radius*.68*side,0,.33);
          const tip=move(spear,0,h*.89,-.42);
          hall.beam(iron,spear,tip,.123,.123,metal);
          shard(hall,light,tip,.15,.61,0,-.08);
        }
        break;
      case 8:
        rock(hall,stone,o,radius*.92,h,index+81);
        for(const y of [.57,.78]) {
          column(hall,iron,move(o,0,h*y,0),radius*.78,.24,radius*.81,metal);
          column(hall,flame,move(o,0,h*y+.08,0),radius*.82,.05,radius*.82,lit);
        }
        chain(hall,at(-1.9,.76,h*.83),at(-.92,.76,.31),.44,.155);
        break;
      case 9:
        if(type==="column") standardOnRock(.96);
        else {
          rock(hall,stone,o,radius*.83,h*.79,index+30);
          runestone(hall,o,radius,h*.89,x*.047);
        }
        break;
      case 10:
        if(type==="furnace") vent(hall,o,radius,h);
        else {
          rock(hall,stone,o,radius*.84,h*.62,index+45);
          for(let j=0;j<5;j++){
            const a=tau*j/5;
            const size=h*(.41+rand()*.57);
            tooth(hall,j%2 ? coal : stone,at(a,.54,.04),radius*.33,size,.45*cos(a),.44*sin(a));
          }
          tooth(hall,stone,move(cap,0,-h*.61,0),radius*.47,h*.93,x*.051,.09);
          glow(0xff3606,at(-1.54,.69,h*.32),radius*.84);
        }
        break;
    }
    for(let i=0;i<(low ? 4 : 7);i++){
      const a=i*2.399;
      const p=at(a,.69,0);
      const size=h*(.11+rand()*.32);
      const rise=room===7 ? h*.27 : size;
      rock(hall,shade(stone,.62+rand()*.55),p,radius*.31,rise,i+index*6);
      if(room===7) candle(hall,move(p,0,rise*.84,0),radius*.081,radius*(.27+rand()*.33));
      else if(i%3===0) {
        tooth(hall,stone,p,radius*.29,size*1.57,.21*cos(a),.21*sin(a));
        ember(move(p,0,.13,0));
      }
    }
  }

  // The actual arch stands past the collision boundary. It frames the dark
  // passage to the next cave even before the travel spell has been lit.
  if(room!==10){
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
  }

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

  // Large silhouettes outside the walkable circle frame each pull. No iron
  // structures survive in the last chamber, only hot, freshly broken basalt.
  const stations=room===10?8:4;
  for(let i=0;i<stations;i++){
    const a=PI/2+.63+i*tau/stations+rand()*.11;
    const face=a+PI/2;
    const o=radial(a,room===10 ? 38 : 34.8,-2.52);
    const high=i===0||i===stations-1;
    const height=high ? 12.8 : 8.9+rand()*2.6;
    switch(room){
      case 1: case 7: case 9: {
        rock(outer,shade(stone,.89),o,3.8,height*.7,213+i);
        const point=move(o,0,height*.43,0);
        standard(outer,point,room===9 ? 4.2 : 3.2,height*.85,face);
        if(room===7 || room===9) for(const side of [-1,1]){
          const foot=move(o,side*3.1*cos(face),0,side*3.1*sin(face));
          vent(outer,foot,1.81,height*.85);
        }
        break;
      }
      case 2: {
        rock(outer,shade(stone,.76),o,3.8,height,213+i);
        tusks(outer,o,4.42,height*1.34,a+PI);
        for(let j=0;j<6;j++){
          const p=move(o,cos(face)*(j-2.5)*.81,0,sin(face)*(j-2.5)*.81);
          tooth(outer,0xc89059,move(p,-cos(a)*3.62,0,-sin(a)*3.62),.44,6+j*.61,cos(a)*1.71,sin(a)*1.71);
        }
        break;
      }
      case 3:
        runestone(outer,o,5.23,height,face+PI);
        crystals(outer,move(o,0,height*.79,0),2.9,4.8,5);
        break;
      case 4: {
        facets(outer,o,4.16,height*.96);
        const centre=move(o,0,height*1.18,0);
        const floating=moving(centre,-10);
        for(let j=0;j<7;j++){
          const b=j*tau/7;
          const p=move(centre,3.61*cos(b),sin(3*b)*1.2,3.61*sin(b));
          rock(floating,stone,p,.73+rand()*.84,1+rand()*1.7,j);
        }
        break;
      }
      case 5:
        whirlwind(o,high ? 5.32 : 4.3,high ? 21 : 15);
        for(let j=0;j<7;j++){
          const b=j*tau/7;
          tooth(outer,stone,move(o,cos(b)*3.27,0,sin(b)*3.27),1.25,4+rand()*7,cos(b)*1.12,sin(b)*1.12);
        }
        break;
      case 6:
        rock(outer,stone,o,3.9,height*.55,i);
        crystals(outer,move(o,0,height*.4,0),5.2,height,low ? 6 : 12);
        break;
      case 8:
        facets(outer,o,4.2,height);
        chain(outer,move(o,0,height,0),radial(a+.56,35.9,height*.91),5.62,.68);
        break;
      case 10:
        for(let j=-2;j<=2;j++){
          const point=move(o,cos(face)*2.34*j,0,sin(face)*2.34*j);
          tooth(outer,j%2 ? stone : coal,point,1.4+rand()*1.4,height*(1.55-.47*Math.abs(j)),j*1.66,1.21);
        }
        break;
    }
    glow(flame,move(o,-cos(a)*1.56,2,-sin(a)*1.56),3.91);
  }
  if(room===10){
    for(let i=0;i<(low?36:89);i++){
      const a=tau*rand(),r=1.14+rand()*.96;
      sparks.billboard(i%3 ? light : flame,[cos(a)*r,-.04,5+sin(a)*r],-1.08-rand()*.13);
    }
    glow(0xff5308,[0,.1,5],3.72);
  }
  for(let i=0;i<(low?104:297);i++){
    const a=rand()*tau, r=rand()>.21 ? 23+rand()*11 : 4+rand()*19;
    ember(radial(a,r,r>28 ? -1.65:0),i%4?0xff923a:jewel);
  }
  // Sparse cinders rising directly out of the cracks in the approach.
  const paths=magmaPaths(room);
  for(let i=0;i<(low?22:47);i++){
    const path=paths[i%paths.length];
    const [x,z]=path[Math.floor(rand()*path.length)];
    ember([x,-.11,z],i%3 ? 0xf48832 : 0xffc763);
  }

  return {cliff,outer,hall,trim,sparks,gate,portal,wheels};
}
