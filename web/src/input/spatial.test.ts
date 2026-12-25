import assert from "node:assert/strict";
import { test } from "node:test";
import { Repeat, nearest, type Rect } from "./spatial.ts";

const at = (x: number, y: number, w = 40, h = 40): Rect => ({ left: x, top: y, right: x + w, bottom: y + h });
// a tab row, then a 3 x 2 grid of slots, and a button off to the right
const all = [at(0, 0), at(50, 0), at(100, 0), at(0, 60), at(50, 60), at(100, 60), at(0, 110), at(50, 110), at(100, 110), at(200, 110, 90, 40)];
const go = (i: number, dir: "up" | "down" | "left" | "right") => {
  const rest = all.map((_, k) => k).filter((k) => k !== i);
  const hit = nearest(all[i], rest.map((k) => all[k]), dir);
  return hit < 0 ? -1 : rest[hit];
};

test("a grid is walked a cell at a time", () => {
  assert.equal(go(4, "up"), 1);
  assert.equal(go(4, "down"), 7);
  assert.equal(go(4, "left"), 3);
  assert.equal(go(4, "right"), 5);
});
test("the edge holds: no wrap and no loss", () => {
  assert.equal(go(0, "up"), -1);
  assert.equal(go(0, "left"), -1);
  assert.equal(go(9, "right"), -1);
});
test("a control off to the side is reached when nothing is nearer", () => {
  assert.equal(go(8, "right"), 9);
  assert.equal(go(9, "left"), 8);
  assert.equal(go(5, "right"), 9);
});
test("everything can be reached from the first control", () => {
  const seen = new Set([0]), queue = [0];
  while (queue.length) for (const d of ["up", "down", "left", "right"] as const) { const n = go(queue[0], d); if (n >= 0 && !seen.has(n)) { seen.add(n); queue.push(n); } if (d === "right") queue.shift(); }
  assert.equal(seen.size, all.length);
});
test("holding a direction waits, then repeats", () => {
  const r = new Repeat();
  assert.equal(r.step("down", 0.016), "down");
  let moves = 0;
  for (let i = 0; i < 60; i++) if (r.step("down", 1 / 60)) moves++;
  assert.ok(moves >= 5 && moves <= 8, String(moves));
  assert.equal(r.step(null, 0.016), null);
  assert.equal(r.step("up", 0.016), "up");
});
