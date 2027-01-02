import type { Forge, V } from "./molten-forge";
import { type Spec, both, tau, bone, aged, shadow, voidBlack, iron, silver, gold, brass, white, stitch,
  plate, prism, ring, eye, skull, boneLimb } from "./naxx-foes-kit";

// The same crooked gait supports everything from the famished corpses to the
// huge vat-grown giants. Knees, boots and exposed shins overlap at the joints.
function stride(f:Forge,skin:string,trim:string,r:number,skeletal=false) {
  for (const d of both) {
    const b=d<0?4:5, x=(.069+r)*d;
    const hip:V=[d*.119,.39,0], knee:V=[x,.226,-.063], heel:V=[x*1.12,.071,d*.043];
    if (skeletal) {
      boneLimb(f,b,hip,knee,r*.59,skin);
      boneLimb(f,b,knee,heel,r*.51,skin);
    } else {
      f.rod(b,skin,hip,knee,r*1.34,r*.96);
      f.rod(b,iron,knee,heel,r*1.01,r*.75);
      f.rod(b,trim,knee,[x,.194,-.049],r*1.14,r*1.06);
      f.gem(b,trim,[x,.21,-.064-r*.71],[r*.67,r*.69,r*.45],6,3);
    }
    f.gem(b,shadow,[heel[0],.057,heel[2]-.033],[r*1.11,.059,r+.053]);
    for (let i=-1;i<2;i++)
      f.rod(b,trim,[heel[0]+i*r*.6,.06,heel[2]-.071],[heel[0]+i*r*.64,.025,heel[2]-r-.09+i*i*.021],r*.35,.004,5);
  }
}

function ribs(f:Forge,r:number,z:number,y:number,color:string) {
  for (const d of both) for(let j=0;j<4;j++) {
    const h=y-.047*j, x=d*(r-.011*j);
    f.pipe(1,color,[[x*.63,h,z+.181],[x,h+.039,z+.103],[x*.86,h,z+.032],[x*.17,h-.025,z-.014]],
      [.023,.021,.018,.006],5);
  }
}

function ghoul(f:Forge,{variant:n,tone,glow,dark,trim}:Spec) {
  stride(f,trim,dark,.061,true);
  f.gem(1,dark,[0,.423,.034],[.16,.116,.129]);
  f.pipe(1,tone,[[0,.384,0],[0,.591,.069],[0,.736,-.052],[0,.691,-.19]],[.109,.147,.194,.083]);
  ribs(f,.155,-.139,.694,aged);
  for (const d of both) {
    const b=d<0?2:3;
    boneLimb(f,b,[.142*d,.69,-.028],[.32*d,.478,.02],.058,tone);
    boneLimb(f,b,[.32*d,.478,.02],[.348*d,.278,-.254],.05,trim);
    f.gem(b,dark,[.35*d,.262,-.265],[.087,.098,.064]);
    for(let i=-1;i<3;i++) {
      const x=d*(.336+i*.037);
      f.pipe(b,bone,[[x,.247,-.28],[x,.18,-.34],[x-d*.028,.112+Math.abs(i)*.02,-.321]],[.019,.015,0],5);
    }
    for(let j=0;j<=n;j++)
      f.gem(b,j===1?glow:tone,[d*(.184+.027*j),.761-j*.023,-.067],[.033,.048,.045],6,4);
  }
  skull(f,6,[0,.691,-.226],.129,glow,trim);
  for(let i=0;i<5;i++)
    f.rod(1,n===1?dark:bone,[0,.803-i*.041,i*.051],[0,.943-i*.044,i*.087+.026],.032-n*.005,0,5);
  if(n!==1) f.pipe(6,glow,[[0,.599,-.315],[.024,.52,-.303],[.009,.489,-.275]],[.019,.012,.001]);
}

function mushroom(f:Forge,b:number,[x,y,z]:V,r:number,stem:string,cap:string,gills:string) {
  f.rod(b,stem,[x,y-r,z],[x,y,z],r*.24,r*.129);
  f.band(b,gills,[x,y-.068*r,z],[.58*r,r*.087,r*.58],1.61,9);
  f.band(b,cap,[x,y+.197*r,z],[r,.19*r,r],.31,9);
  f.gem(b,cap,[x,y+.373*r,z],[r*.344,r*.083,r*.344],7,3);
}

