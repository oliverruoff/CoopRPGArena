import { Color3, Constants, Mesh, MeshBuilder, Scene, ShaderMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from "@babylonjs/core";
import type { Battleground, BattlegroundTeam } from "./pvp-mode";
import { basinBanner, waveStandard } from "./emberfall-props";

const colors = {blue:"#227dff",red:"#ff253a",neutral:"#ffc05c",speed:"#53daff",restoration:"#66ff93",berserk:"#ff6426"};
const vertexSource=`
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 v;
void main(){
  gl_Position=worldViewProjection*vec4(position,1.);
  v=uv;
}`;

const circle = `
precision highp float;
varying vec2 v;
uniform vec3 tint;
uniform float time;
void main(){
  vec2 d=v-.5;
  float r=length(d)*2.;
  float a=atan(d.y,d.x);
  float glow=pow(max(0.,1.-r),2.);
  float halo=exp(-19.*abs(r-.78));
  float rim=exp(-145.*abs(r-.78))+.6*exp(-154.*abs(r-.86));
  float marks=pow(max(0.,cos(12.*a+time*1.8)),12.)*exp(-32.*abs(r-.68));
  float ramp=.8+.2*sin(time*3.);
  gl_FragColor=vec4(tint+vec3(.55)*(rim+marks),ramp*(.31*halo+rim+marks+glow*.85));
}`;

const streamer=`
precision highp float;
varying vec2 v;
uniform vec3 tint;
uniform float time;
void main(){
  float u=v.x;
  float y=abs(v.y*2.-1.+sin(13.*u-4.*time)*.13);
  float light=exp(-2.2*y*y)*(1.-smoothstep(.72,1.,y));
  float silk=.72+.12*cos(25.*u-11.*time)+.17*sin(y*20.+4.*time);
  gl_FragColor=vec4(tint+vec3(.32)*exp(-24.*y),light*silk*(1.-u));
}`;

function glow(scene:Scene,key:keyof typeof colors,fragmentSource:string) {
  const m=new ShaderMaterial("objective-"+key,scene,{vertexSource,fragmentSource},{
    attributes:["position","uv"], uniforms:["worldViewProjection","tint","time"],needAlphaBlending:true,
  });
  m.setColor3("tint",Color3.FromHexString(colors[key]));
  m.backFaceCulling=false;
  m.alphaMode=Constants.ALPHA_ADD;
  return m;
}

// A single batch of camera-facing flecks per item. Staff flecks drift out
// of the sampled ribbon, shrine flecks spiral upwards from the ground seal.
function sparks(scene:Scene,parent:TransformNode,key:keyof typeof colors,count:number,trail=false) {
  const mesh=new Mesh("emberfall-sparks-"+key,scene);
  const data=new VertexData();
  const positions=new Float32Array(count*12), uv:number[]=[], phases:number[]=[], indices:number[]=[];
  for(let i=0;i<count;i++) {
    const n=i*4;
    uv.push(0,0,1,0,1,1,0,1);
    for(let j=0;j<4;j++) phases.push(i*.618,0);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  data.positions=positions;
  data.uvs=uv;
  data.uvs2=phases;
  data.indices=indices;
  data.applyToMesh(mesh,true);
  const mat=new ShaderMaterial("emberfall-flecks",scene,{
    vertexSource:`
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv,uv2;
      uniform mat4 world,view,projection;
      uniform float age;
      varying vec2 v;
      varying float strength;
      void main(){
        vec4 p=view*world*vec4(position,1.);
        float life=fract(uv2.x+age);
        strength=smoothstep(0.,.1,life)*(1.-smoothstep(.52,1.,life));
        v=uv*2.-1.;
        p.xy+=v*(.074+.046*strength);
        gl_Position=projection*p;
      }`,
    fragmentSource:`
      precision highp float;
      uniform vec3 tint;
      varying vec2 v;
      varying float strength;
      void main(){
        vec2 p=abs(v);
        float distance=length(v);
        float core=exp(-4.*distance);
        float ray=exp(-22.*min(p.x,p.y))*(1.-distance);
        gl_FragColor=vec4(tint+vec3(core),strength*max(0.,core+ray*.5));
      }`
  },{attributes:["position","uv","uv2"],uniforms:["world","view","projection","tint","age"],needAlphaBlending:true});
  mat.setColor3("tint",Color3.FromHexString(colors[key]));
  mat.backFaceCulling=false;
  mat.alphaMode=Constants.ALPHA_ADD;
  mesh.material=mat;
  mesh.onDisposeObservable.addOnce(()=>mat.dispose());
  mesh.parent=parent;
  mesh.isPickable=false;
  const origin=Vector3.Zero();
  return (time:number,path?:Vector3[])=>{
    const age=time*(trail ? .8 : .43);
    mat.setFloat("age",age);
    for(let i=0;i<count;i++) {
      const t=(i*.618+age)%1;
      const angle=i*2.42+time*1.52;
      if(path) {
        const index=t*(path.length-1), j=Math.floor(index);
        Vector3.LerpToRef(path[j],path[j+1],index-j,origin);
      }
      const r=trail ? .13+t*.37 : .64+.21*Math.sin(i+time);
      const x=origin.x+r*Math.sin(angle);
      const z=origin.z+r*Math.cos(angle);
      const y=origin.y+(trail ? .3*Math.cos(angle+time)-t*.63 : t*2.05);
      for(let j=12*i;j<12*i+12;j+=3) {
        positions[j]=x;positions[j+1]=y;positions[j+2]=z;
      }
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind,positions,true);
  };
}

// The ribbon samples the actual motion of the staff. Turning corners leaves
// a curve behind the runner. A handoff resets the history to the new staff.
function tail(scene:Scene,parent:TransformNode,team:BattlegroundTeam) {
  const ribbon=new Mesh("emberfall-trail-"+team,scene);
  ribbon.parent=parent;
  ribbon.isPickable=false;
  const ink=glow(scene,team,streamer);
  ribbon.material=ink;
  const data=new VertexData(), count=22;
  const path=Array.from({length:count},()=>Vector3.Zero());
  const shimmer=sparks(scene,ribbon,team,32,true);
  const anchor=new Vector3(0,1.42,1.14), start=Vector3.Zero();
  const coords=new Float32Array(count*6);
  const uv:number[]=[], indices:number[]=[];
  for(let i=0;i<count;i++) {
    const n=i*2,t=i/(count-1);
    uv.push(t,0,t,1);
    if(i>0) indices.push(n-2,n-1,n,n,n-1,n+1);
  }
  data.positions=coords; data.uvs=uv; data.indices=indices;
  data.applyToMesh(ribbon,true);
  let holder:string|null=null, last=0;
  return (time:number,id:string|null,pole:TransformNode)=>{
    if(!id){holder=null;ribbon.setEnabled(false);return;}
    Vector3.TransformCoordinatesToRef(anchor,pole.computeWorldMatrix(true),start);
    if(holder!==id || Vector3.DistanceSquared(path[0],start)>100) {
      for(const p of path) p.copyFrom(start);
      holder=id;
    } else if(time-last>.028) {
      for(let j=count-1;j>0;j--) path[j].copyFrom(path[j-1]);
      last=time;
    }
    path[0].copyFrom(start);
    if(Vector3.DistanceSquared(path[0],path[count-1])<.08){
      ribbon.setEnabled(false);
      return;
    }
    ribbon.setEnabled(true);
    let nx=1, nz=0;
    for(let i=0;i<count;i++) {
      const t=i/(count-1), p=path[i];
      const width=.54*(1.-t*.6);
      const before=path[Math.max(0,i-1)], after=path[Math.min(count-1,i+1)];
      const dx=after.x-before.x, dz=after.z-before.z, span=Math.hypot(dx,dz);
      if(span>.001){nx=dz/span;nz=-dx/span;}
      const bend=Math.sin(11.*t-time*5.)*t*.21;
      const y=p.y+.14*Math.sin(t*7.-time*6.)-.36*t;
      // Sweeping across the path avoids folding the ribbon into itself
      // when the runner moves horizontally across the screen.
      const twist=.34+.075*Math.cos(8*t-time*3);
      const k=6*i;
      coords[k]=p.x+nx*(bend-twist); coords[k+1]=y-width; coords[k+2]=p.z+nz*(bend-twist);
      coords[k+3]=p.x+nx*(bend+twist); coords[k+4]=y+width; coords[k+5]=p.z+nz*(bend+twist);
    }
    ribbon.updateVerticesData(VertexBuffer.PositionKind,coords,true);
    shimmer(time,path);
    ink.setFloat("time",time);
  };
}

export function objectives(scene:Scene,root:TransformNode,models:Map<string,TransformNode>) {
  const tails=models.has("blue") ? {blue:tail(scene,root,"blue"),red:tail(scene,root,"red")} : undefined;
  const banners=new Map<string,ReturnType<typeof basinBanner>>();
  const items:{kind:string;node:TransformNode;shimmer:ReturnType<typeof sparks>}[]=[];
  const marks=new Map<string,Mesh>();
  function outline(id:string,key:keyof typeof colors,x:number,y:number,z:number,radius:number,time:number,active:boolean) {
    let mesh=marks.get(id);
    if(!mesh) {
      mesh=MeshBuilder.CreateGround("emberfall-sigil-"+id,{width:2*radius,height:2*radius},scene);
      mesh.parent=root;
      mesh.isPickable=false;
      mesh.material=glow(scene,key,circle);
      marks.set(id,mesh);
    }
    if(mesh.metadata!==key) {
      mesh.metadata=key;
      (mesh.material as ShaderMaterial).setColor3("tint",Color3.FromHexString(colors[key]));
    }
    mesh.position.set(x,y+.13,z);
    mesh.setEnabled(active);
    (mesh.material as ShaderMaterial).setFloat("time",time);
  }
  return (bg:Battleground,actors:Map<string,TransformNode>,time:number)=>{
    for(const base of bg.bases??[]) {
      if(!banners.has(base.id)) banners.set(base.id,basinBanner(scene,root,base.id));
      const team=base.attacker??base.owner??"neutral";
      banners.get(base.id)!(time,team,!!base.attacker,base);
      outline(base.id,team,base.x,base.y,base.z,5.75,time,true);
    }
    for(const flag of bg.flags) {
      const pole=models.get(flag.team)!;
      const carrier=flag.carrierId ? actors.get(flag.carrierId) : undefined;
      const active=flag.state!=="resetting" && (!flag.carrierId || !!carrier?.isEnabled());
      if(carrier) {
        const angle=carrier.rotation.y;
        const height=carrier.scaling.y;
        pole.position.set(carrier.position.x+.245*Math.sin(angle)*height,carrier.position.y+.74*height,carrier.position.z+.245*Math.cos(angle)*height);
        pole.rotation.set(.14+.032*Math.sin(time*6.),angle+.94,.045);
        pole.scaling.setAll(1.38);
      } else {
        pole.position.set(flag.x,flag.y,flag.z);
        pole.rotation.set(0,1.44+.14*Math.sin(time*1.7),0);
        pole.scaling.setAll(flag.state==="home"?2.5:1.75);
      }
      pole.setEnabled(active && waveStandard(pole,time,!!carrier));
      tails?.[flag.team](time,active && carrier ? flag.carrierId:null,pole);
      outline(flag.team,flag.team,flag.x,flag.y,flag.z,flag.state==="home"?3.8:2.25,time,active && !carrier);
    }
    bg.pickups.forEach((buff,i)=>{
      if(items[i]?.kind!==buff.kind) {
        items[i]?.node.dispose();
        marks.get("rune"+i)?.dispose(false,true);
        marks.delete("rune"+i);
        const node=models.get(buff.kind)!.clone("emberfall-"+buff.kind+i,root)!;
        items[i]={kind:buff.kind,node,shimmer:sparks(scene,node,buff.kind,17)};
      }
      const {node:item,shimmer}=items[i];
      const active=buff.remaining<=0;
      item.setEnabled(active);
      if(active) {
        item.position.set(buff.x,buff.y+.18+.13*Math.sin(2.6*time+i),buff.z);
        item.rotation.y=time*1.24+i;
        item.rotation.z=.082*Math.sin(2*time+i);
        shimmer(time+i);
      }
      outline("rune"+i,buff.kind,buff.x,buff.y,buff.z,2.1,time,active);
    });
  };
}
