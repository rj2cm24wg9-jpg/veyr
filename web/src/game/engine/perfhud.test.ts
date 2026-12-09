import { test } from "node:test";
import assert from "node:assert/strict";
import { percentile } from "./perfhud.ts";

test("percentile: empty list is 0", () => {
  assert.equal(percentile([], 0.5), 0);
});

test("percentile: one value is every percentile", () => {
  for (const q of [0, 0.5, 0.95, 0.99, 1]) assert.equal(percentile([7], q), 7);
});

test("percentile: nearest rank on 1..100, whatever the order given", () => {
  const a = Array.from({ length: 100 }, (_, i) => 100 - i);
  assert.equal(percentile(a, 0), 1);
  assert.equal(percentile(a, 0.5), 51);
  assert.equal(percentile(a, 0.95), 96);
  assert.equal(percentile(a, 0.99), 100);
  assert.equal(percentile(a, 1), 100);
  assert.equal(a[0], 100, "the input is not sorted in place");
});

test("percentile: one slow frame in 240 moves p99 and the tail, not p50 or p95", () => {
  const a = new Float32Array(240).fill(16);
  a[17] = 120;
  assert.equal(percentile(a, 0.5), 16);
  assert.equal(percentile(a, 0.95), 16);
  assert.equal(percentile(a, 0.99), 16);
  assert.equal(percentile(a, 0.999), 120);
  for (let i = 0; i < 3; i++) a[i] = 90;
  assert.equal(percentile(a, 0.99), 90);
});

test("percentile: never decreases as q rises", () => {
  const a = [33, 16, 16, 17, 50, 16, 18, 16, 21, 16];
  let prev = -Infinity;
  for (let q = 0; q <= 1; q += 0.05) {
    const v = percentile(a, q);
    assert.ok(v >= prev);
    prev = v;
  }
});
