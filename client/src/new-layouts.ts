import { Color3, Mesh, MeshBuilder, TransformNode, VertexData, type Scene } from "@babylonjs/core";
import { waveCutout } from "./arena-visibility";
import { elementField, sprayCards } from "./element-field";
import { Foliage, lightScenery, randomSource } from "./foliage";
import { Sculpt, type Point } from "./sculpt";

const tau = Math.PI * 2;
const orient = `
vec2 rotateField(vec2 p) { return axis*p.x + vec2(-axis.y,axis.x)*p.y; }
`;
const groundVertex =
  orient +
  `
varying vec2 p, ground;
void main(){
  p = position.xz;
  ground = rotateField(p);
  gl_Position = viewProjection*vec4(ground.x,.026,ground.y,1.);
}`;

// Ejected shards tumble out of the frozen ground. Leaves spiral up around
// the trunk instead. Both effects run only while the layout is changing.
function emergence(scene: Scene, field: ReturnType<typeof elementField>, low: boolean, ice: boolean) {
  const cards = sprayCards(scene, ice ? "glacier-shards" : "grove-petals", low ? 236 : 495);
  const pivot = ice
    ? `
    float i = floor(position.x*14.);
    float j = mod(i,7.)-3.;
    vec2 center = vec2(i<7. ? -7. : 7.,(j+sign(j))*4.);
    float spin = phase+.57*t;
    float r = t*(2.3+2.55*seed);
    float h = t*(1.-t)*(8.+11.*position.z);
    color = mix(vec3(.18,.68,1.),vec3(.87,1.,1.),seed);
  `
    : `
    float i = floor(position.x*9.);
    float a = i<6. ? i*1.04719755 : .52359878+i*2.0943951;
    vec2 center = (i<6. ? 12. : 21.)*vec2(cos(a),sin(a));
    float spin = phase+t*5.;
    float r = t*(4.4-1.6*t)+seed;
    float h = t*(2.45+5.61*position.z);
    color = mix(vec3(.28,1.,.51),vec3(1.,.91,.07),seed);
  `;
  field.layer(
    cards,
    orient +
      `
    varying vec2 corner;
    varying vec3 color;
    void main() {
      float phase = position.y*6.2831853;
      float seed = fract(position.x*113.);
      float t = clamp((strength-.24*seed)*1.32,0.,1.);
      ${pivot}
      vec2 q = rotateField(center+r*vec2(cos(spin),sin(spin)));
      float turn = phase+11.*t;
      vec2 u = vec2(cos(turn),sin(turn));
      vec2 shard = uv.x*u*.59+uv.y*vec2(-u.y,u.x);
      float size = (.09+.17*seed)*sin(t*3.14159265);
      corner = uv;
      gl_Position = viewProjection*vec4(vec3(q.x,h,q.y)+billboard(size*shard),1.);
    }`,
    `
    varying vec2 corner;
    varying vec3 color;
    void main() {
      float shape = abs(corner.x)+abs(corner.y);
      gl_FragColor = vec4(color*(corner.x<0. ? .78 : 1.),1.-smoothstep(.72,1.,shape));
    }`,
    -2,
  );
  return cards;
}

// UV carries the obstacle pivot. All 14 clusters share one static mesh and
// grow about their collision centres, even when rejoining mid-transformation.
function crystals(scene: Scene, low: boolean) {
  const mesh = new Mesh("glacier-crystals", scene);
  const data = new VertexData();
  const positions = [],
    uvs = [],
    indices = [];
  const random = randomSource(116);
  for (const x of [-7, 7])
    for (const z of [-16, -12, -8, 0, 8, 12, 16]) {
      const height = 4.2 + random() * 2.2;
      const turn = random() * tau;
      for (let j = 0; j < (low ? 9 : 15); j++) {
        const a = turn + 2.4 * j;
        const dx = Math.cos(a),
          dz = Math.sin(a);
        const tiny = j > 5;
        const radial = !j ? 0 : tiny ? 1.65 : 1.03;
        const w = !j ? 1.18 : tiny ? 0.28 + 0.16 * random() : 0.59 + 0.23 * random();
        const tall = !j ? height : tiny ? 0.52 + 1.14 * random() : height * (0.43 + 0.38 * random());
        const tilt = j ? 0.46 + 0.62 * random() : 0.18 + 0.49 * random();
        // Wide hexagonal foot, long prismatic sides, uneven bevel and pointed cap.
        for (const [ring, radius, elevation] of [
          [0, 1.14, -0.07],
          [1, 0.85, 0.67],
          [2, 0.62, 0.82],
          [3, 0.001, 1],
        ]) {
          for (let i = 0; i < 6; i++) {
            const b = (i * tau) / 6 + a;
            const t = elevation + (ring === 1 || ring === 2 ? Math.cos(b) * 0.074 : 0);
            const r = radial + tilt * t;
            const k = positions.length / 3,
              next = k + (i === 5 ? -5 : 1);
            positions.push(r * dx + w * radius * Math.cos(b), t * tall, r * dz + w * radius * Math.sin(b));
            uvs.push(x, z);
            if (ring) indices.push(k - 6, next - 6, k, next - 6, next, k);
          }
        }
      }
    }
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  data.normals = new Float32Array(positions.length);
  data.applyToMesh(mesh);
  return mesh.convertToFlatShadedMesh();
}

