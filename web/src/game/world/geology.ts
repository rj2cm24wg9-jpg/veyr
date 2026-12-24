/**
 * What nature put under the grass: where ore lies, and where the rock is hollow. All of it follows from a block's
 * place, the shape of the land and the world's own number, so none of it is ever saved.
 *
 * Each ore lies in a way of its own, and a miner learns to read it. Copper runs and forks; tin sits in scattered
 * pockets; coal is a flat bed; iron a short thick lode; silver climbs in thin threads; gold is a lump by itself; gems
 * line a small hollow; black iron is one great mass; grave iron stands in broken sheets along old faults.
 *
 * It is worked out block by block, each the first time it is asked for.
 */
import { earthAt, hash3, isOre, layerAt, LODES, MATTER, MATTER_BY_CODE, type Matter, noise3, REGROWN } from "../data/strata.ts";
import type { Ore } from "../data/mining.ts";

type Spot = readonly [x: number, y: number, z: number];
/** Something with a shape: the box it keeps to, and whether the middle of a block is inside it. */
type Shape = { lo: Spot; hi: Spot; has: (x: number, y: number, z: number) => boolean };
type Body = Shape & { ore: Ore; /** The empty heart of a geode. */ heart?: Shape; /** Some of it has worked up through the turf above. */ sign?: Spot };
/** A seam of ore that shows at the surface: what is seen above is the top of a vein that goes on below. */
export type Root = { ore: Ore; x: number; z: number };
/** Loose ore in the grass, and the block of the vein below that it came from. */
export type Sign = { ore: Ore; at: readonly [i: number, j: number, l: number] };
/** What reaches into sixteen metres of ground, and what has been found out about its blocks so far: 0 is nothing yet, 1 is plain rock. */
type Chunk = { ore: Uint8Array; air: Uint8Array; bodies: Body[]; spaces: Shape[] };

const S = 16, MOST_CHUNKS = 700;
/** Nothing is hollow nearer the grass than this, nor deeper than the last. */
export const COVER = 5, FLOOR = 43;
const TAU = Math.PI * 2;
type Rnd = (n: number) => number;

/** A line of links, each with its own thickness at either end. */
function run(points: readonly Spot[], thick: (k: number) => number): Shape {
  const lo: number[] = [Infinity, Infinity, Infinity], hi: number[] = [-Infinity, -Infinity, -Infinity];
  points.forEach((p, k) => p.forEach((v, a) => { lo[a] = Math.min(lo[a], v - thick(k)); hi[a] = Math.max(hi[a], v + thick(k)); }));
  return { lo: lo as unknown as Spot, hi: hi as unknown as Spot, has: (x, y, z) => {
    for (let k = 0; k + 1 < points.length; k++) {
      const p = points[k], q = points[k + 1], a = q[0] - p[0], b = q[1] - p[1], c = q[2] - p[2];
      const t = Math.max(0, Math.min(1, ((x - p[0]) * a + (y - p[1]) * b + (z - p[2]) * c) / (a * a + b * b + c * c)));
      if (Math.hypot(x - p[0] - a * t, y - p[1] - b * t, z - p[2] - c * t) < thick(k) + (thick(k + 1) - thick(k)) * t) return true;
    }
    return false;
  } };
}
const join = (...parts: Shape[]): Shape => ({
  lo: [0, 1, 2].map((a) => Math.min(...parts.map((p) => p.lo[a]))) as unknown as Spot,
  hi: [0, 1, 2].map((a) => Math.max(...parts.map((p) => p.hi[a]))) as unknown as Spot,
  has: (x, y, z) => parts.some((p) => p.has(x, y, z)),
});
const around = ([x, y, z]: Spot, wide: number, high: number, has: (dx: number, dy: number, dz: number) => boolean): Shape =>
  ({ lo: [x - wide, y - high, z - wide], hi: [x + wide, y + high, z + wide], has: (a, b, c) => has(a - x, b - y, c - z) });
