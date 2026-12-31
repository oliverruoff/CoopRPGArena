import type { NaxxFloor, XZ } from "./naxx-layout";
import type { RaidState } from "./raid-mode";
import { drawNaxxMarkers, type NaxxView } from "./naxx-minimap";

// Each wing has its own detail view. All six charts and the radar use the
// authoritative walkable outline, including the holes between passages.
const sheets = [
  {name:"Necropolis", first:1, last:13, tint:"#92ecde"},
  {name:"Spider Quarter", first:1, last:3, tint:"#82ecdc"},
  {name:"Plague Quarter", first:4, last:6, tint:"#bcdf88"},
  {name:"Military Quarter", first:7, last:9, tint:"#eca491"},
  {name:"Construct Quarter", first:10, last:13, tint:"#a4caff"},
  {name:"Frostwyrm Lair", first:14, last:15, tint:"#90d3ff"},
];
export function naxxWing(room:number) {
  return sheets.findIndex((s,i)=>i>0 && room>=s.first && room<=s.last);
}

export function clearedRoom(raid:RaidState, room:number) {
  return raid.dungeon?.defeated?.includes(room) ?? (room <= raid.cleared);
}

const width=900, height=600;
type Project = (x:number,z:number)=>XZ;
const rose = `<g transform="translate(839 86)" fill="#b0d7e4" text-anchor="middle">
  <text y="-40" font-family="Georgia, serif" font-size="18">N</text>
  <circle r="24" fill="none" stroke="#92bbc7"/>
  <path d="M0-34 7-7 32 0 7 7 0 34-7 7-32 0-7-7Z"/>
  <path d="M0-34V0L-7-7ZM32 0H0L7-7ZM0 34V0L7 7ZM-32 0H0L-7 7Z" fill="#326379"/>
</g>`;

