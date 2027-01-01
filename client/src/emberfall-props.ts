import { Color3, Mesh, Scene, ShaderMaterial, TransformNode, VertexData } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";

type Side = "blue" | "red" | "neutral";
const gold = "m#ffc562", brass = "m#b97532", iron = "m#3a343a", silver = "m#e9edf8";
const standards = new WeakMap<TransformNode,{silk: ShaderMaterial; staff: ShaderMaterial}>();

// Bias the wave towards the free edge and keep the three mounting rings
// pinned to the staff. Both faces of the pennant use the same embroidery.
const silkVertex = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform float time;
varying vec2 tex;
varying float fold;
void main() {
  float u=uv.x, v=uv.y;
  float a=8.35*u+v*.73-time*4.8+.22*sin(time*1.7);
  float b=17.*u-2.*v-7.*time;
  vec3 p=position;
  p.x+=u*(.155*sin(a)+.045*sin(b));
  p.y+=u*(.065*cos(a*.8)-.075+.018*sin(b));
  p.z-=u*u*(.055+.04*cos(a));
  fold=.89+.12*sin(a)+.055*cos(b)-.04*cos(3.3*a);
  tex=uv;
  gl_Position=worldViewProjection*vec4(p,1.);
}`;

const silkFragment = `
precision highp float;
varying vec2 tex;
varying float fold;
uniform vec3 tint;
uniform float red;
uniform float contested;
uniform float opacity;
float ink(float d) { return 1.-smoothstep(-.004,.004,d); }
void main() {
  vec2 p=tex-vec2(.45,.5);
  p.x*=1.56;
  vec2 q=abs(p);
  float frame=min(1.56*min(tex.x,1.-tex.x),.5-q.y);
  float diamonds=abs(fract(tex.x*11.+.5)-.5)*.135+abs(.421-q.y);
  vec3 gold=mix(vec3(.79,.43,.105),vec3(1.,.89,.44),.5+.5*cos(frame*195.));
  // Both halves reach the mast, even when the tail is offscreen in portrait.
  vec3 dye=mix(tint,vec3(.55,.58,.64),contested*step(.5,tex.y));
  vec3 shadow=dye*.32;
  vec3 silk=dye*(.81+tex.y*.25+.12*cos(q.x*6.));
  silk=mix(silk,shadow,.52*ink(frame-.092));
  silk=mix(silk,gold,ink(frame-.043));
  silk=mix(silk,gold,ink(min(abs(frame-.075)-.006,diamonds-.024)));
  float star=max(q.x,q.y)+1.85*min(q.x,q.y)-.356;
  float gem=.093-q.x-q.y;
  float chevron=max(abs(abs(p.y-.116+.714*q.x)-.123)-.073,q.x-.292);
  float crest=mix(max(star,gem),chevron,red);
  // Border the light emblem twice so its silhouette reads in motion.
  silk=mix(silk,shadow,ink(crest-.04));
  silk=mix(silk,gold,ink(crest-.022));
  silk=mix(silk,vec3(1.,.985,.93),ink(crest));
  silk=mix(silk,shadow,(1.-red)*ink(.021-gem));
  float floret=abs(q.x-.448)+1.3*q.y;
  silk=mix(silk,gold,ink(floret-.061));
  gl_FragColor=vec4(silk*fold+max(0.,fold-.94)*.33,opacity);
}`;

function pennant(scene: Scene, pole: TransformNode, team: Side) {
  const mesh = new Mesh("silk-" + team, scene);
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const cols = 30, rows = 12;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const fork = .248 * Math.pow(u, 3) * (1 - Math.abs(v * 2 - 1));
      positions.push(0, .98 + 1.04 * v, .051 + 1.68 * u - fork);
      uvs.push(u, v);
      if (i && j) {
        const n = j * (cols + 1) + i;
        indices.push(n-cols-2, n-1, n, n, n-cols-1, n-cols-2);
      }
    }
  }
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.uvs = uvs;
  geometry.indices = indices;
  geometry.applyToMesh(mesh);
  const mat = new ShaderMaterial("brocade-" + team, scene, {
    vertexSource: silkVertex, fragmentSource: silkFragment
  }, { attributes: ["position", "uv"], uniforms: ["worldViewProjection", "time", "tint", "red", "contested", "opacity"] });
  mat.setColor3("tint", Color3.FromHexString(team === "neutral" ? "#765332" : team === "blue" ? "#1356ee" : "#df0e30"));
  mat.setFloat("red", team === "red" ? 1 : 0);
  mat.setFloat("contested",0);
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.parent = pole;
  return mesh;
}

function standard(scene: Scene, pole: TransformNode, team: Side) {
  const stone = team === "neutral" ? "g#ffe877" : team === "blue" ? "g#46c7ff" : "g#ff3725";
  const wrap = team === "neutral" ? "#533725" : team === "blue" ? "#1c4094" : "#911329";
  const staff = new Sculpt(pole, "standard");
  staff.loft("m#714032", [[0,.029,.029],[.23,.046,.046],[1.94,.035,.035],[2.12,.045,.045]]);
  staff.loft(brass, [[0,.009,.009],[.11,.064,.064],[.17,.064,.064],[.22,.045,.045]]);
  staff.loft(wrap, [[.24,.05,.05],[.91,.05,.05]]);
  for (const y of [.23,.27,.87,.91,1.016,1.5,1.985,2.065]) {
    staff.loft(gold, [[y-.023,.047,.047],[y-.015,.063,.063],[y+.015,.063,.063],[y+.023,.047,.047]]);
  }
  for (const y of [1.016,1.5,1.985]) staff.tube(gold, [[0,y,0],[0,y,.102]], .019);
  // A double claw holds a polished stone above the ferrule.
  staff.loft(brass, [[2.064,.049,.049],[2.108,.088,.088],[2.14,.051,.051]]);
  for (const side of [-1,1]) {
    staff.tube(gold, [[0,2.09,0],[0,2.16,.101*side],[0,2.25,.126*side],[0,2.32,.107*side]],
      [.046,.031,.023,.002], 10);
  }
  staff.loft(stone, [[2.118,.015,.015],[2.221,.084,.085],[2.37,.003,.003]], 14, .65);
  staff.orb(gold, [0,2.101,0], [.079,.021,.078]);
  const mesh = staff.finish();
  const cloth = pennant(scene,pole,team);
  standards.set(pole,{staff:mesh.material as ShaderMaterial,silk:cloth.material as ShaderMaterial});
  for (const part of [mesh,cloth]) {
    part.isPickable = true;
    part.metadata = {flag:team};
  }
}

export function basinBanner(scene:Scene,parent:TransformNode,id:string) {
  const pole=new TransformNode("basin-banner-"+id,scene);
  pole.parent=parent;
  pole.scaling.setAll(3.35);
  standard(scene,pole,"neutral");
  for(const part of pole.getChildMeshes()) part.metadata={flag:id};
  const {silk,staff}=standards.get(pole)!;
  const neutral=Color3.FromHexString("#8c94a3"),blue=Color3.FromHexString("#155fec"),red=Color3.FromHexString("#e31935");
  return (time:number,team:Side,contested:boolean,base:{x:number;y:number;z:number})=>{
    pole.position.set(base.x,base.y,base.z);
    const color=team==="neutral" ? neutral : team==="blue" ? blue : red;
    silk.setColor3("tint",color).setFloat("red",team==="red"?1:0).setFloat("contested",contested?1:0);
    // Swing broadside as the viewer moves around the mast. The same
    // emblem is readable from the road and the flanking paths.
    const camera=scene.activeCamera!;
    pole.rotation.y=Math.atan2(camera.position.z-base.z,base.x-camera.position.x)+.18*Math.sin(time*.82+base.x);
    pole.setEnabled(waveStandard(pole,time,false));
    if("target" in camera) {
      const target=camera.target as {x:number;z:number};
      const alpha=Math.min(staff.alpha,.22+Math.hypot(target.x-base.x,target.z-base.z)*.73);
      staff.alpha=alpha;
      staff.setFloat("opacity",alpha);
    }
  };
}

export function wingedBoots(model: TransformNode) {
  const s = new Sculpt(model, "zephyr");
  for (const sign of [-1,1]) {
    const x = .235 * sign, y = sign > 0 ? .43 : .65, z = sign * .15;
    s.loft(iron, [[y,.169,.357,x,z-.14],[y+.09,.19,.39,x,z-.14]],22,.65);
    s.loft("m#23649b", [[y+.07,.196,.38,x,z-.14],[y+.21,.181,.35,x,z-.14],
      [y+.33,.155,.19,x,z],[y+.59,.184,.198,x,z],[y+.79,.22,.224,x,z]],22,.72);
    s.loft(gold, [[y+.065,.19,.385,x,z-.14],[y+.111,.2,.39,x,z-.14]],22,.68);
    s.loft(brass, [[y+.65,.19,.21,x,z],[y+.715,.25,.25,x,z],[y+.81,.243,.24,x,z]]);
    s.loft(gold, [[y+.773,.252,.252,x,z],[y+.82,.247,.25,x,z]]);
    s.orb("g#83faff",[x,y+.732,z-.247],[.096,.114,.048]);
    for (let k=0;k<3;k++) {
      const h=y+.27+k*.118;
      s.tube(k===1?gold:silver,[[x-.165,h,z-.085],[x,h+.07,z-.238],[x+.165,h,z-.085]],.03,9);
    }
    for (let feather=0;feather<4;feather++) {
      const h=y+.42-feather*.066, w=x+.13*sign;
      const top=h+.71-.127*feather;
      s.tube(feather%2 ? "g#5ad6ff" : "g#cbffff",
        [[w,h,z],[w+.125*sign,h+.149,z+.24],[w+.23*sign,top-.12,z+.47],[w+.28*sign,top,z+.6]],
        [.093,.092,.057,.003],12);
    }
    s.orb(gold,[x+.182*sign,y+.41,z+.044],[.068,.15,.15]);
    s.orb("g#4ce9ff",[x+.23*sign,y+.41,z+.044],[.041,.103,.103]);
  }
  return s.finish();
}

export function lifebloom(model: TransformNode) {
  const s = new Sculpt(model, "mending");
  // Cupped leaves with a raised midrib on either face.
  for (let i=0;i<5;i++) {
    const a=2*Math.PI*i/5+.13, h=i%2 ? .80 : 1.02;
    const leaf=(t:number,side:number,offset=0):Point=>{
      const reach=.77*Math.pow(t,.8);
      const broad=.27*Math.sin(t*Math.PI)*side;
      return [Math.sin(a)*reach+Math.cos(a)*broad, .38+h*t+.12*Math.abs(side)*Math.sin(t*Math.PI)+offset,
              Math.cos(a)*reach-Math.sin(a)*broad];
    };
    s.surface(i%2?"m#1ad58c":"m#24ac5a",15,10,(row,col)=>{
      const t=row/14, angle=col*Math.PI/5;
      return leaf(t,Math.cos(angle),Math.sin(angle)*.048*Math.sin(Math.PI*t));
    });
    s.tube("g#c6ff8a",[leaf(0,0),leaf(.42,0,-.055),leaf(.75,0,-.035),leaf(1,0)],[.034,.022,.017,.002]);
    for (const sign of [-1,1]) {
      for (const t of [.38,.6]) {
        s.tube("g#61fa99",[leaf(t,0,-.048),leaf(t+.06,sign*.5,-.05),leaf(t+.17,sign*.92,-.017)],[.012,.01,.001]);
      }
    }
  }
  s.loft(gold,[[.27,.044,.044],[.43,.228,.228],[.5,.16,.16]]);
  s.loft("g#4ff992",[[.65,.02,.02],[1.02,.274,.274],[1.33,.188,.188],[1.71,.002,.002]],16,.67);
  for (const angle of [0,Math.PI/2]) {
    const x=.49*Math.sin(angle), z=.49*Math.cos(angle);
    s.tube("g#edffdc",[[-x,1.22,-z],[x,1.22,z]],.086,12);
  }
  return s.finish();
}

export function warAxes(model: TransformNode) {
  const s = new Sculpt(model, "fury");
  for (const sign of [-1,1]) {
    // Build the head along each handle's local axis. The handles cross
    // without intersecting, with the sockets sitting above the joint.
    const p=(u:number,v:number):[number,number]=>[sign*(.72*u+.69*v),1.04+.72*v-.69*u];
    const z=sign*.099;
    const rod=(u:number,v:number):Point=>[...p(u,v),z];
    s.tube("m#842b20",[rod(0,-.99),rod(0,1.04)],.071,16);
    for (const v of [-.97,-.84,-.35,.49,.94]) s.tube(gold,[rod(0,v-.033),rod(0,v+.033)],.096,12);
    s.plate(iron,[p(-.22,.72),p(0,.94),p(.49,1.06),p(.63,.67),p(.52,.26),p(.084,.55)],z,.168,.026);
    s.plate("g#ff501b",[p(.06,.815),p(.46,1),p(.55,.65),p(.45,.39),p(.36,.684)],z,.182);
    s.plate(gold,[p(.46,1.11),p(.62,.95),p(.72,.67),p(.66,.36),p(.48,.16),p(.564,.68)],z,.131);
    s.plate("g#ffda82",[p(.46,1.11),p(.654,.95),p(.74,.67),p(.68,.365),p(.48,.16),p(.65,.68)],z,.14);
    for (const side of [-1,1]) {
      s.orb(brass,[...p(.045,.725),z+.083*side],[.169,.161,.047]);
      s.orb("g#ff4715",[...p(.045,.725),z+.114*side],[.096,.103,.042]);
    }
  }
  s.orb(brass,[0,1.04,0],[.193,.193,.214]);
  s.orb("g#ff8b23",[0,1.04,0],[.13,.13,.243]);
  return s.finish();
}

export function buildObjectives(scene: Scene, root: TransformNode, models: Map<string,TransformNode>, flags=true): void {
  const create = (key:string) => {
    const model = new TransformNode("emberfall-" + key,scene);
    models.set(key, model);
    model.parent = root;
    return model;
  };
  if(flags) for (const team of ["blue","red"] as const) standard(scene,create(team),team);
  const items = {speed:wingedBoots, restoration:lifebloom, berserk:warAxes};
  for (const [key, build] of Object.entries(items)) {
    const model = create(key);
    const mesh = build(model);
    mesh.isPickable = false;
    model.setEnabled(false); // One source model shared by each pair of shrines.
  }
}

// Estimate the distance to the staff and the unfurled cloth in model units.
// The far edge of the silk can brush the lens while the staff is 4 m away.
function foregroundOpacity(pole: TransformNode) {
  const eye = pole.getScene().activeCamera?.globalPosition;
  if (!eye) return 1;
  const scale = pole.scaling.y;
  const dx = (eye.x - pole.position.x) / scale;
  const y = (eye.y - pole.position.y) / scale;
  const dz = (eye.z - pole.position.z) / scale;
  const sin = Math.sin(pole.rotation.y), cos = Math.cos(pole.rotation.y);
  const along = dx*sin + dz*cos;
  const across = dx*cos - dz*sin;
  const staff = Math.hypot(dx, Math.max(-y, y-2.37, 0), dz);
  const silk = Math.hypot(across, Math.max(.9-y, y-2.02, 0), Math.max(-along, along-1.73, 0));
  const t = Math.max(0, Math.min(1, (Math.min(staff, silk)-.72)/2.5));
  return t*t*(3-2*t);
}

export function waveStandard(pole: TransformNode, time: number, carried: boolean) {
  const {silk,staff} = standards.get(pole)!;
  const opacity = carried ? 1 : foregroundOpacity(pole);
  silk.setFloat("time", time);
  silk.alpha = staff.alpha = opacity;
  silk.setFloat("opacity", opacity);
  staff.setFloat("opacity", opacity);
  return opacity > 0;
}
