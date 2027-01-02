import type { Point, Sculpt } from "./sculpt";
import { Rig, bone, gem, gold, hoop, mirror, night, sides, sparks, step, tau, white } from "./raid-foes-rig";
import { constellation, jade, leaf, lilac, lime, silver, teal } from "./spire-foes-detail";

const emerald = "m#126451", shell = "m#31635d", silk = "#cf88e6", ink = "#391939", plum = "#8c226d";
const ivy = "#264635", thorn = "#596924", pink = "g#fa37a1";

export function mantis(rig: Rig, boss: boolean) {
  const trim = boss || rig.elite ? gold : silver, skin = boss ? emerald : jade;
  rig.part("body", [0,.83,0], b => {
    b.tube(shell, [[0,-.282,.876],[0,-.113,.447],[0,.09,.023],[0,.427,-.142],[0,.76,-.266]],
      [.021,.249,.193,.146,.094],15,3);
    for (let i=0;i<4;i++) {
      const z=.021+i*.189;
      b.orb(skin,[0,.019-i*.074,z],[.278-i*.031,.219-i*.022,.188],[.46,0,0],13);
      b.tube(trim,[[0,.02-i*.074,z-.038],[0,-.007-i*.074,z+.019]],.254-i*.027,13);
    }
    b.loft(skin,[[.131,.186,.166,0,-.066],[.33,.291,.222,0,-.095],[.508,.234,.157,0,-.155],[.64,.101,.114,0,-.222]]);
    for (const d of sides) {
      leaf(b,jade,[d*.091,.434,-.003],[d*.382,-.316,.782],.177,-d*.058,.083);
      if(boss) {
        b.tube(trim,mirror(d,[[.079,.191,-.178],[.171,.341,-.156],[.199,.392,.113],
          [.324,.144,.293],[.378,-.183,.613]]),[.008,.026,.031,.023,.003]);
        leaf(b,emerald,[.073*d,.36,-.015],[.531*d,-.16,.711],.113,-.043*d,.046);
      }
      b.tube(trim,mirror(d,[[.045,.154,-.224],[.142,.336,-.273],[.216,.487,-.224],
        [.151,.547,-.176],[.069,.442,-.293]]),[.007,.028,.021,.02,.002]);
      b.tube(trim,mirror(d,[[.075,.381,.137],[.302,.173,.348],[.371,-.245,.725]]),[.011,.019,.002]);
    }
    gem(b,teal,[0,.368,-.312],.048,.126);
  });
  rig.part("head", [0,1.638,-.366], h => {
    h.loft(skin,[[-.267,.034,.046,0,-.214],[-.086,.226,.183,0,-.072],
      [.12,.303,.238],[.241,.128,.145]],16,.688);
    for (const d of sides) {
      const tilt:Point=[.073,-.38*d,-.47*d];
      h.orb(trim,[d*.212,.057,-.083],[.129,.204,.172],tilt);
      h.orb(boss ? "m#8ac142" : jade,[d*.221,.065,-.104],[.117,.18,.176],tilt);
      h.tube(night,mirror(d,[[.176,-.037,-.279],[.233,.083,-.286],[.266,.181,-.253]]),[.006,.026,.004]);
      h.tube(trim,mirror(d,[[.109,.011,-.275],[.289,.163,-.233],[.379,.244,-.073]]),[.016,.036,.004]);
      h.tube(skin,mirror(d,[[.129,-.131,-.225],[.091,-.216,-.339],[.037,-.293,-.351]]),[.047,.031,.001]);
      h.tube(trim,mirror(d,[[.017,-.251,-.251],[.104,-.041,-.276],[.127,.163,-.139],[.053,.23,-.098]]),
        [.012,.017,.024,.004]);
      h.tube(trim,mirror(d,[[.083,.177,-.117],[.244,.383,-.093],[.464,.5,-.04],[.622,.472,.083]]),
        [.028,.019,.012,.002],7,4);
    }
    gem(h,trim,[0,.035,-.237],.044,.214);
  }, (p,{t,load}) => p.rotation.set(.16+.224*load,.224*Math.sin(t*2.9),.113*Math.cos(t*2.05)));
  for (const d of sides) {
    rig.part(d+"-leg", [d*.172,.792,.174], l => {
      for (const f of sides) {
        const x=d*(f>0 ? .471 : .605);
        l.tube(skin,[[0,0,.117*f],[x,.138,.361*f],[x*1.14,-.27,.451*f],[x*1.291,-.78,.612*f]],
          [.089,.082,.048,.009],10,1);
        l.orb(trim,[x,.138,.361*f],[.079,.089,.092],undefined,9);
      }
    }, step(d,.254));
    const shoulder:Point=[d*.248,1.241,-.102];
    const arm = rig.part(d+"-arm", shoulder, a => {
      a.tube(skin,mirror(d,[[0,0,0],[.294,-.117,.039],[.491,.063,-.176],[.606,.267,-.426]]),
        [.127,.119,.078,.073],13);
      a.orb(skin,[d*.104,.027,.003],[.237,.186,.227]);
      a.tube(trim,mirror(d,[[.037,-.122,-.192],[.092,.17,-.135],[.232,.119,.09],[.327,-.231,.311]]),
        [.007,.026,.031,.003]);
      a.orb(trim,[d*.604,.264,-.414],[.104,.126,.103],undefined,12);
      const blade: [number,number][] = [[.571,.289],[.729,.158],[.851,-.141],[.85,-.44],[.742,-.796],[.712,-.397],[.636,-.098],[.499,.103]];
      a.plate(boss ? bone : jade,blade.map(([x,y])=>[d*x,y]),-.437,.104);
      a.tube(trim,mirror(d,[[.524,.259,-.488],[.723,.143,-.487],[.833,-.16,-.488],
        [.831,-.412,-.481],[.741,-.789,-.462]]),[.066,.042,.034,.021,.001],9,3);
      for(let j=0;j<5;j++) {
        const y=.051-.128*j, x=.576+.047*j;
        a.tube(trim,mirror(d,[[x+.054,y,-.429],[x-.027,y-.021,-.441],[x-.104,y-.117,-.456]]),[.061,.039,.001]);
      }
    }, (p,{t,load,hit,motion:m}) => {
      const leading = d===m.side;
      p.rotation.x=.331+.146*Math.sin(2.4*t+d)+.963*load-.629*(leading?hit:m.trail);
      p.rotation.y=d*(.196+(leading?.724:.304)*hit-.316*load);
    });
    if(boss) rig.reveal(2,d+"-jade-edge", shoulder, s => {
      s.tube(teal,mirror(d,[[.607,.252,-.531],[.794,.083,-.52],[.924,-.17,-.452],
        [.892,-.45,-.462],[.741,-.912,-.456]]),[.029,.056,.054,.041,.002]);
    }, p=>p.rotation.copyFrom(arm.rotation));
  }
  if(boss) sparks(rig,.469,.824,teal,9);
}

