import { DynamicTexture, Texture, Vector3, type Scene } from "@babylonjs/core";
import { chamber } from "./naxx-terrain-floor";
import { fixtures, frame } from "./naxx-terrain-props";
import type { NaxxFloor, XZ } from "./naxx-layout";
import { randomStream, rgb, type RaidObstacle } from "./raid-terrain-floor";
import { Scenery, type Point } from "./scenery";

type Hall = NaxxFloor["halls"][number];
type Bay = { x:number; z:number; angle:number; width:number; room:number; sequence:number; west:boolean };
const { cos, sin, hypot, PI } = Math, tau=2*PI;
const iron=0x323346, dark=0x191829, bone=0xb6b8be;
const metal=1, lit=2, glass=3;

// Halls mark the changes in architectural style. Corridors borrow their
// nearest hall's masonry. The atrium has no creature-specific decorations.
function nearest(halls:Hall[],x:number,z:number) {
  let score=Infinity, room=0;
  for (const hall of halls) {
    if (hall.room<0) continue;
    const d=hypot(x-hall.center[0],z-hall.center[1])-hall.radius;
    if (d<score) { room=hall.room; score=d; }
  }
  // The first pull of each wing is still much closer to the atrium than
  // its boss. Put its heraldry directly over the four approach passages.
  if(room===0 && hypot(x,z)>53)return x>0?(z>0?1:4):(z>0?10:7);
  return room;
}

// Paint reflected light at a lower frequency than the flagstone grooves.
// The atlas belongs to the whole floor, so crossing to another boss only
// changes the UV offset. No per-lamp lights or shadow casters are required.
export function survey(scene:Scene,floor:NaxxFloor,low:boolean) {
  let left=Infinity, right=-Infinity, top=-Infinity, bottom=Infinity;
  const bays:Bay[]=[];
  const crossing=floor.halls.find(h=>h.room===8)?.center[0]??0;
  for (const ring of floor.rings) {
    ring.forEach(([x,z],i)=>{
      left=Math.min(left,x); right=Math.max(right,x);
      bottom=Math.min(bottom,z); top=Math.max(top,z);
      const end=ring[(i+1)%ring.length];
      const dx=end[0]-x,dz=end[1]-z,len=hypot(dx,dz);
      if (len<.003) return;
      const n=Math.max(1,Math.round(len/9.3));
      // Interior is left of the directed edge on outer AND hole rings.
      // Frame depth therefore increases along the right normal.
      const angle=Math.atan2(dz,-dx);
      for (let j=0;j<n;j++) {
        const u=(j+.5)/n, bx=x+dx*u, bz=z+dz*u;
        bays.push({x:bx,z:bz,room:nearest(floor.halls,bx,bz),angle,width:len/n,sequence:bays.length,west:bx<crossing});
      }
    });
  }
  const span=Math.max(right-left,top-bottom)+8, size=low?1024:2048;
  left-=4; bottom-=4;
  const texture=new DynamicTexture("naxx-lamplight",size,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
  const c=texture.getContext() as CanvasRenderingContext2D;
  c.setTransform(size/span,0,0,size/span,-left*size/span,-bottom*size/span);
  c.fillStyle="#3c3a50";
  c.fillRect(left,bottom,span,span);
  const pool=(x:number,z:number,r:number,color:number,intensity:number)=>{
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,rgb(color)); g.addColorStop(1,"transparent");
    c.globalAlpha=intensity; c.fillStyle=g;
    c.fillRect(x-r,z-r,2*r,2*r);
  };
  for (const {center:[x,z],radius,room} of floor.halls) {
    if (room<0 && radius<15) continue;
    const style=chamber(room>0?room:nearest(floor.halls,x,z)||1);
    pool(x,z,radius+120,style.stone,1);
    pool(x,z,radius+21,style.jewel,.074);
  }
  // Mark the small chapels, turnings and junctions with a faint octagonal
  // border, leaving the stronger painted mosaics to the individual bosses.
  for(const {center:[x,z],radius,room} of floor.halls){
    if(room>=0||radius<20)continue;
    const {jewel,metal}=chamber(nearest(floor.halls,x,z)||1);
    c.save();
    c.translate(x,z);
    for (const r of [.44,.7]){
      c.beginPath();
      for(let i=0;i<8;i++){
        const a=tau*(i+.5)/8;
        c.lineTo(radius*r*cos(a),radius*r*sin(a));
      }
      c.closePath();
      c.lineWidth=1.28;
      c.strokeStyle="#07091a";
      c.globalAlpha=.6;
      c.stroke();
      c.lineWidth=.68;
      c.strokeStyle=rgb(metal);
      c.globalAlpha=.43;
      c.setLineDash([3,.55]);
      c.stroke();
      c.setLineDash([]);
    }
    for(let i=0;i<8;i++){
      c.rotate(tau/8);
      const r=radius*.53;
      c.fillStyle=rgb(jewel);
      c.globalAlpha=.36;
      c.beginPath();
      c.moveTo(-1.3,r);
      c.lineTo(0,r-2.67);
      c.lineTo(1.3,r);
      c.lineTo(0,r+2.67);
      c.fill();
      pool(0,r,4.07,jewel,.17);
    }
    c.restore();
  }
  c.beginPath();
  for (const ring of floor.rings) {
    c.moveTo(...ring[0]);
    for (const [x,z] of ring) c.lineTo(x,z);
    c.closePath();
  }
  c.lineJoin="round";
  c.strokeStyle="#07091a";
  for(const w of [11,5,2]) { c.globalAlpha=w===2?.55:.31; c.lineWidth=w; c.stroke(); }
  for(const b of bays){
    if(b.width<3.6) continue;
    const color=chamber(b.room||1).jewel;
    const x=b.x-sin(b.angle)*.6,z=b.z-cos(b.angle)*.6;
    pool(x,z,6.8,color,.175);
    pool(x,z,2.4,color,.33);
  }
  texture.update(false);
  return {texture,uv:new Vector3(left,bottom,1/span),bays};
}

