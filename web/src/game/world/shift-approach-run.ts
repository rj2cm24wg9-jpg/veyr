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
/** `id`: whose place it is, so that somebody can be seen to go in at one side of the ring and out at the other. */
export type Spot = { x: number; z: number; up?: number; id?: string };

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
  /** until somebody has crossed it, it keeps time: this long on the floor, then up by itself, and the bells again. The way
   *  over is safe from the fall to the next bell (rest + rise). After `falls` of them it stays down of its own accord */
  rest: 5.5,
  falls: 3,
  /** in at one side of the ring and out at least this far off is a crossing */
  across: 3.4,
  /** stand to a hand crank this long, within `r` of it, while the cage goes up or the bells ring, and the drum is pinned:
   *  it hangs, and comes down on nobody, for this long. As in the fight (SHIFT.crank) */
  crank: { r: 1.35, hold: 1, pin: 14 },
  /** as it lands the cage jams, and its axle glows and can be struck for this long, as in the fight (SHIFT.jam). `up`: over
   *  your head, so that you do not hide it from yourself; `end`: how far from the middle its two wheels stand;
   *  `reach`, `turn`: how near one, and how far turned from it, a blow still tells;
   *  `lands`: into a swing the blade gets there; `need`: true blows, and you have the measure of it */
  axle: { open: 2.6, up: 2.02, end: 0.9, reach: 1.5, turn: 1.1, lands: 0.16, need: 3 },
  /** struck true so often by somebody alone down here it breaks loose: up by `hop` of the shaft, shaking for `tell` (time to
   *  get out of the red), and down again in `drop` */
  loose: { tell: 1.6, hop: 0.13, drop: 0.16 },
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
export const POSTS = [{ x: -5.3, z: 57, turn: 0 }, { x: 0, z: 57, turn: Math.PI }] as const;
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
/** The hand cranks, one each side of the landing, where the fight has them (bosses/shift-below.ts CRANKS). These too go by where people stand. */
export const CRANKS: readonly Spot[] = [{ x: -7.6, z: 63 }, { x: 0.2, z: 59.7 }];
/** The trail signs in the mine: one by the first lamp, one where the tunnel leaves the Cart Hall. */
export const SIGNS: readonly Spot[] = [{ x: 1, z: 14.5 }, { x: 0.2, z: 48.5 }];
function arc(a: number, r: number) {
  return { x: LANDING.x + Math.sin(a) * r, z: LANDING.z + Math.cos(a) * r, yaw: a };
}

/** Where a rider steps out: beside the dial, and in front of the cage. */
export const MOUTH_STEP = { x: 2.8, z: 8 } as const;
export const DEEP_STEP = { x: LANDING.x, z: LANDING.z - 2 } as const;

/** sealed: held down by Bram's roots. up: hanging. tell: bells. fall. down: at rest. rise: hauled up. lower: let down with a rider.
 *  loose: struck off its axle, and about to slam down. */
