import { Kit, amber, brass, coal, cream, gold, iron, oak, pale, sides, slate, stone, tau, timber } from "./suncrest-architecture-kit";
import { flame, furnace, gilt, grain, lamp, masonry, pennon, planks, tile } from "./suncrest-architecture-light";
import type { Point } from "./scenery";

const {sin,cos}=Math;
const teal=0x218086, clay=0xa84330, moss=0x607544;

// A common joinery system ties the five trades together. The working face
// is +Z, with the ground floor always extending to the full collision hull.
function hall(b:Kit,id:string) {
  const forge=id==="forge", mill=id==="mill", stable=id==="stables";
  const skin=forge?slate:mill?oak:stable?0xffdda4:0xf9bd76;
  const roof=forge?0x414257:mill?moss:stable?teal:clay;
  const eave=forge?9:8;
  b.box(slate,0,-.35,0,26,3.8,18,masonry);
  b.box(skin,0,(eave+1.35)/2,0,25.86,eave-1.35,17.86,forge?masonry:mill?planks:0);
  b.box(forge?iron:timber,0,1.52,0,26.29,.34,18.3,grain);
  for(const s of sides) {
    const z=8.99*s;
    for(let i=-2;i<=2;i++) {
      const x=i*6.37;
      b.box(timber,x,eave*.5,z,.54,eave,.58,grain);
      b.box(stone,x,.66,z,.81,1.47,.76,masonry);
      b.box(brass,x,1.47,z,.75,.19,.74,gilt);
      for(const t of sides) if(Math.abs(x+2*t)<13) {
        b.beam(timber,[x,eave-2.37,z],[x+t*2,eave-.36,z],.41,.4,grain);
      }
    }
    b.box(timber,0,eave-.34,z,26.3,.57,.53,grain);
    if(s<0) {
      for(const x of [-9.55,-3.18,3.18,9.55]) b.window(x,4.62,z,s,2.1,2.8);
    }
    // Boarded gable, brace, and shuttered loft.
    const x=12.99*s;
    b.face(timber,[[x,eave,-9],[x,eave,9],[x,eave+4.8,0]],planks,[s,0,0]);
    b.box(timber,x,eave-.34,0,.52,.57,18.32,grain);
    b.box(timber,x,eave*.5,0,.54,eave,.53,grain);
    for(const dir of sides) {
      b.beam(timber,[x,1.44,.14*dir],[x,3.83,2.77*dir],.39,.42,grain);
      b.beam(timber,[x,eave-2.27,6.12*dir],[x,eave,8.85*dir],.39,.42,grain);
      b.box(coal,x,4.54,dir*4.5,.19,2.98,2.48);
      b.box(amber,x+s*.09,4.54,dir*4.5,.2,2.44,2.04,lamp);
      b.box(timber,x+s*.23,4.54,dir*4.5,.27,2.71,.16);
      b.box(timber,x+s*.23,4.54,dir*4.5,.27,.15,2.32);
    }
    b.box(coal,x,eave+1.23,0,.28,2.44,2.38);
    for(let k=-2;k<=2;k++) b.box(oak,x+s*.16,eave+1.23+k*.46,0,.22,.21,2.26,grain);
  }
  b.roof(0,eave-.12,0,28.32,20.36,5.67,roof);
}

function barnDoor(b:Kit,x:number,w:number,h:number) {
  b.box(coal,x,h*.5,9.16,w+.39,h+.27,.31);
  b.box(oak,x,h*.5,9.32,w,h-.22,.18,planks);
  for(const s of sides) {
    const u=x+s*(w*.5-.19);
    b.box(timber,u,h*.5,9.41,.29,h,.23,grain);
    b.beam(timber,[u,.22,9.44],[x,h-.28,9.44],.19,.28,grain);
    for(const y of [.68,h-.68]) {
      b.box(iron,x+w*s*.34,y,9.65,w*.34,.19,.12);
      b.box(brass,u,y,9.74,.22,.23,.09,gilt);
    }
    b.box(brass,x+.37*s,h*.44,9.67,.17,.48,.21,gilt);
  }
  b.box(timber,x,h*.5,9.44,.27,h,.23,grain);
}

