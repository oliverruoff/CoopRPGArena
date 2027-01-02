import { MeshBuilder, type Scene, type TransformNode } from "@babylonjs/core";
import { elementField, sprayCards } from "./element-field";

// The lip follows the collision plane. Secondary swells arrive behind it.
const crest = `
float breaking(float along) {
  return .15*sin(1.7*along + time*2.7) + .12*sin(3.54*along - time*3.);
}
float surge() {
  return max(1. - smoothstep(3.,4.5,time), .5*max(0.,sin((time-4.2)*.68)));
}
`;
const waterVertex = crest + `
varying vec2 worldPoint, local;
void main(){
  float along = position.z*28.;
  // Cluster most of the tessellation near the moving edge.
  float t = .5-.5*position.x;
  float back = max(0., value+28.6)*t*t - .5;
  float u = value - back;
  local = vec2(u,along);
  worldPoint = axis*u + vec2(-axis.y,axis.x)*along;
  float lip = back + breaking(along) - .29;
  float breaker = exp(-abs(lip)*mix(7.,2.55,step(0.,lip)));
  float height = .04 + .017*sin(u*3. + along*2. - time*3.);
  float rollers = pow(.5+.5*cos(back*1.63+time*3.1+sin(along*.8)),5.);
  height += strength*(breaker*(.49+1.53*surge())*(1.+.17*sin(along*4. + time*6.))
    + rollers*.33*smoothstep(1.,3.,back));
  worldPoint += axis*breaker*.32*surge()*strength;
  gl_Position = viewProjection*vec4(worldPoint.x,height,worldPoint.y,1.);
}`;

const waterPixel = crest + `
varying vec2 worldPoint, local;
void main(){
  float r = length(worldPoint);
  if(r>28.) discard;
  float back = value-local.x;
  float lip = back + breaking(local.y);
  if (lip<-.07) discard;
  vec2 q = local*vec2(1.,.72);
  vec4 swell = texture2D(grain, q*.048 - vec2(.036,.012)*time);
  vec2 offset = (swell.rg - .5)*.145;
  vec4 curl = texture2D(grain,q*.119 + offset + vec2(-.063,.026)*time);
  vec4 fleck = texture2D(grain,q*.29 + offset - vec2(.074,.042)*time);
  float caustic = 1.-smoothstep(.012,.153,curl.b);
  caustic *= .49+.41*sin(11.*swell.g + time);
  float ripples = .5+.5*sin(local.x*4.+swell.g*10.+curl.g*4.-time*5.);
  float shallows = 1.-smoothstep(.3,5.4,back+2.*(curl.r-.5));
  float sheen = dot(normalize(eye-vec3(worldPoint.x,0.,worldPoint.y)),vec3(-.2,.78,-.59));
  float sun = smoothstep(.74,1.,sheen+(fleck.g-.5)*.32);
  float glint = smoothstep(.69,.91,curl.g*.56 + fleck.r*.44 + .18*ripples);
  vec3 water = mix(vec3(.006,.107,.296),vec3(.008,.43,.59),swell.r*.87+curl.g*.42);
  water = mix(water,vec3(.043,.73,.77),shallows*(.57+curl.r*.63));
  water += vec3(.12,.58,.52)*(.35*caustic + .28*ripples*curl.g);
  water += vec3(.38,.72,.84)*(.15*sun + glint*glint*(.47+.53*sun));

  float churn = .56*fleck.g+.44*curl.r;
  float foam = 1.-smoothstep(.36,.73,lip+(.5-churn)*2.1);
  float roller = .5+.5*cos(back*1.63+time*3.1+sin(local.y*.8));
  foam += smoothstep(.87,1.,roller)*smoothstep(.45,.76,churn)*.69;
  float trail = 1.-smoothstep(.3,2.6,lip);
  foam += trail*smoothstep(.49,.69,churn+.42*caustic + .15*ripples);
  foam += trail*(1.-smoothstep(.02,.14,fleck.b))*.64;
  foam += .48*smoothstep(.66,.8,churn+.17*ripples)*smoothstep(.3,1.,ripples);
  foam += smoothstep(27.27,28.,r)*smoothstep(.4,.7,churn+.1*ripples);
  // A pair of small expanding wakes ties the surface to the local player.
  if(fighter.y>.0 && fighter.y<1.6){
    float d = length(worldPoint-fighter.xz);
    float ring = fract(.78*d - time*1.12 + .085*curl.g);
    foam += (1.-smoothstep(.0,.13,abs(ring-.5)))*(1.-smoothstep(.38,1.9,d))*.87;
  }
  vec3 mist = vec3(.80,.988,1.);
  vec3 col = mix(water,mist,clamp(foam,0.,1.));
  float opacity = .63 + .16*(1.-shallows) + .24*foam;
  gl_FragColor = vec4(col,min(1.,opacity)*strength*smoothstep(-.07,.04,lip));
}`;

