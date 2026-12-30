import { Mesh, Vector3, VertexData, type Scene } from "@babylonjs/core";

// Static triangles from the actual ground, tunnels and buildings. Screen rays
// must see the current floor even where several floors share one x/z position.
const size = 10;
const cell = (x:number) => Math.floor(x/size);
const key = (x:number,z:number) => x + 2048*z;
export class EmberfallSurface {
  private bins = new Map<number,number[]>();
  private faces: number[] = [];

  add(positions:Float32Array, indices:Uint32Array) {
    for(let i=0;i<indices.length;i+=3) {
      const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
      const x=positions[a], y=positions[a+1], z=positions[a+2];
      const bx=positions[b], bz=positions[b+2], cx=positions[c], cz=positions[c+2];
      const startX=cell(Math.min(x,bx,cx)), endX=cell(Math.max(x,bx,cx));
      const startZ=cell(Math.min(z,bz,cz)), endZ=cell(Math.max(z,bz,cz));
      if(startX>30 || endX< -28 || startZ>44 || endZ< -44) continue;
      const offset=this.faces.length;
      this.faces.push(x,y,z,bx-x,positions[b+1]-y,bz-z,cx-x,positions[c+1]-y,cz-z);
      for(let u=startX;u<=endX;u++) for(let v=startZ;v<=endZ;v++) {
        const id=key(u,v);
        if(!this.bins.has(id)) this.bins.set(id,[]);
        this.bins.get(id)!.push(offset);
      }
    }
  }

  private candidates(x:number,z:number,tx:number,tz:number,visit:(bin:number[])=>void) {
    const x0=cell(Math.min(x,tx)),x1=cell(Math.max(x,tx));
    const z0=cell(Math.min(z,tz)),z1=cell(Math.max(z,tz));
    for(let u=x0;u<=x1;u++) for(let v=z0;v<=z1;v++) {
      const bin=this.bins.get(key(u,v));
      if(bin) visit(bin);
    }
  }

  trace(o:Vector3,d:Vector3,range:number,groundOnly=false) {
    const f=this.faces;
    let nearest=range, face=-1;
    this.candidates(o.x,o.z,o.x+d.x*range,o.z+d.z*range,bin=>{
      for(const i of bin) {
        const ax=f[i+3],ay=f[i+4],az=f[i+5],bx=f[i+6],by=f[i+7],bz=f[i+8];
        const px=d.y*bz-d.z*by,py=d.z*bx-d.x*bz,pz=d.x*by-d.y*bx;
        const det=px*ax+py*ay+pz*az;
        if(Math.abs(det)<1e-7) continue;
        const x=o.x-f[i],y=o.y-f[i+1],z=o.z-f[i+2];
        const u=(x*px+y*py+z*pz)/det;
        if(u<0 || u>1) continue;
        const qx=y*az-z*ay,qy=z*ax-x*az,qz=x*ay-y*ax;
        const v=(d.x*qx+d.y*qy+d.z*qz)/det;
        if(v<0 || u+v>1) continue;
        const t=(bx*qx+by*qy+bz*qz)/det;
        if(t>.02 && t<nearest) { nearest=t; face=i; }
      }
    });
    // A touch hitting a wall or the underside of a tunnel must not select
    // a floor behind it. Use the same slope limit as the placement mesh.
    if (groundOnly && face >= 0) {
      const a=Vector3.FromArray(f,face+3), b=Vector3.FromArray(f,face+6);
      if (Vector3.Cross(a,b).normalize().y < .55) return range;
    }
    return nearest;
  }

  // Snap the interpolated X/Z to the visible triangle on the server's floor.
  // The derivatives also tilt the contact shadow when climbing a ramp.
  footing(x:number,z:number,y:number) {
    const f=this.faces;
    // The interpolated height can be mid-fall. Fit the feet to small mesh
    // details without snapping back up to a ramp or down to its landing.
    let height=y, dx=0, dz=0, nearest=.35;
    for (const i of this.bins.get(key(cell(x),cell(z))) ?? []) {
      const ax=f[i+3],ay=f[i+4],az=f[i+5],bx=f[i+6],by=f[i+7],bz=f[i+8];
      const det=az*bx-ax*bz;
      if(det<1e-6) continue;
      const u=((z-f[i+2])*bx-(x-f[i])*bz)/det;
      const v=((x-f[i])*az-(z-f[i+2])*ax)/det;
      if(u<0 || v<0 || u+v>1) continue;
      const h=f[i+1]+ay*u+by*v;
      if(Math.abs(h-y)>=nearest) continue;
      const sx=(az*by-ay*bz)/det, sz=(ay*bx-ax*by)/det;
      if(sx*sx+sz*sz>.7) continue;
      height=h; nearest=Math.abs(h-y); dx=sx; dz=sz;
    }
    return {height,dx,dz};
  }

  groundMesh(scene:Scene,x:number,y:number,z:number,reach:number) {
    const mesh=new Mesh("emberfall-placement",scene);
    const data=new VertexData(), p:number[]=[], indices:number[]=[];
    const seen=new Set<number>(), f=this.faces;
    this.candidates(x-reach,z-reach,x+reach,z+reach,bin=>{
      for(const i of bin) {
        if(seen.has(i) || Math.abs(f[i+1]-y)>12) continue;
        seen.add(i);
        const a=Vector3.FromArray(f,i+3),b=Vector3.FromArray(f,i+6);
        if(Vector3.Cross(a,b).normalize().y<.55) continue;
        const n=p.length/3, o=Vector3.FromArray(f,i);
        p.push(...o.asArray(),...o.add(a).asArray(),...o.add(b).asArray());
        indices.push(n,n+1,n+2);
      }
    });
    data.positions=p; data.indices=indices;
    data.applyToMesh(mesh);
    mesh.isPickable=false;
    return mesh;
  }
}
export const emberfallSurface = new EmberfallSurface();
