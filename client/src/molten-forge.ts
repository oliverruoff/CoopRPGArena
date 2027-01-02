import { ShaderMaterial, VertexData, type Mesh, type Geometry, type Scene } from "@babylonjs/core";

// Every point is in the rig's neutral pose. All pieces share one indexed,
// flat-shaded surface and one palette, including the animated emissive inlays.
export type V = [number, number, number];
type Ring = V[];
const add = (a: V, b: V): V => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a: V, b: V): V => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const mul = (a: V, n: number): V => [a[0]*n,a[1]*n,a[2]*n];
const cross = (a: V, b: V): V => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = (a: V) => mul(a, 1/(Math.hypot(...a) || 1));
const {sin,cos,PI} = Math;
function transform(p: V, rot?: V) {
  if (!rot) return (v: V) => add(p, v);
  const [a,b,c] = rot;
  return ([x,y,z]: V): V => {
    [y,z] = [y*cos(a)-z*sin(a), y*sin(a)+z*cos(a)];
    [x,z] = [x*cos(b)+z*sin(b), z*cos(b)-x*sin(b)];
    return add(p, [x*cos(c)-y*sin(c),y*cos(c)+x*sin(c),z]);
  };
}

export class Forge {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private joints: number[] = [];
  private weights: number[] = [];
  private palette = new Map<string, number[]>();

  private facet(b: number, c: string, a: V, d: V, e: V, g?: V) {
    const n = cross(sub(d,a),sub(e,a));
    const length = Math.hypot(...n);
    if (length < 1e-12) {
      if (g) this.tri(b,c,a,e,g);
      return;
    }
    const normal = mul(n, 1/length);
    let rgba = this.palette.get(c);
    if (!rgba) {
      const color = parseInt(c.slice(-6),16);
      rgba = [(color>>16)/255,((color>>8)&255)/255,(color&255)/255,c[0]==="!" ? 1 : 0];
      this.palette.set(c,rgba);
    }
    const start = this.positions.length/3;
    for (const point of g ? [a,d,e,g] : [a,d,e]) {
      this.positions.push(...point);
      this.normals.push(...normal);
      this.colors.push(...rgba);
      this.joints.push(b,0,0,0);
      this.weights.push(1,0,0,0);
    }
    this.indices.push(start,start+1,start+2);
    if (g) this.indices.push(start,start+2,start+3);
  }

  tri = (b:number,c:string,a:V,d:V,e:V) => this.facet(b,c,a,d,e);
  quad = (b:number,c:string,a:V,d:V,e:V,g:V) => this.facet(b,c,a,d,e,g);
  private join(b:number,c:string,a:Ring,d:Ring) {
    for(let i=0;i<a.length;i++){
      const j = (i+1)%a.length;
      this.quad(b,c,a[i],a[j],d[j],d[i]);
    }
  }
  private cap(b:number,c:string,ring:Ring) {
    for(let i=2;i<ring.length;i++) this.tri(b,c,ring[0],ring[i-1],ring[i]);
  }

  gem = (b:number,c:string,p:V,r:V,sides=8,rings=5,rot?:V) => {
    const point = transform(p,rot);
    let last:Ring=[];
    for (let j=0;j<=rings;j++) {
      const phi = PI*j/rings;
      const ring:Ring = [];
      for(let i=0;i<sides;i++){
        const a = 2*PI*i/sides;
        ring.push(point([r[0]*sin(phi)*cos(a),r[1]*cos(phi),r[2]*sin(phi)*sin(a)]));
      }
      if (j) this.join(b,c,last,ring);
      last = ring;
    }
  };

  box = (b:number,c:string,p:V,r:V,rot?:V) => {
    const point=transform(p,rot), [x,y,z]=r;
    const rect=(h:number)=>[point([-x,h,-z]),point([x,h,-z]),point([x,h,z]),point([-x,h,z])];
    const a=rect(-y), d=rect(y);
    this.join(b,c,a,d);
    this.cap(b,c,a);
    this.cap(b,c,d);
  };

  band = (b:number,c:string,p:V,r:V,taper=1,sides=10,rot?:V) => {
    const point=transform(p,rot);
    const a:Ring=[], d:Ring=[];
    for(let i=0;i<sides;i++) {
      const angle=2*PI*i/sides, x=r[0]*cos(angle), z=r[2]*sin(angle);
      a.push(point([x,-r[1],z]));
      d.push(point([x*taper,r[1],z*taper]));
    }
    this.join(b,c,a,d);
    this.cap(b,c,a);
    this.cap(b,c,d);
  };

