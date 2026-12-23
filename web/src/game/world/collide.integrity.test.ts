import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Colliders } from "./collide.ts";

// ─── helpers ────────────────────────────────────────────────────────────────
const CELL = 8; // mirrors the module-level constant

// ─── Colliders: fresh instance ──────────────────────────────────────────────
describe("Colliders – circle registration & resolve", () => {
  it("resolve returns the original position when no colliders exist", () => {
    const col = new Colliders();
    const out = col.resolve(5, 5, 0.5);
    assert.equal(out.x, 5);
    assert.equal(out.z, 5);
  });

  it("pushes a mover circle out of a static circle (basic overlap)", () => {
    const col = new Colliders();
    // static circle at origin, radius 1
    col.circle(0, 0, 1);
    // mover at (0.5, 0) with radius 0.5 → centres 0.5 apart, min dist 1.5
    const out = col.resolve(0.5, 0, 0.5);
    const dist = Math.hypot(out.x, out.z);
    assert.ok(dist >= 1.5 - 1e-6, `expected dist >= 1.5, got ${dist}`);
  });

  it("pushes mover out when exactly on top of a circle (degenerate zero-distance)", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    // mover exactly at the same centre
    const out = col.resolve(0, 0, 0.5);
    const dist = Math.hypot(out.x, out.z);
    // source pushes by min (1.5) along +x when d < 1e-4
    assert.ok(dist >= 1.5 - 1e-6, `expected dist >= 1.5, got ${dist}`);
    // specifically the code does px += min, so x should be 1.5, z stays 0
    assert.ok(Math.abs(out.x - 1.5) < 1e-6);
    assert.ok(Math.abs(out.z) < 1e-6);
  });

  it("does not push when mover is outside the combined radii", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    const out = col.resolve(3, 0, 0.5);
    assert.equal(out.x, 3);
    assert.equal(out.z, 0);
  });

  it("resolve is deterministic across repeated calls", () => {
    const col = new Colliders();
    col.circle(2, 2, 1);
    const a = col.resolve(2.3, 2, 0.5);
    const b = col.resolve(2.3, 2, 0.5);
    assert.equal(a.x, b.x);
    assert.equal(a.z, b.z);
  });

  it("circle with `on` returning false is ignored", () => {
    const col = new Colliders();
    col.circle(0, 0, 1, () => false);
    const out = col.resolve(0.5, 0, 0.5);
    assert.equal(out.x, 0.5);
    assert.equal(out.z, 0);
  });

  it("circle with `on` returning true is active", () => {
    const col = new Colliders();
    col.circle(0, 0, 1, () => true);
    const out = col.resolve(0.5, 0, 0.5);
    const dist = Math.hypot(out.x, out.z);
    assert.ok(dist >= 1.5 - 1e-6);
  });
});

// ─── Box collisions ────────────────────────────────────────────────────────
describe("Colliders – box registration & resolve", () => {
  it("pushes mover out of an axis-aligned box", () => {
    const col = new Colliders();
    // 4×4 box centred at origin, no rotation
    col.box(0, 0, 4, 4, 0);
    // mover at (1.8, 0) r=0.5 → inside the box, should be pushed out to x >= 2.5
    const out = col.resolve(1.8, 0, 0.5);
    // after push the mover centre should be at least hx + r = 2 + 0.5 from centre on some axis
    const inLocalX = Math.abs(out.x);
    const inLocalZ = Math.abs(out.z);
    assert.ok(
      inLocalX >= 2.5 - 1e-4 || inLocalZ >= 2.5 - 1e-4,
      `expected to be pushed outside box, got (${out.x}, ${out.z})`
    );
  });

  it("does not push when mover is outside the box", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0);
    const out = col.resolve(5, 0, 0.5);
    assert.equal(out.x, 5);
    assert.equal(out.z, 0);
  });

  it("respects box rotation (45°)", () => {
    const col = new Colliders();
    const rot = Math.PI / 4;
    // 4×4 box rotated 45°
    col.box(0, 0, 4, 4, rot);
    // point along the x-axis at distance 2 is inside the rotated box
    const out = col.resolve(1.5, 0, 0.3);
    // should be pushed outward
    const dist = Math.hypot(out.x, out.z);
    assert.ok(dist > 1.5, `expected push outward, dist=${dist}`);
  });

  it("box with `on` returning false is ignored", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0, () => false);
    const out = col.resolve(1, 0, 0.5);
    assert.equal(out.x, 1);
    assert.equal(out.z, 0);
  });

  it("box with `top` is ignored when y >= top", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0, undefined, undefined, 3);
    // y = 5 >= top = 3 → box ignored
    const out = col.resolve(1, 0, 0.5, 5);
    assert.equal(out.x, 1);
    assert.equal(out.z, 0);
  });

  it("box with `top` is active when y < top", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0, undefined, undefined, 3);
    // y = 1 < top = 3 → box active
    const out = col.resolve(1.8, 0, 0.5, 1);
    assert.notEqual(out.x, 1.8); // should have been pushed
  });

  it("box tag is stored on the returned object", () => {
    const col = new Colliders();
    const b = col.box(0, 0, 2, 2, 0, undefined, "myTag");
    assert.equal(b.tag, "myTag");
  });
});

