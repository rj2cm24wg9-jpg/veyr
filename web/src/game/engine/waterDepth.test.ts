import test from "node:test";
import assert from "node:assert/strict";
import { bakeDepth, depthBox } from "./waterDepth.ts";

test("bakeDepth: land and waterline are 0, depth rises to 255 at the full depth, rows run with z", () => {
  // a bank sloping down with x: ground at +1 m at x = 0, the waterline at x = 10, -2 m at x = 30
  const box = depthBox(0, 0, 40, 4);
  assert.equal(box.nx, 40);
  assert.equal(box.nz, 4);
  const d = bakeDepth(box, (x) => 1 - x / 10, 0, 1.8);
  const at = (x: number, z = 1) => d[Math.floor(z) * box.nx + Math.floor(x)];
  assert.equal(at(2), 0); // land
  assert.equal(at(9), 0); // ground at +0.05
  assert.ok(at(12) > 0 && at(12) < 60); // 0.25 m deep
  assert.ok(at(20) > at(15));
  assert.equal(at(35), 255); // past full depth
  // a depth that only changes with z lands in the right row
  const dz = bakeDepth(box, (_x, z) => (z < 2 ? 1 : -5));
  assert.equal(dz[0], 0);
  assert.equal(dz[3 * box.nx], 255);
});

test("depthBox: about a texel a metre, capped at 512 a side", () => {
  const b = depthBox(-10, -20, 1200, 3.2);
  assert.equal(b.nx, 512);
  assert.equal(b.nz, 4);
});
