/**
 * TIMBER-01: how cut wood moves. A felled tree comes down across its stump, sinks into its own crown, slides off,
 * drops, rocks and stops; cut lengths bounce, roll with the slope, knock against each other and lie still.
 * Plain numbers at a fixed step, so it looks the same at 20 frames a second as at 120, and what has come to rest
 * costs nothing and cannot tremble. It decides nothing about wood: the realm owns the count and the reward.
 */
export type Ground = (x: number, z: number) => number;
/** Pushes a circle out of whatever stands there (world/collide.ts). */
export type Solid = (x: number, z: number, r: number) => { x: number; z: number };
export const STEP = 1 / 120;
/** A hitch is not caught up on: a phone that stalls sees the wood pause, not jump. */
const MAX_STEPS = 12;
const G = 9.8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Slows `v` by `by` without turning it round. */
const brake = (v: number, by: number) => (Math.abs(v) <= by ? 0 : v - Math.sign(v) * by);

type P3 = { x: number; y: number; z: number };
/** How far along two straight pieces their nearest points lie (0 to 1 each), left in `near`. */
const near = { s: 0, t: 0 };
function nearest(a: P3, b: P3, c: P3, d: P3) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z;
  const wx = a.x - c.x, wy = a.y - c.y, wz = a.z - c.z;
  const uu = ux * ux + uy * uy + uz * uz || 1e-9, vv = vx * vx + vy * vy + vz * vz || 1e-9, uv = ux * vx + uy * vy + uz * vz;
  const uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz, den = uu * vv - uv * uv;
  let s = den > 1e-6 * uu * vv ? clamp((uv * vw - vv * uw) / den, 0, 1) : 0.5;
  const t = clamp((uv * s + vw) / vv, 0, 1);
  s = clamp((uv * t - uw) / uu, 0, 1);
  near.s = s; near.t = t;
}

/** Runs whole steps out of a frame's time and keeps the remainder in `bank`. */
class Clock {
  private bank = 0;
  steps(dt: number) {
    this.bank += dt;
    const n = Math.floor(this.bank / STEP + 1e-6);
    this.bank = Math.max(0, this.bank - n * STEP);
    return Math.min(n, MAX_STEPS);
  }
}

// the young tree of world/nodes.ts at size 1: trunk, stump, and the middle of a crown that gives under its weight
export const TRUNK = 4.2, CROWN = 5.7, CUSHION = 1.15, STUMP_TOP = 0.42, STUMP_R = 0.24;
export const trunkRadius = (y: number) => 0.178 - y * 0.0185;
/** Heights along the trunk that are kept out of the ground. */
const PROBES = [0, 1.4, 2.8, 4.1] as const;
/** The longest a felled tree is allowed to go on moving after it leaves the stump. */
const RESTLESS = 2.6;

export type Felled = { x: number; y: number; z: number; size: number; /** the way it goes over */ fx: number; fz: number; /** which way it rocks first: 1 or -1 */ side: number };

/**
 * The clearest way over near the one the axe asks for: a trunk should not come down through a wall or another tree.
 * Turns up to 80 degrees aside; straight away from the axe when everything is as good.
 */
export function clearFall(x: number, z: number, size: number, dx: number, dz: number, solid?: Solid): [number, number] {
  if (!solid) return [dx, dz];
  let best: [number, number] = [dx, dz], least = Infinity;
  for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]) {
    const c = Math.cos(off), s = Math.sin(off), ux = dx * c - dz * s, uz = dx * s + dz * c;
    let cost = Math.abs(off) * 0.3;
    for (let d = 0.65; d <= CROWN; d += 0.5) { // closer together than they are wide: a wall is thin
      const px = x + ux * d * size, pz = z + uz * d * size, out = solid(px, pz, 0.3 * size);
      if (Math.hypot(out.x - px, out.z - pz) > 0.02) cost += 0.55;
    }
    if (cost < least - 1e-6) { least = cost; best = [ux, uz]; }
  }
  return best;
}

const tipA: P3 = { x: 0, y: 0, z: 0 }, tipB: P3 = { x: 0, y: 0, z: 0 };
const along = (a: P3, b: P3, k: number, out: P3) => { out.x = a.x + (b.x - a.x) * k; out.y = a.y + (b.y - a.y) * k; out.z = a.z + (b.z - a.z) * k; return out; };

/** A felled tree: its butt `a` and the middle of its crown `b`, held apart by the trunk, and how far it has rolled. */
export class FallingTree {
  readonly a = { x: 0, y: 0, z: 0 };
  readonly b = { x: 0, y: 0, z: 0 };
  roll = 0;
  asleep = false;
  /** how hard the crown and the butt have each hit the ground, in m/s, once they have */
  crownHit = 0;
  buttHit = 0;
  private readonly va = { x: 0, y: 0, z: 0 };
  private readonly vb = { x: 0, y: 0, z: 0 };
  private spin = 0;
  private loose = false;
  private t = 0;
  private free = 0;
  private still = 0;
  /** the felled trunk this one lies across, if any */
  private on: FallingTree | null = null;
  private readonly clock = new Clock();
  private readonly others: () => readonly FallingTree[];
  /** the ones near enough to touch it, looked up once a frame */
  private near: readonly FallingTree[] = [];
  readonly at: Felled;
  private readonly ground: Ground;
  private readonly tip: (t: number) => number;
  private readonly hinge: number;
  private wait = 0;

