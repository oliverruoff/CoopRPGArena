import { concealedFrom } from "./special-spells";
import type { PvpState } from "./pvp-mode";

// North-up, with one scale for both axes. Both keeps and the two tunnel
// mouths share the valley's center line. Only the markers change per tick.
const width = 512, height = 668;
const px = (x: number) => width / 2 + (x - 20) * .85;
const py = (z: number) => height / 2 - z * .85;
const colors = {blue:"#62caff", red:"#ff6550"};

function drawVale(ctx: CanvasRenderingContext2D) {
  let seed = 164;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const fill = (path: string, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  };
  const stroke = (path: string, color: string, weight: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke(new Path2D(path));
  };
  const ground = ctx.createLinearGradient(0,0,0,height);
  ground.addColorStop(0, "#275653");
  ground.addColorStop(.26,"#588144");
  ground.addColorStop(.44,"#99a453");
  ground.addColorStop(.57,"#cf9b51");
  ground.addColorStop(.78,"#bd6339");
  ground.addColorStop(1,"#683637");
  ctx.fillStyle = ground;
  ctx.fillRect(0,0,width,height);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Pooled color and fine stipple beneath the inked hill silhouettes.
  for (let n = 0; n < 1800; n++) {
    ctx.fillStyle = n%3 ? "#3217100a" : "#ffecab12";
    ctx.beginPath();
    ctx.ellipse(width*random(),height*random(),2+random()*32,3+random()*9,random()-.5,0,Math.PI*2);
    ctx.fill();
  }
  for (let n = 0; n < 24000; n++) {
    ctx.fillStyle = n%2 ? "#24181124" : "#ffe79e3d";
    ctx.fillRect(width*random(),height*random(),1+random()*2,1.3);
  }

  for (const side of [-1,1]) {
    ctx.save();
    if (side === 1) { ctx.translate(width,0); ctx.scale(-1,1); }
    // Mountain slopes descend toward the middle and open into meadows.
    for (let row = 0; row < 3; row++) {
      for (let y = -14; y < height+60; y += 14 + random()*20) {
        const north = y < height * .54;
        const x = 68 - row*33 + 48*Math.abs(y/height - .5) + random()*23;
        const size = .56 + random()*.63;
        ctx.save();
        ctx.translate(x,y);
        ctx.scale(size,size);
        fill("M-50 13 -26 -7 -12 -30 0 -42 14 -37 32 -9 48 13 4 25Z", "#281f21bb");
        fill("M-50 6 -23 -12 -2 -47 12 -37 25 -14 46 8 15 11 -3 20Z", north ? "#516759" : "#985740");
        fill("M-48 6 -20 -12 -1 -46 -10 -12 -24 6 -24 -2Z", north ? "#c0ad7a" : "#ec9a52");
        fill("M-1 -46 12 -36 38 3 21 -10 18 -4 5 -19 11 4 -9 17 2 0 -8 -9Z", north ? "#26464a" : "#632e2a");
        fill("M-1 -46 11 -36 17 -24 4 -32 2 -24 -4 -28 -15 -19Z", north ? "#fcde99" : "#ffcd76");
        stroke("M-12 8 -4 1 -8 -6 M11 7l5-4 3 2 M20 1l8 3", "#22191999",1.3);
        ctx.restore();
      }
    }
    for (let y=28; y<height*.53; y+=6) {
      ctx.save();
      const size = .45 + random()*.72;
      ctx.translate(96+random()*52,y);
      ctx.scale(size,size);
      fill("M-12 4 0 -25 12 4 3 3 3 8 -2 8 -2 3Z","#183e3c");
      fill("M-12 4 0 -25 -1 -7 -4 -8 -3 -3Z","#90ac5f");
      fill("M-12 4 -3 -3 4 0 7 3 0 5Z","#456b45");
      ctx.restore();
    }
    for (let y=height*.56; y<height; y+=20) {
      ctx.save();
      ctx.translate(104+random()*40,y);
      fill("M-13 3 -8 -8 3 -10 11 0 6 6 -5 7Z","#703d32");
      fill("M-13 3 -8 -8 3 -10 5 -3 -5 0Z","#e6a959");
      ctx.restore();
    }
    ctx.restore();
  }

  // Branches are open-air approaches. The center section has a dashed
  // centerline where the route runs underneath the stone walk.
  const path = "M256 80V588M220 81Q161 97 158 165T180 255Q154 318 169 400T161 514Q168 572 221 577" +
    "M292 81Q339 87 349 170T325 249Q346 310 344 411T352 517Q342 573 292 577";
  stroke(path,"#402b2299",12);
  stroke(path,"#d1a96b",8);
  stroke(path,"#f1d29988",3);
  for (const z of [298,-286]) {
    const sign = Math.sign(z);
    ctx.save();
    ctx.translate(px(20), py(z));
    ctx.scale(1,sign);
    const roof = z>0 ? "#145098" : "#a41e2c";
    fill("M-43-30H43V30H-43Z","#33261f");
    fill("M-37-23H37V23H-37Z","#c99e62");
    stroke("M-37-6v-17H37v17M37 6V23H9M-9 23H-37V6", "#745135",8);
    stroke("M-37-6v-17H37v17M37 6V23H9M-9 23H-37V6", "#f7daa0",4);
    for (const x of [-36,36]) for (const y of [-23,23]) {
      ctx.fillStyle="#543a28";
      ctx.fillRect(x-9,y-9,18,18);
      ctx.fillStyle=roof;
      ctx.fillRect(x-7,y-7,14,14);
      ctx.fillStyle="#f3ce80";
      ctx.fillRect(x-2,y-2,4,4);
    }
    ctx.restore();
    const tunnel = "M256 " + py(244*sign) + "V" + py(144*sign);
    stroke(tunnel,"#ccaa68",23);
    stroke(tunnel,"#432f23",17);
    stroke(tunnel,"#17212b",12);
    ctx.setLineDash([4,7]);
    stroke(tunnel,"#ffedab",3);
    ctx.setLineDash([]);
  }
  for (const [x,z] of [[-75,195],[93,-191]]) {
    ctx.save();
    ctx.translate(px(x),py(z));
    fill("M-11 0 0 -14 11 0 0 14Z",z>0 ? "#133269" : "#791d2e");
    stroke("M-11 0 0 -14 11 0 0 14Z M0-7V7 M-5-2H5","#ffdfa1",2.5);
    ctx.restore();
  }

  const shade = ctx.createRadialGradient(256,334,110,256,334,425);
  shade.addColorStop(0,"#15111400");
  shade.addColorStop(.67,"#20131731");
  shade.addColorStop(1,"#140e18df");
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,width,height);
  stroke("M8 26 26 8H486L504 26V642L486 660H26L8 642Z","#e1bd7280",2);
  // A small north star provides a fixed reference for the rotating gold arrow.
  ctx.translate(459,53);
  fill("M0-29 6-7 22 0 6 6 0 26 -6 6 -22 0 -6-7Z","#34221e");
  fill("M0-25 5-6 18 0 5 5 0 22 -5 5 -18 0 -5-6Z","#e2b363");
  fill("M0-25 0 0 -5-6ZM18 0 0 0 5-6ZM0 22 0 0 5 5ZM-18 0 0 0 -5 5Z","#fff2b0");
  ctx.resetTransform();
}

