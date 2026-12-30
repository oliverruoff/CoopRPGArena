import type { Point, Sculpt } from "./sculpt";
import { Rig, bone, cyan, gem, gold, hoop, mirror, night, sides, sparks, swing, tau, white } from "./raid-foes-rig";
import { black, chain, constellation, crystal, frost, leaf, lens, lime, pewter, ruby, scarlet, silver, snow } from "./spire-foes-detail";

const smoke="#375367", spectral="g#41deef", bark="#49332a", moss="#5e7723", darkRed="#5c1028";

function skull(h:Sculpt, stag:boolean) {
  const c=stag?silver:bone, light=stag?frost:cyan;
  h.loft(c,[[-.529,.061,.041,0,-.339],[-.368,.118,.117,0,-.269],[-.087,.206,.177,0,-.182],
    [.017,.324,.23,0,-.093],[.229,.321,.248],[.34,.182,.171]],17,.68);
  for(const d of sides) {
    h.orb(night,[.207*d,.049,-.27],[.131,.134,.061],[0,-.46*d,.407*d],14);
    h.orb(light,[.21*d,.031,-.316],[.064,.081,.047],[0,-.46*d,.407*d],14);
    h.tube(c,mirror(d,[[0,.211,-.183],[.146,.181,-.318],[.293,.179,-.247],[.384,.267,-.064]]),
      [.046,.054,.052,.009]);
    h.tube(c,mirror(d,[[.307,.073,-.147],[.303,-.087,-.237],[.184,-.186,-.271],[.101,-.438,-.309]]),
      [.073,.052,.044,.002]);
    gem(h,night,[.05*d,-.294,-.384],.036,.138,.016*d);
    h.tube(c,mirror(d,[[.054,-.361,-.341],[.062,-.489,-.362],[.041,-.596,-.42]]),[.046,.029,.002]);
    h.tube(smoke,mirror(d,[[.091,.318,-.131],[.072,.174,-.267],[.107,.127,-.285],[.041,.033,-.316]]),
      [.008,.011,.007,.002],6,1);
    if(stag) {
      h.tube(black,mirror(d,[[.262,.036,.03],[.467,.139,.009],[.592,.272,.076]]),[.071,.098,.003]);
      continue;
    }
    // The ram's horns are continuous tapered spirals with growth rings.
    const spiral: Point[] = [[.182*d,.126,0]];
    for(let i=0;i<24;i++) {
      const a=i*.251-.163, r=.482-i*.0161;
      spiral.push([d*(.766-r*Math.cos(a)),.154+r*Math.sin(a),.037-.013*i]);
    }
    const widths=spiral.map((_,i)=>.198*(1-i/25)**.84);
    h.tube("#977456",spiral,widths,15,1);
    for(let i=1;i<23;i++){
      const a=spiral[i], b=spiral[i+1];
      h.tube(i%3 ? "#c6aa90" : bone,[a,a.map((v,k)=>v+(b[k]-v)*.337) as Point],
        [widths[i]*1.087,widths[i]*1.042],14,1);
    }
  }
}

function antler(s:Sculpt,d:number) {
  const pts=mirror(d,[[.184,.203,0],[.31,.373,.027],[.619,.473,.058],[.933,.526,.089],
    [1.124,.704,.071],[1.231,.976,.163],[1.213,1.169,.259]]);
  s.tube(silver,pts,[.119,.089,.073,.065,.054,.029,.002],12);
  s.tube(frost,pts.map(([x,y,z])=>[x,y-.026,z-.048]),[.022,.025,.023,.019,.017,.007,.001]);
  for(let i=1;i<6;i++) {
    const [x,y,z]=pts[i], f=i%2 ? 1 : -1;
    const end=y+.386+.124*Math.sin(i*2.7)**2;
    s.tube(i%2?snow:silver,[[x,y,z],[x+d*.082*f,y+.139,z-.042],
      [x+d*.109*f,y+.289,z-.076],[x+d*.059*f,end,z-.058]],[.071,.049,.024,.002]);
    if(i>1)s.tube(frost,[[x+d*.091*f,y+.147,z-.085],[x+d*.048*f,y+.293,z-.125],
      [x-d*.064*f,end-.044,z-.187]],[.019,.024,.002]);
    crystal(s,[x,y-.134,z],.024,i%2 ? .14 : .211,frost);
  }
  s.tube(silver,mirror(d,[[.872,.517,.064],[1.164,.513,.073],[1.41,.63,.151],[1.62,.89,.16]]),[.067,.056,.031,.003]);
}

