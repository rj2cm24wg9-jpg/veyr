/**
 * PHYS-01: a steady clock for body motion. Bodies always move in steps of 1/60 s, however fast the screen draws, so the
 * same inputs end in the same place on every device, to within one step (about 11 cm at a sprint) for where in a step a
 * key goes down. Only motion uses it: action timers, cues and hit windows keep the
 * frame's clock. Feed it the game's scaled time, so that hit-stop and slow motion still slow bodies down.
 */
export const STEP = 1 / 60;
export const MAX_STEPS = 5;

export class FixedStep {
  private left = 0;
  /** how far the drawn frame lies between the last two steps, 0 to 1 */
  get alpha() {
    return Math.min(1, Math.max(0, this.left / STEP));
  }
  /** Runs the steps that `dt` has paid for and returns how many. Time beyond five steps is dropped, not owed. */
  advance(dt: number, run: (h: number) => void): number {
    // a broken frame time must not stop bodies for good
    if (!(dt > 0)) return 0;
    this.left += Math.min(dt, MAX_STEPS * STEP);
    let n = 0;
    // the hair's breadth keeps 3 × 1/60 equal to 1/20
    while (this.left >= STEP - 1e-9 && n < MAX_STEPS) {
      run(STEP);
      this.left -= STEP;
      n++;
    }
    if (this.left >= STEP - 1e-9) this.left = 0;
    return n;
  }
  /** after a teleport, a zone change or a respawn */
  reset() {
    this.left = 0;
  }
}