export type CageState = "sealed" | "up" | "tell" | "fall" | "down" | "rise" | "lower" | "loose";
export type ShaftEvent = "wake" | "bell" | "slack" | "land" | "haul" | "wind" | "ready" | "clean" | "met" | "set" | "cross" | "pin" | "slam" | "freed";
/** Somebody else down here, with the note their game sends of what they see. */
export type Friend = Spot & { note?: unknown };
/** those a note can name: `loose` is over before it would get there */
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
  /** how often it has come down since somebody came near; and whether it has done with keeping time */
  private falls = 0;
  private held = false;
  /** 0..1: how far each crank is turned; and how long the drum stays pinned */
  readonly turned = CRANKS.map(() => 0);
  pinned = 0;
  /** it fell, and has not stirred since: not let down, nor found lying there */
  private jammed = false;
  /** how long nobody has been by */
  private idle = 0;
  /** where each of those in the ring stepped into it; null for one who was struck there, or rode */
  private went = new Map<string, Spot | null>();
  /** who has just crossed */
  crosser = "";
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

  /** Your last blow told, and there is nobody else here whose cage would not have felt it: it breaks loose. */
  loosen() {
    if (this.st !== "down" || !this.jammed) return false;
    this.go("loose");
    for (const id of this.went.keys()) this.went.set(id, null); // out of its way is not a crossing
    return true;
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
      this.held = false;
      this.falls = this.st === "down" ? 1 : 0;
      this.idle = 0;
      this.went.clear();
      this.pinned = 0;
      this.turned.fill(0);
      this.jammed = false;
    }
    if (!by && this.st !== "lower") {
      this.held = false;
      this.falls = 0;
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
          this.falls = 1;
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
    this.pinned = this.st === "up" ? Math.max(0, this.pinned - dt) : 0;
    CRANKS.forEach((c, i) => {
      const on = this.cranky && players.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < SHAFT.crank.r);
      this.turned[i] = Math.max(0, Math.min(1, this.turned[i] + (on ? dt / SHAFT.crank.hold : -dt * 0.5)));
    });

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
    } else if (this.st === "up" && !this.pinned && (near || (by && this.falls > 0 && !this.held))) { // once begun it can be watched from behind the line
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
      } else if (this.turned.includes(1)) this.pin(out);
      else {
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
        this.falls++;
        if (this.falls >= SHAFT.falls) this.held = true;
        for (const p of players) if (p.id !== undefined && under(p)) this.went.set(p.id, null);
        this.go("down");
        this.jammed = true;
      }
    } else if (this.st === "down") {
      if (this.press === 1 && !this.stale) {
        this.haul(out);
        this.wound = this.held = true;
        out.push("wind");
      } else if (this.aboard >= SHAFT.board) {
        this.haul(out);
        this.carried = true;
      } else if (by) {
        this.idle = 0;
        if (!this.held && !riders.length && this.t >= SHAFT.rest) this.haul(out);
      } else if ((this.idle += dt) > SHAFT.linger) this.haul(out);
    } else if (this.st === "loose") {
      const { tell, hop, drop } = SHAFT.loose;
      this.lift = hop * (this.t < tell ? Math.min(1, this.t / 0.2) : Math.max(0, 1 - ((this.t - tell) / drop) ** 2));
      if (this.lift === 0 && this.t > tell) {
        out.push("slam");
        this.clear = !players.some(under);
        this.stale = this.press > 0;
        this.go("down");
        // clear of it, that was its last; caught, and it keeps time until you have done it
        this.held = this.clear;
        if (this.clear && by) {
          out.push("freed");
          this.gold = 0;
        }
      }
    } else if (this.st === "lower") {
      const k = Math.min(1, this.t / SHAFT.lower);
      this.lift = 1 - k * k * (3 - 2 * k);
      if (k === 1) {
        out.push("set");
        this.clear = this.carried = this.held = true;
        this.stale = this.press > 0;
        this.go("down");
      }
    } else if (this.st === "rise") {
      // going up by itself with somebody on the treadle: they have it from here
      if (this.press === 1 && !this.held && this.falls > 0 && !this.carried) {
        this.wound = this.held = true;
        out.push("wind");
      }
      const k = Math.min(1, this.t / SHAFT.rise);
      this.lift = this.base + (1 - this.base) * k * k * (3 - 2 * k);
      if (k === 1) {
        out.push("ready");
        if (this.wound && this.clear) {
          out.push("clean");
          this.gold = 0;
        }
        this.go("up");
        if (this.turned.includes(1)) this.pin(out);
      }
    }
    this.cross(players, out);
    return out;
  }

  /** Somebody who has seen it come down, and goes over the ring from one side to the other unhurt, has the measure of it. */
  private cross(players: readonly Spot[], out: ShaftEvent[]) {
    for (const id of this.went.keys()) if (!players.some((p) => p.id === id)) this.went.delete(id);
    for (const p of players) {
      if (p.id === undefined) continue;
      if (under(p)) {
        // it stands in the way when it is down; hanging, or on its way up empty, there is a way through under it
        if (inside(p) && (this.carried || this.st === "down" || this.st === "lower")) this.went.set(p.id, null);
        else if (!this.went.has(p.id)) this.went.set(p.id, { x: p.x, z: p.z });
        continue;
      }
      const from = this.went.get(p.id);
      this.went.delete(p.id);
      if (!from || this.held || this.st === "loose" || (!this.falls && !this.pinned) || away(p) > SHAFT.near || Math.hypot(p.x - from.x, p.z - from.z) < SHAFT.across) continue;
      this.held = true;
      this.crosser = p.id;
      out.push("cross");
    }
  }

  /** What a friend who comes in now would have missed, in one small number; nothing while you are finding out yourself. */
  get note(): number | undefined {
    if (!this.seen || this.fresh < SETTLE || !STATES.includes(this.st) || this.st === "sealed") return undefined;
    const bits = [this.gold < Infinity, this.st === "rise" ? this.wound : this.held, this.clear, this.stale].reduce((n, b, i) => n + (b ? 8 << i : 0), 0);
    return STATES.indexOf(this.st) + bits + 128 * Math.min(127, Math.round(this.st === "up" ? this.pinned * 8 : this.t * 20));
  }
  /** Take things as a friend has them. False if his note is no note. */
  private take(note: unknown, out: ShaftEvent[]) {
    if (typeof note !== "number" || !Number.isInteger(note) || note < 1 || note >= 128 * 128) return false;
    const st = STATES[note & 7];
    if (!st || st === "sealed") return false;
    const had = this.gold < Infinity;
    this.go(st);
    this.t = st === "up" ? 0 : (note >> 7) / 20;
    this.pinned = st === "up" ? Math.min(SHAFT.crank.pin, (note >> 7) / 8) : 0; // hanging, its time is only of use while it is pinned
    this.seal = this.base = 0;
    this.lift = st === "up" || st === "tell" ? 1 : 0;
    this.bells = Math.min(3, Math.floor(this.t / SHAFT.stroke) + 1);
    this.gold = note & 8 ? SHAFT.wave : Infinity;
    this.held = !!(note & 16);
    this.wound = this.held && st === "rise";
    this.falls = st === "up" ? 0 : 1;
    this.clear = !!(note & 32);
    this.stale = !!(note & 64);
    if (this.stale) this.press = 1;
    this.fresh = SETTLE;
    if (note & 8 && !had) out.push("met");
    return true;
  }

  /** 0..1: how near the fall is, for the ring on the floor */
  get warn() {
    if (this.st === "loose") return Math.min(1, this.t / SHAFT.loose.tell);
    return this.st === "tell" ? Math.min(1, this.t / SHAFT.tell) : this.st === "fall" ? 1 : 0;
  }
  /** 0..1: how strongly the line you can step back over is shown: full while the bells ring, steady while the cage waits
   *  for you to go, fading as it is hauled up */
  get back() {
    if (this.st === "tell" || this.st === "fall" || this.st === "loose") return 1;
    if (this.st === "down") return 0.75;
    return this.st === "rise" ? 1 - Math.min(1, this.t / SHAFT.rise) : 0;
  }
  /** 1..0: how much is left of the time to cross in, while it keeps time; 0 when there is nothing to time */
  get window() {
    if (this.pinned) return this.pinned / SHAFT.crank.pin;
    if (this.held || !this.falls || (this.st !== "down" && this.st !== "rise")) return 0;
    return Math.max(0, 1 - ((this.st === "rise" ? SHAFT.rest : 0) + this.t) / (SHAFT.rest + SHAFT.rise));
  }
  /** 1..0: how much is left of the time to strike the axle in; 0 when it is shut */
  get axle() {
    return this.jammed ? Math.max(0, 1 - this.t / SHAFT.axle.open) : 0;
  }
  /** it has come down more than once: whoever is here has seen what it does */
  get known() {
    return this.falls > 1;
  }
  /** it has come down before, on this visit */
  get begun() {
    return this.falls > 0;
  }
  /** a crank would do something now */
  get cranky() {
    return this.st === "tell" || (this.st === "rise" && !this.carried);
  }
  /** it lies there and will not stir of itself: to have it fall again, somebody has to wind it up */
  get rests() {
    return this.st === "down" && this.held;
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
    return this.st === "down" || this.st === "sealed" || this.st === "loose";
  }
  private go(st: CageState) {
    this.jammed = false;
    this.st = st;
    this.t = 0;
  }
  private pin(out: ShaftEvent[]) {
    this.go("up");
    this.pinned = SHAFT.crank.pin;
    this.turned.fill(0);
    out.push("pin");
  }
  private haul(out: ShaftEvent[]) {
    this.base = this.lift;
    this.wound = false;
    out.push("haul");
    this.go("rise");
  }
}

