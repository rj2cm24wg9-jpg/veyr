import * as THREE from "three";
import { boxUV } from "../engine/kit.ts";
import { Tumble, axes, type Body, type Kind, type Pusher, type Q, type V } from "../systems/tumble.ts";
import type { Box, Circle, Colliders } from "./collide.ts";
import type { Ctx } from "./props.ts";

/**
 * The loose crates and barrels in the smithy's yard: lean on one and it slides, tips or rolls (systems/tumble.ts).
 *
 * They are corners of the village's own merged meshes, moved in place, so they add no draw. Nothing is saved: the yard
 * is tidy again when the world is next loaded. Online, whoever last put a shoulder to them works them out (the
 * "keeper") and everybody else follows; a higher `turn` wins, then the lower id, so two players always end up agreeing.
 */
export const YARD_PROPS = { x: 12.4, z: 1.2, r: 7 } as const;
const CRATE: Kind = { shape: "crate", half: 0.325, mass: 22 };
const BARREL: Kind = { shape: "barrel", half: 0.45, r: 0.36, rim: 0.31, mass: 30 };
const spin = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const lying = (a: number): Q => { const s = Math.SQRT1_2; return [s * Math.cos(a / 2), s * Math.sin(a / 2), -s * Math.sin(a / 2), s * Math.cos(a / 2)]; };
/** x, height above the ground, z */
const TIDY: readonly [Kind, V, Q][] = [
  [CRATE, [13.8, 0.325, 2.6], spin(0.06)], [CRATE, [14.52, 0.325, 2.66], spin(-0.05)], [CRATE, [14.14, 0.975, 2.62], spin(0.3)],
  [CRATE, [12.7, 0.325, 2.9], spin(0.7)], [BARREL, [8.7, 0.45, 1.7], spin(0)], [BARREL, [11.2, 0.36, 1.9], lying(1.45)],
];
/** What props come up against that a walker does not: the smithy's stone floor, and the sack beside it. */
const FLOOR = { x0: 7.8, x1: 13.2, z0: 3.8, z1: 11.2 }, SACK = { x: 9.4, z: 2.7, r: 0.28 };
/** How far a walker sinks in before being stopped: that is the push. */
const GIVE = 0.07;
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

