import type { Forge, V } from "./molten-forge";
import { aged, bone, boneLimb, both, brass, eye, gold, iron, plate, prism, ring, shadow, silver,
  skull, stitch, tau, voidBlack, white, type Spec } from "./naxx-foes-kit";

function crawling(f:Forge, s:Spec) {
  const beetle = s.form==="scarab";
  const {boss,variant:k,dark,tone,trim,glow} = s;
  const edge = beetle && boss ? gold : trim;
  // Eight independently swinging legs. The beetles carry a pair of tall
  // sickles in place of the first pair of feet.
  for (const sign of both) {
    for(let i=beetle?1:0;i<4;i++) {
      const b=[2,9,4,11][i]+(sign>0?1:0);
      const front=(i-1.5)/1.5;
      const span=(beetle?.856:1.079)-.269*front*front-.018*k;
      const coxa:V = [sign*.168,.508,.192*front-.074];
      const elbow:V = [sign*span*.518,.555+.079*Math.cos(i),.382*front];
      const knee:V = [sign*span*.793,(beetle?.706:.856)-i*.054+.04*(k%2),front*.56];
      const ankle:V = [sign*span*.982,.213,front*(beetle?.579:.739)];
      const toe:V = [sign*span,.008,front*(beetle?.646:.825)];
      const r=beetle?.079:.057;
      f.pipe(b,dark,[coxa,elbow,knee,ankle,toe],[r*1.04,r*.913,r*.94,r*.46,.003],7);
      f.rod(b,tone,elbow,knee,r*1.17,r*.75,6);
      f.gem(b,edge,knee,[r*1.31,r*1.33,r*1.18],7,4);
      const shin:V=[sign*span*.907,.39,front*.62];
      f.rod(b,tone,knee,shin,r*1.25,r*.65,7);
      f.rod(b,edge,shin,ankle,r*.645,r*.28,6);
      f.rod(b,glow,[knee[0],knee[1]+r,knee[2]],[sign*span*.901,.37,front*.65-.028],.014,.002,4);
      if (boss || k===4) {
        f.pipe(b,edge,[knee,[sign*span*.888,knee[1]+.077,knee[2]+.025],
          [sign*span*.934,knee[1]+.184,knee[2]+.047]],[r*.77,r*.47,0],6);
        for(let j=0;j<3;j++) {
          const t = .16*j+.12;
          const q:V = [ankle[0]+t*(knee[0]-ankle[0]),ankle[1]+t*(knee[1]-ankle[1]),ankle[2]+t*(knee[2]-ankle[2])];
          f.rod(b,j%2?edge:tone,q,[q[0]+sign*.075,q[1]+.091,q[2]+.042],.027,0,5);
        }
      }
    }
  }

  f.gem(1,dark,[0,.487,-.112],[.283,.214,.321],12,7);
  f.gem(1,tone,[0,.529,.249],[.346,.328,.405],boss?17:11,boss?9:6,[.122,0,0]);
  for (const a of both) {
    // Layered elytra with contrasting medial seams and raised spots.
    f.gem(1,dark,[a*.158,.605,.281],[.212,.248,.356],11,6,[.083,a*.141,-a*.174]);
    f.pipe(1,edge,[[a*.019,.747,.017],[a*.031,.852,.249],[a*.028,.753,.558],[a*.097,.587,.641]],
      [.015,.027,.02,.004],6);
    for(let j=0;j<3;j++){
      const z=.113+.164*j, y=.829-.054*(j-1)**2;
      f.gem(1,tone,[a*.189,y,z],[.1,.035,.063],7,4,[0,.196*a,-a*.31]);
      f.gem(1,glow,[a*.189,y+.024,z],[.064,.018,.024],6,3,[0,.236*a,-a*.31]);
      if(boss || s.id===16441 || s.id===15979) f.rod(1,edge,[a*.325,y-.181,z],[a*.44,y+.05,z+.054],.044,0,6);
    }
    if (!beetle) {
      f.pipe(1,trim,[[a*.121,.64,-.25],[a*.227,.685,-.086],[a*.29,.641,.045]],[.053,.046,.017],6);
      if(k===2||k===4) for(let j=0;j<5;j++) {
        const a2=.64*j;
        f.gem(1,glow,[a*(.299+.049*Math.sin(a2)),.624+.031*Math.cos(a2),.052+.094*j],[.019,.037,.023],6,3);
      }
    }
  }
  f.gem(6,beetle?dark:tone,[0,.497,-.396],[.232,.189,.205],11,6);
  f.gem(6,shadow,[0,.42,-.506],[.19,.112,.129],10,5);
  for(const a of both) {
    // Nested hooked mandibles meet at the mouth, below the rows of eyes.
    const jaw=a<0?14:15;
    f.pipe(jaw,edge,[[a*.144,.419,-.517],[a*.173,.322,-.621],[a*.114,.231,-.638],
      [a*.046,.204,-.593]],[.065,.047,.021,0],7);
    f.pipe(jaw,glow,[[a*.087,.355,-.574],[a*.086,.299,-.648],[a*.049,.224,-.621]],
      [.03,.011,0],5);
    for(let j=0;j<3;j++) eye(f,6,glow,[a*(.061+j*.061),.524+j*.026,-.588+j*j*.021],.052-j*.009,a*.233);
    f.pipe(6,dark,[[a*.011,.532,-.623],[a*.119,.597,-.559],[a*.224,.613,-.421]],
      [.015,.048,.025],6);
    for(let i=0;i<3;i++) {
      const y=.412-.036*i, x=.152-.009*i;
      f.rod(jaw,bone,[a*x,y,-.55-.034*i],[a*(x-.059),y-.061,-.616-.027*i],.018,0,5);
      const u=.096+.036*i;
      f.pipe(6,i===1?edge:dark,[[a*u,.574,-.489],[a*(u+.076),.677-i*.028,-.414],
        [a*(u+.115),.737-i*.014,-.309]],[.036,.025,.001],5);
    }
  }
  if (beetle) {
    // The beetle prince wears an articulated lapis and brass solar mask.
    plate(f,6,dark,edge,-.588,.043,[[0,.781],[.169,.617],[.046,.57],[0,.412],[-.046,.57],[-.169,.617]]);
    prism(f,6,glow,[0,.636,-.635],.032,.073);
    f.pipe(6,edge,[[0,.632,-.423],[0,.79,-.425],[0,.873,-.489],[0,.983,-.553]],
      [.104,.083,.045,.002],7);
    for(const a of both) {
      const b=a<0?2:3;
      f.pipe(b,dark,[[a*.185,.48,-.197],[a*.428,.395,-.317],[a*.541,.393,-.512],[a*.494,.545,-.637]],
        [.118,.091,.088,.054],8);
      f.gem(b,tone,[a*.443,.431,-.396],[.146,.121,.152],9,5);
      f.pipe(b,edge,[[a*.517,.378,-.497],[a*.541,.528,-.633],[a*.466,.697,-.73],[a*.284,.783,-.765]],
        [.091,.117,.077,0],7);
      f.pipe(b,glow,[[a*.542,.436,-.581],[a*.571,.548,-.717],[a*.485,.678,-.79],[a*.284,.783,-.765]],
        [.019,.024,.016,0],5);
      if(boss||s.id===16441){
        for(let i=0;i<4;i++) {
          const x=.136+.057*i;
          f.pipe(1,i%2?tone:edge,[[a*x,.636,-.027],[a*(x+.108),.841-i*.036,.044],
            [a*(x+.127),1.061-i*.078,.133]],[.072,.061,.001],6);
        }
        f.rod(6,glow,[0,.724,-.495],[a*.19,.943,-.419],.017,0,6);
      }
    }
  } else if (boss) {
    // A brood queen wearing the fractured diadem of a previous victim.
    for(let i=-2;i<=2;i++) {
      const x=.073*i;
      f.gem(6,brass,[x,.651,-.451],[.068,.068,.091],7,4);
      f.pipe(6,gold,[[x,.627,-.463],[x*1.24,.767,-.492],[x*1.47,.918-.043*Math.abs(i),-.448]],
        [.048,.038,.002],7);
      prism(f,6,glow,[x*1.16,.727,-.557],.016,.031);
    }
    skull(f,1,[0,.793,.239],.123,glow);
    for(const a of both) for(let j=0;j<3;j++) {
      const x=a*(.425+j*.055);
      f.pipe(j%2?(a<0?4:5):(a<0?9:10),bone,[[x,.655,-.22],[x+a*.049,.698,-.115],
        [x+a*.028,.594,-.025]],[.004,.003,.001],4);
    }
  } else if (k===5 || k===1) {
    for(const a of both) f.rod(6,edge,[a*.093,.621,-.392],[a*.155,.767,-.583],.032,0,5);
  }
}

