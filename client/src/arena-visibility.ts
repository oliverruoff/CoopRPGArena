import { MaterialPluginBase, type Scene, StandardMaterial, type UniformBuffer, Vector3 } from "@babylonjs/core";
import type { PvpState } from "./pvp-mode";

// Anchor the opening to the rendered character, including ramp height and
// interpolation between server snapshots. Spectators have no local fighter.
export function trackFighter(scene: Scene, state: PvpState, center: Vector3, height = 1.2) {
  const me = state.players[state.you];
  if (!me || me.spectator || me.dead) return center.set(0, -100, 0);
  const pos = scene.getTransformNodeByName(me.id)?.position ?? me.position;
  return center.set(pos.x, pos.y + height, pos.z);
}

// Dither only the scenery between the camera and the fighter. Every layer
// uses the same screen pixels, so overlapping slabs leave one clear opening.
export const fighterCutout = `
bool coversFighter(vec3 point, vec3 eye, vec3 center, float radius, float spacing) {
  if (center.y < 0.) return false;
  vec3 ray = eye - center;
  vec3 delta = point - center;
  float t = dot(delta, ray) / max(dot(ray, ray), .0001);
  vec3 offset = delta - t * ray;
  return t > 0. && t < 1. && dot(offset, offset) < radius * radius
    && mod(gl_FragCoord.x + 2. * gl_FragCoord.y, spacing) >= 1.;
}`;

// Near the camera, dense crowns can fill the screen. Scale the hole by depth
// so its projection stays circular, with only a narrow feathered edge.
export const waveCutout = `
bool coversFighter(vec3 point, vec3 eye, vec3 center, float radius, float spacing) {
  if (center.y < 0.) return false;
  vec3 ray = eye - center;
  vec3 delta = point - center;
  float t = dot(delta, ray) / max(dot(ray, ray), .0001);
  if (t <= 0. || t >= 1.) return false;
  float r = length(delta - t * ray) / max(.001, (1. - t) * radius);
  float edge = smoothstep(.91, 1.18, r);
  return mod(gl_FragCoord.x + 2. * gl_FragCoord.y, spacing) + .5 > edge * spacing;
}`;

// Keep Babylon's lighting on the bridge's pillars, trim and braziers.
export class BridgeCutout extends MaterialPluginBase {
  constructor(material: StandardMaterial, private readonly center: Vector3, private readonly cutout = fighterCutout) {
    super(material, "BridgeCutout", 200, {}, true, true);
  }
  getClassName() { return "BridgeCutout"; }
  getUniforms() {
    return { ubo: [{name: "fighter", size: 3, type: "vec3"}], fragment: "uniform vec3 fighter;" };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    buffer.updateVector3("fighter", this.center);
  }
  getCustomCode(stage: string) {
    return stage === "fragment" ? {
      CUSTOM_FRAGMENT_DEFINITIONS: this.cutout,
      CUSTOM_FRAGMENT_MAIN_BEGIN: "if (vPositionW.y > fighter.y - 1.15 && coversFighter(vPositionW, vEyePosition.xyz, fighter, 1.56, 4.)) discard;",
    } : null;
  }
}
