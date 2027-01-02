import type { Forge, V } from "./molten-forge";
import { type Spec, both, tau, bone, aged, shadow, voidBlack, iron, silver, gold, brass, white, stitch,
  plate, prism, ring, eye, skull, boneLimb } from "./naxx-foes-kit";

type Arm = "spear" | "blade" | "sabre" | "hammer" | "axe" | "staff" | "scythe" | "knife" | "lance";

// All of the weapon profiles are drawn around the bearer's grasp, allowing
// the same vocabulary on horseback, in the barracks and in the armoury.
function arm(f:Forge,b:number,s:Spec,type:Arm,[x,y,z]:V,r:number,side:number) {
  const {dark,tone,trim,glow}=s;
  const at=(u:number,v:number,w=0):V=>[x+side*u*r,y+v*r,z+w*r];
  const face=(material:string,edge:string,pts:[number,number][],offset=0,d=.021) =>
    plate(f,b,material,edge,z+offset*r,d*r,pts.map(([u,v])=>[x+side*u*r,y+v*r]));
  const long=type==="spear"||type==="staff"||type==="scythe"||type==="lance";
  const sword=type==="blade"||type==="sabre"||type==="knife";
  const bottom=long?-.432:-.135;
  f.rod(b,shadow,at(0,bottom),at(0,sword?.127:.474),.016*r,.02*r);
  for(const h of [bottom,.085])
    f.band(b,trim,at(0,h),[.028*r,.016*r,.028*r],.86,7);
  prism(f,b,glow,at(0,bottom-.032),.019*r);
  if(sword) {
    const h=type==="knife"?.32:.553, w=type==="blade"?.059:.038, split=type==="sabre"?.12:0;
    for(const a of both){
      face(a<0?silver:trim,bone,[[0,.106],[w*a,.184],[w*a*.81+split*.39,h*.85],[split,h],[split*.27,h*.683]]);
      f.pipe(b,dark,[at(0,.134),at(.081*a,.106),at(.129*a,.173)],[.035*r,.027*r,.003*r],6);
      f.rod(b,trim,at(0,.147,-.028),at(.085*a,.109,-.022),.009*r,.009*r,5);
    }
    f.pipe(b,glow,[at(0,.154,-.02),at(.25*split,.66*h,-.021),at(.81*split,.923*h,-.009)],
      [.009*r,.006*r,.001*r],5);
    prism(f,b,glow,at(0,.129,-.034),.026*r);
  } else if(type==="spear"||type==="lance"){
    const tip=type==="lance"?.817:.617;
    face(iron,trim,[[0,.339],[.073,.416],[0,tip],[-.073,.416]]);
    prism(f,b,glow,at(0,.448,-.023),.021*r,.084*r);
    for(const a of both) f.rod(b,trim,at(0,.339),at(.09*a,.491),r*.025,0,6);
    f.tri(b,tone,at(.004,.308),at(.004,.196),at(.203,.214,.051));
    f.tri(b,trim,at(.004,.308),at(.004,.285),at(.203,.214,.051));
  } else if(type==="hammer") {
    f.box(b,iron,at(0,.392),[r*.161,r*.085,r*.072]);
    for(const a of both) {
      f.box(b,trim,at(.139*a,.392),[r*.031,r*.101,r*.086]);
      f.rod(b,brass,at(.084*a,.443),at(.112*a,.551),.035*r,0,6);
    }
    ring(f,b,trim,at(0,.392,-.072),.064*r,.012*r,false,0,tau,10);
    prism(f,b,glow,at(0,.392,-.081),.029*r,.051*r);
  } else if(type==="axe"||type==="scythe") {
    if(type==="axe"){
      for(const a of both) {
        face(iron,trim,[[0,.435],[.176*a,.561],[.212*a,.346],[.114*a,.242],[0,.333]]);
        face(silver,bone,[[.17*a,.561],[.221*a,.346],[.111*a,.231],[.173*a,.364]],-.01);
      }
    } else {
      face(dark,gold,[[-.081,.429],[.061,.554],[.233,.508],[.349,.343],[.201,.401],[0,.391]]);
      face(silver,trim,[[0,.414],[.241,.45],[.361,.324],[.197,.39],[.018,.371]],-.016);
      prism(f,b,glow,at(.214,.462,-.032),.022*r,.035*r);
    }
    skull(f,b,at(0,.391,-.039),.055*r,glow);
  } else {
    ring(f,b,trim,at(0,.469),r*.103,r*.013,false,-2.36,.74,12);
    ring(f,b,trim,at(0,.469),r*.103,r*.013,false,.965,3.8,12);
    for(const a of both) f.rod(b,tone,at(.075*a,.392),at(.13*a,.564),r*.022,0,5);
    prism(f,b,glow,at(0,.466),r*.051,r*.093);
    prism(f,b,white,at(0,.47,-.046),r*.013,r*.045);
    for(let i=0;i<3;i++) f.band(b,brass,at(0,.29+i*.034),[.031*r,.008*r,.031*r],.94,8);
  }
}

