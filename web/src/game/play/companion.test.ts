// The trust rules live in ../data/companion.ts (pure, no rendering) because the rendering
// code — the procedural-animals adapter and engine/rig.ts — uses TypeScript parameter
// properties and cannot load under node --experimental-strip-types. These tests cover the
// rules; the DogCompanion body that uses them is covered by tsc + the Vite build.
import assert from "node:assert/strict";
import test from "node:test";
import {
  canFollow, commandCompanion, feedCompanion, readCompanion, trustState,
  DOG_TRUST_THRESHOLD,
} from "../data/companion.ts";

test("dog trust is a small feed-gated state machine", () => {
  let save = readCompanion({ seed: 9, trust: 0, mode: "follow" });
  assert.equal(trustState(0), "stray");
  // a new dog defaults to follow, but following is refused until it is trusted
  assert.equal(commandCompanion(save, "follow").mode, "follow");
  assert.equal(canFollow(save), false);
  save = feedCompanion(save);
  save = feedCompanion(save);
  assert.equal(trustState(save.trust), "warming");
  save = feedCompanion(save);
  assert.equal(save.trust, DOG_TRUST_THRESHOLD);
  assert.equal(trustState(save.trust), "trusted");
  assert.equal(canFollow(save), true);
  save = commandCompanion(save, "stay");
  assert.equal(save.mode, "stay");
  save = commandCompanion(save, "follow");
  assert.equal(save.mode, "follow");
});

test("feeding past the threshold caps trust, and stay is always allowed", () => {
  let save = readCompanion({ seed: 9, trust: 0, mode: "stay" });
  for (let i = 0; i < 6; i++) save = feedCompanion(save);
  assert.equal(save.trust, DOG_TRUST_THRESHOLD);
  save = commandCompanion(save, "stay");
  assert.equal(save.mode, "stay");
  // an untrusted dog cannot be told to follow: the mode stays put
  const stray = readCompanion({ seed: 9, trust: 0, mode: "stay" });
  assert.equal(commandCompanion(stray, "follow").mode, "stay");
});

test("companion save data is bounded and backwards tolerant", () => {
  assert.deepEqual(readCompanion({ seed: 4, trust: 2, mode: "follow" }), { species: "dog", seed: 4, trust: 2, mode: "follow" });
  assert.deepEqual(readCompanion(null), { species: "dog", seed: 17, trust: 0, mode: "stay" });
});
