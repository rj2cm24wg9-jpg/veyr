import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { distToPolyline } from "../engine/noise.ts";
import { PATH_SHRINE } from "../world/layout.ts";
import { AWAY, CANDLES, GROVE, OAKS, SHEAVES, STONES, TALE, TOLD, burning, flame, kept } from "./groveKept.ts";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("the stones are where the world stands them", () => {
  const src = readFileSync(new URL("../world/overworld.ts", import.meta.url), "utf8");
  assert.match(src, /new Frame\(c\.x, h\(c\.x, c\.z\), c\.z, 0\.5\);\s+for \(let i = 0; i < 6; i\+\+\) \{\s+const a = \(i \/ 6\) \* Math\.PI \* 2;\s+const hh = \[4\.2, 2\.1, 3\.6, 1\.2, 4\.4, 2\.6\]\[i\];/);
  assert.match(src, /for \(let i = 0; i < 8; i\+\+\) \{\s+const a = \(i \/ 8\) \* Math\.PI \* 2;\s+const hh = i % 2 === 0 \? 1\.2 : 2\.2;/);
  assert.equal(STONES.length, 14);
  assert.equal(TOLD.tall, Math.max(...STONES.map((s) => s.tall)));
});

test("the told stone is by the road, and every gift is at a stone and off the road", () => {
  assert.ok(distToPolyline(TOLD.x, TOLD.z, PATH_SHRINE) < 4);
  for (const g of [...CANDLES, ...SHEAVES]) {
    assert.ok(Math.min(...STONES.map((s) => far(s, g))) < 1.05, "at a stone's foot or on its head");
    if (g.top === undefined) assert.ok(Math.min(...STONES.map((s) => far(s, g))) > 0.7, "not inside it");
    else assert.ok(g.top > 0.8 && g.top < 1.1);
    assert.ok(g.top !== undefined || distToPolyline(g.x, g.z, PATH_SHRINE) > 0.9, `${g.x},${g.z}`);
  }
  const ground = [...CANDLES, ...SHEAVES].filter((g) => g.top === undefined);
  ground.forEach((a, i) => ground.slice(i + 1).forEach((b) => assert.ok(far(a, b) > 0.4, "none through another")));
});

test("the grove is seen to once he has fallen, and never before anybody's eyes", () => {
  const at = { green: true, first: false, x: GROVE.x - 6, z: GROVE.z };
  assert.equal(kept(false, at), false, "not while they stand there");
  assert.equal(kept(false, { ...at, x: GROVE.x - AWAY - 1 }), false, "nor by the oak his belt comes from");
  assert.equal(kept(false, { ...at, x: OAKS.x - AWAY - 1 }), true, "once they have gone");
  assert.equal(kept(true, at), true, "and it stays");
  assert.equal(kept(false, { ...at, first: true }), true, "a later visit finds it so");
  assert.equal(kept(true, { ...at, green: false }), false, "never while Bram stands");
});

test("flames catch one after another, waver, and are out at nothing", () => {
  for (let i = 0; i < CANDLES.length; i++) {
    assert.equal(flame(i, 3, 0), 0);
    for (let t = 0; t < 5; t += 0.1) assert.ok(flame(i, t, 60) > 0.8 && flame(i, t, 60) < 1.2);
  }
  assert.ok(flame(0, 1, 0.5) > flame(4, 1, 0.5));
  assert.equal(burning(0), 0, "none while he is up");
  assert.equal(burning(60), CANDLES.length);
  for (let lit = 0.01; lit < 3; lit += 0.03) for (let i = 0; i < CANDLES.length; i++) assert.equal(flame(i, 1, lit) > 0, i < burning(lit), `${i} at ${lit}`);
});

test("his tale says why he held the road, in lines a phone can show", () => {
  assert.match(TALE.lines.join(" "), /last household.*held it open/);
  for (const l of TALE.lines) assert.ok(l.length < 110, l);
});