const glacierPixel = `
varying vec2 p, ground;
void main(){
  if(dot(p,p)>784.) discard;
  // The missing crystals at +/-4 on each wall are genuine side exits.
  vec2 q = abs(p);
  float nearZ = q.y<4. ? 0. : clamp(floor(q.y*.25+.5),2.,4.)*4.;
  vec2 offset = q-vec2(7.,nearZ);
  float d = length(offset);
  vec4 a = texture2D(grain,p*.051);
  vec4 b = texture2D(grain,p*.13+(a.rg-.5)*.11);
  vec4 c = texture2D(grain,p*.47+vec2(.014,0.)*time);
  float spread = smoothstep(-1.,1.,strength*29.-d+3.*(a.r-.5));
  float rim = abs(d-2.2*strength);
  float frost = 1.-smoothstep(.31,2.1,d-2.2*strength+1.6*(b.g-.5));
  float crack = (1.-smoothstep(.01,.115,b.b))*(.2+.65*a.g);
  float snow = smoothstep(.49,.72,.54*a.g+.46*b.r+.13*frost);
  float lane = 1.-smoothstep(3.92,4.,q.x);
  float vein = 1.-smoothstep(.0,.06,abs(q.x-4.));
  float pulse = sin(1.6*q.y-3.1*time+sin(2.4*q.x));
  vec3 ice = mix(vec3(.045,.147,.31),vec3(.29,.64,.78),a.g*.69+b.r*.33);
  ice = mix(ice,vec3(.67,.84,.97),snow*.78);
  ice += vec3(.23,.41,.54)*(crack+.37*frost);
  float shadow = length(offset-vec2(sign(p.x),sign(p.y))*.81*strength);
  ice *= 1.-.74*(1.-smoothstep(.12,3.98*strength+.13,shadow));
  ice += vec3(.22,.55,.91)*(1.-smoothstep(.02,.23,rim));
  // Paired chevrons run outwards on a ribbon of polished ice. Leave the
  // centre clear for the player's shadow, reticle and ground warnings.
  float streak = texture2D(grain,vec2(p.x*.44,(q.y-time*6.)*.017)).g;
  float arrow = abs(fract((q.y+abs(q.x-2.44)*.76-time*2.)/3.)-.5);
  arrow = (1.-smoothstep(.026,.093,arrow))*(1.-smoothstep(.54,.82,abs(q.x-2.44)))*smoothstep(.12,1.58,q.y);
  vec3 trail = mix(vec3(.025,.16,.28),vec3(.09,.68,.85),streak);
  trail += vec3(.24,.57,.62)*(.17*pulse+crack*.44+arrow*.81);
  float glimmer = smoothstep(.86,.95,c.r+.18*b.g)*smoothstep(.35,1.,pulse);
  ice = mix(ice,trail,lane)+vec3(.44,.94,1.)*(glimmer+.81*vein);
  gl_FragColor = vec4(ice,spread*strength*(.68+.21*frost+.16*lane));
}`;

