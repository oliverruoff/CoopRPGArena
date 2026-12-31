import { concealedFrom } from "./special-spells";
import type { PvpState } from "./pvp-mode";
import type { BattlegroundBase, BattlegroundTeam } from "./battleground-hud";

// North-up, with one scale for both axes. Both keeps and the two tunnel
// mouths share the valley's center line. Only the markers change per tick.
const width = 512, height = 668;
const px = (x: number) => width / 2 + (x - 20) * .85;
const py = (z: number) => height / 2 - z * .85;
const colors = {blue:"#62caff", red:"#ff6550"};

// Reuse the same silhouettes on the map, the score strip and the legend.
const glyphs: Record<string,string> = {
  stables: "M3 2H9V6H8L7 13Q7 17 12 17T17 13L16 6H15V2H21L22 13Q22 22 12 22T2 13Z M4 8V10H6V8Z M18 8V10H20V8Z M4 13V15H6V13Z M18 13V15H20V13Z M11 18V20H13V18Z",
  mill: "M12 1L20 10H16L22 16H17L22 20H14V23H10V20H2L7 16H2L8 10H4Z",
  forge: "M1 6H13V4H23V9H21L19 13H15L16 17L20 18V21H6V18L10 17L11 13H8Q2 12 1 6Z",
  mine: "M2 5Q8 1 15 5L18 2L22 6L19 9Q23 15 20 22L17 15L14 12L5 22L1 18L11 9Z",
  farm: "M12 1Q18 7 12 11Q6 7 12 1Z M3 6Q10 7 11 15Q4 14 3 6Z M21 6Q14 7 13 15Q20 14 21 6Z M3 13Q11 14 11 21Q4 20 3 13Z M21 13Q13 14 13 21Q20 20 21 13Z M11 19H13V23H11Z",
};
export const baseGlyph = (id: string) => glyphs[id] ?? "M5 2H20L15 7L20 12H8V22H5Z";
const symbols = new Map<string, Path2D>();
const basinSize = 960;
const basinX = (x:number) => basinSize / 2 + x;
const basinY = (z:number) => basinSize / 2 - z;

function pennant(ctx:CanvasRenderingContext2D, base:BattlegroundBase, expanded:boolean) {
  const team = base.attacker ?? base.owner;
  const r = expanded ? 27 : 52;
  ctx.save();
  ctx.translate(basinX(base.x),basinY(base.z));
  const paint = (teamColour:string, grey:string, centre=0) => {
    if (!team) return grey;
    if (!base.attacker) return teamColour;
    const split=ctx.createLinearGradient(centre-1,0,centre+1,0);
    split.addColorStop(.5,teamColour);
    split.addColorStop(.5,grey);
    return split;
  };
  const ink = paint(team === "blue" ? "#063468" : "#721327","#414450");
  const teamColour = colors[team ?? "blue"];
  const color = paint(teamColour,"#e1e4ef");
  if (expanded) {
    ctx.beginPath();
    ctx.moveTo(-10,-50); ctx.lineTo(0,0); ctx.lineTo(10,-50);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.translate(0,-66);
  }
  ctx.beginPath();
  ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.lineWidth = expanded ? 9 : 17;
  ctx.strokeStyle = "#191313";
  ctx.stroke();
  ctx.lineWidth = expanded ? 4 : 9;
  ctx.strokeStyle = color;
  ctx.stroke();
  if (base.attacker) {
    ctx.beginPath();
    ctx.arc(0,0,r*1.23,-Math.PI/2,Math.PI*(1.5 - base.remaining/30));
    ctx.strokeStyle = "#ffda50";
    ctx.lineWidth = expanded ? 6 : 12;
    ctx.stroke();
  }
  if (expanded) {
    ctx.font = "bold 30px Georgia, serif";
    // The north team rides through the space above the stables icon.
    const beside = base.id === "stables";
    const x = beside ? 42 : 0, y = beside ? 10 : -45;
    ctx.textAlign = beside ? "left" : "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#17120fea";
    ctx.strokeText(base.name,x,y);
    ctx.fillStyle = "#fff4d2";
    ctx.fillText(base.name,x,y);
  }
  const s = r / 16;
  ctx.scale(s,s);
  ctx.translate(-12,-12);
  if (!symbols.has(base.id)) symbols.set(base.id,new Path2D(baseGlyph(base.id)));
  ctx.fillStyle = paint(teamColour,"#e1e4ef",12);
  ctx.fill(symbols.get(base.id)!, "evenodd");
  ctx.restore();
}

function grave(ctx:CanvasRenderingContext2D, x:number, z:number, team:BattlegroundTeam) {
  ctx.save();
  ctx.translate(basinX(x),basinY(z));
  ctx.beginPath();
  ctx.moveTo(0,-19); ctx.lineTo(16,0); ctx.lineTo(0,19); ctx.lineTo(-16,0); ctx.closePath();
  ctx.fillStyle = "#181821";
  ctx.fill();
  ctx.strokeStyle = colors[team];
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#fff8d8";
  ctx.fillRect(-2,-9,4,19);
  ctx.fillRect(-7,-4,14,4);
  ctx.restore();
}

