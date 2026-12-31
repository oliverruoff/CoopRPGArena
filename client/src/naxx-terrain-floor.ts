import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";
import { randomStream, rgb, type RaidObstacle } from "./raid-terrain-floor";

const tau = Math.PI * 2;
const { cos, sin } = Math;

// The boss medallions and their neighbouring walls share this palette.
const wings = [
  {stone: 0x38354b, metal: 0xb69b8c, light: 0xcefff7, haze: 0x27405c, banner: 0x742964},
  {stone: 0x303c39, metal: 0xa89858, light: 0xe7ff97, haze: 0x365546, banner: 0x34604a},
  {stone: 0x423544, metal: 0xd4a769, light: 0xffc28c, haze: 0x5c304a, banner: 0x971c3c},
  {stone: 0x333949, metal: 0xbc8463, light: 0xb9ecff, haze: 0x353c61, banner: 0x244479},
  {stone: 0x344965, metal: 0xb6d5f7, light: 0xe4ffff, haze: 0x375d8e, banner: 0x473388},
];
const jewels = [
  0x3ceacc, 0xdb76fb, 0x82e0ff, 0x76ec54, 0xbdff3a, 0x41fb92, 0xff9a34, 0x63ffe5,
  0xff5476, 0xff833d, 0x98ff47, 0xec6a83, 0x5eafff, 0x54d9ff, 0x938cff,
];

export function chamber(room: number) {
  const wing = room <= 3 ? 0 : room <= 6 ? 1 : room <= 9 ? 2 : room <= 13 ? 3 : 4;
  return { ...wings[wing], wing, jewel: jewels[room - 1] };
}

