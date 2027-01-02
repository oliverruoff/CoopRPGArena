// One clock per creature. Server warnings remain authoritative. Sample between
// snapshots so a long incantation does not have a visible 20 Hz staircase.
export class EnemyMotion {
  ability = "";
  cast = 0;
  casting = false;
  swing = -1;
  side = 1;
  release = -1;
  airborne = 0;
  stunned = false;
  private impactAt = -Infinity;
  private started = -Infinity;
  private length = 1;
  private contact?: () => void;

  attack(now: number, side: number, duration: number, onContact: () => void) {
    this.started = now;
    this.side = side;
    this.length = duration;
    this.contact = onContact;
  }

  cancel() {
    this.casting = false;
    this.impactAt = -Infinity;
    this.cast = 0;
  }

  impact(now: number, ability: string) {
    this.impactAt = now;
    this.ability = ability;
    this.casting = false;
  }

  sample(
    now: number,
    received: number,
    actor: {
      casting?: { abilityId: string; duration: number; remaining: number } | null;
      stunRemaining?: number;
      airborne?: number;
    },
  ) {
    this.stunned = (actor.stunRemaining ?? 0) > 0;
    this.airborne = actor.airborne ?? 0;
    const cast = actor.casting;
    if (this.stunned) {
      this.cancel();
      this.started = -Infinity;
      this.contact = undefined;
    } else if (cast) {
      this.ability = cast.abilityId;
      this.casting = true;
      this.cast = Math.min(
        1,
        Math.max(0, 1 - (cast.remaining - (now - received) / 1000) / Math.max(0.01, cast.duration)),
      );
      this.impactAt = -Infinity;
    } else if (this.casting) {
      // Heals and scripted raid abilities may finish without a ground impact.
      if (this.cast > 0.8) this.impact(now, this.ability);
      else this.cancel();
    }
    if (!this.casting) this.cast = 0;
    const elapsed = (now - this.impactAt) / 460;
    this.release = elapsed >= 0 && elapsed < 1 ? elapsed : -1;
    const swing = (now - this.started) / this.length;
    this.swing = swing >= 0 && swing < 1 ? swing : -1;
    if (this.contact && swing >= 0.4) {
      // Show contact once even if a slow frame skipped past the hit.
      if (swing < 1) {
        this.swing = 0.4;
        this.contact();
      }
      this.contact = undefined;
    }
  }
}
