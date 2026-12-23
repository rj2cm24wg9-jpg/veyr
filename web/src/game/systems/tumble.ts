/**
 * Crates and barrels as rigid bodies: they slide, tip, roll, stack and come to rest. A handful at a time, stepped only
 * while something moves. Contacts are found by separating axes and solved by sequential impulses with warm starting.
 */
export type V = [number, number, number];
export type Q = [number, number, number, number];
/** `half`: a crate's half side. `half` and `r`: a barrel's half length along its own y, and its radius at the belly. */
export type Kind = { shape: "crate"; half: number; mass: number } | { shape: "barrel"; half: number; r: number; rim: number; mass: number };
export type Body = { kind: Kind; p: V; q: Q; v: V; w: V };
/** Someone walking: `x, y, z` at the feet, and how fast they are going. */
export type Pusher = { x: number; y: number; z: number; vx: number; vz: number };
export type World = {
  ground: (x: number, z: number) => number;
  /** Where a circle of radius r may stand: walls and posts push it out. */
  solid: (x: number, z: number, r: number) => { x: number; z: number };
  hit?: (at: V, speed: number) => void;
};

const STEP = 1 / 120, ROUNDS = 10, G = 9.81, GRIP = 0.55, SLOP = 0.004, SIDES = 14;
/** Shoulder width, and the height hands and hips push between; how hard and how fast a person can shove. */
export const PUSH = { r: 0.42, low: 0.35, high: 1.35, force: 520, speed: 1.9 };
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

type Contact = {
  key: number; a: number; b: number; n: V; t: V; u: V; ra: V; rb: V;
  mn: number; mt: number; mu: number; jn: number; jt: number; ju: number; aim: number; most: number; grip: number;
};

