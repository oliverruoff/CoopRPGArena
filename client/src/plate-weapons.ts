import type { TransformNode } from "@babylonjs/core";
import { Sculpt, type Point } from "./sculpt";
import type { ArmorTheme } from "./armor-sets";
import { blade, crest, flame, gem, hoop, horn, skull } from "./martial-armor";

const sides = [-1, 1];
const { sin, cos, PI } = Math;
type XY = [number, number];
type Profile = [height: number, inner: number, outer: number][];

// Each profile is a succession of cross sections. The two bevels, the dark
// fuller and the thin vein between them remain visible from behind the hero.
function edge(s: Sculpt, t: ArmorTheme, rows: Profile, thickness: number, d = 1, seam = t.glow) {
  const shape = [[0,.4],[.14,.91],[.37,1],[.42,1.02],[.52,.98],[.71,.76],[1,.018]];
  for(let k=1; k<shape.length; k++) {
    const [a,u] = shape[k-1], [b,v] = shape[k];
    const profile = [[a,-u],[b,-v],[b,v],[a,u]];
    const paint = [t.dark, t.plate, t.dark, seam, t.plate, t.trim][k-1];
    s.surface(paint,rows.length,4,(i,j) => {
      const [y,inside,outside] = rows[i];
      const width = outside-inside, [f,z]=profile[j];
      return [(inside+width*f)*d,y,z*d*Math.min(thickness,width*.94)];
    });
  }
}

function handle(s: Sculpt, t: ArmorTheme, end: number, short = false) {
  const low = short ? -.17 : -.434;
  s.tube(t.dark,[[0,low,0],[0,.09,0],[0,end,0]],[.043,.038,.057],10,1);
  function binding(y: number, r: number, color: string) {
    s.loft(color,[[y-.014,r*.92,r*.92],[y-.01,r,r],[y+.01,r,r],[y+.014,r*.92,r*.92]],10);
  }
  for(let y=low+.046;y<end-.052;y+=.047) binding(y,.049,y<.09?t.cloth:t.plate);
  for(const y of [low, .119,end-.032]) binding(y,.06,t.trim);
  binding(end-.068,.051,t.glow);
  s.loft(t.trim,[[low-.12,.002,.002],[low-.051,.082,.082],[low,.053,.053]],8);
  s.orb(t.glow,[0,low-.054,0],[.084,.019,.084],undefined,8);
}

function iris(s: Sculpt,t: ArmorTheme,y:number,r:number,z:number) {
  for(const d of sides) {
    s.tube(t.dark,[[0,y,0],[0,y,z*d]],r*1.1,10,1);
    hoop(s,t.trim,[0,y,z*d],r,.018);
    hoop(s,t.glow,[0,y,(z+.005)*d],r*.71,.008);
    s.orb(t.glow,[0,y,(z+.01)*d],[r*.53,r*.53,.037],undefined,10);
    s.orb(t.light,[0,y,(z+.038)*d],[r*.28,r*.28,.016],undefined,8);
  }
}

