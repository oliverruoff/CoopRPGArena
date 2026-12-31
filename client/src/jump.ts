import { smooth } from "./techniques";

// Match server/app/motion.py. On drops the server keeps sending the original takeoff.
const gravity = 25;
const impulse = 7.3;
const duration = 2 * impulse / gravity * 1000;
export function verticalOffset(seconds: number, lift = impulse) {
  return seconds * (lift - gravity * .5 * seconds);
}
export type JumpFrame = {
  height: number;
  tuck: number;
  pitch: number;
  compress: number;
  cape: number;
};

export function jumpFrame(ms: number, base: number, floor: number, lift = impulse, landingMs?: number): JumpFrame | undefined {
  if (ms < 0 || (landingMs !== undefined && landingMs >= 235)) return;
  const seconds = ms * .001;
  const height = landingMs === undefined ? Math.max(0, base - floor + verticalOffset(seconds, lift)) : 0;
  const falling = lift === 0;
  const tuck = smooth(ms / (falling ? 220 : 255)) * (.34 + .66 * smooth(height / .86));
  const push = falling ? 0 : .46 * (1 - smooth(ms / 85));
  const land = landingMs === undefined ? 0 : smooth(landingMs / 61) * (1 - smooth((landingMs - 61) / 174));
  return {
    height,
    tuck: tuck * (1 - smooth((landingMs ?? 0) / 80)),
    pitch: Math.max(-.37,Math.min(.46, (lift - seconds * gravity) * .072)) * tuck,
    compress: push + land,
    cape: smooth(ms / 210) * (1 - smooth((landingMs ?? 0) / 198)),
  };
}

export function slamFrame(ms:number): JumpFrame | undefined {
  if(ms<0 || ms>720) return;
  const t=Math.min(1,Math.max(0,(ms-80)/340));
  return {
    height: .87*4*t*(1-t),
    tuck: .9*Math.sin(t*Math.PI),
    pitch: .4-t,
    compress: .74*smooth(ms/60)*(1-smooth((ms-60)/55))
      + 1.32*smooth((ms-395)/74)*(1-smooth((ms-469)/251)),
    cape: .8*smooth(ms/230)*(1-smooth((ms-380)/210))
  };
}

export function leapFrame(ms: number): JumpFrame | undefined {
  if (ms < 0 || ms > 1020) return;
  const t = Math.min(1, Math.max(0, (ms - 90) / 630));
  const lift = 4 * t * (1 - t);
  return {
    height: 9.2 * lift,
    tuck: 1.3 * smooth(t / .34) * (1 - smooth((t - .68) / .32)),
    pitch: lift * (1 - 2 * t),
    compress: .94 * smooth(ms / 75) * (1 - smooth((ms - 75) / 74))
      + 1.55 * smooth((ms - 695) / 75) * (1 - smooth((ms - 770) / 250)),
    cape: 1.4 * smooth(ms / 180) * (1 - smooth((ms - 660) / 240)),
  };
}

export function jumpStart(received: number, progress: number, previous?: number, elapsed?: number) {
  const start = received - (elapsed === undefined ? progress * duration : elapsed * 1000);
  // Keep the arc continuous through snapshot jitter. Repeated jumps start a new arc.
  return previous !== undefined && Math.abs(start - previous) < 120 ? previous : start;
}

type Style = {
  lead: number; knee: number; stride: number; lean: number; twist: number; landing: number;
  // Local shoulder pitch and outward opening for the shield and weapon sides.
  left: [number, number]; right: [number, number];
};
export const jumpStyles: Record<string, Style> = {
  deathknight: {lead:-1,knee:.37,stride:.2,lean:.22,twist:.36,landing:.19,left:[.76,.49],right:[-.75,.45]},
  warlock: {lead:1,knee:.24,stride:.13,lean:-.13,twist:-.24,landing:.12,left:[1.02,.58],right:[.64,.73]},
  warrior: { lead:-1, knee:.32, stride:.24, lean:.2, twist:-.32, landing:.17, left:[.87,.17], right:[-.52,.67] },
  hunter:  { lead:1, knee:.38, stride:.31, lean:.24, twist:.39, landing:.125, left:[-.54,.81], right:[.82,.38] },
  priest:  { lead:-1, knee:.16, stride:.1, lean:-.08, twist:-.09, landing:.08, left:[.45,.78], right:[.36,.98] },
  mage:    { lead:1, knee:.24, stride:.18, lean:-.1, twist:.27, landing:.095, left:[.28,.68], right:[1.32,.36] },
  rogue:   { lead:-1, knee:.43, stride:.29, lean:.47, twist:-.6, landing:.19, left:[.61,.64], right:[-.93,.84] },
  druid:   { lead:1, knee:.36, stride:.29, lean:.16, twist:.48, landing:.14, left:[.96,.79], right:[-.32,1.04] },
  shaman:  { lead:-1, knee:.3, stride:.22, lean:.25, twist:-.37, landing:.16, left:[1.34,.49], right:[-.25,.57] },
  paladin: { lead:1, knee:.28, stride:.19, lean:.12, twist:.28, landing:.18, left:[-.42,.61], right:[1.43,.34] },
};
