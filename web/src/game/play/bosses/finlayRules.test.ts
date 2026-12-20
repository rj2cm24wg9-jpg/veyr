import assert from "node:assert/strict";
import { test } from "node:test";
import { FINLAY_LUNGE, finlayLungeHits, finlayLungeLength, finlayOrders } from "./finlayRules.ts";

test("Finlay's lunge only hits the traversed part of the marked lane", () => {
  assert.equal(finlayLungeHits(0, 4, 0, 0, 3.9), false);
  assert.equal(finlayLungeHits(0, 4, 0, 3, 4), true);
  assert.equal(finlayLungeHits(0, 4, 0, 4.1, 5), false);
  assert.equal(finlayLungeHits(4, 0, Math.PI / 2, 3, 4), true);
  assert.equal(finlayLungeHits(1.3, 4, 0, 3, 5), false);
  assert.equal(finlayLungeHits(0, -0.1, 0, 0, 1), false);
  assert.equal(finlayLungeHits(0, FINLAY_LUNGE.length + 0.1, 0, 0, 12), false);
  assert.equal(finlayLungeLength((d) => d >= 4.1), 4);
  assert.equal(finlayLungeLength(() => false), FINLAY_LUNGE.length);
});

test("Finlay enters the helmet and rite phases in order and only enrages in phase three", () => {
  assert.equal(finlayOrders(1, 60, 100, 1).nextPhase, 1);
  assert.equal(finlayOrders(1, 14, 100, 1).nextPhase, 2);
  assert.equal(finlayOrders(2, 25, 100, 1).nextPhase, 2);
  assert.equal(finlayOrders(2, 14, 100, 1).nextPhase, 3);
  assert.equal(finlayOrders(2, 14, 100, 1).enraged, false);
  assert.equal(finlayOrders(3, 16, 100, 1).riteAgain, 45);
  assert.equal(finlayOrders(3, 15, 100, 1).riteAgain, 20);
});

test("Finlay calls one Black Guard for one or two fighters, two for three or four", () => {
  assert.deepEqual([1, 2, 3, 4].map((party) => finlayOrders(2, 100, 1500, party).guardCount), [1, 1, 2, 2]);
});
