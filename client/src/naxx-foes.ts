import {
  Bone, Color3, Constants, Matrix, Mesh, ShaderMaterial, Skeleton,
  TransformNode, Vector3, VertexData,
} from "@babylonjs/core";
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
  pivot("jaw",0,mounted?.431:form==="wyrm"?.76:.536,mounted?-.248:form==="wyrm"?-.819:-.522);
  pivot("tail",0,beast?.525:.365,.29);
  for (const s of both) pivot("wing"+s,s*.127,mounted?.332:.616,mounted?-.225:.086);
  for (const s of both) pivot("tendril"+s,s*.22,.44,.03);
  pivot("halo",0,.726,.016,true);
  body.skeleton=skeleton;

  const [, , right, left, rearR, rearL, head, jaw, tail, wingR, wingL, legR, legL, halo] = skeleton.bones;
  const rise = new Vector3();
  const legs = [right,left,rearR,rearL,wingR,wingL,legR,legL];
  return (t:number,gait:number,run:number,cast:number,impact:number) => {
    const wave = Math.sin(t*2.7), chant = Math.cos(t*2.07);
    const lunge = .76*cast-.32*impact;
    const brace = .16*cast-.26*impact;
    const float = floating ? .044+.033*wave : form==="wyrm"?.073*cast:0;
    base.setPosition(rise.set(0,float+.019*Math.abs(gait),0));
    if(form==="slime" || form==="spore" || form==="grub") {
      // The soft bodies displace sideways as they compress into the floor.
      const height=1+.034*wave+.083*gait-.139*cast+.071*impact;
      const stretch=1/Math.sqrt(height);
      base.setScale(rise.set(stretch,height,stretch));
    }
    core.setYawPitchRoll(.069*gait+.045*wave+brace,.023*chant,-.035*gait);
    head.setYawPitchRoll(.124*chant+.099*cast,.034*wave+.105*cast-.139*impact,.03*wave);
    if(beast) jaw.setYawPitchRoll(.117*chant+.099*cast,.034*wave-.066*cast-.139*impact,0);
    else jaw.setYawPitchRoll(.038*chant,.053*wave-.194*cast+.115*impact,0);
    tail.setYawPitchRoll(.24*wave+.32*gait,.099*chant,.089*wave);
    halo.setYawPitchRoll(0,0,form==="relic"? t*.361 : .048*chant+.22*cast);
    rearR.setYawPitchRoll(0,-gait*.42,0);
    rearL.setYawPitchRoll(0,gait*.42,0);
    if(crawling) {
      // Alternating tripods support a beetle; spiders add a fourth pair.
      const lift=.12*run;
      for(let index=0;index<legs.length;index++){
        const s=index%2?1:-1, k=(index%4===0||index%4===3)?1:-1;
        const delta = k*(.17*gait+.027*wave);
        legs[index].setYawPitchRoll(delta*s, index<2?lunge*.51:.04*chant,s*(lift+delta*.63));
      }
    } else if (mounted || beast) {
      const frontR=mounted?wingR:right, frontL=mounted?wingL:left;
      frontR.setYawPitchRoll(0,.461*gait+.15*cast,0);
      frontL.setYawPitchRoll(0,-.461*gait+.15*cast,0);
    }
    if (!crawling && !beast) {
      const channel=form==="lich" || form==="caster" || form==="shade";
      right.setYawPitchRoll(-brace,.114+.051*wave+.34*gait+lunge,-.08-.122*cast);
      left.setYawPitchRoll(.087*cast,.046-.057*wave-.34*gait+(channel?.91:.37)*cast,.077+.15*cast);
      legR.setYawPitchRoll(.12*wave,.152*chant,.12*wave);
      legL.setYawPitchRoll(-.13*wave,-.17*chant,-.1*wave);
    }
    if(!mounted && !crawling) {
      const a = form==="bat" ? Math.sin(t*7.7)*.4 :
        form==="wyrm"? .16*wave+.152*cast*Math.sin(t*6.28):.148*wave;
      wingR.setYawPitchRoll(.095*chant,-.041*wave,-a-.218*cast);
      wingL.setYawPitchRoll(-.095*chant,-.041*wave,a+.218*cast);
    }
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
    const cast=Math.max(0,Math.min(1,root.rotation.x/.19)), hit=Math.max(0,-root.rotation.x/.29);
    pose(t,run*Math.sin(step),run,cast,hit);
    glow?.(t,cast+.37*heat+.6*hit);
  });
  root.onDisposeObservable.addOnce(()=>{
    scene.onBeforeRenderObservable.remove(tick);
    skeleton?.dispose();
  });
  return body;
}