function silkWing(s:Sculpt, d:number, large:boolean, upper:boolean) {
  const edges = upper
    ? [[.317,.278],[.756,.526],[1.184,.734],[1.598,.789],[1.421,.511],[1.384,.381],[1.216,.153],[.853,-.05],[.201,-.21]]
    : [[.494,.09],[.934,.031],[1.326,-.237],[1.33,-.461],[1.184,-.409],[1.277,-.679],[1.118,-.618],
      [1.124,-.894],[.935,-.781],[.762,-.971],[.546,-.834],[.339,-.624],[.166,-.911],[.063,-.512]];
  const shape = (f:number):[number,number][] => [[0,0],...edges.map(([x,y]):[number,number]=>[x*d*f,y*f])];
  s.plate(ink,shape(1),.101,.088);
  s.plate(large ? "#722969" : "#b153d6",shape(.965),.078,.172);
  for (let i=0;i<edges.length;i += (large || upper) ? 1 : 2) {
    const [u,v]=edges[i], x=d*u;
    for (const side of sides) {
      if(!large && side>0) continue;
      s.tube(i%2 ? silk : plum,[[0,0,.054],[x*.471,v*.576,.078+side*.104],[x*.927,v*.953,.088+side*.104]],
        [.026,.013,.002],6,1);
    }
  }
  if(!upper && large) for(const side of sides) {
    const x=d*.746, z=.072+side*.126;
    for (const [i,c] of [ink,lilac,plum,night].entries()) {
      const r=[.242,.204,.136,.105][i];
      s.orb(c,[x,-.341,z+side*i*.021],[r,r*1.21,.041],[0,0,.782*d],14);
    }
    for(let i=0;i<4;i++) gem(s,silk,[d*(.377+.172*i),-.597-.101*Math.sin(i),z],.025,.069,d*.062);
  }
}

