import assert from "node:assert/strict";
import { test } from "node:test";
import { isOre, LAYERS, layerAt, type Matter } from "../data/strata.ts";
import { type Cell, DigField } from "./digField.ts";
import { COVER, FLOOR, type Root } from "./geology.ts";

const bounds = { minX: -112, maxX: 236, minZ: -72, maxZ: 212 };
const hills = (x: number, z: number) => 6 + 3 * Math.sin(x * 0.03) + 2 * Math.cos(z * 0.045);
const land = (seed: number, roots: Root[] = [], refuse?: (c: Cell) => string | null) => { const f = new DigField(hills, bounds, refuse, seed); f.lie(seed, undefined, roots); return f; };
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** Every open block that can be come to from this one. */
function reach(f: DigField, from: Cell, most = 60000) {
  const seen = new Set([from.join()]), line = [from];
  for (let n = 0; n < line.length && n < most; n++) for (const [x, y, z] of SIDES) {
    const c: Cell = [line[n][0] + x, line[n][1] + y, line[n][2] + z], k = c.join();
    if (seen.has(k) || f.solid(...c) || f.depth(...c) < 0) continue;
    seen.add(k); line.push(c);
  }
  return seen;
}
type Room = { x: number; y: number; z: number; wide: number };
const rooms = (f: DigField) => {
  const nature = (f as unknown as { nature: { room: (a: number, c: number) => Room | null } }).nature, all: Room[] = [];
  for (let a = -2; a < 5; a++) for (let c = -1; c < 5; c++) { const o = nature.room(a, c); if (o && o.x > -100 && o.x < 220 && o.z > -60 && o.z < 200) all.push(o); }
  return all;
};
/** The open block at the heart of a cavern, or the nearest one to it. */
const heart = (f: DigField, o: Room): Cell | null => {
  for (let r = 0; r < 4; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let l = -r; l <= r; l++) { const c: Cell = [Math.floor(o.x) + i, Math.floor(o.y) + j, Math.floor(o.z) + l]; if (!f.solid(...c)) return c; }
  return null;
};

test("a world's ground is always the same, and another world's is its own", () => {
  const of = (seed: number) => { const f = land(seed), out: string[] = []; for (let i = 0; i < 40; i++) for (let l = 0; l < 40; l++) for (let j = -30; j < 4; j += 3) out.push(f.matter(i, j, l) ?? "-"); return out; };
  const a = of(5), b = of(6);
  assert.deepEqual(a, of(5));
  assert.ok(a.filter((m, n) => m !== b[n]).length > a.length * 0.05);
});

// one wide block of ground, taken stock of once
const SPAN = 84, stock = (() => {
  const f = land(7), count = LAYERS.map(() => new Map<Matter, number>()), all = LAYERS.map(() => 0), at = new Map<string, Matter>();
  for (let i = 0; i < SPAN; i++) for (let l = 0; l < SPAN; l++) for (let j = Math.floor(hills(i + 0.5, l + 0.5)) - 44; f.depth(i, j, l) > 0; j++) {
    const n = layerAt(f.depth(i, j, l)), m = f.matter(i, j, l);
    all[n]++;
    if (m && isOre(m)) { count[n].set(m, (count[n].get(m) ?? 0) + 1); at.set([i, j, l].join(), m); }
  }
  const veins: { ore: Matter; cells: Cell[] }[] = [], seen = new Set<string>();
  for (const [k, ore] of at) {
    if (seen.has(k)) continue;
    const cells: Cell[] = [k.split(",").map(Number) as unknown as Cell];
    seen.add(k);
    for (let n = 0; n < cells.length; n++) for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const c: Cell = [cells[n][0] + x, cells[n][1] + y, cells[n][2] + z], id = c.join();
      if (!seen.has(id) && at.get(id) === ore) { seen.add(id); cells.push(c); }
    }
    veins.push({ ore, cells });
  }
  return { f, per: (n: number, m: Matter) => (count[n].get(m) ?? 0) / all[n] * 1000, veins };
})();