function fungus(f:Forge,{tone,glow,dark,trim}:Spec) {
  const bark="#514237",cap="#68954a";
  stride(f,bark,tone,.083);
  f.gem(1,bark,[0,.413,0],[.169,.152,.135]);
  f.gem(1,dark,[0,.60,0],[.264,.204,.186]);
  f.gem(1,voidBlack,[0,.577,-.135],[.162,.166,.094]);
  f.gem(1,glow,[0,.571,-.218],[.075,.114,.032]);
  ribs(f,.204,-.214,.671,trim);
  skull(f,6,[0,.729,-.18],.114,glow,"#a4a96b");
  mushroom(f,6,[0,.851,-.06],.392,dark,cap,"!#cef24f");
  for(let j=0;j<15;j++){
    const a=tau*j/15,x=Math.cos(a),z=Math.sin(a);
    f.gem(6,j%3?trim:glow,[.278*x,.914,.278*z-.06],[.031,.02,.031],6,3);
    if(z>-.8)
      f.pipe(6,tone,[[.339*x,.85,.339*z-.06],[.369*x,.811,.369*z-.06],[.36*x,.71-.031*(j%3),.362*z]],
        [.013,.019,.001],5);
  }
  for(const d of both){
    const b=d<0?2:3;
    f.pipe(b,bark,[[d*.175,.679,.02],[d*.328,.622,.03],[d*.428,.413,-.07],[d*.414,.392,-.229]],
      [.131,.145,.081,.069],8);
    for(let i=-2;i<3;i++){
      const x=d*(.418+i*.041);
      f.pipe(b,i%2?tone:trim,[[d*.414,.424,-.202],[x,.367,-.259],[x+i*.031*d,.249,-.314],[x*.894,.168+.021*i,-.253]],
        [.034,.031,.013,0],6);
    }
    for(let i=0;i<3;i++) {
      mushroom(f,b,[d*(.287+i*.067),.814-.073*i,.038*(i%2)],.114-.015*i,trim,i%2?tone:cap,glow);
      const x=d*(.216+i*.057);
      f.pipe(d<0?11:12,tone,[[x,.657,.029],[x-.03,.452,.139],[x+.053,.287,.141],[x,.171-.036*i,.114]],
        [.021,.013,.021,.001],5);
    }
  }
}

function seam(f:Forge,b:number,p:V,q:V) {
  f.rod(b,stitch,p,q,.012,.012,5);
  for(let i=1;i<=6;i++){
    const x=p[0]+(q[0]-p[0])*i/7,y=p[1]+(q[1]-p[1])*i/7,z=p[2]+(q[2]-p[2])*i/7;
    f.rod(b,bone,[x-.014,y-.016,z],[x+.014,y+.016,z],.005,.005,4);
  }
}
function tank(f:Forge,b:number,x:number,y:number,z:number,r:number,glow:string) {
  f.band(b,glow,[x,y,z],[r,r*1.64,r]);
  for (const j of both) {
    f.band(b,iron,[x,y+j*1.51*r,z],[r*1.24,.317*r,r*1.24],.93);
    f.band(b,brass,[x,y+j*1.81*r,z],[r*.932,.135*r,r*.942]);
    f.rod(b,iron,[x+j*r,y-1.6*r,z],[x+j*r,y+1.6*r,z],r*.14,r*.14,5);
  }
}

