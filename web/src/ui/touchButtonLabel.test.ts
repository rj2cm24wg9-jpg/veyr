import test from "node:test";
import assert from "node:assert/strict";
import { blockLabel, emberLabel } from "./touchButtonLabel.ts";

// Ember and Block dim when they cannot be used. The name has to say the
// same thing, because the dim class is visual only.

test("ember says whether it is ready", () => {
  assert.equal(emberLabel(true), "Ember, ready");
  assert.equal(emberLabel(false), "Ember, not ready");
});

test("block stays Block with a shield and says when there is none", () => {
  assert.equal(blockLabel(true), "Block");
  assert.equal(blockLabel(false), "Block, no shield");
});