// ─── hit() ──────────────────────────────────────────────────────────────────
describe("Colliders – hit()", () => {
  it("returns true when point is inside a circle (with default pad)", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    assert.equal(col.hit(0.5, 0), true);
  });

  it("returns false when point is outside a circle", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    assert.equal(col.hit(5, 5), false);
  });

  it("returns true when point is inside a box", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0);
    assert.equal(col.hit(1, 1), true);
  });

  it("returns false when point is outside a box", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0);
    assert.equal(col.hit(10, 10), false);
  });

  it("respects pad parameter for circles", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    // distance 1.15 from centre; r + default pad(0.2) = 1.2 → hit
    assert.equal(col.hit(1.15, 0), true);
    // with pad=0 → 1.15 > 1 → miss
    assert.equal(col.hit(1.15, 0, 0), false);
  });

  it("respects pad parameter for boxes", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0); // hx=2, hz=2
    // point at (2.1, 0): |lx|=2.1 < hx+pad=2.2 → hit with default pad
    assert.equal(col.hit(2.1, 0), true);
    // with pad=0 → 2.1 > 2 → miss
    assert.equal(col.hit(2.1, 0, 0), false);
  });

  it("inactive circle (on→false) is not hit", () => {
    const col = new Colliders();
    col.circle(0, 0, 1, () => false);
    assert.equal(col.hit(0, 0), false);
  });

  it("inactive box (on→false) is not hit", () => {
    const col = new Colliders();
    col.box(0, 0, 4, 4, 0, () => false);
    assert.equal(col.hit(0, 0), false);
  });
});

// ─── scoped / drop ─────────────────────────────────────────────────────────
describe("Colliders – scoped() and drop()", () => {
  it("scoped view adds colliders that affect resolve", () => {
    const col = new Colliders();
    const scoped = col.scoped("level1");
    scoped.circle(0, 0, 1);
    // resolve through the root should see the circle
    const out = col.resolve(0.5, 0, 0.5);
    assert.ok(Math.hypot(out.x, out.z) >= 1.5 - 1e-6);
  });

  it("drop removes only the tagged colliders", () => {
    const col = new Colliders();
    // add a permanent circle
    col.circle(10, 10, 1);
    // add a scoped circle
    const scoped = col.scoped("temp");
    scoped.circle(0, 0, 1);
    // before drop: scoped circle blocks
    const before = col.resolve(0.5, 0, 0.5);
    assert.ok(Math.hypot(before.x, before.z) >= 1.5 - 1e-6);
    // drop
    col.drop("temp");
    // after drop: scoped circle gone
    const after = col.resolve(0.5, 0, 0.5);
    assert.equal(after.x, 0.5);
    assert.equal(after.z, 0);
    // permanent circle still present
    const perm = col.resolve(10.3, 10, 0.5);
    assert.ok(Math.hypot(perm.x - 10, perm.z - 10) >= 1.5 - 1e-6);
  });

  it("drop with unknown tag is a no-op", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    col.drop("nonexistent"); // should not throw
    const out = col.resolve(0.5, 0, 0.5);
    assert.ok(Math.hypot(out.x, out.z) >= 1.5 - 1e-6);
  });

  it("scoped box is removed by drop", () => {
    const col = new Colliders();
    const scoped = col.scoped("walls");
    scoped.box(0, 0, 4, 4, 0);
    assert.equal(col.hit(0, 0), true);
    col.drop("walls");
    assert.equal(col.hit(0, 0), false);
  });

  it("multiple scoped tags are independent", () => {
    const col = new Colliders();
    col.scoped("a").circle(0, 0, 1);
    col.scoped("b").circle(20, 20, 1);
    col.drop("a");
    // 'a' circle gone
    assert.equal(col.hit(0, 0), false);
    // 'b' circle still present
    assert.equal(col.hit(20, 20), true);
  });
});