const prismVertex =
  orient +
  `
attribute vec3 normal;
varying vec3 worldPoint, local;
varying vec3 face;
void main(){
  float delay = .24*abs(uv.y)/16.;
  float t = smoothstep(delay,1.,strength);
  float rise = t + sin(t*3.141593)*.16;
  vec2 q = rotateField(uv+position.xz*strength);
  local = position;
  worldPoint = vec3(q.x,position.y*rise-.28*(1.-rise),q.y);
  vec2 n = rotateField(normal.xz);
  face = vec3(n.x,normal.y,n.y);
  gl_Position = viewProjection*vec4(worldPoint,1.);
}`;
const prismPixel =
  waveCutout +
  `
varying vec3 worldPoint, local;
varying vec3 face;
void main(){
  if(coversFighter(worldPoint,eye,fighter,2.18,4.)) discard;
  vec3 v = normalize(eye-worldPoint);
  vec3 n = face*sign(dot(face,v));
  vec2 uv = vec2(local.x+.42*local.z,local.y+.23*local.z);
  vec4 a = texture2D(grain,uv*vec2(.4,.055)+n.xz*.19);
  vec4 b = texture2D(grain,uv*.29+.05*a.rg+n.zy*.17);
  float glint = pow(max(0.,dot(n,normalize(vec3(-.69,.75,-.24)+v))),26.);
  float rim = pow(1.-clamp(dot(n,v),0.,1.),2.);
  float light = .5+.5*dot(n,vec3(-.7,.67,-.23));
  float ripple = sin(4.*uv.y+3.*a.r+1.7*time);
  float crack = (1.-smoothstep(.012,.065,b.b))*smoothstep(.38,.78,a.g);
  vec3 body = mix(vec3(.062,.04,.32),vec3(.045,.6,.87),light*.88+.32*a.g);
  body *= .55 + .79*a.r;
  body += vec3(.05,.24,.43)*(.33*ripple+smoothstep(.48,.74,b.g));
  body += vec3(.38,.88,1.)*(rim*.81 + .81*crack + .7*glint);
  body = mix(body,vec3(.73,.97,1.),smoothstep(.38,.9,n.y+.29*(b.r-.4)));
  body += vec3(.17,.35,.58)*(1.-smoothstep(.0,.48,local.y));
  gl_FragColor = vec4(body,.68+.13*light+.19*rim);
}`;

const flurryVertex =
  orient +
  `
varying vec2 corner;
varying float fade;
void main(){
  float age = fract(position.x*41.+time*(.17+.16*position.z));
  float radius = 27.5*sqrt(position.x);
  float t = position.y*6.2831853;
  vec2 q = radius*vec2(cos(t),sin(t));
  q += vec2(age*2.-1.+.3*sin(6.*age),.38*cos(5.*age+t));
  float h = (1.-age)*(4.+position.y*3.);
  float scale = .017 + .091*position.z*position.z;
  vec2 world = rotateField(q);
  vec3 point = vec3(world.x,h,world.y)+billboard(uv*scale);
  corner = uv;
  fade = strength*sin(age*3.14159)*(.67+.33*sin(time*4.+t));
  gl_Position = viewProjection*vec4(point,1.);
}`;
const flurryPixel = `
varying vec2 corner;
varying float fade;
void main(){
  vec2 p = abs(corner);
  float star = max(0.,1.-min(p.x,p.y)*5.);
  float alpha = (1.-smoothstep(.02,1.,dot(p,p)))*(.47+.53*star);
  gl_FragColor = vec4(.85,.99,1.,alpha*fade);
}`;

export function createGlacier(scene: Scene, low: boolean) {
  const field = elementField(scene);
  field.layer(
    MeshBuilder.CreateGround("glacier-trail", { width: 56, height: 56 }, scene),
    groundVertex,
    glacierPixel,
  );
  field.layer(crystals(scene, low), prismVertex, prismPixel, -3);
  field.layer(sprayCards(scene, "glacier-flurry", low ? 290 : 720), flurryVertex, flurryPixel, -2);
  const shards = emergence(scene, field, low, true);
  return {
    update(elapsed: number, strength: number, angle: number, value: number) {
      field.update(elapsed, strength, angle, value);
      shards.setEnabled(strength < 1);
    },
    dispose: field.dispose,
  };
}

