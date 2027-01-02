import type { Point, Sculpt } from "./sculpt";
import { Rig, bone, brass, gem, gold, hoop, magma, mirror, night, sides,
  sparks, step, sun, tau, white } from "./raid-foes-rig";
import { amber, black, bronze, constellation, crystal, frost, leaf, lens, ochre, pewter, silver, snow } from "./spire-foes-detail";

const steelBlue="m#31505f", burnished="m#553221", azure="m#283790";

function rivets(s:Sculpt,x:number,y:number,z:number,r:number,n:number) {
  for(let i=0;i<n;i++) s.orb(ochre,[x+r*Math.sin(tau*i/n),y+r*Math.cos(tau*i/n),z],[.029,.029,.026],undefined,8);
}

export function automaton(rig: Rig, boss: boolean) {
  const c=boss ? black:ochre, rim=boss || rig.elite ? ochre:bronze;
  const y=boss?1.138:.826;
  rig.part("body",[0,y,0],b=>{
    b.orb(c,[0,0,.026],boss?[.729,.706,.624]:[.317,.387,.301],undefined,25);
    if(boss){
      for(const d of sides){
        b.tube(bronze,mirror(d,[[.237,-.571,.134],[.389,-.281,.444],[.427,.059,.522],
          [.39,.364,.396],[.284,.621,.079],[.289,.573,-.284],[.451,.274,-.427],[.608,.09,-.369],
          [.487,-.328,-.324],[.296,-.583,-.219]]),.079,11);
        b.tube(ochre,mirror(d,[[.584,.177,-.363],[.425,.398,-.376],[.091,.646,-.246]]),
          [.024,.038,.016],9);
      }
      b.loft(burnished,[[.526,.397,.389],[.699,.312,.299],[.743,.21,.206],[.893,.209,.209]],18);
      b.loft(magma,[[.746,.216,.216],[.841,.216,.216]],18);
      b.loft(brass,[[.836,.239,.239],[.876,.252,.252]],18);
      for(let i=0;i<8;i++){
        const x=.208*Math.sin(i*tau/8), z=.208*Math.cos(i*tau/8);
        b.tube(black,[[x,.71,z],[x,.843,z]],.031);
      }
      hoop(b,bronze,[0,0,.603],.321,.051);
      for(let i=0;i<7;i++){
        const v=(i-3)*.082, x=Math.sqrt(.289**2-v*v);
        b.tube(ochre,[[-x,v,.619],[x,v,.619]],.024);
      }
    }else{
      for(const d of sides){
        b.tube(black,mirror(d,[[.071,.049,.097],[.249,.493,.276],[.294,.655,.349]]),
          [.112,.069,.094],8);
        b.tube(amber,mirror(d,[[.294,.654,.349],[.331,.816,.451]]),[.062,.003],6);
      }
      for(let i=0;i<4;i++) b.tube(black,[[-.148,.088-.061*i,-.268],[.148,.088-.061*i,-.268]],.021);
      hoop(b,bronze,[0,-.183,0],.286,.052,true);
    }
  });
  rig.part("head",[0,boss?1.244:1.291,boss?-.547:-.036],h=>{
    if(boss){
      hoop(h,brass,[0,0,0],.363,.071);
      lens(h,[0,0,-.013],.27,amber,bronze);
      gem(h,night,[0,0,-.267],.046,.227);
      gem(h,sun,[-.08,.03,-.256],.023,.139);
      rivets(h,0,0,-.068,.357,12);
      for(const d of sides) h.tube(ochre,mirror(d,[[.251,0,-.033],[.513,0,.138]]),.043);
    }else{
      h.loft(c,[[-.227,.392,.327],[-.102,.367,.316],[.131,.341,.29],[.284,.229,.193],[.337,.051,.056]],16,.744);
      h.loft(brass,[[-.217,.416,.362],[-.151,.407,.335]],14,.746);
      h.tube(black,[[0,.312,0],[0,.476,0]],[.082,.002]);
      lens(h,[0,.022,-.293],.137,sun,bronze);
      rivets(h,0,.022,-.339,.202,8);
      gem(h,night,[0,.022,-.419],.029,.111);
      for(const d of sides) {
        h.tube(black,mirror(d,[[0,.081,-.409],[.237,.171,-.301],[.374,.129,-.141],
          [.467,.367,.043]]),[.04,.061,.092,.001]);
        for(let i=0;i<3;i++) h.tube(bronze,mirror(d,[[.09+i*.084,-.147,-.353],
          [.069+i*.089,-.309,-.376]]),[.041,.001],6);
      }
    }
  },(p,{load,t})=>p.rotation.set(.122+.079*load,.097*Math.sin(2.27*t),0));
  for(const d of sides){
    rig.part(d+"-leg",[d*(boss ? .328 : .162),.593,0],s=>{
      const w=boss ? .237 : .139;
      s.tube(c,[[0,.11,0],[0,-.404,-.017]],[w,w*.77]);
      s.tube(rim,[[0,-.191,0],[0,-.342,0]],[w*1.03,w*.89],12);
      s.loft(c,[[-.581,w*1.36,w*1.41,0,-.074],[-.452,w*1.36,w*1.51,0,-.074],
        [-.329,w*.846,w]],14,.49);
    },step(d,.377));
    const origin:Point=[d*(boss?.656:.294),boss?1.355:.941,.069];
    const arm=rig.part(d+"-arm",origin,s=>{
      const f=boss?1:.449;
      const at=(x:number,y:number,z:number):Point=>[d*x*f,y*f,z*f];
      s.orb(c,at(.112,-.016,0),[.323*f,.333*f,.332*f]);
      s.tube(rim,[at(.093,.104,0),at(.109,.201,0)],.317*f,16);
      s.tube(c,[at(.114,.077,0),at(.371,-.447,.046),at(.314,-.642,-.487)],
        [.183*f,.236*f,.249*f],13);
      for(let i=0;i<4;i++){
        const z=-.413+i*.107;
        s.tube(i%2 ? rim:c,[at(.326,-.601-.21*z,z),at(.347,-.593-.21*z,z+.077)],.324*f,16);
      }
      s.loft(c,[[f*-.889,f*.311,f*.233,d*.349*f,-.616*f],[f*-.722,f*.396,f*.293,d*.339*f,-.616*f],
        [f*-.441,f*.341,f*.322,d*.349*f,-.616*f],[f*-.282,f*.266,f*.231,d*.344*f,-.616*f]],16,.489);
      for(let j=0;j<4;j++) {
        const u=.082+j*.169;
        s.tube(bronze,[at(u,-.447,-.737),at(u,-.558,-.886),at(u,-.793,-.866)],
          [.088*f,.119*f,.094*f],11,1);
        s.tube(rim,[at(u,-.475,-.848),at(u,-.582,-.933)],.097*f,11);
        s.tube(black,[at(u,-.535,-.989),at(u,-.613,-1.143),at(u,-.726,-1.193)],
          [.068*f,.044*f,.001],6);
        s.tube(amber,[at(u,-.557,-1.021),at(u,-.609,-1.15)],[.024*f,.002],5);
      }
      s.tube(rim,[at(.034,-.529,-.492),at(-.079,-.622,-.653),at(.053,-.716,-.784)],
        [.141*f,.139*f,.103*f],12);
    },(p,{t,motion:m,stride,cycle})=>{
      const attack = d===m.side ? 1.128*m.wind+.481*m.strike : .196*m.wind-.294*m.strike;
      p.rotation.x=.091*Math.sin(2.33*t+d)-.297*d*stride*Math.sin(cycle)+.97*m.cast+attack;
      p.rotation.y=d*(.196+.221*m.strike-.165*m.wind);
      p.rotation.z=d*(.157*m.cast+.261*m.wind-.156*m.recoil);
    });
    if(boss) rig.reveal(2,d+"-steam",origin,s=>{
      for(let i=0;i<4;i++){
        const x=d*(.083+i*.168);
        s.tube(amber,[[x,-.441,-.786],[x,-.274,-.634],[x,.109,-.442],[x,.226,-.168]],
          [.043,.058,.032,.003]);
      }
    },p=>p.rotation.copyFrom(arm.rotation));
  }
  if(boss)sparks(rig,2.142,.296,amber,9);
}

