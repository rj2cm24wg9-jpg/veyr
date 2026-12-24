/**
 * WATER-01: the light on the water by what a player is to gather (engine/waymark.ts says what). When that is spent and
 * they stand by, the light runs on along the stream to the next, never far ahead: it waits for whoever follows it. When
 * they are far off, it dies down where it was and comes up there. It is each player's own: nothing is sent or saved.
 */
import { downstream, type Station } from "./river.ts";

type At = { x: number; z: number };
/** How near one must be for it to run rather than die down; how fast it runs, how far ahead at most; how often it leaves a ring. */
export const RUN = { near: 13, pace: 6, ahead: 9, lost: 24, ring: 2.4 };

export class Glimmer {
  x = 0;
  y = 0;
  z = 0;
  /** 0 out, 1 full */
  lit = 0;
  /** there is a place for it */
  on = false;
  /** how far down the stream it is while it runs, or NaN */
  along = NaN;
  private to: At | null = null;
  private rung = 0;

  get running() { return !Number.isNaN(this.along); }

  /** `water` finds the place on the water by a thing on the bank, `faceAt` how high the water stands. */
  update(dt: number, me: At, seek: At | null, line: readonly Station[], water: (at: At) => (At & { y: number }) | null, faceAt: (x: number, z: number) => number | null, ring?: (x: number, z: number) => void) {
    const off = Math.hypot(me.x - this.x, me.z - this.z);
    if (seek?.x !== this.to?.x || seek?.z !== this.to?.z) {
      if (seek && this.on && this.lit > 0 && off < (this.running ? RUN.lost : RUN.near) && water(seek)) {
        if (!this.running) { this.along = this.by(line, this).along; this.rung = this.along; }
        this.to = seek;
      } else {
        this.lit -= dt * 2;
        if (this.lit > 0) return;
        const w = seek && water(seek);
        this.to = seek;
        this.on = !!w;
        this.along = NaN;
        this.lit = 0;
        if (w) { this.x = w.x; this.y = w.y; this.z = w.z; }
        return;
      }
    }
    if (!this.on) return;
    this.lit = Math.min(1, this.lit + dt * 1.2);
    if (!this.running) return;
    const end = water(this.to!)!, goal = this.by(line, end).along, left = goal - this.along;
    if (off > RUN.lost) { this.to = null; this.along = NaN; return; } // nobody follows: down here, and up there
    // slower as it draws ahead, until it only waits
    const go = RUN.pace * Math.min(1, Math.max(0, (RUN.ahead - off) / 3)) * dt;
    this.along += Math.sign(left) * Math.min(Math.abs(left), go);
    const home = Math.abs(goal - this.along) < 0.5, p = home ? end : downstream(line, this.along), k = 1 - Math.exp(-dt * 4);
    this.x += (p.x - this.x) * k;
    this.z += (p.z - this.z) * k;
    this.y = faceAt(this.x, this.z) ?? p.y;
    if (Math.abs(this.along - this.rung) > RUN.ring) { this.rung = this.along; ring?.(this.x, this.z); }
    if (home && Math.hypot(end.x - this.x, end.z - this.z) < 0.1) { this.x = end.x; this.y = end.y; this.z = end.z; this.along = NaN; }
  }

  private by(line: readonly Station[], at: At) {
    return line.reduce((p, q) => ((q.x - at.x) ** 2 + (q.z - at.z) ** 2 < (p.x - at.x) ** 2 + (p.z - at.z) ** 2 ? q : p));
  }
}
