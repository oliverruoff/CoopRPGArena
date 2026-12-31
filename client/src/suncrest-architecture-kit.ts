import { Scenery, type Point } from "./scenery";
import { flame, gilt, grain, lamp, masonry, pennon, planks, tile } from "./suncrest-architecture-light";

export const slate=0x5c5962, stone=0x9b9186, pale=0xddd0b0, brass=0xb1793d, gold=0xffce68,
  timber=0x61392d, oak=0xa96036, iron=0x313344, coal=0x221b28, amber=0xff9a34, cream=0xffe293;
export const sides=[-1,1], tau=2*Math.PI;
const {sin,cos}=Math;

// All measurements are local to the footprint. A kit becomes a single
// opaque mesh, with an optional second mesh for torches and chimney smoke.
export class Kit extends Scenery {
  lights?:Scenery;

  box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,finish=0) {
    this.beam(c,[x-w/2,y,z],[x+w/2,y,z],d,h,finish);
  }
  glow(c:number,p:Point,r:number) {
    (this.lights??=new Scenery()).billboard(c,p,r);
  }
  torch(x:number,y:number,z:number,s=1) {
    this.cone(iron,x,y-.57*s,z,.26*s,.49*s,.64*s,8);
    this.cone(brass,x,y-.13*s,z,.68*s,.14*s,.68*s,8,gilt);
    this.cone(amber,x,y,z,.54*s,1.34*s,.04,7,flame);
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      this.cone(cream,x+.38*s*cos(a),y,z+.38*s*sin(a),.2*s,s*(.36+.2*(i%3)),0,5,flame);
      this.cone(iron,x+.61*s*cos(a),y,z+.61*s*sin(a),.09*s,.42*s,0,4);
    }
    this.glow(0xff7822,[x,y+.56*s,z],2.65*s);
    for(let i=0;i<7;i++) this.glow(cream,[x+.55*s*sin(i*2.35),y+.51*s,z+.3*s*cos(i)],.068*s);
  }
  lantern(x:number,y:number,z:number) {
    this.cone(iron,x,y-.58,z,.17,.22,.38,6);
    this.cone(cream,x,y-.36,z,.32,.72,.32,6,lamp);
    for(let i=0;i<6;i++) this.cone(brass,x+.32*cos(tau*i/6),y-.39,z+.32*sin(tau*i/6),.046,.82,.046,4,gilt);
    this.cone(brass,x,y+.34,z,.43,.33,.13,6,gilt);
    this.cone(iron,x,y+.67,z,.065,.51,.065,5);
    this.glow(amber,[x,y,z],1.81);
  }
  chimney(x:number,y:number,z:number,r:number,h:number) {
    this.cone(slate,x,y,z,r,h,r*.73,8,masonry);
    for(const dy of [h*.52,h-1.6,h-.46]){
      this.cone(iron,x,y+dy,z,r*.97,.4,r*.96,8);
      this.cone(brass,x,y+dy+.18,z,r,.13,r,8,gilt);
    }
    this.cone(coal,x,y+h,z,r*.73,.03,r*.73);
    for(let i=0;i<13;i++) this.glow(0x756167,[x+.12*cos(i),y+h,z+.1*sin(i)],-1-i/13);
  }
  // Coloured silk with a gold selvedge. The attachment edge stays rigid.
  streamer(x:number,y:number,z:number,colour:number,s=1) {
    this.cone(iron,x,y,z,.092*s,4.84*s,.061*s,6);
    this.cone(gold,x,y+4.84*s,z,.19*s,.64*s,0,5,gilt);
    const at=(u:number,v:number):Point=>[x+u*5*s,y+(4.63-2.27*v-.28*sin(u*3.1))*s,z];
    for(let i=0;i<11;i++) {
      const a=i/11,b=(i+1)/11;
      for(const [low,high,c] of [[0,.09,gold],[.09,.91,i===1?gold:colour],[.91,1,gold]]) {
        this.face(c,[at(a,low),at(a,high),at(b,high),at(b,low)],
          [pennon+a,pennon+a,pennon+b,pennon+b],[0,.32,1]);
      }
    }
  }
  // Eight-pointed device repeated on the gates, glass and grave markers.
  sun(x:number,y:number,z:number,r:number,side=1,colour=cream) {
    const at=(i:number,d:number,offset=0):Point=>[x+r*d*cos(i*tau/16),y+r*d*sin(i*tau/16),z+offset*side];
    for(let i=0;i<16;i++) {
      const a=at(i,i%2?.34:i%4?.73:1);
      const b=at(i+1,i%2?(i+1)%4?.73:1:.34);
      this.face(i%2?gold:brass,[a,b,at(0,0,.24)],gilt,[0,.2,side]);
    }
    for(let i=0;i<4;i++) this.face(colour,[at(i*4,.24,.14),at((i+1)*4,.24,.14),at(0,0,.38)],lamp,[0,0,side]);
  }
  // Shallow bell-cast eaves and alternating copper and shingle courses.
  spire(x:number,y:number,z:number,r:number,h:number,c:number,n=8) {
    const profile=[0,.13,.34,.6,.87,1];
    const radius=(t:number)=>r*(.028+.972*(1-t)*(1-.69*t));
    for(let i=1;i<profile.length;i++) {
      const a=profile[i-1], b=profile[i], dy=h*(b-a);
      this.cone(i===1?brass:coal,x,y+a*h-.17,z,radius(a)+.11,.19,radius(a)+.12,n,gilt);
      this.cone(c,x,y+a*h,z,radius(a)+.12,dy,radius(b),n,tile);
    }
    this.cone(gold,x,y+h,z,.27,.87,0,6,gilt);
  }
  // Ridge along the long axis. Roof sections overlap to show a deep lip
  // from below and a continuous band of reflected sky from above.
  roof(x:number,y:number,z:number,w:number,d:number,h:number,c:number) {
    const dx=w*.5, dz=d*.5;
    for(const s of sides) {
      const point=(u:number,f:number):Point=>[x+dx*u,y+h*(1-f)*(1-.32*f),z+f*dz*s];
      for(const [a,b] of [[0,.54],[.54,1]]) {
        this.face(c,[point(s,a),point(s,b),point(-s,b),point(-s,a)],tile);
        for(const t of sides) this.beam(timber,point(t,a),point(t,b),.43,.48,grain);
        this.beam(b===1?timber:coal,point(-1,b),point(1,b),.38,b===1?.49:.1,grain);
      }
      this.beam(brass,point(-1,.993),point(1,.993),.45,.12,gilt);
      this.beam(timber,point(s*.8,0),[x+s*(dx+.74),y+h+.49,z],.41,.4,grain);
      this.cone(gold,x+s*(dx+.51),y+h+.39,z,.22,.63,0,5,gilt);
    }
    this.box(brass,x,y+h,z,w+.44,.34,.6,gilt);
  }
  // Thick jambs, lit panes, mullions and a projecting stone sill.
  window(x:number,y:number,z:number,side:number,w=1.5,h=2.2) {
    const glass=(c:number,dx:number,dy:number,dz:number,width:number,height:number,finish=0)=>
      this.box(c,x+dx,y+dy,z+side*dz,width,height,.16,finish);
    glass(coal,0,0,.02,w+.42,h+.42);
    glass(amber,0,0,.07,w,h,lamp);
    glass(cream,0,-.17*h,.083,w*.81,h*.57,lamp);
    glass(timber,0,0,.15,.13,h);
    glass(timber,0,.14*h,.16,w,.12);
    glass(pale,0,-h*.5-.16,.19,w+.62,.22);
    glass(timber,0,h*.5+.18,.22,w+.62,.25,grain);
    this.glow(0xff842a,[x,y,z+side*.4],1.64);
  }
  barrel(x:number,y:number,z:number,r=.74) {
    this.cone(oak,x,y,z,r*.85,r*1.25,r,10,planks);
    this.cone(oak,x,y+r*1.25,z,r,r*1.25,r*.86,10,planks);
    for(const h of [.11,.72,1.78]) {
      const d=r*(1.056-.12*Math.abs(h-1.25));
      this.cone(iron,x,y+h*r,z,d,.12*r,d,10);
    }
    // An open hoop leaves only one lid. A capped cylinder here would put
    // a second surface exactly on top of the planks.
    const at=(i:number,d:number,h:number):Point=>[x+r*d*cos(i*tau/10),y+h*r,z+r*d*sin(i*tau/10)];
    for(let i=0;i<10;i++) {
      this.face(iron,[at(i,.92,2.38),at(i,.92,2.54),at(i+1,.92,2.54),at(i+1,.92,2.38)]);
      this.face(iron,[at(i,.92,2.54),at(i,.82,2.54),at(i+1,.82,2.54),at(i+1,.92,2.54)]);
      this.face(iron,[at(i,.82,2.54),at(i,.82,2.49),at(i+1,.82,2.49),at(i+1,.82,2.54)]);
    }
  }
  // Side wall of a wheel or circular medallion. The axle runs along +Z.
  wheel(x:number,y:number,z:number,r:number,spokes:number,rim=brass) {
    const pt=(i:number,d:number):Point=>[x+d*r*cos(tau*i/spokes),y+d*r*sin(tau*i/spokes),z];
    for(let i=0;i<spokes;i++) {
      this.beam(rim,pt(i,1),pt(i+1,1),r*.129,r*.13,gilt);
      this.beam(iron,pt(i,.91),pt(i+1,.91),r*.139,r*.056);
      if(i%2===0) this.beam(oak,pt(i,.03),pt(i,.96),.11*r,.088*r,grain);
    }
    this.beam(brass,[x,y,z-r*.18],[x,y,z+r*.18],r*.36,r*.36,gilt);
    this.sun(x,y,z+r*.19,r*.27);
  }
}
