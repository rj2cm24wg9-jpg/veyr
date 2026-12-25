import assert from "node:assert/strict";
import { test } from "node:test";
import { DigField, EYE_GAP, type Cell } from "../world/digField.ts";
import { isOre, MATTER, type Matter } from "../data/strata.ts";
import * as THREE from "three";
import { buildPiece, daylight, type Built, DigView, type Piece, pieceOf, sidesOf, type Sight, sightFrom, squareOpen } from "./digMesh.ts";
import { FarSmall } from "./far-small.ts";
import { installWeathered } from "../look/weathered.ts";
import { setLowTierModels } from "./lowTier.ts";
import { NodeBatch } from "../world/node-batch.ts";

const isGem = (m: Matter) => m === "amethyst" || m === "sapphire" || m === "ruby";
const bounds = { minX: -64, maxX: 64, minZ: -64, maxZ: 64 };
/** How high over the ground a miner's eye is. */
const EYE = 1.62;
const lawn = () => ({ color: [1, 1, 1], splat: [1, 0, 0] }) as const;
/** A 2 m grid split the way the terrain splits it, so squares are not flat. */
const bumpy = (x: number, z: number) => {
  const h = (a: number, b: number) => Math.sin(a * 0.9) * 1.1 + Math.cos(b * 0.7 + a) * 0.8 + 3;
  const a = Math.floor(x / 2), b = Math.floor(z / 2), u = x / 2 - a, v = z / 2 - b;
  return u + v <= 1 ? h(a, b) + (h(a + 1, b) - h(a, b)) * u + (h(a, b + 1) - h(a, b)) * v
    : h(a + 1, b + 1) + (h(a, b + 1) - h(a + 1, b + 1)) * (1 - u) + (h(a + 1, b) - h(a + 1, b + 1)) * (1 - v);
};
function around(f: DigField, c: Cell) {
  const [a, b, d] = pieceOf(c), out: Built[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) out.push(buildPiece(f, [a + i, b + j, d + l], lawn));
  return out;
}
type Edge = { n: number; a: number[]; b: number[] };
function edges(parts: Built[]) {
  const count = new Map<string, Edge>();
  for (const p of parts) for (const g of [p.rock, p.lawn]) {
    const at = (n: number) => g.position.slice(n * 3, n * 3 + 3), k = (v: number[]) => v.map((q) => Math.round(q * 1e4)).join();
    for (let t = 0; t < g.index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = at(g.index[t + e]), b = at(g.index[t + (e + 1) % 3]), ka = k(a), kb = k(b);
      if (ka === kb) continue;
      const id = ka < kb ? ka + "|" + kb : kb + "|" + ka, s = count.get(id) ?? { n: 0, a, b };
      s.n += ka < kb ? 1 : -1;
      count.set(id, s);
    }
  }
  return [...count.values()].filter((e) => e.n !== 0);
}

test("the skin of a hole has no gaps, and its only edge lies on the terrain's own squares", () => {
  const f = new DigField(bumpy, bounds);
  const y = Math.floor(bumpy(15.5, 15.5) - 0.5);
  for (const c of [[15, y, 15], [15, y - 1, 15], [16, y - 1, 15], [16, y - 2, 16], [15, y - 2, 15]] as Cell[]) if (f.solid(...c)) assert.ok(f.dig(c));
  // hidden hollows run on past the 48 m box of pieces built here, so its outer faces are left out
  const outer = (p: number[]) => p.some((v) => v < -14.5 || v > 30.5);
  const parts = around(f, [15, y, 15]), rim = edges(parts).filter((e) => !outer(e.a) && !outer(e.b));
  assert.ok(rim.length > 0);
  for (const { a, b } of rim) for (const p of [a, b]) {
    assert.ok(Math.abs(p[1] - bumpy(p[0], p[2])) < 1e-6, "an open edge off the grass at " + p);
    assert.ok(p[0] % 2 === 0 || p[2] % 2 === 0, "an open edge inside a terrain square at " + p);
  }
  // the terrain drops exactly the squares the skin draws
  let area = 0;
  for (let a = 0; a < 20; a++) for (let b = 0; b < 20; b++) if (squareOpen(f, a, b)) area++;
  assert.ok(area >= 4 && area <= 16, area + " squares");
});

test("nobody can see through the ground beside anything dug, laid or beaten flat, on any slope", () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lands = [bumpy, ...[0.2, 0.45, 0.8, 1.3].map((s) => (x: number, z: number) => 4.3 + (x - 15) * s + (z - 15) * s * 0.4 + Math.sin(z * 0.9) * 0.3)];
  const did = { dig: 0, place: 0, tamp: 0 };
  for (const [n, land] of lands.entries()) for (let round = 0; round < 3; round++) {
    // squares of the terrain are two flat triangles, whatever it was made from
    const grid = (a: number, b: number) => land(a * 2, b * 2), height = n ? (x: number, z: number) => {
      const a = Math.floor(x / 2), b = Math.floor(z / 2), u = x / 2 - a, v = z / 2 - b;
      return u + v <= 1 ? grid(a, b) + (grid(a + 1, b) - grid(a, b)) * u + (grid(a, b + 1) - grid(a, b)) * v
        : grid(a + 1, b + 1) + (grid(a, b + 1) - grid(a + 1, b + 1)) * (1 - u) + (grid(a + 1, b) - grid(a + 1, b + 1)) * (1 - v);
    } : land;
    const f = new DigField(height, bounds);
    for (let k = 0; k < 14; k++) {
      const i = 13 + Math.floor(rnd() * 5), l = 13 + Math.floor(rnd() * 5), top = Math.ceil(height(i + 0.5, l + 0.5) - 0.5) - 1, what = rnd();
      if (what < 0.4) { if (f.tamp([i, top, l])) did.tamp++; }
      else if (what < 0.7) { if (f.dig([i, top - (rnd() < 0.3 ? 1 : 0), l])) did.dig++; }
      else if (f.place([i, top + 1, l], "soil")) did.place++;
    }
    const [a, b, c] = pieceOf([15, Math.floor(height(15.5, 15.5)), 15]), parts: Built[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let d = -1; d <= 1; d++) parts.push(buildPiece(f, [a + i, b + j, c + d], lawn));
    for (const { a, b } of edges(parts)) for (const p of [a, b]) {
      if (p.some((v, k) => k !== 1 && (v < 2 || v > 28)) || p[1] < height(p[0], p[2]) - 5) continue; // hollows run on out of the pieces built here
      assert.ok(Math.abs(p[1] - height(p[0], p[2])) < 1e-6 && (p[0] % 2 === 0 || p[2] % 2 === 0), `a gap at ${p.map((v) => v.toFixed(2))} on land ${n}, round ${round}`);
    }
  }
  assert.ok(Math.min(did.dig, did.place, did.tamp) > 20, JSON.stringify(did));
});

test("untouched grass beside a hole is drawn at exactly its own height", () => {
  const f = new DigField(bumpy, bounds);
  f.dig([10, Math.floor(bumpy(10.5, 10.5) - 0.5), 10]);
  let n = 0;
  for (const p of around(f, [10, 2, 10])) for (let v = 0; v < p.lawn.position.length; v += 3) {
    const [x, y, z] = p.lawn.position.slice(v, v + 3);
    if (x % 1 === 0 && z % 1 === 0 && Math.max(Math.abs(x - 10.5), Math.abs(z - 10.5)) > 1) { assert.equal(y, bumpy(x, z)); n++; }
  }
  assert.ok(n > 8);
});

test("the turf keeps the height of its land right up to the edge of a hole", () => {
  // sunk, it leaves plants and feet standing in the air, and jumps wherever the land passes from one block down to the next
  let corners = 0;
  for (const slope of [0, 0.13, 0.2]) for (const base of [40, 40.45, 40.9]) {
    const land = (x: number, z: number) => base + x * slope - z * slope * 0.6, f = new DigField(land, bounds, () => null, 7);
    for (let i = 0; i < 4; i++) for (let l = 0; l < 3; l++) { const top = Math.ceil(land(i + 0.5, l + 0.5) - 0.5) - 1; for (let q = 0; q < 2; q++) assert.ok(f.dig([i, top - q, l])); }
    for (const { lawn: g } of around(f, [1, 40, 1])) for (let v = 0; v < g.position.length; v += 3) {
      const [x, y, z] = g.position.slice(v, v + 3);
      if (x % 1 || z % 1) corners++;
      assert.ok(Math.abs(y - land(x, z)) < 0.02 + slope * 0.8, `turf at ${[x, y, z].map((q) => q.toFixed(2))} on land at ${land(x, z).toFixed(2)}, slope ${slope}`);
    }
  }
  assert.ok(corners > 60, corners + " corners at an edge");
});