export function dustwing(rig:Rig, queen:boolean) {
  const f=queen?1:.704;
  rig.part("body",[0,1.078,0],b=>{
    b.tube(ink,[[0,.231,0],[0,-.044,.036],[0,-.37,.144],[0,-.772,.26]], [.163,.223,.126,.006],14,3);
    for(const d of sides) for(let j=0;j<4;j++) {
      const x=.034+j*.059;
      leaf(b,j%2 ? plum : silk,[d*x,.117,-.032],[d*(x+.146),-.367+j*.049,-.129],.096,d*.05,.081);
      b.tube(ink,mirror(d,[[.141,.053-j*.066,0],[.262,.076-j*.104,-.201],
        [.187,-.193-j*.102,-.297]]),[.033,.022,.002]);
    }
  });
  rig.part("head",[0,1.292,-.129],h=>{
    h.orb(ink,[0,0,0],[.237,.205,.191]);
    for(const d of sides) {
      h.orb(night,[d*.134,.026,-.148],[.11,.141,.081],undefined,12);
      h.orb(lilac,[d*.134,.036,-.207],[.074,.089,.046],undefined,12);
      h.tube(ink,mirror(d,[[.051,.023,-.247],[.158,.089,-.249],[.237,.147,-.163],[.331,.219,.061]]),
        [.019,.042,.063,.003],7);
      h.tube(plum,mirror(d,[[.123,-.079,-.181],[.067,-.133,-.263],[.03,-.249,-.314]]),[.044,.034,.001]);
      h.tube(silk,mirror(d,[[.083,.138,.018],[.292,.404,0],[.581,.661,.07],[.792,.727,.099]]),[.026,.023,.013,.001]);
      for(let i=0;i<(queen?13:5);i++){
        const u=i/(queen?13:5), x=.163+.544*u, y=.241+.537*u-.064*u*u;
        h.tube(i%3 ? silk : lilac,mirror(d,[[x-.076,y+.192,.044],[x,y,.039],[x+.176,y-.019,.051]]),[.002,.021,.001],6,1);
      }
      for(let i=0;i<4;i++) leaf(h,i%2?silk:plum,[.023*d,-.04,-.093],[d*(.055+i*.084),-.41+.036*i,-.133],
        .091,.061*d,.068);
    }
    gem(h,queen?lilac:silk,[0,.013,-.194],.043,.139);
  },p=>p.rotation.x=.251);
  for(const d of sides) for(const upper of [true,false]) {
    rig.part(d+(upper?"-sail":"-train"),[d*.108,upper?1.193:1.074,.02],s=>silkWing(s,d,queen,upper),
      (p,{size,t,load,hit,wingbeat})=>{
        const phase=t*wingbeat+(upper?0:-.534);
        const flutter=Math.sin(phase)+.189*Math.sin(2*phase);
        p.scaling.setAll(size*f);
        p.rotation.y=-d*(.352+flutter*.579+.361*load-.274*hit);
        p.rotation.z=d*(.193*Math.cos(phase)+.197*load);
        p.rotation.x=.139*flutter-.218*hit;
      });
  }
  if(queen) {
    sparks(rig,.862,.937,lilac,17);
    constellation(rig,lilac,.947,.684,6);
  }
}

