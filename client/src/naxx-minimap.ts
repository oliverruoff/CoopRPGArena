import type { NaxxFloor, XZ } from "./naxx-layout";
import type { RaidState } from "./raid-mode";

type Point = { x:number; z:number };
export type NaxxView = {
  naxxFloors?: NaxxFloor[];
  moltenFloors?: NaxxFloor[];
  you:string;
  raid?:RaidState;
  players:Record<string,{position:Point; dead:boolean; spectator?:boolean; classId:string|null; isBot?:boolean;
    botRole?:string; ready:boolean; targetId:string|null}>;
  enemies:Record<string,{id:string; boss:boolean; position:Point; alerted?:boolean}>;
  mapObjects:(Point & {radius?:number})[];
};

const radius=100;
const dial=new Path2D("M0 -12L-9 10L0 6L9 10Z");
const diamond=new Path2D("M0 -8L7 0L0 8L-7 0Z");
const pointer=new Path2D("M-13 6L0 -6L13 6L0 1Z");

export function drawNaxxMarkers(ctx:CanvasRenderingContext2D,view:NaxxView,
                               project:(x:number,z:number)=>XZ,yaw:number,mini:boolean) {
  const raid=view.raid!, dungeon=raid.dungeon!;
  const me=view.players[view.you];
  const disc=([x,y]:XZ,r:number,color:string,edge="#041622")=>{
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=color;
    ctx.fill();
    ctx.strokeStyle=edge;
    ctx.lineWidth=1.6;
    ctx.stroke();
  };
  const glyph=(path:Path2D,[x,y]:XZ,angle:number,color:string)=>{
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.fillStyle=color;
    ctx.lineWidth=2;
    ctx.strokeStyle="#04111e";
    ctx.fill(path);
    ctx.stroke(path);
    ctx.restore();
  };
  const betweenPulls = view.moltenFloors && raid.stage==="gate" && !raid.seals?.locked;
  if (raid.stage==="gate" && !betweenPulls) {
    const seal=raid.seals;
    const site=seal?.locked && seal.x!=null && seal.z!=null ? project(seal.x,seal.z) : project(...dungeon.exit);
    disc(site,10,"#211639","#d2a7ff");
    disc(site,5,"#dbafff");
  }
  if (!dungeon.choosing && raid.stage!=="victory" && !betweenPulls) {
    const [x,y]=project(...dungeon.goal);
    const d=Math.hypot(x,y);
    if (view.moltenFloors && mini && d>28) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x*14/d,y*14/d);
      ctx.lineTo(x*(d-8)/d,y*(d-8)/d);
      ctx.setLineDash([3,5]);
      ctx.strokeStyle="#baffae";
      ctx.lineWidth=2.2;
      ctx.stroke();
      ctx.restore();
    }
    if (mini && d>radius-12) {
      glyph(pointer,[x*(radius-10)/d,y*(radius-10)/d],Math.atan2(x,-y),"#9af297");
    } else if (!mini || d>10) {
      glyph(diamond,[x,y],0,"#9af297");
    }
  }
  for (const unit of Object.values(view.enemies)) {
    const pos=project(unit.position.x,unit.position.z);
    if (mini && Math.hypot(...pos)>radius+8) continue;
    if (unit.id===me?.targetId) disc(pos,unit.boss ? 10 : 7,"#100e1a","#fff");
    if (unit.boss) glyph(diamond,pos,0,"#ff795c");
    else disc(pos,unit.alerted ? 4.7 : 3.8,unit.alerted ? "#ff6255" : "#ffa07a");
  }
  for (const player of Object.values(view.players)) {
    if (player===me || player.spectator) continue;
    disc(project(player.position.x,player.position.z),5,player.dead ? "#9ba1b1" : "#61dfff");
  }
  if (me && !me.spectator) {
    glyph(dial,project(me.position.x,me.position.z),mini ? 0 : -yaw,me.dead ? "#a3aabd" : "#ffe48b");
  }
}

function outline(floor:NaxxFloor) {
  const path=new Path2D();
  for (const ring of floor.rings) {
    path.moveTo(...ring[0]);
    for (let i=1;i<ring.length;i++) path.lineTo(...ring[i]);
    path.closePath();
  }
  return path;
}

