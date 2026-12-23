/**
 * The way down to the Shift Below, as plain rules: where the haulage line runs, how far its lamps have lit, and what the
 * cage is doing. No drawing and no browser, so the tests can walk it. shift-approach.ts draws it.
 *
 * Everything follows from two things every client already has: whether Bram has fallen (the world's own saved flag) and
 * where the players stand. So nothing is saved, a reload finds it as it was, and friends down here together see the same thing.
 * Whoever comes late missed how it got that way (whether the last lift was a clean one is over and done), so they take it
 * from a friend: from his `note`, one small number, when it comes with where he stands, and else from his weight on the treadle.
 */

/** `up`: how high in the shaft they are, as `lift` has it: above the floor they are in the cage. */
export type Spot = { x: number; z: number; up?: number };

/** Local to the mine. The landing is where the Shift Below comes up (bosses/shift-below.ts, SHIFT_BELOW.x and .z). */
export const LANDING = { x: -2.5, z: 61.4 } as const;

/** The lift's dial, in the Lantern Room just inside the mouth: its needle is wherever the cage is. */
export const DIAL = { x: 5, z: 9.2, r: 0.45 } as const;
/** The needle's turn from straight up, clockwise as you face it: the bottom of the shaft on the left, the top on the right. */
export const needle = (lift: number) => (lift * 2 - 1) * 1.9;

export const SHAFT = {
  /** the line starts here, in the Lantern Room, so the first lamp is in sight from the mouth */
  from: 12,
  /** the lamps wake this far ahead of whoever walks furthest down */
  ahead: 12,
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
  /** standing in the cage this long rings it up; let down with somebody in it, it takes this long, and falls on nobody */
  board: 0.8,
  lower: 3,
  /** standing on the treadle this long winds the cage up */
  press: 0.5,
  /** after a clean lift, how long the gold takes to run from the landing to the mouth */
  wave: 2.4,
  dmg: 10,
} as const;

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
/** Stand on it while the cage is down and your weight winds it up: between the red ring and the painted line, by the rails.
 *  It goes by where people stand, which every client knows, so a friend sees it work without a word being sent. */
/** (`post`: its lever, the only part that is in the way.) */
export const TREADLE = { x: 0.2, z: 54.4, post: 1, hx: 0.8, hz: 0.72 } as const;
export const onTreadle = (p: Spot) => Math.abs(p.x - TREADLE.x) < TREADLE.hx && Math.abs(p.z - TREADLE.z) < TREADLE.hz;
/** The trail signs in the mine: one by the first lamp, one where the tunnel leaves the Cart Hall. */
export const SIGNS: readonly Spot[] = [{ x: 1, z: 14.5 }, { x: 0.2, z: 48.5 }];
function arc(a: number, r: number) {
  return { x: LANDING.x + Math.sin(a) * r, z: LANDING.z + Math.cos(a) * r, yaw: a };
}

/** Where a rider steps out: beside the dial, and in front of the cage. */
export const MOUTH_STEP = { x: 2.8, z: 8 } as const;
export const DEEP_STEP = { x: LANDING.x, z: LANDING.z - 2 } as const;

/** sealed: held down by Bram's roots. up: hanging. tell: bells. fall. down: at rest. rise: hauled up. lower: let down with a rider. */
export type CageState = "sealed" | "up" | "tell" | "fall" | "down" | "rise" | "lower";
export type ShaftEvent = "wake" | "bell" | "slack" | "land" | "haul" | "wind" | "ready" | "clean" | "met" | "set";
/** Somebody else down here, with the note their game sends of what they see. */
export type Friend = Spot & { note?: unknown };
const STATES: readonly CageState[] = ["sealed", "up", "tell", "fall", "down", "rise", "lower"];
/** this long after you come in, a friend's note is still taken for the truth; after that yours is as good */
export const SETTLE = 6;

