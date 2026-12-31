import type { NaxxFloor, XZ } from "./naxx-layout";
import { drawNaxxMarkers, type NaxxView } from "./naxx-minimap";
import { clearedRoom } from "./naxx-atlas";
import type { RaidChapter, RaidState } from "./raid-mode";

const width = 900, height = 660;
type Project = (x:number,z:number) => XZ;

// The immutable outline is drawn only once. The live overlay shares the
// projection so the party and the pin positions agree even on a narrow phone.
function relief(chart:HTMLElement, floor:NaxxFloor & {bridges?:[XZ,XZ,number][]}):Project {
  const x = floor.rings[0].map(p=>p[0]), z = floor.rings[0].map(p=>p[1]);
  const left = Math.min(...x), right = Math.max(...x), bottom = Math.min(...z), top = Math.max(...z);
  const scale = Math.min((width-108)/(right-left), (height-96)/(top-bottom));
  const xy:Project = (x,z)=>[
    width/2+(x-(right+left)/2)*scale, height/2-(z-(top+bottom)/2)*scale,
  ];
  const outline = floor.rings.map(ring=>"M"+ring.map(p=>xy(...p).map(Math.round).join(",")).join("L")+"Z").join("");
  const bridges = floor.bridges?.map(([a,b,w])=>{
    const line = `M${xy(...a)}L${xy(...b)}`;
    return `<path d="${line}" stroke="#331821" stroke-width="${w*scale}"/>
      <path d="${line}" stroke="#e1a45e" stroke-dasharray="2 3" stroke-width="${w*scale*.78}"/>`;
  }).join("") ?? "";
  const [ex,ey] = xy(...floor.entry);
  const units = scale*100 > 155 ? 50 : 100;
  const length = Math.round(units*scale);
  chart.innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${width} ${height}">
    <defs>
      <path id="mcShelf" fill-rule="evenodd" d="${outline}"/>
      <linearGradient id="mcRock" x2=".28" y2="1">
        <stop stop-color="#885239"/><stop offset=".46" stop-color="#784437"/><stop offset="1" stop-color="#492833"/>
      </linearGradient>
      <pattern id="mcStrata" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)">
        <path d="M0 5H18L28 18H46M0 18H8L15 25H46M0 25H4M0 33H32L39 37H46M0 37H22"
          fill="none" stroke="#f8a354" opacity=".16"/>
      </pattern>
    </defs>
    <g fill="none" stroke-linejoin="round">
      <path d="M11 33L33 11H867L889 33V627L867 649H33L11 627ZM22 40V22H40M860 22H878V40M878 620V638H860M40 638H22V620" stroke="#ea9a54" opacity=".4"/>
      <use href="#mcShelf" stroke="#7e2921" stroke-width="33" opacity=".22"/>
      <use href="#mcShelf" stroke="#a53b1c" stroke-width="18" opacity=".37"/>
      <use href="#mcShelf" stroke="#e26929" stroke-width="9" opacity=".59"/>
      <use href="#mcShelf" stroke="#ffc177" stroke-width="2.4" fill="url(#mcRock)"/>
      <use href="#mcShelf" fill="url(#mcStrata)"/>
      ${bridges}
      <path class="pinLeaders" stroke="#ffe2a7" stroke-width="2.5"/>
    </g>
    <g transform="translate(${ex} ${ey})" fill="#21131b" stroke="#ffe0a2" stroke-width="2.6">
      <path d="M-11 11V-3A11 11 0 0 1 11-3V11ZM-5 11V-3A5 5 0 0 1 5-3V11"/>
    </g>
    <g transform="translate(840 79)" fill="#ffd7a3" text-anchor="middle">
      <circle r="24" fill="none" stroke="#c58550" stroke-dasharray="2 4.28" stroke-width="3"/>
      <path d="M0-31L8-5L28 0L8 5L0 28L-8 5L-28 0L-8-5Z"/>
      <path fill="#bc501f" d="M0-31V0L-8-5ZM28 0H0L8-5ZM0 28V0L8 5ZM-28 0H0L-8 5Z"/>
      <text y="-39" font-size="18" font-family="Georgia,serif">N</text>
    </g>
    <g transform="translate(39 617)" fill="#f3bd8c">
      <path d="M0-5V5M0 0H${length}M${length}-5V5" stroke="#f3bd8c" stroke-width="2"/>
      <text y="-12" font-size="17">${units} m</text>
    </g>
  </svg>`;
  return xy;
}

// Keep adjoining pins tappable. Short leaders retain the exact position
// of the encounter on the shelf as it patrols past another boss.
function separate(positions:XZ[], gap:number) {
  const pins = positions.map(([x,y]):XZ=>[x,y]);
  for (let pass=0; pass<6; pass++) {
    for (let i=0; i<pins.length; i++) {
      const a = pins[i];
      for (let j=i+1; j<pins.length; j++) {
        const b = pins[j], dx = a[0]-b[0], dy = a[1]-b[1];
        const d = Math.hypot(dx,dy);
        if (d>=gap) continue;
        const offset = (gap-d)*.5;
        const u = d ? dx/d : 1, v = d ? dy/d : 0;
        a[0]+=offset*u; b[0]-=offset*u;
        a[1]+=offset*v; b[1]-=offset*v;
      }
      a[0] = Math.max(gap/2, Math.min(width-gap/2, a[0]));
      a[1] = Math.max(gap/2, Math.min(height-gap/2, a[1]));
    }
  }
  return pins;
}

export function moltenAtlas(map:HTMLElement, guide:RaidChapter[], floor:NaxxFloor) {
  const chart = document.createElement("div");
  chart.className = "moltenMap";
  const xy = relief(chart,floor);
  const leaders = chart.querySelector(".pinLeaders")!;
  const ink = document.createElement("canvas");
  ink.width = 2*width;
  ink.height = 2*height;
  ink.setAttribute("aria-hidden","true");
  chart.append(ink);
  const ctx = ink.getContext("2d")!;
  const spawns:XZ[] = [];
  const pins = guide.map(({boss,seal},i)=>{
    const hall = floor.halls.find(h=>h.room===i+1)!;
    spawns.push(hall.spawn ?? hall.center);
    const pin = document.createElement("button");
    pin.type = "button";
    pin.setAttribute("aria-label",boss);
    pin.title = boss;
    pin.dataset.index = String(i);
    pin.textContent = String(i+1);
    if (seal) pin.classList.add("rune");
    chart.append(pin);
    return pin;
  });
  const caption = document.createElement("div");
  caption.className = "moltenKey";
  const hint = document.createElement("strong");
  const legend = document.createElement("div");
  legend.className = "naxxKey";
  legend.innerHTML = "<span>You</span><span>Party</span><span>Enemy</span><span>Route</span><span>Rune</span>";
  caption.append(hint,legend);
  map.replaceChildren(chart,caption);
  let live:NaxxView|undefined;
  let yaw = 0;
  let active = 0;

  function refresh(chapter:number,raid:RaidState) {
    active = chapter;
    pins.forEach((pin,i)=>{
      const locked = !!raid.dungeon?.locked?.includes(i+1);
      const cleared = clearedRoom(raid,i+1);
      pin.setAttribute("aria-pressed",String(chapter===i));
      pin.classList.toggle("cleared",cleared);
      pin.classList.toggle("locked",locked);
      pin.classList.toggle("doused",!!raid.dungeon?.seals.includes(i+1));
      pin.title = guide[i].boss + (locked ? " · Locked" : cleared ? " · Defeated" : "");
    });
    hint.textContent = raid.dungeon ? raid.objective : "Select a boss for tactics";
  }

  function track(view:NaxxView|undefined,angle:number) {
    live=view;
    yaw=angle;
    if (map.hidden) return;
    const raid=view?.raid, dungeon=raid?.dungeon;
    legend.hidden=!dungeon;
    const anchors = spawns.map((p,i)=>xy(...(dungeon?.bosses?.[i+1] ?? p)));
    const gap = (pins[0].offsetWidth+8)*width/Math.max(1,chart.clientWidth);
    const projected = separate(anchors,gap);
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,width,height);
    let paths = "";
    projected.forEach(([x,y],i)=>{
      const pin=pins[i], [a,b]=anchors[i];
      pin.style.left=x/width*100+"%";
      pin.style.top=y/height*100+"%";
      if (Math.hypot(x-a,y-b)<1) return;
      paths += `M${a} ${b}L${x} ${y}`;
    });
    if (paths !== leaders.getAttribute("d")) leaders.setAttribute("d",paths);
    if (!view || !dungeon) return;
    const [ox,oz]=dungeon.origin;
    // Keep party arrows legible when the full map is only 300 pixels wide.
    const zoom = Math.max(1,Math.min(1.75,570/chart.clientWidth));
    ctx.scale(zoom,zoom);
    drawNaxxMarkers(ctx,view,(x,z)=>{
      const [u,v] = xy(ox+x,oz+z);
      return [u/zoom,v/zoom];
    },yaw,false);
  }
  const choose = ()=>track(live,yaw);
  pins.forEach((pin,i)=>{
    const inspect = ()=>{ hint.textContent = `${i+1} · ${pin.title}`; };
    const reset = ()=>{ hint.textContent = live?.raid?.objective ?? `${active+1} · ${pins[active].title}`; };
    pin.addEventListener("mouseenter",inspect);
    pin.addEventListener("focus",inspect);
    pin.addEventListener("mouseleave",reset);
    pin.addEventListener("blur",reset);
  });
  new ResizeObserver(choose).observe(chart);
  return {refresh,choose,track};
}
