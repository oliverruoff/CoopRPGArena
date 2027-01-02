import {
  Bone, Color3, Constants, Matrix, Mesh, ShaderMaterial, Skeleton,
  TransformNode, Vector3, VertexData,
} from "@babylonjs/core";
import { RaidMotion } from "./raid-foes-motion";
import { forgeBody, type Forge } from "./molten-forge";
import { both, roster, type Spec, type Form } from "./naxx-foes-kit";
import { bestiary } from "./naxx-foes-bestiary";
import { mortuary } from "./naxx-foes-mortuary";
import { covenant } from "./naxx-foes-covenant";

export const naxxKinds = [...roster.keys()];
const widths: Partial<Record<Form,number>> = {
  spider:1.26, scarab:1.01, bat:1.11, gargoyle:1.1, wyrm:1.44, hound:1.02, rider:.79,
  colossus:.84, brute:.83, fungus:.9, slime:.79, lich:.84, steed:.84, ghoul:.78,
};
export const naxxFrame = (kind:string) => widths[roster.get(kind)!.form] ?? .71;

const scales: Partial<Record<Form,number>> = {
  spider:1.22, scarab:1.45, wrap:1.2, wyrm:1.7, hound:1.3, bat:1.25, gargoyle:1.45,
  slime:1.36, spore:1.35, rider:1.85, shade:1.7, colossus:1.74, lich:1.93, relic:1.44,
};
function model(f:Forge,kind:string) {
  const spec = roster.get(kind)!;
  switch(spec.form) {
    case "scarab": case "spider": case "wrap": case "bat": case "gargoyle": case "hound":
    case "wyrm": case "grub": case "eye": case "spore": case "slime":
      return bestiary(f,spec);
    case "brute": case "colossus": case "ghoul": case "fungus":
      return mortuary(f,spec);
    default: return covenant(f,spec);
  }
}