function cloister(s:Scenery,lights:Scenery,b:Bay,low:boolean){
  const room=b.room||1;
  const {stone,metal:trim,jewel,light,banner,wing}=chamber(room);
  const rand=randomStream(392218+535*b.sequence);
  const p=frame([b.x,0,b.z],b.angle);
  const w=b.width/2,h=9+rand()*3.8+(b.room?0:3);
  const side=b.sequence%2?1:-1;
  const quad=(c:number,l:number,r:number,y:number,top:number,d:number,tag=0)=>{
    s.face(c,[p(l,y,d),p(r,y,d),p(r,top,d),p(l,top,d)],tag);
  };
  // The straight foundation follows the collision edge exactly, including
  // very short spans where a curved hall joins a straight tunnel.
  quad(dark,-w,w,-10,.18,0);
  quad(stone,-w,w,.18,1.51,0);
  quad(trim,-w,w,.19,.32,-.018,metal);
  quad(iron,-w,w,1.31,1.55,-.024,metal);
  s.face(stone,[p(-w,1.55),p(w,1.55),p(w,1.55,1.6),p(-w,1.55,1.6)]);
  s.face(trim,[p(-w,.018),p(w,.018),p(w,.018,-.22),p(-w,.018,-.22)],metal);
  if(w<1.8) {
    quad(stone,-w,w,1.55,h*.63,.25);
    return;
  }
  const f=fixtures(s,lights,room,low);
  const tower=p(w,-1,.59);
  s.cone(stone,...tower,.96,h+1,.63,6);
  for (const y of [1.71,h*.46,h-.15])
    s.cone(trim,...p(w,y,.59),.97,.23,.91,6,metal);
  s.cone(iron,...p(w,h,.59),.87,2.91+rand()*5,0,6,metal);
  if(!low) {
    s.beam(iron,p(w,1.4,-.54),p(w,h,-.14),.41,.4,metal);
    s.beam(jewel,p(w,2.15,-.78),p(w,h*.69,-.49),.086,.092,lit);
    s.cone(trim,...p(w,h*.84,.6),.95,.32,.78,6,metal);
    for(const d of [-1,1]){
      s.beam(iron,p(w,1.48,-.46),p(w+.7*d,h*.58,-.12),.22,.21,metal);
      s.cone(iron,...p(w+.72*d,h*.58,-.12),.24,2.12,0,5,metal);
    }
  }

  // Narrow pointed windows alternate with open galleries onto the void.
  const sill=1.55, apex=h-.14;
  const style=b.sequence%5;
  const window=(sign:number,y:number,x:number,d:number)=>p(sign*x*w,y,d);
  for (const sign of [-1,1]) {
    const at=(u:number,v:number,d=.31)=>window(sign,sill+v*(apex-sill),u,d);
    const arch=[at(.89,0),at(.83,.51),at(.53,.8),at(0,1)];
    for(let i=1;i<arch.length;i++){
      s.beam(i===1?stone:iron,arch[i-1],arch[i],.51,.59);
      if(!low||i>1) {
        const inset=(a:Point):Point=>[a[0]-sin(b.angle)*.31,a[1]-.079,a[2]-cos(b.angle)*.31];
        s.beam(trim,inset(arch[i-1]),inset(arch[i]),.087,.086,metal);
      }
    }
    if(style!==1) {
      s.face(iron,[at(0,0,.73),at(.87,0,.73),at(.83,.51,.73),at(.53,.8,.73),at(0,1,.73)]);
      if(style===0||style===3){
        const glasswork=[at(.11,.18,.66),at(.47,.47,.66),at(.33,.74,.66),at(.13,.865,.66)];
        s.face(jewel,glasswork,glass);
        s.face(stone,[at(.16,.29,.62),at(.41,.47,.62),at(.28,.7,.62),at(.16,.76,.62)],metal);
        s.beam(trim,glasswork[0],glasswork[1],.17,.16,metal);
        s.beam(trim,glasswork[1],glasswork[2],.17,.16,metal);
        s.beam(trim,glasswork[2],glasswork[3],.17,.16,metal);
      }else{
        for(const u of [.37,.64]) {
          const top=u<.4?.73:.51;
          s.face(jewel,[at(u-.07,.05,.69),at(u+.07,.05,.69),at(u+.07,top,.69),
            at(u,top+.09,.69),at(u-.07,top,.69)],glass);
          s.beam(trim,at(u-.07,.15,.57),at(u-.07,top,.57),.11,.1,metal);
        }
      }
    }
  }
  for(let i=0;i<(low?2:6);i++){
    lights.billboard(i%2?jewel:light,p((rand()-.5)*b.width,.11,-.6-rand()*3),-.03-.055*rand());
  }
  f.lantern(p(0,2.3,-.08),.67,style===3&&wing!==4?0xffaf55:jewel);
  if(!low && w>3 && style!==1) {
    s.beam(iron,p(-w*.8,1.46,.32),p(w*.8,1.46,.32),.39,.38,metal);
    for(const d of [-1,1]){
      for(let i=0;i<3;i++){
        const x=d*(.49*w+i*.24),height=.14+rand()*.36;
        s.cone(bone,...p(x,1.64,.24),.072,height,.071,5);
        s.cone(0xff9a34,...p(x,1.64+height,.24),.075,.19,0,5,lit);
      }
      lights.billboard(0xff9f58,p(d*.53*w,1.97,.13),1.27);
    }
  }
  if(!b.room) {
    f.crystal(p(0,3.54,.064),.83,h*.42,0x82ede0);
    if(!low) f.skull(frame(p(0,h-.23),b.angle),.81);
  } else if(wing===0){
    if(!low||b.sequence%2) f.web(frame(p(0,h*.61,-.19),b.angle),Math.min(w*.92,3.36));
    if(w>3&&b.sequence%2===0) {
      s.beam(iron,p(w*.52,3.56),p(w*.52,h*.81),.09);
      f.egg(p(w*.52,2.11),.68);
    }
  } else if(wing===1) {
    if(b.sequence%2) {
      f.tank(p(0,1.55,1.1),1.07);
      s.beam(iron,p(0,4.76,.49),p(0,h,.49),.52,.46,metal);
    } else {
      for(const d of [-1,1]){
        const height=1.64+rand()*1.75;
        s.cone(bone,...p(w*d*.47,1.55,.47),.21,height,.12,6);
        s.cone(jewel,...p(w*d*.47,1.42+height,.47),.29,.17,.89,8,lit);
        s.cone(0x397559,...p(w*d*.47,1.59+height,.47),.89,.56,.14,8);
      }
    }
  } else if(wing===2){
    const colour=room===8 ? b.west?0xd58238:0x47cacc : banner;
    f.standard(frame(p(0,2.53,-.132),b.angle,Math.min(1.48,w*.52)),colour);
    if(!low) f.skull(frame(p(0,h),b.angle),.77);
  } else if(wing===3) {
    if(room===11) f.tank(p(0,1.55,1.1),1.12);
    else if(room===12) f.bones(p(0,1.55,.97),1.08,b.angle);
    else if(room===13) f.coil(p(0,1.55,.93),1.19);
    else {
      s.beam(iron,p(0,h),p(0,4.91),.147,.14,metal);
      const hook=[p(0,5),p(.52,4.41),p(.44,3.59),p(-.34,3.38),p(-.74,4.19)];
      for(let j=1;j<hook.length;j++)s.beam(trim,hook[j-1],hook[j],.21,.23,metal);
    }
  } else {
    f.crystal(p(0,1.56,.86),.92,h*.71,jewel,.37*side);
    for(const d of [-1,1]) f.crystal(p(d*w*.54,1.55,.65),.74,2.44+rand()*1.85,light,.61*d);
  }
}

