import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";
import { Scenery, type Point } from "./scenery";
import { randomStream, type RaidObstacle } from "./raid-terrain-floor";
import { common, stoneHeader } from "./raid-terrain-shaders";
import { Wheels } from "./raid-terrain-works";
import { spireWings, wingOf } from "./raid-campaign";

const { sin, cos, PI } = Math, tau = PI * 2;
const slate = 0x38435c, shadow = 0x1d253d, silver = 0x9caac2, gold = 0xdca668;
const metal = 1, gem = 2, enamel = 3;
export function spirePalette(room: number) {
  const wing = wingOf(room);
  return {...spireWings[wing], haze: [0x20506a, 0x24414f, 0x58425b, 0x492844, 0x344c89][wing]};
}

export const spireFloor = `${common}
uniform sampler2D masonry;
void main(){
  vec3 slab=texture2D(masonry,p.xz/56.+.5).rgb;
  vec4 a=texture2D(grain,p.xz*.09);
  vec4 b=texture2D(grain,p.xz*.51);
  float r=length(p.xz);
  float seam=1.-smoothstep(.0,.046,a.b);
  vec3 v=normalize(eye-p);
  vec3 n=normalize(vec3(a.r*.18-.09,1.,b.g*.08-.04));
  float shine=pow(max(0.,dot(n,normalize(vec3(.4,.8,.55)+v))),32.);
  vec3 col=slab*(.66+.36*a.g+.15*b.r+.08*b.a-.09*seam);
  col+=lightTint*(.11*shine+.018*seam+.024*a.r+.018*b.b);
  float moonshaft=sin(p.x*.62+p.z*.33+room+a.g*.35+sin(time*.2)*.4);
  col+=lightTint*pow(.5+.5*moonshaft,8.)*(.018+.046*a.r);
  col+=accent*phaseLight*(.12+.05*cos(p.z*.85-time))*smoothstep(8.,26.,r);
  col+=accent*(.08+.04*sin(.8*time-r*.3))*exp(-1.6*abs(r-19.85));
  col+=accent*exp(-1.55*abs(r-27.8))*.66;
  col+=gate*vec3(.16,.88,.93)*exp(-.38*distance(p.xz,vec2(0.,22.)));
  float phase=fract((p.z+abs(p.x)*.55-time*2.)/3.);
  float path=(1.-smoothstep(.025,.069,abs(phase-.5)))*(1.-smoothstep(.77,1.04,abs(p.x)));
  col+=gate*vec3(.19,1.,.83)*path*.73*smoothstep(-18.,-10.,p.z)*(1.-smoothstep(18.,20.,p.z));
  gl_FragColor=vec4(atmosphere(col),1.);
}`;

export const spireClouds = `${common}
void main(){
  vec2 q=p.xz*.022;
  float drift=streak(q+vec2(.007,-.009)*time);
  float frost=streak(q*2.35+drift*.18+time*.009);
  vec3 col=mix(haze*.56,lightTint*.8,pow(.57*drift+.43*frost,2.4));
  col+=accent*exp(-.76*abs(length(p.xz)-28.))*.44;
  gl_FragColor=vec4(atmosphere(col),1.);
}`;

// The near-wall cutaway and depth tests are shared with the volcanic halls.
export const spireStone = `${stoneHeader}
  vec3 n=normalize(norm);
  if(dot(n,v)<0.)n=-n;
  vec4 a=texture2D(grain,(p.xz+vec2(.4,.9)*p.y)*.18);
  float moon=max(0.,dot(n,normalize(vec3(-.4,.74,.5))));
  float spec=pow(max(0.,dot(n,normalize(vec3(-.4,.74,.5)+v))),16.);
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  vec3 col=tint.rgb*(.43+.58*moon+.2*a.r+.045*a.a);
  col+=accent*(rim*.12+.26*exp(-1.3*abs(p.y)));
  if(tint.w>.5)col+=spec*.55+lightTint*rim*.23;
  if(tint.w>1.5)col+=tint.rgb*(.59+.14*sin(time*1.6+p.y*1.61));
  if(tint.w>2.5){
    float glint=pow(.5+.5*sin(p.y*2.7+time*1.1+a.g),9.);
    col=tint.rgb*(.43+.58*moon+.31*a.g)+lightTint*(.21*glint+.62*rim+.25*spec);
  }
  if(tint.w>1.5)col+=phaseLight*accent*(.18+.13*sin(time*2.-p.y)+.4*rim);
  gl_FragColor=vec4(atmosphere(col),1.);
}`;