export function thistle(rig:Rig, boss:boolean) {
  const y=boss?1.214:.879;
  rig.part("body",[0,.636,.042], b=>{
    b.tube(ivy,[[0,-.599,.011],[-.084,-.316,.142],[.079,.011,.147],[0,.367,.044]], [.337,.263,.173,.276],15);
    for(let i=0;i<8;i++){
      const a=i*tau/8,x=Math.sin(a),z=Math.cos(a);
      b.tube(i%2?ivy:thorn,[[0,-.191,0],[x*.36,-.447,z*.36],[x*.584,-.501,z*.584],
        [x*.803,-.622,z*.803]], [.164,.113,.065,.002]);
    }
  });
  for(const d of sides) rig.part(d+"-arm",[0,.337,.084],s=>{
    s.tube(ivy,mirror(d,[[.165,0,.031],[.438,.151,-.087],[.736,.268,-.183],[.968,.153,-.303]]),[.094,.069,.056,.003]);
    for(let i=0;i<4;i++) {
      const x=.33+.151*i,h=.094+.032*i;
      leaf(s,i%2?ivy:thorn,[x*d,h,-.086],[d*(x+.247),h+.223,-.346],.099,-.059*d,.042);
      s.tube(bone,mirror(d,[[x,h,-.103],[x+.037,h+.162,-.171]]),[.042,.002]);
    }
  },(p,{t,load,hit})=>p.rotation.z=d*(.179*Math.cos(t*2.613+d)+.47*load-.319*hit));
  rig.part("head",[0,y,-.119],h=>{
    h.orb(ivy,[0,0,.163],[.412,.42,.338]);
    h.orb(night,[0,0,-.031],[.371,.358,.237]);
    if(boss){
      h.orb("g#ed7e10",[0,0,-.179],[.359,.223,.184]);
      for(let i=0;i<26;i++){
        const a=i*tau/26, x=Math.sin(a), v=Math.cos(a);
        h.tube(i%3 ? "g#ffbe12" : "#b14914",[[x*.079,v*.072,-.36],[x*.213,v*.131,-.344],[x*.33,v*.174,-.244]],
          [.008,.016,.003],6,1);
      }
      gem(h,night,[0,0,-.36],.059,.234);
      gem(h,white,[-.052,.064,-.399],.018,.048);
      for(const d of sides) for(const upper of sides)
        h.tube(ink,mirror(d,[[0,.226*upper,-.176],[.232,.186*upper,-.269],
          [.49,.267*upper,-.167]]),[.014,.042,.005]);
    }else{
      for(let i=0;i<18;i++) {
        const a=i*tau/18, x=Math.sin(a), v=Math.cos(a);
        h.tube(i%3?lime:bone,[[x*.339,v*.329,-.116],[x*.287,v*.272,-.264],
          [x*.237,v*(i%2 ? .139 : .216),-.313]], [.046,.031,.002]);
      }
      h.tube(plum,[[0,-.183,-.197],[.061,-.223,-.267],[.09,-.284,-.418]], [.127,.067,.002]);
      for(const d of sides) h.tube(lime,[[.156*d,-.254,-.278],[.157*d,-.523,-.281]], [.011,.023]);
    }
  },(p,{t,load})=>p.rotation.set(.159+.176*load,.17*Math.cos(t*2.38),0));
  rig.part("bracts",[0,y,-.105],s=>{
    for(let i=0;i<(boss?19:11);i++) {
      const a=i*tau/(boss?19:11),x=Math.sin(a),v=Math.cos(a);
      const r=boss ? .673+.308*Math.max(v,0):.726;
      const at=(k:number,z:number,off=0):Point=>[x*k+v*off,v*k-x*off,z];
      leaf(s,boss?(v>-.3?plum:ivy):(i%2?thorn:plum),at(.203,.047),at(r,.121,.113),
        boss ? .127 : .179,-.061,.139);
      s.tube(boss?pink:lime,[at(.39,-.066),at(.551,-.022),at(r-.036,.056,.078)],[.027,.017,.002]);
      s.tube(i%2 ? ink : ivy,[at(.283,-.072),at(.416,-.172),at(.689,-.119,-.075)], [.108,.084,.002]);
      if(boss) s.tube(v>0?plum:bone,[at(.392,-.167),at(.472,-.274),at(.542,-.341)], [.039,.045,.001]);
      if(boss && v>0) s.tube(plum,[at(.391,-.084),at(.649,-.009,.12),at(r+.045,.042,.058)], [.069,.081,.003]);
    }
  },(p,{size,t,load,hit})=>{
    p.rotation.set(.161+.157*load,.17*Math.cos(t*2.38),.104*Math.sin(t*1.63));
    p.scaling.setAll(size*(1+.051*Math.sin(t*2.9)+.123*load-.087*hit));
  });
  if(boss) {
    sparks(rig,.923,.951,pink,16);
    rig.reveal(2,"barbs",[0,.438,0],s=>{
      hoop(s,thorn,[0,0,0],.856,.028,true);
      for(let i=0;i<12;i++){
        const a=i*tau/12,x=Math.sin(a),z=Math.cos(a);
        s.tube(plum,[[x*.849,-.038,z*.849],[x*.948,.174,z*.948],[x*.972,.42,z*.972]], [.063,.087,.003]);
        s.orb(pink,[x*.993,.163,z*.993],[.061,.061,.061],undefined,8);
      }
    },(p,{t})=>p.rotation.y=.742*t);
  }
}
