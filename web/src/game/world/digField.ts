/**
 * Ground that can be dug and built in any direction. World-aligned blocks one metre on a side; only blocks
 * somebody changed are stored. How it is drawn lives in engine/digMesh.ts.
 */
import { isOre, MATTER, MATTER_BY_CODE, type Earth, type Matter } from "../data/strata.ts";
import { Geology, type Root, type Sign } from "./geology.ts";

export type Cell = readonly [i: number, j: number, l: number];
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Aim = { cell: Cell; /** The empty block the ray came through: where a block would be put. */ before: Cell | null };
export const DEPTH = 45;
export const RISE = 12;
export const MAX_CHANGES = 24000;
/** A lamp hung in an open block: it lights the ground around it and gets in nobody's way. */
export const LAMP = 90;
/** One block up is walked, as a stride; two is a wall. */
export const STEP = 1.08;
/** Drawn rock bulges past its block, so any nearer than this a wide phone screen cuts through the wall and shows the sky. */
export const EYE_GAP = 0.5;
const RADIUS = 0.3;

export const cellKey = (i: number, j: number, l: number) => ((i + 512) * 1024 + (l + 512)) * 128 + (j + 64);
export const keyCell = (k: number): Cell => {
  const col = Math.floor(k / 128);
  return [Math.floor(col / 1024) - 512, (k % 128) - 64, (col % 1024) - 512];
};
/** Saves are kept by 32 m squares of land. */
export const regionOf = ([i, , l]: Cell) => Math.floor(i / 32) + "," + Math.floor(l / 32);
const colKey = (i: number, l: number) => (i + 512) * 1024 + (l + 512);

/** Eight ways round: x, and z two places on. How far along each `daylit` looks. */
const COMPASS = [1, 1, 0, -1, -1, -1, 0, 1], FAR_OFF = [1, 2, 3, 5, 8];

export class DigField {
  /** 0 is dug out; anything else is the code of the ground put there. */
  private readonly changes = new Map<number, number>();
  /** How many changed blocks each column holds, and which columns are near one. */
  private readonly columns = new Map<number, number>();
  readonly height: (x: number, z: number) => number;
  readonly bounds: Bounds;
  refuse: (cell: Cell) => string | null;
  /** What lies in the ground nobody has touched. */
  private nature!: Geology;
  private world: number;
  private firm: (i: number, l: number) => boolean = () => false;
  private roots: readonly Root[] = [];
  /** Which few blocks of plain rock have turned to ore since; 0 is none. */
  season = 0;

  constructor(height: (x: number, z: number) => number, bounds: Bounds, refuse: (cell: Cell) => string | null = () => null, seed = 7) {
    this.height = height;
    this.bounds = bounds;
    this.refuse = refuse;
    this.lie(this.world = seed);
  }
  /** Each world has its own veins and hollows. */
  get seed() { return this.world; }
  set seed(v: number) { this.lie(v, this.firm, this.roots); }
  /** `firm` columns have no hollow in them; `roots` are seams at the surface that go on below. */
  lie(seed: number, firm = this.firm, roots = this.roots) {
    this.firm = firm;
    this.roots = roots;
    // and none leads out of the land
    const b = this.bounds, edge = (i: number, l: number) => i < b.minX + 2 || i > b.maxX - 3 || l < b.minZ + 2 || l > b.maxZ - 3;
    this.nature = new Geology(this.height, this.world = seed, (i, l) => edge(i, l) || firm(i, l), roots,
      // firm ground is never free, even where it may be dug today: what lies in a world must not hang on how far its story has gone
      (i, j, l) => !firm(i, l) && !this.outside([i, j, l]) && !this.refuse([i, j, l]));
  }
  /** Loose ore in the grass near a place, over veins that are still there and may be dug down to. */
  signs(x: number, z: number, far: number): Sign[] {
    return this.nature.signs(x, z, far).filter(({ ore, at: [i, j, l] }) => this.matter(i, j, l) === ore && !this.touched(i, l) && !this.digIssue([i, j, l]) && !this.digIssue([i, Math.floor(this.over(i, l) - 0.5), l]));
  }