// Fit the complete quadrant instead of cropping around its bosses. In
// particular, the long outer galleries need to stay on the map.
function drawSheet(floor:NaxxFloor, index:number, canvas:HTMLElement, bosses:{boss:string}[]) {
  const page = sheets[index];
  const atrium = floor.halls.find(h=>h.room===0);
  const [cx,cz] = atrium?.center ?? floor.entry;
  const margin = atrium?.radius ?? 20;
  const quarter = index > 0 && index < 5;
  const side = index===1 || index===2 ? 1 : -1;
  const north = index===1 || index===4 ? 1 : -1;
  const edge = floor.rings[0].filter(([x,z])=>!quarter ||
    ((x-cx)*side>=-margin && (z-cz)*north>=-margin));
  if (quarter) edge.push([cx-side*margin,cz-north*margin]);
  const xs=edge.map(p=>p[0]), zs=edge.map(p=>p[1]);
  const x1=Math.min(...xs), x2=Math.max(...xs), z1=Math.min(...zs), z2=Math.max(...zs);
  const scale=Math.min((width-108)/(x2-x1),(height-64)/(z2-z1));
  const xy:Project=(x,z)=>[width/2+(x-(x1+x2)/2)*scale,height/2-(z-(z1+z2)/2)*scale];
  const project = ([x,z]:XZ)=>xy(x,z).map(v=>v.toFixed(2)).join(" ");
  const outline = floor.rings.map(ring=>"M"+ring.map(project).join("L")+"Z").join("");
  const halls = floor.halls.filter(h=>h.room>=page.first && h.room<=page.last);
  const markers = halls.map(h=>{
    const [x,y]=xy(...h.center);
    const color=sheets[naxxWing(h.room)].tint;
    const r=Math.max(h.radius*scale*.72,12);
    return `<g transform="translate(${x} ${y})" stroke="${color}">
      <circle r="${r}" fill="${color}" fill-opacity=".12"/>
      <circle r="${r*.82}" fill="none" stroke-dasharray="2 4"/>
    </g>`;
  }).join("");
  const labels = index===0 ? sheets.slice(1,5).map((sheet,i)=>{
    const x = i<2 ? 821 : 79, y = i===0 || i===3 ? 194 : 432;
    return `<g transform="translate(${x} ${y})" fill="${sheet.tint}" text-anchor="middle">
      <path d="M-50 -30H-6L0 -35 6 -30H50M-50 30H-6L0 35 6 30H50" stroke="${sheet.tint}" fill="none"/>
      <text font-family="Georgia, serif" font-size="25">${sheet.name.split(" ")[0]}</text>
      <text y="19" font-size="12" letter-spacing="3">QUARTER</text>
    </g>`;
  }).join("") : "";
  const metres = scale>4 ? 10 : scale>1.6 ? 25 : 50;
  const [left,top]=xy(x1,z2);
  const size=metres*scale;
  const [ax,ay]=xy(cx,cz);
  const [cutX,cutY]=xy(cx-side*margin,cz-north*margin);
  // Fade passages that continue onto the adjacent sheet. Keep the atrium and
  // its four doorways legible from either side of the junction.
  const fade = (axis:string,dx:number,dy:number)=>`
    <linearGradient id="nxFade${axis}" gradientUnits="userSpaceOnUse" x1="${cutX}" y1="${cutY}"
      x2="${cutX+dx*margin*scale}" y2="${cutY+dy*margin*scale}">
      <stop stop-color="black"/><stop offset="1" stop-color="white"/>
    </linearGradient>
    <mask id="nxBorder${axis}" maskUnits="userSpaceOnUse" x="0" y="0" width="900" height="600">
      <rect width="900" height="600" fill="url(#nxFade${axis})"/>
      <circle cx="${ax}" cy="${ay}" r="${margin*scale+3}" fill="white"/>
    </mask>`;
  canvas.innerHTML=`<svg viewBox="0 0 900 600" aria-hidden="true">
    <defs>
      <linearGradient id="nxStone" x2="0" y2="1">
        <stop stop-color="#28506a"/><stop offset="1" stop-color="#18324a"/>
      </linearGradient>
      <pattern id="nxTile" patternUnits="userSpaceOnUse" width="14" height="14" patternTransform="rotate(45)">
        <path d="M0 14V0H14" fill="none" stroke="#a1efe4" stroke-opacity=".14"/>
      </pattern>
      <clipPath id="nxCrop"><rect x="${left-4}" y="${top-4}" width="${(x2-x1)*scale+8}" height="${(z2-z1)*scale+8}"/></clipPath>
      ${quarter ? fade("X",side,0)+fade("Y",0,-north) : ""}
      <path id="nxWalls" d="${outline}" fill-rule="evenodd"/>
    </defs>
    <g fill="none" stroke="#568597" opacity=".48">
      <path d="M10 28L28 10H872L890 28V572L872 590H28L10 572Z"/>
      <path d="M19 48V32L32 19H48M852 19H868L881 32V48M881 552V568L868 581H852M48 581H32L19 568V552"/>
    </g>
    <g clip-path="url(#nxCrop)" stroke-linejoin="round">
      ${quarter ? '<g mask="url(#nxBorderX)"><g mask="url(#nxBorderY)">' : ""}
      <use href="#nxWalls" fill="url(#nxStone)" stroke="#071521" stroke-width="8"/>
      <use href="#nxWalls" fill="url(#nxTile)" stroke="${page.tint}" stroke-width="1.7"/>
      ${quarter ? "</g></g>" : ""}
      ${markers}
      ${atrium ? `<g transform="translate(${ax} ${ay})" fill="#b2efdd">
        <circle r="${margin*scale*.9}" fill="none" stroke="#9fe7d2"/>
        <path d="M0-11 3-3 11 0 3 3 0 11-3 3-11 0-3-3Z"/></g>` : ""}
    </g>
    ${labels}${rose}
    <g transform="translate(36 553)" stroke="#9ebed0">
      <path d="M0-5V5M0 0H${size}M${size}-5V5"/>
      <text y="-11" fill="#c6dfed" stroke="none" font-size="16">${metres} m</text>
    </g>
  </svg>`;
  for (const hall of halls) {
    const [x,y]=xy(...(hall.spawn ?? hall.center));
    const id=hall.room-1;
    const pin=document.createElement("button");
    pin.type="button";
    pin.title=bosses[id].boss;
    pin.setAttribute("aria-label",pin.title);
    pin.dataset.index=String(id);
    pin.textContent=String(hall.room);
    pin.style.left=x/width*100+"%";
    pin.style.top=y/height*100+"%";
    pin.style.setProperty("--wing",sheets[naxxWing(hall.room)].tint);
    canvas.append(pin);
  }
  return xy;
}