function horse(f:Forge,s:Spec) {
  const {id,dark,tone,trim,glow,variant:n}=s;
  const free=s.form==="steed",ghost=id>=16775&&id<=16778 || id===16149||id===16150;
  const coat=ghost?"#49878b":n===1?"#978983":n===2?"#643b31":shadow;
  const hide=ghost?"#83cfc6":free?bone:coat;
  f.gem(0,coat,[0,.337,.016],[.158,.157,.352],10,5);
  for(const r of both){
    f.gem(0,coat,[0,.329,.236*r],[.157,.143,.151],9,5);
    for(const a of both){
      const b=r<0?a<0?9:10:a<0?4:5;
      const x=a*.111,z=.226*r;
      const hip:V=[x,.347,z], knee:V=[x*.973,.183,z+.071*r],hoof:V=[x*1.028,.051,z-.021];
      boneLimb(f,b,hip,knee,free?.026:.039,hide);
      boneLimb(f,b,knee,hoof,.023,hide);
      f.band(b,iron,hoof,[.045,.033,.049],.71,7);
      f.band(b,ghost?glow:trim,[hoof[0],.033,hoof[2]],[.05,.011,.051],.92,7);
      if(!free) {
        f.gem(b,dark,hip,[.079,.11,.095],7,4);
        f.rod(b,tone,[x,.286,z+.016*r],knee,.06,.04,7);
        f.gem(b,trim,[x,.18,knee[2]-.035],[.034,.043,.018],6,3);
      }
    }
  }
  for(const d of both) {
    const x=d*.153;
    if(free) {
      for(let j=0;j<7;j++){
        const z=-.158+.055*j;
        f.pipe(0,hide,[[0,.463,z],[x,.395,z],[x*.86,.286,z-.041],[x*.43,.242,z-.064]],[.025,.018,.012,.003],5);
      }
    } else {
      f.quad(0,tone,[x,.443,-.209],[x,.388,.292],[x*1.24,.226,.261],[x*1.24,.162,-.161]);
      f.quad(0,trim,[x*1.24,.162,-.161],[x*1.24,.226,.261],[x*1.27,.203,.261],[x*1.27,.139,-.161]);
      for(let j=0;j<4;j++) f.gem(0,trim,[x*1.19,.313,-.157+.128*j],[.018,.021,.021],6,3);
    }
  }
  const muzzle=free?.766:.538;
  if(free&&ghost) {
    for(let i=0;i<5;i++){
      const z=.032+.067*i;
      f.pipe(8,glow,[[0,.451,z],[0,.564-.016*i,z+.062],[0,.615-.019*i,z+.165]],[.031,.02,0],6);
    }
  }
  f.pipe(7,hide,[[0,.342,-.21],[0,muzzle-.031,-.331],[0,muzzle+.076,-.39],[0,muzzle-.024,-.529]],
    [.137,.096,.081,.052],8);
  f.gem(7,hide,[0,muzzle+.066,-.404],[.095,.105,.116]);
  f.gem(7,hide,[0,muzzle-.033,-.527],[.065,.054,.07]);
  for(const d of both){
    f.pipe(7,iron,[[d*.013,muzzle+.057,-.528],[d*.089,muzzle+.107,-.453],
      [d*.116,muzzle+.151,-.344]],[.011,.027,.003],6);
    f.rod(7,bone,[d*.041,muzzle-.056,-.553],[d*.079,muzzle+.003,-.592],.014,.001,5);
    f.rod(7,hide,[d*.049,muzzle+.109,-.387],[d*.091,muzzle+.214,-.348],.034,.003,6);
    eye(f,7,glow,[d*.062,muzzle+.064,-.467],.027,d*.23);
    f.gem(7,voidBlack,[d*.031,muzzle-.021,-.573],[.014,.016,.017],6,3);
    f.pipe(7,trim,[[d*.068,muzzle-.025,-.53],[d*.103,muzzle+.063,-.417],[d*.094,muzzle+.116,-.357]],
      [.015,.011,.014],5);
    f.pipe(7,brass,[[d*.069,muzzle-.026,-.528],[d*.145,muzzle-.113,-.293],[d*.122,.555,-.088]],
      [.008,.006,.009],5);
  }
  plate(f,7,dark,trim,-.495,.029,[[-.078,muzzle+.112],[0,muzzle+.148],[.078,muzzle+.112],[0,muzzle-.005]]);
  prism(f,7,glow,[0,muzzle+.09,-.523],.022,.042);
  for(let i=0;i<5;i++){
    const p:V=[0,muzzle+.143-.039*i,-.37+.039*i];
    f.pipe(7,ghost?glow:tone,[p,[0,p[1]+.06,p[2]+.051],[0,p[1]+.063,p[2]+.123]],[.023,.024,0],5);
  }
  for(let j=-1;j<2;j++) f.pipe(8,j?hide:tone,[[0,.383,.279],[j*.037,.388,.42],[.052*j,.237,.48],[.063*j,.091,.544+j*.051]],
    [.035,.051,.034,0],6);
}

