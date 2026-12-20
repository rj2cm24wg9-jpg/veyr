import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { loopFile } from "./samples.ts";
import { WEATHER_LOOPS, inWeatherWorld, weatherBedGain, weatherLevel, worldWeatherAudio } from "./weatherAmbience.ts";

test("world audio preserves precipitation kind and strength, including dry wind", () => {
  assert.deepEqual(worldWeatherAudio("rain", 0.3, 0.5), { precipitation: "rain", intensity: 0.3, wind: 0.5 });
  assert.deepEqual(worldWeatherAudio("snow", 2, 0.2), { precipitation: "snow", intensity: 1, wind: 0.2 });
  assert.deepEqual(worldWeatherAudio("snow", 0, 0.7), { precipitation: "none", intensity: 0, wind: 0.7 });
});

test("every weather bed has both gain-matched deliveries, credits and CC0 Drive provenance", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (f: string) => readFileSync(new URL(f, root), "utf8");
  const lock = JSON.parse(read("tools/audio02/weather-seasons.lock.json"));
  const credits = read("AUDIO_ASSET_CREDITS.md").split("\n");
  const register = read("Docs/art/ASSET_REGISTER.csv").split("\n");
  assert.deepEqual(Object.keys(lock).sort(), WEATHER_LOOPS.map((id) => loopFile(id).slice(1)).sort());
  for (const id of WEATHER_LOOPS) {
    const stem = loopFile(id).slice(1);
    const row = lock[stem];
    assert.equal(row.licence, "CC0-1.0");
    assert.match(row.drivePath, /^Veyrmarch Master Asset Library \/ 13 — Sound Effects and Ambience \/ [^/]+ \/ [^/]+\.(mp3|wav)$/);
    assert.match(row.driveId, /^[\w-]{25,}$/);
    assert.match(row.sourceSha256, /^[0-9a-f]{64}$/);
    assert.ok(credits.some((line) => [id, row.author, row.publisher, "CC0 1.0"].every((s) => line.includes(s))));
    assert.deepEqual(Object.keys(row.encodings).sort(), ["m4a", "opus"]);
    for (const ext of ["m4a", "opus"]) {
      const file = `${stem}.${ext}`;
      const take = row.encodings[ext];
      assert.equal(statSync(new URL(`web/public/${file}`, root)).size, take.bytes);
      assert.ok(register.some((line) => line.startsWith(`${file},${row.publisher},${row.licence},${row.author},`)));
      assert.ok(Math.abs(take.rmsDbfs - (-30.51)) < 0.25);
      assert.ok(take.seamStep >= 0 && take.seamStep < take.nearbyStepP95);
    }
  }
});

test("weather gain distinguishes intensity, gusts, roofs and snow", () => {
  assert.ok(weatherBedGain("wx_rain", "rain", 1, 0, false, 1, null) > weatherBedGain("wx_rain", "rain", 0.3, 0, false, 1, null));
  assert.equal(weatherBedGain("wx_rain", "rain", 1, 0, true, 1, null), 0);
  assert.equal(weatherBedGain("wx_roof", "rain", 1, 0, false, 1, null), 0);
  assert.ok(weatherBedGain("wx_roof", "rain", 1, 0, true, 1, null) > 0);
  for (const id of ["wx_rain", "wx_roof"] as const) {
    assert.equal(weatherBedGain(id, "snow", 1, 0, id === "wx_roof", 1, null), 0);
  }
  assert.ok(weatherBedGain("wx_gust", "snow", 1, 0.25, false, 1, null) > 0);
  assert.equal(weatherBedGain("wx_gust", "none", 0, 0.25, false, 1, null), 0);
  assert.ok(weatherBedGain("wx_gust", "none", 0, 1, false, 1, null) > weatherBedGain("wx_gust", "none", 0, 1, true, 1, null));
  assert.deepEqual([weatherLevel(-1), weatherLevel(2), weatherLevel(NaN)], [0, 1, 0]);
});

test("seasonal beds follow exposure and daylight, not menu time", () => {
  for (const [mode, active] of [["title", false], ["create", false], ["select", false], ["loading", false], ["play", true], ["shop", true]] as const) {
    assert.equal(inWeatherWorld(mode), active);
  }
  assert.ok(weatherBedGain("wx_birds", "none", 0, 0.25, false, 1, "spring") > 0);
  assert.equal(weatherBedGain("wx_birds", "none", 0, 0.25, false, 0, "spring"), 0);
  assert.ok(weatherBedGain("wx_insects", "none", 0, 0.25, false, 0, "summer") > weatherBedGain("wx_insects", "none", 0, 0.25, false, 1, "summer"));
  assert.ok(weatherBedGain("wx_leaves", "none", 0, 0.25, false, 1, "autumn") > 0);
  assert.equal(weatherBedGain("wx_leaves", "none", 0, 0.25, true, 1, "autumn"), 0);
  assert.ok(weatherBedGain("wx_gust", "none", 0, 0.25, false, 1, "winter") > 0);
});
