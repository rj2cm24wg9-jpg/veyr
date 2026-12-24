import * as THREE from "three";
import { boxUV } from "../engine/kit.ts";
import { PUSH, Tumble, axes, type Body, type Kind, type Pusher, type Q, type V } from "../systems/tumble.ts";
import type { Box, Circle, Colliders } from "./collide.ts";
import type { Ctx } from "./props.ts";

/**
 * The loose crates and barrels in the smithy's yard: lean on one and it slides, tips or rolls (systems/tumble.ts).
 *
 * They are corners of the village's own merged meshes, moved in place, so they add no draw. Nothing is saved: the yard
 * is tidy again when a world is next entered. Online, each has a keeper, whoever last put a shoulder to it or knocked
 * something into it: they work out where it goes and everybody else follows. The later `turn` wins, then the lower id,
 * so all end up with the same yard, and two players can each push their own at once.
 *
 * Keep shoving a crate or a barrel against another crate and it is heaved up on top, a barrel set on its end. It is left
 * alone there until whoever put it up lets go or steps back: the next shove brings it down.
 */
export const YARD_PROPS = { x: 12.4, z: 1.2, r: 7 } as const;
const CRATE: Kind = { shape: "crate", half: 0.325, mass: 22 };
const BARREL: Kind = { shape: "barrel", half: 0.45, r: 0.36, rim: 0.31, mass: 30 };
const spin = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const lying = (a: number): Q => { const s = Math.SQRT1_2; return [s * Math.cos(a / 2), s * Math.sin(a / 2), -s * Math.sin(a / 2), s * Math.cos(a / 2)]; };
/** `b`, then `a` about the world's own directions. */
const turned = ([x, y, z, w]: Q, [a, b, c, d]: Q): Q => [w * a + x * d + y * c - z * b, w * b - x * c + y * d + z * a, w * c + x * b - y * a + z * d, w * d - x * a - y * b - z * c];
/** x, height above the ground, z */
const TIDY: readonly [Kind, V, Q][] = [
  [CRATE, [13.8, 0.325, 2.6], spin(0.06)], [CRATE, [14.52, 0.325, 2.66], spin(-0.05)], [CRATE, [14.14, 0.975, 2.62], spin(0.3)],
  [CRATE, [12.7, 0.325, 2.9], spin(0.7)], [BARREL, [9.7, 0.45, 1.95], spin(0)], [BARREL, [11.4, 0.36, 1.75], lying(1.45)],
];
/** What props come up against that a walker does not: the smithy's stone floor, and the sack beside it. */
const FLOOR = { x0: 7.8, x1: 13.2, z0: 3.8, z1: 11.2 }, SACK = { x: 9.4, z: 2.7, r: 0.28 };
/** How far a walker sinks in before being stopped: that is the push. */
const GIVE = 0.07;
/** How long one is shoved against a crate before it goes up, how long that takes, how high it is carried over, and how near counts as against. */
const HEAVE = { after: 0.25, takes: 0.95, over: 0.12, near: 0.28 };
/** How far one reaches from its middle in a direction. */
const reach = (b: Body, x: number, y: number, z: number) => {
  const a = axes(b.q).map((v) => Math.abs(v[0] * x + v[1] * y + v[2] * z)), k = b.kind;
  return k.shape === "crate" ? (a[0] + a[1] + a[2]) * k.half : a[1] * k.half + Math.sqrt(Math.max(0, 1 - a[1] * a[1])) * k.r;
};
const BEAT = 4, ORPHAN = 1.3, TICK = 0.1;

export type YardEv = { k: "yd"; [key: string]: unknown };
type Part = { key: string; geo: THREE.BufferGeometry };
type Piece = { body: number; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; from: number; p: Float32Array; n: Float32Array };