test("the open sides of a block are told just as they are drawn", () => {
  const f = new DigField(bumpy, bounds, () => null, 7), y = Math.floor(bumpy(3.5, 3.5) - 0.5), key = (p: readonly number[]) => p.map((v) => v.toFixed(5)).join();
  let r = 9;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, some = (): Cell => [Math.floor(rnd() * 6), y + 1 - Math.floor(rnd() * 4), Math.floor(rnd() * 6)];
  for (let n = 0; n < 60; n++) { const c = some(); if (!f.solid(...c)) f.place(c, "soil"); else if (n % 5) f.dig(c); else f.tamp(c); }
  const drawn = new Set<string>();
  for (const { rock, lawn: turf } of around(f, [3, y, 3])) for (const g of [rock, turf]) for (let t = 0; t < g.index.length; t += 3)
    drawn.add([0, 1, 2].map((e) => key(g.position.slice(g.index[t + e] * 3, g.index[t + e] * 3 + 3))).sort().join("|"));
  let sides = 0;
  for (let i = 0; i < 6; i++) for (let l = 0; l < 6; l++) for (let j = y - 3; j < y + 3; j++) {
    if (!f.solid(i, j, l)) continue;
    for (const { n, at } of sidesOf(f, [i, j, l])) {
      assert.ok(!f.solid(i + n[0], j + n[1], l + n[2]));
      // a side of untouched land between two of its own steps has no area, and is not drawn
      if (new Set(at.map(key)).size < 4) continue;
      for (const half of [[0, 1, 2], [1, 2, 3]]) assert.ok(drawn.has(half.map((k) => key(at[k])).sort().join("|")), `side ${n} of ${[i, j, l]} is not on the ground`);
      sides++;
    }
  }
  assert.ok(sides > 60, sides + " sides");
});

test("the grass is worn to soil at the edge of a hole and nowhere else", () => {
  const f = new DigField(() => 40, bounds, () => null, 7);
  f.dig([3, 39, 3]);
  let worn = 0, green = 0;
  for (const { lawn: g } of around(f, [3, 39, 3])) for (let n = 0; n < g.position.length / 3; n++) {
    const [x, , z] = g.position.slice(n * 3, n * 3 + 3), { color, splat } = lawn(), beside = x > 2.4 && x < 4.6 && z > 2.4 && z < 4.6;
    const own = [...color, ...splat].every((v, k) => Math.abs(v - (k < 3 ? g.color[n * 3 + k] : g.splat[n * 3 + k - 3])) < 1e-6);
    assert.equal(own, !beside, `turf at ${x.toFixed(2)},${z.toFixed(2)}`);
    const [turf, soil, rock] = g.splat.slice(n * 3, n * 3 + 3), sum = turf + soil + rock;
    if (beside) { worn++; assert.ok(soil / sum > 0.8 && sum > 1.8, "bare earth, not grass, and said to be worn"); } else { green++; assert.ok(Math.abs(sum - 1) < 1e-6, "whole turf is the land's own"); }
  }
  assert.ok(worn >= 4 && green > 8, `${worn} worn, ${green} green`);
});

test("on a slope that soil runs out into the grass too, with no hard line where the land climbs a block", () => {
  let shared = 0, worn = 0;
  for (const slope of [0.1, 0.2, 0.35]) for (let n = 0; n < 24; n++) {
    const f = new DigField((x, z) => 10.23 + slope * (x + 0.4 * z), bounds, () => null, 3), i = 2 + n % 6 * 2, l = 3 + Math.floor(n / 6) * 3, c: Cell = [i, Math.floor(f.height(i + 0.5, l + 0.5) - 0.5), l], seen = new Map<string, string>();
    assert.ok(f.dig(c));
    for (const j of [0, 1]) {
      const { lawn: g } = buildPiece(f, [0, j, 0], lawn);
      for (let v = 0; v < g.position.length / 3; v++) {
        const at = g.position.slice(v * 3, v * 3 + 3).map((q) => q.toFixed(4)).join(), paint = [...g.color.slice(v * 3, v * 3 + 3), ...g.splat.slice(v * 3, v * 3 + 3)].map((q) => q.toFixed(4)).join(), had = seen.get(at);
        if (had) { shared++; assert.equal(paint, had, `slope ${slope}, hole ${c}, turf at ${at}`); }
        if (g.splat[v * 3 + 1] > 0.8) worn++;
        seen.set(at, paint);
      }
    }
  }
  assert.ok(shared > 100 && worn > 200, `${shared} shared, ${worn} worn`);
});

test("every face of cut ground can tell which side of its block it is", () => {
  // the paint is laid on from that side: were a face to take itself for another, its stones would be drawn out into streaks
  const f = new DigField(bumpy, bounds, () => null, 7), y = Math.floor(bumpy(3.5, 3.5) - 0.5);
  let r = 5, faces = 0;
  for (let n = 0; n < 120; n++) { r = (r * 16807) % 2147483647; const c: Cell = [r % 6, y - (r >> 8) % 5, (r >> 16) % 6]; if (f.solid(...c)) f.dig(c); }
  for (const { rock: g } of around(f, [3, y, 3])) for (let t = 0; t < g.index.length; t += 3) {
    const at = [0, 1, 2].map((e) => g.at.slice(g.index[t + e] * 3, g.index[t + e] * 3 + 3)), p = [0, 1, 2].map((e) => g.position.slice(g.index[t + e] * 3, g.index[t + e] * 3 + 3));
    const still = [0, 1, 2].filter((k) => at.every((a) => a[k] === at[0][k]));
    assert.equal(still.length, 1, "a face with " + still.length + " sides at " + p[0]);
    // and over the rest of it the two others run from one edge of the block to the next
    for (const k of [0, 1, 2]) if (k !== still[0]) assert.deepEqual([...new Set(at.map((a) => a[k]))].sort(), [0, 1]);
    faces++;
  }
  assert.ok(faces > 400, faces + " faces");
});
test("a tunnel is dark away from the sky, and a lamp lights it", () => {
  const f = new DigField(() => 0, bounds);
  for (let j = -1; j >= -4; j--) f.dig([0, j, 0]);
  for (let i = 1; i < 14; i++) for (const j of [-4, -3]) f.dig([i, j, 0]);
  const p = pieceOf([4, -4, 0]);
  const at = daylight(f, p);
  assert.equal(at(0, 1, 0)[0], 1, "over the shaft it is day");
  const foot = at(0, -3, 0)[0];
  assert.ok(foot >= f.daylit(0, -3, 0) - 1e-6 && foot > 0.5 && foot < 0.8, "down the shaft there is as much of it as its mouth lets in: " + foot);
  assert.ok(foot > at(1, -3, 0)[0]);
  assert.ok(at(3, -3, 0)[0] < 0.5 && at(3, -3, 0)[0] > at(8, -3, 0)[0]);
  assert.ok(at(12, -3, 0)[0] < 0.05);
  assert.ok(f.hang([12, -3, 0]));
  const lit = daylight(f, p);
  assert.equal(lit(12, -3, 0)[1], 1);
  assert.ok(lit(9, -4, 0)[1] > 0.3);
});

test("a cut re-draws in a few milliseconds even in hollow ground", () => {
  const f = new DigField(() => 0, bounds);
  for (let j = -1; j >= -14; j--) f.dig([0, j, 0]);
  buildPiece(f, [0, -1, 0], lawn);
  const t = performance.now();
  for (let n = 0; n < 10; n++) buildPiece(f, [0, -1, 0], lawn);
  assert.ok((performance.now() - t) / 10 < 40);
  // light spreads from the brightest first: no block has less than its brightest neighbour can give it
  const at = daylight(f, [0, -1, 0]);
  for (let i = 1; i < 15; i++) for (let j = -15; j < -1; j++) for (let l = 1; l < 15; l++) if (!f.solid(i, j, l)) for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]])
    if (!f.solid(i + x, j + y, l + z)) assert.ok(at(i, j, l)[0] >= at(i + x, j + y, l + z)[0] * 0.74 - 0.03, `${[i, j, l]}`);
  console.log("piece ms", ((performance.now() - t) / 10).toFixed(2));
});

test("no wall is cut open by the edge of a wide phone screen, wherever the body stands in a tunnel", () => {
  const near = 0.045, tall = Math.tan(70 * Math.PI / 360), wide = tall * 844 / 390;
  // the lens cuts whatever lies in the near rectangle: its farthest corner is the closest rock may come
  const lens = near * Math.hypot(1, tall, wide);
  let closest = Infinity;
  for (let seed = 0; seed < 12; seed++) {
    const f = new DigField(() => 0, bounds, () => null, seed * 7919);
    for (let i = 0; i < 6; i++) for (const j of [-9, -8]) f.dig([i, j, 4 + seed]);
    const parts = around(f, [3, -9, 4 + seed]);
    for (const [ox, oz] of [[0.32, 0.32], [0.68, 0.32], [0.5, 0.68], [0.68, 0.68]]) for (const i of [2, 3, 4, 5]) {
      const y = f.roof(i + ox, -8.5, 4 + seed + oz) - EYE_GAP, at = f.eye(i + ox, y, 4 + seed + oz);
      for (const { rock: g } of parts) for (let t = 0; t < g.index.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((e) => g.position.slice(g.index[t + e] * 3, g.index[t + e] * 3 + 3));
        if (Math.abs(a[0] - at.x) > 2 || Math.abs(a[1] - y) > 2 || Math.abs(a[2] - at.z) > 2) continue;
        // points across the face are near enough together to stand for it
        for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) {
          const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u / 6 + (c[k] - a[k]) * v / 6);
          closest = Math.min(closest, Math.hypot(p[0] - at.x, p[1] - y, p[2] - at.z));
        }
      }
    }
  }
  assert.ok(closest > lens, `rock ${closest.toFixed(3)} m from the eye, and the lens reaches ${lens.toFixed(3)}`);
});