// The warrior wields a furnace axe, a ribbed reaper, a tournament polearm
// or a weighted anchor. All four keep the established two-handed pivot.
function polearm(s:Sculpt,t:ArmorTheme) {
  handle(s,t,.648);
  if(t.set==="molten") {
    const head:Profile=[
      [.245,.19,.192],[.427,.227,.427],[.479,.208,.389],[.545,.151,.488],
      [.691,.042,.551],[.798,.027,.539],[.903,.083,.466],[.936,.143,.393],
      [.986,.149,.423],[1.08,.149,.348],[1.134,.222,.223],
    ];
    edge(s,t,head,.089);
    s.orb(t.plate,[0,.729,0],[.173,.254,.123]);
    for (let i=0;i<3;i++) {
      const y=.562+i*.131;
      horn(s,t,[-.052,y,0],[-.213,y-.068,0],[-.308,y+.067,0],.073);
      flame(s,t,-.03+i*.076,.855,.011,.217+.10*(i%2),i-1);
    }
    for (const f of sides) for (let i=0;i<4;i++) {
      const x=.148+i*.042;
      s.tube(t.dark,[[x,.642,f*.08],[x+.053,.741,f*.09],[x,.868,f*.078]],.018,6,1);
    }
    iris(s,t,.709,.132,.137);
  } else if(t.set==="naxx") {
    edge(s,t,[[.146,.519,.52],[.348,.435,.521],[.535,.347,.484],[.697,.249,.432],
      [.793,.069,.358],[.886,-.054,.253],[.974,.021,.149],[.998,.064,.073]],.081);
    for(let i=0;i<4;i++) {
      const x=.053+i*.119, y=.927-i*i*.033;
      s.tube(t.trim,[[x-.098,y-.023,0],[x,y,0],[x+.103,y-.097,0]],[.064,.06,.044],9,3);
      s.tube(t.trim,[[x,y,.04],[x+.032,y-.116,.085],[x-.054,y-.262,.055]],
        [.041,.028,.001],9,3);
    }
    for(const f of sides) {
      horn(s,t,[-.067,.763,f*.067],[-.21,.91,f*.122],[-.239,1.138,f*.059],.092);
      horn(s,t,[-.066,.7,f*.034],[-.151,.648,f*.058],[-.173,.473,f*.036],.056);
    }
    s.orb(t.plate,[0,.765,0],[.175,.189,.136]);
    skull(s,t,[0,.762,-.127],.146);
    gem(s,t,[0,.762,.127],.13);
  } else if(t.set==="pvp") {
    for(const d of sides) {
      edge(s,t,[[.241,.252,.253],[.468,.161,.335],[.625,.063,.361],[.829,.022,.298],
        [.884,.117,.361],[.962,.114,.216],[1.003,.104,.105]],.066,d,t.light);
      for(const f of sides) {
        s.tube(t.trim,[[0,.608,f*.065],[d*.167,.618,f*.067],[d*.236,.791,f*.058]],
          [.062,.031,.004],8,3);
        s.orb(t.glow,[d*.162,.633,f*.086],[.022,.028,.01],undefined,8);
      }
      edge(s,t,[[.693,0,.063],[.918,0,.1],[1.271,0,.001]],.065,d);
      s.orb(t.dark,[0,.71,d*.079],[.161,.161,.032]);
      crest(s,t,[0,.71,d*.113],.152,8);
    }
  } else {
    hoop(s,t.plate,[0,.899,0],.166,.053);
    hoop(s,t.glow,[0,.899,-.046],.164,.012);
    for(const d of sides) {
      edge(s,t,[[.412,.013,.024],[.483,.01,.231],[.592,.093,.37],[.712,.289,.422],
        [.841,.348,.456],[1.024,.44,.441]],.062,d);
      blade(s,t.trim,t.light,[d*.355,.702,0],[d*.197,.76,0],.059,-.014*d);
      s.tube(t.trim,[[0,.634,0],[d*.161,.618,0],[d*.285,.678,0]],[.073,.054,.023],9,3);
      s.plate(t.trim,[[0,.695],[.073*d,.768],[0,.975]],0,.066);
      blade(s,t.plate,t.glow,[d*.023,.977,0],[d*.064,1.233,0],.054,.025*d);
    }
    s.orb(t.light,[0,.907,0],[.081,.081,.081]);
    iris(s,t,.595,.115,.09);
  }
}

