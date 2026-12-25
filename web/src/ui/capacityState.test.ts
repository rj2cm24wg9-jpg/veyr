import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capacityLabel } from "./buildHelp.ts";
import { CAPACITY_NEAR_FRACTION, capacityAnnounced, capacityState, capacitySuffix } from "./capacityState.ts";

test("capacity is full at the limit and past it", () => {
  assert.equal(CAPACITY_NEAR_FRACTION, 0.1);
  assert.equal(capacityState(40, 40), "full");
  assert.equal(capacityState(41, 40), "full");
  assert.equal(capacityState(20, 20), "full");
  assert.equal(capacityState(0, 0), "full");
  assert.equal(capacityState(1, 0), "full");
  assert.equal(capacitySuffix("full"), " · full");
});

test("capacity is nearly full only when at most 10 percent is free", () => {
  assert.equal(capacityState(90, 100), "near");
  assert.equal(capacityState(99, 100), "near");
  assert.equal(capacityState(36, 40), "near");
  assert.equal(capacityState(14, 15), "near");
  assert.equal(capacityState(9, 10), "near");
  assert.equal(capacitySuffix("near"), " · nearly full");
});

test("capacity stays normal while more than 10 percent is free", () => {
  assert.equal(capacityState(89, 100), "normal");
  assert.equal(capacityState(35, 40), "normal");
  assert.equal(capacityState(13, 15), "normal");
  assert.equal(capacityState(8, 10), "normal");
  assert.equal(capacityState(12, 40), "normal");
  assert.equal(capacityState(0, 40), "normal");
  assert.equal(capacityState(0, 1), "normal");
  assert.equal(capacityState(6, 7), "normal");
  assert.equal(capacitySuffix("normal"), "");
});

test("a non-positive limit is never nearly full", () => {
  assert.equal(capacityState(-1, 0), "normal");
  assert.equal(capacityState(0, -1), "full");
  assert.equal(capacityState(-2, -1), "normal");
  assert.equal(capacityState(-5, -5), "full");
  assert.equal(capacityState(-1, -10), "full");
});

test("the accessible name says full once", () => {
  const full = capacityAnnounced(capacityLabel(20, 20, "slots used"), capacityState(20, 20));
  assert.equal(full, "20 of 20 slots used, full");
  assert.equal(full.split("full").length - 1, 1);
  assert.equal(full.includes(", full · full"), false);

  const over = capacityAnnounced(capacityLabel(41, 40, "pieces placed"), capacityState(41, 40));
  assert.equal(over, "41 of 40 pieces placed, full");
  assert.equal(over.split("full").length - 1, 1);

  const near = capacityAnnounced(capacityLabel(36, 40, "pieces placed"), capacityState(36, 40));
  assert.equal(near, "36 of 40 pieces placed · nearly full");
  assert.equal(near.split("full").length - 1, 1);

  const normal = capacityAnnounced(capacityLabel(12, 40, "pieces placed"), capacityState(12, 40));
  assert.equal(normal, "12 of 40 pieces placed");
  assert.equal(capacityAnnounced(capacityLabel(0, 0, "slots used"), capacityState(0, 0)), "0 of 0 slots used, full");
});

test("the capacity readout shares one suffix on the text and the name", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { capacityAnnounced, capacityState, capacitySuffix } from "./capacityState";'), "readout does not use the fill helper");
  assert.ok(src.includes("const state = capacityState(count, limit);"), "fill is not computed once");
  assert.ok(src.includes("const suffix = capacitySuffix(state);"), "suffix is not taken from that fill");
  assert.ok(src.includes("const label = capacityAnnounced(capacityLabel(count, limit, unit), state);"), "accessible name does not use the shared helper");
  assert.equal(src.includes("`${capacityLabel(count, limit, unit)}${suffix}`"), false, "accessible name appends the full suffix");
  assert.ok(src.includes("{count} / {limit}{suffix}"), "visible count omits the suffix");
  assert.ok(src.includes('<span role="img" aria-label={label} title={label}>'), "suffix does not share the readout name");
  assert.equal(src.split("capacityState(").length - 1, 1, "capacityState is used outside the readout");
  assert.equal(src.split("capacitySuffix(").length - 1, 1, "capacitySuffix is used outside the readout");
  assert.equal(src.split("capacityAnnounced(").length - 1, 1, "capacityAnnounced is used outside the readout");
});