test("a dug-out vein carries its own ore's colour, and bare rock away from ore carries none", () => {
  const f = new DigField(() => 40, bounds, () => null, 7);
  let hit: Cell | null = null;
  for (let j = 32; j > 4 && !hit; j--) for (let i = -30; i < 30 && !hit; i++) for (let l = -30; l < 30 && !hit; l++) if (f.matter(i, j, l) === "copper" && f.solid(i - 1, j, l)) hit = [i, j, l];
  assert.ok(hit, "no copper to dig out");
  f.dig([hit[0] - 1, hit[1], hit[2]]);
  let ore = 0, bare = 0;
  for (const { rock } of around(f, hit)) {
    const n = rock.position.length / 3;
    assert.equal(rock.kind.length, n * 4);
    assert.equal(rock.vein.length, n * 4);
    for (let v = 0; v < n; v++) {
      const [r, g, b, share] = rock.vein.slice(v * 4, v * 4 + 4);
      assert.ok(share >= 0 && share <= 1);
      if (rock.kind[v * 4 + 3] > 0) { assert.ok(share > 0, "a corner of an ore block with no ore in it"); ore++; }
      if (!share && rock.kind[v * 4 + 3] >= 0) { assert.deepEqual([r, g, b], [0, 0, 0]); bare++; }
    }
  }
  assert.ok(ore >= 4 && bare > 0, ore + " ore corners, " + bare + " bare");
});

/** Where a line first meets the skin, and whether it is leaving the rock there. */
function leaves(skin: Float64Array, from: number[], way: number[]) {
  let first = Infinity, out = false;
  const [fx, fy, fz] = from, [wx, wy, wz] = way;
  for (let t = 0; t < skin.length; t += 9) {
    const sx = fx - skin[t], sy = fy - skin[t + 1], sz = fz - skin[t + 2];
    if (Math.abs(sx) > 2.5 || Math.abs(sy) > 2.5 || Math.abs(sz) > 2.5) continue;
    const ax = skin[t + 3] - skin[t], ay = skin[t + 4] - skin[t + 1], az = skin[t + 5] - skin[t + 2];
    const bx = skin[t + 6] - skin[t], by = skin[t + 7] - skin[t + 1], bz = skin[t + 8] - skin[t + 2];
    const hx = wy * bz - wz * by, hy = wz * bx - wx * bz, hz = wx * by - wy * bx, det = ax * hx + ay * hy + az * hz;
    if (Math.abs(det) < 1e-9) continue;
    const u = (sx * hx + sy * hy + sz * hz) / det, qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax;
    const v = (wx * qx + wy * qy + wz * qz) / det, d = (bx * qx + by * qy + bz * qz) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 || d < 0 || d >= first) continue;
    // the line runs with the face's outward side when it is on its way out
    first = d; out = det < 0;
  }
  return out;
}

test("a hollow nobody has broken into costs nothing, and is all there the moment somebody does", () => {
  let hidden = 0, opened = 0;
  for (const seed of [2, 5, 11]) {
    const f = new DigField(() => 40, bounds, () => null, seed), sides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    // a gallery through the rock, and everything that can be come to from it
    const line: Cell[] = [], seen = new Set<string>();
    for (let i = -20; i < 20; i++) for (const j of [22, 23]) { if (f.solid(i, j, 3)) f.dig([i, j, 3]); line.push([i, j, 3]); seen.add([i, j, 3].join()); }
    for (let n = 0; n < line.length; n++) for (const [x, y, z] of sides) { const c: Cell = [line[n][0] + x, line[n][1] + y, line[n][2] + z]; if (!seen.has(c.join()) && !f.solid(...c) && Math.max(...c.map(Math.abs)) < 60) { seen.add(c.join()); line.push(c); } }
    const pocket: Cell[] = [];
    for (let a = -2; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = -2; c < 2; c++) {
      const p: Piece = [a, b, c], light = daylight(f, p), shut = new Set<string>();
      let faces = 0;
      for (let i = a * 16 - 1; i < a * 16 + 17; i++) for (let j = b * 16 - 1; j < b * 16 + 17; j++) for (let l = c * 16 - 1; l < c * 16 + 17; l++) if (light.shut(i, j, l)) {
        assert.ok(!f.solid(i, j, l) && !seen.has([i, j, l].join()), "left out, though one can walk into it: " + [i, j, l]);
        shut.add([i, j, l].join()); hidden++;
        if (!pocket.length) pocket.push([i, j, l]);
      }
      const open = (i: number, j: number, l: number) => !f.solid(i, j, l) && !shut.has([i, j, l].join());
      for (let i = a * 16; i < a * 16 + 16; i++) for (let j = b * 16; j < b * 16 + 16; j++) for (let l = c * 16; l < c * 16 + 16; l++) for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) if (open(i, j, l) !== open(i + x, j + y, l + z)) faces++;
      const { rock } = buildPiece(f, p, lawn);
      assert.equal(rock.index.length / 6, faces, "every face of what is open, and no other");
    }
    // break into one of them from beside it: the block next to it is all it takes
    if (!pocket.length) continue;
    const c = pocket[0], count = () => { let n = 0; for (const p of around(f, c)) n += p.rock.index.length; return n; }, was = count();
    let wall = c;
    while (!f.solid(...wall)) wall = [wall[0], wall[1], wall[2] + 1];
    f.dig(wall);
    assert.ok(count() > was + 60, "the pocket is drawn once it is open");
    opened++;
  }
  assert.ok(hidden > 100 && opened > 0, `${hidden} blocks left out, ${opened} pockets opened`);
});

test("every crystal is rooted in the rock it stands on, and shows its outside", () => {
  let seen = 0, loose = 0;
  for (let seed = 1; seed < 9; seed++) for (const along of [0, 1, 2]) {
    const f = new DigField(() => 40, bounds, () => null, seed);
    let hit: Cell | null = null;
    for (let j = 28; j > 5 && !hit; j--) for (let i = -30; i < 30 && !hit; i++) for (let l = -30; l < 30 && !hit; l++) if (/ruby|sapphire|amethyst/.test(f.matter(i, j, l) ?? "") && f.solid(i, j, l)) hit = [i, j, l];
    if (!hit) continue;
    for (let n = -3; n <= 3; n++) f.dig([0, 1, 2].map((k) => hit![k] + (k === along ? n : 0)) as unknown as Cell);
    const parts = around(f, hit), skin = Float64Array.from(parts.flatMap(({ rock: g }) => g.index.flatMap((n) => g.position.slice(n * 3, n * 3 + 3))));
    for (const { gem: g } of parts) for (let v = 0, end = g.position.length / 3; v < end;) {
      // a crystal's faces follow one another and all meet at its tip, the last corner of each second or only face
      const at = (n: number) => g.position.slice(n * 3, n * 3 + 3), size = v % 273 < 168 ? 42 : 15, step = size === 42 ? 7 : 3;
      const feet = Array.from({ length: size / step }, (_, n) => at(v + n * step)), tip = at(v + size - 1);
      const foot = [0, 1, 2].map((k) => feet.reduce((sum, p) => sum + p[k], 0) / feet.length), way = tip.map((q, k) => q - foot[k]);
      assert.deepEqual(at(v + step - 1), tip);
      feet.forEach((p, n) => {
        const w = v + n * step, next = at(w + 1), mid = p.map((q, k) => (q + next[k]) / 2 - foot[k]);
        assert.ok(mid[0] * g.normal[w * 3] + mid[1] * g.normal[w * 3 + 1] + mid[2] * g.normal[w * 3 + 2] > 0, "a crystal turned inside out");
      });
      seen++; if (!leaves(skin, foot, way)) loose++;
      v += size;
    }
  }
  assert.ok(seen > 1000);
  assert.equal(loose, 0, loose + " of " + seen + " crystals hang in the air");
});