function flight(s:Sculpt,d:number,owl:boolean) {
  const primary=owl?snow:steelBlue, trim=owl?silver:gold;
  s.tube(primary, mirror(d,[[0,0,0],[.468,.319,.113],[.963,.387,.273],[1.33,.327,.38]]),
    [.164,.268,.185,.021],14);
  for(let row=0;row<3;row++)for(let j=0;j<7;j++){
    const u=j/6, x=.094+u*.932, y=.306*Math.sin(2.67*u)-row*.053;
    const x2=x+.203+.466*u-.074*row;
    const y2=y-.754+.243*u+.236*row;
    const z=.14+.149*u-row*.113;
    const tint=owl?(row===1?"#adc5e3":snow):(row===1?"m#19374a":steelBlue);
    leaf(s,tint,[x*d,y,z],[x2*d,y2,z+.142],.14,-d*.044,.093);
    s.tube(trim,mirror(d,[[x,y,z-.029],[(x+x2)/2+.021,(y+y2)/2,z-.009],[x2,y2,z+.138]]),
      [.01,.018,.002],6,1);
  }
  s.tube(trim,mirror(d,[[0,.066,-.124],[.357,.387,-.101],[.747,.517,.077],[1.326,.372,.338]]),[.084,.063,.029,.002]);
  s.tube(trim,mirror(d,[[.091,-.019,-.133],[.261,.211,-.157],[.427,.114,-.106],
    [.389,-.009,-.092],[.291,.08,-.122]]),[.026,.028,.021,.017,.002]);
  // Overlapping coverts conceal the shoulder joint as the wings bank.
  for(let i=0;i<5;i++){
    const x=.237+.176*i, y=.421+.146*Math.sin(i*.742),z=-.196+.066*i;
    leaf(s,i%2?primary:(owl?"#bbd7e7":"m#366970"),[x*d,y,z],[d*(x+.364),y-.292,z+.094],.102,.044*d,.056);
    s.tube(trim,mirror(d,[[x,y,z],[x+.26,y-.071,z-.009],[x+.364,y-.289,z+.088]]),
      [.01,.018,.002],6,1);
  }
}