/** One bar of a crate's frame, without the sides nobody sees. */
const bar = (w: number, h: number, x: number, y: number, side: number) => {
  const g = new THREE.BoxGeometry(w, h, 0.035).toNonIndexed(), n = g.getAttribute("normal"), keep: number[] = [];
  for (let i = 0; i < n.count; i += 3) if (n.getZ(i) * side >= 0 && Math.abs(w > h ? n.getX(i) : n.getY(i)) < 0.5) keep.push(i, i + 1, i + 2);
  g.setIndex(keep);
  return { key: "flat", geo: g.toNonIndexed().translate(x, y, side * 0.335) };
};
const paint = (geo: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex).toArray(), n = geo.getAttribute("position").count;
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3));
  return geo;
};
const shapeOf = (k: Kind): Part[] => {
  if (k.shape === "crate") return [
    { key: "planks", geo: paint(boxUV(0.65, 0.65, 0.65, 0.8, 0.8), 0xffffff) },
    ...[-1, 1].flatMap((s) => [bar(0.66, 0.07, 0, 0.29, s), bar(0.66, 0.07, 0, -0.29, s), bar(0.07, 0.52, 0.29, 0, s), bar(0.07, 0.52, -0.29, 0, s)]).map((b) => ({ ...b, geo: paint(b.geo, 0x4a3f34) })),
  ];
  const staves = new THREE.CylinderGeometry(k.rim, k.rim, k.half * 2, 12, 2), p = staves.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.01) { p.setX(i, (p.getX(i) * k.r) / k.rim); p.setZ(i, (p.getZ(i) * k.r) / k.rim); }
  staves.computeVertexNormals();
  return [
    { key: "planks", geo: paint(staves, 0xd0c0a8) },
    ...[-0.29, 0.29].map((y) => ({ key: "metal", geo: paint(new THREE.CylinderGeometry(0.337, 0.337, 0.055, 12, 1, true).translate(0, y, 0), 0x55595e) })),
  ];
};

type Pose = { p: V; q: Q };
/** Who works one of them out, and how fresh that is. `goal` is where its keeper last said it was, `left` how long since they had a shoulder to it. */
type Claim = { turn: number; keeper: string; moving: boolean; heard: number; sent: number; left: number; tell: boolean; again: boolean; goal: Pose | null };
const unclaimed = (): Claim => ({ turn: 0, keeper: "", moving: false, heard: 99, sent: 99, left: 0, tell: false, again: false, goal: null });
/** Turns run round and round, so that no message can use them up. */
const later = (a: number, b: number) => b === 0 || ((a - b) | 0) > 0;

export class YardProps {
  readonly tumble: Tumble;
  private col: Colliders;
  private ground: (x: number, z: number) => number;
  private base: number;
  private pieces: Piece[] = [];
  private parts: { body: number; key: string; pos: Float32Array; nor: Float32Array }[] = [];
  private stops: { c: Circle; b: Box; lies: boolean }[];
  private asking = false;
  private was = new Map<string, { x: number; z: number }>();
  readonly claims: Claim[] = TIDY.map(unclaimed);
  private room: unknown;
  /** What this player is heaving up, the crate it goes on, and where it was. */
  private lift: { i: number; on: number; t: number; p: V; q: Q; to: { x: number; z: number } } | null = null;
  private strain = 0;
  private begun: { i: number; on: number } | null = null;
  private spare = new Set<number>();
  private eased = 0;
  /** Has knocked something off with this walk: nothing goes up again until they let go. */
  private spent = false;
  private loud = 0;
  private lastHit = 0;
  /** Something knocked, at this loudness (0 to 1). */
  knocked: (at: { x: number; y: number; z: number }, vol: number) => void = () => {};

