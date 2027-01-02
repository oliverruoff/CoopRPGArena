import { Mesh, MeshBuilder, VertexBuffer, VertexData, type Scene } from "@babylonjs/core";
import { waveCutout } from "./arena-visibility";
import { elementField, sprayCards } from "./element-field";
import { randomSource } from "./foliage";

const radius = 28;

// Cut the original paving down the meridian, preserving both its UVs and
// vertex lighting. Each island travels with its own half of the players.
function divide(scene: Scene) {
  const floor = scene.getMeshByName("arena-floor")!;
  const enabled = floor.isEnabled(false);
  const islands = [-1, 1].map(side => {
    const half = MeshBuilder.CreateCylinder(side > 0 ? "rift-east" : "rift-west", {
      diameter: 2 * radius, tessellation: 64, arc: .5, height: 1.55, enclose: true,
    }, scene);
    half.parent = floor.parent;
    half.rotation.y = -side * Math.PI / 2;
    half.position.y = floor.position.y;
    half.material = floor.material;
    half.receiveShadows = true;
    half.isPickable = false;
    const points = half.getVerticesData(VertexBuffer.PositionKind)!;
    const colors = [], uv = [];
    for (let i = 0; i < points.length; i += 3) {
      const x = -side * points[i + 2] / radius, z = side * points[i] / radius;
      const r = Math.hypot(x, z), sun = .1 * z - .08 * x;
      uv.push(.5 + .5 * x, .5 + .5 * z);
      colors.push(1.09 - .44 * r + sun, 1.03 - .34 * r + sun, 1.02 - .19 * r + sun * .5, 1);
    }
    half.setVerticesData(VertexBuffer.ColorKind, colors);
    half.setVerticesData(VertexBuffer.UVKind, uv);
    return {half, side};
  });
  // Move the entire aqueduct, its waterfalls and the vegetation as one.
  // Leave the original channel underneath so there are no gaps on the rim.
  const scenery = scene.meshes.filter(m => m.parent === floor.parent &&
    (m.name.startsWith("sanctum-") || m.name === "sunfall-leaves")).map(mesh => {
    const frozen = mesh.isWorldMatrixFrozen;
    if (frozen) mesh.unfreezeWorldMatrix();
    return {mesh, frozen, scale: mesh.scaling.clone()};
  });
  floor.setEnabled(false);
  return {
    move(span: number) {
      for (const {half, side} of islands) half.position.x = side * span;
      for (const {mesh, scale} of scenery) {
        mesh.scaling.x = scale.x * (1 + span / radius);
        mesh.scaling.z = scale.z * (1 + .21 * span / radius);
      }
    },
    restore() {
      for (const {mesh, scale, frozen} of scenery) {
        mesh.scaling.copyFrom(scale);
        if (frozen) mesh.freezeWorldMatrix();
      }
      for (const {half} of islands) half.dispose();
      floor.setEnabled(enabled);
    },
  };
}

// A connected irregular lattice of basalt columns. Each stone has a
// bevel and a skirt extending below the river. Neighbours share endpoints
// even while the columns are surfacing at different speeds.
function columns(scene: Scene, low: boolean) {
  const random = randomSource(3613);
  const grid = low ? 8 : 10, rows = low ? 26 : 34;
  const points = Array.from({length: rows + 1}, (_, j) =>
    Array.from({length: grid + 1}, (_, i) => [
      2 * (i + (i && i < grid ? .73 * (random() - .5) : 0)) / grid - 1,
      radius * (2 * (j + (j && j < rows ? .71 * (random() - .5) : 0)) / rows - 1),
    ]));
  const positions = [], uvs = [], indices = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < grid; i++) {
    const corners = [points[j][i], points[j][i+1], points[j+1][i+1], points[j+1][i]];
    const x = corners.reduce((sum, p) => sum + p[0], 0) * .25;
    const z = corners.reduce((sum, p) => sum + p[1], 0) * .25;
    const seed = random();
    const start = positions.length / 3;
    for (const [k, [w, depth, light]] of [[.85, 0, 0], [.98, -.048, .36], [1, -.14, 1], [1, -1.65, .25]].entries()) {
      for (const [v, [cx, cz]] of corners.entries()) {
        positions.push(x + (cx-x)*w, depth, z + (cz-z)*w);
        uvs.push(seed, light);
        if (k) {
          const a = start + 4*k + v, b = start + 4*k + (v+1)%4;
          indices.push(a,b,a-4,b,b-4,a-4);
        }
      }
    }
    indices.push(start,start+1,start+2,start+2,start+3,start);
  }
  const mesh = new Mesh("rift-crust", scene);
  const data = new VertexData();
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  data.applyToMesh(mesh);
  return mesh;
}

