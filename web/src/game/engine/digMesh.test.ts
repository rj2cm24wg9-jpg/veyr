import assert from "node:assert/strict";
import { test } from "node:test";
import { DigField, EYE_GAP, type Cell } from "../world/digField.ts";
import { buildPiece, daylight, type Built, pieceOf, squareOpen } from "./digMesh.ts";

const bounds = { minX: -64, maxX: 64, minZ: -64, maxZ: 64 };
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

test("a tunnel is dark away from the sky, and a lamp lights it", () => {
  const f = new DigField(() => 0, bounds);
  for (let j = -1; j >= -4; j--) f.dig([0, j, 0]);
  for (let i = 1; i < 14; i++) for (const j of [-4, -3]) f.dig([i, j, 0]);
  const p = pieceOf([4, -4, 0]);
  const at = daylight(f, p);
  assert.ok(at(0, -3, 0)[0] === 1, "the shaft is under the sky");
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
      if (rock.kind[v * 4 + 3]) { assert.ok(share > 0, "a corner of an ore block with no ore in it"); ore++; }
      if (!share) { assert.deepEqual([r, g, b], [0, 0, 0]); bare++; }
    }
  }
  assert.ok(ore >= 4 && bare > 0, ore + " ore corners, " + bare + " bare");
});
