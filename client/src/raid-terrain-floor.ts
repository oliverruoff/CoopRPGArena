import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";

export type RaidObstacle = { id: string; type: string; radius?: number; x: number; z: number };
export type Vault = {
  stone: number; slab: number; metal: number; jewel: number; light: number; haze: number;
};

// Each area has its own rock, paving, metalwork, two enamel colours and atmosphere.
export const vaults: Vault[] = [
  {stone: 0x44333b, slab: 0x46404a, metal: 0xbb7643, jewel: 0xff9a34, light: 0xffdf83, haze: 0x69232a},
  {stone: 0x303451, slab: 0x323d57, metal: 0xa39ab8, jewel: 0x62eeff, light: 0xb385ff, haze: 0x453578},
  {stone: 0x233d43, slab: 0x34494c, metal: 0xd19243, jewel: 0x41e6bc, light: 0xffcc66, haze: 0x1e5352},
  {stone: 0x452a29, slab: 0x54413c, metal: 0xc36d37, jewel: 0xff5620, light: 0xffd065, haze: 0x922b17},
  {stone: 0x453650, slab: 0x494353, metal: 0xc5969c, jewel: 0xff9ade, light: 0xbea6ff, haze: 0x653064},
  {stone: 0x293342, slab: 0x394251, metal: 0xb6a28d, jewel: 0xffaf21, light: 0xffed93, haze: 0x78371e},
  {stone: 0x293f3c, slab: 0x384843, metal: 0x92894c, jewel: 0xbcef61, light: 0x47e9bc, haze: 0x315849},
  {stone: 0x212945, slab: 0x2d3752, metal: 0xe6b05e, jewel: 0x69bbff, light: 0xe79efd, haze: 0x37316d},
  {stone: 0x424354, slab: 0x514b52, metal: 0xb4a394, jewel: 0xff6244, light: 0xffb874, haze: 0x6a3645},
  {stone: 0x231e32, slab: 0x343243, metal: 0xeb9d44, jewel: 0x6eeaff, light: 0xffb52b, haze: 0xa42b18},
];

export function randomStream(seed: number) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

export const rgb = (colour: number, strength = 1) =>
  `rgb(${Math.round((colour >> 16) * strength)},${Math.round(((colour >> 8) & 255) * strength)},${Math.round((colour & 255) * strength)})`;

const { cos, sin, PI } = Math;
const tau = PI * 2;