function soldier(f:Forge,s:Spec) {
  const {dark,tone,trim,glow,variant:n,boss,id}=s;
  const riding=s.form==="rider",spirit=[16775,16776,16777,16778].includes(id);
  const elite=boss||spirit, r=riding?.638:1;
  const at=(u:number,v:number,w:number):V=>[u*r,v*r+(riding?.261:0),w*r];
  const y=(v:number)=>at(0,v,0)[1];
  const style=riding?n:n%5;
  const shade=spirit?"#6eabaf":dark;
  const sword: Arm = riding ?
    (["blade","lance","hammer","sabre","axe","lance","sabre","scythe","blade"] as Arm[])[n]:
    (["blade","axe","blade","spear","blade","spear","sabre","spear","sabre","blade",
      "lance","axe","staff","blade","scythe","hammer","sabre","axe","spear","hammer"] as Arm[])[n];
  if(riding) horse(f,s);
  const knight=elite||[2,3,6,8,10,11,14,19].includes(n);
  const cloak=spirit?"#418893":tone;
  const skullFace=![16061,16063,16064,16065,16803,16124].includes(id);
  const offhand=riding?n===3||n===4:n===0||n===4||n===13||n===16;
  f.band(1,shade,at(0,.541,0),[.105*r,.159*r,.082*r],1.53,8);
  f.gem(1,iron,at(0,.632,0),[.19*r,.126*r,.127*r]);
  f.band(1,brass,at(0,.465,0),[.126*r,.028*r,.101*r],1.04,9);
  plate(f,1,tone,trim,-.129*r,.019*r,[[-.144*r,y(.695)],[0,y(.671)],[.144*r,y(.695)],[.118*r,y(.544)],[0,y(.495)],[-.118*r,y(.544)]]);
  prism(f,1,glow,at(0,.613,-.152),.026*r,.061*r);
  if(elite) ring(f,1,trim,at(0,.603,-.151),.067*r,.007*r,false,0,tau,12);
  for(const d of both){
    const b=d<0?2:3,l=riding?1:d<0?4:5;
    const knee=at(d*(riding?.314:.135),riding?.342:.228,-.071),foot=at(d*(riding?.351:.149),riding?.138:.079,.015);
    f.rod(l,shade,at(d*.086,.405,0),knee,.074*r,.061*r);
    if (!riding) {
      for(let j=0;j<3;j++){
        const x=d*(.101+.009*j), h=.439-.043*j;
        plate(f,l,j===1?iron:shade,trim,-.106-.012*j,.019,[[x-d*.064,h],
          [x+d*.064,h+.021],[x+d*.088,h-.054],[x,h-.088],[x-d*.062,h-.062]]);
      }
      f.pipe(l,trim,[[d*.134,.267,-.123],[d*.144,.174,-.103],[d*.149,.073,-.143]],
        [.013,.028,.002],5);
    }
    for(let j=0;j<2;j++) {
      const h=.675-.058*j;
      f.pipe(1,j?iron:trim,[at(0,h-.052,-.15),at(d*.092,h,-.153),at(d*.156,h+.03,-.112)],
        [.003,.011*r,.005*r],5);
    }
    f.pipe(6,shade,[at(.004*d,.834,-.152),at(.078*d,.873,-.138),at(.126*d,.889,-.037)],
      [.009*r,.022*r,.003*r],6);
    f.pipe(6,trim,[at(.076*d,.814,-.119),at(.126*d,.854,-.067),at(.153*d,.927,.043)],
      [.005*r,.019*r,.001*r],6);
    f.rod(l,iron,knee,foot,.067*r,.048*r);
    f.gem(l,trim,[knee[0],knee[1],knee[2]-.047*r],[.059*r,.065*r,.035*r],6,3);
    f.gem(l,shade,[foot[0],foot[1]-.02*r,foot[2]-.035*r],[.072*r,.061*r,.119*r]);
    for(let j=0;j<2;j++) f.band(l,tone,[foot[0],foot[1]+.067*r+j*.032*r,foot[2]-.029*r],[.057*r,.01*r,.065*r],1.09,7);
    if(knight){
      f.quad(1,cloak,at(.136*d,.721,.052),at(.217*d,.643,.088),at(.292*d,.184,.324),at(0,.14,.337));
      f.tri(1,shade,at(.136*d,.721,.052),at(0,.14,.337),at(0,.713,.065));
      f.rod(1,trim,at(.217*d,.643,.088),at(.292*d,.184,.324),.01*r,.006*r,5);
    }
    const shoulder=at(.198*d,.68,.007),elbow=at(d*(riding?.374:.267),.491,-.024);
    const hand=at(d*(riding?.462:.309),.496,-.204);
    f.rod(b,shade,shoulder,elbow,.084*r,.059*r);
    f.rod(b,iron,elbow,hand,.079*r,.05*r);
    f.rod(b,trim,at(d*(riding?.424:.3),.492,-.128),hand,.062*r,.053*r);
    f.gem(b,shade,hand,[.064*r,.062*r,.065*r],7,4);
    const width=elite?.143:knight?.119:.084;
    f.gem(b,tone,shoulder,[width*r,width*r*.87,width*r]);
    f.band(b,trim,at(.201*d,.665,0),[width*1.07*r,.019*r,width*1.07*r],.93,8);
    // A peaked pauldron over the socket, trimmed in two layers.
    for(let i=0;i<2;i++){
      const x=.198+i*.021, h=.705-.057*i;
      const rim=width*(1.027-.159*i);
      plate(f,b,i?shade:tone,trim,(-rim+.004)*r,.017*r,
        [[d*(x-rim*.87)*r,y(h)],[d*x*r,y(h+.051)],[d*(x+rim*1.14)*r,y(h+.022)],
         [d*(x+rim*.98)*r,y(h-.062)],[d*(x+.021)*r,y(h-.091)]]);
      f.rod(b,trim,at(d*(x+rim),h+.022,.019),at(d*(x+rim*1.55),h+.091,.105),.031*r,0,5);
    }
    for(let j=0;j<3;j++) {
      const dx=hand[0]+d*(.023*j-.019)*r;
      f.rod(b,trim,[dx,hand[1]+.026*r,hand[2]-.051*r],[dx,hand[1]-.031*r,hand[2]-.054*r],.013*r,.009*r,5);
    }
    if(knight){
      for(let j=0;j<(elite?3:n%3+1);j++){
        const u=.135+j*.061;
        f.rod(b,style===2?glow:trim,at(u*d,.731,-.01),at((u+.026*j)*d,.817+.031*j,.031),.038*r,0,6);
      }
      prism(f,b,glow,at(.219*d,.711,-width*.958),.019*r,.036*r);
    }
    if(d<0||offhand) arm(f,d<0?14:15,s,d<0?sword:elite?"blade":"knife",hand,r*(riding?1.184:1),d);
    else {
      const x=hand[0],h=hand[1],z=hand[2]-.059*r,w=r*(knight?.147:.118);
      const points:[number,number][]=[];
      const count=style===0?10:style===2?6:5;
      for(let j=0;j<count;j++){
        const theta=(j/count)*tau;
        points.push([x+w*Math.sin(theta),h-w*1.33*Math.cos(theta)]);
      }
      plate(f,b,shade,trim,z,.049*r,points);
      if(elite||n===19) skull(f,b,[x,h,z-.051*r],.073*r,glow,trim);
      else {
        ring(f,b,tone,[x,h,z-.03*r],w*.68,.011*r,false,0,tau,10);
        prism(f,b,glow,[x,h,z-.053*r],.034*r,.092*r);
      }
    }
  }
  if(skullFace)skull(f,6,at(0,.812,-.035),.099*r,glow,spirit?silver:bone);
  else {
    f.gem(6,"#b58872",at(0,.819,-.029),[.094*r,.118*r,.099*r]);
    for(const d of both)eye(f,6,glow,at(d*.042,.833,-.113),.023*r,d*.21);
    f.rod(6,stitch,at(-.034,.772,-.109),at(.034,.771,-.11),.006*r,.006*r,5);
  }
  if(riding&&style===3){
    for(const d of both) f.pipe(6,shadow,[at(.058*d,.901,-.028),at(.114*d,.816,.012),at(.141*d,.742,.106),at(.177*d,.622,.271)],
      [.058*r,.063*r,.042*r,0],7);
  } else if(riding&&style===2) {
    for(let i=-2;i<3;i++) f.pipe(6,"#b35226",[at(i*.036,.79,-.092),at(i*.031,.707,-.138),at(i*.027,.647+.017*Math.abs(i),-.124)],
      [.032*r,.031*r,0],5);
  } else if(knight && style!==1) {
    plate(f,6,iron,trim,-.118*r,.026*r,[[-.082*r,y(.813)],[.082*r,y(.813)],[.067*r,y(.749)],[0,y(.703)],[-.067*r,y(.749)]]);
    for(const a of both) for(let j=0;j<3;j++)
      f.box(6,voidBlack,at(a*(.014+.019*j),.771,-.141+.006*j),[.005*r,.023*r,.006*r]);
  }
  f.band(6,shade,at(0,.896,-.026),[.113*r,.046*r,.111*r],.734,8);
  f.band(6,trim,at(0,.865,-.023),[.115*r,.014*r,.116*r],.979,9);
  if(elite||n===10) {
    const crest=style===0;
    if(crest) f.pipe(6,riding?tone:"#4cc1e0",[at(0,.909,-.097),at(0,1.016,-.016),at(0,1.025,.124),at(0,.939,.227),at(0,.881,.249)],
      [.025*r,.045*r,.051*r,.027*r,0],7);
    for(const d of both){
      const count=style===1?4:style===3?3:2;
      for(let j=0;j<count;j++)
        f.rod(6,trim,at(.09*d,.861+.022*j,-.021),at(d*(.213-.018*j),.913+j*.049,.062),.026*r,0,5);
    }
    prism(f,6,glow,at(0,.889,-.134),.024*r,.051*r);
    if(spirit) ring(f,13,glow,at(0,.863,.113),.233*r,.008*r);
  } else {
    const points=1+n%4;
    for(let i=0;i<points;i++){
      const dx=(i-(points-1)/2)*.04;
      f.rod(6,tone,at(dx,.891,.012),at(dx*1.96,.979+.01*(n%3),.079),r*.022,0,5);
    }
  }
}