/** The numbers a pose travels as: millimetres from the yard's middle, and the turn in thousandths. */
const pack = (b: Body[], y: number) => b.flatMap(({ p, q }) => [...[p[0] - YARD_PROPS.x, p[1] - y, p[2] - YARD_PROPS.z].map((v) => Math.round(v * 1000)), ...q.map((v) => Math.round(v * 10000))]);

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
  // who works it out, and how fresh that is
  turn = 0;
  keeper = "";
  private heard = 99;
  private moving = false;
  private sent = 99;
  private loud = 0;
  private lastHit = 0;
  private tell = false;
  private goal: { p: V; q: Q }[] | null = null;
  /** Something knocked, at this loudness (0 to 1). */
  knocked: (at: { x: number; y: number; z: number }, vol: number) => void = () => {};

  constructor(ctx: Pick<Ctx, "col" | "h"> & Partial<Ctx>) {
    this.col = ctx.col;
    this.ground = ctx.h;
    this.base = ctx.h(YARD_PROPS.x, YARD_PROPS.z);
    const bodies = TIDY.map(([kind, p, q]): Body => ({ kind, p: [p[0], ctx.h(p[0], p[2]) + p[1], p[2]], q: [...q], v: [0, 0, 0], w: [0, 0, 0] }));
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

  /**
   * One frame. `me` is this player where they may push (null when they cannot), `others` the players seen here, by id;
   * `send` puts a message in this player's next bundle, and is absent when nobody else is in the world.
   */
  update(dt: number, id: string, me: { x: number; y: number; z: number } | null, others: readonly { id: string; x: number; y: number; z: number }[] = [], send?: (ev: YardEv) => void) {
    const t = this.tumble;
    this.heard += dt;
    this.sent += dt;
    this.lastHit -= dt;
    const seen = me ? [{ id, ...me }, ...others] : others, who: Pusher[] = [];
    for (const h of seen) {
      const o = this.was.get(h.id), k = dt > 0 ? 1 / Math.max(dt, 1 / 144) : 0;
      this.was.set(h.id, { x: h.x, z: h.z });
      if (Math.abs(h.y - this.ground(h.x, h.z)) > 0.6 || Math.hypot(h.x - YARD_PROPS.x, h.z - YARD_PROPS.z) > YARD_PROPS.r + 1.5) continue;
      const vx = o ? (h.x - o.x) * k : 0, vz = o ? (h.z - o.z) * k : 0, far = Math.hypot(vx, vz) > 12;
      who.push({ x: h.x, y: h.y, z: h.z, vx: far ? 0 : vx, vz: far ? 0 : vz });
      if (h.id !== id || this.keeping(id) && t.awake || !t.touched(who[who.length - 1])) continue;
      // a shoulder to it: ours to work out, unless somebody else is in the middle of doing so
      if (this.keeping(id) || !this.moving || this.heard > ORPHAN) this.take(id);
    }
    if (this.was.size > 16) this.was.clear();
    // whoever was working it out has gone, and left it in the air
    if (!this.keeping(id) && this.moving && this.heard > ORPHAN * 1.5) this.take(id);
    if (this.keeping(id)) {
      if (t.awake) { t.update(dt, who); this.block(); this.draw(); }
    } else if (this.goal) this.follow(dt);
    if (!send || !this.turn) { this.tell = false; return; }
    const mine = this.keeping(id), over = mine && this.moving && !t.awake;
    if ((this.tell && this.sent > 0.5) || (mine ? over || this.sent > (t.awake ? TICK : BEAT) : Math.min(this.heard, this.sent) > BEAT * 2.5)) {
      send({ k: "yd", e: this.turn, o: this.keeper, m: mine && t.awake ? 1 : 0, h: Math.round(this.loud * 100) / 100, b: pack(this.goal && !mine ? t.bodies.map((b, i) => ({ ...b, ...this.goal![i] })) : t.bodies, this.base) });
      this.sent = this.loud = 0;
      this.tell = false;
      if (mine) this.moving = t.awake;
    }
  }
  private keeping(id: string) { return this.turn > 0 && this.keeper === id; }
  private take(id: string) {
    if (!this.keeping(id)) {
      if (this.goal) this.tumble.bodies.forEach((b, i) => { b.p = [...this.goal![i].p]; b.q = [...this.goal![i].q]; });
      this.goal = null;
      this.turn++;
      this.keeper = id;
    }
    this.sent = 99;
    this.moving = true;
    this.tumble.wake();
  }
  private follow(dt: number) {
    const k = 1 - Math.exp(-dt * 14);
    let left = 0;
    this.tumble.bodies.forEach((b, i) => {
      const g = this.goal![i], s = b.q.reduce((n, v, j) => n + v * g.q[j], 0) < 0 ? -1 : 1;
      left = Math.max(left, Math.hypot(...b.p.map((v, j) => g.p[j] - v)), 1 - Math.abs(b.q.reduce((n, v, j) => n + v * g.q[j], 0)));
      b.p = b.p.map((v, j) => v + (g.p[j] - v) * k) as V;
      const q = b.q.map((v, j) => v + (g.q[j] * s - v) * k) as Q, l = Math.hypot(...q);
      b.q = q.map((v) => v / l) as Q;
    });
    if (left < 1e-4 && !this.moving) return this.settle(this.goal!);
    this.block();
    this.draw();
  }
  private settle(at: { p: V; q: Q }[]) {
    this.tumble.bodies.forEach((b, i) => { b.p = [...at[i].p]; b.q = [...at[i].q]; });
    this.tumble.sleep();
    this.goal = null;
    this.moving = false;
    this.block();
    this.draw();
  }

  /** What another player's client says of the yard. Anything malformed or out of the yard is dropped. */
  receive(ev: { [key: string]: unknown }, id: string) {
    const { e, o, b } = ev, n = this.tumble.bodies.length;
    if (typeof e !== "number" || !Number.isSafeInteger(e) || e < 1 || e > 1e9 || typeof o !== "string" || !o || o.length > 64) return;
    if (!Array.isArray(b) || b.length !== n * 7 || !b.every((v) => typeof v === "number" && Number.isFinite(v))) return;
    const goal = this.tumble.bodies.map((_, i) => {
      const [x, y, z, ...q] = b.slice(i * 7, i * 7 + 7) as number[], l = Math.hypot(...q);
      return { p: [YARD_PROPS.x + x / 1000, this.base + y / 1000, YARD_PROPS.z + z / 1000] as V, q: q.map((v) => v / l) as Q, ok: l > 1000 && Math.hypot(x, z) < (YARD_PROPS.r + 0.5) * 1000 && Math.abs(y) < 5000 };
    });
    if (!goal.every((g) => g.ok)) return;
    if (e < this.turn || (e === this.turn && o > this.keeper)) { this.tell = true; return; } // behind the times
    if (o === id) {
      // others remember this player's work from before they left and came back
      if (this.keeping(id) && e === this.turn) return;
      this.turn = e;
      this.keeper = id;
      this.settle(goal);
      return;
    }
    if (this.keeper !== o) this.tumble.sleep();
    this.turn = e;
    this.keeper = o;
    this.goal = goal;
    this.heard = 0;
    this.moving = ev.m === 1;
    if (typeof ev.h === "number" && ev.h > 0.05) {
      const went = goal.map((g, i) => Math.hypot(...g.p.map((v, j) => v - this.tumble.bodies[i].p[j]))), [x, y, z] = goal[went.indexOf(Math.max(...went))].p;
      this.knocked({ x, y, z }, Math.min(1, ev.h));
    }
  }
}
