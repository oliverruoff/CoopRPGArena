import { Color3, MaterialPluginBase, type StandardMaterial, type UniformBuffer } from "@babylonjs/core";
import { visuals } from "./visuals";

// Work on the actual paving material, after Babylon evaluates shadows and
// spell lighting. There is no decal, depth offset or second floor to sort.
const shared = `
float inlay(float d, float w) {
  return 1.-smoothstep(w,w+.046,abs(d));
}
float lustre(vec2 p,float t) {
  vec2 q=.53*p+vec2(.19*t,-.13*t);
  float caustic=sin(q.x*1.73+cos(1.47*q.y+t*.31))+cos(q.y*1.59+sin(q.x*1.06));
  float ray=max(0.,1.-abs(caustic*.91+sin(q.y)*.36));
  return ray*ray*ray*ray;
}
`;

const sanctum = `
  // Faceted solar rose following the eight points on the flagstone atlas.
  vec2 p=tile;
  float r=length(p);
  vec2 v=abs(p);
  vec2 spoke=vec2(max(v.x,v.y),min(v.x,v.y));
  vec2 petal=spoke.y<.414214*spoke.x ? spoke : vec2(spoke.x+spoke.y,spoke.x-spoke.y)*.707107;
  float axis=petal.y;
  vec3 radiance=stoneLight.rgb;
  float key=sin(1.43*p.x+.76*p.y+t*.21)+sin(.69*p.y-1.09*p.x-t*.3);
  float dapple=sin(p.x*.44+p.y*.23+t*.074+.42*key)+sin(.38*p.y-.61*p.x+t*.13);
  base*=mix(vec3(.64,.74,.94),vec3(1.2,1.08,.94),smoothstep(-2.,1.98,dapple));
  base*=vec3(.69,.78,.85)+vec3(.095,.056,.037)*key;
  float rim=smoothstep(18.,28.,r);
  float shaft=1.-smoothstep(.0,4.6,axis);
  base+=radiance*(.045+.37*rim)*shaft*(.68+.46*lustre(p,t));
  base+=radiance*.12*rim;
  if(r<8.9){
    float petalEdge=axis+.213*petal.x-1.284;
    float wing=inlay(petalEdge,.039)*smoothstep(2.4,2.7,r);
    float inner=max(inlay(r-1.26,.084),inlay(r-.84,.04));
    float orbit=max(inlay(r-6.15,.049),inlay(r-6.86,.057));
    float bezel=max(wing,max(inner,orbit));
    float rhombus=abs(petal.x-6.50)+axis*.58;
    float jewel=1.-smoothstep(.29,.375,rhombus);
    float ticks=abs(fract(axis*1.62)-.5);
    float hashMark=inlay(r-6.5,.098)*inlay(ticks,.051)*smoothstep(.55,.7,axis);
    float plume=inlay(axis,.034)*smoothstep(1.36,2.2,r)*(1.-smoothstep(4.5,5.83,r));
    float metal=max(bezel,max(plume,hashMark));
    float glint=.5+.5*sin(p.x*.58+p.y*.39-t*.67);
    glint*=glint;
    vec3 bronze=mix(vec3(.47,.245,.09),vec3(1.,.876,.55),.45+.49*glint+.06*key);
    base=mix(base,bronze,.82*metal);
    float ray=exp(-2.2*abs(axis))*(1.-smoothstep(.2,6.,r));
    float aura=exp(-1.6*abs(r-6.48))*(.15+.09*glint);
    base+=radiance*(aura+.36*ray+.18*wing);
    base+=radiance*(jewel+.48*exp(-1.64*rhombus)+.84*inlay(r,.67))*(.69+.22*glint);
  }
  if(r>22.4) {
    float edgeLight=exp(-2.*abs(r-24.65));
    base+=radiance*(edgeLight*.24+.64*inlay(r-24.65,.057))*(.58+.42*shaft);
    base+=vec3(.64,.37,.11)*inlay(axis,.055)*smoothstep(23.,26.,r);
  }
`;