// Batch nearby bays in tiles rather than rebuilding the entire necropolis
// on a turn of the camera. Tile positions stay in the floor's own frame.
export function wallTiles(bays:Bay[]) {
  const width=42;
  const tiles=new Map<string,{x:number;z:number;bays:Bay[]}>();
  for(const b of bays){
    const x=(Math.floor(b.x/width)+.5)*width,z=(Math.floor(b.z/width)+.5)*width;
    const key=x+"/"+z;
    if(!tiles.has(key)) tiles.set(key,{x,z,bays:[]});
    tiles.get(key)!.bays.push(b);
  }
  return [...tiles.values()].map(({x,z,bays})=>({x,z,build(low:boolean) {
    const wall=new Scenery(), sparks=new Scenery();
    for(const b of bays)cloister(wall,sparks,b,low);
    return {wall,sparks,hasLights:bays.some(b=>b.width>=3.6)};
  }}));
}

export function threshold([x,z]:XZ,angle:number,room:number,low:boolean){
  const arch=new Scenery(), lights=new Scenery();
  const f=fixtures(arch,lights,room,low);
  const p=frame([x,0,z],angle);
  for(const side of [-1,1]) {
    const u=side*2.85;
    arch.cone(iron,...p(u,0),.64,4,.41,7);
    for(const y of [.15,.49,3.84]) arch.cone(0xe2be7e,...p(u,y),.66,.23,.63,7,metal);
    f.crystal(p(u,4),.7,3.5,0x51f6db,side*.67);
    f.lantern(p(u,2,-.48),.67,0x65ffed);
  }
  for(let j=0;j<20;j++){
    const ring=(i:number)=>p(2.82*cos(i*PI/20),3.7+2.52*sin(i*PI/20));
    arch.beam(0x71fdeb,ring(j),ring(j+1),.115,.11,lit);
  }
  for(let j=0;j<40;j++)lights.billboard(0x8cfff3,p(2.35*sin(tau*j*.335),.037,.6*cos(j)),-.062);
  return {arch,lights};
}