function collar(f:Forge,s:Spec,w:number,y:number,n:number) {
  const {dark,tone,trim,glow}=s;
  for(let i=0;i<n;i++){
    const a=-(Math.PI*.78)+i/(n-1)*Math.PI*1.56;
    const dx=Math.sin(a),dz=Math.cos(a);
    const start:V=[dx*.077,y,dz*.063], tip:V=[dx*w,y+.195+.09*dz+.046*(i%2),dz*w*.79];
    f.pipe(1,i%2?dark:tone,[start,[dx*w*.705,y+.116,dz*w*.58],tip],[.047,.06,.003],6);
    f.rod(1,trim,[dx*w*.64,y+.11,dz*w*.514],tip,.021,.002,5);
    prism(f,1,glow,[dx*w*.85,y*.159+tip[1]*.837,dz*w*.659],.012,.022);
  }
}

function mantle(f:Forge,s:Spec,w:number,hover:boolean) {
  const {tone,trim,dark,glow,form}=s;
  const bottom=hover?.203:.037,r=w*.72, t=hover?.134:.117;
  f.band(1,tone,[0,(bottom+.493)/2,0],[w,(.493-bottom)/2,r],t/w,12);
  for(let i=0;i<12;i++){
    const a=i/12*tau,x=Math.cos(a),z=Math.sin(a);
    const y=hover?.07+.057*Math.cos(i*4.4):.019+.013*(i%2);
    const tip:V=[x*w*1.073+.04*Number(hover),y,z*r*1.148];
    const p:V=[x*t,.456,z*t*.82];
    const q:V=[x*w,bottom,z*r];
    f.pipe(1,i%3?dark:trim,[p,q,tip],[.019,.044,.001],5);
    if(hover){
      const a2=a+tau/12;
      f.tri(1,i%2?tone:dark,q,[w*Math.cos(a2),bottom,r*Math.sin(a2)],tip);
    }
    if(i%2===1){
      f.pipe(1,i%3===0?glow:trim,[[x*(t+.012),.409,z*(t+.008)*.738],
        [x*(w+.04),bottom+.03,z*(r+.048)],tip],[.006,.008,.001],4);
    }
  }
  f.band(1,dark,[0,.562,0],[t*.81,.13,.083],1.61,10);
  f.gem(1,tone,[0,.653,-.018],[.178,.113,.113]);
  f.band(1,trim,[0,.484,0],[t*1.115,.027,t*.899],1.021,12);
  f.band(1,dark,[0,.484,0],[t*1.147,.015,t*.933],1.017,12);
  plate(f,1,dark,trim,-r*.91,.026,[[-.072,.452],[.072,.452],[.05,bottom+.047],[0,bottom],[-.05,bottom+.047]]);
  f.quad(1,dark,[-.072,.452,-r*.91],[.072,.452,-r*.91],[.072,.511,-t*.77],[-.072,.511,-t*.77]);
  prism(f,1,glow,[0,.414,-r*.976],.023,.053);
  for(const d of both) {
    f.pipe(1,trim,[[.139*d,.704,-.069],[.087*d,.614,-.119],[0,.538,-.129]],[.018,.011,.008],5);
    if(form==="lich"||s.boss) {
      f.quad(1,dark,[0,.695,.05],[d*.199,.7,.038],[d*w*1.68,.105,.23],[0,.139,.241]);
      f.rod(1,trim,[d*.199,.689,.046],[d*w*1.68,.105,.23],.017,.006,5);
    }
  }
  prism(f,1,glow,[0,.545,-.128],.025,.043);
}

