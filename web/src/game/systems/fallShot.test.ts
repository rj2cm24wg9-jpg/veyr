import test from "node:test";
import assert from "node:assert/strict";
import { fallView } from "./fallShot.ts";
import { lidHides } from "./musicLid.ts";
import { Colliders } from "../world/collide.ts";

const at = (v: { side: number; rad: number }, x: number, z: number) => [x + Math.sin(v.side) * v.rad, z + Math.cos(v.side) * v.rad] as const;

test("in the open the view stands beside the hero, low", () => {
  const v = fallView(() => false, 0, 0, 0, 0);
  assert.deepEqual(v, { side: 1, rad: 5, up: 2.1 });
});

test("a pillar on that side sends it to the other", () => {
  const col = new Colliders();
  col.circle(Math.sin(1) * 3, Math.cos(1) * 3, 0.6);
  const v = fallView((x, z, p) => col.hit(x, z, p), 0, 0, 0, 0);
  assert.equal(v.side, -1);
  assert.equal(v.up, 2.1);
});

test("a solid just across a grid cell's edge still counts against the view's own room", () => {
  // the view would stand at 7.7; the pillar begins at 8.1, in the next cell, where a padded question never looks
  const col = new Colliders();
  const x = 7.7 - Math.sin(1) * 5;
  col.circle(8.6, Math.cos(1) * 5 + 2, 0.5);
  assert.equal(col.hit(7.7, Math.cos(1) * 5 + 2, 0.9), false, "the padded question misses it");
  assert.equal(fallView((a, b, p) => col.hit(a, b, p), x, 2, 0, 0).side, -1);
});

test("shut in on every side, it looks over the top", () => {
  const col = new Colliders();
  col.box(0, 0, 3.6, 2.8, 0);
  const v = fallView((x, z, p) => col.hit(x, z, p), 0, 0, 0, 0);
  assert.ok(v.up > 4);
  assert.ok(at(v, 0, 0).every(Number.isFinite));
});

test("on top of its box, the box is not in the way", () => {
  const col = new Colliders();
  col.box(0, 0, 3.6, 2.8, 0);
  assert.equal(fallView((x, z, p) => col.hit(x, z, p), 0, 0, 0, 0, true).up, 2.1);
});

test("the music box's raised lid is never between the view and Cookie, wherever the hero stands", () => {
  for (let a = -Math.PI; a < Math.PI; a += 0.05) {
    const v = fallView(() => false, 0, 0, a, 0, true, lidHides);
    assert.ok(!lidHides(a + v.side), `hero at ${a.toFixed(2)}`);
    // where the sight line passes the hinge, it is clear of the lid's 1.7 either way
    const [x, z] = at({ side: a + v.side, rad: v.rad }, 0, 0);
    if (z < -1.3) assert.ok(Math.abs((x / z) * 1.3) > 1.7, `hero at ${a.toFixed(2)}`);
  }
});

test("a pillar in front of the head sends it to a side where the whole length is seen", () => {
  // it faced the hero and falls back: the head lies at (0, -2)
  const col = new Colliders();
  const [vx, vz] = [Math.sin(1) * 5, Math.cos(1) * 5];
  col.circle(vx * 0.3, -2 + (vz + 2) * 0.3, 0.35);
  const v = fallView((x, z, p) => col.hit(x, z, p), 0, 0, 0, 0);
  assert.notEqual(v.side, 1);
  assert.equal(v.up, 2.1);
});

test("where no side sees the whole length, one with a clear middle still beats looking over the top", () => {
  const col = new Colliders();
  for (const z of [-2, 2]) col.circle(0, z, 0.9);
  assert.equal(fallView((x, z, p) => col.hit(x, z, p), 0, 0, 0.3, Math.PI).up, 2.1);
});