  get size() { return this.changes.size; }
  change(i: number, j: number, l: number) { return this.changes.get(cellKey(i, j, l)); }
  /** The grass over the middle of each column, sixteen columns square at a time: asked for far more often than anything else. */
  private readonly grass = new Map<number, Float64Array>();
  private lastGrass: [number, Float64Array] = [-1, new Float64Array(0)];
  private over(i: number, l: number) {
    const k = ((i >> 4) + 512) * 1024 + (l >> 4) + 512, n = (i & 15) * 16 + (l & 15);
    if (this.lastGrass[0] !== k) {
      let g = this.grass.get(k);
      if (!g) this.grass.set(k, g = new Float64Array(256).fill(NaN));
      this.lastGrass = [k, g];
    }
    const g = this.lastGrass[1], h = g[n];
    return h === h ? h : g[n] = this.height(i + 0.5, l + 0.5);
  }
  /** Metres from the grass down to the middle of a block; negative is open sky. */
  depth(i: number, j: number, l: number) { return this.over(i, l) - (j + 0.5); }

  solid(i: number, j: number, l: number) { return this.fills(this.change(i, j, l), i, j, l); }
  /** The same, where it is known already what somebody made of the block. */
  fills(c: number | undefined, i: number, j: number, l: number) {
    if (c !== undefined) return c > 0 && c !== LAMP;
    const d = this.depth(i, j, l);
    return d > 0 && !this.nature.hollow(i, j, l, d);
  }
  /** Rock as nature made it, whatever has been dug or built since. */
  rock(i: number, j: number, l: number) { const d = this.depth(i, j, l); return d > 0 && !this.nature.hollow(i, j, l, d); }
  /** Is there nothing but air above this block? */
  sky(i: number, j: number, l: number) {
    const h = this.over(i, l);
    if (!this.touched(i, l)) return j + 0.5 >= h;
    for (let y = j + 1; y <= h + RISE + 1; y++) if (this.solid(i, y, l)) return false;
    return true;
  }
  /** How much of the day reaches an open block the sky stands over: all of it in a pit, next to none at the foot of a deep narrow shaft. */
  daylit(i: number, j: number, l: number, top = (a: number, b: number) => this.surface(a + 0.5, b + 0.5)) {
    let seen = 0;
    for (let n = 0; n < 8; n++) {
      const x = COMPASS[n], z = COMPASS[(n + 2) % 8], far = x && z ? Math.SQRT2 : 1;
      let rise = 0;
      for (let k = 0; k < 5; k++) {
        const s = FAR_OFF[k], up = (top(i + x * s, l + z * s) - j - 0.5) / (s * far);
        if (up > rise) rise = up;
      }
      // four ways open to the sky are as good as all
      if ((seen += 1 / (1 + rise * rise)) >= 4) return 1;
    }
    return Math.sqrt(seen / 4);
  }
  cellOf(k: number) { return keyCell(k); }
  matter(i: number, j: number, l: number): Matter | null {
    const c = this.change(i, j, l);
    if (c !== undefined) return c > 0 && c !== LAMP ? MATTER_BY_CODE.get(c) ?? "soil" : null;
    const d = this.depth(i, j, l);
    return d > 0 && !this.nature.hollow(i, j, l, d) ? this.nature.matter(i, j, l, d, this.season) : null;
  }

