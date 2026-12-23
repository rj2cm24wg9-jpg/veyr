import { test } from "node:test";
import assert from "node:assert/strict";
import { skyPhase, waterLight } from "./sky-phase.ts";
import { createFireflies, wrapAround, FIREFLY_REACH } from "./fireflies.ts";

test("daylight draws none of the night sky", () => {
  assert.deepEqual(skyPhase(0), { dome: 0, dusk: 0, moon: 0, stars: 0, fireflies: 0 });
});

test("sunset is warm with no stars yet; full night has moon, stars and fireflies and no warm band", () => {
  const sunset = skyPhase(0.5), night = skyPhase(1);
  assert.ok(sunset.dusk > 0.9 && sunset.stars === 0 && sunset.fireflies === 0);
  assert.deepEqual(night, { dome: 1, dusk: 0, moon: 1, stars: 1, fireflies: 1 });
});

test("cloud hides the stars and nearly all of the moon", () => {
  const p = skyPhase(1, 1);
  assert.equal(p.stars, 0);
  assert.ok(p.moon < 0.15);
});

test("a firefly left behind reappears within reach of the player", () => {
  for (const [v, c] of [[0, 100], [250, -40], [-3, 0]]) {
    const w = wrapAround(v, c);
    assert.ok(w >= c - FIREFLY_REACH && w < c + FIREFLY_REACH);
  }
  assert.equal(wrapAround(3, 0), 3);
});

test("fireflies hover just over the ground they are on, and hide by day", () => {
  const flies = createFireflies(20, { value: 400 });
  flies.update(3, 0, 0, 0, () => 5);
  assert.equal(flies.points.visible, false);
  flies.update(3, 500, -200, 1, () => 5);
  const p = flies.points.geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(p.getX(i) - 500) < FIREFLY_REACH + 2);
    assert.ok(p.getY(i) > 5 && p.getY(i) < 7.5);
  }
});

test("water mirrors the sun by day and the moon at night, dark at the hand-over, and clouds hide the moon", () => {
  assert.deepEqual(waterLight(0), { moon: false, strength: 1 });
  assert.deepEqual(waterLight(1), { moon: true, strength: 1 });
  assert.ok(waterLight(0.77).strength < 0.05);
  assert.ok(waterLight(1, 1).strength < 0.2);
});
