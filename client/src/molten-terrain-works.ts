import type { XZ } from "./naxx-layout";
import { randomStream, vaults, type RaidObstacle } from "./raid-terrain-floor";
import { Scenery, type Point } from "./scenery";
import type { Bridge, Edge } from "./molten-terrain-survey";

const { sin, cos, PI, hypot, min, max }=Math;
const iron=0x302a37, black=0x1e1a27, bronze=0x985732, coal=0x392937, fire=0xff7824;
const metal=1, glow=2, glass=3, flow=4;

// Offset along the lip, elevation and distance out over the lava.
const frame=(x:number,z:number,dx:number,dz:number)=>(u:number,h:number,d=0):Point=>
  [x+dx*u+dz*d,h,z+dz*u-dx*d];
type Frame=ReturnType<typeof frame>;
type Random=()=>number;
const shade=(color:number,f:number)=>(min(255,(color>>16)*f)<<16)|
  (min(255,((color>>8)&255)*f)<<8)|min(255,(color&255)*f);

// A broken, irregular column with an angled crown. The taper lets the
// thinner teeth grow out of the side of another column at a steep angle.
function shaft(s:Scenery,rand:Random,c:number,[x,y,z]:Point,r:number,h:number,
               leanX=0,leanZ=0,tip=.67,tag=0){
  const turn=rand()*PI;
  const n=6;
  const base:Point[]=[],shoulder:Point[]=[],cap:Point[]=[];
  for(let i=0;i<n;i++){
    const a=turn+2*PI*i/n, radius=r*(.83+rand()*.21);
    const u=radius*cos(a),v=radius*sin(a);
    base.push([x+u,y,z+v]);
    shoulder.push([x+u*.88+leanX*.56,y+h*(.48+rand()*.22),z+v*.88+leanZ*.56]);
    cap.push([x+u*tip+leanX,y+h+tip*u*.29,z+v*tip+leanZ]);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    s.face(shade(c,.59+.49*rand()),[base[i],base[j],shoulder[j],shoulder[i]],tag);
    s.face(shade(c,.76+.38*rand()),[shoulder[i],shoulder[j],cap[j],cap[i]],tag);
  }
  if(tip>.03)s.face(shade(c,1.18),cap,tag);
}

function brazier(s:Scenery,lights:Scenery,[x,y,z]:Point,r:number,hue=fire){
  s.cone(black,x,y,z,.47*r,.49*r,r,8,metal);
  s.cone(bronze,x,y+.4*r,z,r,.14*r,r,8,metal);
  s.cone(hue,x,y+.54*r,z,.83*r,.22*r,.77*r,8,glow);
  for(let i=0;i<5;i++){
    const a=2*PI*i/5;
    s.cone(i%2?hue:0xffc258,x+.41*r*cos(a),y+.72*r,z+.41*r*sin(a),
           .36*r,r*(.83+.41*sin(11*a)),.03*r,5,glow);
    lights.billboard(hue,[x+.57*r*cos(a),y+.6*r,z+.57*r*sin(a)],-.069*r);
  }
  lights.billboard(hue,[x,y+1.12*r,z],1.97*r);
}

function curtain(s:Scenery,lights:Scenery,f:Frame,width:number,h:number,depth:number,rand:Random){
  const n=5;
  for(let i=0;i<n;i++){
    const x=width*(i/n-.5), w=width/n;
    const lip=h+rand()*.38, d=depth+rand()*.3;
    const foot=d-.95-rand()*.52;
    s.face(fire,[f(x,lip,d+.87),f(x+w,lip,d+.89),f(x+w,lip-.19,d),f(x,lip-.19,d)],flow);
    s.face(fire,[f(x,lip-.18,d),f(x+w,lip-.18,d),f(x+w*1.16,-4,foot),f(x-.15*w,-4,foot)],flow);
    lights.billboard(0xff690d,f(x,-2.61,foot),2.02);
    lights.billboard(0xffbc47,f(x,lip,d),-.081);
  }
}

