import {
  Color3,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { PvpState } from "./pvp-mode";
import { BridgeCutout, fighterCutout } from "./arena-visibility";

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
uniform mat4 world,worldViewProjection;
varying vec3 p,n,worldPoint;
void main(){
  p=position;
  worldPoint=(world*vec4(position,1.)).xyz;
  n=mat3(world)*normal;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;

// Stone is tiled in metres along each incline, independent of the box UVs.
// The brass strips, rivets and arrows are inlaid in the surface. They never
// intercept a pick, hide a foot ring, or present a raised lip across a ramp.
const paving = `
precision highp float;
varying vec3 p,n,worldPoint;
uniform vec3 cameraPosition,fighter;
${fighterCutout}
uniform sampler2D stone;
uniform float slope;
float band(float x,float w){return 1.-smoothstep(w,w+.036,abs(x));}
void main(){
  bool ramp=slope!=0.;
  // Don't cut into the slope under the fighter's feet when looking uphill.
  float heightAtFighter = ramp ? (10. - slope * fighter.z) * (5. / 6.) : 5.;
  bool standingOnSurface = abs(heightAtFighter - (fighter.y - 1.2)) < .12;
  if(!standingOnSurface && worldPoint.y>fighter.y-1.15 && coversFighter(worldPoint,cameraPosition,fighter,1.56,4.)) discard;
  float lit=.67+.31*max(0.,dot(normalize(n),normalize(vec3(-.4,.9,-.31))));
  vec2 q=vec2(p.x,p.z*(ramp?slope:1.));
  vec2 a=abs(q);
  vec2 edge=(ramp?vec2(2.30,3.905):vec2(18.,4.))-a;
  vec3 copper=vec3(.76,.49,.25);
  vec3 brass=vec3(1.,.79,.46);
  vec3 slate=texture2D(stone,q/14.).rgb;
  vec3 color=slate*(ramp?vec3(.99,.88,.79):vec3(.68,.77,.94));
  vec3 team=mix(vec3(.08,.51,1.),vec3(1.,.139,.045),step(0.,q.x));
  float border=min(edge.x,edge.y);
  float line=0.,shine=0.;
  if(ramp){
    float tread=mod(q.y+.004,.78);
    color*=.63+.37*smoothstep(.02,.085,tread);
    color+=.105*band(tread-.717,.022);
    color=mix(color,vec3(.14,.155,.207),1.-smoothstep(.31,.38,edge.x));
    line=max(band(edge.x-.13,.059),band(edge.x-.36,.015));
    shine=band(edge.x-.149,.014);
    float chevrons=band(mod(q.y-.49*a.x+1.6,2.4)-1.2,.091)
      *(1.-smoothstep(.87,.98,a.x))*(1.-smoothstep(2.7,3.05,a.y));
    shine=max(shine,chevrons);
  } else {
    color*=.66+.34*smoothstep(.0,.71,border);
    float entrance=1.-smoothstep(2.28,2.35,abs(a.x-7.));
    float lip=mix(border,edge.x,entrance);
    color=mix(color,vec3(.09,.124,.18),1.-smoothstep(.35,.404,lip));
    line=max(band(lip-.136,.067),band(lip-.39,.023));
    float rivet=length(vec2(mod(a.x+.75,1.5)-.75,edge.y-.135));
    shine=max(band(lip-.16,.015),band(rivet,.077)*(1.-entrance));
    float fret=band(abs(a.x-7.)-2.31,.054)*smoothstep(2.3,3.4,a.y);
    line=max(line,fret);
    // Hammered sun compass in a recessed bronze collar, with enamel rays.
    float r=length(q);
    float phi=atan(a.y,a.x+.0001);
    float ray=abs(mod(phi+.392699,.785398)-.392699);
    float star=r*(cos(ray)+2.22*sin(ray));
    float tooth=abs(fract(phi*7.63944+.5)-.5);
    color=mix(color,slate*vec3(.3,.34,.47),1.-smoothstep(3.21,3.37,r));
    color+=team*(.19*band(r-2.81,.12)+.19*band(edge.y-.65,.08)*smoothstep(10.,15.,a.x));
    color+=vec3(.59,.252,.047)*exp(-.51*length(a-vec2(15.,4.7)));
    float filigree=max(band(r-3.18,.075),max(band(r-2.56,.04),band(r-3.02,.024)));
    line=max(line,max(filigree,band(star-2.87,.052)));
    shine=max(shine,band(tooth,.08)*band(r-2.8,.11));
    color+=vec3(.76,.37,.09)*(1.-smoothstep(1.04,2.52,star))*(.44+.38*sin(phi*8.));
    shine=max(shine,max(band(star-1.98,.07),band(r-.68,.067)));
    color+=vec3(.95,.50,.08)*exp(-2.2*r);
    float stripe=band(a.y-.54,.045)*smoothstep(3.07,5.,a.x);
    color+=team*stripe*.85;
    line=max(line,band(a.y-.69,.025)*smoothstep(3.,4.,a.x));
  }
  color=mix(color,copper,line);
  color=mix(color,brass,shine);
  if(p.y<.0)color=vec3(.137,.134,.18);
  gl_FragColor=vec4(color*lit+shine*vec3(.159,.102,.056),1.);
}`;

const shade = `
precision highp float;
varying vec3 p;
void main(){
  vec2 uv=abs(p.xz-vec2(.51,.68));
  float span=max(uv.x-17.5,uv.y-3.54);
  float ramp=max(abs(uv.x-7.)-1.9,uv.y-8.8);
  float pillar=length(vec2(uv.x-8.,uv.y));
  float opacity=.36*(1.-smoothstep(-.7,1.84,min(span,ramp)))+.43*(1.-smoothstep(1.4,2.9,pillar));
  gl_FragColor=vec4(.02,.016,.06,opacity);
}`;

const incline = Math.atan2(5, 6);
const sides = [-1, 1];

export function finishBridge(scene: Scene, gorge: TransformNode, texture: Texture, fighter: Vector3) {
  function surface(slope: number) {
    const shader = new ShaderMaterial(
      "gorge-stone-" + slope,
      scene,
      { vertexSource, fragmentSource: paving },
      {
        attributes: ["position", "normal"],
        uniforms: ["world", "worldViewProjection", "slope", "cameraPosition", "fighter"],
        samplers: ["stone"],
      },
    );
    shader.setFloat("slope", slope).setTexture("stone", texture).setVector3("fighter", fighter);
    return shader;
  }
  const span = scene.getMeshByName("high-bridge")!;
  span.position.y = 5 - 0.375;
  span.material = surface(0);
  const gold = new StandardMaterial("gorge-bronze", scene);
  gold.diffuseColor.set(0.69, 0.429, 0.227);
  gold.specularColor.set(0.22, 0.15, 0.096);
  const iron = new StandardMaterial("gorge-trim", scene);
  iron.diffuseColor.set(0.153, 0.166, 0.208);
  iron.specularColor.set(0.088, 0.064, 0.043);
  // Align the top of each sloping slab, not its center, with the simulation.
  const brackets: Mesh[] = [],
    accents: Mesh[] = [];
  for (const s of sides) {
    const stone = surface(s);
    for (const x of [-7, 7]) {
      const ramp = scene.getMeshByName(`center-ramp-${x}-${s * 7}`)!;
      ramp.position.set(x, 2.5 - 0.225 * Math.cos(incline), s * (7 - 0.225 * Math.sin(incline)));
      ramp.material = stone;
    }
    const rim = scene.getMeshByName(`bridge-rim-${s * 4.15}`)!;
    rim.position.set(0, 4.676, s * 3.956);
    rim.material = iron;
    const support = scene.getMeshByName("pillar-" + s * 8)!;
    support.position.y = 1.86;
    const cap = scene.getMeshByName("pillar-cap-" + s * 8)!;
    cap.position.y = 4.112;
    cap.material = gold;
    for (let i = 0; i < 4; i++) scene.getMeshByName(`pillar-tusk-${8 * s}-${i}`)!.position.y = 3.74;
    for (const facing of sides) {
      // Cantilevered platforms carry the four braziers clear of the walkway.
      const base = MeshBuilder.CreateCylinder(
        "sconce",
        { diameterTop: 1.75, diameterBottom: 1.12, height: 0.66, tessellation: 8 },
        scene,
      );
      base.position.set(15 * s, 4.647, 4.68 * facing);
      brackets.push(base);
      const collar = MeshBuilder.CreateCylinder(
        "sconce-collar",
        { diameterTop: 0.81, diameterBottom: 1.48, height: 0.34, tessellation: 8 },
        scene,
      );
      collar.position.set(15 * s, 5.142, 4.8 * facing);
      accents.push(collar);
      const strut = MeshBuilder.CreateBox("arch", { width: 4.69, height: 0.51, depth: 1.04 }, scene);
      strut.position.set(s * 8 + facing * 2.71, 3.664, 0);
      strut.rotation.z = 0.31 * facing;
      brackets.push(strut);
    }
  }
  for (const [pieces, material] of [
    [brackets, iron],
    [accents, gold],
  ] as const) {
    const trim = Mesh.MergeMeshes(pieces, true)!;
    trim.parent = gorge;
    trim.material = material;
    trim.isPickable = false;
    trim.freezeWorldMatrix();
  }
  for (let x = -16; x <= 16; x += 4) {
    const band = scene.getMeshByName("bridge-band-" + x)!;
    band.position.y = 4.54;
    band.material = gold;
  }
  const materials = new Set(gorge.getChildMeshes().filter(mesh =>
    /^(pillar-|bridge-|sconce|arch|brazier-bowl-|rim-)/.test(mesh.name)).map(mesh => mesh.material));
  for (const material of materials) {
    if (material instanceof StandardMaterial) new BridgeCutout(material, fighter);
  }
  const occlusion = MeshBuilder.CreateGround("gorge-span-shadow", { width: 42, height: 24 }, scene);
  occlusion.parent = gorge;
  occlusion.isPickable = false;
  occlusion.position.y = 0.056;
  occlusion.alphaIndex = -5;
  occlusion.material = new ShaderMaterial(
    "gorge-shade",
    scene,
    { vertexSource, fragmentSource: shade },
    {
      attributes: ["position", "normal"],
      uniforms: ["worldViewProjection", "world"],
      needAlphaBlending: true,
    },
  );
}

// Test a sightline from the actor to the current camera against both floors,
// the four inclines and the pillars. This also covers a player on the far
// side of the bridge who isn't underneath it but is hidden at a low angle.
function obscured(camera: Vector3, position: Vector3, height: number) {
  const x = position.x,
    z = position.z,
    y = position.y + height;
  if (y >= 5) return false;
  const dx = camera.x - x,
    dy = camera.y - y,
    dz = camera.z - z;
  for (const plane of [5, 4.24]) {
    const t = (plane - y) / dy;
    if (t > 0 && t < 1 && Math.abs(x + dx * t) <= 18.12 && Math.abs(z + dz * t) <= 4.17) return true;
  }
  for (const sign of sides) {
    const t = (50 - 5 * sign * z - 6 * y) / (6 * dy + 5 * sign * dz);
    if (t > 0 && t < 1 && Math.abs(Math.abs(x + dx * t) - 7) <= 2.31) {
      const onRamp = (z + dz * t) * sign;
      if (onRamp >= 4 && onRamp <= 10) return true;
    }
    const ox = x - sign * 8;
    const closest = -(ox * dx + z * dz) / (dx * dx + dz * dz);
    if (closest > 0 && closest < 1 && y + dy * closest < 4.4 && Math.hypot(ox + dx * closest, z + dz * closest) < 1.405)
      return true;
  }
  return false;
}

const self = Color3.FromHexString("#73fff2"),
  friend = Color3.FromHexString("#ffdb87");
const slopes = [-incline, 0, incline].map((angle) => Quaternion.FromEulerAngles(angle, 0, 0));

// Use the live model for the cut-through instead of a second silhouette rig.
// Group 2 clears depth after the terrain and placement field, so equipment,
// animation, picking, stealth and the character's own depth remain intact.
type GorgeState = PvpState & { groundEffects?: { id: string; y: number }[] };
export function showBridgeFighters(scene: Scene, state: GorgeState) {
  const camera = scene.activeCamera;
  if (!camera) return;
  const me = state.players[state.you];
  const below = me?.position.y <= 2.2;
  for (const id in state.players) {
    const player = state.players[id];
    if (player.spectator) continue;
    const actor = scene.getTransformNodeByName(id);
    if (!actor || !actor.isEnabled()) continue;
    const pos = actor.position;
    // Keep opponents in the terrain depth pass, even under the bridge.
    const friendly = id === state.you || (me?.team && player.team === me.team);
    const hidden = !!friendly && !player.dead && (obscured(camera.position, pos, 0.34) || obscured(camera.position, pos, 1.36));
    if (hidden || actor.metadata.behindDeck) {
      actor.metadata.behindDeck = hidden;
      for (const mesh of actor.getChildMeshes()) mesh.renderingGroupId = hidden ? 2 : 0;
      for (const mesh of actor.metadata.coverMeshes as Mesh[]) {
        mesh.renderOutline = hidden;
        mesh.outlineColor = id === state.you ? self : friend;
        mesh.outlineWidth = 0.032;
      }
    }
    // Rotate the root-local foot marker back out of character yaw, then
    // align it to the incline. The avatar itself stays upright.
    const marker = (actor.metadata.bridgeMarker ??= scene.getMeshByName(id + "-ring"));
    if (marker) {
      const ramp = Math.abs(Math.abs(pos.x) - 7) < 2.3 && Math.abs(pos.z) > 4 && Math.abs(pos.z) < 10 ? Math.sign(pos.z) : 0;
      if (ramp) {
        const rotation = (marker.rotationQuaternion ??= new Quaternion());
        Quaternion.FromEulerAnglesToRef(0, -actor.rotation.y, 0, rotation);
        rotation.multiplyInPlace(slopes[ramp + 1]);
      } else if (marker.rotationQuaternion) marker.rotationQuaternion = null;
    }
  }
  const aim = scene.getMeshByName("ground-placement");
  if (aim) aim.renderingGroupId = below ? 1 : 0;
  for (const effect of state.groundEffects ?? []) {
    const node = scene.getTransformNodeByName(effect.id);
    if (!node) continue;
    const layer = below && effect.y < 2.2 && obscured(camera.position, node.position, 0.09) ? 1 : 0;
    if (node.metadata.bridgeLayer === layer) continue;
    node.metadata.bridgeLayer = layer;
    for (const mesh of node.getChildMeshes()) mesh.renderingGroupId = layer;
  }
}