test("gems stand out of the rock as whole crystals, always the same ones, and none reaches the eye", () => {
  const near = 0.045, tall = Math.tan(70 * Math.PI / 360), lens = near * Math.hypot(1, tall, tall * 844 / 390);
  const gems = new Set(["ruby", "sapphire", "amethyst"]);
  let holes = 0, closest = Infinity;
  // the last three hold gems on bulging rock, where a crystal once came within 6 cm
  for (const seed of [1, 2, 3, 4, 5, 6, 38, 120, 121]) {
    const f = new DigField(() => 40, bounds, () => null, seed);
    let hit: Cell | null = null;
    for (let j = 28 - seed % 14; j > 2 && !hit; j--) for (let i = -30; i < 30 && !hit; i++) for (let l = -30; l < 30 && !hit; l++) if (gems.has(f.matter(i, j, l) ?? "") && f.solid(i, j, l)) hit = [i, j, l];
    if (!hit) continue;
    holes++;
    // a man-high tunnel through the middle of the gems, so they show on the walls, the roof and the floor
    const [i, j, l] = hit;
    for (let n = -3; n <= 3; n++) for (const y of [j, j + 1]) f.dig(seed % 2 ? [i + n, y, l] : [i, y, l + n]);
    const parts = around(f, hit), again = around(f, hit), gem = parts.filter((p) => p.gem.index.length);
    assert.ok(gem.length, "no crystals on dug-out gems, seed " + seed);
    assert.deepEqual(parts.map((p) => p.gem.position), again.map((p) => p.gem.position));
    for (const p of parts) for (const o of p.ore) assert.ok(!gems.has(o.matter), "a lump of ore where crystals stand");
    for (const { gem: g } of gem) {
      const n = g.position.length / 3;
      assert.deepEqual([g.normal.length, g.color.length, g.own.length, g.dig.length, g.at.length, g.kind.length, g.vein.length].map((v) => v / n), [3, 3, 3, 4, 3, 4, 4]);
      assert.ok(Math.max(...g.index) < n && g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
      for (let v = 0; v < n; v += 1) assert.equal(g.kind[v * 4 + 3], 2);
      for (let k = -3; k <= 3; k++) for (const [ox, oz] of [[0.32, 0.32], [0.68, 0.32], [0.5, 0.68], [0.68, 0.68], [0.5, 0.5]]) {
        const x = i + ox + (seed % 2 ? k : 0), z = l + oz + (seed % 2 ? 0 : k), y = f.roof(x, j + 0.5, z) - EYE_GAP, at = f.eye(x, y, z);
        for (let t = 0; t < g.index.length; t += 3) {
          const [a, b, c] = [0, 1, 2].map((e) => g.index[t + e] * 3);
          // corners, and points across the face
          for (const [p, q] of [[0, 0], [1, 0], [0, 1], [0.33, 0.33], [0.5, 0.5], [0.5, 0], [0, 0.5]]) {
            const w = (m: number) => g.position[a + m] + (g.position[b + m] - g.position[a + m]) * p + (g.position[c + m] - g.position[a + m]) * q;
            closest = Math.min(closest, Math.hypot(w(0) - at.x, w(1) - y, w(2) - at.z));
          }
        }
      }
    }
  }
  assert.ok(holes >= 4, "gems found in only " + holes + " worlds");
  assert.ok(closest > lens, `a crystal ${closest.toFixed(3)} m from the eye, and the lens reaches ${lens.toFixed(3)}`);
  console.log("nearest crystal to the eye", closest.toFixed(3), "lens", lens.toFixed(3));
});

test("old hollows grow hanging and standing stone: rooted in rock, clear of a miner's eye, and never in a dug room", () => {
  const near = 0.045, tall = Math.tan(70 * Math.PI / 360), lens = near * Math.hypot(1, tall, tall * 844 / 390);
  let hang = 0, stand = 0, pillars = 0, loose = 0, eyes = 0, across = 0, most = 0, inside = 0, closest = Infinity;
  for (const seed of [1, 2, 3]) {
    const f = new DigField(() => 40, bounds, () => null, seed), stones = new Map<string, number[][]>(), bodies: number[][] = [];
    for (let a = -1; a < 1; a++) for (let b = 0; b < 2; b++) for (let c = -1; c < 1; c++) {
      const g = buildPiece(f, [a, b, c], lawn).drip, n = g.position.length / 3, at = (v: number) => g.position.slice(v * 3, v * 3 + 3);
      assert.deepEqual(g.position, buildPiece(f, [a, b, c], lawn).drip.position);
      assert.deepEqual([g.normal.length, g.color.length, g.own.length, g.dig.length, g.at.length, g.kind.length, g.vein.length], [3, 3, 3, 4, 3, 4, 4].map((v) => v * n));
      assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite) && g.index.every((v) => v < n));
      most = Math.max(most, g.index.length / 3);
      for (let v = 0; v < n; v++) (stones.get(at(v).map(Math.floor).join()) ?? stones.set(at(v).map(Math.floor).join(), []).get(at(v).map(Math.floor).join())!).push(at(v));
      for (let t = 0; t < g.index.length; t += 3) {
        const [p, q, r] = [0, 1, 2].map((e) => new THREE.Vector3(...at(g.index[t + e]))), out = new THREE.Vector3(...g.normal.slice(g.index[t] * 3, g.index[t] * 3 + 3));
        assert.ok(q.clone().sub(p).cross(r.clone().sub(p)).dot(out) > -1e-6, "a stone is inside out");
      }
      // one stone runs from its root (no way along) to its tip
      for (let v = 0, top; v < n; v = top) {
        const y = g.position[v * 3 + 1];
        let ring = v;
        while (ring < n && g.position[ring * 3 + 1] === y) ring++;
        const pillar = g.vein[(ring) * 4 + 3] === 0;
        top = v + (ring - v) * (pillar ? 9 : ring - v === 8 ? 7 : 4);
        const up = g.position[ring * 3 + 1] > y;
        const rings = Array.from({ length: (top - v) / (ring - v) }, (_, k) => {
          const on = Array.from({ length: ring - v }, (_, e) => at(v + k * (ring - v) + e)), x = on.reduce((s, o) => s + o[0], 0) / on.length, z = on.reduce((s, o) => s + o[2], 0) / on.length;
          return [on[0][1], x, z, Math.max(...on.map((o) => Math.hypot(o[0] - x, o[2] - z)))];
        });
        for (let k = 1; k < rings.length; k++) bodies.push([Math.min(rings[k][0], rings[k - 1][0]), Math.max(rings[k][0], rings[k - 1][0]), rings[k][1], rings[k][2], Math.max(rings[k][3], rings[k - 1][3])]);
        if (pillar) pillars++; else if (up) stand++; else hang++;
        for (const e of pillar ? [v, top - (ring - v)] : [v]) for (let k = 0; k < ring - v; k++) if (!f.solid(...at(e + k).map(Math.floor) as unknown as Cell)) loose++;
        // seen from the block its tip is in, its own piece must be drawn, though that may be the one above
        const [x, tip, z] = at(top - 1).map(Math.floor), eye = { x: x + 0.5, y: tip + 0.5, z: z + 0.5 };
        const over = pieceOf([x, tip, z])[1] !== b;
        if (pillar || f.solid(x, tip, z) || (!over && (hang + stand) % 8)) continue;
        const cam = new THREE.PerspectiveCamera(70, 2, 0.05, 100); cam.position.set(eye.x, eye.y, eye.z); cam.updateMatrixWorld();
        if (over) across++;
        assert.ok(sightFrom(f, eye, new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))!.pieces.has([a, b, c].join()), "a stone is left out where only its tip is in sight");
      }
    }
    for (let i = -15; i < 15; i++) for (let l = -15; l < 15; l++) for (let j = 2; j < 30; j++) {
      if (f.solid(i, j, l) || !f.solid(i, j - 1, l) || f.solid(i, j + 1, l)) continue;
      const close = [-1, 0, 1].flatMap((a) => [0, 1, 2].flatMap((b) => [-1, 0, 1].flatMap((c) => stones.get([i + a, j + b, l + c].join()) ?? [])));
      if (close.length) for (const ox of [0.05, 0.32, 0.5, 0.68, 0.95]) for (const oz of [0.05, 0.32, 0.5, 0.68, 0.95]) {
        const feet = f.floor(i + ox, j + 0.5, l + oz);
        if (!f.fits(i + ox, feet, l + oz, 1.8)) continue;
        const y = Math.min(feet + EYE, f.roof(i + ox, j + 0.5, l + oz) - EYE_GAP), at = f.eye(i + ox, y, l + oz);
        eyes++;
        for (const [y0, y1, x, z, wide] of bodies) if (y > y0 && y < y1 && Math.hypot(x - at.x, z - at.z) < wide) inside++;
        for (const [x, h, z] of close) closest = Math.min(closest, Math.hypot(x - at.x, h - y, z - at.z));
      }
    }
    // a room of the same size that a miner dug has none
    const dug = new DigField(() => 40, bounds, () => null, seed);
    for (let i = 2; i < 9; i++) for (let l = 2; l < 9; l++) for (let j = 35; j < 39; j++) dug.dig([i, j, l]);
    const own = buildPiece(dug, [0, 2, 0], lawn).drip.position;
    for (let v = 0; v < own.length; v += 3) assert.ok([2, 35, 2].some((lo, k) => own[v + k] < lo) || [9, 39, 9].some((hi, k) => own[v + k] > hi), "stone in a dug room");
  }
  console.log("hanging", hang, "standing", stand, "pillars", pillars, "loose corners", loose, "across pieces", across, "most triangles in a piece", most, "eyes", eyes, "nearest", closest.toFixed(3), "lens", lens.toFixed(3));
  assert.ok(hang > 100 && stand > 100 && pillars > 3 && across > 5, "too little to judge by");
  assert.equal(loose, 0, loose + " corners of a root in the open");
  assert.equal(inside, 0, inside + " places where an eye is inside a stone");
  assert.ok(closest > lens, `stone ${closest.toFixed(3)} m from the eye`);
  assert.ok(most < 14000, most + " triangles in one of these pieces");
});