function landmark(s:Scenery,lights:Scenery,f:Frame,edge:Edge,rand:Random){
  const {room,dx,dz}=edge;
  const {jewel,metal:trim,light,stone}=vaults[room-1];
  // The hound galleries are lined with ribs fossilised into the rock.
  if(room<=2){
    for(let i=-3;i<=3;i++){
      const side=i<0?-1:1, u=1.86*i;
      const h=7.6+Math.abs(i)*1.46;
      shaft(s,rand,room===1?0xd4a177:0xe49954,f(u,-1,2.1),1.02,h,
        -dz*1.45-side*dx*2.7,dx*1.45-side*dz*2.7,.04,metal);
      if(i%2===0)brazier(s,lights,f(u,.1,.79),.74);
    }
    return;
  }
  if(room===3 || room===6){
    // Fans of amethyst and volcanic glass mark the two casters.
    for(let i=-5;i<=5;i++){
      const u=i*.89, h=15-Math.abs(i)*1.75;
      shaft(s,rand,i%2?jewel:light,f(u,-1,2.24),1.14,h,dx*u*.88,dz*u*.88,.04,glass);
      lights.billboard(jewel,f(u,3.8,1.4),1.68);
    }
    return;
  }
  if(room===5 || room===8 || room===10){
    const high=room===10?19:room===8?14:10;
    for(const side of [-1,1]){
      const head=f(4.4*side,-4,4);
      shaft(s,rand,stone,head,2.48,high+7,0,0,.91);
      brazier(s,lights,f(4.4*side,high+3,4),1.42);
    }
    curtain(s,lights,f,6.1,high,2.69,rand);
    if(room===10){
      for(const side of [-1,1]){
        for(let i=0;i<5;i++){
          const base=f(side*(5+i*1.41),0,1.39);
          shaft(s,rand,trim,base,1.04,18-i*2.5,side*dx*3.1,side*dz*3.1,.07,metal);
        }
      }
    }
    return;
  }
  // Ore gate at Garr, the Harbinger's torches and the steward's canopy.
  for(const side of [-1,1]){
    const x=side*4.29;
    s.cone(iron,...f(x,-4,2.52),1.7,15,1.23,8,metal);
    for(const y of [.2,1.2,8.4,10.6])s.cone(trim,...f(x,y,2.52),1.67,.43,1.64,8,metal);
    s.beam(jewel,f(x,2,.98),f(x,8.31,1.23),.24,.21,glow);
    brazier(s,lights,f(x,11.02,2.52),1.28,jewel);
    if(room===7)for(let i=1;i<=3;i++){
      const p=side*(4.73+1.73*i), h=9-1.89*i;
      s.cone(iron,...f(p,-4,2),.68,h+4,.56,6,metal);
      brazier(s,lights,f(p,h,2),.91,light);
    }
  }
  for(let j=0;j<20;j++){
    const arc=(i:number,r:number)=>f(r*cos(PI*i/20),8.4+r*sin(PI*i/20),2.52);
    s.beam(j%2?bronze:iron,arc(j,4.26),arc(j+1,4.26),1.56,1.27,metal);
    s.beam(jewel,arc(j,3.54),arc(j+1,3.54),.15,.12,glow);
  }
  if(room===4){
    for(let i=-4;i<=4;i++)s.beam(iron,f(i*.79,0,2.5),f(i*.79,11,2.5),.44,.42,metal);
    s.beam(bronze,f(-4,4,2),f(4,4,2),.41,.63,metal);
  }else if(room===9){
    for(const side of [-1,1]){
      s.face(0x812d29,[f(side*3.6,10,2),f(side*.5,10,2),f(side*.73,4,2),f(side*2.1,2,2),f(side*3.4,4,2)],metal);
      s.beam(trim,f(side*.63,9.96,1.9),f(side*3.6,9.96,1.9),.18,.24,metal);
      s.beam(0xfaa04a,f(side*2,8,1.92),f(side*2,5,1.92),.31,.21,glow);
    }
  }
}

