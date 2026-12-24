/**
 * Crates and barrels as rigid bodies: they slide, tip, roll, stack and come to rest. A handful at a time, stepped only
 * while something moves. Contacts are found by separating axes and solved by sequential impulses with warm starting.
 */
export type V = [number, number, number];
export type Q = [number, number, number, number];
/** `half`: a crate's half side. `half` and `r`: a barrel's half length along its own y, and its radius at the belly. */
export type Kind = { shape: "crate"; half: number; mass: number } | { shape: "barrel"; half: number; r: number; rim: number; mass: number };
export type Body = { kind: Kind; p: V; q: Q; v: V; w: V };
/** Someone walking: `x, y, z` at the feet, how fast they are going, which bodies they are taking care not to push, and which way they mean to go: a stack that way gets it at the top, at arm's length. */
export type Pusher = { x: number; y: number; z: number; vx: number; vz: number; spare?: ReadonlySet<number>; arms?: { x: number; z: number } };
export type World = {
  /** What holds up something at height y there: the ground, or a floor above it. */
  ground: (x: number, z: number, y: number) => number;
  /** Where a circle of radius r at height y may stand: walls and posts push it out. */
  solid: (x: number, z: number, r: number, y: number) => { x: number; z: number };
  hit?: (at: V, speed: number) => void;
};