// Compact versions have a short leather grip and a smaller striking head
// for the shield arm. The scepter's flat faces rotate into the overhead blow.
function scepter(s:Sculpt,t:ArmorTheme,tank:boolean) {
  handle(s,t,.5,tank);
  const y=.704;
  if (t.set==="molten") {
    // A blazing circular mace, with split flanges around a glass centre.
    s.orb(t.plate,[0,y,0],[.271,.271,.185],undefined,14);
    for(let i=0;i<12;i++) {
      const a=i*PI/6;
      const p = (r:number,w:number):XY=>[r*cos(a)-w*sin(a),y+r*sin(a)+w*cos(a)];
      const size=i%2===0?.465:.339;
      if(i!==9) {
        s.plate(t.trim,[p(.177,-.045),p(.285,-.058),p(size,.01),p(.284,.067),p(.183,.037)],0,.184);
        for(const d of sides) {
          const [x0,y0]=p(.206,0),[x1,y1]=p(size-.026,0);
          s.tube(t.glow,[[x0,y0,d*.102],[x1,y1,d*.092]],[.031,.003],7,1);
        }
      }
    }
    iris(s,t,y,.197,.191);
  } else if(t.set==="naxx") {
    // Silver shrine with a pair of tall windows and a trapped soul.
    s.plate(t.dark,[[-.406,.618],[-.275,.539],[0,.484],[.275,.539],[.406,.618],
      [.406,.854],[.229,.899],[0,1.016],[-.229,.899],[-.406,.854]],0,.269,.032);
    for(const d of sides) {
      for(const x of [.219,.353]) {
        const a=x*d;
        s.loft(t.trim,[[.497,.011,.014,a],[.56,.082,.177,a],[.586,.059,.169,a],
          [.848,.056,.16,a],[.885,.08,.173,a],[1.035,.001,.005,a]],6);
        for(const f of sides) {
          s.tube(t.plate,[[a,.55,.166*f],[a,.895,.164*f]],[.024,.018],7,1);
          s.tube(t.glow,[[a,.553,.181*f],[a,.845,.187*f]],[.008,.013],7,1);
        }
      }
      const z=.146*d;
      s.tube(t.trim,[[-.139,.547,z],[-.123,.833,z],[0,.96,z],[.123,.833,z],[.139,.547,z]],
        [.034,.019,.042,.019,.034],9,1);
      gem(s,t,[0,.727,.152*d],.118);
      flame(s,t,-.276*d,.88,.036,.192,d);
    }
    hoop(s,t.trim,[0,1.013,0],.082,.025);
  } else if(t.set==="pvp") {
    // A tournament hammer, enamelled and topped by a crown.
    s.plate(t.plate,[[-.402,.604],[0,.441],[.402,.604],[.402,.83],[0,1.014],[-.402,.83]],0,.283,.026);
    for(const d of sides) {
      const p = (x:number):Point => [d*x,y,0];
      s.tube(t.trim,[p(.246),p(.368),p(.411)],[.184,.244,.208],8,1);
      s.tube(t.dark,[p(.377),p(.459)],[.242,.214],8,1);
      s.tube(t.trim,[p(.427),p(.467)],[.232,.196],8,1);
      s.tube(t.glow,[p(.467),p(.472)],[.146,.141],8,1);
      s.tube(t.plate,[p(.473),p(.485)],[.121,.081],8,1);
      s.plate(t.trim,[[0,.911],[0,1.182],[d*.091,1.013],[d*.229,1.078],[d*.148,.837]],0,.139);
      s.orb(t.glow,[0,1.037,d*.067],[.038,.052,.021]);
      s.orb(t.dark,[0,y,d*.132],[.223,.235,.034]);
      hoop(s,t.trim,[0,y,d*.168],.214,.018);
      crest(s,t,[0,y,d*.185],.189,8);
    }
  } else {
    // A living pearl protected by two ribbed shell fans.
    s.orb(t.glow,[0,y,0],[.224,.232,.207],undefined,16);
    for(const d of sides) {
      for(let i=0;i<7;i++) {
        const a=(i-3)*.286;
        const p=(r:number,z:number):Point=>[d*r*cos(a),y+r*sin(a),z];
        s.tube(i%2?t.trim:t.plate,[p(.112,.04),p(.265,-.025),p(.414,-.056)],[.065,.104,.051],9,3);
        s.tube(t.glow,[p(.168,-.094),p(.295,-.13),p(.421,-.105)],[.006,.015,.008],7,2);
        s.orb(t.light,p(.439,-.054),[.024,.024,.024],undefined,8);
      }
      hoop(s,t.trim,[0,y,d*.18],.157,.016);
      s.orb(t.light,[0,y,d*.19],[.11,.115,.046]);
      blade(s,t.plate,t.glow,[d*.037,.812,0],[d*.114,1.153,0],.06,-.071*d);
    }
  }
}

