import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { distToPolyline } from "../engine/noise.ts";
import { GATE, HILL, PATH_MAIN } from "../world/layout.ts";
import { FORK, bramRoad } from "./bramRoad.ts";
import { AGAIN, BEAT, HOLD, NOTES, OFF, REST, SONG_LINES, atGate, lean, loud, pines, sung } from "./gateSong.ts";

const { posts } = bramRoad();

test("the pines stand on the castle hill, clear of the road, the lanterns and each other, wherever the forest leaves room", () => {
  const forest = (seed: number) => (x: number, z: number) => Math.sin(x * 1.7 + seed) + Math.sin(z * 1.3 - seed) < 1.2;
  for (const open of [() => true, forest(1), forest(2), forest(3)]) {
    const all = pines(open, posts);
    assert.ok(all.length >= 7, String(all.length));
    all.forEach((p, i) => {
      assert.ok(open(p.x, p.z));
      assert.ok(Math.hypot(p.x - HILL.x, p.z - HILL.z) < 70, "on the hill");
      assert.ok(distToPolyline(p.x, p.z, PATH_MAIN) > OFF - 0.6, "off the road");
      assert.ok(posts.every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= 2.5));
      assert.ok(all.every((q, k) => k === i || Math.hypot(q.x - p.x, q.z - p.z) >= 4));
    });
    // beyond this the forest hides them
    assert.ok(all.filter((p) => distToPolyline(p.x, p.z, PATH_MAIN) < 10).length >= 6, "seen from the road");
  }
});

test("they lean to Bram's stones, and from the castle the gate that sings is the same way", () => {
  const bram = BOSSES.bram;
  for (const p of pines()) {
    const d = Math.hypot(bram.x - p.x, bram.z - p.z);
    assert.ok(Math.hypot(p.x + Math.sin(p.to) * d - bram.x, p.z + Math.cos(p.to) * d - bram.z) < 1e-6);
  }
  const way = (a: { x: number; z: number }) => Math.atan2(a.x - HILL.x, a.z - HILL.z);
  assert.ok(Math.abs(way(GATE) - way(bram)) < 0.1);
});

test("it is heard on the hill and at the gate, louder on the way to the turning, and not in the village", () => {
  assert.ok(loud(0, 156) > 0);
  assert.ok(loud(FORK.x, FORK.z) > loud(0, 156));
  assert.ok(loud(GATE.x - 8, 0) > loud(FORK.x, FORK.z));
  assert.equal(loud(0, 0), 0);
  assert.ok(atGate(GATE.x, GATE.z) && !atGate(FORK.x, FORK.z));
});

test("three notes, a further lean at each, held, then back to rest before it sings again", () => {
  assert.deepEqual([0, BEAT, BEAT * 2, 9].map(sung), [1, 2, 3, 3]);
  assert.ok(REST < lean(0) && lean(0) < lean(BEAT) && lean(BEAT) < lean(BEAT * 2));
  assert.equal(lean(BEAT * 2 + HOLD), REST);
  assert.equal(lean(null), REST);
  assert.ok(AGAIN > BEAT * NOTES.length + HOLD + 4);
  for (const l of Object.values(SONG_LINES)) assert.ok(l.length < 110, l);
});