// All rig pivots are in bind space. Pieces on either side of a joint overlap
// inside a cuff or a sphere so that a full swing never tears an exposed seam.
function rigFor(body: Mesh, spec: Spec) {
  const {form} = spec;
  const mounted = form==="rider" || form==="steed";
  const crawling = form==="scarab" || form==="spider";
  const beast = form==="wyrm" || form==="hound";
  const floating = ["lich","shade","spore","portal","relic","bat","gargoyle","totem"].includes(form);
  const girth = form==="brute" || form==="colossus" || form==="fungus";
  const skeleton = new Skeleton(body.name,body.name,body.getScene());
  skeleton.useTextureToStoreBoneMatrices = false;
  const base = new Bone("root",skeleton);
  const core = new Bone("sternum",skeleton,base,Matrix.Translation(0,.41,0));
  const pivot = (key:string,x:number,y:number,z:number,torso=false) =>
    new Bone(key,skeleton,torso?core:base,Matrix.Translation(x,y-(torso?.41:0),z));
  for (const s of both) {
    if(crawling) pivot("claw"+s,.204*s,.5,-.106);
    else if(beast) pivot("front"+s,.19*s,.489,-.221);
    else pivot("arm"+s,s*(girth?.255:mounted?.112:.181),mounted?.706:.665,0,true);
  }
  for (const s of both) pivot("leg"+s,s*(beast?.178:.112),mounted?.29:.402,mounted?.26:beast?.29:0);
  pivot("head",0,mounted?.806:beast?.607:.704,crawling||beast?-.37:-.07,!beast);
  if (beast) new Bone("jaw",skeleton,skeleton.bones[6],
    Matrix.Translation(0,form==="wyrm"?.153:-.071,form==="wyrm"?-.449:-.152));
  else pivot("jaw",0,mounted?.431:.536,mounted?-.248:-.522);
  pivot("tail",0,beast?.525:.365,.29);
  for (const s of both) pivot("wing"+s,s*.127,mounted?.332:.616,mounted?-.225:.086);
  for (const s of both) pivot("tendril"+s,s*.22,.44,.03);
  pivot("halo",0,.726,.016,true);
  const armed = form==="knight" || form==="rider";
  const channel = form==="caster" || form==="lich" || form==="shade";
  if (armed) {
    for(const d of both) new Bone("grip"+d,skeleton,skeleton.bones[d<0?2:3],
      mounted ? Matrix.Translation(d*(.462*.638-.112),.496*.638+.261-.706,-.204*.638)
        : Matrix.Translation(d*.128,-.169,-.204));
  } else if (form==="brute") {
    new Bone("cleaver",skeleton,skeleton.bones[2],Matrix.Translation(-.143,-.301,-.211));
    new Bone("hook",skeleton,skeleton.bones[3],Matrix.Translation(.145,-.321,-.233));
  } else if (crawling) {
    for(const d of both) new Bone("mandible"+d,skeleton,skeleton.bones[6],
      Matrix.Translation(.144*d,-.285,-.147));
  }
  body.skeleton=skeleton;

  const [, , right, left, rearR, rearL, head, jaw, tail, wingR, wingL, legR, legL, halo] = skeleton.bones;
  const rise = new Vector3();
  const legs = [right,left,rearR,rearL,wingR,wingL,legR,legL];
  const dragon = form==="wyrm";
  const flyer = form==="bat" || form==="gargoyle";
  const [hingeR,hingeL] = skeleton.bones.slice(14);
  return (t:number,step:number,run:number,m: RaidMotion) => {
    const {cast,wind,drive,strike,trail,side,stun,recoil} = m;
    const gait=Math.sin(step)*run, lift=Math.cos(step)*run;
    const wave = Math.sin(t*2.7), chant = Math.cos(t*2.07);
    const flight = dragon ? Math.max(cast,m.air) : flyer ? 1 : 0;
    const beat = t*(dragon?4.8:form==="bat"?10.65:6.42);
    const flap = Math.sin(beat)+.19*Math.sin(2*beat-.61);
    const curl = .78*cast+.93*wind;
    const twist = side*(.48*drive-.414*wind-.148*cast-.078*recoil);
    const float = (floating?.044+.033*wave:0)+flight*((dragon?.221:.052)-.051*Math.cos(beat-.46));
    const shift = (mounted||beast||crawling?.101:floating?.143:.059);
    base.setPosition(rise.set(.017*gait,float+.022*gait*gait+.018*cast-.009*drive,shift*(.39*curl-drive)));
    if(form==="slime" || form==="spore" || form==="grub") {
      const height=1+.034*wave+.083*gait-.185*curl+.15*drive;
      const stretch=1/Math.sqrt(height);
      base.setScale(rise.set(stretch,height,stretch));
    }
    const turn = beast || crawling ? .089*gait+.16*twist : .135*gait+twist;
    core.setYawPitchRoll(turn+.032*wave,.023*chant+.113*curl-(beast?.08:.235)*drive-.25*stun,
      -.046*gait+side*(.096*wind-.083*strike));
    if(beast) {
      // The jaw inherits neck motion. Opening it before the lunge and
      // closing it late keeps both rows of teeth locked to the muzzle.
      head.setYawPitchRoll(.073*chant+.114*twist,.037*wave+.264*curl-.218*strike-.186*stun,.07*lift);
      jaw.setYawPitchRoll(0,-.038-.035*wave-.47*curl+.104*trail,0);
    } else {
      head.setYawPitchRoll(.093*chant-.74*turn,.034*wave+.047*cast+.106*strike-.206*stun,.03*wave);
      jaw.setYawPitchRoll(.038*chant,.053*wave-.194*cast+.115*strike,0);
    }
    tail.setYawPitchRoll(.276*wave+.31*gait-.47*twist,.079*chant-.167*flight,.089*wave);
    halo.setYawPitchRoll(0,0,form==="relic"? t*.361 : .048*chant+.41*cast-.23*trail);
    rearR.setYawPitchRoll(0,-gait*.42+.12*Math.max(0,lift)-.235*flight,0);
    rearL.setYawPitchRoll(0,gait*.42+.12*Math.max(0,-lift)-.235*flight,0);
    if(crawling) {
      // Opposite tripods take the weight in turn. Only the recovering
      // legs rise, with each successive pair following the one ahead.
      for(let index=0;index<legs.length;index++){
        const s=index%2?1:-1, k=(index%4===0||index%4===3)?1:-1;
        const arc = step-.17*Math.floor(index/2);
        const delta = k*(.236*Math.sin(arc)*run+.013*wave);
        const support = Math.max(0,k*Math.cos(arc))*run;
        const front = index<2;
        legs[index].setYawPitchRoll(delta*s+(front?s*(.21*strike-.156*wind):0),
          front?.423*curl-.13*drive:.026*chant,s*(.168*support+(front?.108*wind:0)));
      }
      const spread = .047+.063*wave+.39*curl-.18*trail;
      hingeR.setYawPitchRoll(spread,-.12*drive,-spread);
      hingeL.setYawPitchRoll(-spread,-.12*drive,spread);
    } else if (mounted || beast) {
      const frontR=mounted?wingR:right, frontL=mounted?wingL:left;
      frontR.setYawPitchRoll(0,.465*gait+.117*lift+.19*curl+.18*flight,0);
      frontL.setYawPitchRoll(0,-.465*gait-.117*lift+.19*curl+.18*flight,0);
    }
    if (!crawling && !beast) {
      const high = channel?.92:girth?1.38:.97;
      const reach = channel?.65:girth?.89:.34;
      const main = armed || side<0;
      const rightArm = main ? high*wind+reach*strike-.139*recoil : .44*wind-.137*drive;
      const leftArm = main ? .35*wind-.138*drive : high*wind+reach*strike-.139*recoil;
      const pace = mounted || channel ? .061*gait : .32*gait;
      right.setYawPitchRoll(.207*wind-.15*strike,
        .126+.051*wave+pace+.89*cast+rightArm-.18*stun,-.115-.326*cast-.249*wind);
      left.setYawPitchRoll(-.13*wind+.11*strike,
        .055-.056*wave-pace+(channel?1.12:.572)*cast+leftArm-.172*stun,.128+.354*cast+.212*wind);
      legR.setYawPitchRoll(.12*wave,.152*chant,.12*wave);
      legL.setYawPitchRoll(-.13*wave,-.17*chant,-.1*wave);
      if (form==="brute") {
        hingeR.setYawPitchRoll(.127*wave,-.31-.731*curl-1.947*trail,.112-.28*wind-.137*strike);
        hingeL.setYawPitchRoll(-.13*chant,-.08-.43*curl+.471*trail-.283*drive,.107*wave);
      }
      if (armed) {
        hingeR.setYawPitchRoll(.104*wave,-.23-.43*curl-1.72*trail,.154-.42*wind-.277*strike);
        hingeL.setYawPitchRoll(-.093*wave,-.116-.22*curl-.33*strike,-.123+.14*drive);
      }
    }
    if(!mounted && !crawling) {
      const a = .124*wave*(1-flight)+flight*(.112+.558*flap)+.208*cast-.221*drive;
      const fold = .084*chant+.226*flight*Math.cos(beat-.21);
      wingR.setYawPitchRoll(fold,-.056*wave+.113*flight*flap,-a);
      wingL.setYawPitchRoll(-fold,-.056*wave+.113*flight*flap,a);
    }
    const brace = .16*cast-.26*strike, lunge = .76*cast-.32*strike;
    if(form==="portal") core.setYawPitchRoll(0,0,.325*t);
    if(form==="relic" && spec.id===16216) {
      right.setYawPitchRoll(-brace,.124+gait*.25-lunge,-.169+.24*wave-.334*cast);
      left.setYawPitchRoll(brace,.124-gait*.25-lunge,.169-.24*wave+.334*cast);
    }
  };
}