  /**
   * `tip` gives how far over the tree has gone while it still hangs on its stump, and `hinge` how long that lasts.
   * `others` are the felled trees it may come down across; one that is no longer among them no longer holds it up.
   */
  constructor(at: Felled, ground: Ground, tip: (t: number) => number, hinge: number, others?: () => readonly FallingTree[]) {
    this.at = at; this.others = others ?? (() => [this]); this.ground = ground; this.tip = tip; this.hinge = hinge;
    this.lean(tip(0));
  }

  /** The trunk held at the stump's top and tipped by `k` radians. */
  private lean(k: number) {
    const { x, y, z, size, fx, fz } = this.at, s = Math.sin(k), c = Math.cos(k), pivot = STUMP_TOP * size, up = (CROWN - STUMP_TOP) * size;
    // the trunk's underside comes to bear on the stump's edge as it goes over
    const bear = trunkRadius(STUMP_TOP) * size * s;
    this.a.x = x - fx * s * pivot; this.a.y = y + bear + pivot - c * pivot; this.a.z = z - fz * s * pivot;
    this.b.x = x + fx * s * up; this.b.y = y + bear + pivot + c * up; this.b.z = z + fz * s * up;
  }

  /** Whether it still lies there, and has not begun to sink away. */
  get lies() { return this.others().includes(this); }

  update(dt: number) {
    if (this.asleep) {
      if (!this.on || (this.on.asleep && this.on.lies)) return;
      // what held it up has gone from under it, or is going
      this.on = null; this.asleep = false; this.free = this.still = 0;
    }
    this.near = this.others().filter((o) => o !== this && Math.hypot(o.at.x - this.at.x, o.at.z - this.at.z) < (CROWN + 2 * CUSHION) * (o.at.size + this.at.size));
    for (let n = this.clock.steps(dt); n > 0 && !this.asleep; n--) this.step();
  }

