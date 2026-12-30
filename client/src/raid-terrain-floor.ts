import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";

export type RaidObstacle = { id: string; type: string; radius?: number; x: number; z: number };
export type Vault = {
  stone: number; slab: number; metal: number; jewel: number; light: number; haze: number;
};

// The hound caves share red ochre beds. In the central galleries, shards of
// sulphur and glass give way to the fresh flows of the winding spiral.
export const vaults: Vault[] = [
  {stone: 0x382526, slab: 0x483336, metal: 0xc37d40, jewel: 0xff6d21, light: 0xffcd60, haze: 0x932811},
  {stone: 0x422321, slab: 0x58372d, metal: 0xc18452, jewel: 0xff4b12, light: 0xffcd76, haze: 0x9b2914},
  {stone: 0x341e2c, slab: 0x473244, metal: 0xb87944, jewel: 0xfc5686, light: 0xffa653, haze: 0x75212c},
  {stone: 0x312c26, slab: 0x433e37, metal: 0xb36d32, jewel: 0xa9d865, light: 0xffc25a, haze: 0x7d3619},
  {stone: 0x412620, slab: 0x51362b, metal: 0xd4814d, jewel: 0xff7312, light: 0xffdb45, haze: 0xab350f},
  {stone: 0x302735, slab: 0x3e3742, metal: 0xba8151, jewel: 0xb278ff, light: 0xffba70, haze: 0x81321a},
  {stone: 0x3a2123, slab: 0x453132, metal: 0xeeaf56, jewel: 0xff4623, light: 0xffe691, haze: 0x831b14},
  {stone: 0x322426, slab: 0x473431, metal: 0xb96c42, jewel: 0xff5010, light: 0xffad31, haze: 0x932813},
  {stone: 0x35222a, slab: 0x4a3131, metal: 0xd28741, jewel: 0xff6922, light: 0xffcb70, haze: 0x80201c},
  {stone: 0x2a181f, slab: 0x3a2830, metal: 0xeb9d44, jewel: 0xff4408, light: 0xffc535, haze: 0xb82d08},
];

export function randomStream(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

export const rgb = (colour: number, strength = 1) =>
  `rgb(${Math.round((colour >> 16) * strength)},${Math.round(((colour >> 8) & 255) * strength)},${Math.round((colour & 255) * strength)})`;

const { cos, sin, PI } = Math;
const tau = PI * 2;

// Ash beds and polygonal fractures are baked once. The alpha channel records
// the heat in the fissures, which the lava shader brings to life every frame.
type XZ = [number, number];

// The same paths feed the baked crust, its broken edges and the drifting sparks.
// The spiral is centred on the Firelord's fixed spawn, five metres north.
export function magmaPaths(room: number) {
  const paths: XZ[][]=[];
  const turns = (fn:(t:number)=>XZ) =>
    paths.push(Array.from({length:97},(_,i)=>fn(i/96)));
  if(room===10){
    turns(t=>{
      const a=tau*(1.64*t-.14), r=6.9+15.3*t+.57*sin(7*a)+.28*sin(17*a);
      return [cos(a)*r,5+sin(a)*r];
    });
  }else if(room===4){
    for(let i=0;i<5;i++){
      const a=tau*(.29+i/5);
      turns(t=>{
        const r=7.6+t*22,b=a-.53*t+.085*sin(t*8);
        return [r*cos(b),r*sin(b)];
      });
    }
  }else{
    for(const side of [-1,1]){
      turns(t=>{
        const z=56*t-28;
        const bend=1.39*sin(z*.49+room)+1.2*sin(z*.21);
        switch(room){
          case 1: case 2: return [side*(9.6+3.1*cos(z*.24)) + bend, z];
          case 3: return [side*(12+4.5*sin(z*.12))+bend,z];
          case 5: case 6: return [side*(16-t*10)+bend,z];
          case 7: case 8: return [z,side*(15+6*sin(z*.15+room))+bend];
          default: return [side*(8+.61*bend+Math.abs(z)*.24),z];
        }
      });
    }
  }
  return paths;
}

function basaltCells(room: number, paint: (center: XZ, polygon: XZ[]) => void) {
  const rand = randomStream(773040+room);
  const step = room===9 ? 2.45 : room===4 ? 3.75 : 3.08;
  const cols = 30, rows = 36;
  const seeds: XZ[] = Array.from({length:cols*rows}, (_,i) => [
    (i%cols-cols/2+.92*rand())*step, (Math.floor(i/cols)-rows/2+.92*rand())*step*.84,
  ]);
  // Each rock ends halfway to the neighbouring seed. The two sides of each
  // seam then meet precisely, even when the cells differ greatly in size.
  for(let i=0;i<seeds.length;i++){
    const [x,z]=seeds[i];
    if(Math.hypot(x,z)>32) continue;
    let poly:XZ[]=[[x-5,z-5],[x+5,z-5],[x+5,z+5],[x-5,z+5]];
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++){
      if(!j&&!k) continue;
      const [u,v]=seeds[i+j*cols+k];
      const a=u-x, b=v-z;
      const d=(u*u+v*v-x*x-z*z)*.5;
      const next:XZ[]=[];
      for(let f=0;f<poly.length;f++){
        const [p,q]=poly[f], [r,s]=poly[(f+1)%poly.length];
        const from=p*a+q*b-d, to=r*a+s*b-d;
        if(from<=0) next.push([p,q]);
        if((from>0)!==(to>0)) {
          const t=from/(from-to);
          next.push([p+(r-p)*t,q+(s-q)*t]);
        }
      }
      poly=next;
    }
    paint([x,z],poly);
  }
}

