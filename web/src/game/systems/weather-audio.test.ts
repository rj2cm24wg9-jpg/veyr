import assert from "node:assert/strict";
import test from "node:test";
import type { AudioSeason, WeatherAmbience } from "../../audio/weatherAmbience.ts";
import { weatherAudioCaller } from "./weather-audio.ts";

test("weather audio publishes eased snapshots and resets outside world scenes", () => {
  const calls: (WeatherAmbience | AudioSeason | null)[] = [];
  const publish = weatherAudioCaller({ weather: (sky) => calls.push(sky), season: (season) => calls.push(season) });
  const wx = { cloud: 0.9, precip: 0.6, wind: 0.4, fog: 0, storm: 0 };
  const rain = { precipitation: "rain", intensity: 0.6, wind: 0.4 };
  const snow = { ...rain, precipitation: "snow" };

  publish("title", "over", wx, false, "autumn");
  publish("play", "over", wx, false, "autumn");
  publish("pause", "over", wx, false, "autumn");
  publish("play", "over", wx, true, "winter");
  publish("play", "castle", wx, true, "winter");
  publish("play", "castle", { ...wx, precip: 0.3, wind: 0.5 }, true, "winter");
  publish("play", "castle", { ...wx, precip: 0 }, true, "winter");
  publish("play", "castle", null, false, null);
  publish("play", "castle", wx, true, "winter");
  publish("title", "castle", wx, true, "winter");
  publish("play", "castle", wx, true, "winter");

  assert.deepEqual(calls, [
    rain, "autumn",
    snow, "winter",
    snow,
    { ...snow, intensity: 0.3, wind: 0.5 },
    { ...snow, precipitation: "none", intensity: 0 },
    null, null,
    snow, "winter",
    null, null,
    snow, "winter",
  ]);
});