function spell(f:Forge,b:number,s:Spec,p:V,r:number,lich:boolean) {
  const {glow,tone,trim}=s;
  const at=(u:number,v:number,z:number):V=>[p[0]+u*r,p[1]+v*r,p[2]+z*r];
  f.gem(b,glow,at(0,0,0),[r*.643,r*.676,r*.612],8,5);
  f.gem(b,white,at(-.141,.186,-.443),[r*.246,r*.196,r*.202],6,4);
  ring(f,b,trim,p,r,r*.084,true,0,tau,13);
  for(let j=0;j<6;j++){
    const a=j*tau/6;
    const x=Math.cos(a),z=Math.sin(a);
    const d=j%2===0;
    f.pipe(b,lich?glow:tone,[at(.603*x,-.39,.603*z),at(x,.13,z),
      at(x*.66,d?1.612:1.04,z*.66)],[r*.083,r*.174,0],5);
  }
}

function lich(f:Forge,s:Spec) {
  const {dark,tone,trim,glow}=s;
  mantle(f,s,.239,true);
  collar(f,s,.361,.626,14);
  skull(f,6,[0,.79,-.077],.114,glow,"#bedbe3");
  f.band(6,dark,[0,.881,-.075],[.135,.045,.109],.884,9);
  f.band(6,gold,[0,.852,-.075],[.131,.013,.112],.971,10);
  for(let j=-3;j<=3;j++){
    const x=j*.039,a=Math.abs(j);
    const top:V=[x*1.37,1.116-.051*(a%2)-.024*a,-.135+.034*a];
    f.pipe(6,gold,[[x,.863,-.145+.024*a],[x*1.21,.932,-.126+.018*a],top],[.026,.028,.001],5);
    prism(f,6,a%2?trim:glow,[x*1.25,top[1]-.078,top[2]-.033],.014,.042);
  }
  prism(f,6,glow,[0,.898,-.193],.033,.071);
  ring(f,13,gold,[0,.753,.232],.298,.009,false,-.25,3.39,24);
  ring(f,13,glow,[0,.753,.232],.311,.003,false,-.25,3.39,24);
  for(let i=0;i<11;i++){
    const a=i/10*Math.PI;
    prism(f,13,glow,[.299*Math.cos(a),.743+.299*Math.sin(a),.23],.014,.041);
  }
  for(const d of both) {
    const b=d<0?2:3;
    for(let i=0;i<4;i++){
      const y=.676-i*.041;
      f.pipe(1,bone,[[.14*d,y,.017],[.135*d,y,-.101],[.039*d,y-.025,-.139]],[.021,.013,.005],5);
      const x=d*(.304+.059*i);
      const h=.689+.107*Math.sin(i*1.69);
      prism(f,d<0?9:10,tone,[x,h,.214],.047,.217-i*.013);
      prism(f,d<0?9:10,glow,[x,h,.176],.018,.119-i*.017);
    }
    boneLimb(f,b,[.165*d,.684,-.012],[.269*d,.488,-.056],.041);
    f.gem(b,dark,[.207*d,.654,-.012],[.127,.074,.133]);
    f.band(b,gold,[.212*d,.657,-.012],[.121,.019,.124],.98,8);
    skull(f,b,[.221*d,.713,-.093],.071,glow,trim);
    const elbow:V=[.269*d,.488,-.056], palm:V=[.385*d,.549,-.221];
    f.rod(b,iron,elbow,palm,.083,.045);
    f.rod(b,gold,[.338*d,.519,-.151],[.353*d,.529,-.171],.067,.063);
    f.gem(b,bone,palm,[.078,.034,.064]);
    for(let j=-2;j<3;j++){
      const x=palm[0]+j*.035;
      f.pipe(b,bone,[palm,[x,.547,-.292],[x+.009*j,.609,-.324],[x,.637,-.299]],[.021,.015,.013,.002],5);
    }
    spell(f,b,s,[palm[0],.695,-.255],.091,true);
    for(let i=0;i<11;i++) {
      const t=i/10;
      ring(f,1,i%2?brass:gold,[d*(.118+.137*t),.491-.211*t-.079*Math.sin(t*Math.PI),-.144+.125*t],
        .022,.005,i%2===0,0,tau,7);
    }
    prism(f,1,glow,[d*.25,.207,-.036],.027,.073);
  }
}