const tidevault = `
  vec2 p=tile;
  float r=length(p);
  // Fold into the nearest of the six pillar sectors.
  vec2 q=abs(p);
  vec2 foot=q.x*1.73205<q.y?vec2(q.y,q.x):vec2(dot(q,vec2(.866025,.5)),abs(dot(q,vec2(-.5,.866025))));
  float d=distance(foot,vec2(10.,0.));
  float tide=lustre(p,t);
  float wash=smoothstep(11.,21.,r);
  base*=vec3(.41,.66,.85)+vec3(.13,.21,.23)*tide;
  vec2 delta=p-sign(p)*(q.x*1.73205<q.y?vec2(0.,10.):vec2(8.66025,5.));
  vec2 sun=vec2(2.7,2.18);
  float k=clamp(dot(delta,sun)/dot(sun,sun),0.,1.);
  float shadow=(1.-smoothstep(.74,1.62+k*.69,length(delta-sun*k)))*.57;
  base*=1.-shadow;
  vec3 sea=vec3(.03,.89,.92);
  float bend=abs(foot.x-10.)*.295;
  float rail=max(inlay(d-2.37,.057),inlay(d-2.03,.024));
  float line=inlay(foot.y-.31-bend,.037)*smoothstep(2.36,2.49,d)*smoothstep(3.,3.2,r)*(1.-smoothstep(18.,19.,r));
  float halo=1.-smoothstep(1.3,4.56,d);
  float pulse=.54+.46*sin(r*1.97+t*1.41);
  base+=vec3(.73,.43,.14)*max(rail,line);
  base+=sea*(halo*(.32+.34*tide)+.28*wash*wash+.13*tide+.13*pulse*rail);
  base+=sea*(inlay(r-18.5,.052)*.58+exp(-9.*abs(foot.y))*line*.23);
`;

const gorge = `
  vec2 p=tile;
  vec2 v=abs(p);
  float edge=min(28.-v.x,16.-v.y);
  float s=sin(p.x*.36+p.y*.79+t*.42)+sin(p.y*.93+t*.74+p.x*.72);
  base*=vec3(.68,.62,.7)*(.98+.068*s);
  float forge=1.-smoothstep(-1.,4.7,edge);
  vec3 flame=vec3(.96,.271,.063);
  base+=flame*forge*(.31+.074*s);
  float lamp=length(v-vec2(27.,11.));
  base+=flame*(1.-smoothstep(.22,4.9,lamp))*(.5+.077*s);
  vec3 team=p.x<0.?vec3(.07,.55,1.):vec3(1.,.095,.035);
  float gate=length(p-vec2(sign(p.x)*25.,0.));
  float row=inlay(v.y-11.53,.042)*smoothstep(8.,13.,v.x)*(1.-smoothstep(23.,27.,v.x));
  float arrows=inlay(abs(fract(.36*(v.x-.71*v.y))-.5),.03)*inlay(v.y-11.,.19)*smoothstep(12.,16.,v.x)*(1.-smoothstep(22.,25.,v.x));
  base+=team*(.25*exp(-1.06*abs(gate-2.6))+.68*arrows+.14*(1.-smoothstep(1.,6.5,gate)));
  base+=vec3(.73,.48,.21)*max(row,inlay(gate-3.23,.046));
`;

const styles = {sanctum, gorge, tidevault};
export class Paving extends MaterialPluginBase {
  readonly light = new Color3(.095,.86,.75);
  constructor(material:StandardMaterial, private readonly style:keyof typeof styles) {
    super(material, "Paving_"+style, 210, {}, true, true);
  }
  getClassName() { return this.name; }
  getUniforms() {
    return {ubo:[{ name:"stoneLight", size:4, type:"vec4" }],fragment:"uniform vec4 stoneLight;"};
  }
  bindForSubMesh(buffer:UniformBuffer) {
    const {r,g,b}=this.light;
    buffer.updateFloat4("stoneLight",r,g,b,visuals.world ? performance.now()*.001%2048 : -1);
  }
  getCustomCode(stage:string):Record<string,string> {
    // Translation-free coordinates keep the inlay fitted to the two
    // displaced halves during Earthsplit.
    if(stage==="vertex") return {
      CUSTOM_VERTEX_DEFINITIONS:"varying vec2 tile;",
      CUSTOM_VERTEX_MAIN_END:"tile=(world*vec4(position,0.)).xz;",
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:"varying vec2 tile;\n"+shared,
      CUSTOM_FRAGMENT_BEFORE_FOG:`if(stoneLight.a>=0.) {
        vec3 base=color.rgb;
        float t=stoneLight.a;
        ${styles[this.style]}
        color.rgb=base;
      }`,
    };
  }
}