export function paveCrypt(scene: Scene, room: number, low: boolean, objects: RaidObstacle[], atrium=false) {
  if(atrium)room=1;
  const size = low ? 1024 : 2048;
  const texture = new DynamicTexture("naxx-marble", size, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  const c = texture.getContext() as CanvasRenderingContext2D;
  c.setTransform(size / 56, 0, 0, size / 56, size / 2, size / 2);
  c.lineJoin = "round";
  c.lineCap = "round";
  const rand = randomStream(66121 + 19 * room);
  const { wing, stone, metal, jewel, light } = chamber(room);
  const dark = "#10101e", trim = rgb(metal, .6), inlay = rgb(jewel, .6);
  type XY = [number, number];
  const radial = (a: number, r: number): XY => [cos(a) * r, sin(a) * r];
  function path(points: XY[]) {
    c.beginPath();
    for (const point of points) c.lineTo(...point);
  }
  function polygon(fill: string, ...points: XY[]) {
    path(points);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function line(color: string, w: number, ...points: XY[]) {
    path(points);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function ring(color: string, w: number, r: number) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  function glow(x: number, z: number, r: number, color: number, strength: number) {
    const g = c.createRadialGradient(x, z, 0, x, z, r);
    g.addColorStop(0, rgb(color));
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.globalAlpha = strength;
    c.fillRect(x - r, z - r, r * 2, r * 2);
    c.globalAlpha = 1;
  }
  function spokes(count: number, draw: (i: number) => void) {
    c.save();
    for (let i = 0; i < count; i++) {
      draw(i);
      c.rotate(tau / count);
    }
    c.restore();
  }

  // Chamfered ashlar with chipped, individually shaded edges. No geometry
  // rises above the play surface, including the brass and ivory tesserae.
  c.fillStyle = dark;
  c.fillRect(-28, -28, 56, 56);
  function slab(...points: XY[]) {
    const scale = .86 + .26 * rand();
    polygon(rgb(stone, scale), ...points);
    c.lineWidth = .062;
    c.strokeStyle = "#141421ca";
    c.stroke();
    const [a, b, d] = points;
    line(rgb(stone, scale * 1.51), .032, b, d);
    if (rand() > .83) {
      const t = rand(), x = a[0] * t + b[0] * (1 - t), z = a[1] * t + b[1] * (1 - t);
      line("#10101e9e", .044, [x, z], [x + .183, z + .59], [x - .1, z + .65], [x + .247, z + 1.06]);
    }
  }
  if (wing === 0 || wing === 4) {
    const rings = wing === 0 ? 13 : 11;
    for (let i = 1; i <= rings; i++) {
      const count = (wing === 0 ? 8 : 6) * Math.ceil(i / 2);
      const r = 28.5 * (i - 1) / rings, outer = 28.5 * i / rings;
      for (let j = 0; j < count; j++) {
        const a = (j + i % 2 * .5) * tau / count, b = a + tau / count;
        slab(radial(a, r), radial(a, outer), radial(b, outer), radial(b, r));
      }
    }
  } else {
    c.save();
    if (room !== 5) c.rotate(wing === 2 ? Math.PI / 4 : room === 6 ? .18 : 0);
    const w = wing === 2 ? 2.8 : 3.5, h = wing === 3 ? 2.3 : 2.8;
    for (let j = -12; j <= 12; j++) for (let i = -11; i <= 11; i++) {
      const x = (i + (wing === 1 && room !== 5 ? (j % 2) * .5 : 0)) * w, z = j * h;
      if (Math.hypot(x, z) > 33) continue;
      const d = .19 + rand() * .24;
      slab([x, z + d], [x + d, z], [x + w - d, z], [x + w, z + d],
        [x + w, z + h - d], [x + w - d, z + h], [x + d, z + h], [x, z + h - d]);
      polygon(rgb(metal, .33), [x, z - .17], [x + .17, z], [x, z + .17], [x - .17, z]);
    }
    c.restore();
  }

  function frieze(r: number, count: number) {
    ring(dark, .97, r);
    ring(rgb(stone, .84), .74, r);
    for (const s of [-1, 1]) ring(trim, .047, r + s * .36);
    spokes(count, i => {
      const a = tau / count;
      line(trim, .064, [r, 0], radial(a * .5, r + .25), radial(a, r));
      line(rgb(metal, .43), .05, [r, 0], radial(a * .5, r - .25), radial(a, r));
      polygon(i % 3 ? trim : inlay, [r - .25, 0], [r, .147], [r + .25, 0], [r, -.147]);
    });
  }
  frieze(26.9, 96);
  ring(rgb(jewel, .74), .09, 27.81);
  ring(rgb(stone, .6), .16, 25.97);

  if (atrium) {
    frieze(5,24);
    frieze(11.9,48);
    frieze(19.2,72);
    spokes(8, i=>{
      const r=i%2?12:8.6;
      const shape: XY[]=[[0,r],[-1.42,3.54],[0,2.1],[1.42,3.54],[0,r]];
      polygon(rgb(stone,.66),...shape);
      line(rgb(metal,.72),.12,...shape);
      polygon(rgb(metal,.44),[0,r-.7],[.24,3.54],[0,2.4],[-1.05,3.54]);
      line(inlay,.062,[0,3.5],[0,r-.63]);
    });
    for (const [i,colour] of [0x66ead2,0xa9fc45,0xff7151,0x68a1ff].entries()) {
      const a=Math.PI/4-i*Math.PI/2;
      glow(...radial(a,8.95),6,colour,.25);
      glow(...radial(a,20.1),9,colour,.32);
      glow(...radial(i*Math.PI/2,13),4.47,0x061124,.91);
      glow(...radial(i*Math.PI/2,11.67),3.12,0x6daaa7,.31);
    }
    glow(0,0,6,0x65eceb,.18);
    texture.update(false);
    return texture;
  }

  // Processional inlays lead from the entrance to the medallion. They sit
  // either side of the centre line so the exit arrows can pass between them.
  const radius = room === 5 ? 4.8 : room === 15 ? 11 : 7 + room % 3;
  const divided = room === 5 || room === 8 || room === 13;
  for(const sign of divided ? [] : [-1,1]){
    c.save();
    c.scale(sign,1);
    c.globalAlpha = .67;
    for (const dir of [-1,1]) {
      c.save();
      c.scale(1,dir);
      const start = Math.sqrt((radius+.39)**2 - 2.62**2);
      line(dark,.32,[2.62,start],[2.62,24.7]);
      line(trim,.085,[2.54,start],[2.54,24.7]);
      line(rgb(metal,.4),.065,[2.73,start],[2.73,24.7]);
      for (let z=23.5;z>start+.9;z-=2.2){
        polygon(trim,[2.62,z+.71],[2.91,z],[2.62,z-.71],[2.33,z]);
        polygon(dark,[2.62,z+.48],[2.82,z],[2.62,z-.48],[2.42,z]);
        polygon(inlay,[2.62,z+.25],[2.723,z],[2.62,z-.25],[2.517,z]);
        line(rgb(metal,.38),.044,[2.86,z-.08],[3.32,z-.24],[3.89,z-.86],[4.57,z-.86]);
      }
      c.restore();
    }
    c.restore();
  }
  // Interrupt the big areas of flat stone with clusters of broken tile,
  // bronze fragments and translucent splinters from the surrounding walls.
  for(let i=0;i<(low ? 53 : 116);i++){
    const [x,z]=radial(tau*rand(),10+rand()*16);
    for(let j=0;j<7;j++){
      const u=x+rand()*1.8-1, v=z+rand()*1.4-.7;
      c.save();
      c.translate(u,v);
      c.rotate(tau*rand());
      const w=.026+.127*rand()**3, h=w*(wing===4?2.36:1.28);
      polygon("#09091eab",[-w,-h*.64],[-w,.84*h],[w*.67,h*1.35],[w,-h*.27]);
      polygon(rgb(stone,1.22),[-w,-h*.85],[-w,.37*h],[w*.5,h],[w,-h*.36]);
      polygon(rgb(j%4 ? stone : wing===4 ? light : metal,j%4 ? 1.77 : .61),
        [-w,-h*.85],[0,-h],[w,-h*.36],[0,h*.022]);
      c.restore();
    }
  }

  // The cut lines for encounter mechanics are permanent metal joints.
  // Only live server warnings carry bright, filled areas.
  if (divided) {
    for (const x of room === 5 ? [-14, 0, 14] : [0]) {
      const h = Math.sqrt(26 * 26 - x * x);
      line(dark, .53, [x, -h], [x, h]);
      for (const side of [-.18, .18]) line(trim, .062, [x + side, -h], [x + side, h]);
      for (let z = -Math.floor(h); z <= h; z += 1.2) {
        polygon(inlay, [x, z - .23], [x - .1, z], [x, z + .23], [x + .1, z]);
      }
    }
  }
  if (room === 9) {
    // Four enamel colours identify the riders' corners from a distance.
    for (const [i, color] of [0xe8a04a, 0x9996fb, 0x4abbd8, 0xe56d88].entries()) {
      c.save();
      c.translate(i & 1 ? 12 : -12, i & 2 ? 12 : -12);
      ring(rgb(color, .53), .137, 3.19);
      ring(trim, .075, 3.53);
      spokes(8, () => line(trim, .09, [2.83, -.27], [3.19, 0], [2.83, .27]));
      c.restore();
    }
  }

  // Small mosaic seals are quieter than combat telegraphs. The central
  // emblem is cut into the same stone as the surrounding floor.
  c.save();
  c.globalAlpha = .67;
  const points = [8, 3, 4, 8, 6][wing];
  frieze(radius, 36);
  ring(rgb(light, .36), .078, radius - .82);
  spokes(points, () => {
    const r = radius - .77;
    polygon(rgb(stone, .72), [0, r + 1.91], [-.58, r + .32], [0, r - .86], [.58, r + .32]);
    line(trim, .1, [0, r + 1.91], [-.58, r + .32], [0, r - .86], [.58, r + .32], [0, r + 1.91]);
    polygon(inlay, [0, r + 1.14], [-.219, r + .29], [0, r - .11], [.219, r + .29]);
  });
  if (wing === 0) {
    spokes(8, () => {
      line(trim, .075, [0, 5], [0, 20.4]);
      for (let i = 0; i < 4; i++) {
        const r = radius + i * 3.55;
        line(rgb(light, .32), .064, [0, r], radial(tau * .3125, r * .834), radial(tau * .375, r));
      }
    });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      line(trim, .21, [.64 * s, i - 1.8], [(2.8 + (i % 2) * .6) * s, (i - 1.5) * 1.9],
        [(4.8 - Math.abs(i - 1.5)) * s, (i - 1.5) * 3.13]);
    }
    polygon(inlay, [0, -3.49], [-1.46, -1.3], [0, 2.45], [1.46, -1.3]);
    polygon(dark, [0, -2.63], [-.62, -1.24], [0, .59], [.62, -1.24]);
  } else if (wing === 1) {
    spokes(3, () => {
      c.save();
      c.translate(0, 2.31);
      ring(trim, .28, 1.94);
      ring(inlay, .124, 1.52);
      polygon(inlay, [0, 2.84], [-.56, 1.22], [.56, 1.22]);
      c.restore();
    });
  } else if (wing === 2) {
    for (const side of [-1, 1]) {
      c.save();
      c.rotate(side * .674);
      polygon(trim, [-.37, -2.2], [-.37, 3.75], [0, 5.34], [.37, 3.75], [.37, -2.2]);
      line(dark, .105, [0, -2.2], [0, 4.41]);
      line(trim, .41, [-1.27, -2.66], [0, -2.28], [1.27, -2.66]);
      line(inlay, .35, [0, -2.39], [0, -4.18]);
      c.restore();
    }
  } else if (wing === 3) {
    ring(trim, .21, 3.63);
    spokes(12, () => {
      line(trim, .32, [-.51, 3.55], [-.39, 4.36], [.39, 4.36], [.51, 3.55]);
      line(rgb(metal, .38), .12, [0, 4.36], [0, radius - .81]);
    });
    polygon(inlay, [1.52, 2.51], [-1.85, -.48], [-.34, -.48], [-1.51, -2.65], [1.92, .46], [.42, .46]);
  } else {
    spokes(6, () => {
      line(inlay, .16, [0, 0], [0, radius - .95]);
      for (const y of [2.25, 4.57]) line(trim, .16, [-1.43, y + 1.25], [0, y], [1.43, y + 1.25]);
      polygon(rgb(light, .36), [0, .51], [-.5, 1.65], [0, 3.11], [.5, 1.65]);
    });
  }
  c.restore();

  // The starting lanes in Heigan's gallery have one to four brass studs.
  if(room === 5){
    for(let i=0;i<4;i++) for(const d of [-1,1]){
      for(let j=0;j<=i;j++){
        const x=-21+i*14+(j-i*.5)*.51,z=d*14;
        polygon(trim,[x,z-.57],[x+.16,z],[x,z+.57],[x-.16,z]);
      }
    }
  }
  // Match static, reusable landmarks to the server's choreography. Grilles
  // mark a spawn point and a dais shows an arrival. Neither signals a hit.
  function dais(x:number,z:number,r:number,colour:number){
    c.save();
    c.translate(x,z);
    c.globalAlpha=.74;
    ring(dark,r*.23,r);
    ring(trim,.069,r*1.104);
    ring(trim,.069,r*.89);
    spokes(12,i=>{
      polygon(rgb(i%3?metal:colour,.47),[-.23,r],[0,r+.39],[.23,r],[0,r-.37]);
    });
    c.restore();
    glow(x,z,r*1.38,colour,.12);
  }
  if(room===4 || room===5){
    const z=room===4?22:20;
    dais(0,z,4.27,jewel);
    for(let i=0;i<3;i++){
      const y=z-4.81-.48*i;
      line(dark,.39,[-3-i,y],[3+i,y]);
      line(trim,.094,[-3-i,y+.11],[3+i,y+.11]);
    }
  }else if(room===8){
    dais(-14,0,4.45,0xff914a);
    dais(14,0,4.45,0x6ad6f3);
  }else if(room===12){
    for(const z of [-19,19]) for(const x of [-7,7]){
      dais(x,z,2.52,metal);
      for(let i=-4;i<=4;i++){
        const u=.47*i,h=Math.sqrt(4.84-u*u);
        line(dark,.31,[x+u,z-h],[x+u,z+h]);
        line(trim,.061,[x+u+.17,z-h],[x+u+.17,z+h]);
      }
    }
  }else if(room===13){
    for(const d of [-1,1]){
      const x=d*10,colour=d<0?0x79dfff:0xfb7b90;
      dais(x,0,4.07,colour);
      for(const z of [-1.6,1.6]){
        line(rgb(colour,.48),.19,[x-1.11,z],[x+1.11,z]);
        if(d<0)line(rgb(colour,.48),.19,[x,z-.96],[x,z+.96]);
      }
    }
  }else if(room===15){
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      dais(22*sin(a),22*cos(a),2.52,jewel);
    }
  }
  for (let i = 0; i < 16; i++) {
    glow(...radial(tau * i / 16, 26.2), 5, jewel, .22);
  }
  for (const {x, z, radius = 1.2} of objects) {
    c.save();
    c.translate(x,z);
    c.scale(radius,radius);
    c.globalAlpha=.72;
    if(wing===0) {
      spokes(10,()=>{
        const length=1.44+rand()*.77;
        line("#8a91aca9",.028,[0,.77],[0,length]);
        for(const y of [1.01,1.27]){
          line("#9290b499",.025,[0,y],[.299*y,y*.835],[.588*y,y*.809]);
        }
      });
    }else if(wing===1 || room===11){
      for(let i=0;i<38;i++){
        const a=tau*rand(),d=.86+rand()**3*1.31;
        c.fillStyle=rgb(i%5 ? 0x112812 : jewel,i%5 ? 1.1 : .35);
        c.beginPath();
        c.arc(cos(a)*d,sin(a)*d,.04+rand()**3*.233,0,tau);
        c.fill();
      }
    }else if(wing===4){
      spokes(11,()=>{
        const h=1.4+rand()*.98;
        line("#a7d8f996",.034,[0,.75],[-.117,1.29],[.123,h]);
        line("#7bc3e580",.022,[-.11,1.29],[-.25,1.91]);
      });
    }else{
      ring(dark,.11,1.16);
      ring(rgb(metal,.48),.042,1.12);
      spokes(8,()=>line(trim,.079,[0,1.09],[0,1.28]));
    }
    c.restore();
    glow(x + radius * .53, z + radius * .42, radius * 2.28, 0x060817, .84);
    glow(x, z, radius * 1.5, 0x00010a, .92);
    glow(x, z, radius * 1.9, jewel, .19);
  }
  texture.update(false);
  return texture;
}