function hay(b:Kit,x:number,y:number,z:number,r:number) {
  b.cone(0xe4b256,x,y,z,r,r*1.52,r*1.05,9,planks);
  b.cone(0xfdd076,x,y+r*1.52,z,r*1.17,r*.74,r*.1,9,planks);
  for(const f of [.28,1.25]) b.cone(timber,x,y+r*f,z,r*1.09,.12,r*1.09,9);
}

function stables(b:Kit,annex:Kit) {
  for(const x of [-9.5,-3.2,3.2,9.5]) {
    barnDoor(b,x,4.8,4.4);
    b.box(coal,x,5.2,9.07,4.81,1.42,.19);
    for(let i=-3;i<=3;i++) b.box(timber,x+.56*i,5.2,9.22,.14,1.42,.19);
    b.box(pale,x,4.54,9.45,5.21,.19,.74);
  }
  for(const s of sides) {
    b.lantern(s*6.36,6.35,9.58);
    b.chimney(s*9.67,7,-4,.79,7.88);
  }
  // Copper horseshoe above the two central stalls.
  const at=(i:number):Point=>[1.9*sin(i*.27),7.93-1.86*cos(i*.27),10.57];
  b.box(timber,0,7.96,10.22,5.4,4.8,.47,planks);
  for(let i=-9;i<9;i++) {
    b.beam(gold,at(i),at(i+1),.27,.49,gilt);
    if(i%2===0) {
      const [x,y,z]=at(i);
      b.box(iron,x,y,z+.16,.17,.17,.11);
    }
  }
  for(const s of sides) b.box(brass,1.24*s,9.41,10.62,.92,.36,.33,gilt);
  b.roof(0,10.42,8,7.3,6.53,3.06,teal);
  b.streamer(0,13.43,8,teal,.81);
  annex.box(oak,0,2.54,-1.23,12,7.37,9.52,planks);
  for(const x of [-5.64,0,5.64]) {
    annex.box(timber,x,3.31,5.57,.57,7.54,.63,grain);
    for(const s of sides) if(Math.abs(x+2*s)<6) {
      annex.beam(timber,[x,4.55,5.57],[x+2*s,6.2,5.57],.31,.33,grain);
    }
  }
  annex.box(timber,0,6.37,5.57,12,.91,.67,grain);
  annex.roof(0,6.37,0,13.44,13.8,3.54,teal);
  for(const x of [-4.26,-1.54,1.54,4.26]) hay(annex,x,-.15,4.72,1.25);
  for(const x of [-3,3]) hay(annex,x,2.12,4.52,1.19);
}