test("every layer has its own ores, and the precious ones are rare", () => {
  const { per } = stock;
  const chief: [Matter, number][][] = [[["copper", 6], ["coal", 6], ["tin", 1.5]], [["iron", 6], ["coal", 4]], [["iron", 5], ["silver", 4]], [["blackiron", 6]], [["graveiron", 8]]];
  chief.forEach((ores, n) => { for (const [m, least] of ores) assert.ok(per(n, m) > least, `${m} in layer ${n + 1}: ${per(n, m).toFixed(1)} blocks in a thousand`); });
  assert.ok(per(2, "gold") > 0.1 && per(2, "gold") < per(2, "silver") / 4, `gold ${per(2, "gold").toFixed(2)}, silver ${per(2, "silver").toFixed(2)}`);
  for (const [n, gem] of [[3, "ruby"], [3, "sapphire"], [4, "ruby"], [4, "sapphire"]] as const) assert.ok(per(n, gem) > 0.1 && per(n, gem) < 6, `${gem} in layer ${n + 1}: ${per(n, gem).toFixed(2)}`);
  for (const m of ["graveiron", "blackiron", "ruby", "sapphire"] as const) assert.ok(per(0, m) + per(1, m) < 0.05, m + " far too near the grass");
});

test("each ore lies in its own way", () => {
  const shape = (ore: Matter) => {
    const own = stock.veins.filter((v) => v.ore === ore), big = own.filter((v) => v.cells.length >= 6);
    const span = (v: { cells: Cell[] }, a: number) => Math.max(...v.cells.map((c) => c[a])) - Math.min(...v.cells.map((c) => c[a])) + 1;
    const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / Math.max(1, n.length);
    return { size: mean(own.map((v) => v.cells.length)), most: Math.max(...own.map((v) => v.cells.length)), high: mean(big.map((v) => span(v, 1))), wide: mean(big.map((v) => Math.max(span(v, 0), span(v, 2)))), own, big };
  };
  const coal = shape("coal"), silver = shape("silver"), gold = shape("gold"), tin = shape("tin"), copper = shape("copper"), black = shape("blackiron");
  assert.ok(coal.big.length > 5 && coal.wide > coal.high * 2, `a bed of coal: ${coal.wide.toFixed(1)} wide, ${coal.high.toFixed(1)} high`);
  assert.ok(silver.big.length > 5 && silver.high > silver.wide * 1.4, `a thread of silver: ${silver.wide.toFixed(1)} wide, ${silver.high.toFixed(1)} high`);
  assert.ok(gold.most <= 6, `gold lies in lumps, ${gold.most} blocks at most`);
  assert.ok(tin.size < 6 && tin.size < copper.size, "tin is scattered in pockets");
  assert.ok(copper.wide > 4.5, "copper runs on");
  assert.ok(black.big.length > 5 && Math.abs(black.wide - black.high) < 2.2, `black iron is one mass: ${black.wide.toFixed(1)} by ${black.high.toFixed(1)}`);
  // a gem looks into the small hollow it lines
  let lined = 0, gems = 0;
  for (const gem of ["amethyst", "sapphire", "ruby"] as const) for (const { cells } of shape(gem).own) for (const [i, j, l] of cells) {
    gems++;
    search: for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (!stock.f.solid(i + x, j + y, l + z)) { lined++; break search; }
  }
  assert.ok(gems > 40 && lined > gems * 0.9, `${lined} of ${gems} gems by a hollow`);
  // and none is more than a miner can carry off in a load or two
  for (const { ore, cells } of stock.veins) assert.ok(cells.length < 75, `${cells.length} blocks of ${ore} in one vein`);
});

test("ore at the surface is the top of a vein that can be followed down, and the first leads into a cavern", () => {
  let led = 0, tries = 0;
  for (const seed of [3, 4, 5, 6, 7, 8]) {
    const at = { ore: "copper" as const, x: 60, z: 28 }, f = land(seed, [at]), bare = land(seed);
    const own: Cell[] = [];
    for (let i = 40; i < 80; i++) for (let l = 8; l < 48; l++) for (let j = -14; j < 14; j++) if (f.matter(i, j, l) === "copper" && bare.matter(i, j, l) !== "copper") own.push([i, j, l]);
    const first = own.filter((c) => f.depth(...c) < 2.6);
    assert.ok(first.length && Math.min(...first.map(([i, , l]) => Math.hypot(i + 0.5 - at.x, l + 0.5 - at.z))) < 2.6, "it starts right beside the seam");
    assert.ok(own.every((c) => f.depth(...c) >= 1), "and never breaks the turf");
    const deep = own.reduce((a, c) => (f.depth(...c) > f.depth(...a) ? c : a));
    assert.ok(f.depth(...deep) > 6.5, `it goes ${f.depth(...deep).toFixed(1)} m down`);
    // one block after another, corners counted, from the top to the foot
    const left = new Set(own.map(String)), line = [first[0]];
    for (let n = 0; n < line.length; n++) for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) { const c: Cell = [line[n][0] + x, line[n][1] + y, line[n][2] + z]; if (left.delete(c.join())) line.push(c); }
    assert.ok(line.some((c) => c.join() === deep.join()), "no gap a miner would lose it at");
    // past the foot: is there a way on into one of the great caverns?
    const foot: Cell[] = [];
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (!f.solid(deep[0] + x, deep[1] + y, deep[2] + z)) foot.push([deep[0] + x, deep[1] + y, deep[2] + z]);
    tries++;
    const open = foot.length ? reach(f, foot[0]) : new Set<string>();
    if (rooms(f).some((o) => { const h = heart(f, o); return h && open.has(h.join()); })) led++;
  }
  assert.ok(led >= tries - 2, `${led} of ${tries} led to a cavern`);
});

