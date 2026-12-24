import assert from "node:assert/strict";
import { test } from "node:test";
import { TURN, Turntable, wheelZoom } from "./turntable.ts";

test("one pointer turns the person and never zooms", () => {
  const t = new Turntable();
  t.down({ id: 1, x: 100, y: 50 });
  assert.deepEqual(t.move({ id: 1, x: 150, y: 90 }), { turn: 50 * TURN, zoom: 0 });
  t.up(1);
  assert.equal(t.move({ id: 1, x: 200, y: 90 }), null, "a hover after letting go does nothing");
});

test("two fingers zoom in as they part, out as they close, and do not turn", () => {
  const t = new Turntable();
  t.down({ id: 1, x: 100, y: 100 });
  t.down({ id: 2, x: 200, y: 100 });
  assert.deepEqual(t.move({ id: 2, x: 300, y: 100 }), { turn: 0, zoom: 1 });
  assert.deepEqual(t.move({ id: 2, x: 200, y: 100 }), { turn: 0, zoom: -1 });
});

test("lifting one finger of a pinch goes back to turning, with no jump", () => {
  const t = new Turntable();
  t.down({ id: 1, x: 100, y: 100 });
  t.down({ id: 2, x: 200, y: 100 });
  t.move({ id: 1, x: 80, y: 100 });
  t.up(2);
  assert.deepEqual(t.move({ id: 1, x: 80, y: 100 }), { turn: 0, zoom: 0 });
});

test("a third finger is ignored", () => {
  const t = new Turntable();
  for (const id of [1, 2, 3]) t.down({ id, x: id * 100, y: 0 });
  assert.equal(t.move({ id: 3, x: 0, y: 0 }), null);
});

test("the wheel zooms between the whole figure and the face", () => {
  assert.ok(wheelZoom(0.5, -100) > 0.5);
  assert.equal(wheelZoom(0, 500), 0);
  assert.equal(wheelZoom(0.9, -5000), 1);
});
