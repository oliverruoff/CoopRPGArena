import { Kit, brass, coal, gold, iron, pale, sides, slate, stone, tau, timber } from "./suncrest-architecture-kit";
import { gilt, grain, lamp, masonry } from "./suncrest-architecture-light";
import type { Point } from "./scenery";

const {sin,cos}=Math;

// Ground relief stays below the targeting rings. Two interlocking rays per
// point give the paving its folded-metal highlight from either approach.
function courtyard(b:Kit,cloth:number) {
  b.box(stone,0,-.171,-19,11.43,.35,37.7,masonry);
  for(const s of sides) {
    b.box(slate,s*5.49,0,-19,.74,.012,37.7);
    b.box(brass,s*5.32,0,-19,.104,.016,37.7,gilt);
    for(let i=0;i<21;i++) b.box(pale,s*5.58,0,-1.23-i*1.78,.19,.016,1.21);
    for(let i=0;i<6;i++) {
      const z=5+i*5.61;
      b.box(slate,s*19.56,-.11,-z,1.32,.26,5.48,masonry);
      b.box(pale,s*19.56,.024,-z,1.39,.026,.29);
    }
  }
  // Use one annulus per material, with no overlapping coplanar faces.
  const at=(i:number,r:number):Point=>[r*cos(i*tau/64),.011,r*sin(i*tau/64)-20];
  const rings=[[8.64,slate],[8.25,brass],[8.08,pale],[7.38,brass],[7.22,cloth],[6.68,slate],[6.53,stone]];
  for(let j=0;j<rings.length;j++) {
    const [r,c]=rings[j], inner=rings[j+1]?.[0];
    for(let i=0;i<64;i++) {
      const face=inner ? [at(i,r),at(i+1,r),at(i+1,inner),at(i,inner)] : [at(i,r),at(i+1,r),at(i,0)];
      b.face(c,face,c===stone?masonry:c===brass?gilt:0,[0,1,0]);
    }
  }
  for(let i=0;i<16;i++) {
    const tip=i%2?4.44:6.16;
    for(const s of sides) b.face(s>0?brass:pale,[at(i*4,tip),at(i*4+s*2,2.08),at(0,0)]
      .map(([x,,z]):Point=>[x,.015,z]),gilt,[0,1,0]);
  }
}