const pulse = `
float burst(){
  float d = min(abs(time-3.2),min(abs(time-8.),abs(time-13.)));
  return 1.-smoothstep(.0,.78,d);
}
vec3 pigment(float z){
  return z > 0. ? vec3(1.,.254,.038) : vec3(.092,.91,.58);
}
`;
const landVertex = `
varying vec3 p;
varying vec2 stone;
void main(){
  float start = uv.x * .31;
  float lift = smoothstep(start,.79+start*.53,strength);
  p = vec3(position.x*value,position.y-.009-.84*(1.-lift),position.z);
  stone = uv;
  gl_Position = viewProjection*vec4(p,1.);
}`;
const landPixel = pulse + `
varying vec3 p;
varying vec2 stone;
void main(){
  vec2 q = p.xz + p.y * vec2(.37,1.);
  vec4 a = texture2D(grain,q*.078);
  vec4 b = texture2D(grain,q*.29+(a.rg-.5)*.11);
  vec4 c = texture2D(grain,q*.71+(b.rg-.5)*.05);
  float nearEdge = smoothstep(value-1.6,value,abs(p.x));
  float shaft = length(vec2(p.x,abs(p.z)-8.));
  float halo = 1.-smoothstep(1.,5.8,shaft);
  vec3 light = mix(vec3(1.,.28,.074),pigment(p.z),halo);
  float heat = .94-.89*smoothstep(.03,1.,strength)+.4*nearEdge+halo*(.48+.38*burst());
  float flow = .52+.25*sin(p.z*2.+time*3.+a.r*7.)+.31*b.r;
  float grainy = .5*b.r+.25*c.r+.25*a.g;
  vec3 slate = mix(vec3(.08,.063,.098),vec3(.39,.34,.33),grainy*(.83+stone.x*.45));
  float hair = (1.-smoothstep(.015,.102,a.b))*smoothstep(.28,.65,b.g);
  float fissure = 1.-smoothstep(.0,.078,abs(p.x+1.41*(a.r-.5)+.46*(b.r-.5)));
  float seam = pow(stone.y,2.);
  slate *= 1.-.56*seam-.36*hair;
  slate += light*(.31*heat+(.19+.91*heat)*flow*(hair+.77*seam)+fissure*.79*flow);
  slate += vec3(.72,.55,.35)*smoothstep(.68,.92,grainy)*.39;
  gl_FragColor = vec4(slate,1.);
}`;

// Break up the join between paving and basalt. The two ranges of displaced
// cracks move with the banks rather than stretching with the new land.
const crackVertex = `
varying vec2 q;
void main(){
  q = position.xz;
  gl_Position = viewProjection*vec4(q.x,.006,q.y,1.);
}`;
const crackPixel = `
varying vec2 q;
void main(){
  float gap = abs(q.x)-value;
  if(gap>4.4 || gap< -1.78 || length(vec2(max(0.,gap),q.y))>27.98) discard;
  vec2 p = vec2(gap*sign(q.x),q.y);
  vec4 a = texture2D(grain,p*.066);
  vec4 b = texture2D(grain,p*.141+(a.rg-.5)*.069);
  vec4 c = texture2D(grain,p*.49+(b.rg-.5)*.061);
  float teeth = mix(a.r,b.g,.24)*3.2-.48;
  float lip = gap-teeth;
  float edge = smoothstep(-1.78,-.31,gap);
  float sheet = edge*(1.-smoothstep(.0,.5,lip));
  float stress = 1.-smoothstep(-.18,2.4,lip);
  float crack = 1.-smoothstep(.005,.112,b.b);
  float shard = 1.-smoothstep(.01,.112,c.b);
  float breakage = smoothstep(.44,.67,a.r)*shard;
  float heat = .49+.45*sin(3.141592*strength)+.31*sin(time*2.7+a.g*9.);
  float hot = (1.-smoothstep(-.4,.31,lip))*crack+.34*breakage;
  vec3 rock = mix(vec3(.092,.077,.10),vec3(.36,.31,.32),b.r*.32+.68*c.r);
  rock *= 1.-.75*crack-.46*breakage;
  vec3 light = vec3(1.,.276,.039);
  vec3 color = rock+light*heat*(.16+1.16*hot+.28*sheet*sheet);
  float alpha = max(sheet,edge*stress*(.73*crack+.23+.31*breakage));
  gl_FragColor = vec4(color,alpha*smoothstep(.01,.29,strength));
}`;

