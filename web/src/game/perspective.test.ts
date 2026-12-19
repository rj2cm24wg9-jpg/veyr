import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBindings } from "./bindings.ts";
import { aimScore, eyeHeight, pitchLimit, sanitize } from "./perspective.ts";

test("view preferences default to third person and reject corrupt storage", () => {
  assert.deepEqual(sanitize(null), { first: false, fov: 73, sensitivity: 100, bob: 35 });
  assert.deepEqual(sanitize({ first: true, fov: 400, sensitivity: NaN, bob: -8 }),
    { first: true, fov: 95, sensitivity: 100, bob: 0 });
  assert.equal(pitchLimit(-2, false), -0.15);
  assert.equal(pitchLimit(2, true), 1.51);
});
test("the closer target behind the player loses, ground loot needs a downward look", () => {
  const rank = (x: number, z: number, pitch = 0, height = 1.8) => aimScore(x, z, 0, pitch, 1.67, height, 0.35);
  assert.equal(rank(0, -1), Infinity);
  assert.equal(rank(0, 1, 0, 0.5), Infinity);
  assert.ok(rank(0, 1, 0.95, 0.5) < Infinity);
  assert.ok(rank(0, 2) < rank(0.4, 1));
  assert.equal(rank(1, 0), Infinity);
  assert.ok(aimScore(1, 0, Math.PI / 2, 0, 1.67, 2, 0.4) < Infinity);
});
test("eye clears terrain, rides at saddle height and stays below roofs", () => {
  assert.equal(eyeHeight(0, 2, 4, 1.8, null, -0.05), 2.16);
  assert.equal(eyeHeight(0, 0, 5, 1.8, 1.5, 0), 2.26);
  assert.equal(eyeHeight(0, 0, 2, 1.8, 1.5, 0), 1.84);
});

test("a pre-existing V shortcut survives camera binding migration", () => {
  const migrated = parseBindings(JSON.stringify({ attack: "KeyV", block: "KeyC" }));
  assert.equal(migrated.attack, "KeyV");
  assert.equal(migrated.block, "KeyC");
  assert.equal(migrated.perspective, "KeyN");
});
