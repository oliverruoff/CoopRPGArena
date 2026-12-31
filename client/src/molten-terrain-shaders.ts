// All noise and the light map are anchored to the rock, even when the server
// rebases the raid on another hall. Camera and the objective use local metres.
const cavern = `
precision highp float;
uniform sampler2D grain;
uniform vec3 eye,focus,haze;
uniform vec2 origin;
uniform float time,pressure,surge;
varying vec3 p;
vec3 smoke(vec3 color) {
  float depth=length(p-eye);
  vec3 air=mix(haze,vec3(.113,.084,.144),smoothstep(-2.,19.,p.y));
  return mix(color,air,smoothstep(29.,81.,depth)*.97);
}
vec3 molten(vec2 q,float speed) {
  float t=time*speed;
  vec4 a=texture2D(grain,q*.024+t*vec2(.004,.006));
  vec2 flow=(a.rg-.5)*.084;
  vec4 b=texture2D(grain,q*.083+flow-t*vec2(.009,.013));
  vec4 c=texture2D(grain,q*.18-flow*.79+t*vec2(.021,-.011));
  float hot=.48*a.r+.34*b.g+.18*c.r;
  float split=1.-smoothstep(.005,.135,b.b);
  float veins=1.-smoothstep(.001,.036,c.b);
  hot+=split*.159+veins*.101;
  vec3 fire=mix(vec3(.27,.036,.021),vec3(1.19,.209,.017),smoothstep(.34,.52,hot));
  fire=mix(fire,vec3(1.45,.82,.127),smoothstep(.52,.77,hot));
  fire+=vec3(.12,.23,.55)*smoothstep(.68,.95,hot);
  return mix(vec3(.176,.063,.078)*(.57+c.r),fire,smoothstep(.35,.461,hot));
}
`;

export const river=`${cavern}
void main() {
  vec3 fire=molten((p.xz+origin)*.81,1.)*(1.02+pressure*.21);
  gl_FragColor=vec4(smoke(fire),1.);
}`;

