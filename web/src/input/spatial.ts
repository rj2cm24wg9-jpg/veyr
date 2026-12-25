// Which control the stick or D-pad moves to: the nearest one that way, straight ahead before off to the side.
export type Rect = { left: number; top: number; right: number; bottom: number };
export type Dir = "up" | "down" | "left" | "right";

/** Index of the best candidate in that direction, or -1 when there is none (the highlight then stays where it is). */
export function nearest(from: Rect, to: readonly Rect[], dir: Dir): number {
  const flat = dir === "left" || dir === "right";
  const sign = dir === "right" || dir === "down" ? 1 : -1;
  const lead = (r: Rect) => (sign > 0 ? (flat ? r.left : r.top) : -(flat ? r.right : r.bottom));
  const trail = (r: Rect) => (sign > 0 ? (flat ? r.right : r.bottom) : -(flat ? r.left : r.top));
  const mid = (r: Rect) => (flat ? (r.top + r.bottom) / 2 : (r.left + r.right) / 2);
  const lo = (r: Rect) => (flat ? r.top : r.left);
  const hi = (r: Rect) => (flat ? r.bottom : r.right);
  let best = -1;
  let score = Infinity;
  to.forEach((r, i) => {
    // it must lie ahead: a third of an overlap is allowed, for rows that touch or sit a little askew
    const slack = Math.min(trail(from) - lead(from), trail(r) - lead(r)) / 3;
    const ahead = lead(r) - trail(from);
    if (ahead < -slack - 0.5) return;
    const aside = Math.max(0, lo(r) - hi(from), lo(from) - hi(r));
    // sideways moves stay on their own row unless there is nothing else on it
    const s = Math.max(0, ahead) + aside * (flat ? 6 : 2.5) + Math.abs(mid(r) - mid(from)) * 0.15;
    if (s < score) {
      score = s;
      best = i;
    }
  });
  return best;
}

/** A held direction moves at once, waits, then repeats. */
export class Repeat {
  private dir: Dir | null = null;
  private t = 0;
  step(dir: Dir | null, dt: number): Dir | null {
    if (dir !== this.dir) {
      this.dir = dir;
      this.t = -0.36;
      return dir;
    }
    if (!dir) return null;
    this.t += dt;
    if (this.t < 0) return null;
    this.t = -0.1;
    return dir;
  }
}