/** Every triangle of the skin, filed under the blocks it touches or all but touches: `meets` can step over a corner. */
function filed(f: DigField, cells: Cell[]) {
  const by = new Map<string, number[][]>(), ids = new Map(cells.flatMap(([i, j, l]) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => pieceOf([i + a * 9, j + b * 9, l + c * 9]))))).map((p) => [p.join(), p] as [string, Piece]));
  for (const [id, p] of ids) {
    const b = buildPiece(f, p, lawn);
    for (const g of [b.rock, b.lawn, b.drip]) for (let t = 0; t < g.index.length; t += 3) {
      const v = [0, 1, 2].flatMap((e) => g.position.slice(g.index[t + e] * 3, g.index[t + e] * 3 + 3)), tri = Object.assign(v, { id });
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(v[k], v[k + 3], v[k + 6]) - 0.06)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(v[k], v[k + 3], v[k + 6]) + 0.06));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let l = lo[2]; l <= hi[2]; l++) { const k = i + "," + j + "," + l; by.get(k)?.push(tri) ?? by.set(k, [tri]); }
    }
  }
  return { by, ids };
}
/** Where a line first meets the skin, and the piece it meets. */
function meets(by: Map<string, number[][]>, o: number[], d: number[], reach: number) {
  let best = Infinity, id = "", last = "";
  for (let t = 0; t < Math.min(reach, best + 1); t += 0.05) {
    const k = o.map((v, q) => Math.floor(v + d[q] * t)).join();
    if (k === last) continue;
    last = k;
    for (const v of by.get(k) ?? []) {
      const a = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], b = [v[6] - v[0], v[7] - v[1], v[8] - v[2]], s = [o[0] - v[0], o[1] - v[1], o[2] - v[2]];
      const h = [d[1] * b[2] - d[2] * b[1], d[2] * b[0] - d[0] * b[2], d[0] * b[1] - d[1] * b[0]], det = a[0] * h[0] + a[1] * h[1] + a[2] * h[2];
      if (Math.abs(det) < 1e-9) continue;
      const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det, q = [s[1] * a[2] - s[2] * a[1], s[2] * a[0] - s[0] * a[2], s[0] * a[1] - s[1] * a[0]];
      const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det, at = (b[0] * q[0] + b[1] * q[1] + b[2] * q[2]) / det;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6 && at > 0 && at < best) { best = at; id = (v as unknown as { id: string }).id; }
    }
  }
  return { best, id };
}

test("nothing an eye below ground can really see is ever left out", () => {
  let rays = 0, out = 0, dark = 0, views = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    // steep land and gentle, with the grass at every height within its block
    const top = (x: number, z: number) => seed > 6 ? 20 + [0.55, 0.7, 0.2][seed - 7] + bumpy(x, z) * 0.15 : 20 + bumpy(x, z) * (seed % 3), f = new DigField(top, bounds, () => null, seed), cut: Cell[] = [];
    const rnd = (() => { let n = seed * 7919; return () => (n = (n * 48271) % 2147483647) / 2147483647; })();
    const dig = (i: number, j: number, l: number) => { if (f.dig([i, j, l]) || !f.solid(i, j, l)) cut.push([i, j, l]); };
    // a shaft from the grass, a passage, a bend, a stair of diagonal cuts, a wide room and a second way out
    const g = Math.floor(top(0.5, 0.5)) + 1, deep = g - 8 - seed;
    for (let j = g; j >= deep; j--) dig(0, j, 0);
    for (let k = 1; k < 9; k++) for (const y of [0, 1]) dig(k, deep + y, 0);
    for (let k = 1; k < 7; k++) for (const y of [0, 1]) dig(8, deep + y, k);
    for (let k = 1; k < 7; k++) for (const y of [0, 1, 2]) dig(8 + k, deep + k + y, 6);
    for (let i = -5; i < 0; i++) for (let l = -2; l < 3; l++) for (const y of [0, 1, 2]) dig(i, deep + y, l);
    if (seed % 2) for (let j = deep; j <= Math.floor(top(-3.5, 0.5)) + 1; j++) dig(-4, j, 0);
    // and an open pit, from which one looks out over the rim
    const pit = cut.length;
    if (seed > 6) for (let i = 20; i < 28; i++) for (let l = 20; l < 28; l++) for (let y = 23; y >= 17; y--) if (f.depth(i, y, l) > 0 && f.depth(i, y, l) < 3) dig(i, y, l);
    const { by } = filed(f, cut), camera = new THREE.PerspectiveCamera(75, 844 / 390, 0.1, 400), clip = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let n = 0; n < (seed > 6 ? 400 : 150); n++) {
      // a third of them in the shafts, looking up
      const up = n % 3 === 0, [i, j, l] = up ? [n % 2 ? 0 : -4, deep + Math.floor(rnd() * 5), 0] as Cell : seed > 6 ? cut[pit + Math.floor(rnd() * (cut.length - pit))] : cut[Math.floor(rnd() * cut.length)];
      if (f.solid(i, j, l)) continue;
      // the game keeps an eye half a metre clear of rock on every side
      const y = j + (f.solid(i, j + 1, l) || f.solid(i, j - 1, l) ? EYE_GAP : rnd()), at = f.eye(i + 0.2 + rnd() * 0.6, y, l + 0.2 + rnd() * 0.6);
      if (!f.below(at.x, y, at.z)) continue;
      camera.position.set(at.x, y, at.z);
      camera.rotation.set(up ? 0.6 + rnd() * 0.8 : (rnd() - 0.5) * 2.8, rnd() * 6.28, 0, "YXZ");
      camera.updateMatrixWorld();
      const s: Sight | null = sightFrom(f, camera.position, clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      assert.ok(s, "no answer for an eye in an open block");
      views++;
      if (!s.mouth) dark++;
      for (let r = 0; r < (up ? 200 : 50); r++) {
        // half of them at the way out and a little round it, where a mistake would show
        const near = (a: number, b: number) => Math.max(-1, Math.min(1, a - (b - a) * 0.1 + rnd() * (b - a) * 1.2)), gap: Sight["mouth"] = r % 2 ? s.mouth : null;
        const sx: number = gap ? near(gap[0], gap[2]) : rnd() * 2 - 1, sy: number = gap ? near(gap[1], gap[3]) : rnd() * 2 - 1, o = camera.position.toArray(), d = v.set(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize().toArray();
        const { best, id } = meets(by, o, d, 60);
        rays++;
        const hit = o.map((q, k) => q + d[k] * Math.min(best, 60)), m = s.mouth, open = !!m && sx >= m[0] && sx <= m[2] && sy >= m[1] && sy <= m[3];
        if (best === Infinity) out++;
        if (open) continue;
        const where: string = `seed ${seed}, eye ${o.map((q) => q.toFixed(2))}, screen ${sx.toFixed(2)},${sy.toFixed(2)}, at ${hit.map((q) => q.toFixed(2))}`;
        assert.ok(best < Infinity, "daylight outside the opening: " + where);
        assert.ok(s.pieces.has(id), `piece ${id} is in sight and was left out: ` + where);
        hit.forEach((q, k) => assert.ok(q > s.from[k] - 1 && q < s.to[k] + 1, "what is in sight reaches past its box: " + where));
      }
    }
  }
  console.log("rays", rays, "to daylight", out, "views", views, "with none", dark);
  assert.ok(out > 300 && dark > views / 4);
});

