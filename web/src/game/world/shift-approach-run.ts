/**
 * The way down to the Shift Below, as plain rules: where the haulage line runs, how far its lamps have lit, and what the
 * cage is doing. No drawing and no browser, so the tests can walk it. shift-approach.ts draws it.
 *
 * Everything follows from two things every client already has: whether Bram has fallen (the world's own saved flag) and
 * where the players stand. So nothing new is saved or sent, a reload finds it as it was, and friends see the same thing.
 */

export type Spot = { x: number; z: number };

/** Local to the mine. The landing is where the Shift Below comes up (bosses/shift-below.ts, SHIFT_BELOW.x and .z). */
export const LANDING = { x: -2.5, z: 61.4 } as const;

/** The lift's dial, in the Lantern Room just inside the mouth: its needle is wherever the cage is. */
export const DIAL = { x: 5, z: 9.2, r: 0.45 } as const;
/** The needle's turn from straight up, clockwise as you face it: the bottom of the shaft on the left, the top on the right. */
export const needle = (lift: number) => (lift * 2 - 1) * 1.9;

export const SHAFT = {
  /** the line starts here, just past the Cart Hall */
  from: 47,
  /** the lamps wake this far ahead of whoever walks furthest down */
  ahead: 5,
  /** nearer than this brings the cage; further than `leave` lets it go again */
  near: 6.2,
  leave: 9,
  /** the ring on the floor, as big as the fight's own (SHIFT.drop.r) */
  r: 2.5,
  /** three bells, this far apart, and then it falls */
  stroke: 0.8,
  tell: 2.5,
  fall: 0.2,
  /** how long it waits, with nobody by, before it is hauled up, and how long that takes */
  linger: 1.5,
  rise: 3,
  dmg: 10,
} as const;

/** sealed: held down by Bram's roots. up: hanging. tell: bells. fall. down: at rest. rise: hauled up. */
const down = Math.atan(0.13); // the mine's floor falls away as it goes in (mineLayout.ts)
/** What lies flat down here is tipped by this about x, or its near half is under the floor. */
export const TIP = down;
/** The signal posts, one each side of the way in; `turn` points the arm, and its bell, over the landing. */
export const POSTS = [{ x: -5.3, z: 58.4, turn: 0 }, { x: 0.3, z: 58.4, turn: Math.PI }] as const;
/** The bell's place on its post. */
export const BELL = { out: 0.55, up: 2.2 } as const;
/** Strokes of paint just outside the ring: stand behind these. */
export const EDGE: readonly (Spot & { yaw: number })[] = Array.from({ length: 14 }, (_, i) => arc((i / 14) * Math.PI * 2, SHAFT.r + 0.3));
/** The line to step back over, on both ways out. Past it the bells stop, and a landed cage is hauled up again. */
export const LINE: readonly (Spot & { yaw: number })[] = [
  ...Array.from({ length: 11 }, (_, i) => arc(Math.PI + (i - 5) * 0.098, SHAFT.leave + 0.1)),
  ...Array.from({ length: 11 }, (_, i) => arc((i - 5) * 0.098, SHAFT.leave + 0.1)),
];
/** The short lamps at the ends of the line. */
export const MARKS: readonly Spot[] = [Math.PI - 0.55, Math.PI + 0.6, -0.6, 0.43].map((a) => arc(a, SHAFT.leave + 0.1));
function arc(a: number, r: number) {
  return { x: LANDING.x + Math.sin(a) * r, z: LANDING.z + Math.cos(a) * r, yaw: a };
}

export type CageState = "sealed" | "up" | "tell" | "fall" | "down" | "rise";
export type ShaftEvent = "wake" | "bell" | "slack" | "land" | "haul" | "ready";

const away = (p: Spot) => Math.hypot(p.x - LANDING.x, p.z - LANDING.z);
/** How far down the line somebody has come: 0 at its start, 1 at the landing. Beyond the landing is all of it. */
export const along = (z: number) => Math.max(0, Math.min(1, (z - SHAFT.from) / (LANDING.z - SHAFT.from)));