const cleavers: Record<ArmorTheme["set"], Profile> = {
  molten: [[.161,0,.063],[.34,0,.182],[.52,.012,.124],[.559,.019,.218],
    [.708,.011,.163],[.807,0,.122],[.843,0,.176],[1.074,.031,.127],[1.108,.008,.163],[1.376,0,.001]],
  naxx: [[.176,0,.052],[.277,.026,.188],[.407,.032,.136],[.701,.041,.105],
    [.875,.023,.129],[1.054,.063,.149],[1.178,.091,.143],[1.417,.031,.034]],
  pvp: [[.173,0,.09],[.406,.015,.185],[.478,.041,.094],[.557,0,.151],
    [1.046,0,.119],[1.118,0,.143],[1.417,0,.001]],
  waves: [[.166,0,.052],[.483,.015,.163],[.581,.08,.267],[.721,.133,.237],
    [.883,.129,.19],[1.066,.054,.143],[1.334,.012,.014]],
};

function greatsword(s:Sculpt,t:ArmorTheme) {
  handle(s,t,.238);
  for (const d of sides) {
    edge(s,t,cleavers[t.set],.066,d);
    if(t.set==="molten") {
      horn(s,t,[d*.066,.248,0],[d*.28,.154,0],[d*.343,.426,0],.087,t.plate);
      flame(s,t,d*.249,.239,0,.291,d);
      s.tube(t.glow,[[0,.218,d*.056],[.012,.471,d*.068],[-.023,.712,d*.063],[.023,.919,d*.056],
        [0,1.325,d*.023]],[.027,.023,.016,.027,.001],6,1);
    } else if(t.set==="naxx") {
      for(let i=0;i<6;i++) {
        const y=.358+i*.117;
        s.tube(t.trim,[[0,y,.057],[d*.076,y+.052,.066],[d*(.155-i*.003),y+.041,.014]],
          [.031,.024,.002],7,2);
      }
      horn(s,t,[d*.037,.184,0],[d*.243,.244,0],[d*.212,.544,0],.09);
    } else if(t.set==="pvp") {
      for(let i=0;i<3;i++) blade(s,i===1?t.dark:t.trim,t.glow,[d*.046,.24,0],
        [d*(.384-i*.062),.164+.139*i,0],.048,d*.033);
      for(let i=0;i<4;i++) {
        const y=.541+.151*i;
        const points:Point[]=[[-.044,y,d*.066],[0,y+.056,d*.07],[.044,y,d*.066]];
        s.tube(t.light,points,[.004,.012,.004],6,1);
      }
      crest(s,t,[0,.226,.083*d],.138,6);
    } else {
      horn(s,t,[d*.063,.257,0],[d*.236,.147,0],[d*.348,.043,.036],.061);
      blade(s,t.trim,t.light,[d*.042,.266,0],[d*.278,.483,0],.041,d*.013);
      s.plate(t.glow,[[0,.391],[d*.063,.722],[0,1.385]],0,.077);
      hoop(s,t.trim,[0,.218,d*.062],.101,.015);
      gem(s,t,[0,.218,d*.066],.091);
    }
  }
  if(t.set==="naxx") s.tube(t.glow,[[0,.21,0],[0,.872,0],[0,1.283,0]],[.033,.043,.001],8,1);
  if(t.set==="naxx" || t.set==="molten") {
    skull(s,t,[0,.234,-.048],.131,t.set==="naxx"?t.trim:t.plate);
    gem(s,t,[0,.235,.061],.109);
  }
}