/** The next points of a line that wanders: it turns a little and drops at each. */
function wander(from: Spot, way: number, links: number, long: number, dip: (k: number) => number, r: Rnd, n: number): Spot[] {
  const line = [from];
  for (let k = 0; k < links; k++) {
    way += (r(n + k * 2) - 0.5) * 1.3;
    const [x, y, z] = line[k], out = long * (0.8 + 0.4 * r(n + k * 2 + 1)), down = dip(k), flat = Math.cos(down) * out;
    line.push([x + Math.cos(way) * flat, y - Math.sin(down) * out, z + Math.sin(way) * flat]);
  }
  return line;
}
const block = (v: number) => Math.floor(v) + 0.5;
/** The first of these a block is inside. */
function within<T extends Shape>(list: readonly T[], i: number, j: number, l: number): T | undefined {
  const x = i + 0.5, y = j + 0.5, z = l + 0.5;
  return list.find(({ lo, hi, has }) => x > lo[0] && x < hi[0] && y > lo[1] && y < hi[1] && z > lo[2] && z < hi[2] && has(x, y, z));
}
/** Rough edges: the same for a block whoever asks. */
const grain = ([x, y, z]: Spot, seed: number) => (dx: number, dy: number, dz: number) => hash3(Math.floor(x + dx), Math.floor(y + dy), Math.floor(z + dz), seed);

function geode(p: Spot, r: Rnd, inside: number, share: number, seed: number): Shape & { heart: Shape } {
  const q: Spot = [block(p[0]), block(p[1]), block(p[2])], rough = grain(q, seed), far = (a: number, b: number, c: number) => Math.hypot(a, b * 1.15, c);
  const lobe = 0.85 + 0.3 * r(9), heart = around(q, inside + 1, inside + 1, (a, b, c) => far(a * lobe, b, c) < inside);
  return { ...around(q, inside + 2.4, inside + 2, (a, b, c) => { const d = far(a * lobe, b, c); return d >= inside && d < inside + 1.05 && rough(a, b, c) < share; }), heart };
}
const lode = (p: Spot, r: Rnd, wide: number, links: number, fork: boolean): Shape => {
  const way = r(1) * TAU, main = wander(p, way, links, 2.7, () => 0.25 + 0.5 * r(2), r, 10), size = (k: number) => wide * (0.86 + 0.28 * r(30 + k));
  return fork ? join(run(main, size), run(wander(main[1], way + (r(3) < 0.5 ? 1.2 : -1.2), 2, 2.1, () => 0.1 + 0.6 * r(4), r, 20), () => wide * 0.86)) : run(main, size);
};
/** How each ore lies. `p` is where it was laid down, `r` its own dice. */
const HABIT: Record<Exclude<Ore, "stone">, (p: Spot, r: Rnd, seed: number) => Shape & { heart?: Shape }> = {
  copper: (p, r) => lode(p, r, 0.64, 2, true),
  iron: (p, r) => lode(p, r, 0.9, 2, false),
  tin: (p, r) => join(...Array.from({ length: 3 + Math.floor(r(1) * 2.4) }, (_, n) => {
    const a = r(10 + n) * TAU, out = n ? 1.6 + 2 * r(20 + n) : 0, wide = 0.62 + 0.42 * r(40 + n);
    return around([block(p[0] + Math.cos(a) * out), block(p[1] + (r(30 + n) - 0.5) * 3.4), block(p[2] + Math.sin(a) * out)], wide, wide, (x, y, z) => Math.hypot(x, y, z - 0.35) < wide);
  })),
  coal: (p, r, seed) => {
    const wide = 2 + 0.8 * r(1), lean = 0.22 * (r(2) - 0.5), tilt = 0.22 * (r(3) - 0.5), rough = grain(p, seed);
    return around(p, wide + 0.6, 1.4, (x, y, z) => Math.abs(y - x * lean - z * tilt) < 0.5 && Math.hypot(x, z) < wide * (0.8 + 0.4 * noise3(p[0] + x, 0, p[2] + z, seed)) && rough(x, y, z) > 0.08);
  },
  silver: (p, r) => {
    const up = (from: Spot, links: number, n: number, way: number) => {
      const line = [from];
      for (let k = 0; k < links; k++) { const a = way + (k % 2 ? 0.7 : -0.7), out = 0.7 + 0.8 * r(n + k); const [x, y, z] = line[k]; line.push([x + Math.cos(a) * out, y + 1.9 + 0.7 * r(n + 8 + k), z + Math.sin(a) * out]); }
      return line;
    };
    const main = up([p[0], p[1] - 3.4, p[2]], 3, 10, r(1) * TAU);
    return join(run(main, () => 0.58), run(up(main[1], 2, 30, r(3) * TAU), () => 0.55));
  },
  gold: (p, r) => {
    const q: Spot = [block(p[0]), block(p[1]), block(p[2])], side = Math.floor(r(1) * 4), more = r(2);
    return around(q, 1.4, 1.4, (x, y, z) => (Math.abs(x) + Math.abs(y) + Math.abs(z) < 0.5) || (more > 0.2 && Math.hypot(x - [1, -1, 0, 0][side], y, z - [0, 0, 1, -1][side]) < 0.5) || (more > 0.55 && Math.hypot(x, y - 1, z) < 0.5) || (more > 0.85 && Math.hypot(x, y + 1, z) < 0.5));
  },
  amethyst: (p, r, seed) => geode(p, r, 1.45 + 0.35 * r(1), 0.3, seed),
  sapphire: (p, r, seed) => geode(p, r, 1.15 + 0.2 * r(1), 0.2, seed),
  ruby: (p, r, seed) => geode(p, r, 1.1 + 0.2 * r(1), 0.17, seed),
  blackiron: (p, r, seed) => {
    const wide = 1.3 + 0.35 * r(1), high = 1.1 + 0.25 * r(2), rough = grain(p, seed);
    return around(p, wide + 0.5, high + 0.5, (x, y, z) => Math.hypot(x / wide, y / high, z / wide) < 0.86 + 0.3 * rough(x, y, z));
  },
  graveiron: (p, r, seed) => {
    const a = r(1) * Math.PI, c = Math.cos(a), s = Math.sin(a), long = 2.8 + r(2), high = 1.4 + 0.8 * r(3), rough = grain(p, seed);
    return around(p, long + 0.5, high + 0.5, (x, y, z) => Math.abs(z * c - x * s - y * 0.12) < 0.56 && Math.abs(x * c + z * s) < long && Math.abs(y) < high && rough(x, y, z) > 0.34);
  },
};
/** Ground is laid down in blocks of this size, each with one vein or none: how likely, by layer, and just under the turf. */
const LAY = 7, REACH = 9, RICH = [0.86, 0.84, 0.84, 0.9, 0.84], SHALLOW = 0.55;
/** One shallow vein in so many shows itself: enough that there is always one to walk to, never so many that the grass is strewn with ore. */
const SIGNS = 0.16;