// Gothik closes a single portcullis. The collision discs are its footings,
// not individual pieces of cover. Use the same cutaway and light batches as
// the other moving obstacles so opening the gate removes every trace of it.
export function soulGate(posts:RaidObstacle[],hall:Scenery,sparks:Scenery,low:boolean) {
  const {x}=posts[0];
  const from=Math.min(...posts.map(p=>p.z-(p.radius??2)));
  const to=Math.max(...posts.map(p=>p.z+(p.radius??2)));
  const f=fixtures(hall,sparks,8,low);
  const bronze=0xba956a, frost=0x5de9ed, ember=0xff994c;
  for(const [y,width,height] of [[.14,1.08,.28],[.59,.23,.17],[3.6,.24,.18],[3.94,.26,.12]]){
    hall.beam(iron,[x,y,from],[x,y,to],width,height,metal);
  }
  for(const d of [-1,1]){
    const colour=d<0?ember:frost;
    hall.beam(colour,[x+d*.16,3.8,from],[x+d*.16,3.8,to],.061,.069,lit);
    hall.beam(colour,[x+d*1.35,.032,from],[x+d*1.35,.032,to],.126,.04,lit);
  }
  const bars=Math.round((to-from)/.8);
  for(let i=0;i<=bars;i++){
    const z=from+(to-from)*i/bars,h=i%2?4.13:4.46;
    hall.beam(iron,[x,.25,z],[x,h,z],.146,.146,metal);
    hall.cone(bronze,x,h,z,.19,.54,0,4,metal);
    if(!low)hall.cone(frost,x,h-.14,z,.135,.11,.13,6,lit);
    sparks.billboard(i%2?frost:ember,[x+.4*cos(i*2.7),.38,z],-.052);
  }
  for(const {z,radius=2} of posts){
    const crown=6.2-Math.abs(sin(z*.41));
    hall.cone(dark,x,0,z,radius*.65,.35,radius*.59,8);
    hall.cone(iron,x,.35,z,.51,crown-.35,.25,8);
    for (const y of [.5,3.44,4.11,crown-.12]) hall.cone(bronze,x,y,z,.57,.17,.56,8,metal);
    f.crystal([x,crown,z],.43,1.44,frost);
    for(const d of [-1,1]){
      const colour=d<0?ember:frost;
      hall.beam(colour,[x+d*.53,.63,z],[x+d*.38,3.4,z],.086,.092,lit);
      sparks.billboard(colour,[x+d*.59,1.06,z],1.67);
      if(Math.abs(z)<.1)f.skull(frame([x+d*.52,4.76,z],-d*PI/2),.74);
    }
    sparks.billboard(frost,[x,crown+.65,z],1.89);
  }
}