function brute(f:Forge,{variant:n,tone,glow,dark,trim}:Spec) {
  const surgeon=n===0, plague=n===1;
  const skin=["#bd8b77","#728b73","#8894a8","#ae807b","#a9a962","#569476","#bc735d"][n];
  stride(f,skin,trim,.107);
  f.gem(1,dark,[0,.387,.01],[.251,.146,.204]);
  f.gem(1,skin,[0,.551,-.012],[.306,.274,.261],11,7);
  f.gem(1,skin,[0,.695,.058],[.348,.208,.221],11,6);
  f.band(1,shadow,[0,.395,-.016],[.249,.048,.232],1.103,12);
  for (const d of both) {
    const a:V=[d*.218,.769,-.094],m:V=[d*.157,.621,-.248],e:V=[d*.144,.413,-.229];
    f.pipe(1,dark,[a,m,e],[.044,.036,.033],6);
    f.box(1,brass,[m[0],m[1],m[2]-.029],[.042,.016,.009],[0,0,-.29*d]);
    seam(f,1,[.243*d,.505,-.172],[.136*d,.462,-.245]);
    const b=d<0?2:3, p:V=[.258*d,.674,0], q:V=[.394*d,.483,-.019],w:V=[.398*d,.364,-.211];
    f.gem(b,skin,p,[.156,.143,.152]);
    const guard = (n===2||n===3||surgeon) && d<0;
    for(let i=0;i<3;i++){
      const y=.753-.052*i,x=d*(.258+.038*i);
      f.pipe(b,guard?iron:dark,[[x*.68,y+.038,-.135],[x,y,-.172],
        [x+d*.119,y-.023,-.113],[x+d*.151,y-.081,-.033]],[.018,.034,.037,.005],5);
      f.rod(b,guard?silver:bone,[x,y,-.172],[x+d*.081,y+.081,-.176],.023,0,5);
    }
    f.rod(b,skin,p,q,.133,.091);
    f.rod(b,skin,q,w,.12,.08);
    f.rod(b,iron,[d*.398,.416,-.142],w,.116,.096);
    f.rod(b,trim,[d*.398,.426,-.128],[d*.398,.405,-.154],.122,.121);
    if ((n===2||n===3||surgeon) && d<0) {
      f.gem(b,iron,[p[0]-.023,.733,0],[.172,.132,.179]);
      for(let j=0;j<4;j++) f.rod(b,n===2?glow:silver,[-.234-j*.053,.803-j*.016,-.087],
        [-.245-j*.076,.91-j*.035,-.124],.033,0,5);
    }
    if(plague && d<0) {
      // Pressure lance. The tip is carried in front of the brass bellows.
      f.rod(b,glow,w,[-.407,.344,-.443],.078,.058,9);
      for (let i=0;i<5;i++)
        f.band(b,i===4?brass:iron,[-.405,.352,-.229-i*.057],[.109-.005*i,.016,.109-.005*i],.96,9,[1.55,0,0]);
      f.rod(b,silver,[-.405,.348,-.441],[-.405,.315,-.814],.033,.002,7);
      f.pipe(b,dark,[[-.374,.408,-.291],[-.502,.529,-.178],[-.46,.75,.097],[-.238,.773,.164]],[.026,.041,.039,.037],7);
    } else {
      f.gem(b,skin,w,[.109,.094,.1]);
      for(let i=-1;i<3;i++) f.gem(b,dark,[w[0]+.038*i,.347,-.273],[.025,.054,.042],6,3);
    }
    if(plague||n===5) {
      tank(f,1,d*.202,.806,.133,plague?.098:.073,glow);
      f.pipe(1,iron,[[d*.204,.936,.12],[d*.197,1.067,.084],[d*.104,.987,-.092],[d*.151,.744,-.184]],
        [.023,.033,.031,.021]);
    }
  }
  skull(f,1,[0,.404,-.259],.067,glow,trim);
  f.gem(6,skin,[0,.756,-.189],[.137,.142,.133]);
  if(plague){
    f.gem(6,dark,[0,.803,-.15],[.157,.159,.165]);
    f.rod(6,iron,[0,.727,-.274],[0,.706,-.395],.065,.047);
    f.rod(6,glow,[0,.706,-.395],[0,.703,-.401],.032,.032);
    for(const d of both) {
      f.gem(6,brass,[d*.061,.793,-.298],[.059,.055,.038]);
      eye(f,6,glow,[d*.061,.793,-.326],.043,d*.17);
    }
  } else {
    for(const d of both) {
      eye(f,6,glow,[d*.057,.789,-.299],d<0?.032:.023,.29*d);
      f.pipe(6,dark,[[0,.783,-.323],[d*.091,.835,-.303],[d*.152,.855,-.224]],
        [.013,.024,0],6);
      f.rod(6,bone,[d*.106,.646,-.327],[d*.137,.73,-.348],.019,0,5);
    }
    seam(f,6,[-.039,.829,-.295],[.107,.766,-.264]);
    const w=surgeon?.122:n>=4?.149:.09;
    f.gem(6,stitch,[0,.695,-.289],[w+.021,.069,.061]);
    f.gem(6,voidBlack,[0,.696,-.318],[w,.055,.04]);
    for(let i=-4;i<=4;i++) for(const d of both){
      const x=i*w*.188,y=.696+d*(.047-i*i*.001),z=-.35+.0013*i*i;
      f.rod(6,bone,[x,y,z],[x+.003,y-d*(i%2?.037:.021),z-.007],.012,0,5);
    }
    if(n===4||n===5||n===6)
      f.pipe(6,glow,[[-.044,.686,-.348],[-.032,.633,-.36],[.013,.523,-.333],[.021,.47,-.299]],[.023,.014,.026,.001]);
    if(n===6||surgeon) seam(f,1,[-.119,.602,-.234],[.111,.499,-.263]);
    if(n===2||n===3) f.band(6,iron,[0,.857,-.178],[.145,.037,.141],.79);
    if(n===2) for(const d of both) {
      f.pipe(6,trim,[[d*.086,.856,-.112],[d*.167,.906,-.109],[d*.193,1.016,-.097]],[.05,.043,0],6);
      f.rod(6,glow,[d*.053,.845,-.284],[d*.098,.884,-.258],.009,.014,5);
    }
  }
  if(surgeon||n===2||n===3){
    f.rod(14,dark,[-.404,.167,-.296],[-.396,.788,-.249],.028,.024);
    plate(f,14,iron,silver,-.269,.053,[[-.37,.78],[-.594,.823],[-.638,.691],[-.617,.648],[-.632,.54],[-.383,.519]]);
    plate(f,14,silver,bone,-.276,.019,[[-.588,.826],[-.648,.697],[-.627,.645],[-.646,.532],[-.589,.555],[-.561,.712]]);
    for(let i=0;i<3;i++) f.gem(14,brass,[-.428,.563+.088*i,-.304],[.015,.015,.013],6,3);
    if(surgeon) {
      for(let i=0;i<4;i++) ring(f,15,i%2?iron:silver,[.4,.344-.043*i,-.233],.024,.009,i%2===1,0,tau,8);
      f.pipe(15,silver,[[.4,.214,-.228],[.44,.113,-.229],[.536,.113,-.232],[.561,.191,-.241],[.524,.222,-.265]],
        [.018,.025,.023,.013,0],6);
    }
  } else {
    for(let i=0;i<7+n;i++){
      const a=i*2.39,x=Math.sin(a)*.124,z=Math.cos(a)*.211;
      f.gem(1,i%3?tone:glow,[x,.709+.096*(i%2),z],[.05,.05,.043],6,4);
    }
  }
}