// Bake the masonry, forged inlays, grate apertures and contact shadows once per
// layout. World-space grain and flowing lava remain sharp at any camera zoom.
export function paveVault(scene: Scene, low: boolean, room: number, objects: RaidObstacle[]) {
  const size = low ? 1024 : 2048;
  const map = new DynamicTexture("raid-flagstones", size, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  map.hasAlpha = true;
  map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
  const c = map.getContext() as CanvasRenderingContext2D;
  c.setTransform(size/56, 0, 0, size/56, size/2, size/2);
  c.lineJoin = "round";
  c.lineCap = "round";
  const skin = vaults[room-1];
  const random = randomStream(39301 + room);
  const grout = "#171623", black = "#100e19";
  const metal = rgb(skin.metal, .72), glint = rgb(skin.metal, 1.22);
  const patina = rgb(skin.metal,.35), enamel = rgb(skin.jewel,.68);
  const spokes = [12, 6, 8, 10, 8, 4, 7, 12, 5, 9][room-1];
  function line(color: string, width: number, ...v: number[]) {
    c.beginPath();
    c.moveTo(v[0], v[1]);
    for (let i=2; i<v.length; i+=2) c.lineTo(v[i], v[i+1]);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function ring(color: string, radius: number, width: number, start = 0, end = tau) {
    c.beginPath();
    c.arc(0,0,radius,start,end);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function radial(count: number, paint: (i: number) => void) {
    c.save();
    for (let i=0; i<count; i++) {
      c.save();
      paint(i);
      c.restore();
      c.rotate(tau/count);
    }
    c.restore();
  }
  function bolt(x: number, z: number, r = .09) {
    c.fillStyle = black;
    c.beginPath(); c.arc(x,z,r*1.35,0,tau); c.fill();
    c.fillStyle = metal;
    c.beginPath(); c.arc(x,z,r,0,tau); c.fill();
    line(glint, r*.39, x-r*.62,z+r*.23, x-r*.19,z+r*.64);
  }
  // Clipped corners, broken paving and a light-facing bevel on each block.
  function block(x: number,z: number,w: number,h: number) {
    const r = .04+random()*.18;
    const right=x+w-.04, top=z+h-.04;
    const outline = [x+r,z, right-r,z, right,z+r, right,top-r, right-r,top, x+r,top, x,top-r, x,z+r, x+r,z];
    line(grout,.055,...outline);
    c.fillStyle=rgb(skin.slab,.84+random()*.32);
    c.fill();
    line("#b3afbf42",.045,x+.04,z+r,x+.04,top-r,x+r,top-.04,right-r,top-.04);
    line("#0d0b1c80",.053,right-.04,top-r,right-.04,z+r,right-r,z+.04,x+r,z+.04);
    if (random()<.38) {
      const u=x+w*(.23+random()*.55), v=z+h*.28;
      line("#18131c8c",.027,u,z,u-.17,v-.2,u-.04,v-.18,u-.26,v+.25);
      line("#af9d8e38",.018,u+.032,z,u-.13,v-.22,u,v-.2);
    }
  }
  c.fillStyle=grout;
  c.fillRect(-28,-28,56,56);
  const tile = [2.4,2.1,2.9,2.5,2.1,3.8,2.2,2.7,2.8,3.2][room-1];
  c.save();
  if ([2,5,8,10].includes(room)) c.rotate(PI/4);
  const step = room===6 ? 1.45 : tile*.8;
  for(let i=-Math.ceil(41/step);i*step<41;i++){
    for(let x=-Math.ceil(41/tile)*tile+(i%2)*tile/2;x<41;x+=tile) {
      if(Math.hypot(x+tile/2,(i+.5)*step)<30.5) block(x,i*step,tile,step);
    }
  }
  c.restore();

  function band(radius: number, width: number, count: number) {
    ring(black,radius,width+.08);
    ring(patina,radius,width);
    for (const sign of [-1,1]) {
      ring(metal,radius+sign*(width*.5-.038),.055);
    }
    radial(count, i => {
      const a = PI/count;
      ring(rgb(skin.slab,.63+.31*random()),radius,width-.15,-a+.018/radius,a-.018/radius);
      line(black,.045,radius-width*.47,0,radius+width*.47,0);
      if(!low || i%2===0) bolt(radius,.18,.068);
      if(i%3===0) ring(enamel,radius,.06,.26*a,.83*a);
    });
  }
  band(27.5,.87,96);
  band(21.3,.46,64);
  band(9.25,.44,spokes*4);
  ring(metal,9.79,.041);
  ring(grout,8.85,.092);

  // The vault's channels and brackets are recessed into the stone. Keep the
  // middle distance clear of bright marks that could read as attack warnings.
  radial(12, i => {
    if (i===3 || i===9) return;
    c.globalAlpha=.67;
    for (const sign of [-1,1]) {
      line(grout,.14,9.5,sign*.67,10.48,sign*.67,11.44,sign*1.63,12.41,sign*1.63);
      line(metal,.052,9.5,sign*.67,10.48,sign*.67,11.44,sign*1.63,12.41,sign*1.63);
      bolt(12.45,sign*1.63,.105);
      ring(patina,20.87,.14,sign*.071-.065,sign*.071+.065);
      ring(metal,20.9,.04,sign*.071-.065,sign*.071+.065);
    }
    line(black,.26,9.54,0,10.24,0);
    line(enamel,.081,9.54,0,10.24,0);
    line(metal,.082,21.04,-.73,20.43,-.73,19.7,0,20.43,.73,21.04,.73);
    bolt(20.37,0,.165);
  });

  // Furnaces vent heat through grate slots, but their iron bars carry the
  // same traversable plane as the flagstones. The open pixels reveal lava.
  function grate(x:number, z:number, w:number, h:number) {
    c.fillStyle=black; c.fillRect(x-w/2-.14,z-h/2-.14,w+.28,h+.28);
    c.globalCompositeOperation="destination-out";
    c.fillRect(x-w/2,z-h/2,w,h);
    c.globalCompositeOperation="source-over";
    for(let d=-h/2;d<h/2;d+=.43){
      line("#1f1b28",.22,x-w/2,z+d,x+w/2,z+d);
      line("#755244",.047,x-w/2,z+d+.072,x+w/2,z+d+.072);
    }
    for(const sign of [-1,1]){
      const u=x+sign*(w*.5+.065);
      line(metal,.088,u,z-h/2,u,z+h/2);
      for (let v=.25; v<h; v+=1.29) bolt(u,z-h/2+v,.065);
    }
  }
  radial(room===10 ? 16 : 12, i => {
    c.translate(0,24);
    const width=room===10 ? 5.2 : room===3 ? 3 : 1.15;
    if(room===10 || i%3!==0) grate(0,0,width,room===10?4.7:2.55);
  });
  for(const sign of [-1,1]){
    c.save();
    if(sign===-1) c.rotate(PI);
    // Approaches are aligned with the actual spawn and threshold.
    for(let j=0;j<12;j++){
      const z=9.7+j*1.55;
      block(-3.23,z,6.5,1.55);
      if(j%2===0) line(patina,.06,-2.62,z+.35,-1.98,z+.35,-1.74,z+.62);
      for (const side of [-1,1]) bolt(2.94*side,z+.77,.11);
    }
    for(const side of [-1,1]){
      const x=side*3.27;
      line(black,.26,x,9.7,x,28);
      line(metal,.09,x,9.7,x,28);
      line(glint,.024,x-.04,9.7,x-.04,28);
      for (let j=0;j<6;j++) {
        const z=9.7+j*3.1;
        const inlay=[side*2.88,z+.13,side*2.61,z+.41,side*2.61,z+2.69,side*2.88,z+2.97];
        line(grout,.127,...inlay);
        line(metal,.046,...inlay);
        line(patina,.22,side*2.29,z+1.55,side*2.61,z+1.55);
        line(enamel,.091,side*2.29,z+1.55,side*2.61,z+1.55);
      }
      for(let j=0;j<3;j++) grate(side*(room===10?5.12:4.28),13.1+j*5.26,room===10?2.54:1.04,4.52);
      if(room===6) {
        for(let i=0;i<20;i++) line(grout,.24,side*.4,10+i*.91,side*1.95,10+i*.91);
        line(patina,.21,side*1.28,10,side*1.28,28);
        line(glint,.055,side*1.23,10,side*1.23,28);
      }
    }
    c.restore();
  }
  // Each room has a matching insignia on the approach and central dais.
  // Draw in units of the outer ring to keep the engraved marks in proportion.
  function crest(radius:number, opacity:number) {
    c.save();
    c.globalAlpha=opacity;
    c.scale(radius,radius);
    ring(metal,.97,.014);
    ring(patina,.9,.03);
    const engrave = (...pts:number[]) => {
      line(grout,.038,...pts);
      line(metal,.014,...pts);
    };
    const jewel = (x:number,y:number,r:number) => {
      c.beginPath(); c.arc(x,y,r,0,tau);
      c.fillStyle=room===7 ? patina : enamel; c.fill();
      c.strokeStyle=glint; c.lineWidth=.009; c.stroke();
    };
    radial(spokes*2, () => line(glint,.012,.86,0,.94,0));
    if(room===1 || room===6) {
      // Interlocked cog teeth and octagonal rail junctions.
      ring(metal,.57,.021); ring(grout,.45,.046);
      radial(room===1?12:8, i=>{
        const a=PI/(room===1?12:8);
        engrave(.65*cos(a),-.65*sin(a),.65,-.088,.81,-.068,.81,.068,.65,.088,.65*cos(a),.65*sin(a));
        if(i%2===0) {
          engrave(.52,-.082,.27,-.041,.27,.041,.52,.082);
          line(enamel,.025,.32,0,.42,0);
        }else jewel(.53,0,.033);
      });
    }else if(room===3 || room===7){
      radial(spokes, i => {
        // A rotating current, or a tight spiral of spores.
        const step=room===3?.46:.31;
        const path=[.21,0];
        for(let j=1;j<=9;j++) {
          const r=.21+j*.067, a=step*Math.sin(j/9*PI*.57);
          path.push(r*cos(a),r*sin(a));
        }
        engrave(...path);
        if (room===3) engrave(.3,-.03,.49,.04,.66,.05,.79,.01);
        else {
          jewel(.64,-.09,.064);
          jewel(.42,-.071,.031);
          jewel(.76,-.19,i%2?.014:.029);
        }
      });
    }else if(room===5 || room===8) {
      // Etched stained glass and the three interleaving paths of the orrery.
      radial(room===5?8:3, i=>{
        c.save();
        c.scale(room===5?.46:1,room===5?.21:.46);
        if(room===5) c.translate(1,0);
        ring(grout,.82,.078); ring(metal,.82,.032);
        c.restore();
        if(room===8) {
          jewel(.82,0,i===0?.033:.048);
          jewel(-.79,.07,.02);
        } else {
          engrave(.25,0,.48,-.09,.67,0,.48,.09,.25,0);
          jewel(.48,0,.035);
        }
      });
    }else{
      ring(metal,.48,.014);
      radial(spokes, i=>{
        const r=i%2 ? .74 : .92;
        const side=.61*PI/spokes;
        const u=.55*cos(side),v=.55*sin(side);
        engrave(.32,0,u,v,r,0,u,-v,.32,0);
        line(enamel,.016,.63,0,r-.027,0);
        line(patina,.035,.15,0,.32,0);
        if(room===2 || room===9) engrave(.32,0,.55,-v*.39,r*.88,0,.55,v*.39,.32,0);
        c.rotate(PI/spokes);
        line(metal,.019,.32,0,.56,0);
        if(room===4) jewel(.62,0,.044);
      });
    }
    ring(glint,.15,.022);
    c.restore();
  }
  if(room===10){
    c.globalCompositeOperation="destination-out";
    c.beginPath();c.arc(0,0,6.7,0,tau);c.fill();
    c.globalCompositeOperation="source-over";
    radial(24,()=>{
      line(grout,.28,0,0,0,6.8);
      line(metal,.05,.083,0,.083,6.8);
    });
    for(let r=.7;r<6.85;r+=.56) ring(grout,r,.29);
    band(6.76,.56,36);
  }
  crest(8.66,.56);
  c.save(); c.translate(0,-16.3); crest(2.13,.91); c.restore();
  for (const {x,z,radius=1.2,type} of objects) {
    if(type==="column" || type==="furnace") {
      c.save();
      c.translate(x,z);
      ring(grout,radius+.16,.39);
      ring(metal,radius+.29,.072);
      radial(8,()=>bolt(radius+.14,0,.068));
      c.restore();
    }
    const shadow=c.createRadialGradient(x,z,0,x+radius*.39,z+radius*.47,radius*2.22);
    shadow.addColorStop(0,"#080610fc");
    shadow.addColorStop(.51,"#080614ca");
    shadow.addColorStop(1,"#08061400");
    c.fillStyle=shadow;
    c.fillRect(x-radius*2,z-radius*2,radius*4.8,radius*4.8);
  }
  map.update(false);
  return map;
}