export function raptor(rig:Rig,owl:boolean) {
  const c=owl?snow:steelBlue,trim=owl?silver:gold, power=owl?frost:amber;
  rig.part("body",[0,.991,.047],b=>{
    b.orb(c,[0,.036,.03],[.447,.651,.414]);
    for(let i=0;i<14;i++){
      const a=i*tau/14,x=Math.sin(a),z=Math.cos(a);
      leaf(b,i%2?c:(owl?"#afc7db":"m#3a7979"),[x*.299,.291,z*.297],
        [x*.464,-.441-.103*Math.cos(i*3),z*.49],.144,.022,.087);
      b.tube(trim,[[x*.318,.313,z*.327],[x*.444,.098,z*.478],[x*.464,-.338,z*.49]],
        [.017,.027,.002],7);
    }
    for(const d of sides) {
      b.tube(trim,mirror(d,[[0,-.01,-.476],[.239,.112,-.439],[.479,.217,-.199]]),[.036,.051,.022]);
      b.tube(ochre,mirror(d,[[.151,-.291,-.059],[.227,-.531,-.056],[.246,-.692,-.29]]),[.089,.061,.092]);
      for(let i=-1;i<=1;i++) b.tube(black,mirror(d,[[.246,-.675,-.223],[.239+i*.079,-.673,-.391],
        [.247+i*.091,-.793,-.469]]),[.031,.055,.003]);
    }
    gem(b,trim,[0,.038,-.478],.154,.231);
    crystal(b,[0,.039,-.559],.097,.157,power);
  });
  rig.part("head",[0,1.562,-.217],h=>{
    h.orb(c,[0,0,.066],[.413,.391,.377]);
    for(const d of sides) {
      if(owl)h.orb(snow,[d*.188,-.029,-.176],[.242,.266,.17]);
      h.orb(night,[d*.179,.036,-.311],[.146,.089,.058],[0,-.248*d,.484*d]);
      h.orb(power,[d*.179,.036,-.353],[.104,.056,.046],[0,-.248*d,.484*d]);
      gem(h,night,[d*.172,.039,-.394],.018,.052);
      h.tube(c,mirror(d,[[.041,.057,-.343],[.236,.156,-.279],[.424,.209,-.074],[.523,.318,.138]]),
        [.051,.087,.052,.002],12);
      for(let i=0;i<5;i++){
        const y=.171-i*.093;
        leaf(h,i%2?c:(owl?"#c2d5ee":"m#3a7979"),[d*.231,y,-.089],[d*(.531-.038*i),y-.236,.351],
          .12,-d*.047,.119);
        h.tube(trim,mirror(d,[[.283,y,-.139],[.417-.017*i,y-.014,-.006],[.493-.026*i,y-.169,.244]]),
          [.011,.023,.002]);
      }
    }
    if(owl){
      h.tube(pewter,[[0,-.023,-.316],[0,-.106,-.371],[0,-.193,-.38]],[.079,.056,.002]);
      for(let i=-4;i<=4;i++) {
        const x=.116*i, y=.314-.046*Math.abs(i);
        h.tube(silver,[[x*.71,.237,-.109],[x,y,-.137],[x*.979+.056,y+.106,-.081]],[.041,.063,.003]);
        crystal(h,[x,y+.082,-.151],.068,i%2 ? .14 : .213,frost,x*.34);
      }
      h.tube(gold,[[-.451,.173,-.167],[-.251,.202,-.24],[0,.169,-.31],[.251,.202,-.24],[.451,.173,-.167]],.017);
      for(const d of sides) for(let j=0;j<4;j++) {
        const x=.081+j*.091;
        leaf(h,j%2?snow:"#bbd4e5",[x*d,-.061,-.269],
          [d*(x+.082),-.424+.019*j,-.184],.104,.042*d,.078);
      }
    }else{
      h.tube(gold,[[0,.031,-.233],[0,.019,-.434],[0,-.043,-.602],[0,-.222,-.646]],
        [.147,.129,.074,.002],13,3);
      h.tube(ochre,[[0,-.138,-.219],[0,-.141,-.397],[0,-.111,-.553]],[.107,.069,.003]);
      for(const d of sides) h.orb(night,[.092*d,.064,-.456],[.027,.023,.052],undefined,9);
    }
  },(p,{t,load,size})=>{
    p.rotation.set(.216+.136*load,.271*Math.sin(t*1.51),0);
    p.scaling.setAll(size*(owl?1.147:1.074));
  });
  for(const d of sides){
    const origin:Point=[d*.276,1.172,.057];
    const wing=rig.part(d+"-arm",origin,w=>flight(w,d,owl),(p,{t,load,hit,wingbeat})=>{
      const phase=t*wingbeat, f=Math.sin(phase)+.164*Math.sin(2*phase-.374);
      p.rotation.set(.073+.193*f,-d*(.264+.247*Math.cos(phase)+.229*hit),d*(.526*f+.379*load-.316*hit));
    });
    rig.reveal(2,d+"-pinions",origin,w=>{
      for(let j=0;j<7;j++){
        const u=j/6,x=.298+u*1.398,y=.306*Math.sin(2.67*u)-.754+.243*u,z=.282+.149*u;
        w.tube(power,mirror(d,[[x-.118,y+.204,z-.069],[x,y,z],[x+.138,y-.214,z+.179],
          [x+.151,y-.392,z+.317]]),[.012,.052,.039,.001]);
      }
    },p=>p.rotation.copyFrom(wing.rotation));
  }
  rig.part("tail",[0,.849,.304],s=>{
    for(let i=-3;i<=3;i++) leaf(s,i%2?c:trim,[0,0,0],[i*.147,-.488,.883-.03*i*i],.154,.028,.076);
  },(p,{t})=>p.rotation.set(.213*Math.sin(2.82*t),.291*Math.cos(t*2.174),0));
  sparks(rig,.509,.704,power,12);
}

