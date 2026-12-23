import assert from "node:assert/strict";
import test from "node:test";
import { groundAlongRay } from "./sight-line.ts";

test("the sight line lands on raised ground, not on the plane under it", () => {
  const hill = (x: number) => 4 + x * 0.1;
  const eye = { x: 0, y: 5.6, z: 0 };
  const s = Math.SQRT1_2;
  const at = groundAlongRay(eye, { x: s, y: -s, z: 0 }, 40, hill)!;
  assert.ok(Math.abs(at.y - hill(at.x)) < 0.01);
  assert.ok(Math.abs(at.x - 1.6 / 1.1) < 0.02, String(at.x));
  assert.equal(groundAlongRay(eye, { x: 0.98, y: 0.2, z: 0 }, 40, hill), null);
});
