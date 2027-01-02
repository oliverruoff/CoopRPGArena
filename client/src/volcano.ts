import { Mesh, MeshBuilder, VertexData, type Scene } from "@babylonjs/core";
import { waveCutout } from "./arena-visibility";
import { elementField, sprayCards } from "./element-field";
import { randomSource } from "./foliage";

const vents = `
vec2 vent(float i){
  float a = i*2.0943951;
  return 12.*(axis*cos(a)+vec2(-axis.y,axis.x)*sin(a));
}
float pressure(){
  return smoothstep(3.5,7.,value);
}
`;
const magma = `
vec3 rockFire(float heat){
  vec3 col = mix(vec3(.24,.012,.026),vec3(.96,.105,.018),smoothstep(.2,.52,heat));
  col = mix(col,vec3(1.13,.53,.038),smoothstep(.49,.81,heat));
  return mix(col,vec3(1.14,.94,.46),smoothstep(.73,1.08,heat));
}
`;

const poolVertex = `
varying vec2 surface;
void main(){
  surface = position.xz;
  vec2 q = axis*surface.x + vec2(-axis.y,axis.x)*surface.y;
  gl_Position = viewProjection*vec4(q.x,.028,q.y,1.);
}`;

// The glowing front is the exact damaging rim. A layer of char spreads over
// the flagstones from each vent as the three peaks break through the floor.
const poolPixel = magma + `
varying vec2 surface;
void main(){
  if(dot(surface,surface)>28.*28.) discard;
  // Floor coordinates are already rotated by the server's event angle.
  // Three equal sectors meet at the centre, each with a vent 12 metres out.
  vec2 center = surface.x>.57735027*abs(surface.y)
    ? vec2(12.,0.) : vec2(-6.,surface.y>0.?10.392305:-10.392305);
  vec2 p = surface-center;
  float r = length(p);
  float edge = r-value;
  vec4 soot = texture2D(grain,surface*.064);
  vec4 stone = texture2D(grain,surface*.124 + .18*(soot.rg-.5));
  float warm = exp(-.46*max(0.,edge));
  float spread = smoothstep(0.,4.,strength*27.-r+3.*(soot.g-.5))*smoothstep(0.,.12,strength);
  float fault = (1.-smoothstep(.02,.122,stone.b))*smoothstep(.4,.68,soot.g);
  float flicker = .77 + .23*sin(12.*soot.r+2.7*time);
  vec3 ash = mix(vec3(.087,.049,.092),vec3(.27,.12,.102),soot.r*stone.g);
  ash += vec3(.34,.084,.013)*(fault*flicker*(.52+warm)+warm*warm);
  float dust = spread*clamp(.24+.54*stone.g+.22*warm,.0,.76);
  if(edge>.10){
    gl_FragColor = vec4(ash,dust);
    return;
  }
  vec2 radial = p/max(r,.01);
  vec4 a = texture2D(grain,p*.107+vec2(.019,-.017)*time);
  // A bounded radial distortion keeps flows coherent on long waves.
  vec2 flow = radial*.041*sin(2.4*r - 1.67*time);
  vec4 b = texture2D(grain,p*.18+(a.rg-.5)*.21+flow);
  vec4 c = texture2D(grain,p*.52+(b.rg-.5)*.084);
  float glow = 1.-smoothstep(.03,1.6,abs(edge));
  float crust = smoothstep(.06,.32,b.b)*smoothstep(.31,.52,b.r*.56+a.g*.44);
  float crack = 1.-smoothstep(.02,.13,c.b);
  float ripple = sin(5.4*r + a.r*7. - 4.7*time);
  float heat = .28*a.g + .39*b.r + .22*c.g + .15*(1.-smoothstep(.03,.25,b.b))
               + .12*crack + .12*ripple + .14*glow;
  vec3 lava = mix(rockFire(heat),vec3(.125,.043,.104)*(.6+c.r),crust*.94);
  vec3 rim = vec3(1.,.74,.19) + .13*sin(time*4.+b.g*2.);
  lava = mix(lava,rim,1.-smoothstep(.03,.135,abs(edge)));
  // Keep the immediate footing dark enough to see red attack warnings.
  vec2 localPlayer = vec2(dot(fighter.xz,axis),dot(fighter.xz,vec2(-axis.y,axis.x)));
  float nearHero = step(0.,fighter.y)*(1.-smoothstep(.25,4.1,distance(surface,localPlayer)));
  lava *= 1.-.52*nearHero;
  float outside = smoothstep(.0,.1,edge);
  float alpha = mix(.94*strength,dust,outside);
  gl_FragColor = vec4(mix(lava,ash,outside),alpha);
}`;