function loadAtlas() {
  const page = document.createElement("canvas");
  page.width = width;
  page.height = height;
  drawVale(page.getContext("2d")!);
  function icon(id: string) {
    const img = new Image();
    img.src = "/art/emberfall_" + id + ".svg";
    return img;
  }
  return {page, speed:icon("speed"), restoration:icon("restoration"), berserk:icon("berserk"),
    blue:icon("flag_blue"), red:icon("flag_red")};
}
let atlas: ReturnType<typeof loadAtlas> | undefined;

export function drawBattlegroundMap(canvas: HTMLCanvasElement, state: PvpState, yaw: number) {
  const bg = state.battleground!;
  const me = state.players[state.you];
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== width) { canvas.width = width; canvas.height = height; }
  atlas ??= loadAtlas();
  const expanded = canvas.classList.contains("expanded");
  ctx.resetTransform();
  ctx.drawImage(atlas.page, 0,0);
  const disc = (x:number, y:number, radius:number, color:string, edge = "#211514") => {
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fillStyle = color;
    ctx.strokeStyle = edge;
    ctx.lineWidth = expanded ? 2 : 4;
    ctx.fill();
    ctx.stroke();
  };
  for (const pickup of bg.pickups) {
    const x = px(pickup.x), y = py(pickup.z);
    const img = atlas[pickup.kind];
    const radius = expanded ? 15 : 20;
    ctx.save();
    if (pickup.remaining > 0) ctx.globalAlpha = .4;
    disc(x,y,radius,"#241b17","#e1bb62");
    ctx.clip();
    if (img.naturalWidth) ctx.drawImage(img,x-radius,y-radius,radius*2,radius*2);
    ctx.restore();
    if (expanded && pickup.remaining > 0) {
      ctx.textAlign = "center";
      ctx.font = "bold 15px system-ui";
      ctx.strokeStyle = "#160c0c";
      ctx.lineWidth = 4;
      ctx.fillStyle = "#fff8de";
      ctx.strokeText(Math.ceil(pickup.remaining) + "s",x,y+5);
      ctx.fillText(Math.ceil(pickup.remaining) + "s",x,y+5);
    }
  }
  for (const fighter of Object.values(state.players)) {
    if (fighter === me || fighter.spectator || fighter.dead || !fighter.team) continue;
    if (fighter.team !== me.team && (fighter.occluded || concealedFrom(fighter, me.id))) continue;
    const target = fighter.id === me.targetId;
    disc(px(fighter.position.x),py(fighter.position.z), (expanded ? 5 : 10) + (target ? 3 : 0),
      fighter.team === "blue" ? colors.blue : colors.red, target ? "#fff" : "#161415");
  }
  for (const flag of bg.flags) {
    if (flag.state === "resetting") continue;
    const position = flag.carrierId && state.players[flag.carrierId]?.position || flag;
    const x = px(position.x), y = py(position.z);
    const radius = expanded ? 17 : 24;
    const img = atlas[flag.team];
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(-8,-radius);
    ctx.lineTo(8,-radius);
    ctx.closePath();
    ctx.fillStyle = colors[flag.team];
    ctx.fill();
    ctx.translate(0,-radius-10);
    disc(0,0,radius+1,"#141316",flag.state === "dropped" ? "#fff4a8" : colors[flag.team]);
    ctx.clip();
    if (img.naturalWidth) ctx.drawImage(img,-radius,-radius,2*radius,2*radius);
    ctx.restore();
  }
  if (!me.spectator) {
    ctx.save();
    ctx.translate(px(me.position.x),py(me.position.z));
    ctx.rotate(-yaw);
    if (!expanded) ctx.scale(1.7,1.7);
    ctx.fillStyle = "#fff198";
    ctx.strokeStyle = "#221108";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0,-14); ctx.lineTo(-10,10); ctx.lineTo(0,6); ctx.lineTo(10,10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