test("the stone of a hollow stays where it is when a miner digs, builds or hangs a lamp beside it", () => {
  let tried = 0, moved = 0, bulge = 0, lost = 0, kept = 0, sprung = 0;
  // where each stone is rooted
  const roots = (f: DigField, p: Piece) => { const { vein, position } = buildPiece(f, p, lawn).drip, out = new Set<string>(); for (let v = 0; v * 3 < position.length; v++) if (vein[v * 4 + 3] === 0) out.add([0, 2].map((k) => position[v * 3 + k].toFixed(2)).join()); return out; };
  for (const seed of [1, 2, 3, 4]) {
    const f = new DigField(() => 40, bounds, () => null, seed), p: Piece = [-1, 0, -1], was = roots(f, p);
    for (let i = -16; i < 0; i++) for (let l = -16; l < 0; l++) for (let j = 1; j < 14; j++) {
      if (tried > 90 * seed || f.solid(i, j, l) || !f.solid(i, j - 1, l) || ![1, 2, 3].every((n) => !f.solid(i, j + n, l))) continue;
      const inside = (key: string) => { const [x, z] = key.split(",").map(Number); return Math.floor(x) === i && Math.floor(z) === l; };
      for (const act of ["lamp", "wall", "floor"]) {
        const c: Cell = act === "lamp" ? [i, j + 1, l] : act === "wall" ? [i + 1, j + 1, l] : [i, j, l];
        if (act === "wall" && !f.solid(...c)) continue;
        tried++;
        const before = f.change(...c);
        if (act === "lamp") f.hang(c); else if (act === "wall") f.dig(c); else f.place(c, "stone");
        const now = roots(f, p);
        for (const k of now) if (!was.has(k)) {
          // beside a block just laid or dug the worn rock itself gives a little, and the stone with it; a lamp changes nothing
          const [x, z] = k.split(",").map(Number), by = Math.min(...[...was].map((o) => { const [a, b] = o.split(",").map(Number); return Math.hypot(a - x, b - z); }));
          if (act === "lamp") moved++; else bulge = Math.max(bulge, by);
        }
        if (act === "lamp") for (const k of was) if (now.has(k)) kept++; else lost++;
        if (act === "floor") { const g = buildPiece(f, p, lawn).drip.position; for (let v = 0; v < g.length; v += 3) if (inside(g[v] + "," + g[v + 2]) && g[v + 1] > j + 1 && g[v + 1] < j + 1.1) sprung++; }
        f.revert(c, before);
      }
    }
  }
  console.log("changes", tried, "moved", moved, "bulge", bulge.toFixed(2), "kept", kept, "lost to lamps", lost, "on new blocks", sprung);
  assert.ok(tried > 60 && kept > 1000);
  assert.equal(moved, 0, moved + " corners of stones turned up somewhere else");
  assert.ok(bulge < 0.3, "a stone jumped " + bulge.toFixed(2) + " m");
  // only a pillar has a lamp hung inside it
  assert.ok(lost < kept * 0.05, lost + " corners of stones went when a lamp was hung");
  assert.equal(sprung, 0, "stone sprang from a block just laid");
});

test("ore struck out of the rock falls as lumps, stays out of the walls, and comes to the miner", (t) => {
  let now = 5000;
  t.mock.method(performance, "now", () => now);
  const f = new DigField(() => 40, bounds, () => null, 3);
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  // a room beside a buried block of each kind of thing: metal, gem, plain rock
  const find = (ok: (m: Matter) => boolean): Cell => {
    for (let j = 30; j > 4; j--) for (let i = -12; i < 12; i++) for (let l = -12; l < 12; l++) { const m = f.matter(i, j, l); if (m && ok(m) && f.solid(i - 1, j - 1, l) && f.solid(i - 2, j - 1, l)) return [i, j, l]; }
    throw new Error("none here");
  };
  const lumps = () => { const m = view.group.getObjectByName("dug-loose") as THREE.InstancedMesh | undefined; return m?.visible ? m : null; };
  const step = (p: { x: number; y: number; z: number }, n = 1) => { for (let k = 0; k < n; k++) { now += 16; view.update(p.x, p.y, p.z, 9); } };
  const strike = (c: Cell) => {
    const p = { x: c[0] - 1, y: c[1], z: c[2] + 0.5 };
    for (const a of [1, 2]) for (const b of [0, 1]) { const o: Cell = [c[0] - a, c[1] + b, c[2]]; if (f.solid(...o)) { f.dig(o); view.touch(o); } }
    step(p, 120);
    assert.equal(lumps(), null, "lumps lie about before anything was struck");
    f.dig(c); view.touch(c); step(p);
    return p;
  };
  const at = new THREE.Matrix4(), spot = new THREE.Vector3(), lit = (name: string, n = 0) => { const a = (view.group.getObjectByName(name) as THREE.InstancedMesh).geometry.getAttribute("lit"); return [a.getX(n), a.getY(n)]; };
  for (const kind of [(m: Matter) => isOre(m) && !isGem(m), (m: Matter) => isGem(m)]) {
    const c = find(kind), was = f.matter(...c)!, p = strike(c), color = MATTER[was].color, tint = new THREE.Color();
    assert.equal(lumps()?.count, 5);
    assert.deepEqual(lit("dug-loose"), [0, 0], "a lump shines in a room where there is no light");
    view.setLump(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    assert.deepEqual(lit("dug-loose"), [0, 0], "its light goes with it to the model that has loaded");
    lumps()!.getColorAt(0, tint);
    assert.equal(tint.getHex(), color, "lumps of some other ore");
    let fell = 0;
    for (let k = 0; k < 44; k++) {
      step(p);
      for (let n = 0; n < lumps()!.count; n++) {
        lumps()!.getMatrixAt(n, at); spot.setFromMatrixPosition(at);
        assert.ok(!f.solid(Math.floor(spot.x), Math.floor(spot.y + 0.02), Math.floor(spot.z)), "a lump is inside the rock at " + spot.toArray().map((v) => v.toFixed(2)));
        if (spot.y < c[1] + 0.2) fell++;
      }
    }
    assert.ok(fell > 20, "they never reach the floor");
    let last = Infinity;
    while (lumps()) { lumps()!.getMatrixAt(lumps()!.count - 1, at); last = spot.setFromMatrixPosition(at).distanceTo(new THREE.Vector3(p.x, p.y + 0.95, p.z)); step(p); assert.ok(now < 60000, "they are never gathered"); }
    assert.ok(last < 0.35, "the last was gathered " + last.toFixed(2) + " m away");
  }
  // plain rock has none; a block put back takes its own away; and a world opened again throws nothing about
  strike(find((m) => !isOre(m)));
  assert.equal(lumps(), null);
  const c = find((m) => isOre(m)), p = strike(c);
  assert.ok(lumps());
  f.revert(c, undefined); view.touch(c); step(p);
  assert.equal(lumps(), null, "lumps are left of a block that is back in the wall");
  f.dig(c); view.refresh(); step(p, 60);
  assert.equal(lumps(), null, "opening a world knocks ore about");
  view.dispose();
});

test("loose ore costs a drawing only while some of it is in view", () => {
  const f = new DigField(() => 10, bounds, () => null, 3);
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 48 });
  view.strew([{ ore: "copper", at: [14, 9, 0] }, { ore: "tin", at: [0, 9, 14] }]);
  view.update(0, 10, 0);
  const ore = view.group.getObjectByName("dug-ore") as THREE.InstancedMesh, all = ore.count, eye = new THREE.PerspectiveCamera(50, 1.6, 0.1, 200);
  assert.equal(all, 12);
  const drawn = (x: number, z: number) => {
    eye.position.set(0, 10 + EYE, 0); eye.lookAt(x, 10, z); eye.updateMatrixWorld();
    ore.onBeforeRender(null!, null!, eye, ore.geometry, ore.material as THREE.Material, null!);
    const n = ore.count;
    ore.onAfterRender(null!, null!, eye, ore.geometry, ore.material as THREE.Material, null!);
    assert.equal(ore.count, all, "what was left out of one drawing is missing from the next");
    return n;
  };
  assert.equal(drawn(14, 0), all, "ore straight ahead");
  assert.equal(drawn(0, 14), all, "ore straight ahead, the other way");
  assert.equal(drawn(-14, 0), 0, "all of it lies behind");
  assert.equal(drawn(0, -14), 0, "all of it lies behind, the other way");
  // half the picture is 36 degrees wide: just past that a piece still reaches in, well past it does not
  const turned = (deg: number) => drawn(14 * Math.cos(deg * Math.PI / 180), -14 * Math.sin(deg * Math.PI / 180));
  assert.equal(turned(39), all, "ore at the very edge blinks out");
  assert.equal(turned(60), 0);
  view.dispose();
});

test("ore stands in the light of the rock round it: the day's, a hung lamp's, or none", () => {
  const f = new DigField(() => 40, bounds, () => null, 3), kinds = new Set<string>();
  // a cut open to the sky, and from its end a passage on into the rock, past whatever ore lies there
  for (let i = -14; i < -2; i++) for (let j = 39; j > 26; j--) for (const l of [0, 1]) f.dig([i, j, l]);
  for (let i = -2; i < 15; i++) for (const j of [27, 28]) for (const l of [0, 1]) f.dig([i, j, l]);
  const look = () => {
    let n = 0;
    for (const p of [[-1, 1, -1], [0, 1, -1], [-1, 1, 0], [0, 1, 0], [-1, 2, 0], [0, 2, 0], [-1, 2, -1], [0, 2, -1]] as Piece[]) {
      const { ore, bare } = buildPiece(f, p, lawn), light = daylight(f, p);
      for (const e of ore) {
        // the open block it looks into
        const open = [e.x + e.nx * 0.5, e.y + e.ny * 0.5, e.z + e.nz * 0.5].map(Math.floor) as unknown as Cell, own = [e.x - e.nx * 0.5, e.y - e.ny * 0.5, e.z - e.nz * 0.5].map(Math.floor).join();
        assert.deepEqual(e.lit, light(...open), `${e.matter} at ${own}`);
        const struck = bare.get(own)!;
        assert.ok(struck.m === e.matter && struck.lit[0] + struck.lit[1] >= e.lit[0] + e.lit[1], "what is struck off it is as bright as its brightest face");
        kinds.add(e.lit[1] > 0.3 ? "lamp" : e.lit[0] > 0.3 ? "day" : e.lit[0] < 0.05 ? "dark" : "dusk");
        n++;
      }
    }
    return n;
  };
  assert.ok(look() > 8);
  for (const i of [-10, 0, 10]) f.hang([i, 28, 0]);
  look();
  assert.ok(kinds.has("dark") && kinds.has("lamp") && kinds.has("day"), [...kinds].join());
});