export function naxxAtlas(map:HTMLElement, bosses:{boss:string}[], floors:NaxxFloor[]) {
  const tabs=document.createElement("div");
  tabs.className="naxxTabs";
  const canvas=document.createElement("div");
  canvas.className="naxxMap";
  const overlay=document.createElement("canvas");
  overlay.width=width*2;
  overlay.height=height*2;
  overlay.setAttribute("aria-hidden","true");
  const legend=document.createElement("div");
  legend.className="naxxKey";
  legend.innerHTML=`<span>You</span><span>Party</span><span>Enemy</span><span>Route</span><span>Exit</span>`;
  legend.hidden=true;
  map.replaceChildren(tabs,canvas,legend);
  const buttons=sheets.map((sheet,i)=>{
    const button=document.createElement("button");
    button.type="button";
    button.textContent=sheet.name;
    button.addEventListener("click",event=>{event.stopPropagation(); choose(i);});
    tabs.append(button);
    return button;
  });
  let current=0, selected=-1, progress:RaidState, xy:Project;
  let live:NaxxView|undefined;
  let yaw=0;
  function refresh(chapter:number,raid:RaidState) {
    current=chapter;
    progress=raid;
    canvas.querySelectorAll("button").forEach(button=>{
      const index=Number(button.dataset.index);
      button.setAttribute("aria-pressed",String(index===chapter && !raid.dungeon?.choosing));
      button.classList.toggle("cleared",clearedRoom(raid,index+1));
    });
    buttons.forEach((b,i)=>b.classList.toggle("sealed",!!i && !!raid.dungeon?.seals.includes(sheets[i].last)));
  }
  function track(view:NaxxView|undefined,angle:number) {
    live=view;
    yaw=angle;
    if (map.hidden || selected<0) return;
    const raid=live?.raid;
    const floor=floors[selected===5 ? 1 : 0];
    canvas.querySelectorAll("button").forEach(pin=>{
      const room=Number(pin.dataset.index)+1;
      const hall=floor.halls.find(h=>h.room===room)!;
      const pos=raid?.dungeon?.bosses?.[room] ?? hall.spawn ?? hall.center;
      const [x,y]=xy(...pos);
      pin.style.left=x/width*100+"%";
      pin.style.top=y/height*100+"%";
    });
    legend.hidden=!raid?.dungeon || (raid.room>=14)!==(selected===5) ||
      (!raid.dungeon.choosing && selected!==0 && selected!==naxxWing(raid.room));
    const ctx=overlay.getContext("2d")!;
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,width,height);
    if (!live || !raid?.dungeon || legend.hidden) return;
    const [ox,oz]=raid.dungeon.origin;
    drawNaxxMarkers(ctx,live,(x,z)=>xy(ox+x,oz+z),yaw,false);
  }
  function choose(i:number) {
    if (i!==selected) {
      selected=i;
      canvas.classList.toggle("overview",i===0);
      buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
      xy=drawSheet(floors[i===5 ? 1 : 0],i,canvas,bosses);
      canvas.append(overlay);
    }
    refresh(current,progress);
    track(live,yaw);
  }
  return {refresh,choose,track};
}