const away = (p: Spot) => Math.hypot(p.x - LANDING.x, p.z - LANDING.z);
/** In the cage: it is solid to anyone who has not stepped in to ride it, so where they stand says so to every client. */
const inside = (p: Spot) => away(p) < 0.35;
/** How far down the line somebody has come: 0 at its start, 1 at the landing. Beyond the landing is all of it. */
const RUN = LANDING.z - SHAFT.from;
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
  /** 0..1: how far the treadle is trodden down */
  press = 0;
  /** trodden down since before the cage landed: it wants a fresh step, or a friend left standing on it would wind the cage away the moment it came */
  stale = false;
  /** seconds since a clean lift: the line burns gold from then until the bells ring again, or you leave */
  gold = Infinity;
  /** this haul is somebody's work on the treadle; nobody was under the cage when it last came down */
  private wound = false;
  private clear = true;
  /** where the haul up started from */
  private base = 0;
  private bells = 0;
  /** how long somebody has been in the cage; and whether it moved with them in it, or fell on them: they have to be seen out of it to be a new rider */
  private aboard = 0;
  private carried = false;
  private seen = false;
  /** seconds down here, until what you see is settled */
  private fresh = 0;
  /** you have had sight of a friend on this visit */
  private met = false;

  /** Forget the visit (the zone was left): the next look finds the world as it stands, without playing it through. */
  leave() {
    this.seen = false;
  }

  /** `open`: Bram has fallen. `players`: everybody alive in the mine, in its own coordinates. */
  step(dt: number, open: boolean, players: readonly Spot[], friends: readonly Friend[] = []): ShaftEvent[] {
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
      this.fresh = 0;
      this.press = 0;
      this.stale = false;
      this.gold = Infinity;
      this.wound = false;
      this.aboard = 0;
      this.carried = false;
      this.clear = true;
      this.lit = 0;
      this.met = false;
    }
    if (this.fresh < SETTLE) {
      this.fresh += dt;
      // word of where friends stand can come a moment after you do: the first sight of them counts as the first look
      if (open && !this.met && friends.length) {
        this.met = true;
        const lit = reach(open, friends);
        if (this.lit === 0 && lit > 0) out.push("wake");
        this.lit = Math.max(this.lit, lit); // the lamps are lit already for whoever is further down
        if ((this.st === "up" || this.st === "tell") && friends.some((p) => away(p) < SHAFT.near)) {
          this.go("down");
          this.lift = 0;
        } else if (this.st === "up" && friends.some(onTreadle)) {
          // the cage hangs, and a friend is on the treadle: he has just wound it up
          this.gold = SHAFT.wave;
          out.push("met");
        }
      }
      if (open) for (const f of friends) if (this.take(f.note, out)) break;
    }
    this.t += dt;
    this.gold += dt;
    this.press = Math.max(0, Math.min(1, this.press + (open && players.some(onTreadle) ? dt : -dt) / SHAFT.press));
    if (this.press === 0) this.stale = false;

    // called back for a rematch or another world: the roots take it again
    if (!open && this.st !== "sealed") {
      this.go("sealed");
      this.lift = 0;
      this.gold = Infinity;
    }
    this.seal = Math.max(open ? 0 : 1, this.seal - dt / 1.6);

    const goal = reach(open, players);
    const was = this.lit;
    // the lamps run ahead of you quickly and go out behind you slowly
    this.lit = goal > was ? Math.min(goal, was + (dt * 10) / RUN) : Math.max(goal, was - (dt * 5) / RUN);
    if (was === 0 && this.lit > 0) out.push("wake");

    const riders = players.filter(inside);
    this.aboard = this.st === "down" && riders.length && !this.carried ? this.aboard + dt : 0;
    if (!riders.length) this.carried = false;

    if (this.st === "sealed" && open && this.seal <= 0) this.haul(out);
    else if ((this.st === "up" || this.st === "tell") && !this.carried && riders.some((p) => (p.up ?? 0) > 0.25)) {
      this.go("lower");
      this.gold = Infinity;
    } else if (this.st === "up" && near) {
      this.go("tell");
      this.bells = 0;
      this.gold = Infinity;
    }
    // a friend's ride is seen a moment late: the cage makes up for it, or they would be through its roof
    if (this.carried || this.st === "lower") for (const p of riders) {
      if (p.up !== undefined && (this.st === "rise" ? p.up > this.lift + 0.03 : this.st === "lower" && p.up < this.lift - 0.03)) this.t += dt * 2;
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
        this.clear = !players.some(under);
        this.stale = this.press > 0;
        this.carried = riders.length > 0;
        this.go("down");
      }
    } else if (this.st === "down") {
      if (this.press === 1 && !this.stale) {
        this.haul(out);
        this.wound = true;
        out.push("wind");
      } else if (this.aboard >= SHAFT.board) {
        this.haul(out);
        this.carried = true;
      } else if (by) this.t = 0;
      else if (this.t > SHAFT.linger) this.haul(out);
    } else if (this.st === "lower") {
      const k = Math.min(1, this.t / SHAFT.lower);
      this.lift = 1 - k * k * (3 - 2 * k);
      if (k === 1) {
        out.push("set");
        this.clear = this.carried = true;
        this.stale = this.press > 0;
        this.go("down");
      }
    } else if (this.st === "rise") {
      const k = Math.min(1, this.t / SHAFT.rise);
      this.lift = this.base + (1 - this.base) * k * k * (3 - 2 * k);
      if (k === 1) {
        out.push("ready");
        if (this.wound && this.clear) {
          out.push("clean");
          this.gold = 0;
        }
        this.go("up");
      }
    }
    return out;
  }

  /** What a friend who comes in now would have missed, in one small number; nothing while you are finding out yourself. */
  get note(): number | undefined {
    if (!this.seen || this.fresh < SETTLE || this.st === "sealed") return undefined;
    const bits = [this.gold < Infinity, this.wound, this.clear, this.stale].reduce((n, b, i) => n + (b ? 8 << i : 0), 0);
    return STATES.indexOf(this.st) + bits + 128 * Math.min(63, Math.round(this.t * 20));
  }
  /** Take things as a friend has them. False if his note is no note. */
  private take(note: unknown, out: ShaftEvent[]) {
    if (typeof note !== "number" || !Number.isInteger(note) || note < 1 || note >= 128 * 64) return false;
    const st = STATES[note & 7];
    if (!st || st === "sealed") return false;
    const had = this.gold < Infinity;
    this.go(st);
    this.t = (note >> 7) / 20;
    this.seal = this.base = 0;
    this.lift = st === "up" || st === "tell" ? 1 : 0;
    this.bells = Math.min(3, Math.floor(this.t / SHAFT.stroke) + 1);
    this.gold = note & 8 ? SHAFT.wave : Infinity;
    this.wound = !!(note & 16);
    this.clear = !!(note & 32);
    this.stale = !!(note & 64);
    if (this.stale) this.press = 1;
    this.fresh = SETTLE;
    if (note & 8 && !had) out.push("met");
    return true;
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
  /** the treadle would do something now */
  get wants() {
    return this.st === "down";
  }
  /** where the gold has got to on its way up the line: 1 at the landing, below 0 past the mouth */
  get wave() {
    return 1.05 - (1.15 * Math.min(this.gold, SHAFT.wave)) / SHAFT.wave;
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
    this.wound = false;
    out.push("haul");
    this.go("rise");
  }
}

/** How far along the line the lamps should be lit for these people. */
const reach = (open: boolean, players: readonly Spot[]) => {
  const deep = players.reduce((a, p) => Math.max(a, p.z), -Infinity);
  return open && deep > SHAFT.from - SHAFT.ahead ? along(deep + SHAFT.ahead) : 0;
};
/** Is this spot under the cage as it lands? */
export const under = (p: Spot) => away(p) < SHAFT.r;
/** A warning, never a death: it leaves the last of your health alone. */
export const blow = (hp: number) => Math.max(0, Math.min(SHAFT.dmg, Math.ceil(hp) - 1));
