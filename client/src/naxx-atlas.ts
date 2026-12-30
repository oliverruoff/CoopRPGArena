// Boss centres measured on the six 1002x668 sheets of the supplied atlas.
// The 4 horsemen share one encounter marker, the frost lair is a separate floor.
type Sheet = {name:string; start:number; points:[number,number][]};
const sheets:Sheet[] = [
  {name:"Necropolis",start:0,points:[[555,175],[628,157],[778,81],[559,497],[672,438],[819,380],
    [364,458],[511,515],[292,575],[432,179],[472,207],[394,192],[280,79]]},
  {name:"Spider Quarter",start:0,points:[[310,273],[441,240],[713,103]]},
  {name:"Plague Quarter",start:3,points:[[335,384],[521,287],[762,192]]},
  {name:"Military Quarter",start:6,points:[[426,319],[667,413],[304,511]]},
  {name:"Construct Quarter",start:9,points:[[543,280],[614,330],[475,303],[271,99]]},
  {name:"Frostwyrm Lair",start:13,points:[[564,451],[377,106]]},
];

export function naxxWing(room:number) {
  return sheets.findIndex((s,i)=>i>0 && room>s.start && room<=s.start+s.points.length);
}

export function naxxAtlas(map:HTMLElement, bosses:{boss:string}[]) {
  const tabs=document.createElement("div");
  tabs.className="naxxTabs";
  const canvas=document.createElement("div");
  canvas.className="naxxMap";
  map.replaceChildren(tabs,canvas);
  const buttons=sheets.map((sheet,i)=>{
    const button=document.createElement("button");
    button.type="button";
    button.textContent=sheet.name;
    button.addEventListener("click",event=>{event.stopPropagation(); choose(i);});
    tabs.append(button);
    return button;
  });
  let current=0, cleared=0;
  function refresh(chapter:number,count:number) {
    current=chapter;
    cleared=count;
    canvas.querySelectorAll("button").forEach(button=>{
      const index=Number(button.dataset.index);
      button.setAttribute("aria-pressed",String(index===chapter));
      button.classList.toggle("cleared",index<count);
    });
  }
  function choose(i:number) {
    const sheet=sheets[i];
    buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    canvas.style.backgroundImage=`url(/art/naxx-faces/map${i}.webp)`;
    canvas.replaceChildren();
    sheet.points.forEach(([x,y],offset)=>{
      const index=sheet.start+offset;
      const button=document.createElement("button");
      button.title=bosses[index].boss;
      button.dataset.index=String(index);
      button.setAttribute("aria-label",button.title);
      button.textContent=String(index+1);
      button.style.left=x/10.02+"%";
      button.style.top=y/6.68+"%";
      canvas.append(button);
    });
    refresh(current,cleared);
  }
  choose(0);
  return {refresh,choose};
}