// Sculpt the tree in its own coordinates so the roots follow the growing
// collision radius. The branches curl towards the light above each crown.
function elder(scene: Scene, index: number, low: boolean) {
  const tree = new TransformNode("elder-" + index, scene);
  const wood = new Sculpt(tree, "bark");
  const leaves = new Foliage(tree);
  const random = randomSource(3108 + index * 773);
  const tint = Color3.FromHexString;
  const phase = random() * tau;
  const h = 4.85 + random() * 2;
  const origin: Point = [0, 0, 0];
  const polar = (a: number, r: number, y: number, from = origin): Point => [
    from[0] + Math.cos(a) * r,
    y,
    from[2] + Math.sin(a) * r,
  ];
  const trunk = (t: number) => polar(phase + t * 6, 0.38 * t, t * h);
  const facets = low ? 12 : 22;
  const widths = [1.71, 1.43, 1.11, 0.86, 0.81, 0.9, 1.06, 0.87, 0.39, 0.2];
  const heights = [-0.02, 0.068, 0.14, 0.26, 0.38, 0.48, 0.56, 0.63, 0.79, 1];
  wood.surface("#674738", widths.length, facets, (i, j) => {
    const t = heights[i],
      a = (tau * j) / facets + phase + 1.05 * t;
    const rib = 0.06 * Math.sin(5 * a + 2 * t) + 0.07 * (j % 2);
    return polar(a, widths[i] + rib, h * t, trunk(t));
  });
  const greens = [
    ["#139b98", "#27b689", "#59c563", "#93d631", "#cfeb55"],
    ["#137c93", "#14aba8", "#27c99a", "#77d74e", "#bdea50"],
    ["#159284", "#359b5c", "#79bf51", "#b6d636", "#ffdf4a"],
  ][index % 3];
  const buds = ["#5dffd7", "#ffcb62", "#b7ff48"];
  for (let j = 0; j < 8; j++) {
    // Tall roots buttress the trunk, intertwining with gold sap channels.
    const a = (j * tau) / 8 + phase;
    const root: Point[] = [
      polar(a - 0.17, 2.88, -0.08),
      polar(a, 2.3, 0.19),
      polar(a + 0.21, 1.52, 0.46),
      polar(a + 0.32, 0.94, 1.02),
      polar(a + 0.6, 0.78, 1.77, trunk(0.29)),
      polar(a + 1.05, 0.75, 2.46, trunk(0.39)),
      polar(a + 1.44, 0.78, h * 0.56, trunk(0.56)),
    ];
    wood.tube(
      j % 2 ? "#946034" : "#805137",
      root,
      [0.065, 0.24, 0.39, 0.4, 0.24, 0.19, 0.085],
      low ? 9 : 13,
      low ? 1 : 2,
    );
    if (j % 2 === 0 || !low) {
      const flow = root.map(([x, y, z], i): Point => {
        const w = [0.03, 0.2, 0.29, 0.26, 0.21, 0.17, 0.08][i];
        return polar(a + i * 0.22, w, y + w * (i < 4 ? 0.87 : 0.13), [x, y, z]);
      });
      wood.tube(j % 3 ? "g#73faba" : "g#ffbe5a", flow, [0.008, 0.021, 0.044, 0.036, 0.035, 0.025, 0.009], 6, 1);
    }
    const s = 0.65 + random() * 0.53;
    leaves.spray(2, polar(a - 0.35, 1.91, 0.37), 1.68 * s, s, 1.2 - a, 0.29, tint(greens[j % 4]), 0.54);
    const b = j * 2.39996 + phase;
    const t = j / 8;
    const y = h * (0.63 + 0.34 * t);
    const bend = 1.39 + random() * 0.71 + 0.31 * Math.cos(phase - b);
    const tip = polar(b, bend, y);
    const path: Point[] = [
      trunk(0.35 + t * 0.17),
      polar(b - 0.51, 1.07, y - 0.98),
      polar(b - 0.31, bend, y - 0.61),
      tip,
    ];
    wood.tube(j % 2 ? "#976435" : "#7f5030", path, [0.38, 0.29, 0.18, 0.066], low ? 9 : 13, low ? 1 : 2);
    // Suspended buds on the underside of branches, framed by trailing leaves.
    if (!(j % 2)) {
      const lamp = polar(b - 0.22, bend + 0.22, y - 1.42 - 0.63 * random());
      wood.tube("#647030", [path[2], lamp], 0.031, 6, 1);
      wood.orb("g" + buds[(index + j) % 3], lamp, [0.107, 0.197, 0.107]);
    } else {
      leaves.spray(3, polar(b, bend + 0.38, y - 0.73), 1.02, 1.95, 1.57 - b, 0.11, tint("#4cad62"), 0.68);
    }
    const spread = 1.09 + random() * 0.47;
    const leaf = tint(greens[Math.floor(t * 4)]);
    leaves.spray(0, tip, 2.72 * spread, 1.94 * spread, b, 1.37, leaf);
    for (let i = 0; i < (low ? 2 : 4); i++) {
      const d = b + 1.57 * i;
      const center = polar(d, 0.59 * spread, y + random() * 0.58 - 0.33, tip);
      leaves.spray(0, center, 1.69 * spread, 1.46 * spread, 1.57 - d, 0.46, leaf.scale(0.89 - 0.15 * Math.sin(d)));
      if (i === 0)
        leaves.spray(1, polar(d, 0.45, y + 0.49, tip), 2.21 * spread, 1.65 * spread, b, 1.18, tint(greens[3]));
    }
  }
  for (let i = 0; i < 5; i++) {
    leaves.spray(0, polar(i * 2.39, 0.51, h + 0.21 * i), 2.43, 1.72, i * 1.72, 0.5 + i * 0.25, tint(greens[i]));
  }
  lightScenery(wood.finish());
  leaves.finish();
  return tree;
}