const SWINGS: readonly string[] = ["light1", "light2", "light3", "heavy"];
/**
 * Your own blows at the axle. When it is open is the same for everybody, because the fall is; whether you struck it in time
 * is yours alone. Nobody else's swing is known here, so a blow changes nothing that two players would have to agree on: only
 * for somebody alone in the mine does the last of them break the cage loose (ShaftRun.loosen).
 */
export class Blows {
  /** true ones on this visit */
  n = 0;
  private was = "";
  private due = 0;
  leave() {
    this.n = this.due = 0;
    this.was = "";
  }
  /** What your blow did as it got there: rang on the open axle, or only knocked at a shut one. */
  step(dt: number, me: (Spot & { yaw: number; action?: string }) | null, axle: number, landed: boolean): "true" | "shut" | null {
    const act = me?.action && SWINGS.includes(me.action) ? me.action : "";
    if (act && act !== this.was) this.due = SHAFT.axle.lands;
    else if (!act) this.due = 0; // broken off
    this.was = act;
    if (!this.due || (this.due = Math.max(0, this.due - dt)) > 0) return null;
    if (!me || !landed || !strikes(me)) return null;
    if (!axle) return "shut";
    this.n++;
    return "true";
  }
}
/** At one of the axle's two ends, and turned to it. */
export const strikes = (p: Spot & { yaw: number }) => [-1, 1].some((s) => {
  const dx = LANDING.x - p.x, dz = LANDING.z + s * SHAFT.axle.end - p.z, off = Math.atan2(dx, dz) - p.yaw;
  return Math.hypot(dx, dz) < SHAFT.axle.reach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < SHAFT.axle.turn;
});

/** How far along the line the lamps should be lit for these people. */
const reach = (open: boolean, players: readonly Spot[]) => {
  const deep = players.reduce((a, p) => Math.max(a, p.z), -Infinity);
  return open && deep > SHAFT.from - SHAFT.ahead ? along(deep + SHAFT.ahead) : 0;
};
/** Is this spot under the cage as it lands? */
export const under = (p: Spot) => away(p) < SHAFT.r;
/** A warning, never a death: it leaves the last of your health alone. */
export const blow = (hp: number) => Math.max(0, Math.min(SHAFT.dmg, Math.ceil(hp) - 1));
