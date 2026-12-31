import { DynamicTexture, Texture, Vector3, type Scene } from "@babylonjs/core";
import type { NaxxFloor, XZ } from "./naxx-layout";
import { rgb, vaults } from "./raid-terrain-floor";

export type Bridge = [XZ, XZ, number];
type Floor = NaxxFloor & { bridges?: Bridge[] };
export type Edge = {
  x:number; z:number; dx:number; dz:number; width:number; seed:number;
  room:number; landmark:boolean; exposed:boolean; span:boolean; depth:number;
};
const {floor, hypot, min, max} = Math;

function nearDeck(x:number,z:number,[[ax,az],[bx,bz],width]:Bridge) {
  const dx=bx-ax, dz=bz-az;
  const t=((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz);
  return t>=-.08 && t<=1.08 && hypot(x-ax-t*dx,z-az-t*dz)<width*.5+2;
}

// Survey the rings just once. The directed shore puts dry rock to its left.
// A ray cast out over each edge prevents tall formations crossing a narrow
// inlet and concealing a second, perfectly walkable strand on the far side.
export function survey(scene:Scene, chart:Floor, low:boolean){
  let xMin=Infinity,zMin=Infinity,xMax=-Infinity,zMax=-Infinity;
  const edges:Edge[]=[];
  const halls=chart.halls.filter(h=>h.room>0);
  const bridges=chart.bridges??[];
  for(const [index,ring] of chart.rings.entries()){
    for(const [i,[x,z]] of ring.entries()){
      xMin=min(x,xMin); xMax=max(x,xMax); zMin=min(z,zMin); zMax=max(z,zMax);
      const b=ring[(i+1)%ring.length];
      const len=hypot(b[0]-x,b[1]-z);
      if(len<.002)continue;
      const dx=(b[0]-x)/len, dz=(b[1]-z)/len;
      const count=max(1,Math.ceil(len/6.5));
      const width=len/count;
      for(let j=0;j<count;j++){
        const px=x+(j+.5)*width*dx, pz=z+(j+.5)*width*dz;
        let gap=Infinity, room=1;
        for(const h of halls){
          const d=hypot(px-h.center[0],pz-h.center[1])-h.radius;
          if(d<gap){ gap=d; room=h.room; }
        }
        const span=bridges.some(bridge=>nearDeck(px,pz,bridge));
        const exposed=index>0 || span || (room===10 && gap<32);
        edges.push({x:px,z:pz,dx,dz,width,seed:37+edges.length*797,room,
                    landmark:false,exposed,span,depth:21});
      }
    }
  }
  // Rasterising a mask gives constant-time clearance queries even with
  // hundreds of irregular basalt teeth along the outside contour.
  const extent=max(xMax-xMin,zMax-zMin)+50;
  xMin-=25; zMin-=25;
  const size=low?1024:2048;
  const map=new DynamicTexture("mc-shelf-light",size,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  map.wrapU=map.wrapV=Texture.CLAMP_ADDRESSMODE;
  const c=map.getContext() as CanvasRenderingContext2D;
  const ratio=size/extent;
  c.setTransform(ratio,0,0,ratio,-xMin*ratio,-zMin*ratio);
  c.beginPath();
  for(const ring of chart.rings){
    c.moveTo(...ring[0]);
    for(const p of ring)c.lineTo(...p);
    c.closePath();
  }
  c.fillStyle="#fff"; c.fill("evenodd");
  const walkable=c.getImageData(0,0,size,size).data;
  for(const edge of edges){
    const {x,z,dx,dz}=edge;
    for(let d=1.2;d<edge.depth;d+=.87){
      const ix=floor((x+dz*d-xMin)*ratio), iz=floor((z-dx*d-zMin)*ratio);
      if(walkable[4*(ix+iz*size)]>128)edge.depth=d;
    }
  }
  // A single signature feature sits in a clear recess of each sanctuary.
  // Reserve the first sightline from the entrance for a pair of forge pylons.
  for(const hall of halls){
    let best:Edge|undefined, score=-Infinity;
    for(const edge of edges){
      if(edge.room!==hall.room || edge.span || edge.depth<8 || edge.width<1.6)continue;
      const u=edge.x-hall.center[0], v=edge.z-hall.center[1];
      const rank=edge.width*1.3+edge.depth*.4-hypot(u,v)+.24*v;
      if(rank>score){best=edge;score=rank;}
    }
    if(best)best.landmark=true;
  }
  // Red is the edge heat, green is a reflected light pool and blue stores
  // ambient occlusion. All channels use one atlas with no runtime lights.
  c.fillStyle="#100378";
  c.fillRect(xMin,zMin,extent,extent);
  c.lineJoin="round";
  for(const [width,col] of [[15,0x270866],[9,0x450840],[4,0x910821],[1.6,0xe01219]] as const){
    c.lineWidth=width; c.strokeStyle=rgb(col); c.stroke();
  }
  function bloom(x:number,z:number,r:number,color:number,intensity:number){
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,rgb(color));
    g.addColorStop(1,"transparent");
    c.globalAlpha=intensity; c.fillStyle=g;
    c.fillRect(x-r,z-r,r*2,r*2);
  }
  c.globalCompositeOperation="lighter";
  for(const h of halls){
    bloom(...h.center,h.radius+16,0x071647,.86);
    bloom(...h.center,h.radius*.54,vaults[h.room-1].jewel,.19);
  }
  for(const {x,z,width,seed,landmark} of edges){
    if(landmark || (width>2.65 && seed%4===0))bloom(x,z,landmark?17:8,0x67a50e,.53);
  }
  c.globalCompositeOperation="source-over"; c.globalAlpha=1;
  map.update(false);
  const tiles=new Map<string,{x:number; z:number; edges:Edge[]}>();
  const span=47;
  for(const edge of edges){
    const x=(floor(edge.x/span)+.5)*span,z=(floor(edge.z/span)+.5)*span;
    const key=x+"/"+z;
    if(!tiles.has(key))tiles.set(key,{x,z,edges:[]});
    tiles.get(key)!.edges.push(edge);
  }
  return {map,uv:new Vector3(xMin,zMin,1/extent),tiles:[...tiles.values()],bridges};
}