export const shelf=`${cavern}
uniform sampler2D lightMap;
uniform vec3 mapUV;
uniform vec2 goal,portal,heart,shrine;
uniform float gate,guiding,room;
void main(){
  vec2 w=p.xz+origin;
  vec4 field=texture2D(lightMap,(w-mapUV.xy)*mapUV.z);
  vec4 fine=texture2D(grain,w*.57);
  vec4 rock=texture2D(grain,w*.081+(fine.rg-.5)*.027);
  vec2 broken=w+(rock.rg-.5)*.47+(fine.rg-.5)*.114;
  vec4 gravel=texture2D(grain,broken*.177);
  vec4 slabs=texture2D(grain,mat2(.904,.427,-.427,.904)*broken*.026+(gravel.rg-.5)*.021);
  float ash=texture2D(grain,w*.012+(fine.rg-.5)*.029).g;
  float light=gravel.g*.24+rock.r*.44+fine.r*.32;
  float pulse=.9+.07*sin(8.*rock.g+1.52*time)+.03*sin(time*4.29+w.x);
  float rift=1.-smoothstep(.006,.048,slabs.b);
  float crack=1.-smoothstep(.01,.057,rock.b);
  float fragment=1.-smoothstep(.01,.067,gravel.b);
  vec3 color=mix(vec3(.173,.15,.19),vec3(.37,.269,.21),smoothstep(.31,.77,ash));
  color*=.36+.99*light+.19*slabs.g+.18*(fine.a-.5)+.12*(gravel.a-.5);
  color*=1.-.53*rift-.32*crack-.18*fragment;
  color+=vec3(.162,.143,.151)*smoothstep(.39,.8,light)*smoothstep(.16,.33,slabs.b);
  // Glossy facets of obsidian light up at a grazing angle.
  vec3 n=normalize(vec3(gravel.r-.5,1.76,rock.r-.5));
  vec3 viewDir=normalize(eye-p);
  float shine=max(0.,dot(reflect(-viewDir,n),normalize(vec3(-.27,.63,.94))));
  color+=vec3(.079,.101,.148)*pow(shine,13.)*smoothstep(.33,.75,rock.r);
  color*=.8+field.b*.52;
  float heat=smoothstep(.4,.72,slabs.r+.15*rock.g)*smoothstep(.33,.6,gravel.r);
  color+=vec3(1.019,.289,.039)*(rift*.79+crack*.264)*heat*pulse;
  color+=vec3(.673,.159,.036)*pow(field.r,2.)*pulse*(.42+.86*light);
  color+=vec3(.273,.109,.029)*field.g*pulse;

  // Old brass marks remain in the floor of each rune sanctuary. Break the
  // inlays at fractures and dull them beneath ash so warnings stay readable.
  vec2 altar=w-shrine;
  float dist=length(altar);
  if(dist<14. && room<9.5){
    float sides=5.+mod(room,5.);
    float theta=atan(altar.y,altar.x+.00001)+room*.361;
    float a=abs(fract(theta*sides/6.2831853+.5)-.5)*6.2831853/sides;
    vec2 polar=vec2(cos(a),sin(a))*dist;
    float inlay=min(abs(polar.x-7.),abs(polar.x-7.49));
    inlay=min(inlay,abs(dist-3.17));
    inlay=min(inlay,min(abs(dist-11.93),abs(dist-12.31)));
    float tooth=abs(abs(polar.x-9.69)*.5+polar.y-.93);
    float facet=abs(abs(polar.x-5.12)*.81+polar.y-1.81);
    float edge=min(min(inlay,tooth),facet);
    float bevel=1.-smoothstep(.071,.149,edge);
    float fleck=smoothstep(.22,.53,gravel.g+.14*rock.r)*(1.-.84*rift);
    vec3 ore=mix(vec3(.197,.092,.057),vec3(.68,.412,.153),smoothstep(.29,.69,light));
    color=mix(color,ore,bevel*fleck*.91);
    color+=vec3(.64,.239,.033)*pulse*fleck*exp(-14.*tooth);
    if(room>8.5){
      float pit=dist+.42*rock.r;
      color=mix(color,molten(altar,1.52),1.-smoothstep(1.47,2.1,pit));
      color+=vec3(.58,.14,.015)*exp(-1.3*abs(pit-2.));
    }
  }

  // The heart of the spiral has no solid disk to hide a submerging boss.
  float radius=length(w-heart);
  if(radius<30.){
    float submerged=1.-smoothstep(0.,.26,abs(.6-pressure));
    float pool=2.76+pressure*.35+surge*.52-submerged*.63;
    float bank=radius+.9*(rock.g-.5)+.44*(fine.r-.5);
    float wave=exp(-2.*abs(radius-10.*(1.-surge)))*surge;
    vec2 d=w-heart;
    float a=atan(d.y,d.x);
    float spiral=.5+.5*cos(radius*1.55+a*2.+3.6*rock.g);
    color+=vec3(.56,.117,.012)*pow(spiral,7.)*heat*(1.-smoothstep(9.,29.,radius));
    if(bank<pool) color=mix(color,molten(d,3.)*(1.14-.57*submerged),1.-smoothstep(pool-.53,pool,bank));
    color+=vec3(.86,.23,.04)*(.71*exp(-abs(bank-pool))+wave);
  }

  // Subtle cool inlay indicates the next visible turn. Stop at that corner:
  // a direct line to the destination would pass through walls or lava.
  vec2 delta=goal-focus.xz;
  float span=length(delta);
  vec2 axis=delta/max(.01,span);
  vec2 off=p.xz-focus.xz;
  float along=dot(axis,off), across=abs(dot(vec2(axis.y,-axis.x),off));
  float phase=fract((along+.73*across-1.6*time)*.32);
  float arrows=(1.-smoothstep(.014,.064,abs(.5-phase)))*(1.-smoothstep(.47,.67,across));
  float lane=smoothstep(1.8,3.8,along)*(1.-smoothstep(11.,16.,along))*(1.-smoothstep(span-.78,span,along));
  float mark=length(p.xz-portal);
  float ring=1.-smoothstep(.037,.129,abs(mark-2.67));
  color+=vec3(.19,.97,.81)*(arrows*lane*guiding*.53+gate*pulse*(ring+.26*exp(-.51*mark)));
  gl_FragColor=vec4(smoke(color),1.);
}`;