  private step() {
    const { a, b, va, vb, at } = this, h = STEP;
    if (!this.loose) {
      const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
      this.t += h;
      this.lean(this.tip(this.t));
      const down = b.y <= this.ground(b.x, b.z) + CUSHION * at.size || (b.y - a.y < 0.64 * CROWN * at.size && this.across(false)); // no trunk catches it before it is well over
      if (!down && this.t + h < this.hinge) return; // let go while it is still going over
      this.loose = true;
      va.x = (a.x - ax) / h; va.y = (a.y - ay) / h; va.z = (a.z - az) / h;
      const hard = Math.min(1, 9 / Math.hypot(b.x - bx, b.y - by, b.z - bz) * h);
      vb.x = (b.x - bx) / h * hard; vb.y = (b.y - by) / h * hard; vb.z = (b.z - bz) / h * hard;
      return;
    }
    // the time it is given to settle runs from when it has come down on something
    if (this.crownHit || this.on || (this.wait += h) > 2 * RESTLESS) this.free += h;
    const size = at.size, len = CROWN * size;
    // the crown gives like a spring, with most of the bounce lost in the leaves
    const floor = this.ground(b.x, b.z), sunk = floor + CUSHION * size - b.y;
    if (sunk > 0) {
      if (!this.crownHit) {
        this.crownHit = Math.max(0.1, -vb.y);
        this.spin = at.side * 1.5 + this.tiltAcross() * 5;
      }
      vb.y += (150 * sunk - 13 * vb.y) * h;
      const grip = Math.exp(-5 * h);
      vb.x *= grip; vb.z *= grip;
    }
    this.crowns(h);
    va.y -= G * h; vb.y -= G * h;
    const px = a.x, py = a.y, pz = a.z, qx = b.x, qy = b.y, qz = b.z;
    a.x += va.x * h; a.y += va.y * h; a.z += va.z * h;
    b.x += vb.x * h; b.y += vb.y * h; b.z += vb.z * h;
    let onStump = false, touching = false;
    this.on = null;
    for (let pass = 0; pass < 3; pass++) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1, k = (d - len) / d / 2;
      a.x += dx * k; a.y += dy * k; a.z += dz * k;
      b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
      onStump = this.rest() || onStump;
      this.across(true);
      for (const p of PROBES) {
        const u = p / CROWN, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
        if (this.lift(u, this.ground(x, z) + trunkRadius(p) * size)) touching ||= p === 0;
      }
    }
    const hardest = floor + CUSHION * size * 0.35;
    if (b.y < hardest) b.y = hardest;
    va.x = (a.x - px) / h; va.y = (a.y - py) / h; va.z = (a.z - pz) / h;
    vb.x = (b.x - qx) / h; vb.y = (b.y - qy) / h; vb.z = (b.z - qz) / h;
    // green wood does not spring: the stump and the branches stop the tree far more than they throw it back
    const kick = 0.8 * Math.sqrt(size);
    va.y = Math.min(va.y, kick); vb.y = Math.min(vb.y, kick);
    if (touching) {
      if (!this.buttHit) this.buttHit = Math.max(0.1, (py - a.y) / h, 0);
      const grip = Math.exp(-7 * h);
      va.x *= grip; va.z *= grip;
    }
    // the spring of the crown carries the trunk on over the stump until its butt drops clear
    if (onStump && this.crownHit && va.x * at.fx + va.z * at.fz < 1.7 * size) {
      const push = 9 * size * h;
      va.x += at.fx * push; va.z += at.fz * push; vb.x += at.fx * push; vb.z += at.fz * push;
    }
    if (this.crownHit) this.rock(h);
    if (this.free > RESTLESS * 0.6) {
      const calm = Math.exp(-6 * h);
      for (const v of [va, vb]) { v.x *= calm; v.y *= calm; v.z *= calm; }
      this.spin *= calm;
    }
    const fast = Math.max(Math.hypot(va.x, va.y, va.z), Math.hypot(vb.x, vb.y, vb.z), Math.abs(this.spin));
    this.still = (this.crownHit || this.on) && fast < 0.05 ? this.still + h : 0;
    // it does not lie still on something that is still moving
    if ((this.still > 0.12 || this.free > RESTLESS) && (!this.on || (this.on as FallingTree).asleep)) this.asleep = true;
  }

  /** Whether it bears on a felled trunk from above; and with `part`, holds it clear. The one underneath takes no notice. */
  private across(part: boolean) {
    const { a, b, at } = this;
    let hit = false;
    for (const o of this.near) {
      const k = TRUNK / CROWN;
      nearest(a, along(a, b, k, tipA), o.a, along(o.a, o.b, k, tipB));
      const u = near.s * k, w = near.t * k, reach = trunkRadius(u * CROWN) * at.size + trunkRadius(w * CROWN) * o.at.size;
      let nx = a.x + (b.x - a.x) * u - o.a.x - (o.b.x - o.a.x) * w, ny = a.y + (b.y - a.y) * u - o.a.y - (o.b.y - o.a.y) * w, nz = a.z + (b.z - a.z) * u - o.a.z - (o.b.z - o.a.z) * w;
      let d = Math.hypot(nx, ny, nz);
      if (d >= reach + 0.004 || ny < (part ? 0 : 0.5 * d)) continue;
      hit = true;
      if (!part) continue;
      this.on = o;
      if (d >= reach) continue;
      if (d < 1e-4) { nx = nz = 0; ny = d = 1; }
      const m = Math.min(reach - d, 0.1) / d / ((1 - u) ** 2 + u ** 2), ma = m * (1 - u), mb = m * u;
      a.x += nx * ma; a.y += ny * ma; a.z += nz * ma; b.x += nx * mb; b.y += ny * mb; b.z += nz * mb;
    }
    return hit;
  }

  /** A crown that comes down on another is held up by its branches, softly. */
  private crowns(h: number) {
    const { b, vb, at } = this;
    for (const o of this.near) {
      const dx = b.x - o.b.x, dy = b.y - o.b.y, dz = b.z - o.b.z, d = Math.hypot(dx, dy, dz), gap = 0.8 * CUSHION * (at.size + o.at.size) - d;
      if (gap <= 0 || dy < 0 || d < 1e-3) continue;
      const push = (40 * gap * h) / d, calm = Math.exp(-4 * h);
      vb.x = (vb.x + dx * push) * calm; vb.y = (vb.y + dy * push) * calm; vb.z = (vb.z + dz * push) * calm;
    }
  }

  /** How the ground falls away to the side, as a slope. */
  private tiltAcross() {
    const { fx, fz, size } = this.at, x = (this.a.x + this.b.x) / 2, z = (this.a.z + this.b.z) / 2, w = 0.8 * size;
    return (this.ground(x + fz * w, z - fx * w) - this.ground(x - fz * w, z + fx * w)) / (2 * w);
  }

  /** It rocks on its branches towards the low side, and the branches stop it going right round. */
  private rock(h: number) {
    const { fx, fz, size, side } = this.at, rest = clamp(this.tiltAcross() * 1.8, -0.9, 0.9) + side * 0.12;
    this.spin += (-24 * (this.roll - rest) - 2.8 * this.spin) * h;
    const turn = this.spin * h, move = -turn * 0.4 * size;
    this.roll += turn;
    this.a.x += fz * move; this.a.z -= fx * move;
    this.b.x += fz * move; this.b.z -= fx * move;
  }

  /** Raises the trunk at `u` of its length to at least `y`, sharing the lift between its ends as a rigid pole does. */
  private lift(u: number, y: number) {
    const { a, b } = this, low = y - (a.y + (b.y - a.y) * u);
    if (low <= 0) return low > -0.01;
    const w = low / ((1 - u) ** 2 + u ** 2);
    a.y += w * (1 - u); b.y += w * u;
    return true;
  }

  private rest() {
    const { a, b, at } = this, size = at.size, dx = b.x - a.x, dz = b.z - a.z, flat = dx * dx + dz * dz || 1;
    const u = clamp(((at.x - a.x) * dx + (at.z - a.z) * dz) / flat, 0, 1);
    const ox = a.x + dx * u - at.x, oz = a.z + dz * u - at.z, off = Math.hypot(ox, oz), top = at.y + (STUMP_TOP + trunkRadius(u * CROWN)) * size;
    if (off > STUMP_R * size) return false;
    if (!this.buttHit && a.y + (b.y - a.y) * u > top - 0.1 * size) return this.lift(u, top);
    // once down beside the stump it leans on its flank; it cannot get back on top
    const gap = Math.min(STUMP_R * size - off, 0.008), l = Math.sqrt(flat), side = ox * dz - oz * dx < 0 ? -1 : 1;
    const mx = (dz / l) * side * gap, mz = (-dx / l) * side * gap;
    a.x += mx; a.z += mz; b.x += mx; b.z += mz;
    return false;
  }
}