// Each arm of the entrance compass ends in a suspended wing insignia.
// The glyphs are a spider, three spores, crossed swords and a lightning bolt.
// The plinths are deliberately flush. These are markers, never collision.
export function atrium(origin:XZ,seals:number[]) {
  const floor=new Scenery(), signs=new Scenery(), sparks=new Scenery();
  for(const [index,seal] of [3,6,9,13].entries()) {
    const sealed=seals.includes(seal);
    const angle=PI*.25+index*PI*.5;
    const colour=sealed?0x5d6570:[0x66ead2,0xa9fc45,0xff7151,0x68a1ff][index];
    const tag=sealed?metal:lit;
    const arm=frame([-origin[0],0,-origin[1]],angle);
    const p=frame(arm(0,.026,24),angle);
    for (const d of [-1,1]) {
      for (let j=0;j<20;j++){
        const z=4+j*1.72;
        if(z>19&&z<29)continue;
        const tile=(u:number,v:number)=>arm(d*u,.019,v+z);
        floor.face(0xbb9671,[tile(1.59,0),tile(1.65,0),tile(1.65,1.71),tile(1.59,1.71)],metal);
        floor.face(colour,[tile(1.26,.66),tile(1.38,.88),tile(1.26,1.25),tile(1.15,.88)],tag);
      }
      if(!sealed) {
        signs.beam(colour,p(d*3.71,.12),p(d*3.71,3.54),.056,.057,lit);
        signs.beam(colour,p(d*3.71,3.54),p(d*2.71,5.57),.085,.087,lit);
        signs.beam(colour,p(d*2.71,5.57),p(d*1.19,6.45),.074,.081,lit);
        sparks.billboard(colour,p(d*3.71,1.1),2.72);
      }
    }
    for (let i=0;i<48;i++){
      const arc=(r:number,j:number)=>p(r*cos(tau*j/48),0,r*sin(tau*j/48));
      for(const r of [3.4,4.14]){
        floor.face(colour,[arc(r,i),arc(r,i+1),arc(r+.087,i+1),arc(r+.087,i)],tag);
      }
      if(!sealed) sparks.billboard(colour,arc(3.76,i),-.041);
    }
    if(sealed)continue;
    sparks.billboard(colour,p(0,5.72),2.05);
    const glyph=frame(p(0,5.78),angle);
    const line=(u:number,v:number,s:number,t:number,w=.116)=>{
      signs.beam(colour,glyph(u,v),glyph(s,t),w,w,lit);
    };
    if(index===0){
      line(0,-.52,0,.53,.42);
      for(const d of [-1,1])for(const v of [-1,-.38,.38,1]){
        line(d*.13,v*.12,d*.65,v*.61);
        line(d*.65,v*.61,d*.96,v*.83-.43);
      }
    }else if(index===1){
      for(let j=0;j<3;j++){
        const x=sin(j*tau/3)*.51,y=cos(j*tau/3)*.51;
        for(let i=0;i<8;i++){
          const a=tau*i/8,b=tau*(i+1)/8;
          line(x+.37*sin(a),y+.37*cos(a),x+.37*sin(b),y+.37*cos(b));
        }
      }
    }else if(index===2){
      for(const d of [-1,1]){
        line(.75*d,.93,-.78*d,-.94,.18);
        line(-.83*d,-.21,-.12*d,-.87,.14);
      }
    }else{
      signs.face(colour,[glyph(.23,1.1),glyph(-.71,-.14),glyph(.02,-.14)],tag);
      signs.face(colour,[glyph(-.21,-1.1),glyph(-.01,.14),glyph(.71,.14)],tag);
      line(-.42,0,.35,0,.22);
    }
  }
  return {floor,signs,sparks};
}
