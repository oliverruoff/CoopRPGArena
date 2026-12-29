// React to sustained pressure, not a single shader compile, tab switch or GC pause.
export class FrameBudget {
  scale = 1;
  reduced = false;
  private total = 0;
  private frames = 0;
  private slow = 0;
  private stable = 0;
  private warmup = 650;

  reset() {
    this.scale = 1;
    this.reduced = false;
    this.warmup = 650;
    this.total = this.frames = this.slow = this.stable = 0;
  }

  measure(ms: number) {
    if (ms <= 0 || ms > 500) return;
    if (this.warmup > 0) {
      this.warmup -= ms;
      return;
    }
    this.total += Math.min(ms, 100);
    this.frames++;
    if (ms > 28) this.slow++;
    if (this.total < 1150) return;
    const mean = this.total / this.frames;
    const stalls = this.slow / this.frames;
    this.total = this.frames = this.slow = 0;
    if (mean > 21.5 || stalls > .20) {
      this.stable = 0;
      this.reduced = true;
      this.scale = Math.max(.60, this.scale - (mean > 30 ? .20 : .10));
    } else if (mean < 17.9 && stalls < .04) {
      // Bring sharpness back first. Wait longer before restoring extra geometry.
      if (++this.stable >= (this.scale < 1 ? 3 : 6)) {
        this.stable = 0;
        if (this.scale < 1) this.scale = Math.min(1, this.scale + .10);
        else this.reduced = false;
      }
    } else this.stable = 0;
  }
}