test("rain, snow and lightning come no further into a hole than the sun does", () => {
  installWeathered();
  const view = new DigView(new DigField(() => 20, bounds, () => null, 3), { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  for (const [mat, sky] of [[view.rockMaterial, "vDig.y"], [(view as unknown as { lumpMaterial: THREE.Material }).lumpMaterial, "vLit.x"]] as const) {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    mat.onBeforeCompile(s as never, null as never);
    const [, open] = /float skOpen = (.+);/.exec(s.fragmentShader) ?? [];
    assert.equal(open, `smoothstep(0.35, 1.0, ${sky})`, mat.name + " asks something else how much of the sky is over it");
  }
  view.dispose();
});

test("lumps wait until the pack has taken them, and those it has no room for never fly to the miner", (t) => {
  let now = 9000;
  t.mock.method(performance, "now", () => now);
  const f = new DigField(() => 40, bounds, () => null, 3);
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  const at = new THREE.Matrix4(), spot = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion();
  const strike = (from: number) => {
    for (let j = from; j > 4; j--) for (let i = -12; i < 12; i++) for (let l = -12; l < 12; l++) {
      const m = f.matter(i, j, l);
      if (!m || !isOre(m) || !f.solid(i - 1, j, l) || !f.solid(i - 2, j, l) || !f.solid(i - 1, j - 1, l) || !f.solid(i - 2, j - 1, l)) continue;
      const p = { x: i - 1.2, y: j, z: l + 0.5 }, step = (n: number) => { for (let k = 0; k < n; k++) { now += 16; view.update(p.x, p.y, p.z, 9); } };
      for (const a of [1, 2]) for (const b of [0, 1]) { const o: Cell = [i - a, j + b, l]; if (f.solid(...o)) { f.dig(o); view.touch(o); } }
      step(120);
      f.dig([i, j, l]); view.touch([i, j, l]); step(1);
      const chest = new THREE.Vector3(p.x, p.y + 0.95, p.z);
      /** the nearest any lump is to the miner's chest, and how large the largest is; null when none is left */
      const lumps = () => {
        const m = view.group.getObjectByName("dug-loose") as THREE.InstancedMesh | undefined;
        if (!m?.visible) return null;
        let near = Infinity, large = 0;
        for (let n = 0; n < m.count; n++) { m.getMatrixAt(n, at); at.decompose(spot, turn, size); near = Math.min(near, spot.distanceTo(chest)); large = Math.max(large, size.x); }
        return { near, large };
      };
      return { c: [i, j, l] as Cell, step, lumps };
    }
    throw new Error("no ore");
  };
  // the save is slow: they lie there for as long as it takes, then come
  const paid = new Set<string>();
  view.held = (cell) => !paid.has(cell);
  const a = strike(30);
  a.step(300);
  assert.ok(a.lumps() && a.lumps()!.near > 0.6, "they came before they were paid for");
  paid.add(a.c.join());
  let near = Infinity;
  while (a.lumps()) { near = Math.min(near, a.lumps()!.near); a.step(1); }
  assert.ok(near < 0.35, "and were never gathered");
  // a full pack: they stay down, shrink away under the heap that takes their place, and none comes to the miner
  const b = strike(24);
  b.step(20);
  view.leave(b.c); paid.add(b.c.join());
  near = Infinity;
  let last = Infinity;
  while (b.lumps()) { const now1 = b.lumps()!; near = Math.min(near, now1.near); last = now1.large; b.step(1); }
  assert.ok(near > 0.6, `one flew to within ${near.toFixed(2)} m of a miner with no room for it`);
  assert.ok(last < 0.2, "they vanished at full size");
  view.dispose();
});

test("rock far across a hollow is built as soon as it is in sight, though nobody has been near it", () => {
  const f = new DigField(() => 40, bounds, () => null, 3), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 2, 0.1, 400);
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  scene.add(view.group);
  // a hall 50 m long that the view was never told of
  for (let i = -25; i < 25; i++) for (let j = 20; j < 23; j++) f.dig([i, j, 0]);
  view.touch([-25, 21, 0]);
  camera.position.set(-24, 21.6, 0.5); camera.lookAt(25, 21.6, 0.5); camera.updateMatrixWorld();
  const hook = [{ shadowMap: { enabled: false } }, scene, camera, null] as unknown as Parameters<typeof scene.onBeforeRender>;
  for (let n = 0; n < 60; n++) { view.update(-24, 20, 0.5, 2); scene.onBeforeRender(...hook); scene.onAfterRender(...hook); }
  const end = view.group.getObjectByName("dug-" + pieceOf([25, 21, 0]).join());
  assert.ok(end, "the far wall was never built");
  assert.equal(view.pending, 0, "it never comes to rest");
  // up on the grass, stone in the dark is left out, and is back on the way down
  const shown = () => view.group.children.filter((o) => (o as THREE.Mesh).geometry?.index).reduce((n, o) => { const { drawRange: { count }, index } = (o as THREE.Mesh).geometry; return n + Math.min(count, index!.count); }, 0), below = shown();
  view.update(-24, 41, 0.5, 0);
  const above = shown();
  view.update(-24, 20, 0.5, 0);
  assert.ok(above < below && shown() === below, `${below} below, ${above} above, ${shown()} back below`);
  view.dispose();
});

test("down a hole the surface is left out of the drawing, and is back the moment it is over", () => {
  const f = new DigField(() => 20, bounds, () => null, 3), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 400);
  const grass = new THREE.MeshLambertMaterial();
  let asked = 0, walls = 0;
  scene.onBeforeRender = () => { asked++; };
  const view = new DigView(f, { lawnMaterial: grass, lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  const add = (name: string, x: number, y: number, z: number, size = 1, mat: THREE.Material = new THREE.MeshBasicMaterial()) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, 1, size), mat); m.name = name; m.position.set(x, y, z); scene.add(m); return m; };
  const land0 = new THREE.Group();
  scene.add(land0.add(view.group));
  const land = add("land", 0, 19.5, 0, 200, grass), house = add("house", 10, 23, 0, 6), over = add("over", 0.5, 30, 0.5), miner = add("miner", 5.5, 8.5, 0.5);
  const mark = add("mark", -30, 25, 0, 1, new THREE.MeshBasicMaterial({ depthTest: false })), sky = add("sky", 0, 0, 0, 300), dust = add("dust", 50, 50, 50);
  const blades = add("blades", 0, 20, 0, 60), wood = new THREE.Group(); // a field of new grass: culled by itself, and only its group says what it is
  scene.add(wood.add(blades));
  sky.userData.cat = "sky";
  wood.userData.cat = "foliage";
  sky.frustumCulled = dust.frustumCulled = blades.frustumCulled = false;
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
  scene.add(crowd);
  const cells: Cell[] = [];
  for (let j = 19; j >= 8; j--) cells.push([0, j, 0]);
  for (let k = 1; k < 8; k++) cells.push([k, 8, 0], [k, 9, 0]);
  for (const c of cells) { f.dig(c); view.touch(c); }
  for (let n = 0; n < 40; n++) view.update(5.5, 8, 0.5, 9);
  const all: THREE.Object3D[] = [land, house, over, miner, mark, sky, dust, blades, crowd];
  const drawn = (x: number, y: number, z: number, at: [number, number, number], shadowMap = { enabled: false, needsUpdate: false, autoUpdate: false }) => {
    camera.position.set(x, y, z); camera.lookAt(...at); camera.updateMatrixWorld(); scene.updateMatrixWorld();
    const hook = [{ shadowMap }, scene, camera, null] as unknown as Parameters<typeof scene.onBeforeRender>;
    scene.onBeforeRender(...hook);
    const names = all.filter((o) => o.layers.test(camera.layers)).map((o) => o.name || "crowd").join();
    const s = sightFrom(f, camera.position, new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const o of view.group.children) if (s?.pieces.has(o.name.slice(4))) { walls++; assert.ok(o.layers.test(camera.layers), o.name + " is in sight and was left out"); }
    scene.onAfterRender(...hook);
    assert.ok(all.every((o) => o.layers.mask === 1 && o.visible), "something stayed hidden");
    return names;
  };
  const put = (y: number) => { for (let n = 0; n < 2; n++) crowd.setMatrixAt(n, new THREE.Matrix4().makeTranslation(5.5 + n * 40, y, 0.5)); crowd.instanceMatrix.needsUpdate = true; };
  put(22);
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), "miner,mark,dust", "along the passage");
  const guest = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const skin = new Float32Array(24 * 4).fill(0).map((_, n) => (n % 4 ? 0 : 1));
  guest.geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(24 * 4), 4)).setAttribute("skinWeight", new THREE.BufferAttribute(skin, 4));
  const bone = new THREE.Bone();
  guest.add(bone); guest.bind(new THREE.Skeleton([bone])); guest.name = "guest"; scene.add(guest); all.push(guest);
  guest.position.set(4.5, 8.5, 0.5);
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), "miner,mark,dust,guest", "a body in the passage");
  guest.position.set(4.5, 22, 0.5);
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), "miner,mark,dust", "and the same body gone up to the grass");
  land0.visible = false;
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), all.map((o) => o.name || "crowd").join(), "in another zone nothing is touched");
  land0.visible = true;
  put(9);
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), "miner,mark,dust,crowd", "copies that came down into the passage");
  put(22);
  assert.equal(drawn(0.5, 9.5, 0.5, [0.6, 30, 0.5]), "land,over,mark,sky,dust,blades", "up the shaft, only what stands over it");
  assert.equal(drawn(0.5, 24, 8, [0.5, 20, 0.5]), all.map((o) => o.name || "crowd").join(), "from above, everything");
  house.castShadow = true;
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5], { enabled: true, needsUpdate: true, autoUpdate: false }), "house,miner,mark,dust", "what casts stays in a shadow map that is kept");
  assert.ok(walls > 0, "no rock in sight to check");
  assert.equal(asked, 8, "whoever asked before is still told");
  view.dispose();
  assert.equal(drawn(7.5, 9.5, 0.5, [0, 9, 0.5]), all.map((o) => o.name || "crowd").join());
});