test("a vein is laid the way it can be dug", () => {
  // nothing may be dug to one side of the seam
  const f = land(3, [{ ore: "tin", x: 60, z: 28 }], ([i]) => (i > 60 ? "No." : null)), bare = land(3);
  let free = 0, shut = 0;
  for (let i = 40; i < 80; i++) for (let l = 8; l < 48; l++) for (let j = -14; j < 14; j++) if (f.matter(i, j, l) === "tin" && bare.matter(i, j, l) !== "tin") { if (i > 60) shut++; else free++; }
  assert.ok(free > shut * 6, `${free} blocks can be reached, ${shut} cannot`);
});

test("great caverns are joined by passages, and all of it keeps clear of the grass, the edge of the land and firm ground", () => {
  let joined = 0, all = 0, big = 0;
  for (const seed of [3, 9]) {
    const f = land(seed), list = rooms(f).map((o) => ({ o, h: heart(f, o) })).filter((r) => r.h);
    assert.ok(list.length > 25, list.length + " caverns");
    const left = new Set(list);
    for (const r of list) {
      if (!left.has(r)) continue;
      const open = reach(f, r.h!), met = list.filter((q) => open.has(q.h!.join()));
      for (const q of met) left.delete(q);
      all += met.length; if (met.length > 1) joined += met.length;
      big = Math.max(big, open.size);
    }
  }
  assert.ok(joined > all * 0.75, `${joined} of ${all} caverns joined to another`);
  assert.ok(big > 3000, `the greatest system has ${big} open blocks`);
  const f = land(3);
  f.lie(3, (i) => i > 40 && i < 50);
  for (let i = bounds.minX - 3; i < bounds.maxX + 3; i += 1) for (let l = bounds.minZ - 3; l < bounds.maxZ + 3; l += 5) for (let j = -48; j < 8; j += 2) {
    const d = f.depth(i, j, l);
    if (d <= 0 || f.solid(i, j, l)) continue;
    assert.ok(d >= COVER && d <= FLOOR, `${d.toFixed(1)} m down`);
    assert.ok(i >= bounds.minX && i < bounds.maxX && l >= bounds.minZ && l < bounds.maxZ, "out of the land");
    assert.ok(i <= 40 || i >= 50, "in firm ground");
  }
});

test("loose ore in the grass lies over a vein that is there, can be dug, and is gone once somebody has dug there", () => {
  const f = land(7), signs = f.signs(60, 60, 60);
  assert.ok(signs.length >= 8 && signs.length < 60, signs.length + " signs within sixty metres");
  for (const { ore, at } of signs) {
    assert.equal(f.matter(...at), ore);
    assert.ok(f.depth(...at) < 5, "a few blocks down");
    assert.equal(f.digIssue(at), null);
  }
  const [i, , l] = signs[0].at;
  f.dig([i, Math.floor(hills(i + 0.5, l + 0.5) - 0.5), l]);
  assert.equal(f.signs(60, 60, 60).length, signs.length - 1);
  assert.equal(land(7, [], () => "No.").signs(60, 60, 60).length, 0, "never where nobody may dig");
});

test("what lies in a world does not hang on how far its story has gone", () => {
  // the ground under a wall that may be dug only once its gate has been opened, with seams coming to the surface beside it
  let open = false;
  const wall = (i: number) => i >= 40 && i < 46, roots: Root[] = [{ ore: "iron", x: 36, z: 20 }, { ore: "iron", x: 49, z: 60 }];
  const f = new DigField(hills, bounds, (c) => (wall(c[0]) && !open ? "Shut." : null));
  const lies = (seed: number) => { f.lie(seed, wall, roots); return JSON.stringify((f as unknown as { nature: { roots: unknown } }).nature.roots); };
  for (let seed = 1; seed <= 60; seed++) {
    open = false;
    const shut = lies(seed);
    open = true;
    assert.equal(lies(seed), shut, `world ${seed}`);
  }
});