const swords: Record<ArmorTheme["set"], Profile> = {
  molten: [[.147,0,.076],[.361,.01,.111],[.374,0,.089],[.73,0,.124],[.81,0,.151],[1.106,0,.001]],
  naxx: [[.177,0,.05],[.351,.036,.134],[.386,.027,.093],[.636,0,.071],[.867,.027,.109],[1.148,0,.001]],
  pvp: [[.123,0,.041],[.318,0,.103],[.358,0,.068],[.401,0,.095],[.974,0,.082],[1.168,0,.001]],
  waves: [[.139,0,.047],[.242,0,.094],[.541,0,.102],[.842,.041,.087],[1.142,.018,.019]],
};

function sidearm(s:Sculpt,t:ArmorTheme) {
  handle(s,t,.167,true);
  for(const d of sides) {
    edge(s,t,swords[t.set],.046,d);
    if(t.set==="molten") {
      horn(s,t,[0,.184,0],[d*.173,.205,0],[d*.221,.322,0],.053);
      flame(s,t,d*.123,.247,0,.163,d);
    } else if(t.set==="naxx") {
      s.tube(t.trim,[[0,.184,0],[d*.151,.156,0],[d*.235,.071,0]],[.071,.041,.002],8,3);
      skull(s,t,[d*.138,.156,-.037],.055);
    } else if(t.set==="pvp") {
      for(let i=0;i<3;i++) blade(s,t.trim,t.light,[d*.024,.151,0],[d*(.238-.029*i),.172+.068*i,0],.032,.017*d);
    } else {
      blade(s,t.plate,t.glow,[d*.023,.188,0],[d*.185,.347,0],.074,.039*d);
    }
    gem(s,t,[0,.18,d*.051],.066);
  }
}

