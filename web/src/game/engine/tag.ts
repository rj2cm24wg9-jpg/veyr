/**
 * Budget attribution tags (Docs/perf/README.md §3): a category and an owner on a mesh or on any object above it.
 * Two plain fields in `userData`; nothing reads them outside the benchmark and the developer overlay.
 */
export const CATS = ["terrain", "foliage", "building", "prop", "actor", "fx", "water", "sky", "ui"] as const;
export type Cat = (typeof CATS)[number];

interface Node {
  userData: Record<string, unknown>;
  parent?: Node | null;
}

/** Tags `o` (and so everything under it that carries no nearer tag). An omitted owner is left as it was. Returns `o`. */
export function tag<T extends Node>(o: T, cat: Cat, owner?: string): T {
  o.userData.cat = cat;
  if (owner !== undefined) o.userData.owner = owner;
  return o;
}

/** Sets only the owner: a zone id, or "shared". Returns `o`. */
export function own<T extends Node>(o: T, owner: string): T {
  o.userData.owner = owner;
  return o;
}

/**
 * Files every mesh under `root` that has no category of its own, or above it, under `cat`. The zone builders tag
 * what they know (terrain, batches, water, effects, backdrops); what is left is the hand-placed, one-off dressing
 * of a zone (doors, gates, banners, levers, signs), which is `prop`. Returns how many it tagged.
 */
export function tagRest(root: { traverse(f: (o: Node) => void): void }, cat: Cat): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as Node & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean };
    if ((m.isMesh || m.isPoints || m.isLine) && tagOf(m).cat === null) {
      m.userData.cat = cat;
      n++;
    }
  });
  return n;
}

/** The nearest category and the nearest owner on `o` or above it; null where nothing carries one. */
export function tagOf(o: Node): { cat: Cat | null; owner: string | null } {
  let cat: Cat | null = null;
  let owner: string | null = null;
  for (let q: Node | null | undefined = o; q && (cat === null || owner === null); q = q.parent) {
    const c = q.userData.cat;
    if (cat === null && typeof c === "string" && (CATS as readonly string[]).includes(c)) cat = c as Cat;
    const w = q.userData.owner;
    if (owner === null && typeof w === "string" && w) owner = w;
  }
  return { cat, owner };
}

const STRUCTURE = /^(stone|planks|shingle|thatch|window|plaster|flagstone|brick|timber|roof|wall|floor|slate|tile|cobble|marble)/i;
const GROWTH = /^(leaf|dead|grass|fern|wheat|bush|hedge|reed|moss|ivy|flower)/i;

/**
 * The category of a static batch mesh from its material key. A batch merges everything of one material into one
 * draw, so the mesh can carry one category only: masonry, carpentry and roofing are `building`, growth is
 * `foliage`, and the rest (`flat`, `metal`, `bark`, `ember`, `paint`, `clutter`: furniture, fittings, dressing) is `prop`.
 */
export function catOfKey(key: string): Cat {
  return STRUCTURE.test(key) ? "building" : GROWTH.test(key) ? "foliage" : "prop";
}

export interface DrawRow {
  pass: string;
  cat: string | null;
  owner: string | null;
  calls: number;
  tris: number;
}

/** Sums draw rows by a key and reports the share that carries both a category and an owner. */
export function attribute(rows: DrawRow[], key: (r: DrawRow) => string) {
  const by: Record<string, { calls: number; tris: number }> = {};
  let calls = 0;
  let tris = 0;
  let tc = 0;
  let tt = 0;
  for (const r of rows) {
    const b = (by[key(r)] ??= { calls: 0, tris: 0 });
    b.calls += r.calls;
    b.tris += r.tris;
    calls += r.calls;
    tris += r.tris;
    if (r.cat && r.owner) {
      tc += r.calls;
      tt += r.tris;
    }
  }
  return { by, calls, tris, attributedCalls: calls ? tc / calls : 1, attributedTris: tris ? tt / tris : 1 };
}