// A broken lip overhangs the inner crater. Uneven strata connect it to a
// wide skirt, with the same tall ribs running through several courses of rock.
function cones(scene: Scene, sides: number) {
  const mesh = new Mesh("volcanic-craters", scene);
  const data = new VertexData();
  const random = randomSource(814);
  const positions = [], uvs = [], indices = [];
  const rings = [
    // Radius, height, radial roughness, vertical roughness, glow at the mouth.
    [0, 2.26, 0, 0, 1], [.49, 2.23, .04, .03, 1],
    [.63, 2.46, .06, .23, .62], [.84, 2.58, .12, .32, .22],
    [1.01, 2.04, .11, .33, .05], [1.28, 1.62, .15, .16, 0],
    [1.37, 1.33, .17, .24, 0], [1.68, .84, .19, .23, 0],
    [1.85, .58, .21, .22, 0], [2.41, .18, .27, .12, 0],
    [2.92, -.04, .24, .04, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const ribs = Array.from({ length: sides }, () => random()*2-1);
    for (const [j, [radius, height, roughness, jag, fire]] of rings.entries()) {
      for (let k = 0; k < sides; k++) {
        const a = 2*Math.PI*k/sides + (j % 2)*.034 + i*1.72;
        const r = radius + roughness*(ribs[k]+(random()-.5)*.91);
        const y = height + jag*(ribs[k]+(random()-.5)*.78);
        const index = positions.length/3, next = index + (k === sides-1 ? 1-sides : 1);
        positions.push(r*Math.cos(a),y,r*Math.sin(a));
        uvs.push(i,fire);
        if (j) indices.push(index,next,index-sides);
        if (j > 1) indices.push(next,next-sides,index-sides);
      }
    }
  }
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  // Compute one normal per facet at creation time. No derivative extension
  // is needed on devices that fall back to WebGL 1.
  data.normals = new Float32Array(positions.length);
  data.applyToMesh(mesh);
  return mesh.convertToFlatShadedMesh();
}

const coneVertex = vents + `
attribute vec3 normal;
varying vec3 worldPoint, local;
varying float mouth, light;
void main(){
  mouth = uv.y;
  local = position;
  float lift = clamp(1.35*strength-.35,0.,1.);
  vec2 q = vent(uv.x)+position.xz*strength;
  float h = lift*position.y-.65*(1.-lift);
  h += .12*mouth*sin(time*7.+position.x*5.);
  worldPoint = vec3(q.x,h,q.y);
  vec3 n = dot(normal,eye-worldPoint)<0. ? -normal : normal;
  light = clamp(dot(n,vec3(-.57,.72,-.38)),0.,1.);
  gl_Position = viewProjection*vec4(worldPoint,1.);
}`;
const conePixel = waveCutout + magma + `
varying vec3 worldPoint, local;
varying float mouth, light;
void main(){
  if(coversFighter(worldPoint,eye,fighter,1.94,4.)) discard;
  vec2 q = local.xz;
  float r = length(q);
  vec4 a = texture2D(grain,q*.19);
  vec4 b = texture2D(grain,q*.56+(a.rg-.5)*.12);
  float channel = atan(q.y,q.x+.0001)*5.+.68*r + 1.6*(a.g-.5);
  float spill = smoothstep(.90,1.,sin(channel)+.17*(b.r-.5));
  float vein = (1.-smoothstep(.02,.12,b.b))*smoothstep(.49,.74,a.r);
  float speed = sin(r*11.-time*9.+b.g*3.);
  vec3 stone = mix(vec3(.049,.026,.057),vec3(.39,.29,.315),light*(.64+.5*b.g));
  stone *= .55+.96*b.r;
  stone += vec3(.44,.059,.009)*(smoothstep(1.86,2.75,local.y)+1.-smoothstep(.0,.65,local.y));
  stone += vec3(.47,.09,.015)*smoothstep(.49,.92,sin(channel))*(.45+b.r);
  float lava = clamp(mouth + spill + .72*vein,0.,1.);
  vec3 fire = rockFire(.61+.23*mouth+.21*speed+.34*(b.r-.5));
  gl_FragColor = vec4(mix(stone,fire,lava),1.);
}`;

// Burst height tracks the rising pool. Smoke, a molten fountain and ejecta
// are batched together and reconstructed from the elapsed wave clock.
const plumeVertex = vents + `
varying vec2 corner;
varying vec3 worldPoint;
varying vec4 fx;
void main(){
  float k = floor(position.x*3.);
  float type = fract(position.x*3.);
  float seed = position.y;
  float a = position.z*6.2831853;
  vec2 dir = vec2(cos(a),sin(a));
  float pulse = pressure() + .21*sin(time*3.1+k*7.);
  float eruption = smoothstep(.53,1.,strength);
  float h = 2.22, size, stretch, age, fade;
  vec2 q = vent(k);
  if(type<.16){
    age = fract(time*(.31+.13*seed)+position.z);
    q += dir*(.31+age*.71) + vec2(1.31,-.23)*age;
    h += .48+age*(3.25+seed*1.71+pulse);
    size = (.43+age*1.16)*(.7+.4*seed);
    stretch = 1.;
    fade = .46*sin(age*3.14159);
  } else if(type<.28){
    age = fract(time*(1.55+seed*.79)+position.z);
    q += dir*(.06+.4*age);
    h += age*(1.43+pulse+seed);
    size = .42*(1.-age*.67);
    stretch = 2.17;
    fade = .93*(1.-age);
  } else {
    age = fract(time*(.51+seed*.48)+position.x*97.);
    q += dir*(.21+age*value*(.24+.71*seed));
    h = (1.-age)*2.38+4.*age*(1.-age)*(1.79+1.43*seed+1.64*pulse);
    size = .035+.095*seed*seed;
    stretch = 1.+abs(age-.41)*2.78;
    fade = smoothstep(0.,.07,age)*(1.-smoothstep(.84,1.,age));
  }
  worldPoint = vec3(q.x,h*strength,q.y) + billboard(uv*vec2(size,size*stretch)*eruption);
  corner = uv;
  fx = vec4(type,age,seed,fade*eruption);
  gl_Position = viewProjection*vec4(worldPoint,1.);
}`;
const plumePixel = waveCutout + `
varying vec2 corner;
varying vec3 worldPoint;
varying vec4 fx;
void main(){
  if(coversFighter(worldPoint,eye,fighter,1.94,4.)) discard;
  float d = dot(corner,corner);
  vec3 col;
  float alpha;
  if(fx.x<.28){
    float cloud = texture2D(grain,corner*.21+vec2(fx.z,-time*.16)).r;
    alpha = 1.-smoothstep(.12,1.,d+.76*(.55-cloud));
    if(fx.x<.16){
      col = mix(vec3(.97,.23,.04),vec3(.087,.043,.073),smoothstep(.0,.47,fx.y));
      col += vec3(.19,.16,.17)*cloud;
    } else {
      col = mix(vec3(1.,.22,.02),vec3(1.,.98,.49),alpha);
    }
  } else {
    float hot = 1.-smoothstep(.05,.46,d);
    col = mix(vec3(1.,.18,.024),vec3(1.,.92,.44),hot);
    alpha = .41*(1.-smoothstep(.12,1.,d))+.59*hot;
  }
  gl_FragColor = vec4(col,alpha*fx.w);
}`;

export function createVolcano(scene: Scene, low: boolean) {
  const { layer, update, dispose } = elementField(scene);
  layer(MeshBuilder.CreateGround("volcanic-pools", { width: 56, height: 56 }, scene), poolVertex, poolPixel);
  layer(cones(scene, low ? 32 : 54), coneVertex, conePixel, null);
  layer(sprayCards(scene, "volcanic-plumes", low ? 216 : 453), plumeVertex, plumePixel, -3);
  return { update, dispose };
}
