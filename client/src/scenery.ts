import { Mesh, ShaderMaterial, TransformNode, Vector3, VertexData } from "@babylonjs/core";

export type Point = [number,number,number];
const tau = Math.PI * 2;
const {sin,cos} = Math;

// An interleaved set of faces for each scenery layer. The handful of draws is
// independent of the number of planks, leaves, blades, and people in the crowd.
export class Scenery {
  private positions:number[]=[];
  private colors:number[]=[];
  private normals:number[]=[];
  private indices:number[]=[];
  billboard(c:number,p:Point,size:number){
    const k=this.positions.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      this.positions.push(...p);
      this.normals.push(x,y,0);
      this.colors.push((c>>16)/255,((c>>8)&255)/255,(c&255)/255,size);
    }
    this.indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  face(c:number, points:Point[], motion:number | number[]=0, normal?:Point) {
    const k=this.positions.length/3;
    if(!normal){
      const [a,b,d] = points;
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      normal=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
      const inv=1/(Math.hypot(...normal)||1);
      normal[0]*=inv; normal[1]*=inv; normal[2]*=inv;
    }
    for(let i=0;i<points.length;i++){
      this.positions.push(...points[i]);
      this.colors.push((c>>16)/255,((c>>8)&255)/255,(c&255)/255,typeof motion==="number"?motion:motion[i]);
      this.normals.push(...normal);
      if(i>=2)this.indices.push(k,k+i-1,k+i);
    }
  }
  cone(c:number,x:number,y:number,z:number,r:number,h:number,top=r,sides=8,motion=0,turn=0) {
    const at = (i:number,height:number,radius:number):Point => {
      const angle=i*tau/sides+turn;
      return [x+cos(angle)*radius,y+height,z+sin(angle)*radius];
    };
    const lid:Point[]=[];
    for(let i=0;i<sides;i++){
      const a=at(i,0,r),b=at(i+1,0,r),d=at(i,h,top);
      if(top>0)this.face(c,[a,d,at(i+1,h,top),b],motion);
      else this.face(c,[a,d,b],motion);
      lid.push(d);
    }
    if(top>0)this.face(c,lid,motion,[0,1,0]);
  }
  // Square-section strut aligned between arbitrary endpoints.
  beam(c:number,a:Point,b:Point,w:number,d=w,motion=0,tip=motion){
    const u=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const r=Vector3.Cross(u,Math.abs(u.y)>.99?Vector3.Forward():Vector3.Up()).normalize();
    const t=Vector3.Cross(u,r);
    const corner=(p:Point,i:number):Point=>{
      const x=i===1||i===2?w/2:-w/2,y=i>=2?d/2:-d/2;
      return [p[0]+x*r.x+y*t.x,p[1]+x*r.y+y*t.y,p[2]+x*r.z+y*t.z];
    };
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      this.face(c,[corner(a,i),corner(a,j),corner(b,j),corner(b,i)],[motion,motion,tip,tip]);
    }
    this.face(c,[0,1,2,3].map(i=>corner(b,i)),tip);
    this.face(c,[3,2,1,0].map(i=>corner(a,i)),motion);
  }
  create(root:TransformNode,material:ShaderMaterial,name:string) {
    const v=new VertexData();
    v.positions=this.positions; v.indices=this.indices; v.normals=this.normals; v.colors=this.colors;
    const mesh=new Mesh(root.name+"-"+name,root.getScene());
    v.applyToMesh(mesh);
    mesh.material=material;
    mesh.parent=root;
    mesh.isPickable=false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}