function colossus(f:Forge,{variant:n,tone,glow,dark,trim}:Spec) {
  const boss=n===0,bony=n>3,skin=[silver,"#aa7263","#708c85","#87688a",trim,bone][n];
  stride(f,skin,tone,.091,bony);
  f.gem(1,dark,[0,.372,0],[.184,.114,.144]);
  f.band(1,iron,[0,.552,0],[.126,.177,.09],1.93,8);
  f.gem(1,skin,[0,.694,0],[.283,.166,.166]);
  if(bony){
    ribs(f,n===5?.195:.221,-.16,.678,skin);
    if(n===4) for(let j=0;j<4;j++) prism(f,1,glow,[0,.646-j*.053,-.164],.02,.029);
    skull(f,6,[0,.784,-.156],.128,glow,skin);
  } else {
    plate(f,1,dark,trim,-.164,.036,[[-.23,.694],[-.177,.746],[.177,.746],[.23,.694],[0,.406]]);
    ring(f,1,brass,[0,.612,-.204],.091,.017);
    ring(f,1,glow,[0,.612,-.211],.067,.007);
    prism(f,1,glow,[0,.612,-.209],.034,.058);
    for(let j=0;j<8;j++){
      const a=j*tau/8;
      f.gem(1,silver,[.091*Math.cos(a),.612+.091*Math.sin(a),-.222],[.009,.009,.009],5,3);
    }
    f.box(6,skin,[0,.803,-.113],[.092,.101,.084]);
    f.band(6,iron,[0,.746,-.126],[.117,.04,.113],1.04,7);
    for(const d of both) {
      eye(f,6,glow,[d*.045,.833,-.201],.031,d*.31);
      f.pipe(6,iron,[[d*.013,.836,-.223],[d*.083,.881,-.216],[d*.128,.914,-.071]],
        [.011,.032,0],5);
      f.pipe(6,trim,[[d*.072,.778,-.221],[d*.118,.828,-.152],[d*.15,.861,-.033]],[.009,.019,.001],6);
      f.rod(6,trim,[.076*d,.805,-.126],[.149*d,.825,-.112],.023,.036,6);
      for(let j=0;j<3;j++)
        f.box(6,silver,[d*(.011+.023*j),.743,-.231],[.006,.032,.009]);
    }
  }
  for(const d of both) {
    const b=d<0?2:3;
    const p:V=[d*.264,.69,.01],q:V=[d*.377,.469,.056],e:V=[d*.422,.313,-.156];
    boneLimb(f,b,p,q,bony?.058:.093,skin);
    boneLimb(f,b,q,e,bony?.052:.09,skin);
    f.gem(b,dark,p,[.152,.125,.139]);
    f.band(b,tone,[d*.295,.733,0],[.142,.081,.146],.6,7);
    f.band(b,trim,[d*.295,.682,0],[.147,.021,.152],.94,7);
    for(let j=0;j<3;j++){
      const x=d*(.265+j*.049);
      f.pipe(b,j===1?trim:iron,[[x,.603,-.114],[x,.718,-.139],[x+d*.059,.812-j*.011,-.051],
        [x+d*.082,.845,.074]],[.007,.03,.021,0],6);
      f.rod(b,glow,[x,.66,-.147],[x,.72,-.168],.005,.009,5);
      f.rod(b,trim,[d*(.379+j*.04),.32,-.231],[d*(.414+j*.04),.281,-.343],.022,.001,5);
    }
    f.rod(b,iron,[d*.39,.433,.041],e,.126,.097,8);
    f.rod(b,glow,[d*.398,.39,-.029],[d*.402,.371,-.055],.121,.117,8);
    f.gem(b,dark,e,[.115,.098,.104]);
    for(let i=-1;i<3;i++){
      const x=e[0]+(i-.5)*.045;
      if(bony||n===2) f.pipe(b,skin,[[x,.325,-.173],[x,.274,-.269],[x,.175,-.277],[x,.159,-.211]],[.026,.022,.013,0],5);
      else f.box(b,trim,[x,.292,-.233],[.021,.061,.033]);
    }
    if(bony) {
      for(let i=0;i<3;i++) f.rod(b,n===5?bone:glow,[d*(.23+.065*i),.755,.013],[d*(.277+.092*i),.955-.047*i,.071],.046,0,6);
    } else if(boss||d===(n===1?-1:1)) {
      const x=d*(boss?.241:.279);
      f.rod(1,glow,[x,.726,.094],[x,.989,.094],.036,.022);
      for(let i=0;i<5;i++)
        f.band(1,i%2?trim:brass,[x,.795+i*.037,.094],[.087-i*.008,.012,.087-i*.008],.96,8);
      f.gem(1,silver,[x,.993,.094],[.049,.049,.049]);
      f.pipe(1,dark,[[x,.812,.086],[x*1.26,.841,.195],[.184*d,.53,.144],[.104*d,.63,.127]],[.028,.024,.021,.023]);
    }
    if(n===1 && d<0) {
      f.rod(b,dark,[e[0],.185,-.137],[e[0],.589,-.352],.029,.03);
      f.box(b,iron,[e[0],.569,-.346],[.139,.092,.084]);
      for(const j of both) f.box(b,trim,[e[0]+j*.106,.57,-.346],[.022,.1,.09]);
    }
  }
  if(boss) {
    for(const d of both) f.pipe(1,d<0?glow:white,[
      [-.241,.989,.091],[-.12,1.019,.092],[-.061,.984+d*.018,.082],[.035,1.075,.077],
      [.063,1.023+d*.029,.083],[.149,1.056,.087],[.241,.989,.091]],[.008,.005,.009,.006,.008,.005,.009],4);
  }
}

export function mortuary(f:Forge,s:Spec) {
  if(s.form==="ghoul") return ghoul(f,s);
  if(s.form==="fungus") return fungus(f,s);
  if(s.form==="brute") return brute(f,s);
  return colossus(f,s);
}
