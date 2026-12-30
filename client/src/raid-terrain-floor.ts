import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";

export type RaidObstacle = { id: string; type: string; radius?: number; x: number; z: number };
export type Vault = {
  stone: number; slab: number; metal: number; jewel: number; light: number; haze: number;
};

// Each area has its own rock, paving, metalwork, two enamel colours and atmosphere.
export const vaults: Vault[] = [
  {stone: 0x443335, slab: 0x493f42, metal: 0xc38751, jewel: 0xff9a34, light: 0xffdf83, haze: 0x722721},
  {stone: 0x4e312a, slab: 0x50403a, metal: 0xd1a66b, jewel: 0xff6214, light: 0xffcc66, haze: 0x89251b},
  {stone: 0x383335, slab: 0x444040, metal: 0xd19243, jewel: 0x45bba5, light: 0xffc241, haze: 0x662a21},
  {stone: 0x452a29, slab: 0x54413c, metal: 0xc36d37, jewel: 0xff5620, light: 0xffd065, haze: 0x922b17},
  {stone: 0x482729, slab: 0x4a383a, metal: 0xd4814d, jewel: 0xff5414, light: 0xffcd48, haze: 0x922110},
  {stone: 0x332d35, slab: 0x444049, metal: 0xb6a28d, jewel: 0xffaf21, light: 0xffed93, haze: 0x78371e},
  {stone: 0x3e2833, slab: 0x4a353d, metal: 0xeeaf56, jewel: 0xff3246, light: 0xffe6a3, haze: 0x681b2b},
  {stone: 0x302a39, slab: 0x3d3b47, metal: 0xdfab67, jewel: 0x69bbff, light: 0xffaf78, haze: 0x532c3b},
  {stone: 0x483a39, slab: 0x514342, metal: 0xb09d80, jewel: 0xff6244, light: 0xffb874, haze: 0x742f26},
  {stone: 0x2d2330, slab: 0x403640, metal: 0xeb9d44, jewel: 0x6eeaff, light: 0xffb52b, haze: 0xa42b18},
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
function basaltCells(room: number, paint: (center: XZ, polygon: XZ[]) => void) {
  const rand = randomStream(773040+room);
  const step = room===9 ? 2.45 : room===2 ? 2.64 : 2.95;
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
    const a=room*.42;
    const bank=Math.abs(x+1.23*sin(z*.49+a)+.98*sin(z*.21));
    const rift=Math.abs(bank-6.7-1.42*cos(z*.31-a));
    return Math.max(.0,1.08-rift*.54, .74-Math.abs(bank-16+.17*z)*.29,
      (Math.hypot(x,z)-20)*.117);
  }
  c.fillStyle=deep;
  c.fillRect(-28,-28,56,56);
  const seams:{a:XZ;b:XZ;heat:number}[]=[];
  basaltCells(room,([x,z],poly)=>{
    const tint=.78+.38*rand();
    const shrink=([u,v]:XZ,ratio:number):XZ=>[x+(u-x)*ratio,z+(v-z)*ratio];
    const rim=poly.map(p=>shrink(p,.962+rand()*.028));
    const inner=rim.map(p=>shrink(p,.81+.18*rand()));
    fill(rgb(skin.slab,tint),...inner);
    for(let i=0;i<poly.length;i++) {
      const j=(i+1)%poly.length;
      const [u,v]=poly[i], [r,s]=poly[j];
      const h=heat((u+r)/2,(v+s)/2);
      const light=(v-s)*.4+(r-u)*.55;
      const edge=light>0 ? 1.07+.24*rand() : .44+.32*rand();
      fill(rgb(skin.slab,tint*edge),rim[i],rim[j],inner[j],inner[i]);
      line(light>0 ? "#a99a7455" : "#16142099",.035,...inner[i],...inner[j]);
      if(h>.06 && s>v) seams.push({a:poly[i],b:poly[j],heat:h});
    }
    if(rand()<.65){
      const [u,v]=inner[0], [r,s]=inner[1];
      line("#17121bbd",.038,u,v,u*.65+x*.35,v*.65+z*.35,
        u*.62+x*.38+.15,v*.62+z*.38,r*.36+x*.64,s*.36+z*.64);
    }
  });

  // Old iron track sections and stones form intermittent approaches. Large
  // portions have collapsed back into the natural rock between chambers.
  function rivet(x:number,z:number) {
    shade(x,z,.2,"#02000bd0");
    fill(metal,[x-.09,z+.04],[x,z+.1],[x+.09,z+.03],[x+.05,z-.08],[x-.06,z-.08]);
    line(glint,.032,x-.08,z+.04,x,z+.09,x+.07,z+.036);
  }
  for(const direction of [-1,1]) {
    c.save(); if(direction===1)c.rotate(PI);
    for(const side of [-1,1]) {
      for(let j=0;j<12;j++){
        const z=-28+j*1.52;
        if((room===2||room===5||room===9) && j>3)continue;
        if(j>2 && rand()<.39)continue;
        const x=side*2.7;
        c.save(); c.translate(x,z); c.rotate((rand()-.5)*.12);
        line(deep,.34,0,0,0,1.47);
        line(metal,.204,0,0,0,1.47);
        line(glint,.049,side*.075,0,side*.075,1.47);
        if(j%2===0) {
          line(soot,.217,0,.39,side*.42,.39,side*.69,.69);
          line(metal,.081,0,.39,side*.42,.39,side*.69,.69);
        }
        rivet(0,.15);
        c.restore();
      }
      if(room===6) {
        for(let i=0;i<20;i++) line(soot,.24,side*.4,-10-i*.91,side*1.95,-10-i*.91);
        line(deep,.31,side*1.28,-10,side*1.28,-28);
        line(metal,.21,side*1.28,-10,side*1.28,-28);
        line(glint,.055,side*1.23,-10,side*1.23,-28);
      }
    }
    c.restore();
  }

  // Weathered insignia are cut directly into the path with room to fight
  // between them. They share the colours of the buried fittings.
  function cut(...v:number[]) {line("#130f18c0",.146,...v);line(metal,.059,...v);}
  function sigil(x:number,z:number,r:number) {
    c.save();
    c.translate(x,z); c.scale(r,r);
    c.globalAlpha=.72;
    const count=[10,3,6,6,7,8,6,4,5,9][room-1];
    if(room===2){
      for(const u of [-.54,0,.54]) cut(u-.21,-.57,u-.052,-.38,u+.13,.59,u+.03,.09,u-.21,-.57);
    }else if(room===7) {
      cut(-.69,.06,0,.96,.69,.06,0,-.96,-.69,.06);
      cut(-.21,-.08,0,.49,.21,-.08,0,-.42,-.21,-.08);
      cut(-.86,-.41,0,-.91,.86,-.41);
    }else for(let i=0;i<count;i++){
      if(room===1 || room===6) {
        const a=PI/count;
        cut(.71*cos(a),-.71*sin(a),.71,-.13,.91,-.12,.91,.12,.71,.13,.71*cos(a),.71*sin(a));
        if(i%2===0)cut(.53,0,.23,0);
      }else if(room===3||room===5){
        cut(.12,.15,.4,.32,.71,.27,.87,.08,.56,.14,.4,.32);
      }else if(room===8) {
        cut(.17,.17,.43,.42,.71,.14,.71,-.14,.42,-.14,.42,.13,.56,.13);
      }else {
        cut(.21,0,.5,-.137,i%2?.66:.97,0,.5,.137,.21,0);
      }
      c.rotate(tau/count);
    }
    c.restore();
  }
  sigil(0,-16,1.55);
  sigil(0,0,room===10?3.5:2.86);

  // The emissive seams branch along existing slab edges and taper off into
  // hairline cracks. They remain flush with the ground at all times.
  for(const {a:[x,z],b:[u,v],heat:h} of seams){
    const len=Math.hypot(x-u,z-v);
    if(len<.38 || rand()<.12)continue;
    const path=[x,z];
    const width=(.031+.31*h*h)*(.44+rand()*.74)*(room===10?1.32:1);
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
  for(let i=0;i<(room===2?16:6);i++){
    const a=rand()*tau, r=8+rand()*15;
    if(Math.abs(r*cos(a))<4)continue;
    ribs(r*cos(a),r*sin(a),rand()*tau);
  }
  for(const side of [-1,1]){
    chain(side*4.32,-22.6+rand()*1.7,side*(rand()*.52-.06),side===1?10:7);
    chain(side*3.93,12.85+rand()*1.3,-side*.29,8);
    if (room===2 || side===1) ribs(side*4.6,-14,side*.47);
  }
  for(let i=0;i<objects.length;i++){
    const {x,z,radius=1.2}=objects[i];
    const a=.74+i*2.4;
    chain(x+.6*cos(a),z+.6*sin(a),a,(room===1 ? 12 : 7));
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
