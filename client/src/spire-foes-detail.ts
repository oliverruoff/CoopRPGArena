import type { Point, Sculpt } from "./sculpt";
import { Rig, gold, hoop, night, sides, tau, white } from "./raid-foes-rig";

export const silver = "m#b8c5e0", pewter = "m#707690", black = "m#242437";
export const frost = "g#56caff", snow = "#ebf5ff", ruby = "g#ff102a", scarlet = "#b01b38";
export const lilac = "g#e849ff", lime = "g#b3ff29", jade = "m#128480", teal = "g#21facf";
export const amber = "g#ff760b", bronze = "m#8a4926", ochre = "m#d3904f";

export function lens(s: Sculpt, [x, y, z]: Point, size: number, light: string, trim = gold) {
  s.orb(night, [x,y,z], [size*1.25, size*1.25, size*.64], undefined, 12);
  hoop(s, trim, [x, y, z-size*.32], size, size*.112);
  s.orb(light, [x,y,z-size*.43], [size*.794, size*.794, size*.49], undefined, 14);
  s.orb(white, [x-size*.213,y+size*.271,z-size*.886], [size*.205,size*.219,size*.086], undefined, 8);
}

// A twisted, pointed blade with a raised ridge. The two sides can bow
// independently of the centre line to make feathers, bracts and torn cloth.
export function leaf(s: Sculpt, color: string, base: Point, tip: Point, width: number, bow = 0, depth = .035) {
  const [x,y,z] = base, dx = tip[0]-x, dy = tip[1]-y, dz = tip[2]-z;
  const r = Math.hypot(dx,dy) || 1;
  s.surface(color, 6, 6, (i,j) => {
    const t = i/5, a = tau*j/6, w = Math.max(.001, Math.sin(t*Math.PI));
    const side = w*(bow+width*Math.cos(a));
    return [x+dx*t+dy/r*side, y+dy*t-dx/r*side, z+dz*t+w*depth*Math.sin(a)];
  });
}

export function crystal(s: Sculpt, center: Point, r: number, h: number, color: string, tilt = 0) {
  const [x,y,z] = center;
  s.loft(color, [[y-h,.001,.001,x-tilt,z], [y-.19*h,r,r*.79,x,z],
    [y+.343*h,r*.791,r*.683,x+tilt*.23,z], [y+h,.001,.001,x+tilt,z]], 11, .59);
  for (const d of sides) s.tube("g#edfaff", [[x-tilt,y-h,z], [x+d*r*.537,y-h*.19,z-r*.705],
    [x+tilt*.23+d*r*.429,y+h*.343,z-r*.661], [x+tilt,y+h,z]], [.001,.061*r,.039*r,.001], 5, 1);
}

export function chain(s:Sculpt, a:Point, b:Point, count:number, sag:number, c=gold) {
  const path:Point[] = [];
  for (let i=0;i<=count;i++) {
    const t=i/count;
    const p:Point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*Math.sin(Math.PI*t),a[2]+(b[2]-a[2])*t];
    path.push(p);
    if (i%2===0) s.orb(c,p,[.023,.025,.023],undefined,7);
  }
  s.tube(c,path,.009,5,1);
}

// Form a spinning train of glints from one late-phase mesh.
export function constellation(rig: Rig, c: string, radius: number, y: number, n: number, phase: 2 | 3 = 2) {
  rig.reveal(phase, "constellation", [0,y,0], p => {
    for (let i=0;i<n;i++) {
      const a=i*tau/n;
      const at = (da:number,h:number):Point => [radius*Math.sin(a+da),h,radius*Math.cos(a+da)];
      const center=at(0,0);
      p.tube(c,[at(-.59, -.063),at(-.245,-.04),center],[.002,.016,.028],7,1);
      crystal(p,center,.068,.168,c);
    }
  }, (p,{t,load,hit}) => p.rotation.set(.214*Math.sin(t),t*.841+load*1.37,.463+.176*hit));
}
