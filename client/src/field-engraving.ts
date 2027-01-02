// A continuous edge always describes the actual hit test. All the moving
// inlay stays inside it, including on narrow annuli and round-ended lanes.
export const engraving = `
float strokeAt(float x,float width) {
  return 1.-smoothstep(.15*width,width,abs(x));
}
float lozenge(vec2 v) { return abs(v.x)+abs(v.y); }
vec2 inlay(vec2 p,float d,float depth,float radius,float inner,vec2 span,float t,float progress){
  float w=clamp((radius-inner)*.26,.24,.68);
  float inset=depth/w;
  float etched=0., soft=0.;
  float len=length(span);
  if(len>.01){
    // Flow from the attacker down the lane. The arrows point the same
    // direction even when the end and start points swap quadrants.
    vec2 dir=-span/len;
    float y=abs(dot(vec2(-dir.y,dir.x),p));
    float path=dot(dir,p);
    float forward=fract((path+.88*y)*.54-t*.98);
    float arrow=strokeAt(forward-.5,.10)*(1.-smoothstep(.32,.68,y/radius));
    float bars=strokeAt(fract(path*.92)-.5,.13);
    etched=strokeAt(inset-.64,.24)*(.39+.61*bars);
    soft=.7*arrow+.26*strokeAt(inset-1.42,.25);
  } else {
    float a=atan(p.y,p.x+.00001)*.15915494;
    float n=radius>4.?12.:8.;
    float facet=abs(fract(a*n+.5)-.5);
    float jewels=lozenge(vec2(facet*5.,(inset-.63)*1.76));
    float cut=strokeAt(jewels-.74,.28);
    float bevel=strokeAt(inset-.66,.20)*smoothstep(.16,.29,facet);
    float spikes=strokeAt(inset-1.13+facet*1.25,.18)*(1.-smoothstep(.18,.31,facet));
    float chase=.5+.5*cos(a*25.13274-t*3.4);
    etched=max(max(cut,bevel),max(spikes,strokeAt(jewels,.36)))*(.61+.39*chase);
    // Opposed rotating engraving inside the fixed crown.
    float ticks=abs(fract(a*3.*n+t*.52)-.5);
    soft=strokeAt(inset-1.41,.2)*(.16+.48*strokeAt(ticks,.23));
    if(inner<.01 && radius<12.){
      float symbol=lozenge(p/max(.6,min(radius*.32,1.35)));
      soft+=.65*strokeAt(symbol-.76,.16)+.27*strokeAt(symbol-.39,.12);
    }
    if(radius>4. && inner<radius-1.){
      soft+=.32*strokeAt(fract((d-inner)*.46-t*.48)-.5,.065)*smoothstep(.32,.46,facet);
    }
  }
  return vec2(etched,soft)*smoothstep(0.,.08,depth)*(.77+.23*progress);
}`;
