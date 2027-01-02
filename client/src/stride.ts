import type { Stroke } from "./melee";
import { smooth } from "./techniques";
import type { JumpFrame } from "./jump";
import type { jumpStyles } from "./jump";
import type { TransformNode } from "@babylonjs/core";

// One foot cycle sampled from heel strike through toe-off, folded recovery
// and late extension. A cubic segment keeps velocity continuous at the loop.
const reach  = [.333,.173,0,-.173,-.342,-.433,-.401,-.265,-.066,.15,.333,.397];
const air    = [0,0,0,0,.012,.083,.167,.164,.147,.133,.107,.049];
const rocker = [.16,.01,0,-.11,-.54,-1.05,-1.21,-.95,-.66,-.32,.08,.23];

function sample(curve:number[], t:number) {
  const size=curve.length, i=Math.floor(t), f=t-i;
  const a=curve[(i+size-1)%size], b=curve[i%size], c=curve[(i+1)%size], d=curve[(i+2)%size];
  return b+.5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*(3*(b-c)+d-a)));
}

export type Leg = {
  leg:TransformNode; knee:TransformNode; foot:TransformNode; d:number;
};

export const hipHeight=.805;
export const boneLength=.33*1.1;

export function stride(
  pair:Leg[], pelvis:TransformNode, phase:number, move:number, angle:number,
  actionWeight:number, crouch:number, run:number, charge:number, limp:number,
  jump:JumpFrame|undefined, style:typeof jumpStyles[string], stomp:number, kick:number, extension:number, strike?: Stroke,
){
  const across=Math.sin(angle), along=Math.cos(angle);
  const tuck=Math.min(1,jump?.tuck??0);
  const vertical=jump?.pitch??0;
  const liftOff=Math.max(0,vertical), dropping=Math.max(0,-vertical);
  const cycle=phase+limp*.135*Math.cos(phase);
  const scissor=Math.sin(cycle-.047);
  const drive=move*(1+.11*run+.19*charge);
  pelvis.rotation.set(0,.154*scissor*drive*along,.046*Math.cos(cycle)*move);
  pelvis.position.x=.033*Math.cos(cycle)*move;
  // Shift over the leading shoe, preserving floor-space foot targets while
  // the pelvis rotates. Give the stride priority during a running attack.
  const plantedWeight = (1-move)*(1-tuck);
  if (strike) {
    pelvis.rotation.y += strike.hips * (1-.63*move);
    pelvis.position.z = strike.shift*.64;
    pelvis.position.x += strike.sway*.71;
  }
  const yaw=Math.sin(pelvis.rotation.y);
  for(const {leg,knee,foot,d} of pair){
    const t=((cycle/(2*Math.PI)+.68+(d<0?.5:0))%1+1)%1;
    const legLead=d===style.lead;
    // The rolling heel raises the ankle at both ends of the planted interval.
    const roll=sample(rocker,t*12)*move;
    const clearance=Math.max(0, sample(air,t*12))*drive*(1+limp*d*.21);
    const sole=.0935+Math.sin(roll)*(roll<0?-.206:.095);
    const stepping = strike && strike.side !== d ? plantedWeight : 0;
    const rise=clearance + (strike?.lift ?? 0)*stepping*.064 + (legLead ? style.knee*tuck : style.knee*tuck*.45)
      + (d===1?stomp*.26:0) + (legLead?.06*liftOff:.13*dropping);
    const reachZ=sample(reach,t*12)*drive;
    const planted= strike
      ? d*.087*plantedWeight - stepping*strike.step*.158 - pelvis.position.z
      : d*(.087+.098*actionWeight)*plantedWeight;
    const split=style.stride*tuck*(legLead?-1:1);
    const z=planted+split-reachZ*along + yaw*leg.position.x;
    const drop=Math.max(.086,hipHeight+crouch-sole-rise-d*pelvis.rotation.z*.1);
    const lateral=-reachZ*across + (strike ? -.71*strike.sway + d*.051*strike.step*plantedWeight : 0);
    const pitch=Math.atan2(-z,drop);
    const half=Math.acos(Math.min(1,Math.hypot(z,drop,lateral)/(2*boneLength)));
    leg.position.y=hipHeight+crouch;
    leg.rotation.set(pitch+half,-pelvis.rotation.y*.86,Math.atan2(lateral,drop));
    knee.rotation.x=-2*half;
    foot.rotation.set(half-pitch+roll-tuck*(legLead?.13:.91)-dropping*.32,
      -d*(.192-.106*move)+.22*move*across-(strike ? .72*strike.hips*plantedWeight : 0),-leg.rotation.z-pelvis.rotation.z);
    if(kick && d===1){
      leg.rotation.x+=kick*(1.35+.38*extension-leg.rotation.x);
      knee.rotation.x+=kick*(-1.6+1.45*extension-knee.rotation.x);
      foot.rotation.x+=kick*(-.55-foot.rotation.x);
    }
  }
}

export function approach(value:number, enabled:boolean, dt:number){
  const t=dt/(enabled?.096:.168);
  return Math.max(0,Math.min(1,value+(enabled?t:-t)));
}

export function rebound(age:number) {
  return smooth(age/.04)*(1-smooth((age-.04)/.142));
}
