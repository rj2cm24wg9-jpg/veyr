import assert from "node:assert/strict";
import { test } from "node:test";
import { isMireglare, meetsGaze, MIREGLARE } from "./mireglare.ts";

test("Mireglare needs an exact flag, solo realm, spawn, kind, and zone", () => {
  assert.equal(isMireglare("1", true, "md4", "drowned", "mire"), true);
  for (const flag of [null, "0", "true"]) assert.equal(isMireglare(flag, true, "md4", "drowned", "mire"), false);
  assert.equal(isMireglare("1", false, "md4", "drowned", "mire"), false);
  assert.equal(isMireglare("1", true, "md3", "drowned", "mire"), false);
  assert.equal(isMireglare("1", true, "md4", "croc", "mire"), false);
  assert.equal(isMireglare("1", true, "md4", "drowned", "waste"), false);
});

test("Mireglare checks player-facing relative to the foe and the current range", () => {
  const { range } = MIREGLARE.gaze;
  assert.equal(meetsGaze(0, 0, range), true);
  assert.equal(meetsGaze(Math.PI * 4, 0, range), true);
  assert.equal(meetsGaze(Math.PI / 4, 0, 3), true);
  assert.equal(meetsGaze(Math.PI / 2, 0, 3), false);
  assert.equal(meetsGaze(Math.PI, 0, 3), false);
  assert.equal(meetsGaze(0, 0, range + 0.01), false);
  assert.equal(meetsGaze(Math.PI / 2, 3, 0), true);
});