export class ShaftRun {
  st: CageState = "sealed";
  t = 0;
  /** 0 the cage is on the floor, 1 it hangs at the top */
  lift = 0;
  /** 1: Bram's roots hold it; 0: they have let go */
  seal = 1;
  /** how far along the line the lamps are lit, 0..1 */
  lit = 0;
  /** where the haul up started from */
  private base = 0;
  private bells = 0;
  private seen = false;

  /** Forget the visit (the zone was left): the next look finds the world as it stands, without playing it through. */
  leave() {
    this.seen = false;
  }

  /** `open`: Bram has fallen. `players`: everybody alive in the mine, in its own coordinates. */
  step(dt: number, open: boolean, players: readonly Spot[]): ShaftEvent[] {
    const out: ShaftEvent[] = [];
    const near = players.some((p) => away(p) < SHAFT.near);
    const by = players.some((p) => away(p) < SHAFT.leave);
    const first = !this.seen;
    this.seen = true;
    if (first) {
      this.seal = open ? 0 : 1;
      this.bells = 0;
      // somebody is already beside it (a friend, or you after a reload): it is down already, and falls on nobody
      this.go(!open ? "sealed" : near ? "down" : "up");
      this.lift = this.st === "up" ? 1 : 0;
      this.lit = 0;
    }
    this.t += dt;

    // called back for a rematch or another world: the roots take it again
    if (!open && this.st !== "sealed") {
      this.go("sealed");
      this.lift = 0;
    }
    this.seal = Math.max(open ? 0 : 1, this.seal - dt / 1.6);

    const deep = players.reduce((a, p) => Math.max(a, p.z), -Infinity);
    const goal = open && deep > SHAFT.from - SHAFT.ahead ? along(deep + SHAFT.ahead) : 0;
    const was = this.lit;
    // the lamps run ahead of you quickly and go out behind you slowly
    this.lit = goal > was ? Math.min(goal, was + dt * 0.55) : Math.max(goal, was - dt * 0.3);
    if (was === 0 && this.lit > 0) out.push("wake");

    if (this.st === "sealed" && open && this.seal <= 0) this.haul(out);
    else if (this.st === "up" && near) {
      this.go("tell");
      this.bells = 0;
    }
    if (this.st === "tell") {
      if (!by) {
        out.push("slack");
        this.go("up");
      } else {
        while (this.bells < 3 && this.t >= this.bells * SHAFT.stroke) {
          this.bells++;
          out.push("bell");
        }
        if (this.t >= SHAFT.tell) this.go("fall");
      }
    } else if (this.st === "fall") {
      this.lift = Math.max(0, 1 - (this.t / SHAFT.fall) ** 2);
      if (this.lift === 0) {
        out.push("land");
        this.go("down");
      }
    } else if (this.st === "down") {
      if (by) this.t = 0;
      else if (this.t > SHAFT.linger) this.haul(out);
    } else if (this.st === "rise") {
      const k = Math.min(1, this.t / SHAFT.rise);
      this.lift = this.base + (1 - this.base) * k * k * (3 - 2 * k);
      if (k === 1) {
        out.push("ready");
        this.go("up");
      }
    }
    return out;
  }

  /** 0..1: how near the fall is, for the ring on the floor */
  get warn() {
    return this.st === "tell" ? Math.min(1, this.t / SHAFT.tell) : this.st === "fall" ? 1 : 0;
  }
  /** 0..1: how strongly the line you can step back over is shown: full while the bells ring, steady while the cage waits
   *  for you to go, fading as it is hauled up */
  get back() {
    if (this.st === "tell" || this.st === "fall") return 1;
    if (this.st === "down") return 0.75;
    return this.st === "rise" ? 1 - Math.min(1, this.t / SHAFT.rise) : 0;
  }
  /** on the floor, so it is in your way and can be looked into */
  get landed() {
    return this.st === "down" || this.st === "sealed";
  }
  private go(st: CageState) {
    this.st = st;
    this.t = 0;
  }
  private haul(out: ShaftEvent[]) {
    this.base = this.lift;
    out.push("haul");
    this.go("rise");
  }
}

/** Is this spot under the cage as it lands? */
export const under = (p: Spot) => away(p) < SHAFT.r;
/** A warning, never a death: it leaves the last of your health alone. */
export const blow = (hp: number) => Math.max(0, Math.min(SHAFT.dmg, Math.ceil(hp) - 1));