export function harbinger(rig:Rig,stag:boolean) {
  const trim=stag?silver:bone, light=stag?frost:spectral;
  rig.part("body",[0,1.047,.042],b=>{
    b.tube(stag?night:smoke,[[0,-.905,.174],[0,-.529,.028],[0,.089,.052],[0,.371,.038]], [.031,.234,.419,.253],14);
    for(const d of sides) {
      if(stag) {
        for(let i=0;i<8;i++){
          const x=.054+i*.067, h=.326-i*.042;
          leaf(b,i%2 ? black:smoke,[d*x,h,-.14],[d*(x+.273),h-1.153,-.18+i*.06],.183,-.093*d,.114);
          leaf(b,i%2 ? smoke:night,[d*x,h,.173],[d*(x+.362),h-.71,.471],.134,.179*d,.095);
        }
      }else{
        for(let i=0;i<5;i++){
          const y=.254-i*.178;
          b.tube(i%2?trim:spectral,mirror(d,[[.013,y,-.398],[.221,y+.081,-.312],[.436-i*.036,y+.112,-.093],
            [.324,y+.101,.244],[.026,y+.096,.371]]),[.042,.059,.046,.039,.029]);
        }
        b.tube(spectral,mirror(d,[[0,.419,-.249],[.046,.036,-.372],[.037,-.473,-.324],[.013,-.832,-.227]]),
          [.073,.039,.041,.002]);
      }
      b.tube(trim,mirror(d,[[.018,-.024,-.363],[.191,.094,-.314],[.348,.252,-.117],[.597,.267,.013]]),
        [.029,.057,.086,.031]);
    }
    gem(b,light,[0,-.141,-.39],.061,.193);
  });
  rig.part("head",[0,1.467,-.274],h=>skull(h,stag),(p,{load,t,size})=>{
    p.rotation.set(.212-.173*load,.097*Math.sin(2.24*t),.046*Math.cos(t*1.6));
    p.scaling.setAll(size*(stag?1.061:1.108));
  });
  for(const d of sides) {
    rig.part(d+"-arm",[d*.433,1.225,-.021],s=>{
      s.tube(stag?black:smoke,mirror(d,[[0,.018,0],[.326,-.263,.113],[.432,-.542,-.063],[.337,-.81,-.391]]),
        [.188,.142,.112,.031],13);
      for(let i=0;i<5;i++) {
        const x=i*.101;
        if(stag) {
          leaf(s,i%2 ? smoke:black,[0,.162,.092],[d*(.398+x),-.275-.127*i,.104-i*.041],.151,-.15*d,.089);
          leaf(s,i%2 ? night:smoke,[0,.141,-.09],[d*(.438+x),-.134-.118*i,-.268],.127,-.19*d,.086);
          s.tube(silver,mirror(d,[[.027,.149,-.169],[.166+x*.59,.061-i*.061,-.238],
            [.412+x,-.121-.118*i,-.257]]),[.017,.024,.002]);
        }else s.tube(i%2 ? light : trim,mirror(d,[[0,.174,-.057],[.186+x*.48,.064,-.096],
          [.319+x,-.21-i*.042,-.13],[.294+x,-.581-i*.061,-.19]]),[.071,.062,.032,.002]);
      }
      for(let i=-1;i<=1;i++) s.tube(trim,mirror(d,[[.388,-.619,-.143],[.317+i*.091,-.748,-.338],
        [.196+i*.089,-.711,-.543]]),[.049,.034,.002]);
    },swing(d,1.19));
  }
  if(!stag) {
    rig.part("veil-glow",[0,.636,.03],s=>{
      for(let i=0;i<13;i++) {
        const a=i*tau/13;
        const at=(u:number,y:number,r:number):Point=>[r*Math.sin(a+u),y,r*Math.cos(a+u)];
        s.tube(i%3?smoke:light,[at(0,.66,.23),at(.57,.232,.419),at(.39,-.051,.502),
          at(-.26,-.288,.612),at(-.59,-.613,.493)],[.038,.082,.094,.051,.003],9,4);
      }
    },(p,{t,load})=>p.rotation.y=.928*t+load);
    sparks(rig,.914,.836,light,14);
    constellation(rig,cyan,.93,1.017,6);
    return;
  }
  rig.part("mourning-mantle",[0,.912,-.311],s=>{
    for(let i=-5;i<=5;i++){
      const x=i*.083;
      leaf(s,i%2 ? black:smoke,[x,.293,-.027],[x*1.71,-.882+.109*Math.sin(i),.171],.143,x*.052,.116);
      s.tube(i%3 ? pewter:frost,[[x,.287,-.061],[x*1.27,-.203,-.081],[x*1.67,-.811,.152]],
        [.009,.014,.002],6,1);
    }
    crystal(s,[0,-.139,-.161],.102,.196,frost);
  },(p,{t,load})=>p.rotation.set(-.112*Math.sin(2.1*t)-.279*load,0,.063*Math.cos(t*2.174)));
  for(const d of sides) rig.part(d+"-antler",[0,1.462,-.171],s=>antler(s,d),(p,{t,load,inferno})=>{
    p.rotation.z=d*(.024*Math.sin(2.68*t)+.132*load-.337*inferno);
    p.position.x=d*.231*inferno*rig.size;
  });
  rig.part("moon-glow",[0,2.369,-.114],m=>{
    m.orb("g#198bdb",[0,0,0],[.304,.306,.284],undefined,25);
    hoop(m,cyan,[0,0,0],.318,.013);
    for(let j=0;j<16;j++) {
      const x=.23*Math.cos(j*2.613), y=.156*Math.sin(j*3.59);
      const r=.017+.031*Math.sin(j*1.717)**2;
      m.orb(j%3 ? frost:cyan,[x,y,-Math.sqrt(.084-x*x-y*y)],[r,r,r*.742],undefined,9);
    }
  },(p,{t,load,hit,size})=>{
    p.position.y+=size*(.069*Math.cos(t*1.93)+.174*load);
    p.rotation.set(.271,0,.393*t);
    p.scaling.setAll(size*(1+.162*load+.18*hit));
  });
  constellation(rig,frost,1.128,.971,9);
  rig.reveal(3,"broken-crown",[0,1.891,.237],s=>{
    for(let i=0;i<21;i++){
      const a=i*tau/21,x=Math.sin(a),y=Math.cos(a);
      s.tube(i%2?frost:silver,[[x*.798,y*.798,0],[x*.957,y*.957,0],[x*1.25,y*1.25,-.094]],[.006,.068,.001]);
      crystal(s,[x*1.317,y*1.317,0],.047,.183,cyan,x*.101);
    }
  },(p,{t,load})=>p.rotation.set(.223,0,-.777*t-load));
}

