import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { bevelledBox, gables } from "./bevelled-box.ts";

// Hearthfen's doors lay flat and sticking out of their walls, and its walls stood 4.8 m tall and 2.7 m deep,
// because height and depth came out swapped.
test("a bevelled box is w wide, h tall and d deep", () => {
  for (const [w, h, d] of [[1.05, 1.95, 0.14], [6, 2.7, 4.8], [0.76, 3.2, 0.76]] as const) {
    const g = bevelledBox(w, h, d, 0.06);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new Vector3()), mid = g.boundingBox!.getCenter(new Vector3());
    for (const [got, want, axis] of [[size.x, w, "wide"], [size.y, h, "tall"], [size.z, d, "deep"]] as const)
      assert.ok(Math.abs(got - want) < 0.1, `${w}×${h}×${d}: ${got.toFixed(2)} ${axis}`);
    assert.ok(mid.length() < 0.01, "centred");
  }
});

test("each end of a roof is closed by a wall that faces out", () => {
  const g = gables(6, 4.8, 3.1), p = g.getAttribute("position"), ends = new Set<number>();
  assert.equal(p.count, 6, "one triangle an end");
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, i + k));
    const out = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    assert.ok(Math.abs(a.x) > 2.95 && Math.sign(out.x) === Math.sign(a.x), "at an end, facing out");
    ends.add(Math.sign(a.x));
    assert.deepEqual([a, b, c].map((v) => +v.y.toFixed(2)).sort(), [0, 0, 3.1], "from the wall's top to the ridge");
    assert.equal(+(Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z)).toFixed(2), 4.8, "the whole width");
  }
  assert.equal(ends.size, 2);
});
