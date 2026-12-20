import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isMudstep, mudstepLanding, mudstepOccupied } from "./mudstep.ts";

test("Mudstep requires the flag and the exact existing solo Mire spawn", () => {
  assert.equal(isMudstep("1", true, "md5", "drowned", "mire"), true);
  assert.equal(isMudstep(null, true, "md5", "drowned", "mire"), false);
  assert.equal(isMudstep("0", true, "md5", "drowned", "mire"), false);
  assert.equal(isMudstep("1", false, "md5", "drowned", "mire"), false);
  assert.equal(isMudstep("1", true, "md6", "drowned", "mire"), false);
  assert.equal(isMudstep("1", true, "md5", "croc", "mire"), false);
  assert.equal(isMudstep("1", true, "md5", "drowned", "waste"), false);
});

test("the mark is beyond the target on the same axis and requires occupying the endpoint", () => {
  const landing = mudstepLanding({ x: 30, z: 40 }, { x: 33, z: 44 });
  assert.deepEqual(landing, { x: 34.44, z: 45.92 });
  const straight = mudstepLanding({ x: 0, z: 5 }, { x: 0, z: 0 });
  assert.deepEqual(straight, { x: 0, z: -2.4 });
  assert.equal(mudstepOccupied(straight, { x: 0, z: 0 }), false);
  assert.equal(mudstepOccupied(straight, { x: 1.45, z: -2.4 }), true);
  assert.equal(mudstepOccupied(straight, { x: 1.46, z: -2.4 }), false);
});
