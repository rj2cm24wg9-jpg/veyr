/**
 * The rules of Boe's chains, with no scene in them (boe-chained.ts draws and plays them).
 *
 * Two anchor posts stand in the den and a chain runs from each to his collar.
 *  - While a post stands: his collar's pulse burns along its chain, and after a dive the chains drag him up early.
 *  - A charge that runs into a post shears it. He is stunned longer than by a wall.
 *  - Both posts down: he is loose. He turns to the whistle at the den's mouth, his back to you, and from then on
 *    every dive leaves the collar's seal open to you.
 */

/** Post centres, from the middle of the den: clear of the way in, his bed and the ball. */
export const POSTS: readonly (readonly [number, number])[] = [[-6.6, 0.6], [6.6, 0.6]];
export const POST_R = 0.38;
/** how near his charge must stop to a post to have hit it: his own 0.9 m, the post, and a stride */
const SHEAR = 0.9 + POST_R + 0.4;
/** half the width of the burning line along a chain */
export const BURN_W = 0.9;
export const BURN_DMG = 12;
/** seconds: the stun from a sheared post, his turn to the whistle, a dive's stun on the chain and off it */
export const STUN = 3, WHISTLE = 2.6, LAND_CHAINED = 1.3, LAND_LOOSE = 3.2;

export type ChainEvent =
  /** this post broke */
  | { k: "shear"; post: number }
  /** he turned to the whistle */
  | { k: "loose" }
  /** a dive ended: how long he is down, and whether the seal is open */
  | { k: "land"; t: number; open: boolean };

/** Distance from a point to the segment a-b, on the ground. */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export class Chains {
  /** true while that post stands */
  up = POSTS.map(() => true);
  private turning = false;

  get loose() {
    return !this.up.some(Boolean);
  }
  reset() {
    this.up = POSTS.map(() => true);
    this.turning = false;
  }
  fell() {
    this.up = POSTS.map(() => false);
    this.turning = false;
  }

  /** The runner calls this when his state changes; `x`,`z` are his, from the middle of the den. */
  change(prev: string, st: string, x: number, z: number): ChainEvent | null {
    if (prev === "charge" && st === "dizzy") {
      let best = -1, near = SHEAR;
      POSTS.forEach(([px, pz], i) => {
        const d = Math.hypot(px - x, pz - z);
        if (this.up[i] && d <= near) { best = i; near = d; }
      });
      if (best < 0) return null;
      this.up[best] = false;
      this.turning = this.loose;
      return { k: "shear", post: best };
    }
    if (st === "land") return { k: "land", t: this.loose ? LAND_LOOSE : LAND_CHAINED, open: this.loose };
    if (this.turning && st === "recover") {
      this.turning = false;
      return { k: "loose" };
    }
    return null;
  }

  /** The seal on the collar is open: every blow counts as from behind, on a stunned foe. */
  open(st: string, phase: number) {
    return this.loose && phase === 3 && st === "land";
  }
  /** Is somebody at x,z (from the middle of the den) on a burning chain, with him at bx,bz? */
  burns(x: number, z: number, bx: number, bz: number) {
    return POSTS.some(([px, pz], i) => this.up[i] && segDist(x, z, px, pz, bx, bz) < BURN_W);
  }

  snap(): number {
    return this.up.reduce((n, u, i) => n | (u ? 1 << i : 0), 0);
  }
  /** Takes the runner's posts. Returns the posts that broke since the last word. */
  apply(raw: unknown): number[] {
    if (typeof raw !== "number" || !Number.isInteger(raw)) return [];
    const was = this.up;
    this.up = POSTS.map((_, i) => (raw & (1 << i)) !== 0);
    return was.flatMap((u, i) => (u && !this.up[i] ? [i] : []));
  }
}