function silk(f:Forge,s:Spec) {
  f.gem(1,s.trim,[0,.496,0],[.252,.46,.263],11,8);
  for(let i=0;i<11;i++){
    const a= i*.53, k=i/10;
    const r=.259*Math.sqrt(1-(1.85*k-.925)**2);
    f.band(1,i%3 ? bone : silver,[0,.094+.08*i,0],[r,.051,r],1.012,10,[.21*Math.sin(a*4),a,.23*Math.cos(a*3)]);
  }
  for(const a of both) {
    f.pipe(1,white,[[a*.143,.12,-.116],[a*.203,.396,-.169],[a*.058,.807,-.214],[0,.976,0]],
      [.006,.009,.006,.003],4);
    eye(f,1,s.glow,[a*.056,.594,-.249],.039,.13*a);
  }
}

function wings(f:Forge,s:Spec,wide:number,y:number,span:number,depth:number) {
  const dragon = s.form==="wyrm";
  const gargoyle=s.form==="gargoyle";
  for(const a of both) {
    const b=a<0?9:10;
    const p=(u:number,v:number,z:number):V => [a*wide*u,y+v*span,z*depth];
    const wrist=p(.53,.85,.042);
    const top=[p(.112,-.05,.15),p(.318,.226,.173),wrist,p(.806,.77,.127),p(1,.427,.247)];
    f.pipe(b,dragon?bone:s.dark,top,[.072,.047,.043,.028,0],7);
    f.gem(b,s.trim,wrist,[.063,.059,.053],7,4);
    f.pipe(b,s.trim,[wrist,p(.578,1.072,.079),p(.541,1.227,.034)],[.033,.021,.001],6);
    const rays=[p(.147,-.401,.261),p(.345,-.781,.569),p(.607,-.562,.699),p(.811,-.352,.544),p(1,.427,.247)];
    for(let i=0;i<4;i++) {
      const left = rays[i], right=rays[i+1];
      const fold:V = [(left[0]+right[0])*.48,(left[1]+right[1])*.5+.09,(left[2]+right[2])*.5];
      const tear:V = [fold[0]*.89,fold[1]+.089,fold[2]*.74];
      const membrane = i%2 ? s.dark : s.tone;
      f.tri(b,membrane,wrist,left,fold);
      if (dragon || gargoyle) {
        f.tri(b,s.dark,wrist,fold,tear);
        f.tri(b,s.tone,wrist,tear,right);
      } else f.tri(b,s.tone,wrist,fold,right);
      f.rod(b,dragon?s.trim:s.dark,wrist,left,.028,.009,5);
      for(let j=1;j<=3;j++) {
        const f0=j*.238;
        const start:V=[wrist[0]+(left[0]-wrist[0])*f0,wrist[1]+(left[1]-wrist[1])*f0,
          wrist[2]+(left[2]-wrist[2])*f0-.014];
        const end:V=[start[0]+(fold[0]-left[0])*f0,start[1]+(fold[1]-left[1])*f0,
          start[2]+(fold[2]-left[2])*f0];
        f.rod(b,dragon?s.glow:s.trim,start,end,j===1?.01:.006,.001,4);
      }
      if(dragon) {
        const spot:V = [(wrist[0]+left[0])*.5,(wrist[1]+left[1])*.5,(wrist[2]+left[2])*.5-.011];
        f.rod(b,s.glow,spot,tear,.008,.001,4);
        f.rod(b,bone,left,[left[0]*1.07,left[1]-.071,left[2]+.052],.017,0,5);
      }
    }
    f.tri(b,s.tone,top[1],wrist,rays[0]);
    f.tri(b,s.tone,wrist,top[3],top[4]);
    if(dragon||gargoyle) for(let i=1;i<4;i++) {
      const [x,y,z] = top[i];
      f.rod(b,s.trim,[x,y,z],[x+a*.079,y+.127,z+.021],.037,0,6);
    }
  }
}