export const LOG_R = 0.12, LOG_HALF = 0.3;
/** One of the two weights a log is reckoned as: where it is, where it was a step ago, and its speed. */
type End = P3 & { ox: number; oy: number; oz: number; vx: number; vy: number; vz: number };
/**
 * A cut length. It moves as two weights on a stiff rod, so it can lie at any slant across others; what is drawn is its
 * middle, its `yaw` and `pitch` (its own x runs along it) and its `roll` about itself.
 */
export type LogBody = P3 & {
  yaw: number; pitch: number; roll: number; spin: number;
  size: number; age: number; still: number; asleep: boolean;
  /** how much of its size is left as it dwindles away: 1 until then */
  fade: number;
  /** clear of the tree it was cut from */
  clear: boolean;
  /** held up by, or against, something other than the ground */
  propped: boolean;
  /** how many things hold it up: found in this step, and in the last */
  holds: number; held: number;
  /** a trunk that is still moving bears on it */
  pressed: boolean;
  a: End; b: End;
  /** the ground under it: height at the middle and its slopes, the heights of its ends above that plane, and how hard it bears on it */
  g: { y: number; sx: number; sz: number; x: number; z: number; a: number; b: number; load: number };
};
/** The two weights sit here along the half length, which gives a rod its true reluctance to turn. */
const SEAT = 1 / Math.sqrt(3);
/** Logs meet as round-ended rods a little shorter than they are, so flat ends butt together. */
const CORE = (LOG_HALF - LOG_R * 0.5) / LOG_HALF;

export function newLog(x: number, y: number, z: number, vx: number, vy: number, vz: number, yaw: number, turn: number, size: number): LogBody {
  const pitch = 0.5, k = LOG_HALF * size * SEAT, c = Math.cos(pitch), ax = Math.cos(yaw) * c * k, ay = Math.sin(pitch) * k, az = -Math.sin(yaw) * c * k;
  const end = (s: number): End => ({ x: x + ax * s, y: y + ay * s, z: z + az * s, ox: 0, oy: 0, oz: 0, vx: vx + az * turn * s, vy, vz: vz - ax * turn * s });
  return { x, y, z, yaw, pitch, roll: 0, spin: 5, size, age: 0, still: 0, asleep: false, fade: 1, clear: false, propped: false, holds: 0, held: 0, pressed: false, a: end(1), b: end(-1), g: { y: 0, sx: 0, sz: 0, x, z, a: 0, b: 0, load: 0 } };
}

export type Walker = P3;
const big = (l: LogBody) => l.size * Math.max(0.05, l.fade);
const girth = (l: LogBody) => LOG_R * big(l);
/** How many times a step the pile is gone over until nothing overlaps. */
const PASSES = 6;
/** What a log's own weight presses it down by in one step. */
const WEIGHT = 11 * STEP * STEP;
const pa: P3 = { x: 0, y: 0, z: 0 }, pb: P3 = { x: 0, y: 0, z: 0 }, qa: P3 = { x: 0, y: 0, z: 0 }, qb: P3 = { x: 0, y: 0, z: 0 };
/** The point `s` of the half length from a log's middle. */
const spot = (l: LogBody, s: number, out: P3) => along(l.b, l.a, 0.5 + s / SEAT / 2, out);

/** Every loose length together: they roll, knock, and lie in heaps on each other and on felled trunks. */
export class LogPile {
  private readonly clock = new Clock();
  private readonly ground: Ground;
  private readonly solid?: Solid;
  private logs: readonly LogBody[] = [];
  /** felled trunks, moved evenly through a frame's steps from where they were the frame before */
  private trunks: { tree: FallingTree; from: [P3, P3]; a: P3; b: P3; moving: boolean }[] = [];
  constructor(ground: Ground, solid?: Solid) { this.ground = ground; this.solid = solid; }