export function coastline(edges:Edge[],low:boolean){
  const rock=new Scenery(), sparks=new Scenery();
  let bright=false;
  for(const edge of edges){
    const {x,z,dx,dz,width,depth,room,seed,span,exposed}=edge;
    const rand=randomStream(seed);
    const f=frame(x,z,dx,dz), half=width*.5;
    const style=vaults[room-1];
    // The lip always follows the collision mesh, including mouths of caves.
    rock.face(coal,[f(-half,0),f(half,0),f(half,-4.1),f(-half,-4.1)]);
    if(span || width<.41)continue;
    const wave=sin(x*.073+z*.12)+cos(x*.19-z*.038);
    const cliff=!exposed && (wave>-.72 || hypot(x,z)<48) && depth>4;
    if(cliff && width>1){
      const size=min(depth*.41,2.39+width*.48);
      const h=10+wave*3+rand()*8;
      shaft(rock,rand,style.stone,f(0,-4,size+.31),size,h+4,dz*.71,-dx*.71,.81);
      if(!low || width>3.5){
        for(const side of [-1,1]){
          const r=min(1.63,width*.45);
          shaft(rock,rand,style.slab,f(side*half*.53,-3,r+.08),r,4+rand()*h*.72,dz*.52,-dx*.52,.61);
        }
      }
      if(!edge.landmark && seed%8===1 && width>3.1){
        curtain(rock,sparks,f,width*.61,h*.8,1.51,rand);bright=true;
      }
    }else if(depth>2 && width>1.3){
      const r=min(width*.46,1.56);
      shaft(rock,rand,coal,f(0,-4,r*.96),r,4.12+rand()*.97,0,0,.68);
      if(depth>12 && width>3 && seed%4===0){
        shaft(rock,rand,style.stone,f(0,-4,8),2.4,8+rand()*7,dx,-dz,.15);
      }
    }
    if(edge.landmark){landmark(rock,sparks,f,edge,rand);bright=true;}
    if(width>1.8){
      const n=low?2:5;
      for(let j=0;j<n;j++){
        const r=.11+rand()**3*.49;
        const u=(rand()-.5)*width;
        rock.cone(j%2?style.stone:style.slab,...f(u,-.19,-.38*rand()),r,.19+rand()*r*.87,.61*r,5);
      }
      if(seed%4===0){
        sparks.billboard(0xff6713,f(0,.27,.39),1.82);
        if(!cliff && depth>3)rock.face(fire,[f(-half,-.05),f(half,-.05),f(half,-.18,.02),f(-half,-.18,.02)],glow);
      }
      for(let i=0;i<(low?2:6);i++){
        const u=width*(rand()-.5);
        sparks.billboard(i%2?0xff9637:0xffce73,f(u,rand()*1.8,-rand()*2.9),-.025-.048*rand());
      }
      bright=true;
    }
  }
  return {rock,sparks,bright};
}

// Suspension chains follow a catenary. Split each deck into transverse
// stone sleepers and leave the middle level with the navigation plane.
export function crossing([[ax,az],[bx,bz],width]:Bridge,low:boolean){
  const length=hypot(bx-ax,bz-az);
  const f=frame(ax,az,(bx-ax)/length,(bz-az)/length);
  const deck=new Scenery(), sparks=new Scenery(), rand=randomStream(11327);
  const half=width*.5-.17;
  const count=Math.ceil(length/1.53);
  for(let i=0;i<count;i++){
    const u=(i+.5)*length/count;
    for(const side of [-1,1]){
      const x=half*side;
      deck.beam(shade(0x44333b,.58+.51*rand()),f(u,-.19,x),f(u,-.19,x*.39),length/count-.044,.422,metal);
      deck.beam(iron,f(u,-.132,x),f(u,.13,x),.54,.48,metal);
      if(!low)deck.cone(bronze,...f(u,.16,x),.176,.108,.146,6,metal);
    }
  }
  for(const side of [-1,1]){
    const x=half*side;
    deck.beam(bronze,f(0,-.094,x*.39),f(length,-.094,x*.39),.21,.26,metal);
    deck.beam(black,f(0,-.66,x),f(length,-.66,x),.88,1.48,metal);
    deck.beam(bronze,f(0,.12,x),f(length,.12,x),.52,.34,metal);
    deck.beam(fire,f(0,.25,x),f(length,.25,x),.22,.14,glow);
    const sections=max(1,Math.round(length/26));
    const dx=length/sections;
    for(let i=0;i<=sections;i++){
      const u=i*dx;
      const end=i===0||i===sections;
      const h=end?6.1:4.36;
      deck.cone(black,...f(u,-4,x),1.18,h+4,.56,6,metal);
      for(const y of [.1,.73,h-.4])deck.cone(bronze,...f(u,y,x),.98,.32,.94,6,metal);
      brazier(deck,sparks,f(u,h,x),.82);
      if(i===sections)continue;
      const steps=low?12:26;
      const cable=(t:number)=>{
        const lift=2.6*(Math.cosh((t-.5)*2.87)-1);
        return f(u+dx*t,1.08+lift,x);
      };
      for(let j=0;j<steps;j++){
        const a=cable(j/steps),b=cable((j+1)/steps);
        deck.beam(j%2?bronze:iron,a,b,.127,.13,metal);
        const arch=(t:number)=>f(u+dx*t,-3.9+3.1*Math.sin(t*PI),x);
        deck.beam(iron,arch(j/steps),arch((j+1)/steps),1.29,.49,metal);
        if(!low && j%3===0)deck.beam(iron,a,f(u+dx*j/steps,.34,x),.072,.081,metal);
      }
    }
  }
  return {deck,sparks};
}