function flying(f:Forge,s:Spec) {
  const bat = s.form==="bat";
  const c = bat?s.tone:iron;
  wings(f,s,(bat?1.013:.951)-s.variant*.089,.528,.367+s.variant*.049,.651);
  if(s.variant===1){
    for(let i=0;i<5;i++){
      const x=.063*(i-2);
      f.rod(6,s.trim,[x,.779,.029],[x*1.22,.941-.038*Math.abs(i-2),.118],.029,.001,5);
      f.gem(1,s.glow,[x,.44+.063*Math.sin(i),-.095],[.024,.029,.026],6,3);
    }
  }
  f.gem(1,c,[0,.485,.047],[.171,.235,.161],10,6);
  f.gem(6,s.dark,[0,.677,-.063],[.183,.162,.135],11,6);
  f.gem(6,shadow,[0,.621,-.177],[.095,.071,.061],8,5);
  f.gem(6,s.tone,[0,.637,-.224],[.068,.033,.036],7,4);
  for (const a of both) {
    const b=a<0?4:5;
    f.pipe(6,s.dark,[[a*.106,.724,-.028],[a*.189,.834,-.009],[a*(bat?.28:.227),.992,.051]],
      [.077,.078,0],7);
    f.tri(6,s.trim,[a*.123,.752,-.111],[a*.208,.777,-.092],[a*.227,.927,.001]);
    eye(f,6,s.glow,[a*.077,.707,-.184],.043,a*.45);
    f.pipe(6,s.dark,[[a*.011,.701,-.214],[a*.093,.762,-.184],[a*.189,.811,-.111]],
      [.009,.031,.004],6);
    f.pipe(6,s.trim,[[a*.142,.68,-.116],[a*.116,.609,-.148],[a*.089,.556,-.221]],
      [.027,.019,.001],6);
    f.rod(6,bone,[a*.058,.612,-.211],[a*.047,.543,-.231],.018,0,6);
    if(!bat) {
      const joint=a<0?2:3;
      f.pipe(joint,c,[[a*.134,.55,0],[a*.263,.458,.018],[a*.279,.32,-.139]],
        [.087,.063,.071],8);
      f.rod(joint,s.trim,[a*.258,.464,.018],[a*.286,.373,-.102],.086,.072,7);
      for(let i=0;i<3;i++) f.rod(joint,bone,[a*(.242+i*.041),.34,-.14],[a*(.23+i*.046),.245,-.212],.022,0,6);
      f.rod(joint,s.trim,[a*.16,.579,0],[a*.282,.686,-.032],.06,0,6);
    }
    f.pipe(b,c,[[a*.079,.347,.045],[a*.145,.298,-.021],[a*.139,.212,.074]],
      [.062,.054,.037],7);
    for(let i=0;i<3;i++) f.pipe(b,bone,[[a*.139,.212,.074],[a*(.112+i*.026),.178,-.013],
      [a*(.104+i*.034),.109,-.041]],[.024,.018,.001],5);
  }
  f.pipe(8,s.dark,[[0,.396,.119],[0,.252,.281],[.048,.233,.467],[.079,.312,.603]],[.057,.039,.025,0],6);
  if(!bat) prism(f,1,s.glow,[0,.485,-.134],.039,.068);
}