function farm(b:Kit,windmill:Kit) {
  barnDoor(b,0,4.73,5.42);
  for(const s of sides) {
    for(const x of [4.67,9.51]) b.window(x*s,4.21,9,1,2.13,2.8);
    b.lantern(s*2.99,4.6,9.8);
    b.beam(timber,[3.41*s,4.68,9],[3.41*s,5.98,10.9],.31,.27,grain);
    hay(b,11.67*s,0,9.21,.82);
    // Narrow wheat rows frame the doorway, below the rider's sight line.
    for(let i=0;i<38;i++) for(let j=0;j<4;j++) {
      const x=s*(4+i*.223+.14*sin(i*31+j*4));
      const z=10.27+j*.77+.16*cos(i*17+j*4);
      const h=1+.184*cos(i*6.7+j*3)+.19*sin(i*1.53);
      b.face(0xc38d32,[[x-.17,-.05,z],[x+.19,-.05,z],[x+.22,h,z]],0,[0,1,.2]);
      b.face(0x989333,[[x,-.05,z+.19],[x,-.07,z-.13],[x-.2,h*.84,z]],0,[0,.82,.4]);
      b.face(i%2?0xf9cb65:cream,[[x+.12,h-.31,z],[x+.24,h-.27,z],[x+.3,h+.16,z]],
        [pennon,pennon,pennon+.36],[0,.86,.27]);
    }
  }
  b.roof(0,5.91,8.8,8.22,5.15,1.55,clay);
  b.chimney(-7.12,7,-3.94,1.23,9.97);
  // Raised centre dormer with warm stained glass.
  b.box(pale,0,9.57,6.41,7.54,4.07,4.68);
  b.face(pale,[[-3.77,11.6,8.75],[3.77,11.6,8.75],[0,14.61,8.75]]);
  for(const x of [-3.61,3.61]) b.box(timber,x,9.83,8.77,.34,4.2,.27,grain);
  b.window(0,10,8.77,1,3.65,2.99);
  for(const side of sides) {
    b.face(clay,[[side*4.52,11.41,2.1],[0,15.1,2.1],[0,15.1,9.96],[side*4.52,11.41,9.96]],tile,[side*.67,.74,0]);
    b.beam(timber,[0,15.1,9.96],[4.52*side,11.41,9.96],.35,.47,grain);
  }
  b.sun(0,12.95,8.95,1.13);
  windmill.box(slate,0,1,0,12,3.82,12,masonry);
  windmill.cone(pale,0,2.91,0,6.22,12.1,3.27,10,masonry);
  for(let i=0;i<10;i++) {
    const a=i*tau/10;
    windmill.beam(timber,[6.06*cos(a),2.82,6.06*sin(a)],[3.26*cos(a),15,3.26*sin(a)],.36,.41,grain);
  }
  for(const [h,r] of [[3,6.37],[8.42,5.11],[14.12,3.83]]) windmill.cone(timber,0,h,0,r,.6,r-.09,10);
  windmill.spire(0,15,0,5.66,7.6,clay,10);
  windmill.streamer(0,22.58,0,clay,.93);
  windmill.beam(iron,[0,13.15,2],[0,13.15,7.1],1.29,1.28);
  const sails=new Kit();
  for(let i=0;i<4;i++) {
    const a=i*tau/4;
    const at=(r:number,u:number,z=0):Point=>[r*cos(a)-u*sin(a),r*sin(a)+u*cos(a),z];
    sails.beam(timber,at(0,0),at(10.44,0),.37,.4,grain);
    for(let j=0;j<7;j++) {
      const d=2.61+j*1.1, w=.77+d*.164;
      sails.face(j%2?0xf9dd9e:0xfff0cc,[at(d,0),at(d,w),at(d+1.08,w+.18),at(d+1.08,0)],0,[0,.15,1]);
      sails.beam(oak,at(d,0,.06),at(d,w+.09,.06),.14,.11,grain);
      sails.beam(clay,at(d,w,.06),at(d+1.13,w+.18,.06),.15,.15);
    }
    sails.beam(clay,at(10.29,0,.06),at(10.29,2.47,.06),.17,.23);
  }
  sails.wheel(0,0,.28,1.87,16);
  return sails;
}

function sawmill(b:Kit,yard:Kit) {
  b.box(coal,0,3.8,9.08,10.64,7.65,.21,planks);
  for(const s of sides) {
    b.window(s*9.53,4.71,9.13,1,3.81,2.48);
    b.lantern(s*6.32,4.7,9.84);
    b.box(timber,5.61*s,6.74,9.43,.62,14.23,.63,grain);
    b.beam(timber,[0,12.6,9.68],[s*5.61,7.66,9.68],.58,.51,grain);
  }
  b.roof(0,11.74,6.67,14.66,9.34,4.95,moss);
  b.beam(iron,[0,5.73,8.7],[0,5.73,10.39],1.43,1.43);
  b.streamer(0,16.53,6.67,moss);
  b.chimney(-10,6,-3.2,.93,10.71);
  // Tiered saw teeth and brass wheel share a spindle.
  const saw=new Kit();
  saw.wheel(0,0,0,3.67,24);
  for(let i=0;i<40;i++) {
    const at=(k:number,r:number):Point=>[cos(k*tau/40)*r,sin(k*tau/40)*r,-.15];
    saw.face(i%2?0xd4e5e9:0x9caabb,[at(i,3.62),at(i+1,3.62),at(i+1.08,4.55)],gilt,[0,.36,1]);
  }
  yard.box(iron,0,.14,0,12,.37,12);
  for(const x of [-5.68,5.68]) for(const z of [-4.18,4.18]) yard.box(timber,x,3.22,z,.63,7.35,.69,grain);
  yard.roof(0,6.81,0,13.27,14.5,2.45,moss);
  for(let j=0;j<4;j++) for(let i=0;i<7-j;i++) {
    const x=(i-3+j*.5)*1.44, y=1.13+j*1.27;
    yard.beam(timber,[x,y,-5.7],[x,y,5.45],1.17,1.17,grain);
    for(const s of sides) {
      const at=(i:number,r:number):Point=>[x+r*cos(tau*i/9),y+r*sin(tau*i/9),s*5.89];
      for(let k=0;k<9;k++) {
        yard.face(oak,[at(k,.74),at(k+1,.74),[x,y,s*5.89]],grain,[0,0,s]);
        yard.beam(cream,at(k,.55),at(k+1,.55),.08,.09);
      }
    }
  }
  return saw;
}