export class Tumble {
  awake = false;
  private quiet = 0;
  private acc = 0;
  private old: Contact[] = [];
  private im: number[];
  private ii: V[];
  bodies: Body[];
  private world: World;
  constructor(bodies: Body[], world: World) {
    this.bodies = bodies;
    this.world = world;
    this.im = bodies.map((b) => 1 / b.kind.mass);
    this.ii = bodies.map(({ kind: k }) => {
      if (k.shape === "crate") { const i = 1.5 / (k.mass * k.half * k.half); return [i, i, i]; } // boards, not a solid block
      const spin = 1 / (0.7 * k.mass * k.r * k.r), tip = 1 / (k.mass * (k.r * k.r * 0.35 + (k.half * k.half) / 3));
      return [tip, spin, tip];
    });
  }
  /** Whether this person is up against something. */
  touched(who: Pusher) {
    return this.bodies.some((b) => {
      if (Math.hypot(who.x - b.p[0], who.z - b.p[2]) > reach(b.kind) + PUSH.r) return false;
      const m = this.shove(b, who);
      return !!m && m.at.some((t) => t.d > 0.02);
    });
  }
  wake() { this.awake = true; this.quiet = 0; }
  sleep() {
    this.awake = false;
    this.acc = 0;
    this.old = [];
    for (const b of this.bodies) { b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
  }
  update(dt: number, who: readonly Pusher[]) {
    if (!this.awake) return;
    this.acc += Math.min(dt, 0.05);
    for (; this.acc >= STEP && this.awake; this.acc -= STEP) this.step(who);
  }
  private shove(b: Body, who: Pusher) {
    const mid = (PUSH.low + PUSH.high) / 2, c: V = [who.x, who.y + mid, who.z];
    return meet(hull(b, c), drum(c, [0, 1, 0], (PUSH.high - PUSH.low) / 2, PUSH.r, b.p));
  }
  private turn(i: number, t: V): V {
    const a = axes(this.bodies[i].q), k = this.ii[i];
    let o: V = [0, 0, 0];
    for (let j = 0; j < 3; j++) o = along(o, a[j], dot(a[j], t) * k[j]);
    return o;
  }
  private add(key: number, a: number, b: number, n: V, p: V, d: number, most = Infinity, aim = -Infinity, grip = GRIP) {
    const A = this.bodies[a], B = b < 0 ? null : this.bodies[b], ra = sub(p, A.p), rb: V = B ? sub(p, B.p) : [0, 0, 0];
    const t = unit(cross(n, Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0])), u = cross(n, t);
    const weigh = (x: V) => 1 / (this.im[a] + dot(cross(this.turn(a, cross(ra, x)), ra), x) + (B ? this.im[b] + dot(cross(this.turn(b, cross(rb, x)), rb), x) : 0));
    const c: Contact = { key, a, b, n, t, u, ra, rb, mn: weigh(n), mt: weigh(t), mu: weigh(u), jn: 0, jt: 0, ju: 0, most, grip,
      aim: aim > -Infinity ? aim : d < 0 ? d / STEP : Math.min(1.5, (Math.max(0, d - SLOP) * 0.18) / STEP) };
    const was = most === Infinity && this.old.find((o) => o.key === key && dot(o.n, n) > 0.95 && Math.hypot(...sub(o.ra, ra)) < 0.04);
    if (was) { c.jn = was.jn * 0.9; c.jt = was.jt * 0.9; c.ju = was.ju * 0.9; was.key = -1; this.give(c, n, c.jn); this.give(c, t, c.jt); this.give(c, u, c.ju); }
    else if (most === Infinity && d > 0) {
      const v = -this.speed(c, n);
      if (v > 0.9) this.world.hit?.(p, v);
    }
    return c;
  }
  private give(c: Contact, d: V, j: number) {
    const A = this.bodies[c.a];
    A.v = along(A.v, d, j * this.im[c.a]);
    A.w = along(A.w, this.turn(c.a, cross(c.ra, d)), j);
    if (c.b < 0) return;
    const B = this.bodies[c.b];
    B.v = along(B.v, d, -j * this.im[c.b]);
    B.w = along(B.w, this.turn(c.b, cross(c.rb, d)), -j);
  }
  private speed(c: Contact, d: V) {
    const A = this.bodies[c.a], B = this.bodies[c.b];
    return dot(A.v, d) + dot(cross(A.w, c.ra), d) - (B ? dot(B.v, d) + dot(cross(B.w, c.rb), d) : 0);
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
    const all: Contact[] = [], B = this.bodies, { ground, solid } = this.world, rolls: boolean[] = [];
    for (const b of B) b.v[1] -= G * STEP;
    B.forEach((b, i) => {
      const feet = this.feet(b), R = reach(b.kind), base = ground(b.p[0], b.p[2]);
      if (b.p[1] - R < base + 0.15) {
        const e = 0.3, n = unit([ground(b.p[0] - e, b.p[2]) - ground(b.p[0] + e, b.p[2]), 2 * e, ground(b.p[0], b.p[2] - e) - ground(b.p[0], b.p[2] + e)]);
        feet.forEach((p, k) => {
          const d = (ground(p[0], p[2]) - p[1]) * n[1];
          if (d > -0.02) { all.push(this.add(i * 64 + k, i, -1, n, p, d)); if (b.kind.shape === "barrel" && k > 15) rolls[i] = true; }
        });
      }
      // walls and posts: each corner on its own, and the middle for a post between two corners
      const inner = b.kind.shape === "crate" ? b.kind.half : b.kind.rim;
      feet.concat([b.p]).forEach((p, k) => {
        const r = k === feet.length ? inner : 0.02, at = solid(p[0], p[2], r), dx = at.x - p[0], dz = at.z - p[2], d = Math.hypot(dx, dz);
        if (d > 1e-4) all.push(this.add(4096 + i * 64 + k, i, -1, [dx / d, 0, dz / d], r > 0.1 ? [p[0] - (dx / d) * r, p[1], p[2] - (dz / d) * r] : p, Math.min(d, 0.2)));
      });
      for (let j = i + 1; j < B.length; j++) {
        const o = B[j];
        if (Math.hypot(...sub(b.p, o.p)) > R + reach(o.kind)) continue;
        const m = meet(hull(b, o.p), hull(o, b.p));
        if (m) for (const t of m.at) all.push(this.add(8192 + i * 64 + j, i, j, m.n, t.p, t.d));
      }
      for (const h of who) {
        if (Math.hypot(h.x - b.p[0], h.z - b.p[2]) > R + PUSH.r) continue;
        const m = this.shove(b, h), l = m ? Math.hypot(m.n[0], m.n[2]) : 0;
        if (!m || l < 0.3) continue;
        const n: V = [m.n[0] / l, 0, m.n[2] / l], deep = Math.max(...m.at.map((t) => t.d));
        const aim = Math.min(PUSH.speed, Math.max(deep * 22, h.vx * n[0] + h.vz * n[2]));
        if (deep > 0.005) for (const t of m.at) all.push(this.add(-2, i, -1, n, t.p, t.d, (PUSH.force * STEP) / m.at.length, aim, 0.1));
      }
    });
    for (let k = 0; k < ROUNDS; k++) for (const c of all) {
      const jn = Math.min(c.most, Math.max(0, c.jn + (c.aim - this.speed(c, c.n)) * c.mn));
      this.give(c, c.n, jn - c.jn);
      c.jn = jn;
      let jt = c.jt - this.speed(c, c.t) * c.mt, ju = c.ju - this.speed(c, c.u) * c.mu;
      const l = Math.hypot(jt, ju), f = c.grip * jn;
      if (l > f) { jt *= f / l; ju *= f / l; }
      this.give(c, c.t, jt - c.jt);
      this.give(c, c.u, ju - c.ju);
      c.jt = jt; c.ju = ju;
    }
    this.old = all;
    let most = 0;
    B.forEach((b, i) => {
      // grass drags on a rolling barrel until it stops
      const spin = Math.hypot(...b.w), slow = Math.max(0, spin - (rolls[i] ? 1.9 : 0.2) * STEP) / (spin || 1);
      b.w = [b.w[0] * slow, b.w[1] * slow, b.w[2] * slow];
      b.p = along(b.p, b.v, STEP);
      const [x, y, z, w] = b.q, [a, c, d] = [b.w[0] * STEP * 0.5, b.w[1] * STEP * 0.5, b.w[2] * STEP * 0.5];
      const q: Q = [x + a * w + c * z - d * y, y + c * w + d * x - a * z, z + d * w + a * y - c * x, w - a * x - c * y - d * z], l = Math.hypot(...q);
      b.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
      most = Math.max(most, Math.hypot(...b.v), Math.hypot(...b.w) * 0.35);
    });
    this.quiet = most < STILL ? this.quiet + STEP : 0;
    if (this.quiet > REST) this.sleep();
  }
}
