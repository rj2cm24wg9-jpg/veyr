import { test } from "node:test";
import assert from "node:assert/strict";
import { codes, parseBindings } from "./bindings.ts";
import { aimScore, eyeHeight, pitchLimit, sanitize, shoulderLook, shoulderTilt } from "./perspective.ts";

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

test("a miner looks the same way whichever camera takes over, and never behind themselves", () => {
  for (let tilt = -0.15; tilt <= 1.05; tilt += 0.05) {
    const eyes = pitchLimit(shoulderLook(tilt), true);
    assert.ok(eyes < Math.PI / 2, `tilt ${tilt.toFixed(2)} still looks ahead or down (${eyes})`);
    assert.ok(Math.abs(pitchLimit(shoulderTilt(eyes), false) - tilt) < 1e-9, `tilt ${tilt.toFixed(2)} comes back unchanged`);
  }
  // straight down in a shaft, then out onto the grass: the shoulder camera looks down too, not over its own back
  assert.ok(shoulderLook(pitchLimit(shoulderTilt(1.51), false)) <= 1.52);
  assert.ok(shoulderLook(1.51) > Math.PI / 2, "the eyes' own angle handed over as it is would point behind");
});

test("a pre-existing V shortcut survives camera binding migration", () => {
  const migrated = parseBindings(JSON.stringify({ attack: "KeyV", block: "KeyC" }));
  assert.equal(migrated.attack, "KeyV");
  assert.equal(migrated.block, "KeyC");
  assert.equal(migrated.perspective, "KeyN");
  // the keys that came later make way for it, and no two actions of the field share one
  const taken = (["attack", "block", "perspective", "putBack", "nextEarth", "climbOut", "levelGround"] as const).map((a) => codes(a, migrated)[0]);
  assert.equal(new Set(taken).size, taken.length, taken.join());
});

test("camera slider ranges derive from the sanitize clamps", async () => {
  const { VIEW_RANGES } = await import("./perspective.ts");
  assert.deepEqual(VIEW_RANGES, { fov: [55, 95], sensitivity: [20, 220], bob: [0, 100] });
  assert.equal(sanitize({ fov: 1 }).fov, VIEW_RANGES.fov[0]);
  assert.equal(sanitize({ sensitivity: 999 }).sensitivity, VIEW_RANGES.sensitivity[1]);
  const { readFileSync } = await import("node:fs");
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("VIEW_RANGES"), "App sliders must use VIEW_RANGES");
  assert.ok(!app.includes('"fov", "Field of view", 55'), "App must not copy the fov range");
});