export function ormund(rig:Rig) {
  const pearl="#5b597e";
  rig.part("body",[0,.312,0],b=>{
    b.tube(pearl,[[0,-.179,1.203],[0,-.039,.773],[0,.084,.173],[0,.144,-.483],
      [0,.329,-.751],[0,.642,-.823]], [.041,.267,.406,.351,.275,.227],21,4);
    for(let i=0;i<32;i++){
      const a=i*tau/32,x=.471*Math.sin(a),z=1.054*Math.cos(a);
      b.orb(i%2?bone:pearl,[x,-.176,z],[.139,.091,.156],[0,.137*Math.sin(a),0],9);
    }
    for(const d of sides)for(let i=0;i<10;i++){
      const a=i*.443;
      b.orb(bone,[d*(.231+i*.012),.669-i*.062,-.892+i*.048+.044*Math.sin(a*7)],
        [.041,.039,.037],undefined,8);
    }
  });
  rig.part("head",[0,1.073,-.887],h=>{
    h.orb(pearl,[0,0,0],[.312,.223,.227]);
    for(const d of sides){
      h.tube(bone,mirror(d,[[.103,.016,0],[.207,.468,-.031],[.307,.719,-.103]]), [.092,.051,.041]);
      lens(h,[d*.312,.746,-.123],.123,"#fcbd51");
      h.orb(night,[d*.312,.759,-.216],[.061,.069,.056]);
      h.tube(azure,mirror(d,[[.189,.722,-.212],[.326,.851,-.206],[.457,.926,-.039]]),
        [.024,.062,.001],6);
      h.tube(azure,mirror(d,[[.173,.074,-.134],[.271,-.078,-.227],[.194,-.317,-.213],
        [.086,-.36,-.338]]),[.079,.088,.046,.001],9);
      h.tube(gold,mirror(d,[[.23,-.063,-.291],[.193,-.302,-.266],[.113,-.339,-.319]]),
        [.024,.012,.001],6);
      for(let j=0;j<4;j++)h.tube(bone,mirror(d,[[.022+j*.047,-.02,-.209],
        [.018+j*.037,-.235+.069*(j%2),-.246]]),[.034,.001],6);
      h.tube(bone,mirror(d,[[.151,-.053,-.119],[.389,-.092,-.251],[.641,.022,-.229]]), [.039,.021,.001]);
    }
  },(p,{t,load,hit})=>p.rotation.set(.113*Math.cos(t*2.7)+.391*load-.451*hit,.147*Math.sin(t*1.73),.061*Math.cos(t*1.9)));
  rig.part("shell",[0,1.023,.139],s=>{
    s.orb(azure,[0,0,0],[.672,.816,.861],undefined,27);
    for(const d of sides) {
      const spiral: Point[]=[];
      for(let j=0;j<=53;j++){
        const a=j*.276, r=.036+.0137*j;
        const x=Math.sqrt(1-(r/.831)**2)*.676;
        spiral.push([x*d,r*Math.sin(a),r*Math.cos(a)]);
      }
      s.tube(gold,spiral,.038,9,1);
      for(let j=8;j<51;j+=4){
        const [x,y,z]=spiral[j], a=j*.276;
        const v=Math.cos(a), w=Math.sin(a);
        s.tube(ochre,[[x,y,z],[x+d*.031,y+.036*w+.049*v,z+.036*v-.049*w],
          [x+d*.047,y+.119*v,z-.119*w]],[.009,.022,.003],6,1);
      }
      s.orb(gold,[d*.676,0,0],[.052,.094,.093]);
      for(let j=0;j<5;j++) {
        const a=.46+j*.511;
        s.tube(azure,mirror(d,[[.206,.736*Math.sin(a),.729*Math.cos(a)],
          [.311,.866*Math.sin(a),.923*Math.cos(a)],[.398,1.132*Math.sin(a),1.186*Math.cos(a)]]),
          [.137,.092,.003],9);
      }
      for(let i=0;i<9;i++){
        const a=i*tau/9;
        const at=(u:number,v:number,shift:number):Point=>[d*u,.798*v*Math.sin(a+shift),.839*v*Math.cos(a+shift)];
        s.tube(ochre,[at(.432,.816,-.059),at(.293,.931,.124),at(.136,.988,.162),at(0,1.027,0)],
          [.009,.03,.021,.004]);
        s.tube(gold,[at(.341,.891,.083),at(.332,.909,.314),at(.202,.981,.407),at(.169,.978,.289),
          at(.224,.953,.255)], [.017,.023,.021,.015,.003],7);
        s.orb(gold,at(.437,.783,0),[.046,.044,.054],undefined,8);
      }
    }
    const seam:Point[]=[];
    for(let i=0;i<=31;i++)seam.push([0,.824*Math.sin(i*tau/31),.867*Math.cos(i*tau/31)]);
    s.tube(gold,seam,.034,9,1);
  },(p,{t,load,hit})=>p.rotation.set(.072*Math.sin(t*2.6)+.292*load-.316*hit, .137*Math.sin(t*.627),.063));
  rig.part("pearls",[0,.449,0],s=>{
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      s.orb(snow,[1.077*Math.sin(a),.12*Math.cos(3*a),1.109*Math.cos(a)],[.092,.09,.089],undefined,11);
      s.orb(frost,[1.077*Math.sin(a),.12*Math.cos(3*a)+.061,1.109*Math.cos(a)-.041],[.043,.044,.043],undefined,9);
    }
  },(p,{t,load})=>p.rotation.y=.841*t+load);
  constellation(rig,frost,1.137,1.12,6);
}