const grovePixel = `
varying vec2 p, ground;
float stroke(float d,float w){
  return 1.-smoothstep(w,w+.06,abs(d));
}
void main(){
  float r = length(p);
  if(r>28.) discard;
  // The maximum projection on the six inner and three outer spokes picks
  // the nearest tree without sampling a shadow map or iterating over props.
  vec2 q = abs(p);
  float near6 = max(q.x,.5*q.x+.8660254*q.y);
  float near3 = max(.8660254*q.x+.5*p.y,-p.y);
  float d = sqrt(max(0.,dot(p,p)+min(144.-24.*near6,441.-42.*near3)));
  vec4 a = texture2D(grain, p*.065);
  vec4 b = texture2D(grain, p*.189+.16*(a.rg-.5));
  vec4 c = texture2D(grain, p*.45+.05*(b.rg-.5));
  float spread = smoothstep(-1.,1.,strength*23.-d+3.*(a.r-.5));
  float light = .51*a.g+.31*b.r+.18*c.r;
  float glow = smoothstep(.54,.65,light+.029*sin(time*1.4+b.g*8.+p.x));
  vec3 moss = mix(vec3(.015,.059,.095),vec3(.09,.47,.32),light);
  moss *= .48+.79*c.g;
  moss += vec3(.27,.34,.079)*glow*.49;
  float grass = smoothstep(.21,.64,c.r)*smoothstep(.41,.6,b.r);
  moss += vec3(.13,.21,.017)*grass;
  float shadow = 1.-smoothstep(.1,6.27*strength+.12,d+2.42*(b.r-.5));
  moss *= 1.-.81*shadow;
  // A soft luminous root boundary is readable even beneath the crown.
  float bark = abs(d-2.9*strength);
  moss += vec3(.21,.57,.23)*(1.-smoothstep(.0,.44,bark))*smoothstep(.25,.55,b.g);
  float pollen = smoothstep(.83,.91,c.r+.21*b.g)*smoothstep(.51,.65,c.g);
  moss += vec3(1.,.79,.15)*pollen;
  float alpha = spread*strength*(.76+.18*shadow);
  vec2 delta = ground-6.*vec2(cos(value),sin(value));
  float dist = length(delta);
  if(dist<4.2) {
    // Twin interwoven stems and a four-petal bloom travel with the heal.
    float theta = atan(delta.y,delta.x+.0001);
    float petal = sin(theta*4.-time*.87);
    float stem = .15*sin(theta*8.+time*1.73);
    float filigree = stroke(abs(dist-2.56)-abs(stem),.01);
    float bloom = stroke(dist-(1.14+.59*petal),.02);
    float ring = stroke(dist-3.,.056);
    float bright = 1.-smoothstep(.0,.6,abs(dist-3.));
    float glow = 1.-smoothstep(.16,3.,dist);
    float wash = 1.-smoothstep(2.94,3.,dist);
    moss = mix(moss,vec3(.012,.69,.32),wash*.68);
    moss += vec3(.16,.42,.25)*(glow+bright);
    moss += vec3(.69,.94,.18)*filigree*.69+vec3(.16,1.,.62)*bloom*.58;
    moss = mix(moss,vec3(.76,1.,.59),ring);
    alpha = max(alpha,(.79*wash+.19*bright)*strength);
  }
  gl_FragColor = vec4(moss,alpha);
}`;