// A different shield outline and raised device for each order. Only the
// smaller back plate and the leather straps sit between the arm and shield.
function aegis(s:Sculpt,t:ArmorTheme,paladin:boolean) {
  let rim:XY[];
  if(t.set==="molten") {
    rim=paladin ? Array.from({length:24},(_,i):XY=>{
      const a=i*PI/12, r=i%2?.401:.49;
      return [cos(a)*r,sin(a)*r*1.17];
    }) : [[-.412,.48],[-.263,.552],[0,.49],[.263,.552],[.412,.48],[.387,-.427],
      [.221,-.534],[0,-.478],[-.221,-.534],[-.387,-.427]];
  } else if(t.set==="naxx") {
    rim=paladin ? [[0,.605],[.262,.455],[.347,.24],[.31,-.34],[0,-.583],[-.31,-.34],[-.347,.24],[-.262,.455]]
      : [[-.206,.563],[.206,.563],[.421,.348],[.273,-.46],[.18,-.611],[-.18,-.611],[-.273,-.46],[-.421,.348]];
  } else if(t.set==="pvp") {
    rim=paladin ? [[0,.61],[.219,.432],[.433,.448],[.354,-.153],[0,-.638],[-.354,-.153],[-.433,.448],[-.219,.432]]
      : Array.from({length:20},(_,i):XY=>[.46*cos(i*PI/10),.494*sin(i*PI/10)]);
  } else {
    rim=paladin ? [[0,.618],[.219,.557],[.381,.419],[.461,.176],[.22,-.347],[0,-.482],
      [-.22,-.347],[-.461,.176],[-.381,.419],[-.219,.557]]
      : [[0,.413],[.387,.552],[.332,.184],[.408,.047],[.282,-.286],[0,-.635],
        [-.282,-.286],[-.408,.047],[-.332,.184],[-.387,.552]];
  }
  const panel=(ink:string,scale:number,z:number,depth:number)=>
    s.plate(ink,rim.map(([x,y])=>[x*scale,y*scale]),z,depth,.016);
  panel(t.plate,1,-.169,.093);
  panel(t.trim,.982,-.215,.041);
  panel(t.dark,.908,-.242,.039);
  panel(t.plate,.84,-.262,.014);
  for(const d of sides) {
    s.tube(t.cloth,[[0,0,0],[0,d*.09,0],[0,d*.171,-.144]],.035,9,2);
    s.tube(t.trim,[[d*.176,.363,-.11],[d*.229,.138,-.11],[d*.15,-.295,-.11]],.021,7,2);
    if(t.set==="molten") {
      for(let i=0;i<3;i++) {
        const y=-.309+i*.31;
        if(paladin) blade(s,t.trim,t.glow,[0,0,-.282],[d*.308,y,-.274],.064,.049*d);
        else horn(s,t,[d*.287,y,-.246],[d*.347,y+.041,-.345],[d*.427,y+.176,-.411],.066);
      }
    } else if(t.set==="naxx") {
      for(let i=0;i<4;i++) {
        const y=.171-i*.136;
        s.tube(t.trim,[[0,y,-.297],[d*.231,y+.077,-.304],[d*.287,y+.155,-.221]],
          [.019,.042,.009],8,3);
      }
      horn(s,t,[d*.119,.214,-.283],[d*.293,.331,-.301],[d*.312,.614,-.204],.072);
    } else if(t.set==="pvp") {
      if(paladin) {
        for(const [x,y] of [[.318,.379],[.307,-.059],[.154,-.289],[.08,-.398]])
          s.orb(t.trim,[d*x,y,-.269],[.022,.022,.018],undefined,8);
        for(let j=0;j<4;j++) blade(s,t.trim,t.light,[d*.025,-.111+j*.044,-.297],
          [d*(.26+j*.054),-.034+j*.149,-.296],.054,.031*d);
      } else {
        for(let i=0;i<5;i++) {
          const a=i*PI/5;
          s.orb(t.trim,[d*.394*cos(a),d*.421*sin(a),-.25],[.023,.023,.023],undefined,8);
        }
      }
    } else {
      for(let i=0;i<4;i++) blade(s,i%2?t.trim:t.plate,t.glow,[d*.025,-.26,-.279],
        [d*(.09+i*.102),.549-.017*i*i,-.277],.055,d*.041);
      blade(s,t.plate,t.light,[0,-.214,-.272],[d*.248,-.579,-.296],.076,d*.032);
    }
  }
  if(t.set==="naxx" && !paladin) skull(s,t,[0,.075,-.323],.211);
  else if(t.set==="pvp") crest(s,t,[0,.036,-.338],paladin?.197:.332,paladin?6:10);
  else {
    const y=t.set==="naxx"?.096:0;
    s.orb(t.dark,[0,y,-.313],[.209,.208,.056]);
    hoop(s,t.trim,[0,y,-.367],.181,.021);
    if(paladin) gem(s,t,[0,y,-.379],.142);
    else s.tube(t.glow,[[0,y,-.361],[0,y,-.426],[0,y,-.612]],[.138,.108,.002],8,1);
  }
}

export function plateWeapons(t: ArmorTheme, left: TransformNode, right: TransformNode, tank: boolean) {
  if(t.kind==="deathknight") {
    const s = new Sculpt(right,"rune-blade");
    greatsword(s,t);
    s.finish();
    return;
  }
  const paladin = t.kind==="paladin";
  if(tank) {
    const shield = new Sculpt(left,paladin?"sun-shield":"shield");
    aegis(shield,t,paladin);
    shield.finish().rotation.set(.03,.44,-.045);
  }
  if(paladin) {
    const hammer = new Sculpt(right,tank?"warhammer":"mace-head");
    scepter(hammer,t,tank);
    const head = hammer.finish();
    head.rotation.y = tank ? .58 : PI/2;
    if(tank) head.scaling.setAll(.725);
  } else if(tank) {
    const sword = new Sculpt(right,"sword");
    sidearm(sword,t);
    sword.finish().rotation.set(-.18,PI/2,0);
  } else {
    const axe = new Sculpt(right,"greataxe");
    polearm(axe,t);
    axe.finish();
  }
}