function caster(f:Forge,s:Spec) {
  const {id,variant:n,boss,glow,trim,dark,tone}=s;
  const widow=id===15953, plague=id===15954, dance=id===15936, harvest=id===16060;
  const surgeon=id===16020||id===16022;
  const skin=widow?"#dfb8ad":dance?"#8f9b5b":surgeon?"#a59d84":silver;
  mantle(f,s,widow?.282:boss?.247:.199,false);
  if(widow){
    collar(f,s,.308,.611,11);
    f.gem(6,skin,[0,.812,-.063],[.09,.124,.091]);
    f.gem(6,"#291128",[0,.865,.006],[.132,.146,.114]);
    f.band(6,gold,[0,.892,-.034],[.117,.013,.114],.96,9);
    for(let i=-2;i<3;i++) {
      const x=.044*i;
      f.rod(6,gold,[x,.902,-.135+.016*Math.abs(i)],
        [1.32*x,1.051-.043*Math.abs(i),-.045],.025,0,6);
    }
    prism(f,6,glow,[0,.905,-.146],.025,.061);
    for(const d of both) {
      f.pipe(6,"#291128",[[d*.022,.929,-.057],[d*.101,.876,-.043],[d*.09,.736,-.025],[d*.151,.612,.107]],
        [.041,.052,.045,.004]);
      f.rod(6,bone,[d*.022,.769,-.142],[d*.023,.731,-.135],.009,0,5);
      eye(f,6,glow,[d*.041,.829,-.138],.021,.271*d);
      prism(f,6,gold,[d*.104,.772,-.091],.011,.036);
      for(let j=0;j<3;j++){
        const x=d*(.327+.086*j);
        f.pipe(d<0?9:10,dark,[[d*.104,.553,.063],[x*.806,.686-.041*j,.187],
          [x,.924-.118*j,.169],[x*1.183,.791-.147*j,.096]],[.024,.028,.015,.001],5);
        f.gem(d<0?9:10,glow,[x,.924-.118*j,.169],[.017,.016,.018],6,3);
      }
    }
    f.gem(6,stitch,[0,.766,-.146],[.031,.009,.01],7,3);
  } else if(surgeon) {
    f.gem(6,skin,[0,.813,-.063],[.106,.12,.099]);
    for(let i=-3;i<4;i++){
      const x=i*.032;
      f.rod(6,bone,[x,.885,-.038],[x*1.76,.964+.05*Math.cos(i),.01],.041,.001,5);
    }
    f.box(6,dark,[0,.77,-.134],[.073,.046,.039]);
    for(const d of both){
      f.gem(6,iron,[d*.055,.849,-.156],[.054,.049,.034]);
      f.gem(6,glow,[d*.055,.849,-.183],[.037,.034,.019],7,4);
    }
    plate(f,1,bone,aged,-.141,.028,[[-.099,.631],[.099,.631],[.137,.128],[-.137,.128]]);
    for(let j=0;j<6;j++){
      const x=.074*Math.cos(j*2.39);
      f.gem(1,stitch,[x,.25+.028*j,-.162],[.015,.026,.008],6,3);
    }
  } else {
    if(harvest||plague) collar(f,s,harvest?.278:.222,.578,8);
    f.pipe(6,dark,[[0,.735,.001],[0,.83,-.04],[0,.927,0],[.025,.966,.083],[.028,.938,.181]],
      [.127,.146,.119,.067,.002],9);
    f.gem(6,voidBlack,[0,.808,-.115],[.109,.117,.086]);
    for(const d of both){
      f.pipe(6,tone,[[0,.903,-.143],[d*.098,.881,-.121],[d*.134,.739,-.079],[d*.191,.661,-.063]],
        [.032,.041,.045,.01],6);
      if(!harvest){
        eye(f,6,glow,[d*.044,.827,-.186],.024,d*.446);
        f.pipe(6,trim,[[0,.892,-.173],[d*.091,.867,-.149],[d*.144,.742,-.093],[d*.182,.662,-.076]],
          [.007,.011,.008,0],5);
        for(let i=0;i<3;i++){
          const x=d*(.012+.023*i);
          f.rod(6,iron,[x,.793,-.204],[x*1.27,.688+.022*i,-.168],.013,.002,5);
        }
      }
    }
    if(harvest){
      skull(f,6,[0,.808,-.144],.091,glow);
      ring(f,13,glow,[0,.77,.165],.289,.007);
      for(let i=0;i<8;i++){
        const a=tau*i/8;
        prism(f,13,trim,[.289*Math.cos(a),.77+.289*Math.sin(a),.165],.027,.057);
      }
    } else if(dance){
      f.pipe(6,brass,[[0,.809,-.168],[0,.772,-.218],[0,.742,-.318],[0,.733,-.335]],
        [.054,.044,.025,0],6);
      f.band(6,dark,[0,.904,-.059],[.209,.013,.187],.93);
      f.band(6,tone,[0,.956,-.019],[.133,.054,.127],.71);
      f.band(6,gold,[0,.937,-.019],[.123,.013,.119],.98);
    } else if(plague) {
      for(let j=-1;j<2;j++) {
        const x=.061*j;
        prism(f,6,trim,[x,.916,-.138],.022,.109-.04*Math.abs(j));
      }
      f.gem(6,dark,[0,.769,-.159],[.082,.041,.047]);
      f.band(6,brass,[0,.778,-.163],[.079,.01,.049],.97,8);
    } else {
      prism(f,6,trim,[0,.92,-.148],.015,.025+.003*n);
    }
  }
  for(const d of both){
    const b=d<0?2:3;
    const p:V=[.161*d,.67,.006], q:V=[d*(dance?.34:.24),.476,.028], hand:V=[d*(dance?.406:.287),.483,-.214];
    f.rod(b,dark,p,q,.073,.052);
    f.rod(b,tone,q,hand,.055,.085);
    f.rod(b,trim,[d*(dance?.398:.281),.482,-.158],[d*(dance?.4:.283),.481,-.183],.085,.087);
    f.gem(b,skin,hand,[.054,.057,.061]);
    f.gem(b,dark,p,[.092,.087,.104]);
    if(plague||harvest) skull(f,b,[d*.193,.703,-.078],.065,glow,trim);
    if(widow) arm(f,b,s,"knife",hand,1.144,d);
    else if(d<0) {
      if(dance){
        f.rod(b,gold,[hand[0],.666,-.207],[hand[0],.22,-.207],.011,.011,5);
        f.gem(b,glow,[hand[0],.217,-.207],[.116,.114,.116],9,5);
        for(let j=0;j<6;j++) {
          const a=j/6*tau;
          f.pipe(b,brass,[[hand[0],.348,-.207],[hand[0]+.149*Math.cos(a),.215,-.207+.149*Math.sin(a)],[hand[0],.081,-.207]],
            [.023,.019,.019],6);
        }
      } else {
        const weapon:Arm=harvest?"scythe":id===16020?"hammer":surgeon||n===4?"knife":n===5?"sabre":"staff";
        arm(f,b,s,weapon,hand,harvest?1.039:.944,d);
      }
    } else {
      spell(f,b,s,[hand[0],.634,-.251],boss?.096:.069,false);
      if(plague) for(let j=0;j<3;j++){
        const x=.392+.061*j;
        f.gem(b,glow,[x,.591+.054*j,-.174],[.032,.04,.031],6,4);
        f.band(b,gold,[x,.629+.054*j,-.174],[.018,.021,.018]);
      }
    }
  }
}