const moteVertex = `
varying vec2 corner;
varying vec4 fx;
void main(){
  float t = position.x;
  float phase = position.y*6.2831853;
  float age = fract(t*47.+time*(.21+position.z*.24));
  vec2 dir = vec2(cos(phase),sin(phase));
  vec2 q;
  float h, size;
  if(t<.12){
    q = 6.*vec2(cos(value),sin(value))+dir*sqrt(position.z)*2.68;
    h = .07+2.35*age;
    size = t<.034 ? .165 : .079;
  } else {
    q = dir*27.*sqrt(position.z)+vec2(.57*cos(5.*age),.42*sin(4.*age+phase));
    h = .1+age*(1.9+3.24*position.z);
    size = .08+.19*position.y;
  }
  corner = uv;
  fx = vec4(t,age,phase,sin(age*3.14159)*strength);
  gl_Position = viewProjection*vec4(vec3(q.x,h,q.y)+billboard(uv*size),1.);
}`;
const motePixel = `
varying vec2 corner;
varying vec4 fx;
void main(){
  float d = dot(corner,corner);
  vec2 p = abs(corner);
  if(fx.x<.034){
    float crossMark = (1.-smoothstep(.21,.28,min(p.x,p.y)))*(1.-smoothstep(.67,.78,max(p.x,p.y)));
    gl_FragColor = vec4(.73,1.,.58,fx.w*(crossMark+.11*(1.-smoothstep(.01,.98,d))));
    return;
  }
  float core = 1.-smoothstep(.01,.082,d);
  float halo = .6*pow(max(0.,1.-d),3.);
  vec3 col = fx.x<.12 ? vec3(.56,1.,.38) : mix(vec3(.29,1.,.75),vec3(1.,.74,.06),step(.43,fx.x));
  gl_FragColor = vec4(col+.37*core,fx.w*(halo+core)*(.79+.21*sin(time*5.+fx.z)));
}`;

// Group the streaks into soft openings in the canopy. Keep them behind
// combat warnings and fade their edges instead of hard clipping at the floor.
const sunVertex = `
varying vec2 corner;
varying float fade;
void main(){
  float theta = floor(position.x*8.)*.785398+time*.036;
  float radius = 4.+16.*fract(.37*floor(position.x*8.));
  vec2 q = vec2(cos(theta),sin(theta))*radius;
  float t = .5+.5*uv.y;
  q += vec2(position.z*3.,position.y*1.5) + vec2(-5.38,1.85)*t;
  corner = uv;
  fade = (.046+.083*position.z)*strength*(.84+.16*sin(time*2.+theta));
  vec3 point = vec3(q.x,.03+t*11.,q.y)+billboard(vec2(uv.x*(.52+position.y*2.3)*(1.-.43*t),0.));
  gl_Position = viewProjection*vec4(point,1.);
}`;
const sunPixel = `
varying vec2 corner;
varying float fade;
void main(){
  float v = 1.-smoothstep(.0,1.,abs(corner.x));
  v *= 1.-smoothstep(.49,1.,abs(corner.y));
  gl_FragColor = vec4(.93,1.,.52,fade*v);
}`;

export function createGrove(scene: Scene, low: boolean) {
  const field = elementField(scene);
  field.layer(MeshBuilder.CreateGround("grove-moss", { width: 56, height: 56 }, scene), groundVertex, grovePixel);
  field.layer(sprayCards(scene, "grove-sunbeams", low ? 22 : 38), sunVertex, sunPixel, -3);
  field.layer(sprayCards(scene, "grove-fireflies", low ? 220 : 430), moteVertex, motePixel, -2);
  const petals = emergence(scene, field, low, false);
  const grove = new TransformNode("elder-ring", scene);
  const trees = Array.from({ length: 9 }, (_, i) => {
    const tree = elder(scene, i, low);
    const a = i < 6 ? (i * tau) / 6 : tau / 12 + ((i - 6) * tau) / 3;
    const r = i < 6 ? 12 : 21;
    tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    tree.rotation.y = i * 2.39;
    tree.parent = grove;
    return tree;
  });
  return {
    update(elapsed: number, strength: number, angle: number, value: number) {
      field.update(elapsed, strength, angle, value);
      petals.setEnabled(strength < 1);
      grove.rotation.y = -angle;
      const rise = Math.max(0.001, strength);
      for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        const t = Math.max(0, (strength - 0.025 * i) / (1 - 0.025 * i));
        tree.scaling.set(rise, 0.001 + t * t * (3 - 2 * t), rise);
        tree.position.y = -0.36 * (1 - rise);
      }
    },
    dispose() {
      field.dispose();
      grove.dispose(false, true);
    },
  };
}
