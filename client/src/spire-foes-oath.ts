import type { Point, Sculpt } from "./sculpt";
import { Rig, basalt, brass, gem, gold, iron, mirror, night, sides, sparks, step, swing } from "./raid-foes-rig";
import { black, chain, crystal, leaf, pewter, ruby, scarlet, silver } from "./spire-foes-detail";

const crimson = "#711930", crimsonMail = "m#972239";

function longsword(s:Sculpt,x:number,y:number,z:number,angle:number,scale:number,glow=false){
  const at=(a:number,b:number,h=0):Point=>[x+scale*(a*Math.cos(angle)-b*Math.sin(angle)),
    y+scale*(a*Math.sin(angle)+b*Math.cos(angle)),z+h];
  const tip=1.09;
  s.tube(glow?ruby:silver,[at(0,.019),at(0,.241),at(0,.843),at(0,tip)],
    [.091*scale,.111*scale,.056*scale,.001],9,1);
  s.tube(glow?"g#ffbea1":pewter,[at(0,.069,-.101*scale),at(0,.271,-.101*scale),at(0,.934,-.023*scale)],
    [.019*scale,.022*scale,.002],7,1);
  s.tube(black,[at(0,-.394),at(0,.009)],.044*scale);
  for(const d of sides)s.tube(gold,[at(0,0),at(.162*d,-.021),at(.268*d,.062)],[.056*scale,.043*scale,.004]);
  s.orb(silver,at(0,-.396),[.063*scale,.069*scale,.063*scale]);
  s.orb(gold,at(0,0,-.037),[.071*scale,.07*scale,.069*scale]);
}

