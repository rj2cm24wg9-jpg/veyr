/**
 * The Keeper of Tolls by the Kingsroad: the rules of his toll, with nothing drawn (keeper-approach.ts draws it).
 *
 * The price is two stamps: a body's weight on each of the balance's pans, long enough for him to strike one. Never crowns.
 * Whoever walks off instead owes nothing, and the pans are wiped for the next. Only where people stand decides any of it, so
 * two games in one world come to the same answer without a word between them.
 *
 * Local metres of the kingdom, +z on the yard's side of the road.
 */
export type Spot = { x: number; z: number };

/** The balance, between the road and the yard; its front is turned toward whoever comes up from the Green Gate. */
export const TOLL = { x: -113, z: 6.2, yaw: Math.atan2(-0.62, -0.78) } as const;
/** the painted board, over the road from him, so it never stands between you and the man */
export const PRICE = { x: -119.5, z: -4.4, yaw: Math.atan2(-0.85, 0.53) } as const;
export const GATE = { x: -106.4, z: 8.6, yaw: Math.PI } as const;
/** the wheel ruts, from the road to the bricks */
export const RUTS: Spot[] = [{ x: -103.2, z: 0.6 }, { x: -104.7, z: 2.2 }, { x: -105.9, z: 4.6 }, { x: -106.4, z: 8.3 }];

/** Where things hang in the balance's own space (make_keeper_toll.py). */
export const HANG = { beam: 5.2, fore: 0.55, out: 2.5, pan: 0.3, dip: 0.22, r: 0.95 } as const;
export const REACH = { heard: 27, forget: 36, price: 6.8, leave: 11, stamp: 1.1 } as const;

/** A place in the balance's space, in the kingdom's. */
export const place = (x: number, z: number, o: { x: number; z: number; yaw: number } = TOLL): Spot => ({
  x: o.x + x * Math.cos(o.yaw) + z * Math.sin(o.yaw), z: o.z - x * Math.sin(o.yaw) + z * Math.cos(o.yaw),
});
/** The two pans. */
export const PANS: readonly [Spot, Spot] = [place(-HANG.out, HANG.fore), place(HANG.out, HANG.fore)];
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
export const from = (p: Spot) => far(p, TOLL);
/** Which pan somebody stands on, or -1. */
export const panAt = (p: Spot) => PANS.findIndex((q) => far(p, q) < HANG.r);

/** Ground his toll keeps: no wheat grows on the balance, the ruts, the way to them, or before the board. */
export const kept = (x: number, z: number) => (z < 0 && z > -7 && x > -127 && x < -117.5) || (x > -121 && x < -101.5 && z > 0 && z < 10.4 && (z < 9.6 || Math.abs(x - GATE.x) < 3.2));

export type TollEvent = "hail" | "stamp0" | "stamp1" | "paid" | "back";

export class TollRun {
  st: "wait" | "offer" | "paid" = "wait";
  /** how far each stamp is struck, 0..1; at 1 it is given */
  stamp: [number, number] = [0, 0];
  /** -1 the first pan is down .. 1 the second */
  tilt = 0;
  /** seconds since it was paid, and since somebody turned back */
  since = Infinity;
  back = Infinity;
  private heard = false;

  get given() {
    return this.stamp.filter((s) => s >= 1).length;
  }
  /** Nobody is there to see: an unpaid price is asked again. A paid one stays paid. */
  leave() {
    if (this.st !== "paid") this.wipe();
    this.heard = false;
    this.back = Infinity;
    this.tilt = 0;
  }
  private wipe() {
    this.st = "wait";
    this.stamp = [0, 0];
  }

  step(dt: number, spots: Spot[]): TollEvent[] {
    const out: TollEvent[] = [];
    this.since += dt;
    this.back += dt;
    const near = spots.length ? Math.min(...spots.map(from)) : Infinity;
    if (!this.heard && near < REACH.heard) {
      this.heard = true;
      out.push("hail");
    } else if (near > REACH.forget) this.heard = false;

    const on = [0, 1].map((i) => spots.some((p) => panAt(p) === i));
    const goal = Number(on[1]) - Number(on[0]);
    this.tilt += (goal - this.tilt) * Math.min(1, dt * 7);

    if (this.st === "wait" && near < REACH.price) this.st = "offer";
    if (this.st === "offer") {
      if (near > REACH.leave) {
        this.wipe();
        this.back = 0;
        out.push("back");
        return out;
      }
      for (const i of [0, 1] as const) {
        if (this.stamp[i] >= 1) continue;
        this.stamp[i] = Math.max(0, Math.min(1, this.stamp[i] + (on[i] ? dt / REACH.stamp : -dt * 2)));
        if (this.stamp[i] >= 1) out.push(i ? "stamp1" : "stamp0");
      }
      if (this.given === 2) {
        this.st = "paid";
        this.since = 0;
        out.push("paid");
      }
    }
    return out;
  }
}
