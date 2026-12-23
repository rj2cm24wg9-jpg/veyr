import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { lieStep, soakStep, WeatherScaffold } from "./atmosphere.ts";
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

test("snow settles while it falls, keeps in a frost and goes in a thaw", () => {
  const settled = lieStep(0, 0.7, true, 0, 60);
  assert.ok(settled > 0.8);
  assert.ok(lieStep(settled, 0, true, 0, 60) > settled * 0.9, "a hard frost keeps it");
  const thawed = lieStep(settled, 0, false, 0, 60);
  assert.ok(thawed < settled * 0.6, "it melts once it warms");
  assert.ok(lieStep(settled, 0, false, 0.7, 60) < thawed, "rain takes it quicker");
});

test("a thaw leaves meltwater, and a roof keeps the snow off", () => {
  const w = new WeatherScaffold("low");
  const at = new THREE.Vector3();
  w.setWeather("snow", 0.7, 0.3, 0);
  w.update(0.05, at, 0);
  assert.ok(GROUND_SKY.uGrSnow.value > 0.9, "a land already snowing is already white");
  for (let t = 0.5; t < 40; t += 0.5) { w.setWeather("rain", 0, 0, 0); w.update(0.05, at, t); }
  assert.ok(GROUND_SKY.uGrSnow.value < 0.7);
  assert.ok(GROUND_SKY.uGrWet.value > 0.5);
  assert.equal(GROUND_SKY.uGrRain.value, 0.3, "meltwater drips into the puddles while it thaws");
  w.setWeather("snow", 0.7, 0, -1);
  w.update(0.05, at, 41);
  assert.equal(GROUND_SKY.uGrSnow.value, 0);
});