function cage(s:Sculpt,c:string,light:string) {
  s.loft(c,[[-.537,.041,.041],[-.381,.293,.293],[-.324,.368,.368],[-.281,.362,.362]],14,.66);
  s.loft(c,[[.317,.371,.371],[.369,.391,.391],[.411,.307,.307],[.536,.113,.113],[.623,.053,.053]],14,.66);
  hoop(s,c,[0,.734,0],.129,.026);
  for(let i=0;i<6;i++) {
    const a=i*tau/6, x=.326*Math.sin(a+.471),z=.326*Math.cos(a+.471);
    s.tube(c,[[x,-.32,z],[x*.923,.012,z*.923],[x,.342,z]], [.039,.024,.046]);
    s.tube(c,[[x,-.319,z],[x*1.17,-.191,z*1.17],[x,-.114,z]],[.031,.02,.012]);
    gem(s,c,[x,.337,z],.048,.095);
  }
  s.orb(light,[0,-.129,0],[.174,.191,.174]);
  s.tube(light,[[0,-.206,0],[.071,.029,.061],[-.074,.159,-.071],[.019,.348,0]],
    [.154,.123,.082,.003],12,4);
  gem(s,white,[0,-.123,-.129],.078,.181);
}

export function ghostlight(rig:Rig) {
  rig.part("body",[0,.923,0],s=>cage(s,rig.elite?gold:pewter,frost));
  rig.part("wisp-glow",[0,.872,0],s=>{
    for(let i=0;i<5;i++){
      const a=i*tau/5;
      const at=(t:number,r:number,y:number):Point=>[r*Math.sin(a+t),y,r*Math.cos(a+t)];
      s.tube(i%2?frost:smoke,[at(0,-.14,-.739),at(.628,.369,-.559),at(1.13,.492,-.11),
        at(1.484,.528,.217),at(1.376,.455,.513)], [.004,.061,.054,.031,.002],8,3);
    }
  },(p,{t,load})=>p.rotation.y=1.311*t+load);
  sparks(rig,.762,.541,frost,8);
}