  update(dt: number, logs: readonly LogBody[], felled: readonly FallingTree[], walker?: Walker) {
    const trees = felled.filter((t) => t.lies);
    const n = this.clock.steps(dt);
    if (!n) return;
    for (const l of logs) if (l.fade < 1) this.wake(l); // the heap sinks as one of it dwindles
    if (this.logs.some((l) => !logs.includes(l)) || this.trunks.some((t) => !trees.includes(t.tree)))
      for (const l of logs) if (l.propped) this.wake(l); // what it leaned on may have gone
    this.logs = logs;
    this.trunks = trees.map((tree) => {
      const was = this.trunks.find((t) => t.tree === tree), a = { ...tree.a }, b = along(tree.a, tree.b, TRUNK / CROWN, { x: 0, y: 0, z: 0 });
      const from: [P3, P3] = was ? [was.a, was.b] : [a, b];
      return { tree, from, a, b, moving: Math.hypot(from[0].x - a.x, from[0].y - a.y, from[0].z - a.z) + Math.hypot(from[1].x - b.x, from[1].y - b.y, from[1].z - b.z) > 1e-4 };
    });
    if (!logs.length) return;
    if (walker) for (const l of logs) this.kick(l, walker);
    for (let i = 1; i <= n; i++) {
      for (const t of this.trunks) if (t.moving) for (const l of logs) if (l.asleep) this.meets(l, t, i / n) && this.wake(l);
      if (logs.every((l) => l.asleep)) return;
      this.step(i / n);
    }
  }

  /** Wakes a log and everything it touches. */
  private wake(l: LogBody) {
    if (!l.asleep) { l.still = 0; return; }
    l.asleep = false; l.still = 0;
    for (const o of this.logs) if (o.asleep && Math.hypot(o.x - l.x, o.y - l.y, o.z - l.z) < (LOG_HALF + LOG_R) * (o.size + l.size) && (o.propped || l.propped)) this.wake(o);
  }

  /** Walking into a log sends it rolling. */
  private kick(l: LogBody, w: Walker) {
    const dx = l.x - w.x, dz = l.z - w.z, d = Math.hypot(dx, dz), reach = 0.3 + LOG_R * l.size;
    if (d >= reach || Math.abs(l.y - w.y) > 0.5 || d < 1e-3) return;
    this.wake(l);
    l.age = Math.min(l.age, 1);
    const go = 1.5 - ((l.a.vx + l.b.vx) * dx + (l.a.vz + l.b.vz) * dz) / 2 / d;
    if (go > 0) for (const e of [l.a, l.b]) { e.vx += (dx / d) * go; e.vz += (dz / d) * go; }
  }