test("on Low, what the far savers join and leave out is right down a hole and whole again above it", () => {
  setLowTierModels(() => true);
  const f = new DigField(() => 20, bounds, () => null, 3), scene = new THREE.Scene(), land = new THREE.Group();
  scene.fog = new THREE.FogExp2(0xffffff, 0.007);
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide: () => {}, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8 });
  scene.add(land.add(view.group));
  const put = (x: number, y: number, color = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, 0.5);
    land.add(m);
    return m;
  };
  // one of its kind and far off; two alike on the grass; two alike of which one was dropped in the passage; stones to gather
  const post = put(165, 20.4), rails = [put(8, 20.4, 0xff0000), put(14, 20.4, 0xff0000)], sacks = [put(10, 20.4, 0x00ff00), put(-50, 8.4, 0x00ff00)];
  const holder = (x: number) => { const h = new THREE.Group(); h.position.set(x, 20.2, 0.5); h.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshLambertMaterial())); land.add(h); return h.children[0] as THREE.Mesh; };
  const stones = new NodeBatch([holder(60), holder(-59.5)], new THREE.MeshLambertMaterial());
  land.add(stones);
  scene.updateMatrixWorld(true);
  const far = new FarSmall(land, () => 390);
  land.add(far);
  for (let i = -60; i < 60; i++) for (const j of [8, 9]) f.dig([i, j, 0]);
  for (let j = 10; j < 20; j++) f.dig([-60, j, 0]); // the way in
  view.refresh();
  const inside = new Set<THREE.Object3D>();
  const look = (x: number, y: number, at: [number, number, number], frames = 14) => {
    const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1500), hook = [{ shadowMap: { enabled: false } }, scene, camera, null] as unknown as Parameters<typeof scene.onBeforeRender>;
    camera.position.set(x, y, 0.5); camera.lookAt(...at); camera.updateMatrixWorld();
    for (let n = 0; n < frames; n++) {
      view.update(x, y - 1.5, 0.5, 2);
      scene.updateMatrixWorld();
      scene.onBeforeRender(...hook);
      far.update(camera);
      inside.clear();
      scene.traverse((o) => { if (o.layers.test(camera.layers)) inside.add(o); });
      scene.onAfterRender(...hook);
    }
    const bunch = (m: THREE.Mesh) => far.children.find((b) => (b as unknown as { members: { mesh: THREE.Mesh }[] }).members.some((q) => q.mesh === m));
    return (m: THREE.Mesh) => inside.has(m) || (!!bunch(m) && inside.has(bunch(m)!));
  };
  const along: [number, number, number] = [59, 9.4, 0.5];
  let seen = look(-59.5, 22, [59, 21, 0.5]);
  assert.ok(!seen(post) && seen(rails[0]) && seen(stones), "from the grass, all but what is too far to make out");
  seen = look(-55, 9.5, along);
  assert.ok(!seen(post) && !seen(rails[0]) && !seen(stones), "along the passage, nothing that stands on the grass");
  assert.ok(seen(sacks[1]), "but what lies in the passage, though it is drawn as one with another up above");
  assert.ok(look(-59.5, 9.5, [-59.4, 30, 0.5])(stones), "up the shaft, a stone at its lip");
  look(55, 9.5, along); // the post comes near enough to be made out while there is rock between
  seen = look(55, 22, [165, 21, 0.5]);
  assert.ok(seen(post), "a thing that came near while one was below was never drawn again");
  assert.ok(seen(rails[0]) || seen(stones));
  view.dispose();
  setLowTierModels(() => false);
});

/** A view that keeps count of the terrain squares it has put away. */
function watched(f: DigField) {
  const hidden = new Set<string>(), hide = (a: number, b: number, gone: boolean) => { if (Number.isNaN(a)) hidden.clear(); else if (gone) hidden.add(a + "," + b); else hidden.delete(a + "," + b); };
  const view = new DigView(f, { lawnMaterial: new THREE.MeshLambertMaterial(), lawnAt: lawn, hide, lump: new THREE.OctahedronGeometry(0.2), maxLumps: 8, coarse: true });
  const pieces = () => view.group.children.filter((o) => /^dug--?\d/.test(o.name)) as THREE.Mesh[];
  /** Squares put away whose own grass is not drawn in their place. */
  const holes = () => {
    const drawn = new Set(pieces().filter((m) => m.visible && m.material !== view.rockMaterial).map((m) => m.name.slice(4)));
    return [...hidden].filter((k) => {
      const [a, b] = k.split(",").map(Number);
      return [0, 1].some((x) => [0, 1].some((z) => {
        const i = a * 2 + x, l = b * 2 + z, j = Math.floor(f.height(i + 0.5, l + 0.5) - 0.5);
        return f.solid(i, j, l) && !f.touched(i, l) && !drawn.has(pieceOf([i, j, l]).join());
      }));
    });
  };
  return { view, hidden, pieces, holes };
}

test("rock left far behind is let go, and stands there again when somebody comes back", () => {
  const f = new DigField(() => 10.4, { minX: -200, maxX: 200, minZ: -40, maxZ: 40 }, () => null, 3), { view, hidden, pieces, holes } = watched(f);
  const rest = (x: number, y: number) => { for (let n = 0; n < 200; n++) { view.update(x + 0.5, y, 0.5, 1, 48); if (!view.pending && n > 3) break; } assert.equal(view.pending, 0); };
  for (let j = 10; j > -5; j--) for (const i of [-150, -149]) if (f.dig([i, j, 0])) view.touch([i, j, 0]);
  rest(-150, 10.4);
  const mouth = pieces().filter((m) => m.visible).map((m) => m.name).sort(), put = hidden.size;
  assert.ok(put > 0 && mouth.length > 1);
  // a passage 170 m long, dug as it is walked
  const kept: number[] = [];
  for (let i = -148; i < 20; i++) { for (const j of [-4, -3]) if (f.dig([i, j, 0])) view.touch([i, j, 0]); view.update(i, -4, 0.5, 1, 48); view.update(i, -4, 0.5, 1, 48); if (i % 20 === 0) kept.push(pieces().length); }
  assert.ok(Math.max(...kept.slice(4)) <= Math.max(...kept.slice(0, 4)) * 1.35, `it goes on growing: ${kept}`);
  assert.equal(hidden.size, 0, "the grass over the way in is the land's own again");
  rest(-150, 10.4);
  const back = new Set(pieces().filter((m) => m.visible).map((m) => m.name));
  assert.deepEqual(mouth.filter((n) => !back.has(n)), []);
  assert.equal(hidden.size, put);
  assert.deepEqual(holes(), []);
  view.dispose();
});

test("the grass over a shallow passage into a hillside is there when the world is entered again", () => {
  // the grass may lie in the piece above the one that was dug: try every height the hill can start at
  for (const rise of [0.8, 1.3]) for (const into of [1, -1]) for (let foot = 7; foot < 16; foot++) {
    const f = new DigField((x) => foot + Math.max(0, (x - 4) * into) * rise, { minX: -64, maxX: 64, minZ: -64, maxZ: 64 }, () => null, 3), { view, hidden, holes } = watched(f);
    for (let n = 0; n < 9; n++) for (const j of [foot, foot + 1]) f.dig([4 + n * into, j, 3]);
    view.refresh();
    for (let n = 0; n < 200 && (n < 4 || view.pending); n++) view.update(4.5, foot, 3.5, 2, 48);
    assert.ok(hidden.size > 0, "it opens the ground");
    assert.deepEqual(holes(), [], `slope ${rise}, from ${foot} m toward ${into}`);
    view.dispose();
  }
});