// A single additive draw. Cold sparks travel through soft pools of mist;
// neither the mist nor the particles take target clicks or cast shadows.
function aura(body:Mesh,s:Spec) {
  const mesh = new Mesh(body.name+"-glow",body.getScene());
  mesh.isPickable=false;
  mesh.parent=body;
  const shader=new ShaderMaterial(mesh.name,body.getScene(),{
    vertexSource:`
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      attribute vec4 anim;
      uniform mat4 world, view, projection;
      uniform float time, power;
      varying vec2 coord;
      varying vec2 aura;
      void main(){
        float t = time * anim.y + anim.x;
        float mist = step(.03, anim.z);
        vec3 p = position;
        float life = fract(t);
        p.y += life * mix(.35,.125,mist);
        p.xz += vec2(cos(t*4.),sin(t*3.))*.052;
        vec4 v = view * world * vec4(p,1.);
        coord = uv*2.-1.;
        v.xy += coord*anim.z*vec2(1.,anim.w)*length(world[0].xyz)*(1.+power*.18);
        aura = vec2(sin(life*3.14159)*(1.+power*.38),mist);
        gl_Position = projection*v;
      }`,
    fragmentSource:`
      precision highp float;
      uniform vec3 light;
      varying vec2 coord;
      varying vec2 aura;
      void main(){
        vec2 p=abs(coord);
        float star=1.-smoothstep(.15,.94,p.x+p.y);
        float cloud=.143*pow(max(0.,1.-dot(coord,coord)),2.);
        float amount=mix(star,cloud,aura.y)*aura.x;
        if(amount<.002) discard;
        gl_FragColor=vec4(light*amount,1.);
      }`
  },{attributes:["position","uv","anim"], uniforms:["world","view","projection","time","power","light"],needAlphaBlending:true});
  shader.setColor3("light",Color3.FromHexString(s.glow.slice(1)));
  // The fragment shader already applies the particle's opacity to its RGB.
  shader.alphaMode=Constants.ALPHA_ONEONE;
  shader.disableDepthWrite=true;
  shader.backFaceCulling=false;
  mesh.material=shader;
  const points:number[]=[],triangles:number[]=[],uv:number[]=[],anim:number[]=[];
  const radius=(widths[s.form]??.69)*.59;
  for(let i=0;i<(s.boss?36:14);i++){
    const a=i*2.4, mist=i%3===0, r=radius*(.86+.25*Math.sin(i*3.9));
    for(let j=0;j<4;j++){
      points.push(r*Math.sin(a),mist?.045:.24+.21*Math.cos(i),r*Math.cos(a));
      anim.push(i*.826,mist?.25:.46+.13*Math.cos(i),mist?.176:.007+.005*Math.sin(i*4)**2,mist?.58:1.66);
    }
    uv.push(0,0,1,0,1,1,0,1);
    const k=4*i;
    triangles.push(k,k+1,k+2,k,k+2,k+3);
  }
  const data=new VertexData();
  data.positions=points; data.indices=triangles; data.uvs=uv;
  data.applyToMesh(mesh);
  mesh.setVerticesData("anim",anim,false,4);
  return (t:number,power:number)=>{
    if(power<0) mesh.isVisible=false;
    else shader.setFloat("time",t).setFloat("power",power);
  };
}