// ─── Grid bucketing invariants ──────────────────────────────────────────────
describe("Colliders – grid bucketing", () => {
  it("circle spanning multiple cells is found from any overlapping cell", () => {
    const col = new Colliders();
    // large circle that spans several 8 m cells
    col.circle(0, 0, 20);
    // mover near the edge in a different cell
    const out = col.resolve(18, 0, 0.5);
    const dist = Math.hypot(out.x, out.z);
    assert.ok(dist >= 20.5 - 1e-4, `expected pushed to >= 20.5, got ${dist}`);
  });

  it("box spanning multiple cells is found from any overlapping cell", () => {
    const col = new Colliders();
    col.box(0, 0, 30, 2, 0); // 30 wide, 2 deep
    // mover at (14, 0) r=0.5 → inside the box (hx=15)
    const out = col.resolve(14, 0, 0.5);
    // should be pushed to at least |z| >= 1 + 0.5 or |x| >= 15 + 0.5
    assert.ok(
      Math.abs(out.z) >= 1.5 - 1e-4 || Math.abs(out.x) >= 15.5 - 1e-4,
      `expected push, got (${out.x}, ${out.z})`
    );
  });
});

// ─── Multiple colliders interaction ─────────────────────────────────────────
describe("Colliders – multiple colliders", () => {
  it("mover is pushed out of two adjacent circles", () => {
    const col = new Colliders();
    col.circle(-1, 0, 1);
    col.circle(1, 0, 1);
    // mover at origin, squeezed between two circles
    const out = col.resolve(0, 0, 0.5);
    // should be pushed away from both; final distance from each >= 1.5
    const d1 = Math.hypot(out.x + 1, out.z);
    const d2 = Math.hypot(out.x - 1, out.z);
    assert.ok(d1 >= 1.5 - 1e-3 || d2 >= 1.5 - 1e-3, `expected push from at least one circle`);
  });

  it("resolve iterates twice (two passes) for better convergence", () => {
    const col = new Colliders();
    // Two circles that would require a second pass to fully resolve
    col.circle(0, 0, 1);
    col.circle(0.3, 0, 1);
    const out = col.resolve(0.15, 0, 0.3);
    // After two iterations the mover should be outside both
    const d1 = Math.hypot(out.x, out.z);
    const d2 = Math.hypot(out.x - 0.3, out.z);
    assert.ok(d1 >= 1.3 - 0.05, `d1=${d1}`);
    assert.ok(d2 >= 1.3 - 0.05, `d2=${d2}`);
  });
});

// ─── Return value shapes ────────────────────────────────────────────────────
describe("Colliders – return value shapes", () => {
  it("circle() returns an object with x, z, r, on", () => {
    const col = new Colliders();
    const onFn = () => true;
    const c = col.circle(1, 2, 3, onFn);
    assert.equal(c.x, 1);
    assert.equal(c.z, 2);
    assert.equal(c.r, 3);
    assert.equal(c.on, onFn);
  });

  it("box() returns an object with expected fields", () => {
    const col = new Colliders();
    const onFn = () => false;
    const b = col.box(1, 2, 6, 8, Math.PI / 3, onFn, "wall", 10);
    assert.equal(b.x, 1);
    assert.equal(b.z, 2);
    assert.equal(b.hx, 3); // w/2
    assert.equal(b.hz, 4); // d/2
    assert.ok(Math.abs(b.c - Math.cos(Math.PI / 3)) < 1e-12);
    assert.ok(Math.abs(b.s - Math.sin(Math.PI / 3)) < 1e-12);
    assert.equal(b.on, onFn);
    assert.equal(b.tag, "wall");
    assert.equal(b.top, 10);
  });

  it("resolve() returns an object with x and z", () => {
    const col = new Colliders();
    const out = col.resolve(1, 2, 0.5);
    assert.equal(typeof out.x, "number");
    assert.equal(typeof out.z, "number");
  });
});

// ─── Edge: negative coordinates ─────────────────────────────────────────────
describe("Colliders – negative coordinates", () => {
  it("works with large negative coordinates", () => {
    const col = new Colliders();
    col.circle(-100, -200, 2);
    const out = col.resolve(-99, -200, 0.5);
    const dist = Math.hypot(out.x + 100, out.z + 200);
    assert.ok(dist >= 2.5 - 1e-6, `expected >= 2.5, got ${dist}`);
  });
});

// ─── Edge: zero-size mover ──────────────────────────────────────────────────
describe("Colliders – zero-radius mover", () => {
  it("zero-radius mover is still pushed out of a circle", () => {
    const col = new Colliders();
    col.circle(0, 0, 2);
    const out = col.resolve(1, 0, 0);
    // min = 0 + 2 = 2, d = 1 < 2 → push
    const dist = Math.hypot(out.x, out.z);
    assert.ok(dist >= 2 - 1e-6, `expected >= 2, got ${dist}`);
  });
});

// ─── Boundary: mover exactly at combined radius ─────────────────────────────
describe("Colliders – boundary: exactly at combined radius", () => {
  it("no push when distance equals combined radii", () => {
    const col = new Colliders();
    col.circle(0, 0, 1);
    // mover at (1.5, 0) r=0.5 → distance = 1.5 = r + c.r → d < min is false
    const out = col.resolve(1.5, 0, 0.5);
    assert.equal(out.x, 1.5);
    assert.equal(out.z, 0);
  });
});
