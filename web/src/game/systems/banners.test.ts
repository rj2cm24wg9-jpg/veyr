import test from "node:test";
import assert from "node:assert/strict";
import { Banners, HOLD, HOLD_BUSY, READ, THIN } from "./banners.ts";

const run = (b: Banners, seconds: number, covered = false) => {
  const seen = new Map<string, number>();
  for (let t = 0; t < seconds; t += 0.05) {
    b.tick(0.05, covered);
    const v = b.view;
    if (v) seen.set(v.title, (seen.get(v.title) ?? 0) + 0.05);
  }
  return seen;
};

test("a banner is shown for its time and then goes", () => {
  const b = new Banners();
  b.show("DEED DONE", "x");
  const seen = run(b, 10);
  assert.ok(Math.abs(seen.get("DEED DONE")! - HOLD) < 0.2);
  assert.equal(b.view, null);
});

test("a level gained as the prize opens is read after the prize is taken, however long that takes", () => {
  const b = new Banners();
  b.tick(0.05, false);
  b.show("THE MARCH MARKS YOU", "bane");
  b.show("Level 8", "Health 160", "level");
  assert.equal(run(b, 60, true).size, 0, "nothing runs behind the prize");
  b.tick(0.05, false);
  assert.equal(b.view?.title, "Level 8", "the level is said first");
  const seen = run(b, 20);
  assert.ok(seen.get("Level 8")! >= HOLD_BUSY - 0.1);
  assert.ok(seen.get("THE MARCH MARKS YOU")! >= READ, "and the mark is not lost");
});

test("a banner cut short is said again; one already read is not", () => {
  const b = new Banners();
  b.show("A", "");
  run(b, 1);
  run(b, 5, true);
  assert.ok(run(b, 10).get("A")! > READ);
  b.show("B", "");
  run(b, READ + 0.5);
  run(b, 5, true);
  assert.equal(run(b, 5).size, 0);
});

test("the boss's fall is not talked over, and nothing is dropped", () => {
  const b = new Banners();
  b.show("The Hollow Bear", "has fallen", "fell");
  run(b, 1);
  b.show("Hold the Road", "Quest complete");
  b.show("Level 8", "", "level");
  b.show("Level 9", "", "level");
  assert.equal(b.view?.title, "The Hollow Bear");
  const order = [...run(b, 30).keys()];
  assert.deepEqual(order, ["The Hollow Bear", "Level 9", "Hold the Road"], "greater news first, and one level, the last");
});

test("each showing has its own key, so the page plays its entrance once", () => {
  const b = new Banners();
  b.show("A", "");
  const first = b.view!.at;
  assert.equal(b.tick(0.05, false), false, "an unchanged frame asks for no redraw");
  b.tick(0.05, true);
  b.tick(0.05, false);
  assert.notEqual(b.view!.at, first);
  b.clear();
  assert.equal(b.view, null);
});

test("time spent thinned by a coming blow is not spent, but an endless fight does not hold the words for ever", () => {
  const b = new Banners();
  b.show("Level 8", "Health 163", "level");
  for (let t = 0; t < 3; t += 0.05) b.tick(0.05, false, true);
  let read = 0;
  while (b.view && read < 60) b.tick(0.05, false), (read += 0.05);
  assert.ok(Math.abs(read - HOLD) < 0.2, `then it stays its whole time: ${read}`);
  b.show("Level 9", "Health 170", "level");
  let all = 0;
  while (b.view && all < 60) b.tick(0.05, false, true), (all += 0.05);
  assert.ok(all < HOLD + THIN + 0.3, `${all}`);
});

test("a banner's number is never one the messages beside it could have", () => {
  const b = new Banners();
  for (let i = 0; i < 6; i++) {
    b.show(`Level ${i}`, "", "level");
    assert.ok(!Number.isInteger(b.view!.at), `${b.view!.at}`);
  }
});
