import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { soakStep, WeatherScaffold } from "./atmosphere.ts";
import { GROUND_SKY } from "./ground.ts";

test("weather amount thins the drawn layer and near-zero amount clears it", () => {
  const w = new WeatherScaffold("high");
  w.setWeather("rain", 0.5, 0);
  assert.equal(w.drawn(), 450);
  w.setWeather("snow", 0.5, 0);
  assert.equal(w.drawn(), 360);
  w.setWeather("rain", 0.01, 0);
  assert.equal(w.drawn(), 0, "amount under the 0.02 threshold is clear sky");
  w.setWeather("rain", 2, 0);
  assert.equal(w.drawn(), 900, "amount clamps to the full layer");
});

test("the ground soaks fast and dries slowly", () => {
  const soaked = soakStep(0, 0.7, 15);
  assert.ok(soaked > 0.9, `soaked ${soaked}`);
  assert.ok(soakStep(soaked, 0, 15) > 0.65, "still wet a quarter of a minute after the rain");
  assert.ok(soakStep(soaked, 0, 400) < 0.01, "dry again in the end");
});

test("rain wets the ground only under an open sky", () => {
  const w = new WeatherScaffold("low");
  const at = new THREE.Vector3(0, 5, 0);
  const run = (mist: number, from: number) => {
    for (let t = from; t < from + 20; t += 0.5) { w.setWeather("rain", 0.7, 0.5, mist); w.update(0.05, at, t); }
  };
  run(-1, 0);
  assert.equal(GROUND_SKY.uGrWet.value, 0, "roofed, or the fixed air of a scripted run");
  run(0.25, 20);
  assert.ok(GROUND_SKY.uGrWet.value > 0.9);
  assert.ok(GROUND_SKY.uGrRain.value > 0.6);
  w.setWeather("rain", 0, 0, 0.9);
  w.update(0.05, at, 41);
  assert.ok(GROUND_SKY.uGrWet.value > 0.9, "the puddles outlast the rain");
  assert.equal(GROUND_SKY.uGrRain.value, 0, "no rings once it stops");
  assert.ok(GROUND_SKY.uGrMist.value > 0.9);
  w.update(0.05, at.set(3000, 5, 0), 42);
  assert.equal(GROUND_SKY.uGrWet.value, 0, "a dry land does not inherit the last one's puddles");
});