// The home keeps share collision geometry. The northern watch has tall
// blue conical roofs, the southern one open battlements and copper crowns.
export function keep(blue:boolean) {
  const b=new Kit(), bars=new Kit();
  const silk=blue?0x275ddd:0xce2939, gem=blue?0x66eeff:0xff713b;
  const block=blue?0x968e89:0x80564c, cap=blue?0x334876:0x6a2d39;
  courtyard(b,silk);
  function turret(x:number,z:number,r:number,h:number,portal:boolean) {
    const n=8, turn=Math.PI/n;
    const drum=(c:number,y:number,d:number,dy:number,top=d,finish=0)=>
      b.cone(c,x,y,z,d,dy,top,n,finish,turn);
    drum(slate,-4,r+.16,5.3,r,masonry);
    drum(block,1.3,r,h-1.3,r-.41,masonry);
    drum(pale,1.29,r+.18,.36,r+.18);
    drum(slate,h-5,r+.02,.47);
    drum(brass,h-4.9,r+.05,.14,r+.05,gilt);
    drum(slate,h-1.67,r,.74,r+.58);
    drum(pale,h-.97,r+.61,.3);
    drum(stone,h-.67,r+.46,.67,r+.49,masonry);
    for(let i=0;i<n;i++) {
      const a=i*tau/n;
      const at=(d:number,y:number,u=0):Point=>[x+d*cos(a)-u*sin(a),y,z+d*sin(a)+u*cos(a)];
      const edge=(r-.32)*cos(turn);
      b.beam(coal,at(edge,h-4.4),at(edge,h-2.03),.93,.44);
      b.beam(gem,at(edge+.22,h-4.16),at(edge+.22,h-2.58),.31,.27,lamp);
      for(const sign of sides) {
        b.beam(brass,at(edge+.22,h-2.56,sign*.38),at(edge+.23,h-2.13),.17,.23,gilt);
        b.beam(slate,at(edge-.02,1.63,sign*1.17),at(edge-.16,h-1.27,sign*1.17),.37,.64,masonry);
      }
      if(!blue || !portal) {
        const [u,,v]=at(r-.1,h);
        b.cone(block,u,h,v,1.04,1.41,.84,4,masonry,a+turn*2);
        b.cone(pale,u,h+1.41,v,.97,.26,.97,4,0,a+turn*2);
        if(!blue) b.cone(brass,u,h+1.67,v,.57,1.65,0,4,gilt,a+turn*2);
      }
    }
    if(blue || !portal) {
      const roofH=portal?10:7;
      b.spire(x,h,z,r+(portal?1.19:-.47),roofH,cap);
      b.streamer(x,h+roofH,z,silk,1.12);
    } else {
      b.cone(iron,x,h,z,2.4,1.32,1.84,8);
      b.torch(x,h+1.42,z,2.88);
      b.streamer(x-1.81,h+1.16,z-1.9,silk,1.64);
    }
  }
  function hangingBanner(x:number,z:number,y:number,face:number,w:number,h:number) {
    b.box(brass,x,y,z,w+.96,.19,.3,gilt);
    const at=(u:number,v:number):Point=>[x+u*w,y-v*h,z+face*(.09+.13*cos(u*tau*2))];
    for(let i=0;i<12;i++){
      const l=i/12-.5, r=(i+1)/12-.5;
      const tail=(u:number)=>1-.51*Math.abs(u);
      b.face(i===0||i===11?gold:silk,[at(l,0),at(r,0),at(r,tail(r)),at(l,tail(l))],0,[0,.36,face]);
      b.face(brass,[at(l,tail(l)),at(r,tail(r)),at(r,tail(r)+.042),at(l,tail(l)+.042)],gilt,[0,.34,face]);
    }
    b.sun(x,y-.44*h,z+.24*face,w*.38,face,gem);
  }
  for(const s of sides) {
    // Inside faces at x = ±20 and z = -38; do not obstruct the spawn rows.
    b.box(block,22*s,3,-19,4,14,42,masonry);
    b.box(slate,22*s,9.58,-19,4.52,.62,42);
    b.box(pale,22*s,10,-19,4.66,.35,42);
    b.box(block,s*16,3.5,0,16,15,5,masonry);
    b.box(pale,s*16,11,0,16.3,.57,5.48);
    for(let i=0;i<12;i++) b.box(block,22*s,10.75,-.5-i*3.3,4,1.48,1.96,masonry);
    for(const z of [-10.8,-19,-27.2]) {
      b.box(slate,s*22,4,z,5.08,11.1,1.36,masonry);
      b.box(brass,s*22,8.82,z,5.18,.23,1.48,gilt);
      b.box(iron,s*18.72,3.42,z,2.34,.32,.49);
      b.torch(s*17.64,4,z,1.03);
    }
    turret(21*s,-37,5.13,16,false);
    turret(21*s,0,5.13,16,false);
    turret(12*s,0,4.12,17,true);
    for(const face of sides) {
      hangingBanner(12*s,4.27*face,12,face,4.4,7.86);
      b.box(iron,8.86*s,3.76,3.12*face,1.11,.42,2.48);
      b.torch(8.86*s,4.35,4.29*face,1.1);
    }
  }
  b.box(block,0,4,-40,48,16,4,masonry);
  b.box(pale,0,12,-40,48,.46,4.57);
  for(let i=-5;i<=5;i++) b.box(block,i*3.3,12.81,-40,1.91,1.6,4,masonry);
  for(const x of [-11,0,11]) hangingBanner(x,-37.72,11,1,4.76,8.62);
  // The barrel vault, keystone and sun crest frame the road. Independent
  // portcullis geometry rises into the vault as the preparation timer ends.
  b.box(block,0,13.3,0,19,3.76,5,masonry);
  b.box(pale,0,15.2,0,19.5,.4,5.4);
  for(let i=-2;i<=2;i++) b.box(block,i*3.27,16.09,0,1.94,1.42,5,masonry);
  for(const s of sides) {
    const at=(t:number,d:number,z:number):Point=>[s*(8+d)*cos(t),6+(5.55+d)*sin(t),z];
    for(let i=0;i<7;i++) {
      const a=i*tau/28, e=(i+1)*tau/28;
      b.beam(i%2?pale:stone,at(a,.4,0),at(e,.4,0),5.58,1.13,masonry);
      for(const face of sides) {
        b.face(block,[at(a,.58,face*2.5),at(e,.58,face*2.5),
          [s*8.58*cos(e),13.1,face*2.5],[s*8.58*cos(a),13.1,face*2.5]],masonry,[0,0,face]);
        b.beam(brass,at(a,.04,face*2.83),at(e,.04,face*2.83),.19,.18,gilt);
      }
    }
    b.sun(0,13.83,2.98*s,2.17,s,gem);
    b.box(pale,s*8.1,6,0,.81,.41,5.89);
    for(let i=1;i<=9;i++) {
      const x=s*i*.84;
      bars.box(iron,x,6.53,0,.25,11.88,.34);
      bars.cone(brass,x,-.16,0,0,1.03,.29,5,gilt);
      for(const y of [2,5.25,8.5]) bars.box(brass,x,y,0,.35,.36,.61,gilt);
    }
  }
  bars.box(iron,0,6.53,0,.28,13,.44);
  for(const y of [2,5.25,8.5,11.75]) bars.box(iron,0,y,0,16,.22,.46);
  for(const s of sides) {
    bars.sun(0,5.25,.42*s,2.8,s,gem);
    for(let i=0;i<32;i++) {
      const at=(a:number):Point=>[3.08*cos(a),5.25+3.08*sin(a),s*.38];
      bars.beam(gold,at(i*tau/32),at((i+1)*tau/32),.15,.16,gilt);
    }
  }
  return {keep:b,bars};
}