function quadruped(f:Forge,s:Spec) {
  const dragon=s.form==="wyrm", {boss,glow} = s;
  const hide=dragon?s.trim:s.id===15932?"#806152":s.tone;
  const neck=dragon?.829:.623;
  const snout=dragon?-.891:-.674;
  const nose=snout-(dragon?.269:.184);
  if(dragon){
    // Bone hoops, open flank and an exposed crystal heart beneath the spine.
    wings(f,s,1.407,.647,.507,1.079);
    for(let i=0;i<8;i++) {
      const z=-.31+i*.102, r=.196+.054*Math.sin(.63*i);
      f.gem(1,bone,[0,.697,z],[.089,.066,.081],8,4);
      f.rod(1,i%2?s.tone:bone,[0,.745,z],[.007,.905-.051*i,z+.097],.045,.001,5);
      for(const a of both) f.pipe(1,i%3?s.trim:bone,[[0,.717,z],[a*r,.649,z-.018],
        [a*r*1.13,.442,z],[a*r*.61,.343,z+.022],[0,.384,z+.062]],
        [.041,.029,.026,.016,.005],6);
    }
    prism(f,1,glow,[0,.457,-.194],.158,.23);
    f.pipe(6,iron,[[0,.537,-.285],[0,.773,-.413],[0,.861,-.611],[0,.821,-.839]],
      [.124,.116,.084,.093],9);
    for(let i=0;i<5;i++){
      const y=.679+.142*Math.sin(.68*i),z=-.376-i*.079;
      f.gem(6,bone,[0,y,z],[.129,.119,.071],8,4);
      f.rod(6,s.trim,[0,y+.045,z],[0,y+.216,z+.093],.044,.001,6);
    }
  } else {
    f.pipe(1,hide,[[0,.542,-.529],[0,.583,-.188],[0,.532,.171],[0,.532,.342]],
      [.204,.285,.221,.192],12);
    f.gem(1,s.dark,[0,.597,-.123],[.298,.287,.394],12,7);
    f.gem(1,hide,[0,.506,.29],[.21,.223,.219],11,6);
    for(let i=0;i<6;i++) {
      const z=-.303+i*.111;
      const y=.782-.043*i;
      f.pipe(1,i%2?aged:bone,[[0,y,z],[0,y+.145,z+.066],[0,y+.174,z+.156]],[.057,.036,.001],6);
      for(const a of both) f.pipe(1,i%3?s.trim:brass,[[0,y-.021,z],[a*.227,y-.061,z],
        [a*(.313-i*.011),y-.138,z+.026],[a*.183,y-.273,z+.037]],[.022,.018,.021,.003],6);
    }
    for(const a of both) {
      const [x,y,z]=[a*.239,.703,-.254];
      for(let i=0;i<4;i++) f.rod(1,stitch,[x,y-i*.043,z],[x+a*.046,y-i*.043-.021,z+.074],.012,.013,5);
      if(s.id===16034) for(let i=0;i<3;i++) f.gem(1,glow,[a*.219,.78-i*.04,.119+i*.048],[.047,.048,.045],7,4);
    }
  }
  // The head and jaw have separate pivots. Long cheek blades frame both.
  if(dragon) {
    f.gem(6,bone,[0,neck,snout+.089],[.211,.162,.209],10,6);
    f.pipe(6,bone,[[0,neck+.014,snout+.109],[0,neck+.019,snout-.078],[0,neck-.014,nose],[0,neck-.05,nose-.113]],
      [.15,.118,.089,.017],6);
    f.pipe(6,hide,[[0,neck+.066,nose],[0,neck+.143,snout-.068],[0,neck+.209,snout+.063],[0,neck+.297,snout+.157]],
      [.027,.04,.055,0],5);
    f.pipe(7,bone,[[0,neck-.031,snout+.104],[0,neck-.168,snout-.036],[0,neck-.191,nose],[0,neck-.181,nose-.074]],
      [.118,.082,.063,.009],6);
    f.gem(7,glow,[0,neck-.097,snout-.119],[.054,.073,.156],8,4);
    for(const a of both){
      f.pipe(6,hide,[[a*.152,neck+.061,snout+.035],[a*.293,neck+.111,snout+.11],[a*.407,neck+.253,snout+.253]],
        [.079,.049,.001],6);
      f.rod(6,bone,[a*.098,neck-.031,nose+.029],[a*.048,neck-.048,nose-.057],.047,.048,6);
      f.rod(6,voidBlack,[a*.052,neck+.02,nose-.036],[a*.049,neck-.031,nose-.079],.009,.019,6);
      f.pipe(6,glow,[[a*.129,neck+.028,snout-.079],[a*.087,neck+.014,nose],[a*.024,neck-.008,nose-.081]],
        [.011,.008,0],5);
    }
  } else {
    f.gem(6,hide,[0,neck,snout+.093],[.226,.191,.221],12,7);
    f.gem(6,shadow,[0,neck-.082,snout-.093],[.162,.094,.172],10,6);
    f.gem(6,hide,[0,neck-.018,snout-.09],[.151,.062,.166],10,5);
    f.gem(6,s.dark,[0,neck-.014,nose-.042],[.132,.071,.062],9,5);
    f.gem(7,stitch,[0,neck-.172,snout-.048],[.137,.061,.186],10,5);
    f.gem(7,glow,[0,neck-.129,snout-.041],[.086,.023,.163],8,4);
  }
  for(const a of both) {
    eye(f,6,glow,[a*.127,neck+.047,snout-.085],.048,a*.315);
    f.rod(6,hide,[a*.064,neck+.079,snout-.081],[a*.221,neck+.121,snout+.041],.031,.067,6);
    if(!dragon) f.gem(6,voidBlack,[a*.064,neck-.016,nose-.1],[.027,.023,.019],7,4);
    for(let i=0;i<5;i++){
      const fang=dragon?.072+i*.007:.123;
      f.rod(6,bone,[a*fang,neck-.045,nose+.052*i],[a*fang*.95,neck-(i===1?.176:.119),nose+.052*i-.016],
        i===1?.028:.018,0,5);
      f.rod(7,aged,[a*fang*.756,neck-.147,nose+.052*i],[a*fang*.68,neck-.084,nose+.052*i],.018,.001,5);
    }
    if(boss) {
      f.pipe(6,dragon?s.trim:aged,[[a*.133,neck+.131,snout+.082],[a*.248,neck+.188,snout+.185],
        [a*.33,neck+.226,snout+.32],[a*.287,neck+.264,snout+.429]],[.075,.055,.033,0],7);
      if(dragon) for(let i=0;i<3;i++) {
        f.rod(6,bone,[a*.161,neck+.072-i*.052,snout+.087],
          [a*(.267+i*.023),neck+.137-i*.077,snout+.281],.034,.001,6);
      }
    }
    for(const fore of [true,false]){
      const b=(fore?2:4)+(a>0?1:0),z=fore?-.24:.314,x=a*(fore?.219:.183);
      const p:V=[x*.9,.52,z], elbow:V=[x*1.3,.313,z+.064],ankle:V=[x*1.24,.111,z-.023];
      if(dragon){
        boneLimb(f,b,p,elbow,.048);
        boneLimb(f,b,elbow,ankle,.037);
      } else {
        f.pipe(b,hide,[p,elbow,ankle],[fore?.124:.111,.093,.069],8);
        f.rod(b,iron,elbow,[x*1.26,.172,z-.006],.106,.084,7);
        f.band(b,s.trim,[x*1.26,.169,z-.006],[.092,.014,.091],1,7);
      }
      f.gem(b,dragon?bone:s.dark,[x*1.24,.077,z-.062],[.117,.067,.153],8,4);
      for(let i=-1;i<=1;i++) f.rod(b,bone,[x*1.24+i*.056,.061,z-.144],[x*1.24+i*.064,.019,z-.277+.033*Math.abs(i)],.031,0,5);
    }
  }
  const path:V[]=[[0,.569,.313],[.036,.544,.499],[.19,.472,.655],[.214,.387,.819],
    [.169,.257,.974],[.28,.201,1.172]];
  f.pipe(8,dragon?s.tone:hide,path,[.099,.074,.061,.042,.026,0],7);
  if(dragon) {
    for(let i=1;i<path.length-1;i++){
      const [x,y,z]=path[i];
      f.gem(8,bone,[x,y,z],[.083,.076,.082],7,4);
      f.rod(8,s.trim,[x,y,z],[x,y+.131,z+.102],.038,0,5);
    }
  }
}