// Stylised portals are embedded in the walkable paving. Counter-rotating
// inlays accelerate before each emergence, then fall quiet after the last.
const ventVertex = `
varying vec2 surface;
void main(){
  surface = vec2(position.x*smoothstep(.23,.82,strength),position.z);
  gl_Position = viewProjection*vec4(surface.x,.008,surface.y,1.);
}`;
const ventPixel = pulse + `
varying vec2 surface;
float line(float v,float width){
  return 1.-smoothstep(width,width+.043,abs(v));
}
void main(){
  vec2 p = vec2(surface.x,abs(surface.y)-8.);
  float r = length(p);
  if(r>3.96) discard;
  float a = atan(p.y,p.x+.0001);
  float blaze = burst();
  float ember = .43+.57*(1.-smoothstep(13.08,14.4,time));
  vec3 gem = pigment(surface.y);
  float angle = a-.31*time-.63*blaze;
  float b = mod(angle+.2617994,.5235988)-.2617994;
  vec2 facet = vec2(cos(b),sin(b))*r-vec2(2.21,0.);
  float diamond = abs(facet.x)*.66+abs(facet.y);
  float bevel = line(diamond-.245,.038);
  float inset = 1.-smoothstep(.14,.20,diamond);
  float inner = line(r-1.83,.026);
  float wire = line(r-2.67,.019)+line(r-1.57,.013);
  float band = 1.-smoothstep(.35,.52,abs(r-2.15));
  float runes = line(r-2.84,.045)*smoothstep(.13,.21,sin(a*24.+time*2.7));
  vec4 ore = texture2D(grain,p*.14);
  float flicker = .66+.31*sin(angle*6.+4.*ore.g);
  vec3 brass = mix(vec3(.125,.057,.032),vec3(.97,.64,.29),.5*flicker+.76*ore.r);
  vec3 gold = brass*(.72*bevel+wire)+gem*(inset*(.54+.5*flicker)+inner+runes);
  float twist = cos(4.*a-r*7.+time*4.8+ore.r*4.);
  vec2 swirl = vec2(cos(a+twist),sin(a+twist))*r;
  float noise = texture2D(grain,swirl*.153+time*vec2(.047,-.053)).r;
  float wake = clamp(noise*.74+twist*.19+.16,0.,1.);
  float core = 1.-smoothstep(.18,1.67,r);
  float spark = pow(max(.0,1.-r*.87),3.);
  vec3 fire = gem*(wake*1.36+.93*core+.23*blaze)+vec3(1.,.91,.54)*(spark+.37*wake*wake+core*.48*blaze);
  float vortex = 1.-smoothstep(1.37,1.76,r+.3*(noise-.5));
  vec3 col = mix(vec3(.061,.039,.05)+.12*brass*band,fire,vortex);
  col += gold+.2*gem*blaze;
  float shine = .12*(1.-smoothstep(2.4,3.96,r))+.26*line(r-2.69,.2);
  col += gem*shine;
  float nearHero = step(0.,fighter.y)*(1.-smoothstep(.8,2.4,distance(fighter.xz,surface)));
  float opacity = (1.-smoothstep(2.88,3.64,r))*smoothstep(.5,.91,strength);
  gl_FragColor = vec4(col*(.78+.22*ember)*(1.-.53*nearHero),opacity*ember);
}`;

// Low-sided shards travel in short, independent ballistic arcs. Some settle
// at the two banks, while the others are expelled by the three summonings.
function ejecta(scene: Scene, count: number) {
  const random = randomSource(69444), data = new VertexData();
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < count; i++) {
    const seed = random();
    const start = positions.length/3;
    for (const [k, [w, y]] of [[.08,-1],[1,-.38],[.71,.56],[.12,1]].entries()) {
      for (let j = 0; j < 5; j++) {
        const a = j*Math.PI*.4;
        const r = w*(.76+.49*random());
        positions.push(Math.cos(a)*r+.18*y, y+.22*random(), Math.sin(a)*r);
        uvs.push((i+.5)/count, seed);
        if (k) {
          const m = start + 5*k + j, n = start + 5*k + (j+1)%5;
          indices.push(m,n,m-5,n,n-5,m-5);
        }
      }
    }
    for (const top of [start, start+15]) {
      for (let j = 1; j <= 3; j++) indices.push(top,top+j,top+j+1);
    }
  }
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  data.normals = new Float32Array(positions.length);
  const mesh = new Mesh("rift-ejecta", scene);
  data.applyToMesh(mesh);
  return mesh.convertToFlatShadedMesh();
}
const stoneVertex = pulse + `
attribute vec3 normal;
varying vec3 point, color;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  float side = sign(uv.x-.5);
  float type = fract(uv.x*2.);
  float seed = uv.y;
  float age, size, height, pitch;
  vec3 light;
  vec2 origin;
  if(type<.70){
    age = smoothstep(.49*seed,.61+.39*seed,strength);
    float arc = age*(1.-age)*4.;
    origin = vec2(side*value+(seed-.33)*side*strength*2.39,(type/.70-.5)*53.);
    height = arc*(1.2+4.*fract(seed*7.))-.034;
    size = (.14+.27*fract(seed*9.))*strength;
    pitch = age*8.+seed*11.;
    light = vec3(.91,.18,.025)*(.17+.37*arc);
  } else {
    float dt = time-(time<5.5?3.2:time<10.?8.:13.);
    age = smoothstep(-.40+.44*seed,.94+.69*seed,dt);
    float arc = age*(1.-age)*4.;
    float a = type*23.+age;
    origin = vec2(0.,side*8.)+vec2(cos(a),sin(a))*(.36+age*(1.78+1.91*fract(seed*9.)));
    height = arc*(1.5+seed*3.4);
    size = arc*(.081+.163*seed);
    pitch = age*10.+seed*5.;
    light = pigment(side)*(.24+.54*burst());
  }
  vec3 n = normal;
  n.xy = turn(pitch)*n.xy;
  vec3 p = position;
  p.xy = turn(pitch)*p.xy;
  float lit = abs(dot(n,vec3(.39,.91,.08)));
  color = mix(vec3(.045,.037,.062),vec3(.36,.29,.26),lit)+light*abs(n.y);
  point = vec3(origin.x,height,origin.y)+p*size;
  gl_Position = viewProjection*vec4(point,1.);
}`;
const stonePixel = waveCutout + `
varying vec3 point, color;
void main(){
  if(coversFighter(point,eye,fighter,1.53,4.)) discard;
  gl_FragColor = vec4(color,1.);
}`;

