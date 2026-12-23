import test from "node:test";
import assert from "node:assert/strict";
import { fallView } from "./fallShot.ts";
import { lidHides } from "./musicLid.ts";
import { Colliders } from "../world/collide.ts";

const at = (v: { side: number; rad: number }, x: number, z: number) => [x + Math.sin(v.side) * v.rad, z + Math.cos(v.side) * v.rad] as const;

/** how near the line of sight to the body's middle passes to a point */
const misses = (v: { side: number; rad: number }, x: number, z: number) => {
  const [vx, vz] = at(v, 0, 0);
  const k = Math.max(0, Math.min(1, ((x - vx) * -vx + (z - vz) * -vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - vx * (1 - k), z - vz * (1 - k));
};
// it faces the hero and falls back, so the head lies at (0, -2)
const open = fallView(() => false, 0, 0, 0, 0);

test("in the open the view is low, sees the body side-on with its head at the near end, and never from behind the hero", () => {
  assert.equal(open.rad, 5);
  assert.equal(open.up, 2.1);
  const [x, z] = at(open, 0, 0);
  assert.ok(Math.abs(x) > 4, "side-on");
  assert.ok(z < 0, "the head's end");
  assert.ok(Math.abs(open.side) >= 0.8);
});

test("a pillar on that line sends it where the line is clear", () => {
  const col = new Colliders();
  const [x, z] = [Math.sin(open.side) * 3, Math.cos(open.side) * 3];
  col.circle(x, z, 0.6);
  const v = fallView((a, b, p) => col.hit(a, b, p), 0, 0, 0, 0);
  assert.notEqual(v.side, open.side);
  assert.equal(v.up, 2.1);
  assert.ok(misses(v, x, z) > 0.6);
});

test("a solid just across a grid cell's edge still counts against the view's own room", () => {
  // the view would stand at 7.7; the pillar begins at 8.1, in the next cell, where a padded question never looks
  const col = new Colliders();
  const [ox, oz] = at(open, 0, 0);
  const x = 7.7 - ox;
  col.circle(8.6, 2 + oz, 0.5);
  assert.equal(col.hit(7.7, 2 + oz, 0.9), false, "the padded question misses it");
  const v = fallView((a, b, p) => col.hit(a, b, p), x, 2, 0, 0);
  const [vx, vz] = at(v, x, 2);
  assert.ok(Math.hypot(vx - 8.6, vz - 2 - oz) > 1, "it stands clear of it");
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

test("Cookie, on his back on the music box, is seen from his head's end and not over his boots, wherever the hero stands", () => {
  let n = 0;
  for (let a = -2; a <= 2; a += 0.1) {
    // he falls facing the hero, or nearly; his head lies away from the way he faced
    for (const off of [-0.3, 0, 0.3]) {
      const yaw = Math.PI + a + off, v = fallView(() => false, 0, 0, Math.PI + a, yaw, true, lidHides);
      const from = Math.PI + a + v.side - yaw;
      n++;
      assert.ok(Math.cos(from) < 0.2, `hero at ${a}, turned ${off}: ${Math.cos(from)}`);
      assert.ok(!lidHides(Math.PI + a + v.side));
    }
  }
  assert.ok(n > 100);
});

test("an upright phone sees it from further back, where there is room, and never from behind a pillar for the sake of it", () => {
  assert.equal(fallView(() => false, 0, 0, 0, 0, false, undefined, true).rad, 7.4);
  // walls six metres off on every side: as far as they let it
  const v = fallView((x, z, p) => Math.hypot(x, z) > 6.8 - p, 0, 0, 0, 0, false, undefined, true);
  assert.equal(v.rad, 5.8);
  assert.equal(v.up, 2.1);
});