export function eclipse(rig:Rig) {
  rig.part("body",[0,1.107,.046],b=>{
    b.orb(black,[0,0,.113],[.476,.587,.209]);
    hoop(b,gold,[0,0,0],.728,.026);
    for(let i=0;i<24;i++){
      const a=i*tau/24;
      const at=(r:number,z:number):Point=>[r*Math.sin(a),r*Math.cos(a),z];
      b.tube(i%2 ? bronze:gold,[at(.429,.011),at(.594,.032),at(i%2 ? .692:1.034,.073)],
        [.059,.087,.001],8,1);
      if(i%2===0)b.tube(sun,[at(.546,-.052),at(.884,.013)],[.024,.002]);
    }
  });
  rig.part("head",[0,1.107,-.077],h=>{
    for(const d of sides){
      const c=d<0?snow:black;
      // Two hemispheres with a common seam along the midline of the mask.
      h.surface(c,13,16,(i,j)=>{
        const y=i/12*Math.PI,a=j/15*Math.PI;
        const r=Math.max(.001,Math.sin(y));
        return [d*Math.sin(a)*r*(.433-.101*Math.cos(y)),-.574*Math.cos(y),-d*Math.cos(a)*r*.337];
      });
      h.orb(night,[d*.182,.044,-.311],[.145,.073,.064],[0,-.343*d,.152*d]);
      h.orb("g#ffe877",[d*.182,.042,-.364],[.096,.032,.031],[0,-.343*d,.152*d]);
      h.tube(gold,mirror(d,[[.016,.299,-.301],[.085,.374,-.239],[.034,.457,-.199],[.162,.531,-.139]]),
        [.009,.024,.016,.005]);
      h.tube(d<0?pewter:gold,mirror(d,[[.089,-.081,-.317],[.172,-.127,-.303],[.179,-.209,-.276],[.276,-.267,-.177]]),
        [.007,.012,.007,.002],6,1);
    }
    h.tube(gold,[[0,-.445,-.228],[0,-.009,-.349],[0,.249,-.314],[0,.486,-.177]],.012);
    h.tube(ochre,[[0,.127,-.337],[0,-.131,-.408]],[.027,.058]);
    h.tube(night,[[-.123,-.237,-.291],[0,-.215,-.331],[.123,-.237,-.291]],[.004,.022,.004]);
    gem(h,gold,[0,.331,-.289],.034,.106);
  },(p,{t,load})=>p.rotation.set(.214+.097*load,.113*Math.cos(2.4*t),0));
  for(let i=0;i<3;i++){
    const r=.863+.149*i;
    rig.part("orbit-"+i,[0,1.119,0],b=>{
      hoop(b,gold,[0,0,0],r,i===1 ? .022:.013);
      const c:Point=[0,r,0];
      b.orb(i===1?ochre:gold,c,[.123,.123,.123]);
      hoop(b,sun,c,.133,.008);
    },(p,{t,load})=>p.rotation.set(.149+i*.136+.082*Math.cos(t+i),
      (i-1)*.721+.096*Math.sin(1.02*t),t*(i===1?-1:1)*.719+load+i*2.14));
  }
  sparks(rig,1.116,1.028,sun,15);
  constellation(rig,sun,1.257,1.12,8);
}