export const escarpment=`${cavern}
varying vec3 norm;
varying vec4 tint;
uniform float exterior;
void main(){
  if(p.y>.19){
    vec3 shaft=eye-(focus+vec3(0.,1.,0.));
    float along=dot(eye-p,shaft)/max(.001,dot(shaft,shaft));
    vec2 facing=normalize(-shaft.xz);
    float depth=dot(p.xz-focus.xz,facing);
    float lateral=abs(dot(p.xz-focus.xz,vec2(facing.y,-facing.x)));
    float fade=(1.-smoothstep(-2.2,-.31,depth))*max(exterior,1.-smoothstep(1.9,3.2,lateral));
    fade*=smoothstep(.64,1.83,p.y);
    if(along>0. && along<1.035){
      float across=length(eye-p-shaft*along)/max(.18,along);
      fade=max(fade,1.-smoothstep(2.2,3.8,across));
    }
    if(fade>0. && fract(dot(floor(gl_FragCoord.xy),vec2(.75487767,.56984029)))<fade)discard;
  }
  vec3 v=normalize(eye-p),n=normalize(norm);
  if(dot(n,v)<0.)n=-n;
  vec3 w=p+vec3(origin.x,0.,origin.y);
  vec2 uv=abs(n.y)>.69?w.xz:(abs(n.x)>abs(n.z)?w.zy:w.xy);
  vec4 a=texture2D(grain,uv*.099), b=texture2D(grain,uv*.436);
  float tag=tint.w;
  float fire=.9+.07*sin(time*1.42+a.g*14.)+.03*sin(time*4.1+w.x);
  vec3 col=tint.rgb;
  float key=max(0.,dot(n,normalize(vec3(-.58,.85,.39))));
  float rim=1.-abs(dot(v,n));
  float shine=max(0.,dot(reflect(-v,n),normalize(vec3(-.41,.7,.56))));
  if(tag<.5){
    vec4 band=texture2D(grain,vec2(.063*uv.x,.38*(uv.y+.21*uv.x+.88*a.r+.19*b.g)));
    float crack=(1.-smoothstep(.01,.067,a.b))*smoothstep(.38,.78,band.g);
    float split=1.-smoothstep(.015,.094,band.b);
    float luster=mix(a.g,band.g,.71);
    float under=1.-smoothstep(-2.,6.,p.y);
    float reflected=max(0.,-n.y)+.4*exterior;
    col*=.24+key*.69+.61*luster+.22*b.a-.32*split;
    col+=vec3(.093,.093,.149)*(.56*rim+key*.44+pow(shine,17.)*luster*1.36);
    col+=vec3(.84,.183,.022)*fire*(crack*1.3+split*.17+under*reflected*.84)*(.25+.75*under);
    col+=vec3(.29,.067,.013)*under*under;
  }else if(tag<1.5){
    col*=.22+.77*key+.52*a.r+.22*b.a;
    col+=vec3(.65,.39,.2)*(rim*rim*.53+pow(shine,12.)*.72);
  }else if(tag<2.5){
    col*=fire*(1.22+.34*a.r+pressure*.31);
  }else if(tag<3.5){
    col*=.33+key*.56+a.g*.29+.18*b.r;
    col+=vec3(.54,.65,.78)*(.59*rim*rim+.42*pow(shine,13.));
  }else{
    // Liquid ribbons shear over the lip and stretch under gravity.
    vec2 q=vec2(dot(w.xz,vec2(-n.z,n.x))*.131+.037*a.r,w.y*.026+time*.209);
    vec4 fall=texture2D(grain,q);
    vec4 stream=texture2D(grain,q*vec2(4.2,1.76)+fall.r*.14);
    float temp=.57*fall.g+.31*stream.r+.12*b.r;
    col=mix(vec3(.66,.043,.012),vec3(1.41,.61,.039),smoothstep(.22,.62,temp));
    col+=vec3(.31,.63,.43)*smoothstep(.48,.79,temp);
  }
  gl_FragColor=vec4(smoke(col),1.);
}`;
