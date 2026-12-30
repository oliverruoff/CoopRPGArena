import { DynamicTexture, Texture, type Scene } from "@babylonjs/core";
import type { PvpState } from "./pvp-mode";
import type { Terraces } from "./pvp-moonwake-surface";

const tau=Math.PI*2;
export function seedMoonwake() {
  let seed=80751;
  return ()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
}

// Polished indigo stone, copper tolerances, mother-of-pearl and wave motifs.
// Paint the static ornament once, leaving the ward and reflections to the GPU.
export function templeTiles(scene:Scene, arena:NonNullable<PvpState["arena"]>, t:Terraces, low:boolean) {
  const size=low?1024:2048;
  const map=new DynamicTexture("moonwake-inlay",size,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  const c=map.getContext() as CanvasRenderingContext2D;
  c.setTransform(size/42,0,0,size/42,size/2,size/2);
  const rand=seedMoonwake();
  const gold="#b99261", bright="#e7c889", bronze="#785239", dark="#132131", turquoise="#53abaf";
  c.lineJoin="round";
  function line(color:string,w:number,...v:number[]) {
    c.beginPath(); c.moveTo(v[0],v[1]);
    for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);
    c.lineWidth=w; c.strokeStyle=color; c.stroke();
  }
  function ring(color:string,r:number,w:number,a=0,b=tau){
    c.beginPath(); c.arc(0,0,r,a,b);
    c.strokeStyle=color; c.lineWidth=w; c.stroke();
  }
  function radial(n:number,paint:(i:number)=>void){
    c.save();
    for(let i=0;i<n;i++){ c.save();paint(i);c.restore();c.rotate(tau/n); }
    c.restore();
  }
  function band(r:number,w:number,n:number){
    ring(dark,r,w+.074);ring(bronze,r,w);ring(gold,r+w*.38,.046);
    radial(n,i=>{
      const a=Math.PI/n;
      ring(i%2?"#243846":"#354554",r,w-.143,-a+.024/r,a-.024/r);
      line(dark,.063,r-w*.48,0,r+w*.48,0);
      if(i%2) ring(turquoise,r,.051,a*.21,a*.71);
    });
  }
  function tile(x:number,z:number,w:number,h:number,moss:boolean) {
    const tone=rand()*.21+.86;
    const r=.055+rand()*.08;
    const u=x+w-.022,v=z+h-.022;
    c.fillStyle=`rgb(${Math.floor((moss?46:57)*tone)},${Math.floor((moss?86:71)*tone)},${Math.floor((moss?97:94)*tone)})`;
    line(dark,.039,x+r,z,u-r,z,u,z+r,u,v-r,u-r,v,x+r,v,x,v-r,x,z+r,x+r,z);
    c.fill();
    line("#b9dbe04f",.038,x+.029,z+r,x+.029,v-r,x+r,v-.029,u-r,v-.029);
    line("#101b2980",.038,x+r,z+.037,u-r,z+.037,u-.036,z+r,u-.036,v-r);
    if(rand()<.21)line("#19243b66",.021,u-.46,v,u-.626,v-.18,u-.58,v-.3,u-.82,v-.52);
  }
  c.fillStyle=dark; c.fillRect(-21,-21,42,42);
  c.save();
  c.rotate(Math.PI*.25);
  for(let i=-11;i<11;i++)for(let j=-11;j<11;j++) {
    if(Math.hypot(i+.5,j+.5)<10.7)tile(i*2.15,j*2.15,2.15,2.15,false);
  }
  c.restore();

  // Tidal clock at centre and three nested steps of inlaid bronze at the rim.
  band(20.64,.58,96);band(19.81,.51,72);
  ring(gold,20.07,.041);ring(bright,20.27,.048);
  radial(48,i=>{
    const a=20.1;
    line(gold,.076,a-.3,-.48,a-.91,0,a-.3,.48);
    line(i%4===0 ? bright : bronze,.097,a-.64,0,a-1.11,0);
    if(!(i%4))line(gold,.084,a-.9,-.51,a-1.42,0,a-.9,.51);
  });
  ring(dark,2.58,.65);band(2.58,.48,36);
  radial(12,i=>{
    const tip=i%3===0?2.45:2.1;
    line(gold,.053,.67,0,1.43,.22,tip,0,1.43,-.22,.67,0);
    line(turquoise,.079,1.33,0,1.86,0);
  });
  ring(gold,.83,.112);
  c.save();
  for(let i=0;i<8;i++){
    c.rotate(tau/8);
    ring(turquoise,1.18,.038,.06,.34);
    ring(bronze,1.08,.054,.36,.48);
  }
  c.restore();
  for(const sign of [-1,1]){
    c.save();
    if(sign===-1)c.rotate(Math.PI);
    // Fanned metal treads follow the incline. The long summit has a smooth,
    // darker axial path and a circular well where the standing tide collects.
    const w=t.halfWidth, top=w-t.ramp, a=t.center-t.halfDepth, b=a+t.ramp;
    const d=t.halfDepth*2, length=d-t.ramp*2;
    for(let i=0;i<12;i++){
      for(let j=0;j<6;j++)tile(-w+i*w/6,a+j*d/6,w/6,d/6,true);
    }
    function border(x:number,z:number,width:number,depth:number,thick:number,color:string) {
      c.strokeStyle=color;c.lineWidth=thick;c.strokeRect(x,z,width,depth);
    }
    border(-w,a,w*2,d,.32,dark);
    border(-w,a,w*2,d,.129,gold);
    border(-top,b,2*top,length,.284,dark);
    border(-top,b,2*top,length,.078,bright);
    c.save();
    c.translate(0,t.center);
    for(const dir of [-1,1]){
      const e=t.halfDepth;
      for(let j=0;j<9;j++){
        const s=(j+.5)*t.ramp/9;
        line("#10233289",.087,-w+s,dir*(e-s),w-s,dir*(e-s));
        line("#89bfbd70",.04,-w+s,dir*(e-s+.073),w-s,dir*(e-s+.073));
        line("#10233289",.084,dir*(w-s),-e+s,dir*(w-s),e-s);
        line("#89bfbd72",.033,dir*(w-s+.072),-e+s,dir*(w-s+.072),e-s);
      }
      for(const side of [-1,1]){
        line(dark,.316,dir*w,side*e,dir*top,side*(e-t.ramp));
        line(bronze,.138,dir*w,side*e,dir*top,side*(e-t.ramp));
        line(gold,.046,dir*w,side*e,dir*top,side*(e-t.ramp));
        line(gold,.065,dir*2.29,side*.22,dir*3.48,side*1.35,dir*6.92,side*1.35);
        for(let i=0;i<3;i++){
          const x=dir*(3.25+i*1.12);
          line(turquoise,.083,x,0,x+dir*.61,side*.48,x+dir*1.07,0);
        }
      }
      for (let i=0;i<3;i++){
        const z=dir*(e-1.86+i*.48);
        line("#16202f",.18,-.71,z+dir*.32,0,z,.71,z+dir*.32);
        line(bright,.072,-.71,z+dir*.32,0,z,.71,z+dir*.32);
      }
    }
    ring("#12213c",1.23,1.69); band(2.14,.28,24); ring(bronze,1.69,.06);
    radial(12,()=>line("#4c6989",.057,.35,0,1.04,.35,1.72,0,1.04,-.35,.35,0));
    c.restore();

    c.translate(17.25,0);
    c.globalAlpha=.76;
    for(const r of [2.28,2.56])ring(gold,r,.075);
    ring(sign===1?"#ff8b67":"#58c8ee",2.42,.152);
    radial(8,()=>line(bright,.046,.73,0,1.28,-.36,2.16,0,1.28,.36,.73,0));
    c.restore();
  }
  for(const p of arena.pillars){
    c.save();c.translate(p.x,p.z);
    const r=p.radius;
    const g=c.createRadialGradient(0,0,0,.37,-.35,r*2.08);
    g.addColorStop(0,"#060922ef");g.addColorStop(.51,"#080e28a8");g.addColorStop(1,"#08123200");
    c.fillStyle=g;c.fillRect(-r*3,-r*3,r*6,r*6);
    ring(bronze,r+.127,.084);
    radial(8,()=>line(gold,.074,r+.06,0,r+.38,0));
    c.restore();
  }
  map.update(false);
  return map;
}