  private step(part: number) {
    const h = STEP, { logs } = this;
    for (const l of logs) {
      if (l.asleep) continue;
      l.age += h;
      l.propped = l.pressed = false;
      l.held = l.holds; l.holds = 0;
      for (const e of [l.a, l.b]) {
        e.vy -= 11 * h;
        e.ox = e.x; e.oy = e.y; e.oz = e.z;
        e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
      }
      this.survey(l);
      if (this.solid) {
        let free = true;
        for (const s of [0, CORE, -CORE]) {
          const p = spot(l, s, pa), r = girth(l), out = this.solid(p.x, p.z, s ? r : r * 1.5), dx = out.x - p.x, dz = out.z - p.z, d = Math.hypot(dx, dz);
          if (d <= 1e-4) continue;
          free = false;
          // it comes off inside its own tree's girth, and leaves that by the throw it was given
          if (l.clear || l.age > 0.5) { const m = Math.min(d, 2.5 * h) / d; this.shift(l, s, dx * m, 0, dz * m); }
        }
        l.clear ||= free;
      }
    }
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < logs.length; i++) for (let j = i + 1; j < logs.length; j++) this.pair(logs[i], logs[j], !pass);
      for (const l of logs) {
        if (l.asleep) continue;
        for (const t of this.trunks) this.trunk(l, t, part, !pass);
        this.bear(l, !pass);
        this.stiffen(l);
      }
    }
    for (const l of logs) if (!l.asleep) this.finish(l);
    // a heap goes to sleep together, or something would be left leaning on a log that can still move
    for (const l of logs) if (!l.asleep && l.still > 0.1 && logs.every((o) => o === l || o.asleep || o.still > 0.1 || !this.touching(l, o))) l.asleep = true;
    for (const l of logs) if (l.asleep) for (const e of [l.a, l.b]) { e.vx = e.vy = e.vz = 0; l.spin = 0; }
  }

  /** Reads the ground under a log once a step: a plane, and how its ends stand off it. */
  private survey(l: LogBody) {
    const { a, b, g } = l, dx = a.x - b.x, dz = a.z - b.z, flat = Math.hypot(dx, dz) || 1e-6, ax = dx / flat, az = dz / flat, half = Math.max(0.05, (flat / SEAT) / 2);
    g.x = (a.x + b.x) / 2; g.z = (a.z + b.z) / 2;
    const e1 = this.ground(g.x + ax * half, g.z + az * half), e2 = this.ground(g.x - ax * half, g.z - az * half), mid = this.ground(g.x, g.z);
    const lie = (e1 - e2) / (2 * half), over = (this.ground(g.x - az * 0.2, g.z + ax * 0.2) - this.ground(g.x + az * 0.2, g.z - ax * 0.2)) / 0.4;
    g.sx = ax * lie - az * over; g.sz = az * lie + ax * over;
    g.y = mid; g.a = e1 - mid - lie * half; g.b = e2 - mid + lie * half;
    g.load = 0;
  }

  private shift(l: LogBody, s: number, x: number, y: number, z: number) {
    if (l.asleep) return;
    const u = 0.5 + s / SEAT / 2, k = 1 / (u * u + (1 - u) * (1 - u)), ka = u * k, kb = (1 - u) * k;
    l.a.x += x * ka; l.a.y += y * ka; l.a.z += z * ka;
    l.b.x += x * kb; l.b.y += y * kb; l.b.z += z * kb;
  }

  /** How readily a point of a log gives way. */
  private give(l: LogBody, s: number) {
    if (l.asleep) return 0;
    const u = 0.5 + s / SEAT / 2;
    return u * u + (1 - u) * (1 - u);
  }

  /** Lies on the ground: held out of it, sliding badly along itself and rolling well across itself. */
  private bear(l: LogBody, count: boolean) {
    const { a, b, g } = l, n = 1 / Math.hypot(1, g.sx, g.sz), r = girth(l);
    let load = 0;
    for (const s of [1, -1, 0]) {
      const p = spot(l, s, pa), off = s > 0 ? g.a : s < 0 ? g.b : 0;
      const deep = r - (p.y - (g.y + g.sx * (p.x - g.x) + g.sz * (p.z - g.z) + off)) * n;
      if (deep <= 0) continue;
      const m = deep * n;
      load += s ? deep / 4 : deep; // what this lifts its middle by
      // the give of the slope sends it downhill; a rolling log takes a third of that as spin
      this.shift(l, s, -g.sx * m * 0.7, m, -g.sz * m * 0.7);
    }
    if (!load) return;
    if (count) l.holds++;
    // it grips by its weight and what lies on it, however hard it is being lifted clear
    load = Math.min(load, Math.max(0, WEIGHT * (l.propped ? 5 : 1.3) - g.load)) * Math.min(1, (Math.hypot(a.x - b.x, a.z - b.z) / (2 * LOG_HALF * big(l) * SEAT)) ** 2); // on its end, it topples
    g.load += load;
    // grass stops it in the end, however long the hill, and sooner jammed against another
    const dx = a.x - b.x, dz = a.z - b.z, f = Math.hypot(dx, dz) || 1, ax = dx / f, az = dz / f;
    const mx = (a.x + b.x - a.ox - b.ox) / 2, mz = (a.z + b.z - a.oz - b.oz) / 2, sway = ((a.x - a.ox - b.x + b.ox) * -az + (a.z - a.oz - b.z + b.oz) * ax) / 2;
    const slide = mx * ax + mz * az, roll = mz * ax - mx * az, grass = (l.propped ? 0.3 : 0.1) + Math.max(0, l.age - 1) * 0.3;
    const s = brake(slide, load * 0.65) - slide, t = brake(roll, load * grass) - roll, w = brake(sway, load * 0.35) - sway;
    a.x += ax * s - az * (t + w); a.z += az * s + ax * (t + w);
    b.x += ax * s - az * (t - w); b.z += az * s + ax * (t - w);
  }

  private stiffen(l: LogBody) {
    const { a, b } = l, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - 2 * LOG_HALF * big(l) * SEAT) / d / 2;
    a.x -= dx * k; a.y -= dy * k; a.z -= dz * k; b.x += dx * k; b.y += dy * k; b.z += dz * k;
  }

  private touching(p: LogBody, q: LogBody) {
    if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= (LOG_HALF + LOG_R) * (p.size + q.size)) return false;
    nearest(spot(p, -CORE, pa), spot(p, CORE, pb), spot(q, -CORE, qa), spot(q, CORE, qb));
    const s = near.s, t = near.t;
    return Math.hypot(pa.x + (pb.x - pa.x) * s - qa.x - (qb.x - qa.x) * t, pa.y + (pb.y - pa.y) * s - qa.y - (qb.y - qa.y) * t, pa.z + (pb.z - pa.z) * s - qa.z - (qb.z - qa.z) * t) < girth(p) + girth(q) + 0.01;
  }

  /** Two logs: where they come nearest, and at each end, so that a log lying along another does not rock on one point. */
  private pair(p: LogBody, q: LogBody, count: boolean) {
    if ((p.asleep && q.asleep) || !this.touching(p, q)) return;
    p.propped = q.propped = true;
    if (count) { p.holds++; q.holds++; }
    const s = (near.s * 2 - 1) * CORE, t = (near.t * 2 - 1) * CORE;
    this.contact(p, s, q, t);
    for (const e of [CORE, -CORE]) {
      if (Math.abs(e - s) > 0.1) this.contact(p, e, q, this.beside(q, spot(p, e, pa)));
      if (Math.abs(e - t) > 0.1) this.contact(p, this.beside(p, spot(q, e, qa)), q, e);
    }
  }

  /** How well a log on top of something holds against a move: held up at one place only, it grips along itself but rolls off sideways. */
  private grip(l: LogBody, x: number, y: number, z: number, slip: number) {
    if (l.held > 1) return 1;
    const { a, b } = l, c = (x * (a.x - b.x) + y * (a.y - b.y) + z * (a.z - b.z)) / slip / (2 * LOG_HALF * big(l) * SEAT);
    return 0.1 + 0.9 * Math.min(1, c * c);
  }

  /** The point of a log's length nearest to `at`. */
  private beside(l: LogBody, at: P3) {
    const { a, b } = l, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, u = ((at.x - b.x) * dx + (at.y - b.y) * dy + (at.z - b.z) * dz) / (dx * dx + dy * dy + dz * dz || 1);
    return clamp((u * 2 - 1) * SEAT, -CORE, CORE);
  }

  private contact(p: LogBody, s: number, q: LogBody, t: number) {
    const a = spot(p, s, pa), b = spot(q, t, qa), rr = girth(p) + girth(q);
    let nx = a.x - b.x, ny = a.y - b.y, nz = a.z - b.z, d = Math.hypot(nx, ny, nz);
    const gap = rr - d;
    if (gap <= 0) return;
    if (d < 1e-4) { nx = nz = 0; ny = d = 1; }
    nx /= d; ny /= d; nz /= d;
    if (gap > 0.012) { if (p.asleep) this.wake(p); if (q.asleep) this.wake(q); }
    const gp = this.give(p, s), gq = this.give(q, t), sum = gp + gq, m = Math.min(gap, 0.03);
    if (!sum) return;
    this.shift(p, s, nx * m * gp / sum, ny * m * gp / sum, nz * m * gp / sum);
    this.shift(q, t, -nx * m * gq / sum, -ny * m * gq / sum, -nz * m * gq / sum);
    // bark grips bark
    const was = (l: LogBody, k: number, out: P3) => { const u = 0.5 + k / SEAT / 2; if (l.asleep) return spot(l, k, out); out.x = l.a.ox * u + l.b.ox * (1 - u); out.y = l.a.oy * u + l.b.oy * (1 - u); out.z = l.a.oz * u + l.b.oz * (1 - u); return out; };
    spot(p, s, pa); spot(q, t, qa); was(p, s, pb); was(q, t, qb);
    let mx = pa.x - pb.x - qa.x + qb.x, my = pa.y - pb.y - qa.y + qb.y, mz = pa.z - pb.z - qa.z + qb.z;
    const into = mx * nx + my * ny + mz * nz;
    mx -= nx * into; my -= ny * into; mz -= nz * into;
    const slip = Math.hypot(mx, my, mz);
    if (slip < 1e-9) return;
    const top = ny > 0.3 ? p : ny < -0.3 ? q : null;
    if (top) { const k = this.grip(top, mx, my, mz, slip); mx *= k; my *= k; mz *= k; }
    const f = Math.min(slip, m * 0.45) / slip / sum;
    this.shift(p, s, -mx * f * gp, -my * f * gp, -mz * f * gp);
    this.shift(q, t, mx * f * gq, my * f * gq, mz * f * gq);
  }

  /** Whether a felled trunk is on a log, a part of the way through its frame's move; leaves the trunk in qa and qb. */
  private meets(l: LogBody, t: LogPile["trunks"][number], part: number) {
    const far = LOG_HALF * l.size + 0.8;
    if (l.x < Math.min(t.a.x, t.b.x, t.from[1].x) - far || l.x > Math.max(t.a.x, t.b.x, t.from[1].x) + far || l.z < Math.min(t.a.z, t.b.z, t.from[1].z) - far || l.z > Math.max(t.a.z, t.b.z, t.from[1].z) + far) return false;
    along(t.from[0], t.a, part, qa); along(t.from[1], t.b, part, qb);
    if ((qb.x - qa.x) ** 2 + (qb.z - qa.z) ** 2 < 1) return false; // still nearly upright
    nearest(spot(l, -CORE, pa), spot(l, CORE, pb), qa, qb);
    const s = near.s, k = near.t;
    return Math.hypot(pa.x + (pb.x - pa.x) * s - qa.x - (qb.x - qa.x) * k, pa.y + (pb.y - pa.y) * s - qa.y - (qb.y - qa.y) * k, pa.z + (pb.z - pa.z) * s - qa.z - (qb.z - qa.z) * k) < girth(l) + trunkRadius(k * TRUNK) * t.tree.at.size + 0.004;
  }

  /** A trunk is far too heavy to be moved by a log: the log gives way, out from under it if need be. */
  private trunk(l: LogBody, t: LogPile["trunks"][number], part: number, count: boolean) {
    if (!this.meets(l, t, part)) return;
    l.propped = true;
    l.pressed ||= t.moving;
    if (count) l.holds++;
    const mid = (near.s * 2 - 1) * CORE;
    for (const s of [mid, CORE, -CORE]) {
      const p = spot(l, s, pa), dx = qb.x - qa.x, dy = qb.y - qa.y, dz = qb.z - qa.z, k = clamp(((p.x - qa.x) * dx + (p.y - qa.y) * dy + (p.z - qa.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
      let nx = p.x - qa.x - dx * k, ny = p.y - qa.y - dy * k, nz = p.z - qa.z - dz * k;
      if (ny < 0) ny *= 0.2; // underneath: aside, not into the ground
      const d = Math.hypot(p.x - qa.x - dx * k, p.y - qa.y - dy * k, p.z - qa.z - dz * k), gap = girth(l) + trunkRadius(k * TRUNK) * t.tree.at.size - d, len = Math.hypot(nx, ny, nz);
      if (gap <= 0) continue;
      if (len < 1e-4) { const f = Math.hypot(dx, dz) || 1; nx = -dz / f; ny = 0; nz = dx / f; } else { nx /= len; ny /= len; nz /= len; }
      const m = Math.min(gap, 0.03);
      this.shift(l, s, nx * m, ny * m, nz * m);
      if (t.moving || l.asleep) continue;
      const u = 0.5 + s / SEAT / 2; spot(l, s, pa);
      let mx = pa.x - l.a.ox * u - l.b.ox * (1 - u), my = pa.y - l.a.oy * u - l.b.oy * (1 - u), mz = pa.z - l.a.oz * u - l.b.oz * (1 - u);
      const into = mx * nx + my * ny + mz * nz; mx -= nx * into; my -= ny * into; mz -= nz * into;
      const slip = Math.hypot(mx, my, mz);
      if (slip > 1e-9) { const f = -Math.min(slip, m * 0.4) / slip * this.grip(l, mx, my, mz, slip); this.shift(l, s, mx * f, my * f, mz * f); }
    }
  }

  /** Speeds from what the step did, and the pose to draw. */
  private finish(l: LogBody) {
    const { a, b } = l, h = STEP, { sx, sz } = l.g, lean = Math.hypot(1, sx, sz), fell = (a.vy + b.vy - sx * (a.vx + b.vx) - sz * (a.vz + b.vz)) / 2 / lean, before = Math.max(Math.hypot(a.vx, a.vy, a.vz), Math.hypot(b.vx, b.vy, b.vz));
    const sideways = Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz), before / 2, 0.5), upward = Math.max(before, 0.5);
    for (const e of [a, b]) {
      const dx = e.x - e.ox, dy = e.y - e.oy, dz = e.z - e.oz, far = Math.hypot(dx, dy, dz), most = before * h + 0.02;
      if (far > most) { const k = most / far; e.x = e.ox + dx * k; e.y = e.oy + dy * k; e.z = e.oz + dz * k; } // under a falling trunk: hurried out, not flicked
      // and being parted from another log does not throw it
      const v = Math.hypot(dx, dz) / h, k = v > sideways ? sideways / v : 1;
      e.vx = dx / h * k; e.vy = clamp(dy / h, -upward, upward); e.vz = dz / h * k;
    }
    if (l.g.load && !l.propped && fell < -1.4) for (const e of [a, b]) {
      const up = (-fell * 0.32 - (e.vy - sx * e.vx - sz * e.vz) / lean) / lean; // off the slope, not straight up
      // and the turf takes much of the throw: logs lie about where they land, so the next comes down among them
      e.vx = e.vx * 0.55 - sx * up; e.vy += up; e.vz = e.vz * 0.55 - sz * up;
    }
    if (l.propped && l.age > 0.4) for (const e of [a, b]) { const calm = Math.exp(-2.5 * h); e.vx *= calm; e.vy *= calm; e.vz *= calm; }
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, flat = Math.hypot(dx, dz);
    l.x = (a.x + b.x) / 2; l.y = (a.y + b.y) / 2; l.z = (a.z + b.z) / 2;
    if (flat > 0.02) l.yaw = Math.atan2(-dz, dx);
    l.pitch = Math.atan2(dy, flat);
    // it turns as far as it travels
    if (l.g.load || l.propped) {
      const f = flat || 1, vp = ((a.vz + b.vz) * dx - (a.vx + b.vx) * dz) / 2 / f;
      l.spin += (vp / (LOG_R * l.size) - l.spin) * Math.min(1, 30 * h);
    }
    l.roll += l.spin * h;
    const fast = Math.max(Math.hypot(a.vx, a.vy, a.vz), Math.hypot(b.vx, b.vy, b.vz));
    l.still = (l.g.load || l.propped) && fast < 0.05 + Math.max(0, l.age - 2.5) * 0.06 && !l.pressed ? l.still + h : 0;
  }
}
