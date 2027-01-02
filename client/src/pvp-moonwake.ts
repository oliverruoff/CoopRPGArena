import { Constants, MeshBuilder, ShaderMaterial, TransformNode, Vector2, Vector3, type ArcRotateCamera, type Scene } from "@babylonjs/core";
import { trackFighter } from "./arena-visibility";
import type { PvpState } from "./pvp-mode";
import { templeTiles, seedMoonwake } from "./pvp-moonwake-floor";
import { terraceSurface, wardZ } from "./pvp-moonwake-surface";
import { fallsPixel, seaPixel, skyPixel, spritePixel, spriteVertex, stonePixel, stoneVertex, templeVertex, tilesPixel } from "./pvp-moonwake-shaders";
import { Scenery, type Point } from "./scenery";
import { worldAir } from "./world-air";
import { visuals } from "./visuals";

const { sin, cos, PI }=Math, tau=2*PI;
const brass=0xcb9250, bronze=0x875143, ebony=0x152640, teal=0x377a82, slate=0x425974;
const pearl=0xaaeee8, mint=0x52edc9, honey=0xffbd63, indigo=0x6a6ca3;
const metal=1, light=2, gem=3, blossom=4;
const radial=(a:number,r:number,y:number):Point=>[cos(a)*r,y,sin(a)*r];
const shift=([x,y,z]:Point,u:number,v:number,w:number):Point=>[x+u,y+v,z+w];
const polar=(p:Point,a:number,r:number,h:number)=>shift(p,cos(a)*r,h,sin(a)*r);

