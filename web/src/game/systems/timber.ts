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
  private readonly clock = new Clock();
  readonly at: Felled;
  private readonly ground: Ground;
  private readonly tip: (t: number) => number;
  private readonly hinge: number;

  /** `tip` gives how far over the tree has gone while it still hangs on its stump, and `hinge` how long that lasts. */
  constructor(at: Felled, ground: Ground, tip: (t: number) => number, hinge: number) {
    this.at = at; this.ground = ground; this.tip = tip; this.hinge = hinge;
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

  update(dt: number) {
    if (this.asleep) return;
    for (let n = this.clock.steps(dt); n > 0 && !this.asleep; n--) this.step();
  }

  private step() {
    const { a, b, va, vb, at } = this, h = STEP;
    if (!this.loose) {
      const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
      this.t += h;
      this.lean(this.tip(this.t));
      const down = b.y <= this.ground(b.x, b.z) + CUSHION * at.size;
      if (!down && this.t + h < this.hinge) return; // let go while it is still going over
      this.loose = true;
      va.x = (a.x - ax) / h; va.y = (a.y - ay) / h; va.z = (a.z - az) / h;
      const hard = Math.min(1, 9 / Math.hypot(b.x - bx, b.y - by, b.z - bz) * h);
      vb.x = (b.x - bx) / h * hard; vb.y = (b.y - by) / h * hard; vb.z = (b.z - bz) / h * hard;
      return;
    }
    this.free += h;
    const size = at.size, len = CROWN * size;
    // the crown gives like a spring, with most of the bounce lost in the leaves
    const floor = this.ground(b.x, b.z), sunk = floor + CUSHION * size - b.y;
    if (sunk > 0) {
      if (!this.crownHit) {
        this.crownHit = Math.max(0.1, -vb.y);
        this.spin = at.side * 1.5 + this.across() * 5;
      }
      vb.y += (150 * sunk - 13 * vb.y) * h;
      const grip = Math.exp(-5 * h);
      vb.x *= grip; vb.z *= grip;
    }
    va.y -= G * h; vb.y -= G * h;
    const px = a.x, py = a.y, pz = a.z, qx = b.x, qy = b.y, qz = b.z;
    a.x += va.x * h; a.y += va.y * h; a.z += va.z * h;
    b.x += vb.x * h; b.y += vb.y * h; b.z += vb.z * h;
    let onStump = false, touching = false;
    for (let pass = 0; pass < 3; pass++) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1, k = (d - len) / d / 2;
      a.x += dx * k; a.y += dy * k; a.z += dz * k;
      b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
      onStump = this.rest() || onStump;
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
    this.still = this.crownHit && fast < 0.05 ? this.still + h : 0;
    if (this.still > 0.12 || this.free > RESTLESS) this.asleep = true;
  }

  /** How the ground falls away to the side, as a slope. */
  private across() {
    const { fx, fz, size } = this.at, x = (this.a.x + this.b.x) / 2, z = (this.a.z + this.b.z) / 2, w = 0.8 * size;
    return (this.ground(x + fz * w, z - fx * w) - this.ground(x - fz * w, z + fx * w)) / (2 * w);
  }

  /** It rocks on its branches towards the low side, and the branches stop it going right round. */
  private rock(h: number) {
    const { fx, fz, size, side } = this.at, rest = clamp(this.across() * 1.8, -0.9, 0.9) + side * 0.12;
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
/** A cut length lying along its own x: turned `yaw`, pitched to the ground, and rolled about itself. */
export type LogBody = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; turn: number; pitch: number; roll: number; spin: number;
  size: number; age: number; still: number; asleep: boolean;
};
export const newLog = (x: number, y: number, z: number, vx: number, vy: number, vz: number, yaw: number, turn: number, size: number): LogBody =>
  ({ x, y, z, vx, vy, vz, yaw, turn, pitch: 0.5, roll: 0, spin: 5, size, age: 0, still: 0, asleep: false });

export type Walker = { x: number; y: number; z: number };
const wake = (l: LogBody) => { l.asleep = false; l.still = 0; };

/** Every loose length together, because they knock against each other. */
export class LogPile {
  private readonly clock = new Clock();
  private readonly ground: Ground;
  private readonly solid?: Solid;
  constructor(ground: Ground, solid?: Solid) { this.ground = ground; this.solid = solid; }

  update(dt: number, logs: readonly LogBody[], trees: readonly FallingTree[], walker?: Walker) {
    const n = this.clock.steps(dt);
    if (!logs.length) return;
    if (walker) for (const l of logs) this.kick(l, walker);
    for (let i = 0; i < n; i++) {
      if (logs.every((l) => l.asleep)) return;
      for (const l of logs) if (!l.asleep) this.step(l, trees);
      for (let a = 0; a < logs.length; a++) for (let b = a + 1; b < logs.length; b++) this.knock(logs[a], logs[b]);
    }
  }

  /** Walking into a log sends it rolling. */
  private kick(l: LogBody, w: Walker) {
    const dx = l.x - w.x, dz = l.z - w.z, d = Math.hypot(dx, dz), reach = 0.3 + LOG_R * l.size;
    if (d >= reach || Math.abs(l.y - w.y) > 0.5 || d < 1e-3) return;
    wake(l);
    l.age = Math.min(l.age, 1);
    const go = 1.5 - (l.vx * dx + l.vz * dz) / d;
    if (go > 0) { l.vx += (dx / d) * go; l.vz += (dz / d) * go; }
  }

  private step(l: LogBody, trees: readonly FallingTree[]) {
    const h = STEP, r = LOG_R * l.size, half = LOG_HALF * l.size;
    l.age += h;
    l.vy -= 11 * h;
    l.x += l.vx * h; l.y += l.vy * h; l.z += l.vz * h;
    l.yaw += l.turn * h; l.roll += l.spin * h;
    // along the log, and across it the way it rolls
    const ax = Math.cos(l.yaw), az = -Math.sin(l.yaw), px = -az, pz = ax;
    const g = this.ground, e1 = g(l.x + ax * half, l.z + az * half), e2 = g(l.x - ax * half, l.z - az * half);
    const floor = Math.max(g(l.x, l.z), (e1 + e2) / 2) + r;
    const down = l.y <= floor + 0.004;
    if (down) {
      l.y = floor;
      if (l.vy < 0) l.vy = l.vy < -1.4 ? -l.vy * 0.32 : 0;
      const along = (e1 - e2) / (2 * half), over = (g(l.x + px * 0.2, l.z + pz * 0.2) - g(l.x - px * 0.2, l.z - pz * 0.2)) / 0.4;
      let va = l.vx * ax + l.vz * az, vp = l.vx * px + l.vz * pz;
      // it slides badly on its side and rolls well across it; grass stops it in the end, however long the hill
      va = brake(va - G * along * h, G * 0.65 * h);
      vp = brake(vp - G * 0.66 * over * h, (1.1 + Math.max(0, l.age - 1) * 3) * h);
      l.vx = ax * va + px * vp; l.vz = az * va + pz * vp;
      l.spin += (vp / r - l.spin) * Math.min(1, 30 * h);
      if (vp === 0) l.spin = 0;
      l.turn *= Math.exp(-7 * h);
      l.pitch += (Math.atan(along) - l.pitch) * Math.min(1, 16 * h);
    }
    for (const t of trees) this.beside(l, t, r);
    if (this.solid) {
      const out = this.solid(l.x, l.z, r * 1.5), dx = out.x - l.x, dz = out.z - l.z, d = Math.hypot(dx, dz);
      if (d > 1e-4) this.push(l, dx / d, dz / d, Math.min(d, 2.5 * h));
    }
    l.still = down && Math.hypot(l.vx, l.vy, l.vz) < 0.05 && Math.abs(l.turn) < 0.12 ? l.still + h : 0;
    if (l.still > 0.1) { l.asleep = true; l.vx = l.vy = l.vz = l.turn = l.spin = 0; }
  }

  /** Moves a log out of something fixed by `d` along the flat way (nx, nz), and turns its speed back a little. */
  private push(l: LogBody, nx: number, nz: number, d: number) {
    l.x += nx * d; l.z += nz * d;
    const into = l.vx * nx + l.vz * nz;
    if (into < 0) { l.vx -= nx * into * 1.25; l.vz -= nz * into * 1.25; }
  }

  private beside(l: LogBody, t: FallingTree, r: number) {
    const { a, b, at } = t, dx = b.x - a.x, dz = b.z - a.z, flat = dx * dx + dz * dz;
    if (flat < 1) return; // still nearly upright
    const u = clamp(((l.x - a.x) * dx + (l.z - a.z) * dz) / flat, 0, TRUNK / CROWN), rt = trunkRadius(u * CROWN) * at.size;
    if (Math.abs(l.y - (a.y + (b.y - a.y) * u)) > r + rt) return;
    const ox = l.x - (a.x + dx * u), oz = l.z - (a.z + dz * u), d = Math.hypot(ox, oz), gap = r + rt - d;
    if (gap > 0 && d > 1e-4) this.push(l, ox / d, oz / d, Math.min(gap, 2.5 * STEP));
  }

  private knock(p: LogBody, q: LogBody) {
    if (p.asleep && q.asleep) return;
    const reach = (LOG_HALF + LOG_R) * (p.size + q.size);
    if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= reach) return;
    const rr = LOG_R * (p.size + q.size);
    for (const i of [-0.75, 0, 0.75]) for (const j of [-0.75, 0, 0.75]) {
      const s = i * LOG_HALF * p.size, t = j * LOG_HALF * q.size;
      let dx = p.x + Math.cos(p.yaw) * s - q.x - Math.cos(q.yaw) * t, dy = p.y - q.y, dz = p.z - Math.sin(p.yaw) * s - q.z + Math.sin(q.yaw) * t;
      let d = Math.hypot(dx, dy, dz);
      const gap = rr - d;
      if (gap <= 0.002) continue;
      if (d < 1e-4) { dx = 1; dy = dz = 0; d = 1; }
      dx /= d; dy /= d; dz /= d;
      const into = (p.vx - q.vx) * dx + (p.vy - q.vy) * dy + (p.vz - q.vz) * dz, m = Math.min(gap, 3 * STEP) / 2;
      wake(p); wake(q);
      p.x += dx * m; p.y += dy * m; p.z += dz * m; q.x -= dx * m; q.y -= dy * m; q.z -= dz * m;
      if (into < 0) {
        const k = into * 0.6;
        p.vx -= dx * k; p.vy -= dy * k; p.vz -= dz * k; q.vx += dx * k; q.vy += dy * k; q.vz += dz * k;
      }
    }
  }
}
