import assert from "node:assert/strict";
import { test } from "node:test";
import { cookieBeam, cookieBeamHits, cookieFinale, cookieNextPhase, cookiePeck, cookiePeckHits, cookieToyLimit } from "./cookieFight.ts";

test("Cookie's peck and beam only hit inside their marked footprints", () => {
  assert.equal(cookiePeckHits(0, 3.5, 0), true);
  assert.equal(cookiePeckHits(0, cookiePeck.reach, 0), false);
  assert.equal(cookiePeckHits(1, 0, 0), false);
  assert.equal(cookiePeckHits(1, 0, Math.PI / 2), true);
  assert.equal(cookieBeamHits(0, 21, 0), true);
  assert.equal(cookieBeamHits(cookieBeam.half + 0.01, 2, 0), false);
  assert.equal(cookieBeamHits(0, cookieBeam.reach, 0), false);
  assert.equal(cookieBeamHits(0, -1, 0), false);
});

test("Cookie enters transitions in order and only enrages below the finale threshold", () => {
  assert.equal(cookieNextPhase(1, 66, 100), 1);
  assert.equal(cookieNextPhase(1, 10, 100), 2);
  assert.equal(cookieNextPhase(2, 10, 100), 3);
  assert.equal(cookieNextPhase(3, 10, 100), 3);
  assert.equal(cookieFinale(2, 10, 100).enrage, false);
  assert.equal(cookieFinale(3, 16, 100).enrage, false);
  assert.equal(cookieFinale(3, 15, 100).enrage, true);
  assert.ok(cookieFinale(3, 15, 100).interval < cookieFinale(3, 16, 100).interval);
});

test("Cookie starts one add solo and caps the active group at two in co-op", () => {
  assert.equal(cookieToyLimit(1), 1);
  assert.equal(cookieToyLimit(2), 2);
  assert.equal(cookieToyLimit(4), 2);
});
