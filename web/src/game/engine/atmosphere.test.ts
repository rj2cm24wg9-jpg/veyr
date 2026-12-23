import { test } from "node:test";
import assert from "node:assert/strict";
import { WeatherScaffold } from "./atmosphere.ts";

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
