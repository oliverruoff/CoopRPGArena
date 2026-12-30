import { Mesh, type Scene, VertexData } from "@babylonjs/core";

// Static dimensions sent with the arena. All overlays and the temple itself
// use the same planar faces as the collision and sight model on the server.
export type Terraces = {
  center:number; halfWidth:number; halfDepth:number; ramp:number; height:number;
  wardRadius:number; period:number; protection:number;
};
type XYZ = { x:number; y:number; z:number };

export function wardZ(t:Terraces, elapsed:number) {
  return Math.floor(elapsed / t.period) % 2 ? -t.center : t.center;
}
export function terraceHeight(t:Terraces, x:number, z:number) {
  const offset=Math.min(t.halfWidth-Math.abs(x),t.halfDepth-Math.abs(Math.abs(z)-t.center));
  return Math.max(0, Math.min(t.height,offset*t.height/t.ramp));
}

// Earliest hit on either solid terrace (or Infinity). The sloped faces form
// four half-planes and the fifth is the flat summit. Also used for pointer rays.
export function terraceHit(t:Terraces, a:XYZ, b:XYZ, lift = 0) {
  const ay=a.y+lift, by=b.y+lift;
  if (Math.min(ay,by)>t.height) return Infinity;
  const u=ay*t.ramp/t.height, v=by*t.ramp/t.height;
  let hit=Infinity;
  for (const z of [-t.center,t.center]) {
    let near=0, far=1;
    const clip=(start:number,end:number)=>{
      if(start>0 && end>0) return false;
      if(start>0) near=Math.max(near,start/(start-end));
      else if(end>0) far=Math.min(far,start/(start-end));
      return near<=far;
    };
    if (clip(ay-t.height,by-t.height)
        && clip(u+a.x-t.halfWidth,v+b.x-t.halfWidth) && clip(u-a.x-t.halfWidth,v-b.x-t.halfWidth)
        && clip(u+a.z-z-t.halfDepth,v+b.z-z-t.halfDepth) && clip(u-a.z+z-t.halfDepth,v-b.z+z-t.halfDepth))
      hit=Math.min(hit,near);
  }
  return hit;
}

export function terraceSurface(scene:Scene,t:Terraces,name:string) {
  const mesh=new Mesh(name,scene);
  const positions:number[]=[], indices:number[]=[];
  function panel(...corners:number[]) {
    const n=positions.length/3;
    positions.push(...corners);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  function flat(x:number,z:number,u:number,v:number,y=0) {
    panel(x,y,z, u,y,z, u,y,v, x,y,v);
  }
  const w=t.halfWidth, top=w-t.ramp, h=t.height, inner=t.center-t.halfDepth;
  flat(-24,-inner,24,inner);
  for(const sign of [-1,1]){
    const a=sign*inner, b=sign*(t.center+t.halfDepth);
    const c=a+sign*t.ramp, d=b-sign*t.ramp;
    flat(-24,b,24,sign*24);
    flat(-24,a,-w,b);
    flat(w,a,24,b);
    flat(-top,c,top,d,h);
    panel(-w,0,a, w,0,a, top,h,c, -top,h,c);
    panel(-w,0,b, w,0,b, top,h,d, -top,h,d);
    for(const side of [-1,1]) panel(side*w,0,a, side*w,0,b, side*top,h,d, side*top,h,c);
  }
  const data=new VertexData();
  data.positions=positions;
  data.indices=indices;
  data.applyToMesh(mesh);
  mesh.isPickable=false;
  return mesh;
}