function foundry(b:Kit,annex:Kit) {
  for(const s of sides) {
    b.chimney(s*9.67,5,-2.26,2.34,s===1?21.34:17.5);
    b.window(s*9.53,5.11,9.14,1,3.78,1.94);
    b.torch(s*6.32,3.91,9.84,1.2);
    b.box(slate,s*6.32,1.73,9.14,1.73,3.46,1.88,masonry);
    b.barrel(s*11,0,9.35);
  }
  // Copper blast chamber with a double ring of dark stone voussoirs.
  b.cone(slate,0,4.76,5.29,4.52,9.18,3.07,10,masonry);
  b.cone(brass,0,13.74,5.29,3.49,1.16,2.69,10,gilt);
  b.chimney(0,14.9,5.29,2.83,7.98);
  b.box(coal,0,3.4,9.23,10,6.8,.41);
  b.box(amber,0,1.81,9.49,7.44,3.73,.27,furnace);
  for(let i=0;i<13;i++) {
    const at=(k:number,r:number,z:number):Point=>[r*cos(k*Math.PI/13),3.46+r*sin(k*Math.PI/13),z];
    b.face(0xff5115,[at(i,3.72,9.63),at(i+1,3.72,9.63),[0,3.46,9.63]],furnace,[0,0,1]);
    b.beam(i%2?stone:slate,at(i,4.17,10.13),at(i+1,4.17,10.13),1.09,1.1,masonry);
    b.beam(brass,at(i,3.64,10.69),at(i+1,3.64,10.69),.23,.26,gilt);
  }
  for(let i=-5;i<=5;i++) {
    b.cone(cream,i*.61,.21,9.95,.49,2.32+sin(i*3+.68),.03,5,flame);
    b.box(iron,i*.61,1.96,10.23,.22,3.85,.21);
  }
  for(const s of sides) b.box(stone,s*4.17,1.82,10.13,1.12,3.75,1.12,masonry);
  b.box(iron,0,.46,10.14,8.83,.88,1.06);
  b.glow(0xff5612,[0,2.91,11],6.9);
  b.box(iron,0,10.8,9.64,1.2,1.2,2.16);
  b.sun(0,10.78,10.82,2.67,1,amber);
  annex.box(slate,0,1.25,0,12,4.17,12,masonry);
  annex.box(iron,0,3.49,0,12.44,.47,12.44);
  for(const s of sides) for(const t of sides) {
    annex.box(timber,5.68*s,5.36,5.68*t,.63,5.98,.63,grain);
    annex.cone(brass,5.68*s,3.78,5.68*t,.73,.68,.59,6,gilt);
  }
  annex.roof(0,8.11,0,14.5,14.12,4.34,slate);
  annex.box(iron,0,4.27,2.44,3.51,1.12,2.29);
  annex.box(iron,0,5.44,2.44,2.33,1.4,1.78);
  annex.box(slate,0,6.1,2.44,5.47,.63,2.22);
  annex.face(slate,[[2.71,6.41,3.54],[5.01,6.41,3.54],[2.71,5.44,3.54]],gilt,[0,0,1]);
}