export function approach([x,z]:XZ,angle:number,exit=false){
  const f=frame(x,z,cos(angle),-sin(angle)), frameStone=new Scenery(), sparks=new Scenery();
  const r=exit?3:8.25, height=exit?2.73:5.74;
  const hue=exit?0x36f8ca:0xff9a32;
  for(const side of [-1,1]){
    const a=side*r;
    frameStone.cone(black,...f(a,-.08),.177*r,height+.08,.111*r,8,metal);
    for(const h of [.21,height*.18,height*.89]){
      frameStone.cone(bronze,...f(a,h),.189*r,.083*r,.162*r,8,metal);
    }
    frameStone.beam(hue,f(a,height*.29,r*.154),f(a,height*.86,r*.119),.051*r,.038*r,glow);
    brazier(frameStone,sparks,f(a,height+.16*r,r*.18),.13*r,hue);
    if(!exit){
      const buttress=a+side*1.64;
      frameStone.cone(coal,...f(buttress,-1),1.69,height+1.01,1.51,7);
      frameStone.cone(bronze,...f(buttress,height-.34),1.72,.41,1.74,7,metal);
      for(let i=0;i<4;i++){
        const y=height+i*1.12,w=(1-i*.11)*1.59;
        frameStone.cone(iron,...f(buttress,y),w,1.136,w*.88,6,metal);
      }
      frameStone.cone(bronze,...f(buttress,height+4.43),1.03,1.96,.05,6,metal);
      frameStone.beam(bronze,f(a,height,.81),f(a,height+.165*r,r*.18),.29,.34,metal);
    }
  }
  const span=24;
  for(let j=0;j<span;j++){
    const arc=(i:number,d:number)=>f(d*cos(i*PI/span),height+.84*d*sin(i*PI/span));
    frameStone.beam(j%3?iron:bronze,arc(j,r),arc(j+1,r),.17*r,.13*r,metal);
    frameStone.beam(hue,arc(j,.924*r),arc(j+1,.924*r),.029*r,.029*r,glow);
    sparks.billboard(hue,arc(j,.964*r),.23*r);
  }
  if(!exit){
    // Split ring and long keystone at the mouth, visible on either approach.
    for(const sign of [-1,1]){
      frameStone.beam(bronze,f(0,14),f(1.42*sign,12.41),.54,.62,metal);
      frameStone.beam(bronze,f(1.42*sign,12.41),f(0,9.23),.54,.62,metal);
      frameStone.beam(hue,f(0,13,sign*.59),f(0,10.38,sign*.59),.34,.32,glow);
    }
  }
  return {frameStone,sparks};
}

export function fixtures(objects:RaidObstacle[],room:number){
  const rock=new Scenery(),sparks=new Scenery(),rand=randomStream(912);
  const palette=vaults[room-1];
  for(const {x,z,type,radius:r=1.5} of objects){
    if(type==="basalt"){
      shaft(rock,rand,palette.slab,[x,-.1,z],r,2.1*r,.16,.13);
      for(let j=0;j<3;j++){
        const a=j*2.094;
        shaft(rock,rand,palette.stone,[x+.57*r*cos(a),0,z+.57*r*sin(a)],.36*r,r*(.58+rand()));
      }
    }else{
      const h=r*(type==="furnace"?1.07:2.86);
      rock.cone(iron,x,0,z,r,h,.81*r,8,metal);
      for(const y of [.12*r,h-.23*r])rock.cone(bronze,x,y,z,r,.19*r,r,8,metal);
      brazier(rock,sparks,[x,h,z],.81*r,palette.jewel);
    }
    sparks.billboard(fire,[x,.07,z],-.068);
  }
  return {rock,sparks};
}
