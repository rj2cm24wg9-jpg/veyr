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

test("an empty or blank ?seed= does not seed stream 0", async () => {
  const { seedFromQuery } = await import("./rng.ts");
  assert.equal(seedFromQuery(null), null);
  assert.equal(seedFromQuery(""), null);
  assert.equal(seedFromQuery("  "), null);
  assert.equal(seedFromQuery("abc"), null);
  assert.equal(seedFromQuery("0"), 0, "an explicit zero seed still counts");
  assert.equal(seedFromQuery("42"), 42);
});

test("seedRng with a non-finite seed returns to Math.random, not stream 0", () => {
  seedRng(0);
  const stream0 = rng();
  seedRng(Number.NaN);
  assert.notEqual(rng(), stream0);
  seedRng(Number.POSITIVE_INFINITY);
  assert.notEqual(rng(), rng(), "unseeded stream varies");
  seedRng(null);
});