/** Great caverns lie one to a square of this size, and most are joined to their neighbours. */
const ROOMS = 40;
type Room = { x: number; y: number; z: number; wide: number; up: number; down: number };

export class Geology {
  private readonly height: (x: number, z: number) => number;
  private readonly seed: number;
  private readonly firm: (i: number, l: number) => boolean;
  private readonly roots: Body[] = [];
  private readonly ways: Shape[] = [];
  private readonly chunks = new Map<number, Chunk>();
  private readonly laid = new Map<string, Body | null>();
  private readonly rooms = new Map<string, Room | null>();

  /** `firm` ground has no hollows. `free` tells whether a block may be dug, so that a root never runs where nobody can follow. */
  constructor(height: (x: number, z: number) => number, seed: number, firm: (i: number, l: number) => boolean = () => false,
    roots: readonly Root[] = [], free: (i: number, j: number, l: number) => boolean = () => true) {
    this.height = height;
    this.seed = seed;
    this.firm = firm;
    const met = new Set<Room>();
    roots.forEach(({ ore, x, z }, n) => {
      const r: Rnd = (k) => hash3(Math.floor(x), k, Math.floor(z), seed + 5), top = height(x, z);
      // out from under the seam just below the turf, then down: of eight ways to go, the one a miner can follow furthest
      let line: Spot[] = [], best = -1;
      for (let way = 0; way < 8; way++) {
        const a = (way + r(1)) / 8 * TAU, out = (d: number): Spot => { const u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; return [u, height(u, v) - 1.5, v]; };
        const to = [out(1.2), out(3.6), ...wander(out(3.6), a, 4, 3, (k) => 0.5 + k * (0.12 + 0.12 * r(2)), r, 10).slice(1)];
        const open = to.filter(([u, y, v]) => free(Math.floor(u), Math.floor(y), Math.floor(v))).length;
        if (open > best) { best = open; line = to; }
      }
      this.roots.push({ ...run(line, (k) => 0.62 + 0.05 * k), ore });
      // and at its foot, for the first to come this way, a passage to the nearest cavern
      const end = line[line.length - 1], near = this.nearRoom(end[0], end[2]);
      if (!near || met.has(near) || top - end[1] < COVER + 2) return;
      met.add(near);
      // it runs under the last of the ore, which shows in its roof
      this.ways.push(...this.way([end[0], end[1] - 1.4, end[2]], [near.x, near.y, near.z], (k) => r(40 + k)));
    });
  }

