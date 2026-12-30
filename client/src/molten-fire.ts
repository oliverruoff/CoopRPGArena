import type { Forge, V } from "./molten-forge";

const black = "#1b1221", brass = "#c46a26", gold = "#ffc758", bone = "!#fff2a3";
const alloys: Record<string,string[]> = {
  mc_11502: ["#332135","#813628","!#ff4306","!#ffad18"],
  mc_12056: ["#522441","#a13737","!#ff2a25","!#ffce46"],
  mc_11666: ["#282541","#455586","!#ff562a","!#ffe497"],
  mc_11667: ["#412937","#763437","!#ff290e","!#ff8911"],
  mc_11668: ["#58222d","#a44c27","!#ff7111","!#ffdb34"],
  mc_12265: ["#6e2018","#d63c10","!#ff4006","!#ff9212"],
  mc_12143: ["#41242c","#ae431b","!#ff5112","!#ffc328"],
};
const {cos,sin,PI}=Math;

// The grip, head, star-shaped striking faces and dangling counterweight
// all swing from a single joint on the right fist.
function sunAnvil(f:Forge, iron:string,hot:string) {
  const {rod,band,gem,box}=f;
  const x=-.35,z=-.215;
  rod(9,black,[x,.14,z],[x,.89,z],.022,.028,10);
  for (let i=0;i<15;i++) band(9,i%3 ? brass : gold,[x,.18+i*.033,z],[.028,.005,.028]);
  gem(9,brass,[x,.14,z],[.048,.053,.048],6,4);
  gem(9,hot,[x,.135,z-.022],[.027,.031,.032],5,4);
  const y=.753;
  box(9,iron,[x,y,z],[.105,.091,.088]);
  for (const s of [-1,1]) {
    const tip=x+s*.178;
    for (const [t,r,c] of [[.08,.12,brass],[.112,.117,iron],[.143,.107,hot],[.157,.126,gold],[.17,.109,iron]] as const) {
      rod(9,c,[x+s*(t-.018),y,z],[x+s*t,y,z],r,r,8);
    }
    for (let i=0;i<8;i++){
      const a=i*PI/4;
      rod(9,i%2 ? brass : gold,[tip,y+.077*cos(a),z+.077*sin(a)],
          [tip+s*.042,y+.105*cos(a),z+.105*sin(a)],.023,0,5);
    }
    rod(9,hot,[tip-s*.015,y,z],[tip+s*.022,y,z],.086,.041,8);
    rod(9,brass,[x,y,z+s*.08],[x,y,z+s*.108],.079,.062,8);
    gem(9,hot,[x,y,z+s*.109],[.053,.066,.028],4,4);
    gem(9,bone,[x,y,z+s*.133],[.017,.041,.013],4,4);
  }
  band(9,brass,[x,y+.107,z],[.072,.022,.072],.72,8);
  rod(9,gold,[x,y+.125,z],[x,y+.184,z],.036,0,5);
}