function mine(b:Kit,works:Kit) {
  b.box(slate,0,2.67,-.41,25.86,8.7,17.16,masonry);
  b.box(stone,0,6.93,-.41,26, .41,17.56);
  // Irregular outcrops and clustered amber crystal seams.
  for(let i=-5;i<=5;i++) {
    for(const z of [-5,1,5.13]) {
      const x=i*2.14;
      const h=16.1-4.1*Math.abs(i)/5+2.69*sin(i*2.13+z);
      b.cone(i%2?slate:stone,x,-1,z,3.92,h*.78,3.09,5,0,i);
      b.cone(i%2?slate:stone,x,h*.78-1,z,3.09,h*.22,.79,5,0,i);
    }
    if(Math.abs(i)<3) continue;
    for(let j=0;j<4;j++) {
      const x=i*2.34+.42*sin(j*4);
      const h=2.41+1.52*cos(i+j);
      b.cone(j%2?gold:brass,x,0,8.31+.25*j,.79,h,.35,5,gilt);
      b.cone(amber,x,h,8.31+.25*j,.35,1.17,0,5,lamp);
    }
  }
  for(const s of sides) {
    for(let i=0;i<5;i++) {
      const z=(i-2)*3.95;
      b.box(timber,s*12.93,3.79,z,.68,8.36,.74,grain);
      b.box(iron,s*12.93,5.97,z,.81,.44,.84);
      if(i<4) b.beam(oak,[s*13.09,.61,z],[s*13.09,6.46,z+3.95],.27,.53,grain);
    }
    b.box(timber,s*12.9,6.6,0,.57,.53,17.82,grain);
    b.box(oak,s*9.36,5.72,8.66,6.31,.59,.79,grain);
    for(const x of [6.57,9.75,12.36]) {
      b.box(timber,x*s,3.08,8.59,.66,6.75,.71,grain);
      b.box(iron,x*s,5.52,8.59,.74,.43,.98);
    }
  }
  b.box(coal,0,3.78,9.04,11.2,7.56,.38);
  for(const s of sides) {
    b.box(timber,5.11*s,4.23,9.45,1.17,8.46,1.19,grain);
    for(const y of [1.73,5.73,7.43]) b.box(iron,5.11*s,y,9.45,1.36,.41,1.37);
    b.beam(oak,[s*5,4.9,9.6],[s*2.06,7.6,9.6],.79,.81,grain);
    b.lantern(5.12*s,4.14,10.5);
    b.box(slate,1.16*s,.07,11.44,.17,.12,4.57,gilt);
  }
  for(let i=0;i<6;i++) b.box(timber,0,.032,9.77+i*.74,3.51,.067,.37,grain);
  b.box(oak,0,8.05,9.45,12.93,1.04,1.23,grain);
  for(let i=-5;i<=5;i++) b.box(iron,i*.81,3.64,9.32,.19,7.28,.19);
  for(let i=1;i<4;i++) b.box(timber,0,1.74*i,9.41,9.62,.28,.28,grain);
  for(const s of sides) {
    b.beam(oak,[-2.25*s,6.83,10.23],[1.76*s,10.29,10.23],.29,.29,grain);
    b.beam(brass,[.97*s,11.13,10.23],[2.53*s,9.54,10.23],.44,.54,gilt);
  }
  // Headframe and winding gear silhouetted against the high quarry wall.
  for(const s of sides) {
    for(const t of sides) {
      b.beam(timber,[s*6,10,2+t*5],[s*2.85,23.9,2+t*2.74],.81,.81,grain);
      b.beam(oak,[s*4.9,13,2+t*4.5],[-s*3,21,2+t*3],.47,.51,grain);
    }
  }
  for(const y of [13,20.83,24.11]) b.box(timber,0,y,2,12.38-(y-13)*.38,.67,11.44-(y-13)*.36,grain);
  b.wheel(0,20.74,6.46,3.57,16);
  b.roof(0,24.32,2,10.8,11.84,3.14,teal);
  b.streamer(0,27.47,2,teal,.97);
  works.box(slate,0,.47,0,12,1.66,12,masonry);
  works.box(oak,0,4.07,0,11.92,5.77,11.92,planks);
  for(const s of sides) for(const t of sides) works.box(timber,5.8*s,3.68,5.8*t,.49,7.26,.62,grain);
  works.window(0,4.11,6,1,4.2,1.88);
  works.roof(0,6.94,0,14.5,14.12,4.34,teal);
  works.wheel(-3.47,1.51,6.21,1.54,16);
  works.barrel(4.19,0,6.17,.96);
}

export function workshop(id:string) {
  const main=new Kit(), annex=new Kit();
  if(id!=="mine") hall(main,id);
  const moving: {kit:Kit;center:Point;speed:number;annex:boolean}[]=[];
  switch(id) {
    case "stables": stables(main,annex); break;
    case "farm": moving.push({kit:farm(main,annex),center:[0,13.15,7.12],speed:-.32,annex:true}); break;
    case "mill": moving.push({kit:sawmill(main,annex),center:[0,5.73,10.42],speed:1.04,annex:false}); break;
    case "forge": foundry(main,annex); break;
    case "mine": mine(main,annex); break;
  }
  return {main,annex,moving};
}