  private room(a: number, c: number): Room | null {
    const key = a + "," + c;
    let v = this.rooms.get(key);
    if (v === undefined) {
      const h = (n: number) => hash3(a, n, c, this.seed + 50), x = (a + 0.27 + 0.46 * h(1)) * ROOMS, z = (c + 0.27 + 0.46 * h(2)) * ROOMS;
      v = h(0) > 0.84 ? null : { x, z, y: this.height(x, z) - 15 - 15 * h(3), wide: 6.4 + 4.4 * h(4), up: 2.9 + 2.7 * h(5), down: 1.4 + 1.1 * h(6) };
      this.rooms.set(key, v);
    }
    return v;
  }
  private nearRoom(x: number, z: number) {
    let best: Room | null = null, bd = ROOMS;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
      const r = this.room(Math.floor(x / ROOMS) + a, Math.floor(z / ROOMS) + c), d = r ? Math.hypot(r.x - x, r.z - z) : Infinity;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  private cavern(o: Room): Shape {
    const n = (x: number, y: number, z: number, k: number) => noise3(x, y, z, this.seed + k);
    return { lo: [o.x - o.wide * 1.25, o.y - o.down - 1, o.z - o.wide * 1.25], hi: [o.x + o.wide * 1.25, o.y + o.up * 1.25, o.z + o.wide * 1.25], has: (x, y, z) => {
      const q = Math.hypot(x - o.x, z - o.z) / (o.wide * (0.76 + 0.48 * n(x * 0.13, y * 0.11, z * 0.13, 51)));
      if (q >= 1) return false;
      const up = y - o.y, roof = o.up * Math.sqrt(1 - q * q) * (0.8 + 0.4 * n(x * 0.21, 3, z * 0.21, 52)), floor = -o.down * (1 - q ** 4) + (n(x * 0.24, 9, z * 0.24, 53) - 0.5) * 1.5;
      // here and there the roof is held up by rock that never fell
      return up <= roof && up >= floor && !(q < 0.8 && n(x * 0.3, 17, z * 0.3, 54) > 0.82);
    } };
  }
  /** A passage a miner can walk: it winds, and keeps head height above a level floor. */
  private way(from: Spot, to: Spot, r: Rnd, plug = -1): Shape[] {
    const dx = to[0] - from[0], dz = to[2] - from[2], flat = Math.hypot(dx, dz) || 1, links = Math.max(3, Math.round(flat / 4)), bend = (r(1) - 0.5) * 0.6 * flat, wide = 1.35 + 0.35 * r(2);
    const at = (t: number): Spot => { const b = Math.sin(t * Math.PI) * bend + Math.sin(t * TAU * 1.5 + r(3) * 6) * 1.6 * Math.sin(t * Math.PI); return [from[0] + dx * t - dz / flat * b, from[1] + (to[1] - from[1]) * t, from[2] + dz * t + dx / flat * b]; };
    const parts: Shape[] = [];
    for (let k = 0; k < links; k++) {
      if (k === plug) continue;
      const p = at(k / links), q = at((k + 1) / links), a = q[0] - p[0], c = q[2] - p[2], w = wide + 0.6;
      parts.push({ lo: [Math.min(p[0], q[0]) - w, Math.min(p[1], q[1]) - 1.2, Math.min(p[2], q[2]) - w], hi: [Math.max(p[0], q[0]) + w, Math.max(p[1], q[1]) + 2.2, Math.max(p[2], q[2]) + w], has: (x, y, z) => {
        const t = Math.max(0, Math.min(1, ((x - p[0]) * a + (z - p[2]) * c) / (a * a + c * c || 1))), d = Math.hypot(x - p[0] - a * t, z - p[2] - c * t) / (wide * (0.8 + 0.4 * noise3(x * 0.4, y * 0.4, z * 0.4, this.seed + 55)));
        const up = y - p[1] - (q[1] - p[1]) * t;
        return d < 1 && up > -1.1 && up < 0.5 + 1.5 * Math.sqrt(1 - d * d);
      } });
    }
    return parts;
  }
  private passages(a: number, c: number): Shape[] {
    const o = this.room(a, c), found: Shape[] = [];
    if (!o) return found;
    for (const [n, b, d] of [[0, 1, 0], [1, 0, 1]]) {
      const to = this.room(a + b, c + d), r: Rnd = (k) => hash3(a, k + n * 16, c, this.seed + 60);
      // some are fallen in part of the way along: from either side it looks like the end
      if (to && r(0) > 0.12) found.push(...this.way([o.x, o.y, o.z], [to.x, to.y, to.z], r, r(5) < 0.25 ? 3 + Math.floor(r(6) * 3) : -1));
    }
    return found;
  }

  /** The vein laid down in one block of ground, if any. */
  private body(a: number, b: number, c: number): Body | null {
    const key = a + "," + b + "," + c;
    let v = this.laid.get(key);
    if (v !== undefined) return v;
    if (this.laid.size > 40000) this.laid.clear();
    const r: Rnd = (n) => hash3(a, b * 64 + n, c, this.seed + 1), x = (a + 0.15 + 0.7 * r(60)) * LAY, z = (c + 0.15 + 0.7 * r(62)) * LAY, top = this.height(x, z), y = (b + 0.15 + 0.7 * r(61)) * LAY;
    // where the block breaks the surface its vein lies just below the turf instead
    const high = top - y < 2.6, depth = high ? 2.6 + 1.8 * r(58) : top - y, p: Spot = [x, top - depth, z];
    v = null;
    if (top - y > 2.6 - LAY && depth < 46 && r(63) < (high ? SHALLOW : RICH[layerAt(depth)])) {
      const lodes = LODES[layerAt(depth)];
      let pick = r(59) * lodes.reduce((n, [, w]) => n + w, 0), ore = lodes[0][0];
      for (const [id, w] of lodes) if ((pick -= w) < 0) { ore = id; break; }
      v = { ...HABIT[ore as Exclude<Ore, "stone">](p, r, this.seed + 2), ore, sign: high && r(57) < SIGNS ? p : undefined };
    }
    this.laid.set(key, v);
    return v;
  }

  /** The veins within `far` of a place that show themselves in the grass. */
  signs(x: number, z: number, far: number): Sign[] {
    const found: Sign[] = [];
    for (let a = Math.floor((x - far) / LAY); a <= (x + far) / LAY; a++) for (let c = Math.floor((z - far) / LAY); c <= (z + far) / LAY; c++) {
      const top = Math.floor(this.height((a + 0.5) * LAY, (c + 0.5) * LAY) / LAY);
      for (let b = top - 1; b <= top + 1; b++) {
        const v = this.body(a, b, c), p = v?.sign;
        if (p && Math.hypot(p[0] - x, p[2] - z) < far) found.push({ ore: v.ore, at: [Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2])] });
      }
    }
    return found;
  }

  /** The one asked for last: most questions are about the same ground as the one before. */
  private last: { key: number; chunk: Chunk } | null = null;
  private chunk(i: number, j: number, l: number): Chunk {
    const a = i >> 4, b = j >> 4, c = l >> 4, key = ((a + 64) * 128 + c + 64) * 32 + b + 8;
    if (this.last?.key === key) return this.last.chunk;
    const chunk = this.chunks.get(key) ?? this.gather(a, b, c, key);
    this.last = { key, chunk };
    return chunk;
  }
  private gather(a: number, b: number, c: number, key: number): Chunk {
    if (this.chunks.size >= MOST_CHUNKS) this.chunks.clear();
    const lo = [a * S, b * S, c * S], meets = (s: Shape) => [0, 1, 2].every((n) => s.lo[n] < lo[n] + S && s.hi[n] > lo[n]);
    const v: Chunk = { ore: new Uint8Array(S ** 3), air: new Uint8Array(S ** 3), bodies: this.roots.filter(meets), spaces: [] };
    const from = lo.map((n) => Math.floor((n - REACH) / LAY)), to = lo.map((n) => Math.floor((n + S + REACH) / LAY));
    for (let x = from[0]; x <= to[0]; x++) for (let y = from[1]; y <= to[1]; y++) for (let z = from[2]; z <= to[2]; z++) {
      const s = this.body(x, y, z);
      if (!s) continue;
      if (s.heart && meets(s.heart)) v.spaces.push(s.heart);
      if (meets(s)) v.bodies.push(s);
    }
    for (const s of this.ways) if (meets(s)) v.spaces.push(s);
    const ra = Math.floor(lo[0] / ROOMS), rc = Math.floor(lo[2] / ROOMS);
    for (let x = ra - 1; x <= ra + 1; x++) for (let z = rc - 1; z <= rc + 1; z++) {
      const o = this.room(x, z);
      for (const s of [...(o ? [this.cavern(o)] : []), ...this.passages(x, z)]) if (meets(s)) v.spaces.push(s);
    }
    this.chunks.set(key, v);
    return v;
  }

  /** Is this block open, though nobody ever dug it? `depth` is metres below the grass at its middle. */
  hollow(i: number, j: number, l: number, depth: number) {
    if (depth < COVER || depth > FLOOR) return false;
    const c = this.chunk(i, j, l), n = ((i & 15) * S + (j & 15)) * S + (l & 15);
    return (c.air[n] ||= !this.firm(i, l) && (this.tube(i, j, l) || within(c.spaces, i, j, l)) ? 2 : 1) === 2;
  }
  /** Long winding holes that open out here and there. */
  private tube(i: number, j: number, l: number) {
    const seed = this.seed, a = noise3(i * 0.075, j * 0.13, l * 0.075, seed + 30) - 0.5;
    if (Math.abs(a) > 0.11) return false;
    const b = noise3(i * 0.075, j * 0.13, l * 0.075, seed + 31) - 0.5;
    return Math.hypot(a, b) < 0.052 + 0.1 * Math.max(0, noise3(i * 0.03, j * 0.05, l * 0.03, seed + 32) - 0.45);
  }

  /**
   * What fills a block that is not hollow. Worked rock slowly yields again: each season a few plain blocks, in old
   * tunnel walls too, turn to ore. No hole is ever filled.
   */
  matter(i: number, j: number, l: number, depth: number, season = 0): Matter {
    if (depth >= 1) {
      const c = this.chunk(i, j, l), n = ((i & 15) * S + (j & 15)) * S + (l & 15), vein = c.ore[n] ? null : within(c.bodies, i, j, l);
      const code = c.ore[n] ||= vein && (depth >= 2 || this.roots.includes(vein)) ? MATTER[vein.ore].code : 1;
      if (code > 1) return MATTER_BY_CODE.get(code)!;
    }
    const m = earthAt(i, j, l, depth, this.seed);
    if (!season || depth < 3 || isOre(m) || MATTER[m].rock < 1 || hash3(i, j, l, this.seed + 100 + season) > REGROWN) return m;
    const lodes = LODES[layerAt(depth)];
    let pick = hash3(l, i, j, this.seed + 101 + season) * lodes.reduce((n, [, w]) => n + w, 0);
    for (const [id, w] of lodes) if ((pick -= w) < 0) return id;
    return m;
  }
}
