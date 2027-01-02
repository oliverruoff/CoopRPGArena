import type { Mesh, ShaderMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import type { Layout } from "./suncrest-surface";

const {cos,sin,PI}=Math;
const leaves=[0x4c823f,0x679343,0x828e36,0xb09231,0xc67332,0xc95227];
const fir=[0x164941,0x2a614c,0x3e7651,0x50854b];
const grass=[0x929e42,0x64823a,0x648533,0xbbaf4d,0x9dae49];

export async function plantBasin(root:TransformNode,material:ShaderMaterial,height:(x:number,z:number)=>number,layout:Layout) {
  let seed=8465;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  type Grove={trees:number[][];rocks:number[][];x:number;z:number};
  const cells=new Map<number,Grove>();
  const layers:{mesh:Mesh;x:number;z:number;near:boolean}[]=[];
  const cell=(x:number,z:number)=>{
    const i=Math.floor(x/96),j=Math.floor(z/96),key=i+j*16;
    if(!cells.has(key)) cells.set(key,{trees:[],rocks:[],x:i*96+48,z:j*96+48});
    return cells.get(key)!;
  };
  for(const tree of layout.trees) cell(tree[0],tree[1]).trees.push(tree);
  for(const rock of layout.rocks) cell(rock[0],rock[1]).rocks.push(rock);
  // A pair of broken rings keeps the silhouettes irregular. Used for both
  // broadleaf crowns and striated rock, with independent facets on top.
  function crown(s:Scenery,c:number,x:number,y:number,z:number,w:number,h:number,l:number,rock=false) {
    const count=rock?8:6,motion=rock?0:1;
    const ring=(r:number,dy:number,twist:number):Point[]=>Array.from({length:count},(_,i)=>{
      const a=i*2*PI/count+twist;
      const scale=r*(.83+rand()*.32);
      return [x+w*cos(a)*scale,y+h*(dy+rand()*.19),z+l*sin(a)*scale];
    });
    const low=ring(rock?1.13:1,rock?-.6:-.21,0),high=ring(.82,.43,.28);
    for(let i=0;i<count;i++) {
      const j=(i+1)%count;
      s.face(c,[low[i],high[i],high[j],low[j]],motion);
      s.face(c,[high[i],[x+.09*w,y+h*.79,z],high[j]],motion);
      if(!rock) s.face(c,[low[j],[x,y-h*.51,z],low[i]],motion);
    }
  }
  function tree(s:Scenery,[x,z,h,pine,k]:number[]) {
    const y=height(x,z);
    s.cone(0x5c3726,x,y-1.6,z,.036*h,h*.83+1.6,.01*h,6);
    if(pine) {
      for(let j=0;j<5;j++) {
        const a=y+h*(.19+j*.139),r=(.249-j*.029)*h;
        const tip:Point=[x,a+h*(.38-j*.024),z];
        // Alternate drooping boughs and recessed points instead of five
        // concentric cones. The shared rim closes exactly at the last face.
        const rim=Array.from({length:10},(_,i):Point=>{
          const angle=i*PI/5+j*1.3+k;
          const width=r*(i%2?.76:1.04+.095*sin(k+3.81*i));
          return [x+cos(angle)*width,a+h*(i%2?.044:-.059),z+sin(angle)*width];
        });
        for(let i=0;i<rim.length;i++)
          s.face(fir[Math.min(3,Math.floor(j*.61+k/124+(i%2)*.49))],[rim[i],tip,rim[(i+1)%10]],1);
      }
    } else {
      const tone=Math.floor(Math.min(5,k*.048+Math.max(0,-z/260)));
      const c=leaves[tone];
      for(let j=0;j<4;j++) {
        const a=j*2.091+k,r=j<3?h*(.145+.056*rand()):0;
        const cx=x+cos(a)*r,cz=z+sin(a)*r,top=y+h*(j<3?.54+.125*rand():.82);
        if(j<3) s.beam(0x593b2a,[x,y+h*.31,z],[cx,top,cz],h*.034);
        crown(s,j===3?leaves[Math.min(tone+1,5)]:c,cx,top,cz,h*.245,h*.294,h*.239);
      }
    }
  }
  // Sample the original road polylines once to keep wildflowers off the tracks.
  const path=new Set<number>();
  const key=(x:number,z:number)=>Math.floor(x/3)+512*Math.floor(z/3);
  for(const line of layout.roads) for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1],[u,v]=line[i],steps=Math.ceil(Math.hypot(u-x,v-z));
    for(let t=0;t<=steps;t++) {
      const k=key(x+(u-x)*t/steps,z+(v-z)*t/steps);
      for(let a=-2;a<=2;a++) for(let b=-2;b<=2;b++) path.add(k+a+b*512);
    }
  }
  function meadow(x:number,z:number,s:Scenery) {
    const y=height(x,z);
    if(y<.3 || y>76 || path.has(key(x,z)) || Math.abs(y-height(x+1,z+1))>.52) return;
    if(layout.bases.some(b=>Math.hypot(b.x-x,b.z-z)<15) ||
      Math.abs(Math.abs(x)-165)<24 && Math.abs(Math.abs(z)-362)<23 && x*z<0) return;
    const c=grass[Math.floor(rand()*grass.length)];
    const flowers=rand()<.11;
    const color=rand()<.34?0xffce39:rand()<.5?0xffefe1:0x9c81eb;
    for(let i=0;i<6;i++) {
      const a=i*1.047,dx=cos(a),dz=sin(a),h=.16+rand()*.39;
      const u=x+dx*.17,v=z+dz*.17;
      const tip:Point=[u+dx*.29,y+h,v+dz*.29];
      s.face(c,[[u-dz*.08,y-.09,v+dx*.08],[u+dz*.08,y-.09,v-dx*.08],tip],[0,0,2],[0,1,0]);
      if(flowers && i%2) s.face(color,[[tip[0]-.092,tip[1],tip[2]],[tip[0],tip[1]+.075,tip[2]+.096],
        [tip[0]+.092,tip[1],tip[2]],[tip[0],tip[1]-.079,tip[2]-.083]],2,[0,1,0]);
    }
    return true;
  }

  let start=performance.now();
  for(const {x,z,trees,rocks} of cells.values()) {
    const thicket=new Scenery(),herbs=new Scenery();
    for(const entry of trees) tree(thicket,entry);
    for(const [a,b,w,l,h] of rocks) {
      const y=height(a,b);
      crown(thicket,0x978779,a,y+h*.23,b,w*.55,h,l*.55,true);
      for(let j=0;j<4;j++) {
        const u=a+cos(j*1.61)*w*.44,v=b+sin(j*1.61)*l*.44;
        crown(thicket,0x70696a,u,height(u,v),v,w*.25,h*.56,l*.22,true);
      }
    }
    const add=(mesh:Mesh,near:boolean)=>layers.push({mesh,x,z,near});
    add(thicket.create(root,material,"grove"),false);
    if(Math.hypot(x,z)<434) {
      let planted=false;
      for(let i=0;i<536;i++) if(meadow(x+96*(rand()-.5),z+96*(rand()-.5),herbs)) planted=true;
      if(planted) add(herbs.create(root,material,"wildflowers"),true);
    }
    // Yield to lobby input during asset preparation on slower phones.
    if(performance.now()-start>21) {
      await new Promise(resolve=>setTimeout(resolve,0));
      start=performance.now();
    }
  }
  return (eye:Vector3,reduced:boolean)=>{
    for(const {mesh,x,z,near} of layers) {
      const range=near ? (reduced?76:129) : (reduced?336:470);
      mesh.isVisible=(eye.x-x)**2+(eye.z-z)**2<range*range;
    }
  };
}