  rod = (b:number,c:string,a:V,z:V,r1:number,r2=r1,sides=7) => {
    this.tube(b,c,[a,z],[r1,r2],sides,true);
  };
  pipe = (b:number,c:string,path:V[],radii:number[],sides=7) => {
    this.tube(b,c,path,radii,sides,false);
  };
  private tube(b:number,c:string,path:V[],radii:number[],sides:number,cap:boolean) {
    let last:Ring=[], across:V | undefined;
    for(let k=0;k<path.length;k++) {
      const p=path[k];
      const axis=unit(sub(path[k+1]??p,path[k-1]??p));
      const up=unit(cross(axis,across ?? (Math.abs(axis[0])<.9 ? [1,0,0] : [0,0,1])));
      across=unit(cross(up,axis));
      const ring:Ring=[];
      for(let i=0;i<sides;i++){
        const a=2*PI*i/sides;
        ring.push(add(p,mul(add(mul(across,cos(a)),mul(up,sin(a))),radii[k])));
      }
      if(k) this.join(b,c,last,ring);
      if(cap && (k===0 || k===path.length-1)) this.cap(b,c,ring);
      last=ring;
    }
  }

  bake() {
    const data=new VertexData();
    data.positions=this.positions;
    data.indices=this.indices;
    data.normals=this.normals;
    data.colors=this.colors;
    data.matricesIndices=this.joints;
    data.matricesWeights=this.weights;
    return data;
  }
}

// Sculpted planes get cool reflected light along the rim, hot under-light,
// and small high-contrast speculars. Luminous veins keep their palette in shadow.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
uniform mat4 world, view, viewProjection;
varying vec3 light;
#include<bonesDeclaration>
void main(){
  mat4 finalWorld = world;
  #include<bonesVertex>
  vec4 p = finalWorld * vec4(position,1.);
  vec3 n = normalize(mat3(finalWorld)*normal);
  vec3 eye = normalize(vec3(view[0][2],view[1][2],view[2][2])) * -1.;
  n *= dot(n,eye) < 0. ? -1. : 1.;
  vec3 l = normalize(vec3(-.59,1.,-.66));
  float key = max(0.,dot(n,l));
  float spec = pow(max(0.,dot(n,normalize(l+eye))),24.);
  float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  vec3 shade = vec3(.55,.48,.52) + vec3(.61,.61,.58)*key
    + vec3(.47,.17,.025)*max(0.,-n.y) + vec3(.11,.18,.26)*max(0.,n.x);
  // More contrast where plates meet under the jaw and breastplate.
  // The grazing light travels across a bevel when the wearer turns.
  float cavity = max(0.,-n.y)*.19 + .173*(1.-smoothstep(.07,.53,position.y));
  float back = max(0.,dot(n,normalize(vec3(.71,.337,.54))));
  #ifdef CRYPT
  vec3 bounce = vec3(.19,.62,1.);
  #else
  vec3 bounce = vec3(1.,.34,.08);
  #endif
  light = mix(color.rgb*(shade-.156-cavity+.113*key+.106*back*bounce)
    + .329*spec + rim*(.116+.367*back)*vec3(.67,.85,1.),
    color.rgb*1.09+vec3(.043,.023,.016),color.a);
  #ifdef CINEMATIC
  // Grazing light picks out the facets in the close shots. In the crypts
  // the blue window light replaces the reflected glow of the lava.
  float edge = max(0., dot(n,normalize(vec3(.76,.49,.53))));
  vec3 natural = vec3(.31,.28,.35) + vec3(.63,.62,.56)*key;
  natural += bounce*(.36*max(0.,-n.y)+.27*edge);
  light = mix(color.rgb*natural + .24*spec + rim*(.19+.57*edge)*bounce,
              color.rgb*(.81+.24*key)+.09*bounce, color.a);
  #endif
  gl_Position = viewProjection * p;
}`;
const fragmentSource = `
precision highp float;
varying vec3 light;
void main(){ gl_FragColor=vec4(light,1.); }`;

const surfaces = new WeakMap<Scene, Map<string, Geometry>>();
export function forgeBody(mesh:Mesh,kind:string,sculpt:(f:Forge,kind:string)=>void) {
  const scene=mesh.getScene();
  let cache=surfaces.get(scene);
  if (!cache) surfaces.set(scene,cache=new Map());
  const geometry=cache.get(kind);
  if (geometry && !geometry.isDisposed()) geometry.applyToMesh(mesh);
  else {
    const forge=new Forge();
    sculpt(forge,kind);
    forge.bake().applyToMesh(mesh);
    cache.set(kind,mesh.geometry!);
  }
  mesh.numBoneInfluencers=1;
  mesh.hasVertexAlpha=false;
  const shader=new ShaderMaterial(mesh.name,scene,{vertexSource,fragmentSource},{
    attributes:["position","normal","color"], uniforms:["world","view","viewProjection"],
    defines: [...(mesh.parent?.metadata?.cinematic ? ["#define CINEMATIC"] : []),
      ...(kind.startsWith("nx_") ? ["#define CRYPT"] : [])],
  });
  shader.backFaceCulling=false;
  mesh.material=shader;
}
