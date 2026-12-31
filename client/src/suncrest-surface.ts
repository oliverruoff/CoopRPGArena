import { Mesh, Vector3, VertexData, type Scene } from "@babylonjs/core";

export type Layout = {
  starts: Record<string,number[]>;
  bases: {id:string;x:number;z:number;grave:number[]}[];
  boxes: number[][];
  bridges: number[][];
  rocks: number[][];
  trees: number[][];
  roads: number[][][];
};
const n=481;

export async function readBasin() {
  const request = await fetch("/suncrest/basin.bin");
  if (!request.ok || !request.body) throw new Error("Missing Suncrest landscape");
  const buffer=await new Response(request.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const field=new Int16Array(buffer,0,n*n);
  const layout:Layout=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,n*n*2)));
  return {layout, surface:new BasinSurface(field,layout)};
}

// Keep the full terrain on the GPU and a single compact height grid on the
// CPU. The camera, action reticle and contact shadows all query the latter.
class BasinSurface {
  private solids:number[][];
  constructor(private field:Int16Array,private layout:Layout) {
    this.solids=layout.boxes.map(([x,z,w,d,h])=>[x,z,w*.5+.32,d*.5+.32,h+this.height(x,z)]);
  }
  height=(x:number,z:number)=>{
    const u=Math.max(0,Math.min(479.999,x*.5+240)),v=Math.max(0,Math.min(479.999,z*.5+240));
    const i=Math.floor(u),j=Math.floor(v),k=i+j*n,a=u-i,b=v-j,f=this.field;
    return ((1-b)*((1-a)*f[k]+a*f[k+1])+b*((1-a)*f[k+n]+a*f[k+n+1]))*.01;
  };
  private deck(x:number,z:number) {
    for(const [cx,cz,w,d,h] of this.layout.bridges) if(Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2) return h;
    return -Infinity;
  }
  footing(x:number,z:number,y:number) {
    const floor=this.height(x,z), deck=this.deck(x,z);
    if(y>=deck-1.6 && Number.isFinite(deck)) return {height:deck,dx:0,dz:0};
    if(floor< -1.15 || Math.abs(floor-y)>.48) return {height:y,dx:0,dz:0};
    return {height:floor,dx:this.height(x+.5,z)-this.height(x-.5,z),dz:this.height(x,z+.5)-this.height(x,z-.5)};
  }
  trace(o:Vector3,d:Vector3,range:number,groundOnly=false) {
    let edge=range;
    // Slab intersections leave no cracks near the gate corners, even when
    // scrolled all the way in or looking almost parallel to the wall.
    for(const [x,z,w,l,top] of this.solids) {
      const t1=(x-w-o.x)/(d.x||1e-8),t2=(x+w-o.x)/(d.x||1e-8);
      const t3=(z-l-o.z)/(d.z||1e-8),t4=(z+l-o.z)/(d.z||1e-8);
      const enter=Math.max(.02,Math.min(t1,t2),Math.min(t3,t4)),exit=Math.min(edge,Math.max(t1,t2),Math.max(t3,t4));
      if(enter<exit && o.y+enter*d.y<=top) edge=enter;
    }
    const below=(t:number)=>{
      const x=o.x+t*d.x,z=o.z+t*d.z,y=o.y+t*d.y,deck=this.deck(x,z);
      return y<=this.height(x,z) || (y<=deck && y>=deck-1);
    };
    for(let t=.02;t<edge;t+=.4) {
      if(!below(t)) continue;
      let lo=Math.max(0,t-.4),hi=t;
      for(let i=0;i<8;i++) {
        const mid=(lo+hi)/2;
        if(below(mid)) hi=mid; else lo=mid;
      }
      if(groundOnly) {
        const x=o.x+hi*d.x,z=o.z+hi*d.z,y=o.y+hi*d.y;
        const {dx,dz}=this.footing(x,z,y);
        if(Math.hypot(dx,dz)>1 || y< -1.15 || y>=88) return range;
      }
      return hi;
    }
    return groundOnly ? range : edge;
  }
  groundMesh(scene:Scene,x:number,y:number,z:number,reach:number) {
    const mesh=new Mesh("basin-placement",scene),data=new VertexData();
    const p:number[]=[],tri:number[]=[];
    const quad=(x:number,z:number,w:number,l:number,deck?:number)=>{
      const k=p.length/3;
      for(const [a,b] of [[x,z],[x,z+l],[x+w,z+l],[x+w,z]]) p.push(a,deck??this.height(a,b),b);
      tri.push(k,k+1,k+2,k,k+2,k+3);
    };
    for(let a=2*Math.floor((x-reach)/2);a<x+reach;a+=2) {
      for(let b=2*Math.floor((z-reach)/2);b<z+reach;b+=2) {
        const h=this.height(a,b);
        if(h>=-1.15 && Math.abs(h-y)<12) quad(a,b,2,2);
      }
    }
    for(const [a,b,w,l,h] of this.layout.bridges) if(y>h-1.6) quad(a-w/2,b-l/2,w,l,h);
    data.positions=p;data.indices=tri;data.applyToMesh(mesh);
    mesh.isPickable=false;
    return mesh;
  }
}