export function paveVault(scene: Scene, low: boolean, room: number, objects: RaidObstacle[]) {
  const size=low?1024:2048;
  const map=new DynamicTexture("raid-flagstones",size,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  map.hasAlpha=true;
  map.wrapU=map.wrapV=Texture.CLAMP_ADDRESSMODE;
  const c=map.getContext() as CanvasRenderingContext2D;
  c.setTransform(size/56,0,0,size/56,size/2,size/2);
  c.lineJoin="round";
  c.lineCap="round";
  const skin=vaults[room-1], rand=randomStream(39301+room);
  const soot="#18151a", deep="#0d0a11";
  const metal=rgb(skin.metal,.51), glint=rgb(skin.metal,.79);
  const faults=magmaPaths(room);
  function line(color:string,width:number,...v:number[]) {
    c.beginPath(); c.moveTo(v[0],v[1]);
    for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
    c.lineWidth=width; c.strokeStyle=color; c.stroke();
  }
  function fill(color:string, ...points:XZ[]) {
    c.fillStyle=color;
    c.beginPath();
    for(const [x,z] of points)c.lineTo(x,z);
    c.closePath(); c.fill();
  }
  function shade(x:number,z:number,r:number,color:string) {
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+"00");
    c.fillStyle=g; c.fillRect(x-r,z-r,r*2,r*2);
  }
  function heat(x:number,z:number) {
    // Rivers run from the entrance through the cavern. Cooler stepping stones
    // down the middle keep the main line of sight free of strong highlights.
    let d=64;
    for(const path of faults) for(const [u,v] of path) d=Math.min(d,(x-u)**2+(z-v)**2);
    const bank=Math.sqrt(d);
    return Math.max(0,1.18-bank*.43, (Math.hypot(x,z)-20)*.134);
  }
  c.fillStyle=deep;
  c.fillRect(-28,-28,56,56);
  const seams:{a:XZ;b:XZ;heat:number}[]=[];
  basaltCells(room,([x,z],poly)=>{
    const tint=.76+.46*rand();
    const shrink=([u,v]:XZ,ratio:number):XZ=>[x+(u-x)*ratio,z+(v-z)*ratio];
    const rim=poly.map(p=>shrink(p,.946+rand()*.045));
    const inner=rim.map(p=>shrink(p,.64+.35*rand()));
    fill(rgb(skin.slab,tint),...inner);
    for(let i=0;i<poly.length;i++) {
      const j=(i+1)%poly.length;
      const [u,v]=poly[i], [r,s]=poly[j];
      const h=heat((u+r)/2,(v+s)/2);
      const light=(v-s)*.4+(r-u)*.55;
      const edge=light>0 ? 1.07+.24*rand() : .44+.32*rand();
      fill(rgb(skin.slab,tint*edge),rim[i],rim[j],inner[j],inner[i]);
      line(light>0 ? "#f8b67942" : "#16142099",.043,...inner[i],...inner[j]);
      if(h>.06 && s>v) seams.push({a:poly[i],b:poly[j],heat:h});
    }
    if(rand()<.65){
      const [u,v]=inner[0], [r,s]=inner[1];
      line("#17121bbd",.038,u,v,u*.65+x*.35,v*.65+z*.35,
        u*.62+x*.38+.15,v*.62+z*.38,r*.36+x*.64,s*.36+z*.64);
    }
  });

  // A scalloped dust bed softens the slabs underfoot. In the first two
  // caves, claw furrows break the trail from the threshold to the lair.
  for(let i=0;i<120;i++) {
    const z=rand()*56-28, x=sin(z*.254)+rand()*8-4;
    shade(x,z,1.76+rand()*2.9,i%3 ? "#97432823" : "#1d121435");
  }
  if(room<=2) for(let i=0;i<(room===1 ? 4 : 12);i++){
    c.save();
    c.translate((i%2 ? -1 : 1)*(1.7+rand()*5.9),rand()*42-21);
    c.rotate(rand()*1.34-.72);
    shade(0,0,1.77,"#1e0f15ae");
    for(let claw=-1;claw<=1;claw++){
      const x=claw*.28,tip=rand()*.91+1;
      fill("#100a12bb",[x-.14,-.94],[x+.09,-.45],[x+.06,.74],[x-.16,tip],[x-.11,.47]);
      line("#ce815368",.036,x-.155,-.94,x-.11,.47,x-.17,tip);
    }
    c.restore();
  }

  // Worn runes in the summoning galleries. The darker engravings are static
  // and do not compete with the coloured, animated ground warnings.
  function sigil(x:number,z:number,r:number) {
    c.save(); c.translate(x,z); c.scale(r,r);
    c.globalAlpha=.68;
    function cut(...v:number[]) {line("#130f18c0",.116,...v);line(metal,.048,...v);}
    if(room===7) {
      for(const s of [-1,1]){
        cut(0,-.96,s*.34,.02,s*.69,.21,s*.93,.81,s*.57,.39,s*.23,.31,0,-.96);
        cut(0,.11,s*.15,.54,0,.98);
      }
    }else if(room===1 || room===9) {
      cut(-.49,-.19,0,.99,.49,-.19,0,-.87,-.49,-.19);
      cut(-.21,-.08,0,.42,.21,-.08,0,-.42,-.21,-.08);
      for(const s of [-1,1]) {
        cut(s*.78,.41,s*.61,-.39,s*.18,-.89);
        cut(s*.52,.31,s*.78,.74,s*.81,.49);
      }
    }else{
      const n=room===3 ? 3 : 6;
      for(let i=0;i<n;i++){
        cut(.13,.01,.51,-.22,.95,.03,.38,.28,.18,.52);
        cut(.74,.37,.31,.52,.21,.76);
        c.rotate(tau/n);
      }
    }
    c.restore();
  }
  if([1,3,6,7,9].includes(room)){
    sigil(0,-16,1.55);
    if(room!==9) sigil(0,0,2.88);
    else {
      for(const side of [-1,1]) for(let i=0;i<8;i++) sigil(side*5.3,-17+5*i,.93);
      // The charred centre marks Executus' Teleport destination. The server
      // telegraph alone highlights the 4.5 m danger radius during a cast.
      shade(0,0,5.5,"#190e15df");
      c.save();
      for(let i=0;i<18;i++){
        c.rotate(tau/18);
        const r=2.28+rand()*.28;
        fill("#100814b8",[r,-.39],[r,.41],[3.1,.54],[3.1,-.54]);
        line(metal,.066,r+.02,-.41,r+.02,.41);
        line(glint,.039,3.01,-.36,3.01,.36);
        if(i%3===0) line(metal,.094,r,.01,r+.3,.17,r+.48,0,r+.3,-.17,r,.01);
      }
      c.restore();
      sigil(0,0,1.81);
      shade(0,0,2.13,"#ee430895");
    }
  }

  function rivet(x:number,z:number) {
    shade(x,z,.2,"#02000bd0");
    fill(metal,[x-.09,z+.04],[x,z+.1],[x+.09,z+.03],[x+.05,z-.08],[x-.06,z-.08]);
    line(glint,.032,x-.08,z+.04,x,z+.09,x+.07,z+.036);
  }

  // The emissive seams branch along existing slab edges and taper off into
  // hairline cracks. They remain flush with the ground at all times.
  for(const {a:[x,z],b:[u,v],heat:h} of seams){
    const len=Math.hypot(x-u,z-v);
    if(len<.38 || rand()<.12)continue;
    const path=[x,z];
    const width=(.031+.25*h*h)*(.44+rand()*.74);
    for(let i=1;i<6;i++) {
      const t=i/6, shift=(rand()-.5)*width;
      path.push(x+t*(u-x)+shift,z+t*(v-z)-shift);
    }
    path.push(u,v);
    line("#1c0c14e0",width+.13,...path);
    line("#922815d9",width+.04,...path);
    c.save();
    c.globalCompositeOperation="destination-out";
    c.globalAlpha=Math.min(1,.24+h*.94);
    line(deep,width,...path);
    c.restore();
  }
  c.save();
  c.globalCompositeOperation="source-atop";
  for(const {a:[x,z],heat:h} of seams){
    if(h>.21){
      c.globalAlpha=h*.78;
      shade(x,z,1.15+h*1.5,"#fa380844");
    }
  }
  c.restore();
  // During the last descent, the narrow veins open up into an entire
  // meandering channel. The broken banks stay inside the flat walkable plane.
  if(room===10){
    const path=faults[0];
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i], [u,v]=path[i-1];
      const width=.53+rand()*.47+i*.014;
      shade(x,z,width+1.6,"#fa380822");
      c.save();
      c.globalCompositeOperation="destination-out";
      c.globalAlpha=.35;
      line(deep,width,u,v,x,z);
      line(deep,width*.46,x,z,u,v);
      c.restore();
    }
  }

  // Broken chain links, ribs and splinters lie in the ash, never as geometry
  // standing between players and the telegraphs above the floor.
  function chain(x:number,z:number,angle:number,n:number){
    c.save(); c.translate(x,z); c.rotate(angle);
    shade(0,0,.62,"#07070ae0");
    fill(soot,[-.28,-.35],[-.21,.13],[.28,.19],[.32,-.28]);
    rivet(0,-.17);
    for(let i=0;i<n;i++) {
      const w=i%2?.044:.16;
      c.beginPath(); c.ellipse(0,0,w,.29,0,0,tau);
      for(const [style,width] of [[deep,.173],[metal,.089]] as const) {
        c.strokeStyle=style; c.lineWidth=width; c.stroke();
      }
      line(glint,.024,-w,-.09,-w,.09);
      c.translate(0,.46); c.rotate((rand()-.46)*.51);
    }
    c.restore();
  }
  function ribs(x:number,z:number,angle:number) {
    c.save(); c.translate(x,z); c.rotate(angle);
    const scale=.62+rand()*.58;
    c.scale(scale,scale);
    shade(0,.6,1.43,"#20141acf");
    const ivory=rgb(0xb79267,.61+rand()*.32);
    for(let j=0;j<7;j++){
      const v=j*.19, w=(.55-.046*j)*(.91+rand()*.36);
      if(rand()<.15)continue;
      const path=[0,v,-.31*w,v-.03,-w,v+.09,-w*1.34,v+.24,-w*1.26,v+.35];
      line(soot,.138,...path);
      line(ivory,.067,...path);
      line("#dcc3999b",.021,...path);
      line("#725442",.15,-.04,v,.064,v+.054);
    }
    line("#b38652",.069,.016,-.14,0,1.22);
    line(soot,.18,.43,.68,.85,-.06);
    line(ivory,.107,.43,.68,.85,-.06);
    c.restore();
  }
  for(let i=0;i<(room<=2?17:room===10?0:4);i++){
    const a=rand()*tau, r=8+rand()*15;
    if(Math.abs(r*cos(a))<4)continue;
    ribs(r*cos(a),r*sin(a),rand()*tau);
  }
  if(room===1 || room===8 || room===9) for(const side of [-1,1]){
    chain(side*4.32,-22.6+rand()*1.7,side*(rand()*.52-.06),side===1?10:7);
    chain(side*3.93,12.85+rand()*1.3,-side*.29,8);
    if (side===1) ribs(side*4.6,-14,side*.47);
  }
  for(let i=0;i<objects.length;i++){
    const {x,z,radius=1.2}=objects[i];
    const a=.74+i*2.4;
    if(room===8 || room===9) chain(x+.6*cos(a),z+.6*sin(a),a,11);
    shade(x+radius*.42,z+radius*.52,radius*2.34,"#070311fb");
    shade(x,z,radius*1.52,"#0c0611fe");
  }

  // Small fractured stones are baked into the diffuse map with bevels and
  // contact shadows, so the ground's playable height stays exactly zero.
  function flake(x:number,z:number,r:number) {
    const d=r*(.48+rand()*.33), t=.48+rand()*.29;
    const a:XZ=[x-r,z], b:XZ=[x-r*.36,z+d], u:XZ=[x+r*t,z+.72*d];
    const v:XZ=[x+r,z-.08*d], w:XZ=[x-r*.21,z-d], m:XZ=[x-r*.15,z+.14*d];
    fill("#0e0913bf",[x-r*1.15,z+.38*d],[x-r*.54,z+1.16*d],[x+r,z+d],[x+1.15*r,z-d*.95],[x-.51*r,z-1.42*d]);
    fill(rgb(skin.stone,t*1.78),a,b,u,m);
    fill(rgb(skin.stone,t),u,v,w,m);
    fill(rgb(skin.stone,t*1.42),a,m,w);
    if (r>.15)line("#b988645e",.035,...a,...b,...u);
  }
  for(let i=0;i<(low?226:422);i++){
    const x=rand()*54-27,z=rand()*54-27;
    if(Math.hypot(x,z)>28 || (Math.abs(x)<3 && Math.abs(z)<24))continue;
    const scale=.12+.23*heat(x,z)+.34*Math.max(0,(Math.hypot(x,z)-22)/6);
    for(let j=0;j<(low?4:8);j++){
      const r=scale*(.18+rand()**3);
      flake(x+(rand()-.5)*1.8,z+(rand()-.5)*1.66,r);
    }
  }
  map.update(false);
  return map;
}