const sprayVertex = crest + `
varying vec2 corner;
varying float fade;
void main() {
  float age = fract(time*(1.46+position.z)+position.y*6.);
  float along = (position.x-.5)*56. + (position.z-.5)*age;
  float lift = age*(1.-age)*4.;
  float u = value+breaking(along) - .31 + age*(.17+1.12*position.z);
  vec2 q = axis*u + vec2(-axis.y,axis.x)*along;
  float height = .08 + lift*(.28+.74*position.y*position.y)*(1.+1.78*surge());
  float size = (.013+.07*position.z*position.z)*(1.+surge()*.7)*strength;
  vec3 p = vec3(q.x,height,q.y)+billboard(uv*vec2(size,size*(1.2+abs(age-.5))));
  corner = uv;
  fade = (1.-smoothstep(27.7,28.,length(q)))*lift*strength;
  gl_Position = viewProjection*vec4(p,1.);
}`;
const sprayPixel = `
varying vec2 corner;
varying float fade;
void main() {
  float a = 1.-smoothstep(.1,1.,dot(corner,corner));
  gl_FragColor = vec4(.89,1.,1.,a*fade);
}`;

// A pair of arcing fans kicks up from each body as the wave pushes it.
// 'normal' carries the interpolated foot position and a visibility flag.
const wakesVertex = `
attribute vec3 normal;
varying vec2 corner;
varying float fade;
void main() {
  float t=fract(time*(1.9+position.y)+position.z*7.);
  float side = sign(position.z-.5);
  vec2 q=normal.xy + axis*(.09-t*(.25+position.y)) +
    vec2(-axis.y,axis.x)*side*(.21+t*(.4+position.y*.7));
  float y=.12+4.*t*(1.-t)*(.35+position.y);
  vec3 p=vec3(q.x,y,q.y)+billboard(uv*vec2(.082,.14)*(1.3-.96*t));
  corner=uv;
  fade=normal.z*(1.-t*t);
  gl_Position=viewProjection*vec4(p,1.);
}`;

export function createFloodplain(scene: Scene, low: boolean) {
  const { layer, update, dispose } = elementField(scene);
  layer(MeshBuilder.CreateGround("floodplain", {
    width: 2, height: 2, subdivisionsX: low ? 24 : 46, subdivisionsY: low ? 80 : 160,
  }, scene), waterVertex, waterPixel);
  layer(sprayCards(scene, "flood-spray", low ? 218 : 520), sprayVertex, sprayPixel, -3);
  const slots = 32, perBody = low ? 12 : 26;
  const wakes = sprayCards(scene, "flood-wakes", slots * perBody);
  const centers = new Float32Array(slots * perBody * 12);
  wakes.setVerticesData("normal", centers, true);
  // A partial draw no longer inherits the mesh bounds during alpha sorting.
  wakes.subMeshes[0].setBoundingInfo(wakes.getBoundingInfo());
  layer(wakes, wakesVertex, sprayPixel, -2);
  function splash(ids: string[], actors: Map<string, TransformNode>) {
    let count = 0;
    for (const id of ids) {
      const body = actors.get(id);
      if (!body?.isEnabled()) continue;
      for (let j = 0; j < perBody * 4; ++j) {
        centers[count++] = body.position.x;
        centers[count++] = body.position.z;
        centers[count++] = 1;
      }
      if (count === centers.length) break;
    }
    wakes.setEnabled(count > 0);
    if (count) {
      wakes.subMeshes[0].indexCount = count / 2;
      wakes.getVertexBuffer("normal")!.updateDirectly(centers.subarray(0,count), 0);
    }
  }
  return { update, dispose, splash };
}
