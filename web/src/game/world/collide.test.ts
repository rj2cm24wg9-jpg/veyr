import assert from "node:assert/strict";
import test from "node:test";
import { Colliders } from "./collide.ts";

test("scoped circles and boxes and a base circle push probes out", () => {
  const colliders = new Colliders();
  const zone = colliders.scoped("a");
  zone.circle(0, 0, 1);
  zone.box(24, 0, 2, 2);
  colliders.circle(48, 0, 1);

  assert.notDeepEqual(colliders.resolve(0, 0, 0.5), { x: 0, z: 0 });
  assert.notDeepEqual(colliders.resolve(24, 0, 0.5), { x: 24, z: 0 });
  assert.notDeepEqual(colliders.resolve(48, 0, 0.5), { x: 48, z: 0 });
});

test("drop removes only colliders owned by the tag", () => {
  const colliders = new Colliders();
  const zone = colliders.scoped("a");
  zone.circle(0, 0, 1);
  zone.box(24, 0, 2, 2);
  colliders.circle(48, 0, 1);

  colliders.drop("a");

  assert.deepEqual(colliders.resolve(0, 0, 0.5), { x: 0, z: 0 });
  assert.deepEqual(colliders.resolve(24, 0, 0.5), { x: 24, z: 0 });
  assert.notDeepEqual(colliders.resolve(48, 0, 0.5), { x: 48, z: 0 });
});

test("drop for a missing tag is a no-op", () => {
  const colliders = new Colliders();
  colliders.scoped("a").circle(0, 0, 1);

  colliders.drop("missing");

  assert.notDeepEqual(colliders.resolve(0, 0, 0.5), { x: 0, z: 0 });
});

test("a height-limited wall still blocks feet below it and flat collision probes", () => {
  const colliders = new Colliders();
  colliders.box(0, 0, 2, 0.17, 0, undefined, undefined, 2.4);
  const at = { x: 0, z: -0.3 };
  assert.notDeepEqual(colliders.resolve(at.x, at.z, 0.42), at);
  assert.notDeepEqual(colliders.resolve(at.x, at.z, 0.42, 2.1875), at);
  assert.deepEqual(colliders.resolve(at.x, at.z, 0.42, 2.5), at);
});

test("EN-02: sight is blocked by walls, buildings and big rocks, not by fences, thin trunks or switched-off colliders", () => {
  const c = new Colliders();
  c.box(0, 0, 2, 6); // a wall across the line x = -5 .. 5 at z = 0
  assert.equal(c.sightBlocked(-5, 0, 5, 0), true, "through the wall");
  assert.equal(c.sightBlocked(-5, 4, 5, 4), false, "past the end of the wall");
  assert.equal(c.sightBlocked(-5, -5, -2, -5), false, "short of it");
  const r = new Colliders();
  r.box(0, 0, 2, 6, Math.PI / 4); // the same wall turned
  assert.equal(r.sightBlocked(-5, 0, 5, 0), true, "through a turned wall");
  const f = new Colliders();
  f.box(0, 0, 2, 6, 0, undefined, "fence", 1.0);
  assert.equal(f.sightBlocked(-5, 0, 5, 0), false, "seen over a low fence");
  const t = new Colliders();
  t.circle(0, 0, 0.3);
  t.circle(0, 10, 1.4);
  assert.equal(t.sightBlocked(-5, 0, 5, 0), false, "a thin trunk hides nobody");
  assert.equal(t.sightBlocked(-5, 10, 5, 10), true, "a big rock does");
  assert.equal(t.sightBlocked(-5, 12, 5, 12), false, "beside the rock");
  let on = true;
  const g = new Colliders();
  g.box(0, 0, 2, 6, 0, () => on);
  assert.equal(g.sightBlocked(-5, 0, 5, 0), true);
  on = false;
  assert.equal(g.sightBlocked(-5, 0, 5, 0), false, "an open gate");
  // long lines cross several grid cells
  const l = new Colliders();
  l.box(30, 30, 2, 2);
  assert.equal(l.sightBlocked(0, 0, 40, 40), true);
  assert.equal(l.sightBlocked(0, 4, 40, 44), false, "parallel, 2.8 m clear of it");
});