// Keep the full chart for the tactical view. Its small copy avoids downsampling
// a 960px texture on every mobile frame.
function loadChart() {
  const large = document.createElement("canvas");
  const small = document.createElement("canvas");
  large.width = large.height = basinSize;
  small.width = small.height = 384;
  const art = new Image();
  art.onload = () => {
    const ctx = large.getContext("2d")!;
    ctx.drawImage(art,0,0,basinSize,basinSize);
    const shadow = ctx.createRadialGradient(480,480,330,480,480,607);
    shadow.addColorStop(0,"#0c111900");
    shadow.addColorStop(1,"#070b15ec");
    ctx.fillStyle = shadow;
    ctx.fillRect(0,0,960,960);
    ctx.strokeStyle = "#ffda8b9c";
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D("M10 35L35 10H925L950 35V925L925 950H35L10 925Z"));
    ctx.fillStyle = "#ffe1a0";
    ctx.font = "bold 28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("100 m",100,889);
    ctx.fillText("N",868,60);
    ctx.lineWidth = 4;
    ctx.stroke(new Path2D("M50 900V914M50 907H150M100 900V914M150 900V914"));
    ctx.translate(868,123);
    ctx.beginPath();
    ctx.arc(0,0,33,0,Math.PI*2);
    ctx.stroke();
    for (let i=0; i<8; i++) {
      const length = i===0 ? 53 : i%2 ? 32 : 45;
      ctx.fillStyle = i%2 ? "#c19049" : "#ffda83";
      ctx.beginPath();
      ctx.moveTo(-8,-9); ctx.lineTo(0,-length); ctx.lineTo(8,-9); ctx.lineTo(0,0);
      ctx.fill();
      ctx.fillStyle = i%2 ? "#744625" : "#fff3c9";
      ctx.beginPath();
      ctx.moveTo(-8,-9); ctx.lineTo(0,-length); ctx.lineTo(0,0);
      ctx.fill();
      ctx.rotate(Math.PI/4);
    }
    small.getContext("2d")!.drawImage(large,0,0,small.width,small.height);
  };
  art.src = "/suncrest/chart.webp";
  return {large,small};
}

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
  function icon(id: string) {
    const img = new Image();
    img.src = "/art/emberfall_" + id + ".svg";
    return img;
  }
  return {speed:icon("speed"), restoration:icon("restoration"), berserk:icon("berserk"),
    blue:icon("flag_blue"), red:icon("flag_red")};
}
let atlas: ReturnType<typeof loadAtlas> | undefined;
let chart: ReturnType<typeof loadChart> | undefined;
let vale: HTMLCanvasElement | undefined;

export function drawBattlegroundMap(canvas: HTMLCanvasElement, state: PvpState, yaw: number) {
  const bg = state.battleground!;
  const me = state.players[state.you];
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const basin = !!bg.bases;
  const expanded = canvas.classList.contains("expanded");
  if (basin) chart ??= loadChart();
  const page = basin ? (expanded ? chart!.large : chart!.small) : undefined;
  const w = page?.width ?? width;
  if (canvas.width !== w) { canvas.width = w; canvas.height = page?.height ?? height; }
  atlas ??= loadAtlas();
  const mapX = basin ? basinX : px, mapY = basin ? basinY : py;
  ctx.resetTransform();
  if (bg.bases && page) {
    ctx.drawImage(page,0,0);
    ctx.scale(w / basinSize,w / basinSize);
    if (expanded) {
      grave(ctx,-165,362,"blue");
      grave(ctx,165,-362,"red");
    }
    for (const base of bg.bases) {
      if (expanded && base.grave && base.owner && !base.attacker) grave(ctx,base.grave[0],base.grave[1],base.owner);
      pennant(ctx,base,expanded);
    }
  } else {
    if (!vale) {
      vale = document.createElement("canvas");
      vale.width = width;
      vale.height = height;
      drawVale(vale.getContext("2d")!);
    }
    ctx.drawImage(vale,0,0);
  }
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
    if (basin && !expanded) break;
    const x = mapX(pickup.x), y = mapY(pickup.z);
    const img = atlas[pickup.kind];
    const radius = basin ? 18 : expanded ? 15 : 20;
    ctx.save();
    if (pickup.remaining > 0) ctx.globalAlpha = .4;
    disc(x,y,radius,"#241b17","#e1bb62");
    ctx.clip();
    if (img.naturalWidth) ctx.drawImage(img,x-radius,y-radius,radius*2,radius*2);
    ctx.restore();
    if (expanded && pickup.remaining > 0) {
      ctx.textAlign = "center";
      ctx.font = basin ? "bold 21px system-ui" : "bold 15px system-ui";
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
    disc(mapX(fighter.position.x),mapY(fighter.position.z), (basin ? (expanded ? 8 : 15) : (expanded ? 5 : 10)) + (target ? 3 : 0),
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
    ctx.translate(mapX(me.position.x),mapY(me.position.z));
    ctx.rotate(-yaw);
    if (basin) ctx.scale(1.7,1.7);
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