export function raidMinimap(open:()=>void, molten:boolean) {
  const button=document.createElement("button");
  button.id="naxxMinimap";
  button.dataset.testid=molten ? "molten-minimap" : "naxx-minimap";
  button.type="button";
  button.hidden=true;
  button.title="Open raid map (M)";
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-keyshortcuts","M");
  button.setAttribute("aria-controls","raidMap");
  button.innerHTML='<canvas width="360" height="360" aria-hidden="true"></canvas><kbd>M</kbd>';
  button.onclick=open;
  document.getElementById("wave")!.prepend(button);
  const ctx=button.querySelector("canvas")!.getContext("2d")!;
  const shapes=new WeakMap<NaxxFloor,Path2D>();
  return (view:NaxxView|undefined,yaw:number)=>{
    const raid=view?.raid, dungeon=raid?.dungeon;
    const floor=raid && (view?.naxxFloors ?? view?.moltenFloors)?.[raid.room>=14 ? 1 : 0];
    const me=view?.players[view.you];
    if (!view || !dungeon || !floor || !me || me.spectator) {
      if (!button.hidden) button.hidden=true;
      return;
    }
    if (button.hidden) button.hidden=false;
    if (!shapes.has(floor)) shapes.set(floor,outline(floor));
    const [ox,oz]=dungeon.origin;
    const scale=radius/(dungeon.choosing ? 108 : 56);
    const cos=Math.cos(yaw), sin=Math.sin(yaw);
    const project=(x:number,z:number):XZ=>{
      const dx=x-me.position.x, dz=z-me.position.z;
      return [(cos*dx+sin*dz)*scale,(sin*dx-cos*dz)*scale];
    };
    ctx.setTransform(1.8,0,0,1.8,180,180);
    ctx.clearRect(-radius,-radius,200,200);
    ctx.save();
    ctx.rotate(yaw);
    ctx.scale(scale,-scale);
    ctx.translate(-me.position.x,-me.position.z);
    ctx.save();
    ctx.translate(-ox,-oz);
    const walls=shapes.get(floor)!;
    ctx.fillStyle=molten ? "#713b2c" : "#224458";
    ctx.fill(walls,"evenodd");
    ctx.strokeStyle=molten ? "#ffbf77" : "#91d0c8";
    ctx.lineWidth=1.6/scale;
    ctx.stroke(walls);
    ctx.restore();
    for (const object of view.mapObjects) {
      if (!object.radius) continue;
      ctx.beginPath();
      ctx.arc(object.x,object.z,object.radius,0,Math.PI*2);
      ctx.fillStyle=molten ? "#211019" : "#0a202d";
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0,0,radius-7,0,Math.PI*2);
    ctx.strokeStyle=molten ? "#ffc28088" : "#98dadd66";
    ctx.lineWidth=2.8;
    ctx.setLineDash([1,8.13]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle="#051220";
    ctx.lineWidth=4;
    ctx.lineJoin="round";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.font="bold 15px system-ui";
    const label=(title:string,x:number,y:number,color:string)=>{
      ctx.strokeText(title,x,y);
      ctx.fillStyle=color;
      ctx.fillText(title,x,y);
    };
    // Keep north legible when the route arrow points straight along a gallery.
    const [gx,gz]=dungeon.goal;
    const north=!dungeon.choosing && Math.abs(gx-me.position.x)*scale<19 && (gz-me.position.z)*scale>74 ? 61 : 84;
    label("N",sin*north,-cos*north,"#dff6ff");
    if (dungeon.choosing) {
      for (const [title,last,x,z,tint] of [["Spider",3,1,1,"#82ecdc"],["Plague",6,1,-1,"#bcdf88"],
        ["Military",9,-1,-1,"#eca491"],["Construct",13,-1,1,"#a4caff"]] as const) {
        const [u,v]=project(x*75-ox,z*75-oz);
        const zoom=58/Math.max(1,Math.hypot(u,v));
        const sealed=dungeon.seals.includes(last);
        label(sealed ? "✓" : title,u*zoom,v*zoom,sealed ? "#94f2b1" : tint);
      }
    }
    drawNaxxMarkers(ctx,view,project,yaw,true);
  };
}
