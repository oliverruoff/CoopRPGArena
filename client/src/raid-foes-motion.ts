import type { TransformNode } from "@babylonjs/core";
import type { EnemyMotion } from "./enemy-motion";

// Sample the same event clock as the ground telegraph. A shoulder leads the
// blade on the downswing, while the implement travels past the impact point.
// All values return to neutral, even on an interrupted spell or a stun.
function rise(x: number, from: number, to: number) {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function pulse(t: number, start: number, peak: number, hold: number, end: number) {
  return rise(t, start, peak) * (1 - rise(t, hold, end));
}

export class RaidMotion {
  side = -1;
  wind = 0;
  cast = 0;
  drive = 0;
  strike = 0;
  trail = 0;
  recoil = 0;
  stun = 0;
  air = 0;
  private channel = 0;

  constructor(private readonly root: TransformNode) {
    root.metadata ??= {};
    root.metadata.articulated = true;
  }

  update(dt: number, hand?: number) {
    const event = this.root.metadata.combat as EnemyMotion | undefined;
    if (!event) {
      // The guide is a still pose. Intro shots supply a directed tilt.
      const tilt = this.root.rotation.x;
      this.cast = Math.min(1, Math.max(0, tilt / 0.19));
      this.strike = this.drive = this.trail = Math.max(0, -tilt / 0.29);
      this.wind = 0;
      return;
    }
    const { casting, release, stunned } = event;
    this.side = hand ?? (event.side < 0 ? -1 : 1);
    this.stun += ((stunned ? 1 : 0) - this.stun) * (1 - Math.exp(-19 * dt));
    this.air = event.airborne;
    const throwing = !stunned && release >= 0 && release < 1;
    const cut = casting || stunned || throwing ? -1 : event.swing;
    // Do not jump to the overhead pose when a spell is interrupted.
    const channel = !stunned && casting ? 0.71 * rise(event.cast, 0, 0.53) + 0.29 * rise(event.cast, 0.49, 0.93) : 0;
    this.channel = throwing
      ? 1 - rise(release, 0, 0.24)
      : this.channel + (channel - this.channel) * (1 - Math.exp(-24 * dt));
    this.cast = this.channel;
    this.wind = pulse(cut, 0, 0.2, 0.222, 0.388);
    this.drive = throwing ? pulse(release, 0, 0.15, 0.23, 0.91) : pulse(cut, 0.186, 0.344, 0.414, 0.861);
    this.strike = throwing ? pulse(release, 0.03, 0.22, 0.33, 0.96) : pulse(cut, 0.214, 0.39, 0.472, 0.913);
    this.trail = throwing ? pulse(release, 0.09, 0.28, 0.39, 1) : pulse(cut, 0.265, 0.446, 0.559, 1);
    this.recoil = throwing ? pulse(release, 0.35, 0.55, 0.58, 0.98) : pulse(cut, 0.424, 0.601, 0.644, 1);
  }
}
