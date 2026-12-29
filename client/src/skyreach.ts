import { Constants, Mesh, MeshBuilder, RawTexture, Scene, ShaderMaterial, Texture, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import type { PvpState } from "./pvp-mode";
import { grassPixel, sceneryPixel, sceneryVertex, skyPixel, surfaceVertex } from "./skyreach-shaders";

type Point = [number,number,number];
const tau = Math.PI * 2;
const {sin,cos} = Math;
const earth = 0x684431, oak = 0x93542b, wood = 0x5b3021, coal = 0x342939, brass = 0xd89238, gilt = 0xffca65;
const cream = 0xffdf98;
const radial = (a:number,r:number,y:number):Point => [cos(a)*r,y,sin(a)*r];

// An interleaved set of faces for each scenery layer. The handful of draws is
// independent of the number of planks, leaves, blades, and people in the crowd.
class Scenery {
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
    const mesh=new Mesh("skyreach-"+name,root.getScene());
    v.applyToMesh(mesh);
    mesh.material=material;
    mesh.parent=root;
    mesh.isPickable=false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}

export function buildSkyreach(scene:Scene,arena:NonNullable<PvpState["arena"]>,low:boolean) {
  const root=new TransformNode("skyreach",scene);
  let seed=82711;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const texture=RawTexture.CreateLuminanceTexture(Uint8Array.from({length:256*256},()=>rand()*256),256,256,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;
  const shader=(name:string,vertexSource:string,fragmentSource:string,scenery=false)=>{
    const material=new ShaderMaterial("skyreach-"+name,scene,{vertexSource,fragmentSource},{
      attributes:scenery?["position","normal","color"]:["position"],
      uniforms:["worldViewProjection","cameraPosition","time","edge","pillar","gate","fighter","reduced"],
      samplers:["grain"]
    });
    material.setTexture("grain",texture);
    material.backFaceCulling=false;
    return material;
  };
  const field=shader("meadow",surfaceVertex,grassPixel);
  const post=arena.pillars[0];
  field.setFloat("edge",arena.radius).setVector3("pillar",new Vector3(Math.abs(post.x),Math.abs(post.z),post.radius));
  const floor=MeshBuilder.CreateGround("skyreach-floor",{width:arena.radius*2+.2,height:arena.radius*2+.2},scene);
  floor.parent=root; floor.material=field; floor.isPickable=false;
  const paint=shader("stone",sceneryVertex,sceneryPixel,true);
  // Babylon sorts opaque meshes by material creation order. Fill the depth
  // buffer first so the sky shader runs only where the island leaves a gap.
  const backdrop=shader("cloud-sea",surfaceVertex,skyPixel);
  const sky=MeshBuilder.CreateSphere("skyreach-sky",{diameter:480,segments:12},scene);
  sky.parent=root; sky.material=backdrop; sky.isPickable=false;
  const land=new Scenery(),grass=new Scenery(),fort=new Scenery(),pillars=new Scenery();
  // Detail is a single optional batch. Switching quality never rebuilds
  // geometry, changes collision silhouettes or compiles a new shader.
  const detail=new Scenery();
  const gleam=new Scenery();
  const halo=new ShaderMaterial("skyreach-crystals",scene,{
    vertexSource:`precision highp float;
      attribute vec3 position,normal;
      attribute vec4 color;
      uniform mat4 view,projection;
      uniform float time;
      varying vec3 tint;
      varying vec2 uv;
      void main(){
        vec4 v=view*vec4(position,1.);
        float s=1.+.085*sin(time*2.7+position.z);
        v.xy+=normal.xy*s*color.a;
        tint=color.rgb;
        uv=normal.xy;
        gl_Position=projection*v;
      }`,
    fragmentSource:`precision highp float;
      varying vec3 tint;
      varying vec2 uv;
      void main(){
        float glow=pow(max(0.,1.-length(uv)),2.8);
        float flare=pow(max(0.,1.-length(uv*vec2(1.,23.))),2.);
        gl_FragColor=vec4(tint*(glow*.52+flare*.22),1.);
      }`,
  },{attributes:["position","normal","color"],uniforms:["view","projection","time"],needAlphaBlending:true});
  halo.alphaMode=Constants.ALPHA_ONEONE;
  halo.backFaceCulling=false;
  halo.disableDepthWrite=true;

  // Inverted, banded sandstone spires vanish into the mist. Concentric skirts
  // slightly overlap, so the caps never show through jagged cliff edges.
  function island(x:number,y:number,z:number,r:number,main=false){
    const sides=main?80:13;
    const notches=Array.from({length:sides},()=>.89+rand()*.21);
    function band(tint:number,base:number,top:number,w:number,u:number,smooth=false){
      const point=(i:number,dy:number,width:number,trim:boolean):Point=>{
        const angle=i*tau/sides;
        const radius=r*width*(trim?1:notches[i%sides]);
        return [x+cos(angle)*radius,y+dy*r,z+sin(angle)*radius];
      };
      for(let i=0;i<sides;i++){
        const a=point(i,top,u,smooth),b=point(i+1,top,u,smooth);
        land.face(tint,[point(i,base,w,false),a,b,point(i+1,base,w,false)]);
        if(!main&&top===0)land.face(0x87b946,[a,b,[x,y,z]],0,[0,1,0]);
      }
    }
    band(0x40384b,-1.7,-.85,.04,.48);
    band(0x624251,-.85,-.46,.48,.82);
    band(0x8d5b48,-.46,-.28,.82,.91);
    band(0xbd8354,-.28,-.103,.91,1);
    band(0x4c7036,-.103,-.042,1,1.015);
    band(0x77a931,-.042,0,1.015,1,main);
    if(main)return;
    for(let i=0;i<4;i++){
      const a=rand()*tau;
      land.cone(0x755263,x+cos(a)*r*.58,y-r*1.53,z+sin(a)*r*.58,.001,r*1.32,r*.30,6);
      for(let vine=0;vine<(low?0:5);vine++){
        const theta=a+vine*.099,rx=cos(theta)*r,rz=sin(theta)*r;
        const drop=r*(.28+.32*sin(37*theta));
        if(drop<.13)continue;
        detail.beam(0x698930,[x+rx*.87,y+.06,z+rz*.87],[x+rx*1.06,y-.09,z+rz*1.06],.24,.13);
        detail.cone(0x5d7823,x+rx*1.06,y-drop,z+rz*1.06,.02,drop,.15,4);
      }
    }
  }
  function tree(x:number,y:number,z:number,s:number,layer=land){
    const at=(u:number,v:number,w:number):Point=>[x+u*s,y+v*s,z+w*s];
    layer.beam(wood,at(0,-.08,0),at(.12,1,0),.24*s);
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      const p=at(.62*cos(a)+.11,1.17+.28*rand(),.6*sin(a));
      layer.beam(earth,at(.11,.74,0),p,.115*s);
      layer.cone(0x477331,p[0],p[1]-.1*s,p[2],.2*s,.37*s,.77*s,low?4:7);
      layer.cone([0x83a820,0xa9bf33,0x699526][i%3],p[0],p[1]+.27*s,p[2],.77*s,.53*s,.28*s,low?4:7);
    }
    layer.cone(0xb9c941,x,y+1.79*s,z,.77*s,.52*s,.2*s);
  }
  island(0,-.012,0,arena.radius,true);
  // Bands of floating islands stagger in height to give parallax at low tilt.
  const islandCount=low?12:21;
  for(let i=0;i<islandCount;i++){
    const angle=(i+.52)*tau/islandCount;
    const distance=i%2?34+rand()*9:48+rand()*20;
    const x=cos(angle)*distance,z=sin(angle)*distance;
    const y=i%2?-6-rand()*12:-4+rand()*14;
    const r=(i%2?3:5)+rand()*4.4;
    island(x,y,z,r);
    if(i%3!==0)tree(x,y,z,r*.36);
    if(!low||i%2===0||i%3===0)tree(x+r*.51,y,z+r*.17,r*.18,i%3===0?land:detail);
    for(let k=0;k<(low?3:8);k++){
      const a=angle+k*2.36;
      const size=r*(.11+.074*cos(7*a));
      detail.cone(k%2===0?0x759226:0xb8c33e,x+r*.69*cos(a),y,z+r*.69*sin(a),size,size*.68,size*.37,low?4:7);
    }
    // White streaks down the face of each waterfall.
    if(i%3===0)continue;
    land.cone(0x69d8eb,x-.47*r*cos(angle),y+.056,z-.47*r*sin(angle),r*.41,.036,r*.41,14,2);
    const drop=(t:number,u:number):Point=>[
      x-cos(angle)*(r*(.75+.48*(1-Math.exp(-t*8)))+t*1.18)+sin(angle)*u,
      y+.12-t*t*25,
      z-sin(angle)*(r*(.75+.48*(1-Math.exp(-t*8)))+t*1.18)-cos(angle)*u];
    for(let stream=0;stream<7;stream++) {
      const u=(stream-3)*r*.061,len=.74+rand()*.26;
      for(let j=0;j<7;j++){
        const a=j*len/7,b=(j+1)*len/7;
        land.face(stream%3?0x69d8eb:0xc2ffff,[drop(a,u),drop(b,u),drop(b,u+r*.067),drop(a,u+r*.067)],2);
      }
    }
  }
  // A small flock banks over the sea of clouds. Vertical displacement is
  // weighted at the wingtips so each bird has a distinct flapping phase.
  for(let i=0;i<(low?5:9);i++){
    const a=1.89+.08*i,r=33+2.25*sin(i*8);
    const x=cos(a)*r,z=sin(a)*r,y=6.9+1.14*cos(3*i);
    for(const side of [-1,1]){
      land.face(0x473b4b,[[x,y,z-.19],[x+.42*side,y+.18,z-.06],[x+.95*side,y+.08,z+.13],
        [x+.42*side,y+.09,z+.06],[x,y,z+.13]], [7,7.46,8,7.46,7],[0,1,0]);
    }
  }

  // Woven swallowtail standards with gold hems. The fly ripples while the
  // hoist stays anchored to the mast, even on the mobile quality tier.
  function pennant(x:number,y:number,z:number,a:number,w:number,h:number,tint:number){
    function at(t:number,v:number):Point{
      const k=t*(1-Math.min(v,1-v)*.48*t);
      return [x+cos(a)*w*k,y-v*h-.21*t,z+sin(a)*w*k];
    }
    const rows=[0,.092,.45,.55,.908,1];
    for(let i=0;i<8;i++){
      const l=i/8,r=(i+1)/8;
      for(let j=1;j<rows.length;j++){
        const t=rows[j-1],b=rows[j];
        const c=j===1||j===5||j===3&&i>=1&&i<=4||i===2?gilt:tint;
        fort.face(c,[at(l,t),at(r,t),at(r,b),at(l,b)],[l,r,r,l],[.3,.77,.41]);
      }
    }
  }

  // Four ritual columns. Their collision circles are supplied by the server.
  // Bronze chevrons, leather bindings, sun crowns and distinct gem colours
  // make each corner readable when the player turns their camera.
  arena.pillars.forEach(({x,z,radius},i)=>{
    const gem=[0x3be4e6,0x9acfff,0xff8840,0xff4961][i];
    const drum=(c:number,y:number,r:number,h:number,top=r,motion=0,sides=low?12:16)=>
      pillars.cone(c,x,y,z,r*radius,h,top*radius,sides,motion);
    drum(0x584238,0,1,.31,.98);
    drum(0xbc8a58,.31,.995,.18,.88);
    drum(wood,.48,.83,3.47,.69);
    for(let j=0;j<12;j++){
      const a=j*tau/12;
      const at=(h:number,r:number,tilt=0):Point=>[x+cos(a+tilt)*r,h,z+sin(a+tilt)*r];
      pillars.beam(j%2?oak:0xa96a37,at(.5,1.05),at(3.96,.89),.55,.25);
      if(!low){
        detail.beam(brass,at(1.46,1.17,-.25),at(1.68,1.15),.067);
        detail.beam(brass,at(1.68,1.15),at(1.46,1.17,.25),.067);
      }
      if(j%2===0){
        pillars.beam(coal,at(.55,1.20),at(3.53,1.036),.145,.122);
        pillars.cone(cream,...at(3.88,1.06),.165,.88,0,6);
        pillars.cone(gilt,...at(2.42,1.06),.15,.22,.11,6);
      }
    }
    for(const [height,r] of [[.63,.93],[1.16,.90],[2.25,.84],[3.3,.81]]){
      drum(coal,height,r,.22);
      if(!low) drum(brass,height+.04,r+.008,.053);
      drum(gilt,height+.174,r+.013,.033);
    }
    drum(0x6a4837,3.51,.82,.44,.98);
    drum(0xf4af4f,3.93,.99,.14);
    drum(coal,4.07,.89,.12,.76);
    drum(brass,4.19,.67,.092,.63);
    drum(0x59332c,4.28,.58,.20,.47);
    drum(0x381e31,4.48,.46,.035);
    drum(gem,4.5,.02,.66,.36,3,6);
    drum(gem,5.16,.36,.83,.005,3,6);
    gleam.billboard(gem,[x,5.16,z],1.9);
    for(let j=0;j<6;j++){
      const a=j*tau/6;
      pillars.cone(gilt,x+cos(a)*.69,4.43,z+sin(a)*.69,.13,.69,0,5);
    }
  });

  // Twin gatehouses with iron-bound oak portcullises. Players emerge just
  // inside the play boundary, facing down the central dirt path.
  for(const side of [-1,1]){
    const team=side<0?0x216fbe:0xc22c24;
    const x=side*20.55;
    for(const z of [-4.6,4.6]){
      fort.cone(earth,x,0,z,.97,4.45,.78,10);
      fort.cone(wood,x,4.44,z,.84,1.24,.66,10);
      fort.cone(team,x,5.68,z,1.51,1.28,.15,10);
      fort.cone(gilt,x,6.94,z,.21,.76,.006);
      for(const y of [.5,1.06,3.73,5.35])fort.cone(brass,x,y,z,.99-y*.036,.18);
      fort.cone(wood,x,6.72,z,.075,2.4);
      pennant(x,9,z,.35,2.62,1.14,team);
    }
    fort.beam(wood,[x,4.77,-4.75],[x,4.77,4.75],.91,.54);
    fort.beam(brass,[x,5,-4.75],[x,5,4.75],1.015,.15);
    for(let i=-6;i<=6;i++){
      const z=i*.61;
      fort.beam(wood,[x,.28,z],[x,4.53,z],.257,.248,5);
      fort.cone(coal,x,-.1,z,.001,.57,.239,5,5);
    }
    for(const y of [.96,3.47])fort.beam(brass,[x,y,-3.93],[x,y,3.93],.4,.15,5);
  }
  for(let i=0;i<72;i++){
    const a=i*tau/72,b=(i+1)*tau/72;
    if(Math.abs(sin(a+.038))<.20)continue;
    const hill=Math.abs(cos(a))<.42;
    const h=hill?1.13:1.04+rand()*.78;
    fort.cone(i%2?earth:oak,...radial(a,21.32,-.17),.25,h+.26,.216,7);
    fort.cone(brass,...radial(a,21.32,h-.13),.27,.14);
    fort.beam(wood,radial(a,21.37,.42),radial(b,21.37,.42),.14);
    fort.beam(earth,radial(a,21.37,.78),radial(b,21.37,.78),.18);
    if(!hill) {
      if(i%4===0){
        fort.cone(wood,...radial(a,21.7,0),.14,3.98);
        const [x,y,z]=radial(a,21.7,3.86);
        pennant(x,y,z,a+1.55,2.45,1.16,cos(a)<0?0x377bc0:0xc73a2a);
      }
      continue;
    }
    // Stadium seating follows the curvature of the cliff rather than a wall.
    for(let row=0;row<(low?2:3);row++){
      const r=22+row*1.2,y=.68*row+.41;
      fort.beam(row%2?oak:wood,radial(a,r,y),radial(b,r,y),1.27,.44);
      const n=low?1:2;
      for(let j=0;j<n;j++){
        const crowd=!low&&(row===1||j===1)?detail:fort;
        const theta=a+(.5+j)*(b-a)/n;
        const [x,base,z]=radial(theta,r,y+.15);
        const cloth=[0xc82f3d,0x1870a3,0xe79739,0x613f72,0x41b299][Math.floor(rand()*5)];
        const skin=rand()<.52?0xffba78:0xab6641;
        const height=.55+rand()*.34;
        const sides=low?4:6;
        crowd.cone(cloth,x,base,z,.21,height,.32,sides,4);
        crowd.cone(skin,x,base+height,z,.21,.32,.187,sides,4);
        crowd.cone(rand()>.54?coal:brass,x,base+height+.27,z,.228,.2,.13,sides,4);
        for(const s of [-1,1]) {
          const shoulder=radial(theta+s*.009,r,base+height-.16);
          const hand=radial(theta+s*.018,r-.33,base+height+rand()*.68);
          crowd.beam(cloth,shoulder,hand,.119,.13,4,6);
          if(!low) crowd.cone(skin,...hand,.096,.18,.09,5,6);
        }
      }
    }
    fort.beam(earth,radial(a,24.38,-1.56),radial(a,24.38,1.75),.36);
    fort.beam(wood,radial(a,20.36,-4.32),radial(a,24.38,1.35),.29);
  }
  // Short meadow clusters never compete with ground targeting indicators.
  for(let i=0;i<(low?500:1600);i++){
    const tufts=i<(low?230:500)?grass:detail;
    const a=rand()*tau;
    const r=i%3===0?5.8+rand()*10.1:18.25+rand()*2.71;
    const x=cos(a)*r,z=sin(a)*r;
    if(Math.abs(z)<3.15 || Math.abs(r-10)<2.1)continue;
    const outer=r>18;
    const count=3+rand()*4;
    for(let j=0;j<count;j++){
      const baseX=x+rand()*.21,baseZ=z+rand()*.24;
      const hue=rand()<.6?0x669427:0x9ebb3e;
      const height=(.12+rand()*.34)*(outer?1:.52);
      const w=.04+rand()*.042;
      tufts.face(hue,[[baseX-w,0,baseZ],[baseX+w,0,baseZ],[baseX+rand()*.27-.12,height,baseZ+.07]],
        [0,0,height*.91],[.07,1,.1]);
    }
    if(i%7===0&&outer)tufts.face(i%2?0xffcc30:0xffe6bf,[[x-.13,.31,z],[x,.34,z+.09],[x+.09,.31,z],[x,.35,z-.13]],.37,[0,1,0]);
  }
  land.create(root,paint,"islands");
  pillars.create(root,paint,"pillars");
  fort.create(root,paint,"grandstand");
  grass.create(root,paint,"grass");
  const extras=detail.create(root,paint,"details");
  gleam.create(root,halo,"gleam");
  let opening=-1;
  const fighter = new Vector3();
  return {root,update(t:number,state:PvpState,reduced=false){
    if(extras.isEnabled()===reduced)extras.setEnabled(!reduced);
    if(state.preparation>0)opening=t;
    const f=opening<0||t<opening?1:Math.min(1,(t-opening)/1.07);
    const me=state.players[state.you];
    paint.setFloat("time",t).setFloat("gate",f*f*(3-2*f));
    paint.setVector3("fighter",fighter.set(me?.position.x??0,1.2,me?.position.z??0));
    backdrop.setFloat("time",t).setFloat("reduced",low||reduced?1:0);
    field.setFloat("time",t).setFloat("reduced",low||reduced?1:0);
    halo.setFloat("time",t);
  }};
}