  constructor(ctx: Pick<Ctx, "col" | "h"> & Partial<Ctx>) {
    this.col = ctx.col;
    this.ground = ctx.h;
    this.base = ctx.h(YARD_PROPS.x, YARD_PROPS.z);
    const bodies = this.tidy();
    this.tumble = new Tumble(bodies, { ground: ctx.h, solid: (x, z, r) => this.solid(x, z, r), hit: (at, v) => this.hit(at, v) });
    bodies.forEach((b, body) => {
      if (!ctx.batch || !ctx.M) return;
      for (const { key, geo } of shapeOf(b.kind)) {
        this.parts.push({ body, key, pos: Float32Array.from(geo.getAttribute("position").array), nor: Float32Array.from(geo.getAttribute("normal").array) });
        const [x, y, z] = axes(b.q);
        geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...b.p));
        ctx.batch.add(key, ctx.M[key as keyof typeof ctx.M], geo);
        this.first.push(Array.from(geo.getAttribute("position").array.slice(0, 9)));
      }
    });
    // registered over the whole yard once, then moved about inside it
    const all = YARD_PROPS.r * 2;
    this.stops = bodies.map(() => {
      const s = { lies: false } as { c: Circle; b: Box; lies: boolean };
      s.c = ctx.col.circle(YARD_PROPS.x, YARD_PROPS.z, YARD_PROPS.r + 1, () => !this.asking && !s.lies);
      s.b = ctx.col.box(YARD_PROPS.x, YARD_PROPS.z, all, all, 0, () => !this.asking && s.lies);
      return s;
    });
    this.block();
  }
  private first: number[][] = [];
  private tidy() {
    return TIDY.map(([kind, p, q]): Body => ({ kind, p: [p[0], this.ground(p[0], p[2]) + p[1], p[2]], q: [...q], v: [0, 0, 0], w: [0, 0, 0] }));
  }
  /** Another world, or this one entered afresh, starts with a tidy yard. */
  enter(room: unknown) {
    if (room === this.room) return;
    this.room = room;
    if (!this.claims.some((c) => c.turn)) return;
    this.tidy().forEach((b, i) => { Object.assign(this.tumble.bodies[i], b); this.claims[i] = unclaimed(); });
    this.tumble.sleep();
    this.tumble.met.clear();
    this.lift = null;
    this.strain = 0;
    this.begun = null;
    this.spent = false;
    this.spare.clear();
    this.was.clear();
    this.block();
    this.draw();
  }

  /** Finds its corners again in the meshes they were merged into. */
  bind(meshes: readonly THREE.Mesh[]) {
    const after = new Map<THREE.Mesh, number>();
    this.parts.forEach((part, i) => {
      const f = this.first[i];
      for (const m of meshes) {
        if (m.name !== part.key) continue;
        const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute, a = pos.array;
        let from = -1;
        for (let k = after.get(m) ?? 0; k + 9 <= a.length && from < 0; k += 3) if (f.every((v, j) => a[k + j] === v)) from = k;
        if (from < 0) continue;
        after.set(m, from + part.pos.length);
        const nor = m.geometry.getAttribute("normal") as THREE.BufferAttribute;
        pos.setUsage(THREE.DynamicDrawUsage);
        nor.setUsage(THREE.DynamicDrawUsage);
        this.pieces.push({ body: part.body, pos, nor, from, p: part.pos, n: part.nor });
        m.geometry.computeBoundingSphere();
        const s = m.geometry.boundingSphere!, need = s.center.distanceTo(new THREE.Vector3(YARD_PROPS.x, this.base, YARD_PROPS.z)) + YARD_PROPS.r + 1;
        s.radius = Math.max(s.radius, need);
        break;
      }
    });
    if (this.pieces.length !== this.parts.length) throw new Error("yard props: not in the village's meshes");
  }

  private solid(x: number, z: number, r: number) {
    this.asking = true;
    const p = this.col.resolve(x, z, r);
    this.asking = false;
    const { x0, x1, z0, z1 } = FLOOR;
    if (p.x > x0 - r && p.x < x1 + r && p.z > z0 - r && p.z < z1 + r) {
      const out = [p.x - x0 + r, x1 + r - p.x, p.z - z0 + r, z1 + r - p.z], i = out.indexOf(Math.min(...out));
      if (i < 2) p.x += i ? out[1] : -out[0]; else p.z += i > 2 ? out[3] : -out[2];
    }
    const sx = p.x - SACK.x, sz = p.z - SACK.z, sd = Math.hypot(sx, sz) || 1;
    if (sd < SACK.r + r) { p.x += (sx / sd) * (SACK.r + r - sd); p.z += (sz / sd) * (SACK.r + r - sd); }
    const dx = p.x - YARD_PROPS.x, dz = p.z - YARD_PROPS.z, d = Math.hypot(dx, dz), far = YARD_PROPS.r - r;
    if (d > far) { p.x = YARD_PROPS.x + (dx / d) * far; p.z = YARD_PROPS.z + (dz / d) * far; }
    return p;
  }
  private hit(at: V, speed: number) {
    const vol = Math.min(1, speed / 4);
    if (this.lastHit > 0) return;
    this.lastHit = 0.14;
    this.loud = Math.max(this.loud, vol);
    this.knocked({ x: at[0], y: at[1], z: at[2] }, vol);
  }

  /** What stops a walker, as they stand now: a little inside each, so that leaning on one presses it. */
  private block() {
    this.tumble.bodies.forEach((b, i) => {
      const s = this.stops[i], a = axes(b.q), k = b.kind;
      s.lies = k.shape === "crate" || Math.abs(a[1][1]) < 0.8;
      s.c.x = s.b.x = b.p[0];
      s.c.z = s.b.z = b.p[2];
      if (k.shape === "barrel") s.c.r = k.r - GIVE;
      const long = k.shape === "barrel" ? a[1] : a.reduce((m, v) => (Math.abs(v[1]) < Math.abs(m[1]) ? v : m)), l = Math.hypot(long[0], long[2]) || 1;
      s.b.c = long[0] / l;
      s.b.s = -long[2] / l;
      const wide = (x: number, z: number) => {
        if (k.shape === "crate") return a.reduce((m, v) => m + Math.abs(v[0] * x + v[2] * z) * k.half, 0);
        const on = Math.abs(a[1][0] * x + a[1][2] * z);
        return on * k.half + Math.sqrt(Math.max(0, 1 - on * on)) * k.r;
      };
      s.b.hx = wide(s.b.c, -s.b.s) - GIVE;
      s.b.hz = wide(s.b.s, s.b.c) - GIVE;
    });
  }
  private draw() {
    const at = this.tumble.bodies.map((b) => axes(b.q));
    for (const p of this.pieces) { p.pos.clearUpdateRanges(); p.nor.clearUpdateRanges(); } // not drawn since: all of it is written again
    for (const { body, pos, nor, from, p, n } of this.pieces) {
      const [x, y, z] = at[body], c = this.tumble.bodies[body].p, P = pos.array, N = nor.array;
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
        P[from + i + k] = c[k] + x[k] * p[i] + y[k] * p[i + 1] + z[k] * p[i + 2];
        N[from + i + k] = x[k] * n[i] + y[k] * n[i + 1] + z[k] * n[i + 2];
      }
      pos.addUpdateRange(from, p.length);
      nor.addUpdateRange(from, p.length);
      pos.needsUpdate = nor.needsUpdate = true;
    }
  }

  /** Makes one this player's to work out, from where its last keeper had it. */
  private take(i: number, id: string) {
    const c = this.claims[i], t = this.tumble;
    if (c.turn === 0 || c.keeper !== id) {
      if (c.goal) Object.assign(t.bodies[i], { p: [...c.goal.p], q: [...c.goal.q] });
      Object.assign(c, { turn: (c.turn + 1) | 0 || 1, keeper: id, goal: null, sent: 99 });
    }
    t.held[i] = false;
    t.wake(i);
  }
  /** On the ground with nothing on it, `but` aside. */
  private loose(i: number, but = -1) {
    const { bodies } = this.tumble, b = bodies[i];
    return b.p[1] - this.ground(b.p[0], b.p[2]) < reach(b, 0, 1, 0) + 0.12 && !bodies.some((o, k) => k !== but && o.p[1] > b.p[1] + 0.35 && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.75);
  }
  /** A crate standing square on the ground. */
  private table(i: number, but = -1) {
    const b = this.tumble.bodies[i];
    return b.kind.shape === "crate" && axes(b.q).some((a) => Math.abs(a[1]) > 0.97) && this.loose(i, but);
  }
  /** What this player is shoving, and the crate ahead that it is up against. Once begun on, slipping round the side of it is no matter. */
  private against(mine: Pusher, to: { x: number; z: number }, ours: (i: number) => boolean) {
    const { bodies } = this.tumble;
    let best: { i: number; on: number } | null = null, least = Infinity;
    bodies.forEach((b, i) => {
      const dx = b.p[0] - mine.x, dz = b.p[2] - mine.z, d = Math.hypot(dx, dz) || 1, ahead = (dx * to.x + dz * to.z) / d;
      const begun = this.begun?.i === i;
      if (!ours(i) || ahead < (begun ? -0.2 : 0.6) || d - reach(b, dx / d, 0, dz / d) - PUSH.r > HEAVE.near * (begun ? 2 : 1) || !this.loose(i)) return;
      bodies.forEach((o, j) => {
        const ox = o.p[0] - b.p[0], oz = o.p[2] - b.p[2], e = Math.hypot(ox, oz) || 1, on = (ox * to.x + oz * to.z) / e;
        const gap = e - reach(b, ox / e, 0, oz / e) - reach(o, ox / e, 0, oz / e), same = begun && this.begun?.on === j, miss = 2 - ahead - on + Math.max(0, gap) - (same ? 9 : 0);
        if (j === i || on < (same ? 0 : 0.45) || gap > HEAVE.near || miss >= least || !(ours(j) || !this.claims[j].moving) || !this.table(j)) return;
        least = miss;
        best = { i, on: j };
      });
    });
    return best as { i: number; on: number } | null;
  }
  private heave(dt: number, id: string, mine: Pusher | undefined, wish: { x: number; z: number }) {
    const t = this.tumble, { bodies } = t, claims = this.claims, ours = (i: number) => claims[i].turn !== 0 && claims[i].keeper === id, pace = Math.hypot(wish.x, wish.z);
    if (!this.lift) {
      if (this.spare.size) {
        // done with it once they let go, turn away, or are well clear of it
        const [x, , z] = bodies[[...this.spare][1]].p, dx = x - (mine?.x ?? x), dz = z - (mine?.z ?? z);
        this.eased = pace < 0.3 || dx * wish.x + dz * wish.z < 0 ? this.eased + dt : 0;
        if (!mine || this.eased > 0.2 || Math.hypot(dx, dz) > 1.7) { this.spare.clear(); this.eased = 0; }
        this.strain = 0;
        return;
      }
      const to = { x: wish.x / (pace || 1), z: wish.z / (pace || 1) };
      this.eased = pace < 0.3 ? this.eased + dt : 0;
      if (this.eased > 0.15) this.spent = false;
      if (mine?.arms && bodies.some((b, i) => b.p[1] - this.ground(b.p[0], b.p[2]) > reach(b, 0, 1, 0) + 0.3 && t.touches(i, mine))) this.spent = true;
      const found = mine && pace >= 0.8 && !this.spent ? this.against(mine, to, ours) : null;
      this.strain = found ? this.strain + dt : Math.max(0, this.strain - dt);
      if (found) this.begun = found; else if (this.strain === 0) this.begun = null;
      if (!found || this.strain < HEAVE.after) return;
      const { i, on } = found;
      this.take(i, id);
      this.take(on, id);
      this.begun = null;
      this.strain = 0;
      this.spare = new Set([i, on]);
      this.lift = { i, on, t: 0, p: [...bodies[i].p], q: [...bodies[i].q], to };
    }
    const l = this.lift, b = bodies[l.i], under = bodies[l.on].p, drum = b.kind.shape === "barrel";
    l.t += dt / (HEAVE.takes * (drum ? 1.25 : 1));
    // let go of before it had the swing to get there, or somebody else's now: it drops from where it is
    const lost = !mine || (l.t < 0.35 && Math.hypot(mine.x - under[0], mine.z - under[2]) > 2.6) || !ours(l.i) || !ours(l.on) || !this.table(l.on, l.i);
    if (lost || l.t >= 1) {
      this.lift = null;
      b.v = [0, 0, 0]; b.w = [0, 0, 0];
      if (ours(l.i)) { t.held[l.i] = false; t.wake(l.i); }
      if (!lost) this.hit(b.p, 1.8);
      return;
    }
    const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
    const up = ease(l.t / 0.55), go = ease((l.t - 0.35) / 0.5), down = ease((l.t - 0.8) / 0.2), was = b.p;
    // its near edge comes up first
    const a = 0.11 * Math.sin(Math.PI * Math.min(1, l.t / 0.85));
    b.q = turned([l.to.z * Math.sin(a), 0, -l.to.x * Math.sin(a), Math.cos(a)], l.q);
    if (drum) {
      // set on whichever end is the nearer to being under it
      const y = axes(l.q)[1], end = y[1] < 0 ? -1 : 1, l1 = Math.hypot(y[0], y[2]) || 1, half = (Math.acos(Math.min(1, Math.abs(y[1]))) * ease((l.t - 0.1) / 0.7)) / 2, k = (Math.sin(half) * end) / l1;
      b.q = turned([-y[2] * k, 0, y[0] * k, Math.cos(half)], b.q);
    }
    const top = under[1] + reach(bodies[l.on], 0, 1, 0) + reach(b, 0, 1, 0) + 0.015;
    b.p = [l.p[0] + (under[0] - l.to.x * 0.04 - l.p[0]) * go, l.p[1] + (top + HEAVE.over * (1 - down) - l.p[1]) * up, l.p[2] + (under[2] - l.to.z * 0.04 - l.p[2]) * go];
    b.v = b.p.map((v, k) => (dt > 0 ? (v - was[k]) / dt : 0)) as V;
  }

  /**
   * One frame. `me` is this player where they may push (null when they cannot) and how they mean to walk, `others` the players seen here, by id;
   * `send` puts a message in this player's next bundle, and is absent when nobody else is in the world.
   */
  update(dt: number, id: string, me: { x: number; y: number; z: number; vx?: number; vz?: number } | null, others: readonly { id: string; x: number; y: number; z: number }[] = [], send?: (ev: YardEv) => void) {
    const t = this.tumble, { bodies } = t, claims = this.claims;
    this.lastHit -= dt;
    const who: Pusher[] = [];
    let mine: Pusher | undefined;
    const by = new Map<string, Pusher>();
    for (const h of me ? [{ id, x: me.x, y: me.y, z: me.z }, ...others] : others) {
      const o = this.was.get(h.id), k = dt > 0 ? 1 / Math.max(dt, 1 / 144) : 0;
      this.was.set(h.id, { x: h.x, z: h.z });
      if (Math.abs(h.y - this.ground(h.x, h.z)) > 0.6 || Math.hypot(h.x - YARD_PROPS.x, h.z - YARD_PROPS.z) > YARD_PROPS.r + 1.5) continue;
      const vx = o ? (h.x - o.x) * k : 0, vz = o ? (h.z - o.z) * k : 0, far = Math.hypot(vx, vz) > 12;
      who.push({ x: h.x, y: h.y, z: h.z, vx: far ? 0 : vx, vz: far ? 0 : vz });
      by.set(h.id, who[who.length - 1]);
      if (h.id === id) mine = who[who.length - 1];
    }
    if (this.was.size > 16) this.was.clear();
    // walking into it, not only standing by it
    const wish = { x: me?.vx ?? mine?.vx ?? 0, z: me?.vz ?? mine?.vz ?? 0 };
    const pace = Math.hypot(wish.x, wish.z);
    if (mine && pace > 0.8) mine.arms = { x: wish.x / pace, z: wish.z / pace };
    const into = (i: number) => !!mine && !this.spare.has(i) && (bodies[i].p[0] - mine.x) * wish.x + (bodies[i].p[2] - mine.z) * wish.z > 0.12 && t.touches(i, mine);
    let stir = false;
    claims.forEach((c, i) => {
      c.heard += dt;
      c.sent += dt;
      const ours = c.turn !== 0 && c.keeper === id, busy = !ours && c.moving && c.heard < ORPHAN;
      // a shoulder to it, or something of ours against it; or whoever had it has gone and left it in the air
      const them = busy ? by.get(c.keeper) : undefined;
      c.left = them && t.touches(i, them) ? 0 : c.left + dt;
      const shoulder = (!busy || c.left > 0.3) && (!ours || t.rest[i]) && into(i), struck = !ours && !busy && t.met.has(i), orphan = !ours && c.moving && c.heard > (others.some((o) => o.id === c.keeper) ? BEAT * 1.5 : ORPHAN * 1.5);
      if (!shoulder && !struck && !orphan) return;
      stir = true;
      this.take(i, id);
    });
    this.heave(dt, id, mine, wish);
    if (mine) mine.spare = this.spare;
    const follows = claims.map((c, i) => c.goal !== null && this.follow(i, c, dt));
    claims.forEach((c, i) => (t.held[i] = c.turn === 0 || c.keeper !== id || this.lift?.i === i));
    t.update(dt, who);
    if (stir || t.awake || follows.includes(true) || claims.some((c) => c.keeper === id && c.moving)) { this.block(); this.draw(); }
    const due: number[] = [];
    claims.forEach((c, i) => {
      if (c.turn === 0) return;
      if (c.keeper !== id) { if ((c.tell && c.sent > 0.5) || Math.min(c.heard, c.sent) > BEAT * 2.5) due.push(i); return; }
      const live = !t.rest[i];
      if (c.moving && !live) c.again = true;
      if ((c.moving && !live) || c.sent > (live ? TICK : BEAT) || (c.tell && c.sent > 0.5)) due.push(i);
      c.moving = live;
    });
    if (!due.length || !send) return;
    claims.forEach((c, i) => { if (c.turn && c.keeper === id && c.sent > BEAT / 2 && !due.includes(i) && !c.again) due.push(i); }); // the quiet ones go together
    send({ k: "yd", h: Math.round(this.loud * 100) / 100, b: due.map((i) => {
      const c = claims[i], { p, q } = c.goal ?? bodies[i];
      // that it has stopped is said twice, in case the first is lost
      c.sent = c.again && !c.moving ? BEAT - 0.6 : 0;
      if (!c.moving) c.again = false;
      c.tell = false;
      return [i, c.turn, c.keeper, c.moving && c.keeper === id ? 1 : 0, ...[p[0] - YARD_PROPS.x, p[1] - this.base, p[2] - YARD_PROPS.z].map((v) => Math.round(v * 1000)), ...q.map((v) => Math.round(v * 10000))];
    }) });
    this.loud = 0;
  }
  /** Eases one towards where its keeper has it. */
  private follow(i: number, c: Claim, dt: number) {
    const b = this.tumble.bodies[i], g = c.goal!, k = 1 - Math.exp(-dt * 14), on = b.q.reduce((n, v, j) => n + v * g.q[j], 0), from = b.p;
    if (!c.moving && Math.hypot(...b.p.map((v, j) => g.p[j] - v)) < 1e-4 && Math.abs(on) > 0.99999) {
      Object.assign(b, { p: g.p, q: g.q, v: [0, 0, 0], w: [0, 0, 0] });
      c.goal = null;
      return true;
    }
    b.p = b.p.map((v, j) => v + (g.p[j] - v) * k) as V;
    b.v = b.p.map((v, j) => (dt > 0 ? (v - from[j]) / dt : 0)) as V;
    const q = b.q.map((v, j) => v + (g.q[j] * (on < 0 ? -1 : 1) - v) * k), l = Math.hypot(...q);
    b.q = q.map((v) => v / l) as Q;
    return true;
  }

  /** What another player's client says of the yard. Anything malformed, or out of reach or of the yard, is dropped. */
  receive(ev: { [key: string]: unknown }, id: string) {
    if (!Array.isArray(ev.b) || ev.b.length > TIDY.length) return;
    let went = 0.02, at: V | null = null;
    for (const row of ev.b as unknown[]) {
      if (!Array.isArray(row) || row.length !== 11) continue;
      const [i, turn, keeper, m, ...n] = row as [number, number, string, number, ...number[]];
      const c = Number.isInteger(i) ? this.claims[i] : undefined;
      if (!c || !Number.isInteger(turn) || turn === 0 || (turn | 0) !== turn || typeof keeper !== "string" || !keeper || keeper.length > 64 || !n.every((v) => typeof v === "number" && Number.isFinite(v))) continue;
      const p: V = [YARD_PROPS.x + n[0] / 1000, this.base + n[1] / 1000, YARD_PROPS.z + n[2] / 1000], l = Math.hypot(...n.slice(3)), up = p[1] - this.ground(p[0], p[2]);
      if (l < 1000 || Math.hypot(n[0], n[2]) > (YARD_PROPS.r + 0.5) * 1000 || up < 0.15 || up > 1.8) continue;
      if (turn === c.turn ? keeper > c.keeper : !later(turn, c.turn)) { c.tell = true; continue; } // behind the times
      if (keeper === id && c.keeper === id && turn === c.turn) continue;
      const b = this.tumble.bodies[i], far = Math.hypot(...p.map((v, j) => v - b.p[j]));
      if (far > went) { went = far; at = p; }
      if (keeper !== c.keeper) c.left = 0;
      Object.assign(c, { turn, keeper, goal: { p, q: n.slice(3).map((v) => v / l) as Q }, heard: 0, moving: m === 1 && keeper !== id, tell: false });
    }
    if (at && typeof ev.h === "number" && ev.h > 0.05) this.knocked({ x: at[0], y: at[1], z: at[2] }, Math.min(1, ev.h));
  }
}