export function sculptNaxxEnemy(root:TransformNode,kind:string,size:number,elite:boolean): Mesh {
  const s = roster.get(kind);
  if (!s) throw new Error("Missing necropolis model for " + kind);
  const scene = root.getScene();
  const body = new Mesh(root.name+"-"+kind+"-body",scene);
  body.parent = root;
  body.scaling.setAll(size*(scales[s.form]??1.74));
  body.position.y = .021;
  body.metadata={baseY:body.position.y};
  root.metadata ??= {};
  const pose = rigFor(body,s), skeleton=body.skeleton;
  const motion = new RaidMotion(root);
  const weapon = s.form==="knight" || s.form==="rider" || (s.form==="brute" && s.variant<4);
  forgeBody(body,kind,model);
  const glow = (s.boss||elite||["spore","eye","slime","shade","portal","relic","totem"].includes(s.form)||
    [16127,16148,16149,16150,16775,16776,16777,16778].includes(s.id)) ? aura(body,s) : null;
  let t = root.uniqueId % 83, step=0, run=0, x=root.position.x, z=root.position.z, heat=0;
  const tick=scene.onBeforeRenderObservable.add(()=>{
    if (root.metadata.fallen) { glow?.(0,-1); return; }
    const dt=Math.max(.001,Math.min(.08,scene.getEngine().getDeltaTime()/1000));
    const distance=Math.min(dt*8,Math.hypot(root.position.x-x,root.position.z-z));
    x=root.position.x; z=root.position.z;
    run+=(Math.min(1,distance/(dt*2.1))-run)*Math.min(1,dt*12);
    step+=distance*4.8/size;
    heat+=((root.metadata.raidPhase??1)-1-heat)*dt*3;
    t+=dt*(1+.139*heat);
    motion.update(dt,weapon?-1:undefined);
    pose(t,step,run,motion);
    glow?.(t,motion.cast+.37*heat+.6*motion.strike);
  });
  root.onDisposeObservable.addOnce(()=>{
    scene.onBeforeRenderObservable.remove(tick);
    skeleton?.dispose();
  });
  return body;
}