function css(color: number) { return "#" + color.toString(16).padStart(6,"0"); }

export function paveSpire(scene: Scene, low: boolean, room: number, obstacles: RaidObstacle[]) {
  const size=low ? 1024 : 2048, rand=randomStream(187+room);
  const texture=new DynamicTexture("spire-stone",size,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  const c=texture.getContext() as CanvasRenderingContext2D;
  const { trim, jewel }=spirePalette(room);
  c.setTransform(size/56,0,0,size/56,size/2,size/2);
  c.fillStyle="#151929";
  c.fillRect(-28,-28,56,56);
  const inlay=css(trim), edge=css(jewel);
  const circle=(r:number,w:number,color:string) => {
    c.strokeStyle=color; c.lineWidth=w; c.beginPath(); c.arc(0,0,r,0,tau); c.stroke();
  };
  const path=(points:number[][],color:string,width:number,fill?:string) => {
    c.strokeStyle=color; c.lineWidth=width; c.beginPath();
    for(const [x,z] of points)c.lineTo(x,z);
    if(fill){c.closePath(); c.fillStyle=fill; c.fill();}
    c.stroke();
  };
  const stones=["#35445c","#37445b","#33415a","#394762","#394963"];
  for(let row=0;row<14;row++){
    const r=row*2, n=8+row*6;
    for(let i=0;i<n;i++){
      const a=tau*(i+.5*(row%2))/n, b=a+tau/n;
      c.beginPath(); c.arc(0,0,r+1.97,a,b); c.arc(0,0,r+.01,b,a,true); c.closePath();
      c.fillStyle=stones[Math.floor(rand()*stones.length)]; c.fill();
      c.strokeStyle="#151e33"; c.lineWidth=.039; c.stroke();
      c.beginPath(); c.arc(0,0,r+.063,a,b); c.lineWidth=.028; c.strokeStyle="#55627c"; c.stroke();
    }
  }
  for(const r of [7.85,19.86,27.7]){
    circle(r,.61,"#1d293e"); circle(r-.28,.045,inlay); circle(r+.28,.048,inlay);
    circle(r,.052,edge);
    c.save();
    const count=Math.round(r*3)*2;
    for(let i=0;i<count;i++){
      c.rotate(tau/count);
      path([[r-.17,0],[r,.41],[r+.17,0],[r,-.41]],inlay,.04,"#344355");
    }
    c.restore();
  }
  // An engraved star and elongated window tracery, kept low contrast for combat markers.
  const teeth=[6,8,12,4,8][wingOf(room)];
  c.save();
  for(let i=0;i<teeth;i++){
    c.rotate(tau/teeth);
    const w=4.8*sin(PI/teeth);
    path([[1,0],[4,-w],[7.28,0],[4,w]],inlay,.047,"#29364f");
    path([[1,0],[4,-w*.58],[6.68,0],[4,w*.58]],inlay,.044,"#3d5267");
    path([[8.28,0],[12,-w],[18.7,0],[12,w],[8.28,0]],"#647687",.047);
    path([[19.46,-.62],[18.8,0],[19.46,.62]],inlay,.092);
    path([[20.24,-.62],[22,0],[20.24,.62]],inlay,.092);
    path([[22,0],[24,-w],[27.25,0],[24,w]],"#5b6d84",.064,"#2b3750");
  }
  c.restore();
  circle(1.38,.14,inlay); circle(1.23,.12,"#192134");
  // Quarter-specific inlaid borders. Ornamental lines are baked once so they
  // never move like an incoming attack, even in the final moonlit phase.
  const wing=wingOf(room);
  c.save();
  for(let i=0;i<32;i++){
    c.rotate(tau/32);
    c.save(); c.translate(25.4,0);
    const pale=inlay+"b8", dark="#192437";
    if(wing===0){
      for (const sign of [-1,1]) {
        path([[0,0],[1.33,1.42*sign],[.36,1.17*sign],[-.65,1.01*sign]],pale,.052,dark);
        path([[0,0],[.09,.61*sign],[-1.28,.88*sign]],pale,.049,dark);
      }
    }else if(wing===1){
      for(const s of [-1,1]){
        c.beginPath(); c.ellipse(.5*s,.68*s,1.24,.42,.9,0,tau);
        c.fillStyle=dark; c.fill(); c.strokeStyle=pale; c.lineWidth=.043; c.stroke();
        path([[0,0],[1.14*s,1.58*s]],pale,.049);
      }
    }else if(wing===2){
      circle(1.19,.33,dark); circle(1.3,.064,pale); circle(.48,.085,pale);
      for(let j=0;j<12;j++){c.rotate(tau/12);path([[.49,0],[1.61,0]],pale,j%2?.052:.13);}
    }else if(wing===3){
      path([[-1.52,0],[.49,-.31],[.92,0],[.49,.31]],pale,.08,dark);
      path([[.57,-1.15],[.77,0],[.57,1.15]],pale,.15);
      path([[.91,0],[1.57,0]],pale,.16);
    }else{
      for(let j=0;j<6;j++){
        c.rotate(tau/6);path([[0,0],[1.66,0]],pale,.074);
        path([[1.21,-.37],[.83,0],[1.21,.37]],pale,.061);
      }
    }
    c.restore();
  }
  c.restore();
  for(const o of obstacles){
    const r=o.radius || 1.25;
    c.save(); c.translate(o.x,o.z);
    const shadow=c.createRadialGradient(0,0,r*.82,0,0,r*2.2);
    shadow.addColorStop(0,"#070c1bf2"); shadow.addColorStop(1,"#070c1b00");
    c.fillStyle=shadow; c.fillRect(-r*2.2,-r*2.2,r*4.4,r*4.4);
    circle(r*1.12,.06,inlay);
    for(let i=0;i<15;i++){
      c.rotate(tau/15);
      const d=r*(1.4+rand()*.65);
      path([[d,0],[d+.24,.07],[d+.12,-.1],[d-.11,-.19]],inlay+"74",.028,"#141d2e86");
    }
    c.restore();
  }
  texture.update(false);
  return texture;
}

// Render a suspended cathedral as static batches. Only the clockwork, motes,
// stained-glass reflections, portal and clouds require per-frame shader work.
export function forgeSpire(room:number, low:boolean, obstacles:RaidObstacle[]) {
  const rand=randomStream(7121+room), wing=wingOf(room);
  const { trim, jewel, light }=spirePalette(room);
  const cliff=new Scenery(), outer=new Scenery(), hall=new Scenery(), trimWork=new Scenery();
  const gate=new Scenery(), portal=new Scenery(), sparks=new Scenery(), wheels=new Wheels();
  const radial=(a:number,r:number,y:number):Point => [cos(a)*r,y,sin(a)*r];
  function crystal(s: Scenery, [x,y,z]:Point, r:number,h:number,c=jewel) {
    s.cone(c,x,y,z,0,h*.36,r,5,enamel);
    s.cone(c,x,y+h*.36,z,r,h*.64,0,5,enamel);
  }
  function lancet(s:Scenery, a:Point, b:Point, height:number, span:number) {
    const [x,y,z]=a;
    const dx=b[0]-x,dz=b[2]-z;
    const at=(u:number,v:number):Point=>[x+dx*u,y+v*height,z+dz*u];
    for(const dir of [1,-1]){
      const half=(u:number,v:number)=>at(.5+(u-.5)*dir,v);
      const rib=[half(0,0),half(.065,.41),half(.21,.72),half(.5,1)];
      for(let j=1;j<rib.length;j++){
        s.beam(slate,rib[j-1],rib[j],.46*span,.55*span);
        s.beam(trim,half([0,.065,.21][j-1],[0,.41,.72][j-1]-.072),
          half([.065,.21,.5][j-1],[.41,.72,1][j-1]-.072),.5*span,.085,metal);
      }
    }
    crystal(s,at(.5,.53),.43*span,height*.45);
    sparks.billboard(jewel,at(.5,.72),1.44*span);
  }
  function tower(a:number,r:number,h:number,base:number,w:number,near:boolean) {
    const [x,,z]=radial(a,r,0);
    const s=near?trimWork:outer;
    s.cone(shadow,x,base,z,w*1.22,h-base,w,8);
    s.cone(trim,x,h-.47,z,w,.44,w*1.29,8,metal);
    s.cone(slate,x,h,z,w*1.29,w*3.9,.04,8,metal);
    crystal(s,[x,h+w*3.76,z],w*.25,w*1.2);
    for(const t of [-.6,0,.6]){
      const u=a+PI+t;
      const foot:Point=[x+cos(u)*w*1.05,h-w*3.4,z+sin(u)*w*1.05];
      s.beam(jewel,foot,[foot[0],h-.64,foot[2]],w*.17,w*.19,gem);
    }
    if(!low)sparks.billboard(jewel,radial(a,r-w*1.15,h-1.6*w),1.63*w);
  }
  const spans=24;
  for(let i=0;i<spans;i++){
    const a=tau*i/spans,b=tau*(i+1)/spans;
    cliff.face(slate,[radial(a,28,.01),radial(b,28,.01),radial(b,27,-4),radial(a,27,-4)]);
    cliff.beam(trim,radial(a,28.2,.03),radial(b,28.2,.03),.36,.27,metal);
    cliff.beam(jewel,radial(a,28.04,.17),radial(b,28.04,.17),.075,.085,gem);
    const [x,,z]=radial(a,29,0);
    outer.cone(slate,x,-2.4,z,1.53,3.8,.85);
    outer.cone(trim,x,1.33,z,1,.27,.87,8,metal);
    outer.cone(slate,x,1.58,z,.82,4.1,.66);
    outer.cone(trim,x,5.63,z,.73,.47,1.08,8,metal);
    const lightPos=radial(a,28.08,2.4);
    crystal(outer,lightPos,.34,2.62);
    sparks.billboard(jewel,radial(a,27.7,3.44),1.45);
    lancet(outer,radial(a,29,6),radial(b,29,6),4.8,1);
    tower(a,29,7+(i%3===0?5:1.75),6,1.1,true);
    tower(a+.08,41+rand()*16,7+rand()*20,-5,2.8+rand(),false);
    if(!low)tower(a-.035,55+rand()*14,rand()*26,-6,2+rand()*2.2,false);
    if((i+room)%3===0){
      const f=radial(a,33,1),t=radial(a,40,9);
      trimWork.beam(trim,f,t,.33,.23,metal);
      trimWork.beam(shadow,radial(a,30,0),t,.84,.83);
    }
  }
  for(const [i,o] of obstacles.entries()){
    const {x,z}=o, r=o.radius || 1.25, a=i*.89+room;
    const h=(wing===2?2.45:3.1)+.46*cos(a);
    hall.cone(shadow,x,-.18,z,r,.61,r*.94,10);
    hall.cone(trim,x,.41,z,r*.95,.19,r*.84,10,metal);
    hall.cone(slate,x,.6,z,r*.76,h-.61,r*.61,10);
    hall.cone(trim,x,h-.18,z,r*.72,.31,r*.91,10,metal);
    hall.cone(shadow,x,h+.13,z,r*.85,.35,r*.61,10);
    hall.cone(gold,x,h+.47,z,r*.62,.082,r*.6,10,metal);
    hall.cone(jewel,x,h+.55,z,r*.46,.055,r*.39,10,gem);
    for(let k=0;k<5;k++){
      const u=a+k*tau/5;
      const at=(d:number,y:number):Point=>[x+cos(u)*r*d,y,z+sin(u)*r*d];
      hall.beam(silver,at(.77,.59),at(.64,h-.12),.12,.12,metal);
      crystal(hall,at(.76,.67),.13,h-.8);
      for(const sign of [-1,1]){
        const phi=u+sign*PI/5;
        const end=(y:number,dist:number):Point=>[x+cos(phi)*dist*r,y,z+sin(phi)*dist*r];
        hall.beam(trim,at(.75,h*.62),end(h-.16,.73),.074,.074,metal);
        hall.beam(trim,at(.75,h*.62),end(.58,.8),.079,.079,metal);
      }
      if(wing===1){
        const root=at(.5,h), fork=at(.87,h+1.36),tip=at(.65,h+2.55+rand());
        hall.beam(0x584951,root,fork,.27);
        hall.beam(0x735564,fork,tip,.17);
        for(let l=0;l<7;l++){
          const side=l%2?1:-1,y=h+1+l*.28;
          const leaf:Point=[x+(cos(u)*.86+sin(u)*side*.37)*r,y+.43,z+(sin(u)*.86-cos(u)*side*.37)*r];
          hall.face(l%2?0xa9d742:0x5c995d,[at(.77,y),leaf,at(1.05,y+.34)],metal);
        }
      } else if(wing===4){
        crystal(hall,at(.52,h+.1),r*.32,1.34+rand()*2.45,k%2?jewel:light);
      }
    }
    const p=(u:number,v:number):Point=>[x+cos(a)*u,h+.5+v,z+sin(a)*u];
    if(wing===0){
      // A moth reliquary with two pairs of glass wings.
      for(const side of [1,-1])for(const upper of [0,1]){
        const edge=p(r*side*(.8+upper*.34),.28+upper*2.35);
        const mid=p(r*side*.73,.82+upper*.8);
        hall.face(jewel,[p(0,.92),edge,mid],enamel);
        hall.face(trim,[p(0,1.33),edge,mid],metal);
        hall.beam(gold,p(0,1.14),edge,.075,.075,metal);
      }
      crystal(hall,p(0,0),.38,2.28,light);
    } else if(wing===2){
      const gear=low?hall:wheels.axle(p(0,1),a);
      const at=(k:number,d:number)=>p(cos(k*tau/20)*d,1+sin(k*tau/20)*d);
      for(let k=0;k<20;k++){
        gear.beam(trim,at(k,1.2),at(k+1,1.2),.34,.24,metal);
        if(k%2===0)gear.beam(gold,at(k,1.22),at(k,1.55),.26,.31,metal);
        if(k%4===0)gear.beam(gold,at(k,0),at(k,1.19),.14,.16,metal);
      }
      crystal(hall,p(0,.46),.42,1.2);
    } else if(wing===3){
      hall.beam(gold,p(0,0),p(0,1.22),.29,.29,metal);
      hall.beam(silver,p(-r*.76,1),p(r*.76,1),.26,.29,metal);
      hall.face(0xcfd9e6,[p(-.36,1.15),p(0,4.36),p(0,1)],metal);
      hall.face(0x838fb1,[p(.36,1.15),p(0,4.36),p(0,1)],metal);
      crystal(hall,p(0,.46),.45,1.25);
    } else crystal(hall,p(0,0),r*.48,wing===4?4.8:3.2);
  }
  for(let i=0;i<(low?90:260);i++){
    sparks.billboard(i%3?light:jewel,radial(rand()*tau,Math.sqrt(rand())*31,rand()*6-.8),-.025-rand()*.052);
  }
  for(const side of [-1,1]){
    gate.cone(slate,side*3,.02,22,.86,3.15,.42);
    gate.cone(trim,side*3,3.16,22,.65,.3,.43,8,metal);
    crystal(gate,[side*3,3.46,22],.42,2.42);
  }
  lancet(gate,[-3,3.2,22],[3,3.2,22],4.7,1);
  const rim=(i:number):Point=>[2.63*cos(i*tau/40),2.91+3.12*sin(i*tau/40),22];
  for(let i=0;i<40;i++){
    portal.face(0,[[0,2.91,22],rim(i),rim(i+1)]);
    gate.beam(gold,rim(i),rim(i+1),.21,.19,metal);
  }
  return {cliff,outer,hall,trim:trimWork,sparks,gate,portal,wheels};
}