const debrisVertex = pulse + `
varying vec3 point;
varying vec2 coord;
varying vec4 fx;
void main(){
  float seed = position.y;
  float type = fract(position.x*2.);
  float side = sign(position.x-.5);
  float a = position.z*6.2831853;
  float age = fract(time*(.49+.53*seed)+position.x*93.);
  float arc = age*(1.-age)*4.;
  float blaze = burst();
  float size, stretch, opacity;
  vec2 center;
  float h;
  vec3 color;
  if(type<.39){
    float shock = sin(strength*3.141592);
    float z = 55.*(fract(type*19.)-.5);
    float d = value*(.94+.08*cos(a+age*7.));
    center = vec2(side*d,z+age*sin(a));
    h = arc*(.97+seed*3.46)*(.1+shock);
    size = type<.072 ? .73+age*.81 : .041+.13*seed;
    stretch = type<.072 ? .91 : 1.4;
    opacity = arc*shock*(type<.072?.44:1.);
    color = type<.072 ? vec3(.74,.52,.33) : vec3(.89,.38,.055);
  } else {
    float surge = blaze*.9+.35*(1.-smoothstep(13.12,14.2,time));
    float orbit = a+age*3.8;
    float radial = (.36+seed)*(.45+age*(1.33+surge));
    center = vec2(0.,side*8.)+vec2(cos(orbit),sin(orbit))*radial;
    h = .07+age*(.66+seed*1.6+surge*4.41);
    size = type<.52 ? .22*(1.-age*.71) : .026+.04*seed;
    stretch = type<.52 ? 2.65 : 1.45+age;
    opacity = arc*smoothstep(.56,.88,strength)*(.18+.82*surge);
    color = pigment(side);
  }
  point = vec3(center.x,h,center.y)+billboard(uv*vec2(size,size*stretch));
  coord = uv;
  fx = vec4(color,opacity);
  gl_Position = viewProjection*vec4(point,1.);
}`;
const debrisPixel = waveCutout + `
varying vec3 point;
varying vec2 coord;
varying vec4 fx;
void main(){
  if(coversFighter(point,eye,fighter,1.76,4.)) discard;
  float d = dot(coord,coord);
  float core = 1.-smoothstep(.0,.46,d);
  float alpha = 1.-smoothstep(.08,1.,d);
  gl_FragColor = vec4(fx.rgb+.48*core,alpha*fx.w);
}`;

export function createRift(scene: Scene, low: boolean) {
  const {move, restore} = divide(scene);
  const field = elementField(scene);
  field.layer(columns(scene, low), landVertex, landPixel, null);
  field.layer(ejecta(scene, low ? 104 : 196), stoneVertex, stonePixel, null);
  field.layer(MeshBuilder.CreateGround("rift-fractures", {width: 25, height: 56}, scene), crackVertex, crackPixel, -5);
  field.layer(MeshBuilder.CreateGround("rift-vents", {width: 8, height: 24}, scene), ventVertex, ventPixel);
  field.layer(sprayCards(scene, "rift-sparks", low ? 244 : 476), debrisVertex, debrisPixel, -3);
  return {
    update(elapsed: number, strength: number, angle: number, value: number) {
      move(value);
      field.update(elapsed, strength, angle, value);
    },
    dispose() {
      field.dispose();
      restore();
    },
  };
}