export function bridge(width:number,length:number) {
  const b=new Kit(), edge=width/2, half=length/2;
  const panels=Math.round(length/.74), step=length/panels;
  for(let i=0;i<panels;i++) {
    const z=step*(i+.5)-half;
    b.box([0x996543,0xa96e46,0x89543a,0xac774a][i%4],0,-.209,z,width+.15,.426,step-.021,grain);
    for(const s of sides) b.cone(iron,(edge-.86)*s,.004,z,.088,.045,.09,6);
  }
  for(const s of sides) {
    const x=edge*s;
    b.box(timber,x,-.54,0,.83,1.21,length,grain);
    b.box(brass,x,-.07,0,.95,.18,length,gilt);
    for(let i=-2;i<=2;i++) {
      const z=half*.46*i;
      b.cone(slate,x,-11,z,1.68,9.26,1.42,8,masonry);
      b.cone(stone,x,-1.82,z,1.48,1.39,1.73,8,masonry);
      b.cone(brass,x,-.67,z,1.76,.18,1.8,8,gilt);
      b.cone(stone,x,-.23,z,.86,1.43,.68,8,masonry);
      b.cone(slate,x,1.2,z,.86,.27,.87,8);
      if(i%2===0) {
        b.cone(iron,x,1.46,z,.42,1.09,.21);
        b.torch(x,2.72,z,.92);
      } else b.cone(brass,x,1.46,z,.47,.86,0,6,gilt);
      for(const dir of sides) {
        if(i*dir===2) continue;
        b.beam(timber,[x,-4.24,z],[x,-.69,z+dir*6.51],.59,.66,grain);
        b.beam(brass,[x,-3.39,z],[x,-.62,z+dir*5.7],.13,.14,gilt);
        const chain=(u:number):Point=>[x,1.01-.55*sin(u*Math.PI),z+dir*u*half*.46];
        for(let j=0;j<5;j++) b.beam(iron,chain(j/10),chain((j+1)/10),.12,.12);
      }
    }
  }
  return b;
}

export function shrine() {
  const b=new Kit();
  b.cone(slate,0,-.62,0,3.52,.624,3.4,16,masonry);
  b.cone(brass,0,.004,0,3.3,.003,3.3,16,gilt);
  b.cone(stone,0,.007,0,3.12,.004,3.12,16,masonry);
  for(let i=0;i<16;i++) {
    const point=(k:number,r:number):Point=>[cos(k*tau/16)*r,.015,sin(k*tau/16)*r];
    b.face(gold,[point(i,2.75),point(i+1,2.75),point(i+.5,i%2?1.76:.86)],gilt,[0,1,0]);
  }
  for(const s of sides) {
    const x=s*2.84,z=-2.36;
    b.cone(slate,x,-1,z,.69,1.66,.54,6,masonry);
    b.cone(pale,x,.66,z,.43,2.4,.32,6);
    b.cone(brass,x,3.06,z,.64,.36,.37,6,gilt);
    b.cone(0x9cfcee,x,3.42,z,.27,.88,0,5,lamp);
    b.glow(0x38f8ef,[x,3.72,z],1.66);
    for(let i=0;i<7;i++) b.glow(0x9cfcee,[x+.62*sin(i*2.1),3.7,z+.5*cos(i)],.073);
    const arc=(t:number):Point=>[x*(1-t*t),3+2.35*t,z];
    for(let i=0;i<8;i++) b.beam(i%2?stone:pale,arc(i/8),arc((i+1)/8),.64,.42);
    b.sun(0,5.22,z+.39*s,1.35,s,0x9cfcee);
  }
  return b;
}