function organic(f:Forge,s:Spec) {
  const {dark,tone,trim,glow,variant:k}=s;
  if (s.form==="grub") {
    // Luminous mucous collars separate the overlapping bent segments.
    for(let i=0;i<8;i++){
      const z=.491-i*.124, y=.221+.473*(i/7)**3, b=i<2?8:i>5?6:1;
      const r=.16+.045*Math.sin(i*.427+k*.813);
      f.gem(b,i%2?trim:tone,[0,y,z],[r,r,.137],9,5,[i*.074,0,0]);
      for(const a of both) {
        f.rod(b,dark,[a*r*.67,y-.046,z],[a*(r+.071),.054+i*.018,z+.035],.044,0,6);
        f.gem(b,glow,[a*r*.8,y+.072,z],[.029,.028,.036],6,3);
      }
    }
    f.gem(6,shadow,[0,.665,-.465],[.152,.129,.054],10,5);
    for(let i=0;i<8;i++) {
      const a=i*tau/8;
      f.rod(6,bone,[.127*Math.cos(a),.666+.107*Math.sin(a),-.497],
        [.057*Math.cos(a),.667+.042*Math.sin(a),-.568],.029,0,5);
    }
    return;
  }
  if (s.form==="slime") {
    f.gem(1,tone,[0,.249,0],[.419,.242,.391],12,6);
    f.gem(1,dark,[.024,.44,.037],[.264-.012*k,.299+.018*k,.259],10,6);
    for(let i=0;i<10;i++){
      const a=tau*i/10, r=.066+.058*Math.sin(i*3.86)**2;
      const x=Math.sin(a),z=Math.cos(a);
      f.pipe(1,i%2?dark:tone,[[.085*x,.64,.094*z],[.229*x,.469,.246*z],[.318*x,.279,.304*z],[.391*x,.121,.394*z]],
        [.013,.046,.039,.001],5);
      f.gem(0,i%3?tone:trim,[.373*Math.sin(a),.076,.346*Math.cos(a)],[r,.083,r],7,4);
      f.gem(6,i%2?glow:trim,[.147*Math.cos(i),.681+.106*Math.sin(1.7*i),.145*Math.sin(i)],
        [.034,.031,.034],6,3);
    }
    if(s.id===16027) {
      for(let j=0;j<4;j++) ring(f,1,glow,[0,.167+.127*j,0],.379-j*.041,.011,true,0,tau,13);
    }
    else if(k%2===0) skull(f,1,[0,.371,-.226],.149,glow,trim);
    else for(const a of both) eye(f,1,glow,[a*.102,.368,-.341],.067,a*.196);
    return;
  }
  if(s.form==="eye") {
    f.pipe(1,tone,[[0,.019,.136],[.086,.159,.048],[.051,.34,-.043],[-.066,.487,-.032],[0,.69,0]],
      [.126,.096,.073,.064,.107],9);
    f.gem(6,dark,[0,.737,-.054],[.256,.239,.23],12,7);
    f.gem(6,trim,[0,.737,-.189],[.204,.194,.146],11,6);
    f.gem(6,glow,[0,.737,-.297],[.136,.139,.081],10,5);
    f.gem(6,voidBlack,[0,.737,-.366],[.043,.114,.028],8,5);
    f.gem(6,white,[-.052,.776,-.383],[.023,.024,.011],6,4);
  } else {
    f.gem(1,tone,[0,.56,0],[.265,.249,.265],11,6);
    f.band(1,trim,[0,.558,0],[.301,.043,.301],.871,12);
    f.gem(1,dark,[0,.662,0],[.316,.223,.316],12,6);
    for(let i=0;i<11;i++){
      const a=tau*i/11;
      f.gem(1,glow,[.267*Math.cos(a),.708+.066*Math.sin(a*5),.267*Math.sin(a)],
        [.056,.048,.056],7,4);
    }
  }
  for(let i=0;i<9;i++){
    const a=tau*i/9, x=Math.sin(a), z=Math.cos(a),b=x>0?11:12;
    const y=s.form==="eye"?.047:.39;
    f.pipe(b,i%2?tone:trim,[[.079*x,y,.079*z],[.204*x,.158,.205*z],
      [.337*x,.104,.337*z],[.403*x,.046,.403*z]],[.044,.029,.022,0],6);
  }
}

export function bestiary(f:Forge,s:Spec) {
  switch(s.form) {
    case "scarab": case "spider": return crawling(f,s);
    case "wrap": return silk(f,s);
    case "bat": case "gargoyle": return flying(f,s);
    case "hound": case "wyrm": return quadruped(f,s);
    default: return organic(f,s);
  }
}
