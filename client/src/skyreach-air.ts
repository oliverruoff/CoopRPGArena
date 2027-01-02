import type { Soundtrack } from "./soundtrack";
import { settings } from "./settings";
import type { PvpState } from "./pvp-mode";

// Sparse stereo gusts and passing wings, with a heavy latch at gate lift.
// Route through the common effects bus and never leave a looping source behind.
let windAt=0, wingsAt=0, waiting=false;
export function skyreachAir(ctx:AudioContext|null, sound:Soundtrack|null, state:PvpState) {
  const valley=state.mode==="battleground";
  if(!ctx||!sound||state.matchState!=="running"||(!valley && state.arena?.id!=="skyreach")
    ||ctx.state!=="running"||document.hidden||!settings.master||!settings.effects){
    waiting=false;
    return;
  }
  const now=ctx.currentTime;
  const gust=(hz:number,end:number,duration:number,level:number,pan:number,q:number)=>{
    const source=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), env=ctx.createGain(), stereo=ctx.createStereoPanner();
    source.buffer=sound.noise;
    source.loop=true;
    source.playbackRate.value=.88+Math.random()*.32;
    tone.type="bandpass";
    tone.Q.value=q;
    tone.frequency.setValueAtTime(hz,now);
    tone.frequency.exponentialRampToValueAtTime(end,now+duration);
    stereo.pan.value=pan;
    env.gain.setValueAtTime(0,now);
    env.gain.linearRampToValueAtTime(level,now+duration*.27);
    env.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(tone).connect(env).connect(stereo).connect(sound.effects);
    source.start();
    source.stop(now+duration);
  };
  if(waiting&&state.preparation===0){
    sound.play("block", .39, .74, 0, -.32, "skyreach-latch");
    sound.play("steel", .22, .77, .12, .31, "skyreach-gates");
    gust(615,330,2.4,.109,-.48,1.9);
    gust(1030,490,2.2,.093,.37,1.34);
    gust(2010,1840,1.7,.038,.24,1.86);
  }
  waiting=state.preparation>0;
  if(valley && Math.abs(state.players[state.you]?.position.z)>148) {
    if(now>=windAt) {
      gust(114,72,5.1,.035,Math.sin(now),2.7);
      windAt=now+3.4;
    }
    return;
  }
  if(now>=windAt){
    gust(200+Math.random()*180,630,3.8,.054,Math.sin(now),1.2);
    gust(1260,660,3.4,.014,-Math.sin(now),.65);
    windAt=now+1.6+Math.random()*.77;
  }
  if(now>=wingsAt){
    const pan=Math.random()*1.36-.68;
    sound.play("wing", .095, 1.21, 0, pan, "skyreach-wings");
    wingsAt=now+11+Math.random()*14;
  }
}
