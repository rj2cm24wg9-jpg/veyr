import test from "node:test";
import assert from "node:assert/strict";
import { rng, seedRng } from "./rng.ts";

test("a seed gives the same stream twice, in [0, 1)", () => {
  seedRng(1);
  const a = Array.from({ length: 50 }, rng);
  seedRng(1);
  const b = Array.from({ length: 50 }, rng);
  assert.deepEqual(a, b);
  assert.ok(a.every((v) => v >= 0 && v < 1));
  assert.ok(new Set(a).size > 45);
});

test("different seeds differ, and null returns to Math.random", () => {
  seedRng(1);
  const a = rng();
  seedRng(2);
  assert.notEqual(a, rng());
  seedRng(null);
  assert.notEqual(rng(), rng());
});