  private outside([i, j, l]: Cell) {
    const b = this.bounds;
    return i < b.minX || i + 1 > b.maxX || l < b.minZ || l + 1 > b.maxZ || this.depth(i, j, l) > DEPTH || this.depth(i, j, l) < -RISE;
  }
  /** Why this block may not be dug, or null. */
  digIssue(c: Cell): string | null {
    if (!c.every(Number.isSafeInteger)) return "Nothing to dig there.";
    if (!this.solid(...c)) return "Nothing to dig there.";
    if (this.depth(...c) > DEPTH) return "The rock below has never been broken.";
    if (this.outside(c)) return "The land ends here.";
    const why = this.refuse(c);
    if (why) return why;
    return this.change(...c) === undefined && this.size >= MAX_CHANGES ? "This land can bear no more digging." : null;
  }
  placeIssue(c: Cell): string | null {
    if (!c.every(Number.isSafeInteger) || this.solid(...c)) return "Something already fills that space.";
    if (this.outside(c)) return "It can be piled no higher here.";
    const why = this.refuse(c);
    if (why) return why;
    const [i, j, l] = c;
    if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([x, y, z]) => this.solid(i + x, j + y, l + z)))
      return "It needs something to rest against.";
    return this.change(...c) === undefined && this.size >= MAX_CHANGES ? "This land can bear no more building." : null;
  }

  private set([i, j, l]: Cell, v: number) {
    const k = cellKey(i, j, l);
    if (!this.changes.has(k)) this.columns.set(colKey(i, l), (this.columns.get(colKey(i, l)) ?? 0) + 1);
    this.changes.set(k, v);
  }
  /** The save as it stood before `later` changes, which are not written yet and may still fail. */
  saveWithout(region: string, later: readonly { c: Cell; was: number | undefined }[]): DigSave {
    const now = later.map(({ c }) => this.change(...c));
    for (const { c, was } of [...later].reverse()) this.revert(c, was);
    const save = this.save(region);
    later.forEach(({ c }, n) => this.revert(c, now[n]));
    return save;
  }
  /** Puts one block back to what it was before a change that could not be saved. */
  revert(c: Cell, was: number | undefined) {
    if (was !== undefined) return this.set(c, was);
    const col = colKey(c[0], c[2]);
    if (!this.changes.delete(cellKey(...c))) return;
    const n = (this.columns.get(col) ?? 1) - 1;
    if (n > 0) this.columns.set(col, n); else this.columns.delete(col);
  }
  dig(c: Cell): Matter | null {
    if (this.digIssue(c)) return null;
    const m = this.matter(...c);
    this.set(c, 0);
    return m;
  }
  place(c: Cell, earth: Earth) {
    if (this.placeIssue(c)) return false;
    this.set(c, MATTER[earth].code);
    return true;
  }

  /** Beats turf flat: the same earth, its top now level with its block. */
  tamp(c: Cell): Earth | null {
    const m = this.lawn(...c) && !this.digIssue(c) ? this.matter(...c) : null;
    if (!m || isOre(m)) return null;
    this.set(c, MATTER[m].code);
    return m as Earth;
  }

  lampIssue(c: Cell): string | null {
    if (this.change(...c) === LAMP) return "A lamp hangs there already.";
    return this.placeIssue(c);
  }
  hang(c: Cell) { if (this.lampIssue(c)) return false; this.set(c, LAMP); return true; }
  unhang(c: Cell) { if (this.change(...c) !== LAMP) return false; this.set(c, 0); return true; }
  lamps(): Cell[] { return [...this.changes].filter(([, v]) => v === LAMP).map(([k]) => keyCell(k)); }

  /** Has anything within `r` blocks of here, in plan, been changed? */
  near(x: number, z: number, r = 1) {
    if (!this.size) return false;
    const i = Math.floor(x), l = Math.floor(z);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (this.columns.has(colKey(i + a, l + b))) return true;
    return false;
  }
  touched(i: number, l: number) { return this.columns.has(colKey(i, l)); }
  below(x: number, y: number, z: number) { return y < this.height(x, z) - 0.6; }

  /** First solid block along a ray, stepping block by block so a thin edge is never missed. */
  aim(o: readonly number[], d: readonly number[], reach: number): Aim | null {
    const len = Math.hypot(d[0], d[1], d[2]) || 1;
    const dir = d.map((v) => v / len), at = o.map(Math.floor);
    const step = dir.map((v) => (v > 0 ? 1 : -1));
    const per = dir.map((v) => (v ? Math.abs(1 / v) : Infinity));
    const next = dir.map((v, a) => (v ? (v > 0 ? at[a] + 1 - o[a] : o[a] - at[a]) * per[a] : Infinity));
    let before: Cell | null = null;
    for (let t = 0; t <= reach;) {
      const cell: Cell = [at[0], at[1], at[2]];
      if (this.solid(...cell)) return { cell, before };
      before = cell;
      const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      t = next[a];
      next[a] += per[a];
      at[a] += step[a];
    }
    return null;
  }

  /** Does the grass still stand on this block, which is known to be solid? */
  private grown(i: number, j: number, l: number) { return this.change(i, j, l) === undefined && this.depth(i, j + 1, l) <= 0 && this.change(i, j + 1, l) === undefined; }
  /** Is this a block of nature's own turf? */
  lawn(i: number, j: number, l: number) { return this.grown(i, j, l) && this.solid(i, j, l); }
  /** Where the grass still stands at the top of a column, its exact height; otherwise the top of the block. */
  private top(i: number, j: number, l: number, x: number, z: number) { return this.grown(i, j, l) ? this.height(x, z) : j + 1; }
  /** The standing surface under a point for something whose feet are at y. */
  floor(x: number, y: number, z: number) {
    const i = Math.floor(x), l = Math.floor(z), h = this.height(x, z);
    if (!this.touched(i, l) && y >= h - 0.6) return h;
    for (let j = Math.min(Math.floor(y + STEP), Math.floor(h) + RISE + 1); j > h - DEPTH - 3; j--) {
      if (!this.solid(i, j, l) || this.solid(i, j + 1, l)) continue;
      const top = this.top(i, j, l, x, z);
      if (top <= y + STEP) return top;
    }
    return h - DEPTH;
  }
  /** The floor of the deepest hole cut in this column, or null where none has been. */
  sunk(x: number, z: number) {
    const i = Math.floor(x), l = Math.floor(z);
    if (!this.touched(i, l)) return null;
    const h = Math.floor(this.height(x, z));
    for (let j = h - DEPTH; j <= h + RISE; j++) if (this.change(i, j, l) === 0) return this.floor(x, j, z);
    return null;
  }
  /** The underside of whatever is overhead, or Infinity under open sky. */
  roof(x: number, y: number, z: number, reach = 8) {
    const i = Math.floor(x), l = Math.floor(z);
    if (!this.touched(i, l) && y >= this.height(x, z) - 0.6) return Infinity;
    for (let j = Math.floor(y + 0.05); j <= y + reach; j++) if (j > y && this.solid(i, j, l)) return j;
    return Infinity;
  }
  /** Where the eye goes for a body at this spot: EYE_GAP clear of any wall beside it. */
  eye(x: number, y: number, z: number) {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z);
    if (this.solid(i - 1, j, l)) x = Math.max(x, i + EYE_GAP);
    if (this.solid(i + 1, j, l)) x = Math.min(x, i + 1 - EYE_GAP);
    if (this.solid(i, j, l - 1)) z = Math.max(z, l + EYE_GAP);
    if (this.solid(i, j, l + 1)) z = Math.min(z, l + 1 - EYE_GAP);
    return { x, z };
  }
  /** Room for a body: nothing solid between knee and crown, all round. */
  fits(x: number, feet: number, z: number, tall: number) {
    for (const [a, b] of [[0, 0], [RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]]) {
      const i = Math.floor(x + a), l = Math.floor(z + b);
      if (!this.touched(i, l) && feet >= this.height(x + a, z + b) - 0.9) continue;
      for (let j = Math.floor(feet + 0.35); j < feet + tall - 0.05; j++)
        if (this.solid(i, j, l) && this.top(i, j, l, x + a, z + b) > feet + 0.35) return false;
    }
    return true;
  }
  /** A body that has dropped beside a wall it was leaning over stands clear of it, inside its own column. */
  clearOf(x: number, feet: number, z: number, tall: number) {
    if (this.fits(x, feet, z, tall)) return null;
    const keep = (v: number) => Math.min(Math.floor(v) + 1 - RADIUS - 0.02, Math.max(Math.floor(v) + RADIUS + 0.02, v)), nx = keep(x), nz = keep(z);
    return this.fits(nx, feet, z, tall) ? { x: nx, z } : this.fits(x, feet, nz, tall) ? { x, z: nz } : this.fits(nx, feet, nz, tall) ? { x: nx, z: nz } : null;
  }
  /**
   * Ground can close over whoever stands in it: a block that could not be saved comes back where it was dug. The nearest
   * spot with room for them, or else straight up into the open; null while they have the room they need.
   */
  freed(x: number, feet: number, z: number, tall: number): { x: number; y: number; z: number } | null {
    const i = Math.floor(x), l = Math.floor(z);
    let shut = false;
    for (let j = Math.floor(feet + 0.35); j < feet + tall - 0.05 && !shut; j++) shut = this.solid(i, j, l) && this.top(i, j, l, x, z) > feet + 0.35;
    if (!shut) return null;
    let best: { x: number; y: number; z: number } | null = null, near = Infinity;
    const spot = (a: number, j: number, c: number) => {
      if (!this.solid(a, j, c) || this.solid(a, j + 1, c)) return;
      const sx = a === i ? x : a + 0.5, sz = c === l ? z : c + 0.5, y = this.top(a, j, c, sx, sz), d = Math.hypot(sx - x, y - feet, sz - z);
      if (d < near && this.fits(sx, y, sz, tall)) { near = d; best = { x: sx, y, z: sz }; }
    };
    for (let a = i - 2; a <= i + 2; a++) for (let c = l - 2; c <= l + 2; c++) for (let j = Math.floor(feet) - 3; j <= feet + 3; j++) spot(a, j, c);
    for (let j = Math.floor(feet); !best && j <= this.height(x, z) + RISE + 1; j++) spot(i, j, l);
    return best;
  }
  /** Moves a body from (x, z) toward (nx, nz), sliding along what it meets and stepping up one block. */
  walk(x: number, z: number, nx: number, nz: number, y: number, tall: number) {
    const can = (ax: number, az: number) => {
      const f = this.reachFloor(ax, y, az);
      return f <= y + STEP && this.fits(ax, Math.max(f, y), az, tall) && (f <= y + 0.3 || this.fits(x, f, z, tall));
    };
    if (can(nx, nz)) return { x: nx, z: nz };
    if (can(nx, z)) return { x: nx, z };
    if (can(x, nz)) return { x, z: nz };
    return { x, z };
  }
  /** The highest floor under any part of the body, so a stride up starts when the toe meets the block. */
  reachFloor(x: number, y: number, z: number) {
    let f = this.floor(x, y, z);
    for (const [a, b] of [[RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]]) f = Math.max(f, this.floor(x + a, y, z + b));
    return f;
  }
  /** The top of the ground as seen from the sky: for creatures and dropped goods. */
  surface(x: number, z: number) { return this.near(x, z, 0) ? this.floor(x, this.height(x, z) + RISE, z) : this.height(x, z); }

  cells(): [number, number][] { return [...this.changes].sort((a, b) => a[0] - b[0]); }
  clear() { this.changes.clear(); this.columns.clear(); }

  /**
   * Sorted block numbers as gaps, grouped by what fills them: about four characters a block. With a region, only
   * that part of the land, so one swing of a pick writes a few hundred characters however much has been dug.
   */
  save(region?: string): DigSave {
    const by = new Map<number, number[]>();
    for (const [k, v] of this.cells()) {
      if (region !== undefined && regionOf(keyCell(k)) !== region) continue;
      const list = by.get(v) ?? [];
      list.push(k);
      by.set(v, list);
    }
    return { v: 2, blocks: Object.fromEntries([...by].map(([v, ks]) => [v, ks.map((k, n) => (k - (n ? ks[n - 1] : 0)).toString(36)).join(",")])) };
  }
  /**
   * Adds a save. Digging is permanent, so ground that has since become protected keeps the holes it had; only what
   * cannot be read or lies outside the land is left as nature made it. Returns how many entries that was.
   */
  load(raw: unknown): number {
    const s = raw as Partial<DigSave> | null | undefined;
    if (!s || s.v !== 2 || typeof s.blocks !== "object" || !s.blocks) return 0;
    let lost = 0;
    for (const [v, text] of Object.entries(s.blocks)) {
      const code = Number(v);
      if (typeof text !== "string" || !text || (code !== 0 && code !== LAMP && !MATTER_BY_CODE.has(code))) { lost++; continue; }
      let k = 0;
      for (const part of text.split(",")) {
        const gap = parseInt(part, 36);
        if (!Number.isSafeInteger(gap) || gap < 0) { lost++; break; }
        k += gap;
        const c = keyCell(k);
        if (this.size >= MAX_CHANGES || this.outside(c)) lost++;
        else this.set(c, code);
      }
    }
    return lost;
  }
  /** Holes from the first starter cut (2 m wide, half-metre slabs measured from the grass) opened in this ground. */
  loadStarterCut(raw: unknown) {
    if (!Array.isArray(raw)) return;
    const slabs = new Set(raw.filter((b) => Array.isArray(b) && b.length === 3 && b.every(Number.isSafeInteger)).map((b: number[]) => b.join()));
    for (const s of slabs) {
      const [a, b, k] = s.split(",").map(Number);
      for (let i = a * 2; i < a * 2 + 2; i++) for (let l = b * 2; l < b * 2 + 2; l++) {
        const h = this.height(i + 0.5, l + 0.5);
        for (let j = Math.floor(h - (k + 1) * 0.5); j <= Math.floor(h - k * 0.5); j++)
          if (slabs.has([a, b, Math.floor((h - j - 0.5) / 0.5)].join()) && this.solid(i, j, l) && !this.outside([i, j, l])) this.set([i, j, l], 0);
      }
    }
  }
}
export type DigSave = { v: 2; blocks: Record<string, string> };
