import assert from "node:assert/strict";
import test from "node:test";
import { isSiltbound, SILTBOUND } from "./siltbound.ts";

test("Siltbound is restricted to one opted-in solo Mire encounter", () => {
  assert.equal(isSiltbound("1", true, "md3", "drowned", "mire"), true);
  assert.equal(isSiltbound(null, true, "md3", "drowned", "mire"), false);
  assert.equal(isSiltbound("0", true, "md3", "drowned", "mire"), false);
  assert.equal(isSiltbound("1", false, "md3", "drowned", "mire"), false);
  assert.equal(isSiltbound("1", true, "md4", "drowned", "mire"), false);
  assert.equal(isSiltbound("1", true, "md3", "witch", "mire"), false);
  assert.equal(isSiltbound("1", true, "md3", "drowned", "hunt"), false);
});

test("the ring reaches its trigger range and leaves time for a return strike", () => {
  const { min, range, size, tell, recover } = SILTBOUND.ring;
  assert.ok(min < range && range <= size);
  assert.ok(tell >= 1.25);
  assert.ok(recover > tell);
});