export function gallows(rig:Rig) {
  rig.part("body",[0,.791,0],b=>{
    b.tube(bark,[[0,-.731,.037],[-.08,-.326,.192],[.043,.198,.164],[0,.734,.123]], [.516,.384,.422,.351],14,3);
    for(let i=0;i<11;i++){
      const a=tau*i/11, x=Math.sin(a),z=Math.cos(a);
      b.tube(i%2?"#604535":bark,[[x*.359,.376,z*.324],[x*.487,-.292,z*.382],
        [x*.69,-.558,z*.629],[x*.961,-.749,z*.984]], [.084,.147,.101,.006]);
      b.tube(i%2 ? moss:"#89a427",[[x*.399,-.111,z*.479],[x*.61,-.374,z*.591],[x*.852,-.664,z*.879]],
        [.031,.056,.003]);
    }
  });
  rig.part("head",[0,1.35,-.179],h=>{
    h.orb(bark,[0,0,0],[.531,.562,.341]);
    h.orb(night,[0,-.243,-.242],[.267,.364,.189]);
    for(const d of sides) {
      h.orb(lime,[.216*d,.091,-.316],[.113,.047,.044],[0,0,.251*d]);
      h.tube("#805c41",mirror(d,[[.021,.147,-.32],[.144,.178,-.374],[.321,.231,-.266],[.517,.157,-.134]]),
        [.083,.087,.104,.051]);
      h.tube(bark,mirror(d,[[.38,.171,-.21],[.293,-.134,-.332],[.371,-.388,-.298],
        [.238,-.687,-.259]]), [.087,.077,.103,.009]);
      h.tube(moss,mirror(d,[[.402,.184,-.262],[.514,.061,-.23],[.477,-.297,-.28]]),[.051,.082,.001]);
      for(let i=0;i<3;i++) {
        const x=.061+.127*i;
        h.tube(i%2?bark:"#74533e",mirror(d,[[x,.292,.034],[x+.047,.574,.088],
          [x+.223,.61-.074*i,.131],[x+.26,.916-.088*i,.24],[x+.214,1.082-.102*i,.275]]),
          [.172,.117,.086,.064,.005],10,3);
        h.tube(bark,mirror(d,[[x+.209,.684-.087*i,.138],[x+.439,.728-.074*i,.103],
          [x+.543,.892-.062*i,.115]]),[.074,.041,.002]);
        h.tube(bone,mirror(d,[[.069*i,-.063,-.391],[.072*i,-.186+.027*i,-.381]]),[.036,.002]);
        h.tube("#725139",mirror(d,[[.159+i*.024,.152,-.291],[.112+i*.046,.364,-.217],
          [.212+i*.043,.462,-.159],[.234+i*.056,.731,-.044]]),[.011,.033,.026,.004]);
      }
      h.tube(bark,mirror(d,[[.284,.276,.042],[.563,.531,.119],[.907,.56,.037],[1.051,.91,.081]]),
        [.136,.098,.061,.001]);
      h.tube(moss,mirror(d,[[.46,.437,.035],[.618,.486,-.021],[.779,.41,-.106],
        [.814,.216,-.184]]),[.044,.059,.041,.002]);
    }
    gem(h,"#876642",[0,.064,-.366],.096,.228);
  },(p,{load})=>p.rotation.x=.14+.117*load);
  for(const d of sides) rig.part(d+"-arm",[d*.413,1.171,.051],a=>{
    a.tube(bark,mirror(d,[[0,.024,0],[.389,.147,.097],[.694,-.178,-.063],[.683,-.61,-.372]]),
      [.209,.239,.138,.14],13);
    for(let i=0;i<4;i++){
      const x=.524+i*.108;
      a.tube("#684437",mirror(d,[[.63,-.49,-.297],[x,-.682,-.412],[x+.034,-.969,-.577],
        [x-.118,-1.053,-.814]]),[.101,.079,.049,.002]);
      a.tube(i%2?moss:"#7f9429",mirror(d,[[.196+i*.084,.287,.047],[.243+i*.116,.219,-.129],
        [.313+i*.104,.074,-.162],[.273+i*.12,-.297,-.233]]),[.057,.091,.044,.002]);
    }
  },swing(d,1.261));
  rig.part("jaw-lantern",[0,.739,-.697],s=>{
    cage(s,"m#585735",lime);
    chain(s,[0,.817,0],[0,.995,.257],6,0);
  },(p,{t,load,size})=>{
    p.scaling.setAll(size*.635);
    p.rotation.z=.137*Math.sin(t*2.861)+.134*load;
    p.position.x=Math.sin(p.rotation.z)*.635*size;
  });
  sparks(rig,.989,.778,lime,14);
  rig.reveal(2,"green-crown",[0,1.871,.074],s=>{
    for(let i=0;i<19;i++){
      const x=.854*Math.sin(i*2.397), z=.437*Math.cos(i*2.397);
      s.tube(bark,[[x*.459,-.174,z*.232],[x*.692,.011,z*.457],[x,.117,z]], [.067,.046,.006]);
      leaf(s,i%3 ? moss:lime,[x,.084,z],[x*1.367,.33+.131*Math.sin(i),z*1.611],.118,.069,.061);
    }
  },(p,{t})=>p.rotation.z=.059*Math.sin(2.421*t));
}