const STEP = 1 / 120, ROUNDS = 10, G = 9.81, GRIP = 0.55, SLOP = 0.004, SIDES = 14;
/** Shoulder width, and the height hands and hips push between; how hard and how fast a person can shove. */
export const PUSH = { r: 0.42, low: 0.5, high: 1.35, force: 520, speed: 1.9, arms: 0.28 };
const STILL = 0.045, REST = 0.5;

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The body's own x, y and z in the world. */
export const axes = ([x, y, z, w]: Q): [V, V, V] => [
  [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
  [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
];

type Hull = { c: V; v: V[]; faces: { n: V; loop: number[] }[]; dirs: V[]; edges: [number, number][] };
const BOX_FACES = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
const BOX_EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const box = (c: V, [x, y, z]: [V, V, V], h: number): Hull => ({
  c, edges: BOX_EDGES, dirs: [x, y, z],
  v: Array.from({ length: 8 }, (_, i) => along(along(along(c, x, i & 1 ? h : -h), y, i & 2 ? h : -h), z, i & 4 ? h : -h)),
  faces: BOX_FACES.map((loop, i) => { const a = [x, y, z][i >> 1], s = i & 1 ? -1 : 1; return { loop, n: [a[0] * s, a[1] * s, a[2] * s] as V }; }),
});
/** A many-sided drum with one flat turned to face `to`: it has no spin of its own, so a barrel rolls smoothly against things. */
const drum = (c: V, y: V, h: number, r: number, to: V): Hull => {
  let x = along(sub(to, c), y, -dot(sub(to, c), y));
  if (dot(x, x) < 1e-6) x = cross(y, Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  x = unit(x);
  const z = cross(x, y), R = r / Math.cos(Math.PI / SIDES);
  const ring = (a: number) => along([x[0] * Math.cos(a), x[1] * Math.cos(a), x[2] * Math.cos(a)], z, Math.sin(a));
  const v: V[] = [], faces: Hull["faces"] = [], edges: Hull["edges"] = [], dirs: V[] = [y];
  for (let i = 0; i < SIDES; i++) {
    const o = along(c, ring(((i + 0.5) * 2 * Math.PI) / SIDES), R), j = (i + 1) % SIDES;
    v.push(along(o, y, -h), along(o, y, h));
    faces.push({ n: ring(((i + 1) * 2 * Math.PI) / SIDES), loop: [i * 2, i * 2 + 1, j * 2 + 1, j * 2] });
    edges.push([i * 2, i * 2 + 1], [i * 2, j * 2], [i * 2 + 1, j * 2 + 1]);
    if (i < SIDES / 2) dirs.push(cross(y, ring(((i + 1) * 2 * Math.PI) / SIDES)));
  }
  faces.push({ n: y, loop: v.map((_, i) => i).filter((i) => i & 1) }, { n: [-y[0], -y[1], -y[2]], loop: v.map((_, i) => i).filter((i) => !(i & 1)) });
  return { c, v, faces, edges, dirs };
};
const hull = (b: Body, to: V) => { const a = axes(b.q); return b.kind.shape === "crate" ? box(b.p, a, b.kind.half) : drum(b.p, a[1], b.kind.half, b.kind.r, to); };
const reach = (k: Kind) => (k.shape === "crate" ? k.half * 1.733 : Math.hypot(k.half, k.r));

type Touch = { p: V; d: number };
const far = (h: Hull, n: V) => { let m = -Infinity; for (const p of h.v) m = Math.max(m, dot(p, n)); return m; };

/** Where two hulls meet: the way out for `a` (from b towards a), and the points with their depths. */
export function meet(a: Hull, b: Hull): { n: V; at: Touch[] } | null {
  let best = Infinity, n: V = [0, 1, 0], from: Hull | null = null, face = 0;
  for (const [h, o] of [[a, b], [b, a]] as const) for (let i = 0; i < h.faces.length; i++) {
    const f = h.faces[i], d = dot(h.v[f.loop[0]], f.n) + far(o, [-f.n[0], -f.n[1], -f.n[2]]);
    if (d <= 0) return null;
    if (d < best - 1e-4) { best = d; from = h; face = i; }
  }
  let edge: V | null = null;
  for (const x of a.dirs) for (const y of b.dirs) {
    let e = cross(x, y);
    const l = Math.hypot(...e);
    if (l < 0.05) continue;
    e = [e[0] / l, e[1] / l, e[2] / l];
    if (dot(e, sub(a.c, b.c)) < 0) e = [-e[0], -e[1], -e[2]];
    const d = far(b, e) + far(a, [-e[0], -e[1], -e[2]]);
    if (d <= 0) return null;
    if (d < best * 0.9 - 0.003) { best = d; edge = e; }
  }
  if (edge) {
    // the two edges that cross: the ones furthest into each other
    const pick = (h: Hull, s: number) => h.edges.reduce((m, e) => (s * dot(along(h.v[e[0]], h.v[e[1]], 1), edge!) > s * dot(along(h.v[m[0]], h.v[m[1]], 1), edge!) ? e : m));
    const ea = pick(a, -1), eb = pick(b, 1), u = sub(a.v[ea[1]], a.v[ea[0]]), w = sub(b.v[eb[1]], b.v[eb[0]]), r = sub(a.v[ea[0]], b.v[eb[0]]);
    const uu = dot(u, u), uw = dot(u, w), ww = dot(w, w), k = uu * ww - uw * uw;
    if (k > 1e-9) {
      const s = Math.min(1, Math.max(0, (uw * dot(w, r) - ww * dot(u, r)) / k)), t = Math.min(1, Math.max(0, (uw * s + dot(w, r)) / ww));
      const p = along(a.v[ea[0]], u, s), q = along(b.v[eb[0]], w, t);
      return { n: edge, at: [{ p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], d: best }] };
    }
  }
  const h = from!, o = h === a ? b : a, f = h.faces[face];
  const inc = o.faces.reduce((m, g) => (dot(g.n, f.n) < dot(m.n, f.n) ? g : m));
  let poly = inc.loop.map((i) => o.v[i]);
  for (let i = 0; i < f.loop.length && poly.length; i++) {
    const p = h.v[f.loop[i]], q = h.v[f.loop[(i + 1) % f.loop.length]];
    let side = cross(sub(q, p), f.n);
    if (dot(side, sub(h.c, p)) > 0) side = [-side[0], -side[1], -side[2]];
    const next: V[] = [];
    poly.forEach((s, k) => {
      const e = poly[(k + 1) % poly.length], ds = dot(sub(s, p), side), de = dot(sub(e, p), side);
      if (ds <= 0) next.push(s);
      if (ds * de < 0) next.push(along(s, sub(e, s), ds / (ds - de)));
    });
    poly = next;
  }
  let at = poly.map((p) => ({ p, d: dot(sub(h.v[f.loop[0]], p), f.n) })).filter((t) => t.d > -0.01);
  if (at.length > 4) {
    // four that spread widest hold it as well as all of them
    const x = unit(cross(f.n, Math.abs(f.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), z = cross(f.n, x);
    at = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => at.reduce((m, t) => (i * dot(t.p, x) + j * dot(t.p, z) > i * dot(m.p, x) + j * dot(m.p, z) ? t : m))).filter((t, i, l) => l.indexOf(t) === i);
  }
  if (h === a) n = [-f.n[0], -f.n[1], -f.n[2]]; else n = f.n;
  return at.length ? { n, at } : null;
}

/** One direction at a contact: its lever on each body, how each body turns for a push along it, and the mass felt. */
type Line = { d: V; la: V; lb: V; ta: V; tb: V; m: number };
type Contact = { key: number; a: number; b: number; n: Line; t: Line; u: Line; ra: V; jn: number; jt: number; ju: number; aim: number; most: number; grip: number };
const nudge = (a: V, b: V, k: number) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; };

export class Tumble {
  /** Which are lying still: they hold the rest up, cost nothing, and stir when something moving comes against them. */
  readonly rest: boolean[];
  /** Bodies somebody else moves: they push and hold up the rest, and nothing here moves them. */
  held: boolean[];
  /** Which of those something of ours has come up against. */
  readonly met = new Set<number>();
  private quiet: number[];
  /** Where the people stood whom each was leaning on when it came to rest: it stirs when one of them goes. */
  private props: { x: number; z: number }[][];
  private acc = 0;
  private old: Contact[] = [];
  private light: number[];
  private ease: V[];
  private im: number[] = [];
  private ii: V[] = [];
  private ax: [V, V, V][] = [];
  bodies: Body[];
  private world: World;
  constructor(bodies: Body[], world: World) {
    this.bodies = bodies;
    this.world = world;
    this.held = bodies.map(() => false);
    this.rest = bodies.map(() => true);
    this.quiet = bodies.map(() => 0);
    this.props = bodies.map(() => []);
    this.light = bodies.map((b) => 1 / b.kind.mass);
    this.ease = bodies.map(({ kind: k }) => {
      if (k.shape === "crate") { const i = 1.5 / (k.mass * k.half * k.half); return [i, i, i]; } // boards, not a solid block
      const spin = 1 / (0.7 * k.mass * k.r * k.r), tip = 1 / (k.mass * (k.r * k.r * 0.35 + (k.half * k.half) / 3));
      return [tip, spin, tip];
    });
  }
  /** Whether this person is up against that one. */
  touches(i: number, who: Pusher) {
    const b = this.bodies[i];
    const arms = this.armed(b, who);
    if (Math.hypot(who.x - b.p[0], who.z - b.p[2]) > reach(b.kind) + PUSH.r + (arms ? PUSH.arms : 0)) return false;
    return !!this.shove(b, who, arms)?.at.some((t) => t.d > 0.02);
  }
  get awake() { return this.rest.some((r, i) => !r && !this.held[i]); }
  /** Stirs one, or all. */
  wake(i?: number) {
    if (i === undefined) return this.bodies.forEach((_, k) => this.wake(k));
    this.rest[i] = false;
    this.props[i] = [];
    this.quiet[i] = 0;
    this.weigh(i);
  }
  sleep(i?: number) {
    if (i === undefined) return this.bodies.forEach((_, k) => this.sleep(k));
    this.rest[i] = true;
    this.props[i] = [];
    if (!this.held[i]) Object.assign(this.bodies[i], { v: [0, 0, 0], w: [0, 0, 0] });
  }
  private weigh(i: number) {
    const still = this.held[i] || this.rest[i];
    this.im[i] = still ? 0 : this.light[i];
    this.ii[i] = still ? [0, 0, 0] : this.ease[i];
  }
  update(dt: number, who: readonly Pusher[]) {
    this.met.clear();
    this.props.forEach((on, i) => {
      if (on.length && !this.held[i] && on.some((o) => !who.some((h) => Math.hypot(h.x - o.x, h.z - o.z) < 0.05))) this.wake(i);
    });
    if (!this.awake) { this.acc = 0; this.old = []; return; }
    this.bodies.forEach((_, i) => this.weigh(i));
    this.acc += Math.min(dt, 0.05);
    for (; this.acc >= STEP && this.awake; this.acc -= STEP) this.step(who);
  }
  /** Whether something lies on it (1), or it on something (-1). */
  private on(b: Body, side: number) {
    return this.bodies.some((o) => o !== b && (o.p[1] - b.p[1]) * side > 0.35 && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.6);
  }
  private armed(b: Body, { x, z, arms }: Pusher) {
    if (!arms) return false;
    const dx = b.p[0] - x, dz = b.p[2] - z;
    return dx * arms.x + dz * arms.z > 0.6 * Math.hypot(dx, dz) && this.on(b, -1);
  }
  private shove(b: Body, who: Pusher, arms = false) {
    const mid = (PUSH.low + PUSH.high) / 2, c: V = [who.x, who.y + mid, who.z];
    return meet(hull(b, c), drum(c, [0, 1, 0], (PUSH.high - PUSH.low) / 2, PUSH.r + (arms ? PUSH.arms : 0), b.p));
  }
  private turn(i: number, t: V): V {
    const a = this.ax[i], k = this.ii[i], o: V = [0, 0, 0];
    for (let j = 0; j < 3; j++) nudge(o, a[j], dot(a[j], t) * k[j]);
    return o;
  }
  private line(a: number, b: number, d: V, ra: V, rb: V): Line {
    const la = cross(ra, d), ta = this.turn(a, la), lb: V = b < 0 ? [0, 0, 0] : cross(rb, d), tb: V = b < 0 ? lb : this.turn(b, lb);
    return { d, la, lb, ta, tb, m: 1 / (this.im[a] + dot(ta, la) + (b < 0 ? 0 : this.im[b] + dot(tb, lb))) };
  }
  private add(key: number, a: number, b: number, n: V, p: V, d: number, most = Infinity, aim = -Infinity, grip = GRIP) {
    const ra = sub(p, this.bodies[a].p), rb: V = b < 0 ? [0, 0, 0] : sub(p, this.bodies[b].p);
    const t = unit(cross(n, Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]));
    const c: Contact = { key, a, b, n: this.line(a, b, n, ra, rb), t: this.line(a, b, t, ra, rb), u: this.line(a, b, cross(n, t), ra, rb), ra, jn: 0, jt: 0, ju: 0, most, grip,
      aim: aim > -Infinity ? aim : d < 0 ? d / STEP : Math.min(1.5, (Math.max(0, d - SLOP) * 0.18) / STEP) };
    const was = most === Infinity && this.old.find((o) => o.key === key && dot(o.n.d, n) > 0.95 && Math.hypot(...sub(o.ra, ra)) < 0.04);
    if (was) { c.jn = was.jn * 0.9; c.jt = was.jt * 0.9; c.ju = was.ju * 0.9; was.key = -1; this.give(c, c.n, c.jn); this.give(c, c.t, c.jt); this.give(c, c.u, c.ju); }
    else if (most === Infinity && d > 0) {
      const v = -this.speed(c, c.n);
      if (v > 0.9) this.world.hit?.(p, v);
    }
    return c;
  }
  private give(c: Contact, l: Line, j: number) {
    if (!j) return;
    const A = this.bodies[c.a];
    nudge(A.v, l.d, j * this.im[c.a]);
    nudge(A.w, l.ta, j);
    if (c.b < 0) return;
    const B = this.bodies[c.b];
    nudge(B.v, l.d, -j * this.im[c.b]);
    nudge(B.w, l.tb, -j);
  }
  private speed(c: Contact, l: Line) {
    const A = this.bodies[c.a], v = dot(A.v, l.d) + dot(A.w, l.la);
    if (c.b < 0) return v;
    const B = this.bodies[c.b];
    return v - dot(B.v, l.d) - dot(B.w, l.lb);
  }
  /** The points a body could stand on. */
  private feet(b: Body): V[] {
    const a = axes(b.q), k = b.kind;
    if (k.shape === "crate") return box(b.p, a, k.half).v;
    const y = a[1], out: V[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) out.push(along(along(along(b.p, y, s * k.half), a[0], Math.cos(i * 0.7854) * k.rim), a[2], Math.sin(i * 0.7854) * k.rim));
    const down: V = [y[0] * y[1], y[1] * y[1] - 1, y[2] * y[1]], l = Math.hypot(...down);
    if (l > 0.1) for (const s of [-0.5, 0.5]) out.push(along(along(b.p, y, s * k.half), down, k.r / l));
    return out;
  }
  private step(who: readonly Pusher[]) {
    const all: Contact[] = [], B = this.bodies, { ground, solid } = this.world, rolls: boolean[] = [], leant: { c: Contact; i: number; x: number; z: number }[] = [], stirred: number[] = [], done: number[] = [];
    this.ax = B.map((b) => axes(b.q));
    const still = (i: number) => this.im[i] === 0, pace = B.map((b) => Math.hypot(...b.v) + Math.hypot(...b.w) * 0.35);
    B.forEach((b, i) => { if (!still(i)) b.v[1] -= G * STEP; });
    B.forEach((b, i) => {
      const R = reach(b.kind);
      for (let j = i + 1; j < B.length; j++) {
        const o = B[j];
        if ((still(i) && still(j)) || Math.hypot(...sub(b.p, o.p)) > R + reach(o.kind)) continue;
        const m = meet(hull(b, o.p), hull(o, b.p));
        if (m) for (const t of m.at) all.push(this.add(8192 + i * 64 + j, i, j, m.n, t.p, t.d));
        if (!m || still(i) === still(j)) continue;
        const [at, by] = still(i) ? [i, j] : [j, i];
        if (pace[by] <= STILL * 2) continue;
        if (this.held[at]) this.met.add(at); else stirred.push(at);
      }
      if (still(i)) return;
      const feet = this.feet(b), floor = (x: number, z: number) => ground(x, z, b.p[1]), base = floor(b.p[0], b.p[2]);
      // half over an edge it still has the edge under it
      if (b.p[1] - R < base + 0.15 || (b.p[1] - R > base + 1 && feet.some((p) => p[1] < ground(p[0], p[2], p[1]) + 0.02))) {
        const e = 0.3, fall = (d: number) => (Math.abs(d) > 1 ? 0 : d); // an edge is no slope
        const n = unit([fall(floor(b.p[0] - e, b.p[2]) - floor(b.p[0] + e, b.p[2])), 2 * e, fall(floor(b.p[0], b.p[2] - e) - floor(b.p[0], b.p[2] + e))]);
        feet.forEach((p, k) => {
          const d = (ground(p[0], p[2], p[1]) - p[1]) * n[1];
          if (d > -0.02) { all.push(this.add(i * 64 + k, i, -1, n, p, d)); if (b.kind.shape === "barrel" && k > 15) rolls[i] = true; }
        });
      }
      // walls and posts: each corner on its own, and the middle for a post between two corners
      const inner = b.kind.shape === "crate" ? b.kind.half : b.kind.rim;
      const clear = solid(b.p[0], b.p[2], R + 0.02, b.p[1]), open = Math.abs(clear.x - b.p[0]) + Math.abs(clear.z - b.p[2]) < 1e-6;
      if (!open) feet.concat([b.p]).forEach((p, k) => {
        const r = k === feet.length ? inner : 0.02, at = solid(p[0], p[2], r, p[1]), dx = at.x - p[0], dz = at.z - p[2], d = Math.hypot(dx, dz);
        if (d > 1e-4) all.push(this.add(4096 + i * 64 + k, i, -1, [dx / d, 0, dz / d], r > 0.1 ? [p[0] - (dx / d) * r, p[1], p[2] - (dz / d) * r] : p, Math.min(d, 0.2)));
      });
      for (const h of who) {
        const arms = this.armed(b, h);
        if (h.spare?.has(i) || Math.hypot(h.x - b.p[0], h.z - b.p[2]) > R + PUSH.r + (arms ? PUSH.arms : 0)) continue;
        const under = this.on(b, 1);
        if (h.arms && under && B.some((o) => this.armed(o, h) && Math.abs(o.p[1] - b.p[1]) > 0.35 && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.6 && this.shove(o, h, true))) continue;
        const m = this.shove(b, h, arms), l = m ? Math.hypot(m.n[0], m.n[2]) : 0;
        if (!m || l < 0.3) continue;
        const n: V = [m.n[0] / l, 0, m.n[2] / l], deep = Math.max(...m.at.map((t) => t.d));
        const aim = Math.min(PUSH.speed, Math.max((deep - 0.012) * 26, 0, h.vx * n[0] + h.vz * n[2]));
        // one bends to a box by itself or a barrel on its side, or it would only tip away from them; a stack is shoved at the top
        const low = (b.kind.shape === "crate" || Math.abs(this.ax[i][1][1]) < 0.7) && !under && !this.on(b, -1);
        if (deep > 0) for (const t of m.at) { const c = this.add(-2, i, -1, n, low ? [t.p[0], Math.min(t.p[1], b.p[1] + (b.kind.shape === "crate" ? 0.12 : -0.14)), t.p[2]] : t.p, t.d, (PUSH.force * STEP) / m.at.length, aim, 0.1); all.push(c); leant.push({ c, i, x: h.x, z: h.z }); }
      }
    });
    for (let k = 0; k < ROUNDS; k++) for (const c of all) {
      const jn = Math.min(c.most, Math.max(0, c.jn + (c.aim - this.speed(c, c.n)) * c.n.m));
      this.give(c, c.n, jn - c.jn);
      c.jn = jn;
      let jt = c.jt - this.speed(c, c.t) * c.t.m, ju = c.ju - this.speed(c, c.u) * c.u.m;
      const l = Math.hypot(jt, ju), f = c.grip * jn;
      if (l > f) { jt *= f / l; ju *= f / l; }
      this.give(c, c.t, jt - c.jt);
      this.give(c, c.u, ju - c.ju);
      c.jt = jt; c.ju = ju;
    }
    this.old = all;
    B.forEach((b, i) => {
      if (still(i)) return;
      // grass drags on a rolling barrel until it stops
      const spin = Math.hypot(...b.w), slow = Math.max(0, spin - (rolls[i] ? 1.9 : 0.2) * STEP) / (spin || 1);
      b.w = [b.w[0] * slow, b.w[1] * slow, b.w[2] * slow];
      b.p = along(b.p, b.v, STEP);
      const [x, y, z, w] = b.q, [a, c, d] = [b.w[0] * STEP * 0.5, b.w[1] * STEP * 0.5, b.w[2] * STEP * 0.5];
      const q: Q = [x + a * w + c * z - d * y, y + c * w + d * x - a * z, z + d * w + a * y - c * x, w - a * x - c * y - d * z], l = Math.hypot(...q);
      b.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
      this.quiet[i] = Math.max(Math.hypot(...b.v), Math.hypot(...b.w) * 0.35) < STILL ? this.quiet[i] + STEP : 0;
    });
    for (const i of stirred) this.wake(i);
    // those that touch lie down together, so that none is left leaning on one that has stopped giving way
    const joined = B.map((_, i) => i), root = (i: number): number => (joined[i] === i ? i : root(joined[i]));
    for (const c of all) if (c.b >= 0 && !still(c.a) && !still(c.b)) joined[root(c.a)] = root(c.b);
    B.forEach((_, i) => {
      if (still(i) || !B.every((_, k) => still(k) || root(k) !== root(i) || this.quiet[k] > REST)) return;
      done.push(i);
    });
    for (const i of done) { this.sleep(i); this.weigh(i); this.props[i] = leant.filter((l) => l.i === i && l.c.jn > 0); }
  }
}