export function oathkeeper(rig: Rig, rank: "guard"|"marshal"|"vow") {
  const marshal=rank==="marshal", vow=rank==="vow", boss=rank!=="guard";
  const plate=marshal?crimsonMail:vow?black:pewter;
  const edge=marshal || rig.elite ? gold:silver;
  rig.part("body",[0,1.053,0],b=>{
    b.loft(plate,[[-.491,.374,.257],[-.194,.229,.193],[.113,.351,.259],
      [.294,.392,.237],[.381,.191,.161]],18,.656);
    b.loft(black,[[-.27,.327,.237],[-.164,.266,.212]],15,.614);
    gem(b,edge,[0,-.212,-.247],.086,.096);
    for(const d of sides) {
      b.tube(edge,mirror(d,[[0,-.174,-.234],[.169,.067,-.268],[.329,.223,-.214],[.241,.369,-.059]]),
        [.009,.033,.039,.006]);
      b.tube(edge,mirror(d,[[.068,.022,-.291],[.112,.156,-.279],[.231,.194,-.259],[.174,.096,-.281]]),
        [.017,.019,.016,.002]);
      chain(b,[d*.279,.296,-.189],[d*.039,.117,-.271],10,.081);
      if(vow)for(const i of sides)longsword(b,d*.619,i*.312,.339,d*(i>0?2.459:.727),1.261);
    }
    gem(b,vow?ruby:gold,[0,.149,-.291],.049,.088);
  });
  rig.part("head",[0,1.633,-.053],h=>{
    h.loft(plate,[[-.341,.091,.092,0,-.109],[-.169,.237,.234,0,-.048],
      [.093,.287,.257],[.247,.233,.22],[.349,.077,.081]],18,.71);
    h.plate(night,[[0,-.312],[.091,-.118],[.249,.097],[.051,.109],[0,.089],
      [-.051,.109],[-.249,.097],[-.091,-.118]],-.232,.121);
    for(const d of sides) {
      h.plate(plate,[[.032*d,-.313],[.209*d,-.163],[.247*d,.031],[.079*d,-.017]],-.246,.124);
      h.tube(edge,mirror(d,[[0,.013,-.349],[.103,.091,-.318],[.276,.109,-.158],
        [.214,.233,.077],[.053,.324,.039]]),[.029,.026,.017,.016,.004]);
      h.tube(edge,mirror(d,[[.069,-.284,-.263],[.236,-.127,-.252],[.269,.104,-.159]]),[.009,.019,.013]);
      h.tube(edge,mirror(d,[[.032,.201,-.232],[.091,.119,-.263],[.206,.174,-.166],
        [.151,.291,-.117],[.083,.271,-.194]]),[.009,.014,.017,.013,.002]);
      if(!marshal) h.tube(ruby,mirror(d,[[.043,.009,-.296],[.114,.029,-.299],[.193,.067,-.298]]),
        [.012,.029,.006]);
      if(vow){
        h.tube(iron,mirror(d,[[.193,.122,-.137],[.292,.218,-.044],[.333,.481,-.116]]),[.066,.054,.003]);
        for(let i=0;i<3;i++){
          const x=.074+i*.049;
          h.tube(night,mirror(d,[[x,-.041,-.304],[x,-.217+i*.028,-.311]]),.013);
        }
      }
    }
    h.tube(edge,[[0,-.324,-.271],[0,.046,-.359],[0,.246,-.213],[0,.411,-.021]],
      [.009,.043,.039,.002],10,1);
    if(!vow)for(let i=-1;i<=1;i++) {
      h.tube(i?crimson:scarlet,[[0,.317,0],[.052*i,.46,-.017],[.069*i,.546,.218],
        [.107*i,.394,.477],[.074*i,.157,.598],[.151*i,.011,.641]],
        [.043,.091,.093,.081,.049,.004],11,4);
    }
  },(p,{t,load,hit,size})=>{
    p.rotation.set(.193-.052*hit,.147*Math.sin(t*1.813)+.12*load,0);
    p.scaling.setAll(size*(boss?.968:.913));
  });
  rig.part("mantle",[0,1.322,.094],s=>{
    for(let i=-4;i<=4;i++) {
      const x=.098*i;
      leaf(s,vow?(i%2?black:basalt):(i%2?crimson:scarlet),[x,.017,.01],[x*1.809,-1.166+.106*Math.sin(2*i),.57],
        .196,.061,.118);
    }
    if(!vow) s.tube(crimson,[[-.362,.03,-.163],[-.261,.119,-.311],[.168,.017,-.352],[.387,.103,-.168]],
      [.129,.086,.084,.144],12);
  },(p,{t,load,stride})=>p.rotation.x=-.082+.113*Math.sin(t*2.186)-.173*stride-.237*load);
  for(const d of sides) {
    rig.part(d+"-leg",[d*.176,.657,.029],s=>{
      s.tube(black,[[0,.061,0],[d*.063,-.309,0],[d*.087,-.54,-.061]],[.157,.112,.117],12);
      s.tube(plate,[[d*.068,-.248,-.068],[d*.082,-.496,-.039]],[.151,.133],11);
      gem(s,edge,[d*.061,-.224,-.152],.112,.165);
      s.orb(plate,[d*.073,-.557,-.132],[.149,.104,.216]);
    },step(d));
    const origin:Point=[d*.359,1.26,.017];
    const arm=rig.part(d+"-arm",origin,s=>{
      s.tube(plate,mirror(d,[[0,0,0],[.227,-.3,.019],[.284,-.388,-.331]]),[.149,.112,.097],14);
      s.orb(plate,[d*.067,.043,0],[.269,.207,.273]);
      for(let j=0;j<3;j++){
        const x=.072+.064*j, y=.192-.056*j;
        s.plate(j===1?black:plate,[[d*(x-.143),y],[d*x,y+.044],[d*(x+.141),y+.077],
          [d*(x+.106),y-.081],[d*(x+.023),y-.169]],-.203,.078);
        s.tube(edge,mirror(d,[[x-.047,y-.033,-.253],[x+.024,y+.033,-.251],
          [x+.141,y+.077,-.209],[x+.219,y+.157,-.102]]),[.007,.019,.022,.001],6);
        gem(s,j===1?ruby:edge,[d*(x+.031),y-.053,-.281],.018,.034);
      }
      s.tube(edge,mirror(d,[[.254,-.031,-.117],[.126,.196,-.094],[.009,.254,.049]]),
        [.01,.038,.007]);
      s.tube(black,mirror(d,[[.247,-.364,-.166],[.263,-.386,-.282]]),[.149,.112],11);
      s.orb(plate,[d*.281,-.384,-.341],[.114,.123,.119]);
      if(vow){
        for(let i=0;i<5;i++) leaf(s,i%2?basalt:black,[d*.021,.137,0],
          [d*(.383+i*.063),.268-.138*i,.116],.131,d*.097,.098);
      }else if(d<0){
        const x=-.287;
        s.plate(plate,[[x,-.031],[x+.292,-.14],[x+.243,-.581],[x,-.913],[x-.243,-.581],[x-.292,-.14]],-.437,.139);
        for(const i of sides)s.tube(edge,[[x,-.037,-.496],[x+.264*i,-.156,-.512],
          [x+.207*i,-.574,-.515],[x,-.881,-.498]],.029,8,1);
        gem(s,edge,[x,-.421,-.517],.116,.294);
        gem(s,ruby,[x,-.41,-.601],.056,.158);
      }
    },swing(d,d>0 || vow ? 1.26 : .583));
    if(d>0 || vow) {
      // The weapon pivots inside the closed fist rather than travelling
      // rigidly with the forearm. The tip follows the wrist after impact.
      const grip = rig.part(d+"-grip",[0,.79,0],s=>{
        if(marshal) {
          s.tube(brass,[[-.18,-.746,.045],[0,0,0],[.18,.828,-.031]],[.029,.054,.043],11);
          s.tube(gold,[[.093,.52,-.023],[.163,.79,-.029]],[.081,.051],12);
          crystal(s,[.189,1.053,-.032],.122,.351,silver,.082);
        } else longsword(s,.045*d,.146,-.016,-.266*d,vow?.741:.846);
      },(p,{motion:m,t})=>{
        p.position.y=-.384;
        const cut = m.side===d ? 1.772*m.trail+.477*m.wind : .372*m.strike;
        p.rotation.set(-.303-cut-.279*m.cast,.083*Math.sin(t*2.4),d*(.203*m.wind-.113));
      });
      grip.parent=arm;
      grip.scaling.setAll(1);
      grip.position.set(.281*d,-.384,-.341);
    }
    if(boss)rig.reveal(2,d+"-oathfire",origin,s=>{
      for(let i=0;i<5;i++){
        const x=.049+.063*i;
        s.tube(ruby,mirror(d,[[x,.12,-.09],[x+.069,.329,-.039],
          [x+.066,.557-i*.049,.072],[x+.144,.632-i*.044,.21]]),[.023,.047,.029,.003]);
      }
    },p=>p.rotation.copyFrom(arm.rotation));
  }
  if(vow) sparks(rig,.823,.921,ruby,12);
}