export function sculptFire(f:Forge, kind:string) {
  const [iron,plate,fire,hot] = alloys[kind];
  const lord=kind==="mc_11502", baron=kind==="mc_12056", boss=lord||baron;
  const guard=kind==="mc_11667", walker=kind==="mc_11666", spawn=kind==="mc_12265";
  const {gem,rod,pipe,band,tri}=f;
  const n=boss ? 12 : 8;
  // Counter-rotating, layered lava streams that flare out on the floor.
  const waist=lord ? .16 : .12;
  band(0,fire,[0,.212,0],[waist,.21,waist],.7,n);
  for (let i=0;i<n;i++) {
    const a=2*PI*i/n, r=lord ? .26 : .165;
    const curve:V[]=[];
    for (let j=0;j<=6;j++) {
      const t=j/6, angle=a+2.55*t;
      const d=(1-t)*r+t*.157-.088*sin(t*PI);
      curve.push([d*cos(angle),.018+t*.49,d*sin(angle)]);
    }
    pipe(0,[plate,fire,hot,fire][i%4],curve,[.046,.058,.049,.043,.049,.052,.022],6);
    if(i%2===0) {
      const point=(k:number,h:number):V=>[k*cos(a),h,k*sin(a)];
      pipe(0,i%4?iron:brass,[point(r,.026),point(r+.038,.10),point(r+.017,.181)],[.032,.023,0],5);
    }
  }
  gem(1,fire,[0,.555,0],[.248,.226,.166],12,7);
  for (let j=0;j<3;j++){
    const r=.134+j*.022;
    band(1,iron,[0,.403+.069*j,0],[r,.025,r*.91],1.22,n);
    band(1,j===2 ? gold : plate,[0,.43+.069*j,0],[r*1.23,.009,r*1.12],1,n);
  }
  for(const s of [-1,1]) {
    const b=s<0 ? 2 : 3;
    const hand:V=[s*.35,.405,-.215], elbow:V=[s*.352,.46,-.005];
    pipe(b,fire,[[s*.18,.635,0],elbow,hand],[.098,.068,.075],9);
    gem(b,hot,elbow,[.079,.083,.086],7,4);
    // Layered pauldrons and a fluted brass vambrace.
    for(let i=0;i<3;i++){
      const w=(guard ? .16 : lord ? .128 : .115)-i*.012;
      const y=.619+.049*i;
      band(b,i===2 ? plate : iron,[s*.251,y,0],[w,.023,w*1.1],.91,8,[0,0,-s*.18]);
      band(b,i===0 ? gold : hot,[s*.251,y-.024,0],[w*1.01,.006,w*1.12],1,8,[0,0,-s*.18]);
    }
    const spikes=lord ? 4 : guard ? 3 : spawn ? 1 : 2;
    for(let j=0;j<spikes;j++) {
      const a=j*1.45-1.42;
      const x=.265+.06*cos(a), z=.092*sin(a);
      const h=lord ? .18 : baron ? .142 : .098;
      const p:V=[x*s,.723,z];
      gem(b,brass,p,[.048,.043,.048],6,3);
      pipe(b,baron || spawn ? hot : iron,[p,[(x+.044)*s,.777,z],[(x+.072)*s,.72+h,z+.024]],[.036,.025,0],6);
    }
    for (let j=0;j<4;j++) {
      const z=-.05-.032*j;
      const r=j%3===0 ? .105 : .097;
      rod(b,[brass,iron,plate,gold][j],[s*.35,.442,z],[s*.35,.433,z-.032],r,r,9);
    }
    gem(b,iron,hand,[.076,.071,.071],8,5);
    const grip=lord && s<0;
    for (let j=-1;j<=2;j++) {
      const x=s*(.346+j*.031);
      pipe(b,j===2 ? brass:hot,[[x,.421,-.237],[x,.393,-.282],
          [x+(grip ? 0 : s*.018),grip ? .349 : .313,-.276],[x,.343,-.235]],[.023,.022,.014,0],5);
    }
    pipe(b,gold,[[s*.30,.418,-.225],[s*.274,.387,-.257],[s*.291,.349,-.268]],[.027,.018,0],5);
    // Interlocking chest plates surrounding a suspended fire crystal.
    for(let j=0;j<3;j++){
      const y=.63-j*.066, w=.229-.021*j;
      const edge:V=[s*w,y+.051,-.091];
      const end:V=[s*.036,y-.064,-.174];
      tri(1,j%2 ? plate:iron,[s*.049,y+.05,-.156],edge,end);
      tri(1,iron,[s*w,y-.008,-.099],edge,end);
      rod(1,j===0 ? gold:brass,end,edge,.012,.018,6);
      gem(1,hot,[s*w,y+.05,-.097],[.018,.018,.018],5,3);
    }
    // A fluted faceplate with incandescent slits and a serrated jaw.
    const tip:V=[s*.073,.818,-.162];
    rod(6,black,[s*.006,.776,-.179],tip,.021,.029,5);
    rod(6,bone,[s*.016,.774,-.193],[s*.061,.797,-.18],.008,.012,6);
    rod(6,gold,[0,.798,-.191],[s*.092,.846,-.15],.012,.018,5);
    for(let j=0;j<3;j++){
      rod(6,j===2 ? gold : plate,[s*(.011+j*.021),.77,-.172+j*.006],
        [s*(.015+.025*j),.692+j*.012,-.188],.013,.003,5);
    }
    const h=walker ? 1.09 : baron ? .977 : 1.03;
    const spread=baron ? .312 : guard ? .24 : .185;
    pipe(6,boss || walker ? gold : plate,[[s*.07,.826,-.082],[s*.136,.879,-.073],
      [s*spread,.944,.009],[s*(spread-.044),h,.058]],[.046,.038,.023,0],7);
    if(lord) pipe(6,hot,[[s*.092,.828,-.027],[s*.143,.948,-.024],[s*.104,1.08,-.013]],[.029,.021,0],7);
  }
  gem(6,black,[0,.788,-.078],[.096,.113,.098],10,6);
  band(6,plate,[0,.852,-.083],[.113,.03,.098],.71,10);
  gem(6,brass,[0,.852,-.163],[.033,.083,.031],4,4);
  gem(6,hot,[0,.854,-.187],[.017,.054,.013],4,4);
  gem(1,black,[0,.575,-.163],[.082,.117,.052],6,4);
  gem(1,gold,[0,.575,-.174],[.068,.099,.063],6,4);
  gem(1,fire,[0,.575,-.195],[.05,.081,.065],6,4);
  gem(1,bone,[0,.575,-.231],[.026,.055,.036],5,4);
  if(lord) sunAnvil(f,iron,hot);
  if(baron || kind==="mc_11668") {
    // Broken corona and orbiting shards distinguish the fire casters.
    for(let i=0;i<15;i++){
      const a=i*2*PI/15, r=baron ? .35 : .295;
      const w=i%3===0 ? .034 : .017;
      const p:V=[r*sin(a),.69+r*cos(a),.177];
      gem(1,i%3===0 ? hot : brass,p,[w,.06,w],5,4,[0,0,-a]);
      if(baron) rod(1,fire,p,[.98*r*sin(a+.4),.69+.98*r*cos(a+.4),.177],.009,.013,5);
    }
  }
}