function spirit(f:Forge,s:Spec) {
  const {variant:n,glow,trim,dark,tone,id}=s;
  mantle(f,s,.161,true);
  skull(f,6,[0,.781,-.057],.126,glow,trim);
  for(const d of both) {
    const b=d<0?2:3;
    f.pipe(b,tone,[[.166*d,.67,.017],[.269*d,.568,-.054],[.283*d,.566,-.238]],[.088,.057,.047],7);
    f.gem(b,trim,[.29*d,.565,-.259],[.061,.059,.044]);
    for(let i=-1;i<3;i++){
      const x=d*(.277+.032*i);
      f.pipe(b,bone,[[x,.581,-.26],[x,.572,-.328],[x,.501,-.368]],[.013,.009,.001],5);
      const u=d*(.16+.061*i);
      f.pipe(d<0?11:12,dark,[[d*.167,.664,.066],[u,.53,.161],[u*1.129,.398,.073],[u,.17+.048*Math.cos(i+n),.11]],
        [.034,.031,.023,0],5);
    }
    if(n===0 && id!==16419) spell(f,b,s,[.281*d,.68,-.316],.076,false);
  }
  for(let j=-2;j<=2;j++) {
    const x=j*.049;
    f.rod(6,tone,[x,.852,-.041],[x*(1.71+.078*n),.98-Math.abs(j)*.021,.021],.029,0,5);
  }
}