export function shroud(rig: Rig, doctor:boolean) {
  const robe=doctor?black:darkRed, light=doctor?lime:ruby, edge=doctor?gold:"#bc7044";
  rig.part("body",[0,.956,.039],b=>{
    b.loft(robe,[[-.753,.476,.442],[-.377,.327,.313],[.086,.199,.17],
      [.294,.349,.221],[.413,.232,.149]],19,.79);
    for(let i=0;i<12;i++){
      const a=i*tau/12,x=Math.sin(a),z=Math.cos(a);
      b.tube(i%2 ? robe : night,[[x*.174,.093,z*.139],[x*.366,-.471,z*.377],
        [x*.547,-.71,z*.428],[x*.676,-.879+.074*Math.sin(i),z*.63]], [.063,.113,.109,.004]);
    }
    for(const d of sides){
      b.tube(edge,mirror(d,[[.048,-.784,-.491],[.137,-.419,-.348],
        [.079,-.027,-.241],[.183,.214,-.169],[.318,.302,.01]]),[.012,.029,.026,.031,.011]);
      b.tube(robe,mirror(d,[[.046,.117,-.201],[.231,.337,-.142],[.36,.497,.101]]),[.102,.154,.031]);
      chain(b,[.297*d,.229,-.174],[.053*d,-.078,-.226],9,.081);
    }
    crystal(b,[0,-.116,-.249],.084,.146,light);
  });
  rig.part("head",[0,1.574,-.052],h=>{
    if(doctor) {
      h.orb("#ede3e4",[0,.011,-.047],[.244,.284,.221]);
      h.orb(snow,[0,.09,.062],[.289,.319,.262]);
      for(const d of sides) {
        for(let i=0;i<5;i++){
          const x=.141+.036*i;
          h.tube(i%2 ? "#bdafcb":snow,mirror(d,[[.02,.36,-.067],[x,.234,-.172+.076*i],
            [x+.057,.059,-.063+.069*i],[x+.014,-.183,.016+.061*i],
            [x+.138,-.308,.094+.072*i],[x+.059,-.548,.173+.051*i]]),
            [.057,.069,.061,.084,.061,.003],11,4);
        }
        lens(h,[d*.159,.052,-.267],.119,"g#64d115");
        hoop(h,gold,[d*.159,.052,-.304],.134,.014,false,-.716,3.376);
        h.tube(gold,mirror(d,[[.046,.137,-.296],[.173,.191,-.254],[.247,.137,-.194],
          [.277,.021,-.131],[.21,-.064,-.187]]),[.009,.027,.014,.019,.004]);
        chain(h,[d*.246,.124,.021],[d*.317,-.252,.043],7,.057);
        gem(h,gold,[d*.311,-.284,.029],.032,.094);
      }
      h.tube(black,[[0,.039,-.214],[0,-.004,-.369],[0,-.099,-.576],[0,-.284,-.694]],
        [.118,.131,.078,.002],14,4);
      h.tube(gold,[[0,.147,-.252],[0,.115,-.397],[0,-.017,-.599],[0,-.279,-.692]],
        [.011,.019,.014,.002],7,4);
      for(let i=0;i<13;i++){
        const x=Math.sin(2.4*i), y=Math.cos(2.4*i), r=.091+.008*i;
        leaf(h,i%3 ? black:pewter,[-.236,.298,-.117],[-.236+x*r,.296+y*r,-.297+i*.009],.079,.047,.046);
      }
    }else{
      h.orb(darkRed,[0,.02,.081],[.447,.461,.366]);
      h.loft(night,[[-.437,.121,.09,0,-.112],[-.037,.343,.142,0,-.147],
        [.202,.238,.116,0,-.165],[.354,.044,.07,0,-.126]],16,.79);
      for(const d of sides) for(let j=0;j<2;j++){
        const x=.31+.119*j;
        h.tube(j?darkRed:scarlet,mirror(d,[[.019,.347,-.083],[.224,.29,-.109],
          [x,.013,-.089],[x+.162,-.269,.019],[x-.046,-.563,.076]]),[.107,.137,.129,.124,.012]);
        h.tube(edge,mirror(d,[[0,.386,-.208],[.197,.246,-.261],[x,-.011,-.226],[x+.132,-.228,-.127],
          [x-.083,-.498,.031]]),[.014,.016,.017,.024,.002]);
      }
      for(const d of sides) chain(h,[0,.291,-.296],[d*.309,.091,-.244],11,.154);
      chain(h,[0,.297,-.289],[0,.071,-.326],5,0);
    }
  },(p,{t,load,size})=>{
    p.rotation.set(.157+.113*load,.134*Math.sin(2.146*t),0);
    if(doctor)p.scaling.setAll(size*1.146);
  });
  if(!doctor) rig.part("soul-glow",[0,1.509,-.361],s=>{
    crystal(s,[0,0,0],.136,.247,ruby);
    gem(s,"g#ff98ba",[-.026,.006,-.113],.035,.119);
  },(p,{t,size,load})=>{
    p.position.x=size*.041*Math.sin(t*2.114);
    p.scaling.setAll(size*(1+.115*Math.sin(t*4.371)+.252*load));
  });
  for(const d of sides) rig.part(d+"-arm",[d*.312,1.218,.014],a=>{
    const wrist:Point=[d*.338,-.161,-.413];
    a.tube(robe,mirror(d,[[0,.07,0],[.181,-.219,.043],[.369,-.166,-.292]]),[.134,.115,.189],14);
    a.tube(edge,[[d*.334,-.172,-.244],[d*.356,-.159,-.283]],.197,12);
    leaf(a,robe,[d*.314,-.076,-.182],[d*.416,-.888,.084],.157,.092*d,.137);
    a.orb(black,wrist,[.123,.086,.117]);
    for(let i=-1;i<=1;i++)a.tube(doctor?black:silver,[[wrist[0]+i*.063,-.174,-.423],
      [wrist[0]+i*.081,-.106,-.529],[wrist[0]+i*.087,.007,-.57]],[.036,.022,.004]);
    if(doctor){
      a.loft("#417932",[[-.127,.074,.074,d*.341,-.447],[-.037,.116,.116,d*.341,-.447],
        [.061,.072,.072,d*.341,-.447],[.137,.053,.053,d*.341,-.447]],12);
      a.orb(lime,[.341*d,-.026,-.461],[.093,.072,.111]);
      a.tube(gold,[[d*.341,.104,-.447],[d*.341,.139,-.447]],.074);
    }else crystal(a,[d*.364,.074,-.461],.066,.113,ruby);
  },swing(d,1.21));
  sparks(rig,.814,.601,light,9);
  if(doctor) rig.reveal(2,"miasma",[0,1.022,0],s=>{
    for(let i=0;i<17;i++) {
      const r=.034+.042*Math.cos(i*1.637)**2;
      s.orb(i%3 ? lime : "g#46e96c",[.746*Math.sin(i*2.4),.546*Math.cos(i*2.717),.746*Math.cos(i*2.4)],[r,r,r],undefined,8);
    }
  },(p,{t,size})=>{p.rotation.y=t*.651;p.position.y+=size*.176*Math.sin(t*2.45);});
  else constellation(rig,ruby,.897,.879,7);
}