export function buildMoonwake(scene:Scene, arena:NonNullable<PvpState["arena"]>, low:boolean){
  const root=new TransformNode("moonwake",scene);
  const petals=worldAir(root,"temple",low);
  const t=arena.terraces!;
  const rand=seedMoonwake(), fighter=new Vector3(0,-100,0);
  const materials:ShaderMaterial[]=[];
  function material(name:string,vertexSource:string,fragmentSource:string,transparent=false){
    const m=new ShaderMaterial("moonwake-"+name,scene,{vertexSource,fragmentSource},{
      attributes:vertexSource===templeVertex?["position"]:["position","normal","color"],
      uniforms:["worldViewProjection","viewProjection","eye","focus","fighter","time","ward","summit","extent","clock","wellRadius","colonnade","atmosphere"],
      samplers:name==="tiles"?["tiles"]:[],
      needAlphaBlending:transparent,
    });
    m.backFaceCulling=false;
    m.disableDepthWrite=transparent;
    materials.push(m);
    return m;
  }
  const tiles=material("tiles",templeVertex,tilesPixel)
    .setTexture("tiles",templeTiles(scene,arena,t,low)).setFloat("summit",t.height)
    .setVector2("extent",new Vector2(t.halfWidth,t.halfDepth)).setFloat("wellRadius",t.wardRadius);
  const [inner,,outer]=arena.pillars;
  tiles.setVector3("colonnade",new Vector3(Math.abs(inner.x),Math.abs(outer.x),Math.abs(outer.z)));
  const floor=terraceSurface(scene,t,"moonwake-floor");
  floor.parent=root;floor.material=tiles;floor.freezeWorldMatrix();
  const stone=material("bronze",stoneVertex,stonePixel);
  const water=material("water",stoneVertex,fallsPixel,true);
  const mist=material("mist",spriteVertex,spritePixel,true);
  mist.alphaMode=Constants.ALPHA_ADD;

  const pillars=new Scenery(), coast=new Scenery(), falls=new Scenery(), spray=new Scenery(), gardens=new Scenery();
  function glow(p:Point,c:number,r:number){spray.billboard(c,p,r);}
  function column(s:Scenery,p:Point,r:number,h:number,top:number,c:number,tag=0,n=low?8:12){
    s.cone(c,...p,r,h,top,n,tag,PI/n);
  }
  function orb(s:Scenery,p:Point,r:number,c:number){
    column(s,shift(p,0,-r,0),.02,r,r*.79,c,gem);
    column(s,p,r*.79,r,.0,c,gem);
    glow(p,c,r*1.98);
  }
  function orbit(s:Scenery,p:Point,r:number,tilt:number,yaw:number,thick:number,c:number,count=low?13:23){
    function at(a:number){
      const x=r*cos(a),z=r*sin(a)*sin(tilt);
      return shift(p,x*cos(yaw)-z*sin(yaw),r*sin(a)*cos(tilt),x*sin(yaw)+z*cos(yaw));
    }
    for(let i=0;i<count;i++)s.beam(c,at(i*tau/count),at((i+1)*tau/count),thick,thick,metal);
  }

  // The six solid columns coincide with server cylinders. Their tallest
  // openwork and ornaments all sit above the playable sight lines.
  for(const {x,z,radius:r} of arena.pillars){
    const foot:Point=[x,0,z], h=z===0?4.65:5.1;
    const stack=(y:number,a:number,b:number,length:number,c:number,style=0)=>
      column(pillars,shift(foot,0,y,0),r*a,length,r*b,c,style);
    stack(0,1,.95,.31,ebony);
    stack(.31,.993,.9,.16,brass,metal);
    stack(.47,.9,.82,.39,slate);
    stack(.86,.88,.86,.06,mint,light);
    stack(.92,.85,.82,h-1.6,teal);
    stack(h-.68,.88,.98,.18,brass,metal);
    stack(h-.5,.98,.98,.27,ebony);
    stack(h-.23,.99,.97,.06,pearl,light);
    stack(h-.17,.97,.86,.17,brass,metal);
    stack(h,.81,.45,.28,slate);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      const at=(d:number,y:number,u=.87)=>polar(foot,a+d,r*u,y);
      const A=at(0,.82), B=at(0,1.79), C=at(0,h-.68);
      pillars.beam(bronze,A,C,.138,.156,metal);
      pillars.beam(pearl,B,at(0,h-1.38,.88),.083,.16,light);
      for(const side of [-1,1]){
        const v=at(side*.27,1.38);
        pillars.beam(brass,A,v,.08,.08,metal);
        pillars.beam(brass,v,B,.08,.08,metal);
        pillars.beam(brass,at(0,h-1.56),at(side*.34,h-.67),.081,.11,metal);
      }
    }
    const crown=shift(foot,0,h+1.01,0);
    orbit(pillars,crown,r*.66,.45,.22,.085,brass);
    orbit(pillars,crown,r*.57,-.66,-.3,.072,brass);
    orb(pillars,crown,.54,mint);
  }

  // Broad carved ramps. These decorative bands follow the exact incline,
  // stopping at the lip of the flat platform so they never read as walls.
  for(const sign of [-1,1]){
    for(const side of [-1,1]) {
      for(const edge of [-1,1]) {
        const a:Point=[side*t.halfWidth,.012,sign*t.center+edge*t.halfDepth];
        const b:Point=[side*(t.halfWidth-t.ramp),t.height+.012,sign*t.center+edge*(t.halfDepth-t.ramp)];
        pillars.beam(brass,a,b,.126,.069,metal);
      }
    }
  }

  function cascade(o:Point,angle:number,h:number,width:number){
    const at=(side:number,y:number,offset:number)=>shift(o,
      sin(angle)*side+cos(angle)*offset,y,-cos(angle)*side+sin(angle)*offset);
    const count=low?6:11;
    for(let i=0;i<count;i++){
      const u=(i/count-.5)*width, v=u+width/count;
      const offset=rand()*.21;
      const ribbon=(d:number)=>[at(d,h,.42),at(d,h-.04,-.43),at(d,h-.46,-1.16),
        at(d,h-1.14,-1.36),at(d*.86,h*.31,-1.59-offset),at(d*1.08,-2.62,-1.93-offset)];
      const left=ribbon(u),right=ribbon(v);
      for(let j=1;j<left.length;j++)falls.face(pearl,[left[j-1],right[j-1],right[j],left[j]]);
      glow(at(u,-1.62,-1.97),0x6cddf6,1.44+rand());
      spray.billboard(pearl,at(u,-1.73,-1.91),-.18);
    }
  }

  function shrine(p:Point,r:number,h:number){
    const band=(y:number,a:number,b:number,height:number,c:number,tag=0)=>
      column(coast,shift(p,0,y,0),a*r,height,b*r,c,tag);
    band(0,1,.72,h*.33,ebony);
    band(h*.33,.78,.62,.48,brass,metal);
    band(h*.33+.48,.53,.42,h*.32,teal);
    for(let j=0;j<6;j++){
      const a=tau*j/6;
      const foot=polar(p,a,r*.54,h*.33),top=polar(p,a,r*.46,h*.66);
      coast.beam(bronze,foot,top,r*.21,r*.14,metal);
      coast.beam(honey,foot,top,r*.097,r*.17,light);
    }
    for(let j=0;j<3;j++){
      const y=h*(.66+j*.099), s=1-j*.21;
      band(y,.91*s,.93*s,.19,brass,metal);
      band(y+.19,.99*s,.32*s,h*.079,ebony);
      band(y+.19+h*.079,.32*s,.29*s,h*.027,mint,light);
    }
    band(h*.93,.25,.043,h*.16,brass,metal);
    orb(coast,shift(p,0,h*1.09,0),r*.172,honey);
  }

  // Drooping lilac blossoms, silhouetted leaning cedars and paper lights.
  function floweringTree(p:Point,r:number){
    const lean=(rand()-.5)*r;
    const trunk=shift(p,lean,r*1.36,0);
    gardens.beam(0x513143,p,trunk,r*.21,r*.19);
    for(let j=0;j<(low?4:7);j++){
      const a=j*2.39;
      const tip=polar(trunk,a,r*(.35+rand()*.47),r*rand()*.88);
      gardens.beam(0x482442,shift(trunk,0,-r*.51,0),tip,r*.135);
      const size=r*(.44+rand()*.516);
      const color=[0xb85791,0xf091ad,0x9667b9,0xec859d][j%4];
      column(gardens,tip,size*.62,size*.33,size,color,blossom,7);
      column(gardens,shift(tip,0,size*.33,0),size,size*.53,size*.36,color,blossom,7);
      for(let k=0;k<(low?3:7);k++){
        const d=polar(tip,k*2.31,size*.71,size*.31);
        column(gardens,d,size*.19,-size*(.6+rand()*.63),0,color,blossom,5);
      }
      if(j%3===0)glow(shift(tip,0,-r*.29,0),0xff8e7d,r*.38);
    }
  }

  for(let i=0;i<96;i++){
    const a=tau*i/96,b=tau*(i+1)/96;
    const side=(r:number,y:number,h:number,c:number,tag=0)=>coast.face(c,
      [radial(a,r,y),radial(b,r,y),radial(b,r,y+h),radial(a,r,y+h)],tag);
    side(21,-2.6,2.6,i%2 ? slate : ebony);
    side(21.015,-.27,.25,brass,metal);
    side(21.01,-.37,.071,mint,light);
    if(i%4===0){
      const p=radial(a,21.71,-2.61);
      column(coast,p,.68,3.98,.48,ebony);
      column(coast,shift(p,0,3.86,0),.59,.18,.52,brass,metal);
      orb(coast,shift(p,0,4.23,0),.27,honey);
    }
  }

  // Three spillways, each with a mirrored partner across the court. The
  // northern and southern lintels carry an armillary of bronze and pearl.
  for(let i=0;i<6;i++) {
    const a=PI*.5+tau*i/6, main=i%3===0;
    const r=main?28.7:27.43;
    const o=radial(a,r,0);
    const h=main?9.5:6.11, w=main?8.21:5.07;
    const along=(x:number,y:number,d=0)=>shift(o,sin(a)*x+cos(a)*d,y,-cos(a)*x+sin(a)*d);
    for(const sign of [-1,1]){
      const x=sign*(w*.5+1.81);
      shrine(along(x,-2.9),2.14,h+6.46);
      coast.beam(brass,along(x,h-.41),along(0,h-1.82),.25,.36,metal);
      const p=along(x+sign*2.6,-2.7,.6);
      column(coast,p,2.81,4.42,2.28,slate);
      floweringTree(shift(p,0,4.28,0),2.47);
      for(let j=0;j<4;j++) {
        const point=along(sign*(w/2+.24+j*.34),h-.82,-1.48);
        const drop=shift(point,0,-1.6-.41*j,0);
        coast.beam(bronze,point,drop,.058,.062,metal);
        orb(coast,drop,.16,honey);
      }
    }
    coast.beam(ebony,along(-w*.71,h-.47),along(w*.71,h-.47),.71,1.44);
    coast.beam(brass,along(-w*.72,h-.14),along(w*.72,h-.14),.12,1.52,metal);
    cascade(o,a,h,w);
    if(main){
      const globe=along(0,h+3.86,0);
      orbit(coast,globe,4.26,.14,0,.38,brass,42);
      orbit(coast,globe,3.68,-.57,.31,.16,bronze,36);
      orbit(coast,globe,3.66,.53,-.19,.13,brass,36);
      orb(coast,globe,1.51,pearl);
      for(let j=-5;j<=5;j++){
        const u=j*.35;
        const ray=(r:number)=>along(sin(u)*r,h+3.86+cos(u)*r,0);
        coast.beam(brass,ray(4.21),ray(j%2?5:6),.21,.39,metal);
      }
    }
  }
  for(let i=0;i<32;i++){
    const a=(i+rand()*.42)*tau/32;
    const p=radial(a,39+rand()*19,-3.11);
    const h=5+rand()*7.8;
    column(coast,p,3.66,h,5.63,0x34426b);
    column(coast,shift(p,0,h,0),5.72,1.04,5.41,teal);
    if(i%3===0)shrine(shift(p,0,h,0),4.29,11.86+rand()*13.7);
    else if(!low || i%2)floweringTree(shift(p,0,h,0),2.76);
  }
  for(let i=0;i<(low?67:147);i++){
    const a=rand()*tau, r=12+rand()*13;
    spray.billboard(i%3 ? 0x60efef : 0xffc478,radial(a,r,rand()*2.2),-.048-rand()*.085);
  }

  pillars.create(root,stone,"pillars");
  coast.create(root,stone,"temple");
  const trees=gardens.create(root,stone,"blossoms");
  const waves=new Scenery();
  waves.face(0,[[-120,-2.19,-120],[-120,-2.19,120],[120,-2.19,120],[120,-2.19,-120]]);
  waves.create(root,material("waterline",templeVertex,seaPixel),"sea");
  const sky=MeshBuilder.CreateSphere("moonwake-sky",{diameter:380,segments:12},scene);
  sky.parent=root;sky.material=material("twilight",templeVertex,skyPixel);sky.isPickable=false;
  falls.create(root,water,"waterfalls").alphaIndex=-3;
  const lights=spray.create(root,mist,"lanterns");
  lights.alphaIndex=-2;
  lights.alwaysSelectAsActiveMesh=true;

  function update(time:number,state:PvpState,reduced:boolean){
    petals(time);
    tiles.setFloat("atmosphere",visuals.world?1:0);
    const camera=scene.activeCamera as ArcRotateCamera;
    trackFighter(scene,state,fighter);
    if(trees.isEnabled()===reduced)trees.setEnabled(!reduced);
    for(const m of materials) {
      m.setVector3("eye",camera.globalPosition).setVector3("focus",camera.getTarget())
        .setVector3("fighter",fighter).setFloat("time",time);
    }
    tiles.setFloat("ward",wardZ(t,state.elapsed)).setFloat("clock",t.period-state.elapsed%t.period);
  }
  return {root,update};
}