function relic(f:Forge,s:Spec) {
  const {glow,trim,dark,tone,id}=s;
  if(s.form==="portal"){
    f.gem(1,voidBlack,[0,.493,0],[.407,.419,.068],16,6);
    for(let j=1;j<=4;j++) ring(f,1,j===4?glow:tone,[0,.489,-.071],.095*j,.006*j);
    for(let j=0;j<9;j++){
      const a=j*tau/9;
      prism(f,1,trim,[.417*Math.cos(a),.489+.417*Math.sin(a),-.023],.038,.081);
    }
    return;
  }
  if(s.form==="totem") {
    f.band(1,dark,[0,.387,0],[.209,.356,.209],.447,6);
    for(let i=0;i<5;i++){
      const r=.286-i*.023;
      f.band(1,trim,[0,.156+.129*i,0],[r,.024,r],.806,6);
      ring(f,1,glow,[0,.142+.129*i,0],r,.007,true,0,tau,12);
    }
    spell(f,1,s,[0,.837,0],.134,true);
    return;
  }
  if(id===16216) for(const d of both) arm(f,d<0?2:3,s,"blade",[.151*d,.313,-.014],1.149,d);
  else arm(f,1,s,id===16194?"axe":"staff",[0,id===16194?.305:.463,0],id===16194?1.26:.969,1);
  ring(f,13,glow,[0,.698,.132],.281,.009);
  for(const d of both) for(let j=0;j<3;j++)
    prism(f,13,trim,[d*(.214+.052*j),.51+.068*j,.121],.021,.062);
}

export function covenant(f:Forge,s:Spec) {
  switch(s.form) {
    case "knight": case "rider": return soldier(f,s);
    case "steed": return horse(f,s);
    case "shade": return spirit(f,s);
    case "lich": return lich(f,s);
    case "caster": return caster(f,s);
    default: return relic(f,s);
  }
}
