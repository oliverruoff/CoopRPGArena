import { Constants, MeshBuilder, RawTexture, Scene, ShaderMaterial, Texture, TransformNode, Vector3 } from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import { surfaceVertex } from "./skyreach-shaders";
import { trackFighter } from "./arena-visibility";
import { worldAir } from "./world-air";
import { visuals } from "./visuals";
import { courtyard, vault, stoneVertex, stonePixel, lanternVertex, lanternPixel } from "./duskveil-shaders";
import type { PvpState } from "./pvp-mode";

const tau = Math.PI * 2;
const {sin,cos} = Math;
const basalt = 0x343546, iron = 0x212433, slate = 0x545365, bone = 0xc3b89e, stone = 0x89857e;
const bronze = 0xa47445, gold = 0xf2bc68, jade = 0x5effcd, frost = 0xb9fff5, amber = 0xff9827;
const ash = 0x42343e, ivy = 0x517042;
const radial = (a:number, r:number, y:number):Point => [cos(a)*r,y,sin(a)*r];

// A moonlit cloister, built once on first use. Five solid landmarks take
// their footprints from the server. All other architecture stays outside.
export function buildDuskveil(scene:Scene, arena:NonNullable<PvpState["arena"]>, low:boolean) {
  const root = new TransformNode("duskveil",scene);
  const wisps=worldAir(root,"abbey",low);
  const {radius:edge, pillars} = arena;
  const [crypt, first] = pillars;
  let seed = 12617;
  const rand = () => (seed = seed*16807%2147483647) / 2147483647;
  const texture = RawTexture.CreateLuminanceTexture(Uint8Array.from({length:65536},()=>rand()*256),
    256,256,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  const shader = (name:string, vertexSource:string, fragmentSource:string, solid=false) => {
    const m = new ShaderMaterial("duskveil-"+name,scene,{vertexSource,fragmentSource},{
      attributes:solid ? ["position","normal","color"] : ["position"],
      uniforms:["worldViewProjection","cameraPosition","time","edge","pillar","crypt","fighter","atmosphere"],
      samplers:["grain"]
    });
    m.setTexture("grain",texture);
    m.backFaceCulling = false;
    return m;
  };
  const path = shader("courtyard",surfaceVertex,courtyard);
  path.setFloat("edge",edge).setFloat("crypt",crypt.radius)
    .setVector3("pillar",new Vector3(Math.abs(first.x),Math.abs(first.z),first.radius));
  const floor = MeshBuilder.CreateGround("duskveil-floor",{width:176,height:176},scene);
  floor.parent = root;
  floor.material = path;
  floor.isPickable = false;
  const paint = shader("limestone",stoneVertex,stonePixel,true);
  const sky = MeshBuilder.CreateSphere("duskveil-sky",{diameter:380,segments:12},scene);
  const moon = shader("moon",surfaceVertex,vault);
  sky.parent = root;
  sky.material = moon;
  sky.isPickable = false;
  const glow = new ShaderMaterial("duskveil-light",scene,{vertexSource:lanternVertex,fragmentSource:lanternPixel},{
    attributes:["position","normal","color"],uniforms:["view","projection","time","cameraPosition","fighter"],needAlphaBlending:true
  });
  glow.alphaMode = Constants.ALPHA_ONEONE;
  glow.disableDepthWrite = true;
  glow.backFaceCulling = false;

  const tomb = new Scenery(), cloister = new Scenery(), cemetery = new Scenery();
  const lights = new Scenery(), detail = new Scenery();
  function fire(layer:Scenery, p:Point, scale:number, spectral=false) {
    const [x,y,z] = p;
    const hue = spectral ? jade : amber;
    layer.cone(iron,x,y-.22*scale,z,.19*scale,.24*scale,.44*scale,8);
    layer.cone(bronze,x,y,z,.47*scale,.08*scale);
    layer.cone(hue,x,y+.07*scale,z,.34*scale,.34*scale,.28*scale,7,2);
    for(let i=0;i<3;i++) {
      const a=i*tau/3;
      layer.cone(i ? hue : spectral ? frost : 0xffeb9c,x+cos(a)*.14*scale,y+.23*scale,z+sin(a)*.14*scale,
        .21*scale,(1.02-.21*i)*scale,0,5,3);
    }
    lights.billboard(hue,[x,y+.56*scale,z],2.42*scale);
  }
  // Triple-stepped ossuary with blind arcades, bronze sunbursts and a
  // suspended reliquary. Open stone wings frame the central soul flame.
  const drum = (c:number,y:number,r:number,h:number,top=r,light=0,sides=12) =>
    tomb.cone(c,0,y,0,r,h,top,sides,light,Math.PI/sides);
  const R = crypt.radius;
  drum(basalt,0,R,.21,R,0,32);
  drum(stone,.21,R-.09,.17,R-.24,0,32);
  drum(slate,.38,2.77,.22,2.77);
  drum(bronze,.6,2.79,.085);
  drum(iron,.68,2.44,1.3,2.32);
  drum(stone,1.98,2.55,.18,2.7);
  drum(basalt,2.16,2.72,.14);
  drum(gold,2.3,2.65,.045);
  drum(stone,2.345,2.68,.22,2.29);
  drum(slate,2.565,2.2,.08);
  drum(jade,2.65,1.53,.036,1.53,2,24);
  drum(iron,2.68,1.41,.2,1.2);
  for (let i=0;i<12;i++) {
    const a=i*tau/12;
    const at=(d:number,y:number,r:number):Point=>radial(a+d,r,y);
    tomb.cone(stone,...at(.257,.62,2.44),.224,1.43,.17,6);
    tomb.cone(bone,...at(.257,1.82,2.44),.183,.17,.303,6);
    for(const s of [-1,1]) {
      tomb.beam(stone,at(s*.19,.68,2.43),at(s*.19,1.48,2.43),.12);
      tomb.beam(bone,at(s*.19,1.46,2.43),at(0,1.98,2.43),.12);
      tomb.beam(bronze,at(s*.114,1.19,2.48),at(0,1.53,2.48),.063);
      tomb.beam(bronze,at(s*.114,1.19,2.48),at(0,.84,2.48),.063);
    }
    tomb.cone(jade,...at(0,.93,2.48),.069,.49,.038,5,2);
    tomb.cone(bronze,...at(0,2.62,1.8),.13,.37,0,5);
    if(i%3===0) fire(tomb,at(0,2.75,2.04),.64,true);
    else if(!low) for (let k=0;k<4;k++) {
      const [x,y,z]=at((k-2)*.072,.38,2.83), h=.07+rand()*.28;
      detail.cone(bone,x,y,z,.055,h);
      detail.cone(amber,x,y+h,z,.046,.128,0,4,2);
    }
  }
  for(const s of [-1,1]) {
    for(let i=0;i<6;i++) {
      const x=.47+i*.139, h=3.21+i*.40;
      const base:Point=[s*x,2.79,.12-i*.066];
      const joint:Point=[s*(x+.52),h-.18,.46-i*.15];
      const tip:Point=[s*(2.76-.045*i),h+.45,.39-i*.19];
      tomb.beam(i%2 ? stone : bone,base,joint,.33,.23);
      tomb.beam(i%2 ? bone : stone,joint,tip,.26,.18);
      tomb.beam(bronze,joint,[tip[0],tip[1]+.13,tip[2]],.087);
      tomb.beam(gold,tip,[tip[0]*1.066,tip[1]+.26,tip[2]-.06],.079);
    }
  }
  drum(bronze,2.87,.88,.42,.48);
  drum(gold,3.29,.49,.11,.61);
  fire(tomb,[0,3.51,0],1.47,true);
  for(let i=0;i<32;i++) {
    const a=i*tau/32, b=(i+1)*tau/32;
    const point=(t:number):Point=>[cos(t)*1.13,4.87+sin(t)*1.13,.32];
    tomb.beam(i%2 ? bronze : gold,point(a),point(b),.085);
    if(i%4===0) tomb.beam(gold,point(a),[cos(a)*1.38,4.87+sin(a)*1.38,.32],.071);
  }

  // The four flanking piers have shattered shafts, iron bindings and
  // fire bowls. Their contact shadows follow the exact collision circles.
  for(const {x,z,radius:r} of pillars.slice(1)) {
    const h = x*z>0 ? 3.25 : 2.45;
    const pier=(c:number,y:number,w:number,dy:number,top=w) => tomb.cone(c,x,y,z,w*r,dy,top*r,8,0,tau/16);
    pier(slate,0,1,.28);
    pier(stone,.28,.96,.29,.8);
    pier(basalt,.57,.8,h-.57,.68);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      const at=(y:number,d:number):Point=>[x+cos(a)*d*r,y,z+sin(a)*d*r];
      tomb.beam(i%2 ? slate : stone,at(.55,.764),at(h,.621),.48,.29);
      if(i%2===0) {
        tomb.beam(bronze,at(.72,.862),at(h,.746),.11,.12);
        tomb.cone(bone,...at(h+.28,.67),.189,.23+rand()*.73,.035,5);
      }
    }
    for(const y of [.64,h-.34,h]) pier(y===h ? stone : bronze,y,y===h ? .82 : .894,.135);
    pier(slate,h+.135,.84,.21,.75);
    fire(tomb,[x,h+.55,z],1.12);
  }

  // A pair of broken lancet arches spans each bay of the cloister.
  // Local coordinates u (across), y (up), d (depth) follow the curved wall.
  const bays = 16;
  for(let i=0;i<bays;i++) {
    const a=i*tau/bays;
    const gate = i%8===0;
    const choir = i===4;
    const high = gate || choir;
    const w=4.36;
    const at=(u:number,y:number,d=0):Point=>[cos(a)*(edge+1.6+d)-sin(a)*u,y,sin(a)*(edge+1.6+d)+cos(a)*u];
    const column = at(-w,-.1);
    const top = high || i%8===1 || i===5 ? 7.22 : 2.7+rand()*2.9;
    cloister.cone(basalt,...column,1.04,.69,.97);
    const [x,,z]=column;
    cloister.cone(slate,x,.59,z,.93,top-.59,.68,8);
    for(let k=0;k<4;k++) {
      const dx=.6*cos(a+k*tau/4), dz=.6*sin(a+k*tau/4);
      cloister.cone(stone,x+dx,.69,z+dz,.287,top-.67,.22,6);
      if(high)cloister.cone(bone,x+dx,top+.28,z+dz,.21,1.45,0,5);
    }
    for(const y of [.75,1.3,top-.32,top]) cloister.cone(y===top ? stone : basalt,x,y,z,1.035,.18);
    cloister.cone(stone,x,top+.18,z,.93,high?2.54:.33,high?.03:.68,8);
    if(!gate) {
      const wall=.84+rand()*.78;
      cloister.beam(basalt,at(-w,wall/2),at(w,wall/2),1.02,wall);
      cloister.beam(stone,at(-w,wall),at(w,wall),1.13,.22);
      for(let j=0;j<13;j++){
        const u=(j-6)*.59;
        const h=wall+1.03+rand()*.5;
        cloister.beam(iron,at(u,wall),at(u,h),.091);
        cloister.cone(bronze,...at(u,h),.137,.32,0,4);
      }
      cloister.beam(iron,at(-w,wall+.72),at(w,wall+.72),.12);
    } else {
      for(let k=-6;k<=6;k++) {
        const u=k*.565;
        cloister.beam(iron,at(u,0),at(u,8.74-Math.abs(u)*.86),.23,.23);
      }
      for(const y of [.65,2.65,4.54])cloister.beam(bronze,at(-w,y),at(w,y),.16,.19);
    }
    for(const sign of [-1,1]){
      const n = high ? 8 : i%3===0 ? 0 : 2+Math.floor(rand()*4);
      const arc=(t:number,d=0):Point=>at(sign*w*(1.-t*t),high?4.44+5.25*t:2.28+4.4*t,d);
      for(let k=0;k<n;k++){
        const l=k/8, b=(k+1)/8;
        cloister.beam(k%2===0 ? slate : stone,arc(l),arc(b),1.14,.69);
        if(high)cloister.beam(bone,arc(l,-.68),arc(b,-.68),.139,.139);
      }
      if(high) {
        const u=sign*3.13;
        cloister.beam(gold,at(u-.81,6.6,-.84),at(u+.81,6.6,-.84),.094);
        for(let k=0;k<7;k++){
          const band=(k-3)*.204;
          const tail=3.46+Math.abs(band)*1.16+rand()*.39;
          const tint=choir ? 0x27867e : i===0 ? 0xc43043 : 0x2969b8;
          cloister.face(k===0||k===6 ? bronze : tint,[at(u+band-.102,6.6,-.84),at(u+band+.102,6.6,-.84),
            at(u+band+.102,tail,-.99),at(u+band-.102,tail,-.99)],[0,0,.68,.68],[0,.54,-.74]);
        }
        cloister.beam(gold,at(u,6,-1.03),at(u,4.97,-1.11),.127);
        cloister.beam(gold,at(u-.33,5.69,-1.068),at(u+.33,5.69,-1.068),.116);
      }
    }
    if(!gate)fire(cloister,at(0,2.12,-.56),.77,i%2===1);
    else for(const s of [-1,1])fire(cloister,at(s*3.7,2.75,-1.25),1.1);
    if(!low)for(let k=0;k<7;k++){
      const [u,h,d] = [-w+rand()*1.34,top+.24,-.85];
      const drop=rand()*2.14+.43;
      detail.beam(ivy,at(u,h,d),at(u-.26,h-drop,d-.16),.062,.062,0,.12);
      for(let j=0;j<drop;j+=.28)detail.face(rand()<.5?ivy:0x829642,[
        at(u-.24*j/drop-.17,h-j,d-.2),at(u-.24*j/drop+.17,h-j,d-.2),at(u-.24*j/drop,h-j-.42,d-.21)
      ],.15,[.24,.81,-.37]);
    }
  }
  // Trees, gravestones and the distant abbey spires are batched by
  // visibility tier, never individual shadow casters or pointer targets.
  for(let i=0;i<(low ? 20 : 37);i++){
    const a=i*2.39996, r=25+rand()*11, h=4.8+rand()*5.6;
    const [x,,z]=radial(a,r,0);
    const at=(u:number,y:number,d:number):Point=>[x+u*h,y*h,z+d*h];
    cemetery.beam(ash,at(0,0,0),at(.061,.48,-.062),.099*h);
    cemetery.beam(ash,at(.061,.46,-.062),at(-.079,.77,.033),.071*h);
    cemetery.beam(ash,at(-.079,.74,.033),at(.032,1,.122),.036*h);
    for(let k=0;k<5;k++){
      const t=k*2.4+a, l=.31+rand()*.138;
      const base=at(.05,.42+k*.05,-.03);
      const joint=at(cos(t)*.24,.56+k*.072,sin(t)*.24);
      const tip=at(cos(t)*l,.77+k*.066,sin(t)*l);
      cemetery.beam(ash,base,joint,h*.043);
      cemetery.beam(ash,joint,tip,h*.022);
      for(const s of [-1,1]){
        const extent=l+rand()*.15;
        const end=at(cos(t+s*.26)*extent,.84+k*.071+rand()*.14,sin(t+s*.25)*extent);
        cemetery.beam(ash,tip,end,h*.011);
        if(!low || k%2===0) {
          cemetery.beam(ash,end,[end[0]+sin(a+k)*.47,end[1]+h*.092,end[2]+s*.31],.041);
          cemetery.beam(ash,end,[end[0]+s*h*.071,end[1]+rand()*.6,end[2]-.36],.038);
        }
      }
    }
  }
  for(let i=0;i<(low?52:112);i++){
    const a=rand()*tau, [x,,z]=radial(a,23.5+rand()*8,0);
    const h=.71+rand()*1.36;
    cemetery.beam(slate,[x,0,z],[x+.16,h,z],.77,.31);
    cemetery.cone(stone,x+.16,h,z,.48,.3,.22,5);
    if(i%3!==1) {
      cemetery.beam(basalt,[x+.16,h,z],[x+.16,h+.95,z],.16);
      cemetery.beam(basalt,[x-.16,h+.65,z],[x+.48,h+.65,z],.16);
    }
  }
  for(let i=0;i<22;i++){
    const a=tau*i/22, [x,,z]=radial(a,38+rand()*13,0);
    const h=4+rand()*11+(i===5?7:0), w=1.6+rand()*1.31;
    cemetery.cone(basalt,x,0,z,w,h,w*.93,8);
    cemetery.cone(slate,x,h,z,w+.21,.52,w+.32,8);
    cemetery.cone(iron,x,h+.52,z,w+.32,4+w*1.72,.09,8);
    cemetery.cone(iron,x,h+3.85+w*1.72,z,.108,2.77,.018,5);
    cemetery.beam(iron,[x-.64,h+5.64+w*1.72,z],[x+.64,h+5.64+w*1.72,z],.18);
    for(let k=0;k<6;k++){
      const th=tau*k/6;
      const u=x+w*.93*cos(th),v=z+w*.93*sin(th);
      cemetery.cone(k%2 ? amber : jade,u,h-3,v,.236,2.31,.126,4,2);
      cemetery.cone(slate,u,h+.5,v,.42,2.75,0,5);
    }
  }
  for(let i=0;i<(low ? 300 : 1120);i++){
    const a=rand()*tau, r=rand()<.66 ? edge-2+rand()*3 : 7+rand()*6.8;
    const [x,,z]=radial(a,r,0);
    if(Math.min(Math.abs(x),Math.abs(z))<2.1)continue;
    for(let k=0;k<4;k++){
      const u=x+rand()*.34,v=z+rand()*.27;
      const h=(.13+rand()*.36)*(r>18?1:.54);
      detail.face(rand()<.5 ? ivy : 0xa2ab58,[[u-.064,0,v],[u+.062,0,v],[u+rand()*.34-.17,h,v+.086]],
        [0,0,h*.53],[0,1,0]);
    }
    if(i%11===0)detail.cone(slate,x,.007,z,.09+rand()*.24,.12,.08,5);
    if(i%9===0)detail.cone(jade,x,.45+rand()*2.25,z,.037,.089,.017,4,4);
  }
  tomb.create(root,paint,"crypt");
  cloister.create(root,paint,"cloister");
  cemetery.create(root,paint,"cemetery");
  const extra = detail.create(root,paint,"ivy");
  lights.create(root,glow,"lanterns");
  const fighter = new Vector3();
  return { root, update(t:number,state:PvpState,reduced:boolean) {
    wisps(t);
    const simple=reduced||!visuals.world;
    if (extra.isEnabled()===simple) extra.setEnabled(!simple);
    trackFighter(scene,state,fighter,1.1);
    paint.setVector3("fighter",fighter);
    glow.setVector3("fighter",fighter);
    paint.setFloat("time",t);
    path.setFloat("time",t).setFloat("atmosphere",visuals.world?1:0);
    moon.setFloat("time",t);
    glow.setFloat("time",t);
  }};
}
